// The popover above the pill, as extension/lib/indicator.js draws it under the top bar item.
import {act, emit, invoke, listen} from './bridge.js';
import {autoFit, button, h, noodle} from './dom.js';
import {quipFor} from '../core/copy.js';
import {ceilMin} from '../core/look.js';

const ICONS = {
    alarm: 'M12 7v5l3 2M5 4 2 7m17-3 3 3M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z',
    skip: 'M5 5l9 7-9 7V5Zm13 0v14',
    phones: 'M4 15v-3a8 8 0 0 1 16 0v3M4 15h3v5H5a1 1 0 0 1-1-1v-4Zm16 0h-3v5h2a1 1 0 0 0 1-1v-4Z',
    stats: 'M3 12h4l3-7 4 14 3-7h4',
    gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.3l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2.2-1.3L14.3 3h-4l-.4 2.4a7.6 7.6 0 0 0-2.2 1.3l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.6l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2.2 1.3l.4 2.4h4l.4-2.4a7.6 7.6 0 0 0 2.2-1.3l2.4 1 2-3.4-2-1.6c.1-.4.1-.9.1-1.3Z',
};

function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.innerHTML = `<path d="${ICONS[name]}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
    return svg;
}

// Close first, then do it, like the GNOME menu.
function run(name, arg) {
    invoke('hide_popover');
    act(name, arg);
}

function open(name) {
    invoke('hide_popover');
    invoke('open_window', {name});
}

const big = noodle('upright', 104);
const kicker = h('div', {class: 'kicker'});
const title = h('div', {class: 'pop-title'});
const quip = h('div', {class: 'pop-quip'});

const track = h('div', {class: 'cycle-track'});
const move = h('div', {class: 'cycle-move'});
const fillBar = h('div', {class: 'cycle-fill'});
track.append(move, fillBar);
const cycle = h('div', {class: 'cycle'}, track);
const barLeft = h('span', {class: 'dim'});
const barRight = h('span', {class: 'dim'});

const tMoves = h('div', {class: 'tile-big'});
const tWater = h('div', {class: 'tile-big'});
const tStreak = h('div', {class: 'tile-big'});
const tile = (big2, caption, extra) => h('div', {class: 'tile'}, big2, h('div', {class: 'tile-cap'}, caption, extra));

const go = button("Break now, I'm standing", 'go', () => run('startBreak'));

const row = (ic, label, onClick) => {
    const t = h('span', {class: 'row-title', text: label});
    const hint = h('span', {class: 'dim'});
    const b = h('button', {class: 'row', onclick: onClick}, icon(ic), t, hint);
    return {b, t, hint};
};
const rSnooze = row('alarm', 'Snooze', () => run('snooze'));
const rSkip = row('skip', 'Skip this one', () => run('skip'));
const holdTitle = h('span', {class: 'row-title'});
const hold30 = button('30 min', 'chip', () => run('hold', 30));
const hold60 = button('60 min', 'chip', () => run('hold', 60));
const holdOff = button('Release', 'chip', () => run('releaseHold'));
const rHold = h('div', {class: 'row'}, icon('phones'), holdTitle, h('span', {class: 'chips'}, hold30, hold60, holdOff));
const rStats = row('stats', "Today's stats", () => open('stats'));
const rSettings = row('gear', 'Settings', () => open('settings'));

const root = h('div', {id: 'root', class: 'pop'},
    h('div', {class: 'pop-in'},
        h('div', {class: 'pop-head'}, big.el, h('div', {class: 'pop-headcol'}, kicker, title, quip)),
        h('div', {}, cycle, h('div', {class: 'cycle-labels'}, barLeft, barRight)),
        h('div', {class: 'tiles'},
            tile(tMoves, 'move breaks'),
            tile(tWater, 'glasses', button('+1', 'chip', () => act('water'))),
            tile(tStreak, 'streak')),
        go,
        h('div', {class: 'rows'}, rSnooze.b, rSkip.b, rHold, rStats.b, rSettings.b)));
document.body.append(root);
autoFit(root);

document.addEventListener('keydown', e => {
    if (e.key === 'Escape')
        invoke('hide_popover');
});

let eyeKey = '';
function drawCycle(v) {
    const c = v.cfg;
    const total = c.moveEveryMin + c.moveMin;
    move.style.width = `${100 * c.moveMin / total}%`;
    fillBar.style.width = `${100 * (v.progress ?? 0)}%`;
    const key = `${c.eyeEnabled}|${c.eyeEveryMin}|${total}`;
    if (key !== eyeKey) {
        eyeKey = key;
        for (const e of cycle.querySelectorAll('.cycle-eye'))
            e.remove();
        if (c.eyeEnabled) {
            for (let m = c.eyeEveryMin; m <= c.moveEveryMin - 1; m += c.eyeEveryMin)
                cycle.append(h('i', {class: 'cycle-eye', 'data-at': m / total, style: `left:${100 * m / total}%`}));
        }
    }
    for (const e of cycle.querySelectorAll('.cycle-eye'))
        e.classList.toggle('done', Number(e.dataset.at) <= (v.progress ?? 0));
}

listen('state', s => {
    const {v, day, pill} = s;
    if (!v)
        return;
    big.setPose(pill.pose);
    quip.textContent = quipFor(pill.quip, Math.floor(v.now / 600000));
    kicker.textContent = pill.kicker;
    title.textContent = pill.title;

    drawCycle(v);
    barLeft.textContent = v.cfg.eyeEnabled ? `eyes every ${v.cfg.eyeEveryMin} min` : 'eye breaks off';
    barRight.textContent = `move, ${v.cfg.moveMin} min`;

    tMoves.textContent = day.total > 0 ? `${day.taken} of ${day.total}` : 'none yet';
    tWater.textContent = `${day.water} of ${day.waterGoal}`;
    tStreak.textContent = day.streak === 1 ? '1 day' : `${day.streak} days`;

    const due = v.mode === 'work' && v.leftMs <= 0 && !v.heldDue;
    go.hidden = v.mode !== 'work';
    go.textContent = due ? "Start the break, I'm standing" : "Break now, I'm standing";
    rSnooze.b.hidden = !v.canSnooze;
    rSnooze.t.textContent = `Snooze ${v.cfg.snoozeMin} min`;
    rSnooze.hint.textContent = `${v.snoozesLeft} left this break`;
    rSkip.b.hidden = !(due && !v.snoozedUntil);
    rSkip.hint.textContent = 'goes on your record';

    const holding = v.holdLeftMs > 0;
    rHold.hidden = !(v.mode === 'work' && (holding || v.canHold));
    holdTitle.textContent = holding ? `Holding for ${ceilMin(v.holdLeftMs)} more min` : "Hold, I'm in a meeting";
    hold30.hidden = hold60.hidden = holding;
    holdOff.hidden = !holding;
});

emit('hello');
