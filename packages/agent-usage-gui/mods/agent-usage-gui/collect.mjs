#!/usr/bin/env node
// collect.mjs: local token usage & quota collector for Claude Code, Codex, Antigravity, and OpenCode.
//
// Usage:
//   node collect.mjs [flags]
//
// Flags:
//   --home <dir>        Home directory to scan (default: os.homedir())
//   --state <dir>       State dir (default: <home>/.local/state/agent-usage-gui). The collector is
//                       its only writer: agy-quota.json, snapshot.json (full mode), collect.lock
//   --no-state          Disable reading/writing state files (no lock, cache, or snapshot)
//   --limits            Fast poll mode: collect only current quota limits (skip transcripts)
//   --force             Bypass cached Antigravity quota TTL
//   --no-agy            Skip calling `agy usage --json`
//   --agy-cmd <json>    JSON array command override for Antigravity quota (e.g. '["node","fake.mjs"]')
//   --now <ms>          Override current timestamp in ms (tests)
//   --pretty            Pretty-print JSON output
//
// Zero external dependencies; Node >= 18. Outputs one JSON document on stdout.

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const DOC_VERSION = 1;
const HOURLY_DAYS = 29;
const AGY_CACHE_TTL_MS = 2 * 60_000;
const AGY_TIMEOUT_MS = 12_000;
// State-dir lock: wait a little longer than one agy call; a lock older than LOCK_STALE_MS is abandoned.
const LOCK_FILE = "collect.lock";
const LOCK_WAIT_MS = 14_000;
const LOCK_STALE_MS = 30_000;
const LOCK_POLL_MS = 100;
const SNAPSHOT_FILE = "snapshot.json";
const TOP_SESSIONS = 50;
const HEAD_BYTES = 256 * 1024;
const CODEX_TAIL_BYTES = 512 * 1024;

// Estimated USD per 1M tokens: [input, cachedInput, output, cacheWrite | null]
// Used for Codex, Antigravity, and Claude sessions without cost-state.
const PRICES = {
  // Standard rates checked 2026-12-13. https://developers.openai.com/api/docs/pricing
  "gpt-6.3-astra": [8.0, 0.4, 40.0, 10.0],
  "gpt-6.1-terra": [1.0, 0.05, 5.0, 1.25],
  "gpt-6-sol": [2.0, 0.2, 10.0, 2.5],
  "gpt-6.2-sol": [2.0, 0.1, 10.0, 2.5],
  "gpt-6.1-sol": [2.0, 0.1, 10.0, 2.5],
  "gpt-6.2-astra": [8.0, 0.4, 40.0, 10.0],
  "gpt-6-astra": [10.0, 1.0, 50.0, 12.5],
  "gpt-6-luna": [0.1, 0.01, 0.5, 0.125],
  "gpt-5.6-sol": [4.0, 0.4, 20.0, 5.0],
  "gpt-5.6-terra": [2.0, 0.2, 12.0, 2.5],
  "gpt-5.6-luna": [0.2, 0.02, 1.2, 0.25],
  "gpt-5.5": [5.0, 0.5, 30.0, null],
  "gpt-5.4": [2.5, 0.25, 15.0, null],
  "gpt-5.4-mini": [0.75, 0.075, 4.5, null],
  "gpt-5.3-codex": [1.75, 0.175, 14.0, null],
  "gpt-5.2-codex": [1.75, 0.175, 14.0, null],
  "gpt-5.2": [1.75, 0.175, 14.0, null],
  "gpt-5.1-codex-mini": [0.25, 0.025, 2.0, null],
  // Claude fallback only. https://platform.claude.com/docs/en/about-claude/pricing
  "claude-opus-5-5": [4.0, 0.2, 20.0, 5.0],
  "claude-sonnet-5-5": [2.0, 0.1, 10.0, 2.5],
  "claude-sonnet-5": [2.0, 0.2, 10.0, 2.5],
  "claude-haiku-5-5": [0.1, 0.01, 0.5, 0.125],
  "claude-mythos-5-2": [8.0, 0.2, 40.0, 10.0],
  "claude-mythos-5-1": [10.0, 0.25, 50.0, 12.5],
  "claude-fable-5-1": [10.0, 0.25, 50.0, 12.5],
  "claude-opus": [5.0, 0.5, 25.0, 6.25],
  "claude-sonnet": [3.0, 0.3, 15.0, 3.75],
  "claude-haiku": [1.0, 0.1, 5.0, 1.25],
  // Global rates after the November promotion. https://cloud.google.com/model-garden/pricing
  "gemini-4-neon": [3.0, 0.15, 15.0, 3.75],
  "gemini-4-carbon": [4.0, 0.2, 20.0, null],
  "gemini-4-argon": [4.0, 0.2, 20.0, null],
  "gemini-4-hydrogen": [1.5, 0.075, 7.5, 1.875],
  "gemini-3-pro": [2.0, 0.2, 12.0, null],
  "gemini-3-flash": [0.5, 0.05, 3.0, null],
  "gemini-2.5-pro": [1.25, 0.125, 10.0, null],
  "gemini-2.5-flash": [0.3, 0.03, 2.5, null],
};

function lookupPrice(model) {
  if (!model || typeof model !== "string") return null;
  if (Object.prototype.hasOwnProperty.call(PRICES, model)) return PRICES[model];
  const low = model.toLowerCase();
  // Strip effort/date suffixes like -high, -medium, -low, -xhigh, -20260101
  const stripped = low.replace(/-(none|low|medium|high|xhigh|max|preview|\d{8})$/g, "");
  if (Object.prototype.hasOwnProperty.call(PRICES, stripped)) return PRICES[stripped];
  if (/claude.*opus/.test(low)) return PRICES["claude-opus"];
  if (/claude.*sonnet/.test(low)) return PRICES["claude-sonnet"];
  if (/claude.*haiku/.test(low)) return PRICES["claude-haiku"];
  if (/neon/.test(low)) return PRICES["gemini-4-neon"];
  if (/carbon/.test(low)) return PRICES["gemini-4-carbon"];
  if (/argon/.test(low)) return PRICES["gemini-4-argon"];
  if (/flash/.test(low)) return PRICES["gemini-2.5-flash"];
  if (/hydrogen/.test(low)) return PRICES["gemini-4-hydrogen"];
  return null;
}

