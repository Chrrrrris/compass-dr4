# Gaia DR4 planet candidates (web app)

**Open it: https://chrrrrris.github.io/compass-dr4/**

A page for browsing a parent sample of 316,177 Gaia DR4 stars from the NSS parent sample, the exoplanet-pipeline (K1A0) table and
Gaia's exoplanet catalogue. Filter and plot the stars, open a star to see its orbit (and, for the 59,586 fitted stars, its
epoch astrometry), and export the selection as CSV. It runs entirely in your browser.

Use a desktop browser (Chrome, Firefox, Safari or Edge). The first visit downloads about 300 MB (the catalogue) and takes a little
while; the browser keeps it for later visits. The page uses about 1 GB of memory.

## Using it

The header's top right credits the app: created by [Le-Chris Wang](https://astrochriswang.com) and the Princeton Gaia DR4 team.

- **Search**: a star's name, any of its SIMBAD identifiers (HD, HIP, TIC, 2MASS, ...), its Gaia DR2, DR3 or DR4 source ID, or a TOI.
  Case and spaces don't matter.
- **Show** picks the sample (the parent sample or one of its three parts); **ⓘ** next to it says how the parent sample is cut from Gaia DR4.
- **Filters**: Gaia's selection criteria (shared, NSS and exoplanet-pipeline boxes, with buttons for Gaia's published lists), limits on
  brightness, host star and archival data, and Gaia's catalogue flags. Every filter reads a value published by Gaia or found by a
  cross-match; our orbit fits (Δχ², masses, K) appear in the colours, Table & plot and the star pages. The population
  plots show Gaia's catalogue orbits. **ⓘ** beside Color says which stars have Δχ²: those whose epoch astrometry the app holds (Gaia's exoplanet
  catalogue; the K1A0 loose table with M<sub>2,dark</sub> < 80 M<sub>Jup</sub> or gold; a cut on nss_two_body_orbit).
- **Table & plot**: choose columns, plot any two, and **Export CSV** (the ticked columns). Each star's Gaia DR2 and DR3 source IDs are
  the columns `dr2_source_id` and `dr3_source_id` under *Identifiers*; `source_id` is the DR4 ID. *Observable nights (Keck, La Silla)*
  gives each star's usable nights and date windows in Keck 2027A and 2027B and La Silla 2027A and 2027B (ESO Periods 119 and 120):
  at least 2 h at airmass ≤ 2 with the Sun below −12°.
- Both CSV exports (**CSV** next to the star count, all columns; **Export CSV** in Table & plot) start with `#` lines giving the
  download time (for example `26Dec14_1721`, local time, also in the file name, as in `gaia_dr4_selection_26Dec14_1721.csv`), the parent sample and every cut that selects the
  exported stars. A notice at the bottom right shows while the file is prepared and downloaded. Read the files with
  `pd.read_csv(f, comment='#')` or `Table.read(f, format='ascii.csv', comment='#')`.
- Click a star for its page: orbit, epoch astrometry, host star, cross-matches, archival RVs and observability. Drag the star's bar
  up to enlarge it over the plots, header and filters; ⤢ fills the window and restores the split.

## What is in this repository

- `main`: the app's code (`index.html`, `app.js`, `plot.js`, `style.css`, `night_tracks.js`, `astronomy-2.1.19.js`) and the two
  scripts that publish it.
- `gh-pages`: the published site, the code with its data (about 580 MB), as a single commit. GitHub Pages serves this branch.

The site's `data/` folder has one subfolder per kind of data (`data/README.txt` says what each file holds):

| Subfolder | Files | Holds |
|---|---|---|
| `catalog/` | `catalog_00.js` ... `catalog_06.js`, `meta.js` | every star's columns, in pieces under 50 MB; the build's date, sample summary and settings |
| `crossmatch/` | `xmatch.js`, `simbad.js` | NASA Exoplanet Archive and TOI matches; SIMBAD identifiers for the search box |
| `archival_rv/` | `rv.js`, `rvtl.js` | archival radial velocities; when each RV archive observed each star |
| `multiple_orbits/` | `multiple.js` | Gaia's multiple-companion solutions and our two-companion fits |
| `epoch_astrometry/` | `epoch_000.js` ... | epoch astrometry, fitted model and residuals, 80 stars per file (loaded when you open a star) |
| `plot_background/` | `background.js` | known planets, field stars and noise curves drawn behind the plots |

## Maintainer

After rebuilding the app with the release-day pipeline (`release_day/day1/d5_make_webapp.py`):
```bash
./publish_pages.sh <the built webapp folder>
```
It copies the build's code here, builds `site/` with `build_pages.py` and replaces the `gh-pages` branch with it. Then commit the code
changes on `main`. `build_pages.py`:
- splits the catalogue, which the pipeline writes as one 270 MB file (GitHub warns about files over 50 MB and refuses 100 MB), into
  pieces of whole columns that `index.html` loads in order;
- takes the project name that the team's build carries (`<meta name="application-name">` in `index.html`, also in the title and
  heading) out of the page, so the CSV header and file names carry none either, and stops if the name is left in any file of the site.
