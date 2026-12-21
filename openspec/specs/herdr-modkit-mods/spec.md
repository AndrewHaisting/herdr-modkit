# herdr-modkit-mods Specification

## Purpose

Defines how `./herdr-modkit install` and `./herdr-modkit remove` manage Herdr mod directories from a package's `mods/<id>/` folder in the Herdr app directory.

## Requirements

### Requirement: Target Herdr app directory
The `./herdr-modkit` CLI SHALL install and remove mods under `$HERDR_APP_HOME/mods/` when `HERDR_APP_HOME` is set, defaulting to `$HOME/.config/herdr-app/mods/`.

#### Scenario: Custom HERDR_APP_HOME
- **WHEN** `HERDR_APP_HOME` is set to a temporary directory and the user installs a mod package
- **THEN** `./herdr-modkit` creates `$HERDR_APP_HOME/mods/` if needed and installs the mod there without touching `$HOME/.config/herdr-app/`

### Requirement: Symlink install by default
Running `./herdr-modkit install <name>` on a package with a `mods/` directory SHALL symlink each `packages/<name>/mods/<id>` directory to `$HERDR_APP_HOME/mods/<id>`, replacing any existing symlink at that destination.

#### Scenario: Fresh symlink install
- **WHEN** the user runs `./herdr-modkit install <name>` for a package containing `mods/<id>/`
- **THEN** `$HERDR_APP_HOME/mods/<id>` is a symlink pointing to `<repo>/packages/<name>/mods/<id>`

#### Scenario: Reinstalling replaces an existing symlink
- **WHEN** `$HERDR_APP_HOME/mods/<id>` is already a symlink and the user runs `./herdr-modkit install <name>`
- **THEN** the symlink is replaced and points to `<repo>/packages/<name>/mods/<id>`

### Requirement: Copy install with --copy
Running `./herdr-modkit install <name> --copy` (with `--copy` in any argument position) SHALL recursively copy each `packages/<name>/mods/<id>` directory to `$HERDR_APP_HOME/mods/<id>` instead of symlinking it.

#### Scenario: Copy install creates a standalone directory
- **WHEN** the user runs `./herdr-modkit install --copy <name>` or `./herdr-modkit install <name> --copy`
- **THEN** `$HERDR_APP_HOME/mods/<id>` is a real directory (not a symlink) containing the mod's files

### Requirement: Overwrite protection for non-symlink destinations
If `$HERDR_APP_HOME/mods/<id>` already exists and is not a symlink, `./herdr-modkit install` SHALL refuse to overwrite it, print an error to stderr, and exit non-zero.

#### Scenario: Existing directory blocks install
- **WHEN** `$HERDR_APP_HOME/mods/<id>` is already a regular directory (for example from a prior `--copy` install or manual copy) and the user runs `./herdr-modkit install <name>`
- **THEN** `./herdr-modkit` prints an error telling the user to move it aside first, leaves the existing directory untouched, and exits non-zero

### Requirement: Best-effort mod validation on install
After linking or copying each mod directory, if `herdr-app` is available on `PATH`, `./herdr-modkit install` SHALL run `herdr-app check <dest>` without failing the installation if the check returns non-zero.

#### Scenario: herdr-app check runs when available
- **WHEN** `herdr-app` is on `PATH` and the user runs `./herdr-modkit install <name>`
- **THEN** `./herdr-modkit` invokes `herdr-app check "$HERDR_APP_HOME/mods/<id>"` and completes installation even if the check exits non-zero

### Requirement: Safe mod removal
Running `./herdr-modkit remove <name>` SHALL remove `$HERDR_APP_HOME/mods/<id>` if it is a symlink whose target lies inside the current herdr-modkit checkout or if it is a directory recorded by a copy install. If it is a symlink pointing outside the current checkout, `./herdr-modkit remove` SHALL leave it in place and emit a warning on stderr.

#### Scenario: Removing a linked mod from this checkout
- **WHEN** `$HERDR_APP_HOME/mods/<id>` is a symlink into the current checkout and the user runs `./herdr-modkit remove <name>`
- **THEN** the symlink is deleted

#### Scenario: Skipping a symlink to another checkout
- **WHEN** `$HERDR_APP_HOME/mods/<id>` is a symlink pointing outside the current checkout and the user runs `./herdr-modkit remove <name>`
- **THEN** the symlink is left untouched and `./herdr-modkit` prints a `skipped` notice to stderr

#### Scenario: Removing a copied mod directory
- **WHEN** `$HERDR_APP_HOME/mods/<id>` is a recorded copy and the user runs `./herdr-modkit remove <name>`
- **THEN** the directory is removed

### Requirement: Multiple packages in one command
Both `./herdr-modkit install` and `./herdr-modkit remove` SHALL accept one or more package names in a single invocation and process each package in order.

#### Scenario: Installing and removing multiple packages
- **WHEN** the user runs `./herdr-modkit install pkg-a pkg-b` followed by `./herdr-modkit remove pkg-a pkg-b`
- **THEN** both packages are installed and subsequently removed
