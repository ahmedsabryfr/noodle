// Version 2 of the picture. Same rules as v1 (src/main.js): renderFrame(n) puts the stage in the state
// of frame n and nothing else; no clocks, no CSS animations, all randomness seeded.
// What changed is the story: a desktop first, the person next to Noodle, captions that say what is
// going on, and an end card that says what Noodle is.
import * as T from './timeline.js';
import * as N from '../noodle.js';
import {clamp, mix, rem, E, glide, launch, drift, spring, wob, blinkAt, hash, h, A, imgs, img, poseImg, cam, makeGlass, EDGES, makeDOF, SYS_ICONS} from '../kit.js';
import {rng, typedCount} from '../grid.js';

const {b, BEAT, FPS} = T;
const glass = root => makeGlass(root, EDGES, '', {soft: true});

// ---------------------------------------------------------------- captions
// A line of words that rise in one by one (the v1 quip motion), and can leave again.
function caption(parent, text, cls, style) {
    const el = h('div', 'cap ' + cls, parent, style);
    el.innerHTML = text.split(' ').map(w => `<span class="w">${w} </span>`).join('');
    const words = [...el.querySelectorAll('.w')];
    return {
        el,
        update(sec, t0, tOut = 1e9) {
            const out = rem(sec, tOut, tOut + 0.35);
            el.style.display = sec >= t0 && out < 1 ? 'block' : 'none';
            el.style.opacity = 1 - out;
            el.style.transform = `translateY(${-20 * E.cubicIn(out)}px)`;
            el.style.filter = out > 0 ? `blur(${out * 8}px)` : '';
            words.forEach((w, k) => {
                const u = E.expoOut(rem(sec, t0 + k * 0.05, t0 + k * 0.05 + 0.55));
                w.style.opacity = u;
                w.style.transform = `translateY(${(1 - u) * 34}px)`;
                w.style.filter = u < 0.98 ? `blur(${(1 - u) * 10}px)` : '';
            });
        },
    };
}
// a list of {at, text, big, warm} from the timeline, stacked from (x, y)
function captions(parent, list, {x = 120, y = 120, gap = 14, align = 'left', width = 900} = {}) {
    let top = y;
    return list.map(c => {
        const cls = (c.big ? 'big' : 'sub') + (c.warm ? ' warm' : '');
        const st = align === 'center' ? `left:0;width:1920px;text-align:center;top:${top}px` : `left:${x}px;top:${top}px;width:${width}px`;
        const cp = caption(parent, c.text, cls, st);
        top += (c.big ? 100 : 60) + gap;
        return {...cp, at: c.at};
    });
}

// ---------------------------------------------------------------- the desktop
// A whole GNOME-style screen at macro scale: wallpaper, an editor someone is typing in, a chat
// window, and the top bar with the clock and Noodle's indicator.
const K = 3.75;
const IND = {x: 6340, w: 262, cx: 6340 + 131, cy: 60};
const PALETTE = ['#c792ea', '#82aaff', '#ffcb6b', '#c3e88d', '#89ddff', '#f78c6c', '#7a6b74', '#7a6b74'];
function makeDesktop(parent, clock) {
    const scr = h('div', 'desk', parent);
    h('div', 'wallp', scr);
    // the editor
    const ed = h('div', 'win', scr, 'left:520px;top:380px;width:4240px;height:3360px');
    const tb = h('div', 'tb', ed);
    [60, 120, 180].forEach(x => h('i', '', tb, `left:${x}px`));
    h('span', '', tb, '', 'report.js');
    const r = rng(42);
    const toks = [];
    for (let line = 0; line < 24; line++) {
        const y = 230 + line * 124;
        h('div', 'gut', ed, `left:70px;top:${y + 6}px;width:${line + 1 > 9 ? 84 : 52}px`);
        if (r() < 0.12) continue; // blank line
        let x = 280 + Math.floor(r() * 3.4) * 130;
        const n = 1 + Math.floor(r() * 4.5);
        for (let k = 0; k < n && x < 3900; k++) {
            const w = 110 + Math.floor(r() * r() * 620);
            const el = h('div', 'tok', ed, `left:${x}px;top:${y}px;width:${w}px;background:${PALETTE[Math.floor(r() * PALETTE.length)]};opacity:.78`);
            toks.push({el, x, y, w, line});
            x += w + 34;
        }
    }
    const caret = h('div', 'dcaret', ed);
    // the chat window on the right
    const ch = h('div', 'win', scr, 'left:4960px;top:700px;width:1960px;height:2640px');
    const tb2 = h('div', 'tb', ch);
    [60, 120, 180].forEach(x => h('i', '', tb2, `left:${x}px`));
    h('span', '', tb2, '', 'Chat');
    [[0, 900], [1, 700], [0, 1200], [1, 520], [0, 800], [1, 1000], [0, 640]].forEach(([me, w], i) =>
        h('div', 'bub', ch, `top:${240 + i * 300}px;width:${w}px;${me ? 'right:80px;background:#3b2c37' : 'left:80px;background:#272026'}`));
    // the top bar
    const bar = h('div', 'bar', scr, 'width:7200px');
    const sheen = h('div', 'sheen', bar);
    h('div', 'ws', bar, '', '<i></i><i class="on"></i><i></i>');
    const clk = h('div', 'clock', bar, '', clock);
    const ind = h('div', 'ind', bar);
    const nb = h('div', '', ind, 'width:76px;height:83px;position:relative;transform-origin:50% 100%');
    const roll = h('div', 'roll', ind, 'width:130px');
    const r1 = h('span', '', roll, '', '50m');
    h('div', 'sys', bar, '', SYS_ICONS.join(''));
    return {
        el: scr, ind, nb, r1, sheen, clk, toks,
        // show the first n code tokens, the caret after the last one
        typed(n, sec) {
            toks.forEach((t, i) => { t.el.style.display = i < n ? 'block' : 'none'; });
            const last = toks[Math.max(0, Math.min(n, toks.length) - 1)];
            caret.style.left = `${last.x + last.w + 18}px`;
            caret.style.top = `${last.y - 15}px`;
            caret.style.opacity = Math.floor(sec * 2.4) % 2 === 0 || n < toks.length ? 1 : 0;
        },
    };
}

