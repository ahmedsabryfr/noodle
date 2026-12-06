// The floating pill above the taskbar: Noodle and the minutes left. Windows has no top bar text,
// so this is where Noodle lives. Click opens the popover, drag moves him.
import {emit, invoke, listen} from './bridge.js';
import {autoFit, h, noodle} from './dom.js';

const CLASSES = ['fresh', 'warn', 'due', 'late', 'held', 'brk'];
const DRAG_PX = 4;

const mini = noodle('mini-upright', 30, {blink: false, breathe: false});
const text = h('span', {class: 'pill-text', text: '…'});
const pill = h('div', {class: 'pill fresh', role: 'button', tabindex: '0', title: 'Noodle'}, mini.el, text);
const root = h('div', {id: 'root', class: 'pill-wrap'}, pill);
document.body.append(root);
autoFit(root);

// A press that moves is a drag, a press that doesn't is a click.
let down = null;
pill.addEventListener('pointerdown', e => {
    if (e.button !== 0)
        return;
    down = {x: e.screenX, y: e.screenY};
    pill.setPointerCapture(e.pointerId);
});
pill.addEventListener('pointermove', e => {
    if (down && Math.hypot(e.screenX - down.x, e.screenY - down.y) > DRAG_PX) {
        down = null;
        pill.releasePointerCapture(e.pointerId);
        invoke('drag_pill');
    }
});
pill.addEventListener('pointerup', () => {
    if (down)
        invoke('toggle_popover');
    down = null;
});
pill.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ')
        invoke('toggle_popover');
});

let wiggled = 0;
listen('state', s => {
    if (!s.pill) {
        text.textContent = 'locked';
        return;
    }
    const p = s.pill;
    if (p.wiggle && p.wiggle !== wiggled) {
        // the posture reminder: stand up straight for a moment, then shimmy
        wiggled = p.wiggle;
        pill.dataset.wiggles = Number(pill.dataset.wiggles ?? 0) + 1;
        mini.setPose('mini-upright');
        pill.classList.remove('wiggle');
        void pill.offsetWidth;
        pill.classList.add('wiggle');
    }
    if (!p.wiggle) {
        pill.classList.remove('wiggle');
        mini.setPose(`mini-${p.pose}`);
    }
    text.textContent = p.text;
    pill.title = `${p.kicker}\n${p.title.replace('\n', ' ')}`;
    for (const c of CLASSES)
        pill.classList.toggle(c, c === p.cls);
});

emit('hello');
