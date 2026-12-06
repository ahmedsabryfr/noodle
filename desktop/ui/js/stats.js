// The stats window, as the stats page in extension/prefs.js: today's longest sit, the tiles,
// today's timeline and the week. Reads the saved log; the running stretch comes from the brain.
import {invoke, listen, now as clock} from './bridge.js';
import {asset, fill, h} from './dom.js';
import {dayKey, fmtDuration, lastDays, streak, summarize} from '../core/stats.js';

document.title = "Noodle · today's stats";
const REDRAW_MS = 5000;
const C = {pasta: '#ffc95c', mint: '#7ef0c4', tomato: '#ff6f61', amber: '#f09a3d'};
const page = h('div', {class: 'page'});
document.body.append(page);

function verdict(ms) {
    const m = ms / 60000;
    if (m < 1)
        return 'Nothing on record yet. A clean sheet.';
    if (m <= 55)
        return 'Under an hour. Your spine sends its regards.';
    if (m <= 90)
        return 'A bit long. I leaned the whole time.';
    if (m <= 120)
        return "That one hurt. Don't beat it.";
    return 'I was a puddle by the end of that. Please.';
}

function timeline(day, open, now) {
    const sits = day.events.filter(e => e.type === 'sit');
    if (open)
        sits.push({type: 'sit', start: open.start, end: open.now});
    const times = [...sits.map(s => s.start), ...day.events.map(e => e.t).filter(Boolean)];
    const startDay = new Date(now);
    startDay.setHours(0, 0, 0, 0);
    const first = Math.max(startDay.getTime(), Math.min(...times, now - 3600000));
    const t0 = Math.floor(first / 3600000) * 3600000;
    const t1 = Math.max(now, t0 + 4 * 3600000);
    const pct = t => `${100 * (t - t0) / (t1 - t0)}%`;
    const longest = Math.max(0, ...sits.map(s => s.end - s.start));

    const box = h('div', {class: 'timeline'}, h('div', {class: 'tl-track'}));
    for (const s of sits) {
        const a = Math.max(s.start, t0);
        box.append(h('div', {class: `tl-sit ${s.end - s.start === longest ? 'longest' : ''}`, style: `left:${pct(a)};width:calc(${pct(s.end)} - ${pct(a)})`}));
    }
    for (const e of day.events) {
        if (e.type === 'eye')
            box.append(h('i', {class: 'tl-eye', style: `left:${pct(e.t)}`}));
        else if (e.type === 'move') {
            const col = e.result === 'skipped' ? C.tomato : e.snoozes > 0 ? C.amber : C.mint;
            box.append(h('i', {class: 'tl-move', title: e.result, style: `left:${pct(e.t)};background:${col}`}));
        }
    }
    for (let t = t0; t <= t1; t += 3600000)
        box.append(h('span', {class: 'tl-hour', text: `${new Date(t).getHours()}:00`, style: `left:${pct(t)}`}));
    return box;
}

function week(days) {
    const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const box = h('div', {class: 'week'});
    days.forEach((d, i) => {
        const today = i === days.length - 1;
        const bar = h('div', {class: 'week-bar'});
        if (d.pct !== null)
            bar.append(h('div', {class: 'week-fill', style: `height:max(10px, ${100 * d.pct}%);background:${d.pct >= 0.8 ? C.mint : C.tomato}`}));
        box.append(h('div', {class: 'week-day'}, bar,
            h('span', {class: `week-name ${today ? 'today' : ''}`, text: today ? 'Today' : names[d.date.getDay()]}),
            h('span', {class: 'week-sub', text: d.total ? `${d.taken} of ${d.total}` : 'no data'})));
    });
    // the 80% line, measured over the bar area (the labels take about 40px)
    box.append(h('div', {class: 'week-line', style: 'top:calc((100% - 40px) * .2)'}));
    return box;
}

function draw(log, live) {
    const now = live?.now ?? clock();
    const days = log?.days ?? {};
    const open = live?.v?.mode === 'work' ? {start: now - live.v.sitMs, now} : null;
    const today = days[dayKey(now)] ?? {events: [], water: 0};
    const sum = summarize(today, open);
    if (live?.day)
        sum.water = live.day.water;
    const run = streak(days, dayKey(now));
    const goal = live?.settings?.['water-goal'] ?? 8;
    const ms = sum.longestSitMs;
    const pose = ms > 120 * 60000 ? 'puddle' : ms > 90 * 60000 ? 'knot' : ms > 55 * 60000 ? 'slump' : 'upright';
    const tile = (big, cap) => h('div', {class: 'tile'}, h('div', {class: 'tile-big', text: big}), h('div', {class: 'tile-cap', text: cap}));

    fill(page, h('div', {class: 'stats'},
        h('div', {class: 'stats-head'},
            h('img', {class: 'noodle', src: asset(pose), alt: '', style: `height:130px;${pose === 'puddle' ? 'width:190px' : ''}`}),
            h('div', {},
                h('div', {class: 'kicker', text: 'LONGEST SITTING STRETCH TODAY'}),
                h('div', {class: 'huge', text: fmtDuration(ms)}),
                h('div', {class: 'pop-quip', text: verdict(ms)}))),
        h('div', {class: 'tiles'},
            tile(sum.total ? `${sum.taken} of ${sum.total}` : 'none yet', sum.pct === null ? 'move breaks today' : `move breaks, ${Math.round(sum.pct * 100)}%`),
            tile(run === 1 ? '1 day' : `${run} days`, 'streak, 80% or better'),
            tile(`${sum.skipped}`, sum.skipped === 1 ? 'skipped. I melted.' : 'skipped'),
            tile(`${sum.water} of ${goal}`, 'glasses of water')),
        h('div', {class: 'section', text: 'Today'}),
        timeline(today, open, now),
        h('div', {class: 'legend', text: 'yellow: sitting  ·  mint: break taken  ·  orange: taken after a snooze  ·  red: skipped  ·  blue: eye break'}),
        h('div', {class: 'section', text: 'This week'}),
        week(lastDays(days, now, 7)),
        h('div', {class: 'legend', text: 'Bars show the share of move breaks you took. The line is the 80% a day needs to keep the streak.'})));
}

let live = null;
let drawnAt = 0;

async function redraw() {
    drawnAt = Date.now();
    const docs = await invoke('load');
    draw(docs?.log, live);
}

listen('state', s => {
    live = s;
    if (Date.now() - drawnAt >= REDRAW_MS)
        redraw();
});
redraw();
