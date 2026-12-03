// The one timeline. Both the picture (src/main.js) and the sound (audio/synth.mjs) read this file,
// so every sound is placed by the same numbers that place the thing you see.
//
// Everything is written in beats on a 120 BPM grid (1 beat = 0.5 s = 30 frames at 60 fps).
// Cuts land on whole or half beats.

export const FPS = 60;
export const W = 1920;
export const H = 1080;
export const BPM = 120;
export const BEAT = 60 / BPM;
export const b = n => n * BEAT; // beats -> seconds
export const TOTAL_BEATS = 76;
export const DURATION = b(TOTAL_BEATS); // 38 s
export const FRAMES = Math.round(DURATION * FPS);

// ---------------------------------------------------------------- shots (beats)
export const SHOTS = [
    {id: 'glass', from: 0, to: 4, name: 'Black glass'},
    {id: 'topbar', from: 4, to: 12, name: 'The top bar'},
    {id: 'posture', from: 12, to: 26, name: 'Posture'},
    {id: 'nudge', from: 26, to: 36, name: 'The nudge'},
    {id: 'ladder', from: 36, to: 42, name: 'Escalation'},
    {id: 'notice', from: 42, to: 47, name: 'Final notice'},
    {id: 'getup', from: 47, to: 51, name: 'Takeover'},
    {id: 'stretch', from: 51, to: 56, name: 'Reach up'},
    {id: 'cards', from: 56, to: 68, name: 'Feature cards'},
    {id: 'black', from: 68, to: 68.5, name: 'Black'},
    {id: 'mark', from: 68.5, to: 76, name: 'The mark'},
];

export function shotAt(beat) {
    for (const s of SHOTS)
        if (beat >= s.from && beat < s.to)
            return s;
    return SHOTS[SHOTS.length - 1];
}

