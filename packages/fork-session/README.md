# fork-session

Press Cmd+Shift+T in a Claude Code or Codex tab to fork its conversation into a new tab.

The new tab starts in the same folder, with the whole conversation so far, as its own session. The original keeps going untouched. Try another approach, ask a side question, or hand half the work to a second agent without losing your place.

- **Claude Code:** runs `claude --resume <id> --fork-session`. The id comes from `~/.claude/sessions/<pid>.json`, which Claude Code writes for every running session.
- **Codex:** runs `codex fork <id>`. The id comes from the session file (`~/.codex/sessions/**/rollout-…-<id>.jsonl`) the running Codex has open, found with `lsof`. Send it a message first if it hasn't written one yet.
- **Anything else:** a plain new tab, which is what Cmd+Shift+T does in Herdr by default.

The new tab is named after the old one, plus " (fork)". If the id can't be found, you get an error toast and nothing else happens.

## Install

From the repo root:

```sh
./cellar install fork-session
```

This links the mod and binds Cmd+Shift+T in `~/.config/herdr-app/keys.json` (needs `jq`). If that key was already bound, the old binding is saved and comes back on `./cellar remove fork-session`.

Want another key? Change it in `keys.json` after installing, or run **Fork agent session into a new tab** from the command palette.

## Test

```sh
sh packages/fork-session/test/install.test.sh
```

It installs into a scratch `HERDR_APP_HOME`, so it never touches your real Herdr setup.
