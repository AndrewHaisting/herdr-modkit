# package-layout Specification

## Purpose

Defines what constitutes an installable package under `packages/<name>/`, how `./cellar` discovers and lists packages with their status and README blurb, how `./cellar` dispatches commands, and how packages are cataloged in the root `README.md`.

## Requirements

### Requirement: Package recognition
The `./cellar` CLI SHALL recognize a directory `packages/<name>/` as a package if and only if it contains a `mods/` directory, a `claude-hooks.json` file, or an `agy-hooks.json` file (or any combination of those three).

#### Scenario: Mod-only package
- **WHEN** `packages/my-mod/` contains `mods/my-mod/` and no hook files
- **THEN** `./cellar` recognizes `my-mod` as a package

#### Scenario: Hook-only package
- **WHEN** `packages/my-hooks/` contains `claude-hooks.json` or `agy-hooks.json` and no `mods/` directory
- **THEN** `./cellar` recognizes `my-hooks` as a package

#### Scenario: Unrecognized directory
- **WHEN** `packages/scratch/` contains only a `README.md` or other files without `mods/`, `claude-hooks.json`, or `agy-hooks.json`
- **THEN** `./cellar list` omits `scratch` and `./cellar install scratch` exits non-zero with an error message naming `scratch`

#### Scenario: Removed package
- **WHEN** a previously distributed package directory is absent from the checkout
- **THEN** `./cellar list` omits it and `./cellar install` rejects its name even if an old installation remains

### Requirement: Package blurb extraction
When listing packages, `./cellar` SHALL derive each package's one-line description from the first non-empty line after the first line of `packages/<name>/README.md` before the next `#` heading, stripping Markdown link syntax (`[label](url)` becomes `label`).

#### Scenario: Standard README with Markdown link
- **WHEN** `packages/<name>/README.md` has an H1 heading on line 1 followed by a blank line and a paragraph line containing `[Herdr](https://herdr.dev)`
- **THEN** `./cellar list` displays that paragraph line with `Herdr` in place of `[Herdr](https://herdr.dev)`

#### Scenario: Missing README or no blurb before next heading
- **WHEN** `packages/<name>/README.md` does not exist or has a `#` heading before any paragraph text
- **THEN** `./cellar list` displays an empty description column without failing

### Requirement: Package listing and status reporting
Running `./cellar` with no arguments, `./cellar list`, or `./cellar ls` SHALL print a table with columns `PACKAGE`, `STATUS`, and `WHAT` containing every recognized package. Status SHALL be `linked` when a mod's destination is a symlink, `installed` when it is a directory, `hooked` for a hook-only package whose Claude Code or Antigravity hooks are installed, and `-` otherwise.

#### Scenario: Default invocation lists packages
- **WHEN** the user runs `./cellar` with no arguments
- **THEN** it outputs the `PACKAGE STATUS WHAT` header and one row per recognized package

#### Scenario: Status reflects installed state
- **WHEN** a mod package is linked, another mod package is copied, a hook-only package is hooked, and another package is not installed
- **THEN** `./cellar list` reports `linked`, `installed`, `hooked`, and `-` respectively

### Requirement: CLI subcommand dispatch and error handling
The `./cellar` CLI SHALL support `list` (`ls`), `install` (`add`), `remove` (`rm`), and `help` (`-h`, `--help`). It SHALL exit non-zero with a diagnostic on stderr for unknown subcommands, unknown install flags, missing package arguments, or unknown package names.

#### Scenario: Help output
- **WHEN** the user runs `./cellar --help`, `./cellar -h`, or `./cellar help`
- **THEN** it prints usage instructions and exits 0

#### Scenario: Missing package name or unknown flag
- **WHEN** the user runs `./cellar install`, `./cellar remove`, `./cellar install --unknown pkg`, or `./cellar bogus`
- **THEN** it prints an error prefixed with `cellar:` to stderr and exits non-zero

### Requirement: Root README catalog
Every distributed package under `packages/<name>/` SHALL have a corresponding row in the "On the shelves" table of the root `README.md` linking to `packages/<name>` with a brief description.

#### Scenario: New package added to the cellar
- **WHEN** a package is distributed in `packages/<name>/`
- **THEN** the root `README.md` table contains a row linking `[<name>](packages/<name>)` with a summary of what it does
