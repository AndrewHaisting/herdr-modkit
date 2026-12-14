import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { collect, parseArgs, recordHistory } from "../mods/agent-usage-gui/collect.mjs";
import { mergeHistory, readings } from "../mods/agent-usage-gui/quota-history.mjs";
import { estimate } from "../mods/quota-lab/estimate.mjs";
import { openCode, report } from "../mods/quota-lab/report.mjs";

const now = Date.now();
const minute = 60000, day = 1440 * minute;
const reading = (i, extra = {}) => ({
  at: now - (20-i)*minute, id: "claude", window: "week", span: 7*day,
  resets: now + day, pct: 2*i, plan: null, ...extra,
});
const event = (r, n = 1) => ({ ts: r.at, in: 40*n, out: 20*n, cr: 120*n, cw: 20*n });
const history = Array.from({ length: 5 }, (_,i) => reading(i));
const events = history.map(r => event(r));

function sandbox(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "quota-lab-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  return home;
}

test("require three samples, count all token types once and backtest before fitting", () => {
  const early = estimate(history[2], history, events, now);
  assert.equal(early.count, 2);
  assert.equal(early.remaining, undefined);
  const fit = estimate(history[3], history, events, now);
  assert.equal(fit.capacity, 10000);
  assert.equal(fit.remaining, 9400);
  assert.equal(fit.outputPerPoint, 10);
  assert.equal(fit.error, null);
  const tested = estimate(history[4], history, [...events.slice(0,4),event(history[4],2)], now);
  assert.equal(tested.error, 0.5);
  assert.equal(tested.remaining, 9200);
  assert.equal(tested.low, 9200);
  assert.equal(tested.high, 11500);
});

test("recent rates replace old work and cap the sample count", () => {
  const h = Array.from({length: 20}, (_,i) => reading(i));
  const fit = estimate(h.at(-1), h, h.map((r,i) => event(r,i < 8 ? 4 : 1)), now);
  assert.equal(fit.count, 12);
  assert.equal(fit.capacity, 10000);
});

test("no training across reset, missing local activity, plan changes or different pools", () => {
  const h = [reading(0), reading(1), reading(2, { resets: now+2*day }), reading(3,{resets: now+2*day})];
  assert.equal(estimate(h[3], h, events, now).count, 2);
  assert.equal(estimate(history[4], history, [], now).count, 0);
  for (const extra of [{ plan: "new" }, { span: 10*minute }, { id: "gemini" }, {window: "fiveHour"}]) {
    const last = reading(5, extra);
    assert.equal(estimate(last, [...history,last], events, now).count, 0);
  }
  assert.equal(estimate(reading(4, {resets: now}), history, events, now), null);
  const full = reading(5,{pct:100});
  assert.equal(estimate(full, [...history,full], [...events,event(full)], now).remaining, 0);
});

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

test("OpenCode usage is grouped by provider and excluded from subscription estimates", t => {
  const home = sandbox(t);
  const db = path.join(home,".local/share/opencode/opencode.db");
  fs.mkdirSync(path.dirname(db), {recursive:true});
  const data = JSON.stringify({model:{providerID:"openai"},tokens:{input:20,output:10,reasoning:2,cache:{read:40,write:5}}});
  execFileSync("sqlite3",[db,`create table session_message(type text, time_created integer, data text);
    insert into session_message values ('assistant',${now},'${data}'),('assistant',${now-8*day},'${data}'),('user',${now},'${data}');`]);
  const doc = report(parseArgs(["--home",home,"--no-state","--no-agy"]));
  assert.deepEqual(doc.usage,[{name:"OpenCode · openai",input:20,output:12,cached:45}]);
  assert.deepEqual(doc.windows,[]);
  execFileSync("sqlite3",[db,"drop table session_message"]);
  assert.equal(openCode(home,now),null);
});

test("the palette entry point replays Codex readings through a standalone mod symlink", t => {
  const home = sandbox(t);
  const dir = path.join(home,".codex/sessions");
  fs.mkdirSync(dir,{recursive:true});
  const lines = history.map((r,i) => JSON.stringify({
    timestamp:new Date(r.at).toISOString(),type:"event_msg",
    payload:{
      type:"token_count",
      rate_limits:{plan_type:"example",primary:{window_minutes:10080,used_percent:r.pct,resets_at:r.resets}},
      info:{total_token_usage:{total_tokens:(i+1)*200},
        last_token_usage:{input_tokens:180,cached_input_tokens:150,output_tokens:20}},
    },
  }));
  fs.writeFileSync(path.join(dir,"events.jsonl"),lines.join("\n"));
  const lab = path.join(home,"quota-lab");
  fs.symlinkSync(new URL("../mods/quota-lab",import.meta.url),lab);
  const result = JSON.parse(execFileSync(process.execPath,[
    path.join(lab,"report.mjs"),"--home",home,"--no-state","--no-agy",
  ],{encoding:"utf8"}));
  assert.equal(result.windows.length,1);
  const [w] = result.windows;
  assert.equal(w.count,4);
  assert.equal(w.tests,1);
  assert.equal(w.error,0);
  assert.equal(w.remaining,9200);
  assert.equal(w.outputPerPoint,10);
  assert.equal(fs.existsSync(path.join(home,".local")),false);
});

test("sidebar polls alone train Claude and both AGY pools before the first Lab report", t => {
  const home = sandbox(t);
  const opts = parseArgs(["--home", home, "--limits", "--force"]);
  const cache = path.join(home, ".claude/statusline/.usage-cache.json");
  const claude = path.join(home, ".claude/projects/fixture/session.jsonl");
  const agy = path.join(home, ".gemini/antigravity-cli/brain/fixture/.system_generated/logs/transcript.jsonl");
  for (const file of [cache, claude, agy]) fs.mkdirSync(path.dirname(file), { recursive: true });

  for (let i = 0; i <= 3; i++) {
    const at = now - (3-i)*minute;
    fs.writeFileSync(cache, JSON.stringify({ sevenDay: i*2, sevenDayResets: now+day }));
    fs.utimesSync(cache, new Date(at), new Date(at));
    const groups = ["gemini", "3p"].map(id => ({
      buckets: [{ id: id + "-5h", remaining_fraction: 1-i*0.02, reset_time: now+minute }],
    }));
    opts.agyCmd = [process.execPath, "-e", "console.log(process.argv[1])", JSON.stringify({ groups })];
    const poll = collect({ ...opts, now: at });
    assert.equal(poll.took.limitsOnly, true);
    assert.equal(poll.rows, undefined);
    assert.equal(fs.existsSync(path.join(opts.state, "snapshot.json")), false);

    // Transcripts are only needed when the lab opens.
    fs.appendFileSync(claude, JSON.stringify({
      type: "assistant", timestamp: at-1000,
      message: { id: "m"+i, model: "claude", usage: { output_tokens: 200 } },
    }) + "\n");
    for (const [model, output_tokens] of [["gemini", 400], ["claude", 600]]) {
      fs.appendFileSync(agy, JSON.stringify({
        type: "PLANNER_RESPONSE", created_at: at-1000, model, output_tokens,
      }) + "\n");
    }
  }
  const saved = JSON.parse(fs.readFileSync(path.join(opts.state, "quota-history.json")));
  assert.equal(saved.length, 12);
  const doc = report({ ...opts, force: false, now });
  assert.deepEqual(doc.windows.map(w => [w.name, w.count, w.remaining]), [
    ["Claude", 3, 9400], ["AGY · Gemini", 3, 18800], ["AGY · Claude / GPT", 3, 28200],
  ]);
});
