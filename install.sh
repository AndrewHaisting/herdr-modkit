#!/bin/sh
# Links this repo's mod into Herdr, so `git pull` updates it in place.
# (To install a plain copy instead: cp -R mods/openspec-viewer ~/.config/herdr-app/mods/)
set -e
HOME_DIR="${HERDR_APP_HOME:-$HOME/.config/herdr-app}"
SRC="$(cd "$(dirname "$0")" && pwd)/mods/openspec-viewer"
DEST="$HOME_DIR/mods/openspec-viewer"
if [ -e "$DEST" ] && [ ! -L "$DEST" ]; then
  echo "$DEST already exists and isn't a link; move it aside first." >&2
  exit 1
fi
ln -sfn "$SRC" "$DEST"
echo "Linked $DEST -> $SRC"
command -v herdr-app >/dev/null && herdr-app check "$DEST" || true
