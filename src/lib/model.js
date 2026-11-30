// Campaign cash-flow model, metrics, unit economics, sensitivity, scenarios
// and the decision rule. All functions are pure.
import {
  npv,
  irrAll,
  mirr,
  payback,
  profitabilityIndex,
  periodicRate,
  annualizeRate,
} from './finance.js';

export const PERIODS_PER_YEAR = { monthly: 12, annual: 1 };

export const DEFAULT_INPUTS = {
  name: 'Campaign',
  periodicity: 'monthly',
  horizon: 24,
  upfront: 0,
  spendPerPeriod: 0,
  revenuePerPeriod: 0,
  revenueGrowth: 0, // per period, decimal (negative = decay)
  grossMargin: 0.6,
  taxRate: 0.2517,
  discountRate: 0.14, // annual effective
  reinvestRate: null, // annual; null => same as discount rate
  cannibalization: 0,
  terminalValue: 0, // soft assumption, received at end of horizon
  includeTerminalInDecision: false,
  taxMode: 'offset', // 'offset' | 'carryforward'
  schedule: null, // optional [{revenue, spend}] per period (periods 1..N)
  // internal multipliers used by sensitivity / scenarios / Monte Carlo
  revenueMult: 1,
  spendMult: 1,
  upfrontMult: 1,
  terminalMult: 1,
  unit: { newCustomers: 0, arpu: 0, retention: 0.8 },
};

export function withDefaults(inputs) {
  return {
    ...DEFAULT_INPUTS,
    ...inputs,
    unit: { ...DEFAULT_INPUTS.unit, ...(inputs.unit || {}) },
  };
}

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** Build the period-by-period cash-flow table (t = 0..N). */
export function buildCashFlows(raw) {
  const p = withDefaults(raw);
  const ppy = PERIODS_PER_YEAR[p.periodicity] || 12;
  const r = periodicRate(p.discountRate, ppy);
  const N = p.schedule ? p.schedule.length : Math.max(1, Math.round(p.horizon));
  const gm = clamp(p.grossMargin, 0, 1);
  const c = clamp(p.cannibalization, 0, 1);
  const T = clamp(p.taxRate, 0, 1);
  const upfront = p.upfront * p.upfrontMult;
  const terminal = p.terminalValue * p.terminalMult;

  const rows = [];
  let nol = 0; // tax-loss carryforward balance (carryforward mode)
  let cum = 0;
  let cumPV = 0;
  for (let t = 0; t <= N; t++) {
    let grossRevenue = 0;
    let spend = 0;
    if (t === 0) {
      spend = upfront;
    } else if (p.schedule) {
      grossRevenue = (Number(p.schedule[t - 1].revenue) || 0) * p.revenueMult;
      spend = (Number(p.schedule[t - 1].spend) || 0) * p.spendMult;
    } else {
      grossRevenue = p.revenuePerPeriod * p.revenueMult * Math.pow(1 + p.revenueGrowth, t - 1);
      spend = p.spendPerPeriod * p.spendMult;
    }
    const cannibalized = grossRevenue * c;
    const netRevenue = grossRevenue - cannibalized;
    const cogs = netRevenue * (1 - gm);
    const grossProfit = netRevenue - cogs;
    const ebt = grossProfit - spend;
    let tax;
    if (p.taxMode === 'carryforward') {
      if (ebt < 0) {
        nol += -ebt;
        tax = 0;
      } else {
        const used = Math.min(nol, ebt);
        nol -= used;
        tax = (ebt - used) * T;
      }
    } else {
      tax = ebt * T; // negative tax = tax shield absorbed by the firm's other profits
    }
    const netCF = ebt - tax;
    const df = 1 / Math.pow(1 + r, t);
    cum += netCF;
    cumPV += netCF * df;
    rows.push({
      t,
      grossRevenue,
      cannibalized,
      netRevenue,
      cogs,
      grossProfit,
      spend,
      ebt,
      tax,
      netCF,
      cumCF: cum,
      discountFactor: df,
      pvCF: netCF * df,
      cumPV,
      terminal: t === N ? terminal : 0,
    });
  }
  return { rows, N, ppy, rate: r, terminal, inputs: p };
}

