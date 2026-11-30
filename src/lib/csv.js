// CSV import. Two accepted shapes (auto-detected from the header row):
//  A) Assumptions:  parameter,value         (one row per input)
//  B) Schedule:     period,revenue,spend    (one row per period; overrides the
//                   flat revenue/spend/growth forecast)
import Papa from 'papaparse';
import { parseNumber } from './format.js';

// canonical key -> accepted aliases (case/space/underscore-insensitive)
export const PARAM_ALIASES = {
  name: ['name', 'campaign', 'campaign name'],
  periodicity: ['periodicity', 'period type', 'frequency'],
  horizon: ['horizon', 'time horizon', 'periods'],
  upfront: ['upfront', 'upfront investment', 'initial investment'],
  spendPerPeriod: ['spend per period', 'periodic spend', 'incremental spend', 'monthly spend', 'annual spend'],
  revenuePerPeriod: ['revenue per period', 'incremental revenue', 'monthly revenue', 'annual revenue'],
  revenueGrowth: ['revenue growth', 'growth', 'growth per period'],
  grossMargin: ['gross margin', 'margin'],
  taxRate: ['tax rate', 'tax'],
  discountRate: ['discount rate', 'wacc', 'hurdle rate', 'required return'],
  reinvestRate: ['reinvest rate', 'reinvestment rate'],
  cannibalization: ['cannibalization', 'cannibalisation'],
  terminalValue: ['terminal value', 'brand equity value', 'brand value'],
  taxMode: ['tax mode'],
  newCustomers: ['new customers', 'customers acquired'],
  arpu: ['arpu', 'revenue per customer per period'],
  retention: ['retention', 'retention rate'],
};
const RATE_KEYS = new Set(['revenueGrowth', 'grossMargin', 'taxRate', 'discountRate', 'reinvestRate', 'cannibalization', 'retention']);
const UNIT_KEYS = new Set(['newCustomers', 'arpu', 'retention']);

const norm = (s) => String(s || '').toLowerCase().replace(/[_\-]+/g, ' ').replace(/\s+/g, ' ').trim();

function lookupKey(label) {
  const n = norm(label);
  for (const [k, aliases] of Object.entries(PARAM_ALIASES)) {
    if (norm(k) === n || aliases.includes(n)) return k;
  }
  return null;
}

/**
 * Returns { kind: 'assumptions'|'schedule', patch, warnings, errors }.
 * `patch` is merged into the current inputs by the caller.
 */
export function parseCSVText(text) {
  const res = Papa.parse(text.trim(), { header: false, skipEmptyLines: true });
  const rows = res.data.filter((r) => r.some((c) => String(c).trim() !== ''));
  const warnings = [];
  const errors = [];
  if (!rows.length) return { kind: null, patch: {}, warnings, errors: ['The file is empty.'] };
  const header = rows[0].map(norm);

  if (header.includes('revenue') && header.includes('spend')) {
    const ri = header.indexOf('revenue');
    const si = header.indexOf('spend');
    const schedule = [];
    rows.slice(1).forEach((r, i) => {
      const revenue = parseNumber(r[ri]);
      const spend = parseNumber(r[si]);
      if (Number.isNaN(revenue) || Number.isNaN(spend)) errors.push(`Row ${i + 2}: could not read revenue/spend ("${r[ri]}", "${r[si]}").`);
      else schedule.push({ revenue, spend });
    });
    if (!schedule.length) errors.push('No valid schedule rows found.');
    return { kind: 'schedule', patch: { schedule, horizon: schedule.length }, warnings, errors };
  }

  const start = header[0] === 'parameter' || header[0] === 'key' || header[0] === 'input' ? 1 : 0;
  const patch = { unit: {} };
  rows.slice(start).forEach((r, i) => {
    const key = lookupKey(r[0]);
    const line = i + start + 1;
    if (!key) {
      warnings.push(`Line ${line}: unknown parameter "${r[0]}" ignored.`);
      return;
    }
    const raw = r[1];
    if (key === 'name') { patch.name = String(raw).trim(); return; }
    if (key === 'periodicity') {
      const v = norm(raw);
      if (v.startsWith('month')) patch.periodicity = 'monthly';
      else if (v.startsWith('annual') || v.startsWith('year')) patch.periodicity = 'annual';
      else errors.push(`Line ${line}: periodicity must be "monthly" or "annual".`);
      return;
    }
    if (key === 'taxMode') {
      const v = norm(raw);
      patch.taxMode = v.startsWith('carry') ? 'carryforward' : 'offset';
      return;
    }
    let n = parseNumber(raw);
    if (Number.isNaN(n)) { errors.push(`Line ${line}: "${raw}" is not a number for ${r[0]}.`); return; }
    if (RATE_KEYS.has(key) && !String(raw).includes('%') && Math.abs(n) > 1) {
      warnings.push(`Line ${line}: ${r[0]} = ${raw} was read as ${n}% (= ${n / 100}). Write "${n}%" or "${n / 100}" to be explicit.`);
      n = n / 100;
    }
    if (UNIT_KEYS.has(key)) patch.unit[key] = n;
    else patch[key] = n;
  });
  if (!Object.keys(patch.unit).length) delete patch.unit;
  return { kind: 'assumptions', patch, warnings, errors };
}

export function inputsToCSV(p) {
  const lines = [
    ['parameter', 'value'],
    ['name', p.name],
    ['periodicity', p.periodicity],
    ['horizon', p.horizon],
    ['upfront investment', p.upfront],
    ['spend per period', p.spendPerPeriod],
    ['revenue per period', p.revenuePerPeriod],
    ['revenue growth', p.revenueGrowth],
    ['gross margin', p.grossMargin],
    ['tax rate', p.taxRate],
    ['discount rate', p.discountRate],
    ['cannibalization', p.cannibalization],
    ['terminal value', p.terminalValue],
    ['tax mode', p.taxMode],
    ['new customers', p.unit?.newCustomers ?? 0],
    ['arpu', p.unit?.arpu ?? 0],
    ['retention', p.unit?.retention ?? 0],
  ];
  return Papa.unparse(lines);
}
