import { evaluateLimit, FIVE_HOUR_MS, HOUR_MS, WEEK_MS } from "./pace.js";
import { learnWeek, weeklyRhythm } from "./quota-rhythm.js";

function makeWindow(rows, key, windowMs, reading, sampledAt, now) {
  const resets = reading?.resets;
  const ev = evaluateLimit(reading?.pct, resets, windowMs, now);
  if (!ev) return null;
  const start = resets - windowMs;
  const resetUnknown = !Number.isFinite(resets) || resets <= 0;
  const w = { key, windowMs, start, resets, now, pct: ev.pct, ev, resetUnknown };
  if (resetUnknown || ev.expired) return w;

  const observed = reading.usedUpAt ?? sampledAt ?? now;
  w.usedUpAt = w.pct >= 100 ? Math.max(start, Math.min(now, observed)) : null;
  const end = Math.max(start, w.usedUpAt ?? now);
  const hours = rows.filter(r => r.t != null && r.t < end && r.t + HOUR_MS > start);
  const weight = r => r.cost > 0 ? r.cost : r.T / 1e6;
  const accumulated = t => hours.reduce((sum, r) =>
    sum + weight(r) * Math.max(0, Math.min(t, r.t + HOUR_MS) - Math.max(start, r.t)) / HOUR_MS, 0);
  const total = accumulated(end);
  const series = [{ t: start, pct: 0 }];
  const step = key === "5h" ? HOUR_MS / 4 : HOUR_MS;
  for (let t = start + step; total > 0 && t < end; t += step) {
    series.push({ t, pct: w.pct * accumulated(t) / total });
  }
  series.push({ t: end, pct: w.pct });
  w.series = series;
  return w;
}

export function buildQuotaWindows(data, now = data.now) {
  const { claude, codex, antigravity } = data.limits ?? {};
  const { gemini, thirdParty, at } = antigravity ?? {};
  const used3P = thirdParty?.week?.pct > 0 || thirdParty?.fiveHour?.pct > 0;
  const profile = learnWeek(data.rows, now);
  const pools = [];
  const add = (id, agent, title, sub, short, week, sampledAt, filter = () => true, subdued = false) => {
    if (!Number.isFinite(short?.pct) && !Number.isFinite(week?.pct)) return;
    const rows = data.rows.filter(r => r.agent === agent && filter(r));
    const pool = { id, agent, title, sub, subdued,
      fiveHour: makeWindow(rows, "5h", short?.windowMs || FIVE_HOUR_MS, short, sampledAt, now),
      week: makeWindow(rows, "7d", WEEK_MS, week, sampledAt, now),
    };
    if (pool.week && !pool.week.resetUnknown) pool.week.rhythm = weeklyRhythm(pool.week, profile);
    pools.push(pool);
  };
  const isGemini = r => /gemini/i.test(r.model);
  add("claude", "claude", "Claude", null, claude?.fiveHour, claude?.week, claude?.at);
  add("codex", "codex", "ChatGPT", codex?.plan, codex?.short, codex?.week, codex?.at);
  add("agy-gemini", "antigravity", "Antigravity", "Gemini", gemini?.fiveHour, gemini?.week, at, isGemini);
  add("agy-3p", "antigravity", "Antigravity", "Claude/GPT",
    used3P || Number.isFinite(thirdParty?.week?.pct) ? thirdParty?.fiveHour : null, thirdParty?.week, at, r => !isGemini(r), !used3P);
  return pools;
}
