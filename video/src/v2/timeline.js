// Version 2. The same look and sound as v1, rebuilt so a viewer who has never heard of Noodle
// understands it with the sound off: what it is, where it lives, why he slumps, why he escalates,
// and what happens when you stand up.
//
// Both the picture (src/v2/main.js) and the sound (audio/synth.mjs, through render.mjs --v2) read
// this file, so every sound is placed by the same numbers that place the thing you see.
// Everything is in beats on the 120 BPM grid of src/grid.js (1 beat = 0.5 s = 30 frames).
import {FPS, BEAT, b, typeTimes, shotAtIn} from '../grid.js';
export {FPS, W, H, BPM, BEAT, b, rng, typeTimes, typedCount} from '../grid.js';

export const TOTAL_BEATS = 92;
export const DURATION = b(TOTAL_BEATS); // 46 s
export const FRAMES = Math.round(DURATION * FPS);

// ---------------------------------------------------------------- shots (beats)
export const SHOTS = [
    {id: 'desk', from: 0, to: 14, name: 'The desktop'},
    {id: 'mirror', from: 14, to: 32, name: 'You sit, he slumps'},
    {id: 'due', from: 32, to: 43, name: 'Break is due'},
    {id: 'ladder', from: 43, to: 49, name: 'He gets louder'},
    {id: 'notice', from: 49, to: 53, name: 'Final notice'},
    {id: 'getup', from: 53, to: 58, name: 'Takeover'},
    {id: 'payoff', from: 58, to: 68, name: 'You stand, he stands'},
    {id: 'features', from: 68, to: 82, name: 'Features'},
    {id: 'end', from: 82, to: 92, name: 'End card'},
];

export const shotAt = beat => shotAtIn(SHOTS, beat);

// ---------------------------------------------------------------- shot data

// 1. A whole desktop first, so the viewer knows where he lives. Then the camera pushes into the bar.
export const DESK = {
    clock: 'Thu 3 Dec  09:12',
    ring: 1.5, // the gold selection lands on him in the top bar
    caption: [{at: 1.5, text: 'This is Noodle.', big: true}, {at: 3.5, text: 'A break reminder that lives in your top bar.'}],
    captionOut: 10,
    pushFrom: 8.5, pushTo: 12.5,
    label: {at: 11.5, text: 'NEXT BREAK IN 50 MIN'},
    blinks: [6.25, 13.25],
    // somebody is working: code appears token by token in the editor
    typeFrom: 0.5, typeTo: 9, tokensPerSec: 5,
};

// 2. Cause and effect, side by side: you on the left, him on the right, the minutes running.
export const MIRROR = {
    caption: [{at: 14.5, text: 'The longer you sit,', big: true}, {at: 16.5, text: 'the more he slumps.', big: true, warm: true}],
    labelsAt: 15,
    morphs: [{at: 20, from: 'upright', to: 'lean'}, {at: 25.5, from: 'lean', to: 'slump'}],
    quips: [
        {at: 15.5, text: 'Spine like a breadstick.'},
        {at: 20.5, text: "I'm still mostly upright. Mostly."},
        {at: 26, text: 'I am becoming a croissant.'},
    ],
    clockFrom: 14, clockTo: 31.5, minFrom: 1, minTo: 48,
    blinks: [17.25, 22.75, 29.25],
};

export function sitMinute(beat) {
    const {clockFrom, clockTo, minFrom, minTo} = MIRROR;
    const u = Math.min(1, Math.max(0, (beat - clockFrom) / (clockTo - clockFrom)));
    const e = u * u * (3 - 2 * u) * 0.5 + u * 0.5;
    return Math.floor(minFrom + (minTo - minFrom) * e);
}

// 3. Minute 50. The card drops out of the top bar and asks; you press snooze.
export const DUE = {
    clock: 'Thu 3 Dec  10:02',
    caption: [{at: 32.5, text: "Break's due.", big: true}, {at: 34, text: 'He asks nicely.'}],
    ignore: {at: 41.25, text: 'You ignore him.'},
    cardIn: 33,
    kicker: '50 MIN SITTING · BREAK IS DUE',
    title: 'Psst. Down here.',
    titleAt: 33.75, titleCps: 16,
    body: "That's 50 minutes. Stand up with me for 5?",
    bodyAt: 36, bodyCps: 34,
    buttonsIn: 38.5,
    select: [{at: 39.25, i: 0}, {at: 40.25, i: 1}],
    press: 41,
    blinks: [35.5, 39.75],
};
DUE.titleTimes = typeTimes(DUE.title, DUE.titleAt, DUE.titleCps, 7);
DUE.bodyTimes = typeTimes(DUE.body, DUE.bodyAt, DUE.bodyCps, 11);

