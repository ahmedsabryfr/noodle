// Renders core/assets/upright.svg on a rounded dark square, as the 1024 px source for the app icons.
//   node scripts/make-icon.mjs /tmp/icon.png && npx tauri icon /tmp/icon.png -o src-tauri/icons
// (then delete the android, ios and Square* files it also makes; Noodle ships only for desktop)
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';

const out = process.argv[2] ?? 'icon-1024.png';
const svg = readFileSync(new URL('../../core/assets/upright.svg', import.meta.url), 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage({viewport: {width: 1024, height: 1024}});
await page.setContent(`<body style="margin:0;background:transparent">
<div style="width:1024px;height:1024px;border-radius:224px;background:#1d1220;display:grid;place-items:center">
<img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" style="height:860px"></div></body>`);
await page.waitForTimeout(300);
await page.screenshot({path: out, omitBackground: true});
await browser.close();
