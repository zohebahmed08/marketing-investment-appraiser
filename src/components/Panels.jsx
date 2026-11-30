import { formatMoney, formatCompact, formatPct, formatNum } from '../lib/format.js';
import { SCENARIO_FIELDS, DECISION_THRESHOLDS } from '../lib/model.js';
import { MC_VARS } from '../lib/montecarlo.js';
import { HistogramChart } from './Charts.jsx';

const unitName = (ppy) => (ppy === 12 ? 'months' : 'years');
const signCls = (x) => (x > 0 ? 'pos' : x < 0 ? 'neg' : '');
export const fmtPeriods = (pb, ppy) => (pb.never ? 'Not reached' : `${pb.period.toFixed(1)} ${unitName(ppy)}`);

// ---------------- Decision / interpretation ----------------
const ICON = { Approve: '✓', Revise: '↻', Reject: '✕' };
const KEY_TO_PLAIN = {
  revenue: 'incremental revenue',
  grossMargin: 'gross margin',
  spend: 'periodic marketing spend',
  upfront: 'the upfront investment',
  cannibalization: 'cannibalization',
  discountRate: 'the discount rate',
  taxRate: 'the tax rate',
  revenueGrowth: 'revenue growth',
  horizon: 'the time horizon',
  terminal: 'terminal/brand value',
};

export function DecisionPanel({ ev, v, cur, inputs, mcFresh }) {
  const d = ev.decision;
  const sw = v.sensitive;
  const sameLever = sw.length === 2 && sw[0].switching !== null && sw[1].switching !== null && Math.abs(sw[0].switching - sw[1].switching) < 1e-6;
  return (
    <section className="card" aria-labelledby="dec-h">
      <h2 id="dec-h">Interpretation & decision</h2>
      <div className="verdict">
        <div>
          <div className={`badge ${v.verdict}`} role="status">
            <span aria-hidden="true">{ICON[v.verdict]}</span> {v.verdict}
          </div>
        </div>
        <div>
          <p>
            {v.verdict === 'Approve' && <>Fund the campaign. At a {formatPct(inputs.discountRate)} required return it is expected to create <strong>{formatCompact(d.npv, cur)}</strong> of value{ev.decisionBasis === 'core' ? ' on measurable cash flows alone' : ''}, and the downside test passes.</>}
            {v.verdict === 'Revise' && <>Do not fund as specified. Restructure first, for example a smaller pilot with a stage-gate, a lower spend or a tighter target audience. Then re-appraise with test results. Decision NPV is <strong>{formatCompact(d.npv, cur)}</strong>, but the case depends on uncertain assumptions.</>}
            {v.verdict === 'Reject' && <>Do not fund. At a {formatPct(inputs.discountRate)} required return the campaign is expected to destroy <strong>{formatCompact(-d.npv, cur)}</strong> of value{ev.withTV.npv > 0 ? '' : ', even if the soft brand value is counted'}.</>}
          </p>
          <ul className="reasons">
            {v.reasons.map((r, i) => (
              <li key={i}>
                {r.text}
                {r.npv !== undefined && <> (NPV <span className={signCls(r.npv)}>{formatCompact(r.npv, cur)}</span>)</>}
              </li>
            ))}
            {!mcFresh && v.verdict !== 'Reject' && <li className="sub">The downside test used the pessimistic scenario. Run the Monte Carlo on the Risk tab for a probability-based test.</li>}
          </ul>
        </div>
      </div>
      <h3>The two assumptions this decision is most sensitive to</h3>
      <div className="drivers">
        {sw.map((s) => (
          <div className="driver" key={s.key}>
            <strong>{s.label}</strong>
            <div className="sub">±20% moves NPV by {formatCompact(s.swing / 2, cur)} on average</div>
            <div>
              {s.key === 'discountRate'
                ? d.irr.status === 'unique'
                  ? <>NPV stays positive up to a discount rate equal to the IRR ({formatPct(d.irrAnnual)}).</>
                  : <>No single IRR exists, so there is no unique break-even rate.</>
                : s.switching === null
                  ? <>NPV does not change sign within −100% to +500% of this input.</>
                  : <>NPV reaches zero if {KEY_TO_PLAIN[s.key]} is <strong>{formatPct(Math.abs(s.switching))} {s.switching < 0 ? 'lower' : 'higher'}</strong> than assumed.</>}
            </div>
          </div>
        ))}
      </div>
      {sameLever && (
        <p className="sub" style={{ marginTop: '0.5rem' }}>
          These two inputs act identically in the model, because each scales gross profit proportionally. A forecast miss on volume or on margin is equally damaging.
        </p>
      )}
      {inputs.terminalValue > 0 && (
        <p className="sub" style={{ marginTop: '0.5rem' }}>
          Brand/terminal value ({formatCompact(ev.totals.terminal, cur)}) is {ev.decisionBasis === 'core' ? 'excluded from' : 'included in'} the decision. NPV is {formatCompact(ev.core.npv, cur)} without it and {formatCompact(ev.withTV.npv, cur)} with it.
        </p>
      )}
    </section>
  );
}

