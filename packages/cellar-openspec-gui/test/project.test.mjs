// node test/project.test.mjs
import assert from "node:assert/strict";
import * as P from "../mods/cellar-openspec-gui/project.js";
import { parseSpec } from "../mods/cellar-openspec-gui/parse.js";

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

const t = P.touchedChanges("/w/app", {
  uncommitted: ["openspec/changes/add-a/tasks.md", "openspec/specs/auth/spec.md", "openspec/changes/archive", "README.md"],
  onBranch: ["openspec/changes/add-a/proposal.md", "openspec/changes/add-b/design.md", "openspec/changes/archive/2026-01-01-x/tasks.md"],
});
assert.deepEqual([...t.entries()], [
  ["/w/app/openspec/changes/add-a", ["uncommitted", "on branch"]],
  ["/w/app/openspec/changes/add-b", ["on branch"]],
  ["/w/app/openspec/changes/archive/2026-01-01-x", ["on branch"]],
]);
assert.deepEqual([...P.touchedChanges("/w/app", { onBranch: ["openspec/changes/z/a.md"], uncommitted: ["openspec/changes/z/a.md"] }).values()],
  [["uncommitted", "on branch"]]);
assert.equal(P.touchedChanges("/w/app", { uncommitted: ["openspec/specs/auth/spec.md"] }).size, 0);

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
