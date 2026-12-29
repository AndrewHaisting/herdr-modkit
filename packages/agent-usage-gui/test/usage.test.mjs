import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";

import {
  collect,
  parseAgyUsageJson,
  estimateCost,
} from "../mods/agent-usage-gui/collect.mjs";
import {
  evaluateLimit,
  buildSidebarRows,
  buildSidebarPools,
  poolHeadroom,
  orderGlancePools,
  orderGlanceRows,
  fmtResetShort,
  windowTooltip,
  refreshTooltip,
  sidebarStatus,
  buildDialogRulers,
  fmtTokens,
  fmtMoney,
  WEEK_MS,
  FIVE_HOUR_MS,
  HOUR_MS,
} from "../mods/agent-usage-gui/pace.js";
import { buildQuotaWindows } from "../mods/agent-usage-gui/quota-windows.js";
import {
  prepareDoc,
  buildHeatmap,
  formatModelName,
} from "../mods/agent-usage-gui/reduce.js";
import { buildUsage } from "../mods/agent-usage-gui/usage-breakdown.js";

describe("standard model pricing", () => {
  it("prices input, cache reads, output and cache writes independently", () => {
    for (const [model, ...rates] of [
      ["gpt-6.3-astra", 8, 0.4, 40, 10],
      ["gpt-6.1-terra-high", 1, 0.05, 5, 1.25],
      ["gpt-6-sol", 2, 0.2, 10, 2.5],
      ["claude-opus-5-5-20261201", 4, 0.2, 20, 5],
      ["claude-sonnet-5-5", 2, 0.1, 10, 2.5],
      ["claude-sonnet-5", 2, 0.2, 10, 2.5],
      ["claude-haiku-4-5", 1, 0.1, 5, 1.25],
      ["claude-mythos-5-2", 8, 0.2, 40, 10],
      ["claude-mythos-5-1", 10, 0.25, 50, 12.5],
      ["claude-fable-5-1", 10, 0.25, 50, 12.5],
      ["gemini-4-neon-high", 3, 0.15, 15, 3.75],
      ["gemini-4-hydrogen-low", 1.5, 0.075, 7.5, 1.875],
      ["gemini-4-carbon", 4, 0.2, 20],
      ["gemini-4-argon-preview-high", 4, 0.2, 20],
    ]) {
      const fields = ["in", "cr", "out", "cw"];
      rates.forEach((rate, i) => {
        assert.equal(estimateCost(model, { [fields[i]]: 1e6 }), rate, model + " " + fields[i]);
      });
    }
  });

  it("counts cached prompt tokens but excludes output from the Haiku 5.5 threshold", () => {
    const model = "claude-haiku-5-5";
    assert.equal(estimateCost(model, { in: 90000, cr: 10000, out: 1000 }), 0.0096);
    assert.equal(estimateCost(model, { in: 90000, cr: 10000, cw: 1, out: 1000 }), 0.048000625);
  });
});

function mkTempHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "aug-test-"));
}

function writeFile(p, content) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content, "utf8");
}

