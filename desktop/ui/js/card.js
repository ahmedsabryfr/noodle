// The small card above the pill: the nudge, the eye break, the one-liners after a break.
// None of them block anything. The toast is click-through, the native side sees to that.
import {act, emit, listen} from './bridge.js';
import {autoFit, button, fill, h, noodle} from './dom.js';

const root = h('div', {id: 'root'});
document.body.append(root);
autoFit(root);

let shownId = null;
let count = null;

function nudge(c) {
    const peek = noodle('peek', 124, {breathe: false});
    const btns = h('div', {class: 'btns'}, button('Start break', 'go', () => act('startBreak')));
    if (c.snooze)
        btns.append(button(c.snooze, 'ghost', () => act('snooze')));
    const fuse = h('div', {class: 'fuse', style: `animation-duration:${c.seconds}s`});
    return h('div', {class: 'nudge'}, peek.el,
        h('div', {class: 'card'},
            h('div', {class: 'card-title', text: c.title}),
            h('div', {class: 'card-body', text: c.body}),
            btns, fuse));
}

function toast(c) {
    const n = noodle(c.pose, 86);
    count = c.countdown ? h('div', {class: 'toast-count'}) : null;
    return h('div', {class: 'toast'},
        h('div', {class: 'card'}, n.el,
            h('div', {class: 'toast-col'},
                h('div', {class: 'card-title', text: c.title}),
                c.body && h('div', {class: 'card-body', text: c.body}),
                count)));
}

listen('state', s => {
    const c = s.card;
    if (!c) {
        shownId = null;
        fill(root);
        return;
    }
    if (c.id !== shownId) {
        shownId = c.id;
        fill(root, c.kind === 'nudge' ? nudge(c) : toast(c));
        document.documentElement.dataset.card = c.kind;
    }
    if (count) {
        const left = Math.ceil((c.until - s.now) / 1000) - 1;
        count.textContent = left > 0 ? `${left} s` : 'Done. Back to it.';
    }
});

emit('hello');
