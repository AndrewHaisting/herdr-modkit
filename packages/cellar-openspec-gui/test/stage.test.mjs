// node test/stage.test.mjs
import assert from "node:assert/strict";
import * as S from "../mods/cellar-openspec-gui/stage.js";
import { classifyChange, parseTasks } from "../mods/cellar-openspec-gui/parse.js";

// ---- stage from files ------------------------------------------------------

const ACTIVE = "/r/openspec/changes/add-x";
const ARCHIVED = "/r/openspec/changes/archive/2026-01-01-add-x";
const tasks = (done, total) =>
  ["# Tasks", "", "## 1. Work", ...Array.from({ length: total }, (_, i) => `- [${i < done ? "x" : " "}] 1.${i + 1} item`)].join("\n");
const change = (dir, { proposal = true, spec = true, tasksText = tasks(0, 5) } = {}) => {
  const files = [];
  if (proposal) files.push({ path: `${dir}/proposal.md`, text: "# Proposal" });
  if (spec) files.push({ path: `${dir}/specs/cap/spec.md`, text: "### Requirement: R" });
  if (tasksText != null) files.push({ path: `${dir}/tasks.md`, text: tasksText });
  const c = classifyChange(dir, files);
  return S.diskStage(dir, c, c.tasks ? parseTasks(c.tasks.text) : null);
};

// Archived change: whatever its tasks say.
assert.equal(change(ARCHIVED, { tasksText: tasks(2, 5) }).id, "archived");
assert.equal(change(ARCHIVED, { proposal: false }).label, "Archived");
// Missing artifact.
assert.equal(change(ACTIVE, { spec: false }).id, "drafting");
assert.equal(change(ACTIVE, { proposal: false }).id, "drafting");
assert.equal(change(ACTIVE, { tasksText: null }).id, "drafting");
// Ready to apply, partway, done.
assert.deepEqual(change(ACTIVE), { id: "ready", label: "Ready to apply", done: 0, total: 5 });
assert.deepEqual(change(ACTIVE, { tasksText: tasks(2, 5) }), { id: "applying", label: "Applying", done: 2, total: 5 });
assert.deepEqual(change(ACTIVE, { tasksText: tasks(5, 5) }), { id: "applied", label: "Ready to archive", done: 5, total: 5 });
// Task list without items.
assert.equal(change(ACTIVE, { tasksText: "# Tasks\n\nNothing yet." }).id, "ready");

// ---- row words -------------------------------------------------------------

assert.equal(S.rowWord(change(ACTIVE, { tasksText: null })), "Drafting");
assert.equal(S.rowWord(change(ACTIVE)), "Ready");
assert.equal(S.rowWord(change(ACTIVE, { tasksText: "# Tasks\n\nNothing yet." })), "Ready");
assert.equal(S.rowWord(change(ACTIVE, { tasksText: tasks(2, 5) })), "2/5");
assert.equal(S.rowWord(change(ACTIVE, { tasksText: tasks(5, 5) })), "Archive");
assert.equal(S.rowWord(change(ARCHIVED)), null);

console.log("stage tests passed");
