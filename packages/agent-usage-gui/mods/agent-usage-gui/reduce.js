// reduce.js: pure aggregation of collector output into ranges, charts, projects, models,
// sessions, and heatmap data for Claude, Codex, Antigravity, and OpenCode.

import { DAY_MS, HOUR_MS } from "./pace.js";

export const AGENTS = ["claude", "codex", "antigravity", "opencode"];

export const AGENT_META = {
  claude: { id: "claude", label: "Claude", short: "Claude", color: "#e3814f", icon: "mods/agent-usage-gui/claude.svg" },
  codex: { id: "codex", label: "ChatGPT", short: "ChatGPT", color: "#22a99a", icon: "mods/agent-usage-gui/codex.svg" },
  opencode: { id: "opencode", label: "OpenCode", short: "OpenCode", color: "#b895ff", icon: "mods/agent-usage-gui/opencode.svg" },
  antigravity: { id: "antigravity", label: "Antigravity", short: "AGY", color: "#5b8def", icon: "mods/agent-usage-gui/agy.svg" },
};

export const RANGES = [
  { id: "day", label: "24h", title: "Last 24 hours", key: "1" },
  { id: "week", label: "7d", title: "Last 7 days", key: "2" },
  { id: "month", label: "30d", title: "Last 30 days", key: "3" },
  { id: "all", label: "All", title: "All time", key: "4" },
];

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const HEATMAP_WEEKS = 26;

const SCRATCH_PREFIXES = ["/tmp/", "/private/tmp/", "/private/var/", "/var/folders/"];
const SCRATCH_KEY = "__other__";

function dayMs(d) {
  const [y, m, dd] = d.split("-").map(Number);
  return new Date(y, m - 1, dd).getTime();
}

function shiftDay(ms, delta) {
  const t = new Date(ms);
  return new Date(t.getFullYear(), t.getMonth(), t.getDate() + delta).getTime();
}

function mondayOf(ms) {
  const t = new Date(ms);
  return new Date(t.getFullYear(), t.getMonth(), t.getDate() - ((t.getDay() + 6) % 7)).getTime();
}

function baseName(p) {
  const s = String(p || "").replace(/\/+$/, "");
  const i = s.lastIndexOf("/");
  return i >= 0 ? s.slice(i + 1) || "/" : s || "/";
}

function parentName(p) {
  const s = String(p || "").replace(/\/+$/, "");
  const i = s.lastIndexOf("/");
  return i > 0 ? baseName(s.slice(0, i)) : "";
}

function isScratchOrHome(p) {
  if (!p || p === "/") return true;
  if (SCRATCH_PREFIXES.some((s) => p.startsWith(s) || p === s.slice(0, -1))) return true;
  // /Users/<name> or /home/<name>
  return p.split("/").filter(Boolean).length <= 2;
}

