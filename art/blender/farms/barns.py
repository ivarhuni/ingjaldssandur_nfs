"""The working houses of the other farms: Ástún, Hraun and the three at Sæból.

Each keeps the outline and the openings of src/farm-barn.ts, src/saebol-barn.ts,
src/saebol-west-barn.ts and the sheds of src/farm-buildings.ts. Cast walls under
iron, sliding doors on a rail, boards that the wind has silvered. No barn here
is red with white crosses.
"""
import numpy as np
from kit import Model, lines, tint, unit
from parts import (WHITE, TRIM, ZINC, STONE, DARK, wall, window, door, sheet, ridge, gutter, downpipe, bulkhead, drift)
from brekka import gable, sliding, ramp, rung_ladder, STEEL
from houses import pitched, rains


def pit(m, x, y0, w, h, deep=1.1, floor=0x5d594f):
    """A dark bay behind an opening without a door: one sees a little way in."""
    a, b = w / 2, y0 + h
    z = -deep if m.level < 2 else -.05
    with m.at(x):
        dark = 0x45433b
        m.quad((-a, y0, z), (a, y0, z), (a, b, z), (-a, b, z), 'smooth', 0x35332d, ao=.34)
        if m.level < 2:
            m.quad((-a, y0, 0), (-a, y0, z), (-a, b, z), (-a, b, 0), 'smooth', dark, div=.5)
            m.quad((a, y0, z), (a, y0, 0), (a, b, 0), (a, b, z), 'smooth', dark, div=.5)
            m.quad((-a, y0, 0), (a, y0, 0), (a, y0, z), (-a, y0, z), 'smooth', floor, div=.5, stain=.6)
            m.quad((-a, b, z), (a, b, z), (a, b, 0), (-a, b, 0), 'smooth', dark, div=.5)


def frame(m, x, y0, w, h, color, t=.12, out=.05, wood='wood'):
    if m.level == 2:
        return
    for px, py, pw, ph in ((-w / 2 - t / 2, h / 2, t, h), (w / 2 + t / 2, h / 2, t, h), (0, h + t / 2, w + 2 * t, t)):
        m.box(x + px, y0 + py, out / 2, pw, ph, out + .02, wood, color, bevel=.005, skip='z', wear=.5)


def boarded(m, w, h, rise, color, z=.03, hole=None):
    """A gable of upright boards with laths over the joints."""
    top = lambda x: h + rise * (1 - np.abs(x) / (w / 2)) + .01
    if m.level == 2:
        m.poly([(-w / 2, h, z), (w / 2, h, z), (0, h + rise, z)], 'wood', color, wear=.5)
        return
    step = .19 if m.level == 0 else .76
    n = max(2, int(round(w / step)))
    xs = np.linspace(-w / 2, w / 2, n + 1)
    for a, b in zip(xs, xs[1:]):
        c = tint(color) * (1 + .16 * (m.random.random() - .5))
        lo = h
        if hole and abs((a + b) / 2 - hole[0]) < hole[2] / 2:
            y0, y1 = hole[1] - hole[3] / 2, hole[1] + hole[3] / 2
            m.quad((a, h, z), (b, h, z), (b, y0, z), (a, y0, z), 'wood', c, uv=(m.random.random() * 9, m.random.random() * 9), wear=.55)
            lo = y1
        p = [(a, lo, z), (b, lo, z), (b, max(top(b), lo), z), (a, max(top(a), lo), z)]
        if top(a) - lo < .012:
            p = [p[0], p[1], p[2]]
        elif top(b) - lo < .012:
            p = [p[0], p[1], p[3]]
        m.poly(p, 'wood', c, uv=(m.random.random() * 9, m.random.random() * 9), wear=.55)
        if m.level == 0 and abs(a) < w / 2 - .1 and not (hole and abs(a - hole[0]) < hole[2] / 2 + .02):
            m.box(a, (h + top(a)) / 2 - .02, z + .01, .035, top(a) - h - .06, .02, 'wood', c * .94, bevel=.003, skip='z', wear=.6)


def vents(m, top, zs, color=0xaab2b1, size=(.74, .52)):
    for z in zs:
        with m.at(0, top, z):
            m.box(0, size[1] / 2 - .08, 0, size[0] * .8, size[1], size[0] * .8, 'metal', color, bevel=.01, skip='y', wear=.5)
            if m.level < 2:
                m.box(0, size[1] + .08, 0, size[0] * 1.3, .05, size[0] * 1.3, 'metal', color, bevel=.01, wear=.6)
                for sx in (-1, 1):
                    for sz in (-1, 1):
                        m.box(sx * size[0] * .3, size[1] - .02, sz * size[0] * .3, .04, .2, .04, 'metal', color, bevel=0)


