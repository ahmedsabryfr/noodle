import {Engine, Level} from '../core/engine.js';
import {done, eq, ok, test} from './harness.js';

const MIN = 60000, T0 = 1_000_000_000_000;

// Runs an engine through time one second at a time, like the real ticker does.
function rig(config = {}) {
    const r = {now: T0, events: [], idle: 10000, quiet: []};
    r.e = new Engine(config, T0);
    r.e.connect((name, data) => r.events.push({name, ...data}));
    r.run = minutes => {
        const end = r.now + minutes * MIN;
        while (r.now < end) {
            r.now += 1000;
            r.e.tick(r.now, {quietReasons: r.quiet, idleMs: r.idle});
        }
        return r;
    };
    r.named = name => r.events.filter(e => e.name === name);
    r.logs = type => r.events.filter(e => e.name === 'log' && e.type === type);
    return r;
}

print('engine');

test('calm, then a heads-up 2 minutes before the break', () => {
    const r = rig().run(47);
    eq(r.e.level, Level.CALM);
    r.run(1.5);
    eq(r.e.level, Level.HEADSUP);
});

test('eye breaks at minute 20 and 40, posture wiggles between them', () => {
    const r = rig().run(49);
    eq(r.named('eye').length, 2, 'eye breaks');
    eq(r.named('posture').length, 2, 'posture wiggles');
    eq(r.named('eye')[0].seconds, 20);
});

test('the ladder: nudge at 50, nag at +3, pressure at +8, takeover at +15', () => {
    const r = rig().run(50.1);
    eq(r.e.level, Level.NUDGE);
    r.run(3);
    eq(r.e.level, Level.NAG);
    r.run(5);
    eq(r.e.level, Level.PRESSURE);
    eq(r.e.mode, 'work');
    r.run(7);
    eq(r.e.mode, 'break');
    eq(r.e.brk.forced, true);
    eq(r.e.level, Level.TAKEOVER);
});

test('the takeover time comes from the settings', () => {
    const r = rig({takeoverAfterMin: 30}).run(50 + 20);
    eq(r.e.mode, 'work', 'at +20');
    eq(r.e.level, Level.PRESSURE);
    r.run(11);
    eq(r.e.mode, 'break', 'at +31');
});

test('with the takeover switched off it stays at pressure', () => {
    const r = rig({takeoverEnabled: false}).run(50 + 120);
    eq(r.e.mode, 'work');
    eq(r.e.level, Level.PRESSURE);
    eq(r.e.view(r.now).takeoverInMs, undefined);
});

test('the nudge waits for a pause in typing, but not for ever', () => {
    const r = rig();
    r.idle = 200; // typing
    r.run(50.2);
    eq(r.e.level, Level.HEADSUP, 'while typing');
    r.run(0.5);
    eq(r.e.level, Level.NUDGE, 'after 30 s of waiting');
});

test('a taken break is logged and starts a new cycle', () => {
    const r = rig().run(50.1);
    r.e.startBreak(r.now);
    eq(r.e.mode, 'break');
    r.run(5.1);
    eq(r.e.mode, 'work');
    eq(r.e.level, Level.CALM);
    const m = r.logs('move');
    eq(m.length, 1);
    eq(m[0].result, 'taken');
    eq(m[0].forced, false);
    eq(r.logs('sit').length, 1);
    ok(Math.abs(r.logs('sit')[0].end - r.logs('sit')[0].start - 50.1 * MIN) < 2000, 'sit stretch is about 50 minutes');
    ok(r.e.view(r.now).leftMs > 49 * MIN, 'next break is a full cycle away');
});

test('two snoozes, then no more', () => {
    const r = rig().run(50.1);
    ok(r.e.snooze(r.now), 'first snooze');
    eq(r.e.level, Level.HEADSUP);
    r.run(5.1);
    eq(r.e.level, Level.NUDGE, 'ladder restarts at nudge');
    ok(r.e.snooze(r.now), 'second snooze');
    r.run(5.1);
    ok(!r.e.snooze(r.now), 'third snooze is refused');
    eq(r.e.view(r.now).snoozesLeft, 0);
});

test('no snooze once the pressure level is reached', () => {
    const r = rig().run(50 + 9);
    eq(r.e.level, Level.PRESSURE);
    ok(!r.e.canSnooze(r.now));
});

test('a snoozed break that is then taken remembers the snoozes', () => {
    const r = rig().run(50.1);
    r.e.snooze(r.now);
    r.run(5.1);
    r.e.startBreak(r.now);
    r.run(5.1);
    eq(r.logs('move')[0].snoozes, 1);
});

