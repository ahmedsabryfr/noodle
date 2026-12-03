// Noodle in the top bar, and the popover that hangs from him.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {Level} from '../core/engine.js';
import {Noodle} from './noodle.js';
import {quipFor, REASON_LABEL} from '../core/copy.js';
import {button, ceilMin, hbox, label, mmss, spacer, text, vbox} from './ui.js';

const STATES = ['fresh', 'warn', 'due', 'late', 'held', 'brk'];

// What the bar shows for a given engine view: which Noodle, which words, which colours.
export function barState(v) {
    if (v.mode === 'break')
        return {cls: 'brk', pose: 'stretch', text: mmss(v.breakLeftMs), quip: 'brk'};
    if (v.heldDue)
        return {cls: 'held', pose: 'held', text: 'held', quip: 'held'};
    if (v.level >= Level.NAG)
        return {cls: 'late', pose: 'knot', text: `+${Math.max(1, Math.floor(v.overdueMs / 60000))}m`, quip: 'late'};
    if (v.level === Level.NUDGE)
        return {cls: 'due', pose: 'question', text: 'now', quip: 'due'};
    if (v.snoozedUntil)
        return {cls: 'warn', pose: 'slump', text: `zz ${ceilMin(v.snoozedUntil - v.now)}m`, quip: 'snoozed'};
    if (v.leftMs <= 0)
        return {cls: 'due', pose: 'question', text: 'now', quip: 'due'};
    const mins = `${ceilMin(v.leftMs)}m`;
    if (v.held)
        return {cls: 'held', pose: 'held', text: mins, quip: 'held'};
    if (v.level === Level.HEADSUP)
        return {cls: 'warn', pose: 'slump', text: mins, quip: 'headsUp'};
    if (v.workFraction < 0.45)
        return {cls: 'fresh', pose: 'upright', text: mins, quip: 'fresh'};
    if (v.workFraction < 0.8)
        return {cls: 'fresh', pose: 'lean', text: mins, quip: 'lean'};
    return {cls: 'fresh', pose: 'slump', text: mins, quip: 'slump'};
}

