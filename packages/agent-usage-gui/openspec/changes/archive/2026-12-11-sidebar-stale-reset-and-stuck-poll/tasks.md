# Tasks

## 1. Lost-poll recovery

- [x] 1.1 Add `pollInFlight(now)`, `POLL_STUCK_MS`, `pollStartedAt` and a `pollSeq` guard to `Glance.poll` in `packages/agent-usage-gui/mods/agent-usage-gui/glance.js`, and clear a pinned spinner in `refreshButton`; verify `herdr-app check` passes.

## 2. Expired-window label

- [x] 2.1 Return `expired` from `evaluateLimit`, return `reset` from `fmtResetShort` for passed resets, and add the expired tooltip text in `pace.js`, with tests in `packages/agent-usage-gui/test/usage.test.mjs`.
- [x] 2.2 Render `reset` and dim the percentage, fill and tick for expired halves in `glance.js`; verify `node --test packages/agent-usage-gui/test/usage.test.mjs` (from the repo root) and `herdr-app check` pass.