function metricsFor(flows, rate, reinvestRate, ppy) {
  const irrRes = irrAll(flows);
  const m = mirr(flows, rate, reinvestRate);
  return {
    npv: npv(rate, flows),
    irr: irrRes,
    irrAnnual: irrRes.irr === null ? null : annualizeRate(irrRes.irr, ppy),
    irrsAnnual: irrRes.irrs.map((x) => annualizeRate(x, ppy)),
    mirr: m,
    mirrAnnual: m === null ? null : annualizeRate(m, ppy),
    payback: payback(flows),
    discountedPayback: payback(flows, rate),
    pi: profitabilityIndex(rate, flows),
  };
}

/** Full evaluation of one campaign. */
export function evaluate(raw) {
  const model = buildCashFlows(raw);
  const { rows, ppy, rate, inputs: p } = model;
  const coreFlows = rows.map((r) => r.netCF);
  const tvFlows = rows.map((r) => r.netCF + r.terminal);
  const reinvest = periodicRate(p.reinvestRate ?? p.discountRate, ppy);

  const core = metricsFor(coreFlows, rate, reinvest, ppy);
  const withTV = metricsFor(tvFlows, rate, reinvest, ppy);
  const decision = p.includeTerminalInDecision ? withTV : core;

  const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
  const totals = {
    grossRevenue: sum('grossRevenue'),
    cannibalized: sum('cannibalized'),
    netRevenue: sum('netRevenue'),
    cogs: sum('cogs'),
    grossProfit: sum('grossProfit'),
    upfront: rows[0].spend,
    periodicSpend: sum('spend') - rows[0].spend,
    spend: sum('spend'),
    ebt: sum('ebt'),
    tax: sum('tax'),
    netCF: sum('netCF'),
    terminal: model.terminal,
  };
  const outlay = totals.spend;
  // ROI: after-tax, undiscounted net cash generated per unit of marketing outlay.
  const roi = outlay > 0 ? totals.netCF / outlay : null;
  // ROMI (Farris et al., Marketing Metrics): (incremental revenue x contribution
  // margin - marketing spend) / marketing spend. Pre-tax, undiscounted,
  // incremental revenue taken AFTER cannibalization.
  const romi = outlay > 0 ? (totals.grossProfit - outlay) / outlay : null;

  return {
    model,
    rows,
    core,
    withTV,
    decision,
    decisionBasis: p.includeTerminalInDecision ? 'withTV' : 'core',
    totals,
    roi,
    romi,
    unit: unitEconomics(p, model, totals),
    periodRate: rate,
    ppy,
  };
}

/**
 * Unit economics.
 * CLV = m * (1+d) / (1+d-r): margin m per period received at the START of
 * each active period (first purchase included), constant retention r per
 * period, per-period discount rate d, infinite horizon.
 * (Gupta & Lehmann's end-of-period version m*r/(1+d-r) equals this minus m.)
 */
export function clv(marginPerPeriod, retention, rate) {
  if (retention < 0 || retention >= 1 + rate) return null;
  return (marginPerPeriod * (1 + rate)) / (1 + rate - retention);
}

