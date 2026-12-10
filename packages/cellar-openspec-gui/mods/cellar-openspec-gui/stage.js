// Where a change stands, and which OpenSpec workflow an agent is running.
// Pure: no herdr imports, so the viewer, the Claude Code hook
// (hooks/openspec-stage.mjs) and plain node tests share one vocabulary.
import { isArchived, changeName } from "./parse.js";

// ---- stage from files -----------------------------------------------------

/**
 * The stage a change's files put it at: Archived when it's in the archive;
 * otherwise Drafting until it has a proposal, a delta spec and tasks; then
 * Ready to apply (no task done), Applying (some done) or Applied (all done).
 * `classified` comes from classifyChange, `tasksDoc` from parseTasks (or null).
 * Returns { id, label, done, total }.
 */
export function diskStage(changeDir, classified, tasksDoc) {
  const done = tasksDoc?.done ?? 0;
  const total = tasksDoc?.total ?? 0;
  const at = (id, label) => ({ id, label, done, total });
  if (isArchived(changeDir)) return at("archived", "Archived");
  if (!classified?.proposal || !classified.specs?.length || !classified.tasks) return at("drafting", "Drafting");
  if (!total || !done) return at("ready", "Ready to apply");
  if (done < total) return at("applying", "Applying");
  return at("applied", "Applied");
}

// ---- live stage: workflows and labels ---------------------------------------

/** Every value `openspec.stage` may take, with the word shown while it runs. */
export const STAGES = {
  explore: "exploring",
  propose: "proposing",
  apply: "applying",
  archive: "archiving",
  sync: "syncing",
  update: "updating",
  verify: "verifying",
};

export const STAGE_LABEL = "openspec.stage";
export const CHANGE_LABEL = "openspec.change";

// The skills, by name. The general `openspec` skill only routes to one of
// these, so it maps to nothing.
const SKILLS = {
  "openspec-explore": "explore",
  "openspec-propose": "propose",
  "openspec-new-change": "propose",
  "openspec-ff-change": "propose",
  "openspec-continue-change": "propose",
  "openspec-apply-change": "apply",
  "openspec-archive-change": "archive",
  "openspec-sync-specs": "sync",
  "openspec-update-change": "update",
  "openspec-verify-change": "verify",
};

// The `/opsx:<name>` commands.
const OPSX = {
  explore: "explore",
  propose: "propose",
  new: "propose",
  ff: "propose",
  continue: "propose",
  apply: "apply",
  archive: "archive",
  sync: "sync",
  update: "update",
  verify: "verify",
};

/** The stage for a skill or command name (`openspec-apply-change`,
 *  `opsx:apply`, `plugin:openspec-apply-change`), or null. */
export function stageForSkill(name) {
  if (typeof name !== "string") return null;
  const n = name.trim().replace(/^\//, "").toLowerCase();
  const opsx = /^opsx:(.+)$/.exec(n);
  if (opsx) return OPSX[opsx[1]] ?? null;
  return SKILLS[n.replace(/^[^:]*:/, "")] ?? null;
}

/** Splits a prompt that starts with a slash command into the command (no
 *  slash) and the rest; null when it doesn't start with one. */
export function slashCommand(text) {
  const m = /^\s*\/(\S+)\s*([\s\S]*)$/.exec(typeof text === "string" ? text : "");
  return m ? { name: m[1], args: m[2] } : null;
}

/** The stage for a prompt that begins with an OpenSpec slash command, or null. */
export function stageForPrompt(text) {
  const c = slashCommand(text);
  return c ? stageForSkill(c.name) : null;
}

/**
 * The first word of free text that names one of `changeNames` (active
 * change folders), or null. Quotes, trailing punctuation and an
 * `openspec/changes/` prefix are ignored, so `"add-x",` and
 * `openspec/changes/add-x/` both name `add-x`.
 */
export function pickChange(text, changeNames) {
  const names = new Set(changeNames);
  for (const raw of String(text ?? "").split(/\s+/)) {
    const w = raw
      .replace(/^[`'"(<\[]+|[`'")>\],.;:!?]+$/g, "")
      .replace(/^.*\/openspec\/changes\//, "")
      .replace(/^openspec\/changes\//, "")
      .replace(/\/+$/, "");
    if (w && w !== "archive" && names.has(w)) return w;
  }
  return null;
}

/**
 * What the viewer shows for an agent terminal's labels while it shows the
 * change `change` (a folder or a name; the date prefix is ignored): { stage,
 * word }, or null when there's no known stage or the agent names another change.
 */
export function liveStage(labels, change) {
  const stage = labels?.[STAGE_LABEL];
  if (typeof stage !== "string" || !Object.hasOwn(STAGES, stage)) return null;
  const want = labels[CHANGE_LABEL];
  if (want && change && want !== changeName(change)) return null;
  return { stage, word: STAGES[stage] };
}
