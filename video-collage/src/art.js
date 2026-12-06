// Desk life, drawn flat like paper cut-outs. The paper edge and the hard shadow come from the
// #paper filter in index.html, so the shapes here stay simple and flat.

const f = n => (Math.round(n * 10) / 10).toString();
const lerp = (a, b, t) => a + (b - a) * t;

export const K = {
    ink: '#3b1611', out: '#4a1a14', pasta: '#ffc95c', deep: '#ef9a3c', hi: '#fff4cf', tomato: '#ff6f61', tomD: '#d94636',
    mint: '#7ef0c4', mintD: '#2fb98a', sky: '#8fd6ff', skyD: '#4fa9dd', plum: '#c792ea', night: '#231320', card: '#3a1f33',
    skin: '#f2a77e', skinD: '#d9845c', hair: '#3b1f1a', pants: '#3b2034', paper: '#fffaf0', wood: '#e7b77c', woodD: '#c98f52',
};

// ---------------------------------------------------------------- the person, side view, facing right
// One viewBox for every pose so sitting and standing share a scale: 0 -140 720 900.
export const PERSON_VB = '0 -140 720 900';

// spine keys: upright, lean, slump. s runs 0 -> 1 (and past it, for overshoot).
const SPINE = [
    {hip: [212, 440], c1: [204, 350], c2: [210, 262], neck: [218, 178], head: [14, -70]},
    {hip: [226, 442], c1: [214, 352], c2: [246, 262], neck: [290, 204], head: [40, -60]},
    {hip: [250, 446], c1: [160, 380], c2: [222, 214], neck: [338, 262], head: [70, -18]},
];
function key(s) {
    const t = s * 2;
    const i = Math.max(0, Math.min(1, Math.floor(t)));
    const u = t - i; // may run past 1 or below 0 for overshoot
    const A = SPINE[i], B = SPINE[i + 1];
    const o = {};
    for (const k of Object.keys(A)) o[k] = [lerp(A[k][0], B[k][0], u), lerp(A[k][1], B[k][1], u)];
    return o;
}
function bez(p0, p1, p2, p3, t) {
    const m = 1 - t;
    return [m * m * m * p0[0] + 3 * m * m * t * p1[0] + 3 * m * t * t * p2[0] + t * t * t * p3[0],
        m * m * m * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1] + t * t * t * p3[1]];
}
// two-bone reach: elbow bends down/back
function ik(a, c, l1, l2, bendSign = 1) {
    const dx = c[0] - a[0], dy = c[1] - a[1];
    let d = Math.hypot(dx, dy);
    d = Math.min(d, l1 + l2 - 1);
    const ang = Math.atan2(dy, dx);
    const cosA = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
    const A = Math.acos(Math.max(-1, Math.min(1, cosA)));
    return [a[0] + l1 * Math.cos(ang + A * bendSign), a[1] + l1 * Math.sin(ang + A * bendSign)];
}
const seg = (p, q, w, col) => `<path d="M${f(p[0])} ${f(p[1])} L${f(q[0])} ${f(q[1])}" stroke="${col}" stroke-width="${w}" stroke-linecap="round" fill="none"/>`;

export function chair({x = 0} = {}) {
    return `<g transform="translate(${x} 0)">` +
        `<rect x="198" y="489" width="24" height="170" rx="6" fill="${K.out}"/>` +
        `<path d="M92 664 L330 664" stroke="${K.out}" stroke-width="20" stroke-linecap="round"/>` +
        `<circle cx="100" cy="694" r="20" fill="${K.out}"/><circle cx="322" cy="694" r="20" fill="${K.out}"/>` +
        `<rect x="96" y="452" width="250" height="40" rx="20" fill="${K.tomato}"/>` +
        `<rect x="64" y="200" width="46" height="300" rx="23" fill="${K.tomD}" transform="rotate(-5 87 480)"/>` +
        `</g>`;
}

