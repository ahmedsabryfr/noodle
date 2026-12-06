#!/usr/bin/env bash
# Builds dist/noodle-gnome.tar.gz: install.sh, the extension and the core, ready to unpack and install.
# Usage: tools/package.sh [version]
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
name="noodle-gnome"
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT

mkdir -p "$stage/$name/extension" "$here/dist"
cp "$here/install.sh" "$stage/$name/"
cp -r "$here/core" "$stage/$name/core"
cp -r "$here"/extension/{metadata.json,extension.js,prefs.js,stylesheet.css,lib,schemas} "$stage/$name/extension/"
rm -f "$stage/$name/extension/schemas/gschemas.compiled"
echo "${1:-dev}" > "$stage/$name/VERSION"

tar -czf "$here/dist/$name.tar.gz" -C "$stage" "$name"
echo "Wrote dist/$name.tar.gz"