export function estimateCost(model, tok) {
  const p = lookupPrice(model);
  if (!p) return null;
  const cwPrice = p[3] ?? p[0];
  // Haiku 5.5 charges 5x for the entire request above 100k prompt tokens.
  const prompt = (tok.in || 0) + (tok.cr || 0) + (tok.cw || 0);
  const multiplier = p === PRICES["claude-haiku-5-5"] && prompt > 100_000 ? 5 : 1;
  return multiplier * ((tok.in || 0) * p[0] + (tok.cr || 0) * p[1] + (tok.out || 0) * p[2] + (tok.cw || 0) * cwPrice) / 1e6;
}

const num = (x) => (typeof x === "number" && Number.isFinite(x) ? x : 0);
const round6 = (x) => Math.round(x * 1e6) / 1e6;
const tokSum = (t) => (t.in || 0) + (t.out || 0) + (t.cr || 0) + (t.cw || 0);

// ------------------------------------------------------------------ CLI args

export function parseArgs(argv) {
  const o = {
    home: os.homedir(),
    state: undefined,
    limits: false,
    force: false,
    noAgy: false,
    agyCmd: null,
    now: Date.now(),
    pretty: false,
  };
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i];
    let inline = null;
    const eq = a.indexOf("=");
    if (a.startsWith("--") && eq > 0) {
      inline = a.slice(eq + 1);
      a = a.slice(0, eq);
    }
    const val = () => {
      if (inline !== null) return inline;
      if (i + 1 >= argv.length) throw new Error(`${a} requires a value`);
      return argv[++i];
    };
    if (a === "--home") o.home = val();
    else if (a === "--state") o.state = val();
    else if (a === "--no-state") o.state = null;
    else if (a === "--limits") o.limits = true;
    else if (a === "--force") o.force = true;
    else if (a === "--no-agy") o.noAgy = true;
    else if (a === "--agy-cmd") o.agyCmd = JSON.parse(val());
    else if (a === "--now") {
      o.now = Number(val());
      if (!Number.isFinite(o.now)) throw new Error("--now must be epoch ms");
    } else if (a === "--pretty") o.pretty = true;
    else if (a === "--help" || a === "-h") {
      o.help = true;
    } else {
      throw new Error(`unknown flag: ${argv[i]}`);
    }
  }
  if (o.state === undefined) o.state = path.join(o.home, ".local", "state", "agent-usage-gui");
  return o;
}

// ------------------------------------------------------------------ time & fs

const pad = (n) => (n < 10 ? "0" : "") + n;
const partsCache = new Map();

function localParts(ms) {
  const k = Math.floor(ms / 60_000);
  let p = partsCache.get(k);
  if (!p) {
    const t = new Date(ms);
    p = {
      d: `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`,
      h: t.getHours(),
      hourStart: ms - (t.getMinutes() * 60_000 + t.getSeconds() * 1000 + t.getMilliseconds()),
    };
    partsCache.set(k, p);
  }
  return p;
}

function dayShift(d, delta) {
  const [y, m, dd] = d.split("-").map(Number);
  const t = new Date(y, m - 1, dd + delta, 12);
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
}

function isDir(p) {
  try { return fs.statSync(p).isDirectory(); } catch { return false; }
}

export function readJson(p) {
  try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return null; }
}

function writeAtomic(file, data) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data));
    fs.renameSync(tmp, file);
  } catch { /* best-effort cache */ }
}

// ------------------------------------------------------------------ State-dir lock

function lockWaitMs() {
  const v = Number(process.env.AGENT_USAGE_LOCK_WAIT_MS);
  return Number.isFinite(v) && v >= 0 ? v : LOCK_WAIT_MS;
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
}

function readLock(file) {
  try {
    const o = JSON.parse(fs.readFileSync(file, "utf8"));
    return o && typeof o === "object" ? o : {};
  } catch (e) {
    return e.code === "ENOENT" ? null : {};
  }
}

function lockIsStale(info) {
  if (!info) return false;
  if (typeof info.at !== "number" || Date.now() - info.at > LOCK_STALE_MS) return true;
  return !pidAlive(info.pid);
}

// Take over a stale lock: rename it aside (only one taker's rename succeeds), confirm the renamed
// file is the lock we judged stale, then delete it. If a fresh lock slipped in, try to put it back.
function breakStaleLock(file, seen) {
  const aside = `${file}.${process.pid}.${Date.now()}.stale`;
  try { fs.renameSync(file, aside); } catch { return; }
  const got = readLock(aside);
  if (got && got.token !== seen.token && !lockIsStale(got)) {
    try { fs.linkSync(aside, file); } catch { /* a newer lock exists; leave it */ }
  }
  try { fs.unlinkSync(aside); } catch { /* ignore */ }
}

// Acquire <stateDir>/collect.lock for `purpose` ("agy" or "snapshot"). Returns
// { file, token, waitedOn } or null when the wait runs out (or the state dir can't be used).
// `waitedOn` holds the purposes of live holders this run had to wait for.
export function acquireLock(stateDir, purpose, waitMs = lockWaitMs()) {
  const file = path.join(stateDir, LOCK_FILE);
  try { fs.mkdirSync(stateDir, { recursive: true }); } catch { return null; }
  const token = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const deadline = Date.now() + waitMs;
  const waitedOn = new Set();
  for (;;) {
    let fd;
    try {
      fd = fs.openSync(file, "wx");
    } catch (e) {
      if (e.code !== "EEXIST") return null;
      const info = readLock(file);
      if (lockIsStale(info)) {
        breakStaleLock(file, info);
        continue;
      }
      if (info) waitedOn.add(info.purpose ?? "agy");
      if (Date.now() >= deadline) return null;
      sleepSync(LOCK_POLL_MS);
      continue;
    }
    try {
      fs.writeSync(fd, JSON.stringify({ pid: process.pid, at: Date.now(), token, purpose }));
    } finally {
      fs.closeSync(fd);
    }
    return { file, token, waitedOn };
  }
}

export function releaseLock(lock) {
  if (!lock) return;
  if (readLock(lock.file)?.token !== lock.token) return; // taken over: not ours to remove
  try { fs.unlinkSync(lock.file); } catch { /* ignore */ }
}

