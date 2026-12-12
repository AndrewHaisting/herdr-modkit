## MODIFIED Requirements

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
