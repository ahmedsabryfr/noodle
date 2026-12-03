import {dayKey, fmtDuration, lastDays, streak, summarize} from '../core/stats.js';
import {done, eq, ok, test} from './harness.js';

const MIN = 60000;
const mv = (result, extra = {}) => ({type: 'move', t: 0, result, counted: true, snoozes: 0, ...extra});
const day = (taken, skipped, water = 0) => ({water, events: [...Array(taken).fill(mv('taken')), ...Array(skipped).fill(mv('skipped'))]});

print('stats');

test('summarize counts taken, skipped and snoozed', () => {
    const s = summarize({water: 3, events: [mv('taken'), mv('taken', {snoozes: 2}), mv('skipped'), {type: 'eye', t: 1}]});
    eq([s.taken, s.skipped, s.snoozed, s.total, s.eye, s.water], [2, 1, 1, 3, 1, 3]);
    ok(Math.abs(s.pct - 2 / 3) < 1e-9);
});

test('time away counts only when a break was due', () => {
    const s = summarize({events: [mv('away'), mv('away', {counted: false})]});
    eq([s.taken, s.away, s.total], [1, 1, 1]);
});

test('longest sitting stretch includes the one still running', () => {
    const d = {events: [{type: 'sit', start: 0, end: 50 * MIN}, {type: 'sit', start: 0, end: 70 * MIN}]};
    eq(summarize(d).longestSitMs, 70 * MIN);
    eq(summarize(d, {start: 0, now: 95 * MIN}).longestSitMs, 95 * MIN);
});

test('an empty day has no percentage', () => {
    eq(summarize(undefined).pct, null);
    eq(summarize({events: [], water: 0}).total, 0);
});

test('streak counts days at 80% or better', () => {
    const days = {'2026-11-30': day(5, 0), '2026-12-01': day(4, 1), '2026-12-02': day(8, 2), '2026-12-03': day(4, 1)};
    eq(streak(days, '2026-12-03'), 4);
});

test('a bad day ends the streak', () => {
    const days = {'2026-11-30': day(5, 0), '2026-12-01': day(1, 4), '2026-12-02': day(5, 0), '2026-12-03': day(5, 0)};
    eq(streak(days, '2026-12-03'), 2);
});

test('days without any breaks neither count nor break the streak', () => {
    const days = {'2026-11-27': day(5, 0), '2026-11-28': day(0, 0), '2026-11-30': day(5, 0), '2026-12-03': day(5, 0)};
    eq(streak(days, '2026-12-03'), 3);
});

test('a bad today does not erase the streak yet', () => {
    const days = {'2026-12-01': day(5, 0), '2026-12-02': day(5, 0), '2026-12-03': day(1, 1)};
    eq(streak(days, '2026-12-03'), 2);
});

test('lastDays gives 7 entries ending today and fills gaps', () => {
    const now = new Date(2026, 11, 3, 14, 0).getTime();
    const out = lastDays({'2026-12-03': day(2, 0), '2026-12-01': day(1, 1)}, now, 7);
    eq(out.length, 7);
    eq(out[6].key, '2026-12-03');
    eq(out[6].taken, 2);
    eq(out[4].total, 2);
    eq(out[5].pct, null);
});

test('dayKey and fmtDuration', () => {
    eq(dayKey(new Date(2026, 0, 5, 23, 59).getTime()), '2026-01-05');
    eq(fmtDuration(47 * MIN), '47 min');
    eq(fmtDuration(112 * MIN), '1 h 52 min');
});

done();
