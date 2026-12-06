// The picture. renderFrame(n) puts the whole stage in the state of frame n and nothing else:
// no clocks, no CSS animations, no randomness that is not seeded. Timings come from timeline.js.
import * as T from './timeline.js';
import * as N from './noodle.js';
import {clamp, mix, rem, E, glide, launch, drift, spring, wob, blinkAt, hash, h, A, imgs, img, poseImg, cam, makeGlass, makeDOF, SYS_ICONS} from './kit.js';

const {b, BEAT, FPS} = T;

// ---------------------------------------------------------------- shots
const SH = {};
const stage = document.getElementById('stage');
const mbBlur = document.getElementById('mbBlur');
const mbBlur2 = document.getElementById('mbBlur2');

// ---- 1. black glass, a warm bokeh far away
SH.glass = root => {
    const g = makeGlass(root);
    const bok = h('div', 'bokeh', root, 'left:1340px;top:150px;width:150px;height:150px;background:radial-gradient(circle, rgba(255,201,92,.55), rgba(255,160,60,.18) 45%, transparent 70%);filter:blur(6px)');
    h('div', 'vig', root);
    const fade = h('div', 'fade', root);
    return lb => {
        const sec = lb * BEAT;
        g.el.style.transform = `scale(${mix(1.14, 1.05, drift(sec / 2))}) translate(${-sec * 22}px, ${sec * 6}px)`;
        g.update(sec + 3, {streakP: launch(rem(sec, 0.05, 2.1)) * 1.02, blur: mix(5, 1.5, E.quintOut(sec / 1.6))});
        bok.style.transform = `translate(${sec * 40}px, ${sec * 10}px) scale(${1 + 0.06 * Math.sin(sec * 3)})`;
        bok.style.opacity = 0.75 * E.sineInOut(rem(sec, 0.3, 1.6));
        fade.style.opacity = 1 - E.quintOut(rem(sec, 0, 0.9));
    };
};

// ---- 2. down the top bar until the camera finds him
SH.topbar = root => {
    const g = makeGlass(root);
    const persp = h('div', 'persp', root);
    const c = h('div', 'cam', persp);
    const scr = h('div', 'screen', c);
    h('div', 'wallp', scr);
    const bar = h('div', 'bar', scr);
    const sheen = h('div', 'sheen', bar);
    h('div', 'ws', bar, '', '<i></i><i class="on"></i><i></i>');
    h('div', 'clock', bar, '', T.TOPBAR.clock);
    const ind = h('div', 'ind', bar);
    const nb = h('div', '', ind, 'width:76px;height:83px;position:relative;transform-origin:50% 100%');
    const roll = h('div', 'roll', ind);
    const r1 = h('span', '', roll, '', '48m'), r2 = h('span', '', roll, '', '47m');
    h('div', 'sys', bar, '', SYS_ICONS.join(''));
    const dof = makeDOF(root);
    h('div', 'vig', root);
    const IND_X = 6340 + 128, IND_Y = 60;
    return (lb, B) => {
        const sec = lb * BEAT;
        g.update(sec + 7, {blur: 10});
        const arrive = T.TOPBAR.arrive - 4; // local beats
        const p = launch(rem(lb, 0, arrive + 0.5));
        const px = mix(2500, IND_X, p) + Math.max(0, lb - arrive) * 9;
        const py = mix(70, IND_Y + 10, p);
        cam(c, {x: 960, y: 560, rx: mix(40, 24, drift(lb / 8)), ry: mix(-26, -12, drift(lb / 8)), rz: mix(-5, -1.5, drift(lb / 8)), s: mix(1.25, 2.9, launch(rem(lb, 0, arrive + 0.5))) + 0.12 * drift(rem(lb, arrive, 8)), px, py});
        sheen.style.transform = `translateX(${mix(1200, 7400, rem(lb, 0, 8))}px)`;
        // he notices the camera: a small hop when it lands
        const ht = sec - b(arrive);
        const hop = ht > 0 ? Math.sin(Math.min(1, ht / 0.32) * Math.PI) * (ht < 0.32 ? 1 : 0) : 0;
        const sq = wob(ht - 0.3, 3, 6) * 0.08;
        nb.style.transform = `translateY(${-hop * 22}px) scale(${1 - sq}, ${1 + sq})`;
        nb.innerHTML = N.miniPose('upright', blinkAt(sec + b(4), T.TOPBAR.blinks), {width: 76, height: 83});
        const glow = E.sineInOut(rem(lb, arrive - 2, arrive + 0.5));
        ind.style.boxShadow = `inset 0 2px 0 rgba(255,255,255,.08), 0 0 ${80 * glow}px rgba(255,180,80,${0.25 * glow})`;
        nb.style.filter = `drop-shadow(0 0 ${18 * glow}px rgba(255,190,90,${0.6 * glow}))`;
        // 48m rolls to 47m
        const rp = spring(sec - b(T.TOPBAR.tickTo - 4), 3, 0.55);
        r1.style.transform = `translateY(${-70 * rp}px)`; r1.style.opacity = 1 - rp;
        r2.style.transform = `translateY(${70 * (1 - rp)}px)`; r2.style.opacity = rp;
        dof.update(960, 560, mix(760, 520, p), mix(260, 220, p), 1);
    };
};

