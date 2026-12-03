// The settings window, and the stats page that lives in it.
import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {dayKey, fmtDuration, lastDays, streak, summarize} from './core/stats.js';
import {Store} from './core/store.js';
import {FileStorage} from './lib/storage.js';

const CSS = `
.noodle-stats { background: linear-gradient(160deg, #3a1a30, #1d0f1a); border-radius: 22px; padding: 26px; color: #fff2e0; }
.noodle-stats label { font-family: Nunito, "Ubuntu Sans", sans-serif; }
.noodle-kicker { font-family: Fredoka, "Ubuntu Sans", sans-serif; font-weight: 500; font-size: 12px; letter-spacing: 1.4px; color: #d4b3bf; }
.noodle-huge { font-family: Fredoka, "Ubuntu Sans", sans-serif; font-weight: 600; font-variation-settings: "wght" 600; font-size: 64px; color: #ffc95c; }
.noodle-quip { font-weight: 600; font-size: 15px; color: #d4b3bf; }
.noodle-tile { background: rgba(18, 6, 14, .42); border-radius: 18px; padding: 14px 16px; }
.noodle-tile-big { font-family: Fredoka, "Ubuntu Sans", sans-serif; font-weight: 600; font-variation-settings: "wght" 600; font-size: 24px; color: #ffc95c; }
.noodle-tile-cap { font-weight: 700; font-size: 12.5px; color: #d4b3bf; }
.noodle-section { font-family: Fredoka, "Ubuntu Sans", sans-serif; font-weight: 600; font-variation-settings: "wght" 600; font-size: 17px; color: #fff2e0; }
.noodle-legend { font-weight: 700; font-size: 12px; color: #d4b3bf; }
`;

const C = {
    pasta: [1, 0.788, 0.361], mint: [0.494, 0.941, 0.769], tomato: [1, 0.435, 0.38], sky: [0.56, 0.84, 1],
    amber: [0.94, 0.6, 0.24], dim: [0.61, 0.48, 0.54], track: [0.07, 0.025, 0.055],
};

function verdict(ms) {
    const m = ms / 60000;
    if (m < 1)
        return 'Nothing on record yet. A clean sheet.';
    if (m <= 55)
        return 'Under an hour. Your spine sends its regards.';
    if (m <= 90)
        return 'A bit long. I leaned the whole time.';
    if (m <= 120)
        return "That one hurt. Don't beat it.";
    return 'I was a puddle by the end of that. Please.';
}

