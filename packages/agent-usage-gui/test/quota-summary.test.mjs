import test from "node:test";
import assert from "node:assert/strict";
import { findings } from "../mods/quota-lab/summary.js";

const short = { name: "Claude", window: "fiveHour", span: 18000000, count: 0 };
const week = { name: "ChatGPT", window: "week", count: 8, remaining: 1e6, outputPerPoint: 87100 };

test("explain missing readings and progress without suggesting a rate too early", () => {
  assert.match(findings([]), /No active quota readings/);
  assert.match(findings([short]), /No samples yet/);
  assert.match(findings([{ ...short, count: 2 }]), /Claude 5-hour limit has 2 of the 3 samples/);
});

test("highlight the best sampled window without changing table order", () => {
  const windows = [short, week];
  const summary = findings(windows);
  assert.match(summary, /1 of 2 quota windows/);
  assert.match(summary, /ChatGPT weekly limit, 8 samples suggest about 87.1K output tokens per 1%/);
  assert.equal(windows[0], short);
  assert.match(findings([{ ...short, count: 5, remaining: 0, outputPerPoint: 500 }, week]), /2 of 2 quota windows/);
});