// ---------------------------------------------------------------- the person
// A simple side-on figure at a desk, facing right. Joints blend between poses like Noodle's spine,
// so the two of them can be shown slumping and standing together. The spine is drawn in pasta yellow.
const PERSON = {
    upright: {hip: [205, 372], ctrl: [204, 296], neck: [210, 218], head: [222, 172], sh: [212, 232], el: [262, 304], hand: [400, 290], knee: [332, 372], foot: [334, 532], toe: [372, 534]},
    lean: {hip: [208, 372], ctrl: [212, 300], neck: [254, 230], head: [280, 190], sh: [252, 244], el: [296, 318], hand: [404, 290], knee: [334, 372], foot: [336, 532], toe: [374, 534]},
    slump: {hip: [228, 380], ctrl: [190, 292], neck: [296, 262], head: [336, 240], sh: [292, 274], el: [318, 334], hand: [406, 292], knee: [346, 376], foot: [344, 532], toe: [382, 534]},
    stand: {hip: [300, 320], ctrl: [300, 236], neck: [300, 152], head: [304, 104], sh: [300, 168], el: [340, 108], hand: [372, 44], knee: [304, 428], foot: [306, 532], toe: [344, 534]},
};
function personPose(a, z, t) {
    const A0 = PERSON[a], Z = PERSON[z], o = {};
    for (const k in A0) o[k] = [A0[k][0] + (Z[k][0] - A0[k][0]) * t, A0[k][1] + (Z[k][1] - A0[k][1]) * t];
    return o;
}
const P = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
function personSVG(p, heat = 0, stood = 0) {
    const legs = `M${P(p.hip)} L${P(p.knee)} L${P(p.foot)} L${P(p.toe)}`;
    const torso = `M${P(p.hip)} Q${P(p.ctrl)} ${P(p.neck)}`;
    const arm = `M${P(p.sh)} L${P(p.el)} L${P(p.hand)}`;
    const spineCol = heat < 0.5 ? mixCol('#ffc95c', '#ff9a5e', heat * 2) : mixCol('#ff9a5e', '#ff6f61', heat * 2 - 1);
    const fig = (d, w) => `<path d="${d}" fill="none" stroke="#120d10" stroke-width="${w + 8}" stroke-linecap="round" stroke-linejoin="round"/>` +
        `<path d="${d}" fill="none" stroke="#6e6068" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>` +
        `<path d="${d}" transform="translate(-4 -4)" fill="none" stroke="#9d8c96" stroke-width="${w * 0.42}" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/>`;
    const head = `<circle cx="${p.head[0].toFixed(1)}" cy="${p.head[1].toFixed(1)}" r="40" fill="#120d10"/><circle cx="${p.head[0].toFixed(1)}" cy="${p.head[1].toFixed(1)}" r="36" fill="#6e6068"/>` +
        `<circle cx="${(p.head[0] - 9).toFixed(1)}" cy="${(p.head[1] - 10).toFixed(1)}" r="16" fill="#9d8c96" opacity=".5"/>`;
    // the desk, the monitor (with a tiny yellow Noodle in its top bar), the chair
    const desk = `<rect x="384" y="300" width="250" height="16" rx="6" fill="#2b2329"/><rect x="384" y="300" width="250" height="3" rx="1.5" fill="#4a3d45"/>` +
        `<rect x="600" y="316" width="16" height="220" fill="#221b20"/><rect x="398" y="292" width="74" height="9" rx="3" fill="#3a3036"/>` +
        `<rect x="514" y="232" width="12" height="70" fill="#2b2329"/><rect x="486" y="296" width="70" height="6" rx="3" fill="#2b2329"/>` +
        `<path d="M462 118 L590 104 L590 242 L462 236 Z" fill="#161116" stroke="#3d3238" stroke-width="5" stroke-linejoin="round"/>` +
        `<path d="M466 123 L586 110 L586 124 L466 135 Z" fill="#0a0809"/><circle cx="574" cy="117" r="4.5" fill="#ffc95c"/>` +
        `<path d="M462 118 L590 104 L590 242 L462 236 Z" fill="url(#scrGlow)" opacity="${(0.55 - stood * 0.25).toFixed(2)}"/>`;
    const chair = `<rect x="112" y="200" width="18" height="200" rx="9" fill="#2b2329" transform="rotate(-6 121 390)"/><rect x="118" y="380" width="176" height="20" rx="10" fill="#2b2329"/>` +
        `<rect x="200" y="400" width="14" height="96" fill="#221b20"/><rect x="140" y="494" width="134" height="12" rx="6" fill="#221b20"/>` +
        `<circle cx="146" cy="522" r="11" fill="#1c161a"/><circle cx="268" cy="522" r="11" fill="#1c161a"/>`;
    return `<svg width="640" height="560" viewBox="0 0 640 560" style="overflow:visible"><defs>` +
        `<linearGradient id="scrGlow" x1="0" x2="1"><stop offset="0" stop-color="#ffc95c" stop-opacity=".0"/><stop offset="1" stop-color="#ffd98a" stop-opacity=".35"/></linearGradient>` +
        `<filter id="spGlow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter></defs>` +
        chair + desk + fig(legs, 34) + fig(torso, 50) +
        `<path d="${torso}" fill="none" stroke="${spineCol}" stroke-width="14" stroke-linecap="round" filter="url(#spGlow)" opacity=".8"/>` +
        `<path d="${torso}" fill="none" stroke="${spineCol}" stroke-width="7" stroke-linecap="round"/>` +
        head + fig(arm, 24) + `</svg>`;
}
function mixCol(a, z, t) {
    const pa = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16)), pz = [1, 3, 5].map(i => parseInt(z.slice(i, i + 2), 16));
    return '#' + pa.map((v, i) => Math.round(v + (pz[i] - v) * clamp(t)).toString(16).padStart(2, '0')).join('');
}

// The shared two-figure stage: you on the left, Noodle on the right, a glossy floor, a counter.
function makeMirror(root) {
    const g = glass(root);
    const glowL = h('div', 'abs', root, 'left:40px;top:200px;width:900px;height:800px;background:radial-gradient(closest-side, rgba(255,200,140,.07), transparent)');
    const glow = h('div', 'abs', root, 'left:900px;top:180px;width:900px;height:860px;background:radial-gradient(closest-side, rgba(255,170,70,.15), rgba(255,140,60,.05) 55%, transparent 100%)');
    const persp = h('div', 'persp', root);
    const c = h('div', 'cam', persp, 'width:1920px;height:1080px');
    const GROUND = 800;
    h('div', 'floor', c, `top:${GROUND - 12}px`);
    h('div', 'horizon', c, `top:${GROUND - 14}px`);
    // you
    const PX = 150, PY = GROUND - 534;
    const pref = h('div', 'abs', c, `left:${PX}px;top:${GROUND + 534 - 560 + 2}px;width:640px;height:560px;transform:scaleY(-1);opacity:.13;filter:blur(4px);-webkit-mask-image:linear-gradient(0deg, #000 0%, transparent 40%)`);
    const pers = h('div', 'abs', c, `left:${PX}px;top:${PY}px;width:640px;height:560px`);
    // Noodle
    const HW = 470, HH = 573;
    const gy = (133 + 24) / 156 * HH;
    const HX = 1330;
    const hx0 = HX - (52 + 14) / 128 * HW;
    const refl = h('div', 'abs', c, `left:${hx0}px;top:${GROUND - gy}px;width:${HW}px;height:${HH}px;transform-origin:50% ${gy}px;opacity:.2;filter:blur(4px);-webkit-mask-image:linear-gradient(0deg, transparent 0%, transparent ${100 - gy / HH * 100}%, #000 ${100 - gy / HH * 100 + 1}%, transparent 62%);`);
    const hero = h('div', 'hero', c, `left:${hx0}px;top:${GROUND - gy}px;width:${HW}px;height:${HH}px;transform-origin:50% ${gy}px;filter:drop-shadow(0 0 40px rgba(255,170,70,.22))`);
    // labels under each, the counter at the bottom
    const ui = h('div', 'abs', root, 'left:0;top:0;width:1920px;height:1080px;z-index:86');
    const labY = GROUND + 26;
    const labYou = h('div', 'label', ui, `top:${labY}px`, 'YOU');
    const labHim = h('div', 'label', ui, `top:${labY}px`, 'NOODLE');
    const counter = h('div', 'counter', ui, 'top:922px');
    const track = h('div', 'abs', ui, 'left:610px;top:974px;width:700px;height:8px;border-radius:9px;background:rgba(255,255,255,.09);overflow:hidden');
    const fillb = h('div', 'abs', track, 'left:0;top:0;height:8px;border-radius:9px');
    const vig = h('div', 'vig', root);
    return {
        g, glow, glowL, c, ui, pers, pref, hero, refl, labYou, labHim, counter, track, fillb, HX,
        labels(op) {
            labYou.style.opacity = labHim.style.opacity = op;
            labYou.style.left = `${PX + 250 - labYou.offsetWidth / 2}px`;
            labHim.style.left = `${HX + 20 - labHim.offsetWidth / 2}px`;
        },
        count(text, frac, color) {
            counter.textContent = text;
            counter.style.left = `${960 - counter.offsetWidth / 2}px`;
            fillb.style.width = `${clamp(frac) * 700}px`;
            fillb.style.background = color;
            fillb.style.boxShadow = `0 0 18px ${color}`;
        },
    };
}

