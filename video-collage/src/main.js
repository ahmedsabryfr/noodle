// The picture. renderFrame(n) puts the page in the exact state of frame n: no clocks, no CSS
// animation, all randomness seeded. Times are beats (120 BPM, 30 frames a beat), from src/timeline.js.
import {FPS, W, H, SHOTS, EV, shotAt, sitMinute, rng, TOTAL_BEATS} from './timeline.js';
import {body, blend, norm, POSES, MINI, headphones, sweat, sparkle} from './noodle.js';
import * as A from './art.js';

const K = A.K;
const P = {cream: '#fbf0dc', paper: '#fffaf0', ink: '#3b1611', ...K};
const FPB = FPS / 2; // frames per beat

// ---------------------------------------------------------------- motion
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const inv = (a, b, x) => clamp((x - a) / (b - a));
const eOut = t => 1 - Math.pow(1 - t, 3);
const eIO = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const eIn = t => t * t * t;
const eOutBack = (t, s = 1.9) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
const eInBack = (t, s = 1.7) => (s + 1) * t * t * t - s * t * t;
const eExpo = t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const sec = b => b * 0.5;
// damped spring, t in seconds; overshoots and settles
function spr(t, f = 2.4, z = 0.42) {
    if (t <= 0) return 0;
    const w = 2 * Math.PI * f, wd = w * Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + (z * w / wd) * Math.sin(wd * t));
}
function sprV(t, f = 2.4, z = 0.42) {
    if (t <= 0) return 0;
    const h = 1 / 480;
    return (spr(t + h, f, z) - spr(Math.max(0, t - h), f, z)) / (2 * h) / (2 * Math.PI * f);
}
// paper cut-outs move on twos-and-a-half: 12 steps a second
const q = B => Math.floor(B * 6 + 1e-6) / 6;
// spring between beats, optionally stepped
const sp = (B, at, f = 2.4, z = 0.42, stepped = false) => spr(sec((stepped ? q(B) : B) - at), f, z);
const fx = n => (Math.round(n * 100) / 100);
// beat bop: a quick kick on every beat that dies away
const bop = (B, amt = 0.03) => 1 + amt * Math.exp(-((B % 1) * 7));
const n2 = x => String(x).padStart(2, '0');

function pop(B, at, {f = 2.6, z = 0.38, k = 0.45, rot = 0, stepped = false, from = 0} = {}) {
    const bb = stepped ? q(B) : B;
    const t = sec(bb - at);
    if (t < 0) return null;
    const x = spr(t, f, z), v = clamp(sprV(t, f, z) * k, -0.35, 0.35);
    const s = from + (1 - from) * x;
    return `scale(${fx(s * (1 - v * 0.55))},${fx(s * (1 + v))}) rotate(${fx(rot * (1 - x))}deg)`;
}

// an absolutely placed box
function box(html, {x = 0, y = 0, w = null, h = null, rot = 0, s = 1, sx = null, sy = null, o = '50% 50%', cls = '', z = 0, style = '', op = 1, tx = ''} = {}) {
    const sc = sx != null ? `scale(${fx(sx)},${fx(sy ?? sx)})` : `scale(${fx(s)})`;
    return `<div class="a ${cls}" style="left:${fx(x)}px;top:${fx(y)}px;${w != null ? `width:${fx(w)}px;` : ''}${h != null ? `height:${fx(h)}px;` : ''}transform:${tx} rotate(${fx(rot)}deg) ${sc};transform-origin:${o};${z ? `z-index:${z};` : ''}${op < 1 ? `opacity:${op};` : ''}${style}">${html}</div>`;
}
const rect = (x, y, w, h, col, r = 0, extra = '') => `<div class="a" style="left:${fx(x)}px;top:${fx(y)}px;width:${fx(w)}px;height:${fx(h)}px;background:${col};border-radius:${r}px;${extra}"></div>`;
const dot = (cx, cy, r, col, extra = '') => rect(cx - r, cy - r, 2 * r, 2 * r, col, r, extra);
const half = (cx, cy, r, col, rot = 0, sy = 1) => box(A.halfCircle(r, col), {x: cx - r, y: cy - r, w: 2 * r, h: r, rot, sy, sx: 1, o: '50% 100%'});

// kinetic words. items: {t, at, color, sticker: {bg, at, fg}}
function words(B, items, {x, y, size, color = P.ink, font = 'Fredoka', weight = 700, out = null, ls = null, opt = {}}) {
    const spans = items.map((it, i) => {
        const last = i === items.length - 1;
        let tr = B >= it.at ? pop(B, it.at, {rot: it.rot ?? (i % 2 ? 4 : -3), ...opt}) : null;
        let vis = tr != null;
        if (out && B >= out.at + i * (out.stagger ?? 0.08)) {
            const u = clamp(sec(q(B) - out.at - i * (out.stagger ?? 0.08)) / 0.35);
            tr = `translateY(${fx(eIn(u) * 900)}px) rotate(${fx(eIn(u) * (i % 2 ? 40 : -35))}deg) scale(${fx(1 - 0.3 * u)})`;
            if (u >= 1) vis = false;
        }
        let st = `${vis ? `transform:${tr};` : 'visibility:hidden;'}${it.color ? `color:${it.color};` : ''}`;
        let txt = it.t;
        if (it.sticker && B >= it.sticker.at) {
            const ps = pop(B, it.sticker.at, {f: 3, z: 0.45, rot: -6, stepped: true});
            txt = `<span class="sticker" style="background:${it.sticker.bg};color:${it.sticker.fg};transform:${ps} rotate(-2deg);display:inline-block">${it.t}</span>`;
        }
        return `<span class="w${last ? '' : ' sp'}" style="${st}">${txt}</span>`;
    }).join('');
    return `<div class="tl" style="left:${x}px;top:${y}px;font-size:${size}px;color:${color};font-family:${font};font-weight:${weight};${ls != null ? `letter-spacing:${ls}em;` : ''}">${spans}</div>`;
}

// ---------------------------------------------------------------- Noodle helpers
function noodlePose(s) {
    // s: 0 upright, .5 lean, 1 slump (and past, for overshoot)
    return s <= 0.5 ? blend('upright', 'lean', s * 2) : blend('lean', 'slump', (s - 0.5) * 2);
}
function noodle(p, {blink = 0, faceOpts = {}, headOver = '', over = ''} = {}) {
    return body({pts: p.pts, angle: p.angle, faceOpts: {eyes: p.eyes, mouth: p.mouth, brows: p.brows, blink, ...faceOpts}, headOver, over});
}
const poseP = name => ({...POSES[name], pts: norm(POSES[name].d)});
// blink curve: closed at the middle of a 0.3 beat window
const blinkAt = (B, list) => {
    for (const b0 of list) { const u = (B - b0) / 0.3; if (u >= 0 && u <= 1) return Math.sin(Math.PI * u); }
    return 0;
};
// flat Noodle silhouette (the brand shape before it becomes him), same viewBox as body()
function flatNoodle(col, draw = 1, head = 1) {
    const d = POSES.upright.d;
    return `<svg viewBox="-14 -24 128 156" xmlns="http://www.w3.org/2000/svg" style="overflow:visible">` +
        `<path d="${d}" fill="none" stroke="${col}" stroke-width="20" stroke-linecap="round" pathLength="100" stroke-dasharray="${fx(draw * 100)} 200"/>` +
        (head > 0 ? `<circle cx="50" cy="24" r="${fx(17 * head)}" fill="${col}"/>` : '') + `</svg>`;
}
function mini(name = 'upright', blink = 0) {
    const p = MINI[name];
    return body({pts: norm(p.d), angle: p.angle, R: 10.5, W: 10, shine: false, vb: '4 -8 36 56', mini: true, faceOpts: {eyes: p.eyes, blink}});
}
const ASSETS = {};
const asset = name => ASSETS[name];

