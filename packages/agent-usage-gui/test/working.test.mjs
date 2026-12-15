import test from "node:test";
import assert from "node:assert/strict";
import { workingRoster } from "../mods/agent-usage-gui/working.js";

const parent = { address: "t1", status: "working", tab_name: "Review", space_name: "Modkit" };
const child = { address: "t2", parent: "t1", state: "live", status: "working", name: "tests" };

test("counts a helper with a pane once and keeps its parent", () => {
  const result = workingRoster([parent, { address: "t2", pane: "p2", status: "working" }], [
    { ...parent, state: "live" }, child,
  ]);
  assert.equal(result.total, 2);
  assert.equal(result.rows[1].command, "pane.focus");
  assert.equal(result.helpers, 1);
  assert.equal(result.rows[0].context, "Modkit");
  assert.equal(result.rows[1].context, "Review");
  assert.equal(result.rows[1].name, "tests");
});

test("includes nested background work independently of the parent's status", () => {
  const result = workingRoster([{ ...parent, status: "idle" }], [
    child, { ...child, address: "t3", parent: "t2", name: "lint" },
    { ...child, address: "t4", state: "finished" },
    { ...child, address: "t5", status: "blocked" },
  ]);
  assert.equal(result.total, 2);
  assert.deepEqual(result.rows.map(row => row.context), ["Review", "tests"]);
});

test("pane status takes precedence and idle agents do not count", () => {
  assert.equal(workingRoster([{ ...child, status: "idle" }], [child]).total, 0);
});

test("orders background helpers under their parent and targets each terminal separately", () => {
  const { rows } = workingRoster([{ ...parent, pane: "p1" }], [
    { ...child, parent: "t2", address: "t3" }, child, { ...child, address: "t4" },
  ]);
  assert.deepEqual(rows.map(r => [r.address, r.command, r.lines]), [
    ["t1", "pane.focus", []],
    ["t2", "terminal.peek", [false]],
    ["t3", "terminal.peek", [false, true]],
    ["t4", "terminal.peek", [true]],
  ]);
});
