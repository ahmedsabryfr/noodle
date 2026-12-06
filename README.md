# Noodle

A break reminder with a character. Noodle lives in your top bar and his posture copies your spine: the longer you sit, the more he slumps. He asks you to stand up, and he gets dramatic when you don't.

![Noodle's menu in the top bar](docs/popover.png)

## What he does

- **Counts your sitting time.** By default you work for 50 minutes, then take a 5 minute break.
- **Escalates if you ignore him.** First a heads-up, then a small card, then a card on every screen, then a red glow, then a full-screen break.
- **Looks after your eyes.** Every 20 minutes he asks you to look away for 20 seconds.
- **Stays out of the way.** He holds the break while you are on a call, sharing your screen, watching a video or in Do Not Disturb.
- **Counts time away.** If you lock the screen for 5 minutes or more, that was your break.
- **Keeps a history.** Breaks taken, breaks skipped, longest sit, water, and your streak.

| Pressure | The break |
| --- | --- |
| ![The red glow](docs/06-pressure.png) | ![The full-screen break](docs/07-takeover.png) |

## Where it runs

| Platform | Folder | State |
| --- | --- | --- |
| GNOME Shell 46 to 50 on Linux | `extension/` | Works. Tested on 46 (Ubuntu 24.04) and 50. Versions 47 to 49 are allowed but untested. |
| Windows 10 and 11 | `desktop/` | Written and type-checked, but never run on Windows. |
| macOS, KDE | none yet | [Help wanted](CONTRIBUTING.md). The timer is already written, see `core/`. |

## Install on GNOME

You need GNOME Shell 46 or newer, up to 50. Ubuntu 24.04 has 46. Check with `gnome-shell --version`.

```sh
git clone https://github.com/ahmedsabryfr/noodle.git
cd noodle
./install.sh
```

Then log out and log back in. GNOME on Wayland only finds a new extension at login. After that, turn him on:

```sh
gnome-extensions enable noodle@break-reminder
```

Noodle appears in the top bar and says hello a few seconds later.

**No git?** Each [release](https://github.com/ahmedsabryfr/noodle/releases) has `noodle-gnome.tar.gz`. Unpack it and run the `install.sh` inside. The steps after that are the same.

**To update,** run `git pull && ./install.sh`, then log out and back in.

**To remove,** run `./install.sh --uninstall`.

[INSTALL.md](INSTALL.md) is the longer guide. It covers a second machine, moving your settings and history across, and what to do when something does not work.

## Install on Windows

Each [release](https://github.com/ahmedsabryfr/noodle/releases) has a `Noodle_..._x64-setup.exe`. It is unsigned, so SmartScreen will warn you. Nobody has run this build on Windows yet, so expect bugs. [desktop/README.md](desktop/README.md) lists what is most likely to break.

## How the code is laid out

| Folder | What is in it |
| --- | --- |
| `core/` | The timer, the stats and every line Noodle says. Plain JavaScript with no platform code. [core/README.md](core/README.md) explains how to build an app on it. |
| `extension/` | The GNOME Shell extension. |
| `desktop/` | The Windows app, built with Tauri 2. |
| `tests/` | Tests for the core, and a script that walks the extension through every state in a headless GNOME Shell. |
| `design/` | The screen designs as HTML. |
| `tools/` | Scripts that draw Noodle's poses and build the release package. |
| `video/`, `video-collage/` | The launch videos, rendered from code. |

## Tests

The core tests need only gjs.

```sh
for t in engine stats app look; do gjs -m tests/$t.test.js; done
```

The same tests run on every push. See [CONTRIBUTING.md](CONTRIBUTING.md) for the headless acceptance run.

## Releases

Pushing a tag makes a release with the GNOME package and the Windows installer.

```sh
git tag v0.2.0
git push origin v0.2.0
```

## Credits

The fonts are Fredoka and Nunito, both under the SIL Open Font License.
