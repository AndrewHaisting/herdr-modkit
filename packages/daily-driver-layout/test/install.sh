#!/bin/sh
set -eu
cd "$(dirname "$0")/../../.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export HERDR_APP_HOME="$tmp/app home" AGY_CONFIG_DIR="$tmp/agy" CLAUDE_CONFIG_DIR="$tmp/claude" CODEX_HOME="$tmp/codex"
app=$HERDR_APP_HOME
layout="$app/layouts/daily-driver-layout.json"
mkdir -p "$app/layouts" "$AGY_CONFIG_DIR" "$tmp/bin"
printf '#!/bin/sh\nexit 0\n' > "$tmp/bin/herdr-app"
chmod +x "$tmp/bin/herdr-app"
export PATH="$tmp/bin:$PATH"
echo '{"global":{"cmd-t":"tab.new"}}' > "$app/keys.json"
echo '{"other":{}}' > "$AGY_CONFIG_DIR/hooks.json"

echo custom > "$layout"
if ./herdr-modkit install daily-driver-layout 2>/dev/null; then exit 1; fi
[ "$(cat "$layout")" = custom ] && [ ! -e "$app/mods" ] || exit 1
mv "$layout" "$tmp/custom.json"
ln -s "$tmp/custom.json" "$layout"
if ./herdr-modkit install daily-driver-layout 2>/dev/null; then exit 1; fi
[ "$(readlink "$layout")" = "$tmp/custom.json" ]
[ ! -e "$app/mods" ]
rm "$layout"
echo '{"daily-driver-worktree-cwd":{"custom":true}}' > "$AGY_CONFIG_DIR/hooks.json"
if ./herdr-modkit install daily-driver-layout 2>/dev/null; then exit 1; fi
jq -e '."daily-driver-worktree-cwd".custom' "$AGY_CONFIG_DIR/hooks.json" >/dev/null
[ ! -e "$app/mods" ]
echo '{"other":{}}' > "$AGY_CONFIG_DIR/hooks.json"
# Recreate the former package in a temporary checkout and simulate a pull.
old="$tmp/repo/packages/daily-driver"
mkdir -p "$old/layouts"
cp herdr-modkit "$tmp/repo/"
cp -R packages/daily-driver-layout/mods "$old/"
cp packages/daily-driver-layout/agy-hooks.json "$old/"
jq 'del(.global["cmd-shift-u"])' packages/daily-driver-layout/legacy-global-keys.json > "$old/keys.json"
cp packages/daily-driver-layout/layouts/daily-driver-layout.json "$old/layouts/daily-driver.json"
ln -s "$PWD/packages/daily-driver-layout" "${old}-layout"
for mode in linked copied; do
  if [ "$mode" = linked ]; then
    "$tmp/repo/herdr-modkit" install daily-driver >/dev/null
  else
    "$tmp/repo/herdr-modkit" install --copy daily-driver >/dev/null
  fi
  mv "$old" "$tmp/previous"
  "$tmp/repo/herdr-modkit" remove daily-driver >/dev/null
  [ ! -L "$app/layouts/daily-driver.json" ]
  [ ! -e "$app/layouts/daily-driver.json" ]
  [ ! -L "$app/mods/daily-driver-sidebar" ]
  [ ! -e "$app/mods/daily-driver-sidebar" ]
  jq -e '.global == {"cmd-t":"tab.new"}' "$app/keys.json" >/dev/null
  jq -e '. == {"other":{}}' "$AGY_CONFIG_DIR/hooks.json" >/dev/null
  mv "$tmp/previous" "$old"
done

./herdr-modkit install daily-driver-layout >/dev/null
./herdr-modkit install daily-driver-layout >/dev/null
./herdr-modkit list | grep -E '^daily-driver-layout +linked '
[ -L "$layout" ]
jq -e '.title == "Daily Driver Layout"' "$layout" >/dev/null
jq -e '
  .children[] | select(.id == "sidebar") | .children[-1] |
  .id == "sidebar-footer" and .size.px == 32 and
  .content.mod == "sheet-side" and .content.props.part == "foot"
