#!/bin/bash
# Tests for hooks/tab-namer.sh and for `./cellar install/remove tab-namer`.
# Uses fake herdr-app and claude commands and a temp HOME, so it never touches
# your real tabs or settings.  Run: bash packages/tab-namer/test/tab-namer.test.sh
set -u
unset HERDR_TAB_NAMER HERDR_TAB_NAMER_MODE HERDR_TAB_NAMER_CODEX_MODEL
HERE=$(cd "$(dirname "$0")" && pwd)
PKG=$(dirname "$HERE")
ROOT=$(cd "$PKG/../.." && pwd)
HOOK="$PKG/hooks/tab-namer.sh"

T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir -p "$T/bin" "$T/home"
fails=0
ok()   { echo "ok   $1"; }
fail() { echo "FAIL $1"; fails=$((fails + 1)); }
check() { if eval "$2"; then ok "$1"; else fail "$1"; fi; }

# Fake herdr-app: `ls` prints one tab (name from $T/tab_name) holding t1;
# `do` records its arguments.
cat >"$T/bin/herdr-app" <<EOF
#!/bin/bash
case "\$1" in
  ls) jq -n --arg n "\$(cat "$T/tab_name")" '{spaces:[{tabs:[{id:"tb1",name:\$n,terminals:[{terminal:"t1"}]}]}]}' ;;
  do) echo "\$2 \$3" >>"$T/do.log" ;;
esac
EOF
# Fake claude: prints a fixed name and saves the prompt it got.
cat >"$T/bin/claude" <<EOF
#!/bin/bash
cat >"$T/prompt.txt"
if [ -n "\${FAKE_FAIL:-}" ]; then echo "You've hit your 5-hour limit"; exit 1; fi
echo '"Fix login redirect."'
EOF
# Fake agy: saves args and the -p prompt, prints a fixed name.
cat >"$T/bin/agy" <<EOF
#!/bin/bash
printf '%s\n' "\$@" >"$T/agy-args.txt"
while [ \$# -gt 0 ]; do
  case "\$1" in
    -p) printf '%s' "\$2" >"$T/agy-prompt.txt"; shift 2 ;;
    *) shift ;;
  esac
done
if [ -n "\${FAKE_FAIL:-}" ]; then echo "quota exceeded"; exit 1; fi
echo '"Update tab title."'
EOF
chmod +x "$T/bin/"*

transcript() {   # transcript <n prompts>
  : >"$T/t.jsonl"
  for i in $(seq "$1"); do
    jq -nc --arg c "prompt $i" '{type:"user", message:{content:$c}}' >>"$T/t.jsonl"
    jq -nc '{type:"user", message:{content:[{type:"tool_result"}]}}' >>"$T/t.jsonl"
    jq -nc '{type:"assistant", message:{content:[{type:"text", text:"done"}]}}' >>"$T/t.jsonl"
  done
}
hook() {
  : >"$T/do.log"
  jq -nc --arg p "$T/t.jsonl" '{session_id:"s1", transcript_path:$p}' |
    env PATH="$T/bin:$PATH" HOME="$T/home" XDG_STATE_HOME= XDG_CONFIG_HOME= \
      HC_TERMINAL_ID="${TERM_ID-t1}" TAB_NAMER_FOREGROUND=1 bash "$HOOK"
}
renamed() { grep -q 'tab.rename {"id":"tb1","name":"Fix login redirect"}' "$T/do.log"; }

echo 1 >"$T/tab_name"; transcript 1; hook
check "renames an unnamed tab after prompt 1, without quotes or period" renamed
check "sends the naming rules to claude" 'grep -q "Name this coding session" "$T/prompt.txt"'
check "cleans up lock and temp files after run" '! [ -e "$T/home/.local/state/herdr-tab-namer/s1.lock" ] && ! ls "$T/home/.local/state/herdr-tab-namer"/.tmp.* >/dev/null 2>&1'
check "writes valid session and tab state JSON" 'jq -e ".count == 1 and .name == \"Fix login redirect\"" "$T/home/.local/state/herdr-tab-namer/s1.json" >/dev/null && jq -e ".name == \"Fix login redirect\"" "$T/home/.local/state/herdr-tab-namer/tab-tb1.json" >/dev/null'

echo "Fix login redirect" >"$T/tab_name"; transcript 2; hook
check "skips prompt 2 after prompt 1 succeeded" '! [ -s "$T/do.log" ]'