def shell(m, w, d, h, rise, sides, color, roof, over=.26, ends=.24, plinth=None, gables=('iron', 0xb8bdb9), age=.95, wear=.45, cap=None, pipe=ZINC, verge=0xd9d7cd, surf='render', foot=-2.6, base=0., back=True, extra=None):
    """Four walls and a gable roof. sides: name -> dict(windows=[(x, y, w, h)], holes=[(x, y, w, h)], draw=function in the frame of the wall)."""
    for name, yaw, span, out in (('front', 0, w, d / 2), ('back', 180, w, d / 2), ('right', 90, d, w / 2), ('left', -90, d, w / 2)):
        if name == 'back' and not back:
            continue
        s = sides.get(name, {})
        panes, holes = s.get('windows', []), s.get('holes', [])
        with m.at(yaw=yaw), m.at(z=out):
            wall(m, span, h, [(*p, .11) for p in panes] + [(*q, 0) for q in holes], s.get('color', color), surf=surf, plinth=plinth, age=age, uv=((yaw + 90) * .07, 0), step=.7, wear=wear if surf == 'iron' else .9, foot=foot, base=base)
            for i, (x, y, a, b) in enumerate(panes):
                window(m, x, y, a, b, [('v', 0)] if a < 1.25 else [('v', -1 / 6), ('v', 1 / 6)], seed=(x * .137 + span * .3) % 1, lit=1. if (i * 7 + int(span)) % 5 == 0 else 0., style='shed', depth=.1, color=0xd8d8d0, frame=.045)
            if name in ('front', 'back'):
                kind, tone = s.get('gable', gables)
                if kind == 'wood':
                    boarded(m, w, h, rise, tone, hole=s.get('loft'))
                elif kind == 'render':
                    if m.level == 2:
                        m.poly([(-w / 2, h, 0), (w / 2, h, 0), (0, h + rise, 0)], 'render', tone)
                    else:
                        gable(m, w, h, rise, tone, hole=s.get('loft'), surf='render', step=.8)
                else:
                    gable(m, w, h, rise, tone, hole=s.get('loft'), z=.02, wear=wear)
                if s.get('loft'):
                    lx, ly, lw, lh = s['loft']
                    with m.at(z=.02):
                        window(m, lx, ly, lw, lh, [('v', 0)], seed=.6, lit=0., style='shed', depth=.08, color=0xd8d8d0, frame=.045)
                if m.level < 2:
                    m.box(0, h - .005, .035, w + .02, .07, .05, 'paint', 0xd2d1c8, bevel=.006, wear=.4)
            if s.get('draw'):
                s['draw'](m)
    t, pitch = pitched(m, w, d, h, rise, over, ends, roof, wear, verge=verge, cap=cap, lift=.09)
    rains(m, w, d, h + .09, over, pitch, pipe, pipes=(1,))
    return t, pitch


def big_door(x, w, h, color, leaves=2, slab=1.8, lamp=True):
    def draw(m):
        with m.at(x):
            sliding(m, w, h, color, leaves=leaves)
            ramp(m, w + .6, slab)
            if lamp and m.level < 2:
                bulkhead(m, w / 2 + .45, h + .05, power=1.6)
    return draw


def both(*draws):
    def draw(m):
        for d in draws:
            d(m)
    return draw


def small_door(x, w, h, color):
    def draw(m):
        door(m, x, 0, w, h, color, boards=True, panels=False, depth=.12, frame=0xc9c8bf)
        if m.level < 2:
            m.box(x, -.12, .3, w + .3, .24, .62, 'smooth', 0x98968d, bevel=.012, stain=.4)
    return draw


def astun(level):
    """Gummi's workshop: cream walls, silvered boards in the gables, a faded red roof and blue-green doors."""
    m = Model(level, 61)
    w, d, h, rise = 8.9, 15.1, 3.2, 2.136
    panes = [((i - 1.5) * d / 4, h * .65, 1.42, .62) for i in range(4)]
    t, _ = shell(m, w, d, h, rise, dict(
        front=dict(holes=[(0, 1.325, 3.2, 2.65)], loft=(0, h + .92, .82, .62), draw=big_door(0, 3.2, 2.65, 0x7d989a)),
        back=dict(windows=[(-2.2, 2.1, 1.1, .62)], holes=[], draw=None), right=dict(windows=panes), left=dict(windows=panes)),
        0xe3dcc8, (0x9a5a4c, 0x9a5a4c), gables=('wood', 0xa9a392), plinth=(.42, 0x9c9b92, .03), wear=.62)
    vents(m, t, (-3.4, 1.2))
    if level == 0:
        with m.at(-w / 2, 0, -5.6, yaw=-90), m.at(z=.03):
            rung_ladder(m, 2.9)
    return m


