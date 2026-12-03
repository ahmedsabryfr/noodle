// node tests/seed-log.mjs <data-dir> : writes a believable week into <data-dir>/noodle-break/log.json
import {mkdirSync, writeFileSync} from 'node:fs';
const dir = `${process.argv[2]}/noodle-break`;
const MIN = 60000, key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const days = {};
const plan = [[5, 0], [4, 1], [6, 0], [3, 3], [5, 1], [6, 1], null]; // [taken, skipped] per day, oldest first; today is built below
plan.forEach((p, i) => {
    if (!p) return;
    const d = new Date(); d.setDate(d.getDate() - (plan.length - i)); d.setHours(9, 30, 0, 0);
    const events = []; let t = d.getTime();
    for (let k = 0; k < p[0] + p[1]; k++) {
        const skipped = k >= p[0];
        events.push({type: 'sit', start: t, end: t + (skipped ? 110 : 52) * MIN});
        t += (skipped ? 110 : 52) * MIN;
        events.push({type: 'move', t, result: skipped ? 'skipped' : 'taken', counted: true, snoozes: k % 3 === 1 ? 1 : 0});
        t += 5 * MIN;
    }
    days[key(d)] = {events, water: 3 + (i % 4)};
});
const now = Date.now(), ev = []; let t = now - 290 * MIN;
const today = [[50, 'taken', 0], [61, 'taken', 2], [112, 'skipped', 2], [47, 'taken', 0]];
for (const [sit, result, snoozes] of today) {
    ev.push({type: 'sit', start: t, end: t + sit * MIN});
    ev.push({type: 'eye', t: t + 20 * MIN}, {type: 'eye', t: t + 40 * MIN});
    t += sit * MIN;
    ev.push({type: 'move', t, result, counted: true, snoozes});
    t += (result === 'taken' ? 5 : 0) * MIN;
}
days[key(new Date())] = {events: ev, water: 3};
mkdirSync(dir, {recursive: true});
writeFileSync(`${dir}/log.json`, JSON.stringify({days}));
console.log('seeded', Object.keys(days).length, 'days');
