import {
  Chart as ChartJS, LinearScale, CategoryScale, PointElement, LineElement,
  BarElement, Tooltip, Legend, Filler,
} from 'chart.js';
import { Line, Bar } from 'react-chartjs-2';
import { formatCompact, formatMoney, formatPct } from '../lib/format.js';

ChartJS.register(LinearScale, CategoryScale, PointElement, LineElement, BarElement, Tooltip, Legend, Filler);
ChartJS.defaults.font.family = "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
ChartJS.defaults.color = '#4a4f57';

const C = {
  s1: '#257de0', s2: '#f47230', s3: '#00b894', neg: '#ec4647', grid: '#e8eaee', ink: '#191919', ink2: '#4a4f57',
};

// Draws labelled vertical reference lines at given x values (linear x scale).
const vLines = {
  id: 'vLines',
  afterDatasetsDraw(chart, _args, opts) {
    const lines = opts?.lines || [];
    const { ctx, chartArea, scales } = chart;
    lines.forEach((l, i) => {
      if (l.x === null || l.x === undefined || !Number.isFinite(l.x)) return;
      const px = scales.x.getPixelForValue(l.x);
      if (px < chartArea.left || px > chartArea.right) return;
      ctx.save();
      ctx.strokeStyle = l.color || C.ink;
      ctx.lineWidth = 1.5;
      ctx.setLineDash(l.dash || [5, 4]);
      ctx.beginPath();
      ctx.moveTo(px, chartArea.top);
      ctx.lineTo(px, chartArea.bottom);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = C.ink;
      ctx.font = '600 11px Inter, system-ui, sans-serif';
      const text = l.label || '';
      const w = ctx.measureText(text).width;
      const tx = Math.min(Math.max(px + 4, chartArea.left), chartArea.right - w - 2);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(tx - 2, chartArea.top + 2 + i * 15, w + 4, 14);
      ctx.fillStyle = C.ink;
      ctx.fillText(text, tx, chartArea.top + 13 + i * 15);
      ctx.restore();
    });
  },
};
// Emphasised zero line on the y axis.
const zeroLine = {
  id: 'zeroLine',
  beforeDatasetsDraw(chart) {
    const { ctx, chartArea, scales } = chart;
    const y = scales.y;
    if (!y || y.min > 0 || y.max < 0) return;
    const py = y.getPixelForValue(0);
    ctx.save();
    ctx.strokeStyle = '#8a9099';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(chartArea.left, py);
    ctx.lineTo(chartArea.right, py);
    ctx.stroke();
    ctx.restore();
  },
};
// Same idea for a horizontal (indexAxis y) chart: vertical line at x = value.
const baseLine = {
  id: 'baseLine',
  beforeDatasetsDraw(chart, _a, opts) {
    if (opts?.x === undefined) return;
    const { ctx, chartArea, scales } = chart;
    const px = scales.x.getPixelForValue(opts.x);
    ctx.save();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px, chartArea.top);
    ctx.lineTo(px, chartArea.bottom);
    ctx.stroke();
    ctx.restore();
  },
};
ChartJS.register(vLines, zeroLine, baseLine);

const axisMoney = (cur) => ({
  grid: { color: C.grid },
  border: { display: false },
  ticks: { callback: (v) => formatCompact(v, cur), maxTicksLimit: 7 },
});

export function CumulativeChart({ ev, cur }) {
  const unit = ev.ppy === 12 ? 'Month' : 'Year';
  const rows = ev.rows;
  const pb = ev.decision.payback;
  const dpb = ev.decision.discountedPayback;
  const data = {
    datasets: [
      { label: 'Cumulative cash flow', data: rows.map((r) => ({ x: r.t, y: r.cumCF })), borderColor: C.s1, backgroundColor: C.s1, borderWidth: 2, pointRadius: 0, pointHoverRadius: 5, tension: 0 },
      { label: 'Cumulative discounted cash flow', data: rows.map((r) => ({ x: r.t, y: r.cumPV })), borderColor: C.s2, backgroundColor: C.s2, borderWidth: 2, borderDash: [6, 3], pointRadius: 0, pointHoverRadius: 5 },
    ],
  };
  const options = {
    responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
    scales: {
      x: { type: 'linear', min: 0, max: ev.model.N, title: { display: true, text: unit }, grid: { display: false }, ticks: { precision: 0 } },
      y: axisMoney(cur),
    },
    plugins: {
      legend: { position: 'bottom', labels: { boxWidth: 14, boxHeight: 2 } },
      tooltip: { callbacks: { title: (it) => `${unit} ${it[0].parsed.x}`, label: (c) => `${c.dataset.label}: ${formatCompact(c.parsed.y, cur)}` } },
      vLines: { lines: [
        { x: pb.period, label: `Payback ${pb.period?.toFixed(1)}`, color: C.s1 },
        { x: dpb.period, label: `Discounted payback ${dpb.period?.toFixed(1)}`, color: C.s2 },
      ] },
    },
  };
  return (
    <div className="chart-box" role="img" aria-label={`Cumulative cash flow by ${unit.toLowerCase()}. Payback at ${pb.never ? 'never' : pb.period.toFixed(1)}, discounted payback at ${dpb.never ? 'never' : dpb.period.toFixed(1)} ${unit.toLowerCase()}s.`}>
      <Line data={data} options={options} />
    </div>
  );
}

