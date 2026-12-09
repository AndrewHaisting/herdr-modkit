# Proposal

## Why

The viewer has no specs, so nothing written down says what it should do, and the repo has no OpenSpec content of its own to open in the viewer. Writing specs for how the viewer already reads OpenSpec files, opens links, and limits itself to OpenSpec paths records that behavior before anything changes it. It also gives the viewer a real change and real specs from its own repo to show.

## What Changes

- Add specs for three things the viewer already does, as they are today. No new behavior.
- Add tests for scenarios that are specified but not yet tested, where they can run in plain Node.
- Leave the viewer's code as it is. If checking the specs against the code turns up a gap, record it as an open question in this change, not as a fix.
- Leave rendering, review comments, task toggling and the change picker for later changes.

## Capabilities

### New Capabilities

- `openspec-parsing`: reading OpenSpec content. Finds which change a path belongs to, sorts a change's files into proposal, design, delta specs, tasks and other files, splits a spec into sections, requirements and scenarios, and reads checkbox tasks with their progress.
- `link-opening`: what a Cmd-click on a file link does. It opens the file or change in a viewer pane beside the terminal it came from, or switches the tab's existing viewer to it.
- `openspec-path-scope`: which clicked paths the viewer handles. These are change folders and Markdown files under `openspec/changes/` or `openspec/specs/`. Any other path, including other Markdown files, opens the usual way.

### Modified Capabilities

None. The repo has no specs yet.

## Impact

- Adds `openspec/specs/openspec-parsing/`, `openspec/specs/link-opening/` and `openspec/specs/openspec-path-scope/` when the change is archived.
- Adds tests to `test/`. The mod's code stays the same.
- Specified code: `mods/openspec-viewer/parse.js`, `mods/openspec-viewer/link.js`, and the `link_handlers` in `mods/openspec-viewer/mod.json`.
