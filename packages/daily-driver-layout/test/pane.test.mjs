import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { label, paneTitle } from "../mods/daily-driver-pane/title.js";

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

test("live titles follow agents and preserve explicit tab names", () => {
  const lead = { program: { agent: true, key: "codex", name: "Codex" }, title: "✓ API tests" };
  assert.equal(label({}, lead), "API tests");
  lead.title = "Review changes";
  assert.equal(label({}, lead), "Review changes");
  lead.title = "12345678-abcd-1234-abcd-123456789012";
  assert.equal(label({}, lead), "Codex");
  assert.equal(label({ named: true, name: "Manual" }, lead), "Manual");
  assert.equal(label({}, { program: { name: "Shell" } }), "Shell");
});

test("pane and sidebar use identical provider and icon rules", () => {
  for (const name of ["ctxKind", "agentIcon"]) {
    const rule = mod => read("mods/daily-driver-" + mod + "/main.js")
      .split("function " + name + "(")[1].split("\n}")[0];
    assert.equal(rule("pane"), rule("sidebar"));
  }
});

test("pane names and mod titles supplement shared tab titles", () => {
  const mod = { mod: "usage", title: "Agent Usage" };
  assert.equal(paneTitle({}, mod, mod), "Agent Usage");
  const tab = { named: true, name: "API" };
  assert.equal(paneTitle(tab, {}, { name: "Logs" }), "API · Logs");
  assert.equal(paneTitle(tab, {}, mod), "API · Agent Usage");
  assert.equal(paneTitle(tab, {}, { name: "API" }), "API");
});
