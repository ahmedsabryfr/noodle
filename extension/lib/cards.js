// Everything that appears over your work short of the takeover:
// the nudge, the nag, the pressure level, the eye break toast and the one-liners.
import Cairo from 'cairo';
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
const FADE_MS = 180;
const GLOW = 120; // how far the pressure glow reaches in from each edge, in pixels

const animate = () => St.Settings.get().enable_animations;

export class Cards {
    constructor(assetsDir, actions) {
        this._assets = assetsDir;
        this._actions = actions;
        this._actors = [];     // everything owned by the current level
        this._fading = new Set(); // on their way out, destroyed when the fade ends or on disable
        this._shown = 0;       // level currently on screen
        this._dismissed = 0;   // level the user let time out
        this._toast = null;
        this._toastIdle = 0;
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

    // The x of the indicator's middle on the primary monitor, or null before it has been laid out.
    _anchorCenter(anchor) {
        if (!anchor || anchor.width === 0)
            return null;
        const [ax] = anchor.get_transformed_position();
        return ax + anchor.width / 2;
    }

    _underIndicator(actor, anchor) {
        const m = Main.layoutManager.primaryMonitor;
        const [w] = this._size(actor);
        let right = m.x + m.width - 12;
        const cx = this._anchorCenter(anchor);
        if (cx !== null)
            right = Math.min(right, cx + anchor.width / 2 + 30);
        actor.set_position(Math.max(m.x + 12, Math.round(right - w)), this._panelBottom(m));
    }

    _dropIn(actor, fromY = -24) {
        if (!animate())
            return;
        actor.opacity = 0;
        actor.translation_y = fromY;
        actor.ease({opacity: 255, translation_y: 0, duration: 380, mode: Clutter.AnimationMode.EASE_OUT_BACK});
    }

    // Leaves with a short fade instead of blinking out.
    _fadeAway(actor) {
        if (!animate() || !actor.mapped) {
            actor.destroy();
            return;
        }
        this._fading.add(actor);
        actor.remove_all_transitions();
        actor.reactive = false;
        actor.ease({
            opacity: 0, translation_y: -10, duration: FADE_MS, mode: Clutter.AnimationMode.EASE_IN_QUAD,
            onStopped: () => {
                // Not in the set any more means destroy() already took care of it.
                if (this._fading.delete(actor))
                    actor.destroy();
            },
        });
    }

    _noodle(pose, height, opts) {
        // Noodle stops his own timers when his actor is destroyed, so the cards only track actors.
        return new Noodle(this._assets, pose, height, opts);
    }

    _hint(str) {
        return label(str, 'noodle-dim noodle-card-hint');
    }

    // ---- the ladder

    // Called every second with the engine view. Shows what the level asks for.
    sync(v, day, anchor) {
        let want = 0;
        if (v.mode === 'work' && !v.paused && !v.heldDue && !v.away && v.level >= Level.NUDGE)
            want = v.level;
        if (want === 0)
            this._dismissed = 0;
        if (want === this._dismissed)
            want = 0;

        if (want !== this._shown) {
            this._clear();
            if (want)
                this.clearToast();
            this._shown = want;
            if (want === Level.NUDGE)
                this._showNudge(v, anchor);
            else if (want === Level.NAG)
                this._showNag(v, day);
            else if (want === Level.PRESSURE)
                this._showPressure(v, day);
        }
        if (this._shown === Level.NUDGE && this._letGo) {
            const left = Math.max(0, Math.ceil((this._nudgeEnds - GLib.get_monotonic_time()) / 1e6));
            this._letGo.text = Copy.cards.letGo(left);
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

    _startLabel(v) {
        return `Start break, ${v.cfg.moveMin} min`;
    }

    _showNudge(v, anchor) {
        const c = Copy.pick(v.debt ? Copy.owe : Copy.nudge, this._round);
        const root = hbox('noodle-nudge');

        const card = vbox('noodle-card noodle-card-nudge', {y_align: Clutter.ActorAlign.START});
        card.add_child(label(v.debt ? Copy.cards.oweKicker : Copy.cards.nudgeKicker(v.cfg.moveEveryMin), 'noodle-kicker'));
        card.add_child(text(c.title, 'noodle-card-title'));
        card.add_child(text(Copy.fill(c.body, v.cfg), 'noodle-card-body'));
        const btns = hbox('noodle-card-btns');
        btns.add_child(button(this._startLabel(v), 'noodle-go', () => this._actions.startBreak()));
        if (v.canSnooze)
            btns.add_child(button(Copy.cards.snoozeBtn(v.cfg.snoozeMin), 'noodle-ghost', () => this._actions.snooze()));
        card.add_child(btns);
        const foot = hbox('noodle-card-foot');
        this._letGo = this._hint(Copy.cards.letGo(NUDGE_SECONDS));
        foot.add_child(this._letGo);
        foot.add_child(new St.Widget({x_expand: true}));
        if (v.cfg.maxSnoozes > 0)
            foot.add_child(this._hint(Copy.cards.snoozesLeft(v.snoozesLeft)));
        card.add_child(foot);
        root.add_child(card);

        // He hangs straight down out of the bar, so the card sits beside him, not under him.
        const peek = this._noodle('peek', 124, {breathe: false});
        peek.actor.y_align = Clutter.ActorAlign.START;
        root.add_child(peek.actor);

        this._add(root);
        this._placeUnderNoodle(root, peek, anchor);
        this._dropIn(root);
        this._nudgeEnds = GLib.get_monotonic_time() + NUDGE_SECONDS * 1e6;
        // Left alone for 20 seconds, the nudge goes away and counts as ignored.
        this._nudgeId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, NUDGE_SECONDS, () => {
            this._nudgeId = 0;
            this._dismissed = Level.NUDGE;
            this._clear();
            this._shown = 0;
            return GLib.SOURCE_REMOVE;
        });
    }

    // Puts `root` so that the Noodle at its right edge hangs from the middle of the indicator.
    _placeUnderNoodle(root, noodle, anchor) {
        const m = Main.layoutManager.primaryMonitor;
        const [w] = this._size(root);
        const nw = noodle.width;
        const padRight = root.get_theme_node().get_padding(St.Side.RIGHT);
        const cx = this._anchorCenter(anchor) ?? m.x + m.width - 60;
        let x = Math.round(cx + nw / 2 + padRight - w);
        x = Math.max(m.x, Math.min(x, m.x + m.width - w));
        root.set_position(x, this._panelBottom(m));
    }

    _showNag(v, day) {
        const c = Copy.pick(Copy.nag, this._round);
        const overdue = Math.max(1, Math.floor(v.overdueMs / 60000));
        const many = Main.layoutManager.monitors.length > 1;
        for (const m of Main.layoutManager.monitors) {
            const card = hbox('noodle-card noodle-card-nag');
            const knot = this._noodle('knot', 150);
            card.add_child(knot.actor);
            const col = vbox('noodle-card-col');
            col.add_child(label(Copy.cards.nagKicker(overdue), 'noodle-kicker noodle-kicker-hot'));
            col.add_child(text(c.title, 'noodle-card-title noodle-card-title-big'));
            col.add_child(text(c.body, 'noodle-card-body'));
            const btns = hbox('noodle-card-btns');
            btns.add_child(button(this._startLabel(v), 'noodle-go', () => this._actions.startBreak()));
            if (v.canSnooze)
                btns.add_child(button(`Last ${v.cfg.snoozeMin} min`, 'noodle-ghost', () => this._actions.snooze()));
            btns.add_child(button('Skip', 'noodle-bad', () => this._actions.skip()));
            col.add_child(btns);
            if (many) {
                const foot = hbox('noodle-card-foot noodle-card-foot-line');
                foot.add_child(new St.Icon({icon_name: 'video-display-symbolic', style_class: 'noodle-foot-icon'}));
                foot.add_child(this._hint(Copy.cards.otherScreen));
                col.add_child(foot);
            }
            card.add_child(col);

            this._add(card);
            const [w] = this._size(card);
            card.set_position(m.x + m.width - w - 20, this._panelBottom(m) + 16);
            this._dropIn(card);
        }
        this._actions.sound('dialog-warning');
    }

    // A tomato glow that fades in from every edge. Drawn as nested rounded rings
    // so the corners blend instead of doubling up where two edges meet.
    _glow(m) {
        const area = new St.DrawingArea({reactive: false});
        area.set_position(m.x, m.y);
        area.set_size(m.width, m.height);
        area.connect('repaint', a => {
            const cr = a.get_context();
            const [w, h] = a.get_surface_size();
            const steps = 30, step = GLOW / steps;
            const rr = (d, r) => {
                cr.newSubPath();
                cr.arc(w - d - r, d + r, r, -Math.PI / 2, 0);
                cr.arc(w - d - r, h - d - r, r, 0, Math.PI / 2);
                cr.arc(d + r, h - d - r, r, Math.PI / 2, Math.PI);
                cr.arc(d + r, d + r, r, Math.PI, Math.PI * 1.5);
                cr.closePath();
            };
            cr.setFillRule(Cairo.FillRule.EVEN_ODD);
            for (let k = 0; k < steps; k++) {
                const t = 1 - k / steps;
                rr(k * step, k * step * 0.9);
                rr((k + 1) * step, (k + 1) * step * 0.9);
                cr.setSourceRGBA(1, 0.435, 0.38, 0.85 * t * t);
                cr.fill();
            }
            cr.$dispose();
        });
        return area;
    }

    _showPressure(v, day) {
        const c = Copy.pick(Copy.pressure, this._round);
        this._counter = [];

        this._drain();

        for (const m of Main.layoutManager.monitors) {
            const glow = this._glow(m);
            this._add(glow, {tracked: false});
            if (animate()) {
                glow.ease({
                    opacity: 110, duration: 900, mode: Clutter.AnimationMode.EASE_IN_OUT_SINE,
                    autoReverse: true, repeatCount: -1,
                });
            }

            const wrap = new St.Widget({style_class: 'noodle-pressure', layout_manager: new Clutter.BinLayout()});
            // He lies across the top of the card: head in front, tail tucked behind it.
            // Two copies of him, the front one clipped to his head end.
            const drape = () => {
                const d = this._noodle('drape', 104, {blink: false, breathe: false});
                d.actor.set({x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.START, x_expand: true, y_expand: true});
                return d;
            };
            const behind = drape();
            const front = drape();
            front.actor.set_clip(0, 0, Math.round(front.width * 0.3), 104);

            const card = vbox('noodle-card noodle-card-pressure', {y_align: Clutter.ActorAlign.END, x_expand: true, y_expand: true});
            card.add_child(label(`LEVEL 4 OF 5 · ${Math.floor(v.overdueMs / 60000)} MIN OVERDUE`, 'noodle-kicker noodle-kicker-hot'));
            card.add_child(text(c.title, 'noodle-loud'));
            card.add_child(text(c.body, 'noodle-card-body'));
            const counter = label('', 'noodle-counter');
            this._counter.push(counter);
            card.add_child(counter);
            const btns = hbox('noodle-card-btns');
            btns.add_child(button(this._startLabel(v), 'noodle-go', () => this._actions.startBreak()));
            const cost = day.streak > 1 ? `Skip, costs your ${day.streak} day streak` : 'Skip, goes on your record';
            btns.add_child(button(cost, 'noodle-bad', () => this._actions.skip()));
            card.add_child(btns);
            wrap.add_child(behind.actor);
            wrap.add_child(card);
            wrap.add_child(front.actor);

            this._add(wrap);
            const [w, h] = this._size(wrap);
            wrap.set_position(m.x + Math.round((m.width - w) / 2), m.y + Math.round((m.height - h) / 2) - 40);
            this._dropIn(wrap, 30);
        }
        this._actions.sound('dialog-warning');
    }

    // ---- small things

    // A card with Noodle and two lines that nobody has to click. Used for the eye break,
    // the one-liners after an action, and the hello on first run.
    // Built on the next idle: several can be asked for in one tick (an eye break and a nudge
    // after a suspend), and only the last one should ever reach the screen.
    toast(pose, title, body, seconds, anchor, opts = {}) {
        this.clearToast();
        this._toastIdle = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._toastIdle = 0;
            this._buildToast(pose, title, body, seconds, anchor, opts);
            return GLib.SOURCE_REMOVE;
        });
    }

