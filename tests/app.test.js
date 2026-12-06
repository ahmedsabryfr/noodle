import {App, endOfDay} from '../core/app.js';
import {done, eq, ok, test} from './harness.js';

const MIN = 60000, T0 = 1_000_000_000_000;

// An app on a fake platform: storage in memory, a clock the test moves, sensors the test sets.
function rig(config = {}, files = {}, start = T0) {
    const r = {now: start, events: [], idle: 10000, quiet: [], files};
    r.storage = {
        read: name => name in r.files ? JSON.parse(r.files[name]) : null,
        write: (name, data) => { r.files[name] = JSON.stringify(data); },
    };
    r.app = new App({
        storage: r.storage, config, clock: () => r.now,
        sense: () => ({quietReasons: r.quiet, idleMs: r.idle}),
    });
    r.app.connect((name, data) => r.events.push({name, ...data}));
    r.app.start();
    r.run = minutes => {
        const end = r.now + minutes * MIN;
        while (r.now < end) {
            r.now += 1000;
            r.app.tick();
        }
    };
    r.names = () => r.events.map(e => e.name).filter(n => n !== 'update' && n !== 'level');
    return r;
}

print('app');

test('a taken break lands in the stored log and in the day', () => {
    const r = rig({eyeEnabled: false, postureEnabled: false});
    r.run(50);
    r.app.startBreak();
    r.run(5.1);
    eq(r.names(), ['break-start', 'log', 'log', 'break-end'], 'events');
    eq(r.app.day().taken, 1, 'taken');
    eq(JSON.parse(r.files.log).days[Object.keys(r.app.store.days)[0]].events.map(e => e.type), ['sit', 'move'], 'log file');
});

test('break-start carries what the takeover screen needs', () => {
    const r = rig({eyeEnabled: false, postureEnabled: false});
    r.run(10);
    r.app.startBreak();
    const e = r.events.find(x => x.name === 'break-start');
    eq([e.forced, e.early, e.owed, e.lateMin], [false, true, false, 0]);
});

test('every action is followed by an update', () => {
    const r = rig();
    r.events.length = 0;
    r.app.water();
    eq(r.events.at(-1).name, 'update');
    eq(r.app.day().water, 1, 'water');
    eq(r.app.status().day.water, 1, 'status');
    ok(!('cfg' in r.app.status()), 'status has no cfg');
});

test('a second app picks up the saved timer, and a running break', () => {
    const quiet = {eyeEnabled: false, postureEnabled: false};
    const a = rig(quiet);
    a.run(20);
    a.app.stop();
    const b = rig(quiet, a.files, a.now + MIN);
    eq(Math.round(b.app.view().sitMs / MIN), 21, 'sitting time carries over');

    const c = rig(quiet);
    c.run(50);
    c.app.startBreak();
    c.run(1);
    c.app.stop();
    const d = rig(quiet, c.files, c.now + 2 * MIN);
    eq(d.app.view().mode, 'break', 'mode');
    // start() ran before the rig listened, so ask a third app that listens first
    const seen = [];
    const e = new App({storage: d.storage, config: quiet, clock: () => d.now, sense: () => ({quietReasons: [], idleMs: 0})});
    e.connect(name => seen.push(name));
    e.start();
    eq(seen[0], 'break-start', 'break reopened');
});

test('reset starts a fresh cycle and keeps the config', () => {
    const r = rig({moveEveryMin: 30});
    r.run(31);
    r.app.reset();
    eq([r.app.view().minute, r.app.view().cfg.moveEveryMin], [0, 30]);
});

test('done for today lasts until 4 in the morning and is saved at once', () => {
    const day = new Date(2026, 2, 10, 15, 30).getTime();
    eq(new Date(endOfDay(day)).getDate(), 11, 'next day');
    eq(new Date(endOfDay(day)).getHours(), 4);
    const late = new Date(2026, 2, 11, 1, 0).getTime();
    eq([new Date(endOfDay(late)).getDate(), new Date(endOfDay(late)).getHours()], [11, 4], 'after midnight it is still tonight');
    const r = rig({eyeEnabled: false, postureEnabled: false}, {}, day);
    r.run(20);
    r.app.pause();
    ok(r.app.view().paused, 'paused');
    ok(JSON.parse(r.files.state).pausedUntil === endOfDay(r.now), 'saved');
    r.run(30);
    eq(r.app.day().longestSitMs, 20 * MIN, 'paused time is not sitting');
    r.app.resume();
    eq(r.app.view().paused, false);
});

done();
