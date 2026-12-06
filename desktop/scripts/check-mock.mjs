// Walks every surface of the app in mock mode and fails on any console error.
//   cd desktop && npm install && node scripts/check-mock.mjs [--shots <dir>] [--headed]
// Needs Playwright's Chromium (npx playwright install chromium, or the one in ~/.cache/ms-playwright).
import {readFile, mkdir} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {serve} from './serve.mjs';
import {SCHEMA} from '../ui/js/settings-schema.js';

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const shots = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : join(here, '..', '.check-out');
await mkdir(shots, {recursive: true});

let passed = 0, failed = 0;
const errors = [];

async function step(name, fn) {
    try {
        await fn();
        passed++;
        console.log(`  ok   ${name}`);
    } catch (e) {
        failed++;
        console.log(`  FAIL ${name}\n       ${e.message.split('\n')[0]}`);
    }
}

function ok(cond, what) {
    if (!cond)
        throw new Error(what);
}

// ---- the settings match the GNOME schema

console.log('settings schema');
await step('shared keys have the GNOME names, defaults and ranges', async () => {
    const xml = await readFile(join(here, '..', '..', 'extension', 'schemas', 'org.gnome.shell.extensions.noodle-break.gschema.xml'), 'utf8');
    const keys = [...xml.matchAll(/<key name="([^"]+)" type="(\w)"><default>([^<]+)<\/default>(?:<range min="(-?\d+)" max="(-?\d+)"\/>)?/g)];
    const skip = ['prefs-page', 'debug'];
    let n = 0;
    for (const [, name, type, def, min, max] of keys) {
        if (skip.includes(name))
            continue;
        const s = SCHEMA[name];
        ok(s, `${name} is missing`);
        const want = type === 'b' ? def === 'true' : Number(def);
        ok(s.def === want, `${name} default ${s.def}, GNOME has ${want}`);
        if (min !== undefined)
            ok(s.min === Number(min) && s.max === Number(max), `${name} range ${s.min}..${s.max}, GNOME has ${min}..${max}`);
        n++;
    }
    ok(n >= 20, `only ${n} keys compared`);
});

// ---- the mock desktop

const server = await serve(0);
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({headless: !argv.includes('--headed')});

async function openDesk(query = '') {
    const page = await browser.newPage({viewport: {width: 2720, height: 1000}});
    page.on('console', m => {
        if (m.type() === 'error' || m.type() === 'warning')
            errors.push(`${m.type()}: ${m.text()} (${m.location().url})`);
    });
    page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
    await page.goto(`${base}/mock/${query}`);
    return page;
}

const sel = label => `iframe[data-label="${label}"]`;
const frame = (page, label) => page.frameLocator(sel(label));
const visible = (page, label, timeout = 4000) => page.locator(sel(label)).waitFor({state: 'visible', timeout});
const gone = (page, label, timeout = 4000) => page.locator(sel(label)).waitFor({state: 'hidden', timeout});
const see = (page, label, text, timeout = 4000) => frame(page, label).getByText(text).first().waitFor({state: 'visible', timeout});
const mock = (page, fn, arg) => page.evaluate(([f, a]) => new Function('m', 'a', `return (${f})(m, a)`)(window.__noodleMock, a), [fn.toString(), arg]);
const warp = (page, seconds) => mock(page, (m, s) => m.warp(s), seconds);
const shot = (page, name) => page.screenshot({path: join(shots, `${name}.png`)});
const settle = page => page.waitForTimeout(400);

async function setSetting(page, key, value) {
    await mock(page, (m, [k, v]) => m.port('test', window).invoke('save_settings', {settings: {...m.docs.settings ?? {}, ...m.lastState.settings, [k]: v}}), [key, value]);
    await settle(page);
}

console.log('mock desktop, two monitors');
const page = await openDesk();

await step('the pill shows Noodle and the minutes left', async () => {
    await visible(page, 'pill');
    await see(page, 'pill', /^50m$/);
    await shot(page, '01-pill');
});

await step('the tray has an icon and a tooltip', async () => {
    const tip = await page.locator('#tray').getAttribute('title');
    ok(/^Noodle · 50 min till you stand up$/.test(tip), `tooltip is "${tip}"`);
    const lit = await page.evaluate(() => [...document.getElementById('tray').getContext('2d').getImageData(0, 0, 32, 32).data].filter((v, i) => i % 4 === 3 && v > 0).length);
    ok(lit > 50, `tray icon has ${lit} drawn pixels`);
});

