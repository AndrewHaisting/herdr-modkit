# tab-namer Specification

## Purpose

Automatically keeps Herdr terminal tabs for Claude Code and Antigravity sessions named after the session's current focus without slowing turns or overwriting user-chosen tab names.

## Requirements

### Requirement: Early prompt-1 naming with Stop fallback
The hook SHALL name an eligible tab immediately on the first user prompt of a session via the early hook event (`UserPromptSubmit` for Claude Code, `PreInvocation` with `invocationNum == 0` for Antigravity), and SHALL fall back to naming on `Stop` if prompt 1 was not yet recorded.

#### Scenario: Claude Code names immediately on prompt 1
- **WHEN** `UserPromptSubmit` fires for a new session with no recorded rename count in an eligible tab
- **THEN** the hook generates a short title from the prompt and renames the tab without waiting for `Stop`

#### Scenario: Antigravity names immediately on invocationNum 0
- **WHEN** `PreInvocation` fires with `invocationNum` equal to `0` for a new session in an eligible tab
- **THEN** the hook generates a short title, renames the tab, and prints `{}` on stdout

#### Scenario: Antigravity skips non-zero PreInvocation
- **WHEN** `PreInvocation` fires with `invocationNum` greater than `0`
- **THEN** the hook does not invoke the model or rename the tab and prints `{}` on stdout

#### Scenario: Stop skips prompt 1 when early hook already named it
- **WHEN** `Stop` fires after prompt 1 and the session state already records `count` equal to `1`
- **THEN** the hook does not invoke the model or rename the tab again

#### Scenario: Stop names prompt 1 when early hook did not succeed
- **WHEN** `Stop` fires after prompt 1 and the session state has no recorded rename (`last_count == 0`)
- **THEN** the hook generates a title and renames the tab

### Requirement: Delta-3 follow-up cadence with automatic retry
After prompt 1, the hook SHALL refresh an eligible tab's name on `Stop` whenever `last_count == 0` or `count - last_count >= 3`, and SHALL skip earlier `Stop` events and all subsequent early-hook events (`UserPromptSubmit` / `PreInvocation`).

#### Scenario: Follow-up skips prompts 2 and 3 after prompt 1 succeeded
- **WHEN** prompt 1 was recorded (`last_count == 1`) and `Stop` fires at prompt 2 or prompt 3
- **THEN** the hook does not invoke the model or rename the tab

#### Scenario: Follow-up renames at prompt 4 and every 3 prompts thereafter
- **WHEN** prompt 1 was recorded (`last_count == 1`) and `Stop` fires at prompt 4 (and later at prompt 7 when `last_count == 4`)
- **THEN** the hook generates a refreshed title, renames the tab if changed, and updates the recorded `count`

#### Scenario: Failed rename retries on the next prompt
- **WHEN** a prompt-1 rename fails (non-zero model CLI exit) leaving `last_count == 0` and `Stop` fires at prompt 2
- **THEN** the hook retries immediately on prompt 2 instead of waiting for prompt 4

#### Scenario: Early hooks skip after prompt 1
- **WHEN** `UserPromptSubmit` or `PreInvocation` fires for a session with `last_count > 0`
- **THEN** the hook exits without invoking the model or renaming the tab

### Requirement: Tab ownership preservation across fresh sessions and forks
The hook SHALL rename a tab only when its current name is empty, numeric, matches the session's last recorded name, matches the tab's last hook-recorded name, or ends with ` (fork)`. Tabs with any other name SHALL be left untouched and logged as skipped.

#### Scenario: Fresh session overwrites previous hook-named tab
- **WHEN** a new session starts in a tab whose current name matches the tab's last hook-recorded name (`tab-<id>.json`)
- **THEN** the hook renames the tab for the new session and updates `tab-<id>.json`

#### Scenario: Forked tab is auto-overwritable
- **WHEN** a session runs in a tab whose current name ends with ` (fork)`
- **THEN** the hook treats the tab as eligible, renames it, and records the new name in `tab-<id>.json`

#### Scenario: Manually named tab is preserved
- **WHEN** a tab has a user-chosen name that does not match numeric, empty, session state, tab state, or ` (fork)`
- **THEN** the hook does not rename the tab and logs a skip message

### Requirement: Concurrency-safe state persistence
The hook SHALL persist session and tab state files atomically and serialize concurrent runs for the same session so overlapping early-hook and `Stop` invocations cannot corrupt state files or perform duplicate renames.

#### Scenario: Atomic state file replacement
- **WHEN** the hook updates `<session>.json` or `tab-<id>.json`
- **THEN** it writes complete JSON to a temporary file in the state directory and atomically moves it into place

#### Scenario: Concurrent hook for the same session is skipped
- **WHEN** a second hook invocation for the same session starts while an earlier invocation holds the session lock
- **THEN** the second invocation exits without invoking the model or corrupting state

#### Scenario: Stale lock recovery
- **WHEN** a session lock directory is older than 60 seconds (e.g. from a killed process)
- **THEN** a subsequent invocation reclaims the stale lock and proceeds normally
