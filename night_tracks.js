'use strict';

// Resolve 16:00 in the site's civil time. The window advances in elapsed UTC time.
function eveningStart(evening, timezone) {
  const wallTime = Date.parse(`${evening}T16:00:00Z`);
  const formatter = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hourCycle: 'h23', year: 'numeric',
    month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  let instant = wallTime;
  for (let j = 0; j < 3; j++) {
    const fields = Object.fromEntries(formatter.formatToParts(instant).filter(part => part.type !== 'literal').map(part => [part.type, Number(part.value)]));
    const local = Date.UTC(fields.year, fields.month - 1, fields.day, fields.hour, fields.minute, fields.second);
    instant += wallTime - local;
  }
  return instant;
}

function observingNightTracks(engine, evening, site, target, sunLimit, minAltitude) {
  const start = eveningStart(evening, site.timezone);
  const observer = new engine.Observer(site.lat, site.lon, site.height);
  const star = engine.Body.Star1;
  const distance = Number.isFinite(target.distancePc) && target.distancePc > 0 ? Math.max(1, target.distancePc * 3.26156) : 1e6;
  engine.DefineStar(star, target.ra / 15, target.dec, distance);
  const clock = Array.from({ length: 193 }, (_, j) => 16 + j / 12);
  const altitude = [], moonAltitude = [], sunAltitude = [], moonSeparation = [];
  for (const hour of clock) {
    const time = new Date(start + (hour - 16) * 3600000);
    const equator = body => engine.Equator(body, time, observer, true, true);
    const horizon = coord => engine.Horizon(time, observer, coord.ra, coord.dec).altitude;
    const targetEquator = equator(star), moonEquator = equator(engine.Body.Moon);
    altitude.push(horizon(targetEquator));
    moonAltitude.push(horizon(moonEquator));
    sunAltitude.push(horizon(equator(engine.Body.Sun)));
    moonSeparation.push(engine.AngleBetween(targetEquator.vec, moonEquator.vec));
  }
  const dark = sunAltitude.map(alt => alt <= sunLimit);
  const usable = altitude.map((alt, j) => alt >= minAltitude && dark[j]);
  const moonUp = moonAltitude.map(alt => alt >= 0);
  const visible = moonSeparation.filter((_, j) => usable[j] && moonUp[j]);
  return { start, clock, altitude, moonAltitude, moonSeparation, moonUp, dark,
           hasUsableTime: usable.some(Boolean), closestMoon: visible.length ? Math.min(...visible) : null };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { observingNightTracks, eveningStart };
