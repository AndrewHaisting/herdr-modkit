# Daily Driver Hotkeys

Add three optional global shortcuts for Daily Driver Layout and Agent Usage.

**In Development**

## Table of contents

- [Shortcuts](#shortcuts)
- [Setup](#setup)

## Shortcuts

| Shortcut | Action |
| --- | --- |
| **Cmd+N** | Pick a folder for a new Herdr space. |
| **Cmd+T** | Open a shell at the project root. |
| **Cmd+Shift+U** | Open the Agent Usage dashboard. |

These bindings apply across all Herdr layouts.

## Setup

Install [Daily Driver Layout](../daily-driver-layout) first. It includes [Agent Usage](../agent-usage-gui). Open Herdr once, then run this command from the repository root with jq available.

```sh
./herdr-modkit install daily-driver-hotkeys
```

The installer saves and replaces existing bindings. Run `./herdr-modkit remove daily-driver-hotkeys` before removing the layout. This restores previous bindings and keeps any shortcuts you changed after installation.
