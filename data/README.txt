Data files of the Gaia DR4 planet-candidates web app (build 20261215175656, 2026-12-15 17:58 EST); index.html loads them from data/.
One subfolder per kind of data:

catalog/
  catalog.js: every star's columns; meta.js: the build (date, sample summary, settings). Both load with the page.
crossmatch/
  xmatch.js: NASA Exoplanet Archive and TOI matches; simbad.js: SIMBAD identifiers for the search box (loaded on first search).
archival_rv/
  rv.js: archival radial velocities; rvtl.js: when each RV archive observed each star.
multiple_orbits/
  multiple.js: Gaia's multiple-companion solutions and our two-companion fits.
epoch_astrometry/
  epoch_NNN.js: epoch astrometry with our fitted model and residuals, 80 stars per file. The catalogue gives each star's file number (column shard); the app loads that file when the star is opened. Numbers are reassigned at every build.
plot_background/
  background.js: known planets, field stars and noise curves drawn behind the plots.
