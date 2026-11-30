import { describe, it, expect } from 'vitest';
import {
  buildCashFlows, evaluate, clv, sensitivity, switchingValue, decisionNPV,
  defaultScenarios, runScenarios, verdict,
} from '../model.js';
import { rationCapital, compareCampaigns } from '../compare.js';
import { SAMPLE_PERFORMANCE, SAMPLES } from '../samples.js';

// Small annual example worked by hand:
// upfront 1000; per period: revenue 500, cannibalization 20% (100),
// net revenue 400, gross margin 50% => GP 200, spend 100 => EBT 100,
// tax 25% => 25, net CF 75.  t0: EBT -1000, tax shield +250 => CF -750.
const HAND = {
  periodicity: 'annual', horizon: 2, upfront: 1000, spendPerPeriod: 100,
  revenuePerPeriod: 500, grossMargin: 0.5, taxRate: 0.25, discountRate: 0.1,
  cannibalization: 0.2, terminalValue: 0,
};

describe('Cash-flow model (hand-checked)', () => {
  it('offset tax mode rows', () => {
    const { rows } = buildCashFlows(HAND);
    expect(rows.map((r) => r.netCF)).toEqual([-750, 75, 75]);
    expect(rows[1]).toMatchObject({ grossRevenue: 500, cannibalized: 100, netRevenue: 400, cogs: 200, grossProfit: 200, spend: 100, ebt: 100, tax: 25 });
    expect(rows[2].cumCF).toBe(-600);
  });
  it('[HAND] NPV = -750 + 75/1.1 + 75/1.21 = -619.835', () => {
    expect(evaluate(HAND).core.npv).toBeCloseTo(-750 + 75 / 1.1 + 75 / 1.21, 9);
  });
  it('[HAND] carryforward mode: loss of 1000 shelters later profits', () => {
    const { rows } = buildCashFlows({ ...HAND, taxMode: 'carryforward' });
    expect(rows.map((r) => r.netCF)).toEqual([-1000, 100, 100]);
    expect(rows.map((r) => r.tax)).toEqual([0, 0, 0]);
  });
  it('[HAND] ROMI (Farris): (GP 400 - spend 1200) / 1200 = -0.6667', () => {
    expect(evaluate(HAND).romi).toBeCloseTo((400 - 1200) / 1200, 12);
  });
  it('terminal value lands only in final period and only in the withTV metrics', () => {
    const ev = evaluate({ ...HAND, terminalValue: 1000 });
    expect(ev.rows[2].terminal).toBe(1000);
    expect(ev.withTV.npv - ev.core.npv).toBeCloseTo(1000 / 1.21, 9);
    expect(ev.decision).toBe(ev.core);
  });
  it('monthly periodicity uses (1+r)^(1/12)-1 and annualises IRR', () => {
    const ev = evaluate({ ...HAND, periodicity: 'monthly', horizon: 12 });
    expect(ev.periodRate).toBeCloseTo(Math.pow(1.1, 1 / 12) - 1, 14);
  });
  it('schedule overrides flat forecast', () => {
    const { rows, N } = buildCashFlows({ ...HAND, schedule: [{ revenue: 1000, spend: 0 }, { revenue: 0, spend: 50 }, { revenue: 10, spend: 0 }] });
    expect(N).toBe(3);
    expect(rows[1].grossRevenue).toBe(1000);
    expect(rows[2].spend).toBe(50);
  });
});

describe('Sample campaign cross-checked against numpy-financial [NPF]', () => {
  const ev = evaluate(SAMPLE_PERFORMANCE);
  it('NPV', () => expect(ev.core.npv).toBeCloseTo(2971215.3280909806, 4));
  it('monthly IRR', () => expect(ev.core.irr.irr).toBeCloseTo(0.08065412397851057, 9));
  it('monthly MIRR (finance = reinvest = discount rate)', () => expect(ev.core.mirr).toBeCloseTo(0.04712451828174036, 9));
});

describe('Edge cases at model level', () => {
  it('negative cash flows throughout -> Reject, no IRR, never pays back', () => {
    const inp = { ...HAND, revenuePerPeriod: 0, horizon: 5 };
    const ev = evaluate(inp);
    expect(ev.rows.every((r) => r.netCF < 0)).toBe(true);
    expect(ev.core.irr.status).toBe('none');
    expect(ev.core.payback.never).toBe(true);
    expect(verdict(ev, { inputs: inp }).verdict).toBe('Reject');
  });
  it('zero discount rate: NPV = undiscounted sum; PB = discounted PB', () => {
    const ev = evaluate({ ...SAMPLE_PERFORMANCE, discountRate: 0 });
    expect(ev.core.npv).toBeCloseTo(ev.totals.netCF, 4);
    expect(ev.core.discountedPayback.period).toBeCloseTo(ev.core.payback.period, 10);
  });
  it('very long horizon (600 months) stays finite and fast', () => {
    const t0 = performance.now();
    const ev = evaluate({ ...SAMPLE_PERFORMANCE, horizon: 600, revenueGrowth: 0 });
    expect(Number.isFinite(ev.core.npv)).toBe(true);
    expect(ev.core.irr.status).toBe('unique');
    expect(performance.now() - t0).toBeLessThan(500);
  });
  it('late heavy spend creating a sign flip is detected as multiple-IRR risk', () => {
    const sched = [{ revenue: 0, spend: 0 }, { revenue: 3000, spend: 0 }, { revenue: 0, spend: 3500 }];
    const ev = evaluate({ ...HAND, cannibalization: 0, grossMargin: 1, taxRate: 0, upfront: 100, schedule: sched });
    expect(ev.core.irr.signChanges).toBe(2);
    expect(ev.core.irr.warning).toBeTruthy();
  });
});

