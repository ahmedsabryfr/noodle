# Contributing

Noodle is split so that a new platform is a new folder, not a rewrite. The timer, the stats and the words all live in `core/`. A platform only senses, stores and draws.

## Ways to help

- **Build Noodle for another desktop.** macOS and KDE have nothing yet. Start with [core/README.md](core/README.md), section "Adding a platform".
- **Run the Windows build and report what breaks.** It has never run on Windows. [desktop/README.md](desktop/README.md) lists the parts most likely to need work.
- **Fix a bug or polish the GNOME extension.**

## Rules that keep the platforms the same

1. Do not change how the timer behaves from inside a platform. Change `core/` and its tests, so every platform gets the change.
2. Every line Noodle says lives in `core/copy.js`.
3. `core/` has no dependencies and no platform imports. It must run unchanged in gjs, Node and a browser.

## Running the tests

The core tests need only gjs:

```sh
for t in engine stats app look; do gjs -m tests/$t.test.js; done
```

The acceptance run needs GNOME Shell and Node. It starts a headless shell, walks Noodle through every state, and saves a screenshot of each one. It does not touch your real session.

```sh
tests/acceptance.sh /tmp/noodle-accept
```

Noodle supports GNOME Shell 46 to 50, so a change has to work on the oldest one too. This runs the same walk on GNOME 46 inside Docker (the image is about 1.3 GB):

```sh
tests/gnome46/run.sh /tmp/noodle-46
```

The Windows app has its own checks that run in a browser on any OS. See "Mock mode" in [desktop/README.md](desktop/README.md).

## Trying your change in a real session

```sh
./install.sh
```

Then log out and back in. GNOME on Wayland cannot reload an extension's code while you are logged in.

## Pull requests

- Keep each pull request to one change.
- Add or update a test when you change `core/`.
- The Tests workflow has to pass.

## Releases

A maintainer pushes a tag like `v0.2.0`. The Release workflow runs the tests, builds `noodle-gnome.tar.gz` and the Windows installer, and publishes them.
