// Small helpers so the widget code reads as layout, not as constructor noise.
import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';

export function vbox(style_class = '', props = {}) {
    return new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, style_class, ...props});
}

export function hbox(style_class = '', props = {}) {
    return new St.BoxLayout({style_class, ...props});
}


export function label(str, style_class = "", props = {}) {
    return new St.Label({text: str, style_class, y_align: Clutter.ActorAlign.CENTER, ...props});
}

// A label that wraps instead of ending in an ellipsis.
export function text(str, style_class = '', props = {}) {
    const l = new St.Label({text: str, style_class, ...props});
    l.clutter_text.line_wrap = true;
    l.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
    l.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
    return l;
}

export function button(textOrChild, style_class, onClick, props = {}) {
    const b = new St.Button({
        style_class: `noodle-btn ${style_class}`,
        can_focus: true,
        reactive: true,
        track_hover: true,
        ...props,
    });
    if (typeof textOrChild === 'string')
        b.label = textOrChild;
    else
        b.child = textOrChild;
    if (onClick)
        b.connect('clicked', () => onClick(b));
    return b;
}

export function spacer() {
    return new St.Widget({x_expand: true});
}

export function mmss(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function ceilMin(ms) {
    return Math.max(0, Math.ceil(ms / 60000));
}
