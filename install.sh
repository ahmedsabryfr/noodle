#!/usr/bin/env bash
# Installs Noodle for the current user: the two fonts, then the extension.
# Run it again after an update. Remove everything with: ./install.sh --uninstall
# A new extension is only picked up at login on Wayland, so log out and back in after the first install.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
uuid="noodle@break-reminder"
dest="${NOODLE_DEST:-$HOME/.local/share/gnome-shell/extensions}/$uuid"
fonts="${NOODLE_FONTS:-$HOME/.local/share/fonts/noodle}"

if [ "${1:-}" = "--uninstall" ]; then
  gnome-extensions disable "$uuid" >/dev/null 2>&1 || true
  rm -rf "$dest" "$fonts"
  fc-cache -f >/dev/null 2>&1 || true
  echo "Removed Noodle. Your history is still in ~/.local/share/noodle-break."
  exit 0
fi

for tool in glib-compile-schemas gnome-shell; do
  command -v "$tool" >/dev/null || { echo "Missing $tool. Noodle needs GNOME Shell 46 to 50."; exit 1; }
done
shell="$(gnome-shell --version | grep -oE '[0-9]+' | head -1)"
if ! grep -q "\"$shell\"" "$here/extension/metadata.json"; then
  echo "Warning: this is GNOME Shell $shell. Noodle supports 46 to 50 and GNOME may refuse to load it."
fi

mkdir -p "$fonts"
cp "$here"/core/fonts/*.ttf "$fonts"/
fc-cache -f "$fonts" >/dev/null 2>&1 || true

glib-compile-schemas --strict "$here/extension/schemas"
rm -rf "$dest"
mkdir -p "$dest"
cp -r "$here"/extension/{metadata.json,extension.js,prefs.js,stylesheet.css,lib,schemas} "$dest"/
cp -r "$here/core" "$dest/core"
echo "Installed to $dest"

# only touch the running session for a real install, not a test one
[ -n "${NOODLE_DEST:-}" ] && exit 0
if gnome-extensions enable "$uuid" >/dev/null 2>&1; then
  echo "Noodle is on. After an update, log out and back in to load the new code."
else
  echo "Next: log out, log back in, then run: gnome-extensions enable $uuid"
fi
