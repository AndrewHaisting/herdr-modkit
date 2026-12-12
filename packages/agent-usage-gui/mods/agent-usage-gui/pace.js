// pace.js: pure quota pace, forecast, and formatting helpers for Claude, Codex, and Antigravity.

export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;
export const WEEK_MS = 7 * DAY_MS;
export const FIVE_HOUR_MS = 5 * HOUR_MS;

const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function fmtClock(ms) {
  const d = new Date(ms);
  const h = d.getHours();
  const m = d.getMinutes();
  return `${h < 10 ? "0" : ""}${h}:${m < 10 ? "0" : ""}${m}`;
}

export function fmtDuration(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return "now";
  const mins = Math.round(ms / 60_000);
  if (mins < 60) return `${Math.max(1, mins)}m`;
  const hrs = Math.floor(mins / 60);
  const remM = mins % 60;
  if (hrs < 48) return remM >= 15 ? `${hrs}h ${remM}m` : `${hrs}h`;
  const days = Math.floor(hrs / 24);
  const remH = hrs % 24;
  return remH >= 4 ? `${days}d ${remH}h` : `${days}d`;
}

export function fmtReset(resets, now) {
  if (!Number.isFinite(resets)) return null;
  const left = resets - now;
  if (left <= 0) return "resetting";
  if (left < 36 * HOUR_MS) return `in ${fmtDuration(left)}`;
  const d = new Date(resets);
  return `${WEEKDAYS_SHORT[d.getDay()]} ${fmtClock(resets)}`;
}