// ---------------------------------------------------------------- shared UI pieces
function topbar({y = 0, h = 96, rot = 0, blink = 0, label = '48m', pulse = 0, w = 1960, x = -20}) {
    const s = h / 32;
    const pill = `<div class="pill" style="height:${fx(26 * s)}px;padding:0 ${fx(12 * s)}px 0 ${fx(6 * s)}px;gap:${fx(5 * s)}px;background:rgba(255,255,255,${fx(0.16 + pulse * 0.3)});font-size:${fx(14.5 * s)}px;color:#f2ecee;transform:scale(${fx(1 + pulse * 0.12)})">` +
        `<div style="width:${fx(20 * s)}px;height:${fx(31 * s)}px">${mini('upright', blink).replace('<svg ', `<svg width="${fx(20 * s)}" height="${fx(31 * s)}" `)}</div><span>${label}</span></div>`;
    const icons = `<div style="display:flex;gap:${fx(9 * s)}px;align-items:center;padding:0 ${fx(10 * s)}px">` +
        `<svg width="${16 * s}" height="${16 * s}" viewBox="0 0 16 16"><path d="M8 13.2 1.2 5.6C3 4 5.4 3 8 3s5 1 6.8 2.6Z" fill="#f2ecee"/></svg>` +
        `<svg width="${16 * s}" height="${16 * s}" viewBox="0 0 16 16"><path d="M2 6h2.6L8 3v10L4.6 10H2Z" fill="#f2ecee"/><path d="M10.4 5.4a3.6 3.6 0 0 1 0 5.2" fill="none" stroke="#f2ecee" stroke-width="1.4" stroke-linecap="round"/></svg>` +
        `<svg width="${16 * s}" height="${16 * s}" viewBox="0 0 16 16"><path d="M8 2v5.2" stroke="#f2ecee" stroke-width="1.6" stroke-linecap="round"/><path d="M4.6 4.2a5 5 0 1 0 6.8 0" fill="none" stroke="#f2ecee" stroke-width="1.6" stroke-linecap="round"/></svg></div>`;
    return `<div class="bar" style="left:${x}px;top:${fx(y)}px;width:${w}px;height:${h}px;transform:rotate(${rot}deg);padding:0 ${fx(40)}px;font-size:${fx(14.5 * s)}px;box-shadow:0 12px 0 rgba(74,26,20,.18)">` +
        `<div style="display:flex;gap:${fx(5 * s)}px;align-items:center"><i style="width:${7 * s}px;height:${7 * s}px;border-radius:99px;background:#8a7f86"></i><i style="width:${30 * s}px;height:${7 * s}px;border-radius:99px;background:#f2ecee"></i><i style="width:${7 * s}px;height:${7 * s}px;border-radius:99px;background:#8a7f86"></i></div>` +
        `<div style="position:absolute;left:50%;transform:translateX(-50%);white-space:pre">Thu 3 Dec  14:02</div>` +
        `<div style="margin-left:auto;display:flex;align-items:center;gap:${fx(6 * s)}px;margin-right:${fx(40)}px">${pill}${icons}</div></div>`;
}

function ring(r, frac, col, track = 'rgba(59,22,17,.12)', w = 22) {
    const c = 2 * Math.PI * r;
    return `<svg width="${2 * r + w}" height="${2 * r + w}" viewBox="${-r - w / 2} ${-r - w / 2} ${2 * r + w} ${2 * r + w}" style="display:block">` +
        `<circle r="${r}" fill="none" stroke="${track}" stroke-width="${w}"/>` +
        `<circle r="${r}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${fx(c * clamp(frac))} ${fx(c)}" transform="rotate(-90)"/></svg>`;
}

function confetti(B, at, ox, oy, n = 110, seed = 9) {
    const t = sec(B - at);
    if (t < 0 || t > 5) return '';
    const r = rng(seed);
    const cols = [K.pasta, K.tomato, K.mint, K.sky, K.plum, K.deep, K.mintD];
    let o = '';
    for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (r() - 0.5) * Math.PI * 1.9;
        const v = 700 + r() * 1500, kd = 1.6 + r() * 1.2;
        const vx = Math.cos(a) * v, vy = Math.sin(a) * v - 300;
        const dd = (1 - Math.exp(-kd * t)) / kd;
        const x = ox + vx * dd + Math.sin(t * (2 + r() * 3) + i) * 30 * t;
        const y = oy + vy * dd + 520 * t * t * 0.5 + 260 * t;
        const rot = (r() - 0.5) * 900 * t + r() * 360;
        const col = cols[i % cols.length];
        const kind = i % 4, sz = 14 + r() * 20;
        const flipY = Math.cos(t * (5 + r() * 8) + i);
        let sh;
        if (kind === 0) sh = `<circle r="${fx(sz * 0.6)}" fill="${col}"/>`;
        else if (kind === 1) sh = `<path d="M${-sz} 0 A${sz} ${sz} 0 0 1 ${sz} 0 Z" fill="${col}"/>`;
        else if (kind === 2) sh = `<rect x="${-sz * 0.35}" y="${-sz}" width="${sz * 0.7}" height="${sz * 2}" rx="${sz * 0.3}" fill="${col}"/>`;
        else sh = `<path d="M${-sz * 1.3} 0 q${sz * 0.33} ${-sz * 0.7} ${sz * 0.65} 0 t${sz * 0.65} 0 t${sz * 0.65} 0 t${sz * 0.65} 0" fill="none" stroke="${col}" stroke-width="${fx(sz * 0.42)}" stroke-linecap="round"/>`;
        o += `<g transform="translate(${fx(x)} ${fx(y)}) rotate(${fx(rot)}) scale(1 ${fx(flipY)})">${sh}</g>`;
    }
    return `<svg class="a" style="left:0;top:0" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${o}</svg>`;
}

// ---------------------------------------------------------------- measurements made once at load
const M = {};
function measure() {
    const c = document.createElement('canvas').getContext('2d');
    c.font = '700 300px Fredoka';
    M.adv = [...'noodle'].map(ch => c.measureText(ch).width);
    M.word = c.measureText('noodle').width;
    const m = c.measureText('noodle');
    M.asc = m.fontBoundingBoxAscent; // px at 300
}

// The lockup: Noodle standing beside "noodle". scale 1 = 300px type. Returns geometry.
function lockupGeo(scale, cx, baseline) {
    const nw = 440 * scale; // Noodle box width; his visible body spans 0.36 to 0.78 of it
    const visL = 0.36 * nw, visR = 0.78 * nw;
    const gap = 34 * scale;
    const wordW = M.word * scale;
    const total = (visR - visL) + gap + wordW;
    const left = cx - total / 2;
    const nh = nw * 156 / 128;
    const footY = nh * (144 / 156);
    return {nx: left - visL, ny: baseline - footY + 6 * scale, nw, wx: left + (visR - visL) + gap, wy: baseline - M.asc * scale, size: 300 * scale, adv: M.adv.map(a => a * scale)};
}
function lockupLetters(B, g, ats, {color = P.ink, outAt = null} = {}) {
    let x = g.wx, o = '';
    [...'noodle'].forEach((ch, i) => {
        const at = ats[i];
        if (B >= at) {
            const from = i % 2 ? -1 : 1;
            const t = sec(B - at);
            const yv = (1 - spr(t, 2.8, 0.42)) * 260 * from;
            const v = clamp(sprV(t, 2.8, 0.42) * 0.5, -0.3, 0.3);
            let tr = `translateY(${fx(yv)}px) scale(${fx(1 - Math.abs(v) * 0.5)},${fx(1 + Math.abs(v))}) rotate(${fx((1 - spr(t, 2.8, 0.5)) * from * 12)}deg)`;
            let vis = true;
            if (outAt != null && B >= outAt) {
                const u = sec(q(B) - outAt - i * 0.04);
                if (u > 0) tr = `translate(${fx((i - 2.5) * 90 * u)}px, ${fx(-300 * u + 2600 * u * u)}px) rotate(${fx((i % 2 ? 1 : -1) * 220 * u)}deg)`;
                if (u > 0.8) vis = false;
            }
            if (vis) o += `<div class="tl" style="left:${fx(x)}px;top:${fx(g.wy)}px;font-size:${fx(g.size)}px;color:${color};letter-spacing:0"><span class="w" style="transform:${tr}">${ch}</span></div>`;
        }
        x += g.adv[i];
    });
    return o;
}