def hraun(level):
    """The broad sheep house: grey cast walls, dark green iron in the gables and a low red roof."""
    m = Model(level, 62)
    w, d, h, rise = 20.9, 21.4, 3.5, 2.5
    side = lambda s: dict(windows=[(-s * d * (.116 + .103 * i - .5), h - .84, 1.08, .72) for i in range(5)],
                          holes=[(j * (d / 2 - .93), 1.24, 1.12, 2.46) for j in (-1, 1)],
                          draw=both(*[small_door(j * (d / 2 - .93), 1.12, 2.46, 0x7f9187) for j in (-1, 1)]))
    front = dict(windows=[(x, 2.35, 1.4, .62) for x in (-7.6, 7.6)], holes=[(0, 1.45, 3.0, 2.9)], draw=big_door(0, 3.0, 2.9, 0x8d9b91), loft=(0, h + 1.15, .9, .7))
    t, _ = shell(m, w, d, h, rise, dict(front=front, back=dict(windows=[(x, 2.35, 1.4, .62) for x in (-7.2, -2.4, 2.4, 7.2)]), right=side(1), left=side(-1)),
                 0xd9d8cc, (0x8e4a3e, 0x86453b), gables=('iron', 0x4f5e50), plinth=(.3, 0x8f8f88, .02), wear=.58)
    with m.at(0, t, 0):
        m.box(0, .20, 0, 1.1, .5, 3.28, 'metal', 0x8a9390, bevel=.01, skip='y', wear=.6)
        for s in (-1, 1):
            with m.at(s * .42, .56, 0, roll=-s * 20):
                m.box(0, 0, 0, .95, .03, 3.6, 'metal', 0x8e4a3e, bevel=.005, wear=.6)
        if level == 0:
            for k in np.linspace(-1.4, 1.4, 9):
                for s in (-1, 1):
                    m.box(s * .56, .22, k, .02, .34, .24, 'metal', 0x59615f, bevel=.002)
    vents(m, t, (-7.4, 7.4), size=(.6, .45))
    return m


def hraun_wing(level):
    """The hay barn at Hraun: tall, one slope of new zinc, the other red, and an open bay to the south."""
    m = Model(level, 63)
    w, d, h, rise = 8.45, 24.3, 5.75, 2.028
    bay, high = .2 * w, h - .87

    def end(m):
        pit(m, 0, 0, 2 * bay, high, 2.4)
        for s in (-1, 1):
            m.box(s * (bay + .09), high / 2, .04, .18, high, .12, 'smooth', 0xc9c8bf, bevel=.01, skip='z', stain=.4)
        m.box(0, high + .13, .05, 2 * bay + .5, .26, .14, 'smooth', 0xc9c8bf, bevel=.01, skip='z', stain=.3)
        if m.level < 2:
            # A heap of hay behind a gate of planks.
            for y in (.35, .75, 1.15):
                m.box(0, y, -.12, 2 * bay, .15, .035, 'wood', 0x9a927f, bevel=.004, wear=.7)
            with m.at(0, 0, -1.5):
                m.lathe([(1.45, 0), (1.25, .7), (.8, 1.45), (.2, 1.9), (0, 1.92)], 'turf', 0x9b8650, n=14, sharp=80)
    high_panes = [(x, h - .9, 1.05, .6) for x in (-8, 0, 8)]
    t, _ = shell(m, w, d, h, rise, dict(
        back=dict(holes=[(0, high / 2, 2 * bay, high)], draw=end), front=dict(holes=[(0, 1.5, 2.4, 3.0)], draw=big_door(0, 2.4, 3.0, 0x8d9b91, leaves=1), loft=(0, h + .8, .8, .7)),
        right=dict(windows=high_panes), left=dict()),
        0xd9d8cc, (0xb0b7b5, 0x9a5145), gables=('iron', 0x6d4f42), plinth=(.3, 0x8f8f88, .02), wear=.5)
    vents(m, t, (-8, -2.7, 2.7, 8), size=(.6, .45))
    return m


