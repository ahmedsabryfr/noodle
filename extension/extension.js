// Noodle: a break reminder that lives in the top bar.
// This file only wires things together. The rhythm is in core/engine.js.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {App} from './core/app.js';
import * as Copy from './core/copy.js';
import {Cards} from './lib/cards.js';
import {Indicator} from './lib/indicator.js';
import {Sensors} from './lib/sensors.js';
import {FileStorage} from './lib/storage.js';
import {Takeover} from './lib/takeover.js';

const INTRO_DELAY_SEC = 3;  // let the bar settle before he says hello
const INTRO_SEC = 14;

const DBUS_PATH = '/org/gnome/Shell/Extensions/Noodle';
const DBUS_XML = `<node>
  <interface name="org.gnome.Shell.Extensions.Noodle">
    <method name="Status"><arg type="s" direction="out"/></method>
    <method name="BreakNow"/>
    <method name="Snooze"/>
    <method name="Skip"/>
    <method name="Water"/>
    <method name="Hold"><arg type="i" direction="in" name="minutes"/></method>
    <method name="Debug"><arg type="s" direction="in" name="command"/><arg type="s" direction="out"/></method>
  </interface>
</node>`;

// settings key -> engine config name
const KEYS = {
    'move-every-min': 'moveEveryMin', 'move-min': 'moveMin', 'eye-enabled': 'eyeEnabled', 'eye-every-min': 'eyeEveryMin',
    'eye-sec': 'eyeSec', 'posture-enabled': 'postureEnabled', 'heads-up-min': 'headsUpMin', 'nag-after-min': 'nagAfterMin',
    'pressure-after-min': 'pressureAfterMin', 'takeover-enabled': 'takeoverEnabled', 'takeover-after-min': 'takeoverAfterMin',
    'snooze-min': 'snoozeMin', 'max-snoozes': 'maxSnoozes',
};

