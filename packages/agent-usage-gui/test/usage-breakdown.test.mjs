import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { prepareDoc, projectOptions } from "../mods/agent-usage-gui/reduce.js";
import { buildUsage, companyOf, niceMax, segmentsOf } from "../mods/agent-usage-gui/usage-breakdown.js";

const now = new Date(2026, 11, 28, 15, 30).getTime();
const row = (d, agent, model, tokens, more = {}) =>
  ({ d, h: 12, agent, model, project: "/Users/me/repos/app", n: 1, in: tokens, out: 0, cr: 0, cw: 0, cost: 1, est: false, ...more });
const prep = (rows) => prepareDoc({ v: 1, at: now, rows, sessions: [] });
const sum = (list) => list.reduce((a, b) => a + b, 0);

describe("usage breakdown", () => {
  it("groups models by company whichever agent ran them", () => {
    assert.equal(companyOf("claude-opus-5-6", "opencode"), "anthropic");
    assert.equal(companyOf("gpt-oss-120b", "antigravity"), "openai");
    assert.equal(companyOf("gemini-4-neon-high", "antigravity"), "google");
    assert.equal(companyOf("unknown", "codex"), "openai");
    assert.equal(companyOf("kimi-k3", "opencode"), "other");
  });

  it("keeps bars, rows and totals in agreement for every breakdown and range", () => {
    const data = prep([
      row("2026-12-28", "claude", "claude-opus-5-6", 100),
      row("2026-12-28", "claude", "claude-haiku-5-5", 20),
      row("2026-12-27", "codex", "gpt-6.3-astra", 50),
      row("2026-12-01", "opencode", "kimi-k3", 7, { project: "/Users/me/repos/other" }),
      row("2026-06-01", "codex", "gpt-5.4-mini", 3, { h: null }),
    ]);
    for (const [range, total, slots] of [["day", 120, 24], ["week", 170, 7], ["month", 177, 30], ["all", 180, 31]]) {
      for (const by of ["model", "client"]) {
        const view = buildUsage(data, range, by);
        assert.equal(view.starts.length, slots, range);
        assert.equal(view.T, total, `${range} ${by}`);
        assert.equal(sum(view.values), total);
        for (const expanded of [new Set(), new Set(view.groups.map((g) => g.key))]) {
          const segments = segmentsOf(view.groups, expanded);
          assert.deepEqual(view.starts.map((_, i) => sum(segments.map((s) => s.values[i]))), view.values);
        }
      }
    }
  });

  it("averages over days before the range but not before the first recorded usage", () => {
    const data = prep([
      row("2026-12-21", "claude", "claude-opus-5-6", 70),
      row("2026-12-28", "claude", "claude-opus-5-6", 140),
    ]);
    const { average } = buildUsage(data, "week", "model");
    assert.equal(average[0], 35); // 21 and 22 Dec
    assert.equal(average[5], 10); // 21 to 27 Dec
    assert.equal(average[6], 20); // 22 to 28 Dec
    assert.deepEqual(buildUsage(data, "month", "model").average.slice(21, 23), [null, 70]);
  });

  it("folds T3 scratch threads into Other folders after named projects", () => {
    const data = prep([
      "/Users/me/.t3/scratch/2026-12-29-first-12345678",
      "/Users/me/.t3/scratch/2026-12-29-second-87654321/subdir",
      "/tmp/session",
      "/Users/me/repos/zebra",
      "/Users/me/repos/scratch",
    ].map((project) => row("2026-12-28", "codex", "gpt", 10, { project })));
    const options = projectOptions(data.projects);
    assert.deepEqual(options.map((o) => o.label), ["All projects", "scratch", "zebra", "Other folders"]);
    assert.equal(buildUsage(data, "week", "client", options.at(-1).id).T, 30);
  });

  it("combines T3 providers and filters totals and averages by project", () => {
    const data = prep([
      row("2026-12-28", "codex", "gpt-6.3-astra", 10, { client: "t3" }),
      row("2026-12-28", "claude", "claude-opus", 20, { client: "t3" }),
      row("2026-12-28", "codex", "gpt-6.3-astra", 40),
      row("2026-12-27", "claude", "claude-opus", 90, { project: "/Users/me/repos/other" }),
    ]);
    const view = buildUsage(data, "week", "client", "/Users/me/repos/app");
    assert.deepEqual(view.groups.map((g) => [g.label, g.T]), [["T3 Code", 30], ["Codex CLI", 40]]);
    assert.equal(view.cost, 3);
    assert.equal(view.average.at(-1), 70);
    assert.equal(buildUsage(data, "week", "model", "/Users/me/repos/app").T, 70);
    assert.equal(buildUsage(data, "week", "client").T, 160);
  });

  it("folds extra models together", () => {
    const data = prep(Array.from({ length: 8 }, (_, i) =>
      row("2026-12-28", "claude", `claude-opus-${i + 1}`, 100 - i)));
    const models = buildUsage(data, "month", "model").groups[0].children;
    assert.equal(models.length, 4);
    assert.equal(models.at(-1).label, "Other models");
  });

  it("keeps the current hour when a clock change repeats it", (t) => {
    const previous = process.env.TZ;
    t.after(() => { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous; });
    process.env.TZ = "America/Chicago";
    const at = Date.parse("2026-11-01T01:30:00-06:00");
    const hour = Date.parse("2026-11-01T01:00:00-06:00");
    const rows = [row("2026-11-01", "claude", "claude-opus-5-6", 100, { h: 1, t: hour })];
    const view = buildUsage(prepareDoc({ v: 1, at, rows }), "day", "model");
    assert.equal(view.starts.at(-1), hour);
    assert.equal(view.values.at(-1), 100);

    const now = Date.parse("2026-11-05T12:00:00-06:00");
    const old = [row("2026-09-01", "claude", "claude-opus-5-6", 1)];
    assert.equal(buildUsage(prepareDoc({ v: 1, at: now, rows: old }), "all", "model").unit, "day");
  });

  it("marks estimates per slot", () => {
    const view = buildUsage(prep([
      row("2026-12-27", "claude", "claude-opus-5-6", 1, { est: true }),
      row("2026-12-28", "claude", "claude-opus-5-6", 1),
    ]), "week", "client");
    for (const item of [view, view.groups[0]]) {
      assert.equal(item.est, true);
      assert.deepEqual(item.ests.slice(-2), [true, false]);
    }
  });

  it("keeps a model named other apart from the folded models", () => {
    const models = ["other", "alpha", "beta", "gamma", "delta"];
    const { children } = buildUsage(prep(models.map((m, i) => row("2026-12-28", "opencode", m, 50 - i))), "week", "model").groups[0];
    assert.deepEqual(children.map((m) => m.label), ["Other", "Alpha", "Beta", "Other models"]);
    assert.equal(new Set(children.map((m) => m.shade)).size, 4);
  });

  it("leaves the cost of unpriced usage unknown", () => {
    const view = buildUsage(prep([
      row("2026-12-28", "codex", "gpt-6.3-astra", 10),
      row("2026-12-28", "codex", "codex-auto-review", 5, { cost: null }),
    ]), "week", "model");
    assert.equal(view.cost, 1);
    assert.deepEqual(view.groups[0].children.map((m) => m.cost), [1, null]);
  });

  it("picks a round top gridline", () => {
    assert.deepEqual([0, 1, 23, 36, 99].map(niceMax), [1, 1, 30, 40, 100]);
  });
});