echo "Fix login redirect" >"$T/tab_name"; transcript 3; hook
check "skips prompt 3 after prompt 1 succeeded" '! [ -s "$T/do.log" ]'

echo "Old hook name" >"$T/tab_name"
jq -n '{count:1, name:"Old hook name"}' >"$T/home/.local/state/herdr-tab-namer/s1.json"
transcript 4; hook
check "renames a tab it named itself, at prompt 4 (+3)" renamed

echo "Fix login redirect" >"$T/tab_name"; transcript 5; hook
check "skips prompt 5 after prompt 4" '! [ -s "$T/do.log" ]'

echo "Fix login redirect" >"$T/tab_name"; transcript 6; hook
check "skips prompt 6 after prompt 4" '! [ -s "$T/do.log" ]'

echo "Old hook name" >"$T/tab_name"
jq -n '{name:"Old hook name"}' >"$T/home/.local/state/herdr-tab-namer/tab-tb1.json"
transcript 7; hook
check "renames at prompt 7 (every 3rd prompt)" renamed

# New session in the same tab previously named by tab-namer still renames.
echo "Fix login redirect" >"$T/tab_name"
jq -n '{name:"Fix login redirect"}' >"$T/home/.local/state/herdr-tab-namer/tab-tb1.json"
transcript 1
: >"$T/do.log"
jq -nc --arg p "$T/t.jsonl" '{session_id:"s2", transcript_path:$p}' |
  env PATH="$T/bin:$PATH" HOME="$T/home" XDG_STATE_HOME= XDG_CONFIG_HOME= \
    HC_TERMINAL_ID=t1 TAB_NAMER_FOREGROUND=1 bash "$HOOK"
check "new session in tab previously named by tab-namer is not skipped" \
  '! grep -q "s2:.*by someone else" "$T/home/.local/state/herdr-tab-namer/log"'

# UserPromptSubmit names immediately on prompt 1 even before transcript exists,
# and skips once last_count > 0.
rm -rf "$T/home/.local"; echo 1 >"$T/tab_name"; : >"$T/do.log"
jq -nc --arg p "$T/missing.jsonl" '{session_id:"s3", transcript_path:$p, hook_event_name:"UserPromptSubmit", prompt:"Build billing page"}' |
  env PATH="$T/bin:$PATH" HOME="$T/home" XDG_STATE_HOME= XDG_CONFIG_HOME= \
    HC_TERMINAL_ID=t1 TAB_NAMER_FOREGROUND=1 bash "$HOOK"
check "claude: UserPromptSubmit names immediately on prompt 1" 'renamed && grep -q "Build billing page" "$T/prompt.txt"'

echo "Fix login redirect" >"$T/tab_name"; : >"$T/do.log"
jq -nc --arg p "$T/missing.jsonl" '{session_id:"s3", transcript_path:$p, hook_event_name:"UserPromptSubmit", prompt:"Second prompt"}' |
  env PATH="$T/bin:$PATH" HOME="$T/home" XDG_STATE_HOME= XDG_CONFIG_HOME= \
    HC_TERMINAL_ID=t1 TAB_NAMER_FOREGROUND=1 bash "$HOOK"
check "claude: UserPromptSubmit skips when last_count > 0" '! [ -s "$T/do.log" ]'

# Non-zero CLI exit does not overwrite tab name with error output, and retries on prompt 2.
rm -rf "$T/home/.local"; echo 1 >"$T/tab_name"; transcript 1
FAKE_FAIL=1 hook
check "claude: non-zero CLI exit does not rename tab" '! [ -s "$T/do.log" ]'
transcript 2; hook
check "claude: retries automatically on prompt 2 after failed prompt 1" renamed

# Forked tab ("... (fork)") is auto-overwritable even without matching tab state.
rm -rf "$T/home/.local"; echo "Old topic (fork)" >"$T/tab_name"; transcript 1; hook
check "claude: renames a forked tab ending with (fork)" renamed

# Active session lock skips concurrent invocation; stale lock (>60s) is reclaimed.
rm -rf "$T/home/.local"; echo 1 >"$T/tab_name"; transcript 1
mkdir -p "$T/home/.local/state/herdr-tab-namer/s1.lock"
hook
check "claude: active session lock skips concurrent run" '! [ -s "$T/do.log" ] && [ -d "$T/home/.local/state/herdr-tab-namer/s1.lock" ]'
touch -t 202001010000 "$T/home/.local/state/herdr-tab-namer/s1.lock"
hook
check "claude: stale session lock (>60s) is reclaimed and cleaned up" 'renamed && ! [ -e "$T/home/.local/state/herdr-tab-namer/s1.lock" ]'

