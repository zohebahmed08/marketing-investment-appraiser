import { useEffect, useState } from 'react';
import { formatCompact } from '../lib/format.js';

// Number input that lets the user type freely and commits valid numbers.
function NumInput({ id, value, onChange, scale = 1, step = 'any', disabled, min, max, ariaDescribedBy, decimals = 6 }) {
  const shown = value === null || value === undefined ? '' : +(value * scale).toFixed(decimals);
  const [text, setText] = useState(String(shown));
  useEffect(() => setText(String(shown)), [shown]);
  return (
    <input
      id={id}
      type="number"
      inputMode="decimal"
      step={step}
      min={min}
      max={max}
      value={text}
      disabled={disabled}
      aria-describedby={ariaDescribedBy}
      onChange={(e) => {
        setText(e.target.value);
        if (e.target.value === '') return onChange(null);
        const n = parseFloat(e.target.value);
        if (!Number.isNaN(n)) onChange(n / scale);
      }}
    />
  );
}

function Field({ id, label, children, hint, soft }) {
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {soft && <span className="soft" title="Soft assumption — hard to verify">soft</span>}
      </label>
      {children}
      {hint && <div className="hint" id={`${id}-hint`}>{hint}</div>}
    </div>
  );
}

export default function Inputs({ p, set, cur }) {
  const per = p.periodicity === 'monthly' ? 'month' : 'year';
  const sym = cur === 'INR' ? '₹' : '$';
  const upd = (k) => (v) => set({ ...p, [k]: v ?? 0 });
  const updU = (k) => (v) => set({ ...p, unit: { ...p.unit, [k]: v ?? 0 } });
  const sched = !!p.schedule;
  const money = (k, label, opts = {}) => (
    <Field id={k} label={`${label} (${sym})`} hint={formatCompact(p[k], cur)} soft={opts.soft}>
      <NumInput id={k} value={p[k]} onChange={upd(k)} disabled={opts.disabled} min={0} ariaDescribedBy={`${k}-hint`} decimals={2} />
    </Field>
  );
  const pct = (k, label, opts = {}) => (
    <Field id={k} label={`${label} (%)`}>
      <NumInput id={k} value={p[k]} onChange={(v) => set({ ...p, [k]: v ?? 0 })} scale={100} step={opts.step || 0.1} disabled={opts.disabled} />
    </Field>
  );

  return (
    <div>
      <fieldset>
        <legend>Campaign</legend>
        <div className="field" style={{ gridTemplateColumns: '1fr' }}>
          <label htmlFor="name" className="visually-hidden">Campaign name</label>
          <input id="name" value={p.name} onChange={(e) => set({ ...p, name: e.target.value })} style={{ textAlign: 'left', padding: '0.35rem 0.45rem', border: '1px solid #b9c0c9', borderRadius: 6 }} />
        </div>
        <Field id="periodicity" label="Periods">
          <select id="periodicity" value={p.periodicity} onChange={(e) => set({ ...p, periodicity: e.target.value })}>
            <option value="monthly">Monthly</option>
            <option value="annual">Annual</option>
          </select>
        </Field>
        <Field id="horizon" label={`Horizon (${per}s)`}>
          <NumInput id="horizon" value={p.horizon} onChange={(v) => set({ ...p, horizon: Math.max(1, Math.min(1200, Math.round(v || 1))) })} step={1} min={1} max={1200} disabled={sched} />
        </Field>
        {sched && (
          <div className="warnbox">
            Using uploaded schedule ({p.schedule.length} {per}s). Flat revenue, spend and growth are ignored.{' '}
            <button className="btn small" onClick={() => set({ ...p, schedule: null })}>Clear schedule</button>
          </div>
        )}
      </fieldset>

      <fieldset>
        <legend>Investment & revenue</legend>
        {money('upfront', 'Upfront investment')}
        {money('spendPerPeriod', `Incremental spend / ${per}`, { disabled: sched })}
        {money('revenuePerPeriod', `Incremental revenue / ${per}`, { disabled: sched })}
        {pct('revenueGrowth', `Revenue growth / ${per}`, { disabled: sched, step: 0.1 })}
        {pct('cannibalization', 'Cannibalization')}
        {pct('grossMargin', 'Gross margin')}
      </fieldset>

      <fieldset>
        <legend>Finance</legend>
        {pct('taxRate', 'Tax rate', { step: 0.01 })}
        {pct('discountRate', 'Discount rate (annual)')}
        <Field id="reinvestRate" label="MIRR reinvest rate (annual %)" hint="blank = discount rate">
          <NumInput id="reinvestRate" value={p.reinvestRate} onChange={(v) => set({ ...p, reinvestRate: v })} scale={100} step={0.1} ariaDescribedBy="reinvestRate-hint" />
        </Field>
        <Field id="taxMode" label="Tax losses">
          <select id="taxMode" value={p.taxMode} onChange={(e) => set({ ...p, taxMode: e.target.value })}>
            <option value="offset">Offset vs firm</option>
            <option value="carryforward">Carry forward</option>
          </select>
        </Field>
        {money('terminalValue', 'Terminal / brand value', { soft: true })}
        <label className="check">
          <input type="checkbox" checked={p.includeTerminalInDecision} onChange={(e) => set({ ...p, includeTerminalInDecision: e.target.checked })} />
          <span>Count brand value in the decision (soft — off by default)</span>
        </label>
      </fieldset>

      <fieldset>
        <legend>Unit economics</legend>
        <Field id="newCustomers" label="New customers acquired">
          <NumInput id="newCustomers" value={p.unit.newCustomers} onChange={updU('newCustomers')} step={1} min={0} />
        </Field>
        <Field id="arpu" label={`Revenue / customer / ${per} (${sym})`}>
          <NumInput id="arpu" value={p.unit.arpu} onChange={updU('arpu')} min={0} decimals={2} />
        </Field>
        <Field id="retention" label={`Retention / ${per} (%)`}>
          <NumInput id="retention" value={p.unit.retention} onChange={(v) => set({ ...p, unit: { ...p.unit, retention: Math.min(0.999, Math.max(0, v ?? 0)) } })} scale={100} step={0.5} />
        </Field>
      </fieldset>
    </div>
  );
}