    _buildToast(pose, title, body, seconds, anchor, {countdown = false, hint = null} = {}) {
        const root = hbox('noodle-card noodle-toast', {reactive: false});
        const n = this._noodle(pose, 86);
        root.add_child(n.actor);
        const col = vbox('noodle-card-col', {y_align: Clutter.ActorAlign.CENTER});
        col.add_child(text(title, 'noodle-card-title'));
        if (body)
            col.add_child(text(body, 'noodle-card-body'));
        let count = null;
        if (countdown || hint) {
            const foot = hbox('noodle-card-foot');
            if (countdown) {
                count = label(`${seconds} s`, 'noodle-toast-count');
                foot.add_child(count);
            }
            if (hint)
                foot.add_child(this._hint(hint));
            col.add_child(foot);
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
            this._toast.id = 0;
            this.clearToast();
            return GLib.SOURCE_REMOVE;
        });
        this._toast = {root, id};
    }

    eye(seconds, anchor) {
        if (this._shown >= Level.NAG)
            return;
        const c = Copy.pick(Copy.eye, Math.floor(Date.now() / 60000));
        this.toast('question', c.title, c.body, seconds, anchor, {countdown: true, hint: Copy.cards.eyeHint});
    }

    clearToast() {
        if (this._toastIdle) {
            GLib.source_remove(this._toastIdle);
            this._toastIdle = 0;
        }
        if (!this._toast)
            return;
        const t = this._toast;
        this._toast = null;
        if (t.id)
            GLib.source_remove(t.id);
        this._fadeAway(t.root);
    }

    _clear() {
        if (this._nudgeId) {
            GLib.source_remove(this._nudgeId);
            this._nudgeId = 0;
        }
        this._undrain();
        this._counter = null;
        this._letGo = null;
        for (const a of this._actors)
            this._fadeAway(a);
        this._actors = [];
    }

    hide() {
        this._clear();
        this._shown = 0;
    }

    destroy() {
        this._clear();
        this.clearToast();
        const fading = [...this._fading];
        this._fading.clear();
        for (const a of fading)
            a.destroy();
    }
}
