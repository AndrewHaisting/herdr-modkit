// node test/parse.test.mjs
import assert from "node:assert/strict";
import * as P from "../mods/cellar-openspec-gui/parse.js";

assert.equal(P.changeDirOf("/r/openspec/changes/add-x/specs/a/spec.md"), "/r/openspec/changes/add-x");
assert.equal(P.changeDirOf("/r/openspec/changes/archive/2026-01-01-add-x/tasks.md"), "/r/openspec/changes/archive/2026-01-01-add-x");
assert.equal(P.changeDirOf("/r/openspec/changes/archive"), null);
assert.equal(P.changeDirOf("/r/README.md"), null);
assert.equal(P.changeName("/r/openspec/changes/archive/2026-01-01-add-x"), "add-x");

const spec = P.parseSpec(`# Spec Delta

## Purpose

Why it exists.

## ADDED Requirements

### Requirement: One
The system SHALL do one.

#### Scenario: First
- **WHEN** a
- **THEN** b

#### Scenario: Second
- **WHEN** c
- **THEN** d

## REMOVED Requirements

### Requirement: Old
**Reason**: gone
`);
assert.equal(spec.title, "Spec Delta");
assert.deepEqual(spec.sections.map((s) => s.op), [null, "ADDED", "REMOVED"]);
assert.equal(spec.sections[0].intro, "Why it exists.");
assert.equal(spec.sections[1].requirements[0].body, "The system SHALL do one.");
assert.deepEqual(spec.sections[1].requirements[0].scenarios.map((s) => s.name), ["First", "Second"]);
assert.deepEqual(P.opCounts(spec), { ADDED: 1, REMOVED: 1 });

const tasksText = `# Tasks

## 1. Setup
- [x] 1.1 Do a
- [ ] 1.2 Do b
  - [ ] nested

## 2. Ship
- [ ] 2.1 Do c
Some note.
`;
const tasks = P.parseTasks(tasksText);
assert.equal(tasks.total, 4);
assert.equal(tasks.done, 1);
assert.equal(tasks.groups[0].items[2].indent, 1);
assert.equal(tasks.groups[1].notes, "Some note.");
const toggled = P.toggleTaskLine(tasksText, tasks.groups[0].items[1].line);
assert.equal(P.parseTasks(toggled).done, 2);
assert.equal(P.toggleTaskLine(tasksText, 0), null);

const c = { start: 4, end: 9, source: "hello" };
assert.deepEqual(P.anchorComment("abc hello", c), { start: 4, end: 9 });
assert.deepEqual(P.anchorComment("xx hello", c), { start: 3, end: 8 });
assert.equal(P.anchorComment("bye", c), null);

const msg = P.reviewMessage({ change: "/r/openspec/changes/add-x" }, [{ label: "design.md", quote: "q", note: "n" }]);
assert.match(msg, /"add-x" \(openspec\/changes\/add-x\)/);
assert.match(msg, /1\. design\.md\n   > q\n   n/);

// openspec-parsing: Change membership, Change names and archived state
assert.equal(P.changeDirOf("/r/openspec/specs/a/spec.md"), null);
assert.equal(P.changeDirOf("/r/openspec/changes/add-x"), "/r/openspec/changes/add-x");
assert.equal(P.changeName("/r/openspec/changes/add-x"), "add-x");
assert.equal(P.isArchived("/r/openspec/changes/archive/2026-01-01-add-x"), true);
assert.equal(P.isArchived("/r/openspec/changes/add-x"), false);

// openspec-parsing: Change artifacts
{
  const dir = "/r/openspec/changes/add-x";
  const f = (rel) => ({ path: `${dir}/${rel}`, text: rel });
  const c = P.classifyChange(dir, [
    f("tasks.md"), f("specs/user-auth/notes.md"), f("specs/user-auth/spec.md"), f("notes.md"),
    f("design.md"), f("specs/identity/user-auth/spec.md"), f("proposal.md"), f("specs/billing/spec.md"),
  ]);
  assert.equal(c.proposal.text, "proposal.md");
  assert.equal(c.design.text, "design.md");
  assert.equal(c.tasks.text, "tasks.md");
  assert.deepEqual(c.specs.map((s) => s.cap), ["billing", "identity/user-auth", "user-auth"]);
  assert.deepEqual(c.other.map((o) => o.rel), ["notes.md", "specs/user-auth/notes.md"]);
}

// openspec-parsing: Spec detection
assert.equal(P.looksLikeSpec("# S\n\n### Requirement: One\nx"), true);
assert.equal(P.looksLikeSpec("# Notes\n\nRequirement: not a heading\n## Requirement: wrong level"), false);

// openspec-parsing: Spec structure, Delta operations
{
  const s = P.parseSpec(`# Title

Intro text.

## added requirements

#### Scenario: Stray
- loose

### Requirement: A
Body A.
`);
  assert.equal(s.title, "Title");
  assert.equal(s.sections[0].heading, null);
  assert.equal(s.sections[0].intro, "Intro text.");
  assert.equal(s.sections[1].op, "ADDED");
  assert.match(s.sections[1].intro, /#### Scenario: Stray/);
  assert.deepEqual(s.sections[1].requirements.map((r) => [r.name, r.body, r.scenarios.length]), [["A", "Body A.", 0]]);

  const early = P.parseSpec("### Requirement: Early\nText.\n\n#### Scenario: S\n- **WHEN** a\n- **THEN** b\n");
  assert.equal(early.sections.length, 1);
  assert.equal(early.sections[0].heading, null);
  assert.equal(early.sections[0].op, null);
  assert.equal(early.sections[0].requirements[0].name, "Early");
  assert.equal(early.sections[0].requirements[0].scenarios[0].name, "S");

  const ops = P.parseSpec("## MODIFIED Requirements\n### Requirement: M\nm\n## RENAMED Requirements\n### Requirement: R\nr\n");
  assert.deepEqual(ops.sections.map((x) => x.op), ["MODIFIED", "RENAMED"]);
  assert.deepEqual(P.opCounts(ops), { MODIFIED: 1, RENAMED: 1 });
}

// openspec-parsing: Task list structure
{
  const t = P.parseTasks(`# Tasks

Read me first.
* [ ] loose item

## 1. Group
- [X] upper-case done
* [ ] star item
\t- [ ] tab-indented
- plain bullet
- [~] tilde
- []  empty
`);
  assert.equal(t.title, "Tasks");
  // Text before the first item stays in the intro; the item opens an untitled group.
  assert.equal(t.intro, "Read me first.");
  assert.equal(t.groups[0].title, null);
  assert.deepEqual(t.groups[0].items.map((i) => i.text), ["loose item"]);
  assert.equal(t.groups[1].title, "1. Group");
  assert.deepEqual(t.groups[1].items.map((i) => [i.text, i.done, i.indent]),
    [["upper-case done", true, 0], ["star item", false, 0], ["tab-indented", false, 1]]);
  assert.match(t.groups[1].notes, /plain bullet[\s\S]*\[~\] tilde[\s\S]*\[\]  empty/);
  assert.equal(t.total, 4);
  assert.equal(t.done, 1);
}

console.log("parse tests passed");