function mtimeMs(file) {
  try { return fs.statSync(file).mtimeMs; } catch { return 0; }
}

// A provider sample is an upper bound on the time the limit was reached.
// Keep the earliest observation for this reset, even if later samples arrive.
function rememberExhaustion(doc, previous) {
  const paths = [
    ["claude", "fiveHour"], ["claude", "week"], ["codex", "short"], ["codex", "week"],
    ...["gemini", "thirdParty"].flatMap(group =>
      ["fiveHour", "week"].map(key => ["antigravity", group, key])),
  ];
  for (const path of paths) {
    const get = limits => path.reduce((obj, key) => obj?.[key], limits);
    const win = get(doc.limits);
    if (!Number.isFinite(win?.pct) || !(win.resets > doc.at)) continue;
    const old = get(previous?.limits);
    const sameWindow = old?.resets === win.resets;
    if (win.pct < 100) {
      if (sameWindow && Number.isFinite(old.usedUpAt)) win.usedUpAt = old.usedUpAt;
      continue;
    }
    const sample = doc.limits[path[0]].at;
    const observed = Number.isFinite(sample) ? Math.min(sample, doc.at) : doc.at;
    const prior = sameWindow
      ? old.usedUpAt ?? (old.pct >= 100 ? previous.limits[path[0]].at ?? previous.at : observed)
      : observed;
    win.usedUpAt = Math.min(prior, observed);
  }
}

// Persist the printed document as the dashboard snapshot, unless a newer one is already there.
export function writeSnapshot(stateDir, doc) {
  if (!stateDir) return false;
  const lock = acquireLock(stateDir, "snapshot");
  if (!lock) return false;
  try {
    const file = path.join(stateDir, SNAPSHOT_FILE);
    const cur = readJson(file);
    if (typeof cur?.at === "number" && cur.at > doc.at) return false;
    rememberExhaustion(doc, cur);
    writeAtomic(file, doc);
    return true;
  } finally {
    releaseLock(lock);
  }
}

function walkJsonl(root, out, filterName = null) {
  let entries;
  try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    const full = path.join(root, e.name);
    if (e.isDirectory()) walkJsonl(full, out, filterName);
    else if (e.isFile() && e.name.endsWith(".jsonl") && (!filterName || e.name === filterName)) {
      out.push(full);
    }
  }
}

function readLines(file, onLine) {
  let text;
  try { text = fs.readFileSync(file, "utf8"); } catch { return 0; }
  let count = 0;
  let start = 0;
  while (start < text.length) {
    let end = text.indexOf("\n", start);
    if (end < 0) end = text.length;
    if (end > start) {
      count++;
      onLine(text.slice(start, end));
    }
    start = end + 1;
  }
  return count;
}

function parseTimestamp(v) {
  if (typeof v === "number" && Number.isFinite(v)) {
    // Support seconds vs milliseconds
    return v < 1e12 ? v * 1000 : v;
  }
  if (typeof v === "string" && v) {
    const ms = Date.parse(v);
    if (Number.isFinite(ms)) return ms;
  }
  return null;
}

// ------------------------------------------------------------------ project normalization

function expandHome(p, home) {
  if (p === "~") return home;
  if (p.startsWith("~/")) return path.join(home, p.slice(2));
  return path.resolve(p);
}

function herdrWorktreesDir(home) {
  const s = readJson(path.join(home, ".config", "herdr-app", "settings.json"));
  const d = s?.worktrees?.directory;
  return typeof d === "string" && d ? expandHome(d, home) : path.join(home, ".herdr", "worktrees");
}

function stripClaudeWorktree(p) {
  const m = p.match(/^(.+?)\/\.claude\/worktrees\/[^/]+(\/.*)?$/);
  return m ? m[1] + (m[2] || "") : p;
}

function createProjectMapper(rawPaths, worktreesDir) {
  const byBase = new Map();
  for (const raw of rawPaths) {
    if (!raw || raw === "/") continue;
    const p = stripClaudeWorktree(raw);
    if (p === worktreesDir || p.startsWith(worktreesDir + "/")) continue;
    const base = path.basename(p);
    if (!byBase.has(base)) byBase.set(base, new Set());
    byBase.get(base).add(p);
  }
  return (raw) => {
    if (!raw || raw === "/") return "/";
    let p = stripClaudeWorktree(raw);
    if (p.startsWith(worktreesDir + "/")) {
      const rest = p.slice(worktreesDir.length + 1).split("/");
      if (rest.length >= 2 && rest[0]) {
        const matches = byBase.get(rest[0]);
        const repo = matches && matches.size === 1 ? [...matches][0] : path.join(worktreesDir, rest[0]);
        const tail = rest.slice(2).join("/");
        p = tail ? path.join(repo, tail) : repo;
      }
    }
    return p;
  };
}

function uriToPath(uri) {
  if (typeof uri !== "string" || !uri) return null;
  if (uri.startsWith("file://")) {
    try { return decodeURIComponent(new URL(uri).pathname); } catch {
      return decodeURIComponent(uri.slice("file://".length));
    }
  }
  return uri;
}

// ------------------------------------------------------------------ Quotas: Claude

export function readClaudeLimits(home) {
  const file = path.join(home, ".claude", "statusline", ".usage-cache.json");
  let st;
  try { st = fs.statSync(file); } catch { return null; }
  const doc = readJson(file);
  if (!doc || typeof doc !== "object") return null;

  const weekPct = typeof doc.sevenDay === "number" ? doc.sevenDay : typeof doc.week?.pct === "number" ? doc.week.pct : null;
  const weekResets = parseTimestamp(doc.sevenDayResets ?? doc.week?.resets);
  const fivePct = typeof doc.fiveHour === "number" ? doc.fiveHour : typeof doc.fiveHour?.pct === "number" ? doc.fiveHour.pct : null;
  const fiveResets = parseTimestamp(doc.fiveHourResets ?? doc.fiveHour?.resets);

  if (weekPct === null && fivePct === null) return null;
  return {
    at: Math.round(st.mtimeMs),
    week: weekPct !== null ? { pct: Math.round(weekPct * 10) / 10, resets: weekResets } : null,
    fiveHour: fivePct !== null ? { pct: Math.round(fivePct * 10) / 10, resets: fiveResets } : null,
  };
}

