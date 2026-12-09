# link-opening Specification

## Purpose

Opens an OpenSpec file or change that someone Cmd-clicks (Ctrl-clicks) in a terminal, rendered in a viewer pane beside that terminal, so they can read what an agent wrote without leaving the tab.

## Requirements

### Requirement: Open beside the terminal
When a file link that the viewer handles is clicked in a terminal pane, and the tab has no viewer open, the viewer SHALL open in a new pane to the right of that terminal pane, showing the clicked path.

#### Scenario: First click in a tab
- **WHEN** someone Cmd-clicks `openspec/changes/add-x/tasks.md` in a terminal pane, in a tab with no viewer open
- **THEN** a viewer pane opens to the right of that terminal and shows the change `add-x`

### Requirement: Reuse the tab's viewer
When the tab already has a viewer open, a click on a handled file link SHALL switch that viewer to the clicked path instead of opening another pane. A viewer in a different tab SHALL NOT switch.

#### Scenario: Second click in the same tab
- **WHEN** a viewer is open in the tab and someone Cmd-clicks another handled path in that tab's terminal
- **THEN** the existing viewer shows the new path, and no new pane opens

#### Scenario: Viewer in another tab
- **WHEN** viewers are open in two tabs and someone Cmd-clicks a handled path in the first tab
- **THEN** only the first tab's viewer switches

### Requirement: Open in a new tab without a source pane
When a handled file link is clicked somewhere that is not a pane, and the tab has no viewer open, the viewer SHALL open in a new tab.

#### Scenario: Click with no source pane
- **WHEN** a handled file link is clicked and the click has no source pane
- **THEN** the viewer opens in a new tab showing the clicked path

### Requirement: Files open within their change
When the clicked path belongs to a change, the viewer SHALL show the whole change with the clicked file's artifact selected. A clicked change folder SHALL show the change from its first artifact. A clicked path that belongs to no change SHALL be shown on its own.

#### Scenario: Clicked artifact
- **WHEN** someone clicks `openspec/changes/add-x/design.md`
- **THEN** the viewer shows the change `add-x` with its design selected

#### Scenario: Clicked delta spec in a change with several
- **WHEN** someone clicks `openspec/changes/add-x/specs/user-auth/spec.md` and the change has more than one delta spec
- **THEN** the viewer shows the change's specs, limited to the `user-auth` capability

#### Scenario: Clicked change folder
- **WHEN** someone clicks `openspec/changes/add-x/`
- **THEN** the viewer shows the change `add-x` from its first artifact

#### Scenario: Clicked main spec
- **WHEN** someone clicks `openspec/specs/user-auth/spec.md`
- **THEN** the viewer shows that spec on its own

### Requirement: Trailing slashes ignored
The viewer SHALL ignore trailing slashes on a clicked path.

#### Scenario: Change folder with a trailing slash
- **WHEN** someone clicks `openspec/changes/add-x/`
- **THEN** the viewer treats the path as `openspec/changes/add-x`

### Requirement: Only file links
The viewer SHALL pass on any link that is not a file link, or that has no path, so that it opens the usual way.

#### Scenario: Web link
- **WHEN** someone clicks a web URL in a terminal
- **THEN** the viewer does not handle it