export function NPVProfileChart({ profile, irrs, discountRate, cur }) {
  const data = {
    datasets: [
      { label: 'NPV at discount rate', data: profile.map((p) => ({ x: p.rate * 100, y: p.npv })), borderColor: C.s1, backgroundColor: C.s1, borderWidth: 2, pointRadius: 0, pointHoverRadius: 5 },
      { label: 'IRR (NPV = 0)', data: irrs.filter((r) => r * 100 >= profile[0].rate * 100 && r * 100 <= profile[profile.length - 1].rate * 100).map((r) => ({ x: r * 100, y: 0 })), type: 'line', showLine: false, borderColor: C.ink, backgroundColor: '#fff', pointRadius: 7, pointBorderWidth: 2.5, pointStyle: 'circle' },
    ],
  };
  const options = {
    responsive: true, maintainAspectRatio: false, interaction: { mode: 'nearest', intersect: false, axis: 'x' },
    scales: {
      x: { type: 'linear', title: { display: true, text: 'Annual discount rate (%)' }, grid: { display: false }, ticks: { callback: (v) => v + '%' } },
      y: axisMoney(cur),
    },
    plugins: {
      legend: { position: 'bottom', labels: { boxWidth: 14 } },
      tooltip: { callbacks: { title: (it) => `Discount rate ${it[0].parsed.x.toFixed(1)}%`, label: (c) => `${c.dataset.label}: ${formatCompact(c.parsed.y, cur)}` } },
      vLines: { lines: [{ x: discountRate * 100, label: `Your rate ${(discountRate * 100).toFixed(1)}%`, color: C.s2 }] },
    },
  };
  return (
    <div className="chart-box" role="img" aria-label={`NPV profile from ${profile[0].rate * 100}% to ${profile[profile.length - 1].rate * 100}% discount rate; IRR crossing(s) at ${irrs.map((r) => formatPct(r)).join(', ') || 'none'}.`}>
      <Line data={data} options={options} />
    </div>
  );
}

export function WaterfallChart({ ev, cur }) {
  const t = ev.totals;
  const steps = [
    { label: 'Gross incremental revenue', delta: t.grossRevenue },
    { label: 'Cannibalization', delta: -t.cannibalized },
    { label: 'COGS', delta: -t.cogs },
    { label: 'Upfront investment', delta: -t.upfront },
    { label: 'Periodic spend', delta: -t.periodicSpend },
    { label: 'Tax', delta: -t.tax },
  ];
  let run = 0;
  const bars = steps.map((s) => {
    const start = run;
    run += s.delta;
    return { label: s.label, range: [start, run], delta: s.delta };
  });
  bars.push({ label: 'Net profit (after tax)', range: [0, run], delta: run, total: true });
  const colorFor = (b) => (b.total ? (b.delta >= 0 ? '#1b64be' : C.neg) : b.delta >= 0 ? C.s1 : C.neg);
  const data = {
    labels: bars.map((b) => b.label),
    datasets: [{ label: 'Amount', data: bars.map((b) => b.range), backgroundColor: bars.map(colorFor), borderRadius: 4, borderSkipped: false, maxBarThickness: 46 }],
  };
  const options = {
    responsive: true, maintainAspectRatio: false,
    scales: { x: { grid: { display: false }, ticks: { autoSkip: false, maxRotation: 30, minRotation: 0, font: { size: 11 } } }, y: axisMoney(cur) },
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: (c) => `${bars[c.dataIndex].delta >= 0 ? '+' : ''}${formatMoney(bars[c.dataIndex].delta, cur)}` } },
    },
  };
  return (
    <>
      <div className="chart-box" role="img" aria-label="Waterfall from gross revenue to after-tax net profit over the horizon (undiscounted).">
        <Bar data={data} options={options} />
      </div>
      <p className="sub">Blue = adds value, red = reduces it. Undiscounted totals over the whole horizon; tax is negative (a shield) when the campaign makes a loss.</p>
      <details>
        <summary>Data table</summary>
        <table><tbody>{bars.map((b) => <tr key={b.label}><td>{b.label}</td><td>{formatMoney(b.delta, cur)}</td></tr>)}</tbody></table>
      </details>
    </>
  );
}

