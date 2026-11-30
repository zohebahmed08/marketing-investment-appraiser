import { describe, it, expect } from 'vitest';
import { mulberry32, sampleTriangular, makeNormal, percentileInc, runMonteCarlo, defaultDistributions, spearman } from '../montecarlo.js';
import { formatMoney, formatCompact, parseNumber, convertInputs } from '../format.js';
import { parseCSVText, inputsToCSV } from '../csv.js';
import { decisionNPV } from '../model.js';
import { SAMPLE_PERFORMANCE, SAMPLE_ASSUMPTIONS_CSV, SAMPLE_SCHEDULE_CSV } from '../samples.js';

describe('Statistics', () => {
  it('[Excel PERCENTILE.INC doc] {1,3,2,4} at 0.3 = 1.9', () => {
    expect(percentileInc([1, 2, 3, 4], 0.3)).toBeCloseTo(1.9, 12);
  });
  it('seeded RNG is reproducible and in [0,1)', () => {
    const a = mulberry32(7), b = mulberry32(7);
    for (let i = 0; i < 1000; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x >= 0 && x < 1).toBe(true);
    }
  });
  it('triangular(0, 3, 6) sample mean ≈ (a+b+c)/3 = 3', () => {
    const rng = mulberry32(1);
    let s = 0;
    const n = 200000;
    for (let i = 0; i < n; i++) s += sampleTriangular(rng(), 0, 3, 6);
    expect(Math.abs(s / n - 3)).toBeLessThan(0.02);
  });
  it('normal(10, 2) sample mean/sd', () => {
    const normal = makeNormal(mulberry32(3));
    const n = 200000;
    const xs = Array.from({ length: n }, () => normal(10, 2));
    const m = xs.reduce((a, b) => a + b, 0) / n;
    const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1));
    expect(Math.abs(m - 10)).toBeLessThan(0.02);
    expect(Math.abs(sd - 2)).toBeLessThan(0.02);
  });
  it('spearman of a monotone transform is 1', () => {
    const x = [1, 2, 3, 4, 5];
    expect(spearman(x, x.map((v) => v ** 3))).toBeCloseTo(1, 12);
  });
});

describe('Monte Carlo', () => {
  it('with no uncertain inputs every run equals the deterministic NPV', () => {
    const res = runMonteCarlo(SAMPLE_PERFORMANCE, {}, { runs: 100 });
    expect(res.sd).toBeCloseTo(0, 6);
    expect(res.mean).toBeCloseTo(decisionNPV(SAMPLE_PERFORMANCE), 4);
  });
  it('same seed => identical results; different seed => different', () => {
    const d = defaultDistributions(SAMPLE_PERFORMANCE);
    const a = runMonteCarlo(SAMPLE_PERFORMANCE, d, { runs: 2000, seed: 11 });
    const b = runMonteCarlo(SAMPLE_PERFORMANCE, d, { runs: 2000, seed: 11 });
    const c = runMonteCarlo(SAMPLE_PERFORMANCE, d, { runs: 2000, seed: 12 });
    expect(a.mean).toBe(b.mean);
    expect(a.mean).not.toBe(c.mean);
  });
  it('10,000 runs: percentiles ordered, histogram sums to runs, revenue is top driver', () => {
    const r = runMonteCarlo(SAMPLE_PERFORMANCE, defaultDistributions(SAMPLE_PERFORMANCE), { runs: 10000, seed: 42 });
    expect(r.p10).toBeLessThan(r.p50);
    expect(r.p50).toBeLessThan(r.p90);
    expect(r.hist.reduce((a, h) => a + h.count, 0)).toBe(10000);
    expect(r.drivers[0].key).toBe('revenueMult');
  });
});

describe('Currency formatting', () => {
  it('INR uses lakh/crore grouping', () => {
    expect(formatMoney(10000000, 'INR')).toBe('₹1,00,00,000');
    expect(formatMoney(1234567, 'INR')).toBe('₹12,34,567');
    expect(formatMoney(-150000, 'INR')).toBe('-₹1,50,000');
  });
  it('USD uses thousand grouping', () => {
    expect(formatMoney(1234567, 'USD')).toBe('$1,234,567');
  });
  it('compact labels', () => {
    expect(formatCompact(12500000, 'INR')).toBe('₹1.25 Cr');
    expect(formatCompact(1250000, 'INR')).toBe('₹12.50 L');
    expect(formatCompact(-2971215, 'INR')).toBe('-₹29.71 L');
    expect(formatCompact(1234567, 'USD')).toBe('$1.23M');
  });
  it('parses typed numbers', () => {
    expect(parseNumber('₹1,00,000')).toBe(100000);
    expect(parseNumber('2.5 Cr')).toBe(25000000);
    expect(parseNumber('12 L')).toBe(1200000);
    expect(parseNumber('62%')).toBeCloseTo(0.62, 12);
    expect(parseNumber('(3,000)')).toBe(-3000);
  });
  it('currency conversion round-trips and leaves NPV in proportion', () => {
    const usd = convertInputs(SAMPLE_PERFORMANCE, 'INR', 'USD', 85);
    const back = convertInputs(usd, 'USD', 'INR', 85);
    expect(back.upfront).toBeCloseTo(SAMPLE_PERFORMANCE.upfront, 6);
    expect(decisionNPV(usd) * 85).toBeCloseTo(decisionNPV(SAMPLE_PERFORMANCE), 3);
  });
});

describe('CSV import', () => {
  it('reads the sample assumptions file into the same inputs as the built-in sample', () => {
    const { kind, patch, errors } = parseCSVText(SAMPLE_ASSUMPTIONS_CSV);
    expect(kind).toBe('assumptions');
    expect(errors).toEqual([]);
    expect(patch.grossMargin).toBeCloseTo(0.62, 12);
    expect(patch.taxRate).toBeCloseTo(0.2517, 12);
    expect(patch.unit.retention).toBeCloseTo(0.86, 12);
    expect(decisionNPV({ ...SAMPLE_PERFORMANCE, ...patch, unit: { ...patch.unit } })).toBeCloseTo(decisionNPV(SAMPLE_PERFORMANCE), 4);
  });
  it('reads a schedule file', () => {
    const { kind, patch } = parseCSVText(SAMPLE_SCHEDULE_CSV);
    expect(kind).toBe('schedule');
    expect(patch.schedule).toHaveLength(12);
    expect(patch.schedule[0]).toEqual({ revenue: 1500000, spend: 1500000 });
  });
  it('interprets bare "62" as 62% with a warning, and reports bad numbers', () => {
    const { patch, warnings, errors } = parseCSVText('parameter,value\ngross margin,62\ntax rate,abc\nfoo,1');
    expect(patch.grossMargin).toBeCloseTo(0.62, 12);
    expect(warnings.length).toBe(2);
    expect(errors.length).toBe(1);
  });
  it('accepts Indian-formatted quoted numbers', () => {
    const { patch } = parseCSVText('parameter,value\nupfront investment,"30,00,000"');
    expect(patch.upfront).toBe(3000000);
  });
  it('export -> import round-trip', () => {
    const { patch } = parseCSVText(inputsToCSV(SAMPLE_PERFORMANCE));
    expect(patch.upfront).toBe(SAMPLE_PERFORMANCE.upfront);
    expect(patch.discountRate).toBeCloseTo(0.14, 12);
  });
});
