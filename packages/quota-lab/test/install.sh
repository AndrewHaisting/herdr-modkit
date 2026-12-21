#!/bin/sh
set -eu
cd "$(dirname "$0")/../../.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export HERDR_APP_HOME="$tmp/app home" CLAUDE_CONFIG_DIR="$tmp/claude" HOME="$tmp"
mkdir -p "$tmp/bin" "$HERDR_APP_HOME"
echo '{"global":{}}' > "$HERDR_APP_HOME/keys.json"
printf '#!/bin/sh\nexit 0\n' > "$tmp/bin/herdr-app"
chmod +x "$tmp/bin/herdr-app"
export PATH="$tmp/bin:$PATH"
lab="$HERDR_APP_HOME/mods/quota-lab"
usage="$HERDR_APP_HOME/mods/agent-usage-gui"

./herdr-modkit install agent-usage-gui >/dev/null
[ ! -e "$lab" ] && [ ! -L "$lab" ] || exit 1
ln -s "$PWD/packages/agent-usage-gui/mods/quota-lab" "$lab"
./herdr-modkit remove quota-lab >/dev/null
[ ! -L "$lab" ]
mkdir "$lab"
mkdir -p "$HERDR_APP_HOME/.herdr-modkit/agent-usage-gui"
touch "$HERDR_APP_HOME/.herdr-modkit/agent-usage-gui/quota-lab"
./herdr-modkit remove quota-lab >/dev/null
[ ! -e "$lab" ]
[ -L "$usage" ]
./herdr-modkit remove agent-usage-gui >/dev/null

for mode in linked copied; do
  if [ "$mode" = linked ]; then
    ./herdr-modkit install quota-lab >/dev/null
    [ -L "$lab" ]
  else
    ./herdr-modkit install --copy quota-lab >/dev/null
    [ ! -L "$lab" ]
  fi
  [ -f "$usage/collect.mjs" ]
  node "$lab/report.mjs" --home "$tmp" --no-agy --no-state | jq -e '.windows == []' >/dev/null
  ./herdr-modkit remove quota-lab >/dev/null
  [ ! -e "$lab" ]
  [ -f "$usage/main.js" ]
  ./herdr-modkit remove agent-usage-gui >/dev/null
done
echo 'Quota Lab install tests passed'
