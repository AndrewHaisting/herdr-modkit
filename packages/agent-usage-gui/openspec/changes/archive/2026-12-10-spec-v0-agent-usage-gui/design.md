# Design

## Context

See `proposal.md` (Why). `agent-usage-gui` v0 is already implemented as a zero-dependency Herdr package split cleanly across pure Node logic and Herdr `gpui-kit` UI:

- `mods/agent-usage-gui/collect.mjs` — standalone Node CLI & importable module that scans local Claude Code, Codex, and Antigravity quotas and transcripts, emitting a version-1 JSON snapshot.
- `mods/agent-usage-gui/pace.js` — pure quota window evaluation, damping/forecasting, sidebar row selection, dialog ruler construction, and formatting helpers.
- `mods/agent-usage-gui/reduce.js` — pure document normalization, range bucketing, cross-filtering, model name formatting, and 26-week heatmap builder.
- `mods/agent-usage-gui/glance.js` and `mods/agent-usage-gui/main.js` — Herdr `gpui-kit` views sharing limits through `herdr` shared state (`agent-usage-gui.limits`) and `~/.local/state/agent-usage-gui/snapshot.json`.
- `test/usage.test.mjs` — `node --test` suite covering the pure modules and collector CLI.

## Goals / Non-Goals

**Goals:**
- Establish `packages/agent-usage-gui/openspec/` following the package-local OpenSpec convention used by `packages/cellar-openspec-gui/openspec/`.
- Capture the observable v0 contract across four cohesive capabilities (`usage-collection`, `quota-pace`, `usage-aggregation`, `usage-ui`) so future feature and bug-fix changes can express clean deltas against it.
- Keep verification lightweight: automated tests in plain `node --test` for pure/CLI capabilities and targeted manual checks in Herdr for `usage-ui`.

**Non-Goals:**
- Changing v0 mod behavior or fixing the quirks noted under Risks in this baseline change.
- Introducing external runtime or test dependencies.

## Decisions

**Package-local `openspec/` root (`packages/agent-usage-gui/openspec/`).** The repo root `openspec/` is reserved for repo-wide changes (like `cellar` itself), while package-specific specs live inside each package (`packages/cellar-openspec-gui/openspec/`). `cellar-openspec-gui` automatically discovers every `openspec/` folder within four levels under the repo root, so keeping specs inside `packages/agent-usage-gui/openspec/` keeps the package self-contained and visible in the viewer.

**Four capability boundaries aligned with module seams.** Splitting v0 into `usage-collection`, `quota-pace`, `usage-aggregation`, and `usage-ui` mirrors the data pipeline (`collect.mjs` → `pace.js` / `reduce.js` → `glance.js` + `main.js`) without over-fragmenting into single-function specs or lumping everything into one monolithic file.

**Specs describe implemented v0 behavior as-is.** Just like `packages/cellar-openspec-gui`'s baseline spec change, this change records what v0 actually does and calls out rough edges under Risks so follow-up changes can make deliberate behavior decisions.

## Risks / Trade-offs

Known v0 quirks observed while writing this baseline spec (left out of required behavior or noted here for deliberate follow-up changes):

- **Collapsed rail truncates at 3 rows (`glance.js`).** `renderRail` slices `rows.slice(0, 3)`, so if Antigravity 3P is active (creating a 4th row), it disappears when the sidebar is collapsed. → Follow-up change: either show all active rows compactly in rail mode or sort by urgency before slicing.
- **Global top-50 session cap can starve quieter agents (`collect.mjs`).** `sessionList.slice(0, TOP_SESSIONS)` keeps the top 50 sessions overall by tokens (despite a comment mentioning per-agent + recent sessions), so heavy usage in one agent can crowd out another agent's sessions in the dialog's Biggest Sessions list. → Follow-up change: keep top N per agent plus recent sessions.
- **Session token totals are lifetime totals, not range-clipped (`reduce.js`).** `buildRangeView` selects sessions whose `last` timestamp falls in the chosen range, then displays each session's total tokens across its whole lifetime. → Follow-up change: clarify in the UI or clip session totals to the active range if per-range session metrics are desired.
- **Codex sidebar row never marks stale (`pace.js`).** `buildSidebarRows` hardcodes `stale: false` for Codex even if the latest `rate_limits` reading is older than 6 hours (unlike Claude and Antigravity). → Follow-up change: apply the same `STALE_MS` check to `limits.codex.at`.
- **Chart bar hover readout always marks cost as estimated (`main.js`).** `renderChart` calls `fmtMoney(hovered.cost, true)` unconditionally even when every row in the hovered bar came from direct Claude `cost-state`. → Follow-up change: track `est` per bar in `reduce.js` and pass `hovered.est`.
- **Automated coverage of pure edge cases is partial (`test/usage.test.mjs`).** Core happy paths are tested today, while several specified edge cases (worktree path normalization, Antigravity cache TTL & stale fallback, resumed Claude cost-chain subtraction, project name disambiguation, `All`-range weekly bucketing) do not yet have dedicated unit tests. → Add targeted tests in `tasks.md` or a follow-up change before/after review.
