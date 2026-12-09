# Tasks

## 1. openspec-parsing tests

- [x] 1.1 In `test/parse.test.mjs`, add the missing "Change membership" and "Change names and archived state" checks: a main spec path belongs to no change, and active versus archived name and state. Verify `node test/parse.test.mjs` passes.
- [x] 1.2 Add "Change artifacts" checks: standard artifacts, a nested capability path, other files at the top and under `specs/`, and ordering. Verify the test passes.
- [x] 1.3 Add "Spec detection" checks for a file with and a file without a `### Requirement:` line. Verify the test passes.
- [x] 1.4 Add "Spec structure" and "Delta operations" checks: text between the title and the first section, a requirement before any section, a scenario heading before any requirement, and a lower-case operation heading. Verify the test passes.
- [x] 1.5 Add "Task list structure" checks: items before any group, the task list's intro, `* [ ]` items, a tab-indented item, and lines that are not items (`- plain`, `- [~]`, `- []`). Verify the test passes and the totals match the spec.

## 2. openspec-path-scope tests

- [x] 2.1 Create `test/link-patterns.test.mjs`. It reads `link_handlers` from `mods/openspec-viewer/mod.json`, turns a leading `(?i)` into the `i` flag, and asserts every path in the spec's scenarios is handled or not handled as specified. Verify `node test/link-patterns.test.mjs` passes.
- [x] 2.2 Add `node test/link-patterns.test.mjs` to the README's Develop section. Verify both test commands, run as written there, pass.

## 3. link-opening manual checks in Herdr

- [x] 3.1 Install the mod from this worktree and run `herdr-app check` on it. Verify the check reports no errors. (The installed link points at the main checkout, whose mod code is identical to this branch, so it was left in place. `herdr-app check` passed on both copies.)
- [x] 3.2 "Open beside the terminal": in a tab with no viewer, Cmd-click `openspec/changes/spec-existing-viewer-behavior/tasks.md`. Verify a viewer opens to the right of that terminal and shows this change.
- [x] 3.3 "Reuse the tab's viewer": with the viewer open, Cmd-click another handled path in that tab's terminal, then repeat with viewers open in two tabs. Verify no new pane opens and only the clicked tab's viewer switches.
- [x] 3.4 "Files open within their change" and "Trailing slashes ignored": click `design.md`, one delta spec, the change folder with a trailing slash, and a main spec. Verify each opens as the spec describes. Main specs exist only after archiving, so the main-spec click may wait until after archive. (Checked in Herdr except the main-spec click, which moved to Workflow follow-up.)
- [x] 3.5 "Only file links": Cmd-click a web URL and `README.md`. Verify neither opens a viewer.
- [x] 3.6 "Open in a new tab without a source pane": find a way to click a handled link that has no source pane. Verify the viewer opens in a new tab. If Herdr has no such click, record that in this task and mark it done. (No click in Herdr without a source pane is known, so this path was not checked by hand. It is still specified because link.js handles it.)

## Workflow follow-up

- Archive the change so the three specs move into `openspec/specs/`, then open one of them in the viewer. This is the main-spec click left over from 3.4: it should show that spec on its own.
- Propose follow-up changes for the gaps listed in design.md under Risks.
