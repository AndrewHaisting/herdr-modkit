// The project navigator's rules: which repo, branch and base, which OpenSpec
// folders belong to the repo, and what this worktree has touched. Pure: the
// viewer runs git and find, and passes their output here, so node can test it.
import { changeDirOf, basename } from "./parse.js";

const inside = (p, dir) => p === dir || p.startsWith(dir + "/");
const lines = (s) => String(s ?? "").split("\n").filter(Boolean);

// ---- focus & project matching -----------------------------------------------

/** Tab id and folder the panel should follow from Herdr's focus state. */
export function focusLocation(f, paneList = [], spaceList = []) {
  const space = spaceList.find((s) => s.active) ?? null;
  const fMatches = Boolean(f && (!space || !f.space || f.space === space.id));
  const tab = (fMatches ? f.tab : null) ?? space?.tabs?.find((t) => t.active)?.id ?? null;
  if (!tab) return null;
  const pane = fMatches && f.pane ? paneList.find((p) => p.pane === f.pane) : null;
  const cwd = (fMatches ? f.cwd : null) || pane?.cwd || paneList.find((p) => p.tab === tab && p.cwd)?.cwd || space?.folder || null;
  return { tab, cwd };
}

/** Whether `target` ({change, path}) belongs to `root`. */
export function targetInRoot(target, root) {
  const p = target?.change ?? target?.path ?? "";
  return Boolean(p && root && inside(p, root));
}

/** Whether `project` was already loaded for `start` (its root or its starting
 *  folder). A folder merely nested inside `project.root` does not match: it
 *  may be a linked worktree or a git repo under a parent directory. */
export function matchesProject(project, start) {
  if (!project || !start) return false;
  return project.root === start || project.start === start;
}

// ---- repo -----------------------------------------------------------------

/** Worktrees from `git worktree list --porcelain`: [{path, branch, main}].
 *  The first entry is the main worktree; bare and prunable ones are skipped. */
export function parseWorktrees(porcelain) {
  const out = [];
  let first = true;
  for (const block of String(porcelain ?? "").split(/\n\s*\n/)) {
    const ls = lines(block);
    const path = ls.find((l) => l.startsWith("worktree "))?.slice(9);
    if (!path) continue;
    const isMain = first;
    first = false;
    if (ls.some((l) => l === "bare" || l.startsWith("prunable"))) continue;
    const branch = ls.find((l) => l.startsWith("branch "))?.slice(7).replace(/^refs\/heads\//, "") ?? null;
    out.push({ path, branch, main: isMain });
  }
  return out;
}

/** Whether `root` is a linked worktree: listed, and not the main one. */
export function isLinkedWorktree(root, worktrees) {
  return worktrees.some((w) => w.path === root && !w.main);
}

/** The base branch to show for `git symbolic-ref --short refs/remotes/origin/HEAD`
 *  output (`origin/main` → `main`), or `main` when there's none. */
export function baseLabel(ref) {
  const r = String(ref ?? "").trim();
  return r ? r.replace(/^origin\//, "") : "main";
}

/** The header's first line: {mark, branch, base}. `base` is null on the base
 *  branch itself, where the line is just the branch. */
export function branchLine({ branch, base, linked }) {
  const b = branch || "(detached)";
  return { mark: linked ? "⎇" : "⑂", branch: b, base: b === base ? null : base };
}

// ---- OpenSpec folders -------------------------------------------------------

/** The OpenSpec folders `find` found under `root` that belong to this
 *  checkout: not in another worktree nested inside it, not under a hidden
 *  folder. Shallowest first. */
export function keepOpenspecDirs(root, found, worktreePaths = []) {
  const others = worktreePaths.filter((p) => p !== root && inside(p, root));
  return [...new Set(found)]
    .filter((p) => inside(p, root) && p !== root)
    .filter((p) => !others.some((o) => inside(p, o)))
    .filter((p) => !p.slice(root.length).split("/").some((seg) => seg.startsWith(".")))
    .sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b));
}

// ---- what this worktree touched ----------------------------------------------

/** Undoes git's C-style quoting of a path (`"a\303\251.md"` → `aé.md`). */
export function unquotePath(s) {
  if (!(s.length >= 2 && s.startsWith('"') && s.endsWith('"'))) return s;
  const bytes = [];
  const body = s.slice(1, -1);
  const ESC = { n: 10, t: 9, r: 13, b: 8, f: 12, a: 7, v: 11, '"': 34, "\\": 92 };
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c !== "\\") { bytes.push(...new TextEncoder().encode(c)); continue; }
    const oct = /^[0-7]{3}/.exec(body.slice(i + 1));
    if (oct) { bytes.push(parseInt(oct[0], 8)); i += 3; continue; }
    const n = body[i + 1];
    bytes.push(ESC[n] ?? n.charCodeAt(0));
    i += 1;
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

/** Paths from `git status --porcelain` output, repo-relative. A rename gives
 *  its new path. */
export function statusPaths(porcelain) {
  return lines(porcelain).map((l) => {
    const rest = l.slice(3);
    // `old -> new`, either side possibly quoted.
    const m = /^(?:"(?:[^"\\]|\\.)*"|.*?) -> (.*)$/.exec(rest);
    return unquotePath(m ? m[1] : rest);
  });
}

/** Change folders under `root` with paths this worktree touched:
 *  Map(changeDir → ["uncommitted", "on branch"]), in that order. Both lists
 *  are repo-relative paths. */
export function touchedChanges(root, { uncommitted = [], onBranch = [] }) {
  const out = new Map();
  const mark = (rel, why) => {
    const dir = changeDirOf(`${root}/${rel}`);
    if (!dir) return;
    if (!out.has(dir)) out.set(dir, []);
    const w = out.get(dir);
    if (!w.includes(why)) w.push(why);
  };
  for (const p of uncommitted) mark(p, "uncommitted");
  for (const p of onBranch) mark(p, "on branch");
  for (const w of out.values()) w.sort((a, b) => (a === "uncommitted" ? -1 : 0) - (b === "uncommitted" ? -1 : 0));
  return out;
}

// ---- lists --------------------------------------------------------------------

/** Requirements in a parsed spec (parseSpec), across all its sections. */
export function requirementCount(doc) {
  return doc.sections.reduce((n, s) => n + s.requirements.length, 0);
}

/** `.../archive/2026-12-08-add-x` → `2026-12-08`, or "". */
export function archiveDate(dir) {
  return /^(\d{4}-\d{2}-\d{2})-/.exec(basename(dir))?.[1] ?? "";
}

/** Active changes with those in progress first; otherwise order is kept. */
export function orderChanges(changes, inProgress) {
  return changes
    .map((c, i) => [c, i, inProgress(c) ? 0 : 1])
    .sort((a, b) => a[2] - b[2] || a[1] - b[1])
    .map(([c]) => c);
}
