#!/usr/bin/env bash
# Installs Noodle for the current user: the two fonts, then the extension.
# A new extension is only picked up at login on Wayland, so log out and back in after the first install.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
uuid="noodle@break-reminder"
dest="${NOODLE_DEST:-$HOME/.local/share/gnome-shell/extensions}/$uuid"
fonts="${NOODLE_FONTS:-$HOME/.local/share/fonts/noodle}"

mkdir -p "$fonts"
cp "$here"/core/fonts/*.ttf "$fonts"/
fc-cache -f "$fonts" >/dev/null 2>&1 || true

glib-compile-schemas --strict "$here/extension/schemas"
rm -rf "$dest"
mkdir -p "$dest"
cp -r "$here"/extension/{metadata.json,extension.js,prefs.js,stylesheet.css,lib,schemas} "$dest"/
cp -r "$here/core" "$dest/core"
echo "Installed to $dest"
