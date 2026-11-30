# Marketing Investment Appraiser

**Evaluate a marketing campaign or channel investment the way a CFO would.** The tool covers cash flows, NPV / IRR / MIRR, payback, unit economics (CAC, CLV), sensitivity, scenarios, a 10,000-run Monte Carlo and a plain-English Approve / Revise / Reject verdict.

**Live app:** https://marketing-investment-appraiser.vercel.app · **Worked example:** [CASE_STUDY.md](CASE_STUDY.md)

> ⚠️ **Educational tool, not investment advice.** Every output is an estimate that depends on your assumptions, above all on whether the revenue you enter is truly *incremental*. Sample data is synthetic.

## The problem

Marketing teams usually justify budgets with ROAS, "ROI" or a payback month. Finance teams approve capital with NPV, IRR and risk analysis. The two rarely meet: ROAS ignores margin, tax, cannibalization and the time value of money, while a spreadsheet NPV ignores how uncertain marketing forecasts are. This tool puts the marketing case into a finance framework and makes the uncertainty explicit.

## What it does

| Area | Outputs |
|---|---|
| **Cash flows** | Period table (monthly or annual): gross revenue → cannibalization → COGS → gross profit → marketing spend → tax → net cash flow → cumulative and discounted CF. CSV export. |
| **Investment metrics** | NPV, IRR (robust solver reporting *all* roots, with none/multiple warnings), MIRR, simple and discounted payback, profitability index, ROI, ROMI. NPV is shown with and without the soft terminal / brand-equity value. |
| **Unit economics** | CAC, CLV (retention formula), CLV:CAC, CAC payback, break-even customers and revenue, plus a consistency check of the customer view against the cash-flow view. |
| **Charts** | Cumulative cash flow with payback markers, NPV profile against discount rate with the IRR crossing(s), revenue-to-profit waterfall, tornado, Monte Carlo histogram. |
| **Risk** | ±20% tornado with **switching values**, editable Base / Optimistic / Pessimistic scenarios with probability weights, Monte Carlo (triangular / normal, seeded, run in a Web Worker) giving P(NPV>0), mean, P10/P50/P90 and driver ranking. |
| **Compare** | Up to 3 campaigns side by side, ranked by NPV and by PI, with a capital-rationing check that also searches every combination and flags when the PI rule is sub-optimal. |
| **Decision** | Approve / Revise / Reject with reasoning that cites the metrics, plus the two assumptions the decision is most sensitive to and the change in each that would flip it. |
| **UX** | One-click synthetic samples, CSV upload (assumptions or a period-by-period schedule), downloadable templates, INR (lakh/crore) / USD switching, responsive layout, accessible contrast. |

## Method (summary)

- **Timing:** t = 0 holds the upfront investment; revenue and spend arrive at the end of each period. Annual hurdle rates are converted to monthly as (1+r)^(1/12) − 1.
- **Tax:** marketing is expensed (IAS 38 / Ind AS 38 do not allow advertising to be capitalised). Losses either offset the firm's other profits (tax shield) or are carried forward.
- **NPV** uses CF₀ undiscounted. Excel's `NPV()` discounts its first argument one period, so the Excel equivalent is `CF0 + NPV(r, CF1:CFn)`.
- **IRR:** scans −99% … +10,000% per period on a log(1+r) grid, brackets every sign change and bisects, so it finds *all* IRRs. It uses an overflow-safe sign-equivalent of NPV for long horizons.
- **CLV** = m(1+d)/(1+d−r), with margin at the start of each active period and an infinite horizon.
- **ROMI** = (net incremental revenue × gross margin − marketing spend) / marketing spend (Farris et al., *Marketing Metrics*).
- **Decision rule:** Approve if decision NPV > 0 and P(NPV>0) ≥ 70% (or pessimistic NPV ≥ 0 when no Monte Carlo has been run). Revise if NPV > 0 but the downside test fails, or NPV is positive only with brand value. Otherwise Reject.

The full methodology and limitations are in the app's **Methodology** tab.

## How to use

1. Open the app. A synthetic sample campaign is pre-loaded. Use **Load 3 samples to compare** for the comparison view.
2. Edit inputs on the left, or **Upload CSV**:
   - **Assumptions** (`parameter,value`): download the *Assumptions template*. Rates can be written `62%` or `0.62`; a bare `62` is read as 62% with a warning. Indian formats such as `"30,00,000"`, `12 L` and `2.5 Cr` are accepted.
   - **Schedule** (`period,revenue,spend`): download the *Schedule template* to model a ramp-up/decay curve instead of flat growth.
3. Read **Interpretation & decision** on the Overview tab, then check **Risk**: tornado, scenarios, and **Run 10,000 simulations**.
4. Use **Compare** with a budget to see NPV vs PI ranking and capital rationing.
5. The **₹ / $** switch converts every money input at the FX rate you enter (default ₹95/$, an approximate late-Nov-2026 rate; check a live source).

### Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests (Vitest)
npm run build    # static build in dist/
node scripts/case-study-numbers.mjs   # regenerate every figure in CASE_STUDY.md
```

## Accuracy: tests against reference values

68 unit tests (`npm test`; full output in [docs/test-output.txt](docs/test-output.txt)). Key references:

| Function | Reference | Expected | Result |
|---|---|---|---|
| NPV | Microsoft Excel NPV doc, ex. 1 (10%; −10,000 at t1; 3,000; 4,200; 6,800) | $1,188.44 | ✅ 1188.4434 |
| NPV | Excel NPV doc, ex. 2 (8%; −40,000; 8,000 … 14,500) | $1,922.06 | ✅ 1922.0616 |
| NPV | Excel NPV doc, ex. 2 with year-6 loss of 9,000 | ($3,749.47) | ✅ −3749.4651 |
| IRR | Excel IRR doc: 4-yr / 5-yr / 2-yr | −2.1% / 8.7% / −44.4% | ✅ −2.1245% / 8.6631% / −44.3507% (match numpy-financial to 1e-9) |
| MIRR | Excel MIRR doc (doc rounds to whole %) | 13% / −5% / 13% | ✅ 12.6094% / −4.8045% / 13.4759% (match numpy-financial) |
| Multiple IRR | −100, +230, −132 (hand-solved quadratic) | 10% and 20% | ✅ both found and flagged (numpy-financial returns only one) |
| Multiple IRR | Lorie–Savage pump: −1,600, +10,000, −10,000 | 25% and 400% | ✅ |
| No IRR | all-negative flows; 100, −300, 250 (no real root) | none + warning | ✅ |
| Long horizon | 1,200-period annuity vs closed form; 600-period perpetuity-like IRR | closed form / 60% | ✅ |
| Payback | −1000, 500, 400, 300, 100 (hand) | 2.333 / discounted @10% 2.9533 | ✅ |
| PERCENTILE.INC | Excel doc {1,3,2,4} at 0.3 | 1.9 | ✅ |
| Campaign model | 24-month sample cash flows vs numpy-financial NPV / IRR / MIRR | — | ✅ to 1e-4 / 1e-9 |
| CLV | closed form vs 5,000-period brute-force sum; Gupta–Lehmann identity | — | ✅ |
| Monte Carlo | seed reproducibility; triangular and normal moments; zero-variance case equals deterministic NPV | — | ✅ |
| Capital rationing | lumpy-project counter-example where greedy-PI is sub-optimal | optimum found | ✅ |
| Formatting | ₹1,00,00,000 · ₹12.50 L · ₹1.25 Cr · $1,234,567 · $1.23M | — | ✅ |

## Limitations and fragile assumptions

- **Incrementality is everything.** If the revenue entered is platform-attributed or last-click rather than causal lift (holdout or geo test), every output is biased upward.
- **Retention drives CLV.** At ~1.1% monthly discount, moving retention from 85% to 90% raises CLV by ~45%.
- **Monte Carlo samples inputs independently.** Correlated risks, such as weak demand bringing both lower revenue and higher cannibalization, are not modelled, so tails are probably understated. Results are only as good as the ranges entered.
- **The ±20% tornado** treats equal percentage moves as comparable, which they are not in likelihood.
- **IRR solver** does not detect "touching" double roots. The search range is −99% to +10,000% per period. Switching values are searched between −100% and +500%.
- Working capital, returns, payment fees, inflation and FX risk are not modelled. Terminal value is a single soft lump sum.
- **The 70% probability threshold** in the decision rule is a risk-appetite judgement, not a finance rule.

## Screenshots

> _Placeholder: replace with your own captures if you change the design._

| Overview & decision | Risk analysis | Compare |
|---|---|---|
| ![Overview](docs/screenshots/overview.png) | ![Risk](docs/screenshots/risk.png) | ![Compare](docs/screenshots/compare.png) |

## Tech

React 19 + Vite, Chart.js, PapaParse, Vitest. The finance engine (`src/lib/`) is pure JavaScript with no UI dependencies. The Monte Carlo runs in a Web Worker (`src/mc.worker.js`). It is fully static: no backend, no API keys, and no data leaves the browser.

```
src/lib/finance.js     NPV, IRR (all roots), MIRR, payback, PI
src/lib/model.js       cash-flow model, metrics, unit economics, sensitivity, scenarios, verdict
src/lib/montecarlo.js  seeded RNG, distributions, simulation, percentiles
src/lib/compare.js     comparison & capital rationing
src/lib/format.js      INR/USD formatting (lakh/crore), parsing, conversion
src/lib/csv.js         CSV import/export
src/lib/__tests__/     unit tests
```

## License

MIT. Educational use. Not investment advice.
