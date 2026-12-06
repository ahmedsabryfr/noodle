# Noodle core

Everything about Noodle that is the same on every desktop lives here. The GNOME extension in `extension/` is the first app built on it. A macOS, Windows or KDE app is a second folder next to it that imports this one.

The core is plain JavaScript modules with no dependencies and no imports from any platform. It runs unchanged in gjs, Node, a browser, a webview, and JavaScriptCore. It never reads a clock, a file or a sensor itself. The platform hands those in.

## What is in here

| File | What it does |
| --- | --- |
| `app.js` | The object a platform talks to. Wraps the three files below. |
| `engine.js` | The break rhythm as a state machine: work, heads-up, nudge, nag, pressure, takeover, break. |
| `store.js` | The log of each day and the saved timer state. |
| `stats.js` | Turns a day's log into numbers: breaks taken, longest sit, streak. |
| `copy.js` | Every line Noodle says, including the small print on the cards (`cards`), the one-liners after an action (`said`) and the first hello (`intro`). |
| `look.js` | What the bar shows for a view: pose, mood, minutes left, and the popover's headline. The Windows app and the GNOME indicator both use it. |
| `assets/` | Noodle's poses as SVG. `tools/make_assets.py` writes them. |
| `fonts/` | Fredoka and Nunito, both under the OFL. |

## What a platform has to supply

Three things, passed to `new App({...})`.

**storage** keeps two small JSON documents, named `log` and `state`.

```js
storage.read(name)        // the saved object, or null if there is none or it is broken
storage.write(name, data) // data is a plain object, save it however you like
```

**sense** is a function the core calls on every tick.

```js
sense() // => {quietReasons: ['mic'], idleMs: 4200}
```

`idleMs` is how long since the last key press or mouse move. `quietReasons` lists why now is a bad time for a break, using these names: `mic`, `camera`, `share`, `video`, `dnd`. Report the ones your platform can detect and leave the rest out. An empty list is fine, Noodle then never holds a break on his own.

**clock** returns the time in milliseconds. It defaults to `Date.now()`. Pass your own to test with a clock you control.

## Running it

```js
import {App} from './core/app.js';

const app = new App({storage, sense, config: {moveEveryMin: 50}, waterGoal: 8});
app.connect((name, data) => { /* draw, see the events below */ });
app.start();                          // after connect, so you hear a restored break
setInterval(() => app.tick(), 1000);
// on quit, and before the screen locks if your app stops then:
app.stop();
```

`config` takes the names in `DEFAULTS` at the top of `engine.js`. Call `app.setConfig(config)` when the user changes a setting. How settings are stored and edited is the platform's job.

## Events

`connect(fn)` calls `fn(name, data)` for each of these.

| Event | Data | What to do |
| --- | --- | --- |
| `update` | none | Redraw from `app.view()` and `app.day()`. Fires after every tick and every action. |
| `level` | `{level, from}` | The escalation level changed. Values are in `Level` in `engine.js`. |
| `eye` | `{seconds}` | Show the 20-second eye break. |
| `posture` | none | A small posture reminder. GNOME wiggles the top bar icon. |
| `break-start` | `{forced, early, owed, lateMin}` | Open the full-screen break. |
| `fold` | none | A call started during a forced break. Close the break screen, the break is owed for later. |
| `break-end` | `{result}` | `taken`, `skipped` or `cancelled`. Close the break screen. |
| `welcome-back` | none | The user came back from an absence long enough to count as a break. Also fires from `start()` when the saved state shows a lock or shutdown of 5 minutes or more. |
| `log` | the log entry | Already saved by the core. You can ignore it. |

## Actions

`startBreak()`, `snooze()`, `skip()`, `hold(minutes)`, `releaseHold()`, `leaveBreak()`, `water(delta = 1)`, `pause(minutes = null)`, `resume()`. Each one fires `update` when it is done. `view().canSnooze`, `view().canHold` and `view().canPause` say whether the buttons should be live.

`pause()` with no argument is "done for today": nothing counts or fires until 4 in the morning (`endOfDay()` in `app.js`), then a fresh cycle starts. The sitting so far is logged and nothing is owed. `resume()` ends it early, and starting a break ends it too. A pause survives a lock or restart. While paused, `view().paused` is true and `view().pausedUntil` says until when; `look.js` shows the held pose with the text `off`.

## What to draw

`app.view()` is the timer right now: `mode`, `level`, `leftMs`, `overdueMs`, `held`, `quietReasons`, `snoozesLeft`, `progress`, `paused`, `pausedUntil`, `canPause` and the rest. The full list is `view()` at the bottom of `engine.js`.

`app.day()` is today's numbers: `taken`, `skipped`, `water`, `waterGoal`, `streak` and more from `summarize()` in `stats.js`.

`app.status()` is both as one plain object, for a command line or an IPC call.

## Adding a platform

1. Make a folder next to `extension/` and get `core/` into it. The GNOME extension uses a symlink, `extension/core`, and `install.sh` copies the real folder.
2. Write the storage and the sense function. `extension/lib/storage.js` and `extension/lib/sensors.js` are the GNOME versions, about 140 lines together.
3. Build the UI: a tray or menu bar icon, the small cards, the full-screen break. `design/` has the screens and `extension/lib/` has a working version of each to read.
4. Do not change how the timer behaves from inside a platform. If Noodle should act differently, change the core and its tests so every platform gets it.

A platform written in a language that cannot run JavaScript would have to port the engine. The tests in `tests/engine.test.js` describe the behaviour a port has to match.

## Tests

The core tests need only gjs, no desktop.

```sh
gjs -m tests/engine.test.js
gjs -m tests/stats.test.js
gjs -m tests/app.test.js
gjs -m tests/look.test.js
```
