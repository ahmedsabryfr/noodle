// The one timeline. The picture (src/main.js) and the sound (audio/synth.mjs) both read this file,
// so every sound sits on the same number that places the thing you see.
//
// Everything is in beats on a 120 BPM grid: 1 beat = 0.5 s = 30 frames at 60 fps.
// Cuts land on whole beats. Words and cut-outs land on whole, half or quarter beats.

import {FPS, BEAT, b} from './grid.js';
export {FPS, W, H, BPM, BEAT, b, rng} from './grid.js';

export const TOTAL_BEATS = 84;
export const DURATION = b(TOTAL_BEATS); // 42 s
export const FRAMES = Math.round(DURATION * FPS);

// wipe: how this shot arrives over the one before it (never a cross-fade)
export const SHOTS = [
    {id: 'intro', from: 0, to: 22, name: 'Say hello / the mark / what it is'},
    {id: 'spine', from: 22, to: 34, name: 'He copies your spine', wipe: {type: 'slide', dur: 1.25, dir: 'left', bands: ['#ffc95c', '#ff6f61']}},
    {id: 'nag', from: 34, to: 44, name: 'Sit too long, he nags', wipe: {type: 'circle', dur: 1, x: 1452, y: 452, bands: ['#ff6f61']}},
    {id: 'getup', from: 44, to: 50, name: 'GET UP.', wipe: {type: 'circle', dur: 0.5, x: 1380, y: 560, bands: ['#3b1611']}},
    {id: 'quiet', from: 50, to: 56, name: 'Quiet on calls', wipe: {type: 'blinds', dur: 1, bands: ['#7ef0c4']}},
    {id: 'extras', from: 56, to: 64, name: 'Eye breaks, water, streaks', wipe: {type: 'slide', dur: 1, dir: 'up', bands: ['#8fd6ff']}},
    {id: 'done', from: 64, to: 72, name: '0:00, confetti, less slump', wipe: {type: 'slide', dur: 1, dir: 'left', bands: ['#7ef0c4', '#ffc95c']}},
    {id: 'end', from: 72, to: 84, name: 'End card', wipe: {type: 'panels', dur: 1.5}},
];

export function shotAt(beat) {
    for (const s of SHOTS) if (beat >= s.from && beat < s.to) return s;
    return SHOTS[SHOTS.length - 1];
}

// ---------------------------------------------------------------- shot events (beats, absolute)
export const EV = {
    hello: {flip: 0, dot: 1, draw: 1.5, head: 1.75, wipe: 2, words: [2.5, 3, 3.5], out: 5.5},
    mark: {move: 6, face: 7, letters: [7.5, 7.75, 8, 8.25, 8.5, 8.75], blinks: [10, 11.25]},
    what: {bar: 12, jump: 12, burst: 12.5, lines: [13, 14.5, 15.5], sticker: 16, arrow: 16.5, tick: 18, blinks: [17.5, 20]},
    spine: {words: [22.5, 23, 23.5], lean: 26, slump: 30, quips: [24, 26.5, 30.5], tags: 24.5, minFrom: 4, minTo: 49},
    nag: {words: [34.5, 35.5], cards: [36, 38, 40, 42], count: [42.5, 43, 43.5]},
    getup: {kicker: 44.25, get: 44.5, up: 45, sub: 46, stand: 47, stretch: 47.5, drape: 44.5},
    quiet: {words: [50.5, 51.5], person: 50.25, call: 51, chips: [52, 52.5, 53], noodle: 53.5, bubble: 54},
    extras: {eye: 56, water: 58.5, streak: 61, blink: 57.25, sip: 59.75, plus: 62.5},
    done: {counts: [64, 65, 66, 67], burst: 67, people: 67.25, words: [68, 69.5], sub: 70.5},
    end: {close: 72, open: 72.75, logo: 73, letters: [73.25, 73.375, 73.5, 73.625, 73.75, 73.875], tag: 74.5, chip: 75.5, blinks: [77.5, 81.5], hop: 79},
};

