// Pure helpers: no herdr imports, so they can be tested with plain node.

/** The change folder a path belongs to, e.g. `/repo/openspec/changes/add-x`
 *  (or `.../changes/archive/2026-01-01-add-x`), or null if it isn't in one. */
export function changeDirOf(path) {
  const m = /^(.*?\/openspec\/changes\/(?:archive\/)?[^/]+)(?:\/|$)/.exec(path);
  if (!m) return null;
  // `openspec/changes/archive` itself isn't a change.
  if (/\/changes\/archive$/.test(m[1])) return null;
  return m[1];
}

/** The repo folder holding `openspec/`, for a path inside it. */
export function openspecRootOf(path) {
  const m = /^(.*?)\/openspec(?:\/|$)/.exec(path);
  return m ? m[1] : null;
}

export function basename(path) {
  return path.replace(/\/+$/, "").split("/").pop();
}

export function dirname(path) {
  const p = path.replace(/\/+$/, "");
  const i = p.lastIndexOf("/");
  return i <= 0 ? "/" : p.slice(0, i);
}

/** Joins a relative link onto a folder, resolving `.` and `..`. */
export function resolvePath(dir, rel) {
  if (rel.startsWith("/")) return rel;
  const parts = dir.split("/");
  for (const seg of rel.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") parts.pop();
    else parts.push(seg);
  }
  return parts.join("/") || "/";
}

/** `2026-12-08-add-net-worth-page` → `add-net-worth-page`. */
export function changeName(dir) {
  return basename(dir).replace(/^\d{4}-\d{2}-\d{2}-/, "");
}

export function isArchived(dir) {
  return /\/changes\/archive\//.test(dir);
}

/** Sorts a change's Markdown files into its OpenSpec artifacts.
 *  `files` is a list of {path, text}; paths are absolute. */
export function classifyChange(dir, files) {
  const out = { proposal: null, design: null, tasks: null, specs: [], other: [] };
  for (const f of files) {
    const rel = f.path.slice(dir.length + 1);
    if (rel === "proposal.md") out.proposal = f;
    else if (rel === "design.md") out.design = f;
    else if (rel === "tasks.md") out.tasks = f;
    else if (/^specs\/.+\/spec\.md$/.test(rel)) out.specs.push({ ...f, cap: rel.slice(6, -8) });
    else out.other.push({ ...f, rel });
  }
  out.specs.sort((a, b) => a.cap.localeCompare(b.cap));
  out.other.sort((a, b) => a.rel.localeCompare(b.rel));
  return out;
}

const OP_RE = /^##\s+(ADDED|MODIFIED|REMOVED|RENAMED)\s+Requirements\s*$/i;

/** Whether a Markdown file reads as an OpenSpec spec (it has requirements). */
export function looksLikeSpec(text) {
  return /^###\s+Requirement:/m.test(text);
}

/**
 * Splits a spec (a main spec or a change's delta spec) into sections,
 * requirements and scenarios. Text that isn't a requirement stays as Markdown.
 *
 * Returns { title, sections: [{ op, heading, intro, requirements: [{ name, body, scenarios: [{ name, body }] }] }] }
 * where `op` is ADDED / MODIFIED / REMOVED / RENAMED, or null for plain sections.
 */