def west(level):
    """Four small gables in a row under rusty red sheets, and an older house across the back of them."""
    m = Model(level, 64)
    w, d = 15.1, 15.8
    n, pitch, back = 4, w / 4, d * .284
    depth, eave, rise, high = d - back, 2.59, 1.14, 3.22
    paints = [0x8f5f4c, 0x86543f, 0x7b4c3e, 0x95604a]
    walls = [0xd1c9b2, 0xd9d0bc, 0xd0c7b5, 0xd6d0be]
    with m.at(z=back / 2):
        for i in range(n):
            with m.at((i - 1.5) * pitch):
                with m.at(z=depth / 2):
                    gx = pitch / 2
                    wall(m, pitch, eave, [(0, 2.05, 1.30, .72, .11)], walls[i], age=1., uv=(i * 5, 0), step=.6, wear=.9, plinth=(.2, 0x96907f, .02))
                    if level == 2:
                        m.poly([(-gx, eave, 0), (gx, eave, 0), (0, eave + rise, 0)], 'render', walls[i])
                    else:
                        gable(m, pitch, eave, rise, walls[i], surf='render', step=.8, hole=(0, eave + .42, .34, .4) if level == 0 else None)
                        if level == 0:
                            with m.at(0, eave + .42, -.02):
                                m.quad((-.17, -.2, 0), (.17, -.2, 0), (.17, .2, 0), (-.17, .2, 0), 'smooth', 0x0d0e0e, ao=.2)
                                for k in range(4):
                                    with m.at(0, -.14 + k * .1, .02, pitch=30):
                                        m.box(0, 0, 0, .32, .012, .09, 'wood', 0x8a8474, bevel=0)
                    window(m, 0, 2.05, 1.30, .72, [('v', 0)], seed=i * .23 + .1, lit=1. if i == 1 else 0., style='shed', depth=.1, color=0xcfcec4, frame=.05)
                pitched(m, pitch, depth, eave, rise, .015, .13, (paints[i], paints[(i + 1) % 4]), .85, verge=0xa8a191, lips=(i == n - 1, i == 0), cap=0x7d5344)
            if i and level < 2:
                with m.at((i - 2) * pitch, eave, 0):
                    m.quad((-.16, .1, depth / 2 + .1), (.16, .1, depth / 2 + .1), (.16, .1, -depth / 2), (-.16, .1, -depth / 2), 'metal', 0x6e7372, div=1.5, stain=.6, wear=.8)
        for i in range(1, n):
            with m.at((i - 2) * pitch, 0, depth / 2):
                frame(m, 0, 0, .96, 1.9, 0x6c5a4c, .09, .06)
                if level < 2:
                    for k in range(6 if level == 0 else 2):
                        q = 6 if level == 0 else 2
                        m.box(-.48 + (k + .5) * .96 / q, .95, .035, .96 / q - .006, 1.88, .03, 'wood', tint(0x755246) * (1 + .15 * (m.random.random() - .5)), bevel=.004, skip='z', wear=.75)
                    for y in (.35, 1.5):
                        m.box(-.1, y, .056, .7, .04, .008, 'metal', 0x39413f, bevel=.001, skip='z')
                    m.box(.36, .95, .062, .05, .16, .03, 'metal', 0x2b3031, bevel=.004)
                else:
                    m.quad((-.48, 0, .04), (.48, 0, .04), (.48, 1.9, .04), (-.48, 1.9, .04), 'wood', 0x755246)
        for s in (-1, 1):
            with m.at(s * w / 2, 0, 0, yaw=s * 90):
                wall(m, depth, eave, [(-.8, 1.7, 1.1, .6, .11)], 0xc3bca7, age=1., uv=(20, 0), step=.6, wear=.9)
                window(m, -.8, 1.7, 1.1, .6, [('v', 0)], seed=.3, lit=0., style='shed', depth=.1, color=0xcfcec4, frame=.05)
                gutter(m, (-depth / 2, eave + .02, .03), (depth / 2, eave + .02, .03), ZINC)
    with m.at(0, 0, -depth / 2, yaw=90):
        shell(m, back, w, high, .87, dict(right=dict(windows=[(x, 2.1, 1.0, .6) for x in (-5.2, -1.2, 2.8)], holes=[(5.8, 1.0, 1.15, 2.0)], draw=small_door(5.8, 1.15, 2.0, 0x6b4a3c))),
              0xc6bfad, (0x8d5a48, 0x8d5a48), over=.14, ends=.13, gables=('render', 0xbdb6a4), wear=.9)
    return m


