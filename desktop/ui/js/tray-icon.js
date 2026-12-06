// The tray wants pixels, the poses are SVG. Draw the pose into a small canvas and hand over RGBA.
import {asset} from './dom.js';

const SIZE = 32;
const cache = new Map();

export async function trayIcon(name) {
    if (cache.has(name))
        return cache.get(name);
    const img = new Image();
    img.src = asset(name);
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    // fit by height, centred; the mini poses are 36 x 56, the knot is wider
    const ratio = (name === 'mini-knot' ? 44 : 36) / 56;
    const w = SIZE * ratio;
    ctx.drawImage(img, (SIZE - w) / 2, 0, w, SIZE);
    const icon = {w: SIZE, h: SIZE, rgba: Array.from(ctx.getImageData(0, 0, SIZE, SIZE).data)};
    cache.set(name, icon);
    return icon;
}
