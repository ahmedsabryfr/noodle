// The brain: a hidden window that runs core/ as shipped and decides what is on screen.
// The native side sends a tick every second with what the sensors saw. The brain ticks the core,
// works out which surfaces should be up, broadcasts one `state` to every window, and asks the
// native side to open or close windows. The other windows only draw `state` and send `action`s.
import {App} from '../core/app.js';
import {Level} from '../core/engine.js';
import * as Copy from '../core/copy.js';
import {barState, headline, mmss} from '../core/look.js';
import * as bridge from './bridge.js';
import {engineConfig, normalize} from './settings-schema.js';
import {trayIcon} from './tray-icon.js';

const NUDGE_MS = 20000;
const WIGGLE_MS = 1400;

let docs = {};
let settings = normalize({});
let app = null;
let sensed = {reasons: [], idleMs: 0};
let ui = freshUi();
let lastWant = '';
let lastTray = '';

function freshUi() {
    return {
        shown: 0,          // ladder level on screen
        dismissed: 0,      // ladder level the user let time out
        round: 0,          // which line of copy, moves on with every break
        nudge: null,
        alert: null,
        toast: null,
        takeover: null,
        wiggleAt: 0,
        keys: 0,
        teaseIdx: 0,
        tease: null,
        esc: false,
    };
}

// ---- the platform contract for core/app.js

// The core reads synchronously, so the two documents are loaded once and kept here.
const storage = {
    read: name => docs[name] ? JSON.parse(JSON.stringify(docs[name])) : null,
    write: (name, data) => {
        docs[name] = data;
        bridge.invoke('write_doc', {name, data});
    },
};

const sense = () => ({
    quietReasons: sensed.reasons.filter(r => settings[`pause-on-${r}`]),
    idleMs: sensed.idleMs,
});

// ---- life cycle

function boot() {
    ui = {...freshUi(), round: ui.round};
    app = new App({
        storage, sense, clock: bridge.now,
        config: engineConfig(settings), waterGoal: settings['water-goal'],
    });
    app.connect(onApp);
    // Back within minutes of a lock in the middle of a break: start() reopens it.
    app.start();
}

// The screen locked. Same as the GNOME extension being disabled: save and step aside.
// Unlocking boots a fresh App, which counts a lock of 5 minutes or more as a break.
function shutdown() {
    app?.stop();
    app = null;
    ui = {...freshUi(), round: ui.round};
    publish();
}

async function main() {
    const loaded = await bridge.invoke('load') ?? {};
    docs = {log: loaded.log ?? null, state: loaded.state ?? null};
    settings = normalize(loaded.settings);

    bridge.listen('tick', s => {
        sensed = {reasons: s.reasons ?? [], idleMs: s.idleMs ?? 0};
        app?.tick();
    });
    bridge.listen('lock', () => shutdown());
    bridge.listen('unlock', () => {
        if (!app)
            boot();
    });
    bridge.listen('settings', s => {
        settings = normalize(s);
        if (app) {
            app.setConfig(engineConfig(settings));
            app.waterGoal = settings['water-goal'];
            app.refresh();
        }
    });
    bridge.listen('action', a => onAction(a.name, a.arg));
    bridge.listen('hello', () => publish(true));
    bridge.listen('quit', () => app?.stop());

    boot();
}

// ---- what the core says

function onApp(name, data) {
    switch (name) {
    case 'update':
        render();
        break;
    case 'eye':
        if (ui.shown < Level.NAG) {
            const c = Copy.pick(Copy.eye, Math.floor(bridge.now() / 60000));
            toast('question', c.title, c.body, data.seconds, true);
        }
        break;
    case 'posture':
        ui.wiggleAt = bridge.now();
        break;
    case 'break-start':
        hideLadder();
        ui.toast = null;
        ui.keys = 0;
        ui.tease = null;
        ui.esc = false;
        ui.takeover = {...data, cfg: app.engine.cfg, round: Math.floor(bridge.now() / 60000)};
        if (data.forced)
            sound('complete');
        break;
    case 'fold':
        ui.takeover = null;
        break;
    case 'break-end': {
        const seed = bridge.now() / 1000;
        ui.takeover = null;
        hideLadder();
        ui.round++;
        if (data.result === 'taken')
            toast('stretch', Copy.pick(Copy.ended.taken, seed), null, 5);
        else if (data.result === 'skipped')
            toast('puddle', Copy.pick(Copy.ended.skipped, seed), null, 5);
        break;
    }
    case 'welcome-back':
        toast('stretch', Copy.ended.away[0], null, 5);
        break;
    }
}

// ---- what the windows ask for

function onAction(name, arg) {
    if (!app)
        return;
    switch (name) {
    case 'startBreak': case 'snooze': case 'skip': case 'releaseHold': case 'leaveBreak':
        app[name]();
        break;
    case 'hold':
        app.hold(Number(arg) || 30);
        break;
    case 'water':
        app.water();
        break;
    case 'key':
        // typing during a break gets a comment now and then
        ui.keys++;
        if (ui.keys === 3 || (ui.keys > 3 && ui.keys % 12 === 0)) {
            const line = Copy.tease[ui.teaseIdx++ % Copy.tease.length](ui.keys);
            ui.tease = {text: Copy.fill(line, app.engine.cfg), at: bridge.now()};
        }
        publish();
        break;
    case 'escDown':
    case 'escUp':
        ui.esc = name === 'escDown';
        publish();
        break;
    }
}

