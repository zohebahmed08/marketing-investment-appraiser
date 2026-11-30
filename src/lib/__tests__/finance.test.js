// Reference values:
//  [MS-IRR]  Microsoft Support, "IRR function" worked example
//  [MS-NPV]  Microsoft Support, "NPV function" examples 1 & 2
//  [MS-MIRR] Microsoft Support, "MIRR function" example (doc rounds to whole %)
//  [NPF]     numpy-financial 1.0 (independent open-source implementation that
//            mirrors Excel's definitions) — used for full-precision values.
//  [HAND]    hand calculation shown in the comment.
import { describe, it, expect } from 'vitest';
import {
  npv, excelNPV, irrAll, irr, mirr, payback, profitabilityIndex,
  periodicRate, annualizeRate, signChanges,
} from '../finance.js';

describe('NPV vs Excel', () => {
  it('[MS-NPV] example 1: NPV(10%, -10000, 3000, 4200, 6800) = $1,188.44', () => {
    const v = excelNPV(0.1, [-10000, 3000, 4200, 6800]);
    expect(v).toBeCloseTo(1188.44, 2);
    expect(v).toBeCloseTo(1188.4434123352216, 9); // [NPF]
  });
  it('[MS-NPV] example 2: NPV(8%, 8000..14500) - 40000 = $1,922.06', () => {
    const v = npv(0.08, [-40000, 8000, 9200, 10000, 12000, 14500]);
    expect(v).toBeCloseTo(1922.06, 2);
    expect(v).toBeCloseTo(1922.0615549323647, 9); // [NPF]
  });
  it('[MS-NPV] example 2 with year-6 loss of 9000 = ($3,749.47)', () => {
    const v = npv(0.08, [-40000, 8000, 9200, 10000, 12000, 14500, -9000]);
    expect(v).toBeCloseTo(-3749.47, 2);
  });
  it('[HAND] zero discount rate: NPV equals the simple sum', () => {
    expect(npv(0, [-100, 30, 40, 50])).toBe(20);
  });
});

describe('IRR vs Excel', () => {
  const data = [-70000, 12000, 15000, 18000, 21000, 26000];
  it('[MS-IRR] IRR(A2:A6) = -2.1%', () => {
    const r = irr(data.slice(0, 5));
    expect(r).toBeCloseTo(-0.021, 3);
    expect(r).toBeCloseTo(-0.021244848273411887, 9); // [NPF]
  });
  it('[MS-IRR] IRR(A2:A7) = 8.7%', () => {
    const r = irr(data);
    expect(r).toBeCloseTo(0.087, 3);
    expect(r).toBeCloseTo(0.08663094803653215, 9); // [NPF]
  });
  it('[MS-IRR] IRR(A2:A4, -10%) = -44.4% (no guess needed)', () => {
    const r = irr(data.slice(0, 3));
    expect(r).toBeCloseTo(-0.444, 3);
    expect(r).toBeCloseTo(-0.44350694133474056, 9); // [NPF]
  });
  it('NPV at the IRR is ~0', () => {
    expect(Math.abs(npv(irr(data), data))).toBeLessThan(1e-6);
  });
});

