// The break itself: every monitor covered for the length of the move break.
// The main screen gets the message, the countdown, water and the way out.
// Any other screen gets Noodle at full length and something to do with your body.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Noodle} from './noodle.js';
import * as Copy from '../core/copy.js';
import {fmtDuration} from '../core/stats.js';
import {button, hbox, label, mmss, text, vbox} from './ui.js';

const ESC_HOLD_MS = 3000;

export class Takeover {
    // ctx: {forced, early, owed, lateMin, cfg}
    constructor(assetsDir, actions, ctx, v, day) {
        this._assets = assetsDir;
        this._actions = actions;
        this._ctx = ctx;
        this._noodles = [];
        this._keys = 0;
        this._teaseIdx = 0;
        this._round = Math.floor(Date.now() / 60000);

        this.root = new St.Widget({reactive: true, can_focus: true, style_class: 'noodle-take-root'});
        this.root.set_position(0, 0);
        this.root.set_size(global.stage.width, global.stage.height);

        const lm = Main.layoutManager;
        const others = lm.monitors.filter(m => m.index !== lm.primaryIndex);
        this._addPanel(lm.primaryMonitor, others.length === 0 ? 'both' : 'main', day);
        for (const m of others)
            this._addPanel(m, 'stretch', day);

        lm.addTopChrome(this.root);
        this._grab = Main.pushModal(this.root);
        this.root.connect('key-press-event', (_a, e) => this._onKey(e, true));
        this.root.connect('key-release-event', (_a, e) => this._onKey(e, false));

        if (St.Settings.get().enable_animations) {
            this.root.opacity = 0;
            this.root.ease({opacity: 255, duration: 450, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
        }
        this.update(v, day);
    }

    _noodle(pose, height, opts) {
        const n = new Noodle(this._assets, pose, height, opts);
        this._noodles.push(n);
        return n;
    }

    _addPanel(m, kind, day) {
        const panel = new St.Widget({
            style_class: `noodle-take noodle-take-${kind}`,
            layout_manager: new Clutter.BinLayout(),
        });
        panel.set_position(m.x, m.y);
        panel.set_size(m.width, m.height);
        this.root.add_child(panel);

        if (kind === 'main') {
            panel.add_child(this._buildMain(m));
        } else if (kind === 'stretch') {
            panel.add_child(this._buildStretch(m, day));
        } else {
            const row = hbox('noodle-take-split', {x_expand: true, y_expand: true});
            const main = this._buildMain({...m, width: m.width * 0.56});
            main.x_expand = true;
            row.add_child(main);
            row.add_child(this._buildStretch({...m, width: m.width * 0.44}, day));
            panel.add_child(row);
        }
    }

    _buildMain(m) {
        const c = this._ctx;
        const T = Copy.takeover;
        const col = vbox('noodle-take-main', {
            x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER,
            x_expand: true, y_expand: true,
        });
        col.style = `width: ${Math.round(Math.min(900, m.width * 0.74))}px;`;

        col.add_child(label(c.forced ? T.forcedKicker(c.lateMin) : T.chosenKicker, `noodle-kicker ${c.forced ? 'noodle-kicker-hot' : 'noodle-kicker-mint'}`));
        col.add_child(text(c.forced ? T.forcedTitle : T.chosenTitle, c.forced ? 'noodle-take-shout' : 'noodle-take-title'));
        col.add_child(text(c.owed ? T.owedSub : c.forced ? T.forcedSub : T.chosenSub, 'noodle-take-sub'));

        // the countdown
        const clockRow = hbox('noodle-take-clockrow');
        const ring = new St.Widget({style_class: 'noodle-ring', layout_manager: new Clutter.BinLayout()});
        this._ringArt = new St.DrawingArea({x_expand: true, y_expand: true});
        this._ringArt.connect('repaint', a => this._paintRing(a));
        ring.add_child(this._ringArt);
        const ringText = vbox('', {x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER});
        this._clock = label('', 'noodle-take-clock', {x_align: Clutter.ActorAlign.CENTER});
        ringText.add_child(this._clock);
        ringText.add_child(label(`of your ${c.cfg.moveMin} minutes`, 'noodle-take-clockcap', {x_align: Clutter.ActorAlign.CENTER}));
        ring.add_child(ringText);
        clockRow.add_child(ring);

        const side = vbox('noodle-take-side', {y_align: Clutter.ActorAlign.CENTER});
        // water
        const water = hbox('noodle-water');
        water.add_child(button('I drank a glass', 'noodle-go', () => this._actions.water()));
        this._glasses = hbox('noodle-glasses', {y_align: Clutter.ActorAlign.CENTER});
        water.add_child(this._glasses);
        this._waterText = label('', 'noodle-take-watertext');
        water.add_child(this._waterText);
        side.add_child(water);
        side.add_child(label(Copy.water[1], 'noodle-dim'));

        // the way out. Esc held down, or the key itself pressed and held with a mouse or a finger.
        const esc = hbox('noodle-esc');
        const key = vbox('noodle-keycap', {y_align: Clutter.ActorAlign.CENTER});
        key.add_child(label('Esc', 'noodle-keycap-text', {x_align: Clutter.ActorAlign.CENTER}));
        const track = new St.Widget({style_class: 'noodle-esc-track', layout_manager: new Clutter.BinLayout()});
        this._escFill = new St.Widget({style_class: 'noodle-esc-fill', x_expand: true, y_expand: true});
        this._escFill.set_pivot_point(0, 0.5);
        this._escFill.scale_x = 0;
        track.add_child(this._escFill);
        key.add_child(track);
        const keyBtn = new St.Button({
            style_class: 'noodle-keycap-btn', child: key, reactive: true, can_focus: false, track_hover: true,
            y_align: Clutter.ActorAlign.CENTER, accessible_name: 'Press and hold to leave the break',
        });
        keyBtn.connect('notify::pressed', b => b.pressed ? this._startEsc() : this._cancelEsc());
        esc.add_child(keyBtn);
        const escCol = vbox('noodle-esc-col', {y_align: Clutter.ActorAlign.CENTER});
        this._escText = text('', 'noodle-esc-text');
        escCol.add_child(this._escText);
        escCol.add_child(label(T.escMouse, 'noodle-dim'));
        esc.add_child(escCol);
        side.add_child(esc);
        clockRow.add_child(side);
        col.add_child(clockRow);

        // what you get for typing
        this._tease = hbox('noodle-tease');
        const knot = this._noodle('knot', 62);
        this._tease.add_child(knot.actor);
        this._teaseText = text('', 'noodle-tease-text', {y_align: Clutter.ActorAlign.CENTER});
        this._tease.add_child(this._teaseText);
        this._tease.opacity = 0;
        col.add_child(this._tease);
        return col;
    }

    _buildStretch(m, day) {
        const portrait = m.height > m.width;
        const col = vbox('noodle-take-stretch', {
            x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER,
            x_expand: true, y_expand: true,
        });
        col.style = `width: ${Math.round(Math.min(640, m.width * 0.8))}px;`;

        const lines = Copy.pick(Copy.stretchHeadline, this._round);
        const top = hbox('noodle-stretch-top');
        const words = vbox('noodle-stretch-words', {y_align: Clutter.ActorAlign.START, x_expand: true});
        words.add_child(label(lines[0], 'noodle-stretch-line'));
        words.add_child(label(lines[1], 'noodle-stretch-line'));
        words.add_child(label(lines[2], 'noodle-stretch-line noodle-mint'));
        words.add_child(text(lines[3], 'noodle-take-sub'));
        top.add_child(words);
        const tall = this._noodle('tall', Math.round(m.height * (portrait ? 0.36 : 0.46)), {blink: false});
        top.add_child(tall.actor);
        col.add_child(top);

        this._steps = [];
        const steps = vbox('noodle-steps');
        Copy.stretches.forEach((s, i) => {
            const row = hbox('noodle-step');
            row.add_child(label(String(i + 1), 'noodle-step-n'));
            row.add_child(label(s.text, 'noodle-step-text', {x_expand: true}));
            const t = label(s.sec ? `0:${String(s.sec).padStart(2, '0')}` : 'rest', 'noodle-dim');
            row.add_child(t);
            steps.add_child(row);
            this._steps.push({row, t, sec: s.sec});
        });
        col.add_child(steps);

        const tiles = hbox('noodle-tiles');
        const tile = (big, cap) => {
            const t = vbox('noodle-tile', {x_expand: true});
            t.add_child(label(big, 'noodle-tile-big'));
            t.add_child(label(cap, 'noodle-tile-cap'));
            tiles.add_child(t);
        };
        tile(fmtDuration(day.longestSitMs), "longest sit today. Don't beat it.");
        tile(day.streak === 1 ? '1 day' : `${day.streak} days`, day.streak > 0 ? 'streak. Stay up and it grows.' : 'streak. Today can start one.');
        col.add_child(tiles);
        return col;
    }

    // ---- live updates

    update(v, day) {
        if (v.mode !== 'break')
            return;
        this._left = v.breakLeftMs;
        this._total = v.breakTotalMs;
        this._clock.text = mmss(v.breakLeftMs);
        this._ringArt.queue_repaint();

        const done = 1 - v.breakLeftMs / v.breakTotalMs;
        const T = Copy.takeover;
        this._escText.text = done >= 0.5 ? T.escHalf : this._ctx.early ? T.escChosen : T.escForced(day.streak);

        if (day.water !== this._water) {
            this._water = day.water;
            this._glasses.destroy_all_children();
            for (let i = 0; i < day.waterGoal; i++)
                this._glasses.add_child(new St.Widget({style_class: i < day.water ? 'noodle-glass noodle-glass-full' : 'noodle-glass'}));
            this._waterText.text = `${day.water} of ${day.waterGoal}`;
        }

        // walk down the stretch list as the break goes on
        if (this._steps) {
            const elapsed = (v.breakTotalMs - v.breakLeftMs) / 1000;
            let acc = 0, current = this._steps.length - 1;
            for (let i = 0; i < this._steps.length; i++) {
                acc += this._steps[i].sec;
                if (this._steps[i].sec && elapsed < acc) {
                    current = i;
                    break;
                }
            }
            this._steps.forEach((s, i) => {
                s.row.remove_style_class_name('noodle-step-on');
                s.row.remove_style_class_name('noodle-step-done');
                if (i < current)
                    s.row.add_style_class_name('noodle-step-done');
                else if (i === current)
                    s.row.add_style_class_name('noodle-step-on');
            });
        }
    }

    _paintRing(area) {
        const cr = area.get_context();
        const [w, h] = area.get_surface_size();
        const r = Math.min(w, h) / 2 - 12;
        cr.setLineWidth(14);
        cr.arc(w / 2, h / 2, r, 0, Math.PI * 2);
        cr.setSourceRGBA(0.1, 0.03, 0.08, 0.8);
        cr.stroke();
        const frac = this._total ? this._left / this._total : 1;
        cr.setLineCap(1);
        cr.arc(w / 2, h / 2, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
        cr.setSourceRGB(0.494, 0.941, 0.769);
        cr.stroke();
        cr.$dispose();
    }

    // ---- keyboard: Esc held for 3 seconds leaves, anything else gets teased

    _onKey(event, pressed) {
        const sym = event.get_key_symbol();
        if (sym === Clutter.KEY_Escape) {
            if (pressed)
                this._startEsc();
            else
                this._cancelEsc();
            return Clutter.EVENT_STOP;
        }
        const modifier = sym >= Clutter.KEY_Shift_L && sym <= Clutter.KEY_Hyper_R;
        if (pressed && !modifier) {
            this._keys++;
            if (this._keys === 3 || (this._keys > 3 && this._keys % 12 === 0)) {
                this._teaseText.text = Copy.fill(Copy.tease[this._teaseIdx++ % Copy.tease.length](this._keys), this._ctx.cfg);
                this._tease.ease({opacity: 255, duration: 200});
            }
        }
        return Clutter.EVENT_STOP;
    }

    _startEsc() {
        if (this._escId || this._closing)
            return;
        this._escFill.ease({scale_x: 1, duration: ESC_HOLD_MS, mode: Clutter.AnimationMode.LINEAR});
        this._escId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ESC_HOLD_MS, () => {
            this._escId = 0;
            this._actions.leaveBreak();
            return GLib.SOURCE_REMOVE;
        });
    }

    _cancelEsc() {
        if (this._escId) {
            GLib.source_remove(this._escId);
            this._escId = 0;
        }
        this._escFill.remove_all_transitions();
        this._escFill.scale_x = 0;
    }

    // The break is over: give the keyboard back at once, then fade out instead of vanishing.
    close() {
        if (this._closing || this._destroyed)
            return;
        this._closing = true;
        this._cancelEsc();
        this._ungrab();
        if (!St.Settings.get().enable_animations) {
            this.destroy();
            return;
        }
        this.root.reactive = false;
        this.root.remove_all_transitions();
        this.root.ease({
            opacity: 0, duration: 350, mode: Clutter.AnimationMode.EASE_IN_QUAD,
            onStopped: () => this.destroy(),
        });
    }

    _ungrab() {
        if (this._grab) {
            Main.popModal(this._grab);
            this._grab = null;
        }
    }

    destroy() {
        if (this._destroyed)
            return;
        this._destroyed = true;
        this._cancelEsc();
        this._ungrab();
        for (const n of this._noodles)
            n.destroy();
        this._noodles = [];
        this.root.destroy();
    }
}
