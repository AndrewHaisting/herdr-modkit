# herdr-modkit-keys Specification

## Purpose

Defines how `./herdr-modkit install` and `./herdr-modkit remove` merge, back up, and restore Herdr keybindings declared in a package's optional `keys.json` file.

## Requirements

### Requirement: Merging package keybindings on install
When a package contains `keys.json` and `$HERDR_APP_HOME/keys.json` exists, `./herdr-modkit install <name>` SHALL merge every section and key from the package's `keys.json` into `$HERDR_APP_HOME/keys.json` without modifying unrelated sections or keys.

#### Scenario: Binding keys into existing keys.json
- **WHEN** a package provides `keys.json` with a binding in `global` and `$HERDR_APP_HOME/keys.json` contains other bindings in `global` and `terminal`
- **THEN** the package's binding is written into `global` while all other bindings and sections remain unchanged

### Requirement: Saving replaced bindings once
On the first install of a package with `keys.json`, `./herdr-modkit install` SHALL save each affected key's prior value (or `null` if previously unbound) in `$HERDR_APP_HOME/.herdr-modkit/<name>.keys.json`. Reinstalling while that saved file exists SHALL NOT overwrite the saved prior bindings.

#### Scenario: Reinstall preserves original saved binding
- **WHEN** a key was originally bound to `"tab.new"`, the user installs the package twice, and then runs `./herdr-modkit remove <name>`
- **THEN** the saved file retains `"tab.new"` across the second install and removal restores `"tab.new"`

### Requirement: Restoring or unbinding keys on remove
When removing a package with `keys.json`, `./herdr-modkit remove <name>` SHALL inspect each key declared by the package in `$HERDR_APP_HOME/keys.json`. If the key is still set to the package's binding, `./herdr-modkit` SHALL restore the saved prior binding (or delete the key if it was previously unbound). If the user has rebound the key to a different value, `./herdr-modkit` SHALL leave it unchanged. After removal, `$HERDR_APP_HOME/.herdr-modkit/<name>.keys.json` SHALL be deleted.

#### Scenario: Previously bound key is restored
- **WHEN** a key was bound to `"tab.new"` before install and still holds the package's binding on remove
- **THEN** `./herdr-modkit remove <name>` restores `"tab.new"` and deletes `$HERDR_APP_HOME/.herdr-modkit/<name>.keys.json`

#### Scenario: Previously unbound key is deleted
- **WHEN** a key did not exist in `$HERDR_APP_HOME/keys.json` before install and still holds the package's binding on remove
- **THEN** `./herdr-modkit remove <name>` removes that key entry from `$HERDR_APP_HOME/keys.json`

#### Scenario: User-rebound key is preserved
- **WHEN** the user changes the key to `"pane.zoom"` after installing the package and then runs `./herdr-modkit remove <name>`
- **THEN** the key remains `"pane.zoom"`

### Requirement: Missing Herdr keys.json on install
If a package has `keys.json` but `$HERDR_APP_HOME/keys.json` does not exist yet, `./herdr-modkit install <name>` SHALL print a guidance notice to stderr telling the user to open Herdr once and reinstall, and SHALL NOT fail the installation.

#### Scenario: Install before Herdr has created keys.json
- **WHEN** `$HERDR_APP_HOME/keys.json` does not exist and the user runs `./herdr-modkit install <name>` for a package with `keys.json`
- **THEN** the mod (if any) is still installed, a warning is printed to stderr, and `./herdr-modkit` exits 0

### Requirement: Symlink preservation for keys.json
When writing `$HERDR_APP_HOME/keys.json` on install or remove, `./herdr-modkit` SHALL write through the existing path so that if `$HERDR_APP_HOME/keys.json` is a symlink (such as a dotfiles link), it remains a symlink.

#### Scenario: Symlinked keys.json remains a symlink
- **WHEN** `$HERDR_APP_HOME/keys.json` is a symlink to another file and the user runs `./herdr-modkit install <name>` and `./herdr-modkit remove <name>`
- **THEN** `$HERDR_APP_HOME/keys.json` remains a symlink targeting the same file with updated contents

### Requirement: jq dependency for keybinding operations
Installing or removing a package that has `keys.json` (when `$HERDR_APP_HOME/keys.json` is present on remove) SHALL require `jq` on `PATH` and exit non-zero with a clear diagnostic if `jq` is missing.

#### Scenario: Missing jq fails key binding
- **WHEN** `jq` is not available on `PATH` and the user runs `./herdr-modkit install <name>` for a package with `keys.json`
- **THEN** `./herdr-modkit` exits non-zero with an error message noting that `jq` is required

### Requirement: Daily Driver shortcuts
Installing `daily-driver-layout` SHALL install `daily-driver-hotkeys` after its target mods are available. Installing Agent Usage or Quota Lab alone SHALL leave global shortcuts unchanged.

#### Scenario: Install and remove the layout
- **WHEN** the user installs or reinstalls the layout
- **THEN** Cmd+N, Cmd+T and Cmd+Shift+U are bound globally
- **AND** removing either the layout or just the hotkeys restores previous bindings while preserving user overrides

#### Scenario: Install shortcuts
- **WHEN** the new space, project shell and Agent Usage mods are available and the user installs `daily-driver-hotkeys`
- **THEN** Herdr binds the three global shortcuts without installing other packages

#### Scenario: Remove previously bundled shortcuts
- **WHEN** a user removes `daily-driver-hotkeys` after upgrading from bundled shortcuts
- **THEN** the installer restores the bindings saved by the earlier packages and preserves subsequent user overrides
