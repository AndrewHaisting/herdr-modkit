#!/bin/bash
# Tests for hooks/tab-namer.sh and for `./cellar install/remove tab-namer`.
# Uses fake herdr-app and claude commands and a temp HOME, so it never touches
# your real tabs or settings.  Run: bash packages/tab-namer/test/tab-namer.test.sh
set -u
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
cat >"$T/prompt.txt"; echo '"Fix login redirect."'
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

echo "Fix login redirect" >"$T/tab_name"; transcript 3; hook
check "skips prompt 3" '! [ -s "$T/do.log" ]'

echo "Old hook name" >"$T/tab_name"
jq -n '{count:3, name:"Old hook name"}' >"$T/home/.local/state/herdr-tab-namer/s1.json"
transcript 4; hook
check "renames a tab it named itself, at prompt 4" renamed

echo "my name" >"$T/tab_name"; transcript 8; hook
check "leaves a tab you named alone" '! [ -s "$T/do.log" ]'
check "logs the skip" 'grep -q "by someone else" "$T/home/.local/state/herdr-tab-namer/log"'

rm -rf "$T/home/.local"; echo 2 >"$T/tab_name"; transcript 1
TERM_ID= hook
check "does nothing outside Herdr" '! [ -s "$T/do.log" ]'

mkdir -p "$T/home/.config/herdr-tab-namer"; echo "MY RULES" >"$T/home/.config/herdr-tab-namer/rules.txt"
hook
check "uses rules.txt when present" 'grep -q "MY RULES" "$T/prompt.txt" && ! grep -q "Name this coding session" "$T/prompt.txt"'

# --- cellar install / remove ---------------------------------------------------
export CLAUDE_CONFIG_DIR="$T/claude" HERDR_APP_HOME="$T/herdr"
mkdir -p "$CLAUDE_CONFIG_DIR"
S="$CLAUDE_CONFIG_DIR/settings.json"
cat >"$S" <<'EOF'
{"model":"opus","hooks":{"Stop":[{"hooks":[{"type":"command","command":"other-stop.sh"}]}],
 "PreToolUse":[{"matcher":"Bash","hooks":[{"type":"command","command":"guard.sh"}]}]}}
EOF
cellar() { "$ROOT/cellar" "$@" >/dev/null; }

cellar install tab-namer
check "install adds the Stop hook with the package path" \
  "jq -e --arg c '\"$PKG/hooks/tab-namer.sh\"' 'any(.hooks.Stop[].hooks[]; .command == \$c)' '$S' >/dev/null"
check "install keeps your other settings and hooks" \
  "jq -e '.model == \"opus\" and .hooks.PreToolUse[0].hooks[0].command == \"guard.sh\" and .hooks.Stop[0].hooks[0].command == \"other-stop.sh\"' '$S' >/dev/null"
check "list shows it as hooked" '"$ROOT/cellar" | grep -Eq "^tab-namer +hooked"'

cellar install tab-namer
check "installing twice adds it once" "[ \$(jq '[.hooks.Stop[].hooks[] | select(.command | contains(\"tab-namer\"))] | length' '$S') = 1 ]"

cellar remove tab-namer
check "remove takes the hook out and leaves the rest" \
  "jq -e '.hooks.Stop == [{hooks:[{type:\"command\",command:\"other-stop.sh\"}]}] and .model == \"opus\"' '$S' >/dev/null"

echo '{"model":"opus"}' >"$S"
cellar install tab-namer; cellar remove tab-namer
check "remove drops an empty hooks key it created" "jq -e '. == {model:\"opus\"}' '$S' >/dev/null"

rm "$S"; cellar install tab-namer
check "install creates settings.json if missing" "jq -e '.hooks.Stop | length == 1' '$S' >/dev/null"

echo 'not json' >"$S"
check "install refuses broken settings and leaves them alone" \
  "! '$ROOT/cellar' install tab-namer 2>/dev/null && [ \"\$(cat '$S')\" = 'not json' ]"

echo
if [ "$fails" = 0 ]; then echo "all passed"; else echo "$fails failed"; exit 1; fi