// ---- 3. posture: upright, lean, slump while the minutes run
SH.posture = root => {
    const g = makeGlass(root);
    const glow = h('div', 'abs', root, 'left:260px;top:60px;width:1000px;height:900px;background:radial-gradient(closest-side, rgba(255,170,70,.16), rgba(255,140,60,.05) 55%, transparent 100%)');
    const persp = h('div', 'persp', root);
    const c = h('div', 'cam', persp, 'width:1920px;height:1080px');
    h('div', 'floor', c); h('div', 'horizon', c);
    const HW = 560, HH = 682; // hero box, viewBox -14 -24 128 156
    const GROUND = 772;
    const gy = (133 + 24) / 156 * HH; // ground line inside the hero box
    const HX = 700; // where his spine stands
    const hx0 = HX - (52 + 14) / 128 * HW;
    const refl = h('div', 'abs', c, `left:${hx0}px;top:${GROUND - gy}px;width:${HW}px;height:${HH}px;transform-origin:50% ${gy}px;opacity:.2;filter:blur(4px);-webkit-mask-image:linear-gradient(0deg, transparent 0%, transparent ${100 - gy / HH * 100}%, #000 ${100 - gy / HH * 100 + 1}%, transparent 62%);`);
    const hero = h('div', 'hero', c, `left:${hx0}px;top:${GROUND - gy}px;width:${HW}px;height:${HH}px;transform-origin:50% ${gy}px;filter:drop-shadow(0 0 40px rgba(255,170,70,.22))`);
    const ui = h('div', 'cam', persp, 'width:1920px;height:1080px');
    const counter = h('div', 'mono abs', ui, 'left:1090px;top:330px;font-size:19px;color:#a8a1a4;white-space:pre');
    const track = h('div', 'abs', ui, 'left:1090px;top:372px;width:620px;height:5px;border-radius:9px;background:rgba(255,255,255,.08);overflow:hidden');
    const fillb = h('div', 'abs', track, 'left:0;top:0;height:5px;border-radius:9px');
    const quips = T.POSTURE.quips.map(q => {
        const el = h('div', 'quip', ui, 'left:1090px;top:418px;width:700px');
        el.innerHTML = q.text.split(' ').map(w => `<span class="w">${w} </span>`).join('');
        return {q, el, words: [...el.querySelectorAll('.w')]};
    });
    h('div', 'vig', root);
    return (lb, B) => {
        const sec = lb * BEAT;
        const p = drift(lb / 14);
        const sw = B < 19.6 ? rem(B, 15.6, 17.8) : rem(B, 19.6, 21.8);
        g.update(sec + 11, {blur: 7, streakP: sw > 0 && sw < 1 ? sw : -1, streakA: 0.7});
        cam(c, {x: 960 + mix(30, -40, p), y: 540, rx: mix(3, -1, p), ry: mix(-10, 8, p), s: mix(1.0, 1.12, p), px: 960, py: 540});
        cam(ui, {x: 960 + mix(20, -20, p), y: 540, rx: mix(2, 0, p), ry: mix(-6, 4, p), s: mix(1.0, 1.04, p), px: 960, py: 540});
        // which pose, and how far into the spring
        let from = 'upright', to = 'upright', t = 0, since = 99;
        for (const m of T.POSTURE.morphs) if (B >= m.at) { from = m.from; to = m.to; since = sec - b(m.at - 12); t = spring(since, m.to === 'slump' ? 1.25 : 1.6, 0.3); }
        const bl = blinkAt(sec + b(12), T.POSTURE.blinks);
        const svg = N.heroPose(from, to, t, bl, {width: HW, height: HH});
        hero.innerHTML = svg; refl.innerHTML = svg;
        const sq = wob(since, 2.2, 3.8) * 0.07;
        const breathe = Math.sin(sec * 2.1) * 0.008;
        const tf = `scale(${1 + sq - breathe}, ${1 - sq + breathe}) rotate(${Math.sin(sec * 1.3) * 0.6}deg)`;
        hero.style.transform = tf;
        refl.style.transform = `scaleY(-1) ${tf}`;
        glow.style.opacity = 0.9 + 0.1 * Math.sin(sec * 2);
        // the clock
        const m = T.postureMinute(B);
        counter.textContent = `MINUTE ${String(m).padStart(2, '0')}  /  50`;
        const frac = m / 50;
        fillb.style.width = `${frac * 620}px`;
        const late = rem(frac, 0.55, 0.98);
        fillb.style.background = `linear-gradient(90deg, #ffc95c, ${late > 0.5 ? '#ff8f5e' : '#ffc95c'} 70%, ${late > 0.2 ? '#ff6f61' : '#ffc95c'})`;
        fillb.style.boxShadow = `0 0 16px rgba(255,${Math.round(mix(190, 111, late))},${Math.round(mix(90, 97, late))},.7)`;
        // his lines, word by word
        quips.forEach(({q, el, words}, i) => {
            const next = quips[i + 1];
            const t0 = b(q.at - 12);
            const out = next ? rem(sec, b(next.q.at - 12) - 0.32, b(next.q.at - 12) - 0.06) : 0;
            el.style.display = sec >= t0 && out < 1 ? 'block' : 'none';
            el.style.opacity = 1 - out;
            el.style.transform = `translateY(${-24 * E.cubicIn(out)}px)`;
            el.style.filter = out > 0 ? `blur(${out * 8}px)` : '';
            words.forEach((w, k) => {
                const u = E.expoOut(rem(sec, t0 + k * 0.045, t0 + k * 0.045 + 0.55));
                w.style.opacity = u;
                w.style.transform = `translateY(${(1 - u) * 30}px)`;
                w.style.filter = u < 0.98 ? `blur(${(1 - u) * 9}px)` : '';
            });
        });
    };
};

