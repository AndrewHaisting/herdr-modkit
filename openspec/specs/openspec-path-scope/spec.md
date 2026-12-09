# openspec-path-scope Specification

## Purpose

Limits the viewer to OpenSpec content, so that clicking any other path, including Markdown files outside `openspec/`, opens the way it did before the viewer was installed.

## Requirements

### Requirement: Change folders are handled
The viewer SHALL handle a click on a change folder: a path ending in `/openspec/changes/<name>` or `/openspec/changes/archive/<name>`, with or without a trailing slash.

#### Scenario: Active change folder
- **WHEN** someone clicks `/r/openspec/changes/add-x` or `/r/openspec/changes/add-x/`
- **THEN** the viewer handles the click

#### Scenario: Archived change folder
- **WHEN** someone clicks `/r/openspec/changes/archive/2026-01-01-add-x`
- **THEN** the viewer handles the click

### Requirement: OpenSpec Markdown files are handled
The viewer SHALL handle a click on a Markdown file, ending in `.md` or `.markdown` in any letter case, anywhere under `openspec/changes/` or `openspec/specs/`.

#### Scenario: Change artifact
- **WHEN** someone clicks `/r/openspec/changes/add-x/specs/user-auth/spec.md`
- **THEN** the viewer handles the click

#### Scenario: Main spec
- **WHEN** someone clicks `/r/openspec/specs/user-auth/spec.md`
- **THEN** the viewer handles the click

#### Scenario: Upper-case extension
- **WHEN** someone clicks `/r/openspec/changes/add-x/NOTES.MD`
- **THEN** the viewer handles the click

### Requirement: Other paths are not handled
The viewer SHALL NOT handle a click on any other path, so it opens the usual way. This covers Markdown files outside `openspec/changes/` and `openspec/specs/`, files in OpenSpec folders that are not Markdown, and the `openspec/changes` and `openspec/specs` folders and the folders inside `openspec/specs`.

#### Scenario: Markdown outside OpenSpec
- **WHEN** someone clicks `/r/README.md` or `/r/docs/guide.md`
- **THEN** the viewer does not handle the click

#### Scenario: OpenSpec file that is not Markdown
- **WHEN** someone clicks `/r/openspec/config.yaml` or `/r/openspec/changes/add-x/.openspec.yaml`
- **THEN** the viewer does not handle the click

#### Scenario: Folder that is not a change
- **WHEN** someone clicks `/r/openspec/changes`, `/r/openspec/specs` or `/r/openspec/specs/user-auth`
- **THEN** the viewer does not handle the click

#### Scenario: Markdown directly in openspec
- **WHEN** someone clicks `/r/openspec/AGENTS.md`
- **THEN** the viewer does not handle the click
