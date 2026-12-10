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
assert.deepEqual(change(ACTIVE, { tasksText: tasks(5, 5) }), { id: "applied", label: "Applied", done: 5, total: 5 });
// Task list without items.
assert.equal(change(ACTIVE, { tasksText: "# Tasks\n\nNothing yet." }).id, "ready");

// ---- workflow to stage mapping ---------------------------------------------

const mapping = {
  explore: ["openspec-explore", "/opsx:explore"],
  propose: ["openspec-propose", "/opsx:propose", "/opsx:new", "/opsx:ff", "/opsx:continue"],
  apply: ["openspec-apply-change", "/opsx:apply"],
  archive: ["openspec-archive-change", "/opsx:archive"],
  sync: ["openspec-sync-specs", "/opsx:sync"],
  update: ["openspec-update-change", "/opsx:update"],
  verify: ["/opsx:verify"],
};
for (const [stage, names] of Object.entries(mapping)) {
  for (const n of names) {
    if (n.startsWith("/")) {
      assert.equal(S.stageForPrompt(`${n} add-x`), stage, n);
      assert.equal(S.stageForSkill(n.slice(1)), stage, `${n} as a skill`);
    } else {
      assert.equal(S.stageForSkill(n), stage, n);
      assert.equal(S.stageForPrompt(`/${n}`), stage, `/${n}`);
    }
  }
}
// Skill-named slash command, and a plugin-qualified skill.
assert.equal(S.stageForPrompt("/openspec-archive-change add-x"), "archive");
assert.equal(S.stageForSkill("openspec:openspec-apply-change"), "apply");
// The general skill, other skills and plain prompts map to nothing.
assert.equal(S.stageForSkill("openspec"), null);
assert.equal(S.stageForSkill("commit"), null);
assert.equal(S.stageForSkill(undefined), null);
assert.equal(S.stageForPrompt("/commit"), null);
assert.equal(S.stageForPrompt("what's next?"), null);
assert.equal(S.stageForPrompt("please run /opsx:apply"), null);
// Leading whitespace in a prompt.
assert.equal(S.stageForPrompt("  \n/opsx:propose add dark mode"), "propose");
assert.deepEqual(S.slashCommand(" /opsx:apply add-x now"), { name: "opsx:apply", args: "add-x now" });

// ---- naming the change -----------------------------------------------------

const names = ["add-x", "show-workflow-stage"];
assert.equal(S.pickChange("add-x", names), "add-x");
assert.equal(S.pickChange("add dark mode", names), null);
assert.equal(S.pickChange("please do `show-workflow-stage`, thanks", names), "show-workflow-stage");
assert.equal(S.pickChange("openspec/changes/add-x/", names), "add-x");
assert.equal(S.pickChange("/repo/openspec/changes/add-x/tasks.md", names), null);
assert.equal(S.pickChange("archive add-x", [...names, "archive"]), "add-x");
assert.equal(S.pickChange(undefined, names), null);

// ---- live stage ------------------------------------------------------------

assert.deepEqual(S.liveStage({ "openspec.stage": "apply" }, ACTIVE), { stage: "apply", word: "applying" });
assert.equal(S.liveStage({ "openspec.stage": "dance" }, ACTIVE), null);
assert.equal(S.liveStage({}, ACTIVE), null);
assert.equal(S.liveStage(undefined, ACTIVE), null);
assert.equal(S.liveStage({ "openspec.stage": "toString" }, ACTIVE), null);
// Agent works on another change.
assert.equal(S.liveStage({ "openspec.stage": "apply", "openspec.change": "add-y" }, ACTIVE), null);
// Agent works on this (archived) change: compared without the date.
assert.deepEqual(S.liveStage({ "openspec.stage": "archive", "openspec.change": "add-x" }, ARCHIVED), { stage: "archive", word: "archiving" });
// No change label.
assert.deepEqual(S.liveStage({ "openspec.stage": "propose" }, "add-z"), { stage: "propose", word: "proposing" });

console.log("stage tests passed");
