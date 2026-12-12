## Context

The dashboard currently renders independent progress rulers. The collector persists full snapshots under a lock and polls limits separately.

## Goals

Use layout 10 for paired quota charts and preserve the existing dashboard and sidebar data flows.

## Decisions

Use a dashboard-specific time-series model derived from prepared hourly data and provider readings. Anchor consumption to the reported percentage and share one local activity profile across weekly forecasts. Integrate the profile in elapsed time using local time boundaries.

Use the existing snapshot lock to carry first-full observations forward for each reset. Keep the optional timestamp compatible with version 1 snapshots.

## Risks / Trade-offs

Local hourly history estimates consumption and can miss usage from another machine. Use linear weekly pace when the local history is sparse.

## Migration Plan

Read existing snapshots directly. The next full collection populates the longer hourly history and records observed exhaustion.