export function desk() {
    return `<rect x="640" y="412" width="26" height="320" fill="${K.woodD}"/>` +
        `<rect x="468" y="392" width="300" height="28" rx="8" fill="${K.wood}"/>` +
        // monitor, three-quarter from behind the desk, screen turned toward the person
        `<rect x="586" y="300" width="18" height="96" fill="${K.out}"/><rect x="552" y="382" width="92" height="14" rx="7" fill="${K.out}"/>` +
        `<path d="M548 120 L640 104 L640 318 L548 302 Z" fill="${K.night}"/><path d="M556 132 L632 119 L632 304 L556 292 Z" fill="#4b2a44"/>` +
        `<path d="M556 132 L632 119 L632 134 L556 146 Z" fill="#0d090c"/><circle cx="622" cy="125" r="4" fill="${K.pasta}"/>` +
        // keyboard
        `<rect x="478" y="380" width="96" height="14" rx="5" fill="${K.out}"/>`;
}

export function hairAndFace(hx, hy, rot, mood = 0, headset = false) {
    // mood 0 fresh, 1 tired
    const eyeOpen = mood < 0.6;
    const eye = eyeOpen
        ? `<ellipse cx="34" cy="-6" rx="6" ry="8" fill="${K.ink}"/><circle cx="36" cy="-9" r="2.2" fill="#fff"/>`
        : `<path d="M26 -4 Q34 0 42 -4" stroke="${K.ink}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
    const mouth = mood < 0.6
        ? `<path d="M38 26 Q48 32 56 24" stroke="${K.ink}" stroke-width="5" fill="none" stroke-linecap="round"/>`
        : `<path d="M40 30 Q48 25 56 30" stroke="${K.ink}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
    const hs = headset
        ? `<path d="M-52 -6 C-56 -78 44 -92 52 -30" fill="none" stroke="${K.night}" stroke-width="14" stroke-linecap="round"/>` +
          `<rect x="-26" y="-22" width="30" height="46" rx="14" fill="${K.mint}" stroke="${K.night}" stroke-width="6"/>` +
          `<path d="M-8 20 C0 44 30 48 52 40" fill="none" stroke="${K.night}" stroke-width="7" stroke-linecap="round"/><circle cx="54" cy="40" r="8" fill="${K.tomato}"/>`
        : '';
    return `<g transform="translate(${f(hx)} ${f(hy)}) rotate(${f(rot)})">` +
        `<circle r="66" fill="${K.skin}"/>` +
        `<path d="M66 8 Q78 14 66 22 Z" fill="${K.skin}"/>` + // nose
        `<path d="M-64 14 C-78 -40 -40 -78 8 -72 C40 -68 60 -52 62 -34 C30 -46 0 -30 -14 -4 C-24 14 -40 26 -64 14 Z" fill="${K.hair}"/>` +
        `<ellipse cx="-8" cy="6" rx="12" ry="16" fill="${K.skinD}"/>` + // ear
        `<ellipse cx="44" cy="12" rx="9" ry="6" fill="#ff8f7e" opacity=".7"/>` +
        eye + mouth + hs + `</g>`;
}

