#!/bin/sh
# Tests for ./herdr-modkit (package-layout, herdr-modkit-mods, herdr-modkit-keys, herdr-modkit-hooks)
# using isolated scratch directories so live Herdr/Claude/Codex/Antigravity configs
# are never touched.
set -e

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT

export HERDR_APP_HOME="$T/herdr"
export CLAUDE_CONFIG_DIR="$T/claude"
export AGY_CONFIG_DIR="$T/agy"
export CODEX_HOME="$T/codex"

mkdir -p "$T/bin"
cat >"$T/bin/herdr-app" <<EOF
#!/bin/sh
printf '%s\n' "\$*" >>"$T/herdr-check.log"
if [ -f "$T/herdr-check-rc" ]; then exit "\$(cat "$T/herdr-check-rc")"; fi
exit 0
EOF
chmod +x "$T/bin/herdr-app"
export PATH="$T/bin:$PATH"

fails=0
check() {
  desc=$1; shift
  if eval "$@"; then
    printf '  ok  %s\n' "$desc"
  else
    printf 'FAIL  %s\n' "$desc" >&2
    fails=$((fails + 1))
  fi
}

# --- 1. package-layout & CLI dispatch ---------------------------------------

out_default=$("$ROOT/herdr-modkit")
out_list=$("$ROOT/herdr-modkit" list)
out_ls=$("$ROOT/herdr-modkit" ls)

check "default invocation, list, and ls produce identical output" \
  '[ "$out_default" = "$out_list" ] && [ "$out_list" = "$out_ls" ]'
check "list prints PACKAGE STATUS WHAT header" \
  'printf "%s\n" "$out_list" | head -n 1 | grep -Eq "^PACKAGE +STATUS +WHAT$"'
check "list shows uninstalled packages with - status" \
  'printf "%s\n" "$out_list" | grep -Eq "^agent-usage-gui +- +" \
   && printf "%s\n" "$out_list" | grep -Eq "^daily-driver-layout +- +"'
check "list strips Markdown links from blurbs" \
  '! printf "%s\n" "$out_list" | grep -Eq "\[[^]]+\]\([^)]+\)"'

# Help flags
check "--help exits 0 with usage" '"$ROOT/herdr-modkit" --help | grep -q "./herdr-modkit"'
check "-h exits 0 with usage" '"$ROOT/herdr-modkit" -h | grep -q "./herdr-modkit"'
check "help exits 0 with usage" '"$ROOT/herdr-modkit" help | grep -q "./herdr-modkit"'

# CLI error handling
err_cmd=$("$ROOT/herdr-modkit" bogus 2>&1 >/dev/null || true)
check "unknown command exits non-zero with herdr-modkit: diagnostic" \
  '! "$ROOT/herdr-modkit" bogus >/dev/null 2>&1 && printf "%s" "$err_cmd" | grep -q "^herdr-modkit:"'

err_flag=$("$ROOT/herdr-modkit" install --bogus agent-usage-gui 2>&1 >/dev/null || true)
check "unknown install flag exits non-zero with herdr-modkit: diagnostic" \
  '! "$ROOT/herdr-modkit" install --bogus agent-usage-gui >/dev/null 2>&1 && printf "%s" "$err_flag" | grep -q "^herdr-modkit:"'

err_no_install=$("$ROOT/herdr-modkit" install 2>&1 >/dev/null || true)
check "install with no args exits non-zero with herdr-modkit: diagnostic" \
  '! "$ROOT/herdr-modkit" install >/dev/null 2>&1 && printf "%s" "$err_no_install" | grep -q "^herdr-modkit:"'

err_no_remove=$("$ROOT/herdr-modkit" remove 2>&1 >/dev/null || true)
check "remove with no args exits non-zero with herdr-modkit: diagnostic" \
  '! "$ROOT/herdr-modkit" remove >/dev/null 2>&1 && printf "%s" "$err_no_remove" | grep -q "^herdr-modkit:"'

err_unknown=$("$ROOT/herdr-modkit" install no-such-pkg 2>&1 >/dev/null || true)
check "unknown package exits non-zero with herdr-modkit: diagnostic" \
  '! "$ROOT/herdr-modkit" install no-such-pkg >/dev/null 2>&1 && printf "%s" "$err_unknown" | grep -q "^herdr-modkit:"'

