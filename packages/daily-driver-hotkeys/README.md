# Daily Driver Hotkeys

Daily Driver Layout includes these three global shortcuts.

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

Installing [Daily Driver Layout](../daily-driver-layout) sets up the shortcuts automatically. To reapply just the shortcuts, run this command from the repository root with jq available.

```sh
./herdr-modkit install daily-driver-hotkeys
```

The installer saves and replaces existing bindings. Run `./herdr-modkit remove daily-driver-hotkeys` to remove just the shortcuts. This restores previous bindings and keeps any shortcuts you changed after installation.
