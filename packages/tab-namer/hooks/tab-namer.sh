#!/bin/bash
# Claude Code & Antigravity hook: keep the Herdr tab holding this session
# named after what the session is actually doing. Every few prompts it asks a
# fast model (Haiku for Claude Code, Gemini 4 Hydrogen Low for Antigravity) for
# a short name and runs `herdr-app do tab.rename`.
#
# - Only inside Herdr (HC_TERMINAL_ID set), and only with jq and the agent CLI
#   (`claude` or `agy`) on PATH.
# - Only touches a tab that is unnamed (Herdr shows its number), ends with
#   " (fork)", or that this hook named last (tracked per tab, so starting a
#   new session in the same tab still updates its name). Rename a tab yourself
#   and the hook leaves it alone.
# - Names immediately on prompt 1 (PreInvocation / UserPromptSubmit), then
#   updates on Stop every 3 prompts (4, 7, 10, ...), retrying on the next
#   prompt if an update fails.
# - Runs in the background, so it never slows a turn down.
#
# Naming rules: the RULES below, or your own in
# ${XDG_CONFIG_HOME:-~/.config}/herdr-tab-namer/rules.txt
# Antigravity model override: HERDR_TAB_NAMER_AGY_MODEL (default: gemini-4-hydrogen-low)
# State and debug log: ${XDG_STATE_HOME:-~/.local/state}/herdr-tab-namer/

MODE=""
if [ "${1:-}" = "--agy" ]; then MODE="agy"; fi

done_exit() {
  [ "$MODE" = "agy" ] && printf '{}\n'
  exit 0
}

[ -n "$HERDR_TAB_NAMER" ] && done_exit       # our own `claude -p` / `agy -p` call
[ -n "$HC_TERMINAL_ID" ] || done_exit
for bin in herdr-app jq; do command -v "$bin" >/dev/null || done_exit; done

STATE="${XDG_STATE_HOME:-$HOME/.local/state}/herdr-tab-namer"
RULES_FILE="${XDG_CONFIG_HOME:-$HOME/.config}/herdr-tab-namer/rules.txt"
mkdir -p "$STATE"
input=$(cat)

if [ -z "$MODE" ]; then
  if jq -e '.conversationId and (.session_id | not)' <<<"$input" >/dev/null 2>&1; then
    MODE="agy"
  else
    MODE="claude"
  fi
fi

hook_event=$(jq -r '.hookEventName // .hook_event_name // empty' <<<"$input" 2>/dev/null)
if [ "$hook_event" = "PreInvocation" ]; then
  inv=$(jq -r '.invocationNum // 0' <<<"$input" 2>/dev/null)
  [ "$inv" = "0" ] || done_exit
fi

if [ "$MODE" = "agy" ]; then
  command -v agy >/dev/null || done_exit
else
  command -v claude >/dev/null || done_exit
fi

RULES='Name this coding session for a terminal tab. Rules:
- 2 to 4 words, under 26 characters, sentence case, no quotes or punctuation at the end.
- Say what is being done to what ("Fix login redirect", "YNAB budget import").
- Name the current focus. If the work has moved on from the first request, name where it is now.
- Never include the repo or project name, the agent name ("Claude", "Antigravity"), or filler like "session", "help with", "working on".
Reply with the name only.'
[ -s "$RULES_FILE" ] && RULES=$(cat "$RULES_FILE")

atomic_write() {
  local dest=$1 content=$2 tmp
  tmp=$(mktemp "$STATE/.tmp.XXXXXX") || return 1
  printf '%s\n' "$content" >"$tmp" && mv "$tmp" "$dest" || { rm -f "$tmp"; return 1; }
}

