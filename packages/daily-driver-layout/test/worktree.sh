#!/bin/bash
set -eu
cd "$(dirname "$0")/../mods/daily-driver-sidebar"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
tmp=$(cd "$tmp" && pwd -P)
export XDG_STATE_HOME="$tmp" HERDR_WORKTREE_CWD_SYNC=1 HC_TERMINAL_ID=test
export HERDR_APP_HOME="$tmp/app" CLAUDE_CONFIG_DIR="$tmp/claude"
base="$tmp/base"
tree="$tmp/linked tree"
git init -q "$base"
git -C "$base" -c user.name=test -c user.email=test@example.org commit --no-gpg-sign --allow-empty -qm initial
git -C "$base" worktree add --detach -q "$tree" HEAD

jq -cn --arg cwd "$base" '{payload:{cwd:$cwd}}' > "$tmp/log"
activity() {
  jq -cn --argjson item "$1" '{type:"event_msg",payload:{type:"item_completed",item:($item + {status:"completed"})}}' >> "$tmp/log"
}
resolve() {
  python3 -I session-worktree.py 1 "$tmp/log" | cut -d' ' -f2-
}
activity "$(jq -cn --arg cmd "git -C '$tree' status" '{type:"CommandExecution",command:[$cmd]}')"
resolve | jq -e --arg t "$tree" '. == {root:$t,source:"git -C",path:$t}'
activity "$(jq -cn --arg file "$tree/a" '{type:"FileChange",changes:[$file]}')"
activity "$(jq -cn --arg cmd "cd '$base' && git worktree list" '{type:"CommandExecution",command:[$cmd]}')"
resolve | jq -e --arg t "$tree" '. == {root:$t,source:"File edit",path:($t+"/a")}'
activity '{"type":"FileChange","changes":["a"]}'
resolve | jq -e '. == null'

jq -cn --arg cwd "$base" --arg path "$tree/b" '{cwd:$cwd,toolCall:{name:"edit_file",args:{path:$path}}}' | ./herdr-worktree-cwd.sh
test "$(cat "$tmp/herdr-agent-cwd/test")" = "$tree"
jq -e --arg t "$tree" '. == {root:$t,source:"edit_file",path:($t+"/b")}' "$tmp/herdr-agent-cwd-evidence/test"
echo '{"hookEventName":"SessionStart"}' | ./herdr-worktree-cwd.sh
test ! -f "$tmp/herdr-agent-cwd-evidence/test"
