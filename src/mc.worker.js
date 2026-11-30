// Runs the Monte Carlo simulation off the main thread so the UI stays responsive.
import { runMonteCarlo } from './lib/montecarlo.js';

self.onmessage = (e) => {
  const { id, inputs, dists, runs, seed } = e.data;
  try {
    const t0 = performance.now();
    const result = runMonteCarlo(inputs, dists, { runs, seed });
    self.postMessage({ id, result: { ...result, ms: performance.now() - t0 } });
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message ? err.message : err) });
  }
};