def zinc(level):
    """Sæból's long house: silver iron, a lean-to towards the sea, and the rusty cross house at its landward end."""
    m = Model(level, 65)
    w, d, h = 15.5, 33.3, 4.1
    cross, side = 8.8, 4.26
    a, b, H = w - side, d - cross, h - .41

    def bays(m):
        pit(m, -a * .394, 0, a * .15, H - .26, 1.6)
        frame(m, -a * .394, 0, a * .15, H - .26, 0xb9b5a9, .13, .08, 'smooth')
        with m.at(.039 * a):
            sliding(m, a * .44, H - .3, 0xa89c8a)
            ramp(m, a * .44 + .8, 2.2)
            if m.level == 0:
                # A little door for people in the big one.
                m.box(-.96, .98, .165, .95, 1.9, .03, 'wood', 0x7a6a58, bevel=.004, skip='z', wear=.7)
                m.box(-.6, 1.0, .19, .05, .16, .03, 'metal', 0x2b3031, bevel=.004)
        if m.level < 2:
            bulkhead(m, a * .39, H - .1, power=1.8)
    with m.at(-side / 2, 0, -cross / 2):
        t, _ = shell(m, a, b, H, 2.38, dict(
            back=dict(holes=[(-a * .394, (H - .26) / 2, a * .15, H - .26), (.039 * a, (H - .3) / 2, a * .44, H - .3)], draw=bays, loft=(0, H + 1.0, .8, .7)),
            left=dict(windows=[(x, 2.55, 1.2, .62) for x in (-9.6, -5.8, -2, 1.8, 5.6, 9.4)])),
            0xc0bfb5, (0xaab3b5, 0xaab3b5), gables=('iron', 0xa4a9a5), wear=.32, plinth=(.35, 0x94948c, .02))
        vents(m, t, (-8, -3, 2, 7), size=(.66, .5))
    # The lean-to.
    lh, rise = h - 1.1, .69
    with m.at(a / 2, 0, -cross / 2):
        with m.at(side / 2, 0, 0, yaw=90):
            panes = [(x, 1.95, 1.15, .6) for x in (-8.4, -4.2, 0, 4.2, 8.4)]
            wall(m, b, lh, [(*p, .11) for p in panes], 0xa9ada6, age=1., uv=(12, 0), step=.7)
            for i, (x, y, p, q) in enumerate(panes):
                window(m, x, y, p, q, [('v', 0)], seed=i * .21, lit=0., style='shed', depth=.1, color=0xcfcec4, frame=.045)
            gutter(m, (-b / 2 - .1, lh - .03, .22), (b / 2 + .1, lh - .03, .22), STEEL)
            downpipe(m, (b / 2 - .3, lh - .08, .28), 0, .04, STEEL)
        for s in (-1, 1):
            with m.at(0, 0, s * b / 2, yaw=0 if s > 0 else 180):
                lo, hi = (lh, lh + rise) if s < 0 else (lh + rise, lh)
                top = lambda x, lo=lo, hi=hi: lo + (hi - lo) * (x + side / 2) / side
                hole = [(0, (lh - .3) / 2, side - 1.0, lh - .3, 0)] if s < 0 else []
                wall(m, side, lh, hole, 0xa9ada6, top=top, age=1., uv=(30, 0), step=.7)
                if s < 0:
                    pit(m, 0, 0, side - 1.0, lh - .3, 2.2)
                    frame(m, 0, 0, side - 1.0, lh - .3, 0x9f9d92, .13, .06, 'smooth')
        slope = rise / side
        x0, x1, y1 = -side / 2, side / 2 + .22, lh - .22 * slope + .08
        sheet(m, (x1, y1, b / 2 + .2), (x1, y1, -b / 2 - .2), (x0, lh + rise + .08, -b / 2 - .2), (x0, lh + rise + .08, b / 2 + .2), 0xaab3b5, .34)
        for s in (-1, 1):
            if level < 2:
                m.beam((x0, lh + rise - .02, s * (b / 2 + .18)), (x1, y1 - .1, s * (b / 2 + .18)), .035, .17, 'paint', 0xcfcdc2, wear=.4)
    # The cross house.
    ch = h - .49

    def seaward(m):
        pit(m, 6.46, 0, 1.31, ch - .3, 1.3)
        frame(m, 6.46, 0, 1.31, ch - .3, 0xb5b4a8, .11, .06, 'smooth')
        m.box(-1.32, ch / 2 + .1, .1, .74, ch, .24, 'metal', 0xb6a68c, bevel=.01, skip='z', wear=.7)
    with m.at(0, 0, b / 2, yaw=90):
        shell(m, cross, w, ch, 1.19, dict(
            left=dict(windows=[(x, ch - 1.0, .91, 1.2) for x in (-6.3, 1.86)] + [(4.1, ch - 1.0, .91, 1.2)], holes=[(6.46, (ch - .3) / 2, 1.31, ch - .3)], draw=seaward),
            front=dict(holes=[(0, 1.15, .99, 2.3)], draw=small_door(0, .99, 2.3, 0x62645e)), right=dict(windows=[(x, 2.4, 1.1, .6) for x in (-5, 0, 5)])),
            0xcac7ba, (0xaab3b5, 0x935a45), gables=('iron', 0xb9b6aa), wear=.8, over=.22, plinth=(.35, 0x94948c, .02))
        # A flue through the rusty side.
        with m.at(-.62, ch + 1.0, -1.37):
            m.box(0, .55, 0, .8, 1.7, .8, 'metal', 0x9c8f7a, bevel=.01, wear=.8)
            m.box(0, 1.46, 0, 1.1, .05, 1.1, 'metal', 0x8d8a78, bevel=.01, wear=.8)
            if level < 2:
                for sx in (-1, 1):
                    m.box(sx * .34, 1.4, 0, .05, .2, .7, 'metal', 0x9c8f7a, bevel=0)
    return m


