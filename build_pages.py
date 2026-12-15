#!/usr/bin/env python3
"""Build the GitHub Pages site of the Gaia DR4 planet-candidates web app in site/: the app's code (this folder) and its data folder.

GitHub warns about files over 50 MB and refuses files over 100 MB, and the catalogue (data/catalog/catalog.js) is about 270 MB.
The site therefore holds the catalogue as pieces, catalog_00.js, catalog_01.js, ..., each a group of whole columns of at most
--chunk-mb MB, and index.html loads them in order where it loaded catalog.js. Each piece adds its columns to window.CAT, so the
page sees the same catalogue, with the columns in the same order. Every other file is copied as it is.

The site carries no project name: the build's index.html names the app (application-name, COMPASS in the team's build) in a meta
tag, the title and the heading, and this script takes it out of all three, in this folder's index.html too. app.js reads the meta
tag, so the CSV header and file names follow. The script stops if the name is still in any file of the site.

  python3 build_pages.py --data <the app's data folder>     # e.g. ../release_day/output/dr4/day1/webapp/data
  ./publish_pages.sh <the app's data folder>                # builds site/ and pushes it to the gh-pages branch

The data folder must come from the same build as this folder's code (the ?v= stamps in index.html name the build).
Standard library only.
"""
import argparse, json, os, re, shutil, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
CODE = sorted(p.name for p in HERE.iterdir() if p.is_file() and p.suffix in (".html", ".js", ".css"))
TAG = re.compile(r'<script src="data/catalog/catalog\.js(\?v=[^"]*)?"></script>')
GITHUB_WARN_MB, PAGES_SITE_MB = 50, 1000
NAME_TAG = re.compile(r'<meta name="application-name" content="([^"]*)">')


def without_name(html):
    """(index.html without the app's name in its meta tag, title and heading; the name it had)."""
    m = NAME_TAG.search(html)
    if not m: sys.exit("index.html has no <meta name=\"application-name\"> tag")
    name = m.group(1)
    if not name: return html, name
    for pat, new in ((re.escape(m.group(0)), '<meta name="application-name" content="">'),
                     (rf'<title>{re.escape(name)}: ', '<title>'),
                     (rf'<h1>{re.escape(name)} <span>([^<]*)</span></h1>', r'<h1>\1</h1>')):
        html, n = re.subn(pat, new, html)
        if n != 1: sys.exit(f"index.html: expected one {pat!r}, found {n}")
    return html, name


def columns(text):
    """(name, raw JSON text of the column) for each column of window.CAT={...}; one column parsed at a time."""
    head = "window.CAT="
    if not text.startswith(head): sys.exit("catalog.js does not start with window.CAT=")
    dec, ws = json.JSONDecoder(), re.compile(r"\s*")
    pos = ws.match(text, len(head)).end()
    if text[pos] != "{": sys.exit("catalog.js: expected an object after window.CAT=")
    pos += 1
    while True:
        pos = ws.match(text, pos).end()
        if text[pos] == "}": return
        key, pos = dec.raw_decode(text, pos)
        pos = ws.match(text, pos).end()
        if text[pos] != ":": sys.exit(f"catalog.js: expected ':' after {key!r}")
        pos = ws.match(text, pos + 1).end()
        _, end = dec.raw_decode(text, pos)
        yield key, text[pos:end]
        pos = ws.match(text, end).end()
        if text[pos] == ",": pos += 1


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--data", required=True, help="the app's data folder (with catalog/, crossmatch/, epoch_astrometry/, ...)")
    ap.add_argument("--out", default=str(HERE / "site")); ap.add_argument("--chunk-mb", type=float, default=45.0)
    a = ap.parse_args()
    data, out = Path(a.data).resolve(), Path(a.out).resolve()
    cat_js = data / "catalog" / "catalog.js"
    if not cat_js.exists(): sys.exit(f"{cat_js} not found: --data must be the app's data folder")
    if out.exists(): shutil.rmtree(out)
    out.mkdir(parents=True)

    html, name = without_name((HERE / "index.html").read_text(encoding="utf-8"))
    if name: (HERE / "index.html").write_text(html, encoding="utf-8")                # main holds the site's code as served
    for f in CODE: shutil.copy2(HERE / f, out / f)
    def link(src, dst):                                                  # hard links when possible: no second copy on disk
        try: os.link(src, dst)
        except OSError: shutil.copy2(src, dst)
    shutil.copytree(data, out / "data", copy_function=link, ignore=lambda d, names: ["catalog.js"] if Path(d) == data / "catalog" else [])
    (out / ".nojekyll").write_text("")                                   # serve the files as they are (no Jekyll build)

    # the catalogue, as pieces of whole columns
    limit, parts, cur, size = a.chunk_mb * 1e6, [], [], 0
    for key, raw in columns(cat_js.read_text(encoding="utf-8")):
        item = json.dumps(key) + ":" + raw; n = len(item.encode("utf-8"))
        if cur and size + n > limit: parts.append(cur); cur, size = [], 0
        cur.append(item); size += n
    if cur: parts.append(cur)
    names = []
    for k, items in enumerate(parts):
        piece = f"catalog_{k:02d}.js"; names.append(piece)
        (out / "data" / "catalog" / piece).write_text("Object.assign(window.CAT = window.CAT || {}, {" + ",".join(items) + "});\n", encoding="utf-8")

    html = (out / "index.html").read_text(encoding="utf-8"); m = TAG.search(html)
    if not m: sys.exit("index.html has no <script> tag for data/catalog/catalog.js")
    stamp = m.group(1) or ""
    html = html[:m.start()] + "".join(f'<script src="data/catalog/{n}{stamp}"></script>' for n in names) + html[m.end():]
    (out / "index.html").unlink(); (out / "index.html").write_text(html, encoding="utf-8")

    files = [p for p in out.rglob("*") if p.is_file()]
    total, big = sum(p.stat().st_size for p in files) / 1e6, [p for p in files if p.stat().st_size > GITHUB_WARN_MB * 1e6]
    print(f"site: {len(files)} files, {total:.0f} MB in {out}; catalogue in {len(names)} pieces of "
          f"{', '.join(f'{(out / 'data' / 'catalog' / n).stat().st_size / 1e6:.0f}' for n in names)} MB")
    if big: print(f"WARNING: over {GITHUB_WARN_MB} MB (GitHub warns; it refuses 100 MB): " + ", ".join(str(p.relative_to(out)) for p in big))
    if total > PAGES_SITE_MB: print(f"WARNING: {total:.0f} MB is over GitHub Pages' {PAGES_SITE_MB} MB limit for a site")
    if name and (left := [str(p.relative_to(out)) for p in files if p.suffix in (".html", ".js", ".css", ".txt") and name in p.read_text(encoding="utf-8")]):
        sys.exit(f"{name} is still in the site: " + ", ".join(left))


if __name__ == "__main__":
    main()
