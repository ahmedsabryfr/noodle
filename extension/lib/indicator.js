// Noodle in the top bar, and the popover that hangs from him.
// What he shows for a given moment comes from core/look.js, so every desktop draws the same Noodle.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {Noodle} from './noodle.js';
import {quipFor} from '../core/copy.js';
import {barState, headline} from '../core/look.js';
import {button, ceilMin, hbox, label, spacer, text, vbox} from './ui.js';

const STATES = ['fresh', 'warn', 'due', 'late', 'held', 'brk', 'eye'];

export const Indicator = GObject.registerClass(
class NoodleIndicator extends PanelMenu.Button {
    _init(assetsDir, actions) {
        super._init(1.0, 'Noodle');
        this._assets = assetsDir;
        this._actions = actions;
        this._cls = null;
        this._eyeUntil = 0;

        this._box = hbox('noodle-ind');
        this._mini = new Noodle(assetsDir, 'mini-upright', 26, {blink: false, breathe: false});
        this._mini.actor.y_align = Clutter.ActorAlign.CENTER;
        this._text = label('', 'noodle-ind-text');
        this._box.add_child(this._mini.actor);
        this._box.add_child(this._text);
        this.add_child(this._box);

        this._buildPopover();
        this.menu.connect('open-state-changed', (_m, open) => {
            if (open && this._last)
                this._fillPopover(this._last.v, this._last.day);
        });
    }

    // The eye break counts down in the bar too, so the toast can be left alone.
    eye(seconds, now) {
        this._eyeUntil = now + seconds * 1000;
    }

    wiggle() {
        this._mini.setPose('mini-upright');
        this._mini.wiggle();
        this._wiggling = true;
        if (this._wiggleId)
            GLib.source_remove(this._wiggleId);
        this._wiggleId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1400, () => {
            this._wiggling = false;
            this._wiggleId = 0;
            return GLib.SOURCE_REMOVE;
        });
    }

    // v: engine view plus `now`. day: {taken, total, water, waterGoal, streak}
    update(v, day) {
        this._last = {v, day};
        const s = barState(v);
        const eyeLeft = v.mode === 'work' && !v.paused && s.cls === 'fresh' && this._eyeUntil > v.now
            ? Math.ceil((this._eyeUntil - v.now) / 1000) : 0;
        if (!this._wiggling)
            this._mini.setPose(`mini-${s.pose}`);
        this._text.text = eyeLeft ? `eyes ${eyeLeft}` : s.text;

        // What a screen reader says for the button: the popover headline, in words.
        const h = headline(v);
        const spoken = `Noodle. ${h.title.replace('\n', ' ')}. ${h.kicker.toLowerCase()}`;
        if (spoken !== this.accessible_name)
            this.accessible_name = spoken;

        const cls = eyeLeft ? 'eye' : v.ceiling ? 'warn' : s.cls;
        if (cls !== this._cls) {
            for (const c of STATES)
                this._box.remove_style_class_name(`noodle-ind-${c}`);
            this._box.add_style_class_name(`noodle-ind-${cls}`);
            this._cls = cls;
            this._box.remove_all_transitions();
            this._box.opacity = 255;
            if ((cls === 'warn' || cls === 'late') && St.Settings.get().enable_animations) {
                this._box.ease({
                    opacity: 150, duration: cls === 'late' ? 450 : 1200,
                    mode: Clutter.AnimationMode.EASE_IN_OUT_SINE, autoReverse: true, repeatCount: -1,
                });
            }
        }
        if (this.menu.isOpen)
            this._fillPopover(v, day);
    }

    _buildPopover() {
        this.menu.box.add_style_class_name('noodle-pop');
        const item = new PopupMenu.PopupBaseMenuItem({reactive: false, can_focus: false, style_class: 'noodle-pop-item'});
        const root = vbox('noodle-pop-root', {x_expand: true});
        item.add_child(root);
        this.menu.addMenuItem(item);

        // Noodle and the headline
        const head = hbox('noodle-pop-head');
        this._big = new Noodle(this._assets, 'upright', 104);
        head.add_child(this._big.actor);
        const col = vbox('noodle-pop-headcol', {x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        this._kicker = label('', 'noodle-kicker');
        this._title = text('', 'noodle-pop-title');
        this._quip = text('', 'noodle-pop-quip');
        col.add_child(this._kicker);
        col.add_child(this._title);
        col.add_child(this._quip);
        head.add_child(col);
        root.add_child(head);

        // the cycle
        this._cycle = vbox('noodle-cycle-box');
        this._bar = new St.DrawingArea({style_class: 'noodle-cycle', x_expand: true});
        this._bar.connect('repaint', a => this._paintCycle(a));
        this._cycle.add_child(this._bar);
        const labels = hbox('noodle-cycle-labels');
        this._barLeft = label('', 'noodle-dim');
        this._barRight = label('', 'noodle-dim');
        labels.add_child(this._barLeft);
        labels.add_child(spacer());
        labels.add_child(this._barRight);
        this._cycle.add_child(labels);
        root.add_child(this._cycle);

        // today. Every tile has the same two rows, so the captions line up.
        const tiles = hbox('noodle-tiles');
        const tile = (caption, extra = null) => {
            const t = vbox('noodle-tile', {x_expand: true});
            const top = hbox('noodle-tile-top');
            const big = label('', 'noodle-tile-big');
            top.add_child(big);
            if (extra) {
                top.add_child(spacer());
                top.add_child(extra);
            }
            t.add_child(top);
            t.add_child(label(caption, 'noodle-tile-cap'));
            tiles.add_child(t);
            return big;
        };
        this._tMoves = tile('move breaks');
        const plus = button('+1', 'noodle-chip-btn noodle-chip-small', () => this._actions.water(), {y_align: Clutter.ActorAlign.CENTER});
        plus.accessible_name = 'I drank a glass of water';
        this._tWater = tile('glasses', plus);
        this._tStreak = tile('streak');
        root.add_child(tiles);

        // the main action
        this._go = button("Break now, I'm standing", 'noodle-go', () => this._act('startBreak'), {x_expand: true});
        root.add_child(this._go);

        // rows
        const rows = vbox('noodle-rows');
        const row = (icon, title, cb) => {
            const box = hbox('noodle-row-box', {x_expand: true, x_align: Clutter.ActorAlign.FILL});
            box.add_child(new St.Icon({icon_name: icon, style_class: 'noodle-row-icon'}));
            const t = label(title, 'noodle-row-title');
            box.add_child(t);
            box.add_child(spacer());
            const hint = label('', 'noodle-dim');
            box.add_child(hint);
            const b = button(box, 'noodle-row', cb, {x_expand: true});
            b.accessible_name = title;
            rows.add_child(b);
            return {b, t, hint, box};
        };
        this._rSnooze = row('alarm-symbolic', 'Snooze', () => this._act('snooze'));
        this._rSkip = row('media-skip-forward-symbolic', 'Skip this one', () => this._act('skip'));

        this._rHold = hbox('noodle-row noodle-row-box noodle-row-static');
        this._rHold.add_child(new St.Icon({icon_name: 'audio-headphones-symbolic', style_class: 'noodle-row-icon'}));
        this._holdTitle = label("Hold, I'm in a meeting", 'noodle-row-title');
        this._rHold.add_child(this._holdTitle);
        this._rHold.add_child(spacer());
        this._holdHint = label('', 'noodle-dim');
        this._rHold.add_child(this._holdHint);
        this._hold30 = button('30 min', 'noodle-chip-btn', () => this._act('hold', 30));
        this._hold60 = button('60 min', 'noodle-chip-btn', () => this._act('hold', 60));
        this._holdOff = button('Release', 'noodle-chip-btn', () => this._act('releaseHold'));
        this._hold30.accessible_name = 'Hold the break for 30 minutes';
        this._hold60.accessible_name = 'Hold the break for 60 minutes';
        this._holdOff.accessible_name = 'Release the hold';
        this._rHold.add_child(this._hold30);
        this._rHold.add_child(this._hold60);
        this._rHold.add_child(this._holdOff);
        rows.add_child(this._rHold);

        this._rPause = row('weather-clear-night-symbolic', 'Done for today', () => this._act(this._paused ? 'resume' : 'pause'));

        row('utilities-system-monitor-symbolic', "Today's stats", () => this._act('openStats'));
        row('emblem-system-symbolic', 'Settings', () => this._act('openSettings'));
        root.add_child(rows);
    }

    _act(name, arg) {
        this.menu.close();
        this._actions[name](arg);
    }

    _fillPopover(v, day) {
        const s = barState(v);
        const h = headline(v);
        const seed = Math.floor(v.now / 600000);
        this._big.setPose(s.pose);
        this._quip.text = quipFor(s.quip, seed);
        this._kicker.text = h.kicker;
        this._title.text = h.title;

        this._progress = v.progress;
        this._cfgView = v.cfg;
        this._cycle.visible = !v.paused;
        this._bar.queue_repaint();
        this._barLeft.text = v.cfg.eyeEnabled ? `eyes every ${v.cfg.eyeEveryMin} min` : 'eye breaks off';
        this._barRight.text = `move, ${v.cfg.moveMin} min`;

        this._tMoves.text = day.total > 0 ? `${day.taken} of ${day.total}` : 'none yet';
        this._tWater.text = `${day.water} of ${day.waterGoal}`;
        this._tStreak.text = day.streak === 1 ? '1 day' : `${day.streak} days`;

        const working = v.mode === 'work' && !v.paused;
        const due = working && v.leftMs <= 0 && !v.heldDue;
        this._go.visible = working;
        this._go.label = due ? "Start the break, I'm standing" : "Break now, I'm standing";
        this._rSnooze.b.visible = v.canSnooze;
        this._rSnooze.t.text = `Snooze ${v.cfg.snoozeMin} min`;
        this._rSnooze.hint.text = v.snoozesLeft === 1 ? 'last one this break' : `${v.snoozesLeft} left this break`;
        this._rSkip.b.visible = due && !v.snoozedUntil;
        this._rSkip.hint.text = 'goes on your record';

        // The hold is once per cycle. Say so instead of making the row vanish.
        const holding = v.holdLeftMs > 0;
        this._rHold.visible = working;
        this._holdTitle.text = holding ? `Holding, ${ceilMin(v.holdLeftMs)} min left`
            : v.canHold ? "Hold, I'm in a meeting" : 'Hold used this cycle';
        this._hold30.visible = this._hold60.visible = !holding && v.canHold;
        this._holdOff.visible = holding;
        this._holdHint.text = !holding && !v.canHold ? 'back after the break' : '';
        this._rHold.opacity = holding || v.canHold ? 255 : 150;

        this._paused = v.paused;
        this._rPause.b.visible = v.paused || v.canPause;
        this._rPause.t.text = v.paused ? 'Back on duty' : 'Done for today';
        this._rPause.hint.text = v.paused ? 'start a fresh cycle' : 'pause till tomorrow';
        this._rPause.b.accessible_name = this._rPause.t.text;
    }

    _paintCycle(area) {
        const cr = area.get_context();
        const [w, h] = area.get_surface_size();
        const c = this._cfgView;
        if (!c) {
            cr.$dispose();
            return;
        }
        const total = c.moveEveryMin + c.moveMin;
        const r = 7, y = h / 2 - r, bw = w;
        const pill = (x0, x1, yy, rr) => {
            cr.newSubPath();
            cr.arc(x0 + rr, yy + rr, rr, Math.PI / 2, Math.PI * 1.5);
            cr.arc(x1 - rr, yy + rr, rr, Math.PI * 1.5, Math.PI / 2);
            cr.closePath();
        };
        // track
        pill(0, bw, y, r);
        cr.setSourceRGBA(0.1, 0.03, 0.08, 0.75);
        cr.fill();
        // the move break at the end, mint
        const mx = bw * c.moveEveryMin / total;
        cr.save();
        pill(0, bw, y, r);
        cr.clip();
        cr.rectangle(mx, y, bw - mx, r * 2);
        cr.setSourceRGBA(0.494, 0.941, 0.769, 0.55);
        cr.fill();
        cr.restore();
        // progress, pasta
        const px = Math.max(r * 2, bw * (this._progress ?? 0));
        pill(0, px, y, r);
        cr.setSourceRGB(1, 0.788, 0.361);
        cr.fill();
        // eye breaks
        if (c.eyeEnabled) {
            for (let m = c.eyeEveryMin; m <= c.moveEveryMin - 1; m += c.eyeEveryMin) {
                const ex = bw * m / total;
                const done = ex <= px;
                cr.arc(ex, h / 2, 5.5, 0, Math.PI * 2);
                cr.setSourceRGB(...(done ? [0.29, 0.1, 0.08] : [0.56, 0.84, 1]));
                cr.fill();
                cr.arc(ex, h / 2, 2.6, 0, Math.PI * 2);
                cr.setSourceRGB(...(done ? [1, 0.788, 0.361] : [0.14, 0.07, 0.12]));
                cr.fill();
            }
        }
        cr.$dispose();
    }

    destroy() {
        if (this._wiggleId)
            GLib.source_remove(this._wiggleId);
        this._wiggleId = 0;
        this._mini.destroy();
        this._big.destroy();
        super.destroy();
    }
});
