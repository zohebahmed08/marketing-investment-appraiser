# Case study: should "Glow Serum" get a ₹3.18 Cr performance-marketing budget?

> **Synthetic data.** The company, product and every number below are invented for illustration. This is an educational exercise, not investment advice.
> Every figure is produced by the tool's engine. Re-run `node scripts/case-study-numbers.mjs` to reproduce them exactly (Monte Carlo seed 42, 10,000 runs).

## 1. The decision

A mid-sized Indian D2C skincare brand is launching a new serum. Marketing proposes a 24-month Meta + Google performance campaign:

| Assumption | Value | Where it came from (in a real case) |
|---|---|---|
| Upfront investment (creative, landing pages, influencer seeding) | ₹30.00 L | Agency quotes |
| Paid media per month | ₹12.00 L | Media plan |
| Incremental revenue, month 1 | ₹26.00 L | Projected from a 2-week test, **platform-attributed** |
| Revenue growth | +1% / month | Repeat purchases building |
| Cannibalization of existing SKUs | 15% | Category manager's estimate |
| Gross margin | 62% | Finance |
| Tax rate | 25.17% | Sec. 115BAA regime (22% + 10% surcharge + 4% cess) |
| Discount rate (hurdle) | 14% p.a. | Company hurdle for marketing programmes |
| Brand value after month 24 | ₹20.00 L | Marketing's estimate (**soft**) |
| New customers / ARPU / monthly retention | 9,000 / ₹1,150 / 86% | CRM benchmarks from the existing range |

Marketing's pitch is "ROI positive, payback in a year." The CFO's question is whether that holds up once time value, tax, cannibalization and uncertainty are included.

## 2. Base case: it creates value on paper

The campaign is expensed, so the ₹30 L upfront spend earns an immediate tax shield. Its after-tax cost at t = 0 is **−₹22.45 L**. Monthly after-tax cash flow rises from **₹1.27 L** in month 1 to **₹3.91 L** in month 24.

| Metric | Value | Reading |
|---|---|---|
| **NPV @ 14%** (excl. brand value) | **₹29.71 L** | Creates value at the hurdle rate |
| NPV incl. soft brand value | ₹45.10 L | Not used for the decision |
| IRR | 153.7% p.a. (8.07% / month) | Inflated, see below |
| MIRR (reinvest at 14%) | 73.8% p.a. | The more realistic return figure |
| Payback / discounted payback | 12.1 / 12.8 months | Matches marketing's "a year" |
| Profitability index | 2.32 | ₹2.32 of PV inflow per ₹1 of PV outflow |
| ROI (after-tax, undiscounted) | 12.1% | ₹38.61 L net cash on ₹3.18 Cr outlay |
| ROMI (Farris, pre-tax) | 16.2% | |
| Peak funding need | −₹22.45 L | Lowest cumulative cash position |

**Why the IRR is misleading here.** The after-tax upfront (₹22.45 L) is small relative to the ₹3.18 Cr of total spend, and monthly cash flows are positive from month 1. IRR assumes those inflows are reinvested at 153.7%, which no business can do. The MIRR of 73.8% assumes reinvestment at the 14% hurdle and is the honest return number. NPV remains the decision metric.

**Margin of safety is thin.** The ₹7.01 Cr gross revenue forecast is only **14.0%** above break-even revenue (₹6.03 Cr). ROI of 12.1% on a ₹3.18 Cr budget leaves little room for error.

## 3. Unit economics: positive, but not comfortable

| | |
|---|---|
| CAC | ₹3,533 |
| CLV (62% margin, 86% retention, ~7.1-month life) | ₹4,774 |
| **CLV : CAC** | **1.35** (common heuristic: ≥ 3) |
| CAC payback | 5.0 months (ignores churn) |
| Break-even customers | 6,661 vs 9,000 planned |

The customer view and the cash-flow view broadly agree: customers × CLV is 1.34× the PV of campaign gross profit, inside the tool's ±50% consistency band. That is reassuring about internal consistency, not about accuracy. CLV is fragile: **if monthly retention is 81% instead of 86%, CLV:CAC falls to 1.02**, roughly break-even.

## 4. Where the case bends

**Tornado (±20% per input, NPV):**

| Input | NPV at −20% | NPV at +20% |
|---|---|---|
| Incremental revenue | −₹18.43 L | ₹77.85 L |
| Gross margin | −₹18.43 L | ₹77.85 L |
| Periodic spend | ₹67.42 L | −₹8.00 L |
| Time horizon | ₹15.34 L | ₹45.72 L |
| Cannibalization | ₹38.21 L | ₹21.22 L |

**Switching values (the change that makes NPV = 0, one input at a time):**

