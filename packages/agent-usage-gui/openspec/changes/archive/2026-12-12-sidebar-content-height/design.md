## Context

Herdr layout blocks use pixel sizes or weights. The sidebar’s configured pixel size is the initial height.

## Goals / Non-Goals

Fit the block to the current widget content across sidebar modes and zoom levels.

## Decisions

Measure an inner container that cannot shrink to the block’s current height. Convert the measured height to layout pixels, round up, and resize the widget’s own block only when its configured size differs. Resolve the block by `props.block` or the default mod ID.

## Risks / Trade-offs

An unusually short window can limit the overall sidebar space available. The widget requests its measured height through Herdr’s layout API.
