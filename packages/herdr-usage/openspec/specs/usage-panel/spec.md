# usage-panel Specification

## Purpose

Define how users access Herdr Usage and how contributors locate its view and specifications.

## Requirements

### Requirement: On-demand panel

The package SHALL provide “Herdr Usage” in Herdr’s command palette as its sole bundled launch affordance.

#### Scenario: Fresh installation
- **WHEN** a user installs the mod into a default layout
- **THEN** the panel remains closed and the package adds no docked widget, toolbar button, or keybinding

#### Scenario: Open and dismiss
- **WHEN** a user selects “Herdr Usage” in the command palette
- **THEN** a dismissible overlay opens with a titled template view
- **AND** dismissing it returns the user to the same tab

### Requirement: Self-contained package

The mod SHALL follow the herdr-modkit package layout and keep its OpenSpec project within the package.

#### Scenario: Locate the panel source
- **WHEN** a contributor opens `packages/herdr-usage/`
- **THEN** they find installation and launch instructions in `README.md`, the manifest and view in `mods/herdr-usage/`, and specifications under `openspec/`
