#!/usr/bin/env bash
# Walks Noodle through every state in a headless shell, checks the engine state at each step,
# and leaves a screenshot of each one in <state-dir>/shots (plus half-size copies in shots/small).
# Usage: tests/acceptance.sh <state-dir>
set -uo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
T="$1"
[ -f "$T/pid" ] && "$here/tests/ctl.sh" "$T" down >/dev/null 2>&1
sleep 1; rm -rf "$T"; mkdir -p "$T/data" "$T/shots/small"
node "$here/tests/seed-log.mjs" "$T/data" >/dev/null
"$here/tests/shell-up.sh" "$T" || exit 1

fails=0
c() { "$here/tests/ctl.sh" "$T" "$@" >/dev/null || { echo "  command failed: $*"; fails=$((fails+1)); }; }
shot() {
  sleep "${2:-1}"
  "$here/tests/ctl.sh" "$T" shot "$T/shots/$1.png" >/dev/null
  gjs -c "const G=imports.gi.GdkPixbuf; const p=G.Pixbuf.new_from_file('$T/shots/$1.png'); p.scale_simple(p.get_width()/2,p.get_height()/2,2).savev('$T/shots/small/$1.png','png',[],[]);"
  echo "  shot $1"
}
# expect "<what>" "<js expression over s, the status object>"
expect() {
  if "$here/tests/ctl.sh" "$T" status | node -e "let s=JSON.parse(require('fs').readFileSync(0,'utf8')); process.exit(($2)?0:1)"; then
    echo "  ok   $1"
  else
    echo "  FAIL $1    [$2]"; fails=$((fails+1))
    "$here/tests/ctl.sh" "$T" status | cut -c1-700
  fi
}

c overview hide; c idle 4000

echo "0 first run: he says hello"
c intro; shot 00-intro 1.5; c untoast

echo "1 calm, minute 31"
c warp 1860 60; c untoast
expect "calm at minute 31" "s.mode==='work' && s.level===0 && s.minute===31 && Math.ceil(s.leftMs/60000)===19"
expect "seeded day is read" "s.day.taken===3 && s.day.skipped===1 && s.day.water===3 && s.day.waterGoal===8"
c menu open; shot 01-popover-calm 1.2; c menu close

echo "2 eye break toast"
c eye; shot 02-eye-toast; c untoast

echo "3 heads-up"
c warp 1050
expect "heads-up 2 minutes before" "s.level===1 && s.leftMs>0 && s.leftMs<=120000"
shot 03-headsup

echo "4 nudge"
c warp 100
expect "nudge when due" "s.level===2 && s.canSnooze && s.snoozesLeft===2"
shot 04-nudge

echo "5 nag on both monitors"
c warp 185
expect "nag after 3 minutes" "s.level===3"
shot 05-nag

echo "6 pressure"
c warp 300
expect "pressure after 8 minutes, no snooze" "s.level===4 && !s.canSnooze && s.takeoverInMs>0"
shot 06-pressure 7.5

echo "7 takeover"
c warp 430
expect "forced break after 15 minutes" "s.mode==='break' && s.forced===true && s.level===5"
c keys 14
shot 07-takeover 1.5

echo "8 escape early is a skip"
c leave
expect "back to work, skip counted" "s.mode==='work' && s.day.skipped===2"
shot 08-skipped-toast; c untoast

echo "9 a call holds the break"
c reset; c quiet mic; c warp 3100 60
expect "held, no ladder" "s.mode==='work' && s.heldDue===true && s.level===0 && s.quietReasons[0]==='mic'"
c menu open; shot 09-held 1.2; c menu close

echo "10 call over, break is owed"
c quiet none; c warp 100
expect "owed nudge after the grace minute" "s.level===2 && s.debt===true"
shot 10-owe-nudge

echo "11 snooze"
c snooze
expect "snoozed, one left" "s.level===1 && s.snoozesLeft===1 && s.snoozedUntil>0"
shot 11a-snooze-toast; c untoast
c menu open; shot 11-snoozed 1.2; c menu close

echo "12 a break you choose, and finishing it"
c reset; c warp 3010 60; c untoast; c water; c break
expect "chosen break" "s.mode==='break' && s.forced===false && s.day.water===4"
shot 12-chosen-break 1.5
c warp 301
expect "break taken, new cycle" "s.mode==='work' && s.level===0 && s.day.taken===4 && s.leftMs>49*60000"
shot 13-taken-toast; c untoast

echo "13 an early break you change your mind about"
c reset; c warp 600 60; c untoast; c break; c leave
expect "cancelled, nothing logged" "s.mode==='work' && s.day.taken===4 && s.day.skipped===2"
shot 15-cancelled-toast; c untoast

echo "14 hold for a meeting, then done for today"
c hold 30
expect "held by hand" "s.holdLeftMs>29*60000 && !s.canHold"
shot 16-hold-toast; c untoast
c menu open; shot 17-popover-holding 1.2; c menu close
c pause
expect "paused" "s.paused===true && s.level===0 && !s.canPause"
shot 18-paused-toast; c untoast
c warp 3600 60
expect "a paused hour fires nothing" "s.paused===true && s.level===0 && s.day.skipped===2"
c menu open; shot 19-popover-paused 1.2; c menu close
c resume
expect "back on duty, fresh cycle" "s.paused===false && s.leftMs>49*60000"
shot 20-resumed-toast; c untoast

echo "15 settings and stats window"
( export DBUS_SESSION_BUS_ADDRESS="$(cat "$T/bus")" WAYLAND_DISPLAY="$(cat "$T/display")" XDG_CONFIG_HOME="$T/config" XDG_DATA_HOME="$T/data" XDG_CACHE_HOME="$T/cache"
  gsettings --schemadir "$T/data/gnome-shell/extensions/noodle@break-reminder/schemas" set org.gnome.shell.extensions.noodle-break prefs-page settings
  # with no gnome-session (a container), the bus has to be told where the display is before it starts the prefs app
  dbus-update-activation-environment WAYLAND_DISPLAY >/dev/null 2>&1 || true
  gnome-extensions prefs noodle@break-reminder >/dev/null 2>&1 )
shot 14-settings-window 4
# the open window follows the page the top bar asks for
c prefs stats
shot 14-stats-window 2

# Shut down first: some problems only show while the shell tears Noodle down.
"$here/tests/ctl.sh" "$T" down >/dev/null 2>&1
sleep 3
echo
# The visible-page warning comes from the shell's own prefs host (extensionPrefsDialog.js), not Noodle.
errs=$(grep "JS ERROR\|Gjs-CRITICAL\|St-CRITICAL\|Gjs-WARNING\|cogl_framebuffer_set_viewport\|Couldn't parse" "$T/shell.log" | grep -vc "PreferencesWindow::visible-page")
echo "shell log: $errs error lines"; [ "$errs" -gt 0 ] && { grep -E "JS ERROR|Gjs-CRITICAL|St-CRITICAL|Gjs-WARNING" -A6 "$T/shell.log" | grep -v "PreferencesWindow::visible-page" | head -60; fails=$((fails+1)); }
echo "$fails failed"; [ "$fails" -eq 0 ]
