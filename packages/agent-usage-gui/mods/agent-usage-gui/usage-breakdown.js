// usage-breakdown.js: turns prepared usage rows into the Usage section's stacked bars, matching
// breakdown rows, and rolling average. Pure: no Herdr or gpui imports.

import { DAY_MS, HOUR_MS } from "./pace.js";
import { AGENTS, AGENT_META, formatModelName, mondayOf, shiftDay } from "./reduce.js";

export const BREAKDOWNS = [
  { id: "model", label: "Model" },
  { id: "project", label: "Project" },
  { id: "agent", label: "Agent" },
];

const OTHER = "other";
const OVERFLOW = "__overflow__"; // the row that folds what does not fit; never a real model or project
const OTHER_COLOR = "#7d828c";

// Listed in stacking order. Neighbouring colors were checked for color vision deficiencies.
const COMPANIES = [
  { key: "anthropic", label: "Anthropic", color: "#e07c48", match: /claude/i, agent: "claude" },
  { key: "openai", label: "OpenAI", color: "#22a99a", match: /gpt|codex|(^|\/)o\d/i, agent: "codex" },
  { key: "google", label: "Google", color: "#5b8def", match: /gemini|gemma/i, agent: "antigravity" },
];
const PROJECT_COLORS = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];

const MAX_PROJECTS = 5;
const SHADES = [1, 0.68, 0.45, 0.28];

export function companyOf(model, agent) {
  return (COMPANIES.find((c) => c.match.test(model)) ?? COMPANIES.find((c) => c.agent === agent))?.key ?? OTHER;
}

/** Time slots for a range. `indexOf` is negative for rows before the range, which warm up the average. */
function timeline(data, rangeId) {
  const today = shiftDay(data.now, 0);
  if (rangeId === "day") {
    // Subtracting keeps the right hour when a clock change repeats it; setMinutes would pick the first.
    const d = new Date(data.now);
    const last = data.now - d.getMinutes() * 60_000 - d.getSeconds() * 1000 - d.getMilliseconds();
    const first = last - 23 * HOUR_MS;
    return {
      unit: "hour", window: 3, averageLabel: "3-hour average",
      starts: Array.from({ length: 24 }, (_, i) => first + i * HOUR_MS),
      indexOf: (r) => (r.t === null ? null : Math.floor((r.t - first) / HOUR_MS)),
      dataStart: Math.floor(((data.firstDay ?? today) - first) / HOUR_MS),
    };
  }
  const from = rangeId === "week" ? shiftDay(today, -6)
    : rangeId === "month" ? shiftDay(today, -29)
    : data.firstDay ?? today;
  const weekly = rangeId === "all" && Math.round((today - from) / DAY_MS) > 65;
  const step = weekly ? 7 : 1;
  const first = weekly ? mondayOf(from) : from;
  // Rounding absorbs the hour gained or lost at a daylight saving change.
  const index = (day) => Math.round(((weekly ? mondayOf(day) : day) - first) / (step * DAY_MS));
  return {
    unit: weekly ? "week" : "day",
    window: weekly ? 4 : 7,
    averageLabel: weekly ? "4-week average" : "7-day average",
    starts: Array.from({ length: index(today) + 1 }, (_, i) => shiftDay(first, i * step)),
    indexOf: (r) => index(r.day),
    dataStart: index(data.firstDay ?? today),
  };
}

/** Trailing average per slot, null before the first recorded usage. Those slots don't count as zero either. */
function rollingAverage(totals, { starts, window, dataStart }) {
  return starts.map((_, i) => {
    if (i < dataStart) return null;
    const from = Math.max(i - window + 1, dataStart);
    let sum = 0;
    for (let j = from; j <= i; j++) sum += totals.get(j) ?? 0;
    return sum / (i - from + 1);
  });
}

function rankBy(rows, keyOf) {
  const totals = new Map();
  for (const r of rows) totals.set(keyOf(r), (totals.get(keyOf(r)) ?? 0) + r.T);
  return [...totals].filter(([, T]) => T > 0).sort((a, b) => b[1] - a[1]).map(([key]) => key);
}

// Costs stay null until a row with a known price is added.
const blank = (n) => ({ T: 0, cost: null, est: false, values: Array(n).fill(0), costs: Array(n).fill(null), ests: Array(n).fill(false) });

function add(item, r, i) {
  item.T += r.T;
  if (r.priced) {
    item.cost += r.cost;
    item.costs[i] += r.cost;
  }
  item.est ||= r.est;
  item.ests[i] ||= r.est;
  item.values[i] += r.T;
}

