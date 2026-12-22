import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { nodeRunner, NODE_MISSING } from "../mods/agent-usage-gui/node.js";

const ok = (stdout = "") => ({ code: 0, stdout, stderr: "" });

// Fake exec: `installed` holds the commands that start; `shell` is what the lookup prints.
function fake(installed, shell, run = () => ok("ran")) {
  const calls = [];
  const exec = async (command, args) => {
    calls.push(command === "sh" ? "lookup" : `${command} ${args[0]}`);
    if (command === "sh") return ok(shell);
    if (!installed.has(command)) throw new Error("No such file or directory");
    return args[0] === "--version" ? ok("v26.0.0") : run();
  };
  return { calls, runNode: nodeRunner(exec) };
}

test("uses node from the PATH without asking the shell", async () => {
  const { calls, runNode } = fake(new Set(["node"]), "");
  assert.equal((await runNode(["a.mjs"])).stdout, "ran");
  assert.deepEqual(calls, ["node a.mjs"]);
});

test("finds node through the shell past startup noise and remembers it", async () => {
  const { calls, runNode } = fake(new Set(["/n/node"]), "welcome\n\x1b[0mherdr-node:/n/node\nbye\n");
  await runNode(["a.mjs"]);
  await runNode(["a.mjs"]);
  assert.deepEqual(calls, ["node a.mjs", "node --version", "lookup", "/n/node a.mjs", "/n/node a.mjs"]);
});

test("looks again when the remembered node is gone", async () => {
  const installed = new Set(["/n/node"]);
  const { calls, runNode } = fake(installed, "herdr-node:/n/node\n");
  await runNode(["a.mjs"]);
  installed.clear();
  await assert.rejects(runNode(["a.mjs"]));
  assert.equal(calls.filter((c) => c === "lookup").length, 2);
});

test("reports a missing node, then recovers once it is installed", async () => {
  const installed = new Set();
  const { runNode } = fake(installed, "");
  await assert.rejects(runNode(["a.mjs"]), { message: NODE_MISSING });
  installed.add("node");
  assert.equal((await runNode(["a.mjs"])).stdout, "ran");
});

test("keeps errors unrelated to finding node", async () => {
  const { calls, runNode } = fake(new Set(["node"]), "", () => { throw new Error("timed out"); });
  await assert.rejects(runNode(["a.mjs"]), { message: "timed out" });
  assert.ok(!calls.includes("lookup"));
});

test("finds a node that only .zshrc adds to the PATH", { skip: !fs.existsSync("/bin/zsh") }, async (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "aug-node-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  fs.mkdirSync(path.join(home, "only here"));
  fs.symlinkSync(process.execPath, path.join(home, "only here/node"));
  fs.writeFileSync(path.join(home, ".zshrc"), `echo hello\nexport PATH="${home}/only here:$PATH"\n`);
  const env = { HOME: home, ZDOTDIR: home, SHELL: "/bin/zsh", PATH: "/usr/bin:/bin" };
  const runNode = nodeRunner(async (command, args, { timeout } = {}) => {
    // Stands in for Herdr not finding a bare `node`.
    if (command === "node") throw new Error("No such file or directory");
    const r = spawnSync(command, args, { env, timeout, encoding: "utf8" });
    if (r.error) throw r.error;
    return { code: r.status, stdout: r.stdout, stderr: r.stderr };
  });
  assert.equal((await runNode(["-p", "6 * 7"])).stdout.trim(), "42");
});

test("quota-lab carries an identical copy", () => {
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
  assert.equal(read("../../quota-lab/mods/quota-lab/node.js"), read("../mods/agent-usage-gui/node.js"));
});
