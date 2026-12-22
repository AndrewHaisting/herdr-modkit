# Quota Lab Specification

## Purpose

Define experimental token estimates for the optional `quota-lab` package.

## Requirements

### Requirement: Quota Lab estimates
The quota-lab package SHALL expose Quota Lab through a command palette entry only. The dialog SHALL show estimates separately by pool and window, using up to twelve recent token rates. Training intervals SHALL span at least two percentage points without crossing a reset or a plan change.

#### Scenario: First open after background polling
- **WHEN** three eligible intervals match local token activity
- **THEN** the dialog shows estimated remaining tokens and capacity using the median rate and the middle half of observed rates for the range

#### Scenario: Backtesting
- **WHEN** another eligible interval arrives after the first three
- **THEN** the dialog measures prediction error using only earlier intervals for that prediction

#### Scenario: OpenCode activity
- **WHEN** the local OpenCode database supplies usage by provider
- **THEN** the dialog shows it separately in seven-day activity and excludes it from subscription estimates

#### Scenario: Understanding the estimates
- **WHEN** the dialog displays a report
- **THEN** a summary describes local quota history and retention, and shows learning progress or output tokens per percentage point for the window with the most samples

### Requirement: Finding Node.js
The Quota Lab mod SHALL run its script with `node` from Herdr's PATH. If Node cannot start, it SHALL ask the user's interactive login shell for the Node executable and reuse that path until it stops working. If neither finds Node, it SHALL show an error saying Node.js was not found and how to fix it. Other failures, such as a timeout, SHALL keep their own error.

#### Scenario: Node is added to the PATH only in .zshrc
- **WHEN** Herdr's PATH has no `node` but the user's interactive login shell does
- **THEN** the script runs with the Node executable that shell reports

#### Scenario: Node is not installed
- **WHEN** neither Herdr nor the interactive login shell can find `node`
- **THEN** the mod shows "Node.js not found" with a hint
