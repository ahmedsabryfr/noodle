// The beat grid and the small timing helpers both versions of the video share.
// Everything is written in beats on a 120 BPM grid (1 beat = 0.5 s = 30 frames at 60 fps).

export const FPS = 60;
export const W = 1920;
export const H = 1080;
export const BPM = 120;
export const BEAT = 60 / BPM;
export const b = n => n * BEAT; // beats -> seconds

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

export function shotAtIn(shots, beat) {
    for (const s of shots)
        if (beat >= s.from && beat < s.to)
            return s;
    return shots[shots.length - 1];
}
