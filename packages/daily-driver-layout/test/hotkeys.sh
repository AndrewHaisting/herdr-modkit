#!/bin/sh
set -eu
cd "$(dirname "$0")/../../.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export HERDR_APP_HOME="$tmp/app" AGY_CONFIG_DIR="$tmp/agy" CLAUDE_CONFIG_DIR="$tmp/claude" CODEX_HOME="$tmp/codex"
mkdir -p "$HERDR_APP_HOME" "$tmp/bin"
printf '#!/bin/sh\nexit 0\n' > "$tmp/bin/herdr-app"
chmod +x "$tmp/bin/herdr-app"
export PATH="$tmp/bin:$PATH"
keys="$HERDR_APP_HOME/keys.json"
state="$HERDR_APP_HOME/.herdr-modkit"
echo '{"global":{"cmd-n":"space.new","cmd-shift-u":"previous"},"terminal":{"cmd-c":"copy"}}' > "$tmp/original"
cp "$tmp/original" "$keys"

if ./herdr-modkit install daily-driver-hotkeys 2>/dev/null; then exit 1; fi
[ ! -e "$HERDR_APP_HOME/mods" ]
for package in agent-usage-gui quota-lab; do
  ./herdr-modkit install "$package" >/dev/null
  cmp "$keys" "$tmp/original"
done
./herdr-modkit install --no-hotkeys daily-driver-layout >/dev/null
cmp "$keys" "$tmp/original"
[ ! -e "$state/daily-driver-layout.keys.json" ]
[ -f "$HERDR_APP_HOME/layouts/daily-driver-layout.json" ]
./herdr-modkit install daily-driver-layout >/dev/null
[ -f "$state/daily-driver-layout.keys.json" ]
jq -e '.global == {"cmd-t":"mod.open:daily-driver-root-shell","cmd-n":"mod.open:daily-driver-new-space","cmd-shift-u":"mod.open:agent-usage-gui"} and .terminal["cmd-c"] == "copy"' "$keys" >/dev/null
# A default reinstall reapplies defaults but keeps the first backup.
jq '.global["cmd-n"]="custom"' "$keys" > "$tmp/edit"
cp "$tmp/edit" "$keys"
./herdr-modkit install daily-driver-layout >/dev/null
jq -e '.global["cmd-n"] == "mod.open:daily-driver-new-space"' "$keys" >/dev/null
jq -e '.global["cmd-n"] == "space.new"' "$state/daily-driver-layout.keys.json" >/dev/null

# Opting out leaves the custom binding in place through removal.
cp "$tmp/edit" "$keys"
./herdr-modkit install daily-driver-layout --no-hotkeys >/dev/null
cmp "$keys" "$tmp/edit"
./herdr-modkit remove daily-driver-layout >/dev/null
jq -e --slurpfile orig "$tmp/original" '. == ($orig[0] | .global["cmd-n"]="custom")' "$keys" >/dev/null
[ -f "$HERDR_APP_HOME/mods/agent-usage-gui/mod.json" ]
[ ! -e "$HERDR_APP_HOME/layouts/daily-driver-layout.json" ]

# Both moving to the new package and opting out restore pre-split bindings.
for action in upgrade remove; do
  mkdir -p "$state" "$HERDR_APP_HOME/.cellar"
  echo '{"global":{"cmd-n":"space.new","cmd-t":null}}' > "$state/daily-driver.keys.json"
  echo '{"global":{"cmd-shift-u":"previous"}}' > "$HERDR_APP_HOME/.cellar/agent-usage-gui.keys.json"
  jq '.terminal={"cmd-c":"copy"}' packages/daily-driver-layout/keys.json > "$keys"
  if [ "$action" = upgrade ]; then ./herdr-modkit install daily-driver-layout >/dev/null; fi
  ./herdr-modkit remove daily-driver-hotkeys >/dev/null
  jq -e --slurpfile orig "$tmp/original" '. == $orig[0]' "$keys" >/dev/null
done
# Upgrade from the standalone package and from a partial layout backup.
for previous in daily-driver-hotkeys daily-driver-layout; do
  jq '.global["cmd-t"]=null | del(.terminal)' "$tmp/original" > "$state/$previous.keys.json"
  jq '.terminal={"cmd-c":"copy"}' packages/daily-driver-layout/keys.json > "$keys"
  if [ "$previous" = daily-driver-layout ]; then
    echo '{"global":{"cmd-n":"space.new","cmd-t":null}}' > "$state/$previous.keys.json"
    echo '{"global":{"cmd-shift-u":"previous"}}' > "$state/agent-usage-gui.keys.json"
  fi
  ./herdr-modkit install --no-hotkeys daily-driver-layout >/dev/null
  [ -f "$state/$previous.keys.json" ]
  ./herdr-modkit install daily-driver-layout >/dev/null
  ./herdr-modkit remove daily-driver-layout >/dev/null
  jq -e --slurpfile orig "$tmp/original" '. == $orig[0]' "$keys" >/dev/null
done
cp "$tmp/original" "$keys"
./herdr-modkit install --copy daily-driver-layout --no-hotkeys >/dev/null
cmp "$keys" "$tmp/original"
./herdr-modkit remove daily-driver-layout >/dev/null
cmp "$keys" "$tmp/original"
echo 'Daily Driver Layout hotkey tests passed'