// ------------------------------------------------------------------ Quotas: Codex

function parseCodexRateLimits(rl, ts) {
  if (!rl || typeof rl !== "object") return null;
  // Skip model-specific limits (e.g. spark) if limit_id is set to something other than codex
  if (typeof rl.limit_name === "string" && rl.limit_name !== "") return null;
  if (typeof rl.limit_id === "string" && rl.limit_id !== "" && rl.limit_id !== "codex") return null;

  const parseWin = (w) => {
    if (!w || typeof w !== "object") return null;
    const pct = typeof w.used_percent === "number" ? w.used_percent : null;
    if (pct === null) return null;
    const resets = parseTimestamp(w.resets_at);
    const windowMin = typeof w.window_minutes === "number" && w.window_minutes > 0 ? w.window_minutes : null;
    return {
      pct: Math.round(pct * 10) / 10,
      resets,
      windowMinutes: windowMin,
      windowMs: windowMin ? windowMin * 60_000 : null,
    };
  };

  const primary = parseWin(rl.primary);
  const secondary = parseWin(rl.secondary);
  if (!primary && !secondary) return null;

  const wins = [primary, secondary].filter(Boolean);
  const week = wins.find((w) => w.windowMinutes && w.windowMinutes >= 10000) || null;
  const short = wins.find((w) => w.windowMinutes && w.windowMinutes < 10000) || null;
  return {
    at: ts,
    plan: typeof rl.plan_type === "string" ? rl.plan_type : null,
    week,
    short,
  };
}

export function readCodexLimitsFast(home) {
  const root = path.join(home, ".codex", "sessions");
  if (!isDir(root)) return null;
  const files = [];
  walkJsonl(root, files);
  if (!files.length) return null;

  // Check up to 5 most recently modified session files for a rate_limits event
  const withStat = files
    .map((f) => {
      try { return { f, mtime: fs.statSync(f).mtimeMs, size: fs.statSync(f).size }; } catch { return null; }
    })
    .filter(Boolean)
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, 5);

  let latest = null;
  for (const item of withStat) {
    let text;
    try {
      const fd = fs.openSync(item.f, "r");
      const len = Math.min(item.size, CODEX_TAIL_BYTES);
      const buf = Buffer.allocUnsafe(len);
      fs.readSync(fd, buf, 0, len, Math.max(0, item.size - len));
      fs.closeSync(fd);
      text = buf.toString("utf8");
    } catch { continue; }
    const lines = text.split("\n");
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i];
      if (!line.includes('"rate_limits":')) continue;
      try {
        const o = JSON.parse(line);
        const ts = parseTimestamp(o.timestamp);
        const parsed = parseCodexRateLimits(o?.payload?.rate_limits, ts ?? Math.round(item.mtime));
        if (parsed && (!latest || parsed.at > latest.at)) {
          latest = parsed;
          break;
        }
      } catch { /* ignore partial first line */ }
    }
  }
  return latest;
}

// ------------------------------------------------------------------ Quotas: Antigravity

export function parseAgyUsageJson(doc, now) {
  const data = doc?.command?.data ?? doc?.data ?? doc;
  const groups = Array.isArray(data?.groups) ? data.groups : null;
  if (!groups) return null;

  const parseBucket = (b) => {
    if (!b || typeof b !== "object") return null;
    const rem = typeof b.remaining_fraction === "number" && Number.isFinite(b.remaining_fraction)
      ? Math.max(0, Math.min(1, b.remaining_fraction))
      : null;
    if (rem === null) return null;
    const pct = Math.round((1 - rem) * 1000) / 10; // used % to 0.1
    return {
      id: typeof b.id === "string" ? b.id : null,
      pct,
      remainingPct: Math.round(rem * 1000) / 10,
      resets: parseTimestamp(b.reset_time),
      window: b.window ?? null,
    };
  };

  const parseGroup = (g) => {
    if (!g || !Array.isArray(g.buckets)) return null;
    const buckets = g.buckets.map(parseBucket).filter(Boolean);
    const week = buckets.find((b) => b.window === "weekly" || /weekly/i.test(b.id || "")) ?? null;
    const fiveHour = buckets.find((b) => b.window === "5h" || /5h/i.test(b.id || "")) ?? null;
    if (!week && !fiveHour) return null;
    return {
      name: typeof g.name === "string" ? g.name : "",
      week,
      fiveHour,
    };
  };

  let gemini = null;
  let thirdParty = null;
  for (const g of groups) {
    const parsed = parseGroup(g);
    if (!parsed) continue;
    const idStr = (g.buckets || []).map((b) => b?.id || "").join(" ");
    if (/gemini/i.test(parsed.name) || /gemini/i.test(idStr)) gemini = parsed;
    else thirdParty = parsed;
  }
  if (!gemini && !thirdParty) return null;
  return { at: now, gemini, thirdParty, error: null };
}

function findAgyBinary(home) {
  const candidates = [
    "agy",
    path.join(home, ".gemini", "antigravity-cli", "bin", "agy"),
    "/usr/local/bin/agy",
    "/opt/homebrew/bin/agy",
  ];
  for (const bin of candidates) {
    if (bin === "agy") {
      try {
        const r = spawnSync("which", ["agy"], { encoding: "utf8", timeout: 2000 });
        if (r.status === 0 && r.stdout.trim()) return r.stdout.trim();
      } catch { /* fallback */ }
    } else if (fs.existsSync(bin)) {
      return bin;
    }
  }
  return null;
}

const agyUsable = (c) => Boolean(c && (c.gemini || c.thirdParty));

function agyFallback(cached, errMsg, now) {
  if (agyUsable(cached)) return { ...cached, staleError: errMsg };
  return { at: now, gemini: null, thirdParty: null, error: errMsg };
}