- Incremental revenue **12.3% lower** than forecast, i.e. month-1 incremental revenue of **₹22.79 L** instead of ₹26 L
- Gross margin 12.3% lower (62% → 54.4%). Revenue and margin act identically because both scale gross profit.
- Media spend 15.8% higher for the same revenue
- Cannibalization of 25.5% instead of 15%
- Upfront cost could rise 132% before NPV hits zero, so it is **not** the issue
- Discount rate: NPV stays positive up to the IRR, far above any plausible hurdle, so it is **not** the issue

The two assumptions that matter are **incremental revenue** and **gross margin**. A 12% forecast miss is small for performance marketing, especially when the forecast is built on platform-attributed revenue, which typically overstates true incrementality.

**Scenarios:**

| Scenario | Revenue | Spend | Margin | Cannib. | Growth/mo | Weight | NPV |
|---|---|---|---|---|---|---|---|
| Pessimistic | 0.75× | 1.10× | 57% | 25% | 0% | 25% | **−₹98.87 L** |
| Base | 1.00× | 1.00× | 62% | 15% | 1% | 50% | ₹29.71 L |
| Optimistic | 1.20× | 1.00× | 65% | 10% | 1.5% | 25% | ₹1.29 Cr |
| **Probability-weighted** | | | | | | | **₹22.26 L** |

The payoff is asymmetric in the wrong direction for a risk-averse budget holder. The downside (−₹99 L) is large, and the upside depends on everything going right at once.

**Monte Carlo (10,000 runs, seed 42).** Inputs: revenue triangular(0.60×, 1.00×, 1.25×), margin normal(62%, 3 pts), cannibalization triangular(10%, 15%, 30%), spend triangular(0.95×, 1.00×, 1.15×). The ranges are deliberately skewed to the downside, because new-campaign forecasts tend to be optimistic.

| | |
|---|---|
| **P(NPV > 0)** | **53.6%** (±1.0 pt sampling error) |
| Mean NPV | ₹2.32 L (vs ₹29.71 L base: **the base case is not the expected case**) |
| P10 / P50 / P90 | −₹45.87 L / ₹3.27 L / ₹48.04 L |
| Main drivers (rank correlation) | Revenue 0.86, cannibalization −0.30, margin 0.28, spend −0.20 |

## 5. Verdict: **Revise**

The tool's rule is to approve only if NPV > 0 **and** P(NPV > 0) ≥ 70%. NPV is positive, but a 53.6% chance of creating value is close to a coin flip on a ₹3.18 Cr commitment. Roughly three-quarters of the outcome variation (78% on the tool's squared-rank-correlation approximation) comes from a single number, incremental revenue, which has not yet been measured causally.

### Recommendation

**Do not approve the full 24-month budget now. Approve a 3-month incrementality pilot with a stage-gate.**

1. **Pilot scope:** the full creative build (₹30 L) plus 3 months of media at ₹12 L/month, a maximum pre-tax exposure of **₹66.00 L**. Run it as a **geo holdout**: matched cities where the campaign is dark serve as the counterfactual. Platform-attributed ROAS should not be the evidence.
2. **Measure both levers that drive the decision:**
   - incremental revenue: the go threshold is month-1-equivalent **≥ ₹22.8 L/month**, and the target is the ₹26 L forecast
   - cannibalization: measure **total brand sales** in test vs holdout regions, not just serum sales. Go only if it is well below the 25.5% switching value; ≤ 20% gives room for error.
3. **Gate:** re-run this appraisal with the measured values. Testing helps but is not sufficient. Narrowing only the revenue range to 0.85–1.10× lifts P(NPV > 0) from 53.6% to just **67.7%** (mean NPV ₹10.03 L, P10 −₹17.74 L), which still misses the 70% bar. The pilot must narrow cannibalization too, or the scale-up plan must reduce spend risk, for example by capping monthly spend and scaling only while measured incremental ROAS holds.
4. **Do not count the ₹20 L brand value** to get over the line. It is plausible but unmeasured, and including it would turn a weak case into an apparently comfortable one.

**What would change the answer:**

- **Approve:** the pilot shows incremental revenue at or above forecast and cannibalization ≤ 15%. Re-running the Monte Carlo with the tighter, test-based ranges should then clear 70%.
- **Reject:** measured incremental revenue comes in below about ₹22.8 L/month, or cannibalization above about 25%. Either alone removes all of the value.

## 6. What this analysis cannot tell you

- **Attribution is the model's biggest assumption.** Every revenue rupee entered must be causal lift. Without the holdout, the ₹26 L figure is an upper bound.
- Inputs in the Monte Carlo are independent. In reality weak demand probably lowers revenue *and* raises cannibalization together, so the true downside is likely fatter than shown.
- CLV assumes constant retention. Real cohorts decay fast early and then flatten.
- The 70% threshold reflects one CFO's risk appetite. It is a judgement call, not a law of finance.
