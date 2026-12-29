// reduce.js: normalizes collector output into rows and projects, and builds the activity heatmap,
// for Claude, Codex, Antigravity, and OpenCode.

export const AGENTS = ["claude", "codex", "antigravity", "opencode"];

// Colors are listed in AGENTS order in the Usage chart, where neighbours were checked for color
// vision deficiencies.
export const AGENT_META = {
  claude: { label: "Claude", color: "#e07c48", icon: "mods/agent-usage-gui/claude.svg" },
  codex: { label: "ChatGPT", color: "#22a99a", icon: "mods/agent-usage-gui/codex.svg" },
  opencode: { label: "OpenCode", color: "#e24d8b", icon: "mods/agent-usage-gui/opencode.svg" },
  antigravity: { label: "Antigravity", color: "#5b8def", icon: "mods/agent-usage-gui/agy.svg" },
};

export const RANGES = [
  { id: "day", label: "24h", title: "Last 24 hours", key: "1" },
  { id: "week", label: "7d", title: "Last 7 days", key: "2" },
  { id: "month", label: "30d", title: "Last 30 days", key: "3" },
  { id: "all", label: "All", title: "All time", key: "4" },
];

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const HEATMAP_WEEKS = 26;

const SCRATCH_PREFIXES = ["/tmp/", "/private/tmp/", "/private/var/", "/var/folders/"];
const SCRATCH_KEY = "__other__";

function dayMs(d) {
  const [y, m, dd] = d.split("-").map(Number);
  return new Date(y, m - 1, dd).getTime();
}

export function shiftDay(ms, delta) {
  const t = new Date(ms);
  return new Date(t.getFullYear(), t.getMonth(), t.getDate() + delta).getTime();
}

export function mondayOf(ms) {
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
  // T3 scratch directories are generated from the prompt, date and thread ID.
  if (/\/\.t3\/scratch(?:\/|$)/.test(p)) return true;
  // /Users/<name> or /home/<name>
  return p.split("/").filter(Boolean).length <= 2;
}

export function projectOptions(projects) {
  const options = Object.values(projects)
    .filter((p) => p.key !== SCRATCH_KEY)
    .map((p) => ({ id: p.key, label: p.sub ? `${p.name} (${p.sub})` : p.name }))
    .sort((a, b) => a.label.localeCompare(b.label));
  options.unshift({ id: null, label: "All projects" });
  if (projects[SCRATCH_KEY]) options.push({ id: SCRATCH_KEY, label: projects[SCRATCH_KEY].name });
  return options;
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
        projects.set(SCRATCH_KEY, { key: SCRATCH_KEY, name: "Other folders", sub: "" });
      }
      return SCRATCH_KEY;
    }
    const clean = rawPath.replace(/\/+$/, "");
    if (!projects.has(clean)) {
      projects.set(clean, { key: clean, name: baseName(clean), sub: "", parent: parentName(clean) });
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
    const T = (r.in || 0) + (r.out || 0) + (r.cw || 0) + (r.cr || 0);
    const cost = typeof r.cost === "number" ? r.cost : 0;
    rows.push({
      day: dm,
      t,
      agent,
      client: r.client === "t3" ? "t3" : agent,
      p,
      model: r.model || "unknown",
      n: r.n || 0,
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

  return {
    now,
    firstDay,
    rows,
    projects: Object.fromEntries(projects),
    limits: doc?.limits ?? {},
  };
}

/**
 * Builds a 26-week (half-year) activity heatmap grid across all agents and projects.
 */
export function buildHeatmap(data) {
  const today = shiftDay(data.now, 0);
  const first = shiftDay(mondayOf(today), -7 * (HEATMAP_WEEKS - 1));
  const byDay = new Map();

  for (const r of data.rows) {
    if (r.day < first || r.day > today) continue;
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
