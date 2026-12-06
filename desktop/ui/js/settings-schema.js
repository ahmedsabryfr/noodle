// Settings: the same names, defaults and ranges as the GNOME schema
// (extension/schemas/*.gschema.xml), plus a few that only make sense here.
// scripts/check-mock.mjs compares the shared ones against the XML.

export const SCHEMA = {
    'move-every-min': {def: 50, min: 5, max: 180},
    'move-min': {def: 5, min: 1, max: 30},
    'eye-enabled': {def: true},
    'eye-every-min': {def: 20, min: 5, max: 90},
    'eye-sec': {def: 20, min: 5, max: 120},
    'posture-enabled': {def: true},

    'heads-up-min': {def: 2, min: 0, max: 15},
    'nag-after-min': {def: 3, min: 1, max: 60},
    'pressure-after-min': {def: 8, min: 2, max: 90},
    'takeover-enabled': {def: true},
    'takeover-after-min': {def: 15, min: 3, max: 120},
    'snooze-min': {def: 5, min: 1, max: 30},
    'max-snoozes': {def: 2, min: 0, max: 5},

    'pause-on-mic': {def: true},
    'pause-on-camera': {def: true},
    'pause-on-share': {def: true},
    'pause-on-video': {def: true},
    'pause-on-dnd': {def: true},

    'water-goal': {def: 8, min: 1, max: 20},
    'sounds': {def: true},

    // not in the GNOME schema
    'grayscale': {def: false},  // grey the whole screen at the pressure level
    'autostart': {def: true},   // start at sign-in
};

// settings key -> engine config name, as in extension/extension.js
export const ENGINE_KEYS = {
    'move-every-min': 'moveEveryMin', 'move-min': 'moveMin', 'eye-enabled': 'eyeEnabled', 'eye-every-min': 'eyeEveryMin',
    'eye-sec': 'eyeSec', 'posture-enabled': 'postureEnabled', 'heads-up-min': 'headsUpMin', 'nag-after-min': 'nagAfterMin',
    'pressure-after-min': 'pressureAfterMin', 'takeover-enabled': 'takeoverEnabled', 'takeover-after-min': 'takeoverAfterMin',
    'snooze-min': 'snoozeMin', 'max-snoozes': 'maxSnoozes',
};

// Anything in, a full and valid settings object out. Unknown keys are dropped.
export function normalize(raw) {
    const out = {};
    for (const [key, s] of Object.entries(SCHEMA)) {
        const v = raw?.[key];
        if (typeof s.def === 'boolean')
            out[key] = typeof v === 'boolean' ? v : s.def;
        else
            out[key] = Number.isFinite(v) ? Math.min(s.max, Math.max(s.min, Math.round(v))) : s.def;
    }
    return out;
}

export function engineConfig(settings) {
    const c = {};
    for (const [key, name] of Object.entries(ENGINE_KEYS))
        c[name] = settings[key];
    return c;
}