echo "my name" >"$T/tab_name"; transcript 10; hook
check "leaves a tab you named alone" '! [ -s "$T/do.log" ]'
check "logs the skip" 'grep -q "by someone else" "$T/home/.local/state/herdr-tab-namer/log"'

rm -rf "$T/home/.local"; echo 2 >"$T/tab_name"; transcript 1
TERM_ID= hook
check "does nothing outside Herdr" '! [ -s "$T/do.log" ]'

mkdir -p "$T/home/.config/herdr-tab-namer"; echo "MY RULES" >"$T/home/.config/herdr-tab-namer/rules.txt"
hook
check "uses rules.txt when present" 'grep -q "MY RULES" "$T/prompt.txt" && ! grep -q "Name this coding session" "$T/prompt.txt"'
rm -rf "$T/home/.config/herdr-tab-namer"

# --- Antigravity hook --------------------------------------------------------
agy_transcript() {   # agy_transcript <n prompts>
  : >"$T/agy.jsonl"
  for i in $(seq "$1"); do
    jq -nc --arg c "<USER_REQUEST>
agy prompt $i
</USER_REQUEST>
<ADDITIONAL_METADATA>
local time
</ADDITIONAL_METADATA>" '{type:"USER_INPUT", source:"USER_EXPLICIT", content:$c}' >>"$T/agy.jsonl"
    jq -nc '{type:"USER_INPUT", source:"SYSTEM", content:"ignored system prompt"}' >>"$T/agy.jsonl"
    jq -nc '{type:"PLANNER_RESPONSE", tool_calls:[{name:"read_file"}]}' >>"$T/agy.jsonl"
    jq -nc --arg r "agy reply $i" '{type:"PLANNER_RESPONSE", content:$r}' >>"$T/agy.jsonl"
  done
}
agy_hook() {
  : >"$T/do.log"
  jq -nc --arg p "$T/agy.jsonl" '{conversationId:"c1", transcriptPath:$p, hookEventName:"Stop"}' |
    env PATH="$T/bin:$PATH" HOME="$T/home" XDG_STATE_HOME= XDG_CONFIG_HOME= \
      HC_TERMINAL_ID="${TERM_ID-t1}" HERDR_TAB_NAMER_AGY_MODEL="${AGY_MODEL-}" \
      TAB_NAMER_FOREGROUND=1 bash "$HOOK" "$@"
}
agy_renamed() { grep -q 'tab.rename {"id":"tb1","name":"Update tab title"}' "$T/do.log"; }

rm -rf "$T/home/.local"
echo 1 >"$T/tab_name"; agy_transcript 1
out=$(agy_hook --agy)
check "agy: renames an unnamed tab after prompt 1" agy_renamed
check "agy: prints valid JSON {} on stdout" '[ "$out" = "{}" ]'
check "agy: unwraps USER_REQUEST and strips metadata" \
  'grep -q "agy prompt 1" "$T/agy-prompt.txt" && ! grep -q "ADDITIONAL_METADATA" "$T/agy-prompt.txt" && ! grep -q "ignored system prompt" "$T/agy-prompt.txt"'
check "agy: includes PLANNER_RESPONSE content in prompt" 'grep -q "agy reply 1" "$T/agy-prompt.txt"'
check "agy: uses default gemini-4-hydrogen-low model" 'grep -qx "gemini-4-hydrogen-low" "$T/agy-args.txt"'

echo "Update tab title" >"$T/tab_name"; agy_transcript 2
agy_hook --agy >/dev/null
check "agy: skips prompt 2 after prompt 1" '! [ -s "$T/do.log" ]'

echo "Update tab title" >"$T/tab_name"; agy_transcript 3
agy_hook --agy >/dev/null
check "agy: skips prompt 3 after prompt 1" '! [ -s "$T/do.log" ]'

echo "Old agy name" >"$T/tab_name"
jq -n '{count:1, name:"Old agy name"}' >"$T/home/.local/state/herdr-tab-namer/c1.json"
agy_transcript 4
AGY_MODEL=custom-fast-model agy_hook --agy >/dev/null
check "agy: renames a tab it named itself at prompt 4 (+3)" agy_renamed
check "agy: respects HERDR_TAB_NAMER_AGY_MODEL" 'grep -qx "custom-fast-model" "$T/agy-args.txt"'