export function readAgyLimits({ home, stateDir, force, noAgy, agyCmd, now, startedAt = Date.now() }) {
  if (noAgy) return null;
  const cacheFile = stateDir ? path.join(stateDir, "agy-quota.json") : null;
  const fresh = (c) => !force && c && typeof c.at === "number" && now - c.at < AGY_CACHE_TTL_MS && agyUsable(c);
  let cached = cacheFile ? readJson(cacheFile) : null;
  if (fresh(cached)) return cached; // TTL hit: no lock needed

  // Only the lock holder refreshes agy and writes the cache.
  let lock = null;
  if (cacheFile) {
    lock = acquireLock(stateDir, "agy");
    if (!lock || lock.waitedOn.has("agy")) {
      // Another run was refreshing agy: use what it wrote, never call agy ourselves.
      releaseLock(lock);
      cached = readJson(cacheFile);
      if (agyUsable(cached) && (mtimeMs(cacheFile) >= startedAt || fresh(cached))) return cached;
      return agyFallback(
        cached,
        lock ? "concurrent agy refresh produced no reading" : "timed out waiting for another collector run",
        now,
      );
    }
    cached = readJson(cacheFile); // re-read under the lock
  }
  try {
    return refreshAgy({ home, cacheFile, cached, agyCmd, now });
  } finally {
    releaseLock(lock);
  }
}

function refreshAgy({ home, cacheFile, cached, agyCmd, now }) {
  let cmd, args;
  if (Array.isArray(agyCmd) && agyCmd.length > 0) {
    [cmd, ...args] = agyCmd;
  } else {
    const bin = findAgyBinary(home);
    if (!bin) return cached ?? null;
    cmd = bin;
    args = ["usage", "--json"];
  }

  const r = spawnSync(cmd, args, { encoding: "utf8", timeout: AGY_TIMEOUT_MS, maxBuffer: 4 * 1024 * 1024 });
  if (r.error || r.status !== 0) {
    const errMsg = r.error ? r.error.message : (r.stderr || `exit ${r.status}`).trim().split("\n")[0];
    return agyFallback(cached, errMsg, now);
  }

  try {
    const parsed = parseAgyUsageJson(JSON.parse(r.stdout), now);
    if (parsed && cacheFile) writeAtomic(cacheFile, parsed);
    return parsed ?? cached ?? null;
  } catch (e) {
    return agyFallback(cached, `unreadable agy usage output: ${e.message}`, now);
  }
}

// ------------------------------------------------------------------ Transcripts: Claude

function firstCwdOfFile(file) {
  let fd;
  try { fd = fs.openSync(file, "r"); } catch { return null; }
  try {
    const buf = Buffer.allocUnsafe(HEAD_BYTES);
    const n = fs.readSync(fd, buf, 0, HEAD_BYTES, 0);
    const text = buf.toString("utf8", 0, n);
    for (const line of text.split("\n")) {
      if (!line.includes('"cwd"')) continue;
      try {
        const o = JSON.parse(line);
        if (typeof o?.cwd === "string" && o.cwd) return o.cwd;
      } catch { /* continue */ }
    }
    return null;
  } finally {
    fs.closeSync(fd);
  }
}

function decodeClaudeProjdir(dir) {
  return path.basename(dir).replace(/-/g, "/") || "/";
}

export function scanClaude(home) {
  const root = path.join(home, ".claude", "projects");
  if (!isDir(root)) return { sessions: [], files: 0, lines: 0 };
  const files = [];
  walkJsonl(root, files);
  files.sort();

  const fileStates = new Map();
  let lineCount = 0;

  for (const file of files) {
    const rel = path.relative(root, file).split(path.sep);
    const projdir = path.join(root, rel[0]);
    const sub = rel.length >= 3;
    const session = sub ? rel[1] : path.basename(file, ".jsonl");
    const st = { file, projdir, session, sub, msgs: new Map(), costs: [], cwd: null, title: null, maxTs: -Infinity };
    fileStates.set(file, st);

    lineCount += readLines(file, (line) => {
      if (!line.includes('"usage":') && !line.includes('"cost-state"') && !line.includes('"ai-title"')) return;
      let o;
      try { o = JSON.parse(line); } catch { return; }
      if (!o || typeof o !== "object") return;
      if (o.type === "ai-title" && typeof o.aiTitle === "string" && o.aiTitle) {
        st.title = o.aiTitle;
        return;
      }
      if (o.type === "cost-state" && typeof o.totalCostUSD === "number" && o.modelUsage && typeof o.modelUsage === "object") {
        st.costs.push(o);
        return;
      }
      if (o.type !== "assistant") return;
      const m = o.message;
      const u = m?.usage;
      if (!u || typeof u !== "object") return;
      const model = typeof m.model === "string" ? m.model : "unknown";
      if (model === "<synthetic>") return;
      const ts = parseTimestamp(o.timestamp);
      if (ts === null) return;
      const id = m.id || o.requestId || o.uuid;
      if (!id) return;
      const cw = num(u.cache_creation_input_tokens);
      const cw1h = u.cache_creation && typeof u.cache_creation === "object"
        ? Math.min(cw, num(u.cache_creation.ephemeral_1h_input_tokens))
        : 0;
      if (!st.cwd && typeof o.cwd === "string" && o.cwd) st.cwd = o.cwd;
      if (ts > st.maxTs) st.maxTs = ts;
      st.msgs.set(id, {
        id,
        ts,
        model,
        sub: st.sub || o.isSidechain === true,
        in: num(u.input_tokens),
        out: num(u.output_tokens),
        cr: num(u.cache_read_input_tokens),
        cw,
        cw5: cw - cw1h,
        cw1h,
      });
    });
  }

  // Deduplicate resumed copies: earliest-ending file owns each message id
  const ordered = [...fileStates.values()].sort((a, b) => a.maxTs - b.maxTs || (a.file < b.file ? -1 : 1));
  const owner = new Map();
  for (const st of ordered) {
    for (const id of st.msgs.keys()) {
      if (!owner.has(id)) owner.set(id, st);
    }
  }

  // Group into sessions
  const bySession = new Map();
  for (const st of fileStates.values()) {
    const k = `${st.projdir}:${st.session}`;
    let s = bySession.get(k);
    if (!s) {
      s = { id: st.session, projdir: st.projdir, main: null, subs: [], cs: null, msgs: [], rawCwd: null, title: null };
      bySession.set(k, s);
    }
    if (st.sub) s.subs.push(st);
    else s.main = st;
    for (const c of st.costs) if (!s.cs || c.totalCostUSD > s.cs.totalCostUSD) s.cs = c;
    for (const m of st.msgs.values()) if (owner.get(m.id) === st) s.msgs.push(m);
  }

  // Subtract parent cost-state in resumed session chains (same startTime)
  const chains = new Map();
  for (const s of bySession.values()) {
    if (!s.cs) continue;
    s.ownCost = s.cs.modelUsage;
    if (typeof s.cs.startTime !== "number") continue;
    const ck = `${s.projdir}:${s.cs.startTime}`;
    if (!chains.has(ck)) chains.set(ck, []);
    chains.get(ck).push(s);
  }
  for (const chain of chains.values()) {
    if (chain.length < 2) continue;
    chain.sort((a, b) => a.cs.totalCostUSD - b.cs.totalCostUSD || (a.id < b.id ? -1 : 1));
    for (let i = chain.length - 1; i > 0; i--) {
      const cur = chain[i].cs.modelUsage;
      const prev = chain[i - 1].cs.modelUsage;
      const own = {};
      for (const [model, mu] of Object.entries(cur)) {
        const pu = prev[model] || {};
        const costUSD = Math.max(0, num(mu.costUSD) - num(pu.costUSD));
        if (costUSD > 0) own[model] = { costUSD };
      }
      chain[i].ownCost = own;
    }
  }

  const weight = (m) => m.in + 5 * m.out + 0.1 * m.cr + 1.25 * m.cw5 + 2 * m.cw1h;
  const sessions = [];
  for (const s of bySession.values()) {
    if (!s.msgs.length) continue;
    let cwd = s.main ? firstCwdOfFile(s.main.file) : null;
    if (!cwd) for (const sub of s.subs) { cwd = firstCwdOfFile(sub.file); if (cwd) break; }
    if (!cwd) cwd = s.main?.cwd || s.subs.find((x) => x.cwd)?.cwd || decodeClaudeProjdir(s.projdir);
    const title = s.main?.title || s.subs.find((x) => x.title)?.title || null;

    // Distribute session cost-state proportionally by weighted tokens per model
    const modelWeight = new Map();
    for (const m of s.msgs) modelWeight.set(m.model, (modelWeight.get(m.model) || 0) + weight(m));

    const events = s.msgs.map((m) => {
      const mu = s.ownCost?.[m.model];
      const wTotal = modelWeight.get(m.model) || 0;
      let cost = null;
      let est = false;
      if (mu && typeof mu.costUSD === "number") {
        cost = wTotal > 0 ? (mu.costUSD * weight(m)) / wTotal : 0;
      } else {
        cost = estimateCost(m.model, m);
        est = cost !== null;
      }
      return { ...m, cost, est };
    });

    sessions.push({ agent: "claude", id: s.id, rawCwd: cwd, title, events });
  }

  return { sessions, files: files.length, lines: lineCount };
}

