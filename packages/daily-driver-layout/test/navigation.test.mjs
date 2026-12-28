import test from "node:test";
import assert from "node:assert/strict";
import { isFocusedItem, lookedAt, needsAttention, pickSidebarTarget, withUnread } from "../mods/daily-driver-sidebar/navigation.js";

const agent = (id, status = "idle") => ({ pane: `p-${id}`, tab: `t-${id}`, address: id, shell: false, status });
const shell = (id) => ({ pane: `p-${id}`, tab: `t-${id}`, address: id, shell: true, status: null });

const sampleRows = [
  { dirId: "dir-a", machine: null, items: [agent("a1", "working"), shell("s1")] },
  { dirId: "dir-b", machine: null, items: [agent("b1", "blocked"), agent("b2", "done")] },
  { dirId: "dir-c", machine: "devbox", items: [agent("c1", "idle"), shell("s2")] },
];

test("needsAttention matches blocked and done agents only", () => {
  assert.equal(needsAttention(agent("a", "blocked")), true);
  assert.equal(needsAttention(agent("a", "done")), true);
  assert.equal(needsAttention(agent("a", "working")), false);
  assert.equal(needsAttention(agent("a", "idle")), false);
  assert.equal(needsAttention(shell("s")), false);
});

test("isFocusedItem matches a pane, agent or terminal and ignores shared layout identifiers", () => {
  const a = agent("a1");
  const s = shell("s1");
  assert.equal(isFocusedItem(a, { pane: "p-a1" }), true);
  assert.equal(isFocusedItem(a, { agent: "a1" }), true);
  assert.equal(isFocusedItem(a, { tab: "t-a1" }), false);
  assert.equal(isFocusedItem(a, { pane: "p-other", agent: "a1" }), false);
  assert.equal(isFocusedItem(s, { pane: "p-s1" }), true);
  assert.equal(isFocusedItem(s, { terminal: "s1" }), true);
  assert.equal(isFocusedItem(s, { tab: "t-s1" }), false);
});

test("steps next and prev across visible agents and terminals with wrapping", () => {
  const next1 = pickSidebarTarget({ rows: sampleRows, focus: { pane: "p-a1" }, direction: "next" });
  assert.equal(next1?.item.address, "s1");

  const next2 = pickSidebarTarget({ rows: sampleRows, focus: { pane: "p-s1" }, direction: "next" });
  assert.equal(next2?.item.address, "b1");

  const wrapNext = pickSidebarTarget({ rows: sampleRows, focus: { pane: "p-s2" }, direction: "next" });
  assert.equal(wrapNext?.item.address, "a1");

  const wrapPrev = pickSidebarTarget({ rows: sampleRows, focus: { pane: "p-a1" }, direction: "prev" });
  assert.equal(wrapPrev?.item.address, "s2");
});

test("skips folded directories and folded machines when stepping", () => {
  const foldedDirs = new Set(["dir-b"]);
  const next = pickSidebarTarget({ rows: sampleRows, focus: { pane: "p-s1" }, direction: "next", foldedDirs });
  assert.equal(next?.item.address, "c1");

  const foldedMachines = new Set(["devbox"]);
  const wrapped = pickSidebarTarget({ rows: sampleRows, focus: { pane: "p-s1" }, direction: "next", foldedDirs, foldedMachines });
  assert.equal(wrapped?.item.address, "a1");
});

test("picks first on next and last on prev when nothing visible is focused", () => {
  const first = pickSidebarTarget({ rows: sampleRows, focus: null, direction: "next" });
  assert.equal(first?.item.address, "a1");

  const last = pickSidebarTarget({ rows: sampleRows, focus: null, direction: "prev" });
  assert.equal(last?.item.address, "s2");

  const foldedFocus = pickSidebarTarget({
    rows: sampleRows,
    focus: { pane: "p-b1" },
    direction: "next",
    foldedDirs: new Set(["dir-b"]),
  });
  assert.equal(foldedFocus?.item.address, "c1");
});

