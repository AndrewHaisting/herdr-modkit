# AGENTS.md

## CONTRIBUTING

### Parallel work

When making changes to the repo, use a worktree and assume other agents are working in other worktrees of this repo too. Your worktree is yours; anything machine-wide is shared.

- **Creating or entering a worktree:** if your harness provides `EnterWorktree`, create a worktree with `EnterWorktree` (`name`) or enter an existing one with `EnterWorktree` (`path`) rather than running `git worktree add` and `cd`. Otherwise, create a linked worktree under `.claude/worktrees/<name>`.
- **Installed mods and keys (`~/.config/herdr-app/`):** `./herdr-modkit install` symlinks mods into `~/.config/herdr-app/mods/` and merges keybindings into `~/.config/herdr-app/keys.json`. Both are machine-wide and shared across worktrees. Don't overwrite the human's live setup without noting it, and restore or re-link from `main` when you're done if needed. In tests, override `HERDR_APP_HOME` to a temporary directory instead of touching the real `~/.config/herdr-app`.
- **Claude Code hooks (`~/.claude/settings.json`):** `./herdr-modkit install` writes hook commands pointing at the checkout it was run from. In tests, override `CLAUDE_CONFIG_DIR` to a temporary directory instead of modifying the human's real `~/.claude/settings.json`.
- **Validating changes:** run `herdr-app check` on any modified mod and run the package's `test/` suite before opening a PR.

### OpenSpec changes

Archive an OpenSpec change in the same PR that implements it, as that PR's last commit, so `main` gets the code and the updated `openspec/specs/` together. Archive once the human agrees the work is done, before the PR is opened. If review then changes the behaviour, edit the archived change and the main specs in that PR; don't archive again.

### Adding a mod

Follow the package layout in `README.md` (`packages/<name>/` with `README.md`, `mods/<name>/`, optional `claude-hooks.json`, `keys.json`, and `test/`) and add a row to the table in `README.md`.
