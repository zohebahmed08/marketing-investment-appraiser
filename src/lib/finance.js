// Core time-value-of-money functions. Pure, dependency-free, unit-tested.
// Convention: cashFlows[0] occurs at t = 0 (today, undiscounted);
// cashFlows[t] occurs at the end of period t.
// NOTE: Excel's NPV() treats its FIRST value as end of period 1. The Excel
// equivalent of npv(r, cfs) here is  cfs[0] + NPV(r, cfs[1..n]).

/** Convert an annual effective rate to an equivalent per-period rate. */
export function periodicRate(annualRate, periodsPerYear) {
  return Math.pow(1 + annualRate, 1 / periodsPerYear) - 1;
}

/** Convert a per-period rate to an annual effective rate. */
export function annualizeRate(rate, periodsPerYear) {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) return rate;
  return Math.pow(1 + rate, periodsPerYear) - 1;
}

/** Net present value with cashFlows[0] at t = 0. */
export function npv(rate, cashFlows) {
  if (rate <= -1) return NaN;
  const v = 1 / (1 + rate);
  let df = 1;
  let total = 0;
  for (let t = 0; t < cashFlows.length; t++) {
    total += cashFlows[t] * df;
    df *= v;
  }
  return total;
}

/** Excel-compatible NPV(): first value discounted one full period. */
export function excelNPV(rate, values) {
  return npv(rate, [0, ...values]);
}

/** Count sign changes (zeros ignored). Descartes: #IRRs <= #sign changes. */
export function signChanges(cashFlows) {
  let changes = 0;
  let prev = 0;
  for (const cf of cashFlows) {
    if (cf === 0) continue;
    const s = Math.sign(cf);
    if (prev !== 0 && s !== prev) changes++;
    prev = s;
  }
  return changes;
}

// Sign-preserving, overflow-safe evaluation of NPV(r).
// For r >= 0 use present-value form; for -1 < r < 0 use future-value form
// (NPV * (1+r)^N), which has the same sign but does not overflow.
function scaledNPV(rate, cashFlows) {
  const n = cashFlows.length - 1;
  if (rate >= 0) return npv(rate, cashFlows);
  const g = 1 + rate;
  let total = 0;
  let f = 1;
  for (let t = n; t >= 0; t--) {
    total += cashFlows[t] * f;
    f *= g;
  }
  return total;
}

function bisect(f, lo, hi, flo, iterations = 200, tol = 1e-13) {
  let a = lo;
  let b = hi;
  let fa = flo;
  for (let i = 0; i < iterations; i++) {
    const m = (a + b) / 2;
    const fm = f(m);
    if (fm === 0 || (b - a) / 2 < tol) return m;
    if (Math.sign(fm) === Math.sign(fa)) {
      a = m;
      fa = fm;
    } else {
      b = m;
    }
  }
  return (a + b) / 2;
}

/**
 * Robust IRR: scans r in (-99%, +10,000%) per period on a log(1+r) grid,
 * brackets every sign change of NPV(r) and refines each by bisection.
 * Returns ALL roots found, plus a status and a human-readable warning.
 * Limitation: a root where NPV touches zero without crossing (double root)
 * is not detected; such cases are vanishingly rare with real data.
 */
