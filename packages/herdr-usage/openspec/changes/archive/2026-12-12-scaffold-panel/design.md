# Design

## Context

Herdr reads palette entries from `mod.json` even when the mod has no visible instance. Cellar discovers packages from their directory structure.

## Goals / Non-Goals

Ship a discoverable overlay with a static view. Layout integrations and dedicated shortcuts are out of scope.

## Decisions

Set `place` to `none` and map the palette title to `mod.open` with `name: herdr-usage`. This avoids a resident command listener. Default-export a single themed `View` from `main.js` and use Herdr’s standard overlay dismissal.

## Risks / Trade-offs

`herdr-app check` verifies rendering, not discoverability. Check the installed manifest target separately and smoke-test palette open and dismissal.
