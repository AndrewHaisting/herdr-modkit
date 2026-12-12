import test from "node:test";
import assert from "node:assert/strict";
import { learnWeek, weeklyRhythm } from "../mods/agent-usage-gui/quota-rhythm.js";
import { buildQuotaWindows } from "../mods/agent-usage-gui/quota-windows.js";
import { WEEK_MS, HOUR_MS, FIVE_HOUR_MS } from "../mods/agent-usage-gui/pace.js";

const now = +new Date(2026, 11, 11, 17, 30); // Friday
const rows = [];
for (let day = 1; day <= 28; day++) {
  for (let h = 9; h < 17; h++) {
    const d = new Date(2026, 11, 11-day, h);
    if (d.getDay() > 0 && d.getDay() < 6) rows.push({agent:"claude", p:"demo", model:"test", t:+d, cost:1, T:100});
  }
}
const profile = learnWeek(rows, now);
const start = +new Date(2026, 11, 9, 15, 30);
const win = {start, now, resets:start+WEEK_MS, windowMs:WEEK_MS, pct:65};

test("weekday demand and quiet weekends survive an isolated overnight spike", () => {
  const spike = {t:+new Date(2026,11,10,2), cost:1e6};
  const p = learnWeek([...rows, spike], now);
  assert.ok(p[4*24+12].rate > p[4*24+2].rate);
  assert.ok(p[6*24+12].rate < p[4*24+12].rate);
});

test("midweek reset integrates partial hours and projects through the weekend", () => {
  const {pace, forecast} = weeklyRhythm(win, profile);
  assert.deepEqual(pace[0], [start,0]);
  assert.deepEqual(pace.at(-1), [win.resets,100]);
  assert.equal(pace[1][0]-start,HOUR_MS/2);
  assert.deepEqual(forecast.path[0],[now,65]);
  assert.deepEqual(forecast.path.at(-1),[forecast.at,100]);
  assert.ok(forecast.at > now+48*HOUR_MS && forecast.at < win.resets);
  const low = weeklyRhythm({...win,pct:10},profile).forecast;
  assert.deepEqual(low.path.at(-1),[win.resets,low.pj]);
  assert.equal(weeklyRhythm({...win,pct:100},profile).forecast,null);
});

test("weekly windows share activity even for a provider with no history", () => {
  const limits = {week:{pct:65,resets:win.resets},fiveHour:{pct:20,resets:now+HOUR_MS}};
  const pools = buildQuotaWindows({now,rows,projects:{},limits:{claude:limits,codex:limits}});
  assert.ok(pools[0].week.rhythm);
  assert.deepEqual(pools[1].week.rhythm.pace, pools[0].week.rhythm.pace);
  assert.equal(pools[0].fiveHour.rhythm,undefined);
  assert.equal(weeklyRhythm({...win,windowMs:FIVE_HOUR_MS},profile),null);
  assert.equal(learnWeek(rows.slice(0,16),now),null);
});

test("concurrent agents count once and activity on another model adds hours", () => {
  const concurrent = rows.map(r => ({...r, agent:"codex", cost:1e6}));
  assert.deepEqual(learnWeek([...rows, ...concurrent], now), profile);
  const nights = rows.map(r => ({...r, agent:"antigravity", t:r.t-8*HOUR_MS}));
  assert.ok(learnWeek([...rows, ...nights], now)[4*24+3].rate > profile[4*24+3].rate);
});

test("weekly pace crosses spring and fall transitions in elapsed time", () => {
  const original = process.env.TZ;
  process.env.TZ = "America/Chicago";
  try {
    for (const [month, day, tick, hours] of [[2, 8, 3, 23], [10, 1, 1, 25]]) {
      const midnight = +new Date(2026, month, day);
      const start = midnight - HOUR_MS / 2;
      const resets = start + WEEK_MS;
      const { pace } = weeklyRhythm({ start, resets, now: midnight + 48 * HOUR_MS, pct: 70, windowMs: WEEK_MS },
        Array.from({ length: 168 }, () => ({ rate: 1 })));
      const nextMidnight = +new Date(2026, month, day + 1);
      assert.equal((nextMidnight - midnight) / HOUR_MS, hours);
      assert.equal(new Date(midnight + 2 * HOUR_MS).getHours(), tick);
      assert.equal(pace.filter(([t]) => t >= midnight && t < nextMidnight).length, hours);
      assert.deepEqual(pace.at(-1), [resets, 100]);
    }
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});
