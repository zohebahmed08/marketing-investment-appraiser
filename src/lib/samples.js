// SYNTHETIC sample data — invented for demonstration, not real company figures.
// Monetary values in INR. Tax rate 25.17% ≈ Indian corporate rate under the
// Sec. 115BAA regime (22% + 10% surcharge + 4% cess).

export const SAMPLE_PERFORMANCE = {
  name: 'Glow Serum launch — performance marketing (synthetic)',
  periodicity: 'monthly',
  horizon: 24,
  upfront: 3000000, // creative production, landing pages, influencer seeding
  spendPerPeriod: 1200000, // Meta + Google paid media per month
  revenuePerPeriod: 2600000, // incremental revenue in month 1
  revenueGrowth: 0.01, // +1% per month as repeat purchases build
  grossMargin: 0.62,
  taxRate: 0.2517,
  discountRate: 0.14,
  reinvestRate: null,
  cannibalization: 0.15, // share of revenue taken from the brand's existing SKUs
  terminalValue: 2000000, // soft: brand-awareness carry-over after month 24
  includeTerminalInDecision: false,
  taxMode: 'offset',
  schedule: null,
  unit: { newCustomers: 9000, arpu: 1150, retention: 0.86 },
};

export const SAMPLE_INFLUENCER = {
  name: 'Creator affiliate program (synthetic)',
  periodicity: 'monthly',
  horizon: 24,
  upfront: 800000,
  spendPerPeriod: 600000,
  revenuePerPeriod: 1550000,
  revenueGrowth: 0.0,
  grossMargin: 0.62,
  taxRate: 0.2517,
  discountRate: 0.14,
  reinvestRate: null,
  cannibalization: 0.15,
  terminalValue: 500000,
  includeTerminalInDecision: false,
  taxMode: 'offset',
  schedule: null,
  unit: { newCustomers: 5000, arpu: 1000, retention: 0.8 },
};

export const SAMPLE_CTV = {
  name: 'Connected-TV brand campaign (synthetic)',
  periodicity: 'monthly',
  horizon: 24,
  upfront: 9000000,
  spendPerPeriod: 900000,
  revenuePerPeriod: 1500000,
  revenueGrowth: 0.025,
  grossMargin: 0.62,
  taxRate: 0.2517,
  discountRate: 0.14,
  reinvestRate: null,
  cannibalization: 0.1,
  terminalValue: 12000000,
  includeTerminalInDecision: false,
  taxMode: 'offset',
  schedule: null,
  unit: { newCustomers: 6000, arpu: 1100, retention: 0.85 },
};

export const SAMPLES = [SAMPLE_PERFORMANCE, SAMPLE_INFLUENCER, SAMPLE_CTV];

export const SAMPLE_ASSUMPTIONS_CSV = `parameter,value
name,Glow Serum launch — performance marketing (synthetic)
periodicity,monthly
horizon,24
upfront investment,3000000
spend per period,1200000
revenue per period,2600000
revenue growth,1%
gross margin,62%
tax rate,25.17%
discount rate,14%
cannibalization,15%
terminal value,2000000
tax mode,offset
new customers,9000
arpu,1150
retention,86%
`;

// Period-by-period schedule: ramp-up, plateau, decay after spend is cut.
export const SAMPLE_SCHEDULE_CSV = `period,revenue,spend
1,1500000,1500000
2,2200000,1500000
3,2800000,1400000
4,3100000,1300000
5,3200000,1200000
6,3200000,1200000
7,3100000,1100000
8,3000000,1000000
9,2700000,800000
10,2300000,600000
11,1900000,400000
12,1500000,200000
`;
