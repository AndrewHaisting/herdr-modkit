# cellar-mods Specification

## Purpose

Defines how `./cellar install` and `./cellar remove` manage Herdr mod directories from a package's `mods/<id>/` folder in the Herdr app directory.

## Requirements

### Requirement: Target Herdr app directory
The `./cellar` CLI SHALL install and remove mods under `$HERDR_APP_HOME/mods/` when `HERDR_APP_HOME` is set, defaulting to `$HOME/.config/herdr-app/mods/`.

#### Scenario: Custom HERDR_APP_HOME
- **WHEN** `HERDR_APP_HOME` is set to a temporary directory and the user installs a mod package
- **THEN** `./cellar` creates `$HERDR_APP_HOME/mods/` if needed and installs the mod there without touching `$HOME/.config/herdr-app/`

### Requirement: Symlink install by default
Running `./cellar install <name>` on a package with a `mods/` directory SHALL symlink each `packages/<name>/mods/<id>` directory to `$HERDR_APP_HOME/mods/<id>`, replacing any existing symlink at that destination.

#### Scenario: Fresh symlink install
- **WHEN** the user runs `./cellar install <name>` for a package containing `mods/<id>/`
- **THEN** `$HERDR_APP_HOME/mods/<id>` is a symlink pointing to `<repo>/packages/<name>/mods/<id>`

#### Scenario: Reinstalling replaces an existing symlink
- **WHEN** `$HERDR_APP_HOME/mods/<id>` is already a symlink and the user runs `./cellar install <name>`
- **THEN** the symlink is replaced and points to `<repo>/packages/<name>/mods/<id>`

### Requirement: Copy install with --copy
Running `./cellar install <name> --copy` (with `--copy` in any argument position) SHALL recursively copy each `packages/<name>/mods/<id>` directory to `$HERDR_APP_HOME/mods/<id>` instead of symlinking it.

#### Scenario: Copy install creates a standalone directory
- **WHEN** the user runs `./cellar install --copy <name>` or `./cellar install <name> --copy`
- **THEN** `$HERDR_APP_HOME/mods/<id>` is a real directory (not a symlink) containing the mod's files

### Requirement: Overwrite protection for non-symlink destinations
If `$HERDR_APP_HOME/mods/<id>` already exists and is not a symlink, `./cellar install` SHALL refuse to overwrite it, print an error to stderr, and exit non-zero.

#### Scenario: Existing directory blocks install
- **WHEN** `$HERDR_APP_HOME/mods/<id>` is already a regular directory (for example from a prior `--copy` install or manual copy) and the user runs `./cellar install <name>`
- **THEN** `./cellar` prints an error telling the user to move it aside first, leaves the existing directory untouched, and exits non-zero

### Requirement: Best-effort mod validation on install
After linking or copying each mod directory, if `herdr-app` is available on `PATH`, `./cellar install` SHALL run `herdr-app check <dest>` without failing the installation if the check returns non-zero.

#### Scenario: herdr-app check runs when available
- **WHEN** `herdr-app` is on `PATH` and the user runs `./cellar install <name>`
- **THEN** `./cellar` invokes `herdr-app check "$HERDR_APP_HOME/mods/<id>"` and completes installation even if the check exits non-zero

### Requirement: Safe mod removal
Running `./cellar remove <name>` SHALL remove `$HERDR_APP_HOME/mods/<id>` if it is a symlink whose target lies inside the current cellar checkout or if it is a regular directory. If it is a symlink pointing outside the current checkout, `./cellar remove` SHALL leave it in place and emit a warning on stderr.

#### Scenario: Removing a linked mod from this checkout
- **WHEN** `$HERDR_APP_HOME/mods/<id>` is a symlink into the current checkout and the user runs `./cellar remove <name>`
- **THEN** the symlink is deleted

#### Scenario: Skipping a symlink to another checkout
- **WHEN** `$HERDR_APP_HOME/mods/<id>` is a symlink pointing outside the current checkout and the user runs `./cellar remove <name>`
- **THEN** the symlink is left untouched and `./cellar` prints a `skipped` notice to stderr

#### Scenario: Removing a copied mod directory
- **WHEN** `$HERDR_APP_HOME/mods/<id>` is a copied directory and the user runs `./cellar remove <name>`
- **THEN** the directory is removed

### Requirement: Multiple packages in one command
Both `./cellar install` and `./cellar remove` SHALL accept one or more package names in a single invocation and process each package in order.

#### Scenario: Installing and removing multiple packages
- **WHEN** the user runs `./cellar install pkg-a pkg-b` followed by `./cellar remove pkg-a pkg-b`
- **THEN** both packages are installed and subsequently removed
