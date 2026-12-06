import {App} from '../core/app.js';
import {barState, ceilMin, headline, mmss} from '../core/look.js';
import {done, eq, test} from './harness.js';

const MIN = 60000;

function rig(config = {}) {
    const r = {now: 1_000_000_000_000, quiet: []};
    const files = {};
    r.app = new App({
        storage: {read: n => files[n] ?? null, write: (n, d) => { files[n] = d; }},
        sense: () => ({quietReasons: r.quiet, idleMs: 10000}),
        clock: () => r.now, config,
    });
    r.app.start();
    r.run = minutes => {
        const end = r.now + minutes * MIN;
        while (r.now < end) {
            r.now += 1000;
            r.app.tick();
        }
    };
    return r;
}

print('look');

test('time formats', () => {
    eq([mmss(0), mmss(61000), mmss(299500)], ['0:00', '1:01', '5:00']);
    eq([ceilMin(1), ceilMin(60000), ceilMin(-5)], [1, 1, 0]);
});

test('Noodle slumps as the cycle goes on', () => {
    const r = rig({eyeEnabled: false, postureEnabled: false});
    const poses = [];
    for (const m of [1, 25, 15, 10]) {
        r.run(m);
        poses.push(barState(r.app.view()).pose);
    }
    eq(poses, ['upright', 'lean', 'slump', 'question']);
});

test('the ladder shows in the pose and the text', () => {
    const r = rig({eyeEnabled: false, postureEnabled: false});
    r.run(50.1);
    eq(barState(r.app.view()).text, 'now');
    r.run(4);
    const s = barState(r.app.view());
    eq([s.pose, s.cls], ['knot', 'late']);
    eq(headline(r.app.view()).title, 'Stand up. Now is good.');
});

test('a held break and a break in progress', () => {
    const r = rig({eyeEnabled: false, postureEnabled: false});
    r.quiet = ['mic'];
    r.run(51);
    eq(barState(r.app.view()).text, 'held');
    eq(headline(r.app.view()).kicker, 'HELD · MIC IS LIVE');
    r.quiet = [];
    r.app.startBreak();
    r.run(1);
    const v = r.app.view();
    eq([barState(v).pose, barState(v).text], ['stretch', '4:00']);
    eq(headline(v).kicker, 'ON A BREAK');
});

test('the popover headline counts down the work time', () => {
    const r = rig();
    r.run(31);
    eq(headline(r.app.view()), {kicker: 'MINUTE 31 OF 55', title: '19 min till\nyou stand up'});
});

test('a paused Noodle is off duty', () => {
    const r = rig();
    r.run(10);
    r.app.pause();
    const v = r.app.view();
    eq([barState(v).text, barState(v).pose], ['off', 'held']);
    eq(headline(v).kicker.startsWith('PAUSED'), true);
    r.app.resume();
    r.app.pause(30);
    eq(headline(r.app.view()).title, 'Back on duty\nin 30 min');
});

done();
