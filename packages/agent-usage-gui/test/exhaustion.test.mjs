import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeSnapshot } from "../mods/agent-usage-gui/collect.mjs";
import { buildQuotaWindows } from "../mods/agent-usage-gui/quota-windows.js";

test("exhausted windows keep the first full reading until reset", t => {
  const dir = mkdtempSync(join(tmpdir(), "quota-window-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const start = Date.now();
  const sample = (at, resets) => {
    const limit = () => ({ pct: 100, resets });
    const doc = { at, limits: {
      claude: { at, fiveHour: limit(), week: limit() },
      codex: { at, short: limit(), week: limit() },
      antigravity: { at, gemini: { fiveHour: limit(), week: limit() } },
    }};
    assert.ok(writeSnapshot(dir, doc));
    return buildQuotaWindows({ now: at, rows: [], limits: doc.limits });
  };
  const reset = start + 3600000;
  sample(start, reset);
  const pools = sample(start + 180000, reset);
  assert.equal(pools.length, 3);
  for (const pool of pools) {
    for (const w of [pool.fiveHour, pool.week]) {
      assert.equal(w.usedUpAt, start);
      assert.deepEqual(w.series.at(-1), {t: start, pct: 100});
      assert.equal(w.resets - w.now, 57 * 60000);
    }
  }
  assert.equal(sample(reset + 60000, reset + 3600000)[0].fiveHour.usedUpAt, reset + 60000);
});