export default class NoodleExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._assets = `${this.path}/core/assets`;
        this._warp = 0;
        this._idleOverride = null;

        this._sensors = new Sensors(this._settings);
        this._app = new App({
            storage: new FileStorage(),
            sense: () => ({quietReasons: this._sensors.reasons(), idleMs: this._idleOverride ?? this._sensors.idleMs}),
            clock: () => Date.now() + this._warp,
            config: this._cfg(),
            waterGoal: this._settings.get_int('water-goal'),
        });
        this._settingsId = this._settings.connect('changed', () => {
            this._app.setConfig(this._cfg());
            this._app.waterGoal = this._settings.get_int('water-goal');
        });

        const app = this._app;
        // Each action that changes the plan gets a one-liner back, so a click never goes unanswered.
        const actions = {
            startBreak: () => app.startBreak(),
            snooze: () => {
                const before = app.view().snoozesLeft;
                app.snooze();
                if (app.view().snoozesLeft < before)
                    this._said('slump', Copy.said.snoozed(app.engine.cfg.snoozeMin));
            },
            skip: () => app.skip(),
            hold: minutes => {
                app.hold(minutes);
                if (app.view().holdLeftMs > 0)
                    this._said('held', Copy.said.held(minutes));
            },
            releaseHold: () => {
                app.releaseHold();
                this._said('upright', Copy.said.released);
            },
            pause: () => {
                app.pause();
                if (app.view().paused)
                    this._said('puddle', Copy.said.paused, Copy.said.pausedBody);
            },
            resume: () => {
                app.resume();
                this._said('upright', Copy.said.resumed);
            },
            leaveBreak: () => app.leaveBreak(),
            water: () => {
                const before = app.day().water;
                app.water();
                const day = app.day();
                if (before < day.waterGoal && day.water >= day.waterGoal && app.view().mode === 'work')
                    this._cards?.toast('stretch', Copy.said.waterGoal(day.water), null, 5, this._indicator);
            },
            sound: name => this._sound(name),
            openStats: () => this._openPrefs('stats'),
            openSettings: () => this._openPrefs('settings'),
        };
        this._actions = actions;
        this._cards = new Cards(this._assets, actions);
        this._indicator = new Indicator(this._assets, actions);
        // The shell can tear the panel down before disable() runs (at shutdown). A tick after
        // that must not touch the dead indicator, so forget it the moment it goes.
        this._indicator.connect('destroy', () => {
            this._indicator = null;
        });
        Main.panel.addToStatusArea(this.uuid, this._indicator, 0, 'right');

        app.connect((name, data) => this._onApp(name, data));

        this._dbus = Gio.DBusExportedObject.wrapJSObject(DBUS_XML, this);
        this._dbus.export(Gio.DBus.session, DBUS_PATH);

        // Locked in the middle of a break and back within minutes: start() reopens the break.
        app.start();
        this._tickId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
            this._app.tick();
            return GLib.SOURCE_CONTINUE;
        });

        // First run: he says hello once, pointing at himself.
        this._introId = 0;
        if (!this._settings.get_boolean('intro-shown')) {
            this._introId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, INTRO_DELAY_SEC, () => {
                this._introId = 0;
                this._intro();
                return GLib.SOURCE_REMOVE;
            });
        }
    }

    _intro() {
        if (this._app.view().mode !== 'work')
            return;
        this._settings.set_boolean('intro-shown', true);
        this._cards.toast('upright', Copy.intro.title, Copy.fill(Copy.intro.body, this._app.engine.cfg), INTRO_SEC, this._indicator);
    }

    // A short line after an action. Off with the feedback-toasts setting.
    _said(pose, title, body = null) {
        if (this._settings.get_boolean('feedback-toasts'))
            this._cards?.toast(pose, title, body, 4, this._indicator);
    }

    disable() {
        // Runs when the screen locks too. The saved state lets the timer carry on after unlock,
        // and a lock of 5 minutes or more is counted as a break.
        this._app.stop();
        GLib.source_remove(this._tickId);
        this._tickId = 0;
        if (this._introId)
            GLib.source_remove(this._introId);
        this._introId = 0;
        this._dbus.unexport();
        this._dbus = null;
        this._settings.disconnect(this._settingsId);
        this._takeover?.destroy();
        this._takeover = null;
        this._fadingTakeover?.destroy();
        this._fadingTakeover = null;
        this._cards.destroy();
        this._cards = null;
        this._indicator?.destroy();
        this._indicator = null;
        this._sensors.destroy();
        this._sensors = null;
        this._app = null;
        this._settings = null;
    }

    // ---- plumbing

    _cfg() {
        const c = {};
        for (const [key, name] of Object.entries(KEYS)) {
            const v = this._settings.get_value(key);
            c[name] = v.get_type_string() === 'b' ? v.get_boolean() : v.get_int32();
        }
        return c;
    }

    _render() {
        if (!this._indicator)
            return;
        const v = this._app.view();
        const day = this._app.day();
        this._indicator.update(v, day);
        this._cards.sync(v, day, this._indicator);
        this._takeover?.update(v, day);
    }

    _onApp(name, data) {
        switch (name) {
        case 'update':
            this._render();
            break;
        case 'eye':
            this._cards?.eye(data.seconds, this._indicator);
            this._indicator?.eye(data.seconds, this._app.view().now);
            break;
        case 'posture':
            this._indicator?.wiggle();
            break;
        case 'break-start': {
            this._cards.hide();
            this._cards.clearToast(); // an eye break toast has no business on top of the break
            const ctx = {...data, cfg: this._app.engine.cfg};
            this._takeover?.destroy();
            this._takeover = new Takeover(this._assets, this._actions, ctx, this._app.view(), this._app.day());
            if (data.forced)
                this._sound('dialog-warning'); // 'complete' is saved for the end of the break
            break;
        }
        case 'fold':
            this._closeTakeover();
            break;
        case 'break-end': {
            const seed = this._app.view().now / 1000;
            this._closeTakeover();
            this._cards.hide();
            this._cards.nextRound();
            if (data.result === 'taken') {
                this._cards.toast('stretch', Copy.pick(Copy.ended.taken, seed), null, 5, this._indicator);
                this._sound('complete'); // you are standing somewhere else: tell your ears it is over
            } else if (data.result === 'skipped') {
                this._cards.toast('puddle', Copy.pick(Copy.ended.skipped, seed), null, 5, this._indicator);
            } else if (data.result === 'cancelled') {
                this._cards.toast('upright', Copy.pick(Copy.ended.cancelled, seed), null, 4, this._indicator);
            }
            break;
        }
        case 'welcome-back':
            this._cards?.toast('stretch', Copy.ended.away[0], null, 5, this._indicator);
            break;
        }
    }

    // Fades the break screen out. Kept until it is gone so disable() can still destroy it.
    _closeTakeover() {
        if (!this._takeover)
            return;
        this._fadingTakeover?.destroy();
        this._fadingTakeover = this._takeover;
        this._takeover = null;
        this._fadingTakeover.close();
    }

    _sound(name) {
        if (this._settings.get_boolean('sounds'))
            global.display.get_sound_player().play_from_theme(name, 'Noodle', null);
    }

    _openPrefs(page) {
        this._settings.set_string('prefs-page', page);
        // Already open: raise it (prefs.js follows prefs-page). Asking the host again leaves a
        // D-Bus call hanging that rejects, uncaught, when the shell stops.
        const open = global.display.list_all_windows().find(w =>
            w.get_title() === this.metadata.name &&
            [w.get_gtk_application_id(), w.get_wm_class()].includes('org.gnome.Shell.Extensions'));
        if (open)
            Main.activateWindow(open);
        else
            this.openPreferences();
    }

    // ---- D-Bus: `gdbus call --session -d org.gnome.Shell -o /org/gnome/Shell/Extensions/Noodle -m org.gnome.Shell.Extensions.Noodle.Status`

    Status() {
        return JSON.stringify(this._app.status());
    }

    BreakNow() {
        this._actions.startBreak();
    }

    Snooze() {
        this._actions.snooze();
    }

    Skip() {
        this._actions.skip();
    }

    Water() {
        this._actions.water();
    }

    Hold(minutes) {
        this._actions.hold(minutes);
    }

    // Test hooks, off unless the `debug` setting is on.
    Debug(command) {
        if (!this._settings.get_boolean('debug'))
            return 'debug is off';
        const [cmd, ...args] = command.trim().split(/\s+/);
        switch (cmd) {
        case 'warp': {
            // Move the clock forward in steps, so every level in between gets its turn.
            let left = Number(args[0]) * 1000;
            const step = Number(args[1] ?? 20) * 1000;
            while (left > 0) {
                const d = Math.min(step, left);
                this._warp += d;
                left -= d;
                this._app.step();
            }
            this._app.refresh();
            break;
        }
        case 'idle':
            this._idleOverride = args[0] === 'real' ? null : Number(args[0]);
            break;
        case 'quiet':
            this._sensors.forced = args[0] === 'real' ? null : args[0] === 'none' ? [] : args[0].split(',');
            break;
        case 'reset': {
            this._takeover?.destroy();
            this._takeover = null;
            this._cards.hide();
            this._app.reset();
            break;
        }
        case 'overview':
            Main.overview[args[0] === 'show' ? 'show' : 'hide']();
            break;
        case 'menu':
            this._indicator.menu[args[0] === 'close' ? 'close' : 'open']();
            break;
        case 'eye':
            this._cards.eye(this._app.engine.cfg.eyeSec, this._indicator);
            break;
        case 'untoast':
            this._cards.clearToast();
            break;
        case 'intro':
            this._intro();
            break;
        case 'pause':
            this._actions.pause();
            break;
        case 'resume':
            this._actions.resume();
            break;
        case 'hold':
            this._actions.hold(Number(args[0] ?? 30));
            break;
        case 'prefs':
            this._openPrefs(args[0] ?? 'settings');
            break;
        case 'posture':
            this._indicator.wiggle();
            break;
        case 'leave':
            this._actions.leaveBreak();
            break;
        case 'keys':
            for (let i = 0; i < Number(args[0]); i++)
                this._takeover?._onKey({get_key_symbol: () => 97}, true);
            break;
        case 'shot': {
            const stream = Gio.File.new_for_path(args.join(' ')).replace(null, false, Gio.FileCreateFlags.NONE, null);
            new Shell.Screenshot().screenshot(false, stream, (o, res) => {
                try {
                    o.screenshot_finish(res);
                } catch (e) {
                    console.error(`Noodle: screenshot failed: ${e.message}`);
                }
                stream.close(null);
            });
            break;
        }
        default:
            return `unknown command: ${cmd}`;
        }
        return 'ok';
    }
}