export function unitEconomics(p, model, totals) {
  const u = p.unit || {};
  const n = Number(u.newCustomers) || 0;
  const gm = clamp(p.grossMargin, 0, 1);
  const marginPerPeriod = (Number(u.arpu) || 0) * gm;
  const r = clamp(Number(u.retention) || 0, 0, 0.9999);
  const value = clv(marginPerPeriod, r, model.rate);
  const outlay = totals.spend;
  const cac = n > 0 ? outlay / n : null;
  const monthlyMargin = marginPerPeriod * (model.ppy === 12 ? 1 : 1 / 12);
  const cacPaybackMonths = cac !== null && monthlyMargin > 0 ? cac / monthlyMargin : null;
  const c = clamp(p.cannibalization, 0, 1);
  const breakEvenRevenue = gm * (1 - c) > 0 ? outlay / (gm * (1 - c)) : null;
  const pvGrossProfit = model.rows.reduce((a, row) => a + row.grossProfit * row.discountFactor, 0);
  return {
    available: n > 0 && marginPerPeriod > 0,
    newCustomers: n,
    marginPerPeriod,
    retention: r,
    expectedLifetimePeriods: r < 1 ? 1 / (1 - r) : null,
    clv: value,
    cac,
    clvToCac: value !== null && cac ? value / cac : null,
    cacPaybackMonths,
    breakEvenCustomers: value ? outlay / value : null,
    breakEvenRevenue,
    projectedGrossRevenue: totals.grossRevenue,
    revenueSafetyMargin:
      breakEvenRevenue && totals.grossRevenue
        ? (totals.grossRevenue - breakEvenRevenue) / totals.grossRevenue
        : null,
    // Consistency check: customer-based value vs campaign-based gross profit.
    customerValueTotal: value !== null ? value * n : null,
    pvCampaignGrossProfit: pvGrossProfit,
  };
}

/** Decision NPV for a given input set (respects includeTerminalInDecision). */
export function decisionNPV(raw) {
  const { rows, rate, inputs } = buildCashFlows(raw);
  const flows = rows.map((r) => r.netCF + (inputs.includeTerminalInDecision ? r.terminal : 0));
  return npv(rate, flows);
}

// Variables used for the tornado chart. `apply(inputs, k)` returns a copy of
// inputs with the variable changed by relative amount k (e.g. +0.2 = +20%).
export const SENSITIVITY_VARS = [
  { key: 'revenue', label: 'Incremental revenue', apply: (p, k) => ({ ...p, revenueMult: p.revenueMult * (1 + k) }) },
  { key: 'grossMargin', label: 'Gross margin %', apply: (p, k) => ({ ...p, grossMargin: clamp(p.grossMargin * (1 + k), 0, 1) }) },
  { key: 'spend', label: 'Periodic marketing spend', apply: (p, k) => ({ ...p, spendMult: p.spendMult * (1 + k) }) },
  { key: 'upfront', label: 'Upfront investment', apply: (p, k) => ({ ...p, upfrontMult: p.upfrontMult * (1 + k) }) },
  { key: 'cannibalization', label: 'Cannibalization %', apply: (p, k) => ({ ...p, cannibalization: clamp(p.cannibalization * (1 + k), 0, 1) }) },
  { key: 'discountRate', label: 'Discount rate', apply: (p, k) => ({ ...p, discountRate: p.discountRate * (1 + k) }) },
  { key: 'taxRate', label: 'Tax rate', apply: (p, k) => ({ ...p, taxRate: clamp(p.taxRate * (1 + k), 0, 1) }) },
  { key: 'revenueGrowth', label: 'Revenue growth / period', apply: (p, k) => ({ ...p, revenueGrowth: p.revenueGrowth * (1 + k) }) },
  {
    key: 'horizon',
    label: 'Time horizon',
    apply: (p, k) => (p.schedule ? p : { ...p, horizon: Math.max(1, Math.round(p.horizon * (1 + k))) }),
  },
  { key: 'terminal', label: 'Terminal / brand value', apply: (p, k) => ({ ...p, terminalMult: p.terminalMult * (1 + k) }) },
];

/** Tornado: NPV at -delta and +delta for each input, sorted by swing. */
export function sensitivity(raw, delta = 0.2) {
  const p = withDefaults(raw);
  const base = decisionNPV(p);
  const out = SENSITIVITY_VARS.map((v) => {
    const low = decisionNPV(v.apply(p, -delta));
    const high = decisionNPV(v.apply(p, delta));
    return { key: v.key, label: v.label, low, high, swing: Math.abs(high - low) };
  })
    .filter((x) => x.swing > 1e-9)
    .sort((a, b) => b.swing - a.swing);
  return { base, delta, items: out };
}

