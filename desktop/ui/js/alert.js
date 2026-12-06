// One per monitor: the nag card in the corner, then the pressure card in the middle.
import {act, emit, listen} from './bridge.js';
import {autoFit, button, fill, h, noodle} from './dom.js';

const root = h('div', {id: 'root'});
document.body.append(root);
autoFit(root);

let shownId = null;
let counter = null;

function nag(a) {
    const knot = noodle('knot', 150);
    const btns = h('div', {class: 'btns'}, button('Start break', 'go', () => act('startBreak')));
    if (a.snooze)
        btns.append(button(a.snooze, 'ghost', () => act('snooze')));
    btns.append(button('Skip', 'bad', () => act('skip')));
    return h('div', {class: 'nag'},
        h('div', {class: 'card'}, knot.el,
            h('div', {class: 'nag-col'},
                h('div', {class: 'kicker hot', text: a.kicker}),
                h('div', {class: 'card-title big', text: a.title}),
                h('div', {class: 'card-body', text: a.body}),
                btns)));
}

function pressure(a) {
    const drape = noodle('drape', 104, {blink: false, breathe: false});
    counter = h('div', {class: 'counter'});
    // Noodle goes after the card so he lies across its top edge
    return h('div', {class: 'press'},
        h('div', {class: 'card'},
            h('div', {class: 'kicker hot', text: a.kicker}),
            h('div', {class: 'loud', text: a.title}),
            h('div', {class: 'card-body', text: a.body}),
            counter,
            h('div', {class: 'btns'},
                button('Start break', 'go', () => act('startBreak')),
                button(a.skip, 'bad', () => act('skip')))),
        drape.el);
}

listen('state', s => {
    const a = s.alert;
    if (!a) {
        shownId = null;
        counter = null;
        fill(root);
        return;
    }
    if (a.id !== shownId) {
        shownId = a.id;
        counter = null;
        fill(root, a.kind === 'nag' ? nag(a) : pressure(a));
    }
    if (counter)
        counter.textContent = a.counter;
});

emit('hello');