echo "Update tab title" >"$T/tab_name"; agy_transcript 6
agy_hook --agy >/dev/null
check "agy: skips prompt 6 after prompt 4" '! [ -s "$T/do.log" ]'

echo "Old agy name" >"$T/tab_name"
jq -n '{name:"Old agy name"}' >"$T/home/.local/state/herdr-tab-namer/tab-tb1.json"
agy_transcript 7
agy_hook --agy >/dev/null
check "agy: renames at prompt 7 (every 3rd prompt)" agy_renamed

echo "my agy tab" >"$T/tab_name"; agy_transcript 10
agy_hook --agy >/dev/null
check "agy: leaves a tab you named alone" '! [ -s "$T/do.log" ]'

# Forked tab is auto-overwritable in Antigravity too.
rm -rf "$T/home/.local"; echo "Old agy topic (fork)" >"$T/tab_name"; agy_transcript 1
agy_hook --agy >/dev/null
check "agy: renames a forked tab ending with (fork)" agy_renamed

# New Antigravity session in a tab previously named by tab-namer still renames.
echo "Previous session name" >"$T/tab_name"
jq -n '{name:"Previous session name"}' >"$T/home/.local/state/herdr-tab-namer/tab-tb1.json"
agy_transcript 1
: >"$T/do.log"
jq -nc --arg p "$T/agy.jsonl" '{conversationId:"c2", transcriptPath:$p, hookEventName:"Stop"}' |
  env PATH="$T/bin:$PATH" HOME="$T/home" XDG_STATE_HOME= XDG_CONFIG_HOME= \
    HC_TERMINAL_ID=t1 TAB_NAMER_FOREGROUND=1 bash "$HOOK" --agy >/dev/null
check "agy: new session in tab previously named by tab-namer still renames" agy_renamed

# PreInvocation names immediately on prompt 1 (invocationNum 0) and skips invocationNum > 0.
rm -rf "$T/home/.local"; echo 1 >"$T/tab_name"; : >"$T/do.log"
out=$(jq -nc --arg p "$T/missing-agy.jsonl" '{conversationId:"c3", transcriptPath:$p, hookEventName:"PreInvocation", invocationNum:1, lastUserInput:"Tool follow-up"}' |
  env PATH="$T/bin:$PATH" HOME="$T/home" XDG_STATE_HOME= XDG_CONFIG_HOME= \
    HC_TERMINAL_ID=t1 TAB_NAMER_FOREGROUND=1 bash "$HOOK" --agy)
check "agy: PreInvocation skips invocationNum > 0 and prints {}" '! [ -s "$T/do.log" ] && [ "$out" = "{}" ]'

out=$(jq -nc --arg p "$T/missing-agy.jsonl" '{conversationId:"c3", transcriptPath:$p, hookEventName:"PreInvocation", invocationNum:0, lastUserInput:"Investigate hook latency"}' |
  env PATH="$T/bin:$PATH" HOME="$T/home" XDG_STATE_HOME= XDG_CONFIG_HOME= \
    HC_TERMINAL_ID=t1 TAB_NAMER_FOREGROUND=1 bash "$HOOK" --agy)
check "agy: PreInvocation (invocationNum 0) names immediately on prompt 1" \
  'agy_renamed && [ "$out" = "{}" ] && grep -q "Investigate hook latency" "$T/agy-prompt.txt"'

# Subsequent Stop on prompt 1 does not duplicate the rename, and PreInvocation skips when last_count > 0.
echo "Update tab title" >"$T/tab_name"; agy_transcript 1; : >"$T/do.log"
jq -nc --arg p "$T/agy.jsonl" '{conversationId:"c3", transcriptPath:$p, hookEventName:"Stop"}' |
  env PATH="$T/bin:$PATH" HOME="$T/home" XDG_STATE_HOME= XDG_CONFIG_HOME= \
    HC_TERMINAL_ID=t1 TAB_NAMER_FOREGROUND=1 bash "$HOOK" --agy >/dev/null
check "agy: Stop on prompt 1 skips after PreInvocation already named it" '! [ -s "$T/do.log" ]'

