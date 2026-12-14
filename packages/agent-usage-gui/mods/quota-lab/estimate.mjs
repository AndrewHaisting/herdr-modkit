// Compare independent windows, including short windows with provider-specific lengths.
const total = e => e.in + e.out + e.cr + e.cw;

function quantile(values, q) {
  const sorted = [...values].sort((a,b) => a-b);
  const index = (sorted.length - 1) * q;
  const lo = sorted[Math.floor(index)];
  return lo + (sorted[Math.ceil(index)] - lo) * (index % 1);
}

// Both inputs are chronological. A sample covers (baseline, reading], never across a reset.
export function estimate(current, history, events, now) {
  if (!current || !Number.isFinite(current.resets) || current.resets <= now ||
      !Number.isFinite(current.pct) || current.pct < 0 || current.pct > 100 ||
      !Number.isFinite(current.at) || current.at > now) return null;
  const samples = [], errors = [];
  let base, previous, cursor = 0;
  for (const r of history) {
    if (r.id !== current.id || r.window !== current.window || r.at > current.at) continue;
    if (r.plan !== current.plan || r.span !== current.span) {
      base = previous = null;
      samples.length = errors.length = 0;
      continue;
    }
    if (!base || Math.abs(r.resets - base.resets) > 60000 || r.pct < previous.pct || r.at <= previous.at) {
      base = previous = r;
      continue;
    }
    previous = r;
    const points = r.pct - base.pct;
    // Suppress rounding noise and censored readings at the hard cap.
    if (points < 2 || r.pct === 100) continue;
    let tokens = 0, output = 0;
    for (; cursor < events.length && events[cursor].ts <= r.at; cursor++) {
      const e = events[cursor];
      if (e.ts <= base.at) continue;
      tokens += total(e);
      output += e.out;
    }
    base = r;
    if (!tokens) continue;
    const rate = tokens / points;
    if (samples.length >= 3) {
      const predicted = quantile(samples.map(s => s.rate), 0.5);
      errors.push(Math.abs(predicted - rate) / rate);
    }
    samples.push({ rate, output: output / points });
    if (samples.length > 12) samples.shift();
  }
  const result = { pct: current.pct, at: current.at, span: current.span, count: samples.length };
  if (samples.length < 3) return result;
  const rates = samples.map(s => s.rate);
  const left = 100 - current.pct;
  return {
    ...result,
    remaining: left * quantile(rates, 0.5),
    low: left * quantile(rates, 0.25),
    high: left * quantile(rates, 0.75),
    capacity: 100 * quantile(rates, 0.5),
    outputPerPoint: quantile(samples.map(s => s.output), 0.5),
    tests: Math.min(12, errors.length),
    error: errors.length ? quantile(errors.slice(-12), 0.5) : null,
  };
}
