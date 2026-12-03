// Everything that appears over your work short of the takeover:
// the nudge, the nag, the pressure level, the eye break toast.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Level} from '../core/engine.js';
import {Noodle} from './noodle.js';
import * as Copy from '../core/copy.js';
import {button, hbox, label, mmss, text, vbox} from './ui.js';

const DESAT = 'noodle-desaturate';
const NUDGE_SECONDS = 20;

export class Cards {
    constructor(assetsDir, actions) {
        this._assets = assetsDir;
        this._actions = actions;
        this._actors = [];     // everything owned by the current level
        this._noodles = [];
        this._shown = 0;       // level currently on screen
        this._dismissed = 0;   // level the user let time out
        this._toast = null;
        this._round = 0;       // which line of copy to use, moves on with every break
    }

    // ---- placement

    _panelBottom(monitor) {
        const box = Main.layoutManager.panelBox;
        return monitor.index === Main.layoutManager.primaryIndex ? box.y + box.height : monitor.y;
    }

    _add(actor, {tracked = true} = {}) {
        if (tracked)
            Main.layoutManager.addTopChrome(actor);
        else
            Main.layoutManager.uiGroup.add_child(actor);
        this._actors.push(actor);
        return actor;
    }

    _size(actor) {
        const [, w] = actor.get_preferred_width(-1);
        const [, h] = actor.get_preferred_height(w);
        return [w, h];
    }

    _underIndicator(actor, anchor) {
        const m = Main.layoutManager.primaryMonitor;
        const [w] = this._size(actor);
        let right = m.x + m.width - 12;
        if (anchor) {
            const [ax] = anchor.get_transformed_position();
            right = Math.min(right, ax + anchor.width + 30);
        }
        actor.set_position(Math.max(m.x + 12, Math.round(right - w)), this._panelBottom(m));
    }

    _dropIn(actor, fromY = -24) {
        if (!St.Settings.get().enable_animations)
            return;
        actor.opacity = 0;
        actor.translation_y = fromY;
        actor.ease({opacity: 255, translation_y: 0, duration: 380, mode: Clutter.AnimationMode.EASE_OUT_BACK});
    }

    _noodle(pose, height, opts) {
        const n = new Noodle(this._assets, pose, height, opts);
        this._noodles.push(n);
        return n;
    }

    // ---- the ladder

    // Called every second with the engine view. Shows what the level asks for.
    sync(v, day, anchor) {
        let want = 0;
        if (v.mode === 'work' && !v.heldDue && !v.away && v.level >= Level.NUDGE)
            want = v.level;
        if (want === 0)
            this._dismissed = 0;
        if (want === this._dismissed)
            want = 0;

        if (want !== this._shown) {
            this._clear();
            if (want)
                this._clearToast();
            this._shown = want;
            if (want === Level.NUDGE)
                this._showNudge(v, anchor);
            else if (want === Level.NAG)
                this._showNag(v, day);
            else if (want === Level.PRESSURE)
                this._showPressure(v, day);
        }
        if (this._shown === Level.PRESSURE)
            this._drain(); // windows opened since the last tick lose their colour too
        if (this._shown === Level.PRESSURE && this._counter) {
            const t = v.takeoverInMs === undefined ? 'No takeover set. Just this, forever.' : `Takeover in ${mmss(v.takeoverInMs)}`;
            for (const c of this._counter)
                c.text = t;
        }
    }

    // The colour drains out of the windows, one by one. Noodle and his card keep theirs.
    _drain() {
        for (const w of global.get_window_actors()) {
            if (w.get_effect(DESAT))
                continue;
            w.add_effect_with_name(DESAT, new Clutter.DesaturateEffect({factor: 0}));
            w.ease_property(`@effects.${DESAT}.factor`, 0.92, {duration: 6000, mode: Clutter.AnimationMode.EASE_IN_OUT_QUAD});
        }
    }

    _undrain() {
        for (const w of global.get_window_actors()) {
            w.remove_transition(`@effects.${DESAT}.factor`);
            w.remove_effect_by_name(DESAT);
        }
    }