export function fmtAgo(ms, now) {
  if (!Number.isFinite(ms)) return "";
  const mins = Math.floor((now - ms) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 14) return `${days}d ago`;
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

// Status label beside the sidebar glance refresh button: "Refreshing…" while a poll is in flight,
// otherwise the relative last-updated time once limits have loaded.
export function sidebarStatus(limitsAt, now, refreshing = false) {
  if (refreshing) return "Refreshing…";
  if (typeof limitsAt !== "number" || !Number.isFinite(limitsAt) || limitsAt <= 0) return "";
  return fmtAgo(limitsAt, now);
}

export function refreshTooltip(limitsAt, now, refreshing = false) {
  if (refreshing) return "Refreshing usage…";
  if (typeof limitsAt === "number" && Number.isFinite(limitsAt) && limitsAt > 0) {
    const ago = fmtAgo(limitsAt, now);
    if (ago) return `Refresh usage limits · updated ${ago}`;
  }
  return "Refresh usage limits";
}

export function fmtTokens(v) {
  if (!Number.isFinite(v) || v <= 0) return "0";
  const units = [
    [1e12, "T"],
    [1e9, "B"],
    [1e6, "M"],
    [1e3, "k"],
  ];
  for (const [div, suffix] of units) {
    if (v >= div) {
      const scaled = v / div;
      const rounded = scaled < 10 ? Math.round(scaled * 10) / 10 : Math.round(scaled);
      return `${rounded}${suffix}`;
    }
  }
  return String(Math.round(v));
}

export function fmtMoney(v, est = false) {
  if (!Number.isFinite(v) || v <= 0) return "$0";
  const prefix = est ? "≈" : "";
  if (v < 0.01) return `${prefix}<$0.01`;
  if (v < 10) return `${prefix}$${v.toFixed(2)}`;
  const rounded = Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${prefix}$${rounded}`;
}

/**
 * Evaluates a single quota window (weekly or 5h).
 * Returns { pct, evenPct, projected, runsOutAt, level, words, resets, expired, windowMs, danger }.
 * `expired` is true when the reading's reset time has already passed: pct is from the previous
 * window and the source hasn't reported the new one yet.
 */
export function evaluateLimit(pct, resets, windowMs, now) {
  if (typeof pct !== "number" || !Number.isFinite(pct)) return null;
  const clamped = Math.max(0, Math.min(100, pct));
  const hasReset = Number.isFinite(resets) && resets > now;
  const expired = Number.isFinite(resets) && resets <= now;
  const elapsed = hasReset ? Math.max(0, windowMs - (resets - now)) : null;
  const evenPct = elapsed !== null ? Math.max(0, Math.min(100, (elapsed / windowMs) * 100)) : null;

  // Avoid wild early-window projections before enough time & usage have accumulated.
  let projected = null;
  let runsOutAt = null;
  const enoughElapsed = hasReset && elapsed >= windowMs * 0.15;
  if (hasReset && clamped > 0 && clamped < 100) {
    const minElapsed = windowMs * 0.15;
    const effElapsed = Math.max(elapsed, minElapsed);
    const ratePerMs = clamped / effElapsed;
    projected = Math.min(200, ratePerMs * windowMs);
    if (enoughElapsed && clamped >= 25 && projected > 100 && ratePerMs > 0) {
      runsOutAt = now + (100 - clamped) / ratePerMs;
    }
  }

  let level = "ok";
  if (clamped >= 100) level = "out";
  else if (clamped >= 90 || (enoughElapsed && clamped >= 35 && projected !== null && projected >= 105)) level = "hot";
  else if (clamped >= 75 || (enoughElapsed && clamped >= 25 && projected !== null && projected >= 85) || (evenPct !== null && clamped >= 35 && clamped - evenPct >= 20)) {
    level = "tight";
  }

  const resetStr = hasReset ? fmtReset(resets, now) : null;
  let words;
  if (expired) {
    words = "window reset · awaiting new reading";
  } else if (clamped >= 100) {
    words = resetStr ? `dry · resets ${resetStr}` : "limit reached";
  } else if (clamped === 0) {
    words = resetStr ? `0% · resets ${resetStr}` : "unused";
  } else if (runsOutAt && runsOutAt < resets) {
    words = `runs out in ${fmtDuration(runsOutAt - now)}`;
  } else if (level === "hot" || level === "tight") {
    words = resetStr ? `tight · resets ${resetStr}` : "running hot";
  } else if (resetStr) {
    words = `on pace · resets ${resetStr}`;
  } else {
    words = `${Math.round(clamped)}% used`;
  }

  // Danger score for ordering / selecting most urgent window (higher = more urgent)
  const levelRank = { out: 400, hot: 300, tight: 200, ok: 100 }[level];
  const danger = levelRank + clamped + (projected ? Math.min(100, projected) * 0.25 : 0);

  return {
    pct: Math.round(clamped * 10) / 10,
    evenPct: evenPct !== null ? Math.round(evenPct * 10) / 10 : null,
    projected: projected !== null ? Math.round(Math.min(100, projected) * 10) / 10 : null,
    runsOutAt,
    level,
    words,
    resets: hasReset ? resets : null,
    expired,
    windowMs,
    danger,
  };
}

export function levelColor(level, t) {
  if (level === "out" || level === "hot") return t.ansi1 ?? "#e05a5a";
  if (level === "tight") return t.ansi3 ?? "#e3a04f";
  return t.ansi2 ?? "#3fae6a";
}

function pickUrgentWindow(weekEv, shortEv) {
  if (weekEv && !shortEv) return { ev: weekEv, isShort: false };
  if (!weekEv && shortEv) return { ev: shortEv, isShort: true };
  if (!weekEv && !shortEv) return null;
  // Prefer short window only if it's genuinely more urgent (hot/out or significantly fuller)
  if (shortEv.level === "out" || shortEv.level === "hot") {
    if (shortEv.danger >= weekEv.danger) return { ev: shortEv, isShort: true };
  }
  if (shortEv.pct >= 80 && shortEv.pct > weekEv.pct + 15) return { ev: shortEv, isShort: true };
  return { ev: weekEv, isShort: false };
}

/**
 * Builds the sidebar glance rows from collector limits.
 * Antigravity's 3P (Claude & GPT) pool is shown in the sidebar only when used > 0%.
 */
export function buildSidebarRows(limits, now) {
  if (!limits || typeof limits !== "object") return [];
  const rows = [];
  const STALE_MS = 6 * HOUR_MS;

  // 1. Claude
  if (limits.claude) {
    const c = limits.claude;
    const w = c.week ? evaluateLimit(c.week.pct, c.week.resets, WEEK_MS, now) : null;
    const f = c.fiveHour ? evaluateLimit(c.fiveHour.pct, c.fiveHour.resets, FIVE_HOUR_MS, now) : null;
    const picked = pickUrgentWindow(w, f);
    if (picked) {
      const stale = Number.isFinite(c.at) && now - c.at > STALE_MS;
      rows.push({
        id: "claude",
        agent: "claude",
        label: "Claude",
        windowTag: picked.isShort ? "5h" : "7d",
        stale,
        ...picked.ev,
        tooltip: `Claude ${picked.isShort ? "5h" : "week"} · ${Math.round(picked.ev.pct)}% · ${picked.ev.words}`,
      });
    }
  }

  // 2. Codex
  if (limits.codex) {
    const x = limits.codex;
    const w = x.week ? evaluateLimit(x.week.pct, x.week.resets, WEEK_MS, now) : null;
    const s = x.short ? evaluateLimit(x.short.pct, x.short.resets, x.short.windowMs || FIVE_HOUR_MS, now) : null;
    const picked = pickUrgentWindow(w, s);
    if (picked) {
      rows.push({
        id: "codex",
        agent: "codex",
        label: "ChatGPT",
        windowTag: picked.isShort ? fmtDuration(x.short.windowMs || FIVE_HOUR_MS) : "7d",
        stale: false,
        ...picked.ev,
        tooltip: `ChatGPT ${picked.isShort ? "short" : "week"} · ${Math.round(picked.ev.pct)}% · ${picked.ev.words}`,
      });
    }
  }

  // 3. Antigravity — Gemini Models (always shown when available)
  const agy = limits.antigravity;
  if (agy?.gemini) {
    const g = agy.gemini;
    const w = g.week ? evaluateLimit(g.week.pct, g.week.resets, WEEK_MS, now) : null;
    const f = g.fiveHour ? evaluateLimit(g.fiveHour.pct, g.fiveHour.resets, FIVE_HOUR_MS, now) : null;
    const picked = pickUrgentWindow(w, f);
    if (picked) {
      const stale = Boolean(agy.staleError) || (Number.isFinite(agy.at) && now - agy.at > STALE_MS);
      rows.push({
        id: "agy-gemini",
        agent: "antigravity",
        label: "AGY",
        windowTag: picked.isShort ? "5h" : "7d",
        stale,
        ...picked.ev,
        tooltip: `Antigravity Gemini ${picked.isShort ? "5h" : "week"} · ${Math.round(picked.ev.pct)}% · ${picked.ev.words}`,
      });
    }
  }

  // 4. Antigravity — 3P (Claude & GPT) pool: only in sidebar when used > 0%
  if (agy?.thirdParty) {
    const tp = agy.thirdParty;
    const wPct = tp.week?.pct ?? 0;
    const fPct = tp.fiveHour?.pct ?? 0;
    if (wPct > 0 || fPct > 0) {
      const w = tp.week ? evaluateLimit(tp.week.pct, tp.week.resets, WEEK_MS, now) : null;
      const f = tp.fiveHour ? evaluateLimit(tp.fiveHour.pct, tp.fiveHour.resets, FIVE_HOUR_MS, now) : null;
      const picked = pickUrgentWindow(w, f);
      if (picked) {
        rows.push({
          id: "agy-3p",
          agent: "antigravity",
          label: "AGY 3P",
          windowTag: picked.isShort ? "5h" : "7d",
          stale: Boolean(agy.staleError),
          ...picked.ev,
          tooltip: `Antigravity Claude/GPT ${picked.isShort ? "5h" : "week"} · ${Math.round(picked.ev.pct)}% · ${picked.ev.words}`,
        });
      }
    }
  }

  return rows;
}

/** Short reset label for the sidebar: countdown under 24h, else weekday + clock; "reset" once the
 * reset time has passed (the reading predates the new window); "—" when unknown. */
export function fmtResetShort(resets, now) {
  if (!Number.isFinite(resets)) return "—";
  if (resets <= now) return "reset";
  const left = resets - now;
  if (left < DAY_MS) return fmtDuration(left);
  return `${WEEKDAYS_SHORT[new Date(resets).getDay()]} ${fmtClock(resets)}`;
}

/** Tooltip for one sidebar window: "Claude 7d · 25% used · even pace 18% · ~38% at reset · resets 21:00". */
export function windowTooltip(label, tag, ev, now) {
  if (!ev) return `${label} ${tag} · no data`;
  if (ev.expired) return `${label} ${tag} · window reset · ${Math.round(ev.pct)}% was the last reading, awaiting the new window`;
  const parts = [`${label} ${tag}`, `${Math.round(ev.pct)}% used`];
  if (ev.evenPct !== null) parts.push(`even pace ${Math.round(ev.evenPct)}%`);
  if (ev.projected !== null && ev.pct < 100) parts.push(`~${Math.round(ev.projected)}% at reset`);
  if (ev.resets) {
    const day = ev.resets - now < DAY_MS ? "" : `${WEEKDAYS_SHORT[new Date(ev.resets).getDay()]} `;
    parts.push(`resets ${day}${fmtClock(ev.resets)}`);
  }
  return parts.join(" · ");
}

/**
 * Builds the expanded sidebar pools: one per agent quota pool, with both the short (5h) and
 * weekly windows evaluated (or null). Same order, ids, 3P visibility and stale rules as
 * buildSidebarRows.
 */
export function buildSidebarPools(limits, now) {
  if (!limits || typeof limits !== "object") return [];
  const STALE_MS = 6 * HOUR_MS;
  const ev = (w, ms) => (w ? evaluateLimit(w.pct, w.resets, ms, now) : null);
  const old = (at) => Number.isFinite(at) && now - at > STALE_MS;
  const pools = [];
  const push = (id, agent, label, short, week, stale) => {
    if (!short && !week) return;
    pools.push({ id, agent, label, short, week, stale });
  };

  if (limits.claude) {
    const c = limits.claude;
    push("claude", "claude", "Claude", ev(c.fiveHour, FIVE_HOUR_MS), ev(c.week, WEEK_MS), old(c.at));
  }
  if (limits.codex) {
    const x = limits.codex;
    push("codex", "codex", "ChatGPT", ev(x.short, x.short?.windowMs || FIVE_HOUR_MS), ev(x.week, WEEK_MS), false);
  }
  const agy = limits.antigravity;
  if (agy?.gemini) {
    const g = agy.gemini;
    push("agy-gemini", "antigravity", "AGY", ev(g.fiveHour, FIVE_HOUR_MS), ev(g.week, WEEK_MS), Boolean(agy.staleError) || old(agy.at));
  }
  if (agy?.thirdParty) {
    const tp = agy.thirdParty;
    if ((tp.week?.pct ?? 0) > 0 || (tp.fiveHour?.pct ?? 0) > 0) {
      push("agy-3p", "antigravity", "AGY 3P", ev(tp.fiveHour, FIVE_HOUR_MS), ev(tp.week, WEEK_MS), Boolean(agy.staleError));
    }
  }
  return pools;
}

/**
 * Builds the full list of limit rulers for the dialog view.
 * Always includes Antigravity Gemini; includes Antigravity 3P in dialog when present
 * (marked subdued if 0% used).
 */
export function buildDialogRulers(limits, now) {
  if (!limits || typeof limits !== "object") return [];
  const rulers = [];
  const push = (id, agent, title, sub, ev, extra = {}) => {
    if (!ev) return;
    rulers.push({ id, agent, title, sub, ...ev, ...extra });
  };

  if (limits.claude) {
    const c = limits.claude;
    if (c.week) push("claude-week", "claude", "Claude", "Weekly", evaluateLimit(c.week.pct, c.week.resets, WEEK_MS, now));
    if (c.fiveHour) push("claude-5h", "claude", "Claude", "5-hour", evaluateLimit(c.fiveHour.pct, c.fiveHour.resets, FIVE_HOUR_MS, now));
  }
  if (limits.codex) {
    const x = limits.codex;
    if (x.week) push("codex-week", "codex", "ChatGPT", x.plan ? `Weekly · ${x.plan}` : "Weekly", evaluateLimit(x.week.pct, x.week.resets, WEEK_MS, now));
    if (x.short) {
      const label = x.short.windowMinutes === 300 ? "5-hour" : fmtDuration(x.short.windowMs || FIVE_HOUR_MS);
      push("codex-short", "codex", "ChatGPT", label, evaluateLimit(x.short.pct, x.short.resets, x.short.windowMs || FIVE_HOUR_MS, now));
    }
  }
  if (limits.antigravity?.gemini) {
    const g = limits.antigravity.gemini;
    if (g.week) push("agy-gem-week", "antigravity", "Antigravity", "Gemini Weekly", evaluateLimit(g.week.pct, g.week.resets, WEEK_MS, now));
    if (g.fiveHour) push("agy-gem-5h", "antigravity", "Antigravity", "Gemini 5-hour", evaluateLimit(g.fiveHour.pct, g.fiveHour.resets, FIVE_HOUR_MS, now));
  }
  if (limits.antigravity?.thirdParty) {
    const tp = limits.antigravity.thirdParty;
    const anyUsed = (tp.week?.pct ?? 0) > 0 || (tp.fiveHour?.pct ?? 0) > 0;
    if (tp.week) {
      push("agy-3p-week", "antigravity", "Antigravity 3P", "Claude/GPT Weekly", evaluateLimit(tp.week.pct, tp.week.resets, WEEK_MS, now), { subdued: !anyUsed });
    }
    if (anyUsed && tp.fiveHour) {
      push("agy-3p-5h", "antigravity", "Antigravity 3P", "Claude/GPT 5-hour", evaluateLimit(tp.fiveHour.pct, tp.fiveHour.resets, FIVE_HOUR_MS, now));
    }
  }

  return rulers;
}

// Glance ordering: pools with the most room under their even pace come first.
const CANONICAL_ORDER = ["claude", "codex", "agy-gemini", "agy-3p"];
export const GLANCE_ORDER_MARGIN = 3;

/**
 * Pace headroom of one glance pool: the tighter of its windows' `evenPct − pct` (positive = under
 * pace). A window whose reset has passed counts as fresh (0); one without a reset time has no pace
 * reference and is skipped. Tier: 0 known, 1 unknown, 2 out (a live window at 100%); +3 when stale.
 */
export function poolHeadroom(pool) {
  let headroom = null;
  let out = false;
  for (const ev of [pool?.short, pool?.week]) {
    if (!ev) continue;
    let h;
    if (ev.expired) h = 0;
    else if (ev.pct >= 100) { out = true; continue; }
    else if (ev.evenPct === null || ev.evenPct === undefined) continue;
    else h = ev.evenPct - ev.pct;
    headroom = headroom === null ? h : Math.min(headroom, h);
  }
  const base = out ? 2 : headroom === null ? 1 : 0;
  return { tier: base + (pool?.stale ? 3 : 0), headroom: out ? null : headroom };
}

const canonIndex = (id) => {
  const i = CANONICAL_ORDER.indexOf(id);
  return i < 0 ? CANONICAL_ORDER.length : i;
};

/**
 * Orders glance pools by tier, then headroom (highest first). With a previous order (ids), a pool
 * only overtakes its upper neighbour on a better tier or a headroom lead greater than `margin`, so
 * near-ties keep their place instead of flapping between polls. Without one, it sorts strictly.
 */
export function orderGlancePools(pools, prevIds = null, margin = GLANCE_ORDER_MARGIN) {
  if (!Array.isArray(pools) || !pools.length) return [];
  const items = pools.map((pool) => ({ pool, ...poolHeadroom(pool) }));
  // Unknown/out pools carry null headroom; within one tier they compare equal (no NaN maths).
  const hrDiff = (a, b) => (a.headroom ?? 0) - (b.headroom ?? 0);
  const byCanon = (a, b) => canonIndex(a.pool.id) - canonIndex(b.pool.id);

  const seeded = [];
  for (const id of Array.isArray(prevIds) ? prevIds : []) {
    const it = items.find((x) => x.pool.id === id);
    if (it && !seeded.includes(it)) seeded.push(it);
  }
  // Nothing to stay stable against: sort strictly.
  if (!seeded.length) {
    return items
      .sort((a, b) => a.tier - b.tier || hrDiff(b, a) || byCanon(a, b))
      .map((it) => it.pool);
  }
  seeded.push(...items.filter((it) => !seeded.includes(it)).sort(byCanon));

  const beats = (a, b) => a.tier < b.tier || (a.tier === b.tier && hrDiff(a, b) > margin);
  for (let i = 1; i < seeded.length; i++) {
    for (let j = i; j > 0 && beats(seeded[j], seeded[j - 1]); j--) {
      [seeded[j - 1], seeded[j]] = [seeded[j], seeded[j - 1]];
    }
  }
  return seeded.map((it) => it.pool);
}

/** Canonical position of a pool id (Claude, Codex, AGY, AGY 3P; unknown ids last). */
export function glanceCanonIndex(id) {
  return canonIndex(id);
}

/** Orders rail rows to match an ordered list of pool ids (rows share ids with pools). */
export function orderGlanceRows(rows, orderedIds) {
  if (!Array.isArray(rows)) return [];
  const ids = orderedIds ?? [];
  const rank = (id) => {
    const i = ids.indexOf(id);
    return i < 0 ? ids.length : i;
  };
  return rows
    .map((row, i) => ({ row, i }))
    .sort((a, b) => rank(a.row.id) - rank(b.row.id) || a.i - b.i)
    .map((x) => x.row);
}