/**
 * Switching value: relative change in one input that drives decision NPV to 0.
 * Scans outward from 0 in 1% steps (to -100% / +500%) then bisects.
 * Returns null if NPV doesn't cross zero within that range.
 */
export function switchingValue(raw, key) {
  const p = withDefaults(raw);
  const v = SENSITIVITY_VARS.find((x) => x.key === key);
  if (!v) return null;
  const f = (k) => decisionNPV(v.apply(p, k));
  const f0 = f(0);
  if (f0 === 0) return 0;
  let best = null;
  const tryDir = (dir, limit) => {
    let prevK = 0;
    let prevF = f0;
    for (let k = 0.01; k <= limit + 1e-9; k += 0.01) {
      const kk = dir * k;
      const fk = f(kk);
      if (Math.sign(fk) !== Math.sign(prevF) && fk !== 0) {
        let a = prevK, b = kk, fa = prevF;
        for (let i = 0; i < 60; i++) {
          const m = (a + b) / 2;
          const fm = f(m);
          if (Math.sign(fm) === Math.sign(fa)) { a = m; fa = fm; } else b = m;
        }
        return (a + b) / 2;
      }
      if (fk === 0) return kk;
      prevK = kk;
      prevF = fk;
    }
    return null;
  };
  const down = tryDir(-1, 1);
  const up = tryDir(1, 5);
  if (down !== null && up !== null) best = Math.abs(down) <= Math.abs(up) ? down : up;
  else best = down ?? up;
  return best;
}

/** NPV curve across discount rates (annual), for the NPV-profile chart. */
export function npvProfile(raw, { from = -0.2, to = 1.5, steps = 120 } = {}) {
  const p = withDefaults(raw);
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const ar = from + ((to - from) * i) / steps;
    if (ar <= -0.99) continue;
    pts.push({ rate: ar, npv: decisionNPV({ ...p, discountRate: ar }) });
  }
  return pts;
}

// ---------------- Scenarios ----------------
export const SCENARIO_FIELDS = [
  { key: 'revenueMult', label: 'Revenue (× base)', step: 0.05 },
  { key: 'spendMult', label: 'Periodic spend (× base)', step: 0.05 },
  { key: 'grossMargin', label: 'Gross margin', pct: true, step: 0.01 },
  { key: 'cannibalization', label: 'Cannibalization', pct: true, step: 0.01 },
  { key: 'revenueGrowth', label: 'Revenue growth / period', pct: true, step: 0.005 },
  { key: 'weight', label: 'Probability weight', pct: true, step: 0.05 },
];

export function defaultScenarios(raw) {
  const p = withDefaults(raw);
  return [
    { name: 'Pessimistic', weight: 0.25, revenueMult: 0.75, spendMult: 1.1, grossMargin: clamp(p.grossMargin - 0.05, 0, 1), cannibalization: clamp(p.cannibalization + 0.1, 0, 1), revenueGrowth: p.revenueGrowth - 0.01 },
    { name: 'Base', weight: 0.5, revenueMult: 1, spendMult: 1, grossMargin: p.grossMargin, cannibalization: p.cannibalization, revenueGrowth: p.revenueGrowth },
    { name: 'Optimistic', weight: 0.25, revenueMult: 1.2, spendMult: 1, grossMargin: clamp(p.grossMargin + 0.03, 0, 1), cannibalization: clamp(p.cannibalization - 0.05, 0, 1), revenueGrowth: p.revenueGrowth + 0.005 },
  ];
}

export function runScenarios(raw, scenarios) {
  const p = withDefaults(raw);
  const results = scenarios.map((s) => {
    const inp = {
      ...p,
      revenueMult: p.revenueMult * s.revenueMult,
      spendMult: p.spendMult * s.spendMult,
      grossMargin: s.grossMargin,
      cannibalization: s.cannibalization,
      revenueGrowth: s.revenueGrowth,
    };
    const ev = evaluate(inp);
    return { ...s, npv: ev.decision.npv, irrAnnual: ev.decision.irrAnnual, irrStatus: ev.decision.irr.status, payback: ev.decision.payback, pi: ev.decision.pi };
  });
  const wsum = scenarios.reduce((a, s) => a + (s.weight || 0), 0);
  const expectedNPV = wsum > 0 ? results.reduce((a, s) => a + s.npv * (s.weight || 0), 0) / wsum : null;
  return { results, expectedNPV, weightSum: wsum };
}

