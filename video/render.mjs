// Renders the launch video.
//   node render.mjs                 full render: frames, sound, mp4, contact sheet
//   node render.mjs --still 3.2,9   only PNG stills at those seconds, into out/stills/
//   node render.mjs --workers 8     how many Chrome instances render frames in parallel
//   node render.mjs --keep          keep out/frames/ after encoding
//   node render.mjs --encode-only   skip the frames, re-make sound and mp4 from out/frames/
//   --final    encode with the original libx264 settings (default is the fast NVENC draft)
//   --cpu      render with SwiftShader instead of the NVIDIA GPU
//   --out DIR  write to DIR instead of ./out (for benchmarks)
//   --force    start even if another render/ffmpeg/headless Chrome is running
//   add --v2 to any of these to work on version 2 (src/v2/), which writes its own *-v2 files
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync, spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import puppeteer from 'puppeteer-core';
import {render as renderAudio, writeWav} from './audio/synth.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..'); // project root, so the page can load core/assets and core/fonts
const OUT = process.argv.includes('--out') ? path.resolve(process.argv[process.argv.indexOf('--out') + 1]) : path.join(HERE, 'out');
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? (args[i + 1] ?? true) : null; };
const WORKERS = +(opt('--workers') || 4);
// Which version. v1 and v2 share src/grid.js, src/kit.js, src/noodle.js and src/style.css;
// each has its own timeline and shots, and writes its own output files so neither overwrites the other.
const V2 = args.includes('--v2');
const T = await import(V2 ? './src/v2/timeline.js' : './src/timeline.js');
const {FPS, FRAMES, DURATION, W, H} = T;
const SUF = V2 ? '-v2' : '';
const PAGE = V2 ? '/video/src/v2/index.html' : '/video/src/index.html';
// v1 was encoded for maximum quality (111 MB). v2 lands near 15 MB: a lighter, static luma
// dither that the encoder can predict, CRF 19, and aq-mode 3, which spends bits on dark flat areas
// so the gradients do not band.
const FINAL_VIDEO_ARGS = V2
    ? ['-vf', 'noise=c0s=3:c0f=u,format=yuv420p', '-c:v', 'libx264', '-preset', 'slower', '-crf', '19', '-x264-params', 'aq-mode=3:aq-strength=0.9:deblock=-1,-1',
        '-profile:v', 'high', '-pix_fmt', 'yuv420p']
    // fine film grain on luma only; it also dithers the dark gradients
    : ['-vf', 'noise=c0s=4:c0f=t,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-tune', 'grain', '-profile:v', 'high', '-pix_fmt', 'yuv420p'];
// draft: NVENC on the GPU, same filter chain. -x264-params, -tune grain and -crf are libx264-only, so they have no equivalent here.
const VIDEO_ARGS = args.includes('--final') ? FINAL_VIDEO_ARGS : ['-vf', FINAL_VIDEO_ARGS[1], ...['-c:v', 'h264_nvenc', '-preset', 'p6', '-tune', 'hq', '-rc', 'vbr', '-cq', '20', '-b:v', '0', '-profile:v', 'high', '-pix_fmt', 'yuv420p']];
const AUDIO_BR = V2 ? '192k' : '256k';