// ================================================================= SHOTS
// ---------------------------------------------------------------- intro: say hello, the mark, what it is (beats 0-22)
function intro(B) {
    const Hh = EV.hello, Mk = EV.mark, Wt = EV.what;
    const g = lockupGeo(1, 960, 690);
    // the brand shapes, with positions that carry across the three beats of the intro
    const k3 = (a, b, c, u1, u2) => [lerp(a[0], b[0], u1) + (c[0] - b[0]) * u2, lerp(a[1], b[1], u1) + (c[1] - b[1]) * u2, lerp(a[2], b[2], u1) + (c[2] - b[2]) * u2];
    const u1 = sp(B, Mk.move, 1.8, 0.55, true), u2 = sp(B, Wt.bar, 1.8, 0.55, true);
    const halfC = k3([1500, 1080, 400], [700, 1080, 300], [250, 1080, 330], u1, u2);
    const dotC = k3([430, 250, 110], [1700, 300, 64], [1790, 960, 70], u1, u2);

    const scene = (pal) => {
        let o = rect(0, 0, W, H, pal.bg);
        // the half circle flips up off the bottom edge
        const hs = sp(B, Hh.flip, 2.2, 0.45, true);
        o += half(halfC[0], halfC[1], halfC[2], pal.half, 0, hs * bop(B, 0.02));
        if (B >= Hh.dot) { const s = sp(B, Hh.dot, 2.6, 0.4, true) * bop(B, 0.04); o += box('', {x: dotC[0] - dotC[2], y: dotC[1] - dotC[2], w: dotC[2] * 2, h: dotC[2] * 2, s, style: `background:${pal.dot};border-radius:50%`}); }
        // the noodle stroke: drawn, then flies into the lockup, then up into the top bar
        if (B >= Hh.draw && B < Wt.bar + 0.75) {
            const draw = eOut(inv(Hh.draw, Hh.draw + 0.6, B));
            const head = sp(B, Hh.head, 3, 0.4, true);
            const m = u1;
            let nx = lerp(1330, g.nx, m), ny = lerp(150, g.ny, m), nw = lerp(440, g.nw, m);
            let rot = lerp(6, 0, m) + (B < Mk.move ? Math.sin(B * Math.PI) * 2 : 0);
            // jump into the bar
            const j = inv(Wt.jump, Wt.jump + 0.67, q(B));
            if (j > 0) { const e = eIO(j); nx = lerp(nx, 1588, e); ny = lerp(ny, 12, e) - Math.sin(Math.PI * j) * 220; nw = lerp(nw, 46, e); rot = -360 * eIO(j); }
            const faceOn = B >= Mk.face;
            let inner;
            if (!faceOn) inner = flatNoodle(pal.noodle, draw, head);
            else {
                const fb = Math.max(blinkAt(B, Mk.blinks), 1 - inv(Mk.face, Mk.face + 0.3, B));
                inner = noodle(poseP(B < Mk.face + 1 ? 'question' : 'upright'), {blink: fb});
            }
            const ps = faceOn ? pop(B, Mk.face, {f: 2.6, z: 0.35, k: 0.6, stepped: true, from: 0.6}) : '';
            o += box(inner, {x: nx, y: ny, w: nw, rot, cls: faceOn ? 'cut' : '', o: '50% 90%', tx: ps || ''});
        }
        return o;
    };

    let o;
    if (B < Hh.wipe + 1) {
        const pA = {bg: K.pasta, half: K.tomato, dot: K.mint, noodle: P.paper};
        const pB = {bg: P.cream, half: K.tomato, dot: K.mint, noodle: K.pasta};
        const u = eIO(inv(Hh.wipe, Hh.wipe + 1, B));
        const R = 2300 * u;
        o = `<div class="layer">${scene(pA)}</div>`;
        if (u > 0) o += `<div class="layer" style="clip-path:circle(${fx(R)}px at ${dotC[0]}px ${dotC[1]}px)">${scene(pB)}</div>`;
    } else {
        o = scene({bg: P.cream, half: K.tomato, dot: K.mint, noodle: K.pasta});
    }

    // "Say hello to..."
    if (B < Mk.move + 0.5)
        o += words(B, [{t: 'Say', at: Hh.words[0]}, {t: 'hello', at: Hh.words[1]}], {x: 120, y: 300, size: 236, out: {at: Hh.out, stagger: 0.12}}) +
            words(B, [{t: 'to...', at: Hh.words[2], color: K.tomato}], {x: 380, y: 540, size: 236, out: {at: Hh.out + 0.25}});

    // the wordmark letters
    if (B >= Mk.letters[0] && B < Wt.bar + 1.5) o += lockupLetters(B, g, Mk.letters, {outAt: Wt.bar});

    // ---- what it is: the top bar drops in, props burst out of it, the sentence
    if (B >= Wt.bar) {
        const tb = sp(B, Wt.bar, 2.2, 0.5, true);
        const inPill = B >= Wt.jump + 0.67;
        const arrowHit = Wt.arrow + 0.75;
        const pulse = B >= arrowHit ? Math.exp(-(B - arrowHit) * 3) * Math.abs(Math.sin((B - arrowHit) * Math.PI * 2)) : 0;
        let bar = topbar({y: lerp(-130, 0, tb), rot: -0.6, blink: blinkAt(B, Wt.blinks), label: B >= Wt.tick ? '47m' : '48m', pulse});
        if (!inPill) bar = bar.replace(/<div style="width:[^"]*">(<svg[\s\S]*?<\/svg>)<\/div>/, m => m.replace('<svg ', '<svg style="visibility:hidden" '));
        // props burst from behind the pill, each on its own arc
        const props = [
            {h: A.monitor({mini: mini('upright')}), x: 1460, y: 330, w: 400, rot: 3, d: 0},
            {h: A.mug(), x: 1170, y: 800, w: 200, rot: -7, d: 1},
            {h: A.glass(0.62), x: 1722, y: 742, w: 140, rot: 6, d: 2},
            {h: A.plant(), x: 40, y: 792, w: 220, rot: -4, d: 3},
            {h: A.headsetProp(), x: 1490, y: 760, w: 200, rot: -10, d: 4},
        ];
        let po = '';
        for (const p of props) {
            const at = Wt.burst + p.d / 6;
            if (B < at) continue;
            const t = sec(q(B) - at);
            const m = spr(t, 1.7, 0.5);
            const x = lerp(1580, p.x, m), y = lerp(40, p.y, m) - Math.sin(Math.PI * clamp(m)) * 160;
            const s = lerp(0.15, 1, clamp(m * 1.2)) * bop(B, 0.015);
            po += box(p.h, {x, y, w: p.w, rot: p.rot + (1 - m) * 70, s, cls: 'cut'});
        }
        o += po;
        // the sentence
        o += words(B, [{t: 'A', at: Wt.lines[0]}, {t: 'break', at: Wt.lines[0] + 0.25}, {t: 'reminder', at: Wt.lines[0] + 0.5}], {x: 118, y: 244, size: 142});
        o += words(B, [{t: 'that', at: Wt.lines[1]}, {t: 'lives', at: Wt.lines[1] + 0.25}, {t: 'in', at: Wt.lines[1] + 0.5}], {x: 118, y: 400, size: 142});
        o += words(B, [{t: 'your', at: Wt.lines[2]}, {t: 'top bar.', at: Wt.lines[2] + 0.25, sticker: {at: Wt.sticker, bg: K.tomato, fg: P.paper}}], {x: 118, y: 556, size: 142});
        // the arrow, drawn from the sentence up to him
        if (B >= Wt.arrow) {
            const d = eOut(inv(Wt.arrow, Wt.arrow + 0.75, B));
            o += `<svg class="a" style="left:0;top:0;z-index:5" width="${W}" height="${H}"><path d="M1030 610 C1330 610 1300 300 1380 210 C1440 150 1500 120 1560 108" fill="none" stroke="${P.ink}" stroke-width="12" stroke-linecap="round" pathLength="100" stroke-dasharray="${fx(d * 100)} 200"/>` +
                (d > 0.98 ? `<path d="M1520 92 L1566 110 L1532 146" fill="none" stroke="${P.ink}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>` : '') + `</svg>`;
        }
        o += `<div style="position:absolute;inset:0;z-index:6">${bar}</div>`;
        // under the sentence, the plain promise
        if (B >= Wt.tick) o += box(`<div class="tag" style="position:static;font-size:46px">he slumps as you sit, then gets you up</div>`, {x: 300, y: 770, rot: -1.5, tx: pop(B, Wt.tick, {stepped: true, rot: -4}) || ''});
    }
    return o;
}

