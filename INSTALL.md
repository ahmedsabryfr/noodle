# Installing Noodle on another machine

This is the full guide for the GNOME version. The short version is in the [README](README.md).

## Before you start

- **GNOME Shell 50.** Run `gnome-shell --version`. On any other version `install.sh` warns you, and GNOME will probably refuse to load the extension.
- **Access to the repo.** While the repo is private, the new machine has to be signed in to GitHub. The easiest way is the GitHub CLI: install `gh`, then run `gh auth login` once.

## Step 1: get the code

Pick one.

**With git.** Use this if you want updates with one command later.

```sh
gh repo clone ahmedsabryfr/noodle ~/noodle
cd ~/noodle
```

**From a release.** Use this if you only want to install it.

```sh
cd ~
gh release download --repo ahmedsabryfr/noodle --pattern noodle-gnome.tar.gz
tar -xzf noodle-gnome.tar.gz
cd noodle-gnome
```

## Step 2: install

```sh
./install.sh
```

This copies two fonts to `~/.local/share/fonts/noodle` and the extension to `~/.local/share/gnome-shell/extensions/noodle@break-reminder`. It needs no root password.

## Step 3: log out and back in

GNOME on Wayland only finds a new extension at login. There is no way around this.

## Step 4: turn him on

```sh
gnome-extensions enable noodle@break-reminder
```

Noodle appears in the top bar. A few seconds later he introduces himself.

## Bring your settings and history (optional)

Do this if you want the new machine to match the old one.

**Settings.** On the old machine:

```sh
dconf dump /org/gnome/shell/extensions/noodle-break/ > noodle-settings.ini
```

Copy the file across, then on the new machine:

```sh
dconf load /org/gnome/shell/extensions/noodle-break/ < noodle-settings.ini
```

**History and streak.** Copy the folder `~/.local/share/noodle-break` from the old machine to the same place on the new one. Do it while Noodle is off on the new machine (`gnome-extensions disable noodle@break-reminder`), then turn him back on.

The two machines do not sync after this. Each one keeps its own history.

## Updating

With git:

```sh
cd ~/noodle
git pull
./install.sh
```

From a release: download and unpack the new `noodle-gnome.tar.gz`, then run its `install.sh`.

Either way, log out and back in so GNOME loads the new code. Your settings and history are kept.

## Removing

```sh
./install.sh --uninstall
```

This leaves your history in `~/.local/share/noodle-break`. Delete that folder too if you want it gone.

## If something does not work

| What you see | What to do |
| --- | --- |
| `gnome-extensions enable` says the extension does not exist | You have not logged out and back in since installing. |
| Noodle is not in the top bar after enabling | Run `gnome-extensions info noodle@break-reminder`. If the state is `OUT OF DATE`, your GNOME Shell is not version 50. If it is `ERROR`, see the next row. |
| The state is `ERROR` | Run `journalctl --user -b -g noodle` and open an issue with the output. |
| The text looks plain or the wrong size | The fonts did not load. Run `fc-list \| grep -i fredoka`. If it prints nothing, run `./install.sh` again and log out and back in. |
| `gh repo clone` fails with "not found" | The machine is not signed in. Run `gh auth login`. |
| Settings do not open | Run `gnome-extensions prefs noodle@break-reminder` in a terminal and read the error. |

## Windows

Download `Noodle_..._x64-setup.exe` from the [releases page](https://github.com/ahmedsabryfr/noodle/releases) and run it. It installs for your user only and is unsigned, so SmartScreen will warn you: choose "More info", then "Run anyway". This build has not been run on Windows yet. [desktop/README.md](desktop/README.md) lists what to watch for.
