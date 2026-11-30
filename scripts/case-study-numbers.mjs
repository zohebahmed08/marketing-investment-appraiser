// Prints every figure quoted in CASE_STUDY.md, straight from the engine.
// Run: node scripts/case-study-numbers.mjs
import { evaluate, sensitivity, defaultScenarios, runScenarios, verdict, switchingValue } from '../src/lib/model.js';
import { runMonteCarlo, defaultDistributions } from '../src/lib/montecarlo.js';
import { SAMPLE_PERFORMANCE as S } from '../src/lib/samples.js';
import { formatCompact as fc, formatPct as fp } from '../src/lib/format.js';

const ev = evaluate(S);
const sens = sensitivity(S);
const sc = runScenarios(S, defaultScenarios(S));
const d = defaultDistributions(S);
const mc = runMonteCarlo(S, d, { runs: 10000, seed: 42 });
const v = verdict(ev, { scenarios: sc, mc, sens, inputs: S });
const out = {
  npv: fc(ev.core.npv), npvTV: fc(ev.withTV.npv), irr: fp(ev.core.irrAnnual), irrM: fp(ev.core.irr.irr, 2), mirr: fp(ev.core.mirrAnnual),
  payback: ev.core.payback.period.toFixed(1), dpayback: ev.core.discountedPayback.period.toFixed(1), pi: ev.core.pi.toFixed(2),
  roi: fp(ev.roi), romi: fp(ev.romi), t0: fc(ev.rows[0].netCF), m1: fc(ev.rows[1].netCF), m24: fc(ev.rows[24].netCF),
  minCum: fc(Math.min(...ev.rows.map((r) => r.cumCF))), grossRev: fc(ev.totals.grossRevenue), netCF: fc(ev.totals.netCF), outlay: fc(ev.totals.spend),
  cac: ev.unit.cac.toFixed(0), clv: ev.unit.clv.toFixed(0), ratio: ev.unit.clvToCac.toFixed(2), cacPb: ev.unit.cacPaybackMonths.toFixed(1),
  beCust: ev.unit.breakEvenCustomers.toFixed(0), beRev: fc(ev.unit.breakEvenRevenue), safety: fp(ev.unit.revenueSafetyMargin),
  consistency: (ev.unit.customerValueTotal / ev.unit.pvCampaignGrossProfit).toFixed(2),
  tornado: sens.items.slice(0, 5).map((s) => `${s.label}: ${fc(s.low)} / ${fc(s.high)}`),
  sw: Object.fromEntries(['revenue', 'grossMargin', 'spend', 'cannibalization', 'upfront', 'discountRate'].map((k) => [k, switchingValue(S, k)])),
  scen: sc.results.map((r) => `${r.name}: ${fc(r.npv)} PI ${r.pi?.toFixed(2)}`), expected: fc(sc.expectedNPV),
  mc: { p: fp(mc.probPositive), se: fp(1.96 * mc.probPositiveSE), mean: fc(mc.mean), p10: fc(mc.p10), p50: fc(mc.p50), p90: fc(mc.p90), drivers: mc.drivers.map((x) => `${x.key} ${x.rho.toFixed(2)}`) },
  verdict: v.verdict,
};
// Value of information: if an incrementality test narrowed revenue to 0.85–1.10 (mode 1.0)
const mc2 = runMonteCarlo(S, { ...d, revenueMult: { type: 'triangular', min: 0.85, mode: 1.0, max: 1.1 } }, { runs: 10000, seed: 42 });
out.mcNarrow = { p: fp(mc2.probPositive), mean: fc(mc2.mean), p10: fc(mc2.p10) };
// Pilot exposure: upfront + 3 months of spend (pre-tax) and its after-tax cost
out.pilotPreTax = fc(S.upfront + 3 * S.spendPerPeriod);
out.goNoGoRevenue = fc(S.revenuePerPeriod * (1 + out.sw.revenue));
out.cannibAt = fp(S.cannibalization * (1 + out.sw.cannibalization));
// Brand value needed to rescue nothing — CLV sensitivity to retention
const evR = evaluate({ ...S, unit: { ...S.unit, retention: 0.81 } });
out.ratioAt81 = evR.unit.clvToCac.toFixed(2);
console.log(JSON.stringify(out, null, 2));