: >"$T/do.log"
out=$(jq -nc --arg p "$T/agy.jsonl" '{conversationId:"c3", transcriptPath:$p, hookEventName:"PreInvocation", invocationNum:0, lastUserInput:"Follow-up"}' |
  env PATH="$T/bin:$PATH" HOME="$T/home" XDG_STATE_HOME= XDG_CONFIG_HOME= \
    HC_TERMINAL_ID=t1 TAB_NAMER_FOREGROUND=1 bash "$HOOK" --agy)
check "agy: PreInvocation skips when last_count > 0 and prints {}" '! [ -s "$T/do.log" ] && [ "$out" = "{}" ]'

# Non-zero agy exit does not rename tab to error output, and retries on prompt 2.
rm -rf "$T/home/.local"; echo 1 >"$T/tab_name"; agy_transcript 1
FAKE_FAIL=1 agy_hook --agy >/dev/null
check "agy: non-zero CLI exit does not rename tab" '! [ -s "$T/do.log" ]'
agy_transcript 2; agy_hook --agy >/dev/null
check "agy: retries automatically on prompt 2 after failed prompt 1" agy_renamed

rm -rf "$T/home/.local"; echo 3 >"$T/tab_name"; agy_transcript 1
out=$(TERM_ID= agy_hook --agy)
check "agy: does nothing outside Herdr and still prints {}" '! [ -s "$T/do.log" ] && [ "$out" = "{}" ]'

rm -rf "$T/home/.local"; echo 4 >"$T/tab_name"; agy_transcript 1
out=$(agy_hook)
check "agy: auto-detects Antigravity payload without --agy flag" 'agy_renamed && [ "$out" = "{}" ]'

# Codex rollout files contain both event messages and raw response items.
cat >"$T/bin/codex" <<'EOF'
#!/bin/bash
[ -z "$HC_TERMINAL_ID" ] && [ "$HERDR_TAB_NAMER" = 1 ] || exit 1
echo "$*" >>"$HOME/calls"
cat >"$HOME/excerpt"
[ -z "${MOVE:-}" ] || echo manual >"$HOME/../tab_name"
echo '"Fix login redirect."'
EOF
chmod +x "$T/bin/codex"
codex_hook() {
  : >"$T/do.log"
  jq -nc --arg p "$T/rollout" --arg e "${1:-Stop}" \
    '{session_id:"cx",transcript_path:$p,hook_event_name:$e,prompt:"Start task"}' |
    env PATH="$T/bin:$PATH" HOME="$T/home" XDG_STATE_HOME= XDG_CONFIG_HOME= \
      HC_TERMINAL_ID=t1 TAB_NAMER_FOREGROUND=1 bash "$HOOK" --codex
}
echo 1 >"$T/tab_name"
codex_hook UserPromptSubmit
check "codex: submit before rollout" 'renamed && grep -q "Start task" "$T/home/excerpt"'
for i in 1 2 3 4 5 6 7; do
  jq -nc --arg i "$i" '
    {type:"response_item",payload:{type:"message",role:"user",content:"private"}},
    {type:"event_msg",payload:{type:"user_message",message:("Task "+$i+("x"*500))}},
    {type:"event_msg",payload:{type:"agent_message",message:("earlier"+("y"*500)+$i)}}' >>"$T/rollout"
  codex_hook
done
check "codex: three calls through seven prompts" '[ "$(grep -c "exec --ephemeral --sandbox read-only.*gpt-5.4-mini" "$T/home/calls")" = 3 ]'
check "codex: bounded excerpts, no raw items" 'grep -q "Task 7" "$T/home/excerpt" && ! grep -Eq "private|earlier|Task 6" "$T/home/excerpt" && [ "$(wc -c <"$T/home/excerpt")" -le 765 ]'
rm -f "$T/home/.local/state/herdr-tab-namer/codex-cx.json"
MOVE=1 codex_hook
check "codex: respects rename during inference" '! [ -s "$T/do.log" ]'
echo 1 >"$T/tab_name"
HERDR_TAB_NAMER_MODE=local codex_hook
check "local: no extra CLI call" 'grep -q "Task 7" "$T/do.log" && [ "$(wc -l <"$T/home/calls")" -eq 4 ]'

# --- cellar install / remove ---------------------------------------------------
export CODEX_HOME="$T/codex" CLAUDE_CONFIG_DIR="$T/claude" AGY_CONFIG_DIR="$T/agy" HERDR_APP_HOME="$T/herdr"
mkdir -p "$CLAUDE_CONFIG_DIR" "$AGY_CONFIG_DIR"
S="$CLAUDE_CONFIG_DIR/settings.json"
A="$AGY_CONFIG_DIR/hooks.json"
cat >"$S" <<'EOF'
{"model":"opus","hooks":{"Stop":[{"hooks":[{"type":"command","command":"other-stop.sh"}]}],
 "PreToolUse":[{"matcher":"Bash","hooks":[{"type":"command","command":"guard.sh"}]}]}}