// ---------------------------------------------------------------- deterministic randomness
export function rng(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Times (seconds) at which each character of `text` appears. Human rhythm: a little jitter,
// a beat longer after punctuation. Used for the letters on screen and for the key clicks.
export function typeTimes(text, startBeat, cps, seed = 1) {
    const r = rng(seed);
    const out = [];
    let t = b(startBeat);
    for (let i = 0; i < text.length; i++) {
        out.push(t);
        const ch = text[i];
        let gap = (1 / cps) * (0.7 + r() * 0.6);
        if ('.,?!'.includes(ch)) gap += 2.2 / cps;
        if (ch === ' ') gap *= 0.8;
        t += gap;
    }
    return out;
}

export function typedCount(times, sec) {
    let n = 0;
    while (n < times.length && times[n] <= sec) n++;
    return n;
}

// ---------------------------------------------------------------- shot data

export const TOPBAR = {
    clock: 'Thu 3 Dec  14:02',
    arrive: 9, // the camera settles on Noodle
    blinks: [9.75, 11.25],
    tickTo: 10.5, // "48m" becomes "47m"
};

export const POSTURE = {
    // pose changes, with the spring that throws him past the target and back
    morphs: [{at: 16, from: 'upright', to: 'lean'}, {at: 20, from: 'lean', to: 'slump'}],
    quips: [
        {at: 12.5, text: 'Spine like a breadstick. Enjoy it.'},
        {at: 16.5, text: 'A slight lean. Nothing to tell your mother about.'},
        {at: 20.5, text: 'I am becoming a croissant.'},
    ],
    // the sitting clock runs from minute 0 to 49 across the shot
    clockFrom: 12, clockTo: 25.5, minFrom: 4, minTo: 49,
    blinks: [14.25, 18.5, 23.25],
};

export function postureMinute(beat) {
    const {clockFrom, clockTo, minFrom, minTo} = POSTURE;
    const u = Math.min(1, Math.max(0, (beat - clockFrom) / (clockTo - clockFrom)));
    // eases in so the minutes run faster as he slumps
    const e = u * u * (3 - 2 * u) * 0.6 + u * 0.4;
    return Math.floor(minFrom + (minTo - minFrom) * e);
}

export const NUDGE = {
    cardIn: 26,
    kicker: 'MINUTE 50 · BREAK IS DUE',
    title: 'Psst. Down here.',
    titleAt: 27, titleCps: 13,
    body: "That's 50 minutes. Stand up with me for 5?",
    bodyAt: 30, bodyCps: 30,
    buttonsIn: 32.5,
    select: [{at: 33.5, i: 0}, {at: 34.5, i: 1}],
    press: 35.25,
};
NUDGE.titleTimes = typeTimes(NUDGE.title, NUDGE.titleAt, NUDGE.titleCps, 7);
NUDGE.bodyTimes = typeTimes(NUDGE.body, NUDGE.bodyAt, NUDGE.bodyCps, 11);

export const LADDER = {
    tiles: [
        {n: '01', label: 'HEADS-UP', pose: 'lean', line: 'Two minutes. Wrap up the sentence.'},
        {n: '02', label: 'NUDGE', pose: 'question', line: 'Psst. Down here.'},
        {n: '03', label: 'NAG', pose: 'knot', line: "Hi. It's me. Your spine."},
        {n: '04', label: 'PRESSURE', pose: 'slump', line: 'FINAL NOTICE.'},
        {n: '05', label: 'TAKEOVER', pose: 'tall', line: 'GET UP.'},
    ],
    select: [36.5, 37.75, 38.75, 39.5, 40.25],
    riserFrom: 36, riserTo: 47,
};

export const NOTICE = {
    cardIn: 42,
    count: [{at: 42, s: 4}, {at: 43, s: 3}, {at: 44, s: 2}, {at: 45, s: 1}, {at: 46, s: 0}],
    sweat: [43.5, 45.5],
    title: 'FINAL NOTICE.',
    body: 'One of us has to stand up, and I do not have legs.',
};

export const GETUP = {
    get: 47, up: 47.75,
    kicker: 'TAKEOVER · IGNORED FOR 15 MINUTES', kickerAt: 48.5,
};

export const STRETCH = {
    rise: 51,
    lines: [{at: 52, text: 'Reach up.'}, {at: 53, text: 'Like me.'}, {at: 54, text: 'Higher.', mint: true}],
    sparkle: 54.5,
    sub: {at: 55, text: 'Pretend the ceiling owes you money.'},
};

// Rapid monospace cards. `glyph` is the little Noodle beside the words.
export const CARDS = [
    {at: 56, glyph: 'peek', text: 'EYE BREAKS, EVERY 20 MIN'},
    {at: 57.5, glyph: 'drop', text: 'WATER, COUNTED'},
    {at: 59, glyph: 'stretch', text: 'STREAKS'},
    {at: 60.5, glyph: 'held', text: 'QUIET WHILE YOU ARE ON A CALL'},
    {at: 62, glyph: 'upright', text: 'FREE AND OPEN SOURCE'},
    {at: 63.5, glyph: null, text: 'NOODLE', lead: true},
    {at: 64.5, glyph: null, text: 'NOODLE', centre: true},
    {at: 65.5, glyph: null, text: 'NOODLE', centre: true, sub: 'STAND UP WITH ME'},
];

export const MARK = {
    from: 68.5,
    pop: 69,
    word: 70,
    blinks: [70.75, 73],
    fadeFrom: 74.5, fadeTo: 76,
};

// ---------------------------------------------------------------- sound cues
// Every cue names the beat (or exact second) of the visible event that causes it.
export function cues() {
    const c = [];
    const at = (beat, type, p = {}) => c.push({t: b(beat), type, ...p});
    const atS = (sec, type, p = {}) => c.push({t: sec, type, ...p});

    // glass: the light streak crosses the surface
    at(0.25, 'whoosh', {dur: 1.9, from: 180, to: 900, gain: 0.35, pan: -0.4});
    // topbar: the camera glides along the bar and lands on Noodle
    at(4, 'whoosh', {dur: 2.6, from: 300, to: 1400, gain: 0.45, pan: 0.5});
    at(4, 'thud', {gain: 0.35, f: 70});
    at(TOPBAR.arrive, 'tick', {f: 2300, gain: 0.4});
    for (const bl of TOPBAR.blinks) at(bl, 'blink', {gain: 0.3});
    at(TOPBAR.tickTo, 'tick', {f: 3100, gain: 0.32});

    // posture
    at(12, 'thud', {gain: 0.5, f: 62});
    at(12, 'whoosh', {dur: 0.9, from: 900, to: 200, gain: 0.3, pan: 0});
    let last = postureMinute(12);
    for (let f = Math.round(b(12) * FPS); f < Math.round(b(26) * FPS); f++) {
        const m = postureMinute(f / FPS / BEAT);
        if (m !== last) {
            atS(f / FPS, 'tick', {f: 4200 + (m % 2) * 400, gain: 0.11, short: true});
            last = m;
        }
    }
    for (const m of POSTURE.morphs) at(m.at, 'squish', {gain: 0.6, down: m.to === 'slump' ? 1.4 : 1});
    for (const bl of POSTURE.blinks) at(bl, 'blink', {gain: 0.22});

    // nudge
    at(NUDGE.cardIn, 'pop', {gain: 0.55});
    at(NUDGE.cardIn, 'whoosh', {dur: 0.7, from: 1500, to: 400, gain: 0.25, pan: 0.3});
    NUDGE.titleTimes.forEach((t, i) => atS(t, 'key', {seed: i + 3, space: NUDGE.title[i] === ' ', gain: 0.55}));
    NUDGE.bodyTimes.forEach((t, i) => atS(t, 'key', {seed: i + 101, space: NUDGE.body[i] === ' ', gain: 0.32}));
    at(NUDGE.buttonsIn, 'pop', {gain: 0.25, f: 900});
    for (const s of NUDGE.select) at(s.at, 'tick', {f: 2600, gain: 0.4});
    at(NUDGE.press, 'press', {gain: 0.6});

    // ladder: the selection jumps level to level while the tension tone climbs
    at(36, 'whoosh', {dur: 1.2, from: 400, to: 2400, gain: 0.4, pan: -0.5});
    LADDER.select.forEach((s, i) => at(s, 'tick', {f: 1800 + i * 260, gain: 0.45 + i * 0.05}));
    c.push({t: b(LADDER.riserFrom), type: 'riser', dur: b(LADDER.riserTo) - b(LADDER.riserFrom), gain: 0.8});

    // final notice
    at(NOTICE.cardIn, 'thud', {gain: 0.7, f: 55});
    for (const k of NOTICE.count) if (k.at > NOTICE.cardIn) at(k.at, 'count', {gain: 0.35 + (4 - k.s) * 0.08, f: 1200 + (4 - k.s) * 120});
    for (const s of NOTICE.sweat) at(s, 'drip', {gain: 0.4});

    // takeover
    at(GETUP.get, 'hit', {gain: 0.85});
    at(GETUP.up, 'hit', {gain: 0.75, small: true});
    at(GETUP.kickerAt, 'tick', {f: 3000, gain: 0.25});

    // stretch
    at(STRETCH.rise, 'whoosh', {dur: 0.9, from: 250, to: 1800, gain: 0.45, pan: 0});
    at(STRETCH.rise + 0.5, 'boing', {gain: 0.5});
    STRETCH.lines.forEach((l, i) => at(l.at, 'pluck', {f: [392, 523.25, 659.25][i], gain: 0.42}));
    at(STRETCH.sparkle, 'shimmer', {gain: 0.4});
    at(STRETCH.sub.at, 'tick', {f: 2800, gain: 0.18});

    // cards: a hard cut and a crisp tick on each
    CARDS.forEach((k, i) => {
        at(k.at, 'card', {gain: k.lead || k.centre ? 0.55 : 0.45, f: k.lead || k.centre ? 1500 : 2100 + i * 40});
        if (k.sub) at(k.at + 0.75, 'tick', {f: 2400, gain: 0.3});
    });


    // the mark
    at(MARK.pop, 'end', {gain: 0.9});
    for (const bl of MARK.blinks) at(bl, 'blink', {gain: 0.3});

    return c.sort((a, z) => a.t - z.t);
}