run() {
  if [ "$MODE" = "agy" ]; then
    session=$(jq -r '.conversationId // empty' <<<"$input")
    transcript=$(jq -r '.transcriptPath // empty' <<<"$input")
  else
    session=$(jq -r '.session_id // empty' <<<"$input")
    transcript=$(jq -r '.transcript_path // empty' <<<"$input")
  fi
  [ -n "$session" ] || return

  session_key=${session//[^a-zA-Z0-9._-]/_}
  lock="$STATE/$session_key.lock"
  if ! mkdir "$lock" 2>/dev/null; then
    now=$(date +%s)
    mtime=$(stat -c %Y "$lock" 2>/dev/null || stat -f %m "$lock" 2>/dev/null || echo "$now")
    if [ $((now - mtime)) -gt 60 ]; then
      rmdir "$lock" 2>/dev/null
      mkdir "$lock" 2>/dev/null || return
    else
      return
    fi
  fi
  trap 'rmdir "$lock" 2>/dev/null' EXIT

  is_early=""
  case "$hook_event" in PreInvocation|UserPromptSubmit) is_early=1 ;; esac

  sf="$STATE/$session_key.json"
  last_count=$(jq -r '.count // 0' "$sf" 2>/dev/null | head -1)
  [[ "$last_count" =~ ^[0-9]+$ ]] || last_count=0
  last_name=$(jq -r '.name // empty' "$sf" 2>/dev/null | head -1)
  if [ -n "$is_early" ] && [ "$last_count" -gt 0 ]; then
    return
  fi

  prompts=""
  if [ -f "$transcript" ]; then
    if [ "$MODE" = "agy" ]; then
      prompts=$(jq -r '
        select(.type == "USER_INPUT" and (.source == "USER_EXPLICIT" or (.source | not)))
        | .content | select(type == "string")
        | if test("<USER_REQUEST>") then
            capture("(?s)<USER_REQUEST>(?<r>.*?)</USER_REQUEST>").r
          else . end
        | gsub("(?s)<(ADDITIONAL_METADATA|USER_SETTINGS_CHANGE|system-reminder)>.*?</(ADDITIONAL_METADATA|USER_SETTINGS_CHANGE|system-reminder)>"; "")
        | gsub("^\\s+|\\s+$"; "")
        | select(length > 0)
        | gsub("\\s+"; " ") | .[0:400]' "$transcript" 2>/dev/null)
    else
      prompts=$(jq -r '
        select(.type == "user" and (.isMeta | not))
        | .message.content | select(type == "string")
        | gsub("(?s)<system-reminder>.*?</system-reminder>"; "")
        | select(test("^\\s*<(command-|local-command)") | not)
        | gsub("\\s+"; " ") | .[0:400]' "$transcript" 2>/dev/null)
    fi
  elif [ -z "$is_early" ]; then
    return
  fi

  if [ -z "$prompts" ] && [ -n "$is_early" ]; then
    prompts=$(jq -r '
      (.lastUserInput // .prompt // empty) | select(type == "string")
      | gsub("^\\s+|\\s+$"; "")
      | select(length > 0)
      | gsub("\\s+"; " ") | .[0:400]' <<<"$input" 2>/dev/null)
  fi

  count=$(grep -c . <<<"$prompts")
  [ "$count" -gt 0 ] || return
  if [ -n "$is_early" ] && [ "$count" -ne 1 ]; then
    return
  fi
  [ "$count" -gt "$last_count" ] || return
  if [ "$last_count" -gt 0 ] && [ $((count - last_count)) -lt 3 ]; then
    return
  fi
  tab=$(herdr-app ls 2>/dev/null | jq -c --arg t "$HC_TERMINAL_ID" '
    first(.spaces[].tabs[] | select(any(.terminals[]; .terminal == $t)))')
  [ -n "$tab" ] || return
  tab_id=$(jq -r .id <<<"$tab")
  tab_name=$(jq -r '.name // ""' <<<"$tab")
  tab_key=${tab_id//[^a-zA-Z0-9._-]/_}
  tf="$STATE/tab-$tab_key.json"
  tab_last_name=$(jq -r '.name // empty' "$tf" 2>/dev/null | head -1)
  if ! [[ "$tab_name" =~ ^[0-9]+$ || -z "$tab_name" || "$tab_name" == *" (fork)" || ( -n "$last_name" && "$tab_name" == "$last_name" ) || ( -n "$tab_last_name" && "$tab_name" == "$tab_last_name" ) ]]; then
    echo "$(date '+%F %T') $session: tab named \"$tab_name\" by someone else, skipping" >>"$STATE/log"
    atomic_write "$sf" "$(jq -n --argjson c "$count" --arg n "$last_name" '{count:$c, name:$n}')"
    return
  fi
  first=$(head -1 <<<"$prompts")
  recent=$(tail -4 <<<"$prompts")
  reply=""
  if [ -f "$transcript" ]; then
    if [ "$MODE" = "agy" ]; then
      reply=$(jq -r 'select(.type == "PLANNER_RESPONSE") | .content | select(type == "string" and length > 0)' \
        "$transcript" 2>/dev/null | tail -c 1200)
    else
      reply=$(jq -r 'select(.type == "assistant") | .message.content[]? | select(.type == "text") | .text' \
        "$transcript" 2>/dev/null | tail -c 1200)
    fi
  fi
  prompt=$(printf '%s\n\nFirst request:\n%s\n\nRecent requests:\n%s\n\nLatest reply (end):\n%s\n\nCurrent name: %s\n' \
    "$RULES" "$first" "$recent" "$reply" "${last_name:-none}")
  if [ "$MODE" = "agy" ]; then
    agy_model="${HERDR_TAB_NAMER_AGY_MODEL:-gemini-4-hydrogen-low}"
    raw=$(HERDR_TAB_NAMER=1 HC_TERMINAL_ID= agy --model "$agy_model" --disable-slash-commands --output-format text -p "$prompt" 2>>"$STATE/log") || return
  else
    raw=$(printf '%s' "$prompt" |
      HERDR_TAB_NAMER=1 HC_TERMINAL_ID= claude -p --model haiku --no-session-persistence 2>>"$STATE/log") || return
  fi
  name=$(printf '%s\n' "$raw" | tr -d '\r' | awk 'NF {print; exit}' |
    sed -E 's/^["“'\'']+|["”'\''.]+$//g' | cut -c1-40)
  [ -n "$name" ] || return
  if [ "$name" != "$tab_name" ]; then
    herdr-app do tab.rename "$(jq -nc --arg id "$tab_id" --arg n "$name" '{id:$id, name:$n}')" \
      >/dev/null 2>>"$STATE/log" || return
  fi
  echo "$(date '+%F %T') $session: prompt $count -> \"$name\"" >>"$STATE/log"
  atomic_write "$sf" "$(jq -n --argjson c "$count" --arg n "$name" '{count:$c, name:$n}')"
  atomic_write "$tf" "$(jq -n --arg n "$name" '{name:$n}')"
}

if [ -n "$TAB_NAMER_FOREGROUND" ]; then run; done_exit; fi   # for tests
( run ) </dev/null >/dev/null 2>>"$STATE/log" &
disown
done_exit
