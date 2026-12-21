#!/bin/sh
set -eu
cd "$(dirname "$0")/../../.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export HERDR_APP_HOME="$tmp/app home" AGY_CONFIG_DIR="$tmp/agy" CLAUDE_CONFIG_DIR="$tmp/claude" CODEX_HOME="$tmp/codex"
app=$HERDR_APP_HOME
layout="$app/layouts/daily-driver.json"
mkdir -p "$app/layouts" "$AGY_CONFIG_DIR" "$tmp/bin"
printf '#!/bin/sh\nexit 0\n' > "$tmp/bin/herdr-app"
chmod +x "$tmp/bin/herdr-app"
export PATH="$tmp/bin:$PATH"
echo '{"global":{"cmd-t":"tab.new"}}' > "$app/keys.json"
echo '{"other":{}}' > "$AGY_CONFIG_DIR/hooks.json"

echo custom > "$layout"
if ./herdr-modkit install daily-driver 2>/dev/null; then exit 1; fi
[ "$(cat "$layout")" = custom ] && [ ! -e "$app/mods" ] || exit 1
mv "$layout" "$tmp/custom.json"
ln -s "$tmp/custom.json" "$layout"
if ./herdr-modkit install daily-driver 2>/dev/null; then exit 1; fi
[ "$(readlink "$layout")" = "$tmp/custom.json" ]
[ ! -e "$app/mods" ]
rm "$layout"
echo '{"daily-driver-worktree-cwd":{"custom":true}}' > "$AGY_CONFIG_DIR/hooks.json"
if ./herdr-modkit install daily-driver 2>/dev/null; then exit 1; fi
jq -e '."daily-driver-worktree-cwd".custom' "$AGY_CONFIG_DIR/hooks.json" >/dev/null
[ ! -e "$app/mods" ]
echo '{"other":{}}' > "$AGY_CONFIG_DIR/hooks.json"
./herdr-modkit install daily-driver >/dev/null
./herdr-modkit install daily-driver >/dev/null
./herdr-modkit list | grep -E '^daily-driver +linked '
[ -L "$layout" ]
jq -e '.title == "Daily Driver"' "$layout" >/dev/null
for mod in $(jq -r '.. | objects | .mod // empty' "$layout"); do
  case "$mod" in pane|workspace-status) continue ;; esac
  [ -f "$app/mods/$mod/main.js" ]
done
for mod in daily-driver-new-space daily-driver-root-shell; do
  [ -L "$app/mods/$mod" ]
done
[ ! -e "$app/mods/quota-lab" ]
jq -e '.global["cmd-t"] == "mod.open:daily-driver-root-shell" and .global["cmd-n"] == "mod.open:daily-driver-new-space"' "$app/keys.json" >/dev/null
hook=$(jq -r '."daily-driver-worktree-cwd".SessionStart[0].command' "$AGY_CONFIG_DIR/hooks.json")
[ "$hook" = "\"$PWD/packages/daily-driver/mods/daily-driver-sidebar/herdr-worktree-cwd.sh\"" ]
[ -x "$app/mods/daily-driver-sidebar/herdr-worktree-cwd.sh" ]
./herdr-modkit remove daily-driver >/dev/null
[ ! -L "$layout" ]
[ -L "$app/mods/agent-usage-gui" ]
jq -e '.global["cmd-t"] == "tab.new" and (.global | has("cmd-n") | not)' "$app/keys.json" >/dev/null
jq -e '. == {"other":{}}' "$AGY_CONFIG_DIR/hooks.json" >/dev/null
./herdr-modkit remove agent-usage-gui >/dev/null
./herdr-modkit install --copy daily-driver >/dev/null
[ -f "$layout" ]
[ ! -L "$layout" ]
[ ! -L "$app/mods/daily-driver-sidebar" ]
./herdr-modkit remove daily-driver >/dev/null
[ ! -e "$layout" ]
[ ! -e "$app/mods/daily-driver-sidebar" ]
./herdr-modkit install daily-driver >/dev/null
[ ! -L "$app/mods/agent-usage-gui" ]
echo 'Daily Driver install tests passed'