function collectBy(entries, keyOf, describe, n) {
  const items = new Map();
  for (const [r, i] of entries) {
    const key = keyOf(r);
    if (!items.has(key)) items.set(key, { key, ...describe(key), ...blank(n) });
    add(items.get(key), r, i);
  }
  return [...items.values()].filter((item) => item.T > 0);
}

function byModel(data, entries, n) {
  const groups = collectBy(entries, (r) => companyOf(r.model, r.agent), (key) => {
    const c = COMPANIES.find((x) => x.key === key);
    return { label: c?.label ?? "Other", color: c?.color ?? OTHER_COLOR };
  }, n);
  for (const g of groups) {
    const mine = (r) => companyOf(r.model, r.agent) === g.key;
    // Shades follow all-time rank, so changing the range doesn't recolor a model.
    const ranked = rankBy(data.rows.filter(mine), (r) => r.model);
    const own = ranked.length > SHADES.length ? ranked.slice(0, SHADES.length - 1) : ranked;
    g.children = collectBy(entries.filter(([r]) => mine(r)), (r) => (own.includes(r.model) ? r.model : OVERFLOW), (key) => ({
      label: key === OVERFLOW ? "Other models" : formatModelName(key),
      color: g.color,
      shade: SHADES[key === OVERFLOW ? SHADES.length - 1 : own.indexOf(key)],
    }), n).sort((a, b) => b.shade - a.shade).map((m) => ({ ...m, key: `${g.key}/${m.key}`, parent: g.key }));
  }
  const order = [...COMPANIES.map((c) => c.key), OTHER];
  return groups.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
}

function byProject(data, entries, n) {
  const allTime = rankBy(data.rows, (r) => r.p);
  const inRange = rankBy(entries.map(([r]) => r), (r) => r.p);
  const top = inRange.slice(0, MAX_PROJECTS);
  // A project keeps its all-time color; one outside the all-time leaders borrows a free color.
  const slots = new Map();
  for (const key of top) {
    const rank = allTime.indexOf(key);
    if (rank < PROJECT_COLORS.length) slots.set(key, rank);
  }
  for (const key of top) {
    if (!slots.has(key)) slots.set(key, PROJECT_COLORS.findIndex((_, i) => ![...slots.values()].includes(i)));
  }
  const slot = (key) => slots.get(key) ?? PROJECT_COLORS.length;
  return collectBy(entries, (r) => (slots.has(r.p) ? r.p : OVERFLOW), (key) => {
    const p = data.projects[key];
    return key === OVERFLOW
      ? { label: `${inRange.length - top.length} more`, color: OTHER_COLOR }
      : { label: p.name, sub: p.sub, color: PROJECT_COLORS[slot(key)] };
  }, n).sort((a, b) => slot(a.key) - slot(b.key));
}

function byAgent(_data, entries, n) {
  return collectBy(entries, (r) => r.agent, (key) => ({ label: AGENT_META[key].label, color: AGENT_META[key].color }), n)
    .sort((a, b) => AGENTS.indexOf(a.key) - AGENTS.indexOf(b.key));
}

/**
 * Everything the Usage section draws for one range and breakdown. `groups` are the breakdown rows
 * in stacking order, bottom first; model groups also carry `children`, one per model.
 */
export function buildUsage(data, rangeId, breakdown) {
  const line = timeline(data, rangeId);
  const n = line.starts.length;
  const totals = new Map();
  const entries = [];
  const sum = blank(n);
  for (const r of data.rows) {
    const i = line.indexOf(r);
    if (i === null || i >= n) continue;
    totals.set(i, (totals.get(i) ?? 0) + r.T);
    if (i < 0) continue;
    entries.push([r, i]);
    add(sum, r, i);
  }
  const build = { model: byModel, project: byProject, agent: byAgent }[breakdown];
  return {
    unit: line.unit,
    starts: line.starts,
    averageLabel: line.averageLabel,
    average: rollingAverage(totals, line),
    groups: build(data, entries, n),
    ...sum,
  };
}

/** The stacked segments: an expanded group is replaced by its children. */
export function segmentsOf(groups, expanded) {
  return groups.flatMap((g) => (g.children && expanded.has(g.key) ? g.children : [g]));
}

/** Smallest round number that fits `v` and halves cleanly, for the top and middle gridlines. */
export function niceMax(v) {
  if (!(v > 0)) return 1;
  const unit = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 3, 4, 5, 6, 8, 10].find((m) => m * unit >= v) * unit;
}
