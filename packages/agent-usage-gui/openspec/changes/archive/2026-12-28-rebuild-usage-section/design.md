The breakdown is the legend, so a row's color always matches its bar segment. Expanding a company replaces its segment with one shade of the company color per model.

The line is a rolling average rather than cost because it shares the token axis. Cost would need a second scale, which makes the crossing points meaningless.

Colors belong to the entity, not its rank in the current range, so changing the range doesn't recolor a project or model. Adjacent colors were checked for color vision deficiencies.

Aggregation lives in `usage-breakdown.js` with no Herdr imports, so Node can test it. `usage-section.js` only draws.
