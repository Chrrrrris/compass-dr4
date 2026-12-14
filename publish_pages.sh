#!/usr/bin/env bash
# Publish a build of the web app on GitHub Pages:
#   ./publish_pages.sh <the built webapp folder>        (index.html, app.js, ..., data/; e.g. release_day/output/dr4/day1/webapp)
# 1. copies the build's code files (index.html, *.js, *.css) into this folder;
# 2. builds site/ with build_pages.py: the code and the data, the catalogue in pieces under GitHub's 50 MB file warning;
# 3. replaces the gh-pages branch on GitHub with site/ as a single commit, so the repository does not grow with each data update.
# GitHub Pages serves the new site a few minutes later. The code changes in this folder are then committed on main as usual.
set -euo pipefail
cd "$(dirname "$0")"
B="${1:?usage: ./publish_pages.sh <the built webapp folder>}"
[ -f "$B/index.html" ] && [ -f "$B/data/catalog/catalog.js" ] || { echo "$B is not a built webapp folder (index.html, data/catalog/catalog.js)" >&2; exit 1; }
find "$B" -maxdepth 1 -type f \( -name '*.html' -o -name '*.js' -o -name '*.css' \) -exec cp {} . \;
python3 build_pages.py --data "$B/data"
REMOTE="$(git remote get-url origin)"; NAME="$(git config user.name)"; EMAIL="$(git config user.email)"
cd site
git init -q -b gh-pages
git add -A
git -c user.name="$NAME" -c user.email="$EMAIL" commit -q -m "Site of build $(grep -o 'v=[0-9]*' index.html | head -1 | cut -c3-)"
echo "Pushing site/ to the gh-pages branch of $REMOTE (about 600 MB; a few minutes) ..."
git push -f -q "$REMOTE" gh-pages
cd ..
echo "Done: GitHub Pages serves the new site in a few minutes. Code changes to commit on main:"
git status --short