// ---------------------------------------------------------------- spine: he copies your spine (22-34)
function spine(B) {
    const S = EV.spine;
    let o = rect(0, 0, W, H, P.cream);
    // the plum block he lives on
    o += box('', {x: 1010, y: 196, w: 860, h: 850, rot: 1.2, s: bop(B, 0.006), style: `background:${K.plum};border-radius:60px`});
    o += half(1040, 1080, 170, K.pasta, 0, 1);
    o += dot(950, 250, 34, K.tomato);
    // pose, shared by both: stepped like cut paper
    const s = 0.5 * sp(B, S.lean, 2.0, 0.38, true) + 0.5 * sp(B, S.slump, 2.0, 0.38, true);
    o += box(A.sitting({s}), {x: 30, y: -40, w: 780, cls: 'cut', rot: -1});
    const blink = blinkAt(B, [24.75, 28.5, 32.75]);
    o += box(noodle(noodlePose(s), {blink}), {x: 1170, y: 300, w: 520, cls: 'cut', rot: 0, o: '50% 95%'});
    // the sitting dial
    const min = sitMinute(B);
    const col = min < 25 ? K.mintD : min < 40 ? K.deep : K.tomato;
    const dial = `<div style="position:relative;width:290px;height:290px;border-radius:50%;background:${P.paper};box-shadow:9px 11px 0 rgba(74,26,20,.2)">` +
        `<div style="position:absolute;left:24px;top:24px">${ring(110, min / 50, col, 'rgba(59,22,17,.1)', 20)}</div>` +
        `<div class="tl" style="left:0;right:0;top:62px;text-align:center;font-size:30px;font-family:Fredoka;font-weight:600;letter-spacing:.12em;color:#9c7a89">MIN</div>` +
        `<div class="tl" style="left:0;right:0;top:92px;text-align:center;font-size:120px;color:${P.ink};letter-spacing:-.04em">${n2(min)}</div></div>`;
    o += box(dial, {x: 800, y: 700, w: 290, rot: -4, tx: pop(B, 22.25, {stepped: true}) || 'scale(0)'});
    o += words(B, [{t: 'sitting', at: S.tags}], {x: 860, y: 990, size: 46, color: P.ink});
    // headline
    o += words(B, [{t: 'He', at: S.words[0]}, {t: 'copies', at: S.words[1]}, {t: 'your spine.', at: S.words[2], color: K.tomato}], {x: 104, y: 44, size: 132});
    // tags
    if (B >= S.tags) {
        o += box(`<div class="tag" style="position:static;font-size:52px">you</div>`, {x: 110, y: 960, rot: -5, tx: pop(B, S.tags, {stepped: true}) || ''});
        o += box(`<div class="tag" style="position:static;font-size:52px;background:${K.pasta}">him</div>`, {x: 1690, y: 940, rot: 4, tx: pop(B, S.tags + 0.25, {stepped: true}) || ''});
    }
    // what he says at each stage
    const quips = ['Spine like a breadstick.', 'A slight lean. Mostly.', 'I am becoming a croissant.'];
    let qi = -1;
    S.quips.forEach((b0, i) => { if (B >= b0) qi = i; });
    if (qi >= 0) o += box(`<div class="bubble" style="position:static;font-size:38px">${quips[qi]}</div>`, {x: 1300 + (qi === 2 ? -40 : 0), y: 226, rot: [-2, 2, -1.5][qi], tx: pop(B, S.quips[qi], {f: 3, z: 0.45}) || ''});
    return o;
}

