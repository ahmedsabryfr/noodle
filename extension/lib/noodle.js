// Noodle as an actor. The poses are SVG files, swapped by changing a background image.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

// width / height of each asset's viewBox
const RATIO = {
    upright: 128 / 156, lean: 128 / 156, slump: 128 / 156, question: 128 / 156, knot: 128 / 156, stretch: 128 / 156, held: 128 / 156,
    puddle: 172 / 76, peek: 100 / 130, drape: 420 / 130, tall: 244 / 610,
    'mini-upright': 36 / 56, 'mini-lean': 36 / 56, 'mini-slump': 36 / 56, 'mini-question': 36 / 56, 'mini-knot': 44 / 56,
    'mini-stretch': 36 / 56, 'mini-held': 36 / 56,
};
const BLINKS = ['upright', 'lean', 'slump', 'question', 'knot', 'held', 'peek'];

export class Noodle {
    constructor(assetsDir, pose, height, {blink = true, breathe = true} = {}) {
        this._dir = assetsDir;
        this._height = height;
        this._blink = blink;
        this._breathe = breathe;
        this.actor = new St.Widget({style_class: 'noodle-art', y_align: Clutter.ActorAlign.END});
        this.actor.set_pivot_point(0.5, 1);
        this.actor.connect('destroy', () => this._stop());
        this.setPose(pose);
        if (blink)
            this._scheduleBlink();
    }

    get _animate() {
        return St.Settings.get().enable_animations;
    }

    // Width in pixels for the current pose, known without asking the theme (which needs a stage).
    get width() {
        return Math.round(this._height * (RATIO[this.pose] ?? 1));
    }

    _style(name) {
        const w = Math.round(this._height * (RATIO[name] ?? 1));
        return `background-image: url("${this._dir}/${name}.svg"); background-size: contain; width: ${w}px; height: ${this._height}px;`;
    }

    setPose(pose, height = null) {
        if (height)
            this._height = height;
        if (pose === this.pose && !height)
            return;
        this.pose = pose;
        this.actor.style = this._style(pose);
        this._startBreathing();
    }

    _startBreathing() {
        this.actor.remove_all_transitions();
        this.actor.set_scale(1, 1);
        this.actor.rotation_angle_z = 0;
        if (!this._breathe || !this._animate)
            return;
        const fast = this.pose === 'knot';
        this.actor.ease({
            scale_x: fast ? 1.04 : 1.02,
            scale_y: fast ? 0.95 : 0.975,
            duration: fast ? 420 : 1600,
            mode: Clutter.AnimationMode.EASE_IN_OUT_SINE,
            autoReverse: true,
            repeatCount: -1,
        });
    }

    _scheduleBlink() {
        this._blinkId = GLib.timeout_add(GLib.PRIORITY_LOW, 3200 + Math.random() * 2600, () => {
            if (BLINKS.includes(this.pose) && this.actor.mapped) {
                this.actor.style = this._style(`${this.pose}-blink`);
                this._openId = GLib.timeout_add(GLib.PRIORITY_LOW, 130, () => {
                    this.actor.style = this._style(this.pose);
                    this._openId = 0;
                    return GLib.SOURCE_REMOVE;
                });
            }
            this._scheduleBlink();
            return GLib.SOURCE_REMOVE;
        });
    }

    // The posture reminder: a quick shimmy, standing a little taller in the middle of it.
    wiggle() {
        if (!this._animate)
            return;
        const a = this.actor;
        a.remove_all_transitions();
        a.set_scale(1, 1);
        const step = (angle, sy, next) => a.ease({
            rotation_angle_z: angle, scale_y: sy, duration: 140,
            mode: Clutter.AnimationMode.EASE_IN_OUT_QUAD, onComplete: next,
        });
        step(-14, 1.08, () => step(12, 1.12, () => step(-9, 1.12, () => step(7, 1.06, () => step(0, 1, () => this._startBreathing())))));
    }

    _stop() {
        for (const k of ['_blinkId', '_openId']) {
            if (this[k])
                GLib.source_remove(this[k]);
            this[k] = 0;
        }
    }

    destroy() {
        this._stop();
        this.actor.destroy();
    }
}
