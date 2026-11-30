// Monte Carlo simulation (pure; run inside a Web Worker by the UI).
import { withDefaults, decisionNPV } from './model.js';

/** mulberry32: small, fast, seedable 32-bit PRNG (period 2^32). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Inverse-CDF sample from a triangular(min, mode, max) distribution. */
export function sampleTriangular(u, a, c, b) {
  if (b <= a) return a;
  const fc = (c - a) / (b - a);
  return u < fc ? a + Math.sqrt(u * (b - a) * (c - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - c));
}

/** Box–Muller standard-normal sampler using the supplied uniform RNG. */
export function makeNormal(rng) {
  let spare = null;
  return function (mean, sd) {
    if (spare !== null) {
      const z = spare;
      spare = null;
      return mean + sd * z;
    }
    let u1 = 0;
    while (u1 === 0) u1 = rng();
    const u2 = rng();
    const mag = Math.sqrt(-2 * Math.log(u1));
    spare = mag * Math.sin(2 * Math.PI * u2);
    return mean + sd * mag * Math.cos(2 * Math.PI * u2);
  };
}

/** Excel PERCENTILE.INC (linear interpolation between closest ranks). */
export function percentileInc(sorted, p) {
  const n = sorted.length;
  if (!n) return NaN;
  const h = (n - 1) * p;
  const lo = Math.floor(h);
  const hi = Math.min(n - 1, lo + 1);
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
}

// Uncertain inputs the user can put a distribution on.
// Money-like inputs are expressed as MULTIPLIERS of the base case (1.0 = base),
// so the same setup works for flat forecasts and period-by-period schedules.
export const MC_VARS = [
  { key: 'revenueMult', label: 'Incremental revenue (× base)', kind: 'mult', lo: 0, hi: Infinity },
  { key: 'grossMargin', label: 'Gross margin', kind: 'pct', lo: 0, hi: 1 },
  { key: 'cannibalization', label: 'Cannibalization', kind: 'pct', lo: 0, hi: 1 },
  { key: 'spendMult', label: 'Periodic spend (× base)', kind: 'mult', lo: 0, hi: Infinity },
  { key: 'upfrontMult', label: 'Upfront investment (× base)', kind: 'mult', lo: 0, hi: Infinity },
  { key: 'revenueGrowth', label: 'Revenue growth / period', kind: 'pct', lo: -0.99, hi: Infinity },
  { key: 'terminalMult', label: 'Terminal / brand value (× base)', kind: 'mult', lo: 0, hi: Infinity },
];

export function defaultDistributions(raw) {
  const p = withDefaults(raw);
  return {
    revenueMult: { type: 'triangular', min: 0.6, mode: 1.0, max: 1.25 },
    grossMargin: { type: 'normal', mean: p.grossMargin, sd: 0.03 },
    cannibalization: { type: 'triangular', min: Math.max(0, p.cannibalization - 0.05), mode: p.cannibalization, max: Math.min(1, p.cannibalization + 0.15) },
    spendMult: { type: 'triangular', min: 0.95, mode: 1.0, max: 1.15 },
    upfrontMult: { type: 'none', min: 0.9, mode: 1, max: 1.2, mean: 1, sd: 0.05 },
    revenueGrowth: { type: 'none', min: p.revenueGrowth - 0.01, mode: p.revenueGrowth, max: p.revenueGrowth + 0.01, mean: p.revenueGrowth, sd: 0.005 },
    terminalMult: { type: 'none', min: 0, mode: 1, max: 1.5, mean: 1, sd: 0.3 },
  };
}

function rankArray(arr) {
  const idx = Array.from(arr, (_, i) => i).sort((a, b) => arr[a] - arr[b]);
  const ranks = new Float64Array(arr.length);
  let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && arr[idx[j + 1]] === arr[idx[i]]) j++;
    const avg = (i + j) / 2;
    for (let k = i; k <= j; k++) ranks[idx[k]] = avg;
    i = j + 1;
  }
  return ranks;
}

function pearson(x, y) {
  const n = x.length;
  let mx = 0, my = 0;
  for (let i = 0; i < n; i++) { mx += x[i]; my += y[i]; }
  mx /= n; my /= n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx, dy = y[i] - my;
    sxy += dx * dy; sxx += dx * dx; syy += dy * dy;
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0;
}

/** Spearman rank correlation. */
export function spearman(x, y) {
  return pearson(rankArray(x), rankArray(y));
}

/**
 * Run the simulation. Inputs are sampled INDEPENDENTLY (no correlation),
 * and out-of-range draws are clipped to valid bounds (counted & reported).
 */
export function runMonteCarlo(raw, dists, { runs = 10000, seed = 42, bins = 40 } = {}) {
  const base = withDefaults(raw);
  const rng = mulberry32(seed);
  const normal = makeNormal(rng);
  const active = MC_VARS.filter((v) => dists[v.key] && dists[v.key].type !== 'none');
  const samples = Object.fromEntries(active.map((v) => [v.key, new Float64Array(runs)]));
  const clipped = Object.fromEntries(active.map((v) => [v.key, 0]));
  const npvs = new Float64Array(runs);

  for (let i = 0; i < runs; i++) {
    const inp = { ...base };
    for (const v of active) {
      const d = dists[v.key];
      let x = d.type === 'triangular' ? sampleTriangular(rng(), +d.min, +d.mode, +d.max) : normal(+d.mean, +d.sd);
      if (x < v.lo || x > v.hi) {
        clipped[v.key]++;
        x = Math.min(v.hi, Math.max(v.lo, x));
      }
      samples[v.key][i] = x;
      // multipliers compound with any multiplier already on the base inputs
      inp[v.key] = v.kind === 'mult' ? (base[v.key] ?? 1) * x : x;
    }
    npvs[i] = decisionNPV(inp);
  }

  const sorted = Float64Array.from(npvs).sort();
  let mean = 0;
  let pos = 0;
  for (const x of npvs) { mean += x; if (x > 0) pos++; }
  mean /= runs;
  let varSum = 0;
  for (const x of npvs) varSum += (x - mean) ** 2;
  const sd = Math.sqrt(varSum / (runs - 1));

  const min = sorted[0];
  const max = sorted[runs - 1];
  const width = (max - min) / bins || 1;
  const hist = Array.from({ length: bins }, (_, b) => ({ x0: min + b * width, x1: min + (b + 1) * width, count: 0 }));
  for (const x of npvs) hist[Math.min(bins - 1, Math.floor((x - min) / width))].count++;

  const drivers = active
    .map((v) => ({ key: v.key, label: v.label, rho: spearman(samples[v.key], npvs) }))
    .sort((a, b) => Math.abs(b.rho) - Math.abs(a.rho));

  return {
    runs,
    seed,
    mean,
    sd,
    min,
    max,
    probPositive: pos / runs,
    p10: percentileInc(sorted, 0.1),
    p50: percentileInc(sorted, 0.5),
    p90: percentileInc(sorted, 0.9),
    // Monte Carlo standard error of P(NPV>0) — sampling noise only, not model risk.
    probPositiveSE: Math.sqrt(((pos / runs) * (1 - pos / runs)) / runs),
    hist,
    drivers,
    clipped,
    activeVars: active.map((v) => v.key),
  };
}
