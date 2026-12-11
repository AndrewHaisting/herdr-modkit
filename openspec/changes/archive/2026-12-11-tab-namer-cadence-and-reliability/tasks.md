# Tasks

## 1. Cadence, retry, and ownership rules

- [x] 1.1 Update `packages/tab-namer/hooks/tab-namer.sh` to use delta-3 cadence (`last_count == 0 || (count - last_count) >= 3`) on `Stop` while preserving immediate prompt-1 naming on `UserPromptSubmit`/`PreInvocation` with `Stop` fallback, and recognize ` (fork)` tab names as auto-overwritable. Verify by running `bash packages/tab-namer/test/tab-namer.test.sh` after updating cadence and ownership tests in 1.2.
- [x] 1.2 Update `packages/tab-namer/test/tab-namer.test.sh` to cover prompt-1 early naming, skipping prompts 2 and 3, refreshing at prompts 4 and 7 (Claude Code and Antigravity), automatic retry on prompt 2 after a failed prompt-1 call, and auto-overwriting ` (fork)` tab names while leaving manually named tabs untouched. Verify `bash packages/tab-namer/test/tab-namer.test.sh` passes.
- [x] 1.3 Update `packages/tab-namer/README.md` and header comments in `packages/tab-namer/hooks/tab-namer.sh` to document the prompt 1 + every 3 prompts (`4, 7, 10, ...`) cadence, retry behavior, and ` (fork)` tab handling. Verify README matches implemented behavior.

## 2. Concurrency-safe state persistence

- [x] 2.1 Add atomic state file writes (`mktemp` + `mv`) and a per-session `mkdir` lock with stale-lock (>60s) recovery and exit cleanup in `packages/tab-namer/hooks/tab-namer.sh`. Verify via tests in 2.2 that state files are written cleanly, active locks skip concurrent runs, stale locks are reclaimed, and lock directories are cleaned up after runs.
- [x] 2.2 Add unit tests in `packages/tab-namer/test/tab-namer.test.sh` covering active session lock skipping, stale lock (>60s) reclamation, lock cleanup on exit, and valid JSON state after updates. Verify `bash packages/tab-namer/test/tab-namer.test.sh` passes.

## 3. End-to-end validation

- [x] 3.1 Run `bash packages/tab-namer/test/tab-namer.test.sh` and `bash test/cellar.test.sh` from the worktree and verify all tests pass with zero failures.

## Workflow follow-up

- Spin up an independent koi worker to verify the implementation against the delta spec, design, and tasks.
- Archive the OpenSpec change as the final commit before opening the PR.
