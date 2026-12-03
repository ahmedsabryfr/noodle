// Renders the launch video.
//   node render.mjs                 full render: frames, sound, mp4, contact sheet
//   node render.mjs --still 3.2,9   only PNG stills at those seconds, into out/stills/
//   node render.mjs --workers 8     how many Chrome instances render frames in parallel
//   node render.mjs --keep          keep out/frames/ after encoding
//   node render.mjs --encode-only   skip the frames, re-make sound and mp4 from out/frames/
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync, spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import puppeteer from 'puppeteer-core';
import {FPS, FRAMES, DURATION, W, H} from './src/timeline.js';
import {render as renderAudio, writeWav} from './audio/synth.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..'); // project root, so the page can load core/assets and core/fonts
const OUT = path.join(HERE, 'out');
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? (args[i + 1] ?? true) : null; };
const WORKERS = +(opt('--workers') || Math.max(2, Math.min(12, os.cpus().length - 4)));

const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.png': 'image/png'};
function serve() {
    return new Promise(res => {
        const srv = http.createServer((req, rsp) => {
            const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0])));
            if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { rsp.writeHead(404); rsp.end(); return; }
            rsp.writeHead(200, {'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream'});
            fs.createReadStream(p).pipe(rsp);
        });
        srv.listen(0, '127.0.0.1', () => res(srv));
    });
}

async function openPage(url) {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: true,
        args: ['--hide-scrollbars', '--force-device-scale-factor=1', '--font-render-hinting=none', '--disable-lcd-text', '--mute-audio', `--window-size=${W},${H}`],
    });
    const page = await browser.newPage();
    await page.setViewport({width: W, height: H, deviceScaleFactor: 1});
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(url, {waitUntil: 'load'});
    await page.waitForFunction('window.__ready !== undefined');
    await page.evaluate('window.__ready');
    if (errors.length) throw new Error(errors.join('\n'));
    return {browser, page, errors};
}

async function shoot(page, frame, file) {
    await page.evaluate(f => new Promise(r => { window.renderFrame(f); requestAnimationFrame(() => requestAnimationFrame(r)); }), frame);
    await page.screenshot({path: file, type: 'png', optimizeForSpeed: true, captureBeyondViewport: false});
}

async function main() {
    const srv = await serve();
    const url = `http://127.0.0.1:${srv.address().port}/video/src/index.html`;
    fs.mkdirSync(OUT, {recursive: true});

    const still = opt('--still');
    if (still) {
        const dir = path.join(OUT, 'stills');
        fs.mkdirSync(dir, {recursive: true});
        const {browser, page, errors} = await openPage(url);
        for (const s of String(still).split(',')) {
            const f = Math.min(FRAMES - 1, Math.round(parseFloat(s) * FPS));
            const file = path.join(dir, `t${(f / FPS).toFixed(2).padStart(6, '0')}.png`);
            await shoot(page, f, file);
            console.log(file);
        }
        if (errors.length) console.error(errors.join('\n'));
        await browser.close();
        srv.close();
        return;
    }

    const frames = path.join(OUT, 'frames');
    const from = +(opt('--from') || 0), to = +(opt('--to') || FRAMES);
    if (!args.includes('--encode-only')) {
        fs.rmSync(frames, {recursive: true, force: true});
        fs.mkdirSync(frames, {recursive: true});
        const todo = [];
        for (let f = from; f < to; f++) todo.push(f);
        const t0 = Date.now();
        let done = 0;
        console.log(`rendering ${todo.length} frames at ${FPS} fps with ${WORKERS} workers`);
        await Promise.all(Array.from({length: WORKERS}, async (_, w) => {
            const {browser, page, errors} = await openPage(url);
            // contiguous blocks keep each worker's frames close together
            const per = Math.ceil(todo.length / WORKERS);
            for (const f of todo.slice(w * per, (w + 1) * per)) {
                await shoot(page, f, path.join(frames, `${String(f).padStart(5, '0')}.png`));
                if (++done % 120 === 0) console.log(`  ${done}/${todo.length}  ${((Date.now() - t0) / 1000).toFixed(0)} s`);
            }
            if (errors.length) throw new Error(errors.join('\n'));
            await browser.close();
        }));
        console.log(`frames done in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    }
    srv.close();

    // sound, from the same timeline
    const wav = path.join(OUT, 'sfx.wav');
    const {L, R, placed} = renderAudio();
    writeWav(wav, L, R);
    fs.writeFileSync(path.join(OUT, 'sfx.cues.json'), JSON.stringify(placed, null, 1));
    console.log(`sound: ${placed.length} cues`);

    const mp4 = path.join(OUT, 'noodle-launch.mp4');
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(FPS), '-start_number', String(from), '-i', path.join(frames, '%05d.png'), '-i', wav,
        // fine film grain on luma only; it also dithers the dark gradients
        '-vf', 'noise=c0s=4:c0f=t,format=yuv420p',
        '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-tune', 'grain', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', String(FPS),
        '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-t', String(DURATION), '-movflags', '+faststart', mp4], {stdio: 'inherit'});
    // AAC overshoots sharp transients. Measure the decoded peak and trim the gain until it sits at -1 dBFS.
    const peakOf = file => {
        const r = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-vn', '-af', 'aformat=sample_fmts=flt,astats=metadata=0', '-f', 'null', '-'], {encoding: 'utf8'});
        return Math.max(...[...r.stderr.matchAll(/Peak level dB: (-?[\d.]+)/g)].map(m => +m[1]));
    };
    let gain = 0, pk = peakOf(mp4);
    for (let i = 0; i < 6 && !(pk <= -0.8 && pk >= -2); i++) {
        gain += -1.2 - pk;
        const tmp = mp4.replace(/\.mp4$/, '.tmp.mp4');
        execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', mp4, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', `volume=${gain.toFixed(2)}dB`,
            '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-t', String(DURATION), '-movflags', '+faststart', tmp], {stdio: 'inherit'});
        fs.renameSync(tmp, mp4);
        pk = peakOf(mp4);
    }
    console.log(`audio peak in the mp4: ${pk.toFixed(2)} dBFS (gain trim ${gain.toFixed(2)} dB)`);
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', mp4, '-vf', 'fps=1,scale=384:-1,tile=5x8:padding=4:color=0x333333', '-frames:v', '1', path.join(OUT, 'contact.png')], {stdio: 'inherit'});
    if (!args.includes('--keep')) fs.rmSync(frames, {recursive: true, force: true});
    console.log(`wrote ${mp4}`);
}

main().catch(e => { console.error(e); process.exit(1); });
