# cellar-keys Specification

## Purpose

Defines how `./cellar install` and `./cellar remove` merge, back up, and restore Herdr keybindings declared in a package's optional `keys.json` file.

## Requirements

### Requirement: Merging package keybindings on install
When a package contains `keys.json` and `$HERDR_APP_HOME/keys.json` exists, `./cellar install <name>` SHALL merge every section and key from the package's `keys.json` into `$HERDR_APP_HOME/keys.json` without modifying unrelated sections or keys.

#### Scenario: Binding keys into existing keys.json
- **WHEN** a package provides `keys.json` with a binding in `global` and `$HERDR_APP_HOME/keys.json` contains other bindings in `global` and `terminal`
- **THEN** the package's binding is written into `global` while all other bindings and sections remain unchanged

### Requirement: Saving replaced bindings once
On the first install of a package with `keys.json`, `./cellar install` SHALL save each affected key's prior value (or `null` if previously unbound) in `$HERDR_APP_HOME/.cellar/<name>.keys.json`. Reinstalling while that saved file exists SHALL NOT overwrite the saved prior bindings.

#### Scenario: Reinstall preserves original saved binding
- **WHEN** a key was originally bound to `"tab.new"`, the user installs the package twice, and then runs `./cellar remove <name>`
- **THEN** the saved file retains `"tab.new"` across the second install and removal restores `"tab.new"`

### Requirement: Restoring or unbinding keys on remove
When removing a package with `keys.json`, `./cellar remove <name>` SHALL inspect each key declared by the package in `$HERDR_APP_HOME/keys.json`. If the key is still set to the package's binding, `./cellar` SHALL restore the saved prior binding (or delete the key if it was previously unbound). If the user has rebound the key to a different value, `./cellar` SHALL leave it unchanged. After removal, `$HERDR_APP_HOME/.cellar/<name>.keys.json` SHALL be deleted.

#### Scenario: Previously bound key is restored
- **WHEN** a key was bound to `"tab.new"` before install and still holds the package's binding on remove
- **THEN** `./cellar remove <name>` restores `"tab.new"` and deletes `$HERDR_APP_HOME/.cellar/<name>.keys.json`

#### Scenario: Previously unbound key is deleted
- **WHEN** a key did not exist in `$HERDR_APP_HOME/keys.json` before install and still holds the package's binding on remove
- **THEN** `./cellar remove <name>` removes that key entry from `$HERDR_APP_HOME/keys.json`

#### Scenario: User-rebound key is preserved
- **WHEN** the user changes the key to `"pane.zoom"` after installing the package and then runs `./cellar remove <name>`
- **THEN** the key remains `"pane.zoom"`

### Requirement: Missing Herdr keys.json on install
If a package has `keys.json` but `$HERDR_APP_HOME/keys.json` does not exist yet, `./cellar install <name>` SHALL print a guidance notice to stderr telling the user to open Herdr once and reinstall, and SHALL NOT fail the installation.

#### Scenario: Install before Herdr has created keys.json
- **WHEN** `$HERDR_APP_HOME/keys.json` does not exist and the user runs `./cellar install <name>` for a package with `keys.json`
- **THEN** the mod (if any) is still installed, a warning is printed to stderr, and `./cellar` exits 0

### Requirement: Symlink preservation for keys.json
When writing `$HERDR_APP_HOME/keys.json` on install or remove, `./cellar` SHALL write through the existing path so that if `$HERDR_APP_HOME/keys.json` is a symlink (such as a dotfiles link), it remains a symlink.

#### Scenario: Symlinked keys.json remains a symlink
- **WHEN** `$HERDR_APP_HOME/keys.json` is a symlink to another file and the user runs `./cellar install <name>` and `./cellar remove <name>`
- **THEN** `$HERDR_APP_HOME/keys.json` remains a symlink targeting the same file with updated contents

### Requirement: jq dependency for keybinding operations
Installing or removing a package that has `keys.json` (when `$HERDR_APP_HOME/keys.json` is present on remove) SHALL require `jq` on `PATH` and exit non-zero with a clear diagnostic if `jq` is missing.

#### Scenario: Missing jq fails key binding
- **WHEN** `jq` is not available on `PATH` and the user runs `./cellar install <name>` for a package with `keys.json`
- **THEN** `./cellar` exits non-zero with an error message noting that `jq` is required
