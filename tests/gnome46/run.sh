#!/usr/bin/env bash
# Runs the acceptance walk on GNOME Shell 46 inside Docker.
# Usage: tests/gnome46/run.sh <out-dir>     screenshots and shell.log end up in <out-dir>
set -euo pipefail
here="$(cd "$(dirname "$0")/../.." && pwd)"
out="$(mkdir -p "$1" && cd "$1" && pwd)"
chmod 777 "$out"
docker image inspect noodle-gnome46 >/dev/null 2>&1 || docker build -q -t noodle-gnome46 "$here/tests/gnome46" >/dev/null
docker run --rm -v "$here:/src:ro" -v "$out:/out" noodle-gnome46 bash -c '
  mkdir -p "$XDG_RUNTIME_DIR" && chmod 700 "$XDG_RUNTIME_DIR"
  mkdir work && cd /src && cp -r core extension tests install.sh ~/work/ && cd ~/work
  rm -f extension/core && ln -s ../core extension/core
  gnome-shell --version
  # The shell needs a system bus with logind on it. A container has neither, so fake both.
  export DBUS_SYSTEM_BUS_ADDRESS="$(dbus-daemon --session --fork --print-address)"
  python3 -m dbusmock --system --template logind >/dev/null 2>&1 &
  sleep 2
  tests/acceptance.sh /out/state; code=$?
  chmod -R a+rwX /out/state
  exit $code
'
