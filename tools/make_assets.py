#!/usr/bin/env python3
"""Writes Noodle's poses to core/assets as standalone SVG files."""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
import noodle as N

OUT = os.path.join(os.path.dirname(__file__), '..', 'core', 'assets')
os.makedirs(OUT, exist_ok=True)


def save(name, svg):
    # standalone files have no page around them, so drop the html-only bits
    svg = re.sub(r' class="[^"]*"', '', svg, count=1)
    svg = svg.replace('style="overflow:visible;"', '').replace(' style="overflow:visible"', '')
    with open(os.path.join(OUT, name + '.svg'), 'w') as f:
        f.write(svg)


BIG_VB = '-14 -24 128 156'
BLINK = {'open': 'shut', 'wide': 'shut', 'droopy': 'shut', 'worried': 'squeeze', 'sleepy': 'shut'}

for name, p in N.POSES.items():
    save(name, N.pose(name, vb=BIG_VB))
    if p['eyes'] in BLINK:
        save(name + '-blink', N.pose(name, vb=BIG_VB, eyes=BLINK[p['eyes']]))

save('puddle', N.puddle().replace('viewBox="0 0 160 80"', 'viewBox="-6 6 172 76"'))

# hanging down from the top bar, head at the bottom of the J
PEEK = dict(d='M66 92 C66 120 34 120 34 92 C34 60 34 30 34 -40', head=(66, 92), eyes='wide', mouth='smile', brows='up', look=(-.6, -.6))
save('peek', N.noodle(vb='0 0 100 130', **PEEK))
save('peek-blink', N.noodle(vb='0 0 100 130', **dict(PEEK, eyes='shut')))

# lying across the top of a card, head hanging over the left edge
DRAPE = dict(d='M46 96 C44 52 60 36 116 36 C210 36 300 42 356 36 C386 33 390 66 386 150', head=(46, 96), R=22, W=28,
             eyes='droopy', mouth='flat', angle=10)
save('drape', N.noodle(vb='0 0 420 130', over=N.sweat(84, 104, 1.5, -20), **DRAPE))

# full length, for a tall monitor
TALL = dict(d='M100 60 C86 180 122 300 98 430 C88 500 104 556 150 566 C170 570 184 569 196 568', head=(100, 60), R=42, W=56,
            eyes='happy', mouth='big')
save('tall', N.noodle(vb='0 0 244 610', over=N.sparkle(186, 70, 2.2) + N.sparkle(22, 150, 1.6, N.C['mint']) + N.sparkle(190, 210, 1.3), **TALL))


def mini_face(eyes, mouth):
    """At 24 px a full face is mush. Two eyes, nothing else."""
    o = []
    for sx in (-1, 1):
        x = sx * 5.4
        if eyes == 'happy':
            o.append(f'<path d="M{x - 3} 1 Q{x} -4.4 {x + 3} 1" fill="none" stroke="{N.C["eye"]}" stroke-width="2.6" stroke-linecap="round"/>')
        elif eyes in ('droopy', 'sleepy'):
            o.append(f'<path d="M{x - 3} -.4 L{x + 3} -.4" stroke="{N.C["eye"]}" stroke-width="2.8" stroke-linecap="round"/>')
        elif eyes == 'worried':
            a = -2.6 * sx
            o.append(f'<path d="M{x + a} -2.8 L{x - a} 0 L{x + a} 2.8" fill="none" stroke="{N.C["eye"]}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>')
        else:
            r = 3.9 if eyes == 'wide' else 3.3
            o.append(f'<ellipse cx="{x}" cy="-.6" rx="{r * .82}" ry="{r}" fill="{N.C["eye"]}"/>')
    return ''.join(o)


_face = N.face
for name, p in N.MINI.items():
    p = dict(p)
    N.face = lambda eyes='open', mouth='smile', *a, **k: mini_face(eyes, mouth)
    head_over = N.headphones() if name == 'held' else ''
    over = N.sweat(30, 4, .8, 25) if name == 'knot' else ''
    save('mini-' + name, N.noodle(p.pop('d'), p.pop('head'), R=10.5, W=10, vb=('-4 -8 44 56' if name == 'knot' else '4 -8 36 56'), head_over=head_over, over=over, shine=False, **p))
N.face = _face
print('wrote', len(os.listdir(OUT)), 'files to', os.path.normpath(OUT))
