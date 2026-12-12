#!/bin/sh
# Tests for ./cellar (package-layout, cellar-mods, cellar-keys, cellar-hooks)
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

out_default=$("$ROOT/cellar")
out_list=$("$ROOT/cellar" list)
out_ls=$("$ROOT/cellar" ls)

check "default invocation, list, and ls produce identical output" \
  '[ "$out_default" = "$out_list" ] && [ "$out_list" = "$out_ls" ]'
check "list prints PACKAGE STATUS WHAT header" \
  'printf "%s\n" "$out_list" | head -n 1 | grep -Eq "^PACKAGE +STATUS +WHAT$"'
check "list shows uninstalled packages with - status" \
  'printf "%s\n" "$out_list" | grep -Eq "^herdr-usage +- +" \
   && printf "%s\n" "$out_list" | grep -Eq "^fork-session +- +" \
   && printf "%s\n" "$out_list" | grep -Eq "^tab-namer +- +"'
check "list strips Markdown links from blurbs" \
  '! printf "%s\n" "$out_list" | grep -Eq "\[[^]]+\]\([^)]+\)"'

# Help flags
check "--help exits 0 with usage" '"$ROOT/cellar" --help | grep -q "./cellar"'
check "-h exits 0 with usage" '"$ROOT/cellar" -h | grep -q "./cellar"'
check "help exits 0 with usage" '"$ROOT/cellar" help | grep -q "./cellar"'

# CLI error handling
err_cmd=$("$ROOT/cellar" bogus 2>&1 >/dev/null || true)
check "unknown command exits non-zero with cellar: diagnostic" \
  '! "$ROOT/cellar" bogus >/dev/null 2>&1 && printf "%s" "$err_cmd" | grep -q "^cellar:"'

err_flag=$("$ROOT/cellar" install --bogus fork-session 2>&1 >/dev/null || true)
check "unknown install flag exits non-zero with cellar: diagnostic" \
  '! "$ROOT/cellar" install --bogus fork-session >/dev/null 2>&1 && printf "%s" "$err_flag" | grep -q "^cellar:"'

err_no_install=$("$ROOT/cellar" install 2>&1 >/dev/null || true)
check "install with no args exits non-zero with cellar: diagnostic" \
  '! "$ROOT/cellar" install >/dev/null 2>&1 && printf "%s" "$err_no_install" | grep -q "^cellar:"'

err_no_remove=$("$ROOT/cellar" remove 2>&1 >/dev/null || true)
check "remove with no args exits non-zero with cellar: diagnostic" \
  '! "$ROOT/cellar" remove >/dev/null 2>&1 && printf "%s" "$err_no_remove" | grep -q "^cellar:"'

err_unknown=$("$ROOT/cellar" install no-such-pkg 2>&1 >/dev/null || true)
check "unknown package exits non-zero with cellar: diagnostic" \
  '! "$ROOT/cellar" install no-such-pkg >/dev/null 2>&1 && printf "%s" "$err_unknown" | grep -q "^cellar:"'

mkdir -p "$HERDR_APP_HOME/mods/no-such-pkg"
check "a leftover mod does not make a removed package available" \
  'listed=$("$ROOT/cellar" list) && ! printf "%s\n" "$listed" | grep -Eq "^no-such-pkg +" \
   && ! "$ROOT/cellar" install no-such-pkg >/dev/null 2>&1'
rmdir "$HERDR_APP_HOME/mods/no-such-pkg"