function cap(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

export function formatModelName(id) {
  if (!id || id === "unknown") return "Unknown";
  // claude-opus-5-5 -> Opus 5.5
  let m = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/.exec(id);
  if (m) return `${cap(m[1])} ${m[2]}${m[3] !== undefined ? "." + m[3] : ""}`;
  m = /^claude-(\d+)(?:-(\d{1,2}))?-([a-z]+)(?:-\d{8})?$/.exec(id);
  if (m) return `${cap(m[3])} ${m[1]}${m[2] !== undefined ? "." + m[2] : ""}`;
  // gpt-5.4-mini -> GPT-5.4 Mini
  m = /^gpt-([\d.]+)(?:-(.*))?$/.exec(id);
  if (m) return `GPT-${m[1]}${m[2] ? " " + m[2].split("-").map(cap).join(" ") : ""}`;
  // gemini-4-neon-high -> Gemini 4 Neon (High)
  m = /^gemini-([\d.]+)-([a-z]+)(?:-(none|low|medium|high|xhigh|max))?$/i.exec(id);
  if (m) {
    const eff = m[3] ? ` (${cap(m[3].toLowerCase())})` : "";
    return `Gemini ${m[1]} ${cap(m[2].toLowerCase())}${eff}`;
  }
  return id.split("-").map(cap).join(" ");
}

/**
 * Normalizes raw collector JSON into indexed rows & project metadata.
 */
export function prepareDoc(doc) {
  const now = doc?.at ?? Date.now();
  const projects = new Map();
  const projectKey = (rawPath) => {
    if (isScratchOrHome(rawPath)) {
      if (!projects.has(SCRATCH_KEY)) {
        projects.set(SCRATCH_KEY, { key: SCRATCH_KEY, name: "Other folders", sub: "", path: null });
      }
      return SCRATCH_KEY;
    }
    const clean = rawPath.replace(/\/+$/, "");
    if (!projects.has(clean)) {
      projects.set(clean, { key: clean, name: baseName(clean), sub: "", path: clean, parent: parentName(clean) });
    }
    return clean;
  };

  let firstDay = null;
  const rows = [];
  for (const r of Array.isArray(doc?.rows) ? doc.rows : []) {
    if (!r?.d) continue;
    const dm = dayMs(r.d);
    if (firstDay === null || dm < firstDay) firstDay = dm;
    let t = null;
    if (typeof r.h === "number") {
      const [y, m, dd] = r.d.split("-").map(Number);
      t = Number.isFinite(r.t) ? r.t : new Date(y, m - 1, dd, r.h).getTime();
    }
    const p = projectKey(r.project);
    const agent = AGENTS.includes(r.agent) ? r.agent : "claude";
    const tok = [r.in || 0, r.out || 0, r.cw || 0, r.cr || 0];
    const T = tok[0] + tok[1] + tok[2] + tok[3];
    const cost = typeof r.cost === "number" ? r.cost : 0;
    rows.push({
      day: dm,
      t,
      agent,
      p,
      model: r.model || "unknown",
      sub: Boolean(r.sub),
      n: r.n || 0,
      tok,
      T,
      cost,
      est: Boolean(r.est),
      priced: typeof r.cost === "number",
    });
  }

  // Disambiguate projects with identical folder basenames using their parent folder
  const byName = new Map();
  for (const pr of projects.values()) {
    if (pr.key === SCRATCH_KEY) continue;
    const list = byName.get(pr.name) ?? [];
    list.push(pr);
    byName.set(pr.name, list);
  }
  for (const list of byName.values()) {
    if (list.length > 1) {
      for (const pr of list) pr.sub = pr.parent || "";
    }
  }

  const sessions = (Array.isArray(doc?.sessions) ? doc.sessions : []).map((s) => ({
    ...s,
    p: projectKey(s.project),
  }));

  return {
    now,
    firstDay,
    rows,
    sessions,
    projects: Object.fromEntries(projects),
    limits: doc?.limits ?? {},
    took: doc?.took ?? null,
  };
}

/**
 * Aggregates data for a chosen range, optional agent filter, and optional project filter.
 */
export function buildRangeView(data, rangeId = "week", { agent = null, project = null } = {}) {
  const now = data.now;
  const today = shiftDay(now, 0);

  let from;
  let hourly = false;
  if (rangeId === "day") {
    hourly = true;
    from = now - DAY_MS;
  } else if (rangeId === "week") {
    from = shiftDay(today, -6);
  } else if (rangeId === "month") {
    from = shiftDay(today, -29);
  } else {
    from = data.firstDay ?? today;
  }

  const inRange = hourly
    ? (r) => r.t !== null && r.t + HOUR_MS > from && r.t <= now
    : (r) => r.day >= from && r.day <= today;

  const rangeRows = data.rows.filter(inRange);

  // Per-agent totals for the whole range (filtered by project if active, so agent pills stay clickable)
  const agentBase = project ? rangeRows.filter((r) => r.p === project) : rangeRows;
  const byAgent = {};
  for (const a of AGENTS) byAgent[a] = { agent: a, T: 0, cost: 0, est: false, n: 0 };
  let agentGrandT = 0;
  for (const r of agentBase) {
    const g = byAgent[r.agent];
    g.T += r.T;
    g.cost += r.cost;
    if (r.est) g.est = true;
    g.n += r.n;
    agentGrandT += r.T;
  }
  const agentsSummary = AGENTS.map((a) => ({
    ...byAgent[a],
    share: agentGrandT > 0 ? byAgent[a].T / agentGrandT : 0,
  }));

  // Rows filtered by both agent and project
  const activeRows = rangeRows.filter((r) => (!agent || r.agent === agent) && (!project || r.p === project));

  let T = 0;
  let cost = 0;
  let estCost = 0;
  let n = 0;
  let subT = 0;
  const tok = [0, 0, 0, 0];
  for (const r of activeRows) {
    T += r.T;
    cost += r.cost;
    if (r.est) estCost += r.cost;
    n += r.n;
    if (r.sub) subT += r.T;
    for (let i = 0; i < 4; i++) tok[i] += r.tok[i];
  }

  // Time-series bars stacked in AGENTS order
  let bars = [];
  let unit = "day";
  let slotFn;
  if (hourly) {
    unit = "hour";
    const h0 = new Date(Math.floor(now / HOUR_MS) * HOUR_MS - 23 * HOUR_MS);
    h0.setMinutes(0, 0, 0);
    const first = h0.getTime();
    for (let i = 0; i < 24; i++) {
      bars.push({ at: first + i * HOUR_MS, byAgent: AGENTS.map(() => 0), total: 0, cost: 0, n: 0 });
    }
    slotFn = (r) => {
      const i = Math.floor((r.t - first) / HOUR_MS);
      return i >= 0 && i < 24 ? i : -1;
    };
  } else {
    const span = Math.round((today - from) / DAY_MS) + 1;
    const weekly = rangeId === "all" && span > 65;
    unit = weekly ? "week" : "day";
    const slotOf = new Map();
    let cur = weekly ? mondayOf(from) : from;
    while (cur <= today) {
      slotOf.set(cur, bars.length);
      bars.push({ at: cur, byAgent: AGENTS.map(() => 0), total: 0, cost: 0, n: 0 });
      cur = shiftDay(cur, weekly ? 7 : 1);
    }
    slotFn = (r) => slotOf.get(weekly ? mondayOf(r.day) : r.day) ?? -1;
  }

  for (const r of activeRows) {
    const idx = slotFn(r);
    if (idx < 0) continue;
    const b = bars[idx];
    const ai = AGENTS.indexOf(r.agent);
    if (ai >= 0) b.byAgent[ai] += r.T;
    b.total += r.T;
    b.cost += r.cost;
    b.n += r.n;
  }
  const maxBar = bars.reduce((m, b) => Math.max(m, b.total), 0);

  // Projects breakdown (respects agent filter, ignores project filter so user can switch projects)
  const projRows = agent ? rangeRows.filter((r) => r.agent === agent) : rangeRows;
  const projMap = new Map();
  let projGrandT = 0;
  for (const r of projRows) {
    let p = projMap.get(r.p);
    if (!p) {
      const meta = data.projects[r.p] || { key: r.p, name: baseName(r.p), sub: "", path: null };
      p = { ...meta, T: 0, cost: 0, est: false, n: 0, byAgent: AGENTS.map(() => 0) };
      projMap.set(r.p, p);
    }
    p.T += r.T;
    p.cost += r.cost;
    if (r.est) p.est = true;
    p.n += r.n;
    const ai = AGENTS.indexOf(r.agent);
    if (ai >= 0) p.byAgent[ai] += r.T;
    projGrandT += r.T;
  }
  const projects = [...projMap.values()]
    .sort((a, b) => b.T - a.T || b.n - a.n)
    .map((p) => ({ ...p, share: projGrandT > 0 ? p.T / projGrandT : 0 }));

  // Models breakdown grouped by agent
  const modelGroups = {};
  for (const a of AGENTS) modelGroups[a] = { agent: a, T: 0, cost: 0, est: false, map: new Map() };
  for (const r of activeRows) {
    const g = modelGroups[r.agent];
    g.T += r.T;
    g.cost += r.cost;
    if (r.est) g.est = true;
    let m = g.map.get(r.model);
    if (!m) {
      m = { id: r.model, name: formatModelName(r.model), agent: r.agent, T: 0, cost: 0, est: false, n: 0 };
      g.map.set(r.model, m);
    }
    m.T += r.T;
    m.cost += r.cost;
    if (r.est) m.est = true;
    m.n += r.n;
  }
  const modelsByAgent = AGENTS.map((a) => {
    const g = modelGroups[a];
    const list = [...g.map.values()]
      .filter((m) => m.T > 0)
      .sort((x, y) => y.T - x.T)
      .map((m) => ({ ...m, share: T > 0 ? m.T / T : 0 }));
    return { agent: a, T: g.T, cost: g.cost, est: g.est, models: list };
  }).filter((g) => g.models.length > 0);

  // Biggest sessions in range
  const sessFrom = hourly ? from : from;
  const sessions = data.sessions
    .filter((s) => s.last >= sessFrom && s.last <= now + HOUR_MS && (!agent || s.agent === agent) && (!project || s.p === project))
    .sort((a, b) => b.tok - a.tok)
    .slice(0, 8)
    .map((s) => ({
      ...s,
      projectName: data.projects[s.p]?.name ?? baseName(s.project),
      modelName: formatModelName(s.model),
    }));

  return {
    rangeId,
    unit,
    T,
    tok,
    cost,
    est: estCost >= 0.05 * cost && cost > 0,
    n,
    subShare: T > 0 ? subT / T : 0,
    agentsSummary,
    bars,
    maxBar,
    projects,
    modelsByAgent,
    sessions,
    empty: activeRows.length === 0,
  };
}

/**
 * Builds a 26-week (half-year) activity heatmap grid across all (or filtered) agents.
 */
export function buildHeatmap(data, { agent = null, project = null } = {}) {
  const today = shiftDay(data.now, 0);
  const first = shiftDay(mondayOf(today), -7 * (HEATMAP_WEEKS - 1));
  const byDay = new Map();

  for (const r of data.rows) {
    if (r.day < first || r.day > today) continue;
    if (agent && r.agent !== agent) continue;
    if (project && r.p !== project) continue;
    const d = byDay.get(r.day) ?? { T: 0, cost: 0, n: 0 };
    d.T += r.T;
    d.cost += r.cost;
    d.n += r.n;
    byDay.set(r.day, d);
  }

  const nonZero = [...byDay.values()].map((d) => d.T).filter((x) => x > 0).sort((a, b) => a - b);
  const levelOf = (v) => {
    if (v <= 0 || !nonZero.length) return 0;
    let lo = 0;
    let hi = nonZero.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (nonZero[mid] <= v) lo = mid + 1;
      else hi = mid;
    }
    return nonZero.length < 2 ? 4 : 1 + Math.floor(((lo - 1) / (nonZero.length - 1)) * 3.999);
  };

  const columns = [];
  const months = [];
  let lastMonth = -1;
  let activeDays = 0;
  let streak = 0;
  let curRun = 0;
  let busiest = null;

  for (let c = 0; c < HEATMAP_WEEKS; c++) {
    const colStart = shiftDay(first, c * 7);
    const m = new Date(colStart).getMonth();
    if (m !== lastMonth) {
      months.push({ col: c, label: MONTHS[m] });
      lastMonth = m;
    }
    const cells = [];
    for (let r = 0; r < 7; r++) {
      const d = shiftDay(first, c * 7 + r);
      if (d > today) {
        cells.push({ day: d, future: true, level: -1, T: 0, cost: 0, n: 0 });
        continue;
      }
      const x = byDay.get(d);
      if (x && x.T > 0) {
        activeDays++;
        curRun++;
        if (curRun > streak) streak = curRun;
        if (!busiest || x.T > busiest.T) busiest = { day: d, T: x.T };
        cells.push({ day: d, future: false, level: levelOf(x.T), T: x.T, cost: x.cost, n: x.n });
      } else {
        curRun = 0;
        cells.push({ day: d, future: false, level: 0, T: 0, cost: 0, n: 0 });
      }
    }
    columns.push(cells);
  }

  return {
    weeks: HEATMAP_WEEKS,
    columns,
    months,
    activeDays,
    streak,
    busiest,
  };
}