// ---------------------------------------------------------------- shots
const SH = {};
const stage = document.getElementById('stage');
const mbBlur = document.getElementById('mbBlur');

// ---- 1. the desktop, then into the top bar
SH.desk = root => {
    const D = T.DESK;
    const g = glass(root);
    const persp = h('div', 'persp', root);
    const c = h('div', 'cam', persp);
    const dk = makeDesktop(c, D.clock);
    // the gold selection around him, in screen units so it scales with the camera
    const ring = h('div', 'gring', dk.el, `left:${IND.x - 34}px;top:${-12}px;width:${IND.w + 68}px;height:${144}px;z-index:5`);
    // the rest of the screen dims a little so the eye goes to the top bar
    const spot = h('div', 'abs', dk.el, `left:0;top:0;width:7200px;height:4050px;z-index:4;background:radial-gradient(2600px 1300px at ${IND.cx}px 60px, transparent 0%, rgba(0,0,0,.25) 40%, rgba(0,0,0,.6) 100%)`);
    const dof = makeDOF(root);
    const scrim = h('div', 'scrim', root, 'z-index:84;background:linear-gradient(90deg, rgba(0,0,0,.7) 0%, rgba(0,0,0,.45) 30%, transparent 52%)');
    const ui = h('div', 'abs', root, 'left:0;top:0;width:1920px;height:1080px;z-index:86');
    const caps = captions(ui, D.caption, {x: 110, y: 640, width: 640});
    const label = h('div', 'label', ui, 'top:760px;font-size:30px;color:#ffd98a', D.label.text);
    const tickLine = h('div', 'abs', ui, 'left:959px;top:690px;width:2px;height:54px;background:linear-gradient(180deg, transparent, #ffd98a)');
    h('div', 'vig', root);
    const fade = h('div', 'fade', root);
    const tokTimes = T.deskTokens();
    const pre = dk.toks.filter(t => t.line < 13).length;
    const ln = Math.log;
    return (lb, B) => {
        const sec = lb * BEAT;
        g.update(sec + 7, {blur: 8});
        fade.style.opacity = 1 - E.quintOut(rem(sec, 0, 0.9));
        dk.typed(pre + typedCount(tokTimes, sec), sec);
        dk.sheen.style.transform = `translateX(${mix(-1400, 7400, rem(lb, 6, 14))}px)`;
        // camera: wide and tilted, slow drift, then a push into the indicator
        const u = rem(B, D.pushFrom, D.pushTo);
        const ep = launch(u), es = glide(u);
        const d0 = drift(rem(lb, 0, D.pushFrom));
        const s0 = 0.158 * (1 + 0.05 * d0), s1 = 2.9 + 0.1 * drift(rem(B, D.pushTo, 14));
        const s = Math.exp(mix(ln(s0), ln(s1), es));
        const px = mix(3700 + 120 * d0, IND.cx + Math.max(0, B - D.pushTo) * 18, ep);
        const py = mix(2100, IND.cy + 10, ep);
        cam(c, {x: mix(1180, 960, ep), y: mix(500, 560, ep), rx: mix(6, 24, es), ry: mix(-15, -12, es), rz: mix(-1.2, -1.5, es), s, px, py});
        // the ring lands on him, and leaves as the camera arrives
        const rr = spring(sec - b(D.ring), 2.4, 0.45);
        const ringOut = rem(B, D.pushFrom + 1.6, D.pushFrom + 2.6);
        const th = 4.5 / s; // about 4.5 px on screen, whatever the zoom
        ring.style.opacity = B >= D.ring ? clamp(rr * 1.5) * (1 - ringOut) : 0;
        spot.style.opacity = B >= D.ring ? clamp(rr) * (1 - ringOut) : 0;
        ring.style.transform = `scale(${mix(1.6, 1, rr)})`;
        ring.style.boxShadow = `0 0 0 ${th}px #ffc95c, 0 0 ${40 / s}px ${10 / s}px rgba(255,201,92,.55), inset 0 0 ${20 / s}px rgba(255,201,92,.35)`;
        // he hops when the camera lands, and blinks
        const ht = sec - b(D.pushTo);
        const hop = ht > 0 && ht < 0.32 ? Math.sin((ht / 0.32) * Math.PI) : 0;
        const sq = wob(ht - 0.3, 3, 6) * 0.08;
        dk.nb.style.transform = `translateY(${-hop * 22}px) scale(${1 - sq}, ${1 + sq})`;
        dk.nb.innerHTML = N.miniPose('upright', blinkAt(sec, D.blinks), {width: 76, height: 83});
        const gl = Math.max(clamp(rr) * 0.8, E.sineInOut(rem(B, D.pushTo - 2, D.pushTo + 0.5)));
        dk.ind.style.boxShadow = `inset 0 2px 0 rgba(255,255,255,.08), 0 0 ${80 * gl}px rgba(255,180,80,${0.3 * gl})`;
        dk.nb.style.filter = `drop-shadow(0 0 ${18 * gl}px rgba(255,190,90,${0.6 * gl}))`;
        dof.update(960, 560, mix(900, 520, ep), mix(420, 220, ep), es);
        scrim.style.opacity = 1 - E.sineInOut(rem(B, D.captionOut, D.captionOut + 1));
        caps.forEach(cp => cp.update(sec, b(cp.at), b(D.captionOut)));
        // what the number means
        const lt = sec - b(D.label.at);
        const lu = E.expoOut(rem(lt, 0, 0.6));
        label.style.opacity = tickLine.style.opacity = lt > 0 ? lu : 0;
        label.style.left = `${960 - label.offsetWidth / 2}px`;
        label.style.transform = `translateY(${(1 - lu) * 16}px)`;
        tickLine.style.transform = `scaleY(${lu})`;
    };
};

