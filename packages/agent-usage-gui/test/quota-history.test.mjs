import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { collect, parseArgs, recordHistory } from "../mods/agent-usage-gui/collect.mjs";
import { mergeHistory, readings } from "../mods/agent-usage-gui/quota-history.mjs";
const now = Date.now();
const minute = 60000, day = 1440 * minute;
const reading = (i, extra = {}) => ({
  at: now - (20-i)*minute, id: "claude", window: "week", span: 7*day,
  resets: now + day, pct: 2*i, plan: null, ...extra,
});

function sandbox(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "quota-history-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  return home;
}

test("deduplicate lagging readings and reset jitter, retain the first observation and expire old samples", () => {
  const old = reading(0,{at:now-29*day, resets:now-28*day});
  const h = mergeHistory([old, reading(0), reading(1)], [
    reading(0), reading(2,{pct:1}), reading(3,{pct:2,resets:now+day+7000}),
    reading(4), reading(5,{resets:null}), reading(6,{pct:101}),
  ],now);
  assert.deepEqual(h,[reading(0),reading(1),reading(4)]);
});

test("AGY splits both pools and skips stale readings", () => {
  const w = {pct: 31, resets:now+minute};
  const agy = {at:now,gemini:{week:w},thirdParty:{fiveHour:w}};
  assert.deepEqual(readings({antigravity:agy}).map(r => r.id),["gemini","thirdParty"]);
  assert.deepEqual(readings({antigravity:{...agy,staleError:"offline"}}),[]);
});

test("polls persist only quota metadata and respect disabled state and held locks", t => {
  const home = sandbox(t);
  const opts = parseArgs(["--home",home,"--limits","--no-agy"]);
  const cache = path.join(home,".claude/statusline/.usage-cache.json");
  fs.mkdirSync(path.dirname(cache),{recursive:true});
  fs.writeFileSync(cache,JSON.stringify({sevenDay:7,sevenDayResets:now+day}));
  fs.utimesSync(cache,new Date(now-minute),new Date(now-minute));
  collect({...opts,state:null});
  assert.equal(fs.existsSync(opts.state),false);
  const {limits} = collect(opts);
  collect({...opts,limits:false});
  const file = path.join(opts.state,"quota-history.json");
  const saved = JSON.parse(fs.readFileSync(file));
  assert.deepEqual(saved,readings(limits));
  fs.writeFileSync(path.join(opts.state,"collect.lock"),JSON.stringify({pid:process.pid,at:Date.now()}));
  limits.claude.week.pct++;
  recordHistory(opts.state,limits,now);
  assert.deepEqual(JSON.parse(fs.readFileSync(file)),saved);
});
