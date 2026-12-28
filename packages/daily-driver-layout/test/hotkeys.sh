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
./herdr-modkit install agent-usage-gui >/dev/null
cmp "$keys" "$tmp/original"
./herdr-modkit install --no-hotkeys daily-driver-layout >/dev/null
cmp "$keys" "$tmp/original"
[ ! -e "$state/daily-driver-layout.keys.json" ]
[ -f "$HERDR_APP_HOME/layouts/daily-driver-layout.json" ]
./herdr-modkit install daily-driver-layout >/dev/null
[ -f "$state/daily-driver-layout.keys.json" ]
section=layout:daily-driver-layout
legacy=packages/daily-driver-layout/legacy-global-keys.json
# Shortcuts belong to the layout. Every other section is untouched.
jq -e --arg s "$section" --slurpfile orig "$tmp/original" --slurpfile pkg packages/daily-driver-layout/keys.json '
  .[$s] == $pkg[0][$s]
  and del(.[$s]) == $orig[0]' "$keys" >/dev/null
# A default reinstall reapplies defaults but keeps the first backup.
cp "$state/daily-driver-layout.keys.json" "$tmp/backup"
jq --arg s "$section" '.[$s]["cmd-n"]="custom"' "$keys" > "$tmp/edit"
cp "$tmp/edit" "$keys"
./herdr-modkit install daily-driver-layout >/dev/null
jq -e --arg s "$section" '.[$s]["cmd-n"] == "mod.open:daily-driver-new-space"' "$keys" >/dev/null
cmp "$state/daily-driver-layout.keys.json" "$tmp/backup"

# Opting out leaves the custom binding in place through removal.
cp "$tmp/edit" "$keys"
./herdr-modkit install daily-driver-layout --no-hotkeys >/dev/null
cmp "$keys" "$tmp/edit"
./herdr-modkit remove daily-driver-layout >/dev/null
jq -e --arg s "$section" --slurpfile orig "$tmp/original" '. == ($orig[0] | .[$s]={"cmd-n":"custom"})' "$keys" >/dev/null
[ -f "$HERDR_APP_HOME/mods/agent-usage-gui/mod.json" ]
[ ! -e "$HERDR_APP_HOME/layouts/daily-driver-layout.json" ]

# Updating linked mods leaves the previous layout binding and original backup in place.
for action in remove reinstall custom; do
  mkdir -p "$state"
  echo '{"layout:daily-driver-layout":{"cmd-w":"pane.zoom"}}' > "$state/daily-driver-layout.keys.json"
  echo '{"layout:daily-driver-layout":{"cmd-w":"daily-driver-pane.close-tab"}}' > "$keys"
  expected=pane.zoom
  if [ "$action" = reinstall ]; then
    ./herdr-modkit install daily-driver-layout >/dev/null
    jq -e --arg s "$section" '.[$s]["cmd-w"] == "daily-driver-pane.close-pane"' "$keys" >/dev/null
  elif [ "$action" = custom ]; then
    expected=pane.split:right
    echo '{"layout:daily-driver-layout":{"cmd-w":"pane.split:right"}}' > "$keys"
  fi
  ./herdr-modkit remove daily-driver-hotkeys >/dev/null
  jq -e --arg s "$section" --arg value "$expected" '. == {($s):{"cmd-w":$value}}' "$keys" >/dev/null
done

# Both moving to the new package and opting out restore pre-split bindings.
for action in upgrade remove; do
  mkdir -p "$state" "$HERDR_APP_HOME/.cellar"
  echo '{"global":{"cmd-n":"space.new","cmd-t":null}}' > "$state/daily-driver.keys.json"
  echo '{"global":{"cmd-shift-u":"previous"}}' > "$HERDR_APP_HOME/.cellar/agent-usage-gui.keys.json"
  jq '.terminal={"cmd-c":"copy"}' "$legacy" > "$keys"
  if [ "$action" = upgrade ]; then ./herdr-modkit install daily-driver-layout >/dev/null; fi
  ./herdr-modkit remove daily-driver-hotkeys >/dev/null
  jq -e --slurpfile orig "$tmp/original" '. == $orig[0]' "$keys" >/dev/null
done
# Upgrade from the standalone package and from a partial layout backup.
for previous in daily-driver-hotkeys daily-driver-layout; do
  jq '.global["cmd-t"]=null | del(.terminal)' "$tmp/original" > "$state/$previous.keys.json"
  jq '.terminal={"cmd-c":"copy"}' "$legacy" > "$keys"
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
# Moving global shortcuts to the layout restores the originals and keeps edits.
for action in upgrade remove; do
  jq '.global["cmd-t"]=null | del(.terminal)' "$tmp/original" > "$state/daily-driver-layout.keys.json"
  jq '.terminal={"cmd-c":"copy"} | .global["cmd-t"]="custom"' "$legacy" > "$keys"
  if [ "$action" = upgrade ]; then
    ./herdr-modkit install daily-driver-layout >/dev/null
    jq -e --arg s "$section" --slurpfile orig "$tmp/original" --slurpfile new packages/daily-driver-layout/keys.json '
      . == (($orig[0] | .global["cmd-t"]="custom") + $new[0])' "$keys" >/dev/null
    jq -e 'has("global") | not' "$state/daily-driver-layout.keys.json" >/dev/null
  fi
  ./herdr-modkit remove daily-driver-layout >/dev/null
  jq -e --slurpfile orig "$tmp/original" '. == ($orig[0] | .global["cmd-t"]="custom")' "$keys" >/dev/null
  [ ! -e "$state/daily-driver-layout.keys.json" ]
done
cp "$tmp/original" "$keys"
./herdr-modkit install --copy daily-driver-layout --no-hotkeys >/dev/null
cmp "$keys" "$tmp/original"
./herdr-modkit remove daily-driver-layout >/dev/null
cmp "$keys" "$tmp/original"
echo 'Daily Driver Layout hotkey tests passed'