// ---- 2. you sit, he slumps
SH.mirror = root => {
    const M = T.MIRROR;
    const m = makeMirror(root);
    const caps = captions(m.ui, M.caption, {y: 70, align: 'center', gap: 0});
    const quips = M.quips.map(q => {
        const el = h('div', 'quip2', m.ui, `left:${m.HX + 230}px;top:420px;width:330px`);
        el.innerHTML = q.text.split(' ').map(w => `<span class="w">${w} </span>`).join('');
        return {q, el, words: [...el.querySelectorAll('.w')]};
    });
    return (lb, B) => {
        const sec = lb * BEAT;
        const p = drift(lb / 18);
        m.g.update(sec + 11, {blur: 7});
        cam(m.c, {x: 960 + mix(20, -20, p), y: 540, rx: mix(3, -1, p), ry: mix(-5, 5, p), s: mix(1.0, 1.06, p), px: 960, py: 560});
        // which pose, how far into the spring; you and Noodle move together
        let from = 'upright', to = 'upright', t = 0, since = 99;
        for (const mm of M.morphs) if (B >= mm.at) { from = mm.from; to = mm.to; since = sec - b(mm.at - 14); t = spring(since, mm.to === 'slump' ? 1.25 : 1.6, 0.3); }
        const svg = N.heroPose(from, to, t, blinkAt(sec + b(14), M.blinks), {width: 470, height: 573});
        m.hero.innerHTML = svg; m.refl.innerHTML = svg;
        const sq = wob(since, 2.2, 3.8) * 0.07;
        const br = Math.sin(sec * 2.1) * 0.008;
        const tf = `scale(${1 + sq - br}, ${1 - sq + br}) rotate(${Math.sin(sec * 1.3) * 0.6}deg)`;
        m.hero.style.transform = tf; m.refl.style.transform = `scaleY(-1) ${tf}`;
        const pt = spring(since, mm2(to), 0.42);
        const pp = personPose(from, to, since < 99 ? pt : 0);
        const minute = T.sitMinute(B);
        const heat = rem(minute, 20, 48);
        const ps = personSVG(pp, heat);
        m.pers.innerHTML = ps; m.pref.innerHTML = ps;
        m.labels(E.quintOut(rem(sec, b(M.labelsAt - 14), b(M.labelsAt - 14) + 0.6)));
        caps.forEach(cp => cp.update(sec, b(cp.at - 14)));
        // the minutes, running
        const late = rem(minute / 50, 0.5, 0.96);
        m.count(`SITTING  ${String(minute).padStart(2, '0')} MIN   ·   BREAK AT 50`, minute / 50, late > 0.5 ? '#ff8f5e' : '#ffc95c');
        // his lines, word by word
        quips.forEach(({q, el, words}, i) => {
            const next = quips[i + 1];
            const t0 = b(q.at - 14);
            const out = next ? rem(sec, b(next.q.at - 14) - 0.32, b(next.q.at - 14) - 0.06) : 0;
            el.style.display = sec >= t0 && out < 1 ? 'block' : 'none';
            el.style.opacity = 1 - out;
            el.style.filter = out > 0 ? `blur(${out * 8}px)` : '';
            words.forEach((w, k) => {
                const u = E.expoOut(rem(sec, t0 + k * 0.045, t0 + k * 0.045 + 0.55));
                w.style.opacity = u;
                w.style.transform = `translateY(${(1 - u) * 26}px)`;
                w.style.filter = u < 0.98 ? `blur(${(1 - u) * 8}px)` : '';
            });
        });
    };
};
const mm2 = to => (to === 'slump' ? 1.1 : 1.4);

// ---- 3. break's due: the card comes down out of the top bar
SH.due = root => {
    const D = T.DUE;
    const g = glass(root);
    const persp = h('div', 'persp', root);
    const c = h('div', 'cam', persp);
    const dk = makeDesktop(c, D.clock);
    dk.nb.style.display = 'none'; // he has climbed out of the bar for this
    dk.r1.textContent = 'now';
    const dof = makeDOF(root);
    const scrim = h('div', 'scrim', root, 'z-index:82;background:linear-gradient(90deg, rgba(0,0,0,.78) 0%, rgba(0,0,0,.55) 32%, transparent 55%)');
    // the card and Noodle live in a screen-space layer that follows the same small camera drift
    const p2 = h('div', 'persp', root, 'z-index:83');
    const c2 = h('div', 'cam', p2, 'width:1920px;height:1080px');
    const CX = 1010, CY = 250, CW = 840, CH = 470;
    const peek = poseImg(c2, 'peek', 230, 299, `left:${CX - 150}px;top:40px;transform-origin:65px 0`);
    const card = h('div', 'card', c2, `left:${CX}px;top:${CY}px;width:${CW}px;height:${CH}px;transform-origin:85% 0`);
    const gli = h('div', 'gloss', card, '', '<i></i>').querySelector('i');
    const kick = h('div', 'kick abs', card, 'left:56px;top:52px;font-size:22px', D.kicker);
    const title = h('div', 'title abs', card, 'left:52px;top:96px;font-size:80px;line-height:1');
    const tspan = h('span', '', title);
    const caret = h('span', 'caret', title, 'height:72px');
    const bodyEl = h('div', 'body abs', card, 'left:56px;top:206px;width:740px;font-size:36px;line-height:1.36');
    const bspan = h('span', '', bodyEl);
    const bcaret = h('span', 'caret', bodyEl, 'height:34px;width:4px');
    const BX = [{x: 56, w: 260}, {x: 340, w: 320}];
    const btns = [
        h('div', 'btn go', card, `left:56px;top:350px;width:260px;font-size:32px`, 'Start break'),
        h('div', 'btn ghost', card, `left:340px;top:350px;width:320px;font-size:32px`, '5 more minutes'),
    ];
    const sel = h('div', 'sel', card, 'top:342px;height:92px');
    const ui = h('div', 'abs', root, 'left:0;top:0;width:1920px;height:1080px;z-index:86');
    const caps = captions(ui, D.caption, {x: 110, y: 560, width: 760});
    const ign = caption(ui, D.ignore.text, 'big', 'left:110px;top:560px;width:800px');
    h('div', 'vig', root);
    return (lb, B) => {
        const sec = lb * BEAT;
        const S = x => b(x - 32);
        g.update(sec + 19, {blur: 9});
        dk.typed(1e9, sec);
        dk.sheen.style.transform = `translateX(${mix(2600, 7400, rem(lb, 0, 6))}px)`;
        const p = drift(lb / 11);
        // camera on the right half of the bar, a slow drift
        cam(c, {x: 960, y: 540, rx: mix(9, 6, p), ry: mix(-8, -4, p), rz: -0.6, s: mix(0.52, 0.55, p), px: 5180 + 80 * p, py: 880});
        cam(c2, {x: 960, y: 540, rx: mix(5, 3, p), ry: mix(-6, -3, p), rz: -0.4, s: mix(1, 1.03, p), px: 960, py: 540});
        dof.update(1300, 440, 900, 520, 1);
        // card arrives from the bar
        const ci = spring(sec - S(D.cardIn), 2.1, 0.42);
        card.style.opacity = B >= D.cardIn ? clamp(rem(sec - S(D.cardIn), 0, 0.12)) : 0;
        card.style.transform = `translateY(${(1 - ci) * -80}px) scale(${mix(0.9, 1, ci)})`;
        const nt = typedCount(D.titleTimes, sec + b(32));
        const nbd = typedCount(D.bodyTimes, sec + b(32));
        tspan.textContent = D.title.slice(0, nt);
        bspan.textContent = D.body.slice(0, nbd);
        const cOn = Math.floor(sec * 2.4) % 2 === 0;
        const typingTitle = B < D.bodyAt;
        caret.style.opacity = typingTitle && B >= D.titleAt - 0.5 && (nt < D.title.length || cOn) ? 1 : 0;
        bcaret.style.opacity = !typingTitle && B < D.buttonsIn + 0.5 && (nbd < D.body.length || cOn) ? 1 : 0;
        kick.style.opacity = E.quintOut(rem(sec, S(D.cardIn + 0.4), S(D.cardIn + 1)));
        btns.forEach((bt, i) => {
            const u = spring(sec - S(D.buttonsIn) - i * 0.07, 2.4, 0.5);
            bt.style.opacity = clamp(u * 1.4);
            bt.style.transform = `translateY(${(1 - u) * 26}px)`;
        });
        const s0 = D.select[0], s1 = D.select[1];
        const a0 = spring(sec - S(s0.at), 2.6, 0.45), a1 = spring(sec - S(s1.at), 2.8, 0.42);
        const x = mix(BX[0].x, BX[1].x, a1), w = mix(BX[0].w, BX[1].w, a1);
        const grow = (1 - a0) * 14;
        sel.style.left = `${x - 8 - grow}px`; sel.style.width = `${w + 16 + grow * 2}px`;
        sel.style.opacity = B >= s0.at ? clamp(a0 * 1.5) : 0;
        const pr = sec - S(D.press);
        const press = pr > 0 ? (pr < 0.07 ? pr / 0.07 : 1 - spring(pr - 0.07, 3, 0.4)) : 0;
        btns[1].style.transform += ` scale(${1 - 0.07 * press})`;
        sel.style.transform = `scale(${1 - 0.05 * press})`;
        gli.style.left = `${mix(-400, 1200, rem(sec, S(37), S(39.5)))}px`;
        // Noodle drops out of the bar on a spring and sways; he droops when you snooze
        const pd = spring(sec - S(D.cardIn - 0.4), 1.7, 0.33);
        peek.el.style.transform = `translateY(${(1 - pd) * -340}px) rotate(${Math.sin(sec * 2.2) * 2.2 + wob(sec - S(D.press), 3, 4) * 8}deg)`;
        peek.blink(blinkAt(sec + b(32), D.blinks) > 0.5);
        // captions: due, then the snooze
        caps.forEach(cp => cp.update(sec, S(cp.at), S(D.ignore.at) - 0.3));
        ign.update(sec, S(D.ignore.at));
        scrim.style.opacity = 1;
    };
};