mkdir -p "$HERDR_APP_HOME/mods/no-such-pkg"
check "a leftover mod does not make a removed package available" \
  'listed=$("$ROOT/herdr-modkit" list) && ! printf "%s\n" "$listed" | grep -Eq "^no-such-pkg +" \
   && ! "$ROOT/herdr-modkit" install no-such-pkg >/dev/null 2>&1'
rmdir "$HERDR_APP_HOME/mods/no-such-pkg"

# Root README catalog check
catalog_ok=1
for p in "$ROOT"/packages/*/; do
  p=${p%/}
  if [ -f "$p/keys.json" ] || [ -d "$p/mods" ] || [ -f "$p/claude-hooks.json" ] || [ -f "$p/agy-hooks.json" ]; then
    name=$(basename "$p")
    # The catalog uses nonbreaking hyphens in link labels only.
    label=$(printf '%s' "$name" | sed 's/-/\&#8209;/g')
    if ! grep -Fq "[$label](packages/$name)" "$ROOT/README.md"; then
      echo "  missing README.md catalog row for $name" >&2
      catalog_ok=0
    fi
  fi
done
check "every recognized package has a root README.md catalog row" '[ "$catalog_ok" = 1 ]'

# --- 2. herdr-modkit-mods ---------------------------------------------------------

# Exercise a plain mod without publishing a placeholder in the catalog.
fixture="$T/mod-test"
mkdir -p "$fixture/packages/plain/mods/plain"
cp "$ROOT/herdr-modkit" "$fixture/herdr-modkit"
echo '{}' > "$fixture/packages/plain/mods/plain/mod.json"
printf '# Plain\n\nTest mod.\n' > "$fixture/packages/plain/README.md"
for package in daily-driver-layout agent-usage-gui; do
  ln -s "$ROOT/packages/$package" "$fixture/packages/$package"
done

"$fixture/herdr-modkit" install plain >/dev/null
dest="$HERDR_APP_HOME/mods/plain"
expected="$fixture/packages/plain/mods/plain"

check "default install symlinks mod into HERDR_APP_HOME/mods" \
  '[ -L "$dest" ] && [ "$(readlink "$dest")" = "$expected" ]'
check "list reports linked for symlinked mod" \
  '"$fixture/herdr-modkit" list | grep -Eq "^plain +linked +"'
check "install invokes herdr-app check on destination" \
  'grep -Fq "check $dest" "$T/herdr-check.log"'

# Reinstall replaces existing symlink and tolerates failing herdr-app check
rm -f "$dest"
ln -s "$T/elsewhere" "$dest"
echo 1 >"$T/herdr-check-rc"
"$fixture/herdr-modkit" install plain >/dev/null
rm -f "$T/herdr-check-rc"
check "reinstall replaces existing symlink and ignores non-zero herdr-app check" \
  '[ -L "$dest" ] && [ "$(readlink "$dest")" = "$expected" ]'

# Remove checkout symlink
"$fixture/herdr-modkit" remove plain >/dev/null
check "remove deletes symlink pointing into current checkout" '[ ! -e "$dest" ] && [ ! -L "$dest" ]'

# Copy install (--copy before and after package name)
"$fixture/herdr-modkit" install --copy plain >/dev/null
check "--copy before package name copies mod as real directory" \
  '[ -d "$dest" ] && [ ! -L "$dest" ] && [ -f "$dest/mod.json" ]'
check "list reports installed for copied mod" \
  '"$fixture/herdr-modkit" list | grep -Eq "^plain +installed +"'

# Overwrite protection for non-symlink destination
echo "keep-me" >"$dest/.sentinel"
err_overwrite=$("$fixture/herdr-modkit" install plain 2>&1 >/dev/null || true)
check "install refuses to overwrite non-symlink directory and preserves contents" \
  '! "$fixture/herdr-modkit" install plain >/dev/null 2>&1 \
   && printf "%s" "$err_overwrite" | grep -q "^herdr-modkit:" \
   && [ "$(cat "$dest/.sentinel")" = "keep-me" ]'

# Remove copied directory, then test --copy after package name
"$fixture/herdr-modkit" remove plain >/dev/null
check "remove deletes copied mod directory" '[ ! -e "$dest" ]'

"$fixture/herdr-modkit" install plain --copy >/dev/null
check "--copy after package name copies mod as real directory" \
  '[ -d "$dest" ] && [ ! -L "$dest" ]'
"$fixture/herdr-modkit" remove plain >/dev/null

# Foreign symlink skip on remove
mkdir -p "$T/other-checkout/mod"
ln -s "$T/other-checkout/mod" "$dest"
err_skip=$("$fixture/herdr-modkit" remove plain 2>&1 >/dev/null)
check "remove skips symlink pointing outside checkout with warning" \
  '[ -L "$dest" ] && printf "%s" "$err_skip" | grep -q "skipped"'
rm -f "$dest"

# Multiple packages in one command
"$fixture/herdr-modkit" install plain daily-driver-layout >/dev/null
check "install accepts multiple packages in one command" \
  '[ -L "$dest" ] && "$fixture/herdr-modkit" list | grep -Eq "^daily-driver-layout +linked +"'
"$fixture/herdr-modkit" remove plain daily-driver-layout >/dev/null
check "remove accepts multiple packages in one command" \
  '[ ! -L "$dest" ] && "$fixture/herdr-modkit" list | grep -Eq "^daily-driver-layout +- +"'

# --- 3. herdr-modkit-keys & herdr-modkit-hooks extras -----------------------------------

# Exercise a key-bearing package without relying on the current catalog.
(
cp "$ROOT/herdr-modkit" "$T/herdr-modkit"
ROOT="$T"
APP="$T/key-test"
export HERDR_APP_HOME="$APP"
mkdir -p "$ROOT/packages/sample/mods/sample" "$APP"
echo '{"global":{"cmd-shift-t":"mod.open:sample"}}' >"$ROOT/packages/sample/keys.json"

# Missing Herdr keys.json warns without failing install
err_nokeys=$("$ROOT/herdr-modkit" install sample 2>&1 >/dev/null)
[ -L "$APP/mods/sample" ]
printf "%s" "$err_nokeys" | grep -q "keys.json"
"$ROOT/herdr-modkit" remove sample >/dev/null

fail() { echo "FAIL: $*" >&2; exit 1; }
key() { jq -c ".global[\"cmd-shift-t\"]" "$APP/keys.json"; }

cat > "$APP/keys.json" <<'JSON'
{ "global": { "cmd-t": { "command": "tab.new", "args": { "argv": ["claude"] } }, "cmd-shift-t": "tab.new" },
  "terminal": { "cmd-c": "terminal.copy" } }
JSON

"$ROOT/herdr-modkit" install sample >/dev/null
[ -L "$APP/mods/sample" ] || fail "mod not linked"
[ "$(key)" = '"mod.open:sample"' ] || fail "not bound: $(key)"
[ "$(jq -c '.global["cmd-t"].args.argv' "$APP/keys.json")" = '["claude"]' ] || fail "other keys changed"
[ "$(jq -r '.terminal["cmd-c"]' "$APP/keys.json")" = terminal.copy ] || fail "other sections changed"

# A reinstall after the CLI rename must retain the original binding.
mkdir -p "$APP/.cellar"
mv "$APP/.herdr-modkit/sample.keys.json" "$APP/.cellar/"

"$ROOT/herdr-modkit" install sample >/dev/null
"$ROOT/herdr-modkit" remove sample >/dev/null
[ ! -e "$APP/mods/sample" ] || fail "mod not removed"
[ "$(key)" = '"tab.new"' ] || fail "old binding not restored: $(key)"
[ ! -e "$APP/.herdr-modkit/sample.keys.json" ] || fail "saved bindings left behind"

# A key that was unbound before goes back to unbound.
jq 'del(.global["cmd-shift-t"])' "$APP/keys.json" > "$APP/k" && mv "$APP/k" "$APP/keys.json"
"$ROOT/herdr-modkit" install sample >/dev/null
"$ROOT/herdr-modkit" remove sample >/dev/null
[ "$(key)" = null ] || fail "should be unbound: $(key)"

# If you rebind the key yourself, remove leaves it alone.
"$ROOT/herdr-modkit" install sample >/dev/null
jq '.global["cmd-shift-t"] = "pane.zoom"' "$APP/keys.json" > "$APP/k" && mv "$APP/k" "$APP/keys.json"
"$ROOT/herdr-modkit" remove sample >/dev/null
[ "$(key)" = '"pane.zoom"' ] || fail "your own binding was changed: $(key)"

# keys.json kept as a symlink (dotfiles) stays one.
mv "$APP/keys.json" "$APP/real-keys.json" && ln -s "$APP/real-keys.json" "$APP/keys.json"
"$ROOT/herdr-modkit" install sample >/dev/null
[ -L "$APP/keys.json" ] || fail "keys.json symlink replaced"
[ "$(key)" = '"mod.open:sample"' ] || fail "not bound through symlink"

echo "ok - sample install/remove"
)

# Symlinked hook config files remain symlinks
mkdir -p "$CLAUDE_CONFIG_DIR" "$AGY_CONFIG_DIR"
echo '{}' >"$T/real-settings.json"
echo '{}' >"$T/real-agy-hooks.json"
rm -f "$CLAUDE_CONFIG_DIR/settings.json" "$AGY_CONFIG_DIR/hooks.json"
ln -s "$T/real-settings.json" "$CLAUDE_CONFIG_DIR/settings.json"
ln -s "$T/real-agy-hooks.json" "$AGY_CONFIG_DIR/hooks.json"

mkdir -p "$T/packages/hooks-test"
echo '{"Stop":[{"hooks":[{"command":"{pkg}/test.sh"}]}]}' > "$T/packages/hooks-test/claude-hooks.json"
cp "$T/packages/hooks-test/claude-hooks.json" "$T/packages/hooks-test/codex-hooks.json"
echo '{"hooks-test":{"Stop":[{"command":"{pkg}/test.sh"}]}}' > "$T/packages/hooks-test/agy-hooks.json"
"$T/herdr-modkit" install hooks-test >/dev/null
check "install preserves symlinks for settings.json and hooks.json" \
  '[ -L "$CLAUDE_CONFIG_DIR/settings.json" ] && [ -L "$AGY_CONFIG_DIR/hooks.json" ] \
   && jq -e ".hooks.Stop | length == 1" "$T/real-settings.json" >/dev/null \
   && jq -e ".\"hooks-test\".Stop | length == 1" "$T/real-agy-hooks.json" >/dev/null'

"$T/herdr-modkit" remove hooks-test >/dev/null
check "remove preserves symlinks for settings.json and hooks.json" \
  '[ -L "$CLAUDE_CONFIG_DIR/settings.json" ] && [ -L "$AGY_CONFIG_DIR/hooks.json" ] \
   && jq -e ". == {}" "$T/real-settings.json" >/dev/null \
   && jq -e ". == {}" "$T/real-agy-hooks.json" >/dev/null'

echo '{"hooks":{"Stop":[{"hooks":[{"command":"/old/packages/tab-namer/run"},{"command":"keep"}]}]}}' > "$CODEX_HOME/hooks.json"
cp "$CODEX_HOME/hooks.json" "$CLAUDE_CONFIG_DIR/settings.json"
echo '{"tab-namer":{"Stop":[{"command":"/old/packages/tab-namer/run"}]},"other":{}}' > "$AGY_CONFIG_DIR/hooks.json"
"$ROOT/herdr-modkit" remove tab-namer >/dev/null
check "retired tab updater can be unregistered after pulling" \
  'jq -e ".hooks.Stop[0].hooks == [{command:\"keep\"}]" "$CODEX_HOME/hooks.json" >/dev/null'
jq -e '. == {"other":{}}' "$AGY_CONFIG_DIR/hooks.json" >/dev/null
cmp "$CLAUDE_CONFIG_DIR/settings.json" "$CODEX_HOME/hooks.json"
"$ROOT/herdr-modkit" remove tab-namer >/dev/null
if "$ROOT/herdr-modkit" install tab-namer >/dev/null 2>&1; then exit 1; fi

mkdir -p "$HERDR_APP_HOME/.cellar"
echo '{"global":{"cmd-shift-u":"previous"}}' > "$HERDR_APP_HOME/.cellar/agent-usage-gui.keys.json"
echo '{"global":{"cmd-shift-u":"mod.open:agent-usage-gui"}}' > "$HERDR_APP_HOME/keys.json"
"$ROOT/herdr-modkit" install --no-hotkeys agent-usage-gui >/dev/null
[ -f "$HERDR_APP_HOME/.cellar/agent-usage-gui.keys.json" ]
"$ROOT/herdr-modkit" install agent-usage-gui >/dev/null
[ -f "$HERDR_APP_HOME/.herdr-modkit/agent-usage-gui.keys.json" ]
"$ROOT/herdr-modkit" remove agent-usage-gui >/dev/null
jq -e '.global["cmd-shift-u"] == "previous"' "$HERDR_APP_HOME/keys.json" >/dev/null

echo
if [ "$fails" = 0 ]; then
  echo "all passed"
else
  echo "$fails failed" >&2
  exit 1
fi