// ---------------------------------------------------------------- nag: sit too long, he nags (34-44)
function cardHTML(i, B) {
    const N = EV.nag;
    if (i === 0) return `<div class="card ui" style="position:static;width:640px;padding:34px 40px 38px">` +
        `<div style="display:flex;align-items:center;gap:18px"><div class="pill" style="height:62px;padding:0 26px 0 14px;gap:10px;background:#0d090c;color:#ffd88f;font-size:32px;box-shadow:inset 0 0 0 3px rgba(255,175,60,.5)"><div style="width:36px;height:56px">${mini('lean')}</div>2m</div><div class="kick">Level 1 · heads-up</div></div>` +
        `<h2 style="font-size:64px;margin-top:22px">Two minutes.</h2><p style="font-size:34px;margin-top:8px">Wrap up the sentence.</p></div>`;
    if (i === 1) return `<div class="card ui" style="position:static;width:700px;padding:36px 42px 40px">` +
        `<div class="kick">Minute 50 · break is due</div><h2 style="font-size:70px;margin-top:12px">Psst. Down here.</h2>` +
        `<p style="font-size:30px;margin-top:12px">That's 50 minutes. Stand up with me for 5?</p>` +
        `<div class="btns" style="margin-top:26px"><div class="btn go">Start break</div><div class="btn ghost">5 more minutes</div></div></div>`;
    if (i === 2) return `<div class="card ui" style="position:static;width:780px;padding:42px 48px 44px;background:linear-gradient(180deg,#57284a,#431f3b)">` +
        `<div class="kick" style="color:#ffb2a8">Ignored for 3 minutes</div><h2 style="font-size:92px;margin-top:12px;line-height:.98">Hi. It's me.<br><span style="color:${K.pasta}">Your spine.</span></h2>` +
        `<p style="font-size:30px;margin-top:16px">You ignored the small card, so here is the big one.</p>` +
        `<div class="btns" style="margin-top:26px"><div class="btn go">Start break, 5 min</div><div class="btn ghost">Last snooze</div></div>` +
        `<div class="pill" style="position:absolute;right:36px;top:34px;font-size:30px;color:${K.pasta};transform:rotate(8deg)">boing!</div></div>`;
    const left = B < N.count[0] ? 3 : B < N.count[1] ? 2 : B < N.count[2] ? 1 : 0;
    const pulse = 0.5 + 0.5 * Math.cos((B - N.cards[3]) * Math.PI * 2);
    return `<div class="card ui" style="position:static;width:820px;padding:44px 50px 46px;background:linear-gradient(180deg,#2a2226,#1e181b);box-shadow:0 0 0 ${fx(4 + pulse * 6)}px rgba(255,111,97,${fx(0.5 + pulse * 0.4)}),14px 16px 0 rgba(74,26,20,.25)">` +
        `<div class="kick" style="color:#ffb2a8">Level 4 of 5 · 8 min overdue</div><h2 style="font-size:106px;margin-top:10px;color:${K.tomato}">FINAL NOTICE.</h2>` +
        `<p style="font-size:32px;margin-top:14px;color:#e6d6dc;white-space:normal;width:560px">One of us has to stand up, and I do not have legs.</p>` +
        `<div class="pill" style="margin-top:26px;height:70px;padding:0 30px;background:${K.tomato};color:#2e0703;font-size:36px">Takeover in 0:0${left}</div></div>`;
}
function nag(B) {
    const N = EV.nag;
    let o = rect(0, 0, W, H, P.cream);
    // the block behind the cards flips a shade hotter with each level
    let lvl = -1;
    N.cards.forEach((b0, i) => { if (B >= b0) lvl = i; });
    const cols = [K.pasta, K.deep, K.tomato, K.tomD];
    const flipU = lvl >= 0 ? sec(q(B) - N.cards[lvl]) : 1;
    const fsx = lvl >= 0 ? Math.abs(Math.cos(Math.PI * clamp(flipU / 0.25) * 0.999)) : 1;
    const bcol = lvl < 0 ? K.pasta : (flipU < 0.125 && lvl > 0 ? cols[lvl - 1] : cols[lvl]);
    o += box('', {x: 1000, y: 120, w: 860, h: 840, rot: 2, sx: Math.max(0.05, fsx), sy: 1, style: `background:${bcol};border-radius:60px`});
    o += half(140, 1080, 240, K.sky, 0, 1);
    o += dot(1840, 110, 46, K.mint);
    // headline
    o += words(B, [{t: 'Sit', at: N.words[0]}, {t: 'too', at: N.words[0] + 0.25}, {t: 'long,', at: N.words[0] + 0.5}], {x: 100, y: 200, size: 140});
    o += words(B, [{t: 'he', at: N.words[1]}, {t: 'nags.', at: N.words[1] + 0.25, color: K.tomato}], {x: 100, y: 362, size: 220});
    // the ladder
    if (B >= N.cards[0] - 0.5) {
        const names = ['heads-up', 'nudge', 'nag', 'pressure', 'takeover'];
        let lad = '<div style="display:flex;gap:14px">';
        for (let i = 0; i < 5; i++) {
            const on = i <= lvl;
            const pk = on ? (pop(B, N.cards[i], {f: 3.2, z: 0.35, k: 0.8}) || '') : '';
            lad += `<div style="width:92px;height:92px;border-radius:26px;display:grid;place-items:center;font-family:Fredoka;font-weight:700;font-size:50px;transform:${pk};` +
                (on ? `background:${cols[Math.min(i, 3)]};color:${P.ink};box-shadow:6px 7px 0 rgba(74,26,20,.22)` : `box-shadow:inset 0 0 0 5px rgba(59,22,17,.18);color:rgba(59,22,17,.3)`) + `">${i + 1}</div>`;
        }
        lad += '</div>';
        o += box(lad, {x: 108, y: 690, rot: -1});
        if (lvl >= 0) o += words(B, [{t: `level ${lvl + 1}: ${names[lvl]}`, at: N.cards[lvl]}], {x: 112, y: 822, size: 62, color: P.ink});
    }
    // the carousel of cards: each new one shoves the last one aside
    const slots = [{x: 1090, y: 330, r: -3}, {x: 1060, y: 280, r: 2}, {x: 1030, y: 230, r: -2}, {x: 1010, y: 220, r: 1.5}];
    for (let i = 0; i <= lvl; i++) {
        const age = lvl - i;
        if (age > 1) continue;
        const t = sec(B - N.cards[i]);
        const m = spr(t, 2.3, 0.5);
        let x = lerp(2000, slots[i].x, m), y = slots[i].y, rot = slots[i].r + (1 - m) * 14;
        let s = 1;
        if (age === 1) {
            const pm = spr(sec(B - N.cards[lvl]), 2.3, 0.6);
            x -= 140 * pm; y += 120 * pm; rot -= 6 * pm; s = 1 - 0.1 * pm;
        }
        let shake = '';
        if (i === 3) { const a = 5 * (0.4 + 0.6 * clamp((B - 42.5) / 1.5)); shake = `translate(${fx(Math.sin(B * 47) * a)}px,${fx(Math.cos(B * 39) * a * 0.6)}px)`; }
        o += box(cardHTML(i, B), {x, y, rot, s, tx: shake});
        if (i === 1 && age === 0) {
            const pk = sp(B, N.cards[1] + 0.5, 2.6, 0.4, true);
            o += box(asset('peek'), {x: x + 520, y: y - 150 * pk, w: 120, rot: 8, cls: 'cut', z: 0});
        }
        if (i === 3) {
            const pk = sp(B, N.cards[3] + 0.25, 2.4, 0.4, true);
            o += box(asset('knot'), {x: 1640, y: 6 + (1 - pk) * -300, w: 240, rot: 10 + Math.sin(q(B) * 9) * 3, cls: 'cut'});
            o += `<svg class="a" style="left:1610px;top:0px" width="300" height="250" viewBox="0 0 120 100">${sweat(18, 30 + ((B * 20) % 20), 2.2, -20)}${sweat(100, 18 + ((B * 16 + 7) % 20), 1.8, 20)}</svg>`;
        }
    }
    return o;
}

// ---------------------------------------------------------------- GET UP (44-50)
function getup(B) {
    const G = EV.getup;
    let o = rect(0, 0, W, H, K.tomato);
    o += half(1500, 1080, 420, '#ff8a7c', 0, sp(B, G.get, 2.4, 0.45, true));
    o += dot(1800, 200, 60, K.pasta, `transform:scale(${fx(sp(B, G.up, 2.6, 0.4, true))})`);
    if (B >= G.kicker) o += `<div class="tl" style="left:124px;top:96px;font-family:Nunito;font-weight:900;font-size:32px;letter-spacing:.18em;color:#2e0703">TAKEOVER · IGNORED FOR 15 MINUTES</div>`;
    const slam = (at, y, txt) => {
        if (B < at) return '';
        const t = sec(B - at);
        const s = 1 + 0.9 * (1 - spr(t, 3.2, 0.38));
        const v = clamp(sprV(t, 3.2, 0.38) * 0.4, -0.3, 0.3);
        return `<div class="tl" style="left:110px;top:${y}px;font-size:360px;color:${P.paper};transform-origin:20% 80%;transform:scale(${fx(s * (1 + v))},${fx(s * (1 - v))});text-shadow:14px 16px 0 rgba(74,26,20,.25)">${txt}</div>`;
    };
    o += slam(G.get, 140, 'GET');
    o += slam(G.up, 470, 'UP.');
    if (B >= G.sub) o += words(B, [{t: "Fine. I'm taking the break for both of us.", at: G.sub, rot: 0}], {x: 124, y: 880, size: 46, color: '#2e0703', font: 'Nunito', weight: 800, ls: 0});
    // the person: slumped, then up on the hit
    if (B < G.stand) o += box(A.sitting({s: 1, withDesk: false}), {x: 1020, y: -30, w: 720, cls: 'cut'});
    else {
        const t = sec(q(B) - G.stand);
        const m = spr(t, 2.6, 0.4);
        const arms = sp(B, G.stretch, 2.2, 0.45, true);
        o += box(A.standing({arms}), {x: 1020, y: 40 + (1 - m) * 160, w: 700, cls: 'cut', sx: 1 - (1 - m) * 0.08, sy: 1 + (1 - m) * 0.1, o: '50% 100%'});
    }
    // Noodle: knotted with stress, then tall
    if (B < G.stretch) {
        const pk = sp(B, G.drape, 2.4, 0.4, true);
        o += box(asset('knot'), {x: 1660, y: 640 + (1 - pk) * 500, w: 240, rot: -6 + Math.sin(q(B) * 11) * 4, cls: 'cut'});
    } else {
        const m = sp(B, G.stretch, 2.4, 0.4, true);
        o += box(noodle(poseP('stretch')), {x: 1600, y: 380 + (1 - m) * 500, w: 300, cls: 'cut', sx: 1 - (1 - m) * 0.2, sy: 1 + (1 - m) * 0.3, o: '50% 100%'});
        o += `<svg class="a" style="left:1580px;top:300px" width="340" height="300" viewBox="0 0 340 300">${sparkle(40, 120, 4 * m, P.paper)}${sparkle(300, 60, 3 * m, K.pasta)}${sparkle(280, 200, 2.4 * m, P.paper)}</svg>`;
    }
    return o;
}

