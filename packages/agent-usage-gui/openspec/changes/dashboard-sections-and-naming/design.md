# Design

## Context

See `proposal.md` (Why) for motivation. Today `packages/agent-usage-gui/mods/agent-usage-gui/main.js` is a 956-line `View` class that simultaneously handles view routing (`role === "side"` vs full view), snapshot restore, collector execution, auto-refresh timers, mod commands, workspace space lookup, quota ruler rendering, range/filter state, KPIs, stacked bar chart, breakdown columns, and the 26-week heatmap. Meanwhile `pace.js` exports builders named after host mechanics (`buildDialogRulers`, `buildSidebarRows`, `buildSidebarPools`, `sidebarStatus`), and the existing `usage-ui` and `quota-pace` specs mix "sidebar widget", "glance", "rail", "dialog", "overlay", and "full dashboard".

This design adopts the architecture validated in the `usage-layout-herd` prototype (Variant A · Two sections) without changing `collect.mjs`, `reduce.js`, or Glance's visual presentation.

## Goals / Non-Goals

**Goals:**
- Separate view routing and data lifecycle (`main.js`) from the Dashboard shell (`dashboard/dashboard.js`) and its two independent sections (`dashboard/quotas.js`, `dashboard/history.js`).
- Enforce strict ownership boundaries: Quotas reads only `host.data.limits`; History owns all range, filter, hover, and disclosure state; the shell holds no usage state and never inspects section internals.
- Establish one shared `sectionHeader` component in `dashboard/kit.js` so Quotas and History read as peer sections, with an opt-in `disclosure` hook used by History today.
- Standardize code identifiers, UI copy, and spec vocabulary around **Glance** (`expanded` / `rail`), **Dashboard**, **Quotas**, and **History**.

**Non-Goals:**
- Changing `collect.mjs`, `reduce.js`, or the v1 snapshot/collector JSON schema.
- Redesigning Glance's visual layout or polling behavior.
- Persisting History's `expanded`, `range`, or filter state across Dashboard opens.
- Dynamically resizing the Herdr dialog overlay to shrink when History is collapsed.

## Decisions

### 1. Vocabulary and consumer-named data builders
- **Decision:** Standardize on **Glance** (`expanded` / `rail` layouts), **Dashboard**, **Quotas**, and **History**. Reserve "dialog" / "overlay" strictly for Herdr host plumbing (`props()?.overlay`, `closeOverlay(overlay)`, `mod.json` overlay config). Rename `pace.js` exports after their consumers: `buildDialogRulers` → `buildQuotaRulers`, `buildSidebarRows` → `buildGlanceRows`, `buildSidebarPools` → `buildGlancePools`, `sidebarStatus` → `glanceStatus`.
- **Rationale:** Decouples view names from Herdr's overlay/sidebar hosting mechanics and makes every module and spec requirement self-describing.
- **Alternatives considered:** Keeping "dialog" (ties view name to host plumbing) or using "Panel/Detail" (too generic).

### 2. Module layout and `host` contract
- **Decision:** Split `main.js` into a router + data-lifecycle owner and four `dashboard/` modules:
  ```
  main.js                 Router + data lifecycle only. role "side" → Glance; otherwise → Dashboard.
                          Owns restore() / collect() / applyDoc() and hands Dashboard one `host` object.
  glance.js               Glance (unchanged behaviour; renamed identifiers and comments only).
  dashboard/dashboard.js  Dashboard shell: header, scroll container, error banner, section order,
                          key routing, command routing, openSpaceForProject. Holds NO usage state.
  dashboard/quotas.js     QuotasSection(host) -> { render(t) }
  dashboard/history.js    HistorySection(host, { openSpaceForProject })
                            -> { render(t), onKey(e, cx) -> bool, clearOne(cx) -> bool,
                                 setRange(id, cx), toggle(cx) }
  dashboard/kit.js        Shared Dashboard UI helpers: sectionHeader, panel, blockLabel,
                          fade, MONO, fmtShortDate, fmtPct.
  ```
- **`host` contract** (passed from `main.js` to `Dashboard` and its sections):
  - Read-only properties (via getters or plain object updated by `main.js`): `data` (prepared doc or `null`), `version` (monotonic integer incremented on each `applyDoc`, used as cache key), `busy`, `error`, `overlay`.
  - Actions: `collect(cx, force)` and `close()` (calls `closeOverlay(this.overlay)` when present).