' "$layout" >/dev/null
for mod in $(jq -r '.. | objects | .mod // empty' "$layout"); do
  case "$mod" in pane|sheet-side|workspace-status) continue ;; esac
  [ -f "$app/mods/$mod/main.js" ]
done
for mod in daily-driver-new-space daily-driver-root-shell daily-driver-row-menu; do
  [ -L "$app/mods/$mod" ]
done
[ ! -e "$app/mods/quota-lab" ]
jq -e --slurpfile expected packages/daily-driver-layout/keys.json '. == ({"global":{"cmd-t":"tab.new"}} + $expected[0])' "$app/keys.json" >/dev/null
hook=$(jq -r '."daily-driver-worktree-cwd".SessionStart[0].command' "$AGY_CONFIG_DIR/hooks.json")
[ "$hook" = "\"$PWD/packages/daily-driver-layout/mods/daily-driver-sidebar/herdr-worktree-cwd.sh\"" ]
[ -x "$app/mods/daily-driver-sidebar/herdr-worktree-cwd.sh" ]
./herdr-modkit remove daily-driver-layout >/dev/null
[ ! -L "$layout" ]
[ -L "$app/mods/agent-usage-gui" ]
jq -e '. == {"global":{"cmd-t":"tab.new"}}' "$app/keys.json" >/dev/null
jq -e '. == {"other":{}}' "$AGY_CONFIG_DIR/hooks.json" >/dev/null
./herdr-modkit remove agent-usage-gui >/dev/null
# Upgrading an install backs up newly added keys too, so removal unbinds them.
./herdr-modkit install daily-driver-layout >/dev/null
backup="$app/.herdr-modkit/daily-driver-layout.keys.json"
for f in "$backup" "$app/keys.json"; do
  jq 'del(.["layout:daily-driver-layout"]["alt-up"])' "$f" > "$tmp/older" && cp "$tmp/older" "$f"
done
./herdr-modkit install daily-driver-layout >/dev/null
./herdr-modkit remove daily-driver-layout >/dev/null
jq -e '. == {"global":{"cmd-t":"tab.new"}}' "$app/keys.json" >/dev/null
./herdr-modkit remove agent-usage-gui >/dev/null
./herdr-modkit install --copy daily-driver-layout >/dev/null
jq -e '.global["cmd-t"] == "tab.new" and .["layout:daily-driver-layout"]["cmd-t"] == "mod.open:daily-driver-root-shell"' "$app/keys.json" >/dev/null
[ -f "$layout" ]
[ ! -L "$layout" ]
[ ! -L "$app/mods/daily-driver-sidebar" ]
./herdr-modkit remove daily-driver-layout >/dev/null
[ ! -e "$layout" ]
[ ! -e "$app/mods/daily-driver-sidebar" ]
./herdr-modkit install daily-driver-layout >/dev/null
[ ! -L "$app/mods/agent-usage-gui" ]
tabs="$app/mods/daily-driver-tabs"
marker="$app/.herdr-modkit/daily-driver-layout/daily-driver-tabs"
ln -s "$PWD/packages/daily-driver-layout/mods/daily-driver-tabs" "$tabs"
./herdr-modkit install daily-driver-layout --no-hotkeys >/dev/null
[ ! -L "$tabs" ]
[ -L "$app/mods/daily-driver-pane" ]
mkdir -p "$tabs" "$(dirname "$marker")"
touch "$marker"
./herdr-modkit remove daily-driver-layout >/dev/null
[ ! -e "$tabs" ] && [ ! -e "$marker" ] || exit 1
ln -s "$tmp/foreign" "$tabs"
./herdr-modkit install daily-driver-layout >/dev/null
./herdr-modkit remove daily-driver-layout >/dev/null
[ "$(readlink "$tabs")" = "$tmp/foreign" ]
echo 'Daily Driver Layout install tests passed'
