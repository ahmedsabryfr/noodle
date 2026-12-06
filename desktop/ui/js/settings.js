// The settings window, the same groups as extension/prefs.js plus the Windows-only bits.
// Every change is saved at once; the native side writes the file and tells every window.
import {invoke, listen} from './bridge.js';
import {fill, h} from './dom.js';
import {SCHEMA, normalize} from './settings-schema.js';

document.title = 'Noodle settings';
let settings = normalize({});
const inputs = {};
const page = h('div', {class: 'page'});
document.body.append(page);

function save(key, value) {
    settings = normalize({...settings, [key]: value});
    inputs[key].set(settings[key]);
    sync();
    invoke('save_settings', {settings});
}

function spin(key, title, sub) {
    const s = SCHEMA[key];
    const input = h('input', {type: 'number', min: s.min, max: s.max, step: 1, name: key, 'aria-label': title});
    input.addEventListener('change', () => save(key, Number(input.value)));
    const row = h('label', {class: 'set'}, h('span', {class: 'set-text'}, h('span', {class: 'set-title', text: title}), sub && h('span', {class: 'set-sub', text: sub})), input);
    inputs[key] = {row, set: v => { input.value = v; }, input};
    return row;
}

function toggle(key, title, sub) {
    const input = h('input', {type: 'checkbox', role: 'switch', name: key, 'aria-label': title});
    input.addEventListener('change', () => save(key, input.checked));
    const row = h('label', {class: 'set'}, h('span', {class: 'set-text'}, h('span', {class: 'set-title', text: title}), sub && h('span', {class: 'set-sub', text: sub})), h('span', {class: 'switch'}, input, h('span')));
    inputs[key] = {row, set: v => { input.checked = v; }, input};
    return row;
}

const group = (title, desc, ...rows) => h('section', {class: 'group'}, h('h2', {text: title}), desc && h('p', {text: desc}), h('div', {class: 'group-rows'}, rows));

fill(page,
    h('h1', {text: 'Settings'}),
    group('Rhythm', 'One cycle is the work time plus the move break.',
        spin('move-every-min', 'Work before a move break', 'Minutes'),
        spin('move-min', 'Length of the move break', 'Minutes'),
        toggle('eye-enabled', 'Eye breaks', 'A small card that never blocks anything'),
        spin('eye-every-min', 'Time between eye breaks', 'Minutes'),
        spin('eye-sec', 'Length of an eye break', 'Seconds'),
        toggle('posture-enabled', 'Posture wiggle', 'Noodle shimmies in his pill halfway between eye breaks')),
    group('When you ignore a break', 'Minutes are counted from the first nudge. Starting the break at any point ends the ladder.',
        spin('heads-up-min', 'Warning in the pill', 'Minutes before the break is due'),
        spin('nag-after-min', 'Bigger card on every screen', 'Minutes ignored'),
        spin('pressure-after-min', 'Red glow around every screen', 'Minutes ignored'),
        toggle('grayscale', 'Also turn the whole screen grey', 'At the pressure level. Greys everything, Noodle too, and can clash with your own colour filters'),
        toggle('takeover-enabled', 'Take over the screens', 'The break starts by itself and covers every monitor'),
        spin('takeover-after-min', 'Takeover', 'Minutes ignored'),
        spin('max-snoozes', 'Snoozes per break'),
        spin('snooze-min', 'Length of a snooze', 'Minutes')),
    group('Stay quiet while', 'The break is held, not cancelled. You get it a minute after the reason ends.',
        toggle('pause-on-mic', 'The microphone is in use'),
        toggle('pause-on-camera', 'The camera is on'),
        toggle('pause-on-share', 'The screen is shared (best effort)', 'Windows has no way to ask, so Noodle looks for the sharing bars of common apps'),
        toggle('pause-on-video', 'A fullscreen video, game or presentation', 'Anything Windows itself treats as "do not interrupt"'),
        toggle('pause-on-dnd', 'Do Not Disturb or a focus session is on')),
    group('Other', null,
        spin('water-goal', 'Glasses of water per day'),
        toggle('sounds', 'Sounds', 'With the nag and the takeover'),
        toggle('autostart', 'Start Noodle when you sign in')));

function sync() {
    inputs['takeover-after-min'].row.classList.toggle('off', !settings['takeover-enabled']);
    inputs['takeover-after-min'].input.disabled = !settings['takeover-enabled'];
    inputs['eye-every-min'].row.classList.toggle('off', !settings['eye-enabled']);
    inputs['eye-sec'].row.classList.toggle('off', !settings['eye-enabled']);
}

function show(s) {
    settings = normalize(s);
    for (const [key, i] of Object.entries(inputs)) {
        if (document.activeElement !== i.input)
            i.set(settings[key]);
    }
    sync();
}

listen('settings', show);
invoke('load').then(d => show(d?.settings));