// ---- 4. the ladder: the gold selection climbs the levels
SH.ladder = root => {
    const L = T.LADDER;
    const g = glass(root);
    const persp = h('div', 'persp', root);
    const c = h('div', 'cam', persp, 'width:3200px;height:1080px');
    const tiles = [];
    const SP = 400, TY = 400;
    const IMG = {lean: [178, 217], question: [178, 217], knot: [178, 217], slump: [178, 217], tall: [90, 225]};
    const list = [null, ...L.tiles, null, null];
    list.forEach((t, i) => {
        const el = h('div', 'tile', c, `left:${i * SP}px;top:${TY}px`);
        const ring = h('div', 'ring', el);
        let p = null;
        if (t) {
            const [w, hh] = IMG[t.pose];
            p = poseImg(el, t.pose, w, hh, `left:${170 - w / 2}px;top:${t.pose === 'tall' ? 44 : 50}px`, t.pose !== 'tall');
            h('div', 'lab', el, 'font-size:25px;bottom:26px;color:#e4dde0', `${t.n} ${t.label}`);
            h('div', 'lab', el, `font-size:20px;top:24px;bottom:auto;color:${t.when.startsWith('+') ? '#ff8f7e' : '#bdb5b8'}`, t.when);
        }
        tiles.push({el, ring, p, t});
    });
    const pill = h('div', 'abs', root, 'z-index:86;left:560px;top:860px;height:76px;padding:0 34px 0 24px;border-radius:99px;display:flex;align-items:center;gap:18px;background:linear-gradient(180deg,#19171a,#0e0d0e);box-shadow:inset 0 1.5px 0 rgba(255,255,255,.08), inset 0 0 0 1.5px rgba(255,255,255,.05), 0 20px 50px rgba(0,0,0,.6);font-family:var(--text);font-weight:700;font-size:34px;color:#efe8ea;white-space:nowrap');
    const pillIcon = h('div', '', pill, 'width:34px;height:37px');
    pillIcon.innerHTML = N.miniPose('upright', 0, {width: 34, height: 37});
    const pillText = h('span', '', pill);
    const dof = makeDOF(root);
    const ui = h('div', 'abs', root, 'left:0;top:0;width:1920px;height:1080px;z-index:86');
    const cap = caption(ui, L.caption.text, 'big', 'left:0;width:1920px;text-align:center;top:84px');
    h('div', 'vig', root);
    const sel = L.select;
    return (lb, B) => {
        const sec = lb * BEAT;
        g.update(sec + 23, {blur: 10, streakP: rem(B, 43, 45.5) < 1 ? rem(B, 43, 45.5) : -1, streakA: 0.5});
        let k = 0; while (k < sel.length && B >= sel[k]) k++;
        const target = i => i * SP + 170;
        const posAt = s => {
            let x = target(0.2);
            let kk = 0; while (kk < sel.length && s >= b(sel[kk] - 43)) kk++;
            for (let j = 0; j < kk; j++) {
                const prev = j === 0 ? target(0.2) : target(j);
                x += (target(j + 1) - prev) * spring(s - b(sel[j] - 43), 1.9, 0.62);
            }
            return x + s * 30;
        };
        const px = posAt(sec);
        const v = (posAt(sec + 1 / 120) - posAt(sec - 1 / 120)) * 60;
        cam(c, {x: 960, y: 560, rx: 7, ry: mix(-24, -18, lb / 6), rz: -1.2, s: mix(1.15, 1.24, drift(lb / 6)), px, py: TY + 170});
        const mbx = Math.min(14, Math.abs(v) * 0.006);
        mbBlur.setAttribute('stdDeviation', `${mbx.toFixed(2)} 0`);
        const drain = rem(k, 2, 5);
        persp.style.filter = `${mbx > 0.3 ? 'url(#mb) ' : ''}saturate(${mix(1, 0.45, drain)})`;
        tiles.forEach((tl, i) => {
            const on = i === k && k > 0;
            const st = on ? sec - b(sel[k - 1] - 43) : 99;
            const u = on ? spring(st, 2.6, 0.38) : 0;
            tl.ring.style.opacity = on ? clamp(u * 1.6) : 0;
            tl.el.style.transform = `scale(${1 + 0.07 * u})`;
            tl.el.style.filter = on ? '' : 'brightness(.62)';
            if (tl.p) tl.p.blink(blinkAt(sec + b(43), [44.25 + i * 0.37]) > 0.5);
            if (tl.p && on) tl.p.el.style.transform = `scale(${1 + wob(st, 2.6, 5) * 0.08}, ${1 - wob(st, 2.6, 5) * 0.08})`;
        });
        pillText.textContent = k > 0 ? L.tiles[k - 1].line : '';
        pill.style.opacity = k > 0 ? 1 : 0;
        const pu = k > 0 ? spring(sec - b(sel[k - 1] - 43), 3, 0.5) : 0;
        pill.style.transform = `translateY(${(1 - pu) * 12}px)`;
        pill.style.left = `${960 - pill.offsetWidth / 2}px`;
        dof.update(960, 560, 760, 380, 0.7);
        cap.update(sec, b(L.caption.at - 43));
    };
};