// 4. Each level is louder than the last. The time under each says how late you are.
export const LADDER = {
    caption: {at: 43.25, text: 'So he gets louder.'},
    tiles: [
        {n: '01', label: 'HEADS-UP', when: 'IN 2 MIN', pose: 'lean', line: 'Two minutes. Wrap up the sentence.'},
        {n: '02', label: 'NUDGE', when: 'DUE NOW', pose: 'question', line: 'Psst. Down here.'},
        {n: '03', label: 'NAG', when: '+3 MIN', pose: 'knot', line: "Hi. It's me. Your spine."},
        {n: '04', label: 'PRESSURE', when: '+8 MIN', pose: 'slump', line: 'FINAL NOTICE.'},
        {n: '05', label: 'TAKEOVER', when: '+15 MIN', pose: 'tall', line: 'GET UP.'},
    ],
    select: [43.75, 44.75, 45.75, 46.75, 47.75],
    riserFrom: 43, riserTo: 53,
};

export const NOTICE = {
    count: [{at: 49, s: 3}, {at: 50, s: 2}, {at: 51, s: 1}, {at: 52, s: 0}],
    sweat: [49.75, 51.25],
    kicker: 'LEVEL 4 OF 5 · 8 MIN OVERDUE',
    title: 'FINAL NOTICE.',
    body: 'One of us has to stand up, and I do not have legs.',
};

export const GETUP = {
    get: 53, up: 53.75,
    kicker: 'TAKEOVER · IGNORED FOR 15 MINUTES', kickerAt: 54.25,
    caption: {at: 55, text: 'He takes over the screen until you stand up.'},
};

// 5. The payoff, in the same two-figure frame as the cause: you stand, he stands, the timer resets.
export const PAYOFF = {
    rise: 58,
    caption: [{at: 58.5, text: 'You stand up.', big: true}, {at: 59.75, text: 'So does he.', big: true, warm: true}],
    quip: {at: 60.75, text: 'Reach up. Like me. Higher.'},
    sparkle: 61.25,
    reset: 63.5, // the sitting timer empties, the next break is 50 minutes away again
    blinks: [65.25],
};

export const FEATURES = [
    {at: 68, icon: 'eye', title: 'EYE BREAKS', sub: 'Every 20 minutes, look away for 20 seconds.', act: 69.5},
    {at: 71.5, icon: 'water', title: 'WATER, COUNTED', sub: 'One click per glass. Goal: 8 a day.', act: 72.25},
    {at: 75, icon: 'streak', title: 'STREAKS', sub: 'Days in a row you took your breaks.', act: 76},
    {at: 78.5, icon: 'mic', title: 'QUIET ON CALLS', sub: 'Mic or camera on? He waits until you hang up.', act: 79.25},
];

export const END = {
    pop: 82.5,
    name: 83,
    line: {at: 84, text: 'A break reminder that lives in your top bar.'},
    meta: {at: 85.5, text: 'FREE AND OPEN SOURCE · GNOME TODAY, MORE PLATFORMS COMING'},
    blinks: [86.75, 89.25],
    fadeFrom: 90.5, fadeTo: 92,
};

// tokens of "code" in the desk shot: when each one appears (seconds). Also the soft key clicks.
export function deskTokens() {
    const out = [];
    let t = b(DESK.typeFrom);
    let i = 0;
    while (t < b(DESK.typeTo)) {
        out.push(t);
        const x = Math.sin(i * 91.7) * 43758.5453;
        t += (1 / DESK.tokensPerSec) * (0.6 + (x - Math.floor(x)) * 0.8);
        i++;
    }
    return out;
}

