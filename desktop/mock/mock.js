// The mock desktop plays the native side (src-tauri/) for the web side, in an ordinary browser.
// Monitors are divs, windows are iframes, the sensors and the clock are the controls at the top.
// It answers the same commands and sends the same events as the Rust code, see desktop/README.md.
// Window placement follows src-tauri/src/shell.rs.

const params = new URLSearchParams(location.search);
const TOP = 100; // height of the control strip
const MONITORS = [
    {name: 'Primary 1440x900', x: 0, y: 0, w: 1440, h: 900, work: {x: 0, y: 0, w: 1440, h: 852}},
    {name: 'Second 1280x800', x: 1440, y: 0, w: 1280, h: 800, work: {x: 1440, y: 0, w: 1280, h: 800}},
].slice(0, Number(params.get('monitors') ?? 2));
const Z = {glow: 10, alert: 20, card: 30, pill: 40, popover: 50, take: 60};

const desk = document.getElementById('desk');
const $ = id => document.getElementById(id);

const native = {
    offset: 0,
    locked: false,
    docs: {log: null, state: null, settings: null},
    wins: new Map(),         // label -> {el, frame, role, m, w, h, visible}
    listeners: [],           // {label, name, fn, win}
    want: {},
    gray: false,
    pillPos: null,
    popoverHiddenAt: 0,
    lastState: null,
    log: [],
};
window.__noodleMock = native;

// ---- what a window sees: the same four calls as bridge.js gets from Tauri

native.port = (label, win) => ({
    invoke: (cmd, args = {}) => new Promise((resolve, reject) => {
        queueMicrotask(() => {
            try {
                const out = commands[cmd] ? commands[cmd](label, args) : reject(new Error(`mock: no command ${cmd}`));
                resolve(out === undefined ? null : win.JSON.parse(JSON.stringify(out)));
            } catch (e) {
                reject(e);
            }
        });
    }),
    emit: (name, data) => queueMicrotask(() => deliver(name, JSON.stringify(data ?? {}))),
    listen: (name, fn) => {
        const l = {label, name, fn, win};
        native.listeners.push(l);
        return Promise.resolve(() => native.listeners.splice(native.listeners.indexOf(l), 1));
    },
    now: () => Date.now() + native.offset,
});

// json in, a fresh copy per window, made in that window's own realm
function deliver(name, json, onlyLabel = null) {
    for (const l of [...native.listeners]) {
        if (l.name !== name || (onlyLabel && l.label !== onlyLabel))
            continue;
        try {
            l.fn(l.win.JSON.parse(json));
        } catch (e) {
            console.error(`mock: ${l.label} failed on ${name}`, e);
        }
    }
    if (name === 'state')
        native.lastState = JSON.parse(json);
}

const emitTo = (label, name, data) => deliver(name, JSON.stringify(data ?? {}), label);
const emitAll = (name, data) => deliver(name, JSON.stringify(data ?? {}));

// ---- monitors, taskbar, tray

function buildDesk() {
    const width = Math.max(...MONITORS.map(m => m.x + m.w));
    const height = Math.max(...MONITORS.map(m => m.y + m.h));
    desk.style.width = `${width}px`;
    desk.style.height = `${height}px`;
    MONITORS.forEach((m, i) => {
        const el = document.createElement('div');
        el.className = 'monitor';
        el.dataset.monitor = i;
        el.style.cssText = `left:${m.x}px;top:${m.y}px;width:${m.w}px;height:${m.h}px`;
        el.innerHTML = `<div class="name">${m.name}</div><div class="fake-app">typing...</div>`;
        if (i === 0)
            el.insertAdjacentHTML('beforeend', '<div class="taskbar"><span id="tray-tip"></span><canvas id="tray" width="32" height="32" title="Noodle"></canvas><span>12:00</span></div>');
        desk.append(el);
    });
    $('tray').addEventListener('click', () => commands.toggle_popover('tray'));
    $('tray').addEventListener('contextmenu', e => {
        e.preventDefault();
        trayMenu();
    });
}

// the same items as src-tauri/src/tray.rs
const TRAY_ITEMS = [
    ['break', 'Take a break now'], ['hold30', 'Hold for 30 min'], ['hold60', 'Hold for 60 min'], ['release', 'Release the hold'],
    ['settings', 'Settings'], ['stats', "Today's stats"], ['quit', 'Quit Noodle'],
];

