// Sound design for the collage video, synthesised from nothing. Reads the cue list from src/timeline.js, the same file that
// times the picture, renders every cue into a stereo bus, adds a small reverb and writes a WAV.
//   node audio/synth.mjs [out.wav]
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {cues, DURATION, rng} from '../src/timeline.js';

const SR = 48000;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- building blocks
const env = {
    // attack then exponential decay (tau seconds)
    ad: (t, a, tau) => (t < 0 ? 0 : t < a ? t / a : Math.exp(-(t - a) / tau)),
};

function biquad(type, f, q) {
    const w = TAU * Math.min(f, SR * 0.45) / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q);
    let b0, b1, b2, a0, a1, a2;
    if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; }
    else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; }
    else { b0 = al; b1 = 0; b2 = -al; } // band pass, 0 dB peak
    a0 = 1 + al; a1 = -2 * c; a2 = 1 - al;
    return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}
// filter with a frequency that may move: fq(i) gives the cutoff at sample i
function filt(x, type, fq, q = 0.707) {
    const y = new Float32Array(x.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, co = null;
    for (let i = 0; i < x.length; i++) {
        if (i % 32 === 0) co = biquad(type, typeof fq === 'function' ? fq(i) : fq, q);
        const [b0, b1, b2, a1, a2] = co;
        const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
        x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
    }
    return y;
}
function noise(n, seed) {
    const r = rng(seed);
    const o = new Float32Array(n);
    for (let i = 0; i < n; i++) o[i] = r() * 2 - 1;
    return o;
}
const N = sec => Math.max(1, Math.round(sec * SR));
// sine with a frequency curve fr(t) and amplitude curve am(t)
function osc(sec, fr, am, phase = 0, shape = 'sin') {
    const n = N(sec), o = new Float32Array(n);
    let ph = phase;
    for (let i = 0; i < n; i++) {
        const t = i / SR;
        ph += TAU * fr(t) / SR;
        let v = Math.sin(ph);
        if (shape === 'saw') { v = 0; for (let k = 1; k <= 7; k++) v += Math.sin(ph * k) / k; v *= 0.55; }
        o[i] = v * am(t);
    }
    return o;
}
function mixInto(dst, src, g = 1) {
    for (let i = 0; i < Math.min(dst.length, src.length); i++) dst[i] += src[i] * g;
    return dst;
}
function shapeEnv(x, am) {
    for (let i = 0; i < x.length; i++) x[i] *= am(i / SR);
    return x;
}

// ---------------------------------------------------------------- the sounds
const S = {
    whoosh({dur, from, to}, seed) {
        const n = N(dur);
        const nz = noise(n, seed);
        const bp = filt(nz, 'bp', i => from * Math.pow(to / from, i / n), 0.9);
        const body = filt(noise(n, seed + 1), 'lp', i => 200 + 500 * (i / n), 0.7);
        const o = new Float32Array(n);
        for (let i = 0; i < n; i++) {
            const u = i / n;
            const e = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 2);
            o[i] = (bp[i] * 1.6 + body[i] * 0.6) * e;
        }
        return {mono: o, send: 0.3, panMove: true};
    },
    tick({f = 2500, short}, seed) {
        const d = short ? 0.012 : 0.028;
        const o = osc(0.08, () => f, t => env.ad(t, 0.0008, d));
        const clk = filt(noise(N(0.004), seed), 'hp', 3000);
        mixInto(o, shapeEnv(clk, t => 1 - t / 0.004), 0.5);
        return {mono: o, send: 0.14};
    },
    blink() {
        const o = osc(0.09, t => 2300 + 1500 * Math.min(1, t / 0.03), t => env.ad(t, 0.002, 0.022));
        return {mono: o, send: 0.25};
    },
    thud({f = 70}, seed) {
        const o = osc(0.6, t => f + f * 1.2 * Math.exp(-t / 0.03), t => env.ad(t, 0.002, 0.16));
        const nz = filt(noise(N(0.08), seed), 'lp', 900);
        mixInto(o, shapeEnv(nz, t => env.ad(t, 0.001, 0.02)), 0.6);
        return {mono: o, send: 0.2};
    },
    squish({down = 1}, seed) {
        // a rubbery "bwomp": the pitch sags, a wobble that dies away
        const o = osc(0.7, t => (380 * Math.exp(-t / 0.14) + 150) / down * (1 + 0.09 * Math.sin(TAU * 17 * t) * Math.exp(-t / 0.18)), t => env.ad(t, 0.006, 0.17));
        const sub = osc(0.4, t => 90 / down, t => env.ad(t, 0.004, 0.09));
        mixInto(o, sub, 0.7);
        const nz = filt(noise(N(0.05), seed), 'bp', 1800, 1.2);
        mixInto(o, shapeEnv(nz, t => env.ad(t, 0.001, 0.012)), 0.4);
        return {mono: o, send: 0.22};
    },
    pop({f = 620}, seed) {
        const o = osc(0.25, t => f + f * 0.8 * Math.exp(-t / 0.012), t => env.ad(t, 0.001, 0.05));
        const clk = filt(noise(N(0.006), seed), 'hp', 2500);
        mixInto(o, shapeEnv(clk, t => 1 - t / 0.006), 0.35);
        return {mono: o, send: 0.2};
    },
    key({space}, seed) {
        const r = rng(seed * 7919);
        const pitch = 0.9 + r() * 0.2;
        const n = N(0.16);
        const o = new Float32Array(n);
        // the top click
        const clk = filt(noise(N(0.006), seed), 'bp', (3200 + r() * 1800) * pitch, 1.4);
        mixInto(o, shapeEnv(clk, t => env.ad(t, 0.0003, 0.0018)), 2.6);
        // the thock of the key bottoming out
        const body = osc(0.06, () => (space ? 120 : 210 + r() * 60) * pitch, t => env.ad(t, 0.0008, space ? 0.022 : 0.012));
        mixInto(o, body, space ? 0.9 : 0.6);
        const bn = filt(noise(N(0.03), seed + 5), 'lp', space ? 900 : 1600);
        mixInto(o, shapeEnv(bn, t => env.ad(t, 0.0005, 0.006)), 0.7);
        // and the quieter release
        const rel = filt(noise(N(0.004), seed + 9), 'bp', 2600 * pitch, 1.2);
        const off = N(0.06 + r() * 0.03);
        for (let i = 0; i < rel.length && off + i < n; i++) o[off + i] += rel[i] * (1 - i / rel.length) * 0.5;
        return {mono: o, send: 0.08, pan: (r() - 0.5) * 0.3, gainJitter: 0.8 + r() * 0.4};
    },
    press(_, seed) {
        const o = osc(0.3, t => 150 + 90 * Math.exp(-t / 0.02), t => env.ad(t, 0.001, 0.05));
        const clk = filt(noise(N(0.01), seed), 'bp', 2400, 1);
        mixInto(o, shapeEnv(clk, t => env.ad(t, 0.0005, 0.003)), 1.4);
        return {mono: o, send: 0.15};
    },
    riser({dur}, seed) {
        const n = N(dur);
        const tone = osc(dur, t => 98 * Math.pow(4, Math.pow(t / dur, 1.6)), t => {
            const u = t / dur;
            const trem = 0.65 + 0.35 * Math.sin(TAU * (3 * t + 7 * t * u));
            return Math.pow(u, 1.8) * trem * (u > 0.995 ? (1 - u) / 0.005 : 1);
        }, 0, 'saw');
        const fifth = osc(dur, t => 147 * Math.pow(4, Math.pow(t / dur, 1.6)), t => Math.pow(t / dur, 2.4) * 0.5, 1.1);
        const air = filt(noise(n, seed), 'hp', i => 400 * Math.pow(15, i / n), 0.7);
        const o = new Float32Array(n);
        for (let i = 0; i < n; i++) {
            const u = i / n;
            const cut = u > 0.995 ? (1 - u) / 0.005 : 1;
            o[i] = (tone[i] * 0.7 + fifth[i] * 0.5 + air[i] * Math.pow(u, 3) * 0.9) * cut;
        }
        const lp = filt(o, 'lp', i => 600 + 9000 * Math.pow(i / n, 2), 0.8);
        return {mono: lp, send: 0.3};
    },
    count({f = 1200}, seed) {
        const o = osc(0.2, () => f, t => env.ad(t, 0.0005, 0.03));
        mixInto(o, osc(0.12, () => f * 2.71, t => env.ad(t, 0.0005, 0.012)), 0.4);
        mixInto(o, osc(0.25, t => 80 + 60 * Math.exp(-t / 0.02), t => env.ad(t, 0.001, 0.06)), 0.7);
        const clk = filt(noise(N(0.004), seed), 'hp', 2000);
        mixInto(o, shapeEnv(clk, t => 1 - t / 0.004), 0.4);
        return {mono: o, send: 0.25};
    },
    drip() {
        const o = osc(0.15, t => 500 + 1100 * Math.min(1, t / 0.035), t => env.ad(t, 0.002, 0.03));
        return {mono: o, send: 0.3};
    },
    hit({small}, seed) {
        const L = small ? 1.0 : 2.2;
        const f0 = small ? 72 : 50;
        const o = osc(L, t => f0 + f0 * 1.6 * Math.exp(-t / 0.05), t => env.ad(t, 0.002, small ? 0.22 : 0.55));
        for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * 1.8) / 1.2;
        const nz = filt(noise(N(0.6), seed), 'lp', small ? 4000 : 2600);
        mixInto(o, shapeEnv(nz, t => env.ad(t, 0.001, small ? 0.05 : 0.1)), 0.8);
        const crack = filt(noise(N(0.02), seed + 3), 'hp', 1500);
        mixInto(o, shapeEnv(crack, t => env.ad(t, 0.0003, 0.005)), 1.2);
        mixInto(o, osc(L, () => f0 * 2, t => env.ad(t, 0.004, small ? 0.12 : 0.3)), 0.35);
        return {mono: o, send: small ? 0.3 : 0.45};
    },
    boing() {
        const o = osc(0.8, t => (190 + 160 * Math.min(1, t / 0.25)) * (1 + 0.12 * Math.sin(TAU * 11 * t) * Math.exp(-t / 0.25)), t => env.ad(t, 0.004, 0.2));
        mixInto(o, osc(0.8, t => 2 * (190 + 160 * Math.min(1, t / 0.25)), t => env.ad(t, 0.004, 0.08)), 0.25);
        return {mono: o, send: 0.25};
    },
    pluck({f = 440}) {
        const o = osc(1.2, () => f, t => env.ad(t, 0.003, 0.28));
        mixInto(o, osc(0.5, () => f * 3.93, t => env.ad(t, 0.001, 0.03)), 0.3);
        mixInto(o, osc(0.8, () => f * 2, t => env.ad(t, 0.002, 0.1)), 0.25);
        return {mono: o, send: 0.35};
    },
    shimmer(_, seed) {
        const r = rng(seed);
        const o = new Float32Array(N(1.6));
        for (let k = 0; k < 7; k++) {
            const f = [2093, 2637, 3136, 3951, 4186, 5274, 6272][k] * (1 + (r() - 0.5) * 0.004);
            const d = k * 0.035 + r() * 0.02;
            const s = osc(1.6, () => f, t => (t < d ? 0 : env.ad(t - d, 0.004, 0.35)) * (0.8 + 0.2 * Math.sin(TAU * 7 * t + k)));
            mixInto(o, s, 0.16);
        }
        return {mono: o, send: 0.55, wide: true};
    },
    card({f = 2000}, seed) {
        const o = osc(0.1, () => f, t => env.ad(t, 0.0005, 0.016));
        mixInto(o, osc(0.12, t => 95 + 60 * Math.exp(-t / 0.01), t => env.ad(t, 0.001, 0.035)), 0.8);
        const clk = filt(noise(N(0.003), seed), 'hp', 4000);
        mixInto(o, shapeEnv(clk, t => 1 - t / 0.003), 0.5);
        return {mono: o, send: 0.12};
    },
    // ---- the groove bed: percussion only, no pitch line
    knock(_, seed) {
        // a soft, woody low knock: a body thump with a short click on top (not a kick drum boom)
        const o = osc(0.32, t => 92 + 120 * Math.exp(-t / 0.012), t => env.ad(t, 0.001, 0.07));
        const nz = filt(noise(N(0.04), seed), 'bp', 700, 1.1);
        mixInto(o, shapeEnv(nz, t => env.ad(t, 0.0005, 0.008)), 0.9);
        return {mono: o, send: 0.12};
    },
    wood({f = 800}, seed) {
        // woodblock: two inharmonic modes, very short
        const o = osc(0.12, () => f, t => env.ad(t, 0.0004, 0.022));
        mixInto(o, osc(0.08, () => f * 2.76, t => env.ad(t, 0.0003, 0.009)), 0.45);
        const clk = filt(noise(N(0.005), seed), 'bp', f * 3, 1.5);
        mixInto(o, shapeEnv(clk, t => 1 - t / 0.005), 0.6);
        return {mono: o, send: 0.1, pan: 0.15};
    },
    hat(_, seed) {
        // a closed shaker tick on the off-beats
        const nz = filt(filt(noise(N(0.05), seed), 'hp', 6500), 'bp', 9000, 0.8);
        return {mono: shapeEnv(nz, t => env.ad(t, 0.0015, 0.012)), send: 0.05, pan: -0.25};
    },
    rim(_, seed) {
        // rimshot: a bright crack and a short ringing body
        const o = osc(0.2, () => 1700, t => env.ad(t, 0.0003, 0.014));
        mixInto(o, osc(0.2, () => 470, t => env.ad(t, 0.0005, 0.03)), 0.7);
        const crack = filt(noise(N(0.03), seed), 'hp', 1800);
        mixInto(o, shapeEnv(crack, t => env.ad(t, 0.0002, 0.006)), 1.4);
        return {mono: o, send: 0.22};
    },
    block({f = 700}, seed) {
        // a pitched wood "tok" for each word: like a woodblock, a little rounder
        const o = osc(0.2, t => f * (1 + 0.25 * Math.exp(-t / 0.004)), t => env.ad(t, 0.0005, 0.04));
        mixInto(o, osc(0.12, () => f * 2.4, t => env.ad(t, 0.0003, 0.012)), 0.35);
        const clk = filt(noise(N(0.006), seed), 'bp', 3000, 1.2);
        mixInto(o, shapeEnv(clk, t => 1 - t / 0.006), 0.5);
        mixInto(o, osc(0.15, t => 120 + 80 * Math.exp(-t / 0.01), t => env.ad(t, 0.001, 0.03)), 0.5);
        return {mono: o, send: 0.18};
    },
    flip(_, seed) {
        // paper flip: two or three fluttering bursts of filtered noise
        const n = N(0.2), o = new Float32Array(n);
        const nz = filt(noise(n, seed), 'bp', i => 1800 + 2500 * (i / n), 0.7);
        for (let i = 0; i < n; i++) {
            const t = i / SR;
            const flut = 0.35 + 0.65 * Math.pow(Math.abs(Math.sin(t * Math.PI * 38)), 2);
            o[i] = nz[i] * env.ad(t, 0.004, 0.05) * flut * 1.6;
        }
        const th = osc(0.1, t => 140 + 60 * Math.exp(-t / 0.01), t => env.ad(t, 0.001, 0.025));
        mixInto(o, th, 0.3);
        return {mono: o, send: 0.12};
    },
    slap(_, seed) {
        // a sticker slapped on paper
        const nz = filt(noise(N(0.12), seed), 'lp', 3500);
        const o = shapeEnv(nz, t => env.ad(t, 0.0005, 0.018));
        mixInto(o, osc(0.12, t => 180 + 140 * Math.exp(-t / 0.008), t => env.ad(t, 0.0008, 0.03)), 0.8);
        return {mono: o, send: 0.15};
    },
    zip({dur = 0.4}, seed) {
        // marker on paper: a rising scratchy stroke
        const n = N(dur);
        const nz = filt(noise(n, seed), 'bp', i => 1200 + 3000 * (i / n), 2.5);
        const o = new Float32Array(n);
        for (let i = 0; i < n; i++) {
            const u = i / n;
            o[i] = nz[i] * Math.sin(Math.PI * Math.pow(u, 0.6)) * (0.6 + 0.4 * Math.sin(i / SR * Math.PI * 60)) * 1.5;
        }
        return {mono: o, send: 0.12, panMove: true};
    },
    clink(_, seed) {
        // glass: high inharmonic partials with a slow decay
        const o = new Float32Array(N(1.2));
        [[2640, 0.5, 0.25], [4130, 0.35, 0.16], [6020, 0.22, 0.1], [7480, 0.14, 0.07]].forEach(([f, g, d]) =>
            mixInto(o, osc(1.2, () => f, t => env.ad(t, 0.0004, d)), g));
        const clk = filt(noise(N(0.004), seed), 'hp', 5000);
        mixInto(o, shapeEnv(clk, t => 1 - t / 0.004), 0.5);
        return {mono: o, send: 0.4};
    },
    shh(_, seed) {
        const n = N(0.7);
        const nz = filt(filt(noise(n, seed), 'hp', 2500), 'lp', 7000);
        return {mono: shapeEnv(nz, t => Math.sin(Math.PI * Math.min(1, t / 0.7)) * 0.9), send: 0.3};
    },
    confetti(_, seed) {
        // a party-popper crack, then many tiny paper ticks scattering
        const r = rng(seed);
        const o = new Float32Array(N(1.8));
        const crack = filt(noise(N(0.08), seed), 'hp', 900);
        mixInto(o, shapeEnv(crack, t => env.ad(t, 0.0005, 0.02)), 1.2);
        mixInto(o, osc(0.3, t => 90 + 200 * Math.exp(-t / 0.01), t => env.ad(t, 0.001, 0.06)), 0.8);
        for (let k = 0; k < 46; k++) {
            const at = 0.05 + Math.pow(r(), 1.7) * 1.4;
            const tk = filt(noise(N(0.012), seed + k + 3), 'bp', 2500 + r() * 6000, 2);
            const off = N(at), g = 0.25 * (1 - at / 1.6) * (0.5 + r());
            for (let i = 0; i < tk.length && off + i < o.length; i++) o[off + i] += tk[i] * (1 - i / tk.length) * g;
        }
        return {mono: o, send: 0.3, wide: true};
    },
    chime(_, seed) {
        // the single resolving chime: one bell on C, a soft octave under it, a little air
        const o = new Float32Array(N(3.6));
        const bell = (f, g, d) => [[1, 1], [2.0, 0.42], [2.76, 0.22], [5.4, 0.1], [8.93, 0.05]].forEach(([m, a], k) =>
            mixInto(o, osc(3.6, () => f * m * (1 + (k % 2 ? 0.0009 : -0.0007)), t => env.ad(t, 0.002, d / (1 + k * 0.7))), g * a));
        bell(1046.5, 0.5, 1.4);
        bell(523.25, 0.42, 1.8);
        mixInto(o, osc(1.0, t => 65.4 + 40 * Math.exp(-t / 0.03), t => env.ad(t, 0.002, 0.22)), 0.55);
        const clk = filt(noise(N(0.01), seed), 'bp', 4000, 1);
        mixInto(o, shapeEnv(clk, t => env.ad(t, 0.0003, 0.003)), 0.6);
        mixInto(o, S.shimmer({}, seed + 1).mono, 0.35);
        return {mono: o, send: 0.5, wide: true};
    },
    end(_, seed) {
        const o = new Float32Array(N(3.2));
        // a soft, warm chord, F major add 9, a touch detuned
        [174.6, 349.2, 440, 523.3, 659.3, 784].forEach((f, k) => {
            mixInto(o, osc(3.2, () => f * (1 + (k % 2 ? 0.0015 : -0.0012)), t => env.ad(t, 0.005, 0.55 + k * 0.08)), k === 0 ? 0.35 : 0.18);
        });
        mixInto(o, osc(0.9, t => 58 + 70 * Math.exp(-t / 0.04), t => env.ad(t, 0.002, 0.2)), 0.9);
        const clk = filt(noise(N(0.01), seed), 'bp', 3000, 1);
        mixInto(o, shapeEnv(clk, t => env.ad(t, 0.0003, 0.003)), 0.8);
        const sh = S.shimmer({}, seed + 1).mono;
        mixInto(o, sh, 0.6);
        return {mono: o, send: 0.5, wide: true};
    },
};

