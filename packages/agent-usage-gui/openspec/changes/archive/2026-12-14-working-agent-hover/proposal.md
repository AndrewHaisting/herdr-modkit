## Why

The dashboard counts only pane agents. A working helper can be invisible even when its parent has finished.

## What Changes

Count active Herdr terminals once and let users inspect and open each one from the dashboard header.

## Capabilities

### Modified Capabilities

- `usage-ui` gains a live working-agent breakdown.

## Impact

The full dashboard reads Herdr status and optionally looks up context and Git metadata. Usage collection and the compact widget stay unchanged.