// s: 0 upright, 0.5 lean, 1 slump
export function sitting({s = 0, headset = false, withChair = true, withDesk = true, spineGlow = true} = {}) {
    const k = key(s);
    const hip = k.hip, neck = k.neck;
    const head = [neck[0] + k.head[0], neck[1] + k.head[1]];
    const sp = `M${f(hip[0])} ${f(hip[1])} C${f(k.c1[0])} ${f(k.c1[1])} ${f(k.c2[0])} ${f(k.c2[1])} ${f(neck[0])} ${f(neck[1])}`;
    const sh = bez(hip, k.c1, k.c2, neck, 0.8);
    const knee = [430, 448], ankle = [436, 690];
    const hand = [508, 376];
    const elbow = ik(sh, hand, 150, 140, 1);
    const tilt = s * 28;
    const back = `translate(-30 4)`; // the spine sits toward the back of the torso
    return `<svg viewBox="${PERSON_VB}" xmlns="http://www.w3.org/2000/svg" style="overflow:visible">` +
        (withChair ? chair() : '') + (withDesk ? desk() : '') +
        // far leg, darker
        seg([hip[0] + 6, hip[1]], [knee[0] - 10, knee[1] - 4], 70, '#2a1626') + seg([knee[0] - 10, knee[1] - 4], [ankle[0] - 18, ankle[1]], 58, '#2a1626') +
        `<ellipse cx="${ankle[0] + 10}" cy="${ankle[1] + 22}" rx="50" ry="22" fill="${K.night}"/>` +
        // near leg
        seg(hip, knee, 74, K.pants) + seg(knee, ankle, 60, K.pants) +
        `<ellipse cx="${ankle[0] + 26}" cy="${ankle[1] + 24}" rx="52" ry="22" fill="${K.night}"/>` +
        // torso
        `<path d="${sp}" stroke="${K.sky}" stroke-width="124" stroke-linecap="round" fill="none"/>` +
        `<path d="${sp}" transform="translate(16 6)" stroke="${K.skyD}" stroke-width="40" stroke-linecap="round" fill="none" opacity=".35"/>` +
        // the spine, in Noodle's colours: it is literally his body
        (spineGlow ? `<g transform="${back}"><path d="${sp}" stroke="${K.out}" stroke-width="30" stroke-linecap="round" fill="none"/>` +
            `<path d="${sp}" stroke="${K.pasta}" stroke-width="18" stroke-linecap="round" fill="none"/>` +
            `<path d="${sp}" stroke="${K.out}" stroke-width="30" stroke-dasharray="3 26" stroke-dashoffset="-12" fill="none" opacity=".55"/></g>` : '') +
        hairAndFace(head[0], head[1], tilt, s, headset) +
        // near arm
        seg(sh, elbow, 52, K.sky) + seg(elbow, hand, 40, K.skin) + `<circle cx="${hand[0] + 8}" cy="${hand[1]}" r="22" fill="${K.skin}"/>` +
        `</svg>`;
}

// standing, arms: 0 down, 1 straight up
export function standing({arms = 1, withChair = true, spineGlow = true} = {}) {
    const hip = [300, 430], neck = [306, 190];
    const sp = `M${hip[0]} ${hip[1]} C302 350 304 270 ${neck[0]} ${neck[1]}`;
    const sh = [306, 222];
    const up = arms;
    const handN = [lerp(370, 296, up), lerp(440, -84, up)], handF = [lerp(330, 236, up), lerp(440, -70, up)];
    const elbN = [lerp(360, 280, up), lerp(330, 66, up)], elbF = [lerp(320, 250, up), lerp(330, 74, up)];
    return `<svg viewBox="${PERSON_VB}" xmlns="http://www.w3.org/2000/svg" style="overflow:visible">` +
        (withChair ? chair({x: -60}) : '') +
        // far arm
        seg(sh, elbF, 48, K.skyD) + seg(elbF, handF, 38, K.skinD) + `<circle cx="${handF[0]}" cy="${handF[1]}" r="20" fill="${K.skinD}"/>` +
        // legs
        seg(hip, [296, 570], 72, '#2a1626') + seg([296, 570], [292, 716], 58, '#2a1626') + `<ellipse cx="318" cy="736" rx="48" ry="20" fill="${K.night}"/>` +
        seg([308, 432], [318, 572], 74, K.pants) + seg([318, 572], [320, 716], 60, K.pants) + `<ellipse cx="350" cy="738" rx="52" ry="21" fill="${K.night}"/>` +
        `<path d="${sp}" stroke="${K.sky}" stroke-width="124" stroke-linecap="round" fill="none"/>` +
        (spineGlow ? `<g transform="translate(-30 4)"><path d="${sp}" stroke="${K.out}" stroke-width="30" stroke-linecap="round" fill="none"/>` +
            `<path d="${sp}" stroke="${K.pasta}" stroke-width="18" stroke-linecap="round" fill="none"/>` +
            `<path d="${sp}" stroke="${K.out}" stroke-width="30" stroke-dasharray="3 26" stroke-dashoffset="-12" fill="none" opacity=".55"/></g>` : '') +
        hairAndFace(318, 116, -6, 0) +
        `<path d="M340 130 Q352 146 366 132" stroke="${K.ink}" stroke-width="0" fill="none"/>` +
        // near arm
        seg(sh, elbN, 52, K.sky) + seg(elbN, handN, 40, K.skin) + `<circle cx="${handN[0]}" cy="${handN[1]}" r="22" fill="${K.skin}"/>` +
        `</svg>`;
}