test('skip is logged, and the sitting stretch carries on', () => {
    const r = rig().run(50.1);
    ok(r.e.skip(r.now));
    eq(r.logs('move')[0].result, 'skipped');
    eq(r.logs('sit').length, 0, 'no stretch ended');
    r.run(10);
    ok(r.e.view(r.now).sitMs > 60 * MIN, 'still sitting since the start');
    ok(!rig().run(10).e.skip(T0 + 10 * MIN), 'nothing to skip before a break is due');
});

test('leaving a forced break early is a skip, late is taken', () => {
    let r = rig().run(50 + 15.1);
    eq(r.e.mode, 'break');
    r.run(1);
    eq(r.e.leaveBreak(r.now), 'skipped');
    eq(r.logs('move')[0].result, 'skipped');

    r = rig().run(50 + 15.1);
    r.run(3);
    eq(r.e.leaveBreak(r.now), 'taken');
    eq(r.logs('move')[0].result, 'taken');
});

test('an early break you back out of costs nothing', () => {
    const r = rig().run(20);
    r.e.startBreak(r.now);
    r.run(1);
    eq(r.e.leaveBreak(r.now), 'cancelled');
    eq(r.logs('move').length, 0);
    ok(r.e.view(r.now).leftMs < 30 * MIN, 'the cycle was not reset');
});

test('a call holds the break, then it is owed after a grace minute', () => {
    const r = rig().run(45);
    r.quiet = ['mic'];
    r.run(30);
    eq(r.e.mode, 'work');
    eq(r.e.level, Level.CALM, 'no ladder during the call');
    ok(r.e.view(r.now).heldDue, 'held');
    r.quiet = [];
    r.run(0.5);
    eq(r.e.level, Level.HEADSUP, 'grace minute');
    r.run(0.7);
    eq(r.e.level, Level.NUDGE);
    ok(r.e.view(r.now).debt, 'it is marked as owed');
});

test('eye breaks during a call are dropped, not queued', () => {
    const r = rig().run(10);
    r.quiet = ['camera'];
    r.run(35);
    r.quiet = [];
    r.run(4);
    eq(r.named('eye').length, 0);
});

test('a call that starts during a takeover folds it away', () => {
    const r = rig().run(50 + 15.1);
    eq(r.e.mode, 'break');
    r.quiet = ['mic'];
    r.run(0.1);
    eq(r.e.mode, 'work');
    eq(r.named('fold').length, 1);
    ok(r.e.view(r.now).heldDue);
    eq(r.logs('move').length, 0, 'nothing logged yet');
});

test('a break you chose is not folded by a call', () => {
    const r = rig().run(50.1);
    r.e.startBreak(r.now);
    r.quiet = ['mic'];
    r.run(1);
    eq(r.e.mode, 'break');
});

test('a manual hold works once per cycle', () => {
    const r = rig().run(45);
    ok(r.e.hold(r.now, 30));
    ok(!r.e.hold(r.now, 30), 'second hold refused');
    r.run(20);
    eq(r.e.level, Level.CALM);
    ok(r.e.view(r.now).heldDue);
    r.run(12);
    eq(r.e.level, Level.NUDGE, 'hold ran out, grace passed');
});

test('five minutes away from the keyboard counts as a break', () => {
    const r = rig().run(52);
    eq(r.e.level, Level.NUDGE);
    r.idle = 6 * MIN;
    r.run(0.1);
    eq(r.e.level, Level.CALM, 'nobody to nag');
    r.idle = 500;
    r.run(0.1);
    eq(r.named('welcome-back').length, 1);
    const m = r.logs('move')[0];
    eq(m.result, 'away');
    eq(m.counted, true);
    ok(r.e.view(r.now).leftMs > 49 * MIN, 'new cycle');
});

test('being away before a break was due resets the timer but is not counted as one', () => {
    const r = rig().run(20);
    r.idle = 6 * MIN;
    r.run(0.1);
    r.idle = 500;
    r.run(0.1);
    eq(r.logs('move')[0].counted, false);
});

test('idle during a call is not "away"', () => {
    const r = rig().run(10);
    r.quiet = ['mic'];
    r.idle = 20 * MIN;
    r.run(1);
    r.quiet = [];
    r.idle = 500;
    r.run(0.1);
    eq(r.named('welcome-back').length, 0);
});

