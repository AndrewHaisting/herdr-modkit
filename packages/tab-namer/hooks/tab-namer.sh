#!/bin/bash
# Claude Code Stop hook: keep the Herdr tab holding this session named after
# what the session is actually doing. Every few prompts it asks Haiku for a
# short name and runs `herdr-app do tab.rename`.
#
# - Only inside Herdr (HC_TERMINAL_ID set), and only with jq and claude on PATH.
# - Only touches a tab that is unnamed (Herdr shows its number) or that this
#   hook named last. Rename a tab yourself and the hook leaves it alone.
# - Renames after prompts 1, 2, 4, then every 4th (8, 12, ...).
# - Runs in the background, so it never slows a turn down.
#
# Naming rules: the RULES below, or your own in
# ${XDG_CONFIG_HOME:-~/.config}/herdr-tab-namer/rules.txt
# State and debug log: ${XDG_STATE_HOME:-~/.local/state}/herdr-tab-namer/

[ -n "$HERDR_TAB_NAMER" ] && exit 0          # our own `claude -p` call
[ -n "$HC_TERMINAL_ID" ] || exit 0
for bin in herdr-app jq claude; do command -v "$bin" >/dev/null || exit 0; done

STATE="${XDG_STATE_HOME:-$HOME/.local/state}/herdr-tab-namer"
RULES_FILE="${XDG_CONFIG_HOME:-$HOME/.config}/herdr-tab-namer/rules.txt"
mkdir -p "$STATE"
input=$(cat)

RULES='Name this coding session for a terminal tab. Rules:
- 2 to 4 words, under 26 characters, sentence case, no quotes or punctuation at the end.
- Say what is being done to what ("Fix login redirect", "YNAB budget import").
- Name the current focus. If the work has moved on from the first request, name where it is now.
- Never include the repo or project name, the word "Claude", or filler like "session", "help with", "working on".
Reply with the name only.'
[ -s "$RULES_FILE" ] && RULES=$(cat "$RULES_FILE")

run() {
  session=$(jq -r '.session_id // empty' <<<"$input")
  transcript=$(jq -r '.transcript_path // empty' <<<"$input")
  [ -n "$session" ] && [ -f "$transcript" ] || return
  prompts=$(jq -r '
    select(.type == "user" and (.isMeta | not))
    | .message.content | select(type == "string")
    | gsub("(?s)<system-reminder>.*?</system-reminder>"; "")
    | select(test("^\\s*<(command-|local-command)") | not)
    | gsub("\\s+"; " ") | .[0:400]' "$transcript" 2>/dev/null)
  count=$(grep -c . <<<"$prompts")
  [ "$count" -gt 0 ] || return
  sf="$STATE/$session.json"
  last_count=$(jq -r '.count // 0' "$sf" 2>/dev/null || echo 0)
  last_name=$(jq -r '.name // empty' "$sf" 2>/dev/null)
  [ "$count" -gt "$last_count" ] || return
  case "$count" in 1|2|4) ;; *) [ $((count % 4)) -eq 0 ] || return ;; esac
  tab=$(herdr-app ls 2>/dev/null | jq -c --arg t "$HC_TERMINAL_ID" '
    first(.spaces[].tabs[] | select(any(.terminals[]; .terminal == $t)))')
  [ -n "$tab" ] || return
  tab_id=$(jq -r .id <<<"$tab")
  tab_name=$(jq -r '.name // ""' <<<"$tab")
  if ! [[ "$tab_name" =~ ^[0-9]+$ || -z "$tab_name" || "$tab_name" == "$last_name" ]]; then
    echo "$(date '+%F %T') $session: tab named \"$tab_name\" by someone else, skipping" >>"$STATE/log"
    jq -n --argjson c "$count" --arg n "$last_name" '{count:$c, name:$n}' >"$sf"
    return
  fi
  first=$(head -1 <<<"$prompts")
  recent=$(tail -4 <<<"$prompts")
  reply=$(jq -r 'select(.type == "assistant") | .message.content[]? | select(.type == "text") | .text' \
    "$transcript" 2>/dev/null | tail -c 1200)
  name=$(printf '%s\n\nFirst request:\n%s\n\nRecent requests:\n%s\n\nLatest reply (end):\n%s\n\nCurrent name: %s\n' \
      "$RULES" "$first" "$recent" "$reply" "${last_name:-none}" |
    HERDR_TAB_NAMER=1 HC_TERMINAL_ID= claude -p --model haiku --no-session-persistence 2>>"$STATE/log" |
    head -1 | sed -E 's/^["“'\'']+|["”'\''.]+$//g' | cut -c1-40)
  [ -n "$name" ] || return
  if [ "$name" != "$tab_name" ]; then
    herdr-app do tab.rename "$(jq -nc --arg id "$tab_id" --arg n "$name" '{id:$id, name:$n}')" \
      >/dev/null 2>>"$STATE/log" || return
  fi
  echo "$(date '+%F %T') $session: prompt $count -> \"$name\"" >>"$STATE/log"
  jq -n --argjson c "$count" --arg n "$name" '{count:$c, name:$n}' >"$sf"
}

if [ -n "$TAB_NAMER_FOREGROUND" ]; then run; exit 0; fi   # for tests
( run ) </dev/null >/dev/null 2>>"$STATE/log" &
disown
exit 0