// ---- 4. the nudge card types itself in, he hangs from the bar above it
SH.nudge = root => {
    const g = makeGlass(root);
    const persp = h('div', 'persp', root);
    const c = h('div', 'cam', persp, 'width:1920px;height:1080px');
    const barStrip = h('div', 'abs', c, 'left:-900px;top:-40px;width:3720px;height:84px;background:linear-gradient(180deg,#121012,#050405);box-shadow:inset 0 -2px 0 rgba(255,255,255,.06), 0 14px 40px rgba(0,0,0,.8)');
    const CX = 560, CY = 330, CW = 800, CH = 436;
    const peek = poseImg(c, 'peek', 230, 299, `left:1180px;top:44px;transform-origin:65px 0`);
    const card = h('div', 'card', c, `left:${CX}px;top:${CY}px;width:${CW}px;height:${CH}px;transform-origin:50% 0`);
    const gl = h('div', 'gloss', card, '', '<i></i>');
    const gli = gl.querySelector('i');
    const kick = h('div', 'kick abs', card, 'left:56px;top:54px', T.NUDGE.kicker);
    const title = h('div', 'title abs', card, 'left:52px;top:92px;font-size:78px;line-height:1');
    const tspan = h('span', '', title);
    const caret = h('span', 'caret', title, 'height:70px');
    const bodyEl = h('div', 'body abs', card, 'left:56px;top:200px;width:690px;font-size:33px;line-height:1.38');
    const bspan = h('span', '', bodyEl);
    const bcaret = h('span', 'caret', bodyEl, 'height:32px;width:4px');
    const btns = [
        h('div', 'btn go', card, 'left:56px;top:318px;width:250px', 'Start break'),
        h('div', 'btn ghost', card, 'left:330px;top:318px;width:300px', '5 more minutes'),
    ];
    const BX = [{x: 56, w: 250}, {x: 330, w: 300}];
    const sel = h('div', 'sel', card, 'top:310px;height:92px');
    const dof = makeDOF(root);
    h('div', 'vig', root);
    const N0 = T.NUDGE;
    return (lb, B) => {
        const sec = lb * BEAT;
        const S = x => b(x - 26); // abs beat -> local sec
        g.update(sec + 19, {blur: 9, streakP: rem(B, 30, 33.5) < 1 && B > 30 ? rem(B, 30, 33.5) : -1, streakA: 0.5});
        // card arrives
        const ci = spring(sec - S(N0.cardIn), 2.1, 0.42);
        card.style.opacity = clamp(rem(sec, 0, 0.12));
        card.style.transform = `translateY(${(1 - ci) * 90}px) scale(${mix(0.93, 1, ci)})`;
        // typing
        const nt = T.typedCount(N0.titleTimes, sec + b(26));
        const nbd = T.typedCount(N0.bodyTimes, sec + b(26));
        tspan.textContent = N0.title.slice(0, nt);
        bspan.textContent = N0.body.slice(0, nbd);
        const cOn = Math.floor(sec * 2.4) % 2 === 0;
        const typingTitle = B < N0.bodyAt;
        caret.style.opacity = typingTitle && (nt < N0.title.length || cOn) && B >= N0.titleAt - 0.6 ? 1 : 0;
        bcaret.style.opacity = !typingTitle && B < N0.buttonsIn + 0.5 && (nbd < N0.body.length || cOn) ? 1 : 0;
        kick.style.opacity = E.quintOut(rem(sec, S(26.4), S(27)));
        // buttons
        btns.forEach((bt, i) => {
            const u = spring(sec - S(N0.buttonsIn) - i * 0.07, 2.4, 0.5);
            bt.style.opacity = clamp(u * 1.4);
            bt.style.transform = `translateY(${(1 - u) * 26}px)`;
        });
        // the gold selection jumps to snooze, then the press
        const s0 = N0.select[0], s1 = N0.select[1];
        const a0 = spring(sec - S(s0.at), 2.6, 0.45), a1 = spring(sec - S(s1.at), 2.8, 0.42);
        const x = mix(BX[0].x, BX[1].x, a1), w = mix(BX[0].w, BX[1].w, a1);
        const grow = (1 - a0) * 14;
        sel.style.left = `${x - 8 - grow}px`; sel.style.width = `${w + 16 + grow * 2}px`;
        sel.style.opacity = clamp(a0 * 1.5) * (B >= s0.at ? 1 : 0);
        const pr = sec - S(N0.press);
        const press = pr > 0 ? (pr < 0.07 ? pr / 0.07 : 1 - spring(pr - 0.07, 3, 0.4)) : 0;
        btns[1].style.transform += ` scale(${1 - 0.07 * press})`;
        sel.style.transform = `scale(${1 - 0.05 * press})`;
        // gloss sweep across the card
        gli.style.left = `${mix(-400, 1100, rem(sec, S(31.5), S(34)))}px`;
        // Noodle drops down from the bar on a spring, sways, blinks
        const pd = spring(sec - S(26.6), 1.7, 0.33);
        peek.el.style.transform = `translateY(${(1 - pd) * -340}px) rotate(${Math.sin(sec * 2.2) * 2.2 + wob(sec - S(N0.press), 3, 4) * 7}deg)`;
        peek.blink(blinkAt(sec + b(26), [28.75, 32.25]) > 0.5);
        // camera: macro on the caret, then a long pull back to the whole card
        const caretX = CX + 52 + tspan.offsetWidth;
        const follow = mix(CX + 260, Math.max(CX + 260, caretX - 60), E.sineInOut(rem(B, 27, 29.5)));
        const pb = glide(rem(B, 29.4, 32.8));
        const px = mix(follow, CX + CW / 2 + 40, pb), py = mix(CY + 140, CY + CH / 2 - 10, pb);
        cam(c, {x: 960, y: 540, rx: mix(10, 3, pb), ry: mix(-16, -5, pb) + lb * 0.25, rz: mix(-2, 0, pb), s: mix(2.25 - 0.1 * rem(B, 26, 29.4), 1.06, pb) + 0.03 * drift(rem(B, 32.8, 36)), px, py});
        barStrip.style.opacity = 1;
        dof.update(960, 540, mix(760, 1150, pb), mix(190, 560, pb), mix(1.1, 0.6, pb));
    };
};