test("steps from a focused item that is folded away, not from the top", () => {
  const options = { rows: sampleRows, focus: { pane: "p-b1" }, foldedDirs: new Set(["dir-b"]) };
  assert.equal(pickSidebarTarget({ ...options, direction: "next" })?.item.address, "c1");
  assert.equal(pickSidebarTarget({ ...options, direction: "prev" })?.item.address, "s1");
});

test("returns null when there are no visible items or only the focused item", () => {
  assert.equal(pickSidebarTarget({ rows: [], focus: null, direction: "next" }), null);
  const single = [{ dirId: "dir-a", machine: null, items: [agent("a1")] }];
  assert.equal(pickSidebarTarget({ rows: single, focus: { pane: "p-a1" }, direction: "next" }), null);
});

test("jumps to next and previous items needing attention and flags folded containers to unfold", () => {
  const foldedDirs = new Set(["dir-b"]);
  const next = pickSidebarTarget({
    rows: sampleRows,
    focus: { pane: "p-a1" },
    direction: "next",
    attentionOnly: true,
    foldedDirs,
  });
  assert.equal(next?.item.address, "b1");
  assert.equal(next?.unfoldDir, true);
  assert.equal(next?.unfoldMachine, false);

  const prev = pickSidebarTarget({
    rows: sampleRows,
    focus: { pane: "p-a1" },
    direction: "prev",
    attentionOnly: true,
    foldedDirs,
  });
  assert.equal(prev?.item.address, "b2");
  assert.equal(prev?.unfoldDir, true);

  const between = pickSidebarTarget({
    rows: sampleRows,
    focus: { pane: "p-b1" },
    direction: "next",
    attentionOnly: true,
  });
  assert.equal(between?.item.address, "b2");
});

test("attention jump returns null when no other item needs attention", () => {
  const onlyOne = [{ dirId: "dir-a", machine: null, items: [agent("a1", "blocked"), agent("a2", "working")] }];
  assert.equal(pickSidebarTarget({ rows: onlyOne, focus: { pane: "p-a1" }, direction: "next", attentionOnly: true }), null);

  const none = [{ dirId: "dir-a", machine: null, items: [agent("a1", "working"), shell("s1")] }];
  assert.equal(pickSidebarTarget({ rows: none, focus: { pane: "p-a1" }, direction: "next", attentionOnly: true }), null);
});

test("an unread mark makes quiet agents and terminals need attention, and leaves louder states", () => {
  const unread = new Set(["a", "s", "w", "b"]);
  assert.equal(needsAttention(withUnread(agent("a"), unread)), true);
  assert.equal(needsAttention(withUnread(shell("s"), unread)), true);
  assert.equal(withUnread(agent("w", "working"), unread).status, "working");
  assert.equal(withUnread(agent("b", "blocked"), unread).status, "blocked");
  assert.equal(withUnread(agent("x"), unread).status, "idle");
});

test("only the terminal really shown counts as looked at", () => {
  const items = [agent("a1"), shell("s1")];
  assert.equal(lookedAt(items, { pane: "p-a1", tab: "t-a1", terminal: "a1" }), items[0]);
  assert.equal(lookedAt(items, { pane: null, tab: "t-a1", terminal: "elsewhere" }), null);
  assert.equal(lookedAt(items, { pane: "p-a1", tab: "t-a1", terminal: "a1", shown: "s1" }), items[1]);
  assert.equal(lookedAt(items, { pane: null, tab: "t-a1", terminal: null, agent: "a1" }), items[0]);
  assert.equal(lookedAt(items, null), null);
});

test("the local-only rail ignores the wide sidebar's saved computer fold", () => {
  const options = {
    rows: sampleRows.slice(0, 2),
    focus: { pane: "p-s1" },
    foldedMachines: new Set([null]),
  };
  assert.equal(pickSidebarTarget(options), null);
  for (const attentionOnly of [false, true]) {
    const target = pickSidebarTarget({ ...options, hasMachineHeaders: false, attentionOnly });
    assert.equal(target.item.address, "b1");
    assert.equal(target.unfoldMachine, false);
  }
});
