## Context
Herdr supports `layout:<name>` sections in `keys.json`, which take priority over `global` while that layout is shown.

## Goals / Non-Goals
Limit the shortcuts to the layout and undo older global installs. Cloned layouts with other names do not get the shortcuts.

## Decisions
Keep the former bindings in `legacy-global-keys.json`. A saved backup with a `global` section identifies an older install, which is undone against that file.

## Risks / Trade-offs
Shortcuts stay global until the user reinstalls or removes the layout. Reinstalling with `--no-hotkeys` leaves them unchanged.