// ---- 5. the ladder: tiles slide past, the gold selection climbs the levels
SH.ladder = root => {
    const g = makeGlass(root);
    const persp = h('div', 'persp', root);
    const c = h('div', 'cam', persp, 'width:3200px;height:1080px');
    const tiles = [];
    const SP = 400, TY = 370;
    const IMG = {lean: [178, 217], question: [178, 217], knot: [178, 217], slump: [178, 217], tall: [96, 240]};
    const list = [null, ...T.LADDER.tiles, null, null];
    list.forEach((t, i) => {
        const el = h('div', 'tile', c, `left:${i * SP}px;top:${TY}px`);
        const ring = h('div', 'ring', el);
        let p = null;
        if (t) {
            const [w, hh] = IMG[t.pose];
            p = poseImg(el, t.pose, w, hh, `left:${170 - w / 2}px;top:${t.pose === 'tall' ? 30 : 46}px`, t.pose !== 'tall');
            h('div', 'lab', el, '', `${t.n}&nbsp;&nbsp;${t.label}`);
        }
        tiles.push({el, ring, p, t});
    });
    // the line under the row, in his voice
    const pill = h('div', 'abs', root, 'z-index:86;left:560px;top:860px;height:64px;padding:0 30px 0 22px;border-radius:99px;display:flex;align-items:center;gap:16px;background:linear-gradient(180deg,#19171a,#0e0d0e);box-shadow:inset 0 1.5px 0 rgba(255,255,255,.08), inset 0 0 0 1.5px rgba(255,255,255,.05), 0 20px 50px rgba(0,0,0,.6);font-family:var(--text);font-weight:700;font-size:26px;color:#e9e2e5;white-space:nowrap');
    const pillIcon = h('div', '', pill, 'width:30px;height:33px');
    pillIcon.innerHTML = N.miniPose('upright', 0, {width: 30, height: 33});
    const pillText = h('span', '', pill);
    const dof = makeDOF(root);
    h('div', 'vig', root);
    const sel = T.LADDER.select;
    return (lb, B) => {
        const sec = lb * BEAT;
        g.update(sec + 23, {blur: 10, streakP: rem(B, 36, 38.5) < 1 ? rem(B, 36, 38.5) : -1, streakA: 0.6});
        let k = 0; while (k < sel.length && B >= sel[k]) k++;
        // camera x follows the selected tile on a spring, and keeps sliding a little the whole time
        const target = i => i * SP + 170;
        const posAt = s => {
            let x = target(0.2) + 0;
            let kk = 0; while (kk < sel.length && s >= b(sel[kk] - 36)) kk++;
            for (let j = 0; j < kk; j++) {
                const prev = j === 0 ? target(0.2) : target(j);
                x += (target(j + 1) - prev) * spring(s - b(sel[j] - 36), 1.9, 0.62);
            }
            return x + s * 34;
        };
        const px = posAt(sec);
        const v = (posAt(sec + 1 / 120) - posAt(sec - 1 / 120)) * 60; // px per second
        cam(c, {x: 960, y: 520, rx: 7, ry: mix(-26, -20, lb / 6), rz: -1.5, s: mix(1.2, 1.3, drift(lb / 6)), px, py: TY + 170});
        const mbx = Math.min(14, Math.abs(v) * 0.006);
        mbBlur.setAttribute('stdDeviation', `${mbx.toFixed(2)} 0`);
        const drain = rem(k, 2, 5);
        persp.style.filter = `${mbx > 0.3 ? 'url(#mb) ' : ''}saturate(${mix(1, 0.45, drain)})`;
        tiles.forEach((tl, i) => {
            const on = i === k && k > 0;
            const st = on ? sec - b(sel[k - 1] - 36) : 99;
            const u = on ? spring(st, 2.6, 0.38) : 0;
            tl.ring.style.opacity = on ? clamp(u * 1.6) : 0;
            tl.el.style.transform = `scale(${1 + 0.07 * u})`;
            tl.el.style.filter = on ? '' : 'brightness(.62)';
            if (tl.p) tl.p.blink(blinkAt(sec + b(36), [37.25 + i * 0.37]) > 0.5);
            if (tl.p && on) tl.p.el.style.transform = `scale(${1 + wob(st, 2.6, 5) * 0.08}, ${1 - wob(st, 2.6, 5) * 0.08})`;
        });
        const line = k > 0 ? T.LADDER.tiles[k - 1].line : '';
        pillText.textContent = line;
        pill.style.opacity = k > 0 ? 1 : 0;
        const pu = k > 0 ? spring(sec - b(sel[k - 1] - 36), 3, 0.5) : 0;
        pill.style.transform = `translateY(${(1 - pu) * 12}px)`;
        pill.style.left = `${960 - pill.offsetWidth / 2}px`;
        dof.update(960, 520, 720, 420, 0.75);
    };
};

