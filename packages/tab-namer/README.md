# tab-namer

Keeps each Claude Code and Antigravity (`agy`) tab in Herdr named after what the session is doing now, not just what it started out doing.

A `UserPromptSubmit`/`PreInvocation` + `Stop` hook for Claude Code and Antigravity. It asks a fast model (Haiku for Claude Code, Gemini 4 Hydrogen Low for Antigravity) for a short name, like "Fix login redirect" or "YNAB budget import", and renames the tab with `herdr-app do tab.rename`. There's no Herdr mod to load: Herdr shows tab names on its own, and so does any tab-bar or sidebar mod that prefers a tab's name.

- **Follows the work.** It names a new session immediately on prompt 1 (`UserPromptSubmit` / `PreInvocation`, with `Stop` fallback), then updates on `Stop` every 3 prompts (`4, 7, 10, …`), automatically retrying on the next prompt if an update fails. Each time it looks at your first request, your last four, and the end of the agent's latest reply, so the name moves with the work.
- **Leaves your names alone.** It only renames a tab that's unnamed (Herdr shows its number), ends with ` (fork)` (from `fork-session`), or that it named itself last time — tracked per tab, so starting a new conversation in the same tab still updates its name. Rename a tab yourself (F2 or `tab.rename`) and the hook stops touching it.
- **Never slows a turn.** It runs in the background and never blocks Claude Code or Antigravity.
- **Quiet outside Herdr.** With no `HC_TERMINAL_ID`, or without `jq` or the corresponding CLI (`claude` / `agy`) on your PATH, it does nothing.

Each rename is one fast model call through your own login (`claude -p --model haiku` or `agy --model gemini-4-hydrogen-low -p ...`), so roughly one call every three prompts per session. Set `HERDR_TAB_NAMER_AGY_MODEL` to override the Antigravity model.

## Install

From the repo root:

```sh
./cellar install tab-namer
```

That adds the hooks to both `~/.claude/settings.json` and `~/.gemini/config/hooks.json`, pointing at this checkout, so a `git pull` updates the script (re-run `./cellar install tab-namer` if hook events change). Your other settings and hooks are left as they are, and installing again doesn't add a second copy. Sessions that were already open pick it up after a restart (or after opening `/hooks` once in Claude Code).

`./cellar remove tab-namer` takes both hooks back out. If `CLAUDE_CONFIG_DIR` or `AGY_CONFIG_DIR` is set, the cellar uses those directories instead.

Needs `jq`, plus `claude` and/or `agy`.

## Tune the names

The naming rules are a short prompt at the top of `hooks/tab-namer.sh`. To use your own without editing the checkout, put them in `~/.config/herdr-tab-namer/rules.txt`. The hook appends the session's requests and the agent's last reply to them, and uses the first line of the answer as the name.

## When a name looks wrong

`~/.local/state/herdr-tab-namer/log` has a line for every rename and every tab it skipped. The same folder holds one small file per session with its prompt count and the last name it set.

## Develop

```sh
bash packages/tab-namer/test/tab-namer.test.sh
```

The test uses fake `herdr-app`, `claude`, and `agy` commands and a temp home folder, so it never touches your tabs or settings. It also covers `./cellar install` and `remove` for both Claude Code and Antigravity hooks.
