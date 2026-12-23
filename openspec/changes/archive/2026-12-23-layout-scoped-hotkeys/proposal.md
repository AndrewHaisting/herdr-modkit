## Why
Installing Daily Driver Layout changed Cmd+N, Cmd+T and Cmd+Shift+U in every Herdr layout.

## What Changes
- Bind the shortcuts only while Daily Driver Layout is active.
- Restore the global bindings replaced by older versions on install or removal.

## Capabilities
### Modified Capabilities
- `herdr-modkit-keys` scopes the Daily Driver shortcuts to the layout and migrates global ones.

## Impact
Affects the installer, the layout's `keys.json` and its tests. Cmd+Shift+U no longer opens Agent Usage from other layouts.