describe('IRR edge cases', () => {
  it('[HAND] multiple IRRs: -100, +230, -132 has roots 10% and 20%', () => {
    // (1+r)^2*100 - 230(1+r) + 132 = 0  =>  1+r = 1.1 or 1.2
    const res = irrAll([-100, 230, -132]);
    expect(res.status).toBe('multiple');
    expect(res.irrs).toHaveLength(2);
    expect(res.irrs[0]).toBeCloseTo(0.1, 10);
    expect(res.irrs[1]).toBeCloseTo(0.2, 10);
    expect(res.irr).toBeNull();
    expect(res.warning).toMatch(/Multiple IRRs/);
  });
  it('[HAND] Lorie–Savage pump problem: -1600, +10000, -10000 has roots 25% and 400%', () => {
    const res = irrAll([-1600, 10000, -10000]);
    expect(res.irrs[0]).toBeCloseTo(0.25, 10);
    expect(res.irrs[1]).toBeCloseTo(4.0, 9);
  });
  it('all-negative cash flows: no IRR, clear warning', () => {
    const res = irrAll([-100, -50, -20]);
    expect(res.status).toBe('none');
    expect(res.irr).toBeNull();
    expect(res.warning).toMatch(/never pays back/);
  });
  it('sign changes but no real root: 100, -300, 250 (discriminant < 0)', () => {
    const res = irrAll([100, -300, 250]);
    expect(signChanges([100, -300, 250])).toBe(2);
    expect(res.status).toBe('none');
  });
  it('very long horizon (1,200 periods) matches the annuity closed form', () => {
    const n = 1200, r = 0.01, c = 10;
    const flows = [-1000, ...Array(n).fill(c)];
    const closed = -1000 + (c * (1 - Math.pow(1 + r, -n))) / r;
    expect(npv(r, flows)).toBeCloseTo(closed, 8);
    const res = irrAll(flows);
    expect(res.status).toBe('unique');
    expect(Math.abs(npv(res.irr, flows))).toBeLessThan(1e-6);
  });
  it('very long horizon with large IRR does not overflow (600 periods)', () => {
    const flows = [-100, ...Array(600).fill(60)];
    const res = irrAll(flows);
    expect(res.status).toBe('unique');
    expect(res.irr).toBeCloseTo(0.6, 9); // perpetuity limit: 60/100
  });
});

describe('MIRR vs Excel', () => {
  const f = [-120000, 39000, 30000, 21000, 37000, 46000];
  it('[MS-MIRR] 5-year MIRR(10%, 12%) ≈ 13% (12.61% per NPF)', () => {
    const m = mirr(f, 0.1, 0.12);
    expect(Math.round(m * 100)).toBe(13);
    expect(m).toBeCloseTo(0.1260941303659051, 10);
  });
  it('[MS-MIRR] 3-year MIRR ≈ -5% (-4.80% per NPF)', () => {
    const m = mirr(f.slice(0, 4), 0.1, 0.12);
    expect(Math.round(m * 100)).toBe(-5);
    expect(m).toBeCloseTo(-0.048044655249980917, 10);
  });
  it('[MS-MIRR] 5-year MIRR with 14% reinvest ≈ 13% (13.48% per NPF)', () => {
    const m = mirr(f, 0.1, 0.14);
    expect(Math.round(m * 100)).toBe(13);
    expect(m).toBeCloseTo(0.13475911082831504, 10);
  });
  it('returns null (Excel #DIV/0!) with no positive flows', () => {
    expect(mirr([-100, -10], 0.1, 0.1)).toBeNull();
  });
});

describe('Payback', () => {
  const f = [-1000, 500, 400, 300, 100];
  it('[HAND] simple payback = 2 + 100/300 = 2.333 periods', () => {
    expect(payback(f).period).toBeCloseTo(2 + 100 / 300, 12);
  });
  it('[HAND] discounted payback @10% = 2 + 214.876/225.394 = 2.9533', () => {
    // PVs 454.545, 330.579, 225.394; cumulative after yr2 = 785.124
    expect(payback(f, 0.1).period).toBeCloseTo(2.95333, 4);
  });
  it('zero rate: discounted payback == simple payback', () => {
    expect(payback(f, 0).period).toBeCloseTo(payback(f).period, 12);
  });
  it('never pays back', () => {
    expect(payback([-1000, 100, 100]).never).toBe(true);
  });
  it('flags a cumulative position that turns negative again', () => {
    const r = payback([-100, 150, -200, 10]);
    expect(r.period).toBeCloseTo(100 / 150, 12);
    expect(r.reverts).toBe(true);
  });
});

describe('Profitability index & rates', () => {
  it('[HAND] PI = (NPV + I)/I for the MS-NPV example 2: 41,922.06/40,000 = 1.0481', () => {
    const f = [-40000, 8000, 9200, 10000, 12000, 14500];
    expect(profitabilityIndex(0.08, f)).toBeCloseTo((1922.0615549323647 + 40000) / 40000, 10);
  });
  it('PI = 1 exactly at breakeven', () => {
    expect(profitabilityIndex(0.1, [-1000, 1100])).toBeCloseTo(1, 12);
  });
  it('[HAND] 12% annual = 0.94888% monthly, and round-trips', () => {
    const m = periodicRate(0.12, 12);
    expect(m).toBeCloseTo(0.009488792934583, 12);
    expect(annualizeRate(m, 12)).toBeCloseTo(0.12, 12);
  });
});
