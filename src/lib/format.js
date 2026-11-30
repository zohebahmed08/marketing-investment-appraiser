// Currency & number formatting. INR uses Indian digit grouping (lakh/crore),
// USD uses Western grouping (thousand/million).

export const CURRENCIES = {
  INR: { code: 'INR', locale: 'en-IN', symbol: '₹' },
  USD: { code: 'USD', locale: 'en-US', symbol: '$' },
};

/** Full value, e.g. ₹1,23,45,678 or $12,345,678. */
export function formatMoney(value, currency = 'INR', { decimals = 0 } = {}) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  if (!Number.isFinite(value)) return value > 0 ? '∞' : '−∞';
  const c = CURRENCIES[currency] || CURRENCIES.INR;
  return new Intl.NumberFormat(c.locale, {
    style: 'currency',
    currency: c.code,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

/** Compact value: ₹1.25 Cr, ₹12.50 L, ₹85,000 | $1.25M, $12.5K. */
export function formatCompact(value, currency = 'INR') {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  if (!Number.isFinite(value)) return value > 0 ? '∞' : '−∞';
  const c = CURRENCIES[currency] || CURRENCIES.INR;
  const sign = value < 0 ? '-' : '';
  const a = Math.abs(value);
  if (c.code === 'INR') {
    if (a >= 1e7) return `${sign}₹${(a / 1e7).toFixed(2)} Cr`;
    if (a >= 1e5) return `${sign}₹${(a / 1e5).toFixed(2)} L`;
    return formatMoney(value, 'INR');
  }
  if (a >= 1e9) return `${sign}$${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(2)}M`;
  if (a >= 1e4) return `${sign}$${(a / 1e3).toFixed(1)}K`;
  return formatMoney(value, 'USD');
}

export function formatPct(x, decimals = 1) {
  if (x === null || x === undefined || Number.isNaN(x)) return '—';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  return `${(x * 100).toFixed(decimals)}%`;
}

export function formatNum(x, decimals = 2) {
  if (x === null || x === undefined || Number.isNaN(x)) return '—';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  return x.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** Parse user-typed money/percent strings: "₹1,00,000", "$2.5M", "12.5%", "(3,000)". */
export function parseNumber(s) {
  if (typeof s === 'number') return s;
  if (s === null || s === undefined) return NaN;
  let str = String(s).trim();
  if (!str) return NaN;
  let neg = false;
  if (/^\(.*\)$/.test(str)) { neg = true; str = str.slice(1, -1); }
  const pct = str.endsWith('%');
  str = str.replace(/[₹$,\s%]|Rs\.?|INR|USD/gi, '');
  let mult = 1;
  const m = str.match(/^(-?[\d.]+)\s*(cr|crore|l|lakh|lac|k|m|mn|b|bn)$/i);
  if (m) {
    str = m[1];
    const u = m[2].toLowerCase();
    mult = { cr: 1e7, crore: 1e7, l: 1e5, lakh: 1e5, lac: 1e5, k: 1e3, m: 1e6, mn: 1e6, b: 1e9, bn: 1e9 }[u];
  }
  const n = parseFloat(str);
  if (Number.isNaN(n)) return NaN;
  return (neg ? -1 : 1) * n * mult * (pct ? 0.01 : 1);
}

/** Convert money fields of an input object between currencies at `rate` (INR per USD). */
export const MONEY_FIELDS = ['upfront', 'spendPerPeriod', 'revenuePerPeriod', 'terminalValue'];
export function convertInputs(inputs, from, to, inrPerUsd) {
  if (from === to) return inputs;
  const f = from === 'INR' && to === 'USD' ? 1 / inrPerUsd : inrPerUsd;
  const out = { ...inputs };
  for (const k of MONEY_FIELDS) out[k] = (Number(inputs[k]) || 0) * f;
  out.unit = { ...inputs.unit, arpu: (Number(inputs.unit?.arpu) || 0) * f };
  if (inputs.schedule) out.schedule = inputs.schedule.map((r) => ({ revenue: r.revenue * f, spend: r.spend * f }));
  return out;
}
