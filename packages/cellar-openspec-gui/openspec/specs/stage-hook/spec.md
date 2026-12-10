# stage-hook Specification

## Purpose

A Claude Code hook, shipped with the viewer, that tells Herdr which OpenSpec workflow the agent is running by labelling its terminal, so mods can show it without guessing from screen text.

## Requirements

### Requirement: Label when a workflow starts
When an OpenSpec workflow starts in a Claude Code session inside a Herdr terminal, the hook SHALL set `openspec.stage` on that terminal to the workflow's stage. A workflow starts when the agent invokes an OpenSpec skill, or when the user's prompt begins with that skill's slash command.

#### Scenario: Agent invokes a skill
- **WHEN** the agent invokes the skill `openspec-apply-change` in terminal `t7`
- **THEN** `t7` gets the label `openspec.stage=apply`

#### Scenario: User types the slash command
- **WHEN** the user submits `/opsx:propose add dark mode` in terminal `t7`
- **THEN** `t7` gets the label `openspec.stage=propose`

#### Scenario: Another skill
- **WHEN** the agent invokes a skill that is not an OpenSpec workflow
- **THEN** the terminal's labels are left unchanged

### Requirement: Clear on a new prompt
When the user submits a prompt that does not begin with an OpenSpec slash command, the hook SHALL remove `openspec.stage` and `openspec.change`, since a new turn has started and any earlier workflow is over.

#### Scenario: Plain prompt after an interrupted workflow
- **WHEN** the terminal still has `openspec.stage=apply` from an interrupted turn and the user submits `what's next?`
- **THEN** the terminal has neither label

### Requirement: Workflow to stage mapping
The hook SHALL map each OpenSpec skill, and its `/opsx:` command or a slash command of the skill's own name, to one stage, as the scenarios list.

#### Scenario: Mapping
- **WHEN** the workflow is one of these
- **THEN** its stage is as listed:
  - `openspec-explore`, `/opsx:explore` → `explore`
  - `openspec-propose`, `/opsx:propose`, `/opsx:new`, `/opsx:ff`, `/opsx:continue` → `propose`
  - `openspec-apply-change`, `/opsx:apply` → `apply`
  - `openspec-archive-change`, `/opsx:archive` → `archive`
  - `openspec-sync-specs`, `/opsx:sync` → `sync`
  - `openspec-update-change`, `/opsx:update` → `update`
  - `/opsx:verify` → `verify`

#### Scenario: Skill-named slash command
- **WHEN** the user submits `/openspec-archive-change add-x`
- **THEN** the stage is `archive`

#### Scenario: The general OpenSpec skill
- **WHEN** the agent invokes the skill `openspec`
- **THEN** no stage is set, since it only routes to another workflow

### Requirement: Label the change when it is named
When a workflow starts, the hook SHALL set `openspec.change` to the first word of the skill's arguments, or of the slash command's text, that names an active change folder in the session's OpenSpec root. With no such word, the hook SHALL remove `openspec.change`.

#### Scenario: Change named in the arguments
- **WHEN** the agent invokes `openspec-apply-change` with arguments `add-x` and `openspec/changes/add-x/` exists
- **THEN** the terminal gets `openspec.change=add-x`

#### Scenario: No change named
- **WHEN** the user submits `/opsx:propose add dark mode` and none of those words is a change folder
- **THEN** the terminal has no `openspec.change` label, even if an earlier workflow set one

### Requirement: Clear when the turn ends
When the agent's turn ends or the session ends, the hook SHALL remove `openspec.stage` and `openspec.change` from the terminal.

#### Scenario: Turn ends
- **WHEN** the terminal has `openspec.stage=apply` and the agent finishes its turn
- **THEN** the terminal has neither label

### Requirement: Harmless outside Herdr
The hook SHALL never block or change the agent's work. Outside a Herdr terminal, or when labelling fails, it SHALL do nothing, print nothing, and exit successfully.

#### Scenario: Not in Herdr
- **WHEN** the hook runs in a session where `HC_TERMINAL_ID` is not set
- **THEN** it exits successfully without running `hc`

#### Scenario: hc unavailable
- **WHEN** `hc` is not installed or the label command fails
- **THEN** the hook exits successfully and the agent continues as normal

### Requirement: Opt-in setup
Installing the viewer SHALL NOT change Claude Code settings. The package README SHALL give the settings to add to turn the hook on.

#### Scenario: Installing the mod
- **WHEN** the user runs `./cellar install cellar-openspec-gui`
- **THEN** no Claude Code settings file is created or changed
