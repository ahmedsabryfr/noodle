"""Noodle the mascot: one drawing function, many poses. Emits inline SVG."""
import itertools

_uid = itertools.count(1)

C = dict(out='#4a1a14', body='#ffc95c', shade='#ef9a3c', hl='#fff4cf', eye='#2b1010', blush='#ff8f7e',
         mouth='#8a2a22', sweat='#8fd6ff', mint='#7ef0c4', tomato='#ff6f61')


def face(eyes='open', mouth='smile', look=(0, 0), brows=None, blush=True, uid=0):
    """Face drawn for a head of radius 14, centred on 0,0."""
    lx, ly = look
    o = []
    # head shine
    o.append(f'<ellipse cx="-5.5" cy="-8.2" rx="3.6" ry="1.9" transform="rotate(-28 -5.5 -8.2)" fill="{C["hl"]}" opacity=".95"/>')
    if blush:
        o.append(f'<ellipse cx="-9" cy="3.4" rx="2.6" ry="1.5" fill="{C["blush"]}" opacity=".8"/>'
                 f'<ellipse cx="9" cy="3.4" rx="2.6" ry="1.5" fill="{C["blush"]}" opacity=".8"/>')
    e = []
    for sx in (-1, 1):
        x = sx * 5.2 + lx
        y = -1.2 + ly
        if eyes in ('open', 'wide', 'droopy', 'sleepy', 'worried'):
            rx, ry = (2.5, 3.3) if eyes != 'wide' else (2.9, 3.8)
            e.append(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{C["eye"]}"/>')
            e.append(f'<circle cx="{x + .9}" cy="{y - 1.3}" r="{1.05 if eyes == "wide" else .9}" fill="#fff"/>')
            if eyes == 'wide':
                e.append(f'<circle cx="{x - .9}" cy="{y + 1.4}" r=".45" fill="#fff"/>')
            if eyes in ('droopy', 'sleepy'):
                cut = .2 if eyes == 'droopy' else 1.4
                # eyelid: body coloured cap over the top of the eye
                e.append(f'<path d="M{x - 3.4} {y + cut} C{x - 3.4} {y - 5} {x + 3.4} {y - 5} {x + 3.4} {y + cut} Z" fill="{C["body"]}"/>')
                e.append(f'<path d="M{x - 3.1} {y + cut} L{x + 3.1} {y + cut}" stroke="{C["out"]}" stroke-width="1.1" stroke-linecap="round"/>')
        elif eyes == 'happy':
            e.append(f'<path d="M{x - 2.6} {y + 1} Q{x} {y - 3} {x + 2.6} {y + 1}" fill="none" stroke="{C["eye"]}" stroke-width="1.7" stroke-linecap="round"/>')
        elif eyes == 'shut':
            e.append(f'<path d="M{x - 2.6} {y - .2} Q{x} {y + 2.2} {x + 2.6} {y - .2}" fill="none" stroke="{C["eye"]}" stroke-width="1.6" stroke-linecap="round"/>')
        elif eyes == 'squeeze':
            a, b = (-2.4, 2.4) if sx < 0 else (2.4, -2.4)
            e.append(f'<path d="M{x + a} {y - 2.2} L{x + b} {y} L{x + a} {y + 2.2}" fill="none" stroke="{C["eye"]}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>')
    o.append(f'<g class="n-eyes">{"".join(e)}</g>')
    if brows == 'worried':
        o.append(f'<path d="M-8.2 -6.6 L-3.2 -8.4 M8.2 -6.6 L3.2 -8.4" stroke="{C["eye"]}" stroke-width="1.4" stroke-linecap="round"/>')
    elif brows == 'up':
        o.append(f'<path d="M-7.6 -7.6 Q-5.2 -9.4 -2.8 -7.8 M7.6 -7.6 Q5.2 -9.4 2.8 -7.8" fill="none" stroke="{C["eye"]}" stroke-width="1.3" stroke-linecap="round"/>')
    m = {
        'smile': f'<path d="M-2.6 3.8 Q0 6.6 2.6 3.8" fill="none" stroke="{C["eye"]}" stroke-width="1.5" stroke-linecap="round"/>',
        'big': f'<path d="M-3.4 3.4 Q0 3.9 3.4 3.4 Q3 8.6 0 8.6 Q-3 8.6 -3.4 3.4 Z" fill="{C["mouth"]}" stroke="{C["eye"]}" stroke-width="1.2" stroke-linejoin="round"/><path d="M-1.6 7.4 Q0 6.2 1.6 7.4 Q0 8.4 -1.6 7.4Z" fill="#ff8f7e"/>',
        'flat': f'<path d="M-2 4.8 L2 4.8" stroke="{C["eye"]}" stroke-width="1.5" stroke-linecap="round"/>',
        'o': f'<ellipse cx="0" cy="5" rx="1.5" ry="1.9" fill="{C["mouth"]}" stroke="{C["eye"]}" stroke-width="1"/>',
        'small-o': f'<ellipse cx="0" cy="4.8" rx=".9" ry="1.1" fill="{C["eye"]}"/>',
        'wobbly': f'<path d="M-3.6 5.2 q.9 -1.3 1.8 0 t1.8 0 t1.8 0 t1.8 0" fill="none" stroke="{C["eye"]}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
        'frown': f'<path d="M-2.4 6 Q0 3.6 2.4 6" fill="none" stroke="{C["eye"]}" stroke-width="1.5" stroke-linecap="round"/>',
        'cat': f'<path d="M-3 4 Q-1.5 6 0 4.2 Q1.5 6 3 4" fill="none" stroke="{C["eye"]}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
        'none': '',
    }[mouth]
    o.append(m)
    return ''.join(o)


def sweat(x, y, s=1.0, rot=0):
    return (f'<g transform="translate({x} {y}) rotate({rot}) scale({s})"><path d="M0 -5 C2.5 -1.5 3.4 .6 3.4 2 A3.4 3.4 0 0 1 -3.4 2 C-3.4 .6 -2.5 -1.5 0 -5Z" '
            f'fill="{C["sweat"]}" stroke="#2a5a7a" stroke-width=".9"/><ellipse cx="-1.1" cy="1.6" rx=".8" ry="1.2" fill="#fff" opacity=".8"/></g>')


def sparkle(x, y, s=1.0, color=None):
    c = color or C['hl']
    return f'<path transform="translate({x} {y}) scale({s})" d="M0 -6 Q.8 -.8 6 0 Q.8 .8 0 6 Q-.8 .8 -6 0 Q-.8 -.8 0 -6Z" fill="{c}"/>'


def headphones(R=14):
    r = R + 2.2
    return (f'<path d="M{-r} 1 C{-r} {-r * 1.45} {r} {-r * 1.45} {r} 1" fill="none" stroke="{C["out"]}" stroke-width="5.2" stroke-linecap="round"/>'
            f'<path d="M{-r} 1 C{-r} {-r * 1.45} {r} {-r * 1.45} {r} 1" fill="none" stroke="#5c4152" stroke-width="2.6" stroke-linecap="round"/>'
            f'<rect x="{-r - 4.2}" y="-4.5" width="7.4" height="11" rx="3.4" fill="{C["mint"]}" stroke="{C["out"]}" stroke-width="1.6"/>'
            f'<rect x="{r - 3.2}" y="-4.5" width="7.4" height="11" rx="3.4" fill="{C["mint"]}" stroke="{C["out"]}" stroke-width="1.6"/>')


def noodle(d, head, R=14, W=20, vb='0 0 100 130', width=None, height=None, angle=0, eyes='open', mouth='smile',
           look=(0, 0), brows=None, blush=True, under='', over='', head_over='', cls='', style='', shadow=True,
           anim='', ground=None, shine=True, gray=False, clip=None):
    """d: path that starts at the head and runs to the tail. head: (x,y) centre of the head."""
    u = next(_uid)
    hx, hy = head
    ow = max(2.6, W * .17)
    k = W * .2
    size = ''
    if width:
        size += f' width="{width}"'
    if height:
        size += f' height="{height}"'
    s = R / 14
    body = C['body']
    parts = [f'<svg class="noodle {cls}" viewBox="{vb}"{size} style="overflow:visible;{style}" xmlns="http://www.w3.org/2000/svg">']
    if shadow:
        gy = ground if ground is not None else None
        if gy is not None:
            parts.append(f'<ellipse cx="{shadow if isinstance(shadow, (int, float)) and shadow is not True else hx}" cy="{gy}" rx="{W * 1.6}" ry="{W * .28}" fill="#000" opacity=".28"/>')
    if clip:
        parts.append(f'<defs><clipPath id="cl{u}">{clip}</clipPath></defs><g clip-path="url(#cl{u})">')
    parts.append(under)
    parts.append(f'<g class="{anim}">')
    segs = d if isinstance(d, list) else [d]
    for i, sd in enumerate(segs):
        hc = (f'<circle cx="{hx}" cy="{hy}" r="{R + ow}" fill="{C["out"]}"/>' if i == 0 else '')
        parts.append(f'<path d="{sd}" fill="none" stroke="{C["out"]}" stroke-width="{W + ow * 2}" stroke-linecap="round" stroke-linejoin="round"/>' + hc)
        if i == 0:
            parts.append(f'<mask id="nm{u}" maskUnits="userSpaceOnUse" x="-2000" y="-2000" width="6000" height="6000">'
                         f'<path d="{sd}" fill="none" stroke="#fff" stroke-width="{W}" stroke-linecap="round" stroke-linejoin="round"/>'
                         f'<circle cx="{hx}" cy="{hy}" r="{R}" fill="#fff"/></mask>')
        else:
            parts.append(f'<mask id="nm{u}_{i}" maskUnits="userSpaceOnUse" x="-2000" y="-2000" width="6000" height="6000">'
                         f'<path d="{sd}" fill="none" stroke="#fff" stroke-width="{W}" stroke-linecap="round" stroke-linejoin="round"/></mask>')
        mid = f'nm{u}' if i == 0 else f'nm{u}_{i}'
        parts.append(f'<g mask="url(#{mid})">')
        parts.append(f'<path d="{sd}" fill="none" stroke="{C["shade"]}" stroke-width="{W}" stroke-linecap="round" stroke-linejoin="round"/>'
                     + (f'<circle cx="{hx}" cy="{hy}" r="{R}" fill="{C["shade"]}"/>' if i == 0 else ''))
        parts.append(f'<g transform="translate({-k} {-k * .8})"><path d="{sd}" fill="none" stroke="{body}" stroke-width="{W}" stroke-linecap="round" stroke-linejoin="round"/>'
                     + (f'<circle cx="{hx}" cy="{hy}" r="{R}" fill="{body}"/>' if i == 0 else '') + '</g>')
        if shine:
            parts.append(f'<path d="{sd}" transform="translate({-W * .26} {-W * .22})" pathLength="100" stroke-dasharray="{"0 9 46 200" if i == 0 else "0 20 50 200"}" fill="none" stroke="{C["hl"]}" stroke-width="{W * .2}" stroke-linecap="round" opacity=".85"/>')
        parts.append('</g>')
        if i > 0:
            # hide the outline ring where this segment joins the previous one
            import re
            m = re.match(r'M\s*([-\d.]+)[ ,]+([-\d.]+)', sd)
            jx, jy = float(m.group(1)), float(m.group(2))
            parts.append(f'<circle cx="{jx - k * .5}" cy="{jy - k * .4}" r="{W * .5}" fill="{body}"/>')
    parts.append(f'<g transform="translate({hx} {hy}) rotate({angle}) scale({s})">{face(eyes, mouth, look, brows, blush)}{head_over}</g>')
    parts.append('</g>')
    parts.append(over)
    if clip:
        parts.append('</g>')
    parts.append('</svg>')
    out = ''.join(parts)
    if gray:
        pass
    return out


# ---------------------------------------------------------------- poses (100 x 130 box, ground at y=122)
GROUND = 122
POSES = {
    'upright': dict(d='M50 24 C50 50 49 80 50 104 C51 116 58 121 72 120', head=(50, 24), angle=0, eyes='open', mouth='big'),
    'lean': dict(d='M56 32 C47 44 45 72 47 98 C48 112 55 121 72 120', head=(56, 32), angle=8, eyes='open', mouth='smile'),
    'slump': dict(d='M66 50 C48 38 34 56 38 80 C40 98 44 112 52 118 C58 121 64 121 74 120', head=(66, 50), angle=22, eyes='droopy', mouth='flat'),
    'question': dict(d='M66 74 C76 56 72 30 50 28 C30 27 26 48 36 66 C44 80 46 96 46 106 C47 116 56 121 72 120', head=(66, 74), angle=-6,
                     eyes='wide', mouth='o', brows='up'),
    'knot': dict(d=['M30 22 C52 12 72 30 66 50 C60 70 30 72 30 56', 'M30 56 C30 42 58 46 58 68 C58 88 44 98 46 110 C48 119 58 121 72 120'], head=(30, 22),
                 angle=-14, eyes='worried', mouth='wobbly', brows='worried'),
    'stretch': dict(d='M50 4 C46 30 55 58 49 86 C46 102 50 116 60 119 C64 120 68 120 74 120', head=(50, 4), angle=0, eyes='happy', mouth='big'),
    'held': dict(d='M48 40 C50 62 48 86 49 104 C50 116 58 121 72 120', head=(48, 40), angle=-4, eyes='sleepy', mouth='small-o'),
}


def pose(name, width=None, height=None, **kw):
    p = dict(POSES[name])
    p.update(kw)
    extra_over = p.pop('over', '')
    head_over = p.pop('head_over', '')
    if name == 'knot':
        extra_over += sweat(10, 30, 1.1, -20) + sweat(56, 10, .9, 25)
    if name == 'stretch':
        extra_over += sparkle(80, 18, .9) + sparkle(20, 34, .7, C['mint']) + sparkle(84, 50, .55)
    if name == 'held':
        head_over += headphones()
    return noodle(p.pop('d'), p.pop('head'), width=width, height=height, over=extra_over, head_over=head_over, **p)


def puddle(width=None, height=None, eyes='droopy', mouth='wobbly', cls='', tear=True, look=(0, 0), brows='worried'):
    """Melted Noodle. Box 0 0 160 80."""
    u = next(_uid)
    blob = ('M14 66 C6 66 4 58 14 55 C26 52 32 54 40 50 C46 30 58 20 74 20 C92 20 104 32 108 48 C118 52 132 50 146 55 '
            'C156 58 156 67 146 68 C120 72 40 71 14 66 Z')
    size = (f' width="{width}"' if width else '') + (f' height="{height}"' if height else '')
    o = [f'<svg class="noodle {cls}" viewBox="0 0 160 80"{size} style="overflow:visible" xmlns="http://www.w3.org/2000/svg">']
    o.append(f'<defs><clipPath id="pc{u}"><path d="{blob}"/></clipPath></defs>')
    o.append(f'<ellipse cx="80" cy="70" rx="76" ry="8" fill="#000" opacity=".25"/>')
    o.append(f'<path d="{blob}" fill="{C["out"]}" stroke="{C["out"]}" stroke-width="7" stroke-linejoin="round"/>')
    o.append(f'<g clip-path="url(#pc{u})"><rect width="160" height="80" fill="{C["shade"]}"/>'
             f'<path d="{blob}" transform="translate(-3 -4)" fill="{C["body"]}"/>'
             f'<path d="M50 44 C54 32 62 26 72 25" fill="none" stroke="{C["hl"]}" stroke-width="4" stroke-linecap="round" opacity=".9"/>'
             f'<path d="M22 58 C40 56 120 56 140 59" fill="none" stroke="{C["hl"]}" stroke-width="2.4" stroke-linecap="round" opacity=".55"/></g>')
    o.append(f'<g transform="translate(74 40) scale(1.15)">{face(eyes, mouth, look, brows).replace(C["body"], C["body"])}</g>')
    if tear:
        o.append(sweat(98, 44, .9, 10))
    o.append('</svg>')
    return ''.join(o)


# ---------------------------------------------------------------- mini poses for the top bar (box 0 0 44 48)
MINI = {
    'upright': dict(d='M20 13 C20 22 20 30 20 36 C20 42 25 44 33 43', head=(20, 13), angle=0, eyes='open', mouth='smile'),
    'lean': dict(d='M24 16 C19 21 19 30 19 36 C19 42 25 44 33 43', head=(24, 16), angle=8, eyes='open', mouth='smile'),
    'slump': dict(d='M28 22 C18 15 12 26 14 34 C15 41 22 44 33 43', head=(28, 22), angle=22, eyes='droopy', mouth='flat'),
    'question': dict(d='M30 27 C35 18 31 8 22 9 C13 10 12 20 16 28 C18 34 18 40 22 42 C25 44 29 43 33 43', head=(30, 27), angle=-6, eyes='wide', mouth='o'),
    'knot': dict(d=['M12 9 C23 4 32 13 29 22 C26 31 12 31 12 25', 'M12 25 C12 18 26 20 26 30 C26 38 20 41 22 43 C24 44 28 43 33 43'], head=(12, 9), angle=-14,
                 eyes='worried', mouth='wobbly', brows='worried'),
    'stretch': dict(d='M20 4 C18 16 23 26 20 36 C19 42 25 44 33 43', head=(20, 4), angle=0, eyes='happy', mouth='big'),
    'held': dict(d='M20 17 C20 26 20 32 20 37 C20 42 25 44 33 43', head=(20, 17), angle=-4, eyes='sleepy', mouth='small-o'),
}


def mini(name, height=22, **kw):
    p = dict(MINI[name])
    p.update(kw)
    head_over = headphones() if name == 'held' else ''
    over = ''
    if name == 'knot':
        over = sweat(28, 5, .7, 25)
    w = round(height * 44 / 48, 1)
    return noodle(p.pop('d'), p.pop('head'), R=9.5, W=10, vb='0 0 44 48', width=w, height=height, head_over=head_over, over=over,
                  shine=False, **p)
