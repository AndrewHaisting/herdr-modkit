# tab-namer

Keeps a Herdr tab named after the current task in Claude Code, Codex CLI and Antigravity. This package installs shell hooks. There is no Herdr mod to load.

**For work**, choose a mode before launching the agent. The default makes extra model requests through the corresponding CLI. If project names, customer details or credentials could appear in a title, use `off` and name the tab manually.

| HERDR_TAB_NAMER_MODE | How it names the tab | Extra model usage |
| --- | --- | --- |
| `model` (default) | Asks the agent CLI for a short title | One CLI launch per eligible attempt |
| `local` | Copies up to 25 characters from the start of the latest request into the title | Zero |
| `off` | Skips naming | Zero |

For example, launch `HERDR_TAB_NAMER_MODE=local codex` or export the variable in your shell before starting agents. Local mode can expose **verbatim prompt text** on screen and in saved state. Neither naming mode redacts secrets.

## Install and remove

Requires Bash, jq, herdr-app and the agent you use. Run `./cellar install tab-namer` from a trusted checkout. It merges hooks for **all three** agents, including ones you haven't installed. Review the script and restart open sessions. Hooks run code from this checkout, so review updates before pulling. Reinstall if you move the checkout or hook definitions change.

| Agent | Settings file | Directory override | First event | Model |
| --- | --- | --- | --- | --- |
| Claude Code | ~/.claude/settings.json | CLAUDE_CONFIG_DIR | UserPromptSubmit | haiku |
| Codex | ~/.codex/hooks.json | CODEX_HOME | UserPromptSubmit | gpt-5.4-mini |
| Antigravity | ~/.gemini/config/hooks.json | AGY_CONFIG_DIR | PreInvocation 0 | gemini-4-hydrogen-low |

Run `./cellar remove tab-namer` with the same directory overrides to unregister hooks. Installation updates files sequentially. If a settings file is invalid, earlier files may already have changed. Fix the file and rerun the command.

## Set up Codex CLI

1. After installation, open [`/hooks`](https://developers.openai.com/codex/hooks) in Codex. Review the `UserPromptSubmit` and `Stop` commands. Both should run `packages/tab-namer/hooks/tab-namer.sh` from your checkout with `--codex`. Trust those two entries if the paths and script look right.
2. Open a fresh, unnamed Herdr tab. Run `HERDR_TAB_NAMER_MODE=local codex` and submit a harmless request such as `Explain git status`. The tab should show those words. This checks the hook without a second model request. Codex still processes your request normally.
3. Check the timestamp of the latest successful Codex update in the shared log.

```sh
grep 'codex: prompt .* updated' "${XDG_STATE_HOME:-$HOME/.local/state}/herdr-tab-namer/log" | tail -1
```

Look for a fresh `codex: prompt 1 updated` entry. Other Codex sessions also write here, so check the visible tab name too. To test model naming, repeat in another unnamed tab with plain `codex` and the default mode. Expect a generated title that may differ from your exact words.

### Optional native title settings

Codex controls the terminal title. The hook sets the Herdr tab name. If you see competing titles, try [`/title --clear`](https://developers.openai.com/codex/cli/slash-commands) for the current session first.

To clear native title fields across Codex CLI sessions, including outside Herdr, save your previous setting and edit `~/.codex/config.toml` (or `$CODEX_HOME/config.toml`). Update the existing `[tui]` section if present.

```toml
[tui]
terminal_title = []
```

Restart Codex. To undo this, restore the previous value or remove the key if it was originally absent. You can also use `/title` to pick fields again. Removing tab-namer leaves this setting unchanged.

## What it costs

A short title needs little reasoning. The defaults favor smaller models or low effort. These standard API prices in USD per million text tokens are reference points for comparing models. CLI subscription quotas and account billing may differ.

| Default | Cost control | Input | Output |
| --- | --- | ---: | ---: |
| [Claude Haiku 4.5](https://platform.claude.com/docs/en/about-claude/pricing) | One turn, tools disabled | $1.00 | $5.00 |
| [GPT-5.4 mini](https://developers.openai.com/api/docs/pricing) | Low reasoning effort | $0.75 | $4.50 |
| [Gemini 4 Hydrogen](https://cloud.google.com/model-garden/pricing) | Low effort, global pricing shown | $1.50 | $7.50 |

Claude Code resolves the `haiku` alias, so check which version your CLI uses before applying the Haiku 4.5 rate.

The first request triggers a background attempt. Stop provides a fallback and checks again every three recognized requests after a successful update. With uninterrupted success, ten requests trigger four launches (1, 4, 7, 10). Failed attempts can retry at Stop or on later turns. Each new session starts fresh. A session lock skips overlaps and expires after 60 seconds, so slow calls can overlap.

All three paths use the same prompt budget.

- Up to 160 characters each from the first and latest requests. Prompt one appears only once.
- At Stop, up to 160 characters from the end of the latest recognized assistant text.
- Up to 256 characters of rules plus labels. Override the default rules in `~/.config/herdr-tab-namer/rules.txt` (respects XDG_CONFIG_HOME).

That bounds the hook's session excerpts at **480 characters**, down from five 400-character request slots plus 1,200 bytes of reply history. The hook still scans the transcript locally. Long sessions can cost more local CPU and memory.

**Characters do not establish a token or dollar ceiling.** CLI instructions, tools, reasoning, retries and output can dominate the short prompt. The 25-character title limit applies after generation. To measure your setup, compare provider usage for a disposable ten-prompt session with naming off and with model mode enabled. Include cached input and output in the comparison. Use local mode for a guaranteed zero additional model tokens.

## Data and permissions

The hook looks up HC_TERMINAL_ID in Herdr and skips naming outside Herdr. It accepts empty or numeric names, names ending in ` (fork)`, and names matching saved session or tab state. Choose a distinct manual name to opt out. It checks the tab again before renaming. This check and the rename are separate operations.

Model mode starts the CLI in the state directory with the terminal ID cleared to prevent recursion. It uses your CLI account, configuration and provider policies. Confirm your organization permits this additional processing. Treat excerpts as untrusted input. A naming instruction cannot guarantee that a model ignores embedded commands.

- Claude uses stdin, a short system prompt, no tools, one turn and no session persistence.
- Codex uses stdin, ephemeral execution, low reasoning effort and a read-only sandbox. Override the model with HERDR_TAB_NAMER_CODEX_MODEL.
- Antigravity uses plan mode, low effort and disabled slash commands. Its prompt is a command argument and may appear in process listings. Override the model with HERDR_TAB_NAMER_AGY_MODEL.

Read-only and plan modes can still allow reads or configured tools. CLIs may load extra context, invoke other hooks or keep their own logs. Avoid model mode when these permissions or retention rules are unsuitable.

Under `~/.local/state/herdr-tab-namer/` (respects XDG_STATE_HOME), JSON files retain session counts and titles for ownership checks. The log records updates and manual skips without titles or CLI errors. Older logs may contain both. Removal leaves this directory intact. Delete it after stopping agents to clear history and ownership.

## Verify and troubleshoot

Run `bash packages/tab-namer/test/tab-namer.test.sh` from the repo root. Tests use temporary settings, fake commands and synthetic transcripts. They verify cadence and captured inputs without measuring billed tokens or testing live authentication.

If naming stops, check hook trust, PATH, model availability and manual ownership. Stop needs a readable transcript. Codex parsing expects JSONL event_msg records with user_message and agent_message payloads, ignoring duplicate response items. [Codex documents that transcript formats can change](https://developers.openai.com/codex/hooks). Missing or incompatible records can prevent refreshes even when the initial title works.