test('state survives a short lock, a long lock counts as a break', () => {
    let r = rig().run(30);
    let saved = r.e.serialize(r.now);
    let e2 = new Engine({}, r.now + 2 * MIN);
    e2.restore(saved, r.now + 2 * MIN);
    ok(Math.abs(e2.view(r.now + 2 * MIN).leftMs - 18 * MIN) < 2000, 'timer carried on through a 2 minute lock');

    r = rig().run(52);
    saved = r.e.serialize(r.now);
    const logs = [];
    e2 = new Engine({}, r.now + 10 * MIN);
    e2.connect((name, d) => logs.push({name, ...d}));
    e2.restore(saved, r.now + 10 * MIN);
    eq(logs.filter(l => l.type === 'move')[0].result, 'away');
    eq(logs.filter(l => l.type === 'move')[0].counted, true);
    ok(e2.view(r.now + 10 * MIN).leftMs > 49 * MIN, 'fresh cycle after a long lock');
});

test('a suspend shows up as a jump in time and counts as away', () => {
    const r = rig().run(30);
    r.now += 40 * MIN;
    r.e.tick(r.now, {idleMs: 0});
    eq(r.logs('move')[0].result, 'away');
    ok(r.e.view(r.now).leftMs > 49 * MIN);
});

test('view: minutes, progress and the takeover countdown', () => {
    const r = rig().run(31);
    let v = r.e.view(r.now);
    eq(v.minute, 31);
    eq(v.cycleMin, 55);
    eq(Math.ceil(v.leftMs / MIN), 19);
    r.run(22);
    v = r.e.view(r.now);
    ok(v.overdueMs > 2.9 * MIN && v.overdueMs < 3.1 * MIN, 'overdue by 3 minutes');
    ok(v.takeoverInMs > 11 * MIN && v.takeoverInMs < 13 * MIN, 'takeover in about 12 minutes');
});

test('a long lock says welcome back, a short one does not', () => {
    const r = rig().run(30);
    const saved = r.e.serialize(r.now);
    const seen = [];
    const e2 = new Engine({}, r.now + 10 * MIN);
    e2.connect(name => seen.push(name));
    e2.restore(saved, r.now + 10 * MIN);
    ok(seen.includes('welcome-back'), 'welcome back after 10 minutes');
    const seen2 = [];
    const e3 = new Engine({}, r.now + 2 * MIN);
    e3.connect(name => seen2.push(name));
    e3.restore(saved, r.now + 2 * MIN);
    ok(!seen2.includes('welcome-back'), 'quiet after 2 minutes');
});

test('a pause stops everything, logs the sitting so far, and starts fresh when it ends', () => {
    const r = rig().run(30);
    ok(r.e.pause(r.now, r.now + 120 * MIN), 'paused');
    eq(r.logs('sit').length, 1, 'sitting logged');
    const before = r.events.length;
    r.idle = 0;
    r.run(100);
    eq(r.events.filter((e, i) => i >= before && e.name !== 'level').length, 0, 'nothing fires while paused');
    const v = r.e.view(r.now);
    eq([v.paused, v.level, v.canPause, v.canHold], [true, Level.CALM, false, true]);
    r.run(21);
    eq(r.e.view(r.now).paused, false, 'pause ran out');
    ok(r.e.view(r.now).leftMs > 48 * MIN, 'fresh cycle');
    eq(r.logs('move').length, 0, 'nothing owed, nothing skipped');
});

test('resume ends a pause early with a fresh cycle', () => {
    const r = rig().run(52);
    eq(r.e.level, Level.NUDGE);
    r.e.pause(r.now, r.now + 600 * MIN);
    eq(r.e.level, Level.CALM, 'the ladder stops');
    r.run(10);
    ok(r.e.resume(r.now));
    ok(Math.abs(r.e.view(r.now).leftMs - 50 * MIN) < 2000);
    ok(!r.e.resume(r.now), 'nothing to resume');
});

test('a pause survives a lock, and an expired pause owes nothing', () => {
    const r = rig().run(10);
    r.e.pause(r.now, r.now + 60 * MIN);
    const saved = r.e.serialize(r.now);
    const logs = [];
    const e2 = new Engine({}, r.now + 20 * MIN);
    e2.connect((name, d) => logs.push({name, ...d}));
    e2.restore(saved, r.now + 20 * MIN);
    ok(e2.view(r.now + 20 * MIN).paused, 'still paused after a 20 minute lock');
    eq(logs.length, 0, 'no away break logged');
    const e3 = new Engine({}, r.now + 90 * MIN);
    e3.connect((name, d) => logs.push({name, ...d}));
    e3.restore(saved, r.now + 90 * MIN);
    eq([e3.view(r.now + 90 * MIN).paused, logs.length], [false, 0]);
});

test('no pause during a break', () => {
    const r = rig().run(5);
    r.e.startBreak(r.now);
    ok(!r.e.pause(r.now, r.now + MIN));
});

done();