// ---------------------------------------------------------------- sound cues
// Every cue names the beat (or exact second) of the visible event that causes it.
export function cues() {
    const c = [];
    const at = (beat, type, p = {}) => c.push({t: b(beat), type, ...p});
    const atS = (sec, type, p = {}) => c.push({t: sec, type, ...p});

    // desk: a fade up, someone typing, the gold ring finds him, the camera pushes in
    at(0, 'whoosh', {dur: 1.6, from: 180, to: 700, gain: 0.22, pan: -0.3});
    deskTokens().forEach((t, i) => atS(t, 'key', {seed: i + 501, space: i % 4 === 3, gain: 0.16}));
    at(DESK.ring, 'tick', {f: 2300, gain: 0.42});
    at(DESK.pushFrom, 'whoosh', {dur: 2.4, from: 300, to: 1400, gain: 0.42, pan: 0.5});
    at(DESK.pushTo, 'tick', {f: 2600, gain: 0.35});
    for (const bl of DESK.blinks) at(bl, 'blink', {gain: 0.28});

    // mirror: a thud on the cut, a soft tick per minute, a squish on each pose change
    at(14, 'thud', {gain: 0.5, f: 62});
    at(14, 'whoosh', {dur: 0.9, from: 900, to: 200, gain: 0.28, pan: 0});
    let last = sitMinute(14);
    for (let f = Math.round(b(14) * FPS); f < Math.round(b(32) * FPS); f++) {
        const m = sitMinute(f / FPS / BEAT);
        if (m !== last) {
            atS(f / FPS, 'tick', {f: 4200 + (m % 2) * 400, gain: 0.1, short: true});
            last = m;
        }
    }
    for (const m of MIRROR.morphs) at(m.at, 'squish', {gain: 0.6, down: m.to === 'slump' ? 1.4 : 1});
    for (const bl of MIRROR.blinks) at(bl, 'blink', {gain: 0.22});

    // due
    at(32, 'thud', {gain: 0.4, f: 66});
    at(DUE.cardIn, 'pop', {gain: 0.55});
    at(DUE.cardIn, 'whoosh', {dur: 0.7, from: 1500, to: 400, gain: 0.25, pan: 0.4});
    DUE.titleTimes.forEach((t, i) => atS(t, 'key', {seed: i + 3, space: DUE.title[i] === ' ', gain: 0.5}));
    DUE.bodyTimes.forEach((t, i) => atS(t, 'key', {seed: i + 101, space: DUE.body[i] === ' ', gain: 0.3}));
    at(DUE.buttonsIn, 'pop', {gain: 0.25, f: 900});
    for (const s of DUE.select) at(s.at, 'tick', {f: 2600, gain: 0.4});
    at(DUE.press, 'press', {gain: 0.6});
    for (const bl of DUE.blinks) at(bl, 'blink', {gain: 0.22});

    // ladder: the selection climbs while the tension tone rises
    at(43, 'whoosh', {dur: 1.2, from: 400, to: 2400, gain: 0.4, pan: -0.5});
    LADDER.select.forEach((s, i) => at(s, 'tick', {f: 1800 + i * 260, gain: 0.45 + i * 0.05}));
    c.push({t: b(LADDER.riserFrom), type: 'riser', dur: b(LADDER.riserTo) - b(LADDER.riserFrom), gain: 0.8});

    // final notice
    at(49, 'thud', {gain: 0.7, f: 55});
    NOTICE.count.forEach(k => at(k.at, 'count', {gain: 0.35 + (3 - k.s) * 0.1, f: 1200 + (3 - k.s) * 140}));
    for (const s of NOTICE.sweat) at(s, 'drip', {gain: 0.4});

    // takeover
    at(GETUP.get, 'hit', {gain: 0.85});
    at(GETUP.up, 'hit', {gain: 0.75, small: true});
    at(GETUP.kickerAt, 'tick', {f: 3000, gain: 0.25});

    // payoff: both of them spring up, a sparkle, the timer resets
    at(PAYOFF.rise, 'whoosh', {dur: 0.9, from: 250, to: 1800, gain: 0.45, pan: 0});
    at(PAYOFF.rise + 0.5, 'boing', {gain: 0.5});
    at(PAYOFF.sparkle, 'shimmer', {gain: 0.38});
    at(PAYOFF.reset, 'pluck', {f: 523.25, gain: 0.4});
    at(PAYOFF.reset + 0.25, 'pluck', {f: 659.25, gain: 0.36});
    at(PAYOFF.reset + 0.5, 'pluck', {f: 783.99, gain: 0.34});
    for (const bl of PAYOFF.blinks) at(bl, 'blink', {gain: 0.22});

    // features: a hard cut and a crisp tick on each, and the small thing that moves in each icon
    FEATURES.forEach((k, i) => {
        at(k.at, 'card', {gain: 0.5, f: 2100 + i * 60});
        if (k.icon === 'eye') at(k.act, 'blink', {gain: 0.3});
        if (k.icon === 'water') at(k.act, 'drip', {gain: 0.35});
        if (k.icon === 'streak') at(k.act, 'tick', {f: 3100, gain: 0.32});
        if (k.icon === 'mic') at(k.act, 'pop', {gain: 0.22, f: 500});
    });

    // end card
    at(END.pop, 'end', {gain: 0.9});
    at(END.meta.at, 'tick', {f: 2400, gain: 0.2});
    for (const bl of END.blinks) at(bl, 'blink', {gain: 0.28});

    return c.sort((a, z) => a.t - z.t);
}