// ---- 6. final notice: the colour leaves, the count runs out
SH.notice = root => {
    const bg = h('div', 'fill', root, 'background:radial-gradient(1200px 900px at 50% 50%, #262626, #121212 60%, #070707)');
    const raysBox = h('div', 'abs', root, 'left:960px;top:560px;width:0;height:0');
    let rays = '';
    for (let i = 0; i < 84; i++) {
        const a = i / 84 * Math.PI * 2, r0 = 380 + (i % 3) * 18, r1 = 640 - (i % 2) * 40;
        rays += `<line x1="${Math.cos(a) * r0}" y1="${Math.sin(a) * r0}" x2="${Math.cos(a) * r1}" y2="${Math.sin(a) * r1}" stroke="#9a9a9a" stroke-opacity="${0.35 + (i % 4) * 0.08}" stroke-width="${i % 2 ? 10 : 6}" stroke-linecap="round"/>`;
    }
    const raysSvg = h('div', 'abs', raysBox, 'left:-700px;top:-700px;width:1400px;height:1400px;filter:blur(3px)', `<svg width="1400" height="1400" viewBox="-700 -700 1400 1400">${rays}</svg>`);
    const g = makeGlass(root);
    g.el.style.opacity = 0.6;
    const persp = h('div', 'persp', root);
    const c = h('div', 'cam', persp, 'width:1920px;height:1080px');
    const CX = 500, CY = 380, CW = 920, CH = 420;
    const drapeBack = img(c, A('drape'), 588, 182, `left:${CX + 156}px;top:${CY - 112}px`);
    const card = h('div', 'card', c, `left:${CX}px;top:${CY}px;width:${CW}px;height:${CH}px;box-shadow: inset 0 0 0 3px #ff6f61, inset 0 2px 0 rgba(255,236,214,.12), 0 0 60px rgba(255,111,97,.25), 0 60px 120px rgba(0,0,0,.75)`);
    const gli = h('div', 'gloss', card, '', '<i></i>').querySelector('i');
    h('div', 'kick abs', card, 'left:56px;top:56px;color:#ff8f7e', 'LEVEL 4 OF 5 · 8 MIN OVERDUE');
    h('div', 'title abs', card, 'left:52px;top:96px;font-size:96px;font-weight:700;line-height:1;color:#fff4e6', T.NOTICE.title);
    h('div', 'body abs', card, 'left:56px;top:222px;width:800px;font-size:32px;line-height:1.4', T.NOTICE.body);
    const count = h('div', 'title abs', card, 'left:54px;top:300px;font-size:60px;color:#ff6f61;transform-origin:0 50%');
    const drapeFront = img(c, A('drape'), 588, 182, `left:${CX + 156}px;top:${CY - 112}px;clip-path:inset(0 72% 0 0)`);
    const drops = T.NOTICE.sweat.map(() => h('div', 'abs', c, 'width:40px;height:40px', `<svg width="40" height="40" viewBox="-6 -8 12 14" style="overflow:visible">${N.sweat(0, 0, 1, 0)}</svg>`));
    const edge = h('div', 'fill', root, 'z-index:85;pointer-events:none');
    h('div', 'vig', root);
    return (lb, B) => {
        const sec = lb * BEAT;
        const S = x => b(x - 42);
        g.update(sec + 30, {blur: 4});
        raysSvg.style.transform = `rotate(${sec * 4}deg) scale(${1 + 0.02 * Math.sin(sec * 6)})`;
        let k = 0; while (k + 1 < T.NOTICE.count.length && B >= T.NOTICE.count[k + 1].at) k++;
        const cur = T.NOTICE.count[k];
        count.textContent = `Takeover in 0:0${cur.s}`;
        const cs = sec - S(cur.at);
        count.style.transform = `scale(${1 + 0.16 * (1 - spring(cs, 3.2, 0.45))})`;
        // camera: slow push, a growing dutch angle, a kick on each count
        const kick = (k > 0 ? Math.exp(-cs * 9) : 0) * (4 + k * 2.5);
        const p = drift(lb / 5);
        cam(c, {x: 960 + (hash(k * 3 + 1) - 0.5) * kick, y: 560 + (hash(k * 7 + 2) - 0.5) * kick, rx: mix(6, 2, p), ry: mix(8, -4, p), rz: mix(0.5, -3, p), s: mix(0.98, 1.16, p), px: CX + CW / 2, py: CY + CH / 2 - 20});
        const ci = spring(sec, 2.2, 0.5);
        card.style.transform = `scale(${mix(1.06, 1, ci)})`;
        const intensity = rem(B, 42, 46.8);
        const beatPulse = Math.exp(-((B % 1)) * 5);
        edge.style.boxShadow = `inset 0 0 ${mix(160, 300, intensity)}px ${mix(20, 70, intensity)}px rgba(255,111,97,${mix(0.25, 0.65, intensity) * (0.75 + 0.25 * beatPulse)})`;
        bg.style.filter = `brightness(${1 - 0.15 * intensity})`;
        gli.style.left = `${mix(-400, 1200, rem(sec, 0.2, 1.6))}px`;
        // he trembles on the card
        const tr = Math.sin(sec * 38) * 1.2 * intensity;
        drapeBack.style.transform = drapeFront.style.transform = `translate(${tr}px, ${Math.sin(sec * 3) * 2}px)`;
        T.NOTICE.sweat.forEach((st, i) => {
            const t = sec - S(st);
            const d = drops[i];
            d.style.display = t > 0 && t < 1.2 ? 'block' : 'none';
            d.style.left = `${CX + 156 + 64 - 50 - t * 40}px`;
            d.style.top = `${CY + 10 + 220 * t * t}px`;
            d.style.opacity = 1 - rem(t, 0.7, 1.2);
            d.style.transform = `scale(${E.backOut(rem(t, 0, 0.2))}) rotate(-20deg)`;
        });
    };
};

