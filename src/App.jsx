import { useEffect, useMemo, useRef, useState } from 'react';
import Inputs from './components/Inputs.jsx';
import { CumulativeChart, NPVProfileChart, WaterfallChart, TornadoChart } from './components/Charts.jsx';
import { DecisionPanel, KPIs, CashFlowTable, UnitEconomics, Scenarios, MonteCarlo, Compare, fmtPeriods } from './components/Panels.jsx';
import Methodology from './components/Methodology.jsx';
import { evaluate, sensitivity, defaultScenarios, runScenarios, verdict, npvProfile, withDefaults, DEFAULT_INPUTS } from './lib/model.js';
import { defaultDistributions } from './lib/montecarlo.js';
import { compareCampaigns } from './lib/compare.js';
import { parseCSVText, inputsToCSV } from './lib/csv.js';
import { convertInputs, formatCompact, formatMoney, formatPct } from './lib/format.js';
import { SAMPLES, SAMPLE_PERFORMANCE, SAMPLE_ASSUMPTIONS_CSV, SAMPLE_SCHEDULE_CSV } from './lib/samples.js';

const DEFAULT_FX = 95; // INR per USD — approximate, late Nov 2026; editable
const SLOT_NAMES = ['A', 'B', 'C'];
const TABS = ['Overview', 'Cash flows', 'Risk', 'Compare', 'Methodology'];

