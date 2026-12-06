// Helpers both versions of the video share: easing, springs, a tiny DOM builder, the 3D camera,
// the black glass background and the depth of field.
import {b} from './grid.js';

// ---------------------------------------------------------------- easing
export const clamp = (v, a = 0, z = 1) => Math.min(z, Math.max(a, v));
export const mix = (a, z, t) => a + (z - a) * t;
export const rem = (v, a, z) => clamp((v - a) / (z - a));
export const E = {
    quintOut: t => 1 - Math.pow(1 - clamp(t), 5),
    expoOut: t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp(t))),
    sineInOut: t => -(Math.cos(Math.PI * clamp(t)) - 1) / 2,
    cubicIn: t => clamp(t) ** 3,
    backOut: (t, s = 1.6) => { t = clamp(t) - 1; return 1 + (s + 1) * t * t * t + s * t * t; },
};
// cubic-bezier(x1, y1, x2, y2), solved for x like CSS does
export function bez(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const X = t => ((ax * t + bx) * t + cx) * t, Y = t => ((ay * t + by) * t + cy) * t, dX = t => (3 * ax * t + 2 * bx) * t + cx;
    return x => {
        x = clamp(x);
        let t = x;
        for (let i = 0; i < 8; i++) { const d = X(t) - x; const s = dX(t); if (Math.abs(d) < 1e-6 || Math.abs(s) < 1e-6) break; t -= d / s; }
        t = clamp(t);
        return Y(t);
    };
}
export const glide = bez(0.62, 0, 0.12, 1); // camera moves: slow start, decisive middle, long settle
export const launch = bez(0.3, 0.35, 0.1, 1); // already moving at the cut, long settle
export const drift = bez(0.45, 0.05, 0.55, 0.95);
// damped spring, step response. t in seconds, f in Hz, z damping ratio (below 1 overshoots)
export function spring(t, f = 2, z = 0.35) {
    if (t <= 0) return 0;
    const w = 2 * Math.PI * f, wd = w * Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + (z * w / wd) * Math.sin(wd * t));
}
// decaying wobble, for squash and stretch after an impact
export const wob = (t, f = 2.4, k = 4.5) => (t <= 0 ? 0 : Math.sin(2 * Math.PI * f * t) * Math.exp(-k * t));
// eyelid closing and opening, t seconds since the blink started
export const blinkAt = (sec, list) => {
    let v = 0;
    for (const bt of list) {
        const u = (sec - b(bt)) / 0.17;
        if (u >= 0 && u <= 1) v = Math.max(v, u < 0.35 ? E.sineInOut(u / 0.35) : 1 - E.sineInOut((u - 0.35) / 0.65));
    }
    return v;
};
export const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ---------------------------------------------------------------- dom
export function h(tag, cls, parent, style = '', html = '') {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (style) e.style.cssText = style;
    if (html) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
}
export const A = name => `/core/assets/${name}.svg`;
export const imgs = [];
export function img(parent, src, w, hgt, style = '') {
    const i = h('img', '', parent, `position:absolute;width:${w}px;height:${hgt}px;${style}`);
    i.src = src;
    imgs.push(i);
    return i;
}
// a pose from core/assets with its blink twin stacked on top
export function poseImg(parent, name, w, hgt, style = '', blink = true) {
    const box = h('div', 'abs', parent, `width:${w}px;height:${hgt}px;${style}`);
    const a = img(box, A(name), w, hgt, 'left:0;top:0');
    const z = blink ? img(box, A(name + '-blink'), w, hgt, 'left:0;top:0;opacity:0') : null;
    return {el: box, blink(on) { if (z) { a.style.opacity = on ? 0 : 1; z.style.opacity = on ? 1 : 0; } }};
}
export function cam(el, {x = 960, y = 540, rx = 0, ry = 0, rz = 0, s = 1, px = 960, py = 540}) {
    el.style.transform = `translate(${x}px,${y}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${s}) translate(${-px}px,${-py}px)`;
}