// ------------------------------------------------------------------ Transcripts: Codex

export function scanCodex(home) {
  const roots = [
    path.join(home, ".codex", "sessions"),
    path.join(home, ".codex", "archived_sessions"),
  ].filter(isDir);
  if (!roots.length) return { sessions: [], limits: null, files: 0, lines: 0 };

  const files = [];
  for (const r of roots) walkJsonl(r, files);
  files.sort();

  const fileStates = [];
  let lineCount = 0;
  let latestLimits = null;

  for (const file of files) {
    const st = { file, meta: null, model: null, prevTotal: undefined, events: [] };
    fileStates.push(st);
    lineCount += readLines(file, (line) => {
      if (!line.includes('"session_meta"') && !line.includes('"turn_context"') && !line.includes('"token_count"')) return;
      let o;
      try { o = JSON.parse(line); } catch { return; }
      const p = o?.payload;
      if (!p || typeof p !== "object") return;
      if (o.type === "session_meta") {
        if (!st.meta) st.meta = p;
        return;
      }
      if (o.type === "turn_context") {
        if (typeof p.model === "string" && p.model) st.model = p.model;
        return;
      }
      if (o.type !== "event_msg" || p.type !== "token_count") return;
      const ts = parseTimestamp(o.timestamp);
      if (ts === null) return;
      if (p.rate_limits && typeof p.rate_limits === "object") {
        const parsed = parseCodexRateLimits(p.rate_limits, ts);
        if (parsed && (!latestLimits || parsed.at > latestLimits.at)) latestLimits = parsed;
      }
      const info = p.info;
      const last = info?.last_token_usage;
      if (!last || typeof last !== "object") return;
      const total = info.total_token_usage?.total_tokens;
      if (total !== undefined && total === st.prevTotal) return;
      if (total !== undefined) st.prevTotal = total;
      const fp = JSON.stringify([info.total_token_usage ?? null, last]);
      st.events.push({ ts, fp, model: st.model || st.meta?.model || "unknown", u: last });
    });
  }

  // Deduplicate forked thread replays: earliest timestamp wins
  const earliest = new Map();
  for (const st of fileStates) {
    for (const ev of st.events) {
      const prev = earliest.get(ev.fp);
      if (!prev || ev.ts < prev.ev.ts) earliest.set(ev.fp, { ev, st });
    }
  }

  const bySession = new Map();
  for (const st of fileStates) {
    const meta = st.meta || {};
    const sub = Boolean(meta.source?.subagent || meta.thread_source === "subagent");
    const sid = meta.session_id || meta.id || path.basename(st.file, ".jsonl");
    const cwd = typeof meta.cwd === "string" && meta.cwd ? meta.cwd : "/";
    let s = bySession.get(sid);
    if (!s) {
      s = { agent: "codex", id: sid, rawCwd: cwd, title: null, events: [] };
      bySession.set(sid, s);
    }
    if (meta.originator === "T3 Code") s.client = "t3";
    if (s.rawCwd === "/" && cwd !== "/") s.rawCwd = cwd;
    for (const ev of st.events) {
      if (earliest.get(ev.fp)?.ev !== ev) continue;
      const rawIn = num(ev.u.input_tokens);
      const cr = Math.min(rawIn, num(ev.u.cached_input_tokens));
      const uncachedIn = Math.max(0, rawIn - cr);
      const out = num(ev.u.output_tokens);
      const tok = { in: uncachedIn, out, cr, cw: 0 };
      const cost = estimateCost(ev.model, tok);
      s.events.push({ ts: ev.ts, model: ev.model, sub, ...tok, cost, est: cost !== null });
    }
  }

  const sessions = [...bySession.values()].filter((s) => s.events.length > 0);
  return { sessions, limits: latestLimits, files: files.length, lines: lineCount };
}

