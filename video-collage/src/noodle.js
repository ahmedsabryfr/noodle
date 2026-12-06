// Noodle, drawn in code. A port of tools/noodle.py (same colours, same face, same body build),
// plus pose interpolation: every pose is normalised to one start point and three cubic segments,
// so two poses can be blended, and blended past the target for overshoot.

export const C = {
    out: '#4a1a14', body: '#ffc95c', shade: '#ef9a3c', hl: '#fff4cf', eye: '#2b1010', blush: '#ff8f7e',
    mouth: '#8a2a22', sweat: '#8fd6ff', mint: '#7ef0c4', tomato: '#ff6f61',
};

let uid = 0;
const f = n => (Math.round(n * 100) / 100).toString();

export function face({eyes = 'open', mouth = 'smile', look = [0, 0], brows = null, blush = true, blink = 0, mini = false} = {}) {
    const [lx, ly] = look;
    const o = [];
    if (mini) {
        // the top bar version: two eyes, nothing else (see mini_face in tools/make_assets.py)
        for (const sx of [-1, 1]) {
            const x = sx * 5.4 + lx;
            const r = 3.3;
            const ry = r * Math.max(0.08, 1 - blink);
            o.push(`<ellipse cx="${f(x)}" cy="${f(-0.6 + ly)}" rx="${f(r * 0.82)}" ry="${f(ry)}" fill="${C.eye}"/>`);
        }
        return o.join('');
    }
    o.push(`<ellipse cx="-5.5" cy="-8.2" rx="3.6" ry="1.9" transform="rotate(-28 -5.5 -8.2)" fill="${C.hl}" opacity=".95"/>`);
    if (blush)
        o.push(`<ellipse cx="-9" cy="3.4" rx="2.6" ry="1.5" fill="${C.blush}" opacity=".8"/><ellipse cx="9" cy="3.4" rx="2.6" ry="1.5" fill="${C.blush}" opacity=".8"/>`);
    const e = [];
    for (const sx of [-1, 1]) {
        const x = sx * 5.2 + lx;
        const y = -1.2 + ly;
        if (['open', 'wide', 'droopy', 'sleepy', 'worried'].includes(eyes)) {
            const [rx, ry0] = eyes !== 'wide' ? [2.5, 3.3] : [2.9, 3.8];
            const ry = ry0 * Math.max(0.1, 1 - blink);
            e.push(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="${rx}" ry="${f(ry)}" fill="${C.eye}"/>`);
            if (blink < 0.5) {
                e.push(`<circle cx="${f(x + 0.9)}" cy="${f(y - 1.3 * (1 - blink))}" r="${eyes === 'wide' ? 1.05 : 0.9}" fill="#fff"/>`);
                if (eyes === 'wide') e.push(`<circle cx="${f(x - 0.9)}" cy="${f(y + 1.4)}" r=".45" fill="#fff"/>`);
            }
            if (eyes === 'droopy' || eyes === 'sleepy') {
                const cut = eyes === 'droopy' ? 0.2 : 1.4;
                e.push(`<path d="M${f(x - 3.4)} ${f(y + cut)} C${f(x - 3.4)} ${f(y - 5)} ${f(x + 3.4)} ${f(y - 5)} ${f(x + 3.4)} ${f(y + cut)} Z" fill="${C.body}"/>`);
                e.push(`<path d="M${f(x - 3.1)} ${f(y + cut)} L${f(x + 3.1)} ${f(y + cut)}" stroke="${C.out}" stroke-width="1.1" stroke-linecap="round"/>`);
            }
        } else if (eyes === 'happy') {
            e.push(`<path d="M${f(x - 2.6)} ${f(y + 1)} Q${f(x)} ${f(y - 3)} ${f(x + 2.6)} ${f(y + 1)}" fill="none" stroke="${C.eye}" stroke-width="1.7" stroke-linecap="round"/>`);
        } else if (eyes === 'shut') {
            e.push(`<path d="M${f(x - 2.6)} ${f(y - 0.2)} Q${f(x)} ${f(y + 2.2)} ${f(x + 2.6)} ${f(y - 0.2)}" fill="none" stroke="${C.eye}" stroke-width="1.6" stroke-linecap="round"/>`);
        }
    }
    o.push(`<g>${e.join('')}</g>`);
    if (brows === 'worried')
        o.push(`<path d="M-8.2 -6.6 L-3.2 -8.4 M8.2 -6.6 L3.2 -8.4" stroke="${C.eye}" stroke-width="1.4" stroke-linecap="round"/>`);
    else if (brows === 'up')
        o.push(`<path d="M-7.6 -7.6 Q-5.2 -9.4 -2.8 -7.8 M7.6 -7.6 Q5.2 -9.4 2.8 -7.8" fill="none" stroke="${C.eye}" stroke-width="1.3" stroke-linecap="round"/>`);
    const m = {
        smile: `<path d="M-2.6 3.8 Q0 6.6 2.6 3.8" fill="none" stroke="${C.eye}" stroke-width="1.5" stroke-linecap="round"/>`,
        big: `<path d="M-3.4 3.4 Q0 3.9 3.4 3.4 Q3 8.6 0 8.6 Q-3 8.6 -3.4 3.4 Z" fill="${C.mouth}" stroke="${C.eye}" stroke-width="1.2" stroke-linejoin="round"/><path d="M-1.6 7.4 Q0 6.2 1.6 7.4 Q0 8.4 -1.6 7.4Z" fill="#ff8f7e"/>`,
        flat: `<path d="M-2 4.8 L2 4.8" stroke="${C.eye}" stroke-width="1.5" stroke-linecap="round"/>`,
        o: `<ellipse cx="0" cy="5" rx="1.5" ry="1.9" fill="${C.mouth}" stroke="${C.eye}" stroke-width="1"/>`,
        'small-o': `<ellipse cx="0" cy="4.8" rx=".9" ry="1.1" fill="${C.eye}"/>`,
        wobbly: `<path d="M-3.6 5.2 q.9 -1.3 1.8 0 t1.8 0 t1.8 0 t1.8 0" fill="none" stroke="${C.eye}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`,
        frown: `<path d="M-2.4 6 Q0 3.6 2.4 6" fill="none" stroke="${C.eye}" stroke-width="1.5" stroke-linecap="round"/>`,
        none: '',
    }[mouth];
    o.push(m);
    return o.join('');
}

export function sweat(x, y, s = 1, rot = 0) {
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${f(s)})"><path d="M0 -5 C2.5 -1.5 3.4 .6 3.4 2 A3.4 3.4 0 0 1 -3.4 2 C-3.4 .6 -2.5 -1.5 0 -5Z" fill="${C.sweat}" stroke="#2a5a7a" stroke-width=".9"/><ellipse cx="-1.1" cy="1.6" rx=".8" ry="1.2" fill="#fff" opacity=".8"/></g>`;
}

export function sparkle(x, y, s = 1, color = C.hl) {
    return `<path transform="translate(${f(x)} ${f(y)}) scale(${f(s)})" d="M0 -6 Q.8 -.8 6 0 Q.8 .8 0 6 Q-.8 .8 -6 0 Q-.8 -.8 0 -6Z" fill="${color}"/>`;
}

export function headphones(R = 14) {
    const r = R + 2.2;
    return `<path d="M${-r} 1 C${-r} ${-r * 1.45} ${r} ${-r * 1.45} ${r} 1" fill="none" stroke="${C.out}" stroke-width="5.2" stroke-linecap="round"/>` +
        `<path d="M${-r} 1 C${-r} ${-r * 1.45} ${r} ${-r * 1.45} ${r} 1" fill="none" stroke="#5c4152" stroke-width="2.6" stroke-linecap="round"/>` +
        `<rect x="${-r - 4.2}" y="-4.5" width="7.4" height="11" rx="3.4" fill="${C.mint}" stroke="${C.out}" stroke-width="1.6"/>` +
        `<rect x="${r - 3.2}" y="-4.5" width="7.4" height="11" rx="3.4" fill="${C.mint}" stroke="${C.out}" stroke-width="1.6"/>`;
}

// ---------------------------------------------------------------- poses (same numbers as tools/noodle.py)
export const POSES = {
    upright: {d: 'M50 24 C50 50 49 80 50 104 C51 116 58 121 72 120', angle: 0, eyes: 'open', mouth: 'big'},
    lean: {d: 'M56 32 C47 44 45 72 47 98 C48 112 55 121 72 120', angle: 8, eyes: 'open', mouth: 'smile'},
    slump: {d: 'M66 50 C48 38 34 56 38 80 C40 98 44 112 52 118 C58 121 64 121 74 120', angle: 22, eyes: 'droopy', mouth: 'flat'},
    question: {d: 'M66 74 C76 56 72 30 50 28 C30 27 26 48 36 66 C44 80 46 96 46 106 C47 116 56 121 72 120', angle: -6, eyes: 'wide', mouth: 'o', brows: 'up'},
    stretch: {d: 'M50 4 C46 30 55 58 49 86 C46 102 50 116 60 119 C64 120 68 120 74 120', angle: 0, eyes: 'happy', mouth: 'big'},
    held: {d: 'M48 40 C50 62 48 86 49 104 C50 116 58 121 72 120', angle: -4, eyes: 'sleepy', mouth: 'small-o'},
};

export const MINI = {
    upright: {d: 'M20 13 C20 22 20 30 20 36 C20 42 25 44 33 43', angle: 0, eyes: 'open'},
    lean: {d: 'M24 16 C19 21 19 30 19 36 C19 42 25 44 33 43', angle: 8, eyes: 'open'},
    slump: {d: 'M28 22 C18 15 12 26 14 34 C15 41 22 44 33 43', angle: 22, eyes: 'droopy'},
};

function parse(d) {
    const n = d.match(/-?[\d.]+/g).map(Number);
    const start = [n[0], n[1]];
    const segs = [];
    for (let i = 2; i + 5 < n.length + 0; i += 6) segs.push(n.slice(i, i + 6));
    return {start, segs};
}

function split(p0, s, t) {
    const [x1, y1, x2, y2, x3, y3] = s;
    const L = (a, c) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
    const A = p0, B = [x1, y1], Cc = [x2, y2], D = [x3, y3];
    const AB = L(A, B), BC = L(B, Cc), CD = L(Cc, D), ABC = L(AB, BC), BCD = L(BC, CD), M = L(ABC, BCD);
    return [[...AB, ...ABC, ...M], [...BCD, ...CD, ...D]];
}

// start point + 3 cubic segments, as one flat array of 20 numbers
export function norm(d, n = 3) {
    const {start, segs} = parse(d);
    while (segs.length < n) {
        const p0 = start;
        const [a, c] = split(p0, segs[0], 0.5);
        segs.splice(0, 1, a, c);
    }
    return [...start, ...segs.flat()];
}

export function pathOf(arr) {
    let s = `M${f(arr[0])} ${f(arr[1])}`;
    for (let i = 2; i < arr.length; i += 6)
        s += ` C${f(arr[i])} ${f(arr[i + 1])} ${f(arr[i + 2])} ${f(arr[i + 3])} ${f(arr[i + 4])} ${f(arr[i + 5])}`;
    return s;
}

export function blend(a, b, t) {
    const A = POSES[a], B = POSES[b];
    const na = norm(A.d), nb = norm(B.d);
    const pts = na.map((v, i) => v + (nb[i] - v) * t);
    const pick = t < 0.5 ? A : B;
    return {pts, angle: A.angle + (B.angle - A.angle) * t, eyes: pick.eyes, mouth: pick.mouth, brows: pick.brows};
}

// The body. Same layer build as tools/noodle.py: dark outline, shade, offset body colour, shine stroke.
export function body({pts, angle = 0, R = 14, W = 20, faceOpts = {}, shine = true, vb = '-14 -24 128 156', width, height, over = '', headOver = '', mini = false, scale = null}) {
    const id = 'nb' + (++uid);
    const d = pathOf(pts);
    const [hx, hy] = [pts[0], pts[1]];
    const ow = Math.max(2.6, W * 0.17);
    const k = W * 0.2;
    const s = scale ?? R / 14;
    const size = (width ? ` width="${width}"` : '') + (height ? ` height="${height}"` : '');
    return `<svg viewBox="${vb}"${size} style="overflow:visible" xmlns="http://www.w3.org/2000/svg">` +
        `<path d="${d}" fill="none" stroke="${C.out}" stroke-width="${f(W + ow * 2)}" stroke-linecap="round" stroke-linejoin="round"/>` +
        `<circle cx="${f(hx)}" cy="${f(hy)}" r="${f(R + ow)}" fill="${C.out}"/>` +
        `<mask id="${id}" maskUnits="userSpaceOnUse" x="-2000" y="-2000" width="6000" height="6000"><path d="${d}" fill="none" stroke="#fff" stroke-width="${W}" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${f(hx)}" cy="${f(hy)}" r="${R}" fill="#fff"/></mask>` +
        `<g mask="url(#${id})"><path d="${d}" fill="none" stroke="${C.shade}" stroke-width="${W}" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${f(hx)}" cy="${f(hy)}" r="${R}" fill="${C.shade}"/>` +
        `<g transform="translate(${f(-k)} ${f(-k * 0.8)})"><path d="${d}" fill="none" stroke="${C.body}" stroke-width="${W}" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${f(hx)}" cy="${f(hy)}" r="${R}" fill="${C.body}"/></g>` +
        (shine ? `<path d="${d}" transform="translate(${f(-W * 0.26)} ${f(-W * 0.22)})" pathLength="100" stroke-dasharray="0 9 46 200" fill="none" stroke="${C.hl}" stroke-width="${f(W * 0.2)}" stroke-linecap="round" opacity=".85"/>` : '') +
        `</g>` +
        `<g transform="translate(${f(hx)} ${f(hy)}) rotate(${f(angle)}) scale(${f(s)})">${face({...faceOpts, mini})}${headOver}</g>` +
        over + `</svg>`;
}

export function heroPose(a, b, t, blinkAmt = 0, extra = {}) {
    const p = blend(a, b, t);
    return body({pts: p.pts, angle: p.angle, faceOpts: {eyes: p.eyes, mouth: p.mouth, brows: p.brows, blink: blinkAmt}, ...extra});
}

export function miniPose(name, blinkAmt = 0, extra = {}) {
    const p = MINI[name];
    return body({pts: norm(p.d), angle: p.angle, R: 10.5, W: 10, shine: false, vb: '4 -8 36 56', mini: true, faceOpts: {eyes: p.eyes, blink: blinkAmt}, ...extra});
}
