# Proposal

## Why

The viewer shows what a change contains, but not where it stands. You can't see whether it's still being drafted, ready to implement, partway through, or done. You also can't tell whether the agent next to it is working on it right now. That means switching to the agent's pane or reading its scrollback. Herdr already exposes per-terminal labels to mods. OpenSpec's workflows run as named Claude Code skills. With both, the viewer can show the stage without guessing from screen text.

## What Changes

- The viewer header shows the change's **stage, read from its files**: Drafting, Ready, Applying (n/m), Implemented or Archived. It comes from the files the viewer already loads, so it updates live through the existing folder watch.
- The viewer header shows the **live stage** of the agent in the same tab, such as "Claude · applying", when that agent is running an OpenSpec workflow. It is read from the agent terminal's `openspec.stage` / `openspec.change` labels.
- A new **Claude Code hook script** ships with the package. When an OpenSpec skill starts, it sets those labels on the agent's terminal (`hc label $HC_TERMINAL_ID …`). When the turn ends, it removes them. Setup is opt-in: the README shows the `settings.json` snippet, and `./cellar install` does not touch Claude Code settings.
- Agents without the hook, or that aren't Claude Code, show only the stage read from files.

## Capabilities

### New Capabilities
- `workflow-stage`: how the viewer works out and shows a change's stage, both from its files and from the live labels of the agent in the same tab.
- `stage-hook`: the Claude Code hook that maps OpenSpec skill runs to terminal labels and clears them.

### Modified Capabilities

None. Change membership, artifact classification and task parsing (`openspec-parsing`) are used as they are.

## Impact

- `mods/cellar-openspec-gui/main.js`: header gains the stage pill and live-stage text.
- New `mods/cellar-openspec-gui/stage.js`: pure functions for the stage from files, label reading and skill-to-stage mapping, shared by the mod and the hook.
- New `hooks/openspec-stage.mjs` (package root, outside the mod folder): the hook script, run with `node`.
- `README.md`, `RECIPE.md`: document the stage display and how to set up the hook.
- New `test/stage.test.mjs`.
- Depends on `hc label` (`key=` removes a label) and on `terminals()` exposing `labels`. Both are present in the current Herdr.
