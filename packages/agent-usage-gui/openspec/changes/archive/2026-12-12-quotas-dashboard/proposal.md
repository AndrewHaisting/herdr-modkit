# Proposal

## Why

Quota bars show the current reading but make it difficult to see when usage is likely to hit the cap and how long the wait will be.

## What Changes

- Give each quota pool two time-based charts with pace, estimated usage, and exhaustion markers.
- Learn weekly pacing from recent local activity and persist observed exhaustion across refreshes.

## Capabilities

### New Capabilities

### Modified Capabilities

- `quota-pace` gains dashboard time-series forecasts and weekly activity weighting.
- `usage-collection` retains hourly history and exhaustion observations.
- `usage-ui` renders paired quota charts and immediate hover details.

## Impact

The usage collector and the dashboard Quotas section change. Existing snapshots remain readable.
