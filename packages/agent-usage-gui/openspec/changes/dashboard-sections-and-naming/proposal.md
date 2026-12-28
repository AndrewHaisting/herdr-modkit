# Proposal

> **Partly superseded.** `2026-12-28-rebuild-usage-section` replaced the History section proposed here with **Usage**, and named the quota section **Limits**. Revise this change before implementing it.

## Why

`agent-usage-gui` currently mixes terminology across code, specs, and UI ("sidebar widget", "glance", "rail", "dialog", "overlay", "full dashboard"), and keeps the entire full view inside a single 956-line `main.js` where range and filter controls sit in a top-level toolbar even though they only apply to historical usage and not live quotas. Separating the Dashboard into explicit **Quotas** and **History** sections with clear module ownership and consistent **Glance** / **Dashboard** naming aligns the code architecture, specs, and user experience around the two distinct questions the view answers: "Am I about to run out?" and "Where did my usage go?".

## What Changes

- **Standardize naming across code, specs, and UI:**
  - Rename the compact sidebar view terminology from "sidebar widget" / "sidebar glance" to **Glance** (with `expanded` and `rail` layouts), keeping its existing behaviour unchanged.
  - Rename the full view terminology from "full usage dialog" / "dialog" / "full dashboard" to **Dashboard**, reserving "dialog" / "overlay" strictly for Herdr host plumbing (`overlay`, `closeOverlay`).
  - Rename the Dashboard's two sections to **Quotas** and **History**.
  - Rename `pace.js` builders after their consumers (**BREAKING** for internal module imports): `buildDialogRulers` → `buildQuotaRulers`, `buildSidebarRows` → `buildGlanceRows`, `buildSidebarPools` → `buildGlancePools`, and `sidebarStatus` → `glanceStatus`.
- **Refactor `main.js` into a thin router + data lifecycle host with section modules:**
  - `main.js` routes `role === "side"` to `Glance` and otherwise to `Dashboard`, owns `restore()`, `collect()`, `applyDoc()`, and exposes a single read-only/action `host` contract.
  - `dashboard/dashboard.js` owns the Dashboard shell (header, scroll container, error banner, section order, key routing, and workspace space lookup) with no usage state.
  - `dashboard/quotas.js` (`QuotasSection`) owns cached quota rulers keyed by `host.version`, freshness/verdict metadata, and the quota legend/grid.
  - `dashboard/history.js` (`HistorySection`) owns disclosure state (`expanded`), range/filter state (`range`, `agentFilter`, `projectFilter`), hover state, cached range/heatmap views, and History keyboard handling (`1`–`4`, `H`, Escape filter clearing).
  - `dashboard/kit.js` provides shared Dashboard UI helpers (`sectionHeader`, `panel`, `blockLabel`, `fade`, `MONO`, date/percentage formatters).
- **Restructure the Dashboard UI into Quotas and collapsible History sections:**
  - Remove the "updated Xm ago" timestamp from the Dashboard app header (keeping title, working-agents badge, "Refreshing…" indicator while busy, Refresh button, and Close button).
  - Render muted, uppercase ~22px section headings (`QUOTAS`, `HISTORY`) with no accent bar.
  - Place freshness, a one-line pace verdict, a scope note, and the quota legend in the **Quotas** section header (always open, never affected by range/filters).
  - Make **History** collapsible and collapsed every time the Dashboard opens (in-memory only), showing a summary line with range, active filters, tokens, and cost when collapsed, and moving the range tabs, agent pills, and always-visible project filter slot into History's expanded header.
  - Add `H` (and clicking the History heading row) to toggle History, keep `1`–`4` updating range without expanding History, keep `Escape` clearing project filter → agent filter → closing the overlay without collapsing History, and label the 26-week heatmap as independent of the selected range.

## Capabilities

### New Capabilities

<!-- None: this change restructures and renames existing UI and quota-pace capabilities rather than introducing a separate standalone capability. -->

### Modified Capabilities

- `usage-ui`: Adopt Glance/Dashboard/Quotas/History vocabulary across all requirements; restructure the Dashboard header, Quotas section, collapsible History section (with History-scoped range/filter controls and `H` toggle), and History keyboard/command routing.
- `quota-pace`: Rename `buildDialogRulers` → `buildQuotaRulers`, `buildSidebarRows` → `buildGlanceRows`, `buildSidebarPools` → `buildGlancePools`, and `sidebarStatus` → `glanceStatus` (plus spec requirement titles) to match the Glance/Dashboard/Quotas vocabulary.

## Impact

- **Modified files:** `packages/agent-usage-gui/mods/agent-usage-gui/main.js`, `glance.js`, `pace.js`, `packages/agent-usage-gui/test/usage.test.mjs`, `packages/agent-usage-gui/README.md`.
- **New files:** `packages/agent-usage-gui/mods/agent-usage-gui/dashboard/{dashboard.js,quotas.js,history.js,kit.js}`.
- **Out of scope:** `collect.mjs`, `reduce.js`, collected data shape, Glance visual design, persisting History expanded/range/filter state across opens, and resizing the dialog overlay to fit collapsed content.
