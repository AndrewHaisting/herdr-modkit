# Design

## Context

Quota builders and historical usage metadata supply labels independently. Both views share an icon renderer.

## Goals / Non-Goals

Keep provider identity consistent across views without migrating session data or requiring a personal sidebar installation.

## Decisions

Keep `codex` as the lookup key and change display strings in both paths and the palette. Bundle the sidebar assets locally: Claude and Antigravity already match. Tint the knot white at 80% opacity in the shared renderer, preserving native colors for the other images.

## Risks / Trade-offs

Bundled copies can drift. Compare all three files byte for byte when refreshing icons.