await step('clicking the pill opens the popover', async () => {
    await frame(page, 'pill').locator('.pill').click();
    await visible(page, 'popover');
    await see(page, 'popover', 'MINUTE 0 OF 55');
    await see(page, 'popover', "Break now, I'm standing");
    await shot(page, '02-popover');
});

await step('the popover opens the settings window, and a change reaches the timer', async () => {
    await frame(page, 'popover').getByText('Settings').click();
    await gone(page, 'popover');
    await page.locator('[data-window="settings"]').waitFor();
    const input = frame(page, 'settings').locator('input[name="move-every-min"]');
    await input.waitFor();
    ok(await input.inputValue() === '50', 'move-every-min is not 50');
    await input.fill('30');
    await input.press('Tab');
    await see(page, 'pill', /^30m$/);
    await shot(page, '03-settings');
    await input.fill('50');
    await input.press('Tab');
    await see(page, 'pill', /^50m$/);
    await page.locator('[data-window="settings"] .bar button').click();
});

await step('the tray menu opens the stats window', async () => {
    await page.locator('#seed').click();
    await page.locator('#tray').click({button: 'right'});
    await page.locator('#tray-menu [data-item="stats"]').click();
    await see(page, 'stats', 'LONGEST SITTING STRETCH TODAY');
    await see(page, 'stats', 'This week');
    const bars = await frame(page, 'stats').locator('.week-fill').count();
    ok(bars >= 6, `${bars} week bars drawn from the seeded log`);
    await shot(page, '04-stats');
    await page.locator('[data-window="stats"] .bar button').click();
});

await step('20 minutes in: the eye break toast, click-through', async () => {
    await warp(page, 20 * 60);
    await visible(page, 'card');
    await see(page, 'card', /^\d+ s$/);
    ok(await page.locator(sel('card')).evaluate(e => e.classList.contains('through')), 'toast is not click-through');
    await shot(page, '05-eye');
});

await step('due: the nudge, with snooze', async () => {
    await page.locator('#to-due').click();
    await settle(page);
    await see(page, 'card', 'Start break');
    await see(page, 'card', /more min/);
    ok(!(await page.locator(sel('card')).evaluate(e => e.classList.contains('through'))), 'nudge is click-through');
    await see(page, 'pill', /^now$/);
    await shot(page, '06-nudge');
});

await step('a nudge left alone for 20 seconds goes away', async () => {
    await warp(page, 21);
    await gone(page, 'card');
});

await step('3 minutes ignored: the nag on every monitor', async () => {
    await warp(page, 3 * 60);
    await settle(page);
    for (const l of ['alert-0', 'alert-1']) {
        await visible(page, l);
        await see(page, l, /SECOND NOTICE/);
    }
    await see(page, 'pill', /^\+\dm$/);
    ok((await mock(page, m => m.log)).some(t => t.includes('dialog-warning')), 'no warning sound');
    await shot(page, '07-nag');
});

await step('8 minutes ignored: pressure glow on every monitor, no grey by default', async () => {
    await warp(page, 5 * 60);
    await settle(page);
    for (const i of [0, 1]) {
        await visible(page, `glow-${i}`);
        await see(page, `alert-${i}`, /Takeover in \d+:\d\d/);
    }
    ok(await page.locator(sel('glow-0')).evaluate(e => e.classList.contains('through')), 'glow is not click-through');
    ok(!(await mock(page, m => m.gray)), 'grey without the setting');
    await shot(page, '08-pressure');
});

await step('the grey setting greys the screen at the pressure level', async () => {
    await setSetting(page, 'grayscale', true);
    ok(await mock(page, m => m.gray), 'not grey with the setting on');
    await shot(page, '09-pressure-grey');
    await setSetting(page, 'grayscale', false);
    ok(!(await mock(page, m => m.gray)), 'still grey after the setting went off');
});

await step('15 minutes ignored: the takeover covers every monitor', async () => {
    await warp(page, 7 * 60);
    await settle(page);
    await visible(page, 'take-0');
    await visible(page, 'take-1');
    await see(page, 'take-0', 'GET UP.');
    await see(page, 'take-1', 'Stand up. All the way up.');
    for (const l of ['alert-0', 'glow-0', 'card'])
        ok(await page.locator(sel(l)).count() === 0, `${l} still open during the takeover`);
    await see(page, 'pill', /^\d:\d\d$/);
});

await step('typing during the takeover gets teased, not blocked', async () => {
    await frame(page, 'take-0').locator('.take').click();
    for (const k of 'abc')
        await page.keyboard.press(k);
    await frame(page, 'take-0').locator('.tease.on').waitFor();
    await shot(page, '10-takeover');
});

