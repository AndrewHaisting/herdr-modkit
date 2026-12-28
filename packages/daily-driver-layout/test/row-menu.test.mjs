import test from "node:test";
import assert from "node:assert/strict";
import { menuItems, setUnread, shortcut, terminalMenuItems } from "../mods/daily-driver-row-menu/items.js";

const labels = (target) => menuItems({ pane: "p1", terminal: "t1", ...target }).map((i) => i.label);

test("offers the opposite of the row's pin and unread state", () => {
  assert.deepEqual(labels({}), ["Pin", "Mark unread", "Rename", "Close"]);
  assert.deepEqual(labels({ pinned: true, unread: true, status: "done" }), ["Unpin", "Mark read", "Rename", "Close"]);
  assert.deepEqual(menuItems({ terminal: "t1", pinned: true })[0].args, { terminal: "t1", pinned: false });
});

test("leaves out Mark unread where the status already shows", () => {
  for (const status of ["working", "blocked", "done"]) assert.deepEqual(labels({ status }), ["Pin", "Rename", "Close"]);
});

test("marks once and unmarks, dropping closed local terminals", () => {
  const live = new Set(["t1", "t2"]);
  assert.deepEqual(setUnread(undefined, "t1", true, live), ["t1"]);
  assert.deepEqual(setUnread(["t1", "t2"], "t1", true, live), ["t2", "t1"]);
  assert.deepEqual(setUnread(["t1", "t2", "t9", "box/t3"], "t1", false, live), ["t2", "box/t3"]);
});

test("inside a terminal, offers Herdr's own pane items with a guarded close", () => {
  const panes = [{ pane: "p1", terminal: "t1" }];
  const terminals = [{ address: "t1", parent: "t0", labels: {} }, { address: "t0", name: "lead" }];
  const list = terminalMenuItems({ pane: "p1", terminal: "t1" }, { panes, terminals });
  assert.deepEqual(list.map((i) => i.label), ["Rename", "Split right", "Split down", "Zoom", "Send right-clicks to pane", "Send back to lead", "Close pane"]);
  assert.equal(list.at(-1).close, true);
  assert.ok(!list.some((i) => i.command === "pane.close"));
  // Shown outside a tab: nothing to split or close.
  assert.deepEqual(terminalMenuItems({ pane: "block", terminal: "t0" }, { panes, terminals }).map((i) => i.label), ["Send right-clicks to pane"]);
});

test("hints show the layout's binding, else the global one", () => {
  const bindings = [
    { section: "global", action: "pane.split:right", keys: "cmd-d" },
    { section: "global", action: "pane.zoom", keys: "cmd-shift-enter" },
    { section: "layout:mine", action: "daily-driver-pane.close-pane", keys: "cmd-shift-w" },
  ];
  const hint = (item, layout = "mine") => shortcut(item, bindings, layout, true);
  assert.equal(hint({ command: "pane.split", args: { direction: "right" } }), "⌘D");
  assert.equal(hint({ command: "pane.split", args: { direction: "down" } }), "");
  assert.equal(hint({ command: "pane.zoom" }), "⇧⌘Enter");
  assert.equal(hint({ close: true, key: "daily-driver-pane.close-pane" }), "⇧⌘W");
  assert.equal(hint({ close: true, key: "daily-driver-pane.close-pane" }, "other"), "");
});