function trayMenu() {
    $('tray-menu')?.remove();
    const menu = document.createElement('div');
    menu.id = 'tray-menu';
    const r = $('tray').getBoundingClientRect();
    menu.style.cssText = `right:${innerWidth - r.right}px;bottom:${innerHeight - r.top + 4}px;position:fixed`;
    for (const [id, text] of TRAY_ITEMS) {
        const b = document.createElement('button');
        b.textContent = text;
        b.dataset.item = id;
        b.onclick = () => {
            menu.remove();
            onTrayItem(id);
        };
        menu.append(b);
    }
    document.body.append(menu);
    setTimeout(() => addEventListener('click', () => menu.remove(), {once: true}));
}

function onTrayItem(id) {
    const action = name => emitTo('brain', 'action', {name, arg: null});
    switch (id) {
    case 'break': action('startBreak'); break;
    case 'hold30': emitTo('brain', 'action', {name: 'hold', arg: 30}); break;
    case 'hold60': emitTo('brain', 'action', {name: 'hold', arg: 60}); break;
    case 'release': action('releaseHold'); break;
    case 'settings': case 'stats': commands.open_window('tray', {name: id}); break;
    case 'quit': emitTo('brain', 'quit', {}); note('quit asked; a real app exits here'); break;
    }
}

// ---- windows

function create(label, role, {m = 0, extra = '', full = false, through = false} = {}) {
    if (native.wins.has(label))
        return native.wins.get(label);
    const el = document.createElement('iframe');
    el.className = `win ${through ? 'through' : ''}`;
    el.dataset.label = label;
    el.src = `/index.html?w=${role}&label=${label}${extra}`;
    el.style.zIndex = Z[role] ?? 1;
    el.setAttribute('allowtransparency', 'true');
    const w = {el, role, m, w: 10, h: 10, visible: false, full};
    native.wins.set(label, w);
    desk.append(el);
    if (full) {
        const mon = MONITORS[m];
        Object.assign(w, {w: mon.w, h: mon.h});
        setRect(w, mon.x, mon.y);
        show(w);
    } else {
        hide(w);
    }
    return w;
}

function destroy(label) {
    const w = native.wins.get(label);
    if (!w)
        return;
    native.listeners = native.listeners.filter(l => l.label !== label);
    (w.frame ?? w.el).remove();
    native.wins.delete(label);
}

function setRect(w, x, y) {
    Object.assign(w, {x, y});
    Object.assign(w.el.style, {left: `${x}px`, top: `${y}px`, width: `${w.w}px`, height: `${w.h}px`});
}

function show(w) {
    w.visible = true;
    w.el.style.visibility = 'visible';
}

function hide(w) {
    w.visible = false;
    w.el.style.visibility = 'hidden';
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));

function pillRect() {
    const p = native.wins.get('pill');
    return {x: p.x, y: p.y, w: p.w, h: p.h};
}

function monitorAt(x, y) {
    return MONITORS.findIndex(m => x >= m.x && x < m.x + m.w && y >= m.y && y < m.y + m.h);
}

// above the pill, right edges lined up, kept inside the pill's monitor
function abovePill(w, gap) {
    const p = pillRect();
    const mon = MONITORS[Math.max(0, monitorAt(p.x, p.y))].work;
    let y = p.y - w.h - gap;
    if (y < mon.y)
        y = p.y + p.h + gap;
    return [clamp(p.x + p.w - w.w, mon.x, mon.x + mon.w - w.w), clamp(y, mon.y, mon.y + mon.h - w.h)];
}

function place(label, w) {
    if (label === 'pill') {
        const wa = MONITORS[0].work;
        const [x, y] = native.pillPos ?? [wa.x + wa.w - w.w - 12, wa.y + wa.h - w.h - 12];
        return setRect(w, x, y);
    }
    if (label === 'popover')
        return setRect(w, ...abovePill(w, 4));
    if (label === 'card')
        return setRect(w, ...abovePill(w, 0));
    if (w.role === 'alert') {
        const mon = MONITORS[w.m];
        if (native.want.alert === 'pressure')
            return setRect(w, mon.x + Math.round((mon.w - w.w) / 2), mon.y + Math.round((mon.h - w.h) / 2) - 40);
        const p = pillRect();
        const bottom = monitorAt(p.x, p.y) === w.m ? p.y : mon.work.y + mon.work.h;
        return setRect(w, mon.work.x + mon.work.w - w.w - 8, bottom - w.h - 8);
    }
}

