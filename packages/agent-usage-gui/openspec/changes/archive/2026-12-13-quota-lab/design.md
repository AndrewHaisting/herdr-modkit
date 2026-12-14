Keep the existing polling cadence and active-window checks. Save changed quota metadata under the collector lock, with no transcript scans on fast polls. Reconstruct token deltas only when the dialog runs, replaying Codex readings from local logs. Ignore small reset-time variations and lagging percentages within the same window.

Use the median of recent tokens per percentage point to resist outliers. The range describes sample variation. Evaluate each subsequent interval with earlier samples only. Keep OpenCode activity separate because its provider ID does not identify the subscription.
