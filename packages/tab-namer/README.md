# tab-namer

Keeps each Claude Code tab in Herdr named after what the session is doing now, not just what it started out doing.

A Claude Code `Stop` hook. Every few prompts it asks Haiku for a short name, like "Fix login redirect" or "YNAB budget import", and renames the tab with `herdr-app do tab.rename`. There's no Herdr mod to load: Herdr shows tab names on its own, and so does any tab-bar or sidebar mod that prefers a tab's name.

- **Follows the work.** It renames after prompts 1, 2 and 4, then every 4th prompt (8, 12, …). Each time it looks at your first request, your last four, and the end of Claude's latest reply, so the name moves with the work.
- **Leaves your names alone.** It only renames a tab that's unnamed (Herdr shows its number) or that it named itself last time. Rename a tab yourself (F2 or `tab.rename`) and the hook stops touching it.
- **Never slows a turn.** It runs in the background and never prints anything or blocks Claude.
- **Quiet outside Herdr.** With no `HC_TERMINAL_ID`, or without `jq` or `claude` on your PATH, it does nothing.

Each rename is one Haiku call through your own Claude login (`claude -p --model haiku`), so roughly one call every four prompts per session.

## Install

From the repo root:

```sh
./cellar install tab-namer
```

That adds the `Stop` hook to `~/.claude/settings.json`, pointing at this checkout, so a `git pull` updates it. Your other settings and hooks are left as they are, and installing again doesn't add a second copy. Claude Code sessions that were already open pick it up after a restart, or after opening `/hooks` once.

`./cellar remove tab-namer` takes the hook back out. If `CLAUDE_CONFIG_DIR` is set, the cellar uses the `settings.json` in there.

Needs `jq` and the `claude` CLI.

## Tune the names

The naming rules are a short prompt at the top of `hooks/tab-namer.sh`. To use your own without editing the checkout, put them in `~/.config/herdr-tab-namer/rules.txt`. The hook appends the session's requests and Claude's last reply to them, and uses the first line of Haiku's answer as the name.

## When a name looks wrong

`~/.local/state/herdr-tab-namer/log` has a line for every rename and every tab it skipped. The same folder holds one small file per session with its prompt count and the last name it set.

## Develop

```sh
bash packages/tab-namer/test/tab-namer.test.sh
```

The test uses fake `herdr-app` and `claude` commands and a temp home folder, so it never touches your tabs or settings. It also covers `./cellar install` and `remove` for Claude Code hooks.
