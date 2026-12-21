# herdr-modkit-hooks Specification

## Purpose

Defines how `./herdr-modkit install` and `./herdr-modkit remove` merge and strip Claude Code hooks (`claude-hooks.json`) and Antigravity hooks (`agy-hooks.json`) in user agent configuration files.

## Requirements

### Requirement: Target configuration files and environment overrides
The `./herdr-modkit` CLI SHALL read and write Claude Code hooks in `${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json` and Antigravity hooks in `${AGY_CONFIG_DIR:-$HOME/.gemini/config}/hooks.json`, creating parent directories and the file (initialized from `{}`) when missing on install.

#### Scenario: Missing config files are created on install
- **WHEN** `CLAUDE_CONFIG_DIR` and `AGY_CONFIG_DIR` point to directories without `settings.json` or `hooks.json` and a package with both `claude-hooks.json` and `agy-hooks.json` is installed
- **THEN** `./herdr-modkit` creates both JSON files containing the package's hooks

### Requirement: Package path placeholder expansion
When installing `claude-hooks.json` or `agy-hooks.json`, `./herdr-modkit` SHALL replace every occurrence of `{pkg}` in string values with the absolute path of `packages/<name>`.

#### Scenario: Placeholder expands to checkout package directory
- **WHEN** `claude-hooks.json` or `agy-hooks.json` contains a command string with `{pkg}/hooks/script.sh`
- **THEN** the written config contains `<repo>/packages/<name>/hooks/script.sh`

### Requirement: Idempotent Claude Code hook merge and removal
Installing a package's `claude-hooks.json` SHALL first strip any existing hook entries whose `command` contains `/packages/<name>/`, then append the package's event groups into `.hooks`, preserving all unrelated settings and hooks. Removing the package SHALL strip all hook entries whose `command` contains `/packages/<name>/`, drop any hook groups and event arrays left empty, and delete `.hooks` if it becomes `{}`.

#### Scenario: Reinstalling Claude Code hooks does not duplicate entries
- **WHEN** `./herdr-modkit install <name>` is run twice for a package with `claude-hooks.json`
- **THEN** `settings.json` contains exactly one copy of the package's hook entries while unrelated settings and hooks remain untouched

#### Scenario: Removing the last Claude Code hook drops empty hooks object
- **WHEN** `settings.json` contains `{"model":"opus"}` plus only the package's hooks and the user runs `./herdr-modkit remove <name>`
- **THEN** `settings.json` becomes `{"model":"opus"}` with no empty `hooks` key

#### Scenario: Removing Claude Code hooks preserves other hooks
- **WHEN** `settings.json` contains hooks from other sources in the same event and other events and the user runs `./herdr-modkit remove <name>`
- **THEN** only entries whose command contains `/packages/<name>/` are removed

### Requirement: Idempotent Antigravity hook merge and removal
Installing a package's `agy-hooks.json` SHALL first strip any top-level named hook entries containing a nested object whose string `command` contains `/packages/<name>/`, then merge the package's top-level named hooks into `hooks.json`, preserving all other named hooks. Removing the package SHALL drop those matching top-level named hooks, leaving other hooks intact or `{}` if none remain.

#### Scenario: Reinstalling Antigravity hooks does not duplicate entries
- **WHEN** `./herdr-modkit install <name>` is run twice for a package with `agy-hooks.json`
- **THEN** `hooks.json` contains a single entry for the package's named hooks while unrelated named hooks remain untouched

#### Scenario: Removing Antigravity hooks leaves other hooks or empty object
- **WHEN** `./herdr-modkit remove <name>` is run for a package with `agy-hooks.json`
- **THEN** the package's named hook entries are removed, any unrelated named hooks remain, and if no hooks remain `hooks.json` contains `{}`

### Requirement: Corrupt JSON refusal
If an existing Claude Code `settings.json` or Antigravity `hooks.json` is not a valid JSON object, `./herdr-modkit install` and `./herdr-modkit remove` (when hooks are detected) SHALL refuse to modify the file, print an error to stderr, and exit non-zero.

#### Scenario: Malformed settings.json or hooks.json is left untouched
- **WHEN** `settings.json` or `hooks.json` contains `not json` and the user runs `./herdr-modkit install <name>`
- **THEN** `./herdr-modkit` prints an error to stderr, exits non-zero, and leaves the malformed file unchanged

### Requirement: Symlink preservation for hook config files
When writing `settings.json` or `hooks.json`, `./herdr-modkit` SHALL write through the existing path so that a symlinked config file remains a symlink.

#### Scenario: Symlinked hook config stays a symlink
- **WHEN** `settings.json` or `hooks.json` is a symlink and the user runs `./herdr-modkit install <name>` or `./herdr-modkit remove <name>`
- **THEN** the path remains a symlink pointing to its original target with updated JSON contents

### Requirement: jq dependency for hook operations
Installing or removing a package that has `claude-hooks.json` or `agy-hooks.json` SHALL require `jq` on `PATH` and exit non-zero with a diagnostic if `jq` is missing.

#### Scenario: Missing jq fails hook install
- **WHEN** `jq` is not available on `PATH` and the user runs `./herdr-modkit install <name>` for a hook package
- **THEN** `./herdr-modkit` exits non-zero with an error message noting that `jq` is required