// ---- the ladder, as extension/lib/cards.js does it

function hideLadder() {
    ui.shown = 0;
    ui.nudge = null;
    ui.alert = null;
}

function toast(pose, title, body, seconds, countdown = false) {
    const now = bridge.now();
    ui.toast = {kind: 'toast', id: now, pose, title, body, countdown, seconds, until: now + (seconds + 1) * 1000};
}

function syncLadder(v, day) {
    let want = 0;
    if (v.mode === 'work' && !v.heldDue && !v.away && v.level >= Level.NUDGE)
        want = v.level;
    if (want === 0)
        ui.dismissed = 0;
    if (want === ui.dismissed)
        want = 0;

    if (want !== ui.shown) {
        hideLadder();
        if (want)
            ui.toast = null;
        ui.shown = want;
        if (want === Level.NUDGE)
            ui.nudge = nudgeCard(v);
        else if (want === Level.NAG)
            ui.alert = nagCard(v);
        else if (want === Level.PRESSURE)
            ui.alert = pressureCard(v, day);
        if (want >= Level.NAG)
            sound('dialog-warning');
    }
    // Left alone for 20 seconds, the nudge goes away and counts as ignored.
    if (ui.shown === Level.NUDGE && v.now >= ui.nudge.until) {
        ui.dismissed = Level.NUDGE;
        hideLadder();
    }
    if (ui.shown === Level.PRESSURE)
        ui.alert.counter = v.takeoverInMs === undefined ? 'No takeover set. Just this, forever.' : `Takeover in ${mmss(v.takeoverInMs)}`;
}

function nudgeCard(v) {
    const c = Copy.pick(v.debt ? Copy.owe : Copy.nudge, ui.round);
    const used = v.cfg.maxSnoozes - v.snoozesLeft + 1;
    return {
        kind: 'nudge', id: v.now, until: v.now + NUDGE_MS, seconds: NUDGE_MS / 1000,
        title: c.title, body: Copy.fill(c.body, v.cfg),
        snooze: v.canSnooze ? `${v.cfg.snoozeMin} more min  ·  ${used} of ${v.cfg.maxSnoozes}` : null,
    };
}

function nagCard(v) {
    const c = Copy.pick(Copy.nag, ui.round);
    return {
        kind: 'nag', id: v.now,
        kicker: `SECOND NOTICE · ${Math.max(1, Math.floor(v.overdueMs / 60000))} MIN OVERDUE`,
        title: c.title, body: c.body,
        snooze: v.canSnooze ? `Last ${v.cfg.snoozeMin} min` : null,
    };
}

function pressureCard(v, day) {
    const c = Copy.pick(Copy.pressure, ui.round);
    return {
        kind: 'pressure', id: v.now,
        kicker: `LEVEL 4 OF 5 · ${Math.floor(v.overdueMs / 60000)} MIN OVERDUE`,
        title: c.title, body: c.body, counter: '',
        skip: day.streak > 1 ? `Skip, costs your ${day.streak} day streak` : 'Skip, goes on your record',
    };
}

function sound(name) {
    if (settings.sounds)
        bridge.invoke('sound', {name});
}

// ---- out to the windows

function render() {
    const v = app.view();
    syncLadder(v, app.day());
    if (ui.toast && v.now >= ui.toast.until)
        ui.toast = null;
    publish();
}

function publish(force = false) {
    const v = app?.view() ?? null;
    const day = app?.day() ?? null;
    const now = bridge.now();
    let pill = null;
    if (v) {
        const b = barState(v);
        pill = {...b, cls: v.ceiling ? 'warn' : b.cls, wiggle: now - ui.wiggleAt < WIGGLE_MS ? ui.wiggleAt : 0, ...headline(v)};
    }
    const card = ui.nudge ?? ui.toast;
    const state = {
        now, v, day, settings, pill, card,
        alert: ui.alert,
        takeover: ui.takeover && {...ui.takeover, tease: ui.tease, esc: ui.esc},
        locked: !app,
    };
    bridge.emit('state', state);

    const want = {
        card: card?.kind ?? null,
        alert: ui.alert?.kind ?? null,
        glow: ui.alert?.kind === 'pressure',
        gray: ui.alert?.kind === 'pressure' && settings.grayscale,
        takeover: !!ui.takeover,
    };
    const wantKey = JSON.stringify(want);
    if (force || wantKey !== lastWant) {
        lastWant = wantKey;
        bridge.invoke('surfaces', {want});
    }
    if (pill)
        updateTray(pill);
}

async function updateTray(pill) {
    const tooltip = `Noodle · ${pill.title.replace('\n', ' ')}`;
    const key = `${pill.pose}|${tooltip}`;
    if (key === lastTray)
        return;
    const poseChanged = lastTray.split('|')[0] !== pill.pose;
    lastTray = key;
    const icon = poseChanged ? await trayIcon(`mini-${pill.pose}`) : null;
    bridge.invoke('set_tray', {tooltip, icon});
}

main().catch(e => console.error('Noodle brain failed to start', e));