// Render lock: refuse to start while another render, ffmpeg or headless Chrome is running (--force overrides).
// Our own process tree (ancestors and descendants) is ignored.
function assertIdle() {
    if (args.includes('--force')) return;
    const rows = spawnSync('ps', ['-eo', 'pid=,ppid=,comm=,args='], {encoding: 'utf8'}).stdout.split('\n')
        .map(l => l.trim().match(/^(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/)).filter(Boolean).map(m => ({pid: +m[1], ppid: +m[2], comm: m[3], cmd: m[4]}));
    const own = new Set([process.pid]);
    for (let grew = true; grew;) { grew = false; for (const r of rows) if (own.has(r.ppid) && !own.has(r.pid)) { own.add(r.pid); grew = true; } }
    for (let p = process.pid, r; (r = rows.find(x => x.pid === p)) && r.ppid > 1; p = r.ppid) own.add(r.ppid);
    const busy = rows.filter(r => !own.has(r.pid) && (r.comm === 'ffmpeg' || (r.comm === 'node' && /render(\.mjs|_film)/.test(r.cmd)) || (/chrome/.test(r.comm) && /--headless/.test(r.cmd))));
    if (busy.length) {
        console.error('Another render is running on this machine; refusing to start (use --force to override):');
        for (const r of busy.slice(0, 8)) console.error(`  ${r.pid} ${r.cmd.slice(0, 110)}`);
        process.exit(2);
    }
}

// Chrome rasteriser. Default: the NVIDIA GPU through ANGLE/Vulkan. --cpu: the old SwiftShader software path.
const GPU_ARGS = ['--use-angle=vulkan', '--enable-features=Vulkan', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'];
const CPU_ARGS = ['--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader'];
const CHROME_GL = args.includes('--cpu') ? CPU_ARGS : GPU_ARGS;
let rendererLogged = false;
async function logRenderer(page) {
    if (rendererLogged) return;
    rendererLogged = true;
    const r = await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return 'NO WEBGL'; const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER); });
    console.log(`WebGL renderer: ${r}`);
    if (/swiftshader|llvmpipe|software|NO WEBGL/i.test(r) && !args.includes('--cpu')) console.warn('!!!!! WARNING: Chrome fell back to SOFTWARE rendering (SwiftShader/CPU), not the GPU !!!!!');
}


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
        args: [...CHROME_GL, '--hide-scrollbars', '--force-device-scale-factor=1', '--font-render-hinting=none', '--disable-lcd-text', '--mute-audio', `--window-size=${W},${H}`],
    });
    const page = await browser.newPage();
    await page.setViewport({width: W, height: H, deviceScaleFactor: 1});
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(url, {waitUntil: 'load'});
    await page.waitForFunction('window.__ready !== undefined');
    await page.evaluate('window.__ready');
    await logRenderer(page);
    if (errors.length) throw new Error(errors.join('\n'));
    return {browser, page, errors};
}

async function shoot(page, frame, file) {
    await page.evaluate(f => new Promise(r => { window.renderFrame(f); requestAnimationFrame(() => requestAnimationFrame(r)); }), frame);
    await page.screenshot({path: file, type: 'png', optimizeForSpeed: true, captureBeyondViewport: false});
}

async function main() {
    assertIdle();
    const srv = await serve();
    const url = `http://127.0.0.1:${srv.address().port}${PAGE}`;
    fs.mkdirSync(OUT, {recursive: true});

    const still = opt('--still');
    if (still) {
        const dir = path.join(OUT, 'stills' + SUF);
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

    const frames = path.join(OUT, 'frames' + SUF);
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
    const wav = path.join(OUT, `sfx${SUF}.wav`);
    const {L, R, placed} = renderAudio(T.cues(), DURATION);
    writeWav(wav, L, R);
    fs.writeFileSync(path.join(OUT, `sfx${SUF}.cues.json`), JSON.stringify(placed, null, 1));
    console.log(`sound: ${placed.length} cues`);

    const mp4 = path.join(OUT, `noodle-launch${SUF}.mp4`);
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(FPS), '-start_number', String(from), '-i', path.join(frames, '%05d.png'), '-i', wav,
        ...VIDEO_ARGS, '-r', String(FPS),
        '-c:a', 'aac', '-b:a', AUDIO_BR, '-ar', '48000', '-t', String(DURATION), '-movflags', '+faststart', mp4], {stdio: 'inherit'});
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
            '-c:a', 'aac', '-b:a', AUDIO_BR, '-ar', '48000', '-t', String(DURATION), '-movflags', '+faststart', tmp], {stdio: 'inherit'});
        fs.renameSync(tmp, mp4);
        pk = peakOf(mp4);
    }
    console.log(`audio peak in the mp4: ${pk.toFixed(2)} dBFS (gain trim ${gain.toFixed(2)} dB)`);
    const rows = Math.ceil(DURATION / 5);
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', mp4, '-vf', `fps=1,scale=384:-1,tile=5x${rows}:padding=4:color=0x333333`, '-frames:v', '1', path.join(OUT, `contact${SUF}.png`)], {stdio: 'inherit'});
    if (!args.includes('--keep')) fs.rmSync(frames, {recursive: true, force: true});
    console.log(`wrote ${mp4}`);
}

main().catch(e => { console.error(e); process.exit(1); });