export default class NoodlePrefs extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window.set_default_size(760, 860);

        const provider = new Gtk.CssProvider();
        provider.load_from_string(CSS);
        Gtk.StyleContext.add_provider_for_display(Gdk.Display.get_default(), provider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);

        const stats = this._statsPage(settings);
        const prefs = this._settingsPage(settings);
        window.add(prefs);
        window.add(stats);
        if (settings.get_string('prefs-page') === 'stats')
            window.set_visible_page(stats);
        settings.set_string('prefs-page', 'settings');
    }

    // ---- settings

    _settingsPage(settings) {
        const page = new Adw.PreferencesPage({title: 'Settings', icon_name: 'emblem-system-symbolic', name: 'settings'});
        const group = (title, description = null) => {
            const g = new Adw.PreferencesGroup({title, description});
            page.add(g);
            return g;
        };
        const spin = (g, key, title, subtitle = null) => {
            const k = settings.settings_schema.get_key(key);
            const [lo, hi] = k.get_range().deepUnpack()[1].deepUnpack();
            const row = new Adw.SpinRow({
                title, subtitle,
                adjustment: new Gtk.Adjustment({lower: lo, upper: hi, step_increment: 1, page_increment: 5}),
            });
            settings.bind(key, row, 'value', Gio.SettingsBindFlags.DEFAULT);
            g.add(row);
            return row;
        };
        const toggle = (g, key, title, subtitle = null) => {
            const row = new Adw.SwitchRow({title, subtitle});
            settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
            g.add(row);
            return row;
        };

        const rhythm = group('Rhythm', 'One cycle is the work time plus the move break.');
        spin(rhythm, 'move-every-min', 'Work before a move break', 'Minutes');
        spin(rhythm, 'move-min', 'Length of the move break', 'Minutes');
        toggle(rhythm, 'eye-enabled', 'Eye breaks', 'A small card that never blocks anything');
        spin(rhythm, 'eye-every-min', 'Time between eye breaks', 'Minutes');
        spin(rhythm, 'eye-sec', 'Length of an eye break', 'Seconds');
        toggle(rhythm, 'posture-enabled', 'Posture wiggle', 'Noodle shimmies in the bar halfway between eye breaks');

        const ladder = group('When you ignore a break', 'Minutes are counted from the first nudge. Starting the break at any point ends the ladder.');
        spin(ladder, 'heads-up-min', 'Warning in the bar', 'Minutes before the break is due');
        spin(ladder, 'nag-after-min', 'Bigger card on every screen', 'Minutes ignored');
        spin(ladder, 'pressure-after-min', 'Screen loses its colour', 'Minutes ignored');
        const take = toggle(ladder, 'takeover-enabled', 'Take over the screens', 'The break starts by itself and covers every monitor');
        const takeAfter = spin(ladder, 'takeover-after-min', 'Takeover', 'Minutes ignored');
        take.bind_property('active', takeAfter, 'sensitive', 2);
        spin(ladder, 'max-snoozes', 'Snoozes per break');
        spin(ladder, 'snooze-min', 'Length of a snooze', 'Minutes');

        const quiet = group('Stay quiet while', 'The break is held, not cancelled. You get it a minute after the reason ends.');
        toggle(quiet, 'pause-on-mic', 'The microphone is live');
        toggle(quiet, 'pause-on-camera', 'The camera is on');
        toggle(quiet, 'pause-on-share', 'The screen is shared or recorded');
        toggle(quiet, 'pause-on-video', 'A fullscreen video is playing', 'A fullscreen editor does not count');
        toggle(quiet, 'pause-on-dnd', 'Do Not Disturb is on');

        const other = group('Other');
        spin(other, 'water-goal', 'Glasses of water per day');
        toggle(other, 'sounds', 'Sounds', 'With the nag and the takeover');
        return page;
    }

    // ---- stats

    _statsPage(settings) {
        const page = new Adw.PreferencesPage({title: 'Stats', icon_name: 'utilities-system-monitor-symbolic', name: 'stats'});
        const group = new Adw.PreferencesGroup();
        page.add(group);

        const store = new Store(new FileStorage());
        const now = Date.now();
        const state = store.loadState();
        // the stretch still running, if the saved timer state is fresh
        const open = state && state.mode === 'work' && now - state.savedAt < 120000 ? {start: state.sitStart, now} : null;
        const today = store.days[dayKey(now)] ?? {events: [], water: 0};
        const sum = summarize(today, open);
        const days = lastDays(store.days, now, 7);
        const run = streak(store.days, dayKey(now));
        const goal = settings.get_int('water-goal');

        const root = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 18, css_classes: ['noodle-stats']});
        group.add(root);
        const lbl = (text, cls, props = {}) => new Gtk.Label({label: text, css_classes: [cls], xalign: 0, wrap: true, ...props});

        // headline
        const head = new Gtk.Box({spacing: 20});
        const pose = sum.longestSitMs > 120 * 60000 ? 'puddle' : sum.longestSitMs > 90 * 60000 ? 'knot' : sum.longestSitMs > 55 * 60000 ? 'slump' : 'upright';
        const pic = Gtk.Picture.new_for_filename(`${this.path}/core/assets/${pose}.svg`);
        pic.set_size_request(pose === 'puddle' ? 190 : 110, 130);
        pic.can_shrink = true;
        head.append(pic);
        const hcol = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 2, valign: Gtk.Align.CENTER, hexpand: true});
        hcol.append(lbl('LONGEST SITTING STRETCH TODAY', 'noodle-kicker'));
        hcol.append(lbl(fmtDuration(sum.longestSitMs), 'noodle-huge'));
        hcol.append(lbl(verdict(sum.longestSitMs), 'noodle-quip'));
        head.append(hcol);
        root.append(head);

        // tiles
        const tiles = new Gtk.Box({spacing: 10, homogeneous: true});
        const tile = (big, cap) => {
            const t = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 2, css_classes: ['noodle-tile']});
            t.append(lbl(big, 'noodle-tile-big'));
            t.append(lbl(cap, 'noodle-tile-cap'));
            tiles.append(t);
        };
        tile(sum.total ? `${sum.taken} of ${sum.total}` : 'none yet', sum.pct === null ? 'move breaks today' : `move breaks, ${Math.round(sum.pct * 100)}%`);
        tile(run === 1 ? '1 day' : `${run} days`, 'streak, 80% or better');
        tile(`${sum.skipped}`, sum.skipped === 1 ? 'skipped. I melted.' : 'skipped');
        tile(`${sum.water} of ${goal}`, 'glasses of water');
        root.append(tiles);

        // today
        root.append(lbl('Today', 'noodle-section'));
        const timeline = new Gtk.DrawingArea({content_height: 96, hexpand: true});
        timeline.set_draw_func((_a, cr, w, h) => this._drawTimeline(cr, w, h, today, open, now));
        root.append(timeline);
        root.append(lbl('yellow: sitting  ·  mint: break taken  ·  orange: taken after a snooze  ·  red: skipped  ·  blue: eye break', 'noodle-legend'));

        // the week
        root.append(lbl('This week', 'noodle-section'));
        const week = new Gtk.DrawingArea({content_height: 170, hexpand: true});
        week.set_draw_func((_a, cr, w, h) => this._drawWeek(cr, w, h, days));
        root.append(week);
        root.append(lbl('Bars show the share of move breaks you took. The line is the 80% a day needs to keep the streak.', 'noodle-legend'));
        return page;
    }

    _text(cr, str, x, y, {size = 11, color = C.dim, align = 'left', weight = 600, family = 'Nunito'} = {}) {
        const layout = PangoCairo.create_layout(cr);
        const desc = Pango.FontDescription.from_string(`${family} ${size}`);
        desc.set_weight(weight);
        layout.set_font_description(desc);
        layout.set_text(str, -1);
        const [w] = layout.get_pixel_size();
        cr.setSourceRGB(...color);
        cr.moveTo(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x, y);
        PangoCairo.show_layout(cr, layout);
    }

    _pill(cr, x, y, w, h) {
        const r = Math.min(h / 2, w / 2);
        cr.newSubPath();
        cr.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5);
        cr.arc(x + w - r, y + r, r, Math.PI * 1.5, Math.PI / 2);
        cr.closePath();
    }

    _roundRect(cr, x, y, w, h, r) {
        r = Math.min(r, w / 2, h / 2);
        cr.newSubPath();
        cr.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
        cr.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
        cr.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
        cr.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
        cr.closePath();
    }

    _drawTimeline(cr, w, h, day, open, now) {
        const sits = day.events.filter(e => e.type === 'sit');
        if (open)
            sits.push({type: 'sit', start: open.start, end: open.now, open: true});
        const times = [...sits.map(s => s.start), ...day.events.map(e => e.t).filter(Boolean)];
        const startDay = new Date(now);
        startDay.setHours(0, 0, 0, 0);
        const first = Math.max(startDay.getTime(), Math.min(...times, now - 3600000));
        const t0 = Math.floor(first / 3600000) * 3600000;
        const t1 = Math.max(now, t0 + 4 * 3600000);
        const x = t => 4 + (w - 8) * (t - t0) / (t1 - t0);
        const top = 26, bh = 26;

        this._pill(cr, 4, top, w - 8, bh);
        cr.setSourceRGBA(...C.track, 0.7);
        cr.fill();

        const longest = Math.max(0, ...sits.map(s => s.end - s.start));
        for (const s of sits) {
            const a = x(Math.max(s.start, t0)), b = x(s.end);
            if (b - a < 2)
                continue;
            this._pill(cr, a, top, b - a, bh);
            cr.setSourceRGBA(...C.pasta, s.end - s.start === longest ? 1 : 0.55);
            cr.fill();
        }
        for (const e of day.events) {
            if (e.type === 'eye') {
                cr.arc(x(e.t), top - 9, 3, 0, Math.PI * 2);
                cr.setSourceRGB(...C.sky);
                cr.fill();
            } else if (e.type === 'move') {
                const col = e.result === 'skipped' ? C.tomato : e.snoozes > 0 ? C.amber : C.mint;
                cr.arc(x(e.t), top + bh / 2, 9, 0, Math.PI * 2);
                cr.setSourceRGB(0.16, 0.08, 0.14);
                cr.fill();
                cr.arc(x(e.t), top + bh / 2, 6.5, 0, Math.PI * 2);
                cr.setSourceRGB(...col);
                cr.fill();
            }
        }
        for (let t = t0; t <= t1; t += 3600000) {
            const d = new Date(t);
            this._text(cr, `${d.getHours()}:00`, x(t), top + bh + 10, {align: t === t0 ? 'left' : 'center', size: 9});
        }
    }

    _drawWeek(cr, w, h, days) {
        const n = days.length, gap = 14, bw = (w - gap * (n - 1)) / n, top = 8, bh = h - 58;
        const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        days.forEach((d, i) => {
            const x = i * (bw + gap);
            this._roundRect(cr, x, top, bw, bh, 18);
            cr.setSourceRGBA(...C.track, 0.7);
            cr.fill();
            if (d.pct !== null) {
                const fh = Math.max(10, bh * d.pct);
                cr.save();
                this._roundRect(cr, x, top, bw, bh, 18);
                cr.clip();
                cr.rectangle(x, top + bh - fh, bw, fh);
                cr.setSourceRGB(...(d.pct >= 0.8 ? C.mint : C.tomato));
                cr.fill();
                cr.restore();
            }
            const today = i === n - 1;
            this._text(cr, today ? 'Today' : names[d.date.getDay()], x + bw / 2, top + bh + 8, {align: 'center', size: 10, color: today ? [1, 0.95, 0.88] : C.dim, weight: 700});
            this._text(cr, d.total ? `${d.taken} of ${d.total}` : 'no data', x + bw / 2, top + bh + 26, {align: 'center', size: 8.5});
        });
        const y = top + bh * 0.2;
        cr.setSourceRGBA(1, 0.95, 0.88, 0.5);
        cr.setLineWidth(1.5);
        cr.setDash([5, 5], 0);
        cr.moveTo(0, y);
        cr.lineTo(w, y);
        cr.stroke();
    }
}