# Root README catalog check
catalog_ok=1
for p in "$ROOT"/packages/*/; do
  p=${p%/}
  if [ -d "$p/mods" ] || [ -f "$p/claude-hooks.json" ] || [ -f "$p/agy-hooks.json" ]; then
    name=$(basename "$p")
    if ! grep -Fq "[$name](packages/$name)" "$ROOT/README.md"; then
      echo "  missing README.md catalog row for $name" >&2
      catalog_ok=0
    fi
  fi
done
check "every recognized package has a root README.md catalog row" '[ "$catalog_ok" = 1 ]'

# --- 2. cellar-mods ---------------------------------------------------------

"$ROOT/cellar" install herdr-usage >/dev/null
dest="$HERDR_APP_HOME/mods/herdr-usage"
expected="$ROOT/packages/herdr-usage/mods/herdr-usage"

check "default install symlinks mod into HERDR_APP_HOME/mods" \
  '[ -L "$dest" ] && [ "$(readlink "$dest")" = "$expected" ]'
check "list reports linked for symlinked mod" \
  '"$ROOT/cellar" list | grep -Eq "^herdr-usage +linked +"'
check "install invokes herdr-app check on destination" \
  'grep -Fq "check $dest" "$T/herdr-check.log"'

# Reinstall replaces existing symlink and tolerates failing herdr-app check
rm -f "$dest"
ln -s "$T/elsewhere" "$dest"
echo 1 >"$T/herdr-check-rc"
"$ROOT/cellar" install herdr-usage >/dev/null
rm -f "$T/herdr-check-rc"
check "reinstall replaces existing symlink and ignores non-zero herdr-app check" \
  '[ -L "$dest" ] && [ "$(readlink "$dest")" = "$expected" ]'

# Remove checkout symlink
"$ROOT/cellar" remove herdr-usage >/dev/null
check "remove deletes symlink pointing into current checkout" '[ ! -e "$dest" ] && [ ! -L "$dest" ]'

# Copy install (--copy before and after package name)
"$ROOT/cellar" install --copy herdr-usage >/dev/null
check "--copy before package name copies mod as real directory" \
  '[ -d "$dest" ] && [ ! -L "$dest" ] && [ -f "$dest/mod.json" ]'
check "list reports installed for copied mod" \
  '"$ROOT/cellar" list | grep -Eq "^herdr-usage +installed +"'

# Overwrite protection for non-symlink destination
echo "keep-me" >"$dest/.sentinel"
err_overwrite=$("$ROOT/cellar" install herdr-usage 2>&1 >/dev/null || true)
check "install refuses to overwrite non-symlink directory and preserves contents" \
  '! "$ROOT/cellar" install herdr-usage >/dev/null 2>&1 \
   && printf "%s" "$err_overwrite" | grep -q "^cellar:" \
   && [ "$(cat "$dest/.sentinel")" = "keep-me" ]'

# Remove copied directory, then test --copy after package name
"$ROOT/cellar" remove herdr-usage >/dev/null
check "remove deletes copied mod directory" '[ ! -e "$dest" ]'

"$ROOT/cellar" install herdr-usage --copy >/dev/null
check "--copy after package name copies mod as real directory" \
  '[ -d "$dest" ] && [ ! -L "$dest" ]'
"$ROOT/cellar" remove herdr-usage >/dev/null

# Foreign symlink skip on remove
mkdir -p "$T/other-checkout/mod"
ln -s "$T/other-checkout/mod" "$dest"
err_skip=$("$ROOT/cellar" remove herdr-usage 2>&1 >/dev/null)
check "remove skips symlink pointing outside checkout with warning" \
  '[ -L "$dest" ] && printf "%s" "$err_skip" | grep -q "skipped"'
rm -f "$dest"

# Multiple packages in one command
"$ROOT/cellar" install herdr-usage tab-namer >/dev/null
check "install accepts multiple packages in one command" \
  '[ -L "$dest" ] && "$ROOT/cellar" list | grep -Eq "^tab-namer +hooked +"'
"$ROOT/cellar" remove herdr-usage tab-namer >/dev/null
check "remove accepts multiple packages in one command" \
  '[ ! -L "$dest" ] && "$ROOT/cellar" list | grep -Eq "^tab-namer +- +"'

# --- 3. cellar-keys & cellar-hooks extras -----------------------------------

# Missing Herdr keys.json warns without failing install
rm -f "$HERDR_APP_HOME/keys.json"
err_nokeys=$("$ROOT/cellar" install fork-session 2>&1 >/dev/null)
check "missing keys.json warns on stderr without failing mod install" \
  '[ -L "$HERDR_APP_HOME/mods/fork-session" ] && printf "%s" "$err_nokeys" | grep -q "keys.json"'
"$ROOT/cellar" remove fork-session >/dev/null

# Symlinked hook config files remain symlinks
mkdir -p "$CLAUDE_CONFIG_DIR" "$AGY_CONFIG_DIR"
echo '{}' >"$T/real-settings.json"
echo '{}' >"$T/real-agy-hooks.json"
rm -f "$CLAUDE_CONFIG_DIR/settings.json" "$AGY_CONFIG_DIR/hooks.json"
ln -s "$T/real-settings.json" "$CLAUDE_CONFIG_DIR/settings.json"
ln -s "$T/real-agy-hooks.json" "$AGY_CONFIG_DIR/hooks.json"

"$ROOT/cellar" install tab-namer >/dev/null
check "install preserves symlinks for settings.json and hooks.json" \
  '[ -L "$CLAUDE_CONFIG_DIR/settings.json" ] && [ -L "$AGY_CONFIG_DIR/hooks.json" ] \
   && jq -e ".hooks.Stop | length == 1" "$T/real-settings.json" >/dev/null \
   && jq -e ".\"tab-namer\".Stop | length == 1" "$T/real-agy-hooks.json" >/dev/null'

"$ROOT/cellar" remove tab-namer >/dev/null
check "remove preserves symlinks for settings.json and hooks.json" \
  '[ -L "$CLAUDE_CONFIG_DIR/settings.json" ] && [ -L "$AGY_CONFIG_DIR/hooks.json" ] \
   && jq -e ". == {}" "$T/real-settings.json" >/dev/null \
   && jq -e ". == {}" "$T/real-agy-hooks.json" >/dev/null'

echo
if [ "$fails" = 0 ]; then
  echo "all passed"
else
  echo "$fails failed" >&2
  exit 1
fi
