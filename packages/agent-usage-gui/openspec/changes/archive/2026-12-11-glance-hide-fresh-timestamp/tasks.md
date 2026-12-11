# Tasks

## 1. Hide fresh timestamp in the sidebar glance

- [x] 1.1 Add an exported `sidebarAgo(limitsAt, now)` to `packages/agent-usage-gui/mods/agent-usage-gui/pace.js` that returns `""` unless `limitsAt` is finite and positive and more than 5 minutes old, and otherwise returns `fmtAgo(limitsAt, now)`. Add tests in `packages/agent-usage-gui/test/usage.test.mjs` for 1 minute (empty), exactly 5 minutes (empty), 7 minutes (`7m ago`), unloaded/`0` (empty), and confirm `refreshTooltip` still returns `updated just now` for fresh data.
- [x] 1.2 Use `sidebarAgo` in `Glance.appendControls` in `packages/agent-usage-gui/mods/agent-usage-gui/glance.js` in place of the `limitsAt > 0` / `fmtAgo` check, and update the comment. Verify `node --test packages/agent-usage-gui/test/usage.test.mjs` (from the repo root) and `herdr-app check` on the mod pass.
