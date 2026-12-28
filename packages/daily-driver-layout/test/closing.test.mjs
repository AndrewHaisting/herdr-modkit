import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { closeRequest, shouldClosePane } from "../mods/daily-driver-pane/closing.js";

const panes = [
  { pane: "p1", terminal: "t1", title: "one" },
  { pane: "p2", terminal: "t2", title: "two" },
  { pane: "p3", terminal: "t3", title: "three" },
  { pane: "p4", terminal: null, title: "a mod" },
];
const terminals = (...pinned) => ["t1", "t2", "t3"].map((address) => ({ address, labels: pinned.includes(address) ? { "herdr.pinned": "1" } : {} }));
const close = (pane, ...pinned) => closeRequest({ pane, panes, terminals: terminals(...pinned) });

test("closes unpinned panes without asking", () => {
  assert.deepEqual(close("p1", "t2"), { command: { name: "pane.close", args: { pane: "p1" } }, confirm: null });
  assert.equal(close("p3", "t2").confirm, null);
  assert.equal(close("p4", "t2").confirm, null);
  assert.equal(close("gone"), null);
});

test("asks before closing something pinned", () => {
  const split = close("p2", "t2");
  assert.deepEqual(split.confirm.command, { name: "pane.close", args: { pane: "p2" } });
  assert.match(split.confirm.detail, /"two" is pinned/);
});

test("confirmation always targets the original pane, even when it was the only one", () => {
  const only = { ...panes[0], name: "Build" };
  const { confirm } = closeRequest({ pane: only.pane, panes: [only], terminals: terminals("t1") });
  assert.deepEqual(confirm.command, { name: "pane.close", args: { pane: "p1" } });
  assert.match(confirm.detail, /"Build" is pinned/);
});

test("asks when a pinned terminal would end with the one that started it", () => {
  const child = (extra) => [{ address: "t1" }, { address: "mid", parent: "t1" }, { address: "t2", parent: "mid", labels: { "herdr.pinned": "1" }, ...extra }];
  const ask = (extra) => closeRequest({ pane: "p1", panes, terminals: child(extra) }).confirm;
  assert.match(ask({}).detail, /"two" is pinned and ends with/);
  assert.equal(ask({ die_with_parent: false }), null);
  assert.equal(ask({ state: "finished" }), null);
});

test("counts pinned descendants but leaves unrelated splits out", () => {
  const live = terminals("t1", "t2", "t3");
  live[1].parent = "t1";
  const { confirm } = closeRequest({ pane: "p1", panes, terminals: live });
  assert.equal(confirm.title, "Close 2 pinned terminals?");
  assert.deepEqual(confirm.command.args, { pane: "p1" });
});

test("both close shortcuts use the guarded pane action", () => {
  const keys = JSON.parse(readFileSync(new URL("../keys.json", import.meta.url)))["layout:daily-driver-layout"];
  for (const key of ["cmd-w", "cmd-shift-w"]) assert.equal(keys[key], "daily-driver-pane.close-pane");
});

test("only the focused header acts on a close shortcut", () => {
  const targets = (focus) => panes.filter(p => shouldClosePane("close-pane", p.pane, focus));
  assert.deepEqual(targets({ pane: "p2" }), [panes[1]]);
  assert.deepEqual(targets({ pane: null }), []);
  assert.deepEqual(targets(null), []);
  assert.equal(shouldClosePane("close-tab", "p2", { pane: "p2" }), true);
  assert.equal(shouldClosePane("close-tab", "p1", { pane: "p2" }), false);
  assert.equal(shouldClosePane("close-tab", "p2", null), false);
  assert.equal(shouldClosePane("other", "p2", { pane: "p2" }), false);
});

test("both mods have the same closing rules", () => {
  const read = (mod) => readFileSync(new URL(`../mods/${mod}/closing.js`, import.meta.url), "utf8");
  assert.equal(read("daily-driver-pane"), read("daily-driver-row-menu"));
});
