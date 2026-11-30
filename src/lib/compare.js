// Side-by-side comparison and capital rationing for up to 3 campaigns.
import { evaluate } from './model.js';

/**
 * @param campaigns array of input objects
 * @param budget    total marketing budget available (undiscounted, same
 *                  currency), compared against each campaign's total outlay
 *                  (upfront + all periodic spend). null = unconstrained.
 */
export function compareCampaigns(campaigns, budget = null) {
  const evals = campaigns.map((c, i) => {
    const ev = evaluate(c);
    return {
      index: i,
      name: c.name || `Campaign ${i + 1}`,
      npv: ev.decision.npv,
      irrAnnual: ev.decision.irrAnnual,
      irrStatus: ev.decision.irr.status,
      mirrAnnual: ev.decision.mirrAnnual,
      pi: ev.decision.pi,
      payback: ev.decision.payback,
      discountedPayback: ev.decision.discountedPayback,
      romi: ev.romi,
      roi: ev.roi,
      outlay: ev.totals.spend,
      // NPV per unit of budget consumed — the right ratio when the binding
      // constraint is the total marketing budget rather than t=0 cash.
      npvPerBudget: ev.totals.spend > 0 ? ev.decision.npv / ev.totals.spend : null,
      ppy: ev.ppy,
      ev,
    };
  });

  const byNPV = [...evals].sort((a, b) => b.npv - a.npv).map((e) => e.index);
  const byPI = [...evals].sort((a, b) => (b.pi ?? -Infinity) - (a.pi ?? -Infinity)).map((e) => e.index);

  const rationing =
    budget !== null && budget !== undefined && budget > 0 ? rationCapital(evals, budget) : null;
  return { evals, byNPV, byPI, rationing };
}

/**
 * Capital rationing over indivisible campaigns.
 * items: [{ npv, pi, outlay }]. Returns the greedy-by-PI selection (the
 * textbook rule) and the exhaustive optimum (2^n subsets; n is small), so the
 * UI can flag when the PI rule is not optimal because projects are lumpy.
 */
export function rationCapital(items, budget) {
  const order = items
    .map((e, i) => ({ i, pi: e.pi ?? -Infinity }))
    .sort((a, b) => b.pi - a.pi)
    .map((x) => x.i);
  const greedy = [];
  let used = 0;
  for (const i of order) {
    const e = items[i];
    if (e.npv > 0 && used + e.outlay <= budget + 1e-6) {
      greedy.push(i);
      used += e.outlay;
    }
  }
  let best = { set: [], npv: 0, outlay: 0 };
  const n = items.length;
  for (let mask = 1; mask < 1 << n; mask++) {
    const set = [];
    let o = 0;
    let v = 0;
    for (let i = 0; i < n; i++)
      if (mask & (1 << i)) { set.push(i); o += items[i].outlay; v += items[i].npv; }
    if (o <= budget + 1e-6 && v > best.npv) best = { set, npv: v, outlay: o };
  }
  const greedyNPV = greedy.reduce((a, i) => a + items[i].npv, 0);
  return {
    budget,
    greedy: { set: greedy, npv: greedyNPV, outlay: used },
    optimal: best,
    greedyIsOptimal: Math.abs(greedyNPV - best.npv) < 1e-6,
  };
}