// ---- 7. GET UP.
SH.getup = root => {
    const g = makeGlass(root);
    g.el.style.opacity = 0.5;
    h('div', 'fill', root, 'background:radial-gradient(1400px 900px at 50% 38%, rgba(60,22,48,.55), rgba(22,10,19,.5) 55%, rgba(4,2,3,.6))');
    const persp = h('div', 'persp', root);
    const c = h('div', 'cam', persp, 'width:1920px;height:1080px');
    const TXT = 'font-family:var(--display);font-weight:700;font-size:380px;line-height:1;letter-spacing:-6px;white-space:nowrap;background:linear-gradient(180deg,#fff4cf 0%,#ffd36e 38%,#ffc95c 60%,#ef9a3c 100%);-webkit-background-clip:text;background-clip:text;color:transparent;';
    const row = h('div', 'abs', c, 'left:0;top:330px;width:1920px;height:400px');
    const get = h('div', 'abs', row, TXT + 'left:200px;top:0;transform-origin:50% 60%', 'GET');
    const up = h('div', 'abs', row, TXT + 'left:1060px;top:0;transform-origin:50% 60%', 'UP.');
    const glow = h('div', 'abs', c, 'left:260px;top:360px;width:1400px;height:360px;border-radius:50%;background:radial-gradient(closest-side, rgba(255,180,70,.28), transparent);filter:blur(30px)');
    c.insertBefore(glow, row);
    const refl = h('div', 'abs', c, 'left:0;top:730px;width:1920px;height:400px;transform:scaleY(-1);transform-origin:50% 0;opacity:.16;filter:blur(5px);-webkit-mask-image:linear-gradient(0deg, transparent 50%, #000 100%)');
    const rget = h('div', 'abs', refl, TXT + 'left:200px;top:-400px', 'GET');
    const rup = h('div', 'abs', refl, TXT + 'left:1060px;top:-400px', 'UP.');
    const kick = h('div', 'kick abs', c, 'left:214px;top:286px;font-size:22px;color:#ff8f7e');
    const flash = h('div', 'fill', root, 'background:#fff4df;z-index:88;opacity:0;mix-blend-mode:screen');
    h('div', 'vig', root);
    const G = T.GETUP;
    return (lb, B) => {
        const sec = lb * BEAT;
        g.update(sec + 40, {blur: 2, streakP: rem(B, 48, 50.5) < 1 && B > 48 ? rem(B, 48, 50.5) : -1, streakA: 0.6});
        const slam = (el, rel, at) => {
            const t = sec - b(at - 47);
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
        const p = drift(lb / 4);
        cam(c, {x: 960 + (hash(Math.floor(sec * 60)) - 0.5) * shake, y: 540 + (hash(Math.floor(sec * 60) + 9) - 0.5) * shake, rx: mix(4, 1, p), ry: mix(6, -4, p), s: mix(1.0, 1.08, p), px: 960, py: 540});
        glow.style.opacity = tg >= 0 ? 0.7 + 0.3 * Math.exp(-hitT * 3) : 0;
        const n = Math.max(0, Math.floor((sec - b(G.kickerAt - 47)) * 70));
        kick.textContent = G.kicker.slice(0, n);
    };
};

// ---- 8. Reach up. Like me. Higher.
SH.stretch = root => {
    h('div', 'fill', root, 'background:radial-gradient(1400px 1000px at 60% 30%, #2a1424, #150a12 55%, #070406)');
    const warm = h('div', 'abs', root, 'left:950px;top:20px;width:700px;height:900px;background:radial-gradient(closest-side, rgba(255,175,70,.2), transparent);');
    const g = makeGlass(root);
    g.el.style.opacity = 0.5;
    const persp = h('div', 'persp', root);
    const c = h('div', 'cam', persp, 'width:1920px;height:1080px');
    const NW = 330, NH = 825;
    const nood = img(c, A('tall'), NW, NH, `left:1130px;top:${1010 - NH}px;transform-origin:50% 100%;filter:drop-shadow(0 0 50px rgba(255,170,70,.25))`);
    const lines = T.STRETCH.lines.map((l, i) => h('div', 'title abs', c, `left:300px;top:${250 + i * 140}px;font-size:132px;font-weight:600;line-height:1;color:${l.mint ? '#7ef0c4' : '#fff2e0'}`, l.text));
    const sub = h('div', 'body abs', c, 'left:306px;top:700px;font-size:38px;color:#d4b3bf', T.STRETCH.sub.text);
    const spk = [[1080, 170, 1.6, N.C.hl], [1480, 260, 1.2, N.C.mint], [1420, 110, 0.9, N.C.hl]].map(([x, y, s, col]) =>
        h('div', 'abs', c, `left:${x}px;top:${y}px;width:0;height:0`, `<svg width="80" height="80" viewBox="-10 -10 20 20" style="position:absolute;left:-40px;top:-40px;overflow:visible;filter:drop-shadow(0 0 8px ${col})">${N.sparkle(0, 0, s, col)}</svg>`));
    h('div', 'vig', root);
    const ST = T.STRETCH;
    return (lb, B) => {
        const sec = lb * BEAT;
        g.update(sec + 50, {blur: 3});
        const r = spring(sec - 0.02, 1.5, 0.36);
        const sq = wob(sec - 0.35, 2.2, 4) * 0.08;
        nood.style.transform = `translateY(${(1 - r) * 900}px) scale(${1 - sq}, ${1 + sq}) rotate(${Math.sin(sec * 1.7) * 1.2}deg)`;
        warm.style.opacity = clamp(r);
        lines.forEach((el, i) => {
            const t = sec - b(ST.lines[i].at - 51);
            const u = E.expoOut(rem(t, 0, 0.5));
            el.style.opacity = t >= 0 ? clamp(t / 0.08) : 0;
            el.style.transform = `translateY(${(1 - u) * 70}px) scale(${mix(0.94, 1, E.backOut(rem(t, 0, 0.45), 2))})`;
            el.style.filter = t >= 0 && u < 0.97 ? `blur(${(1 - u) * 12}px)` : '';
        });
        const ts = sec - b(ST.sub.at - 51);
        sub.style.opacity = E.quintOut(rem(ts, 0, 0.4));
        sub.style.transform = `translateY(${(1 - E.expoOut(rem(ts, 0, 0.5))) * 20}px)`;
        spk.forEach((s, i) => {
            const t = sec - b(ST.sparkle - 51) - i * 0.07;
            const u = t > 0 ? E.backOut(rem(t, 0, 0.35), 2.5) : 0;
            const tw = 0.85 + 0.15 * Math.sin(sec * 9 + i * 2);
            s.style.transform = `scale(${u * tw}) rotate(${t * 60}deg)`;
            s.style.opacity = t > 0 ? 1 : 0;
        });
        const p = drift(lb / 5);
        cam(c, {x: 960, y: 540, rx: mix(-7, 2, glide(rem(sec, 0, 1.4))), ry: mix(-5, 4, p), s: mix(1.04, 1.1, p), px: 960, py: 560});
    };
};

// ---- 9. the rapid mono cards
const GLYPH = {
    peek: ['peek', 42, 54], stretch: ['stretch', 46, 56], held: ['held', 46, 56], upright: ['upright', 46, 56],
};
SH.cards = root => {
    const GX = 872, TX = 904, Y = 540;
    const cards = T.CARDS.map(k => {
        const el = h('div', 'mcard', root);
        if (k.glyph === 'drop') {
            h('div', 'glyph', el, `left:${GX - 30}px;top:${Y - 26}px;width:30px;height:46px`, `<svg width="30" height="46" viewBox="-4 -6 8 10" style="overflow:visible">${N.sweat(0, 0, 1, 0)}</svg>`);
        } else if (k.glyph) {
            const [n, w, hh] = GLYPH[k.glyph];
            const gEl = h('div', 'glyph', el, `left:${GX - w}px;top:${Y - hh / 2 - 6}px;width:${w}px;height:${hh}px`);
            img(gEl, A(n), w, hh, 'left:0;top:0');
        }
        const line = h('div', 'mline', el, '', k.text);
        let sub = null;
        if (k.sub) sub = h('div', 'mline sub', el, 'font-size:17px', k.sub);
        return {k, el, line, sub};
    });
    return (lb, B) => {
        const sec = lb * BEAT;
        let cur = 0;
        cards.forEach((cd, i) => { if (B >= cd.k.at) cur = i; });
        cards.forEach((cd, i) => {
            const on = i === cur;
            cd.el.style.display = on ? 'block' : 'none';
            if (!on) return;
            const t = sec - b(cd.k.at - 56);
            const dx = -t * 7;
            cd.el.style.transform = `translateX(${dx}px)`;
            const w = cd.line.offsetWidth;
            if (cd.k.centre) {
                cd.line.style.left = `${960 - w / 2 - dx}px`;
                cd.line.style.top = `${(cd.sub ? Y - 26 : Y - 11)}px`;
                if (cd.sub) {
                    cd.sub.style.left = `${960 - cd.sub.offsetWidth / 2 - dx}px`;
                    cd.sub.style.top = `${Y + 14}px`;
                    const st = sec - b(cd.k.at + 0.75 - 56);
                    cd.sub.style.opacity = st >= 0 ? 1 : 0;
                }
            } else {
                cd.line.style.left = `${TX}px`;
                cd.line.style.top = `${Y - 11}px`;
            }
        });
    };
};

SH.black = root => () => {};

// ---- 10. the mark
SH.mark = root => {
    const bloom = h('div', 'abs', root, 'left:660px;top:240px;width:600px;height:600px;border-radius:50%;background:radial-gradient(closest-side, rgba(255,180,70,.22), rgba(255,150,60,.06) 60%, transparent)');
    const HW = 200, HH = 244;
    const gy = (133 + 24) / 156 * HH;
    const hx0 = 960 - (52 + 14) / 128 * HW;
    const GROUND = 600;
    const hero = h('div', 'hero', root, `left:${hx0}px;top:${GROUND - gy}px;width:${HW}px;height:${HH}px;transform-origin:50% ${gy}px;filter:drop-shadow(0 0 24px rgba(255,170,70,.3))`);
    const refl = h('div', 'abs', root, `left:${hx0}px;top:${GROUND - gy}px;width:${HW}px;height:${HH}px;transform-origin:50% ${gy}px;opacity:.14;filter:blur(2.5px);-webkit-mask-image:linear-gradient(0deg, transparent 0%, transparent ${100 - gy / HH * 100}%, #000 ${100 - gy / HH * 100 + 1}%, transparent 70%)`);
    const word = h('div', 'mline', root, 'font-size:20px;letter-spacing:.42em;color:#bdb6b8', 'NOODLE');
    const fade = h('div', 'fade', root);
    const M = T.MARK;
    return (lb, B) => {
        const sec = lb * BEAT;
        const t = sec - b(M.pop - M.from);
        const u = spring(t, 1.9, 0.33);
        const sq = wob(t - 0.05, 2.6, 4.5) * 0.12;
        const bl = blinkAt(sec + b(M.from), M.blinks);
        const svg = N.heroPose('upright', 'upright', 0, bl, {width: HW, height: HH});
        hero.innerHTML = svg; refl.innerHTML = svg;
        const s = Math.max(0, u);
        const tf = `scale(${s * (1 + sq)}, ${s * (1 - sq)}) rotate(${Math.sin(sec * 1.4) * 0.8}deg)`;
        hero.style.transform = tf; refl.style.transform = `scaleY(-1) ${tf}`;
        hero.style.opacity = refl.style.opacity = t > 0 ? '' : 0;
        refl.style.opacity = t > 0 ? 0.14 : 0;
        bloom.style.opacity = t > 0 ? clamp(u) * (0.8 + 0.4 * Math.exp(-t * 2.5)) : 0;
        bloom.style.transform = `scale(${0.7 + 0.3 * clamp(u)})`;
        const wt = sec - b(M.word - M.from);
        word.style.left = `${960 - word.offsetWidth / 2 + 10}px`;
        word.style.top = `${GROUND + 92}px`;
        word.style.opacity = E.quintOut(rem(wt, 0, 0.6));
        word.style.transform = `translateY(${(1 - E.expoOut(rem(wt, 0, 0.8))) * 12}px)`;
        fade.style.opacity = E.sineInOut(rem(B, M.fadeFrom, M.fadeTo - 0.3));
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
