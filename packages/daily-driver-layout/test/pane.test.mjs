import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { paneTitle } from "../mods/daily-driver-pane/title.js";

const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");

test("work starts with an active terminal and a persistent pane header", () => {
  const layout = JSON.parse(read("layouts/daily-driver-layout.json"));
  const work = layout.children.find(node => node.id === "work");
  assert.deepEqual(work.children.map(node => node.id), ["work-body", "status"]);
  const { tab, pane } = work.children[0].children[0].content;
  assert.equal(tab, "active");
  assert.equal(pane.header.content.mod, "daily-driver-pane");
  assert.equal(pane.header.reveal, "always");
});

const sidebar = read("mods/daily-driver-sidebar/main.js");
const rule = name => sidebar.split("function " + name + "(")[1].split("\n}")[0];
const agentLabel = new Function([
  sidebar.match(/^const clean = .*$/m)[0],
  ...["ctxKind", "codexPlaceholder", "agentLabel"].map(name => "function " + name + "(" + rule(name) + "\n}"),
  "return agentLabel;",
].join("\n"))();

test("each agent follows its own title, even in a named tab", () => {
  const tab = { named: true, name: "Old task" };
  const program = { agent: true, key: "codex", name: "Codex" };
  const first = { program, tab: "tab1", title: "✓ API tests" };
  const split = { ...first, title: "Review changes" };
  function check(agent, expected) {
    assert.equal(agentLabel(agent, tab, false), expected);
    assert.equal(paneTitle({ ...agent, name: agent.pane_name }), expected);
  }
  check(first, "API tests");
  check(split, "Review changes");
  first.pane_name = "Manual";
  first.title = "Fix login";
  check(first, "Manual");
  first.pane_name = null;
  check(first, "Fix login");
  for (const title of ["", "/tmp/project", "12345678-abcd-1234-abcd-123456789012"]) {
    check({ ...first, title }, "Codex");
  }
});

test("pane and sidebar use identical provider and icon rules", () => {
  for (const name of ["ctxKind", "agentIcon"]) {
    const rule = mod => read("mods/daily-driver-" + mod + "/main.js")
      .split("function " + name + "(")[1].split("\n}")[0];
    assert.equal(rule("pane"), rule("sidebar"));
  }
});

test("other pane headers use their own name, program or mod title", () => {
  const mod = { mod: "usage", title: "Agent Usage" };
  assert.equal(paneTitle(mod), "Agent Usage");
  assert.equal(paneTitle({ ...mod, name: "Stats" }), "Stats");
  assert.equal(paneTitle({ program: { name: "Shell" } }), "Shell");
  assert.equal(paneTitle({ name: "Logs" }), "Logs");
});