// ---- 5. final notice: the colour leaves, the count runs out
SH.notice = root => {
    const NT = T.NOTICE;
    const bg = h('div', 'fill', root, 'background:radial-gradient(1200px 900px at 50% 50%, #262626, #121212 60%, #070707)');
    const raysBox = h('div', 'abs', root, 'left:960px;top:560px;width:0;height:0');
    let rays = '';
    for (let i = 0; i < 84; i++) {
        const a = i / 84 * Math.PI * 2, r0 = 400 + (i % 3) * 18, r1 = 660 - (i % 2) * 40;
        rays += `<line x1="${Math.cos(a) * r0}" y1="${Math.sin(a) * r0}" x2="${Math.cos(a) * r1}" y2="${Math.sin(a) * r1}" stroke="#9a9a9a" stroke-opacity="${0.35 + (i % 4) * 0.08}" stroke-width="${i % 2 ? 10 : 6}" stroke-linecap="round"/>`;
    }
    const raysSvg = h('div', 'abs', raysBox, 'left:-700px;top:-700px;width:1400px;height:1400px;filter:blur(3px)', `<svg width="1400" height="1400" viewBox="-700 -700 1400 1400">${rays}</svg>`);
    const g = glass(root);
    g.el.style.opacity = 0.6;
    const persp = h('div', 'persp', root);
    const c = h('div', 'cam', persp, 'width:1920px;height:1080px');
    const CX = 470, CY = 360, CW = 980, CH = 450;
    // He hangs over the card's top-left corner, head outside the card, so his sweat falls past the
    // card and never across the words (in v1 it landed on "FINAL").
    const DX = CX - 120, DY = CY - 112;
    const drapeBack = img(c, A('drape'), 588, 182, `left:${DX}px;top:${DY}px`);
    const card = h('div', 'card', c, `left:${CX}px;top:${CY}px;width:${CW}px;height:${CH}px;box-shadow: inset 0 0 0 3px #ff6f61, inset 0 2px 0 rgba(255,236,214,.12), 0 0 60px rgba(255,111,97,.25), 0 60px 120px rgba(0,0,0,.75)`);
    const gli = h('div', 'gloss', card, '', '<i></i>').querySelector('i');
    h('div', 'kick abs', card, 'left:60px;top:84px;color:#ff8f7e;font-size:24px', NT.kicker);
    h('div', 'title abs', card, 'left:56px;top:128px;font-size:100px;font-weight:700;line-height:1;color:#fff4e6', NT.title);
    h('div', 'body abs', card, 'left:60px;top:254px;width:860px;font-size:36px;line-height:1.4', NT.body);
    const count = h('div', 'title abs', card, 'left:58px;top:330px;font-size:64px;color:#ff6f61;transform-origin:0 50%');
    const drapeFront = img(c, A('drape'), 588, 182, `left:${DX}px;top:${DY}px;clip-path:inset(0 72% 0 0)`);
    const drops = NT.sweat.map(() => h('div', 'abs', c, 'width:40px;height:40px', `<svg width="40" height="40" viewBox="-6 -8 12 14" style="overflow:visible">${N.sweat(0, 0, 1, 0)}</svg>`));
    const edge = h('div', 'fill', root, 'z-index:85;pointer-events:none');
    h('div', 'vig', root);
    return (lb, B) => {
        const sec = lb * BEAT;
        const S = x => b(x - 49);
        g.update(sec + 30, {blur: 4});
        raysSvg.style.transform = `rotate(${sec * 4}deg) scale(${1 + 0.02 * Math.sin(sec * 6)})`;
        let k = 0; while (k + 1 < NT.count.length && B >= NT.count[k + 1].at) k++;
        const cur = NT.count[k];
        count.textContent = `Takeover in 0:0${cur.s}`;
        const cs = sec - S(cur.at);
        count.style.transform = `scale(${1 + 0.16 * (1 - spring(cs, 3.2, 0.45))})`;
        const kick = (k > 0 ? Math.exp(-cs * 9) : 0) * (4 + k * 3);
        const p = drift(lb / 4);
        cam(c, {x: 960 + (hash(k * 3 + 1) - 0.5) * kick, y: 560 + (hash(k * 7 + 2) - 0.5) * kick, rx: mix(6, 2, p), ry: mix(8, -4, p), rz: mix(0.5, -3, p), s: mix(0.98, 1.12, p), px: CX + CW / 2, py: CY + CH / 2 - 30});
        card.style.transform = `scale(${mix(1.06, 1, spring(sec, 2.2, 0.5))})`;
        const intensity = rem(B, 49, 52.8);
        const beatPulse = Math.exp(-((B % 1)) * 5);
        edge.style.boxShadow = `inset 0 0 ${mix(160, 300, intensity)}px ${mix(20, 70, intensity)}px rgba(255,111,97,${mix(0.25, 0.65, intensity) * (0.75 + 0.25 * beatPulse)})`;
        bg.style.filter = `brightness(${1 - 0.15 * intensity})`;
        gli.style.left = `${mix(-400, 1300, rem(sec, 0.2, 1.6))}px`;
        const tr = Math.sin(sec * 38) * 1.2 * intensity;
        drapeBack.style.transform = drapeFront.style.transform = `translate(${tr}px, ${Math.sin(sec * 3) * 2}px)`;
        NT.sweat.forEach((st, i) => {
            const t = sec - S(st);
            const d = drops[i];
            d.style.display = t > 0 && t < 1.2 ? 'block' : 'none';
            d.style.left = `${DX + 64 - 50 - i * 14 - t * 40}px`;
            d.style.top = `${DY + 150 + 260 * t * t}px`;
            d.style.opacity = 1 - rem(t, 0.7, 1.2);
            d.style.transform = `scale(${E.backOut(rem(t, 0, 0.2))}) rotate(-20deg)`;
        });
    };
};

// ---- 6. GET UP.
SH.getup = root => {
    const G = T.GETUP;
    const g = glass(root);
    g.el.style.opacity = 0.5;
    h('div', 'fill', root, 'background:radial-gradient(1400px 900px at 50% 38%, rgba(60,22,48,.55), rgba(22,10,19,.5) 55%, rgba(4,2,3,.6))');
    const persp = h('div', 'persp', root);
    const c = h('div', 'cam', persp, 'width:1920px;height:1080px');
    const TXT = 'font-family:var(--display);font-weight:700;font-size:360px;line-height:1;letter-spacing:-6px;white-space:nowrap;background:linear-gradient(180deg,#fff4cf 0%,#ffd36e 38%,#ffc95c 60%,#ef9a3c 100%);-webkit-background-clip:text;background-clip:text;color:transparent;';
    const glow = h('div', 'abs', c, 'left:260px;top:290px;width:1400px;height:360px;border-radius:50%;background:radial-gradient(closest-side, rgba(255,180,70,.28), transparent);filter:blur(30px)');
    const row = h('div', 'abs', c, 'left:0;top:270px;width:1920px;height:380px');
    const get = h('div', 'abs', row, TXT + 'left:240px;top:0;transform-origin:50% 60%', 'GET');
    const up = h('div', 'abs', row, TXT + 'left:1060px;top:0;transform-origin:50% 60%', 'UP.');
    const refl = h('div', 'abs', c, 'left:0;top:650px;width:1920px;height:380px;transform:scaleY(-1);transform-origin:50% 0;opacity:.1;filter:blur(5px);-webkit-mask-image:linear-gradient(0deg, transparent 70%, #000 100%)');
    const rget = h('div', 'abs', refl, TXT + 'left:240px;top:-380px', 'GET');
    const rup = h('div', 'abs', refl, TXT + 'left:1060px;top:-380px', 'UP.');
    const kick = h('div', 'kick abs', c, 'left:254px;top:222px;font-size:26px;color:#ff8f7e');
    const ui = h('div', 'abs', root, 'left:0;top:0;width:1920px;height:1080px;z-index:86');
    const cap = caption(ui, G.caption.text, 'sub', 'left:0;width:1920px;text-align:center;top:760px;font-size:50px');
    const flash = h('div', 'fill', root, 'background:#fff4df;z-index:88;opacity:0;mix-blend-mode:screen');
    h('div', 'vig', root);
    return (lb, B) => {
        const sec = lb * BEAT;
        g.update(sec + 40, {blur: 2, streakP: rem(B, 54, 56.5) < 1 && B > 54 ? rem(B, 54, 56.5) : -1, streakA: 0.5});
        const slam = (el, rel, at) => {
            const t = sec - b(at - 53);
            const u = E.expoOut(rem(t, 0, 0.22));
            const vis = t >= 0;
            el.style.opacity = vis ? 1 : 0;
            const sq = wob(t - 0.18, 3, 6) * 0.04;
            el.style.transform = `scale(${mix(1.55, 1, u) + sq}, ${mix(1.55, 1, u) - sq})`;
            el.style.filter = u < 0.97 && vis ? `blur(${(1 - u) * 18}px)` : '';
            rel.style.opacity = vis ? 1 : 0;
            return t;
        };
        const tg = slam(get, rget, G.get), tu = slam(up, rup, G.up);
        const hitT = Math.min(tg >= 0 ? tg : 99, tu >= 0 ? tu : 99);
        flash.style.opacity = hitT < 0.2 ? 0.1 * (1 - hitT / 0.2) * (tu >= 0 && tu < 0.25 ? 0.6 : 1) : 0;
        const shake = (tg >= 0 ? Math.exp(-tg * 10) * 14 : 0) + (tu >= 0 ? Math.exp(-tu * 10) * 9 : 0);
        const p = drift(lb / 5);
        cam(c, {x: 960 + (hash(Math.floor(sec * 60)) - 0.5) * shake, y: 540 + (hash(Math.floor(sec * 60) + 9) - 0.5) * shake, rx: mix(4, 1, p), ry: mix(6, -3, p), s: mix(1.0, 1.06, p), px: 960, py: 500});
        glow.style.opacity = tg >= 0 ? 0.7 + 0.3 * Math.exp(-hitT * 3) : 0;
        kick.textContent = G.kicker.slice(0, Math.max(0, Math.floor((sec - b(G.kickerAt - 53)) * 70)));
        cap.update(sec, b(G.caption.at - 53));
    };
};

