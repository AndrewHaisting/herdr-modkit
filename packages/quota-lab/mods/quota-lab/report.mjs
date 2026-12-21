import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { estimate } from "./estimate.mjs";

// Copies have sibling mods. Node resolves linked mods to their package directories.
const sibling = new URL("../agent-usage-gui/", import.meta.url);
const usage = fs.existsSync(sibling)
  ? sibling
  : new URL("../../../agent-usage-gui/mods/agent-usage-gui/", import.meta.url);
const {
  scanClaude, scanCodex, scanAntigravity, readClaudeLimits, readAgyLimits, recordHistory, parseArgs, readJson,
} = await import(new URL("collect.mjs", usage));
const { pools, readings, mergeHistory } = await import(new URL("quota-history.mjs", usage));

const WEEK = 7 * 86400000;

// Only inspect usage metadata. A provider ID alone cannot establish subscription ownership.
export function openCode(home, now) {
  const db = path.join(home, ".local/share/opencode/opencode.db");
  if (!fs.existsSync(db)) return [];
  const query = `SELECT json_extract(data,'$.model.providerID') AS provider,
    sum(coalesce(json_extract(data,'$.tokens.input'),0)) AS input,
    sum(coalesce(json_extract(data,'$.tokens.output'),0)) AS output,
    sum(coalesce(json_extract(data,'$.tokens.reasoning'),0)) AS reasoning,
    sum(coalesce(json_extract(data,'$.tokens.cache.read'),0)) AS reads,
    sum(coalesce(json_extract(data,'$.tokens.cache.write'),0)) AS writes
    FROM session_message WHERE type='assistant' AND json_type(data,'$.tokens')='object'
    AND time_created BETWEEN ${now-WEEK} AND ${now} GROUP BY provider`;
  const r = spawnSync("sqlite3", ["-readonly", "-json", db, query], { encoding: "utf8", timeout: 4000 });
  if (r.status !== 0) return null;
  return JSON.parse(r.stdout || "[]").map(row => ({
    name: "OpenCode · " + (row.provider || "unknown"),
    input: row.input, output: row.output + row.reasoning, cached: row.reads + row.writes,
  }));
}

export function report(opts) {
  const { home, state, now } = opts;
  const log = [];
  const codex = scanCodex(home, log);
  const limits = {
    claude: readClaudeLimits(home),
    codex: codex.limits,
    antigravity: readAgyLimits({ ...opts, stateDir: state }),
  };
  recordHistory(state, limits, now);
  const file = state && path.join(state, "quota-history.json");
  const saved = file && readJson(file);
  const current = readings(limits);
  const history = mergeHistory(saved, [...log, ...current], now);
  const events = { claude: [], codex: [], gemini: [], thirdParty: [] };
  for (const scan of [scanClaude(home), codex, scanAntigravity(home)]) {
    for (const session of scan.sessions) {
      for (const e of session.events) {
        if (e.ts < now - 4 * WEEK || e.ts > now) continue;
        const id = session.agent === "antigravity"
          ? (/gemini/i.test(e.model) ? "gemini" : "thirdParty") : session.agent;
        events[id].push(e);
      }
    }
  }
  const windows = [], usage = [];
  for (const [id, name] of pools) {
    const list = events[id].sort((a,b) => a.ts - b.ts);
    for (const window of ["fiveHour", "week"]) {
      const latest = current.find(r => r.id === id && r.window === window);
      const row = estimate(latest, history, list, now);
      if (row) windows.push({ name, window, ...row });
    }
    const recent = list.filter(e => e.ts >= now-WEEK);
    if (recent.length) usage.push({
      name, input: recent.reduce((s,e) => s + e.in, 0),
      output: recent.reduce((s,e) => s + e.out, 0),
      cached: recent.reduce((s,e) => s + e.cr + e.cw, 0),
    });
  }
  const oc = openCode(home, now);
  return { now, windows, usage: usage.concat(oc ?? []), openCodeError: !oc,
    agyError: Boolean(limits.antigravity?.error || limits.antigravity?.staleError) };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(report(parseArgs(process.argv.slice(2)))));
}