    nextRound() {
        this._round++;
    }

    _showNudge(v, anchor) {
        const c = Copy.pick(v.debt ? Copy.owe : Copy.nudge, this._round);
        const root = hbox('noodle-nudge');
        const peek = this._noodle('peek', 124, {breathe: false});
        peek.actor.y_align = Clutter.ActorAlign.START;
        root.add_child(peek.actor);

        const card = vbox('noodle-card noodle-card-nudge');
        card.add_child(text(c.title, 'noodle-card-title'));
        card.add_child(text(Copy.fill(c.body, v.cfg), 'noodle-card-body'));
        const btns = hbox('noodle-card-btns');
        btns.add_child(button('Start break', 'noodle-go', () => this._actions.startBreak()));
        if (v.canSnooze) {
            const used = v.cfg.maxSnoozes - v.snoozesLeft + 1;
            btns.add_child(button(`${v.cfg.snoozeMin} more min  ·  ${used} of ${v.cfg.maxSnoozes}`, 'noodle-ghost', () => this._actions.snooze()));
        }
        card.add_child(btns);
        const fuse = new St.Widget({style_class: 'noodle-fuse', x_expand: true});
        fuse.set_pivot_point(0, 0.5);
        card.add_child(fuse);
        root.add_child(card);

        this._add(root);
        this._underIndicator(root, anchor);
        this._dropIn(root);
        fuse.ease({scale_x: 0, duration: NUDGE_SECONDS * 1000, mode: Clutter.AnimationMode.LINEAR});
        // Left alone for 20 seconds, the nudge goes away and counts as ignored.
        this._nudgeId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, NUDGE_SECONDS, () => {
            this._nudgeId = 0;
            this._dismissed = Level.NUDGE;
            this._clear();
            this._shown = 0;
            return GLib.SOURCE_REMOVE;
        });
    }

    _showNag(v, day) {
        const c = Copy.pick(Copy.nag, this._round);
        const overdue = Math.max(1, Math.floor(v.overdueMs / 60000));
        for (const m of Main.layoutManager.monitors) {
            const card = hbox('noodle-card noodle-card-nag');
            const knot = this._noodle('knot', 150);
            card.add_child(knot.actor);
            const col = vbox('noodle-card-col');
            col.add_child(label(`SECOND NOTICE · ${overdue} MIN OVERDUE`, 'noodle-kicker noodle-kicker-hot'));
            col.add_child(text(c.title, 'noodle-card-title noodle-card-title-big'));
            col.add_child(text(c.body, 'noodle-card-body'));
            const btns = hbox('noodle-card-btns');
            btns.add_child(button('Start break', 'noodle-go', () => this._actions.startBreak()));
            if (v.canSnooze)
                btns.add_child(button(`Last ${v.cfg.snoozeMin} min`, 'noodle-ghost', () => this._actions.snooze()));
            btns.add_child(button('Skip', 'noodle-bad', () => this._actions.skip()));
            col.add_child(btns);
            card.add_child(col);

            this._add(card);
            const [w] = this._size(card);
            card.set_position(m.x + m.width - w - 20, this._panelBottom(m) + 16);
            this._dropIn(card);
        }
        this._actions.sound('dialog-warning');
    }

    _showPressure(v, day) {
        const c = Copy.pick(Copy.pressure, this._round);
        this._counter = [];

        this._drain();

        for (const m of Main.layoutManager.monitors) {
            // A tomato glow along every edge of the screen. Four gradient strips, nothing in the middle.
            const glow = new St.Widget({reactive: false});
            glow.set_position(m.x, m.y);
            glow.set_size(m.width, m.height);
            const T = 110;
            for (const [side, x, y, w, h] of [
                ['top', 0, 0, m.width, T], ['bottom', 0, m.height - T, m.width, T],
                ['left', 0, 0, T, m.height], ['right', m.width - T, 0, T, m.height],
            ]) {
                const strip = new St.Widget({style_class: `noodle-glow-${side}`, reactive: false});
                strip.set_position(x, y);
                strip.set_size(w, h);
                glow.add_child(strip);
            }
            this._add(glow, {tracked: false});
            if (St.Settings.get().enable_animations) {
                glow.ease({
                    opacity: 90, duration: 900, mode: Clutter.AnimationMode.EASE_IN_OUT_SINE,
                    autoReverse: true, repeatCount: -1,
                });
            }

            const wrap = new St.Widget({style_class: 'noodle-pressure', layout_manager: new Clutter.BinLayout()});
            const drape = this._noodle('drape', 104, {blink: false, breathe: false});
            drape.actor.set({x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.START, x_expand: true, y_expand: true});
            const card = vbox('noodle-card noodle-card-pressure', {y_align: Clutter.ActorAlign.END, x_expand: true, y_expand: true});
            card.add_child(label(`LEVEL 4 OF 5 · ${Math.floor(v.overdueMs / 60000)} MIN OVERDUE`, 'noodle-kicker noodle-kicker-hot'));
            card.add_child(text(c.title, 'noodle-loud'));
            card.add_child(text(c.body, 'noodle-card-body'));
            const counter = label('', 'noodle-counter');
            this._counter.push(counter);
            card.add_child(counter);
            const btns = hbox('noodle-card-btns');
            btns.add_child(button('Start break', 'noodle-go', () => this._actions.startBreak()));
            const cost = day.streak > 1 ? `Skip, costs your ${day.streak} day streak` : 'Skip, goes on your record';
            btns.add_child(button(cost, 'noodle-bad', () => this._actions.skip()));
            card.add_child(btns);
            wrap.add_child(card);
            // added after the card so he lies across its top edge
            wrap.add_child(drape.actor);

            this._add(wrap);
            const [w, h] = this._size(wrap);
            wrap.set_position(m.x + Math.round((m.width - w) / 2), m.y + Math.round((m.height - h) / 2) - 40);
            this._dropIn(wrap, 30);
        }
        this._actions.sound('dialog-warning');
    }

    // ---- small things

    // A card with Noodle and two lines that nobody has to click. Used for the eye break
    // and for the one-liners after a break.
    toast(pose, title, body, seconds, anchor, {countdown = false} = {}) {
        this._clearToast();
        const root = hbox('noodle-card noodle-toast', {reactive: false});
        const n = new Noodle(this._assets, pose, 86);
        root.add_child(n.actor);
        const col = vbox('noodle-card-col', {y_align: Clutter.ActorAlign.CENTER});
        col.add_child(text(title, 'noodle-card-title'));
        if (body)
            col.add_child(text(body, 'noodle-card-body'));
        let count = null;
        if (countdown) {
            count = label(`${seconds} s`, 'noodle-toast-count');
            col.add_child(count);
        }
        root.add_child(col);

        Main.layoutManager.uiGroup.add_child(root);
        this._underIndicator(root, anchor);
        root.y += 10;
        this._dropIn(root);

        let left = seconds;
        const id = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
            left--;
            if (count)
                count.text = left > 0 ? `${left} s` : 'Done. Back to it.';
            if (left > -1)
                return GLib.SOURCE_CONTINUE;
            this._clearToast();
            return GLib.SOURCE_REMOVE;
        });
        this._toast = {root, n, id};
    }

    eye(seconds, anchor) {
        if (this._shown >= Level.NAG)
            return;
        const c = Copy.pick(Copy.eye, Math.floor(Date.now() / 60000));
        this.toast('question', c.title, c.body, seconds, anchor, {countdown: true});
    }

    _clearToast() {
        if (!this._toast)
            return;
        const t = this._toast;
        this._toast = null;
        GLib.source_remove(t.id);
        t.n.destroy();
        t.root.destroy();
    }

    _clear() {
        if (this._nudgeId) {
            GLib.source_remove(this._nudgeId);
            this._nudgeId = 0;
        }
        this._undrain();
        this._counter = null;
        for (const n of this._noodles)
            n.destroy();
        this._noodles = [];
        for (const a of this._actors)
            a.destroy();
        this._actors = [];
    }

    hide() {
        this._clear();
        this._shown = 0;
    }

    destroy() {
        this._clear();
        this._clearToast();
    }
}