def zinc_yard(level):
    """The short tall house in the yard at Sæból, open towards the west for the big machines."""
    m = Model(level, 66)
    w, d, h = 11.5, 9.4, 3.2 + 1.95
    y0, hw, hh = .0, 5.57, h - 1.0

    def bay(m):
        pit(m, -1, y0, hw, hh, 3.2)
        frame(m, -1, y0, hw, hh, 0x9a9688, .16, .1, 'smooth')
        if m.level < 2:
            m.box(-1, hh + .06, .12, hw + .5, .1, .06, 'metal', 0x6d7577, bevel=.004)
            bulkhead(m, 2.6, hh + .1, power=2.)
            # A wheel and two pallets just inside.
            with m.at(.9, 0, -1.5, yaw=20):
                m.box(0, .08, 0, 1.2, .14, .8, 'wood', 0x9a8b70, wear=.7)
                m.box(0, .24, 0, 1.2, .14, .8, 'wood', 0x8f8268, wear=.7)
    with m.at(yaw=90):
        t, _ = shell(m, d, w, h, 1.45, dict(left=dict(holes=[(-1, hh / 2, hw, hh)], draw=bay), right=dict(windows=[(x, 3.4, 1.2, .7) for x in (-3.4, 0, 3.4)]),
                                            front=dict(windows=[(0, 3.5, 1.2, .7)]), back=dict(windows=[(0, 3.5, 1.2, .7)])),
                     0xc4c4ba, (0x8d5a4a, 0x8d5a4a), gables=('iron', 0xb4b6ae), wear=.62, plinth=(.5, 0x94948c, .02))
        vents(m, t, (-2.6, 2.6), size=(.66, .5))
    return m


def south(level):
    """The machine house at Sæból south: four grey-green doors in a row under a wide red roof."""
    m = Model(level, 67)
    w, d, h, rise = 20.9, 19.6, 3.7, 2.5
    xs, dw, dh = [((i + .5) / 4 - .5) * w for i in range(4)], 3.2, 3.14

    def doors(m):
        for i, x in enumerate(xs):
            with m.at(x):
                roller(m, dw, dh, [0x97a49b, 0x97a49b, 0xa3ada4, 0x97a49b][i])
        ramp(m, w - 1.4, 2.4)
        if m.level < 2:
            for x in (-w / 4, w / 4):
                bulkhead(m, x, dh + .1, power=1.8)
    panes = [((i + .5) / 5 - .5) * d for i in range(5)]
    t, _ = shell(m, w, d, h, rise, dict(
        front=dict(holes=[(x, dh / 2, dw, dh) for x in xs], draw=doors, loft=(0, h + 1.1, 1.1, .7)),
        right=dict(windows=[(x, h * .65, 1.58, .67) for x in panes]), left=dict(windows=[(x, h * .65, 1.58, .67) for x in panes]),
        back=dict(windows=[(x, 2.4, 1.4, .67) for x in (-7, 7)], holes=[(0, 1.05, 1.1, 2.1)], draw=small_door(0, 1.1, 2.1, 0x97a49b))),
        0xddd6c4, (0x8f4c3e, 0x8f4c3e), gables=('iron', 0xcdc7b6), plinth=(.4, 0x9b9a91, .03), wear=.5)
    vents(m, t, (-5.2, 0, 5.2))
    return m


def roller(m, w, h, color):
    """A folding door of ribbed steel with a row of small lights."""
    z = -.14
    if m.level == 2:
        m.quad((-w / 2, 0, z), (w / 2, 0, z), (w / 2, h, z), (-w / 2, h, z), 'metal', color)
        return
    frame(m, 0, 0, w, h, 0xc9c8bd, .12, .05, 'paint')
    for s in (-1, 1):
        q = [(s * w / 2, 0, 0), (s * w / 2, 0, z), (s * w / 2, h, z), (s * w / 2, h, 0)]
        m.quad(*(q if s < 0 else [q[1], q[0], q[3], q[2]]), 'render', 0xcfcabb, div=.6)
    m.quad((-w / 2, h, z), (w / 2, h, z), (w / 2, h, 0), (-w / 2, h, 0), 'render', 0xcfcabb, div=.6)
    n = 5
    for i in range(n):
        y0, y1 = i * h / n, (i + 1) * h / n
        if i == 3:
            for k in range(4):
                x = -w / 2 + (k + .5) * w / 4
                m.quad((x - .27, y0 + .16, z - .012), (x + .27, y0 + .16, z - .012), (x + .27, y1 - .16, z - .012), (x - .27, y1 - .16, z - .012), 'glass', (.13, .1, k * .27), stain=1. if k == 1 else 0., wear=1., ao=1.)
                for px, py, pw, ph in ((x - .28, (y0 + y1) / 2, .04, y1 - y0 - .28), (x + .28, (y0 + y1) / 2, .04, y1 - y0 - .28), (x, y0 + .15, .6, .04), (x, y1 - .15, .6, .04)):
                    m.box(px, py, z + .01, pw, ph, .03, 'rubber', 0x2d3231, bevel=0, skip='z')
            us = [-w / 2] + [v for k in range(4) for v in (-w / 2 + (k + .5) * w / 4 - .27, -w / 2 + (k + .5) * w / 4 + .27)] + [w / 2]
            m.grid([0, 0, z], [1, 0, 0], [0, 1, 0], np.array(us), np.array([y0 + .01, y0 + .16, y1 - .16, y1 - .01]), 'metal', color,
                   lambda u, v: (np.abs(v - (y0 + y1) / 2) < (y1 - y0) / 2 - .17) & (np.min([np.abs(u - (-w / 2 + (k + .5) * w / 4)) for k in range(4)], axis=0) < .26), wear=.3)
        else:
            m.quad((-w / 2, y0 + .01, z), (w / 2, y0 + .01, z), (w / 2, y1 - .01, z), (-w / 2, y1 - .01, z), 'metal', color, div=.8, stain=.5 if i == 0 else .1, wear=.3)
            if m.level == 0:
                for k in (1, 2, 3):
                    m.box(0, y0 + k * (y1 - y0) / 4, z + .004, w - .04, .02, .012, 'metal', color, bevel=.003, skip='z')
        m.quad((-w / 2, y0 - .01, z - .012), (w / 2, y0 - .01, z - .012), (w / 2, y0 + .012, z - .012), (-w / 2, y0 + .012, z - .012), 'rubber', 0x1d2020)
    m.box(0, .62, z + .03, .3, .05, .04, 'metal', 0x2b3031, bevel=.004)


