import test from "node:test";
import assert from "node:assert/strict";
import { folderLabel, groupByDirectory, keepOrder, moveTo, nestWorktrees, placeKey, reportedRoots } from "../mods/daily-driver-sidebar/directories.js";

const repo = (top, extra = {}) => ({ top, repo: `${top}/.git`, linked: false, branch: "main", ...extra });
const git = {
  [placeKey(null, "/w/app")]: repo("/w/app"),
  [placeKey(null, "/w/app/src")]: repo("/w/app"),
  [placeKey(null, "/w/api")]: repo("/w/api"),
  [placeKey(null, "/w/app-fix")]: repo("/w/app-fix", { repo: "/w/app/.git", linked: true }),
  [placeKey(null, "/tmp")]: null,
  [placeKey("box", "/w/app")]: repo("/w/app"),
};
const space = (id, folder = "/w/app", machine = null) => ({ id, folder, machine });
const item = (address, sp, dir, machine = null, status = null) => ({ address, space: sp, place: placeKey(machine, dir), status });
const group = (o) => groupByDirectory({ git, ...o });
const shape = ({ dirs }) => Object.fromEntries(dirs.map((d) => [`${d.machine ?? ""}${d.dir}`, d.items.map((i) => i.address)]));

test("labels home, root, unknown and ordinary folders", () => {
  assert.equal(folderLabel("/Users/a", "/Users/a"), "~");
  assert.equal(folderLabel("", "/Users/a"), "~");
  assert.equal(folderLabel("/", "/Users/a"), "/");
  assert.equal(folderLabel("/w/app/src/", "/Users/a"), "/src");
});

test("a cd moves a terminal under a directory already listed", () => {
  const spaces = [space("s1"), space("s2", "/w/api")];
  assert.deepEqual(shape(group({ spaces, items: [item("t1", "s1", "/w/app"), item("t2", "s1", "/w/app"), item("t3", "s2", "/w/api")] })),
    { "/w/app": ["t1", "t2"], "/w/api": ["t3"] });
  assert.deepEqual(shape(group({ spaces, items: [item("t1", "s1", "/w/app"), item("t2", "s1", "/w/api"), item("t3", "s2", "/w/api")] })),
    { "/w/app": ["t1"], "/w/api": ["t2", "t3"] });
});

test("a directory appears with its first terminal and goes with its last", () => {
  assert.deepEqual(shape(group({ spaces: [space("s1")], items: [item("t1", "s1", "/tmp")] })), { "/tmp": ["t1"] });
});

test("a subfolder stays under its checkout", () => {
  assert.deepEqual(shape(group({ spaces: [space("s1")], items: [item("t1", "s1", "/w/app/src")] })), { "/w/app": ["t1"] });
});

test("the same path on two machines is two directories", () => {
  const r = group({ spaces: [space("s1"), space("s2", "/w/app", "box")], items: [item("t1", "s1", "/w/app"), item("box/t1", "s2", "/w/app", "box")] });
  assert.deepEqual(shape(r), { "/w/app": ["t1"], "box/w/app": ["box/t1"] });
});

test("a terminal stays put until git answers for its new folder", () => {
  const spaces = [space("s1")];
  const first = group({ spaces, items: [item("t1", "s1", "/w/app")] });
  const during = group({ spaces, items: [item("t1", "s1", "/new")], before: first.placed });
  assert.deepEqual(shape(during), { "/w/app": ["t1"] });
  const after = groupByDirectory({ spaces, items: [item("t1", "s1", "/new")], before: during.placed, git: { ...git, [placeKey(null, "/new")]: null } });
  assert.deepEqual(shape(after), { "/new": ["t1"] });
});

test("a new terminal is held for git only for so long", () => {
  const o = { spaces: [space("s1")], items: [item("t1", "s1", "/new")] };
  const waiting = group({ ...o, overdue: () => false });
  assert.deepEqual([waiting.dirs.length, waiting.held.length], [0, 1]);
  assert.deepEqual(shape(group({ ...o, overdue: () => true })), { "/new": ["t1"] });
});

test("a space with no terminals is listed at its folder", () => {
  const { dirs } = group({ spaces: [space("s1", "/w/api")], items: [] });
  assert.deepEqual([dirs[0].dir, dirs[0].whole], ["/w/api", "s1"]);
});

test("only a directory that is exactly one space stands for it", () => {
  const whole = (o) => group(o).dirs.map((d) => d.whole);
  const one = item("t1", "s1", "/w/app");
  assert.deepEqual(whole({ spaces: [space("s1")], items: [one] }), ["s1"]);
  assert.deepEqual(whole({ spaces: [space("s1")], items: [one, item("t2", "s1", "/w/api")] }), [null, null]);
  assert.deepEqual(whole({ spaces: [space("s1"), space("s2")], items: [one, item("t2", "s2", "/w/app")] }), [null]);
  // A sub-agent drawn here whose pane is in another space, and the other way around.
  assert.deepEqual(whole({ spaces: [space("s1"), space("s2", "/w/api")], items: [one, item("t2", "s2", "/w/api")], kept: [{ space: "s2", root: "t1" }] }), [null, null]);
  assert.deepEqual(whole({ spaces: [space("s1")], items: [one], kept: [{ space: "s1", root: "t1" }] }), ["s1"]);
});

test("a directory shows its most urgent status", () => {
  const { dirs } = group({ spaces: [space("s1")], items: [item("t1", "s1", "/w/app", null, "working"), item("t2", "s1", "/w/app", null, "blocked"), item("t3", "s1", "/w/app")] });
  assert.equal(dirs[0].status, "blocked");
});

test("worktrees nest under a listed main checkout, and stand alone without one", () => {
  const spaces = [space("s1")];
  const rows = (items) => {
    const { dirs } = group({ spaces, items });
    return nestWorktrees(dirs, dirs.map((d) => d.id)).map((r) => [r.d.dir, r.tree]);
  };
  const fix = item("t1", "s1", "/w/app-fix");
  assert.deepEqual(rows([fix, item("t2", "s1", "/w/api"), item("t3", "s1", "/w/app")]), [["/w/api", null], ["/w/app", null], ["/w/app-fix", "└─"]]);
  assert.deepEqual(rows([fix]), [["/w/app-fix", null]]);
});

test("order survives a directory going away and coming back", () => {
  assert.deepEqual(keepOrder(["a", "b"], ["c", "b"]), ["a", "b", "c"]);
  assert.deepEqual(moveTo(["a", "b", "c"], "a", "c"), ["b", "c", "a"]);
  assert.deepEqual(moveTo(["a", "b", "c"], "c", "a"), ["c", "a", "b"]);
  assert.deepEqual(moveTo(["a"], "x", "a"), ["a"]);
});

test("Cmd+T follows the reported root while the previous row is still visible", () => {
  const spaces = [space("s")];
  const { placed } = group({ spaces, items: [item("a", "s", "/w/app")] });
  const agent = { ...item("a", "s", "/w/new"), reported: true, cwd: "/w/app" };
  const { dirs } = group({ spaces, items: [agent], before: placed });
  assert.equal(dirs[0].dir, "/w/app");
  assert.deepEqual(reportedRoots(dirs), { a: { cwd: "/w/app", dir: "/w/new" } });
});