export const Indicator = GObject.registerClass(
class NoodleIndicator extends PanelMenu.Button {
    _init(assetsDir, actions) {
        super._init(1.0, 'Noodle');
        this._assets = assetsDir;
        this._actions = actions;
        this._cls = null;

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
        if (!this._wiggling)
            this._mini.setPose(`mini-${s.pose}`);
        this._text.text = s.text;

        const cls = v.ceiling ? 'warn' : s.cls;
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
        this._bar = new St.DrawingArea({style_class: 'noodle-cycle', x_expand: true});
        this._bar.connect('repaint', a => this._paintCycle(a));
        root.add_child(this._bar);
        this._barLabels = hbox('noodle-cycle-labels');
        this._barLeft = label('', 'noodle-dim');
        this._barRight = label('', 'noodle-dim');
        this._barLabels.add_child(this._barLeft);
        this._barLabels.add_child(spacer());
        this._barLabels.add_child(this._barRight);
        root.add_child(this._barLabels);

        // today
        const tiles = hbox('noodle-tiles');
        const tile = (caption, extra = null) => {
            const t = vbox('noodle-tile', {x_expand: true});
            const big = label('', 'noodle-tile-big');
            t.add_child(big);
            const row = hbox();
            row.add_child(label(caption, 'noodle-tile-cap'));
            if (extra) {
                row.add_child(spacer());
                row.add_child(extra);
            }
            t.add_child(row);
            tiles.add_child(t);
            return big;
        };
        this._tMoves = tile('move breaks');
        this._tWater = tile('glasses', button('+1', 'noodle-chip-btn', () => this._actions.water()));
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
            rows.add_child(b);
            return {b, t, hint, box};
        };
        this._rSnooze = row('alarm-symbolic', 'Snooze', () => this._act('snooze'));
        this._rSkip = row('media-skip-forward-symbolic', 'Skip this one', () => this._act('skip'));

        this._rHold = hbox('noodle-row noodle-row-box');
        this._rHold.add_child(new St.Icon({icon_name: 'audio-headphones-symbolic', style_class: 'noodle-row-icon'}));
        this._holdTitle = label("Hold, I'm in a meeting", 'noodle-row-title');
        this._rHold.add_child(this._holdTitle);
        this._rHold.add_child(spacer());
        this._hold30 = button('30 min', 'noodle-chip-btn', () => this._act('hold', 30));
        this._hold60 = button('60 min', 'noodle-chip-btn', () => this._act('hold', 60));
        this._holdOff = button('Release', 'noodle-chip-btn', () => this._act('releaseHold'));
        this._rHold.add_child(this._hold30);
        this._rHold.add_child(this._hold60);
        this._rHold.add_child(this._holdOff);
        rows.add_child(this._rHold);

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
        const seed = Math.floor(v.now / 600000);
        this._big.setPose(s.pose);
        this._quip.text = quipFor(s.quip, seed);

        if (v.mode === 'break') {
            this._kicker.text = 'ON A BREAK';
            this._title.text = `${mmss(v.breakLeftMs)} left. Stay up.`;
        } else if (v.heldDue) {
            this._kicker.text = `HELD · ${(REASON_LABEL[v.quietReasons[0]] ?? 'quiet').toUpperCase()}`;
            this._title.text = 'One break, on your tab';
        } else if (v.snoozedUntil) {
            this._kicker.text = `SNOOZED · ${v.snoozesLeft} LEFT`;
            this._title.text = `Back in ${ceilMin(v.snoozedUntil - v.now)} min`;
        } else if (v.leftMs <= 0) {
            this._kicker.text = v.overdueMs >= 60000 ? `${Math.floor(v.overdueMs / 60000)} MIN OVERDUE` : 'BREAK IS DUE';
            this._title.text = 'Stand up. Now is good.';
        } else {
            this._kicker.text = `MINUTE ${v.minute} OF ${v.cycleMin}` + (v.held ? ` · ${(REASON_LABEL[v.quietReasons[0]] ?? 'quiet').toUpperCase()}` : '');
            this._title.text = `${ceilMin(v.leftMs)} min till\nyou stand up`;
        }

        this._progress = v.progress;
        this._cfgView = v.cfg;
        this._bar.queue_repaint();
        this._barLeft.text = v.cfg.eyeEnabled ? `eyes every ${v.cfg.eyeEveryMin} min` : 'eye breaks off';
        this._barRight.text = `move, ${v.cfg.moveMin} min`;

        this._tMoves.text = day.total > 0 ? `${day.taken} of ${day.total}` : 'none yet';
        this._tWater.text = `${day.water} of ${day.waterGoal}`;
        this._tStreak.text = day.streak === 1 ? '1 day' : `${day.streak} days`;

        const due = v.mode === 'work' && v.leftMs <= 0 && !v.heldDue;
        this._go.visible = v.mode === 'work';
        this._go.label = due ? "Start the break, I'm standing" : "Break now, I'm standing";
        this._rSnooze.b.visible = v.canSnooze;
        this._rSnooze.t.text = `Snooze ${v.cfg.snoozeMin} min`;
        this._rSnooze.hint.text = `${v.snoozesLeft} left this break`;
        this._rSkip.b.visible = due && !v.snoozedUntil;
        this._rSkip.hint.text = 'goes on your record';

        const holding = v.holdLeftMs > 0;
        this._rHold.visible = v.mode === 'work' && (holding || v.canHold);
        this._holdTitle.text = holding ? `Holding for ${ceilMin(v.holdLeftMs)} more min` : "Hold, I'm in a meeting";
        this._hold30.visible = this._hold60.visible = !holding;
        this._holdOff.visible = holding;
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
        this._mini.destroy();
        this._big.destroy();
        super.destroy();
    }
});
