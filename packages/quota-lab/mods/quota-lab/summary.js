export function tokens(n) {
  if (n == null) return "—";
  for (const [scale, unit] of [[1e9, "B"], [1e6, "M"], [1e3, "K"]]) {
    if (n >= scale) return Number((n / scale).toPrecision(3)) + unit;
  }
  return String(Math.round(n));
}

// Highlight the window with the most evidence, independent of provider order.
export function findings(windows) {
  if (!windows.length) return "No active quota readings yet. Estimates need both quota changes and local token usage.";
  const ready = windows.filter(w => w.remaining != null);
  const [w] = [...windows].sort((a, b) => b.count - a.count || (b.tests || 0) - (a.tests || 0));
  const period = w.window === "week" ? "weekly" : (w.span / 3600000) + "-hour";
  const limit = `${w.name} ${period} limit`;
  if (!ready.length) {
    return w.count
      ? `The ${limit} has ${w.count} of the 3 samples needed for its first estimate.`
      : "No samples yet. Each sample matches local token usage to a quota increase of at least 2 percentage points.";
  }
  const status = windows.length === 1 ? "" : `We can estimate ${ready.length} of ${windows.length} quota windows. `;
  const rate = `For the ${limit}, ${w.count} samples suggest about ${tokens(w.outputPerPoint)} output tokens per 1% of quota.`;
  return `${status}${rate} Changing models or cache use can shift that rate.`;
}
