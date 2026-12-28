## Why

Everything under the quota charts competed for attention: filter pills, four totals, a chart, three breakdown columns and a heatmap. It took reading to answer "where did my usage go?".

## What Changes

- Rename the quota section to **Limits** and rebuild everything below it as **Usage**.
- Replace the columns with one breakdown, by model, project or agent, that doubles as the legend for a stacked bar chart.
- Group models by company and let each company expand into its models.
- Draw a rolling average over the bars and move per-bar details into a tooltip.
- Keep the Activity heatmap, now always covering all agents and projects.
- **Removed:** agent and project filters, reply and project counts, Biggest Sessions, and the jump to an open space.

## Capabilities

### Modified Capabilities

- `usage-ui`: the Usage section replaces the toolbar, chart and columns.
- `usage-aggregation`: `buildUsage` replaces `buildRangeView`.

## Impact

Collection, quota charts and the sidebar are unchanged. This supersedes the History section proposed in `dashboard-sections-and-naming`.