// ---------------------------------------------------------------- props, front view
export function monitor({blink = 0, mini = ''} = {}) {
    return `<svg viewBox="0 0 440 380" xmlns="http://www.w3.org/2000/svg">` +
        `<rect x="196" y="280" width="48" height="64" fill="${K.out}"/><rect x="130" y="334" width="180" height="26" rx="13" fill="${K.out}"/>` +
        `<rect x="0" y="0" width="440" height="290" rx="26" fill="${K.night}"/>` +
        `<rect x="16" y="16" width="408" height="252" rx="14" fill="#4b2a44"/>` +
        `<path d="M16 30 Q16 16 30 16 L410 16 Q424 16 424 30 L424 46 L16 46 Z" fill="#0d090c"/>` +
        `<rect x="340" y="21" width="72" height="20" rx="10" fill="rgba(255,255,255,.18)"/>` +
        mini.replace('<svg ', '<svg x="343" y="18" width="18" height="28" ') +
        `<rect x="372" y="27" width="30" height="8" rx="4" fill="#f2ecee"/>` +
        `<rect x="196" y="26" width="48" height="8" rx="4" fill="#f2ecee" opacity=".8"/>` +
        [[44, 74, 150, K.plum], [44, 100, 220, '#f38ba8'], [70, 126, 180, '#a6e3a1'], [70, 152, 120, K.sky], [44, 178, 200, '#f9e2af'], [44, 204, 90, K.plum], [70, 230, 160, '#a6e3a1']]
            .map(([x, y, w, c]) => `<rect x="${x}" y="${y}" width="${w}" height="12" rx="6" fill="${c}" opacity=".8"/>`).join('') +
        `</svg>`;
}

export function mug() {
    return `<svg viewBox="0 0 220 230" xmlns="http://www.w3.org/2000/svg">` +
        `<path d="M70 40 C58 26 82 16 70 2 M104 40 C92 26 116 16 104 2" stroke="${K.paper}" stroke-width="9" fill="none" stroke-linecap="round"/>` +
        `<path d="M150 92 C210 88 210 170 146 166" stroke="${K.tomD}" stroke-width="22" fill="none"/>` +
        `<rect x="20" y="60" width="140" height="160" rx="26" fill="${K.tomato}"/>` +
        `<rect x="20" y="60" width="140" height="22" rx="11" fill="${K.tomD}"/>` +
        `<circle cx="90" cy="150" r="30" fill="${K.paper}"/><path d="M76 150 Q90 164 104 150" stroke="${K.ink}" stroke-width="6" fill="none" stroke-linecap="round"/>` +
        `<circle cx="80" cy="140" r="4" fill="${K.ink}"/><circle cx="100" cy="140" r="4" fill="${K.ink}"/>` +
        `</svg>`;
}

export function glass(level = 0.6, wob = 0) {
    const top = 20, bot = 228;
    const wy = bot - (bot - top - 12) * level;
    const lx = 14 + (wy - top) * 0.075, rx = 146 - (wy - top) * 0.075;
    return `<svg viewBox="0 0 160 240" xmlns="http://www.w3.org/2000/svg">` +
        `<path d="M10 ${top} L150 ${top} L132 ${bot} Q131 236 122 236 L38 236 Q29 236 28 ${bot} Z" fill="#e9f7ff"/>` +
        `<path d="M${f(lx)} ${f(wy + wob)} Q80 ${f(wy - 10 * wob - 6)} ${f(rx)} ${f(wy - wob)} L132 ${bot} Q131 236 122 236 L38 236 Q29 236 28 ${bot} Z" fill="${K.sky}"/>` +
        `<path d="M${f(lx)} ${f(wy + wob)} Q80 ${f(wy - 10 * wob - 6)} ${f(rx)} ${f(wy - wob)}" stroke="#d6f1ff" stroke-width="7" fill="none"/>` +
        `<path d="M30 40 L44 210" stroke="#fff" stroke-width="10" stroke-linecap="round" opacity=".85"/>` +
        `<path d="M10 ${top} L150 ${top}" stroke="${K.skyD}" stroke-width="8" stroke-linecap="round"/>` +
        `</svg>`;
}

