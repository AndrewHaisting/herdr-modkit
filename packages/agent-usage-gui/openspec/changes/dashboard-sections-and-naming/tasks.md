# Tasks

## 1. Naming and Data Builders (`pace.js` & `glance.js`)

- [ ] 1.1 Rename `pace.js` exports after their consumers (`buildDialogRulers` → `buildQuotaRulers`, `buildSidebarRows` → `buildGlanceRows`, `buildSidebarPools` → `buildGlancePools`, `sidebarStatus` → `glanceStatus`) and update `packages/agent-usage-gui/test/usage.test.mjs` to test the renamed exports (including `glanceStatus`); verify `node --test packages/agent-usage-gui/test/usage.test.mjs` passes.
- [ ] 1.2 Update `packages/agent-usage-gui/mods/agent-usage-gui/glance.js` to import and call the renamed `pace.js` helpers and replace "sidebar widget" / "dialog" identifiers and comments (e.g., `openDialog` → `openDashboard`) with Glance/Dashboard terminology without changing Glance visuals or behavior; verify `herdr-app check` passes on `packages/agent-usage-gui/mods/agent-usage-gui`.

## 2. Shared Dashboard Kit and Sections (`dashboard/`)

- [ ] 2.1 Create `packages/agent-usage-gui/mods/agent-usage-gui/dashboard/kit.js` with `MONO`, `fade`, `fmtShortDate`, `fmtPct`, `panel`, `blockLabel`, and `sectionHeader(t, { id, title, meta, controls, below, disclosure })` rendering uppercase ~22px `t.muted` headings with no accent bar and sibling `controls`; verify module syntax and exports load cleanly via `node --check`.
- [ ] 2.2 Create `packages/agent-usage-gui/mods/agent-usage-gui/dashboard/quotas.js` implementing `QuotasSection(host) -> { render(t) }` with `host.version`-keyed `buildQuotaRulers` caching, freshness + pace verdict + scope note meta line, right-aligned legend (`used`, `projected at reset`, `even pace`), optional Antigravity note, and 2-column ruler grid; verify with unit tests or `node --check` that Quotas reads only `host.data.limits` and formats the verdict/meta line accurately.
- [ ] 2.3 Create `packages/agent-usage-gui/mods/agent-usage-gui/dashboard/history.js` implementing `HistorySection(host, { openSpaceForProject }) -> { render(t), onKey(e, cx), clearOne(cx), setRange(id, cx), toggle(cx) }` with collapsed-by-default disclosure, collapsed summary (range, active filters, tokens, cost, hints), expanded range tabs + agent pills + always-visible project slot, KPIs, stacked activity chart, 3-column breakdown, and 26-week heatmap labelled `"last 26 weeks, whatever the range"`; verify `1`–`4` update range without expanding, `H` toggles, and `clearOne` clears project then agent filter without collapsing.

## 3. Dashboard Shell, Router, and Documentation

- [ ] 3.1 Create `packages/agent-usage-gui/mods/agent-usage-gui/dashboard/dashboard.js` implementing the Dashboard shell (fixed header with title, working-agents badge, `"Refreshing…"` when busy, Refresh `R`, Close, and no header freshness timestamp; scroll container; error banner; Quotas then History section order; `openSpaceForProject`; key routing and `setRange` delegation with zero usage state); verify `node --check` passes.
- [ ] 3.2 Refactor `packages/agent-usage-gui/mods/agent-usage-gui/main.js` into a thin router (`props()?.role === "side"` → `Glance`, else `Dashboard`) and data-lifecycle host (`restore`, `collect`, `applyDoc`, timers, mod commands `"refresh"` and range IDs) passing one `host` object to `Dashboard`; verify `herdr-app check` passes on `packages/agent-usage-gui/mods/agent-usage-gui`.
- [ ] 3.3 Update `packages/agent-usage-gui/README.md` to use the settled Glance (`expanded` / `rail`), Dashboard, Quotas, and History terminology; verify no stale "sidebar widget" or "full usage dialog" view names remain in `README.md`.

## 4. End-to-End Verification

- [ ] 4.1 Run `herdr-app check` on `packages/agent-usage-gui/mods/agent-usage-gui` and `node --test packages/agent-usage-gui/test/*.test.mjs`, and verify both succeed with zero errors.
- [ ] 4.2 Verify manually in Herdr that Glance (`expanded` and `rail`) is visually unchanged and that Dashboard opens with Quotas visible, History collapsed with summary, `1`–`4` updating collapsed totals, `H` and heading click toggling History without range-tab clicks toggling, and `Escape` clearing project → agent → closing overlay without collapsing History.

## Workflow follow-up

- Archive `dashboard-sections-and-naming` in the implementing PR's final commit once implementation and review are complete (`openspec archive dashboard-sections-and-naming` from `packages/agent-usage-gui`).
- Verify `openspec validate --strict` passes on the updated main specs after archiving.