// ---------------------------------------------------------------- black glass
let gid = 0;
export const EDGES = [
    {d: 'M-300 1180 C300 980 900 560 2400 300', sh: ' L2400 1500 L-300 1500 Z', vx: -9, vy: 2.5, vr: 0.35, rim: 0.55, glow: 0.07},
    {d: 'M700 -200 C1100 200 1500 470 2400 640', sh: ' L2400 -200 Z', vx: -6, vy: 4, vr: -0.25, rim: 0.32, glow: 0.05},
    {d: 'M-300 420 C200 300 500 140 900 -200', sh: ' L-300 -200 Z', vx: 5, vy: -2, vr: 0.2, rim: 0.22, glow: 0.04},
];
// soft: v2. The 3 px rim read as a thin wire, so it becomes a wider, blurrier edge light.
export function makeGlass(parent, edges = EDGES, extra = '', {soft = false} = {}) {
    const id = ++gid;
    const rims = e => soft
        ? `<path d="${e.d}" fill="none" stroke="#fff" stroke-opacity="${e.rim * 0.26}" stroke-width="40" filter="url(#gm${id})"/>
          <path d="${e.d}" fill="none" stroke="#fff" stroke-opacity="${e.rim * 0.3}" stroke-width="9" filter="url(#gq${id})"/>`
        : `<path d="${e.d}" fill="none" stroke="#fff" stroke-opacity="${e.rim * 0.35}" stroke-width="16" filter="url(#gm${id})"/>
          <path d="${e.d}" fill="none" stroke="#fff" stroke-opacity="${e.rim * 0.8}" stroke-width="3" filter="url(#gr${id})"/>`;
    const g = h('div', 'glass', parent);
    g.innerHTML = `<svg width="2040" height="1200" viewBox="0 0 2040 1200"><defs>
        <filter id="gs${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="46"/></filter>
        <filter id="gm${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="10"/></filter>
        <filter id="gr${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.3"/></filter>
        <filter id="gq${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter></defs>
        ${edges.map(e => `<g class="fold">
          <path d="${e.d}${e.sh}" fill="#000" opacity=".7" filter="url(#gs${id})"/>
          <path d="${e.d}" transform="translate(0 -110)" fill="none" stroke="#fff" stroke-opacity="${e.glow * 0.8}" stroke-width="240" filter="url(#gs${id})"/>
          <path d="${e.d}" fill="none" stroke="#fff" stroke-opacity="${e.glow}" stroke-width="110" filter="url(#gs${id})"/>
          ${rims(e)}</g>`).join('')}
        ${extra}</svg><div class="streak"></div>`;
    const folds = [...g.querySelectorAll('.fold')];
    const streak = g.querySelector('.streak');
    return {
        el: g,
        update(sec, {streakP = -1, blur = 0, streakA = 1, drift: dr = 1, sx = 1} = {}) {
            folds.forEach((f, i) => {
                const e = edges[i];
                f.setAttribute('transform', `translate(${e.vx * sec * dr} ${e.vy * sec * dr}) rotate(${e.vr * sec * dr} 1020 600)`);
            });
            if (streakP < 0 || streakP > 1) streak.style.opacity = 0;
            else {
                streak.style.opacity = streakA * Math.sin(Math.PI * streakP);
                streak.style.transform = `translate(${mix(-1900, 1900, streakP) * sx}px, ${mix(-240, 220, streakP)}px) rotate(-24deg)`;
            }
            g.style.filter = blur > 0.05 ? `blur(${blur}px)` : '';
        },
    };
}

// progressive blur around a focus ellipse, the shallow depth of field
export function makeDOF(parent) {
    const a = h('div', 'dof', parent), c = h('div', 'dof', parent);
    return {
        update(x, y, rx, ry, amt = 1) {
            const m1 = `radial-gradient(ellipse ${rx}px ${ry}px at ${x}px ${y}px, transparent 45%, #000 100%)`;
            const m2 = `radial-gradient(ellipse ${rx * 1.7}px ${ry * 1.7}px at ${x}px ${y}px, transparent 50%, #000 100%)`;
            a.style.backdropFilter = `blur(${4 * amt}px)`;
            a.style.webkitMaskImage = a.style.maskImage = m1;
            c.style.backdropFilter = `blur(${13 * amt}px)`;
            c.style.webkitMaskImage = c.style.maskImage = m2;
            a.style.display = c.style.display = amt > 0.02 ? 'block' : 'none';
        },
    };
}

export const SYS_ICONS = [
    '<svg viewBox="0 0 16 16"><path d="M8 13.2 1.2 5.6C3 4 5.4 3 8 3s5 1 6.8 2.6Z" fill="#f2ecee"/></svg>',
    '<svg viewBox="0 0 16 16"><path d="M2 6h2.6L8 3v10L4.6 10H2Z" fill="#f2ecee"/><path d="M10.4 5.4a3.6 3.6 0 0 1 0 5.2M12.3 3.6a6.2 6.2 0 0 1 0 8.8" fill="none" stroke="#f2ecee" stroke-width="1.4" stroke-linecap="round"/></svg>',
    '<svg viewBox="0 0 16 16"><rect x="1.5" y="4.5" width="11.5" height="7" rx="1.8" fill="none" stroke="#f2ecee" stroke-width="1.3"/><rect x="3" y="6" width="6.6" height="4" rx=".8" fill="#f2ecee"/><rect x="13.6" y="6.6" width="1.4" height="2.8" rx=".6" fill="#f2ecee"/></svg>',
    '<svg viewBox="0 0 16 16"><path d="M8 2v5.2" stroke="#f2ecee" stroke-width="1.6" stroke-linecap="round"/><path d="M4.6 4.2a5 5 0 1 0 6.8 0" fill="none" stroke="#f2ecee" stroke-width="1.6" stroke-linecap="round"/></svg>',
];