// ---- commands, as in src-tauri/src/main.rs

const commands = {
    load: () => ({...native.docs}),

    write_doc: (_l, {name, data}) => {
        native.docs[name] = JSON.parse(JSON.stringify(data));
    },

    save_settings: (_l, {settings}) => {
        native.docs.settings = JSON.parse(JSON.stringify(settings));
        emitAll('settings', native.docs.settings);
    },

    surfaces: (_l, {want}) => {
        const was = native.want;
        native.want = want;
        // the small card above the pill; a toast lets clicks through
        if (want.card) {
            const w = create('card', 'card');
            w.el.classList.toggle('through', want.card === 'toast');
        } else {
            destroy('card');
        }
        MONITORS.forEach((m, i) => {
            if (want.alert) {
                const w = create(`alert-${i}`, 'alert', {m: i});
                if (was.alert && was.alert !== want.alert)
                    place(`alert-${i}`, w);
            } else {
                destroy(`alert-${i}`);
            }
            if (want.glow)
                create(`glow-${i}`, 'glow', {m: i, full: true, through: true});
            else
                destroy(`glow-${i}`);
            if (want.takeover) {
                const kind = MONITORS.length === 1 ? 'both' : i === 0 ? 'main' : 'stretch';
                create(`take-${i}`, 'take', {m: i, full: true, extra: `&kind=${kind}`});
            } else {
                destroy(`take-${i}`);
            }
        });
        if (want.takeover)
            native.wins.get('take-0').el.focus();
        native.gray = !!want.gray;
        desk.classList.toggle('gray', native.gray);
        status();
    },

    fit: (label, {w: width, h: height}) => {
        const w = native.wins.get(label);
        if (!w || w.full || w.frame)
            return;
        Object.assign(w, {w: width, h: height});
        place(label, w);
        if (label !== 'popover')
            show(w);
    },

    toggle_popover: () => {
        const w = native.wins.get('popover');
        if (w.visible) {
            hide(w);
            return;
        }
        // the click that took focus away from the popover should not reopen it
        if (Date.now() - native.popoverHiddenAt < 250)
            return;
        place('popover', w);
        show(w);
        w.el.focus();
    },

    hide_popover: () => {
        const w = native.wins.get('popover');
        if (w.visible) {
            hide(w);
            native.popoverHiddenAt = Date.now();
        }
    },

    open_window: (_l, {name}) => {
        if (native.wins.has(name)) {
            native.wins.get(name).el.focus();
            return;
        }
        const frame = document.createElement('div');
        frame.className = 'frame';
        frame.dataset.window = name;
        frame.style.cssText = `left:${name === 'stats' ? 300 : 240}px;top:40px;width:760px;height:780px`;
        frame.innerHTML = `<div class="bar"><span>${name === 'stats' ? "Noodle · today's stats" : 'Noodle settings'}</span><button title="Close">×</button></div>`;
        const el = document.createElement('iframe');
        el.dataset.label = name;
        el.src = `/index.html?w=${name}&label=${name}`;
        frame.append(el);
        frame.querySelector('button').onclick = () => destroy(name);
        desk.append(frame);
        native.wins.set(name, {el, frame, role: name, visible: true});
    },

    drag_pill: () => {
        // The OS moves the window in the real app. Here the pill's own frame keeps the mouse
        // until the button comes up, so follow it there.
        const w = native.wins.get('pill');
        const inner = w.el.contentWindow;
        let grab = null; // where in the pill the mouse holds it
        const move = e => {
            grab ??= [e.clientX, e.clientY];
            native.pillPos = [Math.round(w.x + e.clientX - grab[0]), Math.round(w.y + e.clientY - grab[1])];
            place('pill', w);
        };
        const up = () => {
            inner.removeEventListener('pointermove', move);
            inner.removeEventListener('pointerup', up);
        };
        inner.addEventListener('pointermove', move);
        inner.addEventListener('pointerup', up);
    },

    set_tray: (_l, {tooltip, icon}) => {
        $('tray').title = tooltip;
        $('tray-tip').textContent = tooltip;
        if (icon) {
            const ctx = $('tray').getContext('2d');
            ctx.putImageData(new ImageData(new Uint8ClampedArray(icon.rgba), icon.w, icon.h), 0, 0);
        }
    },

    sound: (_l, {name}) => note(`sound ${name}`),
};

