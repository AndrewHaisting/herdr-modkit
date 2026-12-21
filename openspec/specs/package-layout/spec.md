# package-layout Specification

## Purpose

Defines what constitutes an installable package under `packages/<name>/`, how `./herdr-modkit` discovers and lists packages with their status and README blurb, how `./herdr-modkit` dispatches commands, and how packages are cataloged in the root `README.md`.

## Requirements

### Requirement: Package recognition
The `./herdr-modkit` CLI SHALL recognize a directory `packages/<name>/` as a package if and only if it contains a `layouts/` or `mods/` directory or one of `keys.json`, `claude-hooks.json`, `codex-hooks.json`, or `agy-hooks.json`.

#### Scenario: Mod-only package
- **WHEN** `packages/my-mod/` contains `mods/my-mod/` and no hook files
- **THEN** `./herdr-modkit` recognizes `my-mod` as a package

#### Scenario: Hook-only package
- **WHEN** `packages/my-hooks/` contains `claude-hooks.json` or `agy-hooks.json` and no `mods/` directory
- **THEN** `./herdr-modkit` recognizes `my-hooks` as a package

#### Scenario: Unrecognized directory
- **WHEN** `packages/scratch/` contains only a `README.md` or other files without a layout directory, mod directory, keys file or recognized hook file
- **THEN** `./herdr-modkit list` omits `scratch` and `./herdr-modkit install scratch` exits non-zero with an error message naming `scratch`

#### Scenario: Removed package
- **WHEN** a previously distributed package directory is absent from the checkout
- **THEN** `./herdr-modkit list` omits it and `./herdr-modkit install` rejects its name even if an old installation remains

### Requirement: Package blurb extraction
When listing packages, `./herdr-modkit` SHALL derive each package's one-line description from the first non-empty line after the first line of `packages/<name>/README.md` before the next `#` heading, stripping Markdown link syntax (`[label](url)` becomes `label`).

#### Scenario: Standard README with Markdown link
- **WHEN** `packages/<name>/README.md` has an H1 heading on line 1 followed by a blank line and a paragraph line containing `[Herdr](https://herdr.dev)`
- **THEN** `./herdr-modkit list` displays that paragraph line with `Herdr` in place of `[Herdr](https://herdr.dev)`

#### Scenario: Missing README or no blurb before next heading
- **WHEN** `packages/<name>/README.md` does not exist or has a `#` heading before any paragraph text
- **THEN** `./herdr-modkit list` displays an empty description column without failing

### Requirement: Package listing and status reporting
Running `./herdr-modkit` with no arguments, `./herdr-modkit list`, or `./herdr-modkit ls` SHALL print a table with columns `PACKAGE`, `STATUS`, and `WHAT` containing every recognized package. Status SHALL be `linked` when a mod's destination is a symlink, `installed` when it is a directory, `hooked` for a hook-only package whose Claude Code or Antigravity hooks are installed, `bound` for a shortcuts-only package with a saved bindings file, and `-` otherwise.

#### Scenario: Default invocation lists packages
- **WHEN** the user runs `./herdr-modkit` with no arguments
- **THEN** it outputs the `PACKAGE STATUS WHAT` header and one row per recognized package

#### Scenario: Status reflects installed state
- **WHEN** a mod package is linked, another mod package is copied, a hook-only package is hooked, and another package is not installed
- **THEN** `./herdr-modkit list` reports `linked`, `installed`, `hooked`, and `-` respectively

### Requirement: CLI subcommand dispatch and error handling
The `./herdr-modkit` CLI SHALL support `list` (`ls`), `install` (`add`), `remove` (`rm`), and `help` (`-h`, `--help`). It SHALL exit non-zero with a diagnostic on stderr for unknown subcommands, unknown install flags, missing package arguments, or unknown package names.

#### Scenario: Help output
- **WHEN** the user runs `./herdr-modkit --help`, `./herdr-modkit -h`, or `./herdr-modkit help`
- **THEN** it prints usage instructions and exits 0

#### Scenario: Missing package name or unknown flag
- **WHEN** the user runs `./herdr-modkit install`, `./herdr-modkit remove`, `./herdr-modkit install --unknown pkg`, or `./herdr-modkit bogus`
- **THEN** it prints an error prefixed with `herdr-modkit:` to stderr and exits non-zero

### Requirement: Root README catalog
Every distributed package under `packages/<name>/` SHALL have a corresponding row in the "On the shelves" table of the root `README.md` linking to `packages/<name>` with a brief description.

#### Scenario: New package added to the catalog
- **WHEN** a package is distributed in `packages/<name>/`
- **THEN** the root `README.md` table contains a row linking `[<name>](packages/<name>)` with a summary of what it does

### Requirement: Layout installation and dependencies
The installer SHALL link each package layout into `$HERDR_APP_HOME/layouts/` or copy it with `--copy`. It SHALL refuse to replace regular files. For a layout package the list status SHALL reflect the layout file. The installer SHALL install missing mod packages named in `dependencies.txt` before the layout and leave those packages installed on layout removal.

#### Scenario: Daily Driver Layout on a clean machine
- **WHEN** the user installs `daily-driver-layout` with no usage panel installed
- **THEN** the usage panel, Daily Driver Layout mods and layout are linked
- **AND** removing Daily Driver Layout leaves the usage panel available