// ---- 7. you stand, he stands, the timer resets
SH.payoff = root => {
    const PF = T.PAYOFF;
    const m = makeMirror(root);
    const warm = h('div', 'abs', root, 'left:950px;top:60px;width:800px;height:900px;background:radial-gradient(closest-side, rgba(255,175,70,.16), transparent)');
    const caps = captions(m.ui, PF.caption, {y: 70, align: 'center', gap: 0});
    const quip = h('div', 'quip2', m.ui, `left:${m.HX + 230}px;top:330px;width:330px`);
    quip.innerHTML = PF.quip.text.split(' ').map(w => `<span class="w">${w} </span>`).join('');
    const qwords = [...quip.querySelectorAll('.w')];
    const spk = [[1200, 330, 1.5, N.C.hl], [1190, 480, 1.2, N.C.mint], [1470, 290, 0.9, N.C.hl], [560, 230, 1.1, N.C.mint]].map(([x, y, s, col]) =>
        h('div', 'abs', m.c, `left:${x}px;top:${y}px;width:0;height:0`, `<svg width="80" height="80" viewBox="-10 -10 20 20" style="position:absolute;left:-40px;top:-40px;overflow:visible;filter:drop-shadow(0 0 8px ${col})">${N.sparkle(0, 0, s, col)}</svg>`));
    return (lb, B) => {
        const sec = lb * BEAT;
        const S = x => b(x - 58);
        const p = drift(lb / 10);
        m.g.update(sec + 50, {blur: 6});
        cam(m.c, {x: 960 + mix(-10, 10, p), y: 540, rx: mix(-3, 1, glide(rem(sec, 0, 1.4))), ry: mix(4, -3, p), s: mix(1.03, 1.08, p), px: 960, py: 560});
        // both spring up on the same beat
        const r = spring(sec - S(PF.rise), 1.5, 0.36);
        const sq = wob(sec - S(PF.rise) - 0.35, 2.2, 4) * 0.07;
        const svg = N.heroPose('slump', 'stretch', r, 0, {width: 470, height: 573});
        m.hero.innerHTML = svg; m.refl.innerHTML = svg;
        const tf = `scale(${1 - sq}, ${1 + sq}) rotate(${Math.sin(sec * 1.7) * 1}deg)`;
        m.hero.style.transform = tf; m.refl.style.transform = `scaleY(-1) ${tf}`;
        warm.style.opacity = clamp(r);
        const pr = spring(sec - S(PF.rise), 1.3, 0.45);
        const ps = personSVG(personPose('slump', 'stand', pr), 1 - clamp(pr), clamp(pr));
        m.pers.innerHTML = ps; m.pref.innerHTML = ps;
        m.labels(1);
        caps.forEach(cp => cp.update(sec, S(cp.at)));
        const qt = S(PF.quip.at);
        qwords.forEach((w, k) => {
            const u = E.expoOut(rem(sec, qt + k * 0.06, qt + k * 0.06 + 0.55));
            w.style.opacity = u;
            w.style.transform = `translateY(${(1 - u) * 26}px)`;
            w.style.filter = u < 0.98 ? `blur(${(1 - u) * 8}px)` : '';
        });
        spk.forEach((s, i) => {
            const t = sec - S(PF.sparkle) - i * 0.07;
            const u = t > 0 ? E.backOut(rem(t, 0, 0.35), 2.5) : 0;
            s.style.transform = `scale(${u * (0.85 + 0.15 * Math.sin(sec * 9 + i * 2))}) rotate(${t * 60}deg)`;
            s.style.opacity = t > 0 ? 1 : 0;
        });
        // the sitting timer: 48 minutes, then it empties and the next break is 50 minutes away
        const rs = sec - S(PF.reset);
        if (rs < 0) m.count('SITTING  48 MIN   ·   BREAK AT 50', 48 / 50, '#ff8f5e');
        else {
            const u = spring(rs, 2, 0.6);
            m.count('BREAK TAKEN   ·   NEXT ONE IN 50 MIN', mix(48 / 50, 0, u), '#7ef0c4');
            m.counter.style.color = '#7ef0c4';
            m.counter.style.transform = `scale(${1 + 0.08 * (1 - spring(rs, 3, 0.4))})`;
        }
        if (rs < 0) { m.counter.style.color = ''; m.counter.style.transform = ''; }
    };
};

