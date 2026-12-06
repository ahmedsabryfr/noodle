// What Noodle looks like for a given moment: which pose, the few words next to him, the headline.
// Pure functions over app.view(), so every desktop draws the same Noodle for the same state.
import {Level} from './engine.js';
import {REASON_LABEL} from './copy.js';

export function mmss(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function ceilMin(ms) {
    return Math.max(0, Math.ceil(ms / 60000));
}

// The small Noodle: pose, short text, and a mood class (fresh, warn, due, late, held, brk).
// A paused Noodle uses the held look with the text 'off'.
// quip names a list in copy.js.
export function barState(v) {
    if (v.paused)
        return {cls: 'held', pose: 'held', text: 'off', quip: 'paused'};
    if (v.mode === 'break')
        return {cls: 'brk', pose: 'stretch', text: mmss(v.breakLeftMs), quip: 'brk'};
    if (v.heldDue)
        return {cls: 'held', pose: 'held', text: 'held', quip: 'held'};
    if (v.level >= Level.NAG)
        return {cls: 'late', pose: 'knot', text: `+${Math.max(1, Math.floor(v.overdueMs / 60000))}m`, quip: 'late'};
    if (v.level === Level.NUDGE)
        return {cls: 'due', pose: 'question', text: 'now', quip: 'due'};
    if (v.snoozedUntil)
        return {cls: 'warn', pose: 'slump', text: `zz ${ceilMin(v.snoozedUntil - v.now)}m`, quip: 'snoozed'};
    if (v.leftMs <= 0)
        return {cls: 'due', pose: 'question', text: 'now', quip: 'due'};
    const mins = `${ceilMin(v.leftMs)}m`;
    if (v.held)
        return {cls: 'held', pose: 'held', text: mins, quip: 'held'};
    if (v.level === Level.HEADSUP)
        return {cls: 'warn', pose: 'slump', text: mins, quip: 'headsUp'};
    if (v.workFraction < 0.45)
        return {cls: 'fresh', pose: 'upright', text: mins, quip: 'fresh'};
    if (v.workFraction < 0.8)
        return {cls: 'fresh', pose: 'lean', text: mins, quip: 'lean'};
    return {cls: 'fresh', pose: 'slump', text: mins, quip: 'slump'};
}

const reason = v => (REASON_LABEL[v.quietReasons[0]] ?? 'quiet').toUpperCase();

// The kicker and title at the top of the popover.
export function headline(v) {
    if (v.paused) {
        const left = v.pausedUntil - v.now;
        return left > 3 * 60 * 60000
            ? {kicker: 'PAUSED · DONE FOR TODAY', title: 'Off duty till\ntomorrow'}
            : {kicker: 'PAUSED', title: `Back on duty\nin ${ceilMin(left)} min`};
    }
    if (v.mode === 'break')
        return {kicker: 'ON A BREAK', title: `${mmss(v.breakLeftMs)} left. Stay up.`};
    if (v.heldDue)
        return {kicker: `HELD · ${reason(v)}`, title: 'One break, on your tab'};
    if (v.snoozedUntil)
        return {kicker: `SNOOZED · ${v.snoozesLeft} LEFT`, title: `Back in ${ceilMin(v.snoozedUntil - v.now)} min`};
    if (v.leftMs <= 0) {
        const kicker = v.overdueMs >= 60000 ? `${Math.floor(v.overdueMs / 60000)} MIN OVERDUE` : 'BREAK IS DUE';
        return {kicker, title: 'Stand up. Now is good.'};
    }
    return {
        kicker: `MINUTE ${v.minute} OF ${v.cycleMin}` + (v.held ? ` · ${reason(v)}` : ''),
        title: `${ceilMin(v.leftMs)} min till\nyou stand up`,
    };
}