const blank = () => withDefaults({ ...DEFAULT_INPUTS, name: 'New campaign', unit: { newCustomers: 0, arpu: 0, retention: 0.8 } });

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [currency, setCurrency] = useState('INR');
  const [fx, setFx] = useState(DEFAULT_FX);
  const [slots, setSlots] = useState([withDefaults(SAMPLE_PERFORMANCE), null, null]);
  const [active, setActive] = useState(0);
  const [scen, setScen] = useState([defaultScenarios(SAMPLE_PERFORMANCE), null, null]);
  const [dists, setDists] = useState([defaultDistributions(SAMPLE_PERFORMANCE), null, null]);
  const [mc, setMc] = useState([null, null, null]);
  const [mcSettings, setMcSettings] = useState({ runs: 10000, seed: 42 });
  const [running, setRunning] = useState(false);
  const [mcError, setMcError] = useState(null);
  const [tab, setTab] = useState('Overview');
  const [msgs, setMsgs] = useState([{ kind: 'ok', text: 'Showing SYNTHETIC sample data (an invented D2C skincare launch). Replace it with your own inputs or upload a CSV.' }]);
  const [budget, setBudget] = useState(40000000);
  const workerRef = useRef(null);
  const fileRef = useRef(null);

  const p = slots[active] || blank();
  const scenarios = scen[active] || defaultScenarios(p);
  const dist = dists[active] || defaultDistributions(p);

  const setP = (np) => setSlots(slots.map((s, i) => (i === active ? np : s)));
  const setScenarios = (s) => setScen(scen.map((x, i) => (i === active ? s : x)));
  const setDist = (d) => setDists(dists.map((x, i) => (i === active ? d : x)));

  const ev = useMemo(() => evaluate(p), [p]);
  const sens = useMemo(() => sensitivity(p), [p]);
  const scenRes = useMemo(() => runScenarios(p, scenarios), [p, scenarios]);
  const mcKey = JSON.stringify([p, dist, mcSettings]);
  const mcCur = mc[active];
  const mcFresh = !!mcCur && mcCur.key === mcKey;
  const v = useMemo(() => verdict(ev, { scenarios: scenRes, mc: mcFresh ? mcCur : null, sens, inputs: p }), [ev, scenRes, mcFresh, mcCur, sens, p]);
  const profile = useMemo(() => {
    const irrs = ev.decision.irrsAnnual.filter((x) => Number.isFinite(x));
    const hi = Math.min(Math.max(0.6, p.discountRate * 2.5, ...irrs.map((x) => x * 1.25)), 30);
    return npvProfile(p, { from: Math.max(-0.5, Math.min(-0.1, ...irrs.map((x) => x - 0.1))), to: hi, steps: 160 });
  }, [p, ev]);
  const filled = slots.map((s, i) => (s ? i : null)).filter((x) => x !== null);
  const cmp = useMemo(() => compareCampaigns(filled.map((i) => slots[i]), budget), [slots, budget]); // eslint-disable-line

  useEffect(() => {
    const w = new Worker(new URL('./mc.worker.js', import.meta.url), { type: 'module' });
    workerRef.current = w;
    return () => w.terminate();
  }, []);

  const runMC = () => {
    const w = workerRef.current;
    if (!w) return;
    setRunning(true);
    setMcError(null);
    const id = Math.random();
    const slot = active;
    const key = mcKey;
    w.onmessage = (e) => {
      if (e.data.id !== id) return;
      setRunning(false);
      if (e.data.error) return setMcError(`Simulation failed: ${e.data.error}`);
      setMc((prev) => prev.map((x, i) => (i === slot ? { ...e.data.result, key } : x)));
    };
    w.postMessage({ id, inputs: p, dists: dist, runs: mcSettings.runs, seed: mcSettings.seed });
  };

  const switchCurrency = (to) => {
    if (to === currency) return;
    const f = currency === 'INR' ? 1 / fx : fx;
    setSlots(slots.map((s) => (s ? convertInputs(s, currency, to, fx) : s)));
    setBudget(Math.round(budget * f));
    setMc([null, null, null]);
    setCurrency(to);
    setMsgs([{ kind: 'ok', text: `Converted all money inputs to ${to} at ₹${fx} per $1. Ratios (NPV sign, IRR, PI, CLV:CAC) are unchanged. Monte Carlo results were cleared.` }]);
  };

  const loadSample = () => {
    const s = withDefaults(currency === 'INR' ? SAMPLE_PERFORMANCE : convertInputs(SAMPLE_PERFORMANCE, 'INR', 'USD', fx));
    setSlots(slots.map((x, i) => (i === active ? s : x)));
    setScen(scen.map((x, i) => (i === active ? defaultScenarios(s) : x)));
    setDists(dists.map((x, i) => (i === active ? defaultDistributions(s) : x)));
    setMsgs([{ kind: 'ok', text: `Loaded SYNTHETIC sample into slot ${SLOT_NAMES[active]}.` }]);
  };
  const loadAllSamples = () => {
    const ss = SAMPLES.map((s) => withDefaults(currency === 'INR' ? s : convertInputs(s, 'INR', 'USD', fx)));
    setSlots(ss);
    setScen(ss.map(defaultScenarios));
    setDists(ss.map(defaultDistributions));
    setMc([null, null, null]);
    setBudget(currency === 'INR' ? 40000000 : Math.round(40000000 / fx));
    setTab('Compare');
    setMsgs([{ kind: 'ok', text: 'Loaded three SYNTHETIC sample campaigns into slots A–C.' }]);
  };
  const newBlank = () => {
    const b = blank();
    setSlots(slots.map((x, i) => (i === active ? b : x)));
    setScen(scen.map((x, i) => (i === active ? defaultScenarios(b) : x)));
    setDists(dists.map((x, i) => (i === active ? defaultDistributions(b) : x)));
    setMsgs([]);
  };
  const clearSlot = () => {
    if (filled.length <= 1) return;
    setSlots(slots.map((x, i) => (i === active ? null : x)));
    setActive(filled.find((i) => i !== active));
  };
  const selectSlot = (i) => {
    if (!slots[i]) {
      const b = blank();
      setSlots(slots.map((x, j) => (j === i ? b : x)));
      setScen(scen.map((x, j) => (j === i ? defaultScenarios(b) : x)));
      setDists(dists.map((x, j) => (j === i ? defaultDistributions(b) : x)));
    }
    setActive(i);
  };

  const onFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = parseCSVText(String(reader.result));
      const out = [];
      res.errors.forEach((t) => out.push({ kind: 'err', text: t }));
      res.warnings.forEach((t) => out.push({ kind: 'warn', text: t }));
      if (!res.errors.length) {
        const np = withDefaults({ ...p, ...res.patch, unit: { ...p.unit, ...(res.patch.unit || {}) } });
        setP(np);
        out.unshift({ kind: 'ok', text: `Imported ${file.name} as ${res.kind === 'schedule' ? `a ${res.patch.schedule.length}-period schedule` : 'assumptions'} into slot ${SLOT_NAMES[active]}. Money values are read as ${currency}.` });
      } else out.unshift({ kind: 'err', text: `${file.name} was not imported. Fix the errors below and try again.` });
      setMsgs(out);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const exportCashFlows = () => {
    const head = ['period', 'gross_revenue', 'cannibalized', 'net_revenue', 'cogs', 'gross_profit', 'marketing_spend', 'pre_tax_profit', 'tax', 'net_cash_flow', 'cumulative_cf', 'discount_factor', 'pv_cf', 'terminal_value'];
    const lines = [head.join(',')].concat(ev.rows.map((r) => [r.t, r.grossRevenue, r.cannibalized, r.netRevenue, r.cogs, r.grossProfit, r.spend, r.ebt, r.tax, r.netCF, r.cumCF, r.discountFactor, r.pvCF, r.terminal].map((x) => (typeof x === 'number' ? +x.toFixed(6) : x)).join(',')));
    download('cash-flows.csv', lines.join('\n'));
  };

  const per = ev.ppy === 12 ? 'months' : 'years';
  const d = ev.decision;

  return (
    <>
      <a href="#main" className="skip">Skip to results</a>
      <header className="top">
        <div>
          <h1>Marketing Investment Appraiser</h1>
          <p>Evaluate a campaign or channel investment the way a CFO would: cash flows, NPV/IRR, unit economics and risk.</p>
        </div>
        <div className="currency">
          <span id="cur-l">Currency</span>
          <div className="seg" role="group" aria-labelledby="cur-l">
            {['INR', 'USD'].map((c) => <button key={c} aria-pressed={currency === c} onClick={() => switchCurrency(c)}>{c === 'INR' ? '₹ INR' : '$ USD'}</button>)}
          </div>
          <label htmlFor="fx">₹ per $1</label>
          <input id="fx" type="number" step="0.01" min="1" value={fx} onChange={(e) => setFx(parseFloat(e.target.value) || DEFAULT_FX)} title="Approximate rate, late Nov 2026. Check a live source and edit." />
        </div>
      </header>
      <div className="disclaimer" role="note">
        <strong>Educational tool, not investment advice.</strong> Outputs are estimates that depend entirely on your assumptions, especially whether revenue is truly <em>incremental</em>. Sample data is synthetic.
      </div>

      <div className="toolbar">
        <button className="btn primary" onClick={loadSample}>Load sample campaign</button>
        <button className="btn" onClick={loadAllSamples}>Load 3 samples to compare</button>
        <button className="btn" onClick={() => fileRef.current?.click()}>Upload CSV</button>
        <input ref={fileRef} type="file" accept=".csv,text/csv" onChange={onFile} hidden aria-label="Upload CSV file" />
        <button className="btn" onClick={() => download('assumptions-template.csv', SAMPLE_ASSUMPTIONS_CSV)}>Assumptions template</button>
        <button className="btn" onClick={() => download('schedule-template.csv', SAMPLE_SCHEDULE_CSV)}>Schedule template</button>
        <button className="btn" onClick={() => download('my-inputs.csv', inputsToCSV(p))}>Export inputs</button>
        <button className="btn" onClick={newBlank}>Start blank</button>
      </div>
      <div className="msgs" aria-live="polite">
        {msgs.map((m, i) => <div key={i} className={`msg ${m.kind}`}>{m.text}</div>)}
      </div>

      <div className="layout">
        <aside className="card inputs" aria-label="Inputs">
          <h2>Inputs</h2>
          <div className="slots" role="group" aria-label="Campaign slots">
            {SLOT_NAMES.map((n, i) => (
              <button key={n} aria-pressed={active === i} onClick={() => selectSlot(i)}>
                Campaign {n}<span>{slots[i] ? slots[i].name : '+ add'}</span>
              </button>
            ))}
          </div>
          {filled.length > 1 && <button className="btn small" onClick={clearSlot} style={{ marginBottom: '0.6rem' }}>Remove campaign {SLOT_NAMES[active]}</button>}
          <Inputs p={p} set={setP} cur={currency} />
        </aside>

        <main id="main">
          <nav className="tabs" role="tablist" aria-label="Result sections">
            {TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t}</button>)}
          </nav>

          {tab === 'Overview' && (
            <>
              <DecisionPanel ev={ev} v={v} cur={currency} inputs={p} mcFresh={mcFresh} />
              <KPIs ev={ev} cur={currency} />
              <div className="grid2">
                <section className="card" aria-labelledby="cum-h">
                  <h2 id="cum-h">Cumulative cash flow & payback</h2>
                  <CumulativeChart ev={ev} cur={currency} />
                  <div className="interp">
                    {d.payback.never ? <>Cumulative cash never turns positive within {ev.model.N} {per}.</> : <>The campaign recovers its outlay after <strong>{fmtPeriods(d.payback, ev.ppy)}</strong>, or {fmtPeriods(d.discountedPayback, ev.ppy)} once the time value of money is counted.</>}{' '}
                    The lowest cumulative cash position, {formatCompact(Math.min(...ev.rows.map((r) => r.cumCF)), currency)}, is the cash the business must be able to fund.
                  </div>
                </section>
                <section className="card" aria-labelledby="prof-h">
                  <h2 id="prof-h">NPV vs discount rate</h2>
                  <NPVProfileChart profile={profile} irrs={d.irrsAnnual} discountRate={p.discountRate} cur={currency} />
                  <div className="interp">
                    {d.irr.status === 'unique' && <>The curve crosses zero at the IRR, <strong>{formatPct(d.irrAnnual)}</strong> a year. The campaign creates value for any required return below this.</>}
                    {d.irr.status === 'multiple' && <>The curve crosses zero more than once ({d.irrsAnnual.map((x) => formatPct(x)).join(', ')}), so no single IRR exists. Read NPV at your own rate instead.</>}
                    {d.irr.status === 'none' && <>The curve never crosses zero in the range searched, so no IRR exists. NPV is {d.npv > 0 ? 'positive' : 'negative'} at every rate shown.</>}
                  </div>
                </section>
              </div>
              <section className="card" aria-labelledby="wf-h">
                <h2 id="wf-h">From revenue to net profit</h2>
                <WaterfallChart ev={ev} cur={currency} />
              </section>
              <UnitEconomics ev={ev} cur={currency} />
            </>
          )}

          {tab === 'Cash flows' && (
            <section className="card" aria-labelledby="cf-h">
              <h2 id="cf-h">Cash-flow table</h2>
              <p className="sub">Outflows are shown as negatives. Period 0 holds the upfront investment and its tax effect. Discount rate per period: {formatPct(ev.periodRate, 3)}.</p>
              <CashFlowTable ev={ev} cur={currency} />
              <div className="row" style={{ marginTop: '0.6rem' }}>
                <button className="btn small" onClick={exportCashFlows}>Download cash flows (CSV)</button>
                <span className="sub">Check in Excel with <code>=B0+NPV(rate, B1:Bn)</code> and <code>=IRR(B0:Bn)</code> on the net cash flow column.</span>
              </div>
              <div className="interp">
                Over {ev.model.N} {per}, {formatMoney(ev.totals.grossRevenue, currency)} of gross incremental revenue turns into {formatMoney(ev.totals.netCF, currency)} of after-tax cash (undiscounted), which is {formatPct(ev.totals.grossRevenue ? ev.totals.netCF / ev.totals.grossRevenue : null)} of revenue. Discounting at {formatPct(p.discountRate)} p.a. gives an NPV of {formatMoney(ev.core.npv, currency)}.
              </div>
            </section>
          )}

          {tab === 'Risk' && (
            <>
              <section className="card" aria-labelledby="tor-h">
                <h2 id="tor-h">Sensitivity: NPV for ±20% in each input</h2>
                <TornadoChart sens={sens} cur={currency} />
                <details>
                  <summary>Data table</summary>
                  <table>
                    <thead><tr><th scope="col">Input</th><th scope="col">NPV at −20%</th><th scope="col">NPV at +20%</th><th scope="col">Swing</th></tr></thead>
                    <tbody>{sens.items.map((s) => <tr key={s.key}><td>{s.label}</td><td>{formatCompact(s.low, currency)}</td><td>{formatCompact(s.high, currency)}</td><td>{formatCompact(s.swing, currency)}</td></tr>)}</tbody>
                  </table>
                </details>
                <div className="interp">
                  Base NPV is {formatCompact(sens.base, currency)}. The decision is most exposed to <strong>{sens.items[0]?.label.toLowerCase()}</strong> and <strong>{sens.items[1]?.label.toLowerCase()}</strong>.{' '}
                  {(() => {
                    const flips = sens.items.filter((s) => Math.sign(s.low) !== Math.sign(sens.base) || Math.sign(s.high) !== Math.sign(sens.base)).map((s) => s.label.toLowerCase());
                    if (!flips.length) return <>No single ±20% move flips the sign of NPV.</>;
                    const list = flips.length === 1 ? flips[0] : `${flips.slice(0, -1).join(', ')} or ${flips[flips.length - 1]}`;
                    return <>A 20% move in {list} on its own is enough to flip the sign of NPV.</>;
                  })()}
                </div>
              </section>
              <Scenarios scenarios={scenarios} setScenarios={setScenarios} result={scenRes} cur={currency} ppy={ev.ppy} onReset={() => setScenarios(defaultScenarios(p))} />
              <MonteCarlo dists={dist} setDists={setDist} settings={mcSettings} setSettings={setMcSettings} onRun={runMC} running={running} mc={mcCur} stale={!!mcCur && !mcFresh} cur={currency} onReset={() => setDist(defaultDistributions(p))} error={mcError} />
            </>
          )}

          {tab === 'Compare' && (
            filled.length < 2
              ? <section className="card"><h2>Compare campaigns</h2><p>Add a second campaign in slot B or C on the left, or <button className="btn small" onClick={loadAllSamples}>load 3 synthetic samples</button>.</p></section>
              : <Compare cmp={cmp} cur={currency} budget={budget} setBudget={setBudget} slots={filled.map((i) => SLOT_NAMES[i]).join(', ')} />
          )}

          {tab === 'Methodology' && <Methodology />}
        </main>
      </div>
      <footer>
        Educational tool, not investment advice. Built with React, Vite and Chart.js. All calculations run in your browser, and the finance engine is unit-tested against Excel reference examples and numpy-financial.
      </footer>
    </>
  );
}