// ---------------- Decision rule ----------------
export const DECISION_THRESHOLDS = { minProbPositive: 0.7 };

/**
 * Approve: decision NPV > 0 AND downside acceptable
 *          (P(NPV>0) >= 70% if Monte Carlo was run, else pessimistic NPV >= 0).
 * Revise:  NPV > 0 but downside test fails, OR NPV > 0 only once the soft
 *          terminal/brand value is counted.
 * Reject:  decision NPV <= 0 (and still <= 0 with brand value).
 */
export function verdict(ev, { scenarios = null, mc = null, sens = null, inputs = null } = {}) {
  const fmtPct = (x) => (x === null || x === undefined ? 'n/a' : (x * 100).toFixed(1) + '%');
  const d = ev.decision;
  const reasons = [];
  const npvD = d.npv;
  const pess = scenarios?.results?.find((s) => /pess/i.test(s.name));
  let v;

  if (npvD <= 0) {
    if (ev.decisionBasis === 'core' && ev.withTV.npv > 0) {
      v = 'Revise';
      reasons.push({ t: 'npv', npv: npvD, text: 'NPV is negative on measurable cash flows and turns positive only when the soft brand/terminal value is counted.' });
    } else {
      v = 'Reject';
      reasons.push({ t: 'npv', npv: npvD, text: 'NPV is negative: at the required return, the campaign destroys value.' });
    }
  } else {
    let riskOK;
    if (mc) {
      riskOK = mc.probPositive >= DECISION_THRESHOLDS.minProbPositive;
      reasons.push({ t: 'mc', text: `Monte Carlo: ${fmtPct(mc.probPositive)} of simulated outcomes have NPV > 0 (threshold ${fmtPct(DECISION_THRESHOLDS.minProbPositive)}).` });
    } else if (pess) {
      riskOK = pess.npv >= 0;
      reasons.push({ t: 'pess', npv: pess.npv, text: riskOK ? 'NPV stays positive even in the pessimistic scenario.' : 'NPV turns negative in the pessimistic scenario.' });
    } else riskOK = true;
    v = riskOK ? 'Approve' : 'Revise';
    reasons.unshift({ t: 'npv', npv: npvD, text: 'NPV is positive at the required return.' });
  }

  if (d.irr.status === 'unique') reasons.push({ t: 'irr', text: `IRR ${fmtPct(d.irrAnnual)} p.a. vs ${fmtPct(inputs?.discountRate)} required return.` });
  else if (d.irr.warning) reasons.push({ t: 'irr', text: d.irr.warning });
  if (d.pi !== null && Number.isFinite(d.pi)) reasons.push({ t: 'pi', text: `Profitability index ${d.pi.toFixed(2)} (value created per unit of PV outflow).` });
  if (d.discountedPayback.never) reasons.push({ t: 'payback', text: 'Discounted payback is not reached within the horizon.' });
  if (d.payback.reverts) reasons.push({ t: 'payback', text: 'Cumulative cash turns negative again after first payback — check late-period spend.' });
  if (ev.unit.available && ev.unit.clvToCac !== null && ev.unit.clvToCac < 1)
    reasons.push({ t: 'unit', text: `CLV:CAC is ${ev.unit.clvToCac.toFixed(2)} (< 1): customer-level economics contradict a positive NPV — revisit retention/ARPU or the revenue forecast.` });

  const top = (sens?.items || []).slice(0, 2).map((s) => ({
    ...s,
    switching: inputs ? switchingValue(inputs, s.key) : null,
  }));
  return { verdict: v, reasons, sensitive: top };
}