// ---------------------------------------------------------------- quiet on calls (50-56)
function quiet(B) {
    const Q = EV.quiet;
    let o = rect(0, 0, W, H, P.cream);
    o += box('', {x: 46, y: 70, w: 900, h: 940, rot: -1.5, style: `background:${K.mint};border-radius:60px`});
    o += dot(1840, 140, 50, K.pasta);
    o += half(1260, 1080, 160, K.sky, 0, 1);
    const pm = sp(B, Q.person, 2.2, 0.5, true);
    o += box(A.sitting({s: 0, headset: true}), {x: 80, y: 20 + (1 - pm) * 400, w: 760, cls: 'cut'});
    // the call
    if (B >= Q.call) {
        const tile = (bg, face) => `<div style="flex:1;height:150px;border-radius:18px;background:${bg};display:grid;place-items:center"><div style="width:74px;height:74px;border-radius:50%;background:${face}"></div></div>`;
        const live = 0.5 + 0.5 * Math.sin(B * Math.PI);
        const call = `<div class="card ui" style="position:static;width:470px;padding:22px">` +
            `<div style="display:flex;gap:12px">${tile('#5a3a52', '#f2a77e')}${tile('#4b2a44', '#c792ea')}</div>` +
            `<div style="display:flex;align-items:center;gap:14px;margin-top:18px;font-family:Fredoka;font-weight:600;font-size:28px">` +
            `<span style="width:22px;height:22px;border-radius:50%;background:${K.tomato};opacity:${fx(0.5 + live * 0.5)}"></span>On a call · 12:41` +
            `<span style="margin-left:auto;display:flex;gap:10px"><svg width="34" height="34" viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3" fill="${K.mint}"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4" stroke="${K.mint}" stroke-width="2" fill="none" stroke-linecap="round"/></svg>` +
            `<svg width="34" height="34" viewBox="0 0 24 24"><rect x="2" y="6" width="14" height="12" rx="3" fill="${K.mint}"/><path d="M16 10l6-3v10l-6-3z" fill="${K.mint}"/></svg></span></div></div>`;
        o += box(call, {x: 520, y: 110, rot: 3, tx: pop(B, Q.call, {f: 2.6, z: 0.45, rot: 6}) || ''});
    }
    o += words(B, [{t: 'Quiet', at: Q.words[0]}], {x: 1010, y: 176, size: 190});
    o += words(B, [{t: 'on', at: Q.words[1]}, {t: 'calls.', at: Q.words[1] + 0.25, color: K.mintD}], {x: 1010, y: 372, size: 190});
    // what he listens for
    const icons = {
        mic: `<svg width="40" height="40" viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3" fill="${K.mint}"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4" stroke="${K.mint}" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>`,
        camera: `<svg width="40" height="40" viewBox="0 0 24 24"><rect x="2" y="6" width="14" height="12" rx="3" fill="${K.mint}"/><path d="M16 10l6-3v10l-6-3z" fill="${K.mint}"/></svg>`,
        'screen share': `<svg width="40" height="40" viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="13" rx="2.5" fill="none" stroke="${K.mint}" stroke-width="2.2"/><path d="M12 14V8M9 10.5l3-3 3 3M8 21h8" stroke="${K.mint}" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>`,
    };
    let cx = 1014;
    ['mic', 'camera', 'screen share'].forEach((k, i) => {
        const at = Q.chips[i];
        const w = [150, 222, 300][i];
        if (B >= at) o += box(`<div class="chip">${icons[k]}${k}</div>`, {x: cx, y: 604, rot: [-3, 2, -1.5][i], tx: pop(B, at, {f: 3, z: 0.45}) || ''});
        cx += w + 18;
    });
    // Noodle, headphones on, holding the break for later
    if (B >= Q.noodle) {
        const m = sp(B, Q.noodle, 2.4, 0.45, true);
        const p = poseP('held');
        o += box(noodle(p, {headOver: headphones()}), {x: 1530, y: 640 + (1 - m) * 500, w: 330, cls: 'cut', rot: -3});
    }
    if (B >= Q.bubble) o += box(`<div class="bubble" style="position:static;font-size:40px">You talk. I count.</div>`, {x: 1060, y: 790, rot: -2, tx: pop(B, Q.bubble, {f: 3, z: 0.45}) || ''});
    return o;
}