EOF
cat >"$A" <<'EOF'
{"lint-checker":{"PostToolUse":[{"matcher":"run_command","hooks":[{"type":"command","command":"./lint.sh"}]}]}}
EOF
cellar() { "$ROOT/cellar" "$@" >/dev/null; }

cellar install tab-namer
check "install adds the Stop hook with the package path" \
  "jq -e --arg c '\"$PKG/hooks/tab-namer.sh\"' 'any(.hooks.Stop[].hooks[]; .command == \$c)' '$S' >/dev/null"
check "install adds the UserPromptSubmit hook with the package path" \
  "jq -e --arg c '\"$PKG/hooks/tab-namer.sh\"' 'any(.hooks.UserPromptSubmit[].hooks[]; .command == \$c)' '$S' >/dev/null"
check "install keeps your other settings and hooks" \
  "jq -e '.model == \"opus\" and .hooks.PreToolUse[0].hooks[0].command == \"guard.sh\" and .hooks.Stop[0].hooks[0].command == \"other-stop.sh\"' '$S' >/dev/null"
check "install adds the Antigravity Stop and PreInvocation hooks with the package path" \
  "jq -e --arg c '\"$PKG/hooks/tab-namer.sh\" --agy' '.\"tab-namer\".Stop[0].command == \$c and .\"tab-namer\".PreInvocation[0].command == \$c' '$A' >/dev/null"
check "install keeps your other Antigravity hooks" \
  "jq -e '.\"lint-checker\".PostToolUse[0].hooks[0].command == \"./lint.sh\"' '$A' >/dev/null"
check "list shows it as hooked" '"$ROOT/cellar" | grep -Eq "^tab-namer +hooked"'

cellar install tab-namer
check "Codex hooks are idempotent" "jq -e '.hooks | (.Stop|length)==1 and (.UserPromptSubmit[0].hooks[0].command|endswith(\"--codex\"))' '$CODEX_HOME/hooks.json' >/dev/null"
check "installing twice adds it once" "[ \$(jq '[.hooks.Stop[].hooks[] | select(.command | contains(\"tab-namer\"))] | length' '$S') = 1 ]"
check "installing twice keeps one Antigravity hook" "[ \$(jq '.\"tab-namer\".Stop | length' '$A') = 1 ]"

cellar remove tab-namer
check "Codex hooks removed" "jq -e '. == {}' '$CODEX_HOME/hooks.json' >/dev/null"
check "remove takes the hook out and leaves the rest" \
  "jq -e '.hooks.Stop == [{hooks:[{type:\"command\",command:\"other-stop.sh\"}]}] and .model == \"opus\"' '$S' >/dev/null"
check "remove takes the Antigravity hook out and leaves the rest" \
  "jq -e '(has(\"tab-namer\") | not) and has(\"lint-checker\")' '$A' >/dev/null"

echo '{"model":"opus"}' >"$S"
rm -f "$A"
cellar install tab-namer
check "install creates Antigravity hooks.json if missing" "jq -e '.\"tab-namer\".Stop | length == 1' '$A' >/dev/null"
cellar remove tab-namer
check "remove drops an empty hooks key it created" "jq -e '. == {model:\"opus\"}' '$S' >/dev/null"
check "remove leaves empty object in Antigravity hooks.json" "jq -e '. == {}' '$A' >/dev/null"

rm "$S"; cellar install tab-namer
check "install creates settings.json if missing" "jq -e '.hooks.Stop | length == 1' '$S' >/dev/null"

echo 'not json' >"$S"
check "install refuses broken settings and leaves them alone" \
  "! '$ROOT/cellar' install tab-namer 2>/dev/null && [ \"\$(cat '$S')\" = 'not json' ]"

echo '{}' >"$S"; echo 'not json' >"$A"
check "install refuses broken Antigravity hooks.json and leaves it alone" \
  "! '$ROOT/cellar' install tab-namer 2>/dev/null && [ \"\$(cat '$A')\" = 'not json' ]"

echo
if [ "$fails" = 0 ]; then echo "all passed"; else echo "$fails failed"; exit 1; fi
