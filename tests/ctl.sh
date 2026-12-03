#!/usr/bin/env bash
# tests/ctl.sh <state-dir> status | down | <debug command...>
set -euo pipefail
T="$1"; shift
export DBUS_SESSION_BUS_ADDRESS="$(cat "$T/bus")"
call() { gdbus call --session -d org.gnome.Shell -o /org/gnome/Shell/Extensions/Noodle -m "org.gnome.Shell.Extensions.Noodle.$1" "${@:2}"; }
case "$1" in
  status) call Status | sed "s/^('//; s/',)\$//" ;;
  break)  call BreakNow ;;
  snooze) call Snooze ;;
  skip)   call Skip ;;
  water)  call Water ;;
  down)   pkill -P "$(cat "$T/pid")" 2>/dev/null || true; kill "$(cat "$T/pid")" 2>/dev/null || true ;;
  shot)   rm -f "$2"; call Debug "shot $2" >/dev/null; for _ in $(seq 40); do [ -s "$2" ] && break; sleep 0.1; done; sleep 0.2; echo "$2" ;;
  *)      call Debug "$*" ;;
esac
