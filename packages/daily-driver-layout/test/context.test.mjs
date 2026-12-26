import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { modelInfo, modelLabel } from "../mods/daily-driver-sidebar/models.js";

// The sidebar's own lookup script, run on made-up logs. This process stands in for the agent:
// the script finds Codex and Antigravity logs by what the process has open.
const main = fs.readFileSync(new URL("../mods/daily-driver-sidebar/main.js", import.meta.url), "utf8");
const [, literal] = /const CTX_SCRIPT = (`[\s\S]*?\ndone`);/.exec(main);
const script = new Function(`return ${literal}`)();
const pid = process.pid;
const has = (cmd) => spawnSync("sh", ["-c", `command -v ${cmd}`]).status === 0;

function look(t, arg, setup) {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ctx-")));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const put = (file, text) => {
    const full = path.join(home, file);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, text);
    return full;
  };
  const hold = (file) => { const fd = fs.openSync(file, "r"); t.after(() => fs.closeSync(fd)); };
  setup({ home, put, hold });
  const env = { ...process.env, HOME: home, CLAUDE_CONFIG_DIR: "", XDG_DATA_HOME: "", HERDR_APP_HOME: home };
  return ["local-sidebar", "sh"].map((mode) => {
    const out = execFileSync("sh", ["-c", script, mode, arg], { encoding: "utf8", env, stdio: ["ignore", "pipe", "ignore"] });
    return new Map(out.split("\n").filter(Boolean).map((l) => [l.slice(0, l.indexOf(" ")), l.slice(l.indexOf(" ") + 1)]));
  });
}
const lines = (...rows) => rows.map((r) => JSON.stringify(r)).join("\n") + "\n";

test("reads the model from an OpenCode database", { skip: !has("sqlite3") }, (t) => {
  for (const out of look(t, `opencode:${pid}:directory='/w/app' AND title='Fix it'`, ({ home, put }) => {
    const db = put(".local/share/opencode/opencode.db", "");
    execFileSync("sqlite3", [db, `CREATE TABLE session_v2 (id, parent_id, time_archived, directory, title);
      CREATE TABLE session_message (session_id, type, seq, data);
      INSERT INTO session_v2 VALUES ('s1', NULL, NULL, '/w/app', 'Fix it');
      INSERT INTO session_message VALUES ('s1', 'assistant', 1, '{"model":{"id":"claude-opus-5-6"},"tokens":{"input":5}}');`]);
  })) {
    assert.equal(modelLabel(modelInfo(out.get(String(pid)))), "opus-5.6");
    assert.equal(JSON.parse(out.get(String(pid))).opencode.input, 5);
  }
});

test("reads the model from an Antigravity log", { skip: !has("lsof") }, (t) => {
  const id = "0a1b2c3d-0000-4000-8000-000000000000";
  for (const out of look(t, `agy:${pid}`, ({ home, put, hold }) => {
    put(`.gemini/antigravity-cli/brain/${id}/.system_generated/logs/transcript.jsonl`, lines({ type: "PLANNER_RESPONSE", model: "gemini-4-neon-high", input_tokens: 5 }));
    hold(path.join(home, ".gemini/antigravity-cli/brain", id));
  })) assert.equal(modelLabel(modelInfo(out.get(String(pid)))), "gemini-4-neon-high");
});

const codexLog = ".codex/sessions/2026/12/23/rollout-2026-12-23T00-00-00-0a1b2c3d-0000-4000-8000-000000000000.jsonl";
const turn = (model) => ({ type: "turn_context", payload: { model, effort: "low" } });

test("finds a Codex turn's model behind more output than the tail holds", { skip: !has("lsof") }, (t) => {
  const output = { type: "response_item", payload: "x".repeat(100000) };
  for (const out of look(t, `codex:${pid}::`, ({ put, hold }) => {
    hold(put(codexLog, lines(turn("gpt-6"), turn("gpt-6.3-astra"), ...Array(45).fill(output))));
  })) assert.equal(modelLabel(modelInfo(out.get(`md-${pid}`))), "gpt-6.3-astra-low");
});