// ------------------------------------------------------------------ Transcripts: OpenCode v2

export function scanOpenCode(home) {
  const db = path.join(home, ".local/share/opencode/opencode.db");
  const empty = { sessions: [], files: 0, lines: 0 };
  if (!fs.existsSync(db)) return empty;

  // Only project usage metadata. Session counters lack model and time attribution.
  const query = `SELECT s.id, s.directory, s.title, s.parent_id, m.time_created,
    json_extract(m.data, '$.model.id') AS model,
    json_extract(m.data, '$.cost') AS cost,
    json_extract(m.data, '$.tokens') AS tokens
    FROM session_message m JOIN session_v2 s ON s.id = m.session_id
    WHERE m.type = 'assistant' AND json_valid(m.data)
      AND json_type(m.data, '$.tokens') = 'object'`;
  const result = spawnSync("sqlite3", ["-readonly", "-json", db, query], {
    encoding: "utf8", timeout: 10000, maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0 || !result.stdout) return empty;
  let rows;
  try { rows = JSON.parse(result.stdout); } catch { return empty; }

  const sessions = new Map();
  for (const row of rows) {
    // SQLite versions differ in whether nested JSON is returned as text.
    const tokens = typeof row.tokens === "string" ? JSON.parse(row.tokens) : row.tokens;
    const tok = {
      in: num(tokens.input),
      out: num(tokens.output) + num(tokens.reasoning),
      cr: num(tokens.cache?.read),
      cw: num(tokens.cache?.write),
    };
    if (!tokSum(tok) || !Number.isFinite(row.time_created)) continue;
    if (!sessions.has(row.id)) {
      sessions.set(row.id, {
        agent: "opencode", id: row.id, rawCwd: row.directory || "/", title: row.title, events: [],
      });
    }
    const model = typeof row.model === "string" && row.model ? row.model : "unknown";
    const reported = Number.isFinite(row.cost);
    const cost = reported ? row.cost : estimateCost(model, tok);
    sessions.get(row.id).events.push({
      ts: row.time_created, model, sub: Boolean(row.parent_id), ...tok, cost, est: !reported && cost !== null,
    });
  }
  return { sessions: [...sessions.values()], files: 1, lines: rows.length };
}

// ------------------------------------------------------------------ Transcripts: Antigravity

function readAgyMetadata(appDir) {
  const dbPath = path.join(appDir, "conversation_summaries.db");
  const meta = new Map();
  if (!fs.existsSync(dbPath)) return meta;
  const r = spawnSync(
    "sqlite3",
    [
      "-readonly",
      "-json",
      dbPath,
      "SELECT conversation_id, title, workspace_uris, parent_conversation_id, nesting_depth FROM conversation_summaries",
    ],
    { encoding: "utf8", timeout: 4000, maxBuffer: 8 * 1024 * 1024 },
  );
  if (r.error || r.status !== 0 || !r.stdout.trim()) return meta;
  try {
    const rows = JSON.parse(r.stdout);
    for (const row of Array.isArray(rows) ? rows : []) {
      if (!row?.conversation_id) continue;
      let project = null;
      if (typeof row.workspace_uris === "string" && row.workspace_uris) {
        try {
          const uris = JSON.parse(row.workspace_uris);
          if (Array.isArray(uris) && uris.length > 0) project = uriToPath(uris[0]);
        } catch {
          project = uriToPath(row.workspace_uris);
        }
      }
      meta.set(row.conversation_id, {
        title: typeof row.title === "string" && row.title.trim() ? row.title.trim() : null,
        project,
        sub: Boolean(row.parent_conversation_id) || Number(row.nesting_depth) > 0,
      });
    }
  } catch { /* ignore malformed sqlite json */ }
  return meta;
}

export function scanAntigravity(home) {
  const appDirs = [
    path.join(home, ".gemini", "antigravity-cli"),
    path.join(home, ".gemini", "antigravity"),
  ].filter(isDir);
  if (!appDirs.length) return { sessions: [], files: 0, lines: 0 };

  const sessions = [];
  const seenConv = new Set();
  let fileCount = 0;
  let lineCount = 0;

  for (const appDir of appDirs) {
    const brainRoot = path.join(appDir, "brain");
    if (!isDir(brainRoot)) continue;
    const metaMap = readAgyMetadata(appDir);

    let convDirs;
    try { convDirs = fs.readdirSync(brainRoot, { withFileTypes: true }); } catch { continue; }

    for (const d of convDirs) {
      if (!d.isDirectory()) continue;
      const convId = d.name;
      if (seenConv.has(convId)) continue;
      const logFile = path.join(brainRoot, convId, ".system_generated", "logs", "transcript.jsonl");
      if (!fs.existsSync(logFile)) continue;
      seenConv.add(convId);
      fileCount++;

      const meta = metaMap.get(convId) || { title: null, project: null, sub: false };
      const events = [];
      let fallbackCwd = meta.project;

      lineCount += readLines(logFile, (line) => {
        if (!line.includes('"PLANNER_RESPONSE"') && !line.includes('"input_tokens"')) return;
        let o;
        try { o = JSON.parse(line); } catch { return; }
        if (!o || typeof o !== "object" || o.type !== "PLANNER_RESPONSE") return;
        const ts = parseTimestamp(o.created_at);
        if (ts === null) return;
        const input = num(o.input_tokens);
        const cr = num(o.cache_read_tokens);
        const out = num(o.output_tokens) + num(o.thinking_tokens);
        if (input + cr + out === 0) return;
        const model = typeof o.model === "string" && o.model ? o.model : "unknown";
        const tok = { in: input, out, cr, cw: 0 };
        const cost = estimateCost(model, tok);
        events.push({ ts, model, sub: meta.sub, ...tok, cost, est: cost !== null });
      });

      if (events.length > 0) {
        sessions.push({
          agent: "antigravity",
          id: convId,
          rawCwd: fallbackCwd || "/",
          title: meta.title,
          events,
        });
      }
    }
  }

  return { sessions, files: fileCount, lines: lineCount };
}

// ------------------------------------------------------------------ Aggregation

// T3 can drive several providers. Join only their native IDs, never add a
// second set of counts from T3's usage samples or turns.
function t3Sessions(home) {
  const db = path.join(home, ".t3/userdata/statev2.sqlite");
  if (!fs.existsSync(db)) return new Set();
  const query = `SELECT driver, json_extract(payload_json, '$.nativeThreadRef.nativeId') AS id
    FROM orchestration_v2_projection_provider_threads
    WHERE json_valid(payload_json) AND id IS NOT NULL`;
  const result = spawnSync("sqlite3", ["-readonly", "-json", db, query], {
    encoding: "utf8", timeout: 3000, maxBuffer: 8 * 1024 * 1024,
  });
  if (result.status !== 0 || !result.stdout) return new Set();
  try {
    return new Set(JSON.parse(result.stdout).map(({ driver, id }) => `${driver}:${id}`));
  } catch { return new Set(); }
}

export function collect(opts) {
  const t0 = Date.now();
  const { home, state: stateDir, limits: limitsOnly, force, noAgy, agyCmd, now } = opts;

  const claudeLim = readClaudeLimits(home);
  const agyLim = readAgyLimits({ home, stateDir, force, noAgy, agyCmd, now, startedAt: t0 });

  if (limitsOnly) {
    const codexLim = readCodexLimitsFast(home);
    const limits = { claude: claudeLim, codex: codexLim, antigravity: agyLim };
    return {
      v: DOC_VERSION,
      at: now,
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
      limits,
      took: { ms: Date.now() - t0, limitsOnly: true },
    };
  }

  const claude = scanClaude(home);
  const codex = scanCodex(home);
  const agy = scanAntigravity(home);
  const scans = [claude, codex, agy, scanOpenCode(home)];
  const allSessions = scans.flatMap((scan) => scan.sessions);

  const t3 = t3Sessions(home);
  const wt = herdrWorktreesDir(home);
  const mapProject = createProjectMapper(
    allSessions.map((s) => s.rawCwd),
    wt,
  );

  const today = localParts(now).d;
  const hourlyFrom = dayShift(today, -(HOURLY_DAYS - 1));
  const rowMap = new Map();
  const sessionList = [];

  for (const s of allSessions) {
    const project = mapProject(s.rawCwd);
    const client = t3.has(`${s.agent}:${s.id}`) ? "t3" : s.client ?? s.agent;
    let sTok = 0;
    let sCost = 0;
    let sHasCost = false;
    let sEst = false;
    let sSubTok = 0;
    let first = Infinity;
    let last = -Infinity;
    const modelTotals = new Map();

    for (const ev of s.events) {
      const { d, h, hourStart } = localParts(ev.ts);
      const hour = d >= hourlyFrom ? h : null;
      const key = `${d}\u0001${hour === null ? "" : hourStart}\u0001${s.agent}\u0001${client}\u0001${project}\u0001${ev.model}\u0001${ev.sub ? 1 : 0}`;
      let row = rowMap.get(key);
      if (!row) {
        row = {
          d,
          h: hour,
          ...(hour === null ? {} : { t: hourStart }),
          agent: s.agent,
          client,
          project,
          model: ev.model,
          sub: ev.sub,
          n: 0,
          in: 0,
          out: 0,
          cr: 0,
          cw: 0,
          cost: null,
          est: false,
        };
        rowMap.set(key, row);
      }
      row.n += 1;
      row.in += ev.in;
      row.out += ev.out;
      row.cr += ev.cr;
      row.cw += ev.cw;
      if (ev.cost !== null) {
        row.cost = (row.cost ?? 0) + ev.cost;
        if (ev.est) row.est = true;
      }

      const t = tokSum(ev);
      sTok += t;
      if (ev.sub) sSubTok += t;
      if (ev.cost !== null) {
        sCost += ev.cost;
        sHasCost = true;
        if (ev.est) sEst = true;
      }
      if (ev.ts < first) first = ev.ts;
      if (ev.ts > last) last = ev.ts;
      modelTotals.set(ev.model, (modelTotals.get(ev.model) || 0) + t);
    }

    if (sTok > 0) {
      let topModel = "unknown";
      let topVal = -1;
      for (const [m, v] of modelTotals) if (v > topVal) { topVal = v; topModel = m; }
      sessionList.push({
        id: s.id,
        agent: s.agent,
        client,
        project,
        title: s.title,
        first,
        last,
        n: s.events.length,
        tok: sTok,
        cost: sHasCost ? round6(sCost) : null,
        est: sEst,
        model: topModel,
        sub: sTok > 0 ? Math.round((sSubTok / sTok) * 1000) / 1000 : 0,
      });
    }
  }

  const rows = [...rowMap.values()]
    .map((r) => ({ ...r, cost: r.cost === null ? null : round6(r.cost) }))
    .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : (a.t ?? -1) - (b.t ?? -1)));

  // Keep biggest sessions per agent + overall recent top sessions
  sessionList.sort((a, b) => b.tok - a.tok);
  const topSessions = sessionList.slice(0, TOP_SESSIONS);

  const doc = {
    v: DOC_VERSION,
    at: now,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    limits: {
      claude: claudeLim,
      codex: codex.limits ?? readCodexLimitsFast(home),
      antigravity: agyLim,
    },
    rows,
    sessions: topSessions,
    sessionCount: sessionList.length,
    took: {
      ms: Date.now() - t0,
      files: scans.reduce((sum, scan) => sum + scan.files, 0),
      lines: scans.reduce((sum, scan) => sum + scan.lines, 0),
    },
  };
  writeSnapshot(stateDir, doc);
  return doc;
}

// ------------------------------------------------------------------ entrypoint

const isMain = (() => {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
  }
})();
if (isMain) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
      console.log("Usage: node collect.mjs [--home <dir>] [--state <dir>|--no-state] [--limits] [--force] [--no-agy] [--pretty]");
      process.exit(0);
    }
    const doc = collect(opts);
    process.stdout.write(JSON.stringify(doc, null, opts.pretty ? 2 : 0) + "\n");
  } catch (e) {
    process.stderr.write(`collect.mjs: ${e.message}\n`);
    process.exit(1);
  }
}