describe("collect.mjs", () => {
  it("attributes native sessions to T3 once, keeping CLI usage in the same hour separate", (t) => {
    const home = mkTempHome();
    t.after(() => fs.rmSync(home, { recursive: true, force: true }));
    const now = Date.now();
    const timestamp = new Date(now).toISOString();
    for (const [id, originator, input_tokens] of [["a", "T3 Code", 10], ["b", "codex-tui", 20]]) {
      writeFile(path.join(home, ".codex/sessions", id + ".jsonl"), [
        { type: "session_meta", payload: { id, originator, model: "gpt-6.3-astra" } },
        { timestamp, type: "event_msg", payload: { type: "token_count", info: { last_token_usage: { input_tokens } } } },
      ].map((o) => JSON.stringify(o)).join("\n"));
    }
    writeFile(path.join(home, ".claude/projects/app/b.jsonl"), JSON.stringify({
      timestamp, type: "assistant", message: { id: "msg", model: "claude-opus", usage: { input_tokens: 30 } },
    }));
    const scan = () => collect({ home, noAgy: true, now });
    const totals = (doc) => buildUsage(prepareDoc(doc), "day", "client").groups.map((g) => [g.key, g.T]);
    assert.deepEqual(totals(scan()), [["t3", 10], ["claude", 30], ["codex", 20]]);
    const db = path.join(home, ".t3/userdata/statev2.sqlite");
    fs.mkdirSync(path.dirname(db), { recursive: true });
    const result = spawnSync("sqlite3", [db, `
      CREATE TABLE orchestration_v2_projection_provider_threads(driver TEXT, payload_json TEXT);
      INSERT INTO orchestration_v2_projection_provider_threads VALUES
        ('codex','{"nativeThreadRef":{"nativeId":"a"}}'),
        ('claude','{"nativeThreadRef":{"nativeId":"b"}}');`]);
    assert.equal(result.status, 0, String(result.stderr));
    const doc = scan();
    assert.deepEqual(totals(doc), [["t3", 40], ["codex", 20]]);
    assert.equal(doc.sessionCount, 3);
    assert.equal(doc.sessions.filter((s) => s.client === "t3").length, 2);
  });

  it("parses agy usage --json for Gemini and 3P groups", () => {
    const now = Date.parse("2026-12-10T20:00:00Z");
    const sample = {
      status: "SUCCESS",
      command: {
        name: "usage",
        data: {
          groups: [
            {
              name: "Gemini Models",
              buckets: [
                {
                  id: "gemini-weekly",
                  window: "weekly",
                  remaining_fraction: 0.974,
                  reset_time: "2026-12-17T20:47:13Z",
                },
                {
                  id: "gemini-5h",
                  window: "5h",
                  remaining_fraction: 0.926,
                  reset_time: "2026-12-11T01:47:13Z",
                },
              ],
            },
            {
              name: "Claude and GPT models",
              buckets: [
                { id: "3p-weekly", window: "weekly", remaining_fraction: 1 },
                { id: "3p-5h", window: "5h", remaining_fraction: 1 },
              ],
            },
          ],
        },
      },
    };
    const res = parseAgyUsageJson(sample, now);
    assert.equal(res.at, now);
    assert.equal(res.gemini.week.pct, 2.6);
    assert.equal(res.gemini.fiveHour.pct, 7.4);
    assert.equal(res.gemini.week.resets, Date.parse("2026-12-17T20:47:13Z"));
    assert.equal(res.thirdParty.week.pct, 0);
    assert.equal(res.thirdParty.week.resets, null);
  });

  it("collects Claude, Codex, and Antigravity transcripts + quotas together", () => {
    const home = mkTempHome();
    const now = Date.parse("2026-12-10T20:50:00Z");
    try {
      // 1. Claude statusline cache + transcript (including duplicate streamed chunk)
      writeFile(
        path.join(home, ".claude", "statusline", ".usage-cache.json"),
        JSON.stringify({
          fiveHour: 45,
          fiveHourResets: now + 2 * HOUR_MS,
          sevenDay: 22,
          sevenDayResets: now + 4 * 24 * HOUR_MS,
        }),
      );
      writeFile(
        path.join(home, ".claude", "projects", "-Users-me-projA", "sess1.jsonl"),
        [
          JSON.stringify({ type: "ai-title", aiTitle: "Fix auth flow" }),
          JSON.stringify({
            type: "assistant",
            timestamp: "2026-12-10T19:10:00Z",
            cwd: "/Users/me/projA",
            message: {
              id: "msg_1",
              model: "claude-opus-5-5",
              usage: { input_tokens: 1000, output_tokens: 100, cache_read_input_tokens: 5000, cache_creation_input_tokens: 200 },
            },
          }),
          // Updated streamed chunk for same msg_1 — must overwrite, not double-count
          JSON.stringify({
            type: "assistant",
            timestamp: "2026-12-10T19:10:02Z",
            cwd: "/Users/me/projA",
            message: {
              id: "msg_1",
              model: "claude-opus-5-5",
              usage: { input_tokens: 1000, output_tokens: 400, cache_read_input_tokens: 5000, cache_creation_input_tokens: 200 },
            },
          }),
          JSON.stringify({
            type: "cost-state",
            totalCostUSD: 0.42,
            modelUsage: { "claude-opus-5-5": { costUSD: 0.42 } },
          }),
        ].join("\n") + "\n",
      );

      // 2. Codex session with rate_limits + token_count (including duplicate total_tokens)
      writeFile(
        path.join(home, ".codex", "sessions", "2026", "12", "10", "rollout-1.jsonl"),
        [
          JSON.stringify({
            timestamp: "2026-12-10T18:00:00Z",
            type: "session_meta",
            payload: { id: "codex-1", cwd: "/Users/me/projB", model: "gpt-5.4" },
          }),
          JSON.stringify({
            timestamp: "2026-12-10T18:05:00Z",
            type: "event_msg",
            payload: {
              type: "token_count",
              info: {
                total_token_usage: { total_tokens: 3000 },
                last_token_usage: { input_tokens: 2500, cached_input_tokens: 1000, output_tokens: 500 },
              },
              rate_limits: {
                plan_type: "plus",
                primary: { used_percent: 18, resets_at: Math.floor((now + 3 * HOUR_MS) / 1000), window_minutes: 300 },
                secondary: { used_percent: 31, resets_at: Math.floor((now + 5 * 24 * HOUR_MS) / 1000), window_minutes: 10080 },
              },
            },
          }),
          // Duplicate total_tokens should be skipped
          JSON.stringify({
            timestamp: "2026-12-10T18:05:01Z",
            type: "event_msg",
            payload: {
              type: "token_count",
              info: {
                total_token_usage: { total_tokens: 3000 },
                last_token_usage: { input_tokens: 2500, cached_input_tokens: 1000, output_tokens: 500 },
              },
            },
          }),
        ].join("\n") + "\n",
      );

      // 3. Antigravity transcript + sqlite metadata + fake agy quota CLI
      const convId = "conv-1234";
      writeFile(
        path.join(home, ".gemini", "antigravity-cli", "brain", convId, ".system_generated", "logs", "transcript.jsonl"),
        [
          JSON.stringify({
            step_index: 0,
            type: "USER_INPUT",
            created_at: "2026-12-10T20:00:00Z",
          }),
          JSON.stringify({
            step_index: 1,
            type: "PLANNER_RESPONSE",
            created_at: "2026-12-10T20:01:00Z",
            model: "gemini-4-neon-high",
            input_tokens: 12000,
            cache_read_tokens: 8000,
            output_tokens: 600,
          }),
        ].join("\n") + "\n",
      );
      const dbPath = path.join(home, ".gemini", "antigravity-cli", "conversation_summaries.db");
      const sql = `CREATE TABLE conversation_summaries (conversation_id text, title text, workspace_uris text, parent_conversation_id text, nesting_depth integer);
INSERT INTO conversation_summaries VALUES ('${convId}', 'Build usage mod', '["file:///Users/me/herdr-modkit"]', '', 0);`;
      const sr = spawnSync("sqlite3", [dbPath, sql], { encoding: "utf8" });
      assert.equal(sr.status, 0);

      const fakeAgy = path.join(home, "fake-agy.mjs");
      writeFile(
        fakeAgy,
        `process.stdout.write(JSON.stringify({ command: { name: "usage", data: { groups: [
          { name: "Gemini Models", buckets: [
            { id: "gemini-weekly", window: "weekly", remaining_fraction: 0.95, reset_time: "2026-12-17T20:00:00Z" },
            { id: "gemini-5h", window: "5h", remaining_fraction: 0.88, reset_time: "2026-12-11T01:00:00Z" }
          ]},
          { name: "Claude and GPT models", buckets: [
            { id: "3p-weekly", window: "weekly", remaining_fraction: 1 }
          ]}
        ]}}}));`,
      );

      const doc = collect({
        home,
        state: null,
        limits: false,
        force: true,
        noAgy: false,
        agyCmd: ["node", fakeAgy],
        now,
      });

      // Limits
      assert.equal(doc.limits.claude.week.pct, 22);
      assert.equal(doc.limits.codex.week.pct, 31);
      assert.equal(doc.limits.codex.plan, "plus");
      assert.equal(doc.limits.antigravity.gemini.week.pct, 5);
      assert.equal(doc.limits.antigravity.gemini.fiveHour.pct, 12);
      assert.equal(doc.limits.antigravity.thirdParty.week.pct, 0);

      // Rows
      assert.equal(doc.rows.length, 3);
      const cRow = doc.rows.find((r) => r.agent === "claude");
      assert.equal(cRow.out, 400); // deduped
      assert.equal(cRow.cost, 0.42);
      assert.equal(cRow.project, "/Users/me/projA");

      const xRow = doc.rows.find((r) => r.agent === "codex");
      assert.equal(xRow.in, 1500); // 2500 - 1000 cached
      assert.equal(xRow.cr, 1000);
      assert.equal(xRow.out, 500);

      const aRow = doc.rows.find((r) => r.agent === "antigravity");
      assert.equal(aRow.in, 12000);
      assert.equal(aRow.cr, 8000);
      assert.equal(aRow.out, 600);
      assert.equal(aRow.model, "gemini-4-neon-high");
      assert.equal(aRow.project, "/Users/me/herdr-modkit");

      // Sessions
      const agySess = doc.sessions.find((s) => s.agent === "antigravity");
      assert.equal(agySess.title, "Build usage mod");
      assert.equal(agySess.tok, 20600);
      assert.ok(estimateCost("gemini-4-neon-high", { in: 12000, cr: 8000, out: 600, cw: 0 }) > 0);
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  });

  it("keeps 28 complete days and distinguishes repeated local hours", () => {
    const home = mkTempHome();
    const previousTZ = process.env.TZ;
    process.env.TZ = "America/Chicago";
    try {
      const timestamps = ["2026-10-04T12:00:00-05:00", "2026-10-05T12:00:00-05:00",
        "2026-11-01T01:15:00-05:00", "2026-11-01T01:15:00-06:00"];
      writeFile(path.join(home, ".claude", "projects", "project", "session.jsonl"),
        timestamps.map((timestamp, i) => JSON.stringify({
          type: "assistant", timestamp, cwd: "/Users/test/project",
          message: { id: `msg-${i}`, model: "claude-opus-5-5", usage: { output_tokens: 100 } },
        })).join("\n"));
      const doc = collect({ home, noState: true, noAgy: true, now: Date.parse("2026-11-02T12:00:00-06:00") });
      assert.equal(doc.rows[0].h, null);
      assert.equal(doc.rows[1].h, 12);
      const recent = prepareDoc(doc).rows.slice(-2);
      assert.equal(recent[1].t - recent[0].t, HOUR_MS);
    } finally {
      if (previousTZ === undefined) delete process.env.TZ;
      else process.env.TZ = previousTZ;
      fs.rmSync(home, { recursive: true, force: true });
    }
  });

  it("outputs JSON when executed through a symlinked mod directory", () => {
    const tmp = mkTempHome();
    try {
      const target = path.resolve("packages/agent-usage-gui/mods/agent-usage-gui");
      const linkDir = path.join(tmp, "linked-mod");
      fs.symlinkSync(target, linkDir);
      const r = spawnSync("node", [path.join(linkDir, "collect.mjs"), "--home", tmp, "--no-state", "--limits", "--no-agy"], {
        encoding: "utf8",
        timeout: 5000,
      });
      assert.equal(r.status, 0);
      const doc = JSON.parse(r.stdout);
      assert.equal(doc.v, 1);
      assert.equal(doc.took.limitsOnly, true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("pace.js", () => {
  it("hides Antigravity 3P in sidebar when 0% and shows it when > 0%", () => {
    const now = Date.parse("2026-12-10T20:00:00Z");
    const baseLimits = {
      claude: { at: now, week: { pct: 14, resets: now + 5 * 24 * HOUR_MS }, fiveHour: { pct: 30, resets: now + 3 * HOUR_MS } },
      codex: { at: now, plan: "plus", week: { pct: 20, resets: now + 4 * 24 * HOUR_MS }, short: null },
      antigravity: {
        at: now,
        gemini: { week: { pct: 3, resets: now + 6 * 24 * HOUR_MS }, fiveHour: { pct: 7, resets: now + 4 * HOUR_MS } },
        thirdParty: { week: { pct: 0, resets: null }, fiveHour: { pct: 0, resets: null } },
      },
    };

    const rowsZero = buildSidebarRows(baseLimits, now);
    assert.deepEqual(rowsZero.map((r) => r.id), ["claude", "codex", "agy-gemini"]);

    // Dialog still shows 3P weekly as subdued when 0%
    const dialogZero = buildDialogRulers(baseLimits, now);
    const tpCard = dialogZero.find((r) => r.id === "agy-3p-week");
    assert.ok(tpCard);
    assert.equal(tpCard.subdued, true);
    const quotaPool = buildQuotaWindows({ now, limits: baseLimits, rows: [] }).find(r => r.id === "agy-3p");
    assert.equal(quotaPool.subdued, true);
    assert.equal(quotaPool.fiveHour.pct, 0);

    // When 3P > 0%, sidebar includes it too
    const activeLimits = structuredClone(baseLimits);
    activeLimits.antigravity.thirdParty.week = { pct: 12, resets: now + 6 * 24 * HOUR_MS };
    const rowsUsed = buildSidebarRows(activeLimits, now);
    assert.deepEqual(rowsUsed.map((r) => r.id), ["claude", "codex", "agy-gemini", "agy-3p"]);
  });

  it("builds sidebar pools with both windows, 3P visibility, and stale flags", () => {
    const now = Date.parse("2026-12-10T20:00:00Z");
    const limits = {
      claude: { at: now, week: { pct: 14, resets: now + 5 * 24 * HOUR_MS }, fiveHour: { pct: 30, resets: now + 3 * HOUR_MS } },
      codex: { at: now, week: { pct: 20, resets: now + 4 * 24 * HOUR_MS }, short: null },
      antigravity: {
        at: now,
        gemini: { week: { pct: 3, resets: now + 6 * 24 * HOUR_MS }, fiveHour: { pct: 7, resets: now + 4 * HOUR_MS } },
        thirdParty: { week: { pct: 0, resets: null }, fiveHour: { pct: 0, resets: null } },
      },
    };

    const pools = buildSidebarPools(limits, now);
    assert.deepEqual(pools.map((p) => p.id), ["claude", "codex", "agy-gemini"]);
    assert.deepEqual(pools.map((p) => p.id), buildSidebarRows(limits, now).map((r) => r.id));
    const [claude, codex, agy] = pools;
    assert.equal(claude.short.pct, 30);
    assert.equal(claude.week.pct, 14);
    assert.equal(claude.short.windowMs, FIVE_HOUR_MS);
    assert.equal(claude.stale, false);
    assert.equal(codex.short, null);
    assert.equal(codex.week.pct, 20);
    assert.equal(agy.label, "AGY");
    assert.equal(agy.agent, "antigravity");

    // 3P shown once used; Codex short uses its own window length.
    const used = structuredClone(limits);
    used.antigravity.thirdParty.fiveHour = { pct: 5, resets: now + 2 * HOUR_MS };
    used.codex.short = { pct: 10, resets: now + HOUR_MS, windowMs: 2 * HOUR_MS };
    const usedPools = buildSidebarPools(used, now);
    assert.deepEqual(usedPools.map((p) => p.id), ["claude", "codex", "agy-gemini", "agy-3p"]);
    assert.equal(usedPools[1].short.windowMs, 2 * HOUR_MS);
    assert.equal(usedPools[1].short.evenPct, 50);
    assert.equal(usedPools[3].short.pct, 5);
    assert.equal(usedPools[3].week.pct, 0);

    // Stale: Claude older than 6h, Antigravity staleError marks both AGY pools.
    const stale = structuredClone(used);
    stale.claude.at = now - 7 * HOUR_MS;
    stale.antigravity.staleError = "boom";
    const stalePools = buildSidebarPools(stale, now);
    assert.deepEqual(stalePools.map((p) => p.stale), [true, false, true, true]);

    assert.deepEqual(buildSidebarPools(null, now), []);
    assert.deepEqual(buildSidebarPools({ claude: { at: now } }, now), []);
  });

  it("formats short reset labels", () => {
    const now = Date.parse("2026-12-10T20:00:00Z");
    assert.equal(fmtResetShort(now + 2 * HOUR_MS + 27 * 60_000, now), "2h 27m");
    assert.equal(fmtResetShort(now + 34 * 60_000, now), "34m");
    assert.equal(fmtResetShort(now + 4 * HOUR_MS, now), "4h");
    const later = now + 3 * 24 * HOUR_MS;
    const d = new Date(later);
    const clock = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    assert.equal(fmtResetShort(later, now), `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()]} ${clock}`);
    assert.equal(fmtResetShort(null, now), "—");
    assert.equal(fmtResetShort(now - 1000, now), "reset");
  });

  it("flags a window whose reset already passed as expired", () => {
    const now = Date.parse("2026-12-11T06:26:00Z");
    const ev = evaluateLimit(45, now - 6 * 60_000, FIVE_HOUR_MS, now);
    assert.equal(ev.expired, true);
    assert.equal(ev.resets, null);
    assert.equal(ev.evenPct, null);
    assert.match(ev.words, /window reset/);
    assert.match(windowTooltip("Claude", "5h", ev, now), /window reset · 45% was the last reading/);
    assert.equal(evaluateLimit(45, now + HOUR_MS, FIVE_HOUR_MS, now).expired, false);
    assert.equal(evaluateLimit(45, null, FIVE_HOUR_MS, now).expired, false);
  });

  it("builds per-window sidebar tooltips", () => {
    const now = Date.parse("2026-12-10T20:00:00Z");
    const resets = now + 2 * HOUR_MS;
    const ev = evaluateLimit(40, resets, FIVE_HOUR_MS, now);
    const d = new Date(resets);
    const clock = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    assert.equal(windowTooltip("Claude", "5h", ev, now), `Claude 5h · 40% used · even pace 60% · ~67% at reset · resets ${clock}`);
    assert.match(windowTooltip("Claude", "7d", evaluateLimit(10, now + 3 * 24 * HOUR_MS, WEEK_MS, now), now), /resets (Sun|Mon|Tue|Wed|Thu|Fri|Sat) \d\d:\d\d$/);
    assert.equal(windowTooltip("Codex", "5h", evaluateLimit(12, null, FIVE_HOUR_MS, now), now), "Codex 5h · 12% used");
    assert.equal(windowTooltip("Codex", "5h", null, now), "Codex 5h · no data");
  });

  it("builds sidebar refresh button tooltips", () => {
    const now = Date.parse("2026-12-10T20:00:00Z");
    assert.equal(refreshTooltip(now - 120_000, now, true), "Refreshing usage…");
    assert.equal(refreshTooltip(0, now, true), "Refreshing usage…");
    assert.equal(refreshTooltip(now - 20_000, now, false), "Refresh usage limits · updated just now");
    assert.equal(refreshTooltip(now - 2 * 60_000, now, false), "Refresh usage limits · updated 2m ago");
    assert.equal(refreshTooltip(0, now, false), "Refresh usage limits");
    assert.equal(refreshTooltip(null, now, false), "Refresh usage limits");
  });

  it("formats sidebar status text for idle and refreshing states", () => {
    const now = Date.parse("2026-12-10T20:00:00Z");
    assert.equal(sidebarStatus(now - 20_000, now, false), "just now");
    assert.equal(sidebarStatus(now - 60_000, now, false), "1m ago");
    assert.equal(sidebarStatus(now - 5 * 60_000, now, false), "5m ago");
    assert.equal(sidebarStatus(now - 7 * 60_000, now, false), "7m ago");
    assert.equal(sidebarStatus(now - 3 * HOUR_MS, now, false), "3h ago");
    assert.equal(sidebarStatus(0, now, false), "");
    assert.equal(sidebarStatus(null, now, false), "");
    assert.equal(sidebarStatus(now - 20_000, now, true), "Refreshing…");
    assert.equal(sidebarStatus(0, now, true), "Refreshing…");
    assert.equal(sidebarStatus(null, now, true), "Refreshing…");
    assert.equal(refreshTooltip(now - 30_000, now, false), "Refresh usage limits · updated just now");
    assert.equal(refreshTooltip(now - 30_000, now, true), "Refreshing usage…");
  });

  it("evaluates pace levels and formats tokens/money", () => {
    const now = Date.parse("2026-12-10T20:00:00Z");
    const ok = evaluateLimit(15, now + 5 * 24 * HOUR_MS, WEEK_MS, now);
    assert.equal(ok.level, "ok");

    const hot = evaluateLimit(95, now + 4 * HOUR_MS, FIVE_HOUR_MS, now);
    assert.equal(hot.level, "hot");

    const out = evaluateLimit(100, now + 2 * HOUR_MS, FIVE_HOUR_MS, now);
    assert.equal(out.level, "out");

    assert.equal(fmtTokens(1_540_000), "1.5M");
    assert.equal(fmtTokens(42_000), "42k");
    assert.equal(fmtMoney(12.4, true), "≈$12");
    assert.equal(fmtMoney(3.45, false), "$3.45");
  });
});

describe("glance ordering", () => {
  const win = (pct, evenPct, extra = {}) => ({ pct, evenPct, expired: false, ...extra });
  const pool = (id, short, week, stale = false) => ({ id, short, week, stale });
  const ids = (list) => list.map((p) => p.id);

  it("scores a pool by its tighter window", () => {
    assert.deepEqual(poolHeadroom(pool("claude", win(50, 30), win(20, 40))), { tier: 0, headroom: -20 });
  });

  it("counts a reset window as fresh and skips windows without a reset", () => {
    assert.deepEqual(poolHeadroom(pool("claude", win(80, null, { expired: true }), win(10, 30))), { tier: 0, headroom: 0 });
    assert.deepEqual(poolHeadroom(pool("codex", win(40, null), win(10, 30))), { tier: 0, headroom: 20 });
    assert.deepEqual(poolHeadroom(pool("codex", win(40, null), null)), { tier: 1, headroom: null });
  });

  it("marks a pool out when a live window is exhausted, and shifts stale pools down", () => {
    assert.deepEqual(poolHeadroom(pool("codex", win(100, 50), win(5, 60))), { tier: 2, headroom: null });
    assert.deepEqual(poolHeadroom(pool("codex", win(100, null, { expired: true }), win(5, 60))), { tier: 0, headroom: 0 });
    assert.equal(poolHeadroom(pool("agy-gemini", null, win(5, 45), true)).tier, 3);
  });

  it("puts the pool furthest under pace first", () => {
    const pools = [pool("claude", null, win(25, 20)), pool("codex", null, win(12, 30)), pool("agy-gemini", null, win(26, 30))];
    assert.deepEqual(ids(orderGlancePools(pools)), ["codex", "agy-gemini", "claude"]);
  });

  it("keeps the previous order on a near-tie and swaps on a clear lead", () => {
    const tie = [pool("claude", null, win(20, 30)), pool("codex", null, win(18, 30))];
    assert.deepEqual(ids(orderGlancePools(tie, ["claude", "codex"])), ["claude", "codex"]);
    const lead = [pool("claude", null, win(20, 30)), pool("codex", null, win(14, 30))];
    assert.deepEqual(ids(orderGlancePools(lead, ["claude", "codex"])), ["codex", "claude"]);
    // Strict sort with no previous order, even within the margin.
    assert.deepEqual(ids(orderGlancePools(tie)), ["codex", "claude"]);
  });

  it("sinks out and stale pools", () => {
    const pools = [
      pool("claude", win(100, 40), win(30, 40)),
      pool("codex", null, win(40, 30)),
      pool("agy-gemini", null, win(5, 45), true),
    ];
    assert.deepEqual(ids(orderGlancePools(pools)), ["codex", "claude", "agy-gemini"]);
    assert.deepEqual(ids(orderGlancePools(pools, ["agy-gemini", "claude", "codex"])), ["codex", "claude", "agy-gemini"]);
  });

  it("appends new pools in canonical order before ordering, and drops missing ones", () => {
    const pools = [pool("claude", null, win(20, 30)), pool("codex", null, win(20, 30)), pool("agy-3p", null, win(21, 30))];
    assert.deepEqual(ids(orderGlancePools(pools, ["codex", "gone"])), ["codex", "claude", "agy-3p"]);
  });

  it("swaps only when the lead is strictly greater than the margin", () => {
    const at = (gap) => [pool("claude", null, win(20, 30)), pool("codex", null, win(20 - gap, 30))];
    assert.deepEqual(ids(orderGlancePools(at(3), ["claude", "codex"])), ["claude", "codex"]);
    assert.deepEqual(ids(orderGlancePools(at(3.1), ["claude", "codex"])), ["codex", "claude"]);
  });

  it("breaks exact ties in canonical order and keeps sub-tiers apart", () => {
    const tied = [pool("agy-gemini", null, win(10, 20)), pool("codex", null, win(10, 20)), pool("claude", null, win(10, 20))];
    assert.deepEqual(ids(orderGlancePools(tied)), ["claude", "codex", "agy-gemini"]);
    const mixed = [
      pool("claude", null, win(10, null)), // unknown
      pool("codex", win(100, 40), null), // out
      pool("agy-gemini", null, win(10, null), true), // stale unknown
      pool("agy-3p", null, win(50, 20)), // known, far over pace
    ];
    assert.deepEqual(ids(orderGlancePools(mixed)), ["agy-3p", "claude", "codex", "agy-gemini"]);
    assert.deepEqual(ids(orderGlancePools(mixed, ["agy-gemini", "codex", "claude", "agy-3p"])), ["agy-3p", "claude", "codex", "agy-gemini"]);
  });

  it("sorts strictly when no previous id survives", () => {
    const tie = [pool("claude", null, win(20, 30)), pool("codex", null, win(18, 30))];
    assert.deepEqual(ids(orderGlancePools(tie, ["gone"])), ["codex", "claude"]);
  });

  it("orders rail rows by the pool order", () => {
    const rows = [{ id: "claude" }, { id: "codex" }, { id: "agy-gemini" }];
    assert.deepEqual(ids(orderGlanceRows(rows, ["agy-gemini", "claude", "codex"])), ["agy-gemini", "claude", "codex"]);
    assert.deepEqual(ids(orderGlanceRows(rows, [])), ["claude", "codex", "agy-gemini"]);
  });
});

describe("reduce.js", () => {
  it("totals rows, names models, and builds the heatmap", () => {
    const now = Date.parse("2026-12-10T20:00:00Z");
    const doc = {
      v: 1,
      at: now,
      limits: {},
      rows: [
        { d: "2026-12-10", h: 14, agent: "claude", project: "/Users/me/repos/app", model: "claude-opus-5-5", sub: false, n: 5, in: 10000, out: 2000, cr: 50000, cw: 1000, cost: 1.5, est: false },
        { d: "2026-12-10", h: 15, agent: "antigravity", project: "/Users/me/repos/app", model: "gemini-4-neon-high", sub: false, n: 3, in: 20000, out: 1000, cr: 10000, cw: 0, cost: 0.07, est: true },
        { d: "2026-12-09", h: 11, agent: "codex", project: "/Users/me/repos/other", model: "gpt-5.4-mini", sub: false, n: 2, in: 5000, out: 500, cr: 0, cw: 0, cost: 0.01, est: true },
      ],
    };

    const data = prepareDoc(doc);
    assert.deepEqual(data.rows.map((r) => r.T), [63000, 31000, 5500]);
    assert.equal(Object.keys(data.projects).length, 2);

    assert.equal(formatModelName("claude-opus-5-5"), "Opus 5.5");
    assert.equal(formatModelName("gpt-5.4-mini"), "GPT-5.4 Mini");
    assert.equal(formatModelName("gemini-4-neon-high"), "Gemini 4 Neon (High)");

    const hm = buildHeatmap(data);
    assert.equal(hm.activeDays, 2);
    assert.equal(hm.streak, 2);
  });
});

describe("collect.mjs state lock and snapshot", () => {
  const COLLECT = path.resolve("packages/agent-usage-gui/mods/agent-usage-gui/collect.mjs");

  // A fake `agy` that takes ~delay ms and appends one line to `<home>/agy-calls` per invocation.
  function fakeAgy(home, delay = 0) {
    const calls = path.join(home, "agy-calls");
    const script = path.join(home, "fake-agy.mjs");
    writeFile(
      script,
      `import fs from "node:fs";
      fs.appendFileSync(${JSON.stringify(calls)}, "x\\n");
      setTimeout(() => process.stdout.write(JSON.stringify({ command: { data: { groups: [
        { name: "Gemini Models", buckets: [
          { id: "gemini-weekly", window: "weekly", remaining_fraction: 0.9 },
          { id: "gemini-5h", window: "5h", remaining_fraction: 0.8 }
        ]}
      ]}}})), ${delay});`,
    );
    return {
      cmd: JSON.stringify(["node", script]),
      count: () => (fs.existsSync(calls) ? fs.readFileSync(calls, "utf8").split("\n").filter(Boolean).length : 0),
    };
  }

  function runAsync(args, env = {}) {
    return new Promise((resolve) => {
      const child = spawn("node", [COLLECT, ...args], { env: { ...process.env, ...env } });
      let stdout = "";
      child.stdout.on("data", (d) => { stdout += d; });
      child.on("close", (code) => resolve({ code, stdout }));
    });
  }

  it("two simultaneous forced polls call agy once and share the reading", async () => {
    const home = mkTempHome();
    try {
      const agy = fakeAgy(home, 600);
      const args = ["--home", home, "--limits", "--force", "--agy-cmd", agy.cmd];
      const [a, b] = await Promise.all([runAsync(args), runAsync(args)]);
      assert.equal(a.code, 0);
      assert.equal(b.code, 0);
      assert.equal(agy.count(), 1);
      const la = JSON.parse(a.stdout).limits.antigravity;
      const lb = JSON.parse(b.stdout).limits.antigravity;
      assert.deepEqual(la, lb);
      assert.equal(la.gemini.week.pct, 10);
      assert.ok(!fs.existsSync(path.join(home, ".local/state/agent-usage-gui/collect.lock")));
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  });

  it("takes over a stale lock left by a dead process", () => {
    const home = mkTempHome();
    try {
      const state = path.join(home, "state");
      const lockFile = path.join(state, "collect.lock");
      // A pid that has already exited.
      const dead = spawnSync("node", ["-e", "process.stdout.write(String(process.pid))"], { encoding: "utf8" });
      writeFile(lockFile, JSON.stringify({ pid: Number(dead.stdout), at: Date.now(), token: "old", purpose: "agy" }));
      const agy = fakeAgy(home);
      const r = spawnSync("node", [COLLECT, "--home", home, "--state", state, "--limits", "--force", "--agy-cmd", agy.cmd], {
        encoding: "utf8",
        timeout: 10_000,
      });
      assert.equal(r.status, 0);
      assert.equal(agy.count(), 1);
      assert.ok(fs.existsSync(path.join(state, "agy-quota.json")));
      assert.ok(!fs.existsSync(lockFile));
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  });

  it("a run blocked by a live holder returns the cache with staleError and never calls agy", () => {
    const home = mkTempHome();
    try {
      const state = path.join(home, "state");
      const lockFile = path.join(state, "collect.lock");
      const held = JSON.stringify({ pid: process.pid, at: Date.now(), token: "live", purpose: "agy" });
      writeFile(lockFile, held);
      writeFile(
        path.join(state, "agy-quota.json"),
        JSON.stringify({ at: Date.now() - 10 * 60_000, gemini: { name: "Gemini Models", week: { pct: 3 }, fiveHour: null }, thirdParty: null, error: null }),
      );
      const agy = fakeAgy(home);
      const r = spawnSync("node", [COLLECT, "--home", home, "--state", state, "--limits", "--agy-cmd", agy.cmd], {
        encoding: "utf8",
        timeout: 10_000,
        env: { ...process.env, AGENT_USAGE_LOCK_WAIT_MS: "300" },
      });
      assert.equal(r.status, 0);
      assert.equal(agy.count(), 0);
      const lim = JSON.parse(r.stdout).limits.antigravity;
      assert.equal(lim.gemini.week.pct, 3);
      assert.ok(lim.staleError);
      assert.equal(fs.readFileSync(lockFile, "utf8"), held); // the holder's lock is untouched
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  });

  it("a full run writes the snapshot it prints; --limits leaves it alone", () => {
    const home = mkTempHome();
    try {
      const state = path.join(home, "state");
      const snap = path.join(state, "snapshot.json");
      const r = spawnSync("node", [COLLECT, "--home", home, "--state", state, "--no-agy"], { encoding: "utf8", timeout: 10_000 });
      assert.equal(r.status, 0);
      assert.deepEqual(JSON.parse(fs.readFileSync(snap, "utf8")), JSON.parse(r.stdout));
      assert.equal(JSON.parse(r.stdout).v, 1);

      const before = fs.readFileSync(snap, "utf8");
      const l = spawnSync("node", [COLLECT, "--home", home, "--state", state, "--no-agy", "--limits"], { encoding: "utf8", timeout: 10_000 });
      assert.equal(l.status, 0);
      assert.equal(fs.readFileSync(snap, "utf8"), before);
      assert.ok(!fs.existsSync(path.join(state, "collect.lock")));
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  });

  it("an older run does not overwrite a newer snapshot", () => {
    const home = mkTempHome();
    try {
      const state = path.join(home, "state");
      const snap = path.join(state, "snapshot.json");
      const newer = JSON.stringify({ v: 1, at: Date.now() + 60_000, rows: [] });
      writeFile(snap, newer);
      const r = spawnSync("node", [COLLECT, "--home", home, "--state", state, "--no-agy", "--now", String(Date.now())], {
        encoding: "utf8",
        timeout: 10_000,
      });
      assert.equal(r.status, 0);
      assert.equal(JSON.parse(r.stdout).v, 1);
      assert.equal(fs.readFileSync(snap, "utf8"), newer);
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  });

  it("--no-state creates no lock, cache, or snapshot", () => {
    const home = mkTempHome();
    try {
      const agy = fakeAgy(home);
      const r = spawnSync("node", [COLLECT, "--home", home, "--no-state", "--agy-cmd", agy.cmd], { encoding: "utf8", timeout: 10_000 });
      assert.equal(r.status, 0);
      assert.equal(JSON.parse(r.stdout).limits.antigravity.gemini.week.pct, 10);
      assert.ok(!fs.existsSync(path.join(home, ".local")));
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  });
});

describe("OpenCode v2 usage", () => {
  it("counts assistant usage by session and model without assigning subscription quotas", (t) => {
    const home = mkTempHome();
    t.after(() => fs.rmSync(home, { recursive: true, force: true }));
    const now = Date.now();
    const db = path.join(home, ".local/share/opencode/opencode.db");
    fs.mkdirSync(path.dirname(db), { recursive: true });
    const data = JSON.stringify({
      model: { id: "gpt-6.3-astra", providerID: "openai" },
      tokens: { input: 20, output: 10, reasoning: 2, cache: { read: 40, write: 5 } },
      cost: 0,
    });
    const result = spawnSync("sqlite3", [db, `
      CREATE TABLE session_v2(id, directory, title, parent_id);
      CREATE TABLE session_message(session_id, type, time_created, data);
      INSERT INTO session_v2 VALUES ('s', '/projects/app', 'Review', 'parent');
      INSERT INTO session_message VALUES
        ('s', 'assistant', ${now}, '${data}'),
        ('s', 'assistant', ${now}, '{"model":{"id":"other"},"tokens":{"output":3},"cost":0.25}'),
        ('s', 'user', ${now}, '${data}'),
        ('s', 'assistant', ${now}, '{}'),
        ('s', 'assistant', ${now}, 'invalid');
    `], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    const doc = collect({ home, noAgy: true, now });
    assert.equal(doc.sessionCount, 1);
    assert.equal(doc.sessions[0].title, "Review");
    assert.equal(doc.sessions[0].sub, 1);
    assert.equal(doc.sessions[0].cost, 0.25);
    assert.equal(doc.limits.opencode, undefined);
    assert.equal(doc.sessions[0].tok, 80);
    assert.deepEqual(["in", "out", "cw", "cr"].map((k) => doc.rows.reduce((sum, r) => sum + r[k], 0)), [20, 15, 5, 40]);
    const [group] = buildUsage(prepareDoc(doc), "day", "client").groups;
    assert.equal(group.label, "OpenCode");
    assert.equal(group.T, 80);
  });

  it("tolerates an unreadable database", (t) => {
    const home = mkTempHome();
    t.after(() => fs.rmSync(home, { recursive: true, force: true }));
    writeFile(path.join(home, ".local/share/opencode/opencode.db"), "invalid");
    assert.equal(collect({ home, noAgy: true, now: Date.now() }).sessionCount, 0);
  });
});
