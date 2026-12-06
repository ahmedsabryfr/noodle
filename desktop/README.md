# Noodle for Windows

A Tauri 2 app around `core/`. The GNOME extension stays the Linux version; this folder is the Windows one (macOS later). The timer is the core, unchanged: this app only senses, stores, and opens windows.

**Status: written and type-checked, never run on Windows.** See "What has not been verified" below.

## How it fits together

```
desktop/
  ui/                 the web side, plain HTML/CSS/JS, no build step
    index.html        every window loads this; js/main.js picks the role
    noodle.css
    js/bridge.js      the only file that talks to Tauri (or to the mock)
    js/brain.js       hidden window that runs core/ (App, Engine, Store)
    js/pill.js  popover.js  card.js  alert.js  glow.js  takeover.js  settings.js  stats.js
    js/settings-schema.js   the GNOME settings names, defaults and ranges
    core/             copied from ../core at build time (git-ignored)
  src-tauri/          the native side, Rust
    build.rs          copies ../../core into ui/core, then runs tauri-build
    src/main.rs       plugins, commands, start-up
    src/shell.rs      every window and where it goes
    src/files.rs      settings, log, state, pill position as JSON
    src/tray.rs       tray icon and menu
    src/ticker.rs     one tick a second with what the sensors see
    src/platform/     win/ (Win32 and WinRT) and other.rs (stubs)
  mock/               a fake desktop that plays the native side in a browser
  scripts/serve.mjs   static server for the mock
  scripts/check-mock.mjs   the repeatable UI checks
  scripts/make-icon.mjs    the app icon source
```

**The brain.** A hidden webview runs the core as ES modules, exactly as the GNOME extension does in gjs. Rust sends it `tick` (`{reasons, idleMs}`) every second, plus `lock`, `unlock` and `quit`. The brain sends one `state` event to every window and asks Rust for the windows it wants with the `surfaces` command. Windows send their buttons back to the brain as `action` events. So there is one copy of the timer, and the Rust side holds no Noodle logic.

**Screen lock** works as it does on GNOME, where locking disables the extension: lock stops the App and saves it, and unlock starts a fresh one, which counts a lock of 5 minutes or more as a break.

**Windows size themselves.** Each page measures itself and calls `fit`; Rust converts that to physical pixels for the monitor and places the window.

| Window | What | Where |
| --- | --- | --- |
| `pill` | Noodle and the minutes left. Click: popover. Drag: move (remembered) | above the taskbar corner |
| `popover` | the GNOME popover | above the pill; hides on focus loss |
| `card` | eye toast (click-through) or nudge | above the pill |
| `alert-<i>` | nag, or the pressure card | every monitor |
| `glow-<i>` | red edge for pressure, click-through | every monitor, whole screen |
| `take-<i>` | the break; hold Esc 3 s to leave | every monitor, whole screen |
| `settings`, `stats` | ordinary windows | centred |

The tray icon is the backup route: the pose as icon, minutes left as tooltip, and a menu (break now, hold 30/60, release, settings, stats, quit).

### Commands (Rust, and the same names in `mock/mock.js`)

`load`, `write_doc {name, data}`, `save_settings {settings}`, `surfaces {want}`, `fit {w, h}`, `toggle_popover`, `hide_popover`, `open_window {name}`, `drag_pill`, `set_tray {tooltip, icon}`, `sound {name}`.

### Sensors

Each one has its own `pause-on-*` setting.

| Reason | How |
| --- | --- |
| idle | `GetLastInputInfo` |
| mic, camera | `HKCU\...\CapabilityAccessManager\ConsentStore\{microphone,webcam}` and their `NonPackaged` subkeys: `LastUsedTimeStop == 0` means in use. Undocumented, isolated in `platform/win/consent.rs` |
| share | best effort, and labelled so in settings: looks for the "you are sharing" bars of Chrome/Edge, Teams and Zoom by window title |
| video | `SHQueryUserNotificationState`: busy, D3D full screen or presentation mode, ignored when our own window is in front |
| dnd | `SHQueryUserNotificationState` quiet time, or `Windows.UI.Shell.FocusSessionManager` (Windows 11 build 23504+, false elsewhere) |
| lock | `WTSRegisterSessionNotification` on a hidden window of our own |

The whole-screen grey is `MagSetFullscreenColorEffect`, opt-in (`grayscale`, off by default).

### Files

`%APPDATA%\app.noodle.breakreminder\`: `settings.json`, `log.json`, `state.json` (same shapes as on GNOME), and `place.json` (the pill position). Writes go to a `.tmp` file, then a rename.

## Build on Windows

You need Windows 10 or 11, the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) (Microsoft C++ Build Tools with "Desktop development with C++"; WebView2 is already on Windows 10/11), Rust (`rustup`, the MSVC toolchain) and Node 20+.

```bat
cd desktop
npm ci
npx tauri dev      :: run it, with logs in the terminal
npx tauri build    :: installer in src-tauri\target\release\bundle\nsis\
```

The installer is per-user NSIS and unsigned, so SmartScreen will warn. `.github/workflows/windows.yml` builds the same installer on `windows-latest` and keeps it as the `noodle-windows-installer` artifact.

## Mock mode (any OS, no Rust)

```sh
cd desktop
npm ci                          # Playwright and the Tauri CLI
node scripts/serve.mjs          # then open http://127.0.0.1:5178/mock/
```

The mock desktop has two fake monitors (`?monitors=1` for one), a taskbar with the tray, and controls to move the clock (`+20 s` ... `to due`), toggle each sensor, set idle time, lock and unlock, and seed a week of history. Each Noodle window is an iframe running the real UI code; `mock/mock.js` stands in for Rust.

### The checks

```sh
cd desktop
npx playwright install chromium   # once
node scripts/check-mock.mjs       # add --headed to watch
```

The check compares the settings schema with the GNOME gschema, then walks every surface on two monitors and on one: pill, tray, popover, settings, stats, eye toast, nudge, nag, pressure glow and grey, takeover, teasing, Esc hold, a taken break, a mic hold, a 6-minute lock, pill drag and posture wiggle. It fails on any console error or warning, and writes screenshots to `desktop/.check-out/`.

The core's own tests run with gjs from the repo root: `gjs -m tests/engine.test.js` (and `stats`, `app`, `look`).

### Type-checking the Rust off Windows

```sh
rustup target add x86_64-pc-windows-msvc
cd desktop/src-tauri
cargo check --target x86_64-pc-windows-msvc
```

tauri-build compiles a Windows resource file and needs `llvm-rc` for that on Linux. For a check only (nothing is linked), a stand-in `llvm-rc` on `PATH` that writes an empty file to the path after `/fo` is enough. With LLVM installed, the real one works.

## What has not been verified

Nothing here has run on Windows. `cargo check` passes for `x86_64-pc-windows-msvc`, so the code type-checks against Tauri 2.13 and windows 0.62, but its behaviour is untested. The parts most likely to need work:

- transparent, undecorated, always-on-top windows sizing and placing correctly at mixed DPI;
- `show()` not stealing focus for windows built with `focused(false)`, and alerts staying above the glow;
- click-through (`set_ignore_cursor_events`) for the toast and the glow;
- the takeover getting keyboard focus (Windows may refuse foreground to a background app);
- the hidden brain webview keeping its timers running (the browser args turn off throttling);
- the pill drag (`start_dragging` called after the pointer has moved);
- every sensor, above all mic/camera, quiet time vs Focus Assist, and the share guess;
- grey from the magnifier, and the autostart registry entry.