await step('Esc let go early does nothing', async () => {
    await page.keyboard.down('Escape');
    await page.waitForTimeout(1200);
    await page.keyboard.up('Escape');
    await page.waitForTimeout(2500);
    await visible(page, 'take-0');
});

await step('Esc held for 3 seconds leaves, as a skip', async () => {
    await page.keyboard.down('Escape');
    await frame(page, 'take-0').locator('.esc.holding').waitFor();
    await page.waitForTimeout(3300);
    await page.keyboard.up('Escape');
    await gone(page, 'take-0');
    await see(page, 'card', /Skipped|Noted/);
    await shot(page, '11-after-skip');
});

await step('a break started from the popover runs and ends as taken', async () => {
    await warp(page, 10);
    await frame(page, 'pill').locator('.pill').click();
    await frame(page, 'popover').getByText("Break now, I'm standing").click();
    await see(page, 'take-0', 'Go. Be vertical.');
    await frame(page, 'take-0').getByText('I drank a glass').click();
    await see(page, 'take-0', /^1 of 8$/);
    await shot(page, '12-chosen-break');
    await warp(page, 5 * 60 + 5);
    await gone(page, 'take-0');
    await see(page, 'card', /Break done|Welcome back/);
});

await step('a live mic holds the break', async () => {
    await page.locator('[data-reason="mic"]').check();
    await warp(page, 51 * 60);
    await see(page, 'pill', /^held$/);
    ok(await page.locator(sel('card')).count() === 0 || !(await see(page, 'card', 'Start break', 500).then(() => true, () => false)), 'nudge during a call');
    await frame(page, 'pill').locator('.pill').click();
    await see(page, 'popover', /HELD · MIC IS LIVE/);
    await shot(page, '13-held');
    await page.locator('.monitor[data-monitor="1"]').click({position: {x: 50, y: 700}});
    await page.locator('[data-reason="mic"]').uncheck();
    // a minute of grace after the call, then the nudge
    await warp(page, 90);
    await see(page, 'card', /Start break/);
    await frame(page, 'card').getByText('Start break').click();
    await visible(page, 'take-0');
    await warp(page, 5 * 60 + 5);
    await gone(page, 'take-0');
});

await step('a lock of 6 minutes counts as a break', async () => {
    const before = await mock(page, m => JSON.stringify(m.docs.log).split('"away"').length);
    await page.locator('#lock').click();
    await see(page, 'pill', 'locked');
    await warp(page, 6 * 60);
    await page.locator('#unlock').click();
    await see(page, 'pill', /^\d+m$/);
    const after = await mock(page, m => JSON.stringify(m.docs.log).split('"away"').length);
    ok(after === before + 1, `away entries ${before - 1} -> ${after - 1}`);
});

await step('the pill can be dragged', async () => {
    const box = await page.locator(sel('pill')).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x - 200, box.y - 300, {steps: 8});
    await page.mouse.up();
    const moved = await page.locator(sel('pill')).boundingBox();
    ok(moved.y < box.y - 100, `pill y ${box.y} -> ${moved.y}`);
});

await step('the posture wiggle reaches the pill', async () => {
    const count = () => frame(page, 'pill').locator('.pill').evaluate(e => Number(e.dataset.wiggles ?? 0));
    const before = await count();
    await warp(page, 11 * 60);
    await settle(page);
    const after = await count();
    ok(after > before, `wiggles ${before} -> ${after}`);
});
await page.close();

console.log('mock desktop, one monitor');
const one = await openDesk('?monitors=1');
await step('a single monitor gets the break and the stretches on one screen', async () => {
    await visible(one, 'pill');
    await one.locator('#tray').click({button: 'right'});
    await one.locator('#tray-menu [data-item="break"]').click();
    await see(one, 'take-0', 'Go. Be vertical.');
    await see(one, 'take-0', 'Walk somewhere with a door.');
    ok(await one.locator(sel('take-1')).count() === 0, 'a second takeover window');
    await shot(one, '14-one-monitor');
});
await one.close();

await browser.close();
server.close();

console.log('console');
await step('no errors or warnings in any window', async () => {
    ok(errors.length === 0, `${errors.length}:\n${errors.join('\n')}`);
});
if (errors.length)
    console.log(errors.map(e => `       ${e}`).join('\n'));

console.log(`\n${passed} passed, ${failed} failed. Screenshots in ${shots}`);
process.exit(failed ? 1 : 0);