- **Ownership & routing:**
  - `main.js` keeps focus handle, timers (`TICK_MS`, `REFRESH_EVERY_MS`), and `nextCommand()` loop (`"refresh"` → `this.collect(cx, true)`; range IDs → `this.dashboard.setRange(cmd, cx)` which forwards to `this.history.setRange(cmd, cx)`).
  - `Dashboard` shell routes keys: `Escape` → `if (!this.history.clearOne(cx)) this.host.close()`; unmodified `r` → `this.host.collect(cx, true)`; any other unmodified key → `this.history.onKey(e, cx)`. The shell never reads `this.history.expanded`.
  - `QuotasSection` owns cached `rulers` keyed solely by `host.version` and reads only `host.data.limits`. No keys, no hover, no range/filter awareness.
  - `HistorySection` owns `expanded` (initialized `false` on construction so every Dashboard open starts collapsed), `range`, `agentFilter`, `projectFilter`, `hoverBar`, `hoverCell`, and cached `rangeView` + `heatmap` keyed by `${host.version}|${range}|${agentFilter ?? ""}|${projectFilter ?? ""}`. All mutations go through `setRange` / `setAgent` / `setProject` (each resetting `hoverBar`) and `toggle` (resetting `hoverBar` and `hoverCell`) so mouse and keyboard paths stay identical.
  - `openSpaceForProject` is injected into `HistorySection` from `dashboard/dashboard.js` because it reads Herdr workspace state (`spaces()`, `panes()`), not usage data.
- **Alternatives considered:**
  - Split panes (Quotas column + History pane): starves History of horizontal width.
  - Tabbed Quotas/History views: hides the live quota answer behind a tab switch.
  - Overview with drill-down into History: adds unnecessary navigation chrome.

### 3. Shared `sectionHeader` primitive and typography
- **Decision:** Provide `sectionHeader(t, { id, title, meta, controls, below, disclosure })` in `dashboard/kit.js`. Render section titles as uppercase ~22px text in `t.muted` with no accent bar; in-section block labels (`USAGE OVER TIME`, `PROJECTS`, `MODELS`, `BIGGEST SESSIONS`, `ACTIVITY`) remain 11.5px `t.muted`, so size alone establishes hierarchy without relying on font weight (which renders as regular in Herdr). When `disclosure: { expanded, onToggle }` is supplied, the title+meta block becomes a clickable toggle with `▸`/`▾` chevron, while `controls` sits as a sibling so clicking range tabs never triggers `onToggle`.
- **Rationale:** Keeps Quotas and History visually consistent as peer sections, works across every theme (`t.muted` works even for non-hex theme tokens where `fade()` is a no-op), and guarantees click-target separation between disclosure and range controls.

### 4. Quotas freshness and History disclosure/keyboard behavior
- **Decision:**
  - Move the `"Updated <fmtAgo>"` timestamp out of the Dashboard app header into Quotas's meta line alongside the pace verdict (`"All windows on pace"` / `"N window(s) need attention"`) and scope note (`"5-hour and weekly windows, not affected by History range"`).
  - Start History collapsed on every open. Pressing `1`–`4` updates `range` without expanding History so users can compare range totals directly in the collapsed summary line. Pressing `H` or clicking the History heading row toggles `expanded`. Collapsing retains `range`, `agentFilter`, and `projectFilter` and surfaces active filters in the collapsed summary. `Escape` clears `projectFilter` → `agentFilter` → closes the overlay and never collapses History.
  - Label the 26-week Activity heatmap `"last 26 weeks, whatever the range"` so its filter-only scope is explicit.

## Risks / Trade-offs

- **[Empty vertical space when History is collapsed]** The dialog overlay keeps its `height: 0.9` in `mod.json`, leaving empty space below collapsed History. → Accepted trade-off; keeps the overlay stable when toggling History and avoids layout jumps.
- **[Muted section heading contrast on dim themes]** Using `t.muted` for 22px section titles may look slightly dim on low-contrast themes. → Accepted for v1 because `t.muted` is theme-safe across all palettes; can revisit (e.g., ~75% foreground) if real-world themes show legibility issues.
- **[Breaking internal `pace.js` exports]** Renaming `buildDialogRulers`, `buildSidebarRows`, `buildSidebarPools`, and `sidebarStatus` will break any caller importing the old names. → All callers live inside `packages/agent-usage-gui/` (`glance.js`, `dashboard/quotas.js`, `test/usage.test.mjs`) and will be updated in the same change and verified by `herdr-app check` and `node --test`.

## Open Questions

- Should Quotas also use `sectionHeader`'s `disclosure` hook in a future iteration, or remain always open?
- Should collapsing History clear active filters, or keep preserving them (current design)?