// ---------------------------------------------------------------- reverb (Freeverb style)
function reverb(inp) {
    const sc = SR / 44100;
    const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
    const alls = [556, 441, 341, 225];
    const outs = [];
    for (const spread of [0, 23]) {
        const out = new Float32Array(inp.length);
        for (const c of combs) {
            const len = Math.round((c + spread) * sc), buf = new Float32Array(len);
            let idx = 0, store = 0;
            const fb = 0.83, damp = 0.25;
            for (let i = 0; i < inp.length; i++) {
                const y = buf[idx];
                store = y * (1 - damp) + store * damp;
                buf[idx] = inp[i] + store * fb;
                idx = (idx + 1) % len;
                out[i] += y;
            }
        }
        for (const a of alls) {
            const len = Math.round((a + spread) * sc), buf = new Float32Array(len);
            let idx = 0;
            for (let i = 0; i < out.length; i++) {
                const bo = buf[idx];
                const y = -out[i] + bo;
                buf[idx] = out[i] + bo * 0.5;
                idx = (idx + 1) % len;
                out[i] = y;
            }
        }
        outs.push(out);
    }
    return outs;
}

// ---------------------------------------------------------------- render
export function render(list = cues(), seconds = DURATION) {
    const n = Math.round(seconds * SR);
    const L = new Float32Array(n), R = new Float32Array(n), send = new Float32Array(n);
    const placed = [];
    list.forEach((c, k) => {
        const fn = S[c.type];
        if (!fn) throw new Error('no sound for cue type ' + c.type);
        const out = fn(c, 1000 + k * 17 + (c.seed || 0));
        const g = (c.gain ?? 0.5) * (out.gainJitter ?? 1);
        const start = Math.round(c.t * SR);
        const pan0 = c.pan ?? out.pan ?? 0;
        const m = out.mono;
        for (let i = 0; i < m.length && start + i < n; i++) {
            const p = out.panMove ? pan0 * (1 - 2 * i / m.length) : pan0;
            const a = (p + 1) * Math.PI / 4;
            const v = m[i] * g;
            L[start + i] += v * Math.cos(a) * Math.SQRT2 * (out.wide ? 1 : 1);
            R[start + i] += v * Math.sin(a) * Math.SQRT2;
            send[start + i] += v * out.send;
        }
        placed.push({t: +c.t.toFixed(4), type: c.type});
    });
    const [wl, wr] = reverb(send);
    for (let i = 0; i < n; i++) { L[i] += wl[i] * 0.09; R[i] += wr[i] * 0.09; }
    // gentle limiter, then normalise to -1 dBFS peak
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
    const pre = 1.5 / peak; // drive the loudest hits into the limiter so the small sounds sit higher
    const lim = v => { const a = Math.abs(v), s = Math.sign(v); return a < 0.55 ? v : s * (0.55 + 0.45 * Math.tanh((a - 0.55) / 0.45)); };
    peak = 0;
    for (let i = 0; i < n; i++) { L[i] = lim(L[i] * pre); R[i] = lim(R[i] * pre); peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
    const target = Math.pow(10, -1.6 / 20); // AAC encoding adds a few tenths of a dB of overshoot; this lands near -1 dBFS in the mp4
    const post = target / peak;
    // 10 ms fade in and out so the file starts and ends on silence
    const fadeN = Math.round(0.01 * SR);
    for (let i = 0; i < n; i++) {
        const f = Math.min(1, i / fadeN, (n - 1 - i) / fadeN);
        L[i] *= post * f; R[i] *= post * f;
    }
    return {L, R, placed};
}

export function writeWav(file, L, R) {
    const n = L.length, buf = Buffer.alloc(44 + n * 4);
    buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8);
    buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
    buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
    buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
    // TPDF dither to 16 bit
    const r = rng(77);
    for (let i = 0; i < n; i++) {
        const d = () => (r() - r()) / 32768;
        buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round((L[i] + d()) * 32767))), 44 + i * 4);
        buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round((R[i] + d()) * 32767))), 46 + i * 4);
    }
    fs.writeFileSync(file, buf);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const out = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'out', 'sfx.wav');
    fs.mkdirSync(path.dirname(out), {recursive: true});
    const {L, R, placed} = render();
    writeWav(out, L, R);
    fs.writeFileSync(out.replace(/\.wav$/, '.cues.json'), JSON.stringify(placed, null, 1));
    console.log(`wrote ${out}, ${placed.length} cues, ${(L.length / SR).toFixed(2)} s`);
}