export function TornadoChart({ sens, cur }) {
  const items = sens.items;
  const data = {
    labels: items.map((i) => i.label),
    datasets: [
      { label: `Input −${sens.delta * 100}%`, data: items.map((i) => [sens.base, i.low]), backgroundColor: C.s2, borderRadius: 4, borderSkipped: false, barPercentage: 0.75 },
      { label: `Input +${sens.delta * 100}%`, data: items.map((i) => [sens.base, i.high]), backgroundColor: C.s1, borderRadius: 4, borderSkipped: false, barPercentage: 0.75 },
    ],
  };
  const options = {
    indexAxis: 'y', responsive: true, maintainAspectRatio: false,
    datasets: { bar: { grouped: false } },
    scales: { x: axisMoney(cur), y: { grid: { display: false } } },
    plugins: {
      legend: { position: 'bottom', labels: { boxWidth: 14 } },
      baseLine: { x: sens.base },
      tooltip: { callbacks: { label: (c) => `${c.dataset.label}: NPV ${formatCompact(c.raw[1], cur)} (${c.raw[1] - sens.base >= 0 ? '+' : ''}${formatCompact(c.raw[1] - sens.base, cur)})` } },
    },
  };
  return (
    <div className="chart-box tall" role="img" aria-label="Tornado chart of NPV change for plus and minus 20 percent in each input, largest swing on top.">
      <Bar data={data} options={options} />
    </div>
  );
}

export function HistogramChart({ mc, cur }) {
  const labels = mc.hist.map((h) => (h.x0 + h.x1) / 2);
  const data = {
    labels,
    datasets: [
      { label: 'NPV ≤ 0', data: mc.hist.map((h) => (h.x1 <= 0 ? h.count : (h.x0 < 0 ? h.count : 0))), backgroundColor: C.neg, borderRadius: 2, barPercentage: 1, categoryPercentage: 0.94, stack: 's' },
      { label: 'NPV > 0', data: mc.hist.map((h) => (h.x0 >= 0 ? h.count : 0)), backgroundColor: C.s1, borderRadius: 2, barPercentage: 1, categoryPercentage: 0.94, stack: 's' },
    ],
  };
  // Map percentile values to the category axis index scale for reference lines.
  const toIdx = (v) => {
    const w = mc.hist[0].x1 - mc.hist[0].x0;
    return (v - mc.hist[0].x0) / w - 0.5;
  };
  const options = {
    responsive: true, maintainAspectRatio: false,
    scales: {
      x: { type: 'linear', offset: false, min: -0.5, max: mc.hist.length - 0.5, grid: { display: false }, ticks: { maxTicksLimit: 7, callback: (v) => { const i = Math.round(v); return mc.hist[i] ? formatCompact((mc.hist[i].x0 + mc.hist[i].x1) / 2, cur) : ''; } }, title: { display: true, text: 'NPV' } },
      y: { stacked: true, grid: { color: C.grid }, border: { display: false }, title: { display: true, text: 'Number of runs' } },
    },
    plugins: {
      legend: { position: 'bottom', labels: { boxWidth: 14 } },
      tooltip: { callbacks: { title: (it) => { const h = mc.hist[it[0].dataIndex]; return `${formatCompact(h.x0, cur)} to ${formatCompact(h.x1, cur)}`; }, label: (c) => (c.parsed.y ? `${c.parsed.y} runs (${((c.parsed.y / mc.runs) * 100).toFixed(1)}%)` : null) } },
      vLines: { lines: [
        { x: toIdx(mc.p10), label: `P10 ${formatCompact(mc.p10, cur)}`, color: C.ink2 },
        { x: toIdx(mc.p50), label: `P50 ${formatCompact(mc.p50, cur)}`, color: C.ink },
        { x: toIdx(mc.p90), label: `P90 ${formatCompact(mc.p90, cur)}`, color: C.ink2 },
      ] },
    },
  };
  // Bar chart needs numeric x for linear axis
  data.datasets.forEach((d) => { d.data = d.data.map((y, i) => ({ x: i, y })); });
  return (
    <div className="chart-box" role="img" aria-label={`Histogram of ${mc.runs} simulated NPVs. ${(mc.probPositive * 100).toFixed(1)}% are positive.`}>
      <Bar data={data} options={options} />
    </div>
  );
}