def south_low(level):
    """The older half of the same farm: hay behind two board doors."""
    m = Model(level, 68)
    w, d, h, rise = 13.2, 17.3, 3.2, 2.5
    xs, dw, dh = (-3.3, 3.3), 3.0, 2.64
    panes = [((i + .5) / 5 - .5) * d for i in range(5)]
    t, _ = shell(m, w, d, h, rise, dict(
        front=dict(holes=[(x, dh / 2, dw, dh) for x in xs], draw=both(*[big_door(x, dw, dh, 0x7d5a48, lamp=x < 0, slab=1.6) for x in xs]), loft=(0, h + 1.05, 1.0, .8)),
        right=dict(windows=[(x, h * .65, 1.3, .62) for x in panes]), left=dict(windows=[(x, h * .65, 1.3, .62) for x in panes])),
        0xd6cfbd, (0x8f4c3e, 0x9a5a48), gables=('wood', 0x9d937f), plinth=(.35, 0x9b9a91, .03), wear=.7)
    vents(m, t, (-4, 4))
    return m


def tarred(level):
    """The old store at Hraun: tarred boards, white corners and a red roof, as at the trading places long ago."""
    m = Model(level, 69)
    w, d, h, rise = 4.8, 5.6, 2.8, 1.152
    tar, white = 0x574c42, 0xe9e6db

    def clad(m, span, hh, holes):
        if m.level == 2:
            m.quad((-span / 2, .3, 0), (span / 2, .3, 0), (span / 2, hh, 0), (-span / 2, hh, 0), 'wood', tar)
            return
        step = .17 if m.level == 0 else .56
        y = .3
        while y < hh - .01:
            y2 = min(y + step, hh)
            runs = [(-span / 2, span / 2)]
            for x, cy, a, b in holes:
                if y2 > cy - b / 2 + .005 and y < cy + b / 2 - .005:
                    runs = [r for lo, hi in runs for r in ((lo, min(hi, x - a / 2)), (max(lo, x + a / 2), hi)) if r[1] - r[0] > .02]
            for lo, hi in runs:
                c = tint(tar) * (1 + .3 * (m.random.random() - .5))
                m.quad((lo, y, .035), (hi, y, .035), (hi, y2, .008), (lo, y2, .008), 'wood', c, uv=(m.random.random() * 8, 0), wear=.25)
                m.quad((lo, y, .0), (hi, y, .0), (hi, y, .035), (lo, y, .035), 'wood', tint(tar) * .5)
            y = y2
    sides = dict(front=(w, d / 2, 0, [(0, 1.15, 1.7, 2.3)]), back=(w, d / 2, 180, [(0, 1.75, .8, .8)]), right=(d, w / 2, 90, [(-1.1, 1.75, .8, .9), (1.1, 1.75, .8, .9)]), left=(d, w / 2, -90, [(0, 1.75, .8, .9)]))
    for name, (span, out, yaw, holes) in sides.items():
        with m.at(yaw=yaw), m.at(z=out):
            wall(m, span, .3, [(0, 1.15, 1.7, 2.3, 0)] if name == 'front' else [], 0x8f8f88, surf='smooth', step=.8, z=.03, age=.9)
            clad(m, span, h, holes)
            if name in ('front', 'back'):
                boarded(m, w, h, rise, tar, z=.012)
            for x, y, a, b in holes:
                if name == 'front':
                    frame(m, x, 0, a, b, white, .11, .05, 'paint')
                    if level < 2:
                        for s in (-1, 1):
                            for k in range(5 if level == 0 else 1):
                                q = 5 if level == 0 else 1
                                m.box(s * .425 - .425 + (k + .5) * .85 / q, b / 2, -.03, .85 / q - .006, b - .02, .03, 'wood', tint(0x7e4438) * (1 + .1 * (m.random.random() - .5)), bevel=.004, skip='z', wear=.45)
                            for y2 in (.4, 1.9):
                                m.box(s * .5, y2, -.008, .6, .045, .01, 'metal', 0x262b2b, bevel=.001, skip='z')
                        m.box(0, -.06, .3, 2.0, .2, .6, 'smooth', 0x98968d, bevel=.012, stain=.4)
                        bulkhead(m, 1.15, 2.2, .03, power=1.2)
                    else:
                        m.quad((-.85, 0, .0), (.85, 0, .0), (.85, b, .0), (-.85, b, .0), 'wood', 0x7e4438)
                else:
                    with m.at(z=.04):
                        window(m, x, y, a, b, [('v', 0), ('h', .1)], seed=.2 + x * .1, lit=1. if name == 'left' else 0., style='shed', depth=.08, color=white, band=.09, frame=.045)
    if level < 2:
        for sx in (-1, 1):
            for sz in (-1, 1):
                m.box(sx * (w / 2 + .012), (h + .3) / 2, sz * (d / 2 + .012), .13, h - .3, .13, 'paint', white, bevel=.006, stain=.15, wear=.3)
    t, pitch = pitched(m, w, d, h, rise, .2, .18, (0x8b4438, 0x8b4438), .45, verge=white, lift=.06)
    return m