export function plant() {
    const leaf = (x, y, r, l, c) => `<path transform="translate(${x} ${y}) rotate(${r})" d="M0 0 C${l * 0.35} ${-l * 0.28} ${l * 0.75} ${-l * 0.2} ${l} 0 C${l * 0.75} ${l * 0.2} ${l * 0.35} ${l * 0.28} 0 0 Z" fill="${c}"/>`;
    return `<svg viewBox="0 0 240 300" xmlns="http://www.w3.org/2000/svg">` +
        leaf(120, 170, -100, 150, K.mintD) + leaf(116, 176, -140, 130, K.mint) + leaf(124, 176, -40, 130, K.mint) + leaf(120, 182, -170, 100, K.mintD) + leaf(122, 182, -10, 104, K.mintD) +
        `<path d="M50 170 L190 170 L172 290 L68 290 Z" fill="${K.deep}"/><rect x="40" y="160" width="160" height="34" rx="12" fill="${K.pasta}"/>` +
        `</svg>`;
}

export function eye({blink = 0, look = 0} = {}) {
    const o = Math.max(0.04, 1 - blink);
    return `<svg viewBox="0 0 620 320" xmlns="http://www.w3.org/2000/svg">` +
        `<g transform="translate(310 170) scale(1 ${f(o)})">` +
        `<clipPath id="eyeclip"><path d="M-280 0 C-170 -170 170 -170 280 0 C170 170 -170 170 -280 0 Z"/></clipPath>` +
        `<path d="M-280 0 C-170 -170 170 -170 280 0 C170 170 -170 170 -280 0 Z" fill="${K.paper}"/>` +
        `<g clip-path="url(#eyeclip)"><circle cx="${f(look * 60)}" cy="0" r="104" fill="${K.sky}"/><circle cx="${f(look * 60)}" cy="0" r="104" fill="none" stroke="${K.skyD}" stroke-width="16"/>` +
        `<circle cx="${f(look * 66)}" cy="0" r="48" fill="${K.ink}"/><circle cx="${f(look * 66 + 26)}" cy="-30" r="18" fill="#fff"/></g>` +
        `<path d="M-280 0 C-170 -170 170 -170 280 0 C170 170 -170 170 -280 0 Z" fill="none" stroke="${K.ink}" stroke-width="14" stroke-linejoin="round"/>` +
        `</g>` +
        (o > 0.5 ? [[-200, -60, -150, -120], [-100, -108, -82, -176], [0, -122, 0, -196], [100, -108, 82, -176], [200, -60, 150, -120]]
            .map(([a, b, c, d]) => `<path d="M${310 + a} ${170 + b * o} L${310 + c} ${170 + d * o}" stroke="${K.ink}" stroke-width="14" stroke-linecap="round"/>`).join('') : '') +
        `</svg>`;
}

export function headsetProp() {
    return `<svg viewBox="0 0 300 300" xmlns="http://www.w3.org/2000/svg">` +
        `<path d="M50 170 C40 40 260 40 250 170" fill="none" stroke="${K.night}" stroke-width="26" stroke-linecap="round"/>` +
        `<rect x="22" y="140" width="66" height="110" rx="30" fill="${K.mint}" stroke="${K.night}" stroke-width="12"/>` +
        `<rect x="212" y="140" width="66" height="110" rx="30" fill="${K.mint}" stroke="${K.night}" stroke-width="12"/>` +
        `<path d="M60 240 C70 290 140 296 180 284" fill="none" stroke="${K.night}" stroke-width="12" stroke-linecap="round"/><circle cx="184" cy="282" r="16" fill="${K.tomato}"/>` +
        `</svg>`;
}

// ---------------------------------------------------------------- brand shapes and confetti
export function halfCircle(r, col) {
    return `<svg viewBox="${-r} ${-r} ${2 * r} ${r}" width="${2 * r}" height="${r}"><path d="M${-r} 0 A${r} ${r} 0 0 1 ${r} 0 Z" fill="${col}"/></svg>`;
}