export function parseSpec(text) {
  const lines = text.split("\n");
  const doc = { title: null, sections: [] };
  let section = null;
  let req = null;
  let scen = null;
  let buf = [];

  const flush = () => {
    const body = buf.join("\n").trim();
    buf = [];
    if (scen) scen.body = body;
    else if (req) req.body = body;
    else if (section) section.intro = body;
    else if (body) {
      section = { op: null, heading: null, intro: body, requirements: [] };
      doc.sections.push(section);
    }
  };
  const newSection = (op, heading) => {
    flush();
    req = null;
    scen = null;
    section = { op, heading, intro: "", requirements: [] };
    doc.sections.push(section);
  };

  for (const line of lines) {
    let m;
    if (!doc.title && !section && (m = /^#\s+(.+)$/.exec(line))) {
      doc.title = m[1].trim();
    } else if ((m = OP_RE.exec(line))) {
      newSection(m[1].toUpperCase(), line.replace(/^##\s+/, "").trim());
    } else if ((m = /^##\s+(.+)$/.exec(line))) {
      newSection(null, m[1].trim());
    } else if ((m = /^###\s+Requirement:\s*(.*)$/.exec(line))) {
      flush();
      if (!section) newSection(null, null);
      scen = null;
      req = { name: m[1].trim(), body: "", scenarios: [] };
      section.requirements.push(req);
    } else if (req && (m = /^####\s+Scenario:\s*(.*)$/.exec(line))) {
      flush();
      scen = { name: m[1].trim(), body: "" };
      req.scenarios.push(scen);
    } else {
      buf.push(line);
    }
  }
  flush();
  return doc;
}

/** Counts requirements by op across a parsed spec. */
export function opCounts(doc) {
  const c = {};
  for (const s of doc.sections) if (s.op) c[s.op] = (c[s.op] ?? 0) + s.requirements.length;
  return c;
}

const TASK_RE = /^(\s*)[-*]\s+\[([ xX])\]\s+(.*)$/;

/**
 * Parses tasks.md into groups of checkbox items.
 * Returns { title, intro, groups: [{ title, items: [{ line, done, text, indent }], notes }], done, total }.
 * `line` is the zero-based line index, for toggling.
 */
export function parseTasks(text) {
  const lines = text.split("\n");
  const out = { title: null, intro: "", groups: [], done: 0, total: 0 };
  let group = null;
  let notes = [];
  const intro = [];
  const flushNotes = () => {
    if (group) group.notes = notes.join("\n").trim();
    notes = [];
  };
  lines.forEach((line, i) => {
    let m;
    if (!out.title && !group && (m = /^#\s+(.+)$/.exec(line))) {
      out.title = m[1].trim();
    } else if ((m = /^##\s+(.+)$/.exec(line))) {
      flushNotes();
      group = { title: m[1].trim(), items: [], notes: "" };
      out.groups.push(group);
    } else if ((m = TASK_RE.exec(line))) {
      if (!group) {
        group = { title: null, items: [], notes: "" };
        out.groups.push(group);
      }
      const done = m[2] !== " ";
      group.items.push({ line: i, done, text: m[3], indent: Math.floor(m[1].replace(/\t/g, "  ").length / 2) });
      out.total += 1;
      if (done) out.done += 1;
    } else if (group) {
      notes.push(line);
    } else {
      intro.push(line);
    }
  });
  flushNotes();
  out.intro = intro.join("\n").trim();
  return out;
}

/** Flips the checkbox on one line of tasks.md. */
export function toggleTaskLine(text, lineIndex) {
  const lines = text.split("\n");
  const line = lines[lineIndex];
  const m = TASK_RE.exec(line ?? "");
  if (!m) return null;
  lines[lineIndex] = line.replace(/\[([ xX])\]/, m[2] === " " ? "[x]" : "[ ]");
  return lines.join("\n");
}

/** Where a comment's quote sits in its block now: its saved range if the text
 *  there is unchanged, else the first place the quote appears, else null. */
export function anchorComment(blockText, c) {
  if (blockText.slice(c.start, c.end) === c.source) return { start: c.start, end: c.end };
  const i = blockText.indexOf(c.source);
  if (i >= 0) return { start: i, end: i + c.source.length };
  return null;
}

/** The message sent to the agent for a set of review comments. */
export function reviewMessage(target, comments) {
  const where = target.change
    ? `the OpenSpec change "${changeName(target.change)}" (${relToRepo(target.change)})`
    : `${relToRepo(target.path)}`;
  const lines = [`Review comments on ${where}:`, ""];
  comments.forEach((c, i) => {
    lines.push(`${i + 1}. ${c.label}`);
    const quote = c.quote.length > 400 ? `${c.quote.slice(0, 400)}…` : c.quote;
    for (const q of quote.split("\n")) lines.push(`   > ${q}`);
    for (const n of c.note.trim().split("\n")) lines.push(`   ${n}`);
    lines.push("");
  });
  lines.push(target.change
    ? "Please revise the change's artifacts to address these comments, then summarize what you changed."
    : "Please address these comments, then summarize what you changed.");
  return lines.join("\n");
}

/** A path relative to its repo (from `openspec/` on), for messages and labels. */
export function relToRepo(path) {
  const root = openspecRootOf(path);
  return root ? path.slice(root.length + 1) : path;
}
