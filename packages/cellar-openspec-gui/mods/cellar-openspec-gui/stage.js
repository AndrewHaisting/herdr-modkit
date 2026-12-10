// Where a change stands, worked out from its files only.
// Pure: no herdr imports, so plain node tests can use it.
import { isArchived } from "./parse.js";

// ---- stage from files -----------------------------------------------------

/**
 * The stage a change's files put it at: Archived when it's in the archive;
 * otherwise Drafting until it has a proposal, a delta spec and tasks; then
 * Ready to apply (no task done), Applying (some done) or Ready to archive
 * (all done; id `applied`).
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
  return at("applied", "Ready to archive");
}

/** The short word a navigator row shows for a diskStage: Drafting, Ready,
 *  `<done>/<total>`, Archive; null for an archived change. */
export function rowWord(stage) {
  switch (stage?.id) {
    case "drafting": return "Drafting";
    case "ready": return "Ready";
    case "applying": return `${stage.done}/${stage.total}`;
    case "applied": return "Archive";
    default: return null;
  }
}
