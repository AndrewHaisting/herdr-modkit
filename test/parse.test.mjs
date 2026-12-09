// node test/parse.test.mjs
import assert from "node:assert/strict";
import * as P from "../mods/openspec-viewer/parse.js";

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

console.log("parse tests passed");