export function KPIs({ ev, cur }) {
  const d = ev.decision;
  const irrText = d.irr.status === 'unique' ? formatPct(d.irrAnnual) : d.irr.status === 'multiple' ? 'Multiple' : 'None';
  const k = [
    { label: 'NPV', value: formatCompact(d.npv, cur), cls: signCls(d.npv), note: ev.decisionBasis === 'core' ? 'excl. brand value' : 'incl. brand value' },
    { label: 'IRR (annualised)', value: irrText, note: d.irr.status === 'unique' ? `${formatPct(d.irr.irr, 2)} per period` : 'see warning' },
    { label: 'MIRR (annualised)', value: formatPct(d.mirrAnnual), note: 'reinvest at hurdle' },
    { label: 'Payback', value: fmtPeriods(d.payback, ev.ppy), note: 'undiscounted' },
    { label: 'Discounted payback', value: fmtPeriods(d.discountedPayback, ev.ppy) },
    { label: 'Profitability index', value: formatNum(d.pi), note: 'PV inflows ÷ PV outflows' },
    { label: 'ROI', value: formatPct(ev.roi), cls: signCls(ev.roi), note: 'after-tax, undiscounted' },
    { label: 'ROMI', value: formatPct(ev.romi), cls: signCls(ev.romi), note: 'pre-tax, Farris et al.' },
  ];
  return (
    <section className="card" aria-labelledby="kpi-h">
      <h2 id="kpi-h">Investment metrics</h2>
      <div className="kpis">
        {k.map((x) => (
          <div className="kpi" key={x.label}>
            <div className="label">{x.label}</div>
            <div className={`value ${x.cls || ''}`}>{x.value}</div>
            {x.note && <div className="note">{x.note}</div>}
          </div>
        ))}
      </div>
      {d.irr.warning && <div className="warnbox" role="note"><strong>IRR warning:</strong> {d.irr.warning}</div>}
      {d.payback.reverts && <div className="warnbox">Cumulative cash turns negative again after first payback, so the payback figure overstates safety.</div>}
      {d.irr.status === 'unique' && d.mirrAnnual !== null && d.irrAnnual - d.mirrAnnual > 0.25 && (
        <div className="interp">
          The IRR ({formatPct(d.irrAnnual)}) is far above the MIRR ({formatPct(d.mirrAnnual)}). IRR implicitly assumes every rupee returned is reinvested at the IRR itself, and a small upfront outlay inflates it. MIRR, which reinvests at your hurdle rate, is the more realistic return figure. Use NPV to judge value.
        </div>
      )}
    </section>
  );
}

