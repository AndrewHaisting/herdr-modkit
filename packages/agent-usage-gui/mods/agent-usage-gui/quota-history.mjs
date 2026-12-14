// Keep only changes to provider readings. Token counts are joined from local logs on demand.
const DAY = 86_400_000;
export const pools = [
  ["claude", "Claude"], ["codex", "ChatGPT"],
  ["gemini", "AGY · Gemini"], ["thirdParty", "AGY · Claude / GPT"],
];

export function readings(limits) {
  const result = [];
  for (const [id] of pools) {
    const agy = limits.antigravity;
    const source = limits[id] ?? (agy?.staleError ? null : agy?.[id]);
    if (!source) continue;
    const at = source.at ?? agy?.at;
    for (const window of ["fiveHour", "week"]) {
      const w = window === "week" ? source.week : source.fiveHour ?? source.short;
      if (!w) continue;
      const span = w.windowMs ?? (window === "week" ? 7 * DAY : 5 * 3600000);
      result.push({ id, window, at, span, plan: source.plan ?? null, pct: w.pct, resets: w.resets });
    }
  }
  return result;
}

export function mergeHistory(old, incoming, now) {
  const result = [];
  const last = new Map();
  const rows = [...(Array.isArray(old) ? old : []), ...incoming].filter(r =>
    r && Number.isFinite(r.at) && r.at >= now - 28 * DAY && r.at <= now &&
    Number.isFinite(r.pct) && r.pct >= 0 && r.pct <= 100 &&
    Number.isFinite(r.resets) && r.resets > r.at && r.resets - r.at <= r.span + 60000);
  for (const r of rows.sort((a,b) => a.at - b.at)) {
    const key = r.id + "/" + r.window;
    const prev = last.get(key);
    // Concurrent sessions can lag by a point and disagree by seconds on reset time.
    if (prev && Math.abs(prev.resets - r.resets) <= 60000 && prev.plan === r.plan && prev.span === r.span) {
      if (r.pct <= prev.pct) continue;
    }
    result.push(r);
    last.set(key, r);
  }
  return result;
}
