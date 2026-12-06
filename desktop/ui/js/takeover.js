// The break itself, one window per monitor. ?kind=main gets the message, the countdown, water and
// the way out; kind=stretch gets Noodle at full length and something to do; kind=both is a single screen.
// Esc held for 3 seconds leaves. Other keys are not blocked, only teased.
import {act, emit, listen, param} from './bridge.js';
import {button, fill, h, noodle} from './dom.js';
import * as Copy from '../core/copy.js';
import {fmtDuration} from '../core/stats.js';
import {mmss} from '../core/look.js';

const ESC_HOLD_MS = 3000;
const RING_R = 113;
const RING_LEN = 2 * Math.PI * RING_R;
const kind = param('kind') ?? 'both';

const root = h('div', {class: `take ${kind}`});
document.body.append(root);

let built = false;
const el = {};

function buildMain(ctx) {
    const T = Copy.takeover;
    const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    ring.setAttribute('viewBox', '0 0 250 250');
    ring.innerHTML = `<circle cx="125" cy="125" r="${RING_R}" fill="none" stroke="rgba(26,8,20,.8)" stroke-width="14"/>
        <circle class="ring-arc" cx="125" cy="125" r="${RING_R}" fill="none" stroke="#7ef0c4" stroke-width="14" stroke-linecap="round" stroke-dasharray="${RING_LEN}"/>`;
    el.arc = ring.querySelector('.ring-arc');
    el.clock = h('div', {class: 'clock'});
    el.glasses = h('div', {class: 'glasses'});
    el.waterText = h('span', {class: 'watertext'});
    el.esc = h('div', {class: 'esc'});
    el.escText = h('div', {class: 'esc-text'});
    el.tease = h('div', {class: 'tease'});
    el.teaseText = h('div', {class: 'tease-text'});
    el.esc.append(h('div', {class: 'keycap'}, h('b', {text: 'Esc'}), h('div', {class: 'esc-track'}, h('div', {class: 'esc-fill'}))), el.escText);
    el.tease.append(noodle('knot', 62).el, el.teaseText);

    return h('div', {class: 'take-main'},
        h('div', {class: `kicker ${ctx.forced ? 'hot' : 'mint'}`, text: ctx.forced ? T.forcedKicker(ctx.lateMin) : T.chosenKicker}),
        h('div', {class: ctx.forced ? 'shout' : 'take-title', text: ctx.forced ? T.forcedTitle : T.chosenTitle}),
        h('div', {class: 'take-sub', text: ctx.owed ? T.owedSub : ctx.forced ? T.forcedSub : T.chosenSub}),
        h('div', {class: 'clockrow'},
            h('div', {class: 'ring'}, ring,
                h('div', {class: 'ring-text'}, el.clock, h('div', {class: 'clockcap', text: `of your ${ctx.cfg.moveMin} minutes`}))),
            h('div', {class: 'side'},
                h('div', {class: 'water'}, button(Copy.water[0], 'go', () => act('water')), el.glasses, el.waterText),
                h('div', {class: 'dim', text: Copy.water[1]}),
                el.esc)),
        el.tease);
}

function buildStretch(ctx, day) {
    const lines = Copy.pick(Copy.stretchHeadline, ctx.round);
    const portrait = innerHeight > innerWidth;
    const tall = noodle('tall', Math.round(innerHeight * (portrait ? 0.36 : 0.46)), {blink: false});
    el.steps = Copy.stretches.map((s, i) => {
        const row = h('div', {class: 'step'},
            h('span', {class: 'step-n', text: String(i + 1)}),
            h('span', {class: 'step-text', text: s.text}),
            h('span', {class: 'dim', text: s.sec ? `0:${String(s.sec).padStart(2, '0')}` : 'rest'}));
        return {row, sec: s.sec};
    });
    const tile = (big, cap) => h('div', {class: 'tile'}, h('div', {class: 'tile-big', text: big}), h('div', {class: 'tile-cap', text: cap}));
    return h('div', {class: 'stretch'},
        h('div', {class: 'stretch-top'},
            h('div', {class: 'stretch-words'},
                h('div', {class: 'stretch-line', text: lines[0]}),
                h('div', {class: 'stretch-line', text: lines[1]}),
                h('div', {class: 'stretch-line mint', text: lines[2]}),
                h('div', {class: 'take-sub', text: lines[3]})),
            tall.el),
        h('div', {class: 'steps'}, el.steps.map(s => s.row)),
        h('div', {class: 'tiles'},
            tile(fmtDuration(day.longestSitMs), "longest sit today. Don't beat it."),
            tile(day.streak === 1 ? '1 day' : `${day.streak} days`, day.streak > 0 ? 'streak. Stay up and it grows.' : 'streak. Today can start one.')));
}

function update(s) {
    const {v, day, takeover: ctx} = s;
    if (el.clock) {
        el.clock.textContent = mmss(v.breakLeftMs);
        el.arc.setAttribute('stroke-dashoffset', String(RING_LEN * (1 - v.breakLeftMs / v.breakTotalMs)));
        const done = 1 - v.breakLeftMs / v.breakTotalMs;
        const T = Copy.takeover;
        el.escText.textContent = done >= 0.5 ? T.escHalf : ctx.early ? T.escChosen : T.escForced(day.streak);
        el.esc.classList.toggle('holding', !!ctx.esc);
        if (el.water !== day.water) {
            el.water = day.water;
            fill(el.glasses, Array.from({length: day.waterGoal}, (_, i) => h('i', {class: i < day.water ? 'glass full' : 'glass'})));
            el.waterText.textContent = `${day.water} of ${day.waterGoal}`;
        }
        if (ctx.tease) {
            el.teaseText.textContent = ctx.tease.text;
            el.tease.classList.add('on');
        }
    }
    if (el.steps) {
        // walk down the stretch list as the break goes on
        const elapsed = (v.breakTotalMs - v.breakLeftMs) / 1000;
        let acc = 0, current = el.steps.length - 1;
        for (let i = 0; i < el.steps.length; i++) {
            acc += el.steps[i].sec;
            if (el.steps[i].sec && elapsed < acc) {
                current = i;
                break;
            }
        }
        el.steps.forEach((st, i) => {
            st.row.classList.toggle('done', i < current);
            st.row.classList.toggle('on', i === current);
        });
    }
}

listen('state', s => {
    if (!s.takeover || s.v?.mode !== 'break')
        return;
    if (!built) {
        built = true;
        if (kind !== 'stretch')
            root.append(buildMain(s.takeover));
        if (kind !== 'main')
            root.append(buildStretch(s.takeover, s.day));
    }
    update(s);
});

// ---- keyboard

let escTimer = 0;

function cancelEsc() {
    if (!escTimer)
        return;
    clearTimeout(escTimer);
    escTimer = 0;
    act('escUp');
}

addEventListener('keydown', e => {
    e.preventDefault();
    if (e.key === 'Escape') {
        if (!escTimer) {
            act('escDown');
            escTimer = setTimeout(() => {
                escTimer = 0;
                act('escUp');
                act('leaveBreak');
            }, ESC_HOLD_MS);
        }
        return;
    }
    if (!e.repeat && !['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'OS'].includes(e.key))
        act('key');
});
addEventListener('keyup', e => {
    if (e.key === 'Escape')
        cancelEsc();
});
addEventListener('blur', cancelEsc);

focus();
emit('hello');
