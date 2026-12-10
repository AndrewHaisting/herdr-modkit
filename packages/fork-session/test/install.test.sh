#!/bin/sh
# ./cellar install/remove fork-session against a scratch HERDR_APP_HOME:
# the mod gets linked, Cmd+Shift+T gets bound, and remove puts the old binding back.
set -e
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
APP=$(mktemp -d)
trap 'rm -rf "$APP"' EXIT
export HERDR_APP_HOME="$APP"
PATH="$(mktemp -d):$PATH"   # a stand-in herdr-app, so check never talks to your real window
ln -s /usr/bin/true "${PATH%%:*}/herdr-app"

fail() { echo "FAIL: $*" >&2; exit 1; }
key() { jq -c ".global[\"cmd-shift-t\"]" "$APP/keys.json"; }

cat > "$APP/keys.json" <<'JSON'
{ "global": { "cmd-t": { "command": "tab.new", "args": { "argv": ["claude"] } }, "cmd-shift-t": "tab.new" },
  "terminal": { "cmd-c": "terminal.copy" } }
JSON

"$ROOT/cellar" install fork-session >/dev/null
[ -L "$APP/mods/fork-session" ] || fail "mod not linked"
[ "$(key)" = '"mod.open:fork-session"' ] || fail "not bound: $(key)"
[ "$(jq -c '.global["cmd-t"].args.argv' "$APP/keys.json")" = '["claude"]' ] || fail "other keys changed"
[ "$(jq -r '.terminal["cmd-c"]' "$APP/keys.json")" = terminal.copy ] || fail "other sections changed"

# A reinstall must not save our own binding as the "old" one.
"$ROOT/cellar" install fork-session >/dev/null
"$ROOT/cellar" remove fork-session >/dev/null
[ ! -e "$APP/mods/fork-session" ] || fail "mod not removed"
[ "$(key)" = '"tab.new"' ] || fail "old binding not restored: $(key)"
[ ! -e "$APP/.cellar/fork-session.keys.json" ] || fail "saved bindings left behind"

# A key that was unbound before goes back to unbound.
jq 'del(.global["cmd-shift-t"])' "$APP/keys.json" > "$APP/k" && mv "$APP/k" "$APP/keys.json"
"$ROOT/cellar" install fork-session >/dev/null
"$ROOT/cellar" remove fork-session >/dev/null
[ "$(key)" = null ] || fail "should be unbound: $(key)"

# If you rebind the key yourself, remove leaves it alone.
"$ROOT/cellar" install fork-session >/dev/null
jq '.global["cmd-shift-t"] = "pane.zoom"' "$APP/keys.json" > "$APP/k" && mv "$APP/k" "$APP/keys.json"
"$ROOT/cellar" remove fork-session >/dev/null
[ "$(key)" = '"pane.zoom"' ] || fail "your own binding was changed: $(key)"

# keys.json kept as a symlink (dotfiles) stays one.
mv "$APP/keys.json" "$APP/real-keys.json" && ln -s "$APP/real-keys.json" "$APP/keys.json"
"$ROOT/cellar" install fork-session >/dev/null
[ -L "$APP/keys.json" ] || fail "keys.json symlink replaced"
[ "$(key)" = '"mod.open:fork-session"' ] || fail "not bound through symlink"

echo "ok - fork-session install/remove"
