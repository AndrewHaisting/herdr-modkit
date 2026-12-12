import test from "node:test";
import assert from "node:assert/strict";
import { quotaInfo } from "../mods/agent-usage-gui/quota-info.js";
import { FIVE_HOUR_MS, WEEK_MS } from "../mods/agent-usage-gui/pace.js";

const short = { key: "5h", windowMs: FIVE_HOUR_MS, pct: 60, ev: { evenPct: 40 } };
const week = { ...short, key: "7d", windowMs: WEEK_MS };
const learned = { ...week, rhythm: {} };

test("judgement tips stay short and omit numbers", () => {
  for (const w of [short, week, learned, { ...week, resetUnknown: true }]) {
    for (const state of ["ok", "tight", "hot"]) {
      for (const pr of [null, { capped: false }, { capped: true }]) {
        const { title, text } = quotaInfo(w, state, pr);
        assert.doesNotMatch(title + text, /[0-9%]/);
        if (w === learned && state !== "ok" && pr?.capped) {
          assert.equal(text, "At this pace, you’ll run out before reset. Your usual active hours are estimated across all providers on this device.");
        } else assert.ok(text.length <= 110);
      }
    }
  }
});

test("only personalized weekly tips credit activity across providers", () => {
  for (const state of ["ok", "tight", "hot"]) {
    const pr = { capped: state === "hot" };
    assert.match(quotaInfo(learned, state, pr).text, /across all providers on this device/);
    for (const w of [short, week]) assert.doesNotMatch(quotaInfo(w, state, pr).text, /providers/);
  }
});

test("low balance, early forecast and projected exhaustion stay distinct", () => {
  for (const w of [short, week, learned]) {
    const tip = quotaInfo(w, "hot", { capped: true });
    assert.equal(tip.title, "Projected to run out");
    assert.match(tip.text, /before reset/);
  }
  assert.match(quotaInfo(short, "hot", { capped: false }).text, /last until reset/);
  assert.match(quotaInfo(short, "tight", null).text, /too early/);
  assert.equal(quotaInfo(short, "out"), null);
  assert.equal(quotaInfo({ ...week, ev: { expired: true } }, "ok"), null);
});

test("linear forecast, wait and invalid readings use provider reset boundaries", async () => {
  const { buildQuotaWindows } = await import("../mods/agent-usage-gui/quota-windows.js");
  const { projection, laneLevel } = await import("../mods/agent-usage-gui/quota-forecast.js");
  const now = Date.now();
  const resets = now + FIVE_HOUR_MS / 2;
  const build = reading => buildQuotaWindows({ now, rows: [], limits: {
    claude: { fiveHour: reading, week: { pct: 10, resets } },
  } })[0].fiveHour;
  const w = build({ pct: 80, resets });
  const pr = projection(w);
  assert.equal(pr.at, now + FIVE_HOUR_MS / 8);
  assert.equal(w.resets - pr.at, FIVE_HOUR_MS * 3 / 8);
  assert.equal(quotaInfo(w, laneLevel(w, pr), pr).title, "Projected to run out");
  assert.equal(projection(build({ pct: 100, resets: now - 1 })), null);
  assert.equal(projection(build({ pct: 80, resets: now + FIVE_HOUR_MS * 0.96 })), null);
  const unknown = build({ pct: 100 });
  assert.equal(unknown.resets, undefined);
  assert.equal(unknown.usedUpAt, undefined);
  assert.equal(projection(unknown), null);
  assert.equal(build(null), null);
});