// ---------------------------------------------------------------- extras carousel: eyes, water, streaks (56-64)
function extras(B) {
    const X = EV.extras;
    const k = spr(sec(B - X.water), 2.0, 0.6) + spr(sec(B - X.streak), 2.0, 0.6);
    const off = -W * k;
    let o = rect(0, 0, W, H, P.cream);
    const panel = (i, html) => {
        const x = i * W + off;
        if (x > W || x < -W) return '';
        return `<div class="layer" style="transform:translateX(${fx(x)}px)">${html}</div>`;
    };
    const t0 = [X.eye, X.water, X.streak];
    // eye breaks
    {
        const a = t0[0];
        let h = box('', {x: 980, y: 80, w: 880, h: 920, rot: -1.5, style: `background:${K.sky};border-radius:60px`});
        h += words(B, [{t: 'Eye', at: a + 0.25}], {x: 110, y: 210, size: 210});
        h += words(B, [{t: 'breaks.', at: a + 0.5, color: K.skyD}], {x: 110, y: 420, size: 210});
        h += words(B, [{t: 'Every 20 minutes, look far away.', at: a + 1, rot: 0}], {x: 118, y: 690, size: 46, font: 'Nunito', weight: 800, ls: 0});
        const bl = blinkAt(B, [X.blink]);
        const m = sp(B, a, 2.2, 0.45, true);
        h += box(A.eye({blink: bl, look: Math.sin(B * 1.3) * 0.5}), {x: 1100, y: 150, w: 640, rot: 3, s: m, cls: 'cut'});
        const secs = Math.max(0, 20 - Math.floor((B - a) * 1.5));
        h += box(`<div class="card ui" style="position:static;width:640px;padding:34px 40px;display:flex;gap:30px;align-items:center">` +
            `<div style="position:relative;width:130px;height:130px">${ring(54, secs / 20, K.sky, 'rgba(255,255,255,.12)', 14)}<div class="tl" style="left:0;right:0;top:34px;text-align:center;font-size:56px;color:${P.paper}">${secs}</div></div>` +
            `<div><div class="kick">Eye break · 20 s</div><h2 style="font-size:56px;margin-top:8px">Look far away.</h2><p style="font-size:26px;margin-top:6px">A window counts.</p></div></div>`,
        {x: 1120, y: 600, rot: -2, tx: pop(B, a + 0.75, {f: 2.6, z: 0.45}) || 'scale(0)'});
        o += panel(0, h);
    }
    // water
    {
        const a = t0[1];
        let h = box('', {x: 1020, y: 120, w: 820, h: 860, rot: 2, style: `background:${K.plum};border-radius:60px`});
        h += dot(1760, 180, 56, K.sky);
        h += words(B, [{t: 'Water,', at: a + 0.25}], {x: 110, y: 210, size: 210});
        h += words(B, [{t: 'counted.', at: a + 0.5, color: K.skyD}], {x: 110, y: 420, size: 210});
        const sip = B >= X.sip;
        const lv = 0.3 + 0.42 * sp(B, X.sip, 1.4, 0.3);
        const wob = sip ? Math.sin((B - X.sip) * 12) * Math.exp(-(B - X.sip) * 2) * 6 : 0;
        h += box(A.glass(lv, wob), {x: 1130, y: 170, w: 330, rot: -4, cls: 'cut', s: sp(B, a, 2.2, 0.45, true)});
        const n = sip ? 4 : 3;
        let pips = '';
        for (let i = 0; i < 8; i++) pips += `<i style="display:block;width:30px;height:44px;border-radius:8px;${i < n ? `background:${K.sky}` : `box-shadow:inset 0 0 0 4px ${K.sky}`};${i === 3 && sip ? `transform:${pop(B, X.sip, {f: 3, z: 0.35, k: 0.8})}` : ''}"></i>`;
        h += box(`<div class="card ui" style="position:static;width:560px;padding:34px 38px">` +
            `<div class="btn go" style="height:70px;font-size:30px;transform:scale(${fx(sip ? 1 - 0.08 * Math.exp(-(B - X.sip) * 8) : 1)})">I drank a glass</div>` +
            `<div style="display:flex;gap:9px;align-items:center;margin-top:24px">${pips}<span style="margin-left:14px;font-family:Fredoka;font-weight:600;font-size:34px;color:${K.sky}">${n} of 8</span></div></div>`,
        {x: 1240, y: 640, rot: 2.5, tx: pop(B, a + 0.75, {f: 2.6, z: 0.45}) || 'scale(0)'});
        o += panel(1, h);
    }
    // streaks and stats
    {
        const a = t0[2];
        let h = box('', {x: 960, y: 90, w: 900, h: 900, rot: -2, style: `background:${K.pasta};border-radius:60px`});
        h += half(240, 1080, 200, K.mint, 0, 1);
        h += words(B, [{t: 'Streaks', at: a + 0.25}], {x: 110, y: 210, size: 210});
        h += words(B, [{t: '& stats.', at: a + 0.5, color: K.deep}], {x: 110, y: 420, size: 210});
        const days = B >= X.plus ? 3 : 2;
        const tileS = 'flex:1;border-radius:24px;background:rgba(0,0,0,.18);padding:22px 24px';
        const num = (t, big) => `<div style="font-family:Fredoka;font-weight:600;font-size:52px;color:${K.pasta};white-space:nowrap">${t}</div><div style="font-weight:800;font-size:24px;color:var(--muted);white-space:nowrap">${big}</div>`;
        h += box(`<div class="card ui" style="position:static;width:780px;padding:30px 30px 34px">` +
            `<div class="kick" style="margin:0 0 18px 6px">Today</div>` +
            `<div style="display:flex;gap:16px"><div style="${tileS}">${num('3 of 4', 'move breaks')}</div><div style="${tileS}">${num('4 of 8', 'glasses')}</div>` +
            `<div style="${tileS};${days === 3 ? `box-shadow:inset 0 0 0 4px ${K.mint}` : ''}"><div style="transform:${days === 3 ? pop(B, X.plus, {f: 3, z: 0.35, k: 0.8}) : 'none'};transform-origin:20% 50%">${num(days + ' days', 'streak')}</div></div></div></div>`,
        {x: 1010, y: 640, rot: 1.5, tx: pop(B, a + 0.75, {f: 2.6, z: 0.45}) || 'scale(0)'});
        const m = sp(B, a + 0.25, 2.2, 0.45, true);
        h += box(asset('tall'), {x: 1360, y: 110 + (1 - m) * 500, w: 150, rot: 4, cls: 'cut'});
        h += `<svg class="a" style="left:1240px;top:110px" width="400" height="300" viewBox="0 0 400 300">${sparkle(60, 80, 4 * m, P.paper)}${sparkle(340, 50, 3 * m, P.paper)}${sparkle(320, 220, 2.6 * m, K.tomato)}</svg>`;
        o += panel(2, h);
    }
    return o;
}

// ---------------------------------------------------------------- done: 0:00, confetti, less slump (64-72)
function done(B) {
    const D = EV.done;
    let o = rect(0, 0, W, H, P.cream);
    o += half(1700, 1080, 260, K.mint, 0, 1);
    o += dot(110, 130, 44, K.tomato);
    let left = 3;
    D.counts.forEach((b0, i) => { if (B >= b0) left = 3 - i; });
    const burst = B >= D.burst;
    const mv = burst ? spr(sec(B - D.burst - 0.5), 2.0, 0.55) : 0;
    const r = lerp(250, 118, mv), cx = lerp(960, 1560, mv), cy = lerp(520, 830, mv);
    const frac = 1 - left / 300 * 18 - (burst ? 0 : (1 - ((B - D.counts[0]) % 1)) * 0.01);
    const punch = pop(B, D.counts[3 - left], {f: 3.4, z: 0.35, k: 0.6, from: 0.75}) || '';
    const ringCol = burst ? K.mintD : K.mint;
    const tsz = lerp(190, 84, mv);
    const timer = `<div style="position:relative;width:${fx(2 * r + 40)}px;height:${fx(2 * r + 40)}px;border-radius:50%;background:${P.paper};box-shadow:12px 14px 0 rgba(74,26,20,.2)">` +
        `<div style="position:absolute;left:${fx(20 - lerp(24, 12, mv) / 2)}px;top:${fx(20 - lerp(24, 12, mv) / 2)}px">${ring(r, burst ? 1 : clamp(frac), ringCol, 'rgba(59,22,17,.08)', lerp(34, 18, mv))}</div>` +
        `<div class="tl" style="left:0;right:0;top:${fx(r + 20 - tsz * 0.62)}px;text-align:center;font-size:${fx(tsz)}px;letter-spacing:-.03em"><span style="display:inline-block;transform:${punch}">0:0${left}</span></div>` +
        `<div class="tl" style="left:0;right:0;top:${fx(r + 20 + tsz * 0.42)}px;text-align:center;font-family:Nunito;font-weight:800;font-size:${fx(lerp(34, 24, mv))}px;color:#9c7a89;letter-spacing:0">${burst ? 'break done' : 'break left'}</div></div>`;
    if (!burst) { const pk = sp(B, D.counts[0] + 0.5, 2.4, 0.4, true); o += box(noodle(poseP('question'), {blink: blinkAt(B, [65.5])}), {x: cx + r * 0.62, y: cy - r * 1.3 + (1 - pk) * 300, w: 300, rot: 16, cls: 'cut'}); }
    if (!burst) o += words(B, [{t: 'Break', at: D.counts[0] + 0.25}, {t: 'time.', at: D.counts[0] + 0.5, color: K.mintD}], {x: 110, y: 130, size: 120});
    o += box(timer, {x: cx - r - 20, y: cy - r - 20, rot: lerp(0, -4, mv)});
    if (burst) {
        const m = spr(sec(q(B) - D.people), 2.4, 0.42);
        o += box(A.standing({arms: 1, withChair: false}), {x: 120, y: 60 + (1 - m) * 700, w: 680, cls: 'cut', rot: -2});
        const m2 = spr(sec(q(B) - D.people - 0.25), 2.4, 0.42);
        o += box(noodle(poseP('stretch')), {x: 600, y: 330 + (1 - m2) * 700, w: 400, cls: 'cut', rot: 3});
        o += words(B, [{t: 'Less', at: D.words[0]}, {t: 'slump.', at: D.words[0] + 0.25}], {x: 1000, y: 150, size: 150});
        o += words(B, [{t: 'More', at: D.words[1]}, {t: 'stretch.', at: D.words[1] + 0.25, color: K.tomato}], {x: 1000, y: 320, size: 150});
        o += words(B, [{t: 'Break done. You look taller.', at: D.sub, rot: 0}], {x: 1010, y: 520, size: 46, font: 'Nunito', weight: 800, ls: 0});
    }
    o += confetti(B, D.burst, 960, 520, 120, 11);
    return o;
}

