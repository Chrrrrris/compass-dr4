'use strict';
// ------------------------------------------------------------------ data
// catalog.js is compact (d5 pack_columns): decimals as integers x 10^META.scale[k], columns that are mostly null, '' or 0 as sparse
// index steps, repeated text as a dictionary. Decoded here into plain arrays; A(k) divides by the scale. Default names are rebuilt.
(() => { const n = CAT.source_id.length;
  const dec = (v, len) => {
    if (v === null || typeof v !== 'object' || Array.isArray(v)) return v;
    if ('$d' in v) { const d = v.$d, idx = dec(v.$i, len), o = new Array(idx.length); for (let i = 0; i < idx.length; i++) o[i] = d[idx[i]]; return o; }
    if ('$s' in v) { const o = new Array(len).fill(v.$z), vals = dec(v.$v, v.$s.length); let j = 0; for (let q = 0; q < v.$s.length; q++) { j += v.$s[q]; o[j] = vals[q]; } return o; }
    return v;
  };
  for (const k of Object.keys(CAT)) CAT[k] = dec(CAT[k], n);
  const pre = META.name_prefix; if (pre && CAT.name) for (let i = 0; i < n; i++) if (!CAT.name[i]) CAT.name[i] = pre + CAT.source_id[i];
})();
const SCALE = META.scale || {}, unscale = k => 10 ** (SCALE[k] || 0);
const N = CAT.source_id.length, num = k => { const s = unscale(k); return CAT[k] ? Float64Array.from(CAT[k], v => v === null ? NaN : +v / s) : new Float64Array(N).fill(NaN); };
const cache = {}, A = k => cache[k] || (cache[k] = num(k));
const $ = s => document.querySelector(s), el = (t, p = {}, ...c) => { const e = Object.assign(document.createElement(t), p); e.append(...c); return e; };
const deg = Math.PI / 180, fin = Number.isFinite;
const ramp = (() => { const st = [[0, [211, 231, 251]], [.3, [134, 193, 247]], [.58, [30, 144, 255]], [.82, [14, 87, 166]], [1, [6, 32, 63]]], n = 64, o = []; for (let i = 0; i < n; i++) { const u = i / (n - 1); let k = 0; while (k < st.length - 2 && u > st[k + 1][0]) k++; const f = (u - st[k][0]) / (st[k + 1][0] - st[k][0]); o.push('rgb(' + st[k][1].map((a, q) => Math.round(a + f * (st[k + 1][1][q] - a))).join(',') + ')'); } return o; })();
const COLORBY = {
  dchi2_scaled: { key: 'f_dchi2_scaled', label: 'Δ*χ*^{2}', text: 'Δχ², errors scaled to fit', help: 'Δχ² = χ²(single star) − χ²(star + one companion) with the DR4 errors, divided by the reduced χ² of the star + companion fit when that exceeds 1.', min: 20, max: 3000, ticks: [30, 100, 300, 1000, 3000] },
  dchi2: { key: 'f_dchi2', label: 'Δ*χ*^{2}', text: 'Δχ², DR4 errors', help: 'Δχ² = χ²(single star) − χ²(star + one companion), using the per-observation errors published in DR4.', min: 20, max: 3000, ticks: [30, 100, 300, 1000, 3000] },
  dchi2_lw: { key: 'f_dchi2_lw', label: 'Δ*χ*^{2}', text: 'Δχ², Lammers & Winn noise', help: 'Δχ² = χ²(single star) − χ²(star + one companion), using the noise of the Lammers & Winn (2026) simulations (46 μas per transit at G = 10). The proposal threshold Δχ² > 100 refers to this version.', min: 20, max: 3000, ticks: [30, 100, 300, 1000, 3000] },
  significance: { key: 'significance', label: 'Gaia significance', stat: 'Gaia significance', text: 'Gaia significance a₀/σ', help: 'Significance of Gaia\'s orbit: a₀ divided by its error, from the DR4 orbit table.', min: 5, max: 100, ticks: [5, 10, 20, 50, 100] },
  dbic_k0: { key: 'dbic_k0', label: 'Gaia ΔBIC_{K0}', stat: 'Gaia ΔBIC_K0', text: 'Gaia ΔBIC_K0 (K1A0 table)', help: 'Gaia\'s ΔBIC_K0 (nss_orbital_alternative_validation_criteria_k1_a0.dbic_k0; Ségransan et al., Table A.1): BIC of the best model without a Keplerian (with the tested acceleration and scan-angle terms) minus BIC of the K1A0 orbit; positive values favour the orbit, and the strict sample requires > 5. Defined for K1A0 (OrbitalAlternative) solutions, which for some stars differ from the orbit plotted.', min: 2, max: 1000, ticks: [2, 5, 20, 100, 1000] },
};
const isAsoi = i => /Gaia-ASOI/.test(CAT.gaia_candidate_id?.[i] || '');                       // Gaia's published astrometric candidates (exoplanet table)
const hasFit = META.n_fit > 0.3 * Math.max(1, Array.from({ length: N }, (_, i) => isAsoi(i)).filter(Boolean).length);          // before the epoch fits are ready, color by Gaia's significance
const FILTER_DEFAULTS = { archiveReview: false, arvInst: '', color: hasFit ? 'dchi2_scaled' : 'significance', set: CAT.in_exo_catalog ? 'exo' : 'parent', decmin: NaN, decmax: NaN, custom: null, customName: '' };
const S = { sel: -1, ...FILTER_DEFAULTS, limits: {}, flags: {}, followSite: 'mko', followUsableOnly: false };
const baseMask = new Uint8Array(N), mask = new Uint8Array(N), bin = new Int16Array(N), refs = { known: new Uint8Array(N), toi: new Uint8Array(N), rv: new Uint8Array(N) };
const cbar = () => { const c = COLORBY[S.color]; return { lut: ramp, label: c.label, min: c.min, max: c.max, ticks: c.ticks }; };
// the orbit that the population plots, their captions, the tooltips and the cross-match table show: Gaia's catalogue solution
// (our fits cover only the stars with epoch astrometry and appear on each star's page)
function orbit() {
  return { P: A('period'), e: A('eccentricity'), m: A('gaia_m2_p50'), lo: A('gaia_m2_p16'), hi: A('gaia_m2_p84'), k: A('gaia_k1_ms'), a: A('gaia_sma_au'), a0: A('a0_mas') };
}
const inSet = key => i => !CAT[key] || CAT[key][i] === 1 || CAT[key][i] === true;
const SETS = {                                                        // the parent sample and its parts (user, 11 Dec 2026)
  parent: ['Parent sample (NSS + exoplanet pipelines)', () => true], nss: ['NSS parent sample', inSet('in_nss_parent')],
  k1a0: ['Exoplanet-pipeline parent sample (K1A0, loose)', inSet('in_k1a0_parent')], exo: ['Gaia exoplanet catalogue (astrometric)', inSet('in_exo_catalog')],
};
// Every filter reads a value published by Gaia or found by a cross-match (user, 14 Dec 2026); our fits are shown, never filtered on.
const RANGES = [
  ['gmax', 'Gaia G ≤', 'max', () => A('g_mag')],
  ['vmax', 'TIC V ≤', 'max', () => A('tic_vmag'), 'Johnson V from the TIC for matched targets'],
  // host-star limits: the values the HR diagram and the metallicity panel (default source) plot; [key, label, direction, values, tooltip]
  ...[['teff', 'T<sub>eff</sub> (K)', () => A('teff'), 'Adopted Teff, as in the HR diagram: GSP-Spec (calibrated, else raw) for BP − RP ≤ 1.5, else GSP-Phot, else gaia_source, else ESP-UCD (teff_source names it)'],
    ['mg', 'M<sub>G</sub> (mag)', () => A('abs_g'), 'Absolute G as in the HR diagram: G + 5 log10(parallax / 100 mas) with the catalogue parallax, uncorrected for extinction'],
    ['mh', '[M/H] (dex)', () => A('mh'), 'Adopted [M/H], the default of the Mass and metallicity panel: GSP-Spec (calibrated, else raw), else GSP-Phot, else gaia_source (mh_source names it)']]
    .flatMap(([key, label, values, title]) => [[key + 'min', label + ' ≥', 'min', values, title], [key + 'max', label + ' ≤', 'max', values, title]]),
];
const catFlag = key => i => CAT[key]?.[i];
const FLAG_GROUPS = [
  ['Catalogue flags', [
    ['exo', 'In a Gaia exoplanet or RV table', catFlag('in_exo_tables')],
    ['transit', 'Gaia photometric transit', catFlag('gaia_transit')], ['dr3', 'Gaia DR3 ASOI', catFlag('dr3_asoi')],
    ['multi', 'Two-companion evidence', i => Boolean(multipleFor(i))],
    ['wd', 'White-dwarf candidate (K1A0)', catFlag('white_dwarf_candidate'), true],
  ]],
];
const flagState = value => value == null ? 'unknown' : value ? 'yes' : 'no';
// ------------------------------------------------------------------ Gaia's selection criteria (user, 11 Dec 2026)
// The parent sample unites the NSS parent (astrometric nss_masses rows with m2_lower < 0.1 Msun) and the exoplanet pipeline's K1A0 table.
// Criteria sit in three boxes: shared by both pipelines (orbit and host star), NSS-specific (nss_masses: Gaia Collaboration, Sozzetti et
// al. 2026, Sect. 2.2) and exoplanet-pipeline-specific (K1A0 validation table: Ségransan et al. 2026, Table 2 and Sects. 3.6, 4.1), with
// AND or OR between the two pipeline boxes. A pipeline branch passes a star of that pipeline's parent that passes the pipeline's box and
// the shared orbit limits on that pipeline's solution: Gaia's catalogue orbit for NSS, the K1A0 solution itself
// for K1A0 (k1a0_* columns, as strict and gold use). With one pipeline box set only its branch counts; with neither, the shared limits
// apply to the catalogue orbit. day1/gaia_rules.py and day1/gold_reproduction.py reproduce the published lists the presets aim at.
const ratio = (a, b) => cache[a + '/' + b] || (cache[a + '/' + b] = (() => { const x = A(a), y = A(b); return x.map((v, i) => v / y[i]); })());
const SHARED = [                                                      // [key, label, direction, NSS values (orbit), K1A0 values, title]
  ['pmin', 'Period (d) ≥', 'min', () => A('period'), () => A('k1a0_period'), 'Orbital period of every solution, strict or loose: Gaia’s catalogue orbit for NSS, the K1A0 solution for the exoplanet pipeline (gold: 300 d)'],
  ['pmax', 'Period (d) &lt;', 'lt', () => A('period'), () => A('k1a0_period'), 'Orbital period, as above (gold: 3000 d)'],
  ['plx', 'ϖ (mas) &gt;', 'gt', () => A('parallax'), () => A('k1a0_parallax'), 'Parallax of the orbit solution (catalogue: orbit parallax, else gaia_source). Gold: 5 mas, i.e. d < 200 pc'],
  ['plxsnr', 'ϖ/σ<sub>ϖ</sub> &gt;', 'gt', () => ratio('parallax', 'parallax_error'), () => ratio('k1a0_parallax', 'k1a0_parallax_error'), 'parallax / parallax_error of the orbit solution (strict: 5; gold: 10)'],
  ['asnr', 'a₀/σ<sub>a₀</sub> &gt;', 'gt', () => A('significance'), () => A('k1a0_a0_snr'), 'semi_major_axis / semi_major_axis_error (the significance of an astrometric orbit; strict: 2)'],
  ['grmin', 'G − G<sub>RP</sub> ≥', 'min', () => A('g_rp'), () => A('k1a0_g_rp'), 'G − G_RP: gaia_source for NSS, all_source_photometry.g_rp for K1A0 (gold: 0.52, the G9 edge)'],
  ['grmax', 'G − G<sub>RP</sub> &lt;', 'lt', () => A('g_rp'), () => A('k1a0_g_rp'), 'G − G_RP, as above (gold: 1.02, the M1.5 edge)'],
  ['teffgs', 'T<sub>eff</sub> GSP-Spec ≥ (K)', 'min', () => A('teff_gspspec'), () => A('teff_gspspec'), 'teff_gspspec from ap_rvs, uncalibrated (gold: 3750 K)'],
];
const NS0 = { m2lo: NaN, pexo: NaN, plow: NaN, m2up: NaN, pub: '' }, NS = { ...NS0 };
const KS0 = { wmin: NaN, wmax: NaN, fapmax: NaN, dbicmin: NaN, gate: '', t4: '', pdarkgt: NaN, pdark: NaN, cbright: NaN, m2min: NaN, m2max: NaN, pub: '', strict: '', gold: '' }, KS = { ...KS0 };
const SX0 = { gsp: '', op: 'or' }, SX = { ...SX0 };
const NSS_RULE = { m2lo: 30, pexo: 0.1, plow: 0.5, m2up: 30 }, SZ_ROUTE = ['ExoProba', 'LowmassProba', 'M2Upper'];
const ASOI = { wmin: 500, wmax: 2500, pdarkgt: 0.5, cbright: 0.1, m2min: 0, m2max: 30 }, BDASOI = { ...ASOI, m2min: 30, m2max: 100 };
const STRICT_SH = { plxsnr: 5, asnr: 2 }, STRICT_K = { fapmax: 0.01, dbicmin: 5 };
const GOLD_SH = { pmin: 300, pmax: 3000, plx: 5, plxsnr: 10, asnr: 2, grmin: 0.52, grmax: 1.02, teffgs: 3750 };
const GOLD_K = { ...STRICT_K, gate: 'yes', t4: 'no', pdark: 0.9, cbright: 0.1, m2max: 120 };
const PRESETS = {                                                     // [button, title, criteria]; small: shown in the K1A0 box
  catalogue: ['Gaia exoplanet catalogue', 'Gaia’s astrometric exoplanet candidates: the NSS criterion OR the Gaia-ASOI rule (origin PDark). The catalogue’s other 8 stars have origin “Gaia DR3” (7) or “KnownOrbit” (1).', { ns: NSS_RULE, ks: ASOI, op: 'or' }],
  nss: ['NSS exoplanet criterion', 'm2_lower < 30 M_Jup and (P_exo > 0.1 or P_low > 0.5 or m2_upper < 30 M_Jup) on the astrometric nss_masses rows (Sozzetti et al. 2026, Sect. 2.2)', { ns: NSS_RULE }],
  strict: ['Strict', 'K1A0 strict sample (Ségransan et al. 2026, Table 2): ϖ/σ > 5, a₀/σ > 2, FAP₀ < 0.01 (a missing FAP passes), ΔBIC_K0 > 5', { sh: STRICT_SH, ks: STRICT_K }],
  gold: ['Gold', 'Gold sample (Sect. 4.1): strict, G9–M1.5 hosts (0.52 ≤ G − G_RP < 1.02) with quality GSP-Spec metallicities, not tier T4, P_dark ≥ 0.9, C_bright < 0.1, ϖ > 5 mas, ϖ/σ > 10, M₂,dark < 120 M_Jup, 300 ≤ P < 3000 d', { sh: GOLD_SH, sx: { gsp: 'yes' }, ks: GOLD_K }],
  goldp: ['Gold exoplanet candidates', 'Gold sample with M₂,dark < 13 M_Jup: the 566 giant planets of Sect. 4.1', { sh: GOLD_SH, sx: { gsp: 'yes' }, ks: { ...GOLD_K, m2max: 13 } }],
  asoi: ['Gaia-ASOI rule', '(strict, or a loose solution with 500 ≤ P < 2500 d) and P_dark > 0.5 and C_bright < 0.1 and M₂,dark < 30 M_Jup (Sect. 3.6)', { ks: ASOI }, true],
  bdasoi: ['Gaia-BDASOI rule', 'As Gaia-ASOI with 30 ≤ M₂,dark < 100 M_Jup', { ks: BDASOI }, true],
};
const critN = R => Object.entries(R).filter(([k, v]) => k !== 'op' && (typeof v === 'number' ? fin(v) : Boolean(v))).length;
const sharedOn = () => SHARED.filter(([k]) => fin(S.limits[k])).length + critN(SX);
const nullableFlag = (key, i) => { const v = CAT[key]?.[i]; return v == null ? null : Boolean(v); };
const yesNo = value => value ? 'yes' : 'no';
const inNss = inSet('in_nss_parent'), inK1 = inSet('in_k1a0_parent');
const szPublished = i => String(CAT.exo_origin?.[i] || '').split(';').some(s => SZ_ROUTE.includes(s.trim()));
const k1Published = i => String(CAT.k1a0_candidate_id?.[i] || '').replace(/-\d+$/, '');
const critMask = new Uint8Array(N);
function nsPass(i) {
  if (fin(NS.m2lo) && !(A('nssm_m2_lower')[i] < NS.m2lo)) return false;
  const alt = [];
  if (fin(NS.pexo)) alt.push(A('nssm_exoplanet_candidate_hrd_proba')[i] > NS.pexo);
  if (fin(NS.plow)) alt.push(A('nssm_lowmass_candidate_hrd_proba')[i] > NS.plow);
  if (fin(NS.m2up)) alt.push(A('nssm_m2_upper')[i] < NS.m2up);
  if (alt.length && !alt.some(Boolean)) return false;
  return !NS.pub || (NS.pub === 'yes') === szPublished(i);
}
function ksPass(i) {
  const strict = nullableFlag('strict_sample', i);
  if (strict == null) return false;                                     // no K1A0 solution
  if (fin(KS.wmin) || fin(KS.wmax)) { const P = A('k1a0_period')[i]; if (!strict && ((fin(KS.wmin) && !(P >= KS.wmin)) || (fin(KS.wmax) && !(P < KS.wmax)))) return false; }
  if (fin(KS.fapmax)) { const f = A('periodogram_log10fap')[i]; if (fin(f) && !(f < Math.log10(KS.fapmax))) return false; }   // a missing FAP passes, as in strict_sample
  if (fin(KS.dbicmin) && !(A('dbic_k0')[i] > KS.dbicmin)) return false;
  if (KS.gate && yesNo(fin(A('p_dark')[i])) !== KS.gate) return false;
  if (KS.t4 && yesNo((CAT.tier?.[i] || '') === 'T4') !== KS.t4) return false;
  if (fin(KS.pdarkgt) && !(A('p_dark')[i] > KS.pdarkgt)) return false;
  if (fin(KS.pdark) && !(A('p_dark')[i] >= KS.pdark)) return false;
  if (fin(KS.cbright) && !(A('c_bright')[i] < KS.cbright)) return false;
  if (fin(KS.m2min) && !(A('m2_dark')[i] >= KS.m2min)) return false;
  if (fin(KS.m2max) && !(A('m2_dark')[i] < KS.m2max)) return false;
  if (KS.pub) { const p = k1Published(i); if (KS.pub === 'none' ? p : p !== KS.pub) return false; }
  if (KS.strict && yesNo(strict) !== KS.strict) return false;
  if (KS.gold && yesNo(nullableFlag('gold_sample', i)) !== KS.gold) return false;
  return true;
}
let SHV = [], ON = { n: false, k: false };
function prepareCriteria() {                                          // once per applyFilter: the shared limits that are set, with both value arrays
  const o = orbit(); SHV = SHARED.filter(([k]) => fin(S.limits[k])).map(([k, , d, nv, kv]) => [S.limits[k], d, nv(o), kv()]);
  ON = { n: critN(NS) > 0, k: critN(KS) > 0 };
  return ON.n || ON.k || SHV.length > 0 || Boolean(SX.gsp);
}
const cmp = (v, lim, d) => d === 'min' ? v >= lim : d === 'lt' ? v < lim : d === 'gt' ? v > lim : v <= lim;
const shPass = (i, k1) => SHV.every(([lim, d, nv, kv]) => cmp((k1 ? kv : nv)[i], lim, d)) && (!SX.gsp || yesNo(CAT.gspspec_quality?.[i] === 1) === SX.gsp);
function critPass(i) {
  if (!ON.n && !ON.k) return shPass(i, false);
  const bN = () => inNss(i) && shPass(i, false) && nsPass(i), bK = () => inK1(i) && shPass(i, true) && ksPass(i);
  if (!ON.k) return bN();
  if (!ON.n) return bK();
  return SX.op === 'and' ? bN() && bK() : bN() || bK();
}
const PUBLISHED = [                                                   // Gaia's published lists, to compare with the criteria
  ['Gaia exoplanet catalogue', i => CAT.in_exo_catalog?.[i] === 1],
  ['its NSS route (origins ExoProba, LowmassProba, M2Upper)', szPublished],
  ['Gaia-ASOI', i => k1Published(i) === 'Gaia-ASOI'], ['Gaia-BDASOI', i => k1Published(i) === 'Gaia-BDASOI'],
  ['strict_sample', i => CAT.strict_sample?.[i] === 1], ['gold_sample', i => CAT.gold_sample?.[i] === 1],
  ['gold with M₂,dark < 13 M<sub>Jup</sub>', i => CAT.gold_sample?.[i] === 1 && A('m2_dark')[i] < 13],
];
let PUB_TOTALS = null;
function critNote(on) {
  const note = $('#crit-note'); if (!note) return;
  PUB_TOTALS ??= PUBLISHED.map(([, f]) => { let n = 0; for (let i = 0; i < N; i++) if (f(i)) n++; return n; });
  if (!on) { note.innerHTML = `Gaia’s published lists in this parent sample: ${PUBLISHED.map(([name], j) => `${name} ${PUB_TOTALS[j].toLocaleString()}`).join(', ')}. The buttons fill in the criteria that reproduce them.`; return; }
  let n = 0; const both = PUBLISHED.map(() => 0);
  for (let i = 0; i < N; i++) if (critMask[i]) { n++; for (let j = 0; j < PUBLISHED.length; j++) if (PUBLISHED[j][1](i)) both[j]++; }
  note.innerHTML = `<b>${n.toLocaleString()} stars of the parent sample meet the criteria.</b> Of Gaia’s published lists they hold `
    + PUBLISHED.map(([name], j) => `${name} ${both[j].toLocaleString()} of ${PUB_TOTALS[j].toLocaleString()}`).join('; ') + '.';
}
function applyFilter() {
  const critOn = prepareCriteria();
  const f = SETS[S.set][1], o = orbit(), dec = A('dec');
  const bounds = RANGES.filter(([key]) => fin(S.limits[key])).map(
    ([key, , direction, values, , possible]) => [values(o), S.limits[key], direction, possible?.(o)]);
  const flags = FLAG_GROUPS.flatMap(([, entries]) => entries).filter(([key]) => S.flags[key]);
  const passes = (v, limit, d) => d === 'min' ? v >= limit : d === 'lt' ? v < limit : v <= limit;
  const hasSpectrumLimit = bounds.some(([, , , possible]) => possible);
  const contradictoryLimits = Math.ceil(S.limits.arvspectramin) >= Math.ceil(S.limits.arvspectralt);
  const reviewMode = Boolean(hasSpectrumLimit && S.archiveReview);
  let n = 0, nReview = 0;
  for (let i = 0; i < N; i++) {
    const decOk = !(fin(S.decmin) && !(dec[i] > S.decmin)) && !(fin(S.decmax) && !(dec[i] < S.decmax));
    const crit = critOn ? critPass(i) : true; critMask[i] = crit ? 1 : 0;
    const eligible = f(i) && decOk && !contradictoryLimits && crit &&
      bounds.every(([values, limit, direction, possible]) => passes((possible || values)[i], limit, direction)) &&
      flags.every(([key, , value]) => flagState(value(i)) === S.flags[key]) && 
      (!S.arvInst || arvHas(i, S.arvInst));
    const uncertain = Boolean(eligible && bounds.some(([values, limit, direction, possible]) =>
      possible && !passes(values[i], limit, direction)));
    baseMask[i] = Number(Boolean(eligible && uncertain === reviewMode));
    const passesLists = Boolean(eligible && (!S.custom || S.custom(i)));
    if (uncertain && passesLists) nReview++;
    const ok = baseMask[i] && passesLists ? 1 : 0;
    mask[i] = ok; n += ok; refs.known[i] = ok && CAT.known_host[i] ? 1 : 0; refs.toi[i] = ok && CAT.toi_live[i] ? 1 : 0; refs.rv[i] = ok && arvMeasured(i) ? 1 : 0;
  }
  S.n = n; S.psize = n > 4000 ? 2.5 : n > 1500 ? 3.1 : n > 300 ? 3.7 : 4.4;
  const c = COLORBY[S.color], v = A(c.key), a = Math.log10(c.min), b = Math.log10(c.max); for (let i = 0; i < N; i++) bin[i] = fin(v[i]) && v[i] > 0 ? Math.max(0, Math.min(63, Math.floor((Math.log10(v[i]) - a) / (b - a) * 63.99))) : -1;
  let nv = 0; { const v = A(COLORBY[S.color].key); for (let i = 0; i < N; i++) if (mask[i] && fin(v[i])) nv++; } S.nMissing = n - nv;
  $('#count').textContent = `${n.toLocaleString()} of ${N.toLocaleString()} stars`;
  const review = $('#archive-review');
  if (review) {
    review.hidden = !nReview && !reviewMode;
    review.textContent = reviewMode ? 'Back to confirmed results' : `Review ${nReview.toLocaleString()} uncertain ${nReview === 1 ? 'star' : 'stars'}`;
  }
  const active = bounds.length + flags.length + (critOn ? sharedOn() + critN(NS) + critN(KS) : 0) + Number(fin(S.decmin)) + Number(fin(S.decmax)); critNote(critOn);
  $('#active-filters').textContent = active ? `${active} active` : '';
  const statistic = c.stat || 'Δχ²';
  $('#colhelp').innerHTML = c.help + (S.nMissing > 0 ? ` <b>${S.nMissing.toLocaleString()} of ${n.toLocaleString()} selected stars have no ${statistic} value. Open circles mark these stars where both axes have data.</b>` : '');
  $('#chip').style.display = S.custom ? 'inline-block' : 'none'; $('#chip').textContent = S.customName + '  ✕'; refresh(); tpRefresh();
}
// A spectrum holding and a usable velocity can describe the same spectroscopic visit.
const arvInsts = i => ((CAT.archive_instruments || [])[i] || '').split('|').filter(Boolean);
const arvHas = (i, instrument) => arvInsts(i).includes(instrument);
const arvMeasured = i => CAT.archive_rvs ? archiveRvs()[i] > 0 : Boolean(CAT.has_rv_archive[i]);
let ARV_FAMILIES = null;
const arvFamilies = () => ARV_FAMILIES ??= [...new Set(Array.from({ length: N }, (_, i) => arvInsts(i)).flat())].sort();
let ARV_RV_COUNTS, SPECTRA_LOW, SPECTRA_HIGH;
const archiveRvs = () => ARV_RV_COUNTS ??= A('archive_rvs').map(n => n || 0);
const spectraLow = () => SPECTRA_LOW ??= A('archive_spectra_min').map(n => n || 0);
const spectraHigh = () => SPECTRA_HIGH ??= A('archive_spectra_max').map(n => n || 0);
const spectrumRange = (lo, hi) => lo === hi ? String(lo) : `${lo}–${hi}`;
const archiveSpectrumText = i => spectrumRange(spectraLow()[i], spectraHigh()[i]);
const spectrumHelp = 'Confirmed spectroscopic observations from the archives, including visits documented by published RVs. Review appears when possible duplicates make the threshold uncertain.';
RANGES.push(
  ['arvnrvmin', 'Archival RVs ≥', 'min', archiveRvs, 'Usable measured velocities, including published RV series'],
  ['arvnrvlt', 'Archival RVs <', 'lt', archiveRvs, 'Usable measured velocities, including published RV series'],
  ['arvspectramin', 'Archival spectra ≥', 'min', spectraLow, spectrumHelp, spectraHigh],
  ['arvspectralt', 'Archival spectra <', 'lt', spectraHigh, spectrumHelp, spectraLow],
);
// ------------------------------------------------------------------ helpers for the panels
const PANELS = []; let letter = 0;
const tipStar = i => { const o = orbit(), c = COLORBY[S.color], v = A(c.key)[i]; return `<b>${CAT.name[i]}</b><br>G = ${f2(A('g_mag')[i], 2)}, P = ${f2(o.P[i], 0)} d, M = ${f2(o.m[i], 1)} M<sub>Jup</sub><br>${c.text.split(' (')[0]} = ${f2(v, v > 50 ? 0 : 1)}` + (CAT.nea_host[i] ? `<br>known host: ${CAT.nea_host[i]}` : '') + (CAT.toi_names[i] ? `<br>${CAT.toi_names[i]} (${CAT.toi_disp[i]})` : ''); };
const f2 = (v, d = 2) => fin(v) ? (v < 0 ? '−' : '') + Math.abs(v).toFixed(d) : '–';
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function downloadCsv(filename, headers, rows) {
  const field = value => value == null || typeof value === 'number' && !fin(value) ? '' : `"${String(value).replace(/"/g, '""')}"`;
  const lines = [headers, ...rows].map(row => row.map(field).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([lines], { type: 'text/csv;charset=utf-8' }));
  const link = el('a', { href: url, download: filename });
  document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function cand(x, y, extra = {}) { return Object.assign({ type: 'pts', x, y, bin, lut: ramp, mask, size: S.psize, pick: true, stroke: 'rgba(0,0,0,.55)', lw: .5, legend: false, marg: true }, extra); }      // marg: counted by the marginal histograms (plot spec marg)
function rings(x, y, hasMissing = S.nMissing > 0) { return hasMissing ? [{ type: 'pts', x: [], y: [], shape: 'circle', fill: 'none', stroke: '#222', lw: 1.3, size: 4, name: 'No ' + COLORBY[S.color].label }] : []; }      // legend entry for stars without a value
function selLayer(x, y, i = S.sel, extra = {}) { if (i < 0) return []; return [Object.assign({ type: 'pts', x: [x[i]], y: [y[i]], idx: [i], shape: 'star', fill: COL.red, stroke: '#000', lw: 1, size: 10, legend: false, pick: true }, extra)]; }
const pct = (arr, q, m) => { const v = []; for (let i = 0; i < arr.length; i++) if ((!m || m[i]) && fin(arr[i])) v.push(arr[i]); if (!v.length) return NaN; v.sort((a, b) => a - b); return v[Math.min(v.length - 1, Math.max(0, Math.round(q * (v.length - 1))))]; };
const pick = i => { if (Number.isInteger(i) && i >= 0 && i < N) select(i); };
function panel(sec, id, name, caption, build, opt = {}) { PANELS.push({ sec, id, name, caption, build, opt }); }
const starBG = () => BG.stars, teffRange = () => [Math.min(3000, pct(A('teff'), .002) - 150) || 2600, Math.min(11000, Math.max(7000, pct(A('teff'), .997) + 200))];

// ------------------------------------------------------------------ population panels
panel('Population', 'hr', 'Host stars', () => {
  const t = A('teff'); let nt = 0, n = 0; for (let i = 0; i < N; i++) if (mask[i]) { n++; if (!fin(t[i])) nt++; }
  return `<b>Host stars.</b> Grey: Gaia DR3 stars within 100 pc. Candidates colored by detection significance. T<sub>eff</sub>: GSP-Spec, else GSP-Phot (BP − RP > 1.5: GSP-Phot), for the catalogue and the grey stars. ${nt ? `${nt} of ${n} have no Gaia T<sub>eff</sub>` : ''}`;
}, p => {
  const sel = p.select('x', [['teff', 'Teff'], ['bp_rp', 'BP − RP']]); const b = starBG();
  const pl = p.plot({ marg: true, cbar, legendPos: 'bl', x: { label: '*T*_{eff} (K)', rev: true, range: () => sel.value === 'teff' ? teffRange() : [0.2, 4.2] }, y: { label: '*M*_{G} (mag)', rev: true, range: [-0.5, 15.5] }, onPick: pick, tip: tipStar });
  let last = 'teff'; const up = () => { const k = sel.value, X = A(k), Y = A('abs_g'); if (k !== last) { pl.spec.x.label = k === 'teff' ? '*T*_{eff} (K)' : '*G*_{BP} − *G*_{RP} (mag)'; pl.spec.x.rev = k === 'teff'; last = k; pl.home(); } pl.setLayers([{ type: 'pts', x: k === 'teff' ? b.teff : b.bprp, y: b.mg, fill: COL.grey, size: 1.05, name: 'Stars within 100 pc', alpha: .75, legendFill: COL.grey }, cand(X, Y), ...rings(X, Y), ...selLayer(X, Y)]); }; sel.onchange = up; return up;
});
function planetBG(yk) { const p = BG.planets, x = [], y = []; for (let i = 0; i < p.P.length; i++) if (p[yk][i] !== null && p.P[i] !== null) { x.push(p.P[i]); y.push(p[yk][i]); } return [{ type: 'pts', x, y, fill: '#C3C7CB', size: 1.8, alpha: .9, name: 'Known planets (NASA Exoplanet Archive)', legendFill: '#C3C7CB', bg: true, pick: false }]; }
const tipAny = (i, l) => l && l.bg ? (() => { const p = BG.planets, q = -1 - i; return `${p.name[q]}<br>P = ${f2(p.P[q], p.P[q] < 10 ? 2 : 0)} d` + (p.m[q] !== null ? `, ${p.msini[q] ? 'M sin i' : 'M'} = ${f2(p.m[q], p.m[q] < 1 ? 2 : 1)} M<sub>Jup</sub>` : '') + (p.e[q] !== null ? `, e = ${f2(p.e[q], 2)}` : ''); })() : tipStar(i);
function orbitCoverage(period, quantity, logQuantity = false) {
  let count = 0;
  for (let i = 0; i < N; i++) {
    if (mask[i] && fin(period[i]) && period[i] > 0 && fin(quantity[i]) && (!logQuantity || quantity[i] > 0)) count++;
  }
  return `${count.toLocaleString()} of ${S.n.toLocaleString()} selected stars have both values from the Gaia catalogue.`;
}
function populationOrbitRange(key, defaults) {
  if (S.set !== 'parent') return defaults;
  let [lo, hi] = defaults;
  for (const value of orbit()[key]) {
    if (fin(value) && value > 0) {
      lo = Math.min(lo, value);
      hi = Math.max(hi, value);
    }
  }
  return [lo < defaults[0] ? lo / 1.1 : lo, hi > defaults[1] ? hi * 1.1 : hi];
}
function resetOnFullOrbitView(plot) {
  let view;
  return () => {
    const next = S.set === 'parent';
    if (view !== next) {
      view = next;
      plot.view = null;
    }
  };
}
panel('Population', 'mp', 'Mass and period', () => {
  const { P, m } = orbit();
  return `<b>Companion mass and period.</b> ${orbitCoverage(P, m, true)} Grey points show known planets from the NASA Exoplanet Archive using mass or <i>M</i> sin <i>i</i>. The dashed line marks 13 M<sub>Jup</sub> and the dotted line marks the DR4 time span.`;
}, p => {
  const pl = p.plot({ marg: true, cbar, legendPos: 'bl', x: { label: 'Orbital period (d)', log: true, range: () => populationOrbitRange('P', [1, 2e4]) },
    y: { label: 'Companion mass (*M*_{Jup})', log: true, range: () => populationOrbitRange('m', [.02, 60]) }, onPick: pick, tip: tipAny });
  const bg = planetBG('m'), resetRange = resetOnFullOrbitView(pl);
  return () => { const o = orbit(); resetRange(); pl.setLayers([...bg, { type: 'h', at: [13], dash: [7, 4], legend: false }, { type: 'v', at: [2005], dash: [2, 4], legend: false }, cand(o.P, o.m, S.n <= 250 ? { eyb: [o.lo, o.hi], errColor: 'rgba(0,0,0,.45)', errLw: .8, cap: 0 } : {}), ...rings(o.P, o.m), ...selLayer(o.P, o.m)]); };
});
panel('Population', 'ep', 'Eccentricity and period', () => {
  const { P, e } = orbit();
  return `<b>Eccentricity and period.</b> ${orbitCoverage(P, e)} Grey points show known planets.`;
}, p => {
  const pl = p.plot({ marg: true, cbar, legendPos: 'tl', x: { label: 'Orbital period (d)', log: true, range: () => populationOrbitRange('P', [1, 2e4]) },
    y: { label: 'Eccentricity', range: [0, 1] }, onPick: pick, tip: tipAny });
  const bg = planetBG('e'), resetRange = resetOnFullOrbitView(pl);
  return () => { const o = orbit(); resetRange(); pl.setLayers([...bg, { type: 'v', at: [2005], dash: [2, 4], legend: false }, cand(o.P, o.e), ...rings(o.P, o.e), ...selLayer(o.P, o.e)]); };
});
const metallicityLabels = { adopted: 'Adopted [M/H]', phot: 'GSP-Phot [M/H]', spec: 'GSP-Spec [M/H]' };
let metallicitySource = 'adopted';
function metallicityValues() {
  if (metallicitySource === 'phot') return A('mh_gspphot');
  if (metallicitySource === 'adopted') return A('mh');
  if (!cache.gspSpecMetallicity) {
    const calibrated = A('mh_gspspec_calib'), raw = A('mh_gspspec');
    cache.gspSpecMetallicity = calibrated.map((value, i) => fin(value) ? value : raw[i]);
  }
  return cache.gspSpecMetallicity;
}
panel('Population', 'metallicity', 'Mass and metallicity', () => {
  const x = metallicityValues(), { m } = orbit(); let count = 0;
  for (let i = 0; i < N; i++) if (mask[i] && fin(x[i]) && m[i] > 0) count++;
  return `<b>Companion mass and host metallicity.</b> ${count.toLocaleString()} of ${S.n.toLocaleString()} selected stars have both values. The vertical line marks solar metallicity and the horizontal line marks 13 M<sub>Jup</sub>.`;
}, p => {
  const source = p.select('Metallicity source', Object.entries(metallicityLabels));
  source.setAttribute('aria-label', 'Metallicity source');
  const pl = p.plot({ marg: true, cbar, legendPos: 'bl', x: { label: 'Host [M/H] (dex)', range: () => p.xRange || [-3, 1] }, y: { label: 'Companion mass (*M*_{Jup})', log: true, range: () => p.yRange || [.02, 60] },
    onPick: pick, tip: i => tipStar(i) + `<br>${metallicityLabels[metallicitySource]} = ${f2(metallicityValues()[i], 2)} dex${metallicitySource === 'adopted' && CAT.mh_source[i] ? ` (${CAT.mh_source[i]})` : ''}` });
  const resetRange = resetOnFullOrbitView(pl);
  const update = () => {
    const x = metallicityValues(), { m, lo, hi } = orbit();
    const all = S.set === 'parent';
    let minX = 0, maxX = 0, minMass = 13, maxMass = 13;
    for (let i = 0; i < N; i++) {
      if ((all || mask[i]) && fin(x[i]) && m[i] > 0) {
        minX = Math.min(minX, x[i]); maxX = Math.max(maxX, x[i]);
        minMass = Math.min(minMass, m[i]); maxMass = Math.max(maxMass, m[i]);
      }
    }
    p.xRange = [minX - .1, maxX + .1]; p.yRange = [minMass / 1.25, maxMass * 1.25];
    resetRange();
    const errors = S.n <= 250 ? { eyb: [lo, hi], errColor: 'rgba(0,0,0,.45)', errLw: .8, cap: 0 } : {};
    pl.setLayers([{ type: 'v', at: [0], width: 1.2, dash: [2, 4], legend: false }, { type: 'h', at: [13], dash: [7, 4], legend: false }, cand(x, m, errors), ...rings(x, m), ...selLayer(x, m)]);
  };
  source.onchange = () => { metallicitySource = source.value; pl.view = null; refresh(); };
  return update;
});
panel('Population', 'gt', 'Magnitude and temperature', () => `<b>Brightness and temperature of the hosts.</b> Dashed: NEID and HARPS magnitude limits (<i>G</i> = ${META.config.neid.g_max} and ${META.config.harps.g_max}).`, p => {
  const sel = p.select('x', [['teff', 'Teff'], ['bp_rp', 'BP − RP']]), pl = p.plot({ marg: true, cbar, legendPos: 'bl', x: { label: '*T*_{eff} (K)', rev: true, range: () => sel.value === 'teff' ? teffRange() : [0, 4.2] }, y: { label: '*G* (mag)', rev: true, range: () => [Math.min(4, pct(A('g_mag'), .002) - .3), Math.min(19, pct(A('g_mag'), .998) + .4)] }, onPick: pick, tip: tipStar });
  let last = 'teff'; const up = () => { const k = sel.value, X = A(k), Y = A('g_mag'); if (k !== last) { pl.spec.x.label = k === 'teff' ? '*T*_{eff} (K)' : '*G*_{BP} − *G*_{RP} (mag)'; pl.spec.x.rev = k === 'teff'; last = k; pl.home(); } pl.setLayers([{ type: 'h', at: [META.config.neid.g_max, META.config.harps.g_max], dash: [7, 4], legend: false }, cand(X, Y), ...rings(X, Y), ...selLayer(X, Y)]); }; sel.onchange = up; return up;
});
// ---- sky map (Mollweide, RA increasing to the left, centre 12 h)
function moll(ra, dec) { let l = ((ra - 180 + 540) % 360 - 180) * deg, s = Math.PI * Math.sin(dec * deg), t = dec * deg; if (Math.abs(dec) > 89.9) t = Math.sign(dec) * Math.PI / 2; else for (let k = 0; k < 30; k++) { const f = 2 * t + Math.sin(2 * t) - s, g = 2 + 2 * Math.cos(2 * t); const d = f / Math.max(g, 1e-9); t -= d; if (Math.abs(d) < 1e-10) break; } return [-2 * Math.SQRT2 / Math.PI * l * Math.cos(t), Math.SQRT2 * Math.sin(t)]; }
const sky = (() => { const x = new Float64Array(N), y = new Float64Array(N), r = A('ra'), d = A('dec'); for (let i = 0; i < N; i++) { const q = fin(r[i]) ? moll(r[i], d[i]) : [NaN, NaN]; x[i] = q[0]; y[i] = q[1]; } return { x, y }; })();
const skyCurve = pts => { const x = [], y = []; for (const [r, d] of pts) { const q = moll(r, d); x.push(q[0]); y.push(q[1]); } return { x, y }; };
const galToEq = (l, b) => { const M = [[-0.0548755604, 0.4941094279, -0.8676661490], [-0.8734370902, -0.4448296300, -0.1980763734], [-0.4838350155, 0.7469822445, 0.4559837762]], v = [Math.cos(b * deg) * Math.cos(l * deg), Math.cos(b * deg) * Math.sin(l * deg), Math.sin(b * deg)], e = [0, 1, 2].map(k => M[k][0] * v[0] + M[k][1] * v[1] + M[k][2] * v[2]); return [((Math.atan2(e[1], e[0]) / deg) + 360) % 360, Math.asin(e[2]) / deg]; };
const eclToEq = l => { const e = 23.4393 * deg, s = Math.sin(l * deg); return [((Math.atan2(s * Math.cos(e), Math.cos(l * deg)) / deg) + 360) % 360, Math.asin(Math.sin(e) * s) / deg]; };
const landmarks = META.galaxy?.landmarks || [];
function cloudProbabilities(i) {
  return [['LMC', 'probability_lmc'], ['SMC', 'probability_smc']].flatMap(([name, key]) => {
    const p = CAT[key]?.[i];
    if (!fin(p)) return [];
    return [`${name} ${p < 0.0001 ? '&lt;0.01' : f2(100 * p, 2)}%`];
  });
}
function positionTip(i) {
  const l = A('gal_l')[i], b = A('gal_b')[i], distance = A('gal_distance')[i];
  const angles = fin(l) && fin(b) ? `<br>Galactic ℓ = ${f2(l, 1)}°, b = ${f2(b, 1)}°` : '';
  return tipStar(i) + angles + (fin(distance) ? `<br>Distance from Sun ${f2(distance, 3)} kpc` : '');
}
panel('Population', 'sky', 'Sky map', () => `<b>Sky positions</b> in equatorial coordinates. The solid line marks the celestial equator and the dashed line marks the relaxed NEID limit at Dec −20°.`, p => {
  const pl = p.plot({ cbar, noFrame: true, equal: true, legendPos: 'out', pad: { l: 8, t: 22, b: 8 }, x: { range: [-2.95, 2.95] }, y: { range: [-1.5, 1.5] }, onPick: pick, tip: positionTip });
  const seq = (n, f) => Array.from({ length: n }, (_, k) => f(k / (n - 1))), g = [], T = [];
  for (const d of [-60, -30, 30, 60]) g.push(skyCurve(seq(181, u => [u * 359.998 + .001, d]))); for (let h = 0; h < 24; h += 3) if (h !== 0) g.push(skyCurve(seq(91, u => [h * 15, -90 + 180 * u])));
  const edge = { x: [], y: [] }; for (let k = 0; k <= 360; k++) { edge.x.push(2 * Math.SQRT2 * Math.cos(k * deg)); edge.y.push(Math.SQRT2 * Math.sin(k * deg)); }
  for (let h = 3; h < 24; h += 3) { const q = moll(h * 15, 0); T.push({ x: q[0], y: q[1], s: `${h}^{h}`, dy: 15, size: 13, color: '#000' }); } for (const d of [-60, -30, 30, 60]) { const q = moll(359.99, d); T.push({ x: q[0], y: q[1], s: `${d < 0 ? '−' : '+'}${Math.abs(d)}°`, dx: 4, dy: d > 0 ? -4 : 13, align: 'left', size: 13 }); }
  const L = [{ type: 'line', ...edge, width: 1.7, legend: false }, ...g.map(q => ({ type: 'line', ...q, color: '#D7DADD', width: 1, brk: 2, legend: false })), { type: 'line', ...skyCurve(seq(361, u => [u * 359.998 + .001, 0])), width: 1.8, legend: false, brk: 2 }, { type: 'line', ...skyCurve(seq(361, u => [u * 359.998 + .001, META.config.neid.dec_relaxed])), width: 1.6, dash: [7, 4], legend: false, brk: 2 },
  { type: 'line', ...skyCurve(seq(721, u => galToEq(u * 360, 0))), color: COL.mid, width: 2, name: 'Galactic plane', brk: 1 }, { type: 'line', ...skyCurve(seq(721, u => eclToEq(u * 360))), color: COL.mid, width: 1.5, dash: [3, 4], name: 'Ecliptic', brk: 1 }];
  return () => pl.setLayers([...L, cand(sky.x, sky.y, { size: 3.2 }), ...rings(sky.x, sky.y), { type: 'text', t: T, legend: false }, ...selLayer(sky.x, sky.y)]);
}, { wide2: true });
panel('Population', 'galaxy', 'Galactic position', () => {
  const x = A('gal_x'); let count = 0;
  for (let i = 0; i < N; i++) if (mask[i] && fin(x[i])) count++;
  return `<b>Positions relative to the Galactic centre.</b> ${count.toLocaleString()} of ${S.n.toLocaleString()} selected stars have distances estimated by inverse parallax with parallax signal-to-noise ≥ ${META.galaxy?.parallax_snr_min || 10}. The initial view is centred on the Sun. Zoom out to see the Magellanic Cloud centres.`;
}, p => {
  const projection = p.select('Galactic projection', [['plane', 'Galactic plane (X–Y)'], ['height', 'Side view (X–Z)']]);
  projection.setAttribute('aria-label', 'Galactic projection');
  const sun = landmarks.find(site => site.name === 'Sun') || { x: -8.122, y: 0, z: 0 };
  let coord = 'y';
  const pl = p.plot({ marg: true, cbar, equal: true, legendPos: 'out', x: { label: 'Galactocentric *X* (kpc)', range: [sun.x - 9.5, sun.x + 9.5] },
    y: { label: 'Galactocentric *Y* (kpc)', range: () => [sun[coord] - 3, sun[coord] + 3] }, onPick: pick, tip: positionTip });
  const radius = Math.abs(sun.x);
  const angles = Array.from({ length: 181 }, (_, k) => 2 * Math.PI * k / 180);
  const solarCircle = { type: 'line', x: angles.map(v => radius * Math.cos(v)), y: angles.map(v => radius * Math.sin(v)), width: 1.1, color: COL.mid, dash: [4, 4], name: 'Solar circle' };
  const midplane = { type: 'h', at: [0], width: 1, color: COL.mid, dash: [4, 4], name: 'Galactic midplane' };
  const update = () => {
    const side = projection.value === 'height', axis = side ? 'z' : 'y';
    if (axis !== coord) {
      coord = axis;
      pl.spec.y.label = side ? 'Galactocentric *Z* (kpc)' : 'Galactocentric *Y* (kpc)';
      pl.home();
    }
    const x = A('gal_x'), y = A('gal_' + coord);
    const marks = landmarks.map(site => ({ x: site.x, y: site[coord], s: site.name, dx: 8, dy: -8, align: 'left', size: 13 }));
    pl.setLayers([side ? midplane : solarCircle, cand(x, y), ...rings(x, y), { type: 'pts', x: marks.map(site => site.x), y: marks.map(site => site.y), shape: 'diamond', fill: '#fff', stroke: '#000', lw: 1.4, size: 7, legend: false }, { type: 'text', t: marks, legend: false }, ...selLayer(x, y)]);
  };
  projection.onchange = update;
  return update;
}, { span2: true });
panel('Population', 'cal', 'Observing seasons', () => `<b>When the selected stars can be observed.</b> Number of stars above airmass ${META.config.airmass} for at least 2 h per night (Sun below −12°). Green: the 2027A semesters.`, p => {
  const pl = p.plot({ legendPos: 'tr', x: { label: 'Date', range: () => [DATES[0], DATES[DATES.length - 1]], ticks: dateTicks }, y: { label: 'Number of stars', range: () => [0, Math.max(5, p.ymax * 1.28)] }, wheel: false });
  return () => { const ra = [], de = []; for (let i = 0; i < N; i++) if (mask[i] && fin(A('ra')[i])) { ra.push(A('ra')[i]); de.push(A('dec')[i]); } const wk = DATES.filter((_, k) => k % 7 === 0); p.ymax = 0; const L = [{ type: 'band', x: [jd('2027-02-01'), jd('2027-07-31')], lo: [-1, -1], hi: [1e6, 1e6], legend: false }];
    for (const s of SITES) { const y = wk.map(d => { const nt = night(META.sites[s.id], d); let n = 0; for (let k = 0; k < ra.length; k++) if (hours(META.sites[s.id], nt, ra[k], de[k]) >= 2) n++; return n; }); p.ymax = Math.max(p.ymax, ...y); L.push({ type: 'line', x: wk, y, color: s.color, dash: s.dash, width: 2.4, name: META.sites[s.id].name }); } pl.view = null; pl.setLayers(L); };
});
// ------------------------------------------------------------------ significance panels
const uas = k => { const v = A(k); return cache['u_' + k] || (cache['u_' + k] = v.map(x => x * 1e3)); };
panel('Significance', 'noise', 'Noise', () => { const o = []; for (let i = 0; i < N; i++) if (mask[i] && fin(A('f_rms_comp')[i])) o.push(A('f_rms_comp')[i] / A('f_sigma_lw')[i]); o.sort((a, b) => a - b); return `<b>Residuals and expected noise.</b> Scatter per transit about the star + companion fit, against the noise expected by Lammers & Winn (2026): Eq. 9 (solid), and the simulated stars, whose range at <i>G</i> &lt; 13 includes 0–40 μas of unmodelled noise (green). ${o.length ? `Median residual / Eq. 9: ${f2(o[Math.floor(o.length / 2)], 2)}.` : ''}`; }, p => {
  const pl = p.plot({ marg: true, cbar, legendPos: 'tl', x: { label: '*G* (mag)', range: () => [Math.min(5, pct(A('g_mag'), .002) - .3), Math.min(20.5, pct(A('g_mag'), .998) + .5)] }, y: { label: 'Scatter per transit (*μ*as)', log: true, range: [12, 1500] }, onPick: pick, tip: i => tipStar(i) + `<br>residual ${f2(A('f_rms_comp')[i] * 1e3, 0)} μas, DR4 error ${f2(A('f_sig_med')[i] * 1e3, 0)} μas, expected ${f2(A('f_sigma_lw')[i] * 1e3, 0)} μas` });
  return () => { const G = A('g_mag'); pl.setLayers([{ type: 'band', x: BG.lw.G, lo: BG.lw.sim, hi: BG.lw.simhi, name: 'L&W simulated stars', edge: '#B9D3B9' }, { type: 'pts', x: G, y: uas('f_rms_single'), mask, fill: 'none', stroke: COL.red, lw: .9, size: 2.6, name: 'Single-star fit', off: true }, { type: 'pts', x: G, y: uas('f_sig_med'), mask, fill: COL.k, size: 1.4, name: 'DR4 error', off: META.release !== 'dr3' }, cand(G, uas('f_rms_comp'), { name: 'Star + companion fit', legend: true, shape: 'circle' }), { type: 'line', x: BG.lw.G, y: BG.lw.eq9, width: 2.4, name: 'L&W Eq. 9' }, ...selLayer(G, uas('f_rms_comp'))]); };
});
panel('Significance', 'gauge', 'Δχ² and SNR₁', () => `<b>Significance against the signal per transit.</b> SNR<sub>1</sub> = <i>a</i><sub>0</sub>/σ<sub>fov</sub> (Lammers & Winn Eq. 8). Solid and short-dashed: median and 16–84% of their simulated planets with <i>P</i> &lt; 4 yr. Filled: <i>P</i> &lt; 4 yr; open: longer periods, where proper motion absorbs the orbit. Horizontal line: Δχ² = 100.`, p => {
  const pl = p.plot({ marg: true, legendPos: 'tl', x: { label: 'SNR_{1} = *a*_{0}/*σ*_{fov}', log: true, range: [0.4, 60] }, y: { label: 'Δ*χ*^{2}', log: true, range: [8, 3e4] }, onPick: pick, tip: tipStar });
  return () => { const X = A('f_snr1'), Y = A(COLORBY[S.color].key.startsWith('f_') ? COLORBY[S.color].key : 'f_dchi2_scaled'), P = A('f_P'), r = BG.snr_rel, a = new Uint8Array(N), b = new Uint8Array(N); for (let i = 0; i < N; i++) { const s = P[i] < 1461; a[i] = mask[i] && s; b[i] = mask[i] && !s; } const ctl = BG.control, L = [{ type: 'band', x: r.map(q => q[0]), lo: r.map(q => q[1]), hi: r.map(q => q[3]), name: 'L&W simulated planets', edge: '#B9D3B9' }];
    if (ctl) { const v = ctl.dchi2_scaled.filter(fin).sort((u, w) => u - w); L.unshift({ type: 'band', x: [.01, 1e4], lo: [v[Math.floor(.05 * v.length)], v[Math.floor(.05 * v.length)]], hi: [v[Math.floor(.95 * v.length)], v[Math.floor(.95 * v.length)]], color: '#ECEDEE', name: 'Control stars, 5–95%' }); }
    pl.setLayers([...L, { type: 'pts', x: X, y: Y, mask: b, fill: 'none', stroke: COL.blue, lw: 1, size: 2.7, pick: true, marg: true, name: '*P* > 4 yr' }, { type: 'pts', x: X, y: Y, mask: a, fill: COL.blue, stroke: 'rgba(0,0,0,.5)', lw: .4, size: 2.8, pick: true, marg: true, name: '*P* < 4 yr' }, { type: 'line', x: r.map(q => q[0]), y: r.map(q => q[2]), width: 2.4, legend: false }, ...[1, 3].map(k => ({ type: 'line', x: r.map(q => q[0]), y: r.map(q => q[k]), width: 1.5, dash: [4, 3], legend: false })), { type: 'h', at: [100], dash: [7, 4], legend: false }, ...selLayer(X, Y)]); };
});
panel('Significance', 'sig', 'Δχ² and Gaia significance', () => `<b>Our Δχ² against Gaia's significance.</b> Solid: Δχ² = significance². Dashed: Δχ² = 100 and significance = 7.`, p => {
  const pl = p.plot({ marg: true, cbar, legendPos: 'tl', x: { label: 'Gaia significance *a*_{0}/*σ*', log: true, range: () => [Math.max(2, pct(A('significance'), .001) * .9), pct(A('significance'), .999) * 1.3] }, y: { label: 'Δ*χ*^{2}', log: true, range: [8, 3e4] }, onPick: pick, tip: tipStar });
  return () => { const X = A('significance'), Y = A(COLORBY[S.color].key.startsWith('f_') ? COLORBY[S.color].key : 'f_dchi2_scaled'); pl.setLayers([{ type: 'line', x: [1, 1000], y: [1, 1e6], width: 2, legend: false }, { type: 'h', at: [100], dash: [7, 4], legend: false }, { type: 'v', at: [7], dash: [7, 4], legend: false }, cand(X, Y), ...rings(X, Y), ...selLayer(X, Y)]); };
});
panel('Significance', 'pp', 'Period check', () => `<b>Our period against the catalogue period.</b> Solid: equal periods. Points far from the line mark ambiguous periods or fits to inspect.`, p => {
  const pl = p.plot({ marg: true, cbar, legendPos: 'tl', x: { label: 'Gaia catalogue period (d)', log: true, range: [20, 2e4] }, y: { label: 'Period of our fit (d)', log: true, range: [12, 2e4] }, onPick: pick, tip: i => tipStar(i) + `<br>our P = ${f2(A('f_P')[i], 1)} d` });
  return () => { const X = A('period'), Y = A('f_P'); pl.setLayers([{ type: 'line', x: [1, 1e5], y: [1, 1e5], width: 2, legend: false }, { type: 'h', at: [2005], dash: [2, 4], legend: false }, cand(X, Y), ...rings(X, Y), ...selLayer(X, Y)]); };
});
panel('Significance', 'hist', 'Δχ² distribution', () => `<b>Δχ² of the candidates and of stars without a companion.</b> ${BG.control ? `Black: ${BG.control.dchi2.length} control stars fitted in the same way; ${f2(100 * BG.control[S.color in { dchi2: 1, dchi2_lw: 1, dchi2_scaled: 1 } ? S.color : 'dchi2_scaled'].filter(v => v > 30).length / BG.control.dchi2.length, 1)}% exceed 30 and ${f2(100 * BG.control[S.color in { dchi2: 1, dchi2_lw: 1, dchi2_scaled: 1 } ? S.color : 'dchi2_scaled'].filter(v => v > 100).length / BG.control.dchi2.length, 1)}% exceed 100.` : 'No control stars loaded.'}`, p => {
  const pl = p.plot({ legendPos: 'tr', x: { label: 'Δ*χ*^{2}', log: true, range: [5, 3e4] }, y: { label: 'Fraction of stars per bin', range: () => [0, p.ymax * 1.12] } }), E = Array.from({ length: 45 }, (_, k) => Math.pow(10, 0.6 + k * 0.09));
  return () => { const key = S.color in { dchi2: 1, dchi2_lw: 1, dchi2_scaled: 1 } ? S.color : 'dchi2_scaled', h = (arr, m) => { const o = new Array(E.length - 1).fill(0); let n = 0; for (let i = 0; i < arr.length; i++) { if (m && !m[i]) continue; const v = arr[i]; if (!fin(v) || v <= 0) continue; n++; const k = Math.floor((Math.log10(v) - .6) / .09); if (k >= 0 && k < o.length) o[k]++; } return o.map(v => v / Math.max(n, 1)); }, a = h(A('f_' + key), mask), c = BG.control ? h(BG.control[key]) : null; p.ymax = Math.max(.02, ...a, ...(c || [0])); pl.view = null;
    pl.setLayers([{ type: 'hist', e: E, y: a, fill: 'rgba(30,144,255,.35)', stroke: COL.blue, name: 'Candidates', shape: 'square', legendFill: 'rgba(30,144,255,.35)' }, ...(c ? [{ type: 'hist', e: E, y: c, fill: 'none', stroke: '#000', lw: 2, name: 'Control stars', shape: 'square', legendFill: 'none' }] : []), { type: 'v', at: [100], dash: [7, 4], legend: false }, ...(S.sel >= 0 && fin(A('f_' + key)[S.sel]) ? [{ type: 'v', at: [A('f_' + key)[S.sel]], dash: [], color: COL.red, width: 2, name: 'Selected star' }] : [])]); };
});
panel('Significance', 'imp', 'Impostor risk', () => `<b>Where binary impostors are expected.</b> Green: cells of the Lammers & Winn mock catalogues where at least 30% of the detections are unresolved binaries.`, p => {
  const pl = p.plot({ marg: true, cbar, legendPos: 'br', x: { label: 'Semimajor axis (au)', log: true, range: [0.2, 12] }, y: { label: 'Stellar mass (*M*_{⊙})', log: true, range: [0.09, 1.8], ticks: (a, b, len) => { const t = logTicks(a, b); return t; } }, onPick: pick, tip: tipStar });
  return () => { const o = orbit(), Y = A('mstar_use'); pl.setLayers([{ type: 'rects', r: BG.impostor_cells.map(q => [q[2], q[3], q[0], q[1]]), name: 'Impostors ≥ 30%', color: COL.green, edge: '#B9D3B9' }, cand(o.a, Y), ...rings(o.a, Y), ...selLayer(o.a, Y)]); };
});
// ------------------------------------------------------------------ cross-match panels
const TOI_ACTIVE_LIST = 2, TOI_OTHER_LIST = 3;
const TOI_ACTIVE = new Set(['PC', 'APC', 'CP', 'KP']);
const XLISTS = [['Known planet host (NASA Exoplanet Archive)', i => CAT.known_host[i]], ['Host of a planet with RV measurements', i => A('nea_rv_planets')[i] > 0 || A('nea_n_rv_series')[i] > 0], ['TOI host, active disposition', i => CAT.toi_live[i]], ['TOI host, no active disposition', i => CAT.toi_host[i] && !CAT.toi_live[i]],
  ['Gaia DR3 astrometric candidate (ASOI)', i => CAT.dr3_asoi[i]],
  ['Archival RVs', arvMeasured], ['Archival spectra', i => spectraLow()[i] > 0]];
function toiRows(i) {
  const rows = XM[CAT.source_id[i]]?.toi || [];
  const active = S.xsel?.has(TOI_ACTIVE_LIST), other = S.xsel?.has(TOI_OTHER_LIST);
  return active === other ? rows : rows.filter(row => TOI_ACTIVE.has(row.disp) === active);
}
function clearCustom() { S.custom = null; S.customName = ''; if (S.xsel) S.xsel.clear(); applyFilter(); }
panel('Cross-match', 'xsum', 'Cross-match lists', () => `<b>Cross-match lists.</b> Counts use the current filters. Selecting lists shows the stars that belong to all of them.`, p => {
  return () => {
    const sel = S.xsel || (S.xsel = new Set()), counts = XLISTS.map(() => 0), overlap = XLISTS.map(() => 0);
    let total = 0;
    for (let i = 0; i < N; i++) {
      if (!baseMask[i]) continue;
      total++;
      XLISTS.forEach(([, pass], k) => { if (pass(i)) { counts[k]++; overlap[k] += mask[i]; } });
    }
    p.box.innerHTML = `<div class="xboxes">` + XLISTS.map(([name], k) => `<button class="xbox${sel.has(k) ? ' on' : ''}" data-k="${k}" aria-pressed="${sel.has(k)}"><span class="xn">${counts[k]}</span><span class="xt">${name}</span>${sel.size && !sel.has(k) ? `<span class="xo">${overlap[k]} in the overlap</span>` : ''}</button>`).join('') + `</div><div class="xov">${sel.size ? `<b>${S.n} matching ${S.n === 1 ? 'star' : 'stars'}</b> out of ${total} stars passing the filters. <button class="xclear">Clear overlap</button>` : `${total} stars pass the filters.`}</div>`;
    p.box.querySelectorAll('.xbox').forEach(button => button.onclick = () => {
      const k = Number(button.dataset.k);
      if (sel.has(k)) sel.delete(k); else sel.add(k);
      if (!sel.size) return clearCustom();
      const lists = [...sel].map(j => XLISTS[j]);
      S.custom = i => lists.every(([, pass]) => pass(i));
      S.customName = lists.map(([name]) => name.split(' (')[0]).join(' + ');
      applyFilter();
    });
    const clear = p.box.querySelector('.xclear'); if (clear) clear.onclick = clearCustom;
  };
});
const xmIdx = () => { const o = []; const d = A('f_dchi2_scaled'), g = A('significance'); for (let i = 0; i < N; i++) if (mask[i] && XLISTS.some(q => q[1](i))) o.push(i); return o.sort((a, b) => (fin(d[b]) ? d[b] : g[b]) - (fin(d[a]) ? d[a] : g[a])); };
// Joined table: when cross-match boxes are selected, the selected lists' own rows joined to each Gaia star (one row per matched entry).
const XSRC = ['nea', 'nea', 'toi', 'toi', 'asoi', 'archive', 'archive'];
const GAIA_INCLINATION_COLUMNS = [
  ['incl_deg', 'Gaia inclination (°)', 2], ['incl_deg_error', 'Gaia inclination error (°)', 2],
];
const inclinationHeaders = GAIA_INCLINATION_COLUMNS.map(([, label, digits]) => [label, digits]);
const inclinationValues = i => GAIA_INCLINATION_COLUMNS.map(([key]) => A(key)[i]);
const TOI_PLANNING_COLUMNS = [
  ['tic', 'TIC ID'], ['tic_vmag', 'V (TIC)', 2], ['tmag', 'TESS mag', 2],
  ['teff', 'Gaia T<sub>eff</sub> (K)', 0], ['tic_teff', 'TIC T<sub>eff</sub> (K)', 0],
  ['vbroad', 'Gaia v<sub>broad</sub> (km/s)', 1], ['vsini_tess_kms', 'TESS follow-up v sin i (km/s)', 1],
  ['vsini_kms', 'Adopted v sin i (km/s)', 1], ['vsini_source', 'Adopted rotation source'],
  ['dr3_source_id', 'Gaia DR3 ID'], ['ra', 'RA (°)', 5], ['dec', 'Dec (°)', 5],
];
const siteWindowColumns = site => (site.windows || []).map(({ field, label }) => [`${field}_windows`, label, null, `${field}_nights`]);
const JOINED_TOI_COLUMNS = [...TOI_PLANNING_COLUMNS, ...Object.values(META.sites).flatMap(siteWindowColumns)];
const JCOLS = {
  base: [['Star', 's'], ['G', 2], ['Gaia P (d)', 0], ['Gaia m₂ (M_Jup)', 1], ['Δχ²', 0], ...inclinationHeaders, ['Footprint', 's'],
         ['Archival spectra', 's'], ['Usable RVs', 0]],
  archive: [['Instrument', 's'], ['Archive sources', 's'], ['Instrument spectra', 's'], ['Instrument RVs', 0], ['Observation dates', 's']],
  nea: [['Planet', 's'], ['Method', 's'], ['Year', 's'], ['NEA P (d)', 1], ['NEA e', 2], ['NEA mass (M_Jup)', 2], ['Mass type', 's'], ['NEA a (au)', 2], ['NEA K (m/s)', 1], ['RV', 's']],
  toi: [['TOI', 's'], ['Disp.', 's'], ...JOINED_TOI_COLUMNS.map(([, label, digits]) => [label, digits ?? 's']),
        ['TOI P (d)', 2], ['R_p (R_⊕)', 2], ['Depth (ppm)', 0], ['Duration (h)', 2], ['Predicted K (m/s)', 1]],
  asoi: [['Gaia DR3 id', 's'], ['DR3 ASOI', 's']],
};
const archiveDates = q => q.first && q.last && q.first !== q.last ? `${q.first} – ${q.last}` : q.first || q.last || '';
function joinedRows(sel) {
  const src = [...new Set(sel.map(k => XSRC[k]))], o = orbit(), rows = [];
  for (let i = 0; i < N; i++) {
    if (!mask[i]) continue;
    const X = XM[CAT.source_id[i]] || {};
    const base = [CAT.name[i], A('g_mag')[i], o.P[i], o.m[i], A('f_dchi2_scaled')[i], ...inclinationValues(i), CAT.footprint[i],
      archiveSpectrumText(i), archiveRvs()[i]];
    const parts = src.map(sname => { const e = entries(sname); return e.length ? e : [JCOLS[sname].map(() => '')]; });
    function entries(sname) {
      if (sname === 'nea') return (X.nea || []).map(q => [q.pl_name, q.discoverymethod || '', q.disc_year ? String(q.disc_year) : '', q.pl_orbper, q.pl_orbeccen, q.pl_bmassj, q.pl_bmassprov || '', q.pl_orbsmax, q.pl_rvamp, q.rv_flag ? 'yes' : '']);
      if (sname === 'toi') return toiRows(i).map(q => [`TOI-${q.TOI}`, q.disp || '', ...JOINED_TOI_COLUMNS.map(([key, , , count]) => count && q[count] === 0 ? 'No qualifying nights' : q[key]), q.period, q.rp_re, q.depth_ppm, q.dur_h, q.k_pred]);
      if (sname === 'archive') return (X.archive || []).map(q => [q.instrument, q.sources, spectrumRange(q.spectra_min, q.spectra_max), q.usable_rvs, archiveDates(q)]);
      return [[CAT.dr3_source_id[i] || '', CAT.dr3_asoi[i] ? 'yes' : '']];
    }
    let combos = [[]]; for (const e of parts) combos = combos.flatMap(c => e.map(x => c.concat([x])));     // join: one row per combination of matched entries
    for (const c of combos) rows.push([i, ...base, ...c.flat()]);
  }
  const cols = [...JCOLS.base, ...src.flatMap(x => JCOLS[x])];
  return { rows, cols };
}
panel('Cross-match', 'xtab', 'Matched systems', () => S.xsel && S.xsel.size ? `<b>Joined table</b> of the selected lists (${[...S.xsel].sort((a, b) => a - b).map(k => XLISTS[k][0]).join('; ')}): the Gaia star (and our fit) on the left, then the matched rows of each selected table. One row per matched entry, so a star with two known planets and two TOIs gives four rows. Click a row to see the star; click a heading to sort; CSV saves this table.` : `<b>Stars shown that are in a cross-match list.</b> RV rms: scatter of the archival RVs, and the scatter that the Gaia catalogue orbit predicts at the same times. Click a row to see the star; click a heading to sort.`, p => {
  let key = 4, dir = -1, jk = 5, jd = -1; return () => {
    if (S.xsel && S.xsel.size) {
      const { rows, cols } = joinedRows([...S.xsel].sort((a, b) => a - b)), isNum = k => cols[k - 1][1] !== 's';
      if (jk > cols.length) jk = 5;
      rows.sort((a, b) => { const u = a[jk], v = b[jk]; return (!isNum(jk) ? String(u ?? '').localeCompare(String(v ?? '')) : ((fin(u) ? u : -1e9) - (fin(v) ? v : -1e9))) * jd; });
      const lab = h => h.replace('M_Jup', 'M<sub>Jup</sub>').replace('R_p', 'R<sub>p</sub>').replace('R_⊕', 'R<sub>⊕</sub>');
      const cell = (r, k) => isNum(k) ? `<td class="n">${fin(r[k]) ? f2(r[k], cols[k - 1][1]) : ''}</td>` : `<td>${escapeHtml(r[k])}</td>`;
      p.box.innerHTML = `<div class="mtab" style="height:100%"><div class="note"><b>${rows.length.toLocaleString()} joined rows</b> from ${new Set(rows.map(r => r[0])).size.toLocaleString()} stars <button class="jcsv">CSV</button></div><table><thead><tr>${cols.map(([h], k) => `<th class="${isNum(k + 1) ? 'n' : ''}" data-k="${k + 1}">${lab(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr data-i="${r[0]}" class="${r[0] === S.sel ? 'on' : ''}">${cols.map((_, k) => cell(r, k + 1)).join('')}</tr>`).join('')}</tbody></table></div>`;
      p.box.querySelectorAll('th').forEach(t => t.onclick = () => { const k = +t.dataset.k; jd = k === jk ? -jd : (isNum(k) ? -1 : 1); jk = k; p.update(); });
      p.box.querySelectorAll('tbody tr').forEach(t => t.onclick = () => select(+t.dataset.i));
      p.box.querySelector('.jcsv').onclick = () => downloadCsv('joined_crossmatch.csv',
        ['gaia_dr4_source_id', ...cols.map(c => c[0].replace(/<[^>]+>/g, ''))], rows.map(r => [CAT.source_id[r[0]], ...r.slice(1)]));
      return;
    }
    const columns = [['Star', 's'], ['G', 2], ['P (d)', 0], ['Δχ²', 0], ['M (M_Jup)', 1], ...inclinationHeaders,
      ['Known planets', 's'], ['TOI', 's'], ['HARPS nights', 0], ['HIRES nights', 0], ['RV years', 's'],
      ['RV rms (m/s)', 0], ['Predicted (m/s)', 0], ['Footprint', 's']];
    const o = orbit(), rows = xmIdx().map(i => {
      const planets = XM[CAT.source_id[i]]?.nea || [];
      const tois = CAT.toi_names[i] ? `${CAT.toi_names[i]} (${CAT.toi_disp[i]})` : '';
      const years = fin(A('rv_first')[i]) ? `${Math.floor(A('rv_first')[i])}–${Math.floor(A('rv_last')[i])}` : '';
      return [i, CAT.name[i], A('g_mag')[i], o.P[i], A('f_dchi2_scaled')[i], o.m[i], ...inclinationValues(i),
        planets.map(q => q.pl_name.replace(q.hostname, '').trim() || q.pl_name).join(' '), tois,
        A('harps_nights')[i] || NaN, A('hires_nights')[i] || NaN, years, A('rvt_obs')[i], A('rvt_pred_gaia')[i], CAT.footprint[i]];
    });
    rows.sort((a, b) => {
      const u = a[key], v = b[key];
      return (typeof u === 'string' ? String(u).localeCompare(String(v)) : ((fin(u) ? u : -1e9) - (fin(v) ? v : -1e9))) * dir;
    });
    const head = columns.map(([label, digits], k) => `<th class="${digits === 's' ? '' : 'n'}" data-k="${k + 1}">${label.replace('M_Jup', 'M<sub>Jup</sub>')}</th>`).join('');
    const body = rows.map(row => {
      const cells = columns.map(([, digits], k) => {
        const value = row[k + 1];
        if (digits === 's') return `<td>${escapeHtml(value)}</td>`;
        return `<td class="n">${fin(value) ? f2(value, digits) : k < 5 ? '–' : ''}</td>`;
      }).join('');
      return `<tr data-i="${row[0]}" class="${row[0] === S.sel ? 'on' : ''}">${cells}</tr>`;
    }).join('');
    p.box.innerHTML = `<div class="mtab" style="height:100%"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
    p.box.querySelectorAll('th').forEach(t => t.onclick = () => { const k = +t.dataset.k; dir = k === key ? -dir : (columns[k - 1][1] === 's' ? 1 : -1); key = k; p.update(); });
    p.box.querySelectorAll('tbody tr').forEach(t => t.onclick = () => select(+t.dataset.i));
  };
});
const followupTargets = { mask: new Uint8Array(N), matches: [] };
function updateFollowupTargets() {
  const { mask: hosts, matches } = followupTargets;
  const nightFields = S.followUsableOnly ? siteWindowColumns(META.sites[S.followSite]).map(column => column[3]) : null;
  hosts.fill(0);
  matches.length = 0;
  for (let i = 0; i < N; i++) {
    if (!mask[i]) continue;
    for (const match of toiRows(i)) {
      if (nightFields && !nightFields.some(field => match[field] > 0)) continue;
      hosts[i] = 1;
      matches.push({ i, match });
    }
  }
}

panel('Follow-up', 'toigaia', 'TOI–Gaia', () => {
  const site = META.sites[S.followSite];
  const windows = (site.windows || []).map(({ label, start, end }) => `${label} ${start} to ${end}`).join(' · ');
  return `<b>${site.instrument || site.name}.</b> ${windows}. A usable night has at least ${META.min_night_hours} h at airmass ≤ ${META.config.airmass} with the Sun below ${f2(META.sun_limit, 0)}°. Sort by usable nights or select a star for its nightly tracks.`;
}, p => {
  const orbitColumns = [
    ['solution', 'Gaia solution'], ['gaia_period', 'Gaia P (d)', 0], ['gaia_e', 'Gaia e', 2], ...GAIA_INCLINATION_COLUMNS, ['gaia_a0', 'Gaia a₀ (mas)', 3],
    ['significance', 'Gaia a₀/σ', 1], ['gaia_mass', 'Gaia m₂ (M<sub>Jup</sub>)', 1], ['hrd', 'P(m₂ &lt; 20 M<sub>Jup</sub>)', 2],
    ['fit_period', 'Fit P (d)', 0], ['fit_mass', 'Fit m₂ (M<sub>Jup</sub>)', 1], ['dchi2', 'Δχ² (scaled)', 0],
    ['period', 'TOI P (d)', 2], ['rp_re', 'TOI R<sub>p</sub> (R<sub>⊕</sub>)', 2], ['depth_ppm', 'TOI depth (ppm)', 0],
    ['ratio', 'P<sub>Gaia</sub>/P<sub>TOI</sub>', 1], ['planet_name', 'Planet name'],
  ];
  const siteBar = el('div', { className: 'site-bar' }); siteBar.setAttribute('role', 'group'); siteBar.setAttribute('aria-label', 'Follow-up observatory');
  const visible = el('input', { type: 'checkbox', checked: S.followUsableOnly });
  const siteButtons = Object.entries(META.sites).map(([key, site]) => {
    const button = el('button', { type: 'button', textContent: site.instrument || site.name });
    button.onclick = () => { S.followSite = key; refresh({ followupOnly: true }); };
    siteBar.append(button);
    return [key, button];
  });
  visible.onchange = () => { S.followUsableOnly = visible.checked; refresh({ followupOnly: true }); };
  siteBar.append(el('label', {}, visible, ' Usable nights only'));
  const tableBox = el('div', { className: 'site-table' }); p.box.append(siteBar, tableBox);
  let sort = 'ratio', direction = -1;
  return () => {
    const site = META.sites[S.followSite], windows = siteWindowColumns(site);
    const columns = [['name', 'Star'], ['toi', 'TOI'], ['disp', 'Disposition'], ...windows,
      ['g_mag', 'G (Gaia)', 2], ...TOI_PLANNING_COLUMNS, ...orbitColumns,
      ['archive_spectra', 'Archival spectra', null, 'archive_spectra_min'], ['archive_rvs', 'Usable RVs', 0]];
    if (!columns.some(([key, , , order]) => (order || key) === sort)) { sort = 'ratio'; direction = -1; }
    for (const [key, button] of siteButtons) button.setAttribute('aria-pressed', key === S.followSite);
    const rows = followupTargets.matches.map(({ i, match: q }) => {
      const v = key => A(key)[i];
      return { ...q, i, name: CAT.name[i], toi: `TOI-${q.TOI}`, g_mag: v('g_mag'),
        solution: CAT.solution_type[i] || CAT.exo_solution_type?.[i] || '', gaia_period: v('period'),
        gaia_e: v('eccentricity'), incl_deg: v('incl_deg'), incl_deg_error: v('incl_deg_error'),
        gaia_a0: v('a0_mas'), significance: v('significance'), gaia_mass: v('gaia_m2_p50'),
        hrd: v('exoplanet_candidate_hrd_proba'), fit_period: v('f_P'), fit_mass: v('f_m2_p50'), dchi2: v('f_dchi2_scaled'),
        archive_spectra: archiveSpectrumText(i), archive_spectra_min: spectraLow()[i], archive_rvs: archiveRvs()[i],
        ratio: q.period > 0 ? v('period') / q.period : NaN };
    });
    const missing = value => value == null || value === '' || typeof value === 'number' && !fin(value);
    rows.sort((a, b) => {
      const u = a[sort], v = b[sort], blanks = Number(missing(u)) - Number(missing(v));
      if (blanks || missing(u)) return blanks;
      return direction * (typeof u === 'number' ? u - v : String(u).localeCompare(String(v)));
    });
    const cell = (row, key, digits, count) => {
      const value = missing(row[key]) ? '' : row[key];
      if (key === 'name') return `<td><button class="target-name" type="button">${escapeHtml(value)}</button></td>`;
      if (count) return `<td class="target-window">${escapeHtml(value || (row[count] === 0 ? 'No qualifying nights' : ''))}</td>`;
      const title = { teff: row.teff_source, vsini_kms: row.vsini_reference, vsini_tess_kms: row.vsini_tess_reference }[key];
      return `<td class="${fin(digits) ? 'n' : ''}" title="${escapeHtml(title)}">${fin(digits) && fin(value) ? f2(value, digits) : escapeHtml(value)}</td>`;
    };
    const head = columns.map(([key, label, digits, order]) => `<th scope="col" class="${fin(digits) ? 'n' : ''}"${(order || key) === sort ? ` aria-sort="${direction > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-sort="${order || key}">${label}</button></th>`).join('');
    const previous = tableBox.querySelector('.target-table'), left = previous?.scrollLeft || 0, top = previous?.scrollTop || 0;
    tableBox.innerHTML = `<div class="target-toolbar"><b>${rows.length} TOIs · ${new Set(rows.map(row => row.i)).size} hosts</b><button type="button" class="target-csv">Export filtered Gaia × TOI CSV</button></div><div class="mtab target-table"><table><thead><tr>${head}</tr></thead><tbody>${rows.map(row => `<tr data-i="${row.i}" class="${row.i === S.sel ? 'on' : ''}">${columns.map(([key, , digits, count]) => cell(row, key, digits, count)).join('')}</tr>`).join('')}</tbody></table>${rows.length ? '' : '<p class="note">No Gaia × TOI matches satisfy the current filters.</p>'}</div>`;
    const table = tableBox.querySelector('.target-table'); table.scrollLeft = left; table.scrollTop = top;
    tableBox.querySelectorAll('[data-sort]').forEach(button => button.onclick = () => {
      const key = button.dataset.sort, col = columns.find(c => (c[3] || c[0]) === key);
      direction = key === sort ? -direction : fin(col[2]) || col[3] ? -1 : 1;
      sort = key; p.update(); tableBox.querySelector(`[data-sort="${key}"]`).focus({ preventScroll: true });
    });
    tableBox.querySelectorAll('tbody tr').forEach(row => row.onclick = () => select(Number(row.dataset.i), S.followSite));
    const exportKeys = ['gaia_dr4_source_id', ...columns.map(c => c[0]), ...windows.map(c => c[3]), 'teff_source', 'tic_teff_error', 'tic_teff_flag',
      'tic_vmag_error', 'vsini_error_kms', 'vsini_reference', 'vsini_tess_error_kms', 'vsini_tess_reference', 'vsini_tess_record'];
    tableBox.querySelector('.target-csv').onclick = () => downloadCsv(`toi_gaia_${S.followSite}.csv`, exportKeys,
      rows.map(row => [CAT.source_id[row.i], ...exportKeys.slice(1).map(key => row[key])]));
  };
}, { wide: true, followTOI: true });
// ------------------------------------------------------------------ follow-up panels
function followupPlots(toiOnly) {
  const prefix = toiOnly ? 'toi-' : '', options = { followTOI: toiOnly };
  const hosts = toiOnly ? followupTargets.mask : mask;
  const pickHost = toiOnly ? i => select(i, S.followSite) : pick;
  const targetLayers = (x, y) => [
    cand(x, y, { mask: hosts }),
    ...rings(x, y, toiOnly ? hosts.some((included, i) => included && bin[i] < 0) : S.nMissing > 0),
    ...(!toiOnly || hosts[S.sel] ? selLayer(x, y) : []),
  ];
  const { rv_sigma, neid, harps } = META.config;
  const rvReference = { type: 'h', at: [rv_sigma], dash: [7, 4], legend: false };
  const magnitudeLimits = { kpno: [neid.g_max], lasilla: [harps.g_max] };
  const magnitudeGuide = () => toiOnly ? magnitudeLimits[S.followSite] || [] : [neid.g_max, harps.g_max];
  const magnitudeCaption = () => {
    if (!toiOnly) return ' The vertical lines mark the NEID and HARPS footprint magnitude limits.';
    return magnitudeGuide().length ? ` The vertical line marks the ${META.sites[S.followSite].instrument} footprint magnitude limit.` : '';
  };
  const rvAxis = { label: '*K* (m s^{−1})', log: true, range: [2, 3000] };
  const tip = i => tipStar(i) + `<br>K = ${f2(orbit().k[i], 0)} m/s`;

  panel('Follow-up', prefix + 'kg', 'RV signal', () =>
    `<b>Predicted RV semi-amplitude.</b> The horizontal line marks the ${rv_sigma} m s<sup>−1</sup> per-visit reference.${magnitudeCaption()} Dark companion assumed.`, p => {
    const pl = p.plot({ marg: true, cbar, legendPos: 'br',
      x: { label: '*G* (mag)', range: () => [Math.min(4, pct(A('g_mag'), .002) - .3), Math.min(17, pct(A('g_mag'), .995) + .4)] },
      y: { ...rvAxis }, onPick: pickHost, tip });
    return () => {
      const { k } = orbit(), magnitude = A('g_mag');
      pl.setLayers([{ ...rvReference }, { type: 'v', at: magnitudeGuide(), dash: [7, 4], legend: false }, ...targetLayers(magnitude, k)]);
    };
  }, options);

  panel('Follow-up', prefix + 'ra', 'Right ascension', () =>
    `<b>Right ascension of ${toiOnly ? 'the TOI hosts in the table' : 'the selected stars'}.</b> The upper axis shows the month when that right ascension crosses the meridian at midnight.`, p => {
    const edges = Array.from({ length: 25 }, (_, i) => i);
    const months = ['Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug'];
    const pl = p.plot({ legendPos: 'tr', pad: { t: 34 },
      x: { label: 'Right ascension (h)', range: [0, 24], ticks: () => ({ maj: [0, 3, 6, 9, 12, 15, 18, 21, 24], min: edges, lab: String }) },
      y: { label: 'Stars per hour', range: () => [0, p.ymax * 1.42] } });
    return () => {
      const north = new Array(24).fill(0), south = new Array(24).fill(0), ra = A('ra'), dec = A('dec');
      for (let i = 0; i < N; i++) {
        if (hosts[i] && fin(ra[i])) (dec[i] >= 0 ? north : south)[Math.min(23, Math.floor(ra[i] / 15))]++;
      }
      p.ymax = Math.max(3, ...north, ...south);
      pl.view = null;
      pl.setLayers([
        { type: 'hist', e: edges, y: north, fill: 'rgba(30,144,255,.35)', stroke: COL.blue, name: 'Dec ≥ 0', shape: 'square', legendFill: COL.blue },
        { type: 'hist', e: edges, y: south, fill: 'none', stroke: COL.red, lw: 2, name: 'Dec < 0', shape: 'square', legendFill: COL.red },
        ...months.map((month, i) => ({ type: 'ann', s: month, fx: (i * 2 + 1) / 24, fy: -0.03, size: 13.5, align: 'center' })),
      ]);
    };
  }, options);

  panel('Follow-up', prefix + 'km', 'RV signal and period', () =>
    `<b>RV semi-amplitude and period.</b> The dashed line marks ${rv_sigma} m s<sup>−1</sup> and the dotted line marks four years.`, p => {
    const pl = p.plot({ marg: true, cbar, legendPos: 'br', x: { label: 'Orbital period (d)', log: true, range: [20, 2e4] }, y: { ...rvAxis }, onPick: pickHost, tip });
    return () => {
      const { P, k } = orbit();
      pl.setLayers([{ ...rvReference }, { type: 'v', at: [1461], dash: [2, 4], legend: false }, ...targetLayers(P, k)]);
    };
  }, options);
}
followupPlots(false);
followupPlots(true);

// ------------------------------------------------------------------ observability (analytic, low-precision Sun; same formulas as 05_make_workbooks.py)
const jd = s => Date.parse(s + 'T00:00:00Z') / 86400000 + 2440587.5, fromJD = j => new Date((j - 2440587.5) * 86400000), DATES = Array.from({ length: 731 }, (_, k) => jd('2027-01-01') + k);
const SITES = [{ id: 'kpno', color: COL.blue, dash: [], hemi: 1 }, { id: 'mko', color: COL.red, dash: [9, 4], hemi: 1 }, { id: 'lasilla', color: '#000', dash: [], hemi: -1 }];
function dateTicks(a, b) { if (Math.abs(b - a) > 1500) { const y = v => 2000 + (v - 2451544.5) / 365.25, t = linTicks(y(a), y(b), 7), J = v => 2451544.5 + (v - 2000) * 365.25; return { maj: t.maj.filter(v => Math.abs(v - Math.round(v)) < 1e-6).map(J), min: t.min.filter(v => Math.abs(v - Math.round(v)) < 1e-6).map(J), lab: v => String(Math.round(y(v))) }; } const lo = Math.min(a, b), hi = Math.max(a, b), maj = [], min = []; const d = fromJD(lo); let y = d.getUTCFullYear(), m = d.getUTCMonth(); const step = hi - lo > 420 ? 3 : 1; for (; ;) { const j = Date.UTC(y, m, 1) / 86400000 + 2440587.5; if (j > hi) break; if (j >= lo - .01) (m % step === 0 ? maj : min).push(j); m++; if (m > 11) { m = 0; y++; } } const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; return { maj, min, lab: v => { const q = fromJD(v + .1); return M[q.getUTCMonth()] + (q.getUTCMonth() === 0 || v === maj[0] ? ' ' + q.getUTCFullYear() : ''); } }; }
function night(site, j0) {                    // LST interval (h) around local midnight, with the Sun below the planning limit
  const j = j0 - site.lon / 360, n = j - 2451545, g = (357.529 + 0.98560028 * n) * deg, lam = (280.459 + 0.98564736 * n + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * deg, e = 23.439 * deg, sra = Math.atan2(Math.cos(e) * Math.sin(lam), Math.cos(lam)), sde = Math.asin(Math.sin(e) * Math.sin(lam)), phi = site.lat * deg, c = (Math.sin((META.sun_limit ?? -12) * deg) - Math.sin(phi) * Math.sin(sde)) / (Math.cos(phi) * Math.cos(sde)); if (c <= -1) return null; const H = c >= 1 ? 0 : Math.acos(c) / deg / 15, a = sra / deg / 15; return [a + H, a + 24 - H];
}
function hours(site, nt, ra, dec) { if (!nt) return 0; const phi = site.lat * deg, d = dec * deg, s = 1 / META.config.airmass, c = (s - Math.sin(phi) * Math.sin(d)) / (Math.cos(phi) * Math.cos(d)); if (c >= 1) return 0; if (c <= -1) return nt[1] - nt[0]; const h = Math.acos(c) / deg / 15, r = ra / 15; let t = 0; for (let k = -2; k <= 2; k++) t += Math.max(0, Math.min(nt[1], r + h + 24 * k) - Math.max(nt[0], r - h + 24 * k)); return t; }

// Observable nights per semester, for every star: columns keck_2027a/b_nights and _windows (Keck semesters, as in META.sites.mko) and
// lasilla_2027a/b (ESO Periods 119 and 120). A night counts when the star spends at least META.min_night_hours at airmass
// ≤ META.config.airmass with the Sun below META.sun_limit (the rule of hours() and the star page); nights are dated by their evening.
// Computed in the browser the first time Table & plot or the CSV needs them (about a second for the whole catalogue).
const OBS_SEMESTERS = [['keck_2027a', 'mko', '2027-02-01', '2027-07-31'], ['keck_2027b', 'mko', '2027-08-01', '2028-01-31'],
  ['lasilla_2027a', 'lasilla', '2027-04-01', '2027-09-30'], ['lasilla_2027b', 'lasilla', '2027-10-01', '2028-03-31']];
let obsDone = false;
function obsNights() {
  if (obsDone) return; obsDone = true;
  const ra = A('ra'), de = A('dec'), s = 1 / META.config.airmass, need = META.min_night_hours;
  for (const [key, siteId, start, end] of OBS_SEMESTERS) {
    const site = META.sites[siteId], sp = Math.sin(site.lat * deg), cp = Math.cos(site.lat * deg), days = [];
    for (let j = jd(start); j <= jd(end); j++) days.push(j);
    const nts = days.map(j => night(site, j + 1)), lo = nts.map(t => t ? t[0] : NaN), hi = nts.map(t => t ? t[1] : NaN);
    const ymd = days.map(j => fromJD(j).toISOString().slice(0, 10)), nights = new Array(N).fill(null), wins = new Array(N).fill(null);
    for (let i = 0; i < N; i++) {
      if (!fin(ra[i]) || !fin(de[i])) continue;
      const d = de[i] * deg, c = (s - sp * Math.sin(d)) / (cp * Math.cos(d));
      if (c >= 1) { nights[i] = 0; wins[i] = ''; continue; }               // never above the airmass limit
      const h = c <= -1 ? 0 : Math.acos(c) / deg / 15, r = ra[i] / 15, runs = []; let n = 0, run = -1;
      for (let q = 0; q <= days.length; q++) {
        let ok = false;
        if (q < days.length && fin(lo[q])) {
          let t = 0;
          if (c <= -1) t = hi[q] - lo[q];
          else for (let k = -2; k <= 2; k++) t += Math.max(0, Math.min(hi[q], r + h + 24 * k) - Math.max(lo[q], r - h + 24 * k));
          ok = t >= need;
        }
        if (ok) { n++; if (run < 0) run = q; }
        else if (run >= 0) { runs.push(run === q - 1 ? ymd[run] : `${ymd[run]} to ${ymd[q - 1]}`); run = -1; }
      }
      nights[i] = n; wins[i] = runs.join('; ');
    }
    delete CAT[key + '_nights']; delete cache[key + '_nights'];             // replaces the data's TOI-host values; keeps each semester's pair together
    CAT[key + '_nights'] = nights; CAT[key + '_windows'] = wins;
  }
}
// ------------------------------------------------------------------ details of one star
const DP = { nightSite: 'mko' }; let detailBuilt = false;
const kep = (M, e) => { M = ((M + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; let E = M + (M >= 0 ? .85 : -.85) * e; for (let k = 0; k < 40; k++) { let d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); d = Math.max(-1, Math.min(1, d)); E -= d; if (Math.abs(d) < 1e-11) break; } return E; };
function orbitXY({ P, e, Tp, A, B, F, G }, t) {
  const E = kep(2 * Math.PI * (t * 365.25 - Tp) / P, e);
  const x = Math.cos(E) - e, y = Math.sqrt(1 - e * e) * Math.sin(E);
  return [B * x + G * y, A * x + F * y];
}
function multipleFor(i) { return window.MULTI?.[CAT.source_id[i]]; }
function singleElements(i) {
  const keys = ['P', 'e', 'Tp', 'A', 'B', 'F', 'G'];
  return Object.fromEntries(keys.map(key => [key, A('f_' + key)[i]]));
}
function buildDetail() {
  const D = $('#detail'); D.innerHTML = `<div id="dmsg" class="note" style="grid-column:1/-1"></div>
  <figure class="d-sky"><div class="plotbox" id="p-sky"></div><figcaption id="c-sky"></figcaption></figure>
  <figure class="d-eta"><div class="plotbox a" id="p-eta"></div><div class="plotbox b" id="p-res"></div><figcaption id="c-eta"></figcaption></figure>
  <figure class="d-hr"><div class="plotbox" id="p-hr"></div><figcaption><b>Host star.</b> Grey: stars within 100 pc. Blue: candidates.</figcaption></figure>
  <figure class="d-mp"><div class="plotbox" id="p-mp"></div><figcaption id="c-detail-mp"></figcaption></figure>
  <div id="t-multiple" class="d-multi" hidden></div>
  <div class="d-tab" id="t-orb"></div><div class="d-tab" id="t-star"></div><div class="d-tab" id="t-x"></div>
  <figure class="d-obs"><div class="plotbox" id="p-obs"></div><figcaption id="c-obs"></figcaption></figure>
  <figure class="d-keck">
    <div class="night-toolbar"><label>Observatory <select id="night-site"></select></label><label>Observing night <input id="night-date" type="date"></label><span id="c-night" aria-live="polite"></span></div>
    <div class="night-grid"><div class="plotbox" id="p-track"></div><div class="plotbox" id="p-moon"></div></div>
    <figcaption>The date is the local evening. Shading marks the Sun below ${f2(META.sun_limit, 0)}°. The dashed altitude guide marks airmass ${META.config.airmass}.</figcaption>
  </figure>
  <figure class="d-rv"><div class="plotbox" id="p-rv"></div><figcaption id="c-rv"></figcaption></figure>
  <figure class="d-rvtl"><div class="plotbox" id="p-rvtl"></div><figcaption id="c-rvtl"></figcaption></figure>
  <figure class="d-pg"><div class="plotbox" id="p-pg"></div><figcaption id="c-pg"></figcaption></figure>`;
  const mk = (id, s) => DP[id] = new Plot($('#p-' + id), Object.assign({ fs: 13, lab: 16, name: id }, s));
  mk('sky', { equal: true, legendPos: 'tr', x: { label: 'Δ*α*^{∗} (mas)', rev: true, range: () => DP.r || [-1, 1] }, y: { label: 'Δ*δ* (mas)', range: () => DP.r || [-1, 1] }, tip: (k, l) => l.tipText && l.tipText[k], wheel: false });
  mk('eta', { legendPos: 'out', pad: { b: 8, l: 66, t: 20 }, x: { range: () => DP.tr || [2014.3, 2020.3], noLab: true, ticks: yearTicks }, y: { label: '*η* (mas)', range: () => DP.yr || [-1, 1] }, tip: (k, l) => l.tipText && l.tipText[k] });
  mk('res', { legendPos: 'out', pad: { t: 20, l: 66 }, x: { label: 'Year', range: () => DP.tr || [2014.3, 2020.3], ticks: yearTicks }, y: { label: 'Residual (mas)', range: () => DP.rr || [-.2, .2] }, tip: (k, l) => l.tipText && l.tipText[k] });
  mk('hr', { legendPos: 'bl', pad: { l: 50, b: 46 }, x: { label: '*T*_{eff} (K)', rev: true, range: () => DP.hrx === 'bp_rp' ? [0.2, 4.2] : teffRange() }, y: { label: '*M*_{G} (mag)', rev: true, range: [-0.5, 15.5] } });
  mk('mp', { legendPos: 'bl', pad: { l: 56, b: 46 }, x: { label: 'Period (d)', log: true, range: [1, 2e4] }, y: { label: 'Mass (*M*_{Jup})', log: true, range: [0.02, 100] }, tip: (i, l) => l.bg ? tipAny(i, l) : null });
  mk('obs', { legendPos: 'tr', x: { label: 'Local evening date', range: () => [DATES[0], DATES[730]], ticks: dateTicks }, y: { label: 'Hours per night', range: () => [0, 13] }, onClick: (x, y, plot) => {
    const date = Math.round(plot._inv(x, y)[0] - 0.5) + 0.5;
    if (date >= DATES[0] && date <= DATES.at(-1)) chooseObservingNight(fromJD(date).toISOString().slice(0, 10));
  } });
  const clock = { label: 'Local time', range: [16, 32], ticks: (a, b) => ({ ...linTicks(a, b, 5),
    lab: v => DP.timeFormatter ? DP.timeFormatter.format(DP.nightStart + (v - 16) * 3600000) : '' }) };
  mk('track', { legendPos: 'out', x: clock, y: { label: 'Altitude (°)', range: [-20, 90] } });
  mk('moon', { legendPos: 'out', x: clock, y: { label: 'Star–Moon separation (°)', range: [0, 180] } });
  $('#night-date').onchange = () => chooseObservingNight($('#night-date').value);
  const sitePicker = $('#night-site');
  for (const [key, site] of Object.entries(META.sites)) sitePicker.append(el('option', { value: key, textContent: site.instrument || site.name }));
  sitePicker.onchange = () => { DP.nightSite = sitePicker.value; DP.chosenNight = ''; detailPlots(S.sel); };
  mk('rv', { legendPos: 'out', pad: { t: 20 }, x: { label: 'Date', range: () => DP.rvr || [DATES[0], DATES[730]], ticks: dateTicks }, y: { label: 'RV (m s^{−1})', range: () => DP.vr || [-1, 1] }, tip: (k, l) => l.tipText && l.tipText[k] });
  mk('rvtl', { legendPos: 'out', pad: { t: 12 }, x: { label: 'Year', range: () => DP.tlr || [2000, 2027] }, y: { label: 'Instrument', range: () => DP.tly || [-1, 1], ticks: () => ({ maj: [], min: [], lab: () => '' }) } });
  mk('pg', { legendPos: 'tl', x: { label: 'Period (d)', log: true, range: [15, 1e4] }, y: { label: 'Δ*χ*^{2}', range: () => [0, DP.pgm || 1] } }); detailBuilt = true;
}
function yearTicks(a, b, len) { const t = linTicks(a, b, 6); return { maj: t.maj.filter(v => Math.abs(v - Math.round(v)) < 1e-6 || Math.abs(b - a) < 2), min: t.min, lab: v => Math.abs(v - Math.round(v)) < 1e-6 ? String(Math.round(v)) : v.toFixed(1) }; }
function loadShard(k, cb) { const v = 'EPOCH_' + String(k).padStart(3, '0'); if (window[v]) return cb(window[v]); const s = el('script', { src: `data/epoch_astrometry/epoch_${String(k).padStart(3, '0')}.js` }); s.onload = () => cb(window[v]); s.onerror = () => cb(null); document.head.append(s); }
// value with error, two significant digits of the error
function pm(v, e, d = 2) { if (!fin(v)) return '–'; if (!fin(e) || e <= 0) return f2(v, d); const n = Math.max(0, Math.min(6, 1 - Math.floor(Math.log10(e)))); return `${f2(v, n)} ± ${e.toFixed(n)}`; }
const z = k => A(k)[S.sel];
function select(i, observatory) {
  if (observatory && DP.nightSite !== observatory) { DP.nightSite = observatory; DP.chosenNight = ''; }
  const opening = !document.body.classList.contains('has-detail'); document.body.classList.add('has-detail'); S.sel = i; if (!detailBuilt) buildDetail(); if (opening) setTimeout(redrawAll, 40); hint(); const bar = $('#bar'); bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash'); const id = CAT.source_id[i]; $('#barname').textContent = CAT.name[i]; const g3 = CAT.dr3_source_id[i];
  const sm = CAT.simbad_main_id?.[i] || '', sref = g3 ? `Gaia+DR3+${g3}` : CAT.dr2_source_id?.[i] ? `Gaia+DR2+${CAT.dr2_source_id[i]}` : '';
  $('#barlinks').innerHTML = `Gaia ${META.release === 'dr3' ? 'DR3' : 'DR4'} ${id}` + (sm && normId(sm) !== normId(CAT.name[i]) ? ` · ${escapeHtml(sm)}` : '') + (sref ? ` · <a target="_blank" rel="noopener" href="https://simbad.cds.unistra.fr/simbad/sim-id?Ident=${sref}">SIMBAD</a>` : '') + (CAT.nea_host[i] ? `<a target="_blank" rel="noopener" href="https://exoplanetarchive.ipac.caltech.edu/overview/${encodeURIComponent(CAT.nea_host[i])}">Exoplanet Archive</a>` : '') + (((XM[id] || {}).toi || [])[0] ? `<a target="_blank" rel="noopener" href="https://exofop.ipac.caltech.edu/tess/target.php?id=${XM[id].toi[0].tic}">ExoFOP</a>` : '');
  const fit = multipleFor(i)?.fit;
  DP.model = fit?.ok ? 'joint' : 'single';                     // two-companion systems: always the joint model when we have it
  DP.epoch = null;
  tables(i); multipleTables(i); detailPlots(i); refresh({ selectionOnly: true });
  const k = CAT.shard[i];
  epochPlots(i, null);
  if (k >= 0) loadShard(k, D => {
    if (S.sel === i && D && D[id]) {
      DP.epoch = D[id];
      epochPlots(i, DP.epoch);
    }
  });
  $('#dmsg').innerHTML = [dataLacking(i), CAT.footprint[i] ? `In the ${CAT.footprint[i]} footprint` : 'Outside the NEID and HARPS footprints', CAT.flags_text[i] ? `<span class="warn">Gaia warnings: ${CAT.flags_text[i]}</span>` : '', CAT.exo_tables[i] ? `In ${CAT.exo_tables[i]}` : '', warnFit(i)].filter(Boolean).join('  ·  ');
}
function closeDetail() { if (S.sel < 0) return; S.sel = -1; document.body.classList.remove('has-detail'); hint(); refresh({ selectionOnly: true }); }
// stars whose page is incomplete: K1A0 rows added for the gold-sample cuts (light rows: gaia_source, masses and orbit only), or rows
// without per-star tables or epoch astrometry yet
function dataLacking(i) {
  const added = CAT.k1a0_added?.[i], light = CAT.k1a0_light?.[i], noStar = !fin(A('g_mag')[i]) && !fin(A('teff')[i]), noEpoch = CAT.shard[i] < 0;
  if (!added && !light && !noStar) return '';
  const partial = light && !CAT.k1a0_light_full?.[i];
  const lack = [
    partial ? 'additional Gaia stellar tables, source flags and DR3 identifiers' : '',
    noStar ? 'Gaia photometry and stellar parameters' : '',
    noEpoch ? 'epoch astrometry and our orbit fit' : '',
  ].filter(Boolean);
  if (!lack.length) return '';
  const why = added || light ? 'A star of Gaia’s K1A0 validation table. ' : '';
  return `<span class="warn"><b>Partial data.</b> ${why}This page has no ${lack.join(', ')}.</span>`;
}

function hint() { const h = $('#hint'); if (h) h.style.display = S.sel < 0 ? 'inline' : 'none'; }
function warnFit(i) { const w = []; if (!CAT.fit_ok[i]) return CAT.shard[i] < 0 ? 'No epoch astrometry for this star.' : ''; const P = A('f_P')[i], G = A('period')[i]; if (A('f_e')[i] > 0.9) w.push('e at the upper limit'); if (P > A('f_t_span_d')[i]) w.push('period longer than the data'); if (fin(G) && Math.abs(Math.log(P / G)) > .15) w.push(`our period (${f2(P, 0)} d) differs from Gaia's (${f2(G, 0)} d)`); if (A('f_rchi2_comp')[i] > 3) w.push(`reduced χ² = ${f2(A('f_rchi2_comp')[i], 1)}`); if (A('f_top3_frac')[i] > .6) w.push('three transits give most of Δχ²'); if (A('f_alt_dchi2')[i] > .9 * A('f_dchi2')[i]) w.push(`an alternate one-companion period (${f2(A('f_alt_P')[i], 0)} d) fits nearly as well`); return w.length ? `<span class="warn">Fit: ${w.join('; ')}</span>` : ''; }
function detailPlots(i) {
  const k = fin(A('teff')[i]) ? 'teff' : 'bp_rp', b = starBG(), X = A(k), Y = A('abs_g'); if (DP.hrx !== k) { DP.hrx = k; DP.hr.spec.x.label = k === 'teff' ? '*T*_{eff} (K)' : '*G*_{BP} − *G*_{RP}'; DP.hr.spec.x.rev = k === 'teff'; DP.hr.view = null; }
  DP.hr.setLayers([{ type: 'pts', x: k === 'teff' ? b.teff : b.bprp, y: b.mg, fill: COL.grey, size: 1, alpha: .75, legend: false }, { type: 'pts', x: X, y: Y, mask, fill: '#9CCBFA', size: 1.5, legend: false }, ...selLayer(X, Y, i, { size: 11 })]);
  const L = planetBG('m').map(l => ({ ...l, legend: false, size: l.size * .85 })); const g = [A('period')[i], A('gaia_m2_p50')[i]], f = [A('f_P')[i], A('f_m2_p50')[i]];
  const two = Boolean(multipleFor(i)); L.push({ type: 'h', at: [13], dash: [7, 4], legend: false }); if (!two && fin(g[0] + g[1])) L.push({ type: 'pts', x: [g[0]], y: [g[1]], eyb: [[A('gaia_m2_p16')[i]], [A('gaia_m2_p84')[i]]], exb: [[Math.max(1, g[0] - (A('period_error')[i] || 0))], [g[0] + (A('period_error')[i] || 0)]], errColor: '#000', errLw: 1.6, fill: '#fff', stroke: '#000', lw: 1.6, size: 5.2, legend: false });
  if (!two && fin(f[0] + f[1])) L.push({ type: 'pts', x: [f[0]], y: [f[1]], eyb: [[A('f_m2_p16')[i]], [A('f_m2_p84')[i]]], exb: [[Math.max(1, f[0] - (A('f_P_err')[i] || 0))], [f[0] + (A('f_P_err')[i] || 0)]], errColor: COL.red, errLw: 1.8, shape: 'star', fill: COL.red, stroke: '#000', lw: 1, size: 10, legend: false });
  const pair = multipleFor(i)?.fit;
  if (pair?.ok) pair.bodies.forEach((body, j) => {
    if (!fin(body.m)) return;
    const color = j === 0 ? COL.blue : COL.red;
    const layer = { type: 'pts', x: [body.P], y: [body.m], shape: 'diamond', fill: color, stroke: '#000', size: 7, legend: false };
    if (fin(body.m_p16) && fin(body.m_p84)) layer.eyb = [[body.m_p16], [body.m_p84]];
    if (fin(body.P_err)) layer.ex = [body.P_err];
    L.push(layer);
  });
  for (const sol of (multipleFor(i)?.solutions || []).filter(x => x.published).slice(0, 1)) sol.bodies.forEach((body, j) => {
    if (fin(body.m) && fin(body.P)) L.push({ type: 'pts', x: [body.P], y: [body.m], shape: 'diamond', fill: '#fff', stroke: j === 0 ? COL.blue : COL.red, lw: 1.8, size: 8, legend: false });
  });
  DP.mp.setLayers(L);
  $('#c-detail-mp').innerHTML = two ? `<b>Mass and period.</b> Two-companion system: filled diamonds are our joint fit, open diamonds Gaia's published solution (blue: shorter period, red: longer). Grey points show known planets.` : `<b>Mass and period.</b> The red star is our one-companion fit and the open circle is the Gaia catalogue orbit. Grey points show known planets.`;
  // observability
  const ra = A('ra')[i], de = A('dec')[i];
  const activeSite = META.sites[DP.nightSite];
  const O = activeSite.windows.map(({ start, end }) => ({ type: 'band', x: [jd(start), jd(end)], lo: [-5, -5], hi: [50, 50], legend: false }));
  let cap = '';
  for (const s of SITES) { const site = META.sites[s.id], y = DATES.map(d => hours(site, night(site, d + 1), ra, de)), on = s.id === DP.nightSite || (de >= 0 ? s.hemi > 0 : s.hemi < 0); O.push({ type: 'line', x: DATES, y, color: s.color, dash: s.dash, width: 2.5, name: site.name, off: false, hidden: false, _on: on }); if (on) cap += ` ${site.name} ${season(y)}.`; }
  DP.obs._known = null; DP.obs.setLayers(O.map(l => { const q = { ...l }; delete q._on; return q; })); for (const l of DP.obs.layers) { const o = O.find(q => q.name === l.name && q.name); if (o) l.hidden = !o._on; } DP.obs._legend(); DP.obs.draw();
  $('#c-obs').innerHTML = `<b>Observability.</b> Hours per night at airmass ≤ ${META.config.airmass} with the Sun below ${f2(META.sun_limit, 0)}°.${cap} Shading marks the ${activeSite.instrument} planning windows. Click a date to update the nightly tracks.`;
  observingNightPlot(i); rvPlot(i); rvTimeline(i);
}
function chooseObservingNight(date) {
  DP.chosenNight = date;
  if (S.sel >= 0) observingNightPlot(S.sel);
}
function defaultObservingNight(site, ra, dec) {
  let best = [jd(site.windows[0].start), -1];
  for (const { start, end } of site.windows) {
    const days = DATES.filter(d => d >= jd(start) && d <= jd(end));
    const values = days.map(d => hours(site, night(site, d + 1), ra, dec));
    const peak = Math.max(...values);
    const high = days.filter((_, j) => values[j] >= peak - 0.05);
    if (high.length && peak > best[1]) best = [high[Math.floor(high.length / 2)], peak];
    if (peak >= META.min_night_hours) break;
  }
  return fromJD(best[0]).toISOString().slice(0, 10);
}
function observingNightPlot(i) {
  const site = META.sites[DP.nightSite];
  const target = { ra: A('ra')[i], dec: A('dec')[i], distancePc: A('dist_pc')[i] };
  const canPlot = fin(target.ra) && fin(target.dec) && Math.abs(target.dec) <= 90;
  const date = DP.chosenNight || (canPlot ? defaultObservingNight(site, target.ra, target.dec) : site.windows[0].start);
  const key = `${i}:${DP.nightSite}:${date}`;
  if (DP.nightKey === key) return;
  DP.nightKey = key; $('#night-date').value = date; $('#night-site').value = DP.nightSite;
  if (!canPlot) {
    DP.track.setLayers([]); DP.moon.setLayers([]); $('#c-night').textContent = 'Coordinates unavailable';
    return;
  }
  const limit = Math.asin(1 / META.config.airmass) / deg;
  const t = observingNightTracks(Astronomy, date, site, target, META.sun_limit, limit);
  DP.nightStart = t.start;
  DP.timeFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: site.timezone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' });
  DP.track.spec.x.label = DP.moon.spec.x.label = `Time (${site.clock})`;
  const darkness = (low, high) => {
    const layers = [];
    for (let j = 0; j < t.clock.length; j++) {
      if (!t.dark[j]) continue;
      const start = t.clock[j];
      while (t.dark[j + 1]) j++;
      layers.push({ type: 'band', x: [start, t.clock[j]], lo: [low, low], hi: [high, high], legend: false });
    }
    return layers;
  };
  const curve = (y, name, color, dash = []) => ({ type: 'line', x: t.clock, y, name, color, dash, width: 2 });
  DP.track.setLayers([...darkness(-20, 90), { type: 'h', at: [0], color: COL.mid, dash: [], legend: false },
    { type: 'h', at: [limit], dash: [6, 4], legend: false }, curve(t.altitude, 'Star altitude', COL.blue), curve(t.moonAltitude, 'Moon altitude', COL.red)]);
  DP.moon.setLayers([...darkness(0, 180),
    curve(t.moonSeparation.map((value, j) => t.moonUp[j] ? value : NaN), 'Moon above horizon', COL.red),
    curve(t.moonSeparation.map((value, j) => t.moonUp[j] ? NaN : value), 'Moon below horizon', COL.mid, [5, 4])]);
  $('#c-night').textContent = !t.hasUsableTime ? 'No time within the observing limits' : t.closestMoon === null ? 'Moon below the horizon during usable time' : `Closest Moon during usable time ${f2(t.closestMoon, 1)}°`;
}
function season(y) { let best = 0, k0 = -1; for (let k = 0; k < y.length; k++) if (y[k] > best) { best = y[k]; k0 = k; } if (best <= 0) return 'never above the limit'; const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], ok = y.slice(0, 365).map(v => v >= 2), dd = k => { const q = fromJD(DATES[k] + .1); return `${q.getUTCDate()} ${M[q.getUTCMonth()]}`; }; if (ok.every(Boolean)) return 'all year (≥ 2 h)'; if (!ok.some(Boolean)) return `at most ${f2(best, 1)} h`; let st = ok.findIndex((v, k) => v && !ok[(k + 364) % 365]), k = st; while (ok[(k + 1) % 365] && k - st < 365) k++; return `≥ 2 h from ${dd(st)} to ${dd(k % 365)}`; }
function orbEl(i) {                       // orbit for the RV prediction: our fit, or the Gaia orbit when there is no fit
  const v = k => A(k)[i], se = k => fin(v(k)) ? v(k) : 0;
  if (CAT.fit_ok[i] && fin(v('f_P') + v('f_K1') + v('f_omega') + v('f_Tp'))) return { src: 'our one-companion fit', P: v('f_P'), e: v('f_e'), Tp: v('f_Tp'), w: v('f_omega'), K: v('f_K1'), sP: se('f_P_err'), se: se('f_e_err'), sT: se('f_Tp_err'), sw: se('f_omega_err'), sK: se('f_K1_err') };
  if (fin(v('period') + v('gaia_k1_ms') + v('omega_deg') + v('t_periastron'))) return { src: 'the Gaia orbit', P: v('period'), e: v('eccentricity'), Tp: v('t_periastron'), w: v('omega_deg'), K: v('gaia_k1_ms'), sP: se('period_error'), se: se('eccentricity_error'), sT: se('t_periastron_error'), sw: se('omega_deg_error'), sK: v('gaia_k1_ms') * (fin(v('significance')) ? 1 / v('significance') : .1) };
  return null;
}
const rvModel = (t, P, e, Tp, w, K) => { const E = kep(2 * Math.PI * (t - 2457936.875 - Tp) / P, e), nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2)); return K * (Math.cos(nu + w) + e * Math.cos(w)); };
const RVSTYLE = { 'NEID HR (pre-2022 shutdown)': ['circle', '#fff', COL.blue], 'NEID HR (post-2022 shutdown)': ['circle', COL.blue, COL.blue], 'NEID HE (pre-2022 shutdown)': ['up', '#fff', COL.blue], 'NEID HE (post-2022 shutdown)': ['up', COL.blue, COL.blue], 'HARPS-pre': ['circle', '#fff', '#000'], 'HARPS-post': ['circle', '#000', '#000'], 'HIRES-pre': ['square', '#fff', COL.red], 'HIRES-post': ['square', COL.red, COL.red], 'HIRES': ['square', COL.red, COL.red], 'APF': ['diamond', COL.mid, COL.mid], 'Lick': ['up', COL.grey, COL.mid] };
function rvFit(sets, o) {                 // one offset per instrument, node branch chosen to fit; returns offsets, branch and rms values
  const out = {}; let best = null;
  for (const s of [1, -1]) { let chi = 0, sr = 0, n = 0; const off = []; for (const d of sets) { let sw = 0, sv = 0; const m = d.t.map(t => o ? s * rvModel(t + 2450000, o.P, o.e, o.Tp, o.w * deg, o.K) : 0); d.t.forEach((_, k) => { const w = 1 / (d.e[k] ** 2 + 9); sw += w; sv += w * (d.v[k] - m[k]); }); const c = sv / sw; off.push(c); d.t.forEach((_, k) => { const r = d.v[k] - m[k] - c; chi += r * r / (d.e[k] ** 2 + 9); sr += r * r; n++; }); } const q = { s, off, chi, rms: Math.sqrt(sr / Math.max(1, n - sets.length)), n }; if (!best || chi < best.chi) best = q; if (!o) break; }
  return best;
}
function rvTimeline(i) {
  const rows = (typeof RVTL !== 'undefined' && RVTL[CAT.source_id[i]]) || [], pl = DP.rvtl; pl.view = null;
  if (!rows.length) {
    DP.tlr = [2000, 2027]; DP.tly = [-1, 1]; pl.setLayers([]);
    $('#c-rvtl').innerHTML = '<b>Archival observation dates.</b> No dated records.'; return;
  }
  const all = rows.flatMap(r => ['r', 'f', 's', 'u'].flatMap(k => r[k] || [])), lo = Math.min(...all), hi = Math.max(...all), pad = Math.max(.3, (hi - lo) * .04), L = [];
  DP.tlr = [lo - pad, hi + pad]; DP.tly = [-0.8, rows.length - 0.2];
  const kinds = [['r', 'Usable RV', 'circle', COL.blue, COL.blue], ['f', 'RV failing QA', 'circle', '#fff', COL.blue], ['s', 'Spectrum', 'square', COL.grey, COL.grey], ['u', 'Possible duplicate spectrum', 'square', '#fff', COL.grey]];
  for (const [k, name, shape, fill, stroke] of kinds) {
    const x = rows.flatMap(r => r[k] || []), y = rows.flatMap((r, j) => (r[k] || []).map(() => j)); if (!x.length) continue;
    L.push({ type: 'pts', x, y, shape, fill, stroke, lw: 1, size: 2.6, name, pick: true, idx: x.map((_, q) => q), tipText: rows.flatMap(r => (r[k] || []).map(v => `${escapeHtml(r.i)}<br>${f2(v, 2)} · ${name}`)) });
  }
  rows.forEach((r, j) => L.push({ type: 'ann', s: r.i, fx: 0.01, fy: (DP.tly[1] - j - 0.32) / (DP.tly[1] - DP.tly[0]), size: 11.5, align: 'left' }));
  pl.setLayers(L);
  $('#c-rvtl').innerHTML = '<b>Archival observation dates.</b>';
}
function rvPlot(i) {
  const sets = RVS[CAT.source_id[i]] || [], o = orbEl(i), nt = sets.reduce((q, d) => q + d.t.length, 0); DP.rv.view = null;
  if (!o && !nt) { DP.vr = [-1, 1]; DP.rvr = [DATES[0], DATES[730]]; DP.rv.setLayers([]); $('#c-rv').innerHTML = '<b>RVs.</b> No orbit and no archival RVs.'; return; }
  const t1 = DATES[730], t0 = nt ? Math.min(...sets.map(d => d.t[0])) + 2450000 : DATES[0], pad = (t1 - t0) * .03; DP.rvr = [nt ? t0 - pad : t0, t1 + (nt ? pad : 0)]; DP.rv.spec.x.label = nt ? 'Year' : 'Date';
  const L = [], f = nt ? rvFit(sets, o) : { s: 1, off: [] }, flat = nt ? rvFit(sets, null) : null; let lo = 1e9, hi = -1e9, sp = NaN, cap = '';
  if (o) {
    const span = DP.rvr[1] - DP.rvr[0], nl = Math.min(6000, Math.max(400, Math.ceil(span / o.P * 30))), nb = Math.min(1500, Math.max(240, Math.ceil(span / o.P * 14))), g = (n, k) => Array.from({ length: n }, (_, q) => DP.rvr[0] + span * q / (n - 1)), tl = g(nl), tb = g(nb), rnd = mulberry(12345), nr = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2831853 * rnd()), D = [];
    for (let k = 0; k < 100; k++) { const q = [Math.max(.2 * o.P, o.P + nr() * o.sP), Math.max(0, Math.min(.95, o.e + nr() * o.se)), o.Tp + nr() * o.sT, (o.w + nr() * o.sw) * deg, Math.max(0, o.K + nr() * o.sK)]; D.push(tb.map(t => f.s * rvModel(t, ...q))); }
    const bl = [], bh = []; tb.forEach((_, k) => { const c = D.map(d => d[k]).sort((a, b) => a - b); bl.push(c[16]); bh.push(c[83]); }); const y = tl.map(t => f.s * rvModel(t, o.P, o.e, o.Tp, o.w * deg, o.K)); lo = Math.min(...bl, ...y); hi = Math.max(...bh, ...y);
    L.push({ type: 'band', x: tb, lo: bl, hi: bh, name: '68% of draws', edge: '#B9D3B9' }, { type: 'line', x: tl, y, color: COL.blue, width: nt ? 1.8 : 2.5, name: `Prediction (${o.src})` }); sp = Math.hypot(o.sT, (DATES[365] - 2457936.875) / o.P * o.sP) / o.P;
  }
  sets.forEach((d, k) => { const st = RVSTYLE[d.i] || ['circle', '#000', '#000'], X = d.t.map(t => t + 2450000), Y = d.v.map(v => v - f.off[k]); lo = Math.min(lo, ...Y); hi = Math.max(hi, ...Y); L.push({ type: 'pts', x: X, y: Y, ey: d.e, errColor: st[2], errLw: .9, cap: 0, shape: st[0], fill: st[1], stroke: st[2], lw: 1.1, size: 2.9, name: d.i + (d.s === 'ESO DRS' ? ' (DRS)' : ''), err: true, idx: X.map((_, q) => q), pick: true, tipText: d.t.map((t, q) => `${d.i}, ${f2(2000 + (t + 2450000 - 2451544.5) / 365.25, 2)}<br>${f2(Y[q], 1)} ± ${f2(d.e[q], 1)} m/s`) }); });
  const m = (hi - lo) * .09 || 1; DP.vr = [lo - m, hi + m]; DP.rv.setLayers(L);
  if (nt) cap = `<b>Archival RVs</b> (nightly means, one offset per instrument): rms ${f2(flat.rms, 1)} m s<sup>−1</sup> about a constant` + (o ? `, ${f2(f.rms, 1)} m s<sup>−1</sup> about the curve predicted by ${o.src}, K = ${pm(o.K, o.sK, 0)} m s<sup>−1</sup> (fitted: one offset per instrument and the node branch).` : '.') + (fin(sp) && sp > .15 ? ` The phase of the prediction is uncertain (${f2(sp, 2)} of an orbit in 2028).` : '');
  else cap = `<b>Predicted RV</b> from ${o.src}, K = ${pm(o.K, o.sK, 0)} m s<sup>−1</sup>. The sign is unknown (node ambiguity); phase uncertainty in 2028: ${f2(sp, 2)} of an orbit. No HARPS or HIRES RVs in the archives.`;
  $('#c-rv').innerHTML = cap;
}
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function epochPlots(i, d) {
  if (!d) {
    for (const k of ['sky', 'eta', 'res', 'pg']) { DP[k].view = null; DP[k].setLayers([]); }
    $('#c-sky').innerHTML = $('#c-pg').innerHTML = '';
    $('#c-eta').innerHTML = CAT.shard[i] >= 0 ? 'Loading…' : '<b>No epoch astrometry</b> for this star.';
    return;
  }
  const pair = multipleFor(i)?.fit;
  const joint = DP.model === 'joint' && d.joint && pair?.ok;
  const fields = joint ? d.joint : d;
  const bodies = joint ? pair.bodies : [singleElements(i)];
  const modelName = joint ? 'Star + two companions' : 'Star + one companion';
  const rms = joint ? pair.rms : A('f_rms_comp')[i];
  const reduced = joint ? pair.reduced_chi2 : A('f_rchi2_comp')[i];
  const offset = t => bodies.reduce(([x, y], body) => {
    const [dx, dy] = orbitXY(body, t);
    return [x + dx, y + dy];
  }, [0, 0]);
  const n = d.t.length, T = d.t.map(t => 2017.5 + t), us = a => a.map(v => v / 1e3);
  const o = us(fields.o), m = us(fields.m), r = us(fields.r), r1 = us(d.r1), e = us(d.e);
  const mx = (...a) => Math.max(...a.map(q => Math.max(...q.map(Math.abs))));
  const P = A('f_P')[i], slw = A('f_sigma_lw')[i], t0 = Math.min(...T), t1 = Math.max(...T), pad = (t1 - t0) * .05;
  // Display separate reflex components and their sum in the sky plane.
  const span = joint ? t1 - t0 : Math.min(P, 1e4) / 365.25;
  const steps = joint ? Math.min(2500, Math.max(720, Math.ceil(span * 365.25 / bodies[0].P * 24))) : 720;
  const path = Array.from({ length: steps + 1 }, (_, k) => offset(d.t[0] + span * k / steps));
  const ox = path.map(q => q[0]), oy = path.map(q => q[1]), sx = [], sy = [], tips = [];
  const scan = { x0: [], y0: [], x1: [], y1: [] }, residual = { x0: [], y0: [], x1: [], y1: [] };
  for (let k = 0; k < n; k++) {
    const [dx, dy] = offset(d.t[k]), x = dx + r[k] * d.s[k], y = dy + r[k] * d.c[k];
    sx.push(x); sy.push(y);
    scan.x0.push(x - e[k] * d.s[k]); scan.x1.push(x + e[k] * d.s[k]);
    scan.y0.push(y - e[k] * d.c[k]); scan.y1.push(y + e[k] * d.c[k]);
    residual.x0.push(dx); residual.y0.push(dy); residual.x1.push(x); residual.y1.push(y);
    tips.push(`${f2(T[k], 2)}<br>η = ${f2(o[k], 3)} ± ${f2(e[k], 3)} mas<br>model ${f2(m[k], 3)}, residual ${f2(r[k], 3)}`);
  }
  const companionTracks = joint ? bodies.map((body, j) => {
    const track = Array.from({ length: 361 }, (_, k) => orbitXY(body, (body.Tp + body.P * k / 360) / 365.25));
    return { type: 'line', x: track.map(q => q[0]), y: track.map(q => q[1]), color: j === 0 ? COL.blue : COL.red, width: 1.6, dash: [5, 4], name: j === 0 ? 'Shorter-period component' : 'Longer-period component' };
  }) : [];
  const radius = 1.12 * Math.max(mx(sx, sy), joint || P < 6000 ? mx(ox, oy) : 0, ...companionTracks.map(track => mx(track.x, track.y)));
  DP.r = [-radius, radius]; DP.sky.view = null;
  const skyLayers = [...companionTracks,
    { type: 'line', x: ox, y: oy, color: joint ? '#000' : COL.blue, width: 2.6, name: joint ? 'Combined reflex motion' : 'Fitted orbit' },
    { type: 'seg', ...residual, color: COL.blue, width: .8, legend: false },
    { type: 'seg', ...scan, color: '#000', width: 1.3, legend: false },
    { type: 'pts', x: sx, y: sy, idx: sx.map((_, k) => k), fill: '#000', size: 2.4, pick: true, tipText: tips, name: 'Transits', err: true },
    { type: 'pts', x: [0], y: [0], shape: 'plus', stroke: '#000', lw: 1.6, size: 6, legend: false },
  ];
  if (!joint) {
    const [x, y] = offset(bodies[0].Tp / 365.25);
    skyLayers.push({ type: 'pts', x: [x], y: [y], shape: 'square', fill: COL.red, stroke: '#000', lw: .8, size: 4, name: 'Periastron' });
  }
  DP.sky.setLayers(skyLayers);
  $('#c-sky').innerHTML = joint ? '<b>Host-star reflex motion on the sky.</b> The solid curve sums both Keplerians over the observed time span. The dashed curves show each component separately. Error bars lie along the scan direction.' : '<b>Orbit of the star on the sky,</b> after removing parallax and proper motion. Error bars lie along the scan direction. The cross marks the barycenter.';
  const tt = Array.from({ length: 500 }, (_, k) => t0 - pad + (t1 - t0 + 2 * pad) * k / 499);
  const env = tt.map(t => Math.hypot(...offset(t - 2017.5)));
  DP.tr = [t0 - pad, t1 + pad];
  const Y = 1.18 * Math.max(mx(o), mx(m)); DP.yr = [-Y, Y * 1.28]; DP.eta.view = null;
  const ix = o.map((_, k) => k), short = v => v >= 1e4 ? Number(v.toPrecision(3)).toLocaleString('en-US') : f2(v, v < 100 ? 1 : 0);
  const annotation = joint ? `Δ*χ*^{2} = ${short(pair.dchi2)} (one vs. two)   ΔBIC = ${short(pair.dbic)}` : `Δ*χ*^{2} = ${short(A('f_dchi2')[i])} (DR4 errors), ${short(A('f_dchi2_scaled')[i])} (scaled), ${short(A('f_dchi2_lw')[i])} (L&W noise)`;
  DP.eta.setLayers([
    { type: 'band', x: tt, lo: env.map(v => -v), hi: env, name: 'Orbit, any scan angle', edge: '#B9D3B9' },
    { type: 'seg', x0: T, x1: T, y0: o, y1: m, color: '#9CCBFA', width: 1, legend: false },
    { type: 'pts', x: T, y: o, ey: e, fill: '#000', errColor: '#000', size: 2.6, idx: ix, pick: true, tipText: tips, name: 'Gaia DR4', err: true },
    { type: 'pts', x: T, y: m, fill: '#fff', stroke: COL.blue, lw: 1.8, size: 3, name: modelName, idx: ix, pick: true, tipText: tips },
    { type: 'ann', s: annotation, fx: .015, fy: .1, size: 15, halo: true },
  ]);
  const RR = Math.max(3.2 * rms, 1.15 * mx(r), 2.2 * (fin(slw) ? slw : 0)); DP.rr = [-RR, RR]; DP.res.view = null;
  const stat = (rmsv, chi, dof) => `rms ${f2(rmsv * 1e3, 0)} *μ*as, *χ*^{2}/dof ${short(chi)}/${fin(dof) ? f2(dof, 0) : '–'}`;   // each model's scatter and chi2 (DR4 errors)
  const residualLayers = [
    { type: 'h', at: [0], dash: [], width: 1.2, legend: false },
    { type: 'pts', x: T, y: r1, fill: 'none', stroke: COL.red, lw: 1.1, size: 2.8, name: `Single star: ${stat(A('f_rms_single')[i], A('f_chi2_single')[i], A('f_dof_single')[i])}`, off: true },
    { type: 'pts', x: T, y: r, ey: e, errColor: '#000', fill: '#000', size: 2.6, idx: ix, pick: true, tipText: tips, name: `${modelName}: ${stat(rms, joint ? pair.chi2 : A('f_chi2_comp')[i], joint ? pair.dof : A('f_dof_comp')[i])}`, err: true },
  ];
  if (fin(slw)) residualLayers.unshift({ type: 'band', x: [2000, 2040], lo: [-slw, -slw], hi: [slw, slw], name: `L&W expected ±${f2(slw * 1e3, 0)} *μ*as`, edge: '#B9D3B9' });
  if (joint) residualLayers.push({ type: 'pts', x: T, y: us(d.r), fill: 'none', stroke: COL.blue, size: 2.8, name: `Star + one companion: ${stat(A('f_rms_comp')[i], A('f_chi2_comp')[i], A('f_dof_comp')[i])}`, off: true });
  DP.res.setLayers(residualLayers);
  $('#c-eta').innerHTML = `<b>Along-scan coordinate <i>η</i></b> of ${n} transits after removing position, parallax, and proper motion (top), with residuals below. Reduced χ² is ${f2(reduced, 2)} for the ${joint ? 'two-companion' : 'one-companion'} fit.`;
  if (d.pg?.length) {
    const px = Array.from({ length: 160 }, (_, k) => Math.pow(10, Math.log10(15) + (k + .5) / 160 * Math.log10(1e4 / 15)));
    const layers = [{ type: 'v', at: [P], color: COL.red, width: 2, dash: [], name: 'One-companion fit' }];
    if (fin(A('period')[i])) layers.push({ type: 'v', at: [A('period')[i]], color: '#000', width: 1.6, dash: [6, 4], name: 'Gaia' });
    if (pair?.ok) layers.push({ type: 'v', at: pair.bodies.map(body => body.P), color: COL.blue, width: 1.6, dash: [3, 3], name: 'Joint fit periods' });
    layers.push({ type: 'line', x: px, y: d.pg, color: COL.blue, width: 1.9, legend: false });
    DP.pgm = 1.2 * Math.max(...d.pg); DP.pg.view = null; DP.pg.setLayers(layers);
    $('#c-pg').innerHTML = '<b>One-companion period search.</b> Best Δχ² using DR4 errors at each period over all eccentricities and phases.';
  } else {
    DP.pg.setLayers([]); $('#c-pg').innerHTML = '';
  }
}
const PAIR_ROWS = [
  ['Period (d)', 'P', 1], ['Eccentricity', 'e', 3], ['Periastron (d from J2017.5)', 'Tp', 1],
  ['Photocentre semimajor axis (mas)', 'a0', 4], ['Inclination (°)', 'incl', 1],
  ['Argument of periastron (°)', 'omega', 1], ['Position angle of the ascending node (°)', 'node', 1],
  ['Companion mass (Jupiter masses)', 'm', 2], ['Orbital semimajor axis (au)', 'sma_au', 2],
  ['Predicted RV semi-amplitude (m/s)', 'K1', 1],
];
function pairCell(body, key, decimals) {
  if (!body) return '–';
  if (key === 'm' && fin(body.m_p16) && fin(body.m_p84)) return `${f2(body.m, decimals)} <span class="dim">(${f2(body.m_p16, decimals)}–${f2(body.m_p84, decimals)})</span>`;
  if (fin(body[key]) && fin(body[key + '_err_m']) && fin(body[key + '_err_p'])) return `${f2(body[key], decimals)} <span class="dim">−${f2(Math.abs(body[key + '_err_m']), decimals)} / +${f2(Math.abs(body[key + '_err_p']), decimals)}</span>`;
  return pm(body[key], body[key + '_err'], decimals);
}
// Two-companion systems: our joint fit and Gaia's published elements in one table (shorter- and longer-period companion each)
function pairCompare(fitBodies, gaiaBodies, caption, gaiaLabel) {
  const cols = [...(fitBodies ? [['This fit', fitBodies]] : []), ...(gaiaBodies ? [[gaiaLabel || 'Gaia DR4', gaiaBodies]] : [])];
  const rows = PAIR_ROWS.filter(([, key]) => cols.some(([, bs]) => bs.some(body => fin(body[key]))));
  const head = cols.map(([lab]) => `<th class="n">${lab}: shorter <i>P</i></th><th class="n">${lab}: longer <i>P</i></th>`).join('');
  const wrap = el('div', { className: 'tabwrap' });
  wrap.innerHTML = `<table><caption></caption><thead><tr><th>Parameter</th>${head}</tr></thead><tbody>${rows.map(([name, key, d]) => `<tr><td>${name}</td>${cols.map(([, bs]) => [0, 1].map(j => `<td class="n">${pairCell(bs[j], key, d)}</td>`).join('')).join('')}</tr>`).join('')}</tbody></table>`;
  wrap.querySelector('caption').textContent = caption;
  return wrap;
}
function pairTable(bodies, caption) {
  const parameters = [
    ['Period (d)', 'P', 1], ['Eccentricity', 'e', 3], ['Periastron (d from J2017.5)', 'Tp', 1],
    ['Photocentre semimajor axis (mas)', 'a0', 4], ['Inclination (°)', 'incl', 1],
    ['Argument of periastron (°)', 'omega', 1], ['Position angle of the ascending node (°)', 'node', 1],
    ['Companion mass (Jupiter masses)', 'm', 2], ['Orbital semimajor axis (au)', 'sma_au', 2],
    ['Predicted RV semi-amplitude (m/s)', 'K1', 1],
  ];
  const format = (body, key, decimals) => {
    if (key === 'm' && fin(body.m_p16) && fin(body.m_p84)) {
      return `${f2(body.m, decimals)} <span class="dim">(${f2(body.m_p16, decimals)}–${f2(body.m_p84, decimals)})</span>`;
    }
    if (fin(body[key]) && fin(body[key + '_err_m']) && fin(body[key + '_err_p'])) {
      return `${f2(body[key], decimals)} <span class="dim">−${f2(Math.abs(body[key + '_err_m']), decimals)} / +${f2(Math.abs(body[key + '_err_p']), decimals)}</span>`;
    }
    return pm(body[key], body[key + '_err'], decimals);
  };
  const rows = parameters.filter(([, key]) => bodies.some(body => fin(body[key])));
  const wrap = el('div', { className: 'tabwrap' });
  wrap.innerHTML = `<table><caption></caption><thead><tr><th>Parameter</th><th class="n">Shorter-period companion</th><th class="n">Longer-period companion</th></tr></thead><tbody>${rows.map(([name, key, digits]) => `<tr><td>${name}</td>${bodies.map(body => `<td class="n">${format(body, key, digits)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  wrap.querySelector('caption').textContent = caption;
  return wrap;
}

function multipleTables(i) {
  const panel = $('#t-multiple'), multiple = multipleFor(i);
  panel.replaceChildren();
  panel.hidden = !multiple;
  if (!multiple) return;
  const { fit, solutions } = multiple, gaia = solutions.filter(s => s.published);
  panel.append(el('h3', { textContent: 'Two-companion solution' }));
  if (fit?.ok) {
    const oneChi2 = A('f_chi2_comp')[i], oneDof = A('f_dof_comp')[i];
    panel.append(el('p', { className: 'note', textContent: `Two companions, DR4 errors: χ²/dof = ${f2(fit.chi2, 1)}/${fit.dof}${fin(fit.reduced_chi2) ? ` (reduced ${f2(fit.reduced_chi2, 2)})` : ''}. Against one companion (χ²/dof = ${f2(oneChi2, 1)}/${f2(oneDof, 0)}): Δχ² = ${f2(fit.dchi2, 1)}, ΔBIC = ${f2(fit.dbic, 1)} (positive favors two companions).` }));
  } else {
    panel.append(el('p', { className: 'note', textContent: fit?.note || (CAT.fit_ok[i] ? 'No joint fit for this system.' : 'No joint fit: this star has no epoch astrometry.') }));
  }
  const g0 = gaia[0];
  if ((fit?.ok) || g0) panel.append(pairCompare(fit?.ok ? fit.bodies : null, g0 ? g0.bodies : null, fit?.ok ? 'Joint fit to the Gaia epoch astrometry and the Gaia DR4 two-companion solution' : 'Gaia DR4 two-companion solution', g0 ? 'Gaia DR4' : ''));
  const notes = [];
  if (g0) notes.push(`Gaia: ${[g0.label, g0.solution_type, g0.solution_id].filter(Boolean).join(' · ')}.`);
  if (fit?.ok) { notes.push(`Our fit seeded by ${fit.seed_source}; mass intervals are the 16th–84th percentiles for dark companions.`); if (!fit.covariance) notes.push('The joint covariance is poorly constrained.'); if (fit.bound) notes.push('The solution reached a search bound.'); }
  if (notes.length) panel.append(el('p', { className: 'note dim', textContent: notes.join(' ') }));
  for (const solution of gaia.slice(1)) {                            // further published solutions (e.g. the supplementary table)
    const d = el('details', {}, el('summary', { textContent: [solution.label, solution.solution_type, solution.solution_id].filter(Boolean).join(' · ') }));
    d.append(pairCompare(null, solution.bodies, 'Gaia DR4 two-companion solution', 'Gaia DR4')); panel.append(d);
  }
  for (const solution of solutions.filter(s => !s.published)) panel.append(el('p', { className: 'note dim', textContent: `${solution.label} peaks at ${solution.bodies.map(body => `${f2(body.P, 1)} d`).join(' and ')}.` }));
}

function stellarValue(i, key, digits, calibration = '') {
  const value = CAT[key + calibration]?.[i];
  if (!fin(value)) return '–';
  const lo = CAT[key + '_lower' + calibration]?.[i], hi = CAT[key + '_upper' + calibration]?.[i];
  return fin(lo) && fin(hi) ? `${f2(value, digits)} (${f2(lo, digits)}–${f2(hi, digits)})` : f2(value, digits);
}

function stellarComparison(caption, headings, rows) {
  const table = el('table', {}, el('caption', { textContent: caption }));
  const header = el('tr', {}, ...headings.map((label, j) => el('th', { textContent: label, className: j > 0 && j < 4 ? 'n' : '' })));
  table.append(el('thead', {}, header));
  const body = el('tbody');
  for (const [parameter, ...cells] of rows) {
    const name = el('th', { scope: 'row' }); name.innerHTML = parameter;
    body.append(el('tr', {}, name, ...cells.map((value, j) => el('td', { textContent: value, className: j < 3 ? 'n' : '' }))));
  }
  table.append(body);
  return el('div', { className: 'tabwrap stellar-comparison' }, table);
}

function stellarTables(i) {
  const element = $('#t-star');
  const value = key => CAT[key]?.[i];
  const useSpec = !(value('bp_rp') > 1.5);
  const atmosphere = [
    ['<i>T</i><sub>eff</sub> (K)', 'teff', 0], ['log <i>g</i> (cgs)', 'logg', 2], ['[M/H]', 'mh', 2],
    ['[Fe/H]', 'feh', 2], ['[α/Fe]', 'alphafe', 2],
  ].map(([label, key, digits]) => {
    const calibration = fin(value(key + '_gspspec_calib')) ? '_calib' : '';
    const spec = stellarValue(i, key + '_gspspec', digits, calibration);
    const phot = stellarValue(i, key + '_gspphot', digits);
    const abundance = key === 'feh' || key === 'alphafe';
    const adopted = abundance ? (useSpec ? spec : '–') : pm(value(key), value(key + '_error'), digits);
    let source = abundance ? 'GSP-Spec' : value(key + '_source');
    if (source === 'GSP-Spec' && calibration) source += ' (calibrated)';
    return [label, adopted, phot, spec, adopted === '–' ? '–' : source || '–'];
  });
  const properties = [
    ['<i>M</i><sub>★</sub> (M<sub>⊙</sub>)', 'mass', 'mstar_use', 'mstar_source', 2],
    ['<i>R</i><sub>★</sub> (R<sub>⊙</sub>)', 'radius', 'rstar', 'rstar_source', 2],
    ['<i>L</i><sub>★</sub> (L<sub>⊙</sub>)', 'lum', 'lum', 'lum_source', 3],
    ['Age (Gyr)', 'age', 'age', 'age_source', 1],
  ].map(([label, key, adopted, source, digits]) => [label, pm(value(adopted), value(adopted + '_error'), digits),
    stellarValue(i, key + '_flame_spec', digits), stellarValue(i, key + '_flame', digits), value(source) || '–']);
  const flags = value('flags_gspspec');
  const nodes = [
    stellarComparison('Atmospheric parameters', ['Parameter', 'Adopted value', 'GSP-Phot', 'GSP-Spec', 'Source'], atmosphere),
    el('p', { className: 'note dim', textContent: 'The GSP-Spec column shows the calibrated value when Gaia provides one. Parentheses give the published 16th–84th percentile interval.' }),
  ];
  if (!useSpec) nodes.push(el('p', { className: 'note dim', textContent: 'The adopted values use GSP-Spec only for BP − RP ≤ 1.5.' }));
  if (flags) nodes.push(el('details', { className: 'stellar-flags' }, el('summary', { textContent: 'GSP-Spec quality flags' }), el('code', { textContent: flags })));
  nodes.push(stellarComparison('Stellar properties', ['Parameter', 'Adopted value', 'FLAME-Spec', 'FLAME', 'Source'], properties));
  element.prepend(...nodes);
}

function tables(i) {
  const v = k => A(k)[i], tr = r => `<tr>${r.map((c, k) => `<td class="${k ? 'n' : ''}">${c}</td>`).join('')}</tr>`, ok = CAT.fit_ok[i], F = (k, d) => ok ? pm(v('f_' + k), v('f_' + k + '_err'), d) : '–', g = (k, e, d) => pm(v(k), v(e), d), p3 = (a, b, c, d = 1) => fin(v(b)) ? `${f2(v(b), d)} <span class="dim">(${f2(v(a), d)}–${f2(v(c), d)})</span>` : '–';
  $('#t-orb').hidden = Boolean(multipleFor(i));                // two companions: the two-companion panel replaces this table
  $('#t-orb').innerHTML = `<div class="tabwrap"><table><caption>One-companion orbit</caption><thead><tr><th>Parameter</th><th class="n">This fit (lmfit)</th><th class="n">Gaia catalogue</th></tr></thead><tbody>` + [
    ['Period (d)', F('P', 1), g('period', 'period_error', 1)], ['Eccentricity', F('e', 3), g('eccentricity', 'eccentricity_error', 3)], ['Periastron (d from J2017.5)', F('Tp', 1), g('t_periastron', 't_periastron_error', 1)], ['<i>a</i><sub>0</sub> (mas)', F('a0', 4), g('a0_mas', 'a0_mas_error', 4)],
    ['Inclination (°)', F('incl', 1), g('incl_deg', 'incl_deg_error', 1)], ['<i>ω</i> (°)', F('omega', 1), g('omega_deg', 'omega_deg_error', 1)], ['<i>Ω</i> (°)', F('node', 1), g('node_deg', 'node_deg_error', 1)], ['Parallax (mas)', F('plx', 3), g('parallax', 'parallax_error', 3)], ['<i>μ</i><sub>α∗</sub> (mas yr<sup>−1</sup>)', F('pmra', 3), f2(v('pmra'), 3)], ['<i>μ</i><sub>δ</sub> (mas yr<sup>−1</sup>)', F('pmdec', 3), f2(v('pmdec'), 3)],
    ['Companion mass (M<sub>Jup</sub>), 16–84%', ok ? p3('f_m2_p16', 'f_m2_p50', 'f_m2_p84') : '–', p3('gaia_m2_p16', 'gaia_m2_p50', 'gaia_m2_p84')], ['Semimajor axis (au)', ok ? f2(v('f_sma_au'), 2) : '–', f2(v('gaia_sma_au'), 2)], ['<i>K</i> (m s<sup>−1</sup>)', F('K1', 0), f2(v('gaia_k1_ms'), 0)],
    ['Δχ² (DR4 / scaled / L&W)', ok ? `${f2(v('f_dchi2'), 0)} / ${f2(v('f_dchi2_scaled'), 0)} / ${f2(v('f_dchi2_lw'), 0)}` : '–', ''], ['<i>a</i><sub>0</sub>/<i>σ</i>; SNR<sub>1</sub>', ok ? `${f2(v('f_a0_over_err'), 1)}; ${f2(v('f_snr1'), 1)}` : '–', `${f2(v('significance'), 1)}`], ['χ²/dof single; with companion', ok ? `${f2(v('f_chi2_single'), 0)}/${f2(v('f_dof_single'), 0)}; ${f2(v('f_chi2_comp'), 0)}/${f2(v('f_dof_comp'), 0)}` : '–', ''], ['Residual / DR4 error / L&W (μas)', ok ? `${f2(v('f_rms_comp') * 1e3, 0)} / ${f2(v('f_sig_med') * 1e3, 0)} / ${f2(v('f_sigma_lw') * 1e3, 0)}` : '–', ''], ['Alternate one-companion period (d) and Δχ²', ok ? `${f2(v('f_alt_P'), 1)}; ${f2(v('f_alt_dchi2'), 0)}` : '–', ''],
  ].map(tr).join('') + `</tbody></table></div><div class="note dim">${ok ? `Errors from the lmfit covariance, inflated by √χ²<sub>ν</sub> = ${f2(Math.sqrt(Math.max(1, v('f_rchi2_comp'))), 2)}. Dark companion assumed.` : ''} ${CAT.solution_type[i] ? 'Gaia solution: ' + CAT.solution_type[i] + (/^OrbitalAlternative(Acceleration|Jerk|Multiple)$/.test(CAT.solution_type[i]) ? ', its first Keplerian (nss_multiple_orbits; the star has no two-body orbit)' : '') + (CAT.orbit_table[i] === 'supplement' ? ' (bright-star supplement)' : '') : ''}</div>`;
  $('#t-star').innerHTML = `<div class="tabwrap"><table><caption>Host star (Gaia)${CAT.needs_sed_fit[i] ? ` <span class="warn">missing: ${CAT.missing_stellar[i]}; needs the SED fit</span>` : ''}</caption><thead><tr><th>Parameter</th><th class="n">Value</th><th class="n">Source</th></tr></thead><tbody>` + [
    ['<i>G</i>, <i>G</i><sub>BP</sub>, <i>G</i><sub>RP</sub>', [v('g_mag'), v('bp_mag'), v('rp_mag')].map(q => f2(q, 2)).join(', '), ''], ['<i>G</i><sub>BP</sub>−<i>G</i><sub>RP</sub>; <i>G</i><sub>BP</sub>−<i>G</i>; <i>G</i>−<i>G</i><sub>RP</sub>', [v('bp_rp'), v('bp_g'), v('g_rp')].map(q => f2(q, 3)).join('; '), ''], ['<i>J</i>, <i>H</i>, <i>K</i><sub>s</sub>', [v('j_m'), v('h_m'), v('ks_m')].map(q => f2(q, 2)).join(', '), fin(v('j_m')) ? '2MASS' : ''], ['<i>M</i><sub>G</sub>; distance (pc)', `${f2(v('abs_g'), 2)}; ${f2(v('dist_pc'), 1)}`, ''],
    ['Evolutionary state', CAT.ms_status[i] || '–', ''], ['Gaia RV; <i>v</i> broadening (km s<sup>−1</sup>)', `${pm(v('gaia_rv_kms'), v('gaia_rv_kms_error'), 2)}; ${f2(v('vbroad'), 1)}`, ''], ['RUWE; multi-peak (%)', `${f2(v('ruwe'), 2)}; ${f2(v('ipd_frac_multi_peak'), 0)}`, ''], ['RA, Dec (°)', `${f2(v('ra'), 5)}, ${f2(v('dec'), 5)}`, ''], ['HIP; TYC', `${CAT.hip[i] ? String(CAT.hip[i]).replace('.0', '') : '–'}; ${CAT.tyc[i] || '–'}`, ''],
  ].map(tr).join('') + '</tbody></table></div>';
  const starPanel = $('#t-star');
  const l = v('gal_l'), b = v('gal_b'), distance = v('gal_distance'), membership = cloudProbabilities(i);
  if (fin(l) && fin(b)) {
    const position = [`Galactic ℓ = ${f2(l, 2)}°, b = ${f2(b, 2)}°`];
    if (fin(distance)) position.push(`${f2(distance, 3)} kpc from the Sun`);
    if (membership.length) position.push(`Gaia cloud probabilities ${membership.join(', ')}`);
    starPanel.append(el('p', { className: 'note', textContent: position.join(' · ') }));
  }
  stellarTables(i);
  const X = XM[CAT.source_id[i]] || {}; let h = ''; const how = q => q.match_method + (fin(q.sep_arcsec) ? `, ${f2(q.sep_arcsec, 2)}″` : '');
  if (X.nea) h += `<div class="tabwrap"><table><caption>NASA Exoplanet Archive: ${X.nea[0].hostname} <span class="dim">(${how(X.nea[0])})</span></caption><thead><tr><th>Planet</th><th>Method</th><th class="n">P (d)</th><th class="n">M (M<sub>Jup</sub>)</th><th class="n">e</th><th class="n">K (m/s)</th><th>RV signal</th><th class="n">Year</th></tr></thead><tbody>` + X.nea.map(q => `<tr><td>${q.pl_name}${q.pl_controv_flag ? ' <span class="warn">controversial</span>' : ''}</td><td>${q.discoverymethod}</td><td class="n">${f2(q.pl_orbper, q.pl_orbper < 10 ? 3 : 1)}</td><td class="n">${q.pl_bmassprov === 'M-R relationship' ? '–' : f2(q.pl_bmassj, q.pl_bmassj < 1 ? 3 : 2) + (q.pl_bmassprov === 'Msini' ? ' sin <i>i</i>' : '')}</td><td class="n">${f2(q.pl_orbeccen, 2)}</td><td class="n">${f2(q.pl_rvamp, 1)}</td><td>${q.rv_flag ? 'yes' : 'no'}</td><td class="n">${q.disc_year || ''}</td></tr>`).join('') + `</tbody></table></div><div class="note">RV time series in the archive: ${X.nea[0].st_nrvc || 0}.</div>`;
  if (X.toi) h += `<div class="tabwrap"><table><caption>TOI list: TIC ${X.toi[0].tic} <span class="dim">(${how(X.toi[0])})</span></caption><thead><tr><th>TOI</th><th>Disp.</th><th class="n">P (d)</th><th class="n">R (R<sub>⊕</sub>)</th><th class="n">Spectra</th><th class="n">Images</th></tr></thead><tbody>` + X.toi.map(q => `<tr><td>${q.TOI}${q.planet_name ? ' = ' + q.planet_name : ''}</td><td class="${q.disp === 'FP' || q.disp === 'FA' ? 'warn' : ''}">${q.disp || ''}</td><td class="n">${f2(q.period, 4)}</td><td class="n">${f2(q.rp_re, 2)}</td><td class="n">${q.n_spec ?? ''}</td><td class="n">${q.n_img ?? ''}</td></tr>`).join('') + `</tbody></table></div>` + (X.toi[0].comments ? `<div class="note dim">${X.toi.map(q => q.comments).filter(Boolean).slice(0, 2).join(' | ')}</div>` : '');
  if (X.archive) {
    const note = spectraLow()[i] === spectraHigh()[i] ? '' : ' · possible duplicate spectra';
    h += `<div class="tabwrap"><table><caption>Archival observations · ${archiveSpectrumText(i)} spectra · ${archiveRvs()[i]} usable RVs${note}</caption>
      <thead><tr><th>Instrument</th><th>Sources</th><th class="n">Spectra</th><th class="n">Usable RVs</th><th>Observation dates</th></tr></thead><tbody>`
      + X.archive.map(q => `<tr><td>${escapeHtml(q.instrument)}</td><td>${escapeHtml(q.sources)}${q.rv_only ? `<div class="dim">${q.rv_only} documented by RVs only</div>` : ''}</td>
      <td class="n">${spectrumRange(q.spectra_min, q.spectra_max)}</td><td class="n">${q.usable_rvs}</td><td>${archiveDates(q) || '—'}</td></tr>`).join('')
      + '</tbody></table></div>';
  }
  $('#t-x').innerHTML = (h || '<table><caption>Cross-matches</caption></table><div class="note">No catalogue matches or archival observations found.</div>') + (CAT.dr3_asoi[i] ? '<div class="note">Gaia DR3 astrometric candidate (ASOI).</div>' : '') + `<div class="note dim">TOI list of ${((META.provenance || {}).toi || {}).time || '?'}; Exoplanet Archive of ${((META.provenance || {}).pscomppars || {}).time || '?'}.</div>`;
}
// ------------------------------------------------------------------ page
const VIS = new Map();
function refresh({ selectionOnly = false, followupOnly = false } = {}) {
  if (!selectionOnly) updateFollowupTargets();
  for (const p of PANELS) {
    if (followupOnly && !p.opt.followTOI) continue;
    if (selectionOnly && ['cal', 'ra', 'toi-ra'].includes(p.id)) continue;
    p.stale = true;
    if (p.isVisible) runPanel(p);
  }
  if (!selectionOnly && !followupOnly && detailBuilt && S.sel >= 0) detailPlots(S.sel);
}
function runPanel(p) { if (!p.built || !p.stale) return; p.stale = false; p.update(); p.cap.querySelector('.txt').innerHTML = p.caption(); }
function followupTabs(section) {
  const overview = section.querySelector('.grid');
  const figures = PANELS.filter(p => p.opt.followTOI).map(p => p.fig);
  const matches = el('div', { className: 'grid follow-pane', hidden: true }, ...figures);
  overview.classList.add('follow-pane');
  const tabs = el('div', { className: 'follow-tabs' });
  tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Follow-up views');
  const entries = [['overview', 'Overview', overview], ['toi', 'TOI–Gaia', matches]];
  const buttons = entries.map(([key, label, pane]) => {
    const button = el('button', { id: `tab-follow-${key}`, type: 'button', textContent: label });
    pane.id = `pane-follow-${key}`;
    pane.setAttribute('role', 'tabpanel'); pane.setAttribute('aria-labelledby', button.id);
    button.setAttribute('role', 'tab'); button.setAttribute('aria-controls', pane.id);
    tabs.append(button);
    return button;
  });
  const show = index => buttons.forEach((button, j) => {
    button.setAttribute('aria-selected', j === index); button.tabIndex = j === index ? 0 : -1;
    entries[j][2].hidden = j !== index;
  });
  buttons.forEach((button, j) => {
    button.onclick = () => show(j);
    button.onkeydown = e => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault(); show(1 - j); buttons[1 - j].focus();
    };
  });
  section.insertBefore(tabs, overview); section.append(matches); show(0);
}
function build() {
  $('#badge').textContent = META.badge; const top = $('#top'), secs = {}, L = 'abcdefghijklmnopqrstuvwxyz';
  for (const p of PANELS) {
    if (!secs[p.sec]) { const s = el('section', { className: 'sec', id: 'sec-' + p.sec.toLowerCase().replace(/\W/g, '') }); s.append(el('h2', { textContent: p.sec }), el('div', { className: 'grid' })); top.append(s); secs[p.sec] = s; const a = el('a', { textContent: p.sec }); a.onclick = () => s.scrollIntoView(); $('#nav').append(a); }
    const fig = el('figure', { id: 'fig-' + p.id, className: (p.opt.wide ? 'wide ' : '') + (p.opt.tall ? 'tall ' : '') + (p.opt.tall || p.opt.span2 ? 'span2 ' : '')  }), box = el('div', { className: 'plotbox' }), cap = el('figcaption'), x = el('button', { className: 'x', textContent: '⤢', title: 'Enlarge or restore this panel' }); x.onclick = () => { fig.classList.toggle('big'); setTimeout(() => { p.stale = true; runPanel(p); }, 60); };
    cap.append(x, el('span', { className: 'ctl' }), el('span', { className: 'txt' })); fig.append(box, cap); secs[p.sec].querySelector('.grid').append(fig); Object.assign(p, { fig, box, cap, stale: true, letter: L[letter++] });
    const ctx = { box, get ymax() { return p._y || 1; }, set ymax(v) { p._y = v; }, plot: s => { if (s.marg) fig.classList.add('marg'); const q = new Plot(box, Object.assign({ name: p.id, letter: p.id === 'sky' ? '' : p.letter }, s)); p.pl = q; return q; }, select: (n, o) => { const s = el('select'); for (const [v, t] of o) s.append(el('option', { value: v, textContent: t })); cap.querySelector('.ctl').append(s, ' '); return s; }, update: () => p.update() };
    p.start = () => { if (p.built) return; p.built = true; p.update = p.build(ctx); };
  }
  followupTabs(secs['Follow-up']);
  const MQ = matchMedia('(max-width:900px),(max-height:760px)'); let io = null;                 // split view: #top scrolls; small windows: the page scrolls
  const watch = () => { if (io) io.disconnect(); io = new IntersectionObserver(es => { for (const e of es) { const p = PANELS.find(q => q.fig === e.target); p.isVisible = e.isIntersecting; if (p.isVisible) { p.start(); if (p.pl) { p.pl.visible = true; if (p.pl.dirty) p.pl.draw(); } runPanel(p); } else if (p.pl) p.pl.visible = false; } }, { root: MQ.matches ? null : top, rootMargin: '200px' }); for (const p of PANELS) io.observe(p.fig); };
  watch(); MQ.addEventListener('change', () => { watch(); setTimeout(redrawAll, 60); });
  filters(); splitter(); hint();
}
function selectOptions(options, value, onchange) {
  const input = el('select');
  for (const [key, label] of options) input.append(el('option', { value: key, textContent: label }));
  input.value = value;
  input.onchange = () => { onchange(input.value); applyFilter(); };
  return input;
}
function filterNumber(onchange, attributes = {}) {
  const input = el('input', { type: 'number', step: 'any', ...attributes });
  input.oninput = () => { onchange(input.valueAsNumber); applyFilter(); };
  return input;
}
const filterLabel = (text, input, title = '') => el('label', { title }, el('span', { innerHTML: text.replace('M_Jup', 'M<sub>Jup</sub>') }), input);
const filterGroup = (label, ...fields) => el('fieldset', { className: 'filter-group' }, el('legend', { textContent: label }), ...fields);

// ------------------------------------------------------------------ star search: names, Gaia DR2/DR3/DR4 IDs and SIMBAD identifiers (user, 13 Dec 2026)
// SIMBAD has no DR4 IDs yet: data/crossmatch/simbad.js (fetch_ids.py, then d5) holds every identifier of the SIMBAD object found through the star's
// DR3 ID, else its DR2 ID. The app reads it when the search box is first used. Matching ignores case and spaces ("hd114762" finds
// "HD 114762"), and SIMBAD's prefixes '*', '**', 'V*' and 'NAME' may be left out. Identifiers equal to the text come first, then
// identifiers that start with it, then stars whose name or Gaia, SIMBAD, NEA, TOI or HIP designation contains it.
const normId = s => String(s).toLowerCase().replace(/\s+/g, '');
const bareId = s => String(s).replace(/^(\*\*?|V\*|NAME)\s+/i, '');
const ALIAS = { key: [], star: [], text: [], loaded: false, loading: false };
function buildAliasIndex(sim) {
  const key = [], star = [], text = [];
  for (let k = 0; k < sim.i.length; k++) for (const a of sim.a[k].split('|')) {
    const n = normId(a), b = normId(bareId(a)); key.push(n); star.push(sim.i[k]); text.push(a);
    if (b !== n) { key.push(b); star.push(sim.i[k]); text.push(a); }
  }
  Object.assign(ALIAS, { key, star: Int32Array.from(star), text, loaded: true });
}
function searchKeys() {                       // one lower-case, space-free string per star; '|' keeps the designations apart
  const parts = i => [CAT.name[i], 'Gaia DR4 ' + CAT.source_id[i], CAT.dr3_source_id[i] && 'Gaia DR3 ' + CAT.dr3_source_id[i],
    CAT.dr2_source_id?.[i] && 'Gaia DR2 ' + CAT.dr2_source_id[i], CAT.simbad_main_id?.[i], CAT.nea_host[i], CAT.toi_names[i],
    CAT.hip?.[i] && 'HIP ' + String(CAT.hip[i]).replace('.0', '')];
  return Array.from({ length: N }, (_, i) => parts(i).filter(Boolean).map(normId).join('|'));
}
function searchStars(text, keys, max = 14) {    // [[star, matched SIMBAD identifier or '']], at most max stars
  const n = normId(text); if (n.length < 2) return [];
  const hits = [], seen = new Set(), add = (i, via = '') => { if (!seen.has(i) && hits.length < max) { seen.add(i); hits.push([i, via]); } };
  if (ALIAS.loaded) {
    const K = ALIAS.key, pre = [];
    for (let j = 0; j < K.length; j++) { const k = K[j]; if (k === n) add(ALIAS.star[j], ALIAS.text[j]); else if (pre.length < 4 * max && k.startsWith(n)) pre.push(j); }
    for (const j of pre) add(ALIAS.star[j], ALIAS.text[j]);
  }
  for (let i = 0; i < keys.length && hits.length < max; i++) if (keys[i].includes(n)) add(i);
  return hits;
}
function loadAliases(done) {
  if (ALIAS.loaded || ALIAS.loading || !META.simbad) return; ALIAS.loading = true;
  const s = el('script', { src: `data/crossmatch/simbad.js?v=${encodeURIComponent(META.built)}` });
  s.onload = () => { buildAliasIndex(window.SIMBAD); delete window.SIMBAD; ALIAS.loading = false; done?.(); };
  s.onerror = () => { ALIAS.loading = false; };
  document.head.append(s);
}
// ------------------------------------------------------------------ filters
function filters() {
  const F = $('#filters');
  const q = el('input', { type: 'search', placeholder: META.simbad ? 'Name, SIMBAD name, Gaia DR2/DR3/DR4 ID, TOI, HIP' : 'Name, Gaia ID, TOI, HIP', title: 'Any SIMBAD identifier (found through the DR3, else the DR2 ID), a Gaia DR2, DR3 or DR4 source ID, a TOI or a HIP number; case and spaces are ignored' }), sg = el('div', { className: 'sugg' }), w = el('div', { style: 'position:relative' }); w.append(q, sg); const key = searchKeys(); let hits = [];
  q.oninput = () => { hits = searchStars(q.value, key); sg.innerHTML = hits.map(([i, via]) => `<div data-i="${i}">${CAT.name[i]}${via && normId(via) !== normId(CAT.name[i]) ? ` <span class="dim">= ${escapeHtml(via)}</span>` : ''} <span class="dim">G = ${f2(A('g_mag')[i], 1)}</span></div>`).join(''); sg.style.display = hits.length ? 'block' : 'none'; sg.querySelectorAll('div').forEach(d => d.onclick = () => { select(+d.dataset.i); sg.style.display = 'none'; }); }; q.onkeydown = e => { if (e.key === 'Enter' && hits.length) { select(hits[0][0]); sg.style.display = 'none'; } if (e.key === 'Escape') sg.style.display = 'none'; }; q.onblur = () => setTimeout(() => sg.style.display = 'none', 200);
  q.onfocus = () => loadAliases(() => { if (q.value.trim()) q.oninput(); });
  const selectState = (key, options) => selectOptions(options, S[key], value => S[key] = value);
  const set = selectState('set', Object.entries(SETS).map(([key, v]) => { let n = 0; for (let i = 0; i < N; i++) if (v[1](i)) n++; return [key, `${v[0]}: ${n.toLocaleString()}`]; })); set.id = 'show-set';
  const about = el('button', { type: 'button', textContent: 'ⓘ', title: 'How the parent sample is selected from Gaia DR4' }), aboutBox = el('div', { className: 'readme', hidden: true });
  about.onclick = () => { aboutBox.hidden = !aboutBox.hidden; if (!aboutBox.hidden) aboutBox.innerHTML = readme(); };
  const fitAbout = el('button', { type: 'button', textContent: 'ⓘ', title: 'Which stars have Δχ² and our fits' }), fitBox = el('div', { className: 'readme', hidden: true });
  fitAbout.onclick = () => { fitBox.hidden = !fitBox.hidden; if (!fitBox.hidden) fitBox.innerHTML = fitNote(); };
  const decIn = (key, placeholder) => { const input = el('input', { type: 'number', step: 'any', min: -90, max: 90, placeholder, className: 'dec-input' }); input.oninput = () => { S[key] = input.valueAsNumber; applyFilter(); }; return input; };
  const decmin = decIn('decmin', '−90'), decmax = decIn('decmax', '+90');
  const col = selectState('color', Object.entries(COLORBY).map(([key, v]) => [key, v.text]));
  const [shared, limits] = sharedGroup(), crit = critFilters();
  const groups = FLAG_GROUPS.map(([heading, flags]) => filterGroup(heading, ...flags.map(([key, label, , nullable]) => {
    const options = [['', 'Any'], ['yes', 'Yes'], ['no', 'No']];
    if (nullable) options.push(['unknown', 'Unknown']);
    const input = selectOptions(options, '', value => S.flags[key] = value);
    return filterLabel(label, input);
  })));
  const archiveReview = el('button', {id: 'archive-review', type: 'button', hidden: true});
  archiveReview.onclick = () => { S.archiveReview = !S.archiveReview; applyFilter(); };
  const arvGroup = filterGroup('Archival observations',
    filterLabel('Instrument', selectOptions([['', 'Any'], ...arvFamilies().map(f => [f, f])], '', value => S.arvInst = value), 'Spectra or RVs from this instrument'),
    archiveReview);
  const drawer = el('details', { className: 'filter-drawer', open: true },
    el('summary', {}, 'Filters ', el('span', { id: 'active-filters', className: 'dim' })),
    el('div', { className: 'filter-fields' }, crit[0], shared, crit[1], limits, ...groups, arvGroup));
  const reset = el('button', { textContent: 'Reset filters' });
  reset.onclick = () => {
    Object.assign(S, FILTER_DEFAULTS, { flags: {}, preset: '' }); for (const k of Object.keys(S.limits)) delete S.limits[k];
    Object.assign(NS, NS0); Object.assign(KS, KS0); Object.assign(SX, SX0); S.xsel?.clear();
    for (const input of drawer.querySelectorAll('input, select')) {
      if (input.type === 'checkbox') input.checked = false;
      else if (input.type !== 'radio') input.value = '';
    }
    syncCriteria();
    for (const [key, input] of Object.entries({ set, color: col })) input.value = S[key];
    decmin.value = ''; decmax.value = '';
    applyFilter();
  };
  const csv = el('button', { textContent: 'CSV', title: 'Save the selected stars with every catalogue column' }); csv.onclick = () => saveCsv('selection', S.n, when => { obsNights(); const ks = Object.keys(CAT).filter(k => k !== 'shard'), L = [...csvHeader(S.n, [], when), ks.join(',')]; for (let i = 0; i < N; i++) if (mask[i]) L.push(ks.map(k => { const v = typeof CAT[k][i] === 'number' && SCALE[k] ? CAT[k][i] / unscale(k) : CAT[k][i]; return v === null ? '' : /[",\n#]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v; }).join(',')); return L.join('\n'); });
  const table = el('button', { type: 'button', textContent: 'Table & plot', title: 'The selected stars as a table with the columns you choose (CSV export), and a scatter plot of any two columns' }); table.onclick = openTablePlot;
  const count = el('span', { id: 'count' }); count.setAttribute('aria-live', 'polite');
  F.append(w, filterLabel('Show', set), about, filterLabel('Dec &gt; (°)', decmin, 'Only stars north of this declination; empty = no limit'), filterLabel('Dec &lt; (°)', decmax, 'Only stars south of this declination; empty = no limit'), filterLabel('Color', col), fitAbout, reset, csv, table,
    el('span', { id: 'chip' }), count, aboutBox, fitBox, drawer, el('span', { id: 'hint', textContent: 'Click a star for its details. Drag to pan or hold ⌘/Ctrl and scroll to zoom.' }), el('div', { id: 'colhelp' }));
  $('#chip').onclick = clearCustom; syncCriteria();
}
// ------------------------------------------------------------------ the Gaia selection criteria: presets, shared box, NSS box, AND/OR, K1A0 box
const CRIT_REGS = [];                                                 // [state, key, input] of every criterion input
function syncCriteria() {
  for (const [R, key, input] of CRIT_REGS) {
    if (input.type === 'radio') { input.checked = input.value === R[key]; continue; }
    if (input === document.activeElement) continue;
    const v = R[key]; input.value = v == null || (typeof v === 'number' && !fin(v)) ? '' : v;
  }
  for (const b of document.querySelectorAll('button[data-preset]')) b.setAttribute('aria-pressed', String(b.dataset.preset === S.preset));
}
const edited = () => { S.preset = ''; syncCriteria(); };
function critNum(R, key, attributes = {}) { const input = filterNumber(value => { R[key] = value; edited(); }, attributes); CRIT_REGS.push([R, key, input]); return input; }
function critSel(R, key, options) { const input = selectOptions(options, '', value => { R[key] = value; edited(); }); CRIT_REGS.push([R, key, input]); return input; }
function applyPreset(key) {
  const spec = key ? PRESETS[key][2] : {};
  for (const [k] of SHARED) delete S.limits[k];
  Object.assign(NS, NS0, spec.ns); Object.assign(KS, KS0, spec.ks); Object.assign(SX, SX0, spec.sx, spec.op ? { op: spec.op } : {}); Object.assign(S.limits, spec.sh);
  if (key && S.set !== 'parent') { S.set = 'parent'; const s = $('#show-set'); if (s) s.value = 'parent'; }   // the published lists come from the whole parent
  S.preset = key; syncCriteria(); applyFilter();
}
const presetButton = key => { const [label, title] = PRESETS[key]; const b = el('button', { type: 'button', textContent: label, title: title + ' (shows the whole parent sample)' }); b.dataset.preset = key; b.onclick = () => applyPreset(key); return b; };
function sharedGroup() {
  const shared = filterGroup('Shared criteria: orbit and host star, applied to each pipeline’s own solution',
    ...SHARED.map(([key, label, , , , title]) => filterLabel(label, critNum(S.limits, key, { min: key === 'grmin' || key === 'grmax' ? undefined : 0 }), title)),
    filterLabel('GSP-Spec [M/H] and flags pass', critSel(SX, 'gsp', [['', 'Any'], ['yes', 'Yes'], ['no', 'No']]), 'finite mh_gspspec_calib and flags_gspspec positions 0-2 and 12 in {0,1,9}, 3-11 in {0,1} (Ségransan et al. 2026, Table B.3; gold: yes)'));
  const limits = filterGroup('Brightness, host star and archival data',
    ...RANGES.map(([key, label, , , title = '']) => filterLabel(label, filterNumber(value => { S.limits[key] = value; S.archiveReview = false; }), title)));
  shared.classList.add('wide'); limits.classList.add('wide'); return [shared, limits];
}
function critFilters() {
  const yn = [['', 'Any'], ['yes', 'Yes'], ['no', 'No']], k1 = 'of the K1A0 solution (nss_orbital_alternative_validation_criteria_k1_a0)';
  const row = 'of the astrometric nss_masses or nss_masses_supp row kept for the star (one that passes Gaia’s rule if any, else the lowest m2_lower)';
  const haveLow = A('nssm_lowmass_candidate_hrd_proba').some(fin);
  const clear = el('button', { type: 'button', textContent: 'Clear criteria', title: 'Empty the shared, NSS and exoplanet-pipeline boxes' }); clear.onclick = () => applyPreset('');
  const bar = el('div', { className: 'crit-presets' }, el('b', { textContent: 'Gaia selections:' }),
    ...Object.keys(PRESETS).filter(k => !PRESETS[k][3]).map(presetButton), clear, el('span', { id: 'crit-note', className: 'dim gold-note' }));
  const nss = filterGroup('NSS: nss_masses (binary and exoplanet pipelines)',
    filterLabel('m₂ lower &lt; (M_Jup)', critNum(NS, 'm2lo', { min: 0 }), `m2_lower ${row}, in Jupiter masses (Gaia: 30)`),
    filterLabel('P<sub>exo</sub> &gt;', critNum(NS, 'pexo', { min: 0, max: 1 }), `exoplanet_candidate_hrd_proba ${row}: HR-diagram probability that m₂ < 20 M_Jup (Gaia: 0.1, origin ExoProba)`),
    filterLabel('or P<sub>low</sub> &gt;', critNum(NS, 'plow', { min: 0, max: 1, disabled: !haveLow }), haveLow ? `lowmass_candidate_hrd_proba ${row}: HR-diagram probability that m₂ < 80 M_Jup (Gaia: 0.5, origin LowmassProba)` : 'No lowmass_candidate_hrd_proba values in this build'),
    filterLabel('or m₂ upper &lt; (M_Jup)', critNum(NS, 'm2up', { min: 0 }), `m2_upper ${row}, in Jupiter masses (Gaia: 30, origin M2Upper)`),
    filterLabel('Published under these origins', critSel(NS, 'pub', yn), 'gaia_exoplanet_candidates.origin includes ExoProba, LowmassProba or M2Upper, to compare with the criteria'));
  const ops = el('div', { className: 'crit-op', title: 'AND: a star must pass both pipeline boxes, each with the shared criteria on its own solution. OR: either box. With only one box set, only that one counts.' },
    ...[['and', 'AND'], ['or', 'OR']].map(([v, t]) => { const r = el('input', { type: 'radio', name: 'crit-op', value: v, checked: SX.op === v }); r.onchange = () => { SX.op = v; edited(); applyFilter(); }; CRIT_REGS.push([SX, 'op', r]); return el('label', {}, r, t); }));
  const k1a0 = filterGroup('Exoplanet pipeline: K1A0 validation table', presetButton('asoi'), presetButton('bdasoi'),
    filterLabel('Loose solutions: period ≥ (d)', critNum(KS, 'wmin', { min: 0 }), `Window for loose solutions only: strict_sample solutions always pass, loose ones need period ${k1} in this window (Gaia-ASOI: 500 d)`),
    filterLabel('and period &lt; (d)', critNum(KS, 'wmax', { min: 0 }), `period ${k1} (Gaia-ASOI: 2500 d)`),
    filterLabel('FAP₀ &lt;', critNum(KS, 'fapmax', { min: 0, max: 1 }), 'periodogram false-alarm probability, 10^periodogram_log10fap; a missing value passes (strict: 0.01)'),
    filterLabel('ΔBIC<sub>K0</sub> &gt;', critNum(KS, 'dbicmin'), 'dbic_k0: BIC of the best model without a Keplerian minus that of the adopted orbit (strict: 5)'),
    filterLabel('Main-sequence gate', critSel(KS, 'gate', yn), 'Yes = p_dark is published, i.e. the host lies in the main-sequence CMD domain (gold: yes)'),
    filterLabel('Tier T4 (white-dwarf branch)', critSel(KS, 't4', yn), 'tier = T4: the white-dwarf branch, without metallicity conditioning (gold: no)'),
    filterLabel('P<sub>dark</sub> &gt;', critNum(KS, 'pdarkgt', { min: 0, max: 1 }), 'p_dark, probability that the companion is dark (Gaia-ASOI and Gaia-BDASOI: 0.5)'),
    filterLabel('P<sub>dark</sub> ≥', critNum(KS, 'pdark', { min: 0, max: 1 }), 'p_dark (gold: 0.90)'),
    filterLabel('C<sub>bright</sub> &lt;', critNum(KS, 'cbright', { min: 0, max: 1 }), 'c_bright: expected bright (twin-binary) fraction (Gaia-ASOI, BDASOI and gold: 0.1)'),
    filterLabel('M<sub>2,dark</sub> ≥ (M<sub>Jup</sub>)', critNum(KS, 'm2min', { min: 0 }), 'm2_dark, companion mass for a dark companion (Gaia-BDASOI: 30)'),
    filterLabel('M<sub>2,dark</sub> &lt; (M<sub>Jup</sub>)', critNum(KS, 'm2max', { min: 0 }), 'm2_dark (Gaia-ASOI: 30, Gaia-BDASOI: 100, gold: 120, gold planets: 13)'),
    filterLabel('Published as', critSel(KS, 'pub', [['', 'Any'], ['Gaia-ASOI', 'Gaia-ASOI'], ['Gaia-BDASOI', 'Gaia-BDASOI'], ['none', 'Neither']]), 'gaia_candidate_id of the K1A0 table, to compare with the criteria'),
    filterLabel('strict_sample flag', critSel(KS, 'strict', yn), 'strict_sample as published'),
    filterLabel('gold_sample flag', critSel(KS, 'gold', yn), 'gold_sample as published'));
  return [bar, el('div', { className: 'crit-row' }, nss, ops, k1a0)];
}
// ------------------------------------------------------------------ readme: what the parent sample is and how complete it is (d5: META.parent)
function readme() {                                                 // how the parent sample is cut from Gaia DR4
  const P = META.parent, f = n => (n ?? 0).toLocaleString();
  if (!P) return '<p>No parent-sample summary in this build.</p>';
  return `<p><b>Parent sample: ${f(P.n.parent)} stars</b>, each in at least one of three Gaia DR4 sets (the <i>Show</i> menu picks one):</p>
    <ul><li><b>NSS parent sample</b>, ${f(P.n.nss)} stars: astrometric orbits of the non-single-star catalogue with a minimum companion mass
    m<sub>2,lower</sub> &lt; 0.1 M<sub>☉</sub> (≈105 M<sub>Jup</sub>, <code>nss_masses</code>).</li>
    <li><b>Exoplanet-pipeline parent sample</b>, ${f(P.n.k1a0)} stars: the loose sample of the K1A0 validation table.</li>
    <li><b>Gaia exoplanet catalogue</b>, ${f(P.n.exo)} stars: its astrometric candidates.</li></ul>`;
}
function fitNote() {                                                // which stars have Δχ² and our fits (META.epoch, d5 epoch_summary)
  const E = META.epoch, f = n => (n ?? 0).toLocaleString();
  if (!E) return '<p>No epoch-astrometry summary in this build.</p>';
  const g = k => `${f(E.groups[k][0])} stars, ${f(E.groups[k][1])} fitted`, rest = E.union[0] - E.union[1], other = E.fitted - E.union[1];
  return `<p><b>Δχ² and our fits.</b> Δχ² and the other fit values (masses, K, the f_ columns) come from our fit to Gaia's epoch astrometry.
    The app holds epoch astrometry for the ${f(E.union[0])} stars in at least one of:</p>
    <ul><li><b>Gaia exoplanet catalogue</b> (astrometric candidates): ${g('exo')};</li>
    <li><b>K1A0 loose table</b> with M<sub>2,dark</sub> &lt; 80 M<sub>Jup</sub> or in the gold sample: ${g('k1a0')};</li>
    <li><b>nss_two_body_orbit</b> solutions in the release-day cut (Orbital or AstroSpectro solution, ϖ &gt; 0, and mass function
    (a<sub>0</sub>/ϖ)<sup>3</sup>/(P/yr)<sup>2</sup> &lt; 1.5×10<sup>−4</sup> M<sub>☉</sub> at significance ≥ 5, or &lt; 4.9×10<sup>−4</sup> M<sub>☉</sub>
    at significance ≥ 3 and G &lt; 11): ${g('net')}.</li></ul>
    <p>${f(E.union[1])} of them are fitted${rest ? `; for the other ${f(rest)}, the app holds no epoch astrometry (Gaia's archive returned none for most of them)` : ''}${other > 0 ? `. ${f(other)} stars outside these groups are fitted too` : ''}.
    Every other star has no epoch astrometry in the app, so no Δχ²: coloured by Δχ², such stars are open circles.</p>`;
}
// ------------------------------------------------------------------ table and plot of the selected stars (user, 11 Dec 2026)
// As in the NASA Exoplanet Archive: choose columns, sort, export the table; plot any two numeric columns, coloured by a third.
// The export holds exactly the chosen columns (Gaia DR2 and DR3 IDs: dr2_source_id and dr3_source_id, under Identifiers).
const TP = { cols: null, sort: '', desc: false, page: 0, x: 'period', y: 'gaia_m2_p50', c: 'significance', lx: true, ly: true, lc: true, tab: 'table', numeric: {} };
const TP_DEFAULT = ['name', 'source_id', 'ra', 'dec', 'g_mag', 'bp_rp', 'parallax', 'period', 'eccentricity', 'a0_mas', 'significance', 'gaia_m2_p50', 'nssm_m2_lower', 'nssm_exoplanet_candidate_hrd_proba', 'm2_dark', 'p_dark', 'teff', 'mh', 'exo_origin', 'k1a0_candidate_id', 'keck_2027a_nights', 'keck_2027b_nights', 'lasilla_2027a_nights', 'lasilla_2027b_nights'];
const TP_GROUPS = [
  ['Identifiers', /^(name|source_id|dr3_source_id|dr2_source_id|simbad_main_id|simbad_otype|hip|tyc|toi_names|toi_disp|nea_host|gaia_candidate_id|k1a0_candidate_id|exo_origin|exo_solution_type|known_system|exo_tables)$/],
  ['Parent sample and flags', /^(in_|nss_parent_only|is_|strict_sample|gold_sample|white_dwarf|metallicity_cond|gspspec_quality|tier$|footprint|flags_text|ms_status|needs_sed|missing_stellar|mstar_rough|gaia_transit|dr3_asoi|known_host|toi_host|toi_live|has_rv|k1a0_(added|light)|orbit_outside|fit_ok|arv_)/],
  ['Position, astrometry, photometry', /^(ra|dec|gal_|g_mag|bp_|rp_|g_rp|bp_g|bp_rp|j_|h_m|ks_|parallax|dist|abs_g|pm|ruwe|ipd|astrometric_excess|gaia_rv|vbroad|probability_|tic_)/],
  ['Gaia orbit', /^(period|eccentricity|t_periastron|a0_mas|incl_|omega_|node_|significance|gof|efficiency|astrometric_jitter|gaia_|solution_type|orbit_|n_solutions|transit_)/],
  ['NSS masses', /^(nssm_|m2_lower|m2_upper|exoplanet_cand|lowmass_cand)/],
  ['K1A0 (exoplanet pipeline)', /^(k1a0_|p_dark|m2_dark|c_bright|m1_g_rp|periodogram|dbic|spectral_)/],
  ['Host star', /^(teff|logg|mh|mstar|rstar|lum|age|ag_|alphafe|feh|radius|mass_)/],
  ['Observable nights (Keck, La Silla)', /^(keck_|lasilla_)20/], ['Our epoch fit', /^f_/], ['Archival data and cross-matches', /^(archive_|rv|harps|hires|nea_|exofop)/],
];
const tpGroup = k => (TP_GROUPS.find(([, re]) => re.test(k)) || ['Other'])[0];
const tpValue = (k, i) => TP.numeric[k] ? A(k)[i] : CAT[k][i];
const tpShow = v => typeof v === 'number' ? (fin(v) ? String(Number.isInteger(v) ? v : Number(v.toPrecision(7))) : '') : (v ?? '');
let TPM = null, TPP = null, TP_ROWS = [];
const tpBin = new Int16Array(N);
function openTablePlot() {
  if (!obsDone) {                                                       // the observable-night columns, once (about a second)
    notify('Computing the observable nights at Keck and La Silla …');
    requestAnimationFrame(() => setTimeout(() => { obsNights(); $('#notice').hidden = true; openTablePlot(); }, 0)); return;
  }
  if (!TPM) TPM = buildTablePlot(); TPM.hidden = false; tpRefresh();
}
function closeTablePlot() { if (TPM) TPM.hidden = true; }
function tpRefresh() { if (!TPM || TPM.hidden) return; $('#tp-count').textContent = `${S.n.toLocaleString()} selected stars (the filters and Show of the main page)`; tpTable(); if (TP.tab === 'plot') tpPlot(); }
function buildTablePlot() {
  const keys = Object.keys(CAT).filter(k => k !== 'shard' && Array.isArray(CAT[k]) && CAT[k].length === N);
  for (const k of keys) { const v = CAT[k]; let t = false; for (let i = 0; i < N; i++) { const x = v[i]; if (x !== null && x !== '' && x !== undefined) { t = typeof x === 'number' && !/^(source_id|dr[23]_source_id)$/.test(k); break; } } TP.numeric[k] = t; }
  TP.cols = TP_DEFAULT.filter(k => keys.includes(k));
  const order = [...TP_GROUPS.map(g => g[0]), 'Other'];
  const btn = (text, onclick, title = '') => { const b = el('button', { type: 'button', textContent: text, title }); b.onclick = onclick; return b; };
  const search = el('input', { type: 'search', placeholder: 'Find a column' }), list = el('div', { className: 'tp-list' });
  const renderList = () => {
    list.replaceChildren(); const q = search.value.trim().toLowerCase();
    for (const g of order) {
      const ks = keys.filter(k => tpGroup(k) === g && (!q || k.includes(q))); if (!ks.length) continue;
      list.append(el('div', { className: 'tp-group', textContent: g }));
      for (const k of ks) { const cb = el('input', { type: 'checkbox', checked: TP.cols.includes(k) }); cb.onchange = () => { TP.cols = cb.checked ? [...TP.cols, k] : TP.cols.filter(c => c !== k); tpTable(); }; list.append(el('label', {}, cb, ' ' + k)); }
    }
  };
  search.oninput = renderList;
  const side = el('aside', { className: 'tp-side' }, el('b', { textContent: 'Columns (Gaia names)' }), search,
    el('div', { className: 'tp-btns' }, btn('Default', () => { TP.cols = TP_DEFAULT.filter(k => keys.includes(k)); renderList(); tpTable(); }), btn('Only name', () => { TP.cols = ['name']; renderList(); tpTable(); })), list);
  const prev = btn('◀', () => { TP.page = Math.max(0, TP.page - 1); tpTable(false); }, 'Previous page'), next = btn('▶', () => { TP.page++; tpTable(false); }, 'Next page');
  const tableTab = el('section', { className: 'tp-tab', id: 'tp-table' },
    el('div', { className: 'tp-tools' }, prev, el('span', { id: 'tp-pager' }), next, btn('Export CSV', tpExport, 'Every selected star with the chosen columns, in the table order')), el('div', { className: 'tp-table target-table', id: 'tp-tbl' }));
  const numKeys = keys.filter(k => TP.numeric[k]);
  const pick = (key, none) => { const s = el('select'); if (none) s.append(el('option', { value: '', textContent: 'None' })); for (const k of numKeys) s.append(el('option', { value: k, textContent: k })); s.value = TP[key]; s.onchange = () => { TP[key] = s.value; tpPlot(); }; return s; };
  const logBox = key => { const c = el('input', { type: 'checkbox', checked: TP[key] }); c.onchange = () => { TP[key] = c.checked; tpPlot(); }; return el('label', {}, c, ' log'); };
  const plotTab = el('section', { className: 'tp-tab', id: 'tp-plotwrap', hidden: true },
    el('div', { className: 'tp-tools' }, el('label', {}, 'x ', pick('x')), logBox('lx'), el('label', {}, 'y ', pick('y')), logBox('ly'), el('label', {}, 'colour ', pick('c', true)), logBox('lc'), el('span', { id: 'tp-pnote', className: 'dim' })),
    el('div', { className: 'tp-plot', id: 'tp-plot' }));
  const tabs = [['table', 'Table'], ['plot', 'Plot']].map(([id, text]) => { const b = btn(text, () => { TP.tab = id; for (const q of tabs) q.setAttribute('aria-selected', String(q === b)); tableTab.hidden = id !== 'table'; plotTab.hidden = id !== 'plot'; tpRefresh(); }); b.setAttribute('aria-selected', String(id === 'table')); return b; });
  const box = el('div', { className: 'tp-box', role: 'dialog', ariaLabel: 'Table and plot of the selected stars' },
    el('div', { className: 'tp-head follow-tabs' }, el('b', { textContent: 'Selected stars' }), ...tabs, el('span', { id: 'tp-count', className: 'dim' }), el('span', { className: 'sp' }), btn('✕', closeTablePlot, 'Close (Esc)')),
    el('div', { className: 'tp-body' }, side, el('div', { className: 'tp-main' }, tableTab, plotTab)));
  const m = el('div', { className: 'tp-modal', hidden: true }, box); m.onclick = e => { if (e.target === m) closeTablePlot(); };
  document.body.append(m); renderList(); return m;
}
function tpOrder() {
  const o = []; for (let i = 0; i < N; i++) if (mask[i]) o.push(i);
  if (TP.sort && TP.cols.includes(TP.sort)) {
    const k = TP.sort, isNum = TP.numeric[k], v = isNum ? A(k) : CAT[k], d = TP.desc ? -1 : 1;
    o.sort((a, b) => { const x = v[a], y = v[b]; if (isNum) { const fa = fin(x), fb = fin(y); return fa && fb ? (x - y) * d : fa ? -1 : fb ? 1 : 0; } return String(x ?? '').localeCompare(String(y ?? '')) * d || (x ? 0 : 1) - (y ? 0 : 1); });
  }
  return o;
}
function tpTable(reorder = true) {
  if (!TPM) return;
  if (reorder) TP_ROWS = tpOrder();
  const per = 100, pages = Math.max(1, Math.ceil(TP_ROWS.length / per)); TP.page = Math.max(0, Math.min(TP.page, pages - 1));
  const rows = TP_ROWS.slice(TP.page * per, TP.page * per + per);
  $('#tp-pager').textContent = TP_ROWS.length ? ` rows ${(TP.page * per + 1).toLocaleString()}–${(TP.page * per + rows.length).toLocaleString()} of ${TP_ROWS.length.toLocaleString()} ` : ' no stars ';
  const head = TP.cols.map(k => `<th aria-sort="${TP.sort === k ? (TP.desc ? 'descending' : 'ascending') : 'none'}"${TP.numeric[k] ? ' class="n"' : ''}><button type="button" data-k="${k}">${k}</button></th>`).join('');
  const body = rows.map(i => '<tr>' + TP.cols.map(k => { const v = escapeHtml(tpShow(tpValue(k, i))); return k === 'name' ? `<td><button type="button" class="target-name" data-i="${i}">${v}</button></td>` : `<td${TP.numeric[k] ? ' class="n"' : ''}>${v}</td>`; }).join('') + '</tr>').join('');
  const t = $('#tp-tbl'); t.innerHTML = `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
  t.querySelectorAll('th button').forEach(b => b.onclick = () => { const k = b.dataset.k; TP.desc = TP.sort === k ? !TP.desc : false; TP.sort = k; TP.page = 0; tpTable(); });
  t.querySelectorAll('button.target-name').forEach(b => b.onclick = () => { closeTablePlot(); select(+b.dataset.i); });
}
// ------------------------------------------------------------------ CSV header: the parent sample and every cut that selects the exported stars
// Lines start with '#' (pandas and astropy: comment='#'; fields holding '#' are quoted) and hold no commas, so a spreadsheet keeps each in one cell.
// the app's name: index.html's application-name (left empty on the public site); it starts the CSV header and the file names
const APP_NAME = (document.querySelector('meta[name="application-name"]')?.content || '').trim();
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], two = n => String(n).padStart(2, '0');
const downloadStamp = d => `${two(d.getFullYear() % 100)}${MONTHS[d.getMonth()]}${two(d.getDate())}_${two(d.getHours())}${two(d.getMinutes())}`;   // 26Dec14_1721, local time
const utcOffset = d => { const m = -d.getTimezoneOffset(), h = Math.trunc(Math.abs(m) / 60), r = Math.abs(m) % 60; return `UTC${m < 0 ? '-' : '+'}${h}${r ? ':' + two(r) : ''}`; };
const plainText = h => String(h).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/M_Jup/g, 'MJup').replace(/\s+/g, ' ').trim();
function cutText(label, value, menu) {   // 'Period (d) ≥', 300 -> 'Period (d) ≥ 300'; 'm₂ lower < (M_Jup)', 30 -> 'm₂ lower < 30 MJup'; menus: 'label = choice'
  const t = plainText(label);
  if (menu) return `${t} = ${value}`;
  const m = t.match(/^(.*[<>≥≤])\s*\(([^()]+)\)$/);
  return m ? `${m[1]} ${value} ${m[2]}` : `${t} ${value}`;
}
function selectionCuts() {                                            // every setting that narrows the parent sample, as the page shows it
  const cuts = [];
  if (S.set !== 'parent') cuts.push(`Show: ${SETS[S.set][0]}`);
  if (fin(S.decmin)) cuts.push(`Dec > ${S.decmin}°`);
  if (fin(S.decmax)) cuts.push(`Dec < ${S.decmax}°`);
  if (S.preset) cuts.push(`Gaia selection: ${PRESETS[S.preset][0]} (its criteria follow)`);
  for (const g of document.querySelectorAll('.filter-drawer fieldset.filter-group')) {
    const set = [];
    for (const l of g.querySelectorAll(':scope > label')) {
      const c = l.querySelector('input, select'), span = l.querySelector('span');
      if (!c || !span || c.disabled || c.value === '') continue;
      set.push(cutText(span.innerHTML, c.tagName === 'SELECT' ? c.selectedOptions[0].textContent : c.value, c.tagName === 'SELECT'));
    }
    if (set.length) cuts.push(`${g.querySelector('legend').textContent.split(':')[0]}: ${set.join('; ')}`);   // the box's short name
  }
  if (ON.n && ON.k) cuts.push(`NSS and exoplanet-pipeline boxes joined by ${SX.op.toUpperCase()}`);
  if (S.archiveReview && !$('#archive-review')?.hidden) cuts.push('Archival spectra: only the stars whose count is uncertain (review)');
  if (S.custom) cuts.push(`Cross-match lists (a star is in all): ${S.customName}`);
  return cuts;
}
function csvHeader(rows, extra = [], when = new Date()) {
  const P = META.parent, f = n => String(n ?? 0), cuts = selectionCuts();
  return [
    `# Downloaded ${downloadStamp(when)} (local time; ${utcOffset(when)}) from the ${APP_NAME ? APP_NAME + ' ' : ''}Gaia ${String(META.release).toUpperCase()}${APP_NAME ? '' : ' planet-candidates'} web app; data built ${META.built}`,
    P ? `# Parent sample: ${f(P.n.parent)} stars in at least one of: the NSS parent sample (astrometric nss_masses rows with m2_lower < 0.1 Msun; ${f(P.n.nss)} stars), `
      + `the exoplanet-pipeline parent sample (loose sample of the K1A0 validation table; ${f(P.n.k1a0)}), the Gaia exoplanet catalogue (astrometric; ${f(P.n.exo)})`
      : `# Parent sample: ${f(N)} stars`,
    `# Cuts applied to the parent sample (${f(rows)} stars exported):`,
    ...(cuts.length ? cuts : ['none: the whole parent sample']).map(c => `#   ${c}`),
    ...extra.map(c => `# ${c}`),
    '# (Lines starting with # are this header; to skip them: comment=\'#\' in pandas read_csv or astropy Table.read)',
  ].map(l => l.replace(/,(?=\S)/g, '_').replace(/,/g, ';'));             // M2,dark -> M2_dark; 'a, b' -> 'a; b'
}
// A notice at the bottom of the page while a CSV is prepared (a few seconds for the whole parent sample) and once it is handed to the browser.
function notify(html, ms = 0) {
  let box = $('#notice'); if (!box) { box = el('div', { id: 'notice', role: 'status' }); document.body.append(box); }
  clearTimeout(notify.timer); box.innerHTML = html; box.hidden = false; if (ms) notify.timer = setTimeout(() => box.hidden = true, ms);
}
function saveCsv(kind, rows, build) {
  const when = new Date(), file = `${(APP_NAME || 'gaia').toLowerCase().replace(/\W+/g, '_')}_${META.release}_${kind}_${downloadStamp(when)}.csv`, n = `${rows.toLocaleString()} ${rows === 1 ? 'star' : 'stars'}`;
  notify(`Preparing <b>${file}</b> (${n}) …`);
  requestAnimationFrame(() => setTimeout(() => {                       // let the notice paint before the CSV is built
    const blob = new Blob([build(when)], { type: 'text/csv;charset=utf-8' }), url = URL.createObjectURL(blob), link = el('a', { href: url, download: file });
    document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    const size = blob.size < 1e6 ? `${Math.max(1, Math.round(blob.size / 1e3))} kB` : `${(blob.size / 1e6).toFixed(1)} MB`;
    notify(`Downloading <b>${file}</b>: ${n}, ${size}, to your browser’s downloads folder.`, 8000);
  }, 0));
}
function tpExport() {
  const field = v => typeof v === 'number' ? (fin(v) ? String(v) : '') : v == null || v === '' ? '' : /[",\n#]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
  const order = tpOrder(), sorted = TP.sort && TP.cols.includes(TP.sort) ? `; sorted by ${TP.sort}${TP.desc ? ' (descending)' : ''}` : '';
  const cols = TP.cols, rows = order.length;
  saveCsv('table', rows, when => [...csvHeader(rows, [`Rows in the table order${sorted}`], when), cols.join(','), ...order.map(i => cols.map(k => field(tpValue(k, i))).join(','))].join('\n'));
}
const tpLabel = k => k.replace(/_/g, ' ');                            // plot labels: underscores would read as subscripts
function tpRange(k, log) {
  const v = A(k); let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < N; i++) if (mask[i] && fin(v[i]) && (!log || v[i] > 0)) { if (v[i] < lo) lo = v[i]; if (v[i] > hi) hi = v[i]; }
  if (!fin(lo)) return log ? [1, 10] : [0, 1];
  if (log) return lo === hi ? [lo / 2, hi * 2] : [lo / Math.pow(hi / lo, .03), hi * Math.pow(hi / lo, .03)];
  const pad = (hi - lo) * .03 || Math.abs(lo) * .1 || 1; return [lo - pad, hi + pad];
}
function tpPlot() {
  if (!TPM || TP.tab !== 'plot') return;
  if (!TPP) TPP = new Plot($('#tp-plot'), { fs: 13, lab: 16, name: 'selection_plot', x: { label: '', range: () => tpRange(TP.x, TP.lx) }, y: { label: '', range: () => tpRange(TP.y, TP.ly) },
    cbar: () => TP.cbar, onPick: i => { closeTablePlot(); select(i); }, tip: i => `<b>${escapeHtml(CAT.name[i])}</b><br>${TP.x} = ${tpShow(A(TP.x)[i])}<br>${TP.y} = ${tpShow(A(TP.y)[i])}` + (TP.c ? `<br>${TP.c} = ${tpShow(A(TP.c)[i])}` : '') });
  Object.assign(TPP.spec.x, { label: tpLabel(TP.x), log: TP.lx }); Object.assign(TPP.spec.y, { label: tpLabel(TP.y), log: TP.ly });
  const X = A(TP.x), Y = A(TP.y); let shown = 0, coloured = 0;
  const ok = i => mask[i] && fin(X[i]) && fin(Y[i]) && (!TP.lx || X[i] > 0) && (!TP.ly || Y[i] > 0);
  if (TP.c) {
    const C = A(TP.c), lg = TP.lc, good = v => fin(v) && (!lg || v > 0), vals = [];
    for (let i = 0; i < N; i++) if (ok(i) && good(C[i])) vals.push(C[i]);
    vals.sort((a, b) => a - b); let lo = vals.length ? vals[Math.floor(.01 * (vals.length - 1))] : 1, hi = vals.length ? vals[Math.ceil(.99 * (vals.length - 1))] : 10;
    if (!(hi > lo)) hi = lg ? lo * 10 : lo + 1;
    const a = lg ? Math.log10(lo) : lo, b = lg ? Math.log10(hi) : hi;
    for (let i = 0; i < N; i++) tpBin[i] = good(C[i]) ? Math.max(0, Math.min(63, Math.floor(((lg ? Math.log10(C[i]) : C[i]) - a) / (b - a) * 63.99))) : -1;
    const ticks = lg ? logTicks(a, b).maj.map(t => Math.pow(10, t)).filter(t => t >= lo * .999 && t <= hi * 1.001) : linTicks(lo, hi, 5).maj;
    TP.cbar = { lut: ramp, label: tpLabel(TP.c), min: lo, max: hi, ticks: ticks.length ? ticks : [lo, hi], lin: !lg };
  } else { tpBin.fill(-1); TP.cbar = null; }
  for (let i = 0; i < N; i++) if (ok(i)) { shown++; if (tpBin[i] >= 0) coloured++; }
  const pts = TP.c ? { type: 'pts', x: X, y: Y, bin: tpBin, lut: ramp, mask, size: S.psize, pick: true, stroke: 'rgba(0,0,0,.55)', lw: .5, legend: false }
    : { type: 'pts', x: X, y: Y, mask, fill: COL.blue, size: S.psize, pick: true, stroke: 'rgba(0,0,0,.55)', lw: .5, legend: false };
  TPP.setLayers([pts]); TPP.resize(); TPP.home(); TPP.draw();
  $('#tp-pnote').textContent = `${shown.toLocaleString()} of ${S.n.toLocaleString()} selected stars have both values${TP.lx || TP.ly ? ' (positive on log axes)' : ''}` + (TP.c && coloured < shown ? `; ${(shown - coloured).toLocaleString()} without ${TP.c} are open circles` : '') + '.';
}
function splitter() {
  // The star panel (#bottom) can grow up to the top of the window: the plots (#top) give way first, then the header with the filters
  // shrinks under it (and scrolls). hb: the panel's height in px, or null for the default split (style.css).
  const bar = $('#bar'), t = $('#top'), b = $('#bottom'), head = document.querySelector('header'), small = matchMedia('(max-width:900px),(max-height:760px)');
  let st = null, big = false, hb = null;
  const apply = () => {
    head.style.maxHeight = ''; head.hidden = false; t.style.padding = '';
    if (hb === null || small.matches) { t.style.flex = b.style.flex = ''; return; }
    const room = innerHeight - bar.offsetHeight, natural = head.offsetHeight; hb = Math.max(40, Math.min(room, hb));
    const above = room - hb; if (above <= natural) { t.style.padding = '0'; if (above < 16) head.hidden = true; else head.style.maxHeight = `${above}px`; }
    t.style.flex = '1 1 0'; b.style.flex = `0 0 ${head.hidden ? room : hb}px`;
  };
  addEventListener('resize', apply); small.addEventListener('change', apply); head.addEventListener('toggle', apply, true);
  bar.addEventListener('pointerdown', e => { if (e.target.tagName === 'BUTTON' || e.target.tagName === 'A' || small.matches) return; st = { y: e.clientY, h: b.getBoundingClientRect().height }; bar.setPointerCapture(e.pointerId); }); bar.addEventListener('pointermove', e => { if (st) { hb = st.h - (e.clientY - st.y); big = false; apply(); } }); bar.addEventListener('pointerup', () => st = null);
  $('#max').onclick = () => { big = !big; hb = big ? innerHeight : null; apply(); }; $('#godetail').onclick = () => $('#bottom').scrollIntoView({ behavior: 'smooth' }); const step = k => { const d = A(COLORBY[S.color].key), o = []; for (let i = 0; i < N; i++) if (mask[i]) o.push(i); o.sort((x, y) => (fin(d[y]) ? d[y] : -1) - (fin(d[x]) ? d[x] : -1)); if (!o.length) return; const c = o.indexOf(S.sel); select(o[c < 0 ? 0 : (c + k + o.length) % o.length]); };
  $('#prev').onclick = () => step(-1); $('#next').onclick = () => step(1); $('#closedetail').onclick = closeDetail; document.addEventListener('keydown', e => { if (e.key === 'Escape' && TPM && !TPM.hidden) { closeTablePlot(); return; } if (e.key === 'Escape') closeDetail(); if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); });
}
build(); applyFilter();
(() => { const h = location.hash.slice(1), i = h ? CAT.source_id.indexOf(h) : -1; if (i >= 0) select(i); })();
function redrawAll() { for (const p of [...PANELS.filter(q => q.pl && q.isVisible).map(q => q.pl), ...Object.values(DP).filter(q => q && q.cv)]) { p.resize(); p.dirty = true; p._raf = 0; p.visible = true; p._draw(); } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(redrawAll, 30); });
window.addEventListener('pageshow', () => setTimeout(redrawAll, 30)); window.addEventListener('focus', () => setTimeout(redrawAll, 30)); window.addEventListener('load', () => setTimeout(redrawAll, 60));
document.addEventListener('contextrestored', redrawAll, true);
