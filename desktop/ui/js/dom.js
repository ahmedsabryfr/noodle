// Small helpers so the window code reads as layout.
import {invoke} from './bridge.js';

// h('div', {class: 'x', text: 'hi', onclick: fn}, child, child...)
export function h(tag, props = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
        if (v === undefined || v === null || v === false)
            continue;
        if (k === 'class')
            el.className = v;
        else if (k === 'text')
            el.textContent = v;
        else if (k === 'style')
            el.style.cssText = v;
        else if (k.startsWith('on'))
            el.addEventListener(k.slice(2), v);
        else
            el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) {
        if (kid !== null && kid !== undefined && kid !== false)
            el.append(kid);
    }
    return el;
}

export function button(text, cls, onClick) {
    return h('button', {class: `btn ${cls}`, text, onclick: onClick});
}

// Replace the children of el.
export function fill(el, ...kids) {
    el.replaceChildren(...kids.flat().filter(k => k !== null && k !== undefined && k !== false));
}

export const asset = name => `core/assets/${name}.svg`;

const BLINKS = ['upright', 'lean', 'slump', 'question', 'knot', 'held', 'peek'];

// Noodle as an <img>. Blinks every few seconds, breathes through CSS.
export function noodle(pose, height, {blink = true, breathe = true, cls = ''} = {}) {
    const img = h('img', {class: `noodle ${breathe ? 'breathe' : ''} ${cls}`, alt: '', draggable: 'false', style: `height:${height}px`});
    const n = {
        el: img,
        pose: null,
        setPose(p) {
            if (p === n.pose)
                return;
            n.pose = p;
            img.src = asset(p);
            img.classList.toggle('fast', p === 'knot');
        },
    };
    n.setPose(pose);
    if (blink) {
        const tick = () => {
            if (!img.isConnected)
                return;
            if (BLINKS.includes(n.pose)) {
                const open = n.pose;
                img.src = asset(`${open}-blink`);
                setTimeout(() => {
                    if (n.pose === open)
                        img.src = asset(open);
                }, 130);
            }
            setTimeout(tick, 3200 + Math.random() * 2600);
        };
        setTimeout(tick, 3200 + Math.random() * 2600);
    }
    return n;
}

// Tell the native side how big this window's content is, whenever it changes.
// The native side sizes the window to it and puts it in its place.
export function autoFit(el) {
    let last = '';
    const send = () => {
        const r = el.getBoundingClientRect();
        const w = Math.ceil(r.width), hgt = Math.ceil(r.height);
        const key = `${w}x${hgt}`;
        if (key === last || w === 0 || hgt === 0)
            return;
        last = key;
        invoke('fit', {w, h: hgt});
    };
    new ResizeObserver(send).observe(el);
    return send;
}