// ---------------------------------------------------------------- end card (72-84)
function endPanels(B) {
    const E = EV.end;
    const c = eIO(inv(E.close, E.close + 0.5, B));
    const op = eOutBack(inv(E.open, E.open + 0.75, q(B)), 1.4);
    const fr = {l: 150, r: 150, t: 96, b: 96};
    const lw = lerp(lerp(0, W / 2 + 4, c), fr.l, op), rw = lerp(lerp(0, W / 2 + 4, c), fr.r, op);
    const th = lerp(lerp(0, H / 2 + 4, c), fr.t, op), bh = lerp(lerp(0, H / 2 + 4, c), fr.b, op);
    let o = '';
    o += rect(0, 0, W, th, K.mint);
    o += rect(0, H - bh, W, bh, K.plum);
    o += rect(0, 0, lw, H, K.pasta);
    o += rect(W - rw, 0, rw, H, K.tomato);
    if (op > 0.9) {
        o += dot(150, 96, 40, K.tomato) + dot(W - 150, H - 96, 40, K.pasta);
    }
    return o;
}
function end(B, panelsOnly = false) {
    const E = EV.end;
    if (panelsOnly) return endPanels(B);
    let o = rect(0, 0, W, H, P.cream);
    const g = lockupGeo(0.86, 960, 610);
    if (B >= E.logo) {
        const bl = blinkAt(B, E.blinks);
        const ps = pop(B, E.logo, {f: 2.6, z: 0.38, k: 0.6, stepped: true});
        // one hop in the long hold, landing with a squash
        const hu = (q(B) - E.hop) / 0.75;
        let hop = '';
        if (hu > 0 && hu < 1) hop = `translateY(${fx(-70 * Math.sin(Math.PI * hu))}px) scale(${fx(1 - 0.06 * Math.sin(Math.PI * hu))},${fx(1 + 0.08 * Math.sin(Math.PI * hu))})`;
        else if (hu >= 1 && hu < 1.6) { const k = Math.sin(Math.PI * (hu - 1) / 0.6); hop = `scale(${fx(1 + 0.1 * k)},${fx(1 - 0.12 * k)})`; }
        o += box(noodle(poseP(hu > 0 && hu < 1.2 ? 'stretch' : 'upright'), {blink: bl}), {x: g.nx, y: g.ny, w: g.nw, cls: 'cut', o: '50% 92%', tx: (ps || '') + ' ' + hop});
    }
    o += lockupLetters(B, g, E.letters);
    if (B >= E.tag) o += `<div class="tl" style="left:0;right:0;top:672px;text-align:center;font-family:Nunito;font-weight:800;font-size:52px;letter-spacing:0"><span class="w" style="transform:${pop(B, E.tag, {f: 3, z: 0.5, k: 0.2})}">The break reminder that lives in your top bar.</span></div>`;
    if (B >= E.chip) o += `<div class="tl" style="left:0;right:0;top:790px;text-align:center;letter-spacing:0"><span class="chip" style="transform:${pop(B, E.chip, {f: 3, z: 0.45})};font-size:36px;height:76px;padding:0 34px"><span style="color:${K.pasta}">Free and open source</span><span style="opacity:.5">·</span>GNOME today, more platforms coming</span></div>`;
    o += endPanels(B);
    return o;
}

const RENDER = {intro, spine, nag, getup, quiet, extras, done, end};

// ---------------------------------------------------------------- wipes: geometric, never a fade
function withWipe(S, B) {
    const prev = SHOTS[SHOTS.indexOf(S) - 1];
    const w = S.wipe;
    const p = clamp((B - S.from) / w.dur);
    const layer = (html, clip = '') => `<div class="layer" ${clip ? `style="clip-path:${clip}"` : ''}>${html}</div>`;
    if (w.type === 'panels') {
        if (B < EV.end.open) return layer(RENDER[prev.id](B)) + layer(end(B, true));
        return layer(end(B));
    }
    const n = (w.bands || []).length + 1;
    const lag = 0.16;
    const pi = i => eIO(clamp((p - i * lag) / (1 - (n - 1) * lag)));
    let o = layer(RENDER[prev.id](B));
    for (let i = 0; i < n; i++) {
        const e = pi(i);
        if (e <= 0) continue;
        const html = i < n - 1 ? `<div style="position:absolute;inset:0;background:${w.bands[i]}"></div>` : RENDER[S.id](B);
        let clip;
        if (w.type === 'circle') clip = `circle(${fx(e * 2300)}px at ${w.x}px ${w.y}px)`;
        else if (w.type === 'slide' && w.dir === 'left') clip = `inset(0 0 0 ${fx((1 - e) * 100)}%)`;
        else if (w.type === 'slide' && w.dir === 'up') clip = `inset(${fx((1 - e) * 100)}% 0 0 0)`;
        else if (w.type === 'blinds') {
            const N = 6, sw = W / N;
            let d = '';
            for (let k = 0; k < N; k++) {
                const ek = eIO(clamp((p - i * lag) / (1 - (n - 1) * lag) * 1.6 - k * 0.12));
                const hh = ek * H;
                if (k % 2) d += `M${fx(k * sw - 2)} ${H} v${fx(-hh)} h${fx(sw + 4)} v${fx(hh)} Z `; // same winding as the even strips, so overlaps do not cancel
                else d += `M${fx(k * sw - 2)} 0 h${fx(sw + 4)} v${fx(hh)} h${fx(-sw - 4)} Z `;
            }
            clip = `path('${d}')`;
        }
        o += layer(html, clip);
    }
    return o;
}

// camera kicks on the big hits
function shake(B) {
    let a = 0;
    for (const [at, amp] of [[EV.getup.get, 26], [EV.getup.up, 16], [EV.done.burst, 10]]) {
        const t = B - at;
        if (t >= 0 && t < 1.5) a += amp * Math.exp(-t * 5);
    }
    if (!a) return '';
    return `translate(${fx(Math.sin(B * 53) * a)}px,${fx(Math.cos(B * 41) * a)}px) rotate(${fx(Math.sin(B * 29) * a * 0.03)}deg)`;
}

const stage = document.getElementById('stage');
window.renderFrame = n => {
    const B = n / FPB;
    const S = shotAt(B);
    const html = S.wipe && B < S.from + S.wipe.dur ? withWipe(S, B) : RENDER[S.id](B);
    const sh = shake(B);
    stage.innerHTML = sh ? `<div class="layer" style="inset:-40px;transform:${sh}"><div class="layer" style="inset:40px">${html}</div></div>` : html;
};

window.__ready = (async () => {
    await document.fonts.load('700 100px Fredoka');
    await document.fonts.load('600 100px Fredoka');
    await document.fonts.load('500 100px Fredoka');
    await document.fonts.load('800 100px Nunito');
    await document.fonts.load('900 100px Nunito');
    await document.fonts.ready;
    measure();
    // warm the image cache for every asset used
    for (const n of ['peek', 'knot', 'tall']) ASSETS[n] = (await (await fetch(`/core/assets/${n}.svg`)).text()).replace(/id="nm(\d+)"/g, `id="a${n}$1"`).replace(/url\(#nm(\d+)\)/g, `url(#a${n}$1)`);
    window.renderFrame(0);
    return true;
})();
