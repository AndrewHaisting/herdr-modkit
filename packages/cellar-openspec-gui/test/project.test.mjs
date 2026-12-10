// node test/project.test.mjs
import assert from "node:assert/strict";
import * as P from "../mods/cellar-openspec-gui/project.js";
import { parseSpec } from "../mods/cellar-openspec-gui/parse.js";

// ---- focus & project matching ----
assert.deepEqual(P.focusLocation({ tab: "t1", pane: "p1", cwd: "/w/app" }, [], []), { tab: "t1", cwd: "/w/app" });
// Empty or missing focused cwd falls back to focused pane, another pane in the tab, then the active space's folder.
assert.deepEqual(
  P.focusLocation({ tab: "t1", pane: "p1", cwd: "" }, [{ pane: "p1", tab: "t1", cwd: "/w/pane" }], []),
  { tab: "t1", cwd: "/w/pane" },
);
assert.deepEqual(
  P.focusLocation({ tab: "t1", pane: "p2", cwd: null }, [{ pane: "p1", tab: "t1", cwd: "/w/sibling" }, { pane: "p2", tab: "t1", cwd: null }], []),
  { tab: "t1", cwd: "/w/sibling" },
);
assert.deepEqual(
  P.focusLocation({ tab: "t1", pane: null, cwd: null }, [], [{ active: true, folder: "/w/space", tabs: [{ id: "t1", active: true }] }]),
  { tab: "t1", cwd: "/w/space" },
);
assert.deepEqual(
  P.focusLocation(null, [], [{ active: true, folder: "/w/space", tabs: [{ id: "t2", active: true }] }]),
  { tab: "t2", cwd: "/w/space" },
);
// Stale focused() pointing at an inactive space falls back to the active space's tab and panes.
assert.deepEqual(
  P.focusLocation(
    { space: "sp-old", tab: "t-old", pane: "p-old", cwd: "/w/old" },
    [{ pane: "p-old", tab: "t-old", cwd: "/w/old" }, { pane: "p-new", tab: "t-new", cwd: "/w/new" }],
    [{ id: "sp-old", active: false, folder: "/w/old", tabs: [{ id: "t-old", active: true }] },
     { id: "sp-new", active: true, folder: "/w/new-space", tabs: [{ id: "t-new", active: true }] }],
  ),
  { tab: "t-new", cwd: "/w/new" },
);
assert.equal(P.focusLocation(null, [], []), null);

// Saved target validation: reject cross-repo targets.
assert.equal(P.targetInRoot({ path: "/w/app/openspec/specs/a/spec.md", change: null }, "/w/app"), true);
assert.equal(P.targetInRoot({ path: "/w/other/openspec/specs/a/spec.md", change: null }, "/w/app"), false);
assert.equal(P.targetInRoot({ path: "/w/app-two/openspec/specs/a/spec.md", change: null }, "/w/app"), false);
assert.equal(P.targetInRoot(null, "/w/app"), false);

// Exact root or original start folder matches, but a nested repo or linked worktree must reload.
assert.equal(P.matchesProject({ root: "/w/repos", start: "/w/repos" }, "/w/repos"), true);
assert.equal(P.matchesProject({ root: "/w/repos", start: "/w/repos" }, "/w/repos/app"), false);
assert.equal(P.matchesProject({ root: "/w/app", start: "/w/app" }, "/w/app/.claude/worktrees/x"), false);
assert.equal(P.matchesProject({ root: "/w/app", start: "/w/app/packages/ui" }, "/w/app/packages/ui"), true);
assert.equal(P.matchesProject({ root: "/w/app", start: "/w/app/packages/ui" }, "/w/app"), true);
assert.equal(P.matchesProject({ root: "/w/app", start: "/w/app/packages/ui" }, "/w/app/.claude/worktrees/x/packages/ui"), false);
assert.equal(P.matchesProject(null, "/w/app"), false);

// ---- worktrees ----
const wts = P.parseWorktrees(`worktree /w/app
HEAD 1111
branch refs/heads/main

worktree /w/app-feature
HEAD 2222
branch refs/heads/feature

worktree /w/app/.claude/worktrees/x
HEAD 3333
detached

worktree /w/gone
HEAD 4444
branch refs/heads/old
prunable gitdir file points to non-existent location
`);
assert.deepEqual(wts, [
  { path: "/w/app", branch: "main", main: true },
  { path: "/w/app-feature", branch: "feature", main: false },
  { path: "/w/app/.claude/worktrees/x", branch: null, main: false },
]);
assert.equal(P.isLinkedWorktree("/w/app-feature", wts), true);
assert.equal(P.isLinkedWorktree("/w/app", wts), false);
assert.equal(P.isLinkedWorktree("/elsewhere", wts), false);
assert.deepEqual(P.parseWorktrees(""), []);
// A bare main repo still counts as the first entry.
assert.deepEqual(P.parseWorktrees("worktree /w/repo.git\nbare\n\nworktree /w/a\nHEAD 1\nbranch refs/heads/a\n"),
  [{ path: "/w/a", branch: "a", main: false }]);

