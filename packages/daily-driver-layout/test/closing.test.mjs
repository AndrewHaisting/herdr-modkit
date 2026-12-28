import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { closeRequest, closingPane } from "../mods/daily-driver-pane/closing.js";

const panes = [
  { pane: "p1", tab: "a", terminal: "t1", title: "one" },
  { pane: "p2", tab: "b", terminal: "t2", title: "two" },
  { pane: "p3", tab: "b", terminal: "t3", title: "three" },
  { pane: "p4", tab: "b", terminal: null, title: "a mod" },
];
const terminals = (...pinned) => ["t1", "t2", "t3"].map((address) => ({ address, labels: pinned.includes(address) ? { "herdr.pinned": "1" } : {} }));
const close = (scope, pane, ...pinned) => closeRequest({ scope, pane, panes, terminals: terminals(...pinned) });

test("closes unpinned panes and tabs without asking", () => {
  assert.deepEqual(close("pane", "p1", "t2"), { command: { name: "pane.close", args: { pane: "p1" } }, confirm: null });
  assert.deepEqual(close("tab", "p1", "t2"), { command: { name: "tab.close", args: { id: "a" } }, confirm: null });
  assert.equal(close("pane", "p3", "t2").confirm, null);
  assert.equal(close("pane", "p4", "t2").confirm, null);
  assert.equal(close("pane", "gone"), null);
});

test("asks before closing something pinned", () => {
  const split = close("pane", "p2", "t2");
  assert.deepEqual(split.confirm.command, { name: "pane.close", args: { pane: "p2" } });
  assert.match(split.confirm.detail, /"two" is pinned/);
});

test("asks once in a space's last tab, and says the space closes", () => {
  const at = (...tabs) => closeRequest({ scope: "pane", pane: "p1", panes, terminals: terminals("t1"), spaces: [{ tabs: tabs.map((id) => ({ id })) }] }).confirm;
  assert.deepEqual(at("a").command, { name: "tab.close", args: { id: "a", confirmed: true } });
  assert.match(at("a").detail, /closes the space/);
  // With other tabs only the pane closes, so a split added meanwhile survives.
  assert.deepEqual(at("a", "b").command, { name: "pane.close", args: { pane: "p1" } });
});

test("asks when a pinned terminal would end with the one that started it", () => {
  const child = (extra) => [{ address: "t1" }, { address: "mid", parent: "t1" }, { address: "t2", parent: "mid", labels: { "herdr.pinned": "1" }, ...extra }];
  const ask = (extra) => closeRequest({ scope: "pane", pane: "p1", panes, terminals: child(extra) }).confirm;
  assert.match(ask({}).detail, /"two" is pinned and ends with/);
  assert.equal(ask({ die_with_parent: false }), null);
  assert.equal(ask({ state: "finished" }), null);
});

test("names the terminal as the sidebar does", () => {
  const spaces = [{ tabs: [{ id: "a", name: "fix login", named: true }, { id: "b", name: "split", named: true }] }];
  const detail = (pane, pinned) => closeRequest({ scope: "pane", pane, panes, terminals: terminals(pinned), spaces }).confirm.detail;
  assert.match(detail("p1", "t1"), /"fix login"/);
  assert.match(detail("p2", "t2"), /"two"/);
});

test("closing a tab asks when any terminal in it is pinned", () => {
  assert.match(close("tab", "p3", "t2").confirm.detail, /"two" is pinned/);
  assert.equal(close("tab", "p3", "t2", "t3").confirm.title, "Close 2 pinned terminals?");
});

test("exactly one shown pane answers a close shortcut", () => {
  for (const scope of ["pane", "tab"]) assert.equal(closingPane({ scope, panes, focus: { tab: "b", pane: "p3" } }), "p3");
  assert.equal(closingPane({ scope: "tab", panes, focus: null, activeTab: "a" }), "p1");
  assert.equal(closingPane({ scope: "tab", panes, focus: null }), null);
});

test("with the focus outside the panes, the tab can close but no pane is guessed", () => {
  const focus = { tab: "b", pane: null };
  assert.equal(closingPane({ scope: "tab", panes, focus }), "p2");
  assert.equal(closingPane({ scope: "pane", panes, focus }), null);
  const zoomed = panes.map((p) => (p.pane === "p3" ? { ...p, zoomed: true } : p));
  assert.equal(closingPane({ scope: "tab", panes: zoomed, focus }), "p3");
});

test("both mods have the same closing rules", () => {
  const read = (mod) => readFileSync(new URL(`../mods/${mod}/closing.js`, import.meta.url), "utf8");
  assert.equal(read("daily-driver-pane"), read("daily-driver-row-menu"));
});