// ---- the clock and the sensors

function sense() {
    return {
        reasons: [...document.querySelectorAll('[data-reason]:checked')].map(c => c.dataset.reason),
        idleMs: Number($('idle').value) * 1000,
    };
}

function tick() {
    if (!native.locked)
        emitTo('brain', 'tick', sense());
}

// Move the clock forward in steps, so every level in between gets its turn (as the GNOME warp does).
native.warp = (seconds, step = 20) => {
    let left = seconds * 1000;
    while (left > 0) {
        const d = Math.min(step * 1000, left);
        native.offset += d;
        left -= d;
        tick();
    }
    clock();
};

native.lock = () => {
    native.locked = true;
    emitTo('brain', 'lock', {});
    $('lock').disabled = true;
    $('unlock').disabled = false;
};

native.unlock = () => {
    native.locked = false;
    emitTo('brain', 'unlock', {});
    $('lock').disabled = false;
    $('unlock').disabled = true;
};

function clock() {
    const t = new Date(Date.now() + native.offset);
    $('clock').textContent = `${t.toLocaleTimeString()} (+${Math.round(native.offset / 60000)} min)`;
}

function note(text) {
    native.log.push(text);
    status();
}

function status() {
    $('status').textContent = `surfaces ${JSON.stringify(native.want)} · grey ${native.gray} · ${native.log.slice(-3).join(' · ')}`;
}

// A believable week, like tests/seed-log.mjs does for GNOME.
native.seed = () => {
    const MIN = 60000;
    const key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const days = {};
    const now = Date.now() + native.offset;
    [[5, 0], [4, 1], [6, 0], [3, 3], [5, 1], [6, 1]].forEach((p, i) => {
        const d = new Date(now);
        d.setDate(d.getDate() - (6 - i));
        d.setHours(9, 30, 0, 0);
        const events = [];
        let t = d.getTime();
        for (let k = 0; k < p[0] + p[1]; k++) {
            const skipped = k >= p[0];
            events.push({type: 'sit', start: t, end: t + (skipped ? 110 : 52) * MIN});
            t += (skipped ? 110 : 52) * MIN;
            events.push({type: 'move', t, result: skipped ? 'skipped' : 'taken', counted: true, snoozes: k % 3 === 1 ? 1 : 0});
            t += 5 * MIN;
        }
        days[key(d)] = {events, water: 3 + (i % 4)};
    });
    native.docs.log = {days};
    // the brain keeps its own copy of the log: restart it like an unlock does
    native.lock();
    native.unlock();
    note('seeded a week');
};

// ---- start

function start() {
    buildDesk();
    create('brain', 'brain');
    native.wins.get('brain').el.style.display = 'none';
    create('pill', 'pill');
    create('popover', 'popover');

    for (const b of document.querySelectorAll('[data-warp]'))
        b.onclick = () => native.warp(Number(b.dataset.warp));
    $('warp').onclick = () => native.warp(Number($('warp-min').value) * 60);
    $('to-due').onclick = () => native.warp(Math.max(1, Math.ceil((native.lastState?.v?.leftMs ?? 0) / 1000) + 1));
    $('lock').onclick = native.lock;
    $('unlock').onclick = native.unlock;
    $('seed').onclick = native.seed;
    $('reset').onclick = () => location.reload();

    // a click anywhere on the desktop takes focus away from the popover, as on Windows
    desk.addEventListener('pointerdown', e => {
        if (!e.target.closest('iframe') && e.target.id !== 'tray')
            commands.hide_popover();
    });
    setInterval(() => {
        tick();
        clock();
    }, 1000);
    clock();
    status();
}

start();
