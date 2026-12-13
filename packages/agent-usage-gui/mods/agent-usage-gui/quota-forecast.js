const clamp = (n) => Math.max(0, Math.min(100, n));

/** Unclamped projected % at reset. */
function rawProjected(w) {
  if (!w?.ev || w.ev.expired || w.pct <= 0) return w?.ev?.projected ?? null;
  const elapsed = Math.max(w.now - w.start, w.windowMs * 0.15);
  return (w.pct / elapsed) * w.windowMs;
}

const elapsedFrac = (w) => (w.now - w.start) / w.windowMs;
const level = (w) => (!w?.ev || w.ev.expired ? "ok" : w.pct >= 100 ? "out" : w.ev.level);

/** Where the projection ends: { x, y } in window %, and whether it hits the cap first. */
export function projection(w, personalized = false) {
  if (!w?.ev || w.ev.expired || w.resetUnknown) return null;
  if (personalized && w.rhythm) return w.rhythm.forecast;
  const pj = rawProjected(w);
  if (pj == null || w.pct >= 100 || elapsedFrac(w) < 0.15) return null;
  const xNow = clamp(elapsedFrac(w) * 100);
  if (pj > 100) {
    const x = xNow + ((100 - w.pct) / (pj - w.pct)) * (100 - xNow);
    return { x, at: w.start + w.windowMs * x / 100, y: 100, capped: true, pj };
  }
  return { x: 100, y: pj, capped: false, pj };
}

export function laneLevel(w, pr) {
  if (pr?.capped) return "hot";
  if (!w?.rhythm || w.pct >= 100) return level(w);
  if (w.pct >= 90) return "hot";
  return w.pct >= 75 || pr?.pj >= 85 ? "tight" : "ok";
}

/** Clip the short forecast at the same pool's earlier weekly cap. */
export function weeklyCutoff(short, pr, week) {
  if (!pr) return null;
  const weekly = projection(week, true);
  if (!weekly?.capped || weekly.at <= short.now || weekly.at >= short.resets ||
      (pr.capped && weekly.at >= pr.at)) return null;

  const end = pr.capped ? pr.at : short.resets;
  const fraction = (weekly.at - short.now) / (end - short.now);
  return {
    at: weekly.at,
    until: Math.min(week.resets, short.resets),
    y: short.pct + fraction * (pr.y - short.pct),
  };
}