// minutes shown on the sitting dial in the spine shot
export function sitMinute(beat) {
    const {minFrom, minTo} = EV.spine;
    const u = Math.min(1, Math.max(0, (beat - 22.5) / (33 - 22.5)));
    return Math.round(minFrom + (minTo - minFrom) * u);
}

// ---------------------------------------------------------------- sound cues
// The groove: a soft low knock on beats 1 and 3, a woodblock on 2 and 4, a tick on every off-beat.
// It thins out where the picture wants air (the "quiet on calls" shot whispers) and stops before the end chime.
export function cues() {
    const c = [];
    const add = (beat, type, o = {}) => c.push({t: b(beat), beat, type, ...o});
    const bed = (from, to, lvl = 1, opt = {}) => {
        for (let k = Math.ceil(from * 2) / 2; k < to - 1e-9; k += 0.5) {
            const onBeat = Math.abs(k - Math.round(k)) < 1e-6;
            const inBar = ((Math.round(k * 2) / 2) % 4 + 4) % 4;
            if (onBeat && (inBar === 0 || inBar === 2) && !opt.noKnock) add(k, 'knock', {gain: 0.34 * lvl});
            if (onBeat && (inBar === 1 || inBar === 3) && !opt.noWood) add(k, 'wood', {gain: 0.17 * lvl, f: inBar === 1 ? 820 : 760});
            if (!onBeat) add(k, 'hat', {gain: 0.07 * lvl});
        }
    };
    // ---- the bed
    bed(0, 2, 0.6, {noWood: true});
    bed(2, 21.5, 1);
    bed(22, 33.5, 1);
    bed(34, 44, 1.05);
    bed(46, 50, 0.9);
    bed(50, 56, 0.35, {noKnock: true});
    bed(56, 63.75, 1);
    bed(64, 67, 0.5, {noWood: true});
    bed(67, 72, 1.05);

    // ---- shot cuts: a whoosh into each wipe, a rimshot where it lands
    for (const s of SHOTS) {
        if (!s.wipe) continue;
        add(s.from - 0.12, 'whoosh', {dur: Math.max(0.35, b(s.wipe.dur) + 0.12), from: 500, to: 4200, gain: 0.32, pan: s.wipe.dir === 'left' ? 0.5 : 0});
        add(s.from + s.wipe.dur * 0.5, 'rim', {gain: 0.3});
    }

    // ---- intro
    const H = EV.hello;
    add(H.flip, 'flip', {gain: 0.45});
    add(H.dot, 'pop', {f: 520, gain: 0.45});
    add(H.draw, 'zip', {dur: 0.35, gain: 0.28});
    add(H.head, 'pop', {f: 700, gain: 0.4});
    add(H.wipe, 'whoosh', {dur: 0.5, from: 300, to: 3000, gain: 0.35});
    H.words.forEach((w, i) => add(w, 'block', {f: [660, 790, 990][i], gain: 0.5}));
    add(H.out, 'flip', {gain: 0.3, pan: -0.3});
    const M = EV.mark;
    add(M.move, 'whoosh', {dur: 0.5, from: 600, to: 2400, gain: 0.25, pan: 0.4});
    add(M.face, 'boing', {gain: 0.42});
    M.letters.forEach((w, i) => add(w, 'block', {f: 520 * Math.pow(2, [0, 2, 4, 5, 7, 9][i] / 12), gain: 0.38, pan: -0.4 + i * 0.16}));
    add(M.letters[5] + 0.25, 'rim', {gain: 0.38});
    M.blinks.forEach(w => add(w, 'blink', {gain: 0.22}));
    const Wt = EV.what;
    add(Wt.bar, 'flip', {gain: 0.45});
    add(Wt.bar + 0.33, 'pop', {f: 880, gain: 0.3, pan: 0.6});
    for (let i = 0; i < 5; i++) add(Wt.burst + i / 12, 'flip', {gain: 0.22, pan: -0.5 + i * 0.25, seed: i});
    Wt.lines.forEach(w => add(w, 'pop', {f: 600, gain: 0.4}));
    add(Wt.sticker, 'slap', {gain: 0.4});
    add(Wt.arrow, 'zip', {dur: 0.4, gain: 0.25, pan: 0.5});
    add(Wt.arrow + 0.75, 'tick', {f: 2600, gain: 0.3, pan: 0.7});
    Wt.blinks.forEach(w => add(w, 'blink', {gain: 0.18, pan: 0.7}));

    // ---- spine
    const S = EV.spine;
    S.words.forEach((w, i) => add(w, 'block', {f: [700, 800, 940][i], gain: 0.42}));
    add(S.lean, 'squish', {gain: 0.4});
    add(S.slump, 'squish', {down: 1.5, gain: 0.48});
    S.quips.forEach(w => add(w, 'pop', {f: 1000, gain: 0.25, pan: 0.5}));
    add(S.tags, 'slap', {gain: 0.25});

    // ---- nag
    const N = EV.nag;
    N.words.forEach((w, i) => add(w, 'block', {f: [740, 560][i], gain: 0.5}));
    N.cards.forEach((w, i) => { add(w, 'flip', {gain: 0.35 + i * 0.05, pan: 0.5}); add(w + 0.02, 'pop', {f: 500 + i * 160, gain: 0.3 + i * 0.05, pan: 0.4}); });
    add(N.cards[2] + 0.5, 'boing', {gain: 0.3});
    N.count.forEach((w, i) => add(w, 'count', {f: 1200 + i * 150, gain: 0.32 + i * 0.05}));
    add(N.cards[3], 'riser', {dur: b(44 - N.cards[3]), gain: 0.32});

    // ---- get up: one beat of nothing but the hit
    const G = EV.getup;
    add(G.get, 'hit', {gain: 0.85});
    add(G.up, 'hit', {small: true, gain: 0.7});
    add(G.sub, 'pop', {f: 760, gain: 0.25});
    add(G.stand, 'boing', {gain: 0.45});
    add(G.stretch, 'shimmer', {gain: 0.3});

    // ---- quiet: everything drops to a whisper
    const Q = EV.quiet;
    add(Q.words[0] - 0.4, 'shh', {gain: 0.3});
    Q.words.forEach(w => add(w, 'pop', {f: 420, gain: 0.25}));
    Q.chips.forEach((w, i) => add(w, 'tick', {f: 1800 + i * 300, gain: 0.2}));
    add(Q.noodle, 'pop', {f: 520, gain: 0.22});
    add(Q.bubble, 'blink', {gain: 0.15});

    // ---- extras carousel
    const X = EV.extras;
    add(X.blink, 'blink', {gain: 0.3});
    add(X.water, 'whoosh', {dur: 0.45, from: 800, to: 5000, gain: 0.28, pan: 0.6});
    add(X.sip, 'clink', {gain: 0.5});
    add(X.streak, 'whoosh', {dur: 0.45, from: 800, to: 5000, gain: 0.28, pan: 0.6});
    add(X.plus, 'pop', {f: 980, gain: 0.35});
    [56.25, 58.75, 61.25].forEach(w => add(w, 'block', {f: 880, gain: 0.35}));

    // ---- done: the countdown, then the burst
    const D = EV.done;
    D.counts.slice(0, 3).forEach((w, i) => add(w, 'count', {f: 1100 + i * 120, gain: 0.35}));
    add(D.burst, 'confetti', {gain: 0.6});
    add(D.burst, 'hit', {small: true, gain: 0.45});
    add(D.people, 'boing', {gain: 0.3});
    D.words.forEach((w, i) => add(w, 'block', {f: [660, 990][i], gain: 0.5}));
    add(D.sub, 'pop', {f: 900, gain: 0.25});

    // ---- end card: panels slam shut, open, then the one chime
    const E = EV.end;
    add(E.close + 0.5, 'slap', {gain: 0.45});
    add(E.open, 'flip', {gain: 0.35});
    add(E.logo, 'chime', {gain: 0.6});
    add(E.tag, 'tick', {f: 2200, gain: 0.18});
    add(E.chip, 'tick', {f: 2600, gain: 0.18});
    E.blinks.forEach(w => add(w, 'blink', {gain: 0.16}));
    add(E.hop, 'boing', {gain: 0.22});
    add(E.hop + 0.75, 'block', {f: 520, gain: 0.25});

    return c.sort((a, z) => a.t - z.t);
}