def smoke(level):
    """The smoke house at Hraun: black iron, a slate-blue roof, a stub of a chimney and a stack of birch and dung cakes."""
    m = Model(level, 70)
    w, d, h, rise = 3.6, 6.9, 2.8, .864
    dark, slate = 0x565c5c, 0x66757f
    for name, yaw, span, out in (('front', 0, w, d / 2), ('back', 180, w, d / 2), ('right', 90, d, w / 2), ('left', -90, d, w / 2)):
        with m.at(yaw=yaw), m.at(z=out):
            hole = [(0, 1.05, 1.0, 2.0, 0)] if name == 'front' else [(1.6, 1.9, .5, .4, .06)] if name == 'right' else []
            wall(m, span, .35, [(0, 1.05, 1.0, 2.0, 0)] if name == 'front' else [], 0x8a8b85, surf='smooth', step=.8, z=.03, age=1.)
            wall(m, span, h, hole, dark, surf='iron', foot=.34, base=.34, step=.8, wear=.42, age=.5)
            if name in ('front', 'back'):
                gable(m, w, h, rise, dark, wear=.42)
            if name == 'front':
                door(m, 0, .02, 1.0, 2.0, 0x6d4a34, boards=True, panels=False, depth=.05, frame=0x9a9484)
                if level < 2:
                    bulkhead(m, .8, 2.05, power=.9)
            if name == 'right':
                window(m, 1.6, 1.9, .5, .4, [], seed=.8, lit=1., style='shed', depth=.06, color=0x9a9484, frame=.04)
            if name == 'left' and level < 2:
                # Fuel under the eaves.
                r = np.random.default_rng(4)
                for row in range(7 if level == 0 else 3):
                    q = 1 if level == 0 else 2.3
                    x = -2.2
                    while x < 1.2:
                        g = r.uniform(.10, .15) * q
                        m.tube([(x + g / 2, .08 + row * .125 * q + g * .3, .06), (x + g / 2, .08 + row * .125 * q + g * .3, .50 + r.uniform(-.05, .05))], g * .5, 'wood', tint([0xb9b0a0, 0xa99a84, 0x8c7c66][r.integers(3)]), n=7, wear=.3)
                        x += g * 1.03
                for x in (-2.3, 1.3):
                    m.box(x, .55, .28, .07, 1.15, .4, 'wood', 0x8d8574, bevel=.004, wear=.7)
    t, pitch = pitched(m, w, d, h, rise, .18, .16, (slate, slate), .5, verge=0x8d8878, lift=.06)
    m.tube([(0, t - .1, -1.7), (0, t + .62, -1.7)], .13, 'metal', 0x5b5f5e, n=12, wear=.8)
    if level < 2:
        with m.at(0, t + .72, -1.7):
            m.lathe([(.24, 0), (.05, .13), (0, .14)], 'metal', 0x5b5f5e, n=12, wear=.8)
            for k in range(3):
                q = k * 2.09
                m.tube([(.12 * np.cos(q), -.12, .12 * np.sin(q)), (.17 * np.cos(q), .02, .17 * np.sin(q))], .008, 'metal', 0x5b5f5e, n=4)
    return m


MODELS = {'barn-astun': astun, 'barn-hraun': hraun, 'barn-hraun-wing': hraun_wing, 'barn-west': west, 'barn-zinc': zinc, 'barn-zinc-yard': zinc_yard,
          'shed-south': south, 'shed-south-low': south_low, 'shed-tarred': tarred, 'shed-smoke': smoke}