export function CashFlowTable({ ev, cur }) {
  const cols = [
    ['grossRevenue', 'Gross revenue'], ['cannibalized', 'Cannibalized'], ['cogs', 'COGS'], ['grossProfit', 'Gross profit'],
    ['spend', 'Marketing spend'], ['tax', 'Tax (− = shield)'], ['netCF', 'Net cash flow'], ['cumCF', 'Cumulative CF'], ['pvCF', 'PV of CF'],
  ];
  const hasTV = ev.totals.terminal > 0;
  const total = (k) => (['cumCF'].includes(k) ? null : ev.rows.reduce((a, r) => a + r[k], 0));
  return (
    <div className="table-wrap" tabIndex={0} aria-label="Cash flow table">
      <table>
        <thead>
          <tr>
            <th scope="col">{ev.ppy === 12 ? 'Month' : 'Year'}</th>
            {cols.map(([, l]) => <th scope="col" key={l}>{l}</th>)}
            {hasTV && <th scope="col">Terminal value</th>}
          </tr>
        </thead>
        <tbody>
          {ev.rows.map((r) => (
            <tr key={r.t}>
              <td>{r.t}</td>
              {cols.map(([k]) => <td key={k} className={k === 'netCF' || k === 'cumCF' ? signCls(r[k]) : ''}>{formatMoney(k === 'cogs' || k === 'cannibalized' || k === 'spend' ? -r[k] : r[k], cur)}</td>)}
              {hasTV && <td>{r.terminal ? formatMoney(r.terminal, cur) : ''}</td>}
            </tr>
          ))}
          <tr className="total">
            <td>Total</td>
            {cols.map(([k]) => { const t = total(k); return <td key={k}>{t === null ? '' : formatMoney(k === 'cogs' || k === 'cannibalized' || k === 'spend' ? -t : t, cur)}</td>; })}
            {hasTV && <td>{formatMoney(ev.totals.terminal, cur)}</td>}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function UnitEconomics({ ev, cur }) {
  const u = ev.unit;
  if (!u.available) return <section className="card"><h2>Unit economics</h2><p className="sub">Enter new customers, revenue per customer and retention to see CAC and CLV.</p></section>;
  const per = ev.ppy === 12 ? 'month' : 'year';
  const ratio = u.clvToCac;
  const consistency = u.customerValueTotal && u.pvCampaignGrossProfit ? u.customerValueTotal / u.pvCampaignGrossProfit : null;
  const k = [
    { label: 'CAC', value: formatMoney(u.cac, cur), note: 'total outlay ÷ new customers' },
    { label: 'CLV (gross-margin basis)', value: formatMoney(u.clv, cur), note: `${formatPct(u.retention)} retention / ${per}, ~${formatNum(u.expectedLifetimePeriods, 1)} ${per}s lifetime` },
    { label: 'CLV : CAC', value: formatNum(ratio), cls: ratio >= 1 ? 'pos' : 'neg', note: 'rule of thumb ≥ 3 (heuristic)' },
    { label: 'CAC payback', value: u.cacPaybackMonths === null ? '—' : `${formatNum(u.cacPaybackMonths, 1)} months`, note: 'ignores churn' },
    { label: 'Break-even customers', value: formatNum(u.breakEvenCustomers, 0), note: `vs ${formatNum(u.newCustomers, 0)} planned` },
    { label: 'Break-even revenue', value: formatCompact(u.breakEvenRevenue, cur), note: `vs ${formatCompact(u.projectedGrossRevenue, cur)} forecast (pre-tax, undiscounted)` },
  ];
  return (
    <section className="card" aria-labelledby="ue-h">
      <h2 id="ue-h">Unit economics</h2>
      <div className="kpis">
        {k.map((x) => <div className="kpi" key={x.label}><div className="label">{x.label}</div><div className={`value ${x.cls || ''}`}>{x.value}</div><div className="note">{x.note}</div></div>)}
      </div>
      <div className="interp">
        {ratio < 1 && <>Each customer is worth less than it costs to acquire (CLV:CAC {formatNum(ratio)}). </>}
        {ratio >= 1 && ratio < 3 && <>Customers return {formatNum(ratio)}× their acquisition cost, which is positive but below the common 3× benchmark and leaves little room for forecast error. </>}
        {ratio >= 3 && <>Customers return {formatNum(ratio)}× their acquisition cost, comfortably above the common 3× benchmark. </>}
        Forecast revenue is {u.revenueSafetyMargin >= 0 ? `${formatPct(u.revenueSafetyMargin)} above` : `${formatPct(-u.revenueSafetyMargin)} below`} break-even revenue.
        {consistency !== null && (consistency < 0.67 || consistency > 1.5) && (
          <> <strong>Consistency check:</strong> customers × CLV ({formatCompact(u.customerValueTotal, cur)}) differs from the PV of campaign gross profit ({formatCompact(u.pvCampaignGrossProfit, cur)}) by {formatNum(consistency, 2)}×. The customer assumptions and the revenue forecast tell different stories, so reconcile them before deciding.</>
        )}
      </div>
      <p className="sub" style={{ marginTop: '0.5rem' }}>
        CLV = m × (1+d) / (1+d−r), where m = revenue per customer × gross margin, r = retention and d = the per-period discount rate. It assumes the first purchase at acquisition, constant retention and an infinite horizon, so a one-point change in retention moves CLV a lot. CAC uses total campaign outlay, which assumes every new customer is incremental.
      </p>
    </section>
  );
}

// ---------------- Scenarios ----------------
export function Scenarios({ scenarios, setScenarios, result, cur, ppy, onReset }) {
  const upd = (i, k, v) => setScenarios(scenarios.map((s, j) => (j === i ? { ...s, [k]: v } : s)));
  return (
    <section className="card" aria-labelledby="sc-h">
      <h2 id="sc-h">Scenario analysis</h2>
      <p className="sub">Edit any cell. Revenue and spend are multipliers on the base case (1.00 = base). Rates are in %. Weights are used for expected NPV.</p>
      <div className="table-wrap">
        <table>
          <thead><tr><th scope="col">Input</th>{scenarios.map((s) => <th scope="col" key={s.name}>{s.name}</th>)}</tr></thead>
          <tbody>
            {SCENARIO_FIELDS.map((f) => (
              <tr key={f.key}>
                <td>{f.label}</td>
                {scenarios.map((s, i) => (
                  <td key={i}>
                    <input type="number" step={f.pct ? f.step * 100 : f.step} aria-label={`${s.name} ${f.label}`}
                      value={+((f.pct ? s[f.key] * 100 : s[f.key]) ?? 0).toFixed(4)}
                      onChange={(e) => { const n = parseFloat(e.target.value); if (!Number.isNaN(n)) upd(i, f.key, f.pct ? n / 100 : n); }} />
                  </td>
                ))}
              </tr>
            ))}
            <tr className="total"><td>NPV</td>{result.results.map((r) => <td key={r.name} className={signCls(r.npv)}>{formatCompact(r.npv, cur)}</td>)}</tr>
            <tr><td>IRR (annual)</td>{result.results.map((r) => <td key={r.name}>{r.irrStatus === 'unique' ? formatPct(r.irrAnnual) : r.irrStatus}</td>)}</tr>
            <tr><td>Payback</td>{result.results.map((r) => <td key={r.name}>{fmtPeriods(r.payback, ppy)}</td>)}</tr>
            <tr><td>Profitability index</td>{result.results.map((r) => <td key={r.name}>{formatNum(r.pi)}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <div className="row" style={{ marginTop: '0.6rem' }}>
        <button className="btn small" onClick={onReset}>Reset to defaults</button>
      </div>
      <div className="interp">
        Probability-weighted NPV: <strong className={signCls(result.expectedNPV)}>{formatCompact(result.expectedNPV, cur)}</strong>
        {Math.abs(result.weightSum - 1) > 1e-6 && <> (weights sum to {formatPct(result.weightSum, 0)} and were normalised)</>}.{' '}
        {result.results.every((r) => r.npv > 0) && 'The campaign creates value in every scenario.'}
        {result.results.some((r) => r.npv > 0) && result.results.some((r) => r.npv <= 0) && `The outcome depends on which scenario materialises. Before committing the full budget, define the leading indicators (for example week-4 ROAS or incremental conversions) that would show early whether you are on the ${result.results.find((r) => r.npv <= 0)?.name.toLowerCase()} path.`}
        {result.results.every((r) => r.npv <= 0) && 'The campaign destroys value even in the optimistic case.'}
      </div>
    </section>
  );
}

// ---------------- Monte Carlo ----------------
export function MonteCarlo({ dists, setDists, settings, setSettings, onRun, running, mc, stale, cur, onReset, error }) {
  const upd = (k, field, v) => setDists({ ...dists, [k]: { ...dists[k], [field]: v } });
  const num = (k, field, isPct) => (
    <input type="number" step={isPct ? 0.5 : 0.01} aria-label={`${k} ${field}`}
      value={+(((dists[k][field] ?? 0) * (isPct ? 100 : 1))).toFixed(4)}
      onChange={(e) => { const n = parseFloat(e.target.value); if (!Number.isNaN(n)) upd(k, field, isPct ? n / 100 : n); }} />
  );
  return (
    <section className="card" aria-labelledby="mc-h">
      <h2 id="mc-h">Monte Carlo simulation</h2>
      <p className="sub">Put a distribution on each uncertain input. Multipliers are relative to base (1.00 = base); rates are in %. Inputs are sampled independently.</p>
      <div className="table-wrap">
        <table>
          <thead><tr><th scope="col">Input</th><th scope="col">Distribution</th><th scope="col">Min / Mean</th><th scope="col">Mode / SD</th><th scope="col">Max</th></tr></thead>
          <tbody>
            {MC_VARS.map((v) => {
              const d = dists[v.key];
              const isPct = v.kind === 'pct';
              return (
                <tr key={v.key}>
                  <td>{v.label}{isPct ? ' (%)' : ''}</td>
                  <td>
                    <select aria-label={`${v.label} distribution`} value={d.type} onChange={(e) => upd(v.key, 'type', e.target.value)}>
                      <option value="none">Fixed (base)</option>
                      <option value="triangular">Triangular</option>
                      <option value="normal">Normal</option>
                    </select>
                  </td>
                  {d.type === 'triangular' && <><td>{num(v.key, 'min', isPct)}</td><td>{num(v.key, 'mode', isPct)}</td><td>{num(v.key, 'max', isPct)}</td></>}
                  {d.type === 'normal' && <><td>{num(v.key, 'mean', isPct)}</td><td>{num(v.key, 'sd', isPct)}</td><td></td></>}
                  {d.type === 'none' && <td colSpan={3} className="sub">uses base input</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="row" style={{ marginTop: '0.7rem' }}>
        <label htmlFor="mc-runs">Runs</label>
        <input id="mc-runs" type="number" min={1000} max={50000} step={1000} value={settings.runs} onChange={(e) => setSettings({ ...settings, runs: Math.max(100, Math.min(50000, parseInt(e.target.value) || 10000)) })} />
        <label htmlFor="mc-seed">Seed</label>
        <input id="mc-seed" type="number" value={settings.seed} onChange={(e) => setSettings({ ...settings, seed: parseInt(e.target.value) || 0 })} />
        <button className="btn primary" onClick={onRun} disabled={running}>{running ? 'Running…' : `Run ${settings.runs.toLocaleString('en-IN')} simulations`}</button>
        <button className="btn small" onClick={onReset}>Reset distributions</button>
      </div>
      {error && <div className="msg err" style={{ marginTop: '0.5rem' }}>{error}</div>}
      {mc && (
        <div style={{ marginTop: '1rem', opacity: stale ? 0.55 : 1 }}>
          {stale && <div className="warnbox">Inputs changed since this run, so these results are out of date and are not used in the decision. Re-run to update.</div>}
          <div className="kpis">
            <div className="kpi"><div className="label">P(NPV &gt; 0)</div><div className={`value ${mc.probPositive >= DECISION_THRESHOLDS.minProbPositive ? 'pos' : 'neg'}`}>{formatPct(mc.probPositive)}</div><div className="note">±{formatPct(1.96 * mc.probPositiveSE, 1)} sampling error (95%)</div></div>
            <div className="kpi"><div className="label">Mean NPV</div><div className={`value ${signCls(mc.mean)}`}>{formatCompact(mc.mean, cur)}</div><div className="note">SD {formatCompact(mc.sd, cur)}</div></div>
            <div className="kpi"><div className="label">P10</div><div className={`value ${signCls(mc.p10)}`}>{formatCompact(mc.p10, cur)}</div><div className="note">1-in-10 downside</div></div>
            <div className="kpi"><div className="label">P50 (median)</div><div className={`value ${signCls(mc.p50)}`}>{formatCompact(mc.p50, cur)}</div></div>
            <div className="kpi"><div className="label">P90</div><div className={`value ${signCls(mc.p90)}`}>{formatCompact(mc.p90, cur)}</div><div className="note">1-in-10 upside</div></div>
          </div>
          <HistogramChart mc={mc} cur={cur} />
          <h3 style={{ marginTop: '0.8rem' }}>What drives the result</h3>
          <table>
            <thead><tr><th scope="col">Uncertain input</th><th scope="col">Rank correlation with NPV</th><th scope="col">Share of explained variation*</th><th scope="col">Clipped draws</th></tr></thead>
            <tbody>
              {(() => {
                const tot = mc.drivers.reduce((a, d) => a + d.rho * d.rho, 0) || 1;
                return mc.drivers.map((d) => <tr key={d.key}><td>{d.label}</td><td>{d.rho.toFixed(2)}</td><td>{formatPct((d.rho * d.rho) / tot, 0)}</td><td>{mc.clipped[d.key]}</td></tr>);
              })()}
            </tbody>
          </table>
          <p className="sub">*Approximate: each input's squared Spearman correlation, normalised. Seed {mc.seed}, {mc.runs.toLocaleString('en-IN')} runs, computed in a background worker in {Math.round(mc.ms)} ms.</p>
          <div className="interp">
            Under these distributions, {formatPct(mc.probPositive)} of outcomes create value. {mc.drivers[0] && <>Most of the uncertainty comes from <strong>{mc.drivers[0].label.toLowerCase()}</strong>, so spend diligence effort there, ideally on an incrementality test that narrows its range.</>}{' '}
            The result is only as good as the ranges entered. A range that is too narrow, or inputs that move together in reality (for example weak demand bringing both lower revenue and higher cannibalization), make this probability look more certain than it is.
          </div>
        </div>
      )}
    </section>
  );
}

// ---------------- Compare ----------------
export function Compare({ cmp, cur, budget, setBudget, slots }) {
  const names = cmp.evals.map((e) => e.name);
  const rows = [
    ['NPV', (e) => <span className={signCls(e.npv)}>{formatCompact(e.npv, cur)}</span>],
    ['IRR (annual)', (e) => (e.irrStatus === 'unique' ? formatPct(e.irrAnnual) : e.irrStatus)],
    ['MIRR (annual)', (e) => formatPct(e.mirrAnnual)],
    ['Profitability index', (e) => formatNum(e.pi)],
    ['Payback', (e) => fmtPeriods(e.payback, e.ppy)],
    ['Discounted payback', (e) => fmtPeriods(e.discountedPayback, e.ppy)],
    ['ROMI', (e) => formatPct(e.romi)],
    ['Total marketing outlay', (e) => formatCompact(e.outlay, cur)],
    [`NPV per ${cur === 'INR' ? '₹' : '$'} of budget`, (e) => formatNum(e.npvPerBudget)],
  ];
  const r = cmp.rationing;
  const nm = (set) => (set.length ? set.map((i) => names[i]).join(' + ') : 'nothing');
  return (
    <section className="card" aria-labelledby="cmp-h">
      <h2 id="cmp-h">Compare campaigns</h2>
      <p className="sub">Compares every filled campaign slot ({slots}). Edit slots from the left panel.</p>
      <div className="table-wrap">
        <table>
          <thead><tr><th scope="col">Metric</th>{cmp.evals.map((e) => <th scope="col" key={e.index} style={{ whiteSpace: 'normal', minWidth: 140 }}>{e.name}</th>)}</tr></thead>
          <tbody>
            {rows.map(([l, f]) => <tr key={l}><td>{l}</td>{cmp.evals.map((e) => <td key={e.index}>{f(e)}</td>)}</tr>)}
            <tr className="total"><td>Rank by NPV</td>{cmp.evals.map((e) => <td key={e.index}>#{cmp.byNPV.indexOf(e.index) + 1}</td>)}</tr>
            <tr className="total"><td>Rank by PI</td>{cmp.evals.map((e) => <td key={e.index}>#{cmp.byPI.indexOf(e.index) + 1}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <div className="row" style={{ marginTop: '0.8rem' }}>
        <label htmlFor="budget">Marketing budget available ({cur === 'INR' ? '₹' : '$'})</label>
        <input id="budget" type="number" min={0} value={budget} onChange={(e) => setBudget(parseFloat(e.target.value) || 0)} style={{ width: '10rem' }} />
        <span className="sub">{formatCompact(budget, cur)}</span>
      </div>
      <div className="interp">
        <p><strong>If campaigns are alternatives</strong> (pick one): choose the highest NPV, <strong>{names[cmp.byNPV[0]]}</strong>{cmp.evals[cmp.byNPV[0]].npv <= 0 ? ', but its NPV is negative, so the right answer is none of them' : ''}.</p>
        {r && (
          <>
            <p><strong>Capital rationing</strong> (budget {formatCompact(r.budget, cur)}): ranking positive-NPV campaigns by profitability index and filling the budget selects <strong>{nm(r.greedy.set)}</strong>, total NPV {formatCompact(r.greedy.npv, cur)} using {formatCompact(r.greedy.outlay, cur)}.</p>
            {!r.greedyIsOptimal && <p>The PI ranking is not optimal here because campaigns are lumpy (all-or-nothing). Checking every combination shows <strong>{nm(r.optimal.set)}</strong> earns more ({formatCompact(r.optimal.npv, cur)}).</p>}
            {r.greedyIsOptimal && <p>An exhaustive check of every combination confirms that this is the best feasible set.</p>}
          </>
        )}
        <p className="sub">PI here is PV of inflows ÷ PV of outflows, with all marketing spend counted as outflow. When periodic spend dominates, &quot;NPV per unit of budget&quot; is a closer match to a marketing-budget constraint, so check that both rankings agree.</p>
      </div>
    </section>
  );
}