// ---- 8. the features: one per card, big enough to read on a phone
function icon(kind) {
    const st = 'fill="none" stroke="#ffc95c" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"';
    if (kind === 'eye') return `<svg width="300" height="300" viewBox="0 0 300 300"><path class="lid" d="M60 150 Q150 70 240 150 Q150 230 60 150 Z" ${st}/><g class="pupil"><circle cx="150" cy="150" r="34" fill="#ffc95c"/><circle cx="160" cy="140" r="9" fill="#fff4cf"/></g></svg>`;
    if (kind === 'water') return `<svg width="300" height="300" viewBox="0 0 300 300"><defs><clipPath id="gl"><path d="M98 82 L202 82 L188 232 L112 232 Z"/></clipPath></defs><rect class="lvl" x="80" y="232" width="140" height="160" fill="#8fd6ff" opacity=".85" clip-path="url(#gl)"/><path d="M98 82 L202 82 L188 232 L112 232 Z" ${st}/></svg>`;
    if (kind === 'streak') return `<svg width="300" height="300" viewBox="0 0 300 300">${[0, 1, 2, 3, 4, 5, 6].map(i => `<circle class="dot" cx="${66 + i * 28}" cy="226" r="9" fill="#ffc95c"/>`).join('')}</svg>`;
    return `<svg width="300" height="300" viewBox="0 0 300 300"><rect x="122" y="70" width="56" height="100" rx="28" ${st}/><path d="M96 140 Q96 202 150 202 Q204 202 204 140 M150 202 L150 234 M120 234 L180 234" ${st}/></svg>`;
}
SH.features = root => {
    const g = glass(root);
    g.el.style.opacity = 0.35;
    const cards = T.FEATURES.map(k => {
        const el = h('div', 'fcard', root);
        const tile = h('div', 'ftile', el, 'left:300px;top:390px');
        tile.innerHTML = icon(k.icon);
        let num = null, held = null;
        if (k.icon === 'streak') num = h('div', 'abs', tile, 'left:0;width:300px;top:46px;text-align:center;font-family:var(--display);font-weight:700;font-size:140px;line-height:1;color:#ffc95c', '6');
        if (k.icon === 'mic') held = poseImg(tile, 'held', 120, 146, 'left:196px;top:166px', false);
        const title = h('div', 'ftitle', el, 'left:680px;top:432px', k.title);
        const sub = h('div', 'fsub', el, 'left:682px;top:530px', k.sub);
        return {k, el, tile, title, sub, num, held, svg: tile.querySelector('svg')};
    });
    return (lb, B) => {
        const sec = lb * BEAT;
        g.update(sec + 60, {blur: 10});
        let cur = 0;
        cards.forEach((cd, i) => { if (B >= cd.k.at) cur = i; });
        cards.forEach((cd, i) => {
            const on = i === cur;
            cd.el.style.display = on ? 'block' : 'none';
            if (!on) return;
            const t = sec - b(cd.k.at - 68);
            const ta = sec - b(cd.k.act - 68);
            cd.el.style.transform = `translateX(${-t * 8}px)`;
            const u = E.expoOut(rem(t, 0, 0.5));
            cd.tile.style.transform = `scale(${mix(0.9, 1, E.backOut(rem(t, 0, 0.45), 2))})`;
            cd.title.style.opacity = u; cd.title.style.transform = `translateY(${(1 - u) * 24}px)`;
            const us = E.expoOut(rem(t, 0.12, 0.62));
            cd.sub.style.opacity = us; cd.sub.style.transform = `translateY(${(1 - us) * 24}px)`;
            const k = cd.k.icon;
            if (k === 'eye') {
                // the eye blinks, and the pupil looks far away
                const bl = ta >= 0 && ta < 0.2 ? Math.sin(ta / 0.2 * Math.PI) : 0;
                cd.svg.querySelector('.lid').setAttribute('d', `M60 150 Q150 ${mix(70, 150, bl)} 240 150 Q150 ${mix(230, 150, bl)} 60 150 Z`);
                const pu = cd.svg.querySelector('.pupil');
                pu.style.opacity = bl > 0.6 ? 0 : 1;
                const lk = E.sineInOut(rem(ta, 0.25, 0.8));
                pu.setAttribute('transform', `translate(${mix(0, 36, lk)} ${mix(0, -12, lk)})`);
            } else if (k === 'water') {
                const f = spring(ta, 1.4, 0.55);
                cd.svg.querySelector('.lvl').setAttribute('y', mix(232, 120, ta >= 0 ? f : 0));
            } else if (k === 'streak') {
                const on7 = ta >= 0;
                const pop = on7 ? spring(ta, 3, 0.4) : 1;
                cd.num.textContent = on7 ? '7' : '6';
                cd.num.style.transform = `scale(${on7 ? mix(1.4, 1, pop) : 1})`;
                cd.svg.querySelectorAll('.dot').forEach((d, j) => { d.style.opacity = j < 6 || on7 ? 1 : 0.18; });
                const lab = cd.tile.querySelector('.days') || h('div', 'abs days', cd.tile, 'left:0;width:300px;top:180px;text-align:center;font-family:var(--mono);font-size:22px;letter-spacing:.2em;color:#bdb5b8', 'DAYS');
                lab.style.opacity = 1;
            } else if (k === 'mic') {
                const pu = ta >= 0 ? spring(ta, 2.2, 0.4) : 0;
                cd.held.el.style.transform = `translateY(${(1 - pu) * 30}px) scale(${pu})`;
                cd.held.el.style.opacity = clamp(pu * 2);
            }
        });
    };
};

// ---- 9. the end card: who he is, what it is, where it runs
SH.end = root => {
    const EN = T.END;
    const bloom = h('div', 'abs', root, 'left:660px;top:40px;width:600px;height:600px;border-radius:50%;background:radial-gradient(closest-side, rgba(255,180,70,.2), rgba(255,150,60,.05) 60%, transparent)');
    const HW = 230, HH = 280;
    const gy = (133 + 24) / 156 * HH;
    const hx0 = 960 - (52 + 14) / 128 * HW + 14;
    const GROUND = 440;
    const hero = h('div', 'hero', root, `left:${hx0}px;top:${GROUND - gy}px;width:${HW}px;height:${HH}px;transform-origin:50% ${gy}px;filter:drop-shadow(0 0 24px rgba(255,170,70,.3))`);
    const name = h('div', 'abs', root, 'left:0;width:1920px;top:470px;text-align:center;font-family:var(--display);font-weight:700;font-size:150px;line-height:1;letter-spacing:-3px', '<span style="background:linear-gradient(180deg,#fff4cf 0%,#ffd36e 38%,#ffc95c 60%,#ef9a3c 100%);-webkit-background-clip:text;background-clip:text;color:transparent">Noodle</span>');
    const line = caption(root, EN.line.text, 'sub', 'left:0;width:1920px;text-align:center;top:668px;font-size:50px');
    const meta = h('div', 'label', root, 'top:786px;font-size:28px;letter-spacing:.2em;color:#bdb5b8', EN.meta.text);
    const fade = h('div', 'fade', root);
    return (lb, B) => {
        const sec = lb * BEAT;
        const S = x => b(x - 82);
        const t = sec - S(EN.pop);
        const u = spring(t, 1.9, 0.33);
        const sq = wob(t - 0.05, 2.6, 4.5) * 0.12;
        hero.innerHTML = N.heroPose('upright', 'upright', 0, blinkAt(sec + b(82), EN.blinks), {width: HW, height: HH});
        const s = Math.max(0, u);
        hero.style.transform = `scale(${s * (1 + sq)}, ${s * (1 - sq)}) rotate(${Math.sin(sec * 1.4) * 0.8}deg)`;
        hero.style.opacity = t > 0 ? 1 : 0;
        bloom.style.opacity = t > 0 ? clamp(u) * (0.8 + 0.4 * Math.exp(-t * 2.5)) : 0;
        const nt = sec - S(EN.name);
        const nu = E.expoOut(rem(nt, 0, 0.7));
        name.style.opacity = nt > 0 ? clamp(nt / 0.1) : 0;
        name.style.transform = `translateY(${(1 - nu) * 40}px)`;
        name.style.filter = nt > 0 && nu < 0.97 ? `blur(${(1 - nu) * 12}px)` : '';
        line.update(sec, S(EN.line.at));
        const mt = sec - S(EN.meta.at);
        meta.style.opacity = E.quintOut(rem(mt, 0, 0.6));
        meta.style.left = `${960 - meta.offsetWidth / 2}px`;
        meta.style.transform = `translateY(${(1 - E.expoOut(rem(mt, 0, 0.8))) * 14}px)`;
        fade.style.opacity = E.sineInOut(rem(B, EN.fadeFrom, EN.fadeTo - 0.2));
    };
};

// ---------------------------------------------------------------- driver
const built = {};
for (const s of T.SHOTS) {
    const el = h('div', 'shot', stage);
    el.dataset.id = s.id;
    built[s.id] = {el, update: SH[s.id](el), shot: s};
}

window.renderFrame = frame => {
    const sec = frame / FPS;
    const beat = sec / BEAT;
    const shot = T.shotAt(beat);
    for (const id in built) built[id].el.classList.toggle('on', id === shot.id);
    mbBlur.setAttribute('stdDeviation', '0 0');
    built[shot.id].update(beat - shot.from, beat, sec);
    return shot.id;
};

window.__meta = {FPS: T.FPS, FRAMES: T.FRAMES, DURATION: T.DURATION, shots: T.SHOTS, cues: T.cues()};
window.__ready = (async () => {
    await document.fonts.load('600 40px Fredoka');
    await document.fonts.load('700 40px Fredoka');
    await document.fonts.load('700 40px Nunito');
    await document.fonts.load('500 20px JBMono');
    await document.fonts.ready;
    await Promise.all(imgs.map(i => i.decode().catch(() => { throw new Error('image failed: ' + i.src); })));
    return true;
})();