describe('CLV', () => {
  it('closed form equals brute-force discounted sum (start-of-period margins)', () => {
    const m = 700, r = 0.85, d = 0.011;
    let s = 0;
    for (let t = 0; t < 5000; t++) s += (m * Math.pow(r, t)) / Math.pow(1 + d, t);
    expect(clv(m, r, d)).toBeCloseTo(s, 6);
  });
  it('[HAND] m=100, r=0.8, d=10%: 100*1.1/0.3 = 366.67 = Gupta–Lehmann 266.67 + 100', () => {
    expect(clv(100, 0.8, 0.1)).toBeCloseTo(366.6666667, 6);
    expect(clv(100, 0.8, 0.1) - 100).toBeCloseTo((100 * 0.8) / (1 + 0.1 - 0.8), 9);
  });
  it('unit economics: CAC = total outlay / customers', () => {
    const ev = evaluate(SAMPLE_PERFORMANCE);
    expect(ev.unit.cac).toBeCloseTo((3000000 + 24 * 1200000) / 9000, 9);
    expect(ev.unit.breakEvenRevenue).toBeCloseTo(31800000 / (0.62 * 0.85), 4);
  });
});

describe('Sensitivity, switching values, scenarios', () => {
  it('tornado is sorted by swing and revenue up => NPV up', () => {
    const s = sensitivity(SAMPLE_PERFORMANCE);
    for (let i = 1; i < s.items.length; i++) expect(s.items[i - 1].swing).toBeGreaterThanOrEqual(s.items[i].swing);
    const rev = s.items.find((x) => x.key === 'revenue');
    expect(rev.high).toBeGreaterThan(s.base);
    expect(rev.low).toBeLessThan(s.base);
  });
  it('switching value drives NPV to ~0', () => {
    const k = switchingValue(SAMPLE_PERFORMANCE, 'revenue');
    expect(k).toBeLessThan(0);
    const v = decisionNPV({ ...SAMPLE_PERFORMANCE, revenueMult: 1 + k });
    expect(Math.abs(v)).toBeLessThan(1);
  });
  it('discount-rate switching value reproduces the annual IRR', () => {
    const inp = { ...SAMPLE_PERFORMANCE, upfront: 6000000 }; // IRR ≈ 29.7% p.a.
    const ev = evaluate(inp);
    const k = switchingValue(inp, 'discountRate');
    expect(k).not.toBeNull();
    expect(inp.discountRate * (1 + k)).toBeCloseTo(ev.core.irrAnnual, 4);
  });
  it('switching value is null when NPV does not cross zero within -100%..+500%', () => {
    // sample IRR is ~154% p.a.; reaching it needs a ~+997% change in a 14% rate
    expect(switchingValue(SAMPLE_PERFORMANCE, 'discountRate')).toBeNull();
  });
  it('base scenario reproduces base NPV; expected NPV is the weighted mean', () => {
    const sc = runScenarios(SAMPLE_PERFORMANCE, defaultScenarios(SAMPLE_PERFORMANCE));
    const base = sc.results.find((r) => r.name === 'Base');
    expect(base.npv).toBeCloseTo(evaluate(SAMPLE_PERFORMANCE).core.npv, 6);
    const manual = sc.results.reduce((a, r) => a + r.npv * r.weight, 0) / sc.weightSum;
    expect(sc.expectedNPV).toBeCloseTo(manual, 6);
  });
});

describe('Capital rationing', () => {
  it('greedy-by-PI is NOT optimal with lumpy projects; exhaustive search finds the better set', () => {
    // budget 100: A (60, NPV 30, PI 1.5) ; B, C (50 each, NPV 24, PI 1.48)
    const items = [{ npv: 30, pi: 1.5, outlay: 60 }, { npv: 24, pi: 1.48, outlay: 50 }, { npv: 24, pi: 1.48, outlay: 50 }];
    const r = rationCapital(items, 100);
    expect(r.greedy.set).toEqual([0]);
    expect(r.optimal.set).toEqual([1, 2]);
    expect(r.optimal.npv).toBe(48);
    expect(r.greedyIsOptimal).toBe(false);
  });
  it('compareCampaigns ranks by NPV and by PI', () => {
    const c = compareCampaigns(SAMPLES, 40000000);
    expect(c.evals).toHaveLength(3);
    const npvs = c.byNPV.map((i) => c.evals[i].npv);
    expect([...npvs].sort((a, b) => b - a)).toEqual(npvs);
    expect(c.rationing.optimal.outlay).toBeLessThanOrEqual(40000000);
  });
});
