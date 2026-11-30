export default function Methodology() {
  return (
    <section className="card method" aria-labelledby="m-h">
      <h2 id="m-h">Methodology & limitations</h2>
      <p>This is an educational model, not investment advice. Every output is an <strong>estimate conditional on your assumptions</strong>, and none of them is a forecast of what will happen.</p>

      <h3>Cash-flow construction</h3>
      <ul>
        <li>Period 0 holds the upfront investment. Periods 1…N hold revenue and spend, received at the end of each period.</li>
        <li>Gross revenue in period t = revenue × (1 + growth)<sup>t−1</sup>, unless you upload a period-by-period schedule.</li>
        <li>Net incremental revenue = gross revenue × (1 − cannibalization). Cannibalized sales are assumed to carry the same gross margin.</li>
        <li>Gross profit = net revenue × gross margin. Pre-tax profit = gross profit − marketing spend. Net cash flow = pre-tax profit − tax.</li>
        <li><strong>Tax.</strong> Marketing is treated as an expense in the period it is incurred (advertising cannot be capitalised as an intangible under IAS 38 / Ind AS 38). In &quot;offset&quot; mode a loss produces a tax shield because the firm has other profits to absorb it. In &quot;carry forward&quot; mode, losses offset only the campaign&apos;s own later profits. Working-capital and timing-of-tax effects are ignored.</li>
        <li>Annual discount rate r is converted to a per-period rate as (1+r)<sup>1/12</sup> − 1 for monthly models. IRR and MIRR are annualised as (1+x)<sup>12</sup> − 1.</li>
        <li>Terminal / brand-equity value is a single soft lump sum at the end of the horizon, taken as after-tax. By default it is shown separately and excluded from the decision.</li>
      </ul>

      <h3>Metric definitions</h3>
      <ul>
        <li><strong>NPV</strong> = Σ CF<sub>t</sub>/(1+r)<sup>t</sup> with CF<sub>0</sub> undiscounted. Note that Excel&apos;s <code>NPV()</code> discounts its first argument by one period, so the Excel equivalent is <code>CF0 + NPV(r, CF1:CFn)</code>.</li>
        <li><strong>IRR</strong> is found by scanning rates from −99% to +10,000% per period on a log grid, bracketing every sign change of NPV(r) and refining each by bisection. It reports <em>all</em> roots and warns when there are none or several. A root where NPV only touches zero without crossing is not detected.</li>
        <li><strong>MIRR</strong> matches Excel: negative flows are discounted at the finance rate (your discount rate) and positive flows compounded at the reinvestment rate (default: discount rate).</li>
        <li><strong>Payback / discounted payback</strong> interpolate within the period, assuming cash arrives evenly. A warning appears if cumulative cash turns negative again.</li>
        <li><strong>Profitability index</strong> = PV of positive net flows ÷ |PV of negative net flows|. This equals the textbook PV(future CF)/initial outlay when only period 0 is negative, and PI &gt; 1 exactly when NPV &gt; 0.</li>
        <li><strong>ROI</strong> = Σ after-tax net cash flow ÷ total marketing outlay (undiscounted). <strong>ROMI</strong> = (net incremental revenue × gross margin − marketing spend) ÷ marketing spend, pre-tax and undiscounted, following Farris et al., <em>Marketing Metrics</em>. Both ignore the time value of money, so use NPV for the decision.</li>
      </ul>

      <h3>Why IRR can mislead</h3>
      <ul>
        <li><strong>Reinvestment assumption:</strong> IRR implicitly assumes interim cash is reinvested at the IRR itself. Campaigns with a small upfront and fast positive cash show very large IRRs (hundreds of percent) that no real reinvestment could earn. MIRR corrects this.</li>
        <li><strong>Scale blindness:</strong> a ₹5 L test with a 200% IRR creates less value than a ₹5 Cr programme with a 30% IRR. For mutually exclusive choices, rank by NPV.</li>
        <li><strong>Multiple or no IRRs:</strong> when cash flows change sign more than once (for example a relaunch burst late in the horizon), NPV(r) can cross zero several times or never. The tool reports every root and falls back to NPV.</li>
        <li><strong>Timing:</strong> IRR ignores the shape of the opportunity cost of capital and cannot handle a discount rate that changes over time.</li>
      </ul>

      <h3>Why CLV is assumption-driven</h3>
      <ul>
        <li>CLV = m(1+d)/(1+d−r) assumes constant retention r, constant margin m, an infinite horizon and margin at the start of each period. The common Gupta–Lehmann form m·r/(1+d−r) is the same quantity minus the first-period margin.</li>
        <li>CLV is very sensitive to retention. At monthly d ≈ 1.1%, moving retention from 85% to 90% raises CLV by about 45%. Small optimistic errors in retention inflate CLV:CAC dramatically.</li>
        <li>Cohort retention usually declines steeply early and then flattens. Constant-rate retention misstates both ends. Use observed cohort curves where you have them.</li>
        <li>CAC divides <em>total</em> campaign outlay by new customers, which assumes every acquired customer is incremental. Customers who would have come anyway make the true CAC higher.</li>
        <li>The tool checks the customer-level value (customers × CLV) against the PV of the campaign&apos;s gross profit and flags large gaps, because the two views should broadly agree.</li>
      </ul>

      <h3>Causal attribution: the biggest risk in the model</h3>
      <ul>
        <li>Every revenue input must be <strong>incremental</strong>, meaning revenue that would not have happened without the campaign. Platform-reported or last-click &quot;attributed&quot; revenue usually overstates this, because it credits sales that organic demand, seasonality or other channels would have produced anyway.</li>
        <li>Better evidence, roughly from strongest to weakest: randomised holdout or conversion-lift tests, geo experiments (matched markets), media-mix models calibrated to experiments, and finally attribution models. Treat a forecast based only on attributed ROAS as an upper bound.</li>
        <li>Effects such as brand building, word of mouth and delayed purchases are real but hard to measure. That is why terminal value is labelled soft and excluded by default.</li>
      </ul>

      <h3>Risk analysis</h3>
      <ul>
        <li><strong>Sensitivity:</strong> each input is moved ±20% <em>relative</em> (for example a 62% margin becomes 49.6% or 74.4%), one at a time with the others held at base. Equal percentage moves are not equally likely, so read the tornado as &quot;where does the model bend&quot;, not as a probability ranking. Switching values show the change that drives NPV to zero, searched between −100% and +500%.</li>
        <li><strong>Scenarios</strong> change several inputs together. The default pessimistic and optimistic cases are illustrative, so replace them with ranges you can defend.</li>
        <li><strong>Monte Carlo:</strong> a seeded mulberry32 generator, triangular (inverse CDF) and normal (Box–Muller) draws, and independent sampling. Out-of-range draws are clipped and counted. Percentiles use Excel&apos;s PERCENTILE.INC rule. P(NPV&gt;0) carries a sampling error of about ±1 point at 10,000 runs, which is small next to the <em>model</em> uncertainty in your chosen ranges. Real inputs are often correlated (weak demand lowers revenue and raises cannibalization together), so independent sampling tends to understate tail risk.</li>
        <li>Do not double-count risk. If the discount rate already carries a risk premium for marketing uncertainty, also making every distribution pessimistic penalises the campaign twice.</li>
      </ul>

      <h3>Decision rule (transparent, adjustable in code)</h3>
      <ul>
        <li><strong>Approve:</strong> decision NPV &gt; 0 <em>and</em> the downside test passes, meaning P(NPV&gt;0) ≥ 70% when a current Monte Carlo run exists, otherwise pessimistic-scenario NPV ≥ 0.</li>
        <li><strong>Revise:</strong> NPV &gt; 0 but the downside test fails, or NPV is positive only once the soft brand value is counted.</li>
        <li><strong>Reject:</strong> decision NPV ≤ 0, even with brand value.</li>
        <li>The 70% threshold is a judgement call reflecting risk appetite, not a finance rule.</li>
      </ul>

      <h3>Other limitations</h3>
      <ul>
        <li>No working capital, inventory, returns, payment-gateway fees or channel-partner margins unless you fold them into gross margin.</li>
        <li>Currency switching converts all money inputs at the single FX rate you enter. It does not model exchange-rate risk on foreign-currency spend.</li>
        <li>Everything runs in your browser. No data is uploaded or stored.</li>
      </ul>
    </section>
  );
}
