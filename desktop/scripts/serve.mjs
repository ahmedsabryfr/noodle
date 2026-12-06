// A static server for mock mode. No dependencies.
//   node scripts/serve.mjs [port]   then open http://localhost:<port>/mock/
// /core/* comes straight from the repo's core/, /mock/* from desktop/mock/, the rest from desktop/ui/.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {dirname, extname, join, normalize} from 'node:path';
import {fileURLToPath} from 'node:url';

const desktop = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROOTS = [['/core/', join(desktop, '..', 'core')], ['/mock/', join(desktop, 'mock')], ['/', join(desktop, 'ui')]];
const TYPES = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.json': 'application/json', '.png': 'image/png',
};

export function serve(port = 5178) {
    const server = createServer(async (req, res) => {
        let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
        if (path.endsWith('/'))
            path += 'index.html';
        const [prefix, dir] = ROOTS.find(([p]) => path.startsWith(p));
        const file = normalize(join(dir, path.slice(prefix.length)));
        if (!file.startsWith(dir)) {
            res.writeHead(403).end();
            return;
        }
        try {
            const body = await readFile(file);
            res.writeHead(200, {'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store'});
            res.end(body);
        } catch {
            res.writeHead(404).end('not found');
        }
    });
    return new Promise(resolve => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const port = Number(process.argv[2] ?? 5178);
    await serve(port);
    console.log(`Noodle mock desktop: http://localhost:${port}/mock/`);
}
