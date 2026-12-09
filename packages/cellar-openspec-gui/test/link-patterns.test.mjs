// node test/link-patterns.test.mjs
// Checks which clicked paths the mod's link_handlers claim (openspec-path-scope).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const manifest = JSON.parse(readFileSync(new URL("../mods/cellar-openspec-gui/mod.json", import.meta.url), "utf8"));

// Herdr's patterns may start with an inline (?i), which JavaScript spells as the `i` flag.
const patterns = manifest.link_handlers
  .filter((h) => h.kind === "file")
  .map((h) => (h.pattern.startsWith("(?i)") ? new RegExp(h.pattern.slice(4), "i") : new RegExp(h.pattern)));
assert.ok(patterns.length > 0, "mod.json declares no file link handlers");

const handled = (path) => patterns.some((re) => re.test(path));

const yes = [
  // Change folders are handled
  "/r/openspec/changes/add-x",
  "/r/openspec/changes/add-x/",
  "/r/openspec/changes/archive/2026-01-01-add-x",
  // OpenSpec Markdown files are handled
  "/r/openspec/changes/add-x/specs/user-auth/spec.md",
  "/r/openspec/specs/user-auth/spec.md",
  "/r/openspec/changes/add-x/NOTES.MD",
  "/r/openspec/changes/add-x/notes.markdown",
];
const no = [
  // Other paths are not handled
  "/r/README.md",
  "/r/docs/guide.md",
  "/r/openspec/config.yaml",
  "/r/openspec/changes/add-x/.openspec.yaml",
  "/r/openspec/changes",
  "/r/openspec/specs",
  "/r/openspec/specs/user-auth",
  "/r/openspec/AGENTS.md",
];

for (const p of yes) assert.ok(handled(p), `should handle ${p}`);
for (const p of no) assert.ok(!handled(p), `should not handle ${p}`);

console.log("link pattern tests passed");
