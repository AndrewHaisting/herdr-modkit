# Tasks

## 1. Review and validate the baseline specs

- [ ] 1.1 Review `proposal.md`, `design.md`, and the four capability specs (`usage-collection`, `quota-pace`, `usage-aggregation`, `usage-ui`) against the v0 implementation, and run `openspec validate spec-v0-agent-usage-gui --strict` from `packages/agent-usage-gui` with zero errors.

## 2. Verify automated coverage of pure and CLI capabilities

- [ ] 2.1 Run `node --test packages/agent-usage-gui/test/usage.test.mjs` and confirm all existing `usage-collection`, `quota-pace`, and `usage-aggregation` checks pass.
- [ ] 2.2 Add targeted unit tests in `test/usage.test.mjs` for specified edge cases not yet covered (Antigravity quota cache TTL and `staleError` fallback, `.claude/worktrees/` path normalization, `pickUrgentWindow` short-window override, duplicate project basename disambiguation, and `All`-range weekly bucketing past 65 days) and verify `node --test packages/agent-usage-gui/test/usage.test.mjs` passes.

## 3. Verify Herdr UI integration

- [ ] 3.1 Run `herdr-app check packages/agent-usage-gui/mods/agent-usage-gui` and confirm no errors are reported.
- [ ] 3.2 Verify the sidebar widget in Herdr (expanded and collapsed rail modes, row hover footer preview, manual refresh without opening the dialog, click to open dialog) and the full dialog (`Cmd+Shift+U`, `1`–`4` ranges, `r` force refresh, layered `Escape` dismissal, project jump `↗`).

## Workflow follow-up

- Once the v0 specs are reviewed and accepted, archive `spec-v0-agent-usage-gui` (`openspec archive spec-v0-agent-usage-gui`) as the last commit on PR #9 so `main` receives the code and `packages/agent-usage-gui/openspec/specs/` together.
- Open follow-up OpenSpec changes for any v0 quirks in `design.md` (Risks / Trade-offs) worth addressing next.