// ---- base and branch line ----
assert.equal(P.baseLabel("origin/develop\n"), "develop");
assert.equal(P.baseLabel(""), "main");
assert.equal(P.baseLabel(null), "main");
assert.deepEqual(P.branchLine({ branch: "add-x", base: "main" }), { mark: "⑂", branch: "add-x", base: "main" });
assert.deepEqual(P.branchLine({ branch: "main", base: "main" }), { mark: "⑂", branch: "main", base: null });
assert.deepEqual(P.branchLine({ branch: "feature", base: "main", linked: true }), { mark: "⎇", branch: "feature", base: "main" });
assert.equal(P.branchLine({ branch: "", base: "main" }).branch, "(detached)");

// ---- OpenSpec folders ----
assert.deepEqual(P.keepOpenspecDirs("/w/app", [
  "/w/app/packages/ui/openspec",
  "/w/app/openspec",
  "/w/app/.claude/worktrees/x/openspec",
  "/w/app/.cache/copy/openspec",
  "/w/app/xtra/openspec",
  "/w/app/openspec",
], wts.map((w) => w.path).concat("/w/app/xt")),
["/w/app/openspec", "/w/app/xtra/openspec", "/w/app/packages/ui/openspec"]);
// A nested worktree that isn't hidden is still skipped.
assert.deepEqual(P.keepOpenspecDirs("/w/app", ["/w/app/wt/b/openspec", "/w/app/openspec"], ["/w/app", "/w/app/wt/b"]),
  ["/w/app/openspec"]);
// A hidden folder above the repo root doesn't count.
assert.deepEqual(P.keepOpenspecDirs("/u/.dev/app", ["/u/.dev/app/openspec"], []), ["/u/.dev/app/openspec"]);

// ---- touched ----
assert.equal(P.unquotePath('"caf\\303\\251 \\"x\\".md"'), 'café "x".md');
assert.equal(P.unquotePath("plain.md"), "plain.md");
assert.deepEqual(P.statusPaths(
  " M openspec/changes/add-a/tasks.md\n" +
  "?? openspec/changes/add-b/proposal.md\n" +
  "R  openspec/changes/old/a.md -> openspec/changes/add-c/a.md\n" +
  'R  "openspec/changes/o ld/a.md" -> "openspec/changes/add-d/\\303\\251.md"\n'),
["openspec/changes/add-a/tasks.md", "openspec/changes/add-b/proposal.md", "openspec/changes/add-c/a.md", "openspec/changes/add-d/é.md"]);

// Uncommitted only, committed on the branch only, both, and paths outside any change.
const t = P.changedHere("/w/app", [
  "openspec/changes/add-a/tasks.md", "openspec/specs/auth/spec.md", "openspec/changes/archive", "README.md",
  "openspec/changes/add-a/proposal.md", "openspec/changes/add-b/design.md", "openspec/changes/archive/2026-01-01-x/tasks.md",
]);
assert.deepEqual([...t], [
  "/w/app/openspec/changes/add-a",
  "/w/app/openspec/changes/add-b",
  "/w/app/openspec/changes/archive/2026-01-01-x",
]);
assert.equal(P.changedHere("/w/app", ["openspec/specs/auth/spec.md"]).size, 0);
assert.equal(P.changedHere("/w/app").size, 0);
// A rename into a change counts for the change it moved into.
assert.deepEqual([...P.changedHere("/w/app", P.statusPaths("R  notes.md -> openspec/changes/add-c/notes.md"))],
  ["/w/app/openspec/changes/add-c"]);

// ---- lists ----
assert.equal(P.requirementCount(parseSpec(`# S
## A
### Requirement: One
x
### Requirement: Two
y
## B
### Requirement: Three
z
`)), 3);
assert.equal(P.archiveDate("/w/openspec/changes/archive/2026-12-08-add-x"), "2026-12-08");
assert.equal(P.archiveDate("/w/openspec/changes/add-x"), "");
assert.deepEqual(P.orderChanges(["a", "b", "c", "d"], (c) => c === "b" || c === "d"), ["b", "d", "a", "c"]);

console.log("project ok");