export function irrAll(cashFlows, { minRate = -0.99, maxRate = 100, gridPoints = 4000 } = {}) {
  const sc = signChanges(cashFlows);
  const result = { irrs: [], status: 'none', signChanges: sc, warning: null, irr: null };
  if (sc === 0) {
    result.warning = cashFlows.some((c) => c > 0)
      ? 'All cash flows are non-negative: IRR is undefined (no investment to earn a return on).'
      : 'All cash flows are negative or zero: IRR is undefined (the project never pays back at any rate).';
    return result;
  }
  const f = (r) => scaledNPV(r, cashFlows);
  const x0 = Math.log(1 + minRate);
  const x1 = Math.log(1 + maxRate);
  let prevR = Math.exp(x0) - 1;
  let prevF = f(prevR);
  const roots = [];
  if (prevF === 0) roots.push(prevR);
  for (let i = 1; i <= gridPoints; i++) {
    const r = Math.exp(x0 + ((x1 - x0) * i) / gridPoints) - 1;
    const fr = f(r);
    if (!Number.isFinite(fr) || !Number.isFinite(prevF)) {
      prevR = r;
      prevF = fr;
      continue;
    }
    if (fr === 0) {
      roots.push(r);
    } else if (prevF !== 0 && Math.sign(fr) !== Math.sign(prevF)) {
      roots.push(bisect(f, prevR, r, prevF));
    }
    prevR = r;
    prevF = fr;
  }
  const unique = [];
  for (const r of roots.sort((a, b) => a - b)) {
    if (!unique.length || Math.abs(r - unique[unique.length - 1]) > 1e-9) unique.push(r);
  }
  result.irrs = unique;
  if (unique.length === 0) {
    result.status = 'none';
    result.warning =
      'No IRR exists between -99% and +10,000% per period even though cash flows change sign. Use NPV.';
  } else if (unique.length === 1) {
    result.status = 'unique';
    result.irr = unique[0];
    if (sc > 1)
      result.warning = `Cash flows change sign ${sc} times; only one IRR was found, but treat it with caution and rely on NPV.`;
  } else {
    result.status = 'multiple';
    result.warning = `Multiple IRRs (${unique
      .map((r) => (r * 100).toFixed(2) + '%')
      .join(', ')}) because cash flows change sign ${sc} times. IRR is not meaningful here — use NPV or MIRR.`;
  }
  return result;
}

/** Convenience: single IRR or null (null when none or multiple). */
export function irr(cashFlows) {
  return irrAll(cashFlows).irr;
}

/**
 * Excel-compatible MIRR. Negative flows are discounted to t=0 at financeRate,
 * positive flows compounded to t=n at reinvestRate.
 * Returns null where Excel returns #DIV/0! (no positive or no negative flows).
 */
export function mirr(cashFlows, financeRate, reinvestRate) {
  const n = cashFlows.length - 1;
  if (n < 1) return null;
  let pvNeg = 0;
  let fvPos = 0;
  for (let t = 0; t <= n; t++) {
    const cf = cashFlows[t];
    if (cf < 0) pvNeg += cf / Math.pow(1 + financeRate, t);
    else if (cf > 0) fvPos += cf * Math.pow(1 + reinvestRate, n - t);
  }
  if (pvNeg === 0 || fvPos === 0) return null;
  return Math.pow(fvPos / -pvNeg, 1 / n) - 1;
}

/**
 * Payback period (in periods) with linear interpolation inside the period,
 * i.e. assumes the period's cash flow arrives evenly.
 * Returns { period, never, reverts } where `reverts` flags a cumulative
 * position that turns negative again after first payback.
 */
export function payback(cashFlows, rate = null) {
  const flows =
    rate === null ? cashFlows : cashFlows.map((cf, t) => cf / Math.pow(1 + rate, t));
  let cum = 0;
  let period = null;
  for (let t = 0; t < flows.length; t++) {
    const prev = cum;
    cum += flows[t];
    if (period === null && cum >= 0) {
      if (t === 0 || prev >= 0) period = t === 0 ? 0 : t - 1;
      else period = t - 1 + -prev / flows[t];
    }
  }
  let reverts = false;
  if (period !== null) {
    let c = 0;
    for (let t = 0; t < flows.length; t++) {
      c += flows[t];
      if (t > Math.ceil(period) && c < 0) reverts = true;
    }
  }
  return { period, never: period === null, reverts };
}

/**
 * Profitability index = PV(positive net flows) / |PV(negative net flows)|.
 * Equals the textbook PV(future CF)/initial investment when only t=0 is negative,
 * and generalises to ongoing spend. PI > 1  <=>  NPV > 0.
 */
export function profitabilityIndex(rate, cashFlows) {
  let pvPos = 0;
  let pvNeg = 0;
  cashFlows.forEach((cf, t) => {
    const pv = cf / Math.pow(1 + rate, t);
    if (pv > 0) pvPos += pv;
    else pvNeg += pv;
  });
  if (pvNeg === 0) return pvPos > 0 ? Infinity : null;
  return pvPos / -pvNeg;
}