test("names the session, with or without a turn in it", { skip: !has("lsof") }, (t) => {
  for (const out of look(t, `claude:${pid}`, ({ put }) => {
    put(`.claude/sessions/${pid}.json`, JSON.stringify({ pid, sessionId: "s1" }));
    put(".claude/projects/p/s1.jsonl", lines({ type: "user" }));
  })) {
    assert.equal(out.get(`id-${pid}`), "s1");
    assert.equal(modelInfo(out.get(String(pid))), null);
  }
  for (const out of look(t, `codex:${pid}::`, ({ put, hold }) => hold(put(codexLog, lines(turn("gpt-6"))))))
    assert.match(out.get(`id-${pid}`), /rollout-.*[.]jsonl$/);
});

test("Claude session follows Git worktrees independently of the terminal directory", (t) => {
  const helper = fs.readFileSync(new URL("../mods/daily-driver-sidebar/session-worktree.py", import.meta.url));
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "trees-")));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const base = path.join(dir, "repo");
  const tree = path.join(dir, "free flight");
  const git = (...args) => execFileSync("git", args, { cwd: dir });
  git("init", "-q", base);
  git("-C", base, "-c", "user.name=test", "-c", "user.email=test@example.org",
    "commit", "--no-gpg-sign", "--allow-empty", "-qm", "initial");
  git("-C", base, "worktree", "add", "-q", "--detach", tree, "HEAD");

  const log = [];
  function tool(name, input, id = String(log.length)) {
    log.push({ type: "assistant", cwd: base, message: { content: [{ type: "tool_use", id, name, input }] } });
  }
  function resolve(terminal = base) {
    const [local, remote] = look(t, `claude:${pid}:${terminal}`, ({ put }) => {
      put("mods/daily-driver-sidebar/session-worktree.py", helper);
      put(`.claude/sessions/${pid}.json`, JSON.stringify({ sessionId: "example" }));
      put(".claude/projects/project/example.jsonl", lines(...log));
    });
    assert.equal(remote.has(`wt-${pid}`), false);
    return JSON.parse(local.get(`wt-${pid}`) ?? "null");
  }
  tool("Bash", { command: `S='${dir}'; W="$S/free flight"\ngit -C "$W" status` });
  assert.deepEqual(resolve(), { root: tree, path: tree, source: "git -C" });
  tool("Bash", { command: "git status" });
  tool("Edit", { file_path: "main" }, "failed");
  log.push({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: "failed", is_error: true }] } });
  assert.equal(resolve().root, tree);
  tool("Write", { file_path: "main" });
  assert.equal(resolve(), null);
  tool("Edit", { file_path: path.join(tree, "file") });
  assert.equal(resolve().source, "File edit");
  tool("Bash", { command: `cd '${base}'` });
  assert.equal(resolve(), null);
  tool("Bash", { command: `cd '${tree}' && git status` });
  assert.equal(resolve().root, tree);
  tool("ExitWorktree", {}, "exit");
  log.at(-1).cwd = tree;
  log.push({ type: "user", cwd: tree, message: { content: [{ type: "tool_result", tool_use_id: "exit" }] } });
  assert.equal(resolve(), null);
  tool("Read", { file_path: path.join(tree, "file") });
  assert.equal(resolve(), null);
  tool("Bash", { command: `cd '${tree}' && git commit -m "$(cat <<'EOF'
cd '${base}'
EOF
)"` });
  assert.equal(resolve().root, tree);
  tool("Write", { file_path: "main" });
  tool("Bash", { command: `cd '${tree}' && npm test` }, "test");
  log.push({ type: "user", cwd: base, message: { content: [{ type: "tool_result", tool_use_id: "test", is_error: true }] } });
  assert.equal(resolve().root, tree);
  tool("Edit", { file_path: "file" });
  log.at(-1).cwd = tree;
  log.push({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: "edit" }] } });
  assert.equal(resolve().root, tree);
  tool("Bash", { command: "git status" });
  assert.equal(resolve(), null);
  tool("Edit", { file_path: path.join(base, "README.md") });
  log.at(-1).cwd = tree;
  assert.equal(resolve(tree).root, base);
  tool("Bash", { command: `pwd # explanation\ncd -P '${tree}'` });
  assert.equal(resolve().root, tree);
  tool("Bash", { command: null });
  tool("Bash", { command: "cd && pwd" });
  assert.equal(resolve().root, tree);
  git("-C", base, "worktree", "remove", tree);
  assert.equal(resolve(), null);
});
