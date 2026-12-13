import test from "node:test";
import assert from "node:assert/strict";
import { HOUR_MS as hour, WEEK_MS } from "../mods/agent-usage-gui/pace.js";
import { buildQuotaWindows } from "../mods/agent-usage-gui/quota-windows.js";
import { projection, weeklyCutoff } from "../mods/agent-usage-gui/quota-forecast.js";
import { quotaInfo } from "../mods/agent-usage-gui/quota-info.js";

const now = 2 * WEEK_MS;
const [pool] = buildQuotaWindows({ now, rows: [], limits: { claude: {
  fiveHour: { pct: 30, resets: now + 3 * hour },
  week: { pct: 99, resets: now + 69 * hour },
} } });
const { fiveHour: short, week } = pool;
const cutoff = (s, w) => weeklyCutoff(s, projection(s), w);

test("the weekly cap clips a healthy short forecast at its own usage percentage", () => {
  const result = cutoff(short, week);
  assert.deepEqual(result, { at: now + hour, until: short.resets, y: 45 });
  assert.equal(quotaInfo(short, "ok", projection(short), result).title, "Weekly limit first");
});

test("the personalized forecast wins only strictly before both short deadlines", () => {
  const learned = hours => ({ ...week, rhythm: { forecast: { capped: true, at: now + hours * hour } } });
  const fast = { ...short, pct: 50 };
  assert.equal(cutoff(fast, learned(1)).y, 75);
  assert.equal(cutoff(fast, learned(2)), null);
  assert.equal(cutoff(fast, learned(2.5)), null);
  assert.equal(cutoff(short, learned(3)), null);
  assert.equal(cutoff(short, learned(4)), null);
  assert.equal(cutoff(short, learned(0)), null);
  assert.equal(cutoff(short, { ...learned(1), resets: now + 2 * hour }).until, now + 2 * hour);
});

test("skip unavailable forecasts, exhausted windows and weeks that last until reset", () => {
  for (const w of [null, { ...week, rhythm: { forecast: null } }, { ...week, pct: 20 },
    { ...week, pct: 100 }, { ...week, resetUnknown: true }, { ...week, ev: { expired: true } }]) {
    assert.equal(cutoff(short, w), null);
  }
  for (const s of [null, { ...short, pct: 100 }, { ...short, start: now }, { ...short, resetUnknown: true }]) {
    assert.equal(cutoff(s, week), null);
  }
});
