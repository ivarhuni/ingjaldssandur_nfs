"""The other houses of the valley: Hraun, Ástún, the three at Sæból and the hall Vonaland.

Footprints, eaves, ridges and openings are those of src/farm-houses.ts,
src/saebol-*.ts and src/farm-buildings.ts, so signs, lights and paths still fit.
What each is made of, and its colours, give each farm a face of its own.
"""
import numpy as np
from kit import Model, lines, unit
from parts import (WHITE, TRIM, ZINC, STONE, DARK, wall, window, door, steps, sheet, snowed, ridge, gutter, downpipe, bulkhead, rain_marks, fade)
from brekka import eaves, hip_roof, gable


def pitched(m, w, d, h, rise, over, ends, colors, wear=.35, verge=TRIM, cap=None, z=0., soffit=0xb9b5a8, lips=(True, True), lift=.05):
    """A gable roof along z over a house w wide. colors: right and left side. Returns the faces' normals."""
    pitch, top = rise / (w / 2), h + rise + lift
    z0, z1 = z - d / 2 - ends, z + d / 2 + ends
    face = {}
    for s, color, lip in ((1, colors[0], lips[0]), (-1, colors[1], lips[1])):
        span = w / 2 + over
        low = top - pitch * span
        p = [(s * span, low, z1), (s * span, low, z0), (0, top, z0), (0, top, z1)]
        n = face[s] = sheet(m, *(p if s > 0 else [p[1], p[0], p[3], p[2]]), color, wear, lip=lip)
        if m.level == 2:
            continue
        for zz, sg in ((z0, -1), (z1, 1)):
            e = np.array([s * span, low, zz]), np.array([0, top, zz])
            m.beam(e[0] - n * .11 - [0, 0, sg * .02], e[1] - n * .11 - [0, 0, sg * .02], .035, .19, 'paint', verge, up=n, stain=.25, wear=.3)
            q = [e[0] + n * .02, e[1] + n * .02, e[1] + n * .02 - [0, 0, sg * .12], e[0] + n * .02 - [0, 0, sg * .12]]
            if np.cross(q[1] - q[0], q[3] - q[0]) @ n < 0:
                q = [q[1], q[0], q[3], q[2]]
            m.quad(*q, 'metal', cap or color, div=1.5, wear=.4)
        # Boards under the eaves.
        x0, x1 = w / 2 - .02, span - .015
        y1 = low - .03
        q = [(s * x1, y1, z1), (s * x0, y1, z1), (s * x0, y1, z0), (s * x1, y1, z0)]
        m.quad(*(q if s < 0 else q[::-1]), 'paint', soffit, div=1.5)
        q = [(s * span, low - .16, z1), (s * span, low - .16, z0), (s * span, low - .01, z0), (s * span, low - .01, z1)]
        m.quad(*(q if s > 0 else [q[1], q[0], q[3], q[2]]), 'paint', verge, div=1.5, stain=.2)
    ridge(m, (0, top, z0), (0, top, z1), face[1], face[-1], cap or colors[0], .17, wear=.4)
    return top, pitch


def rains(m, w, d, h, over, pitch, color=ZINC, foot=0., sides=(1, -1), z=0., pipes=(-1, 1)):
    """Gutters along the long walls and pipes at their corners."""
    for s in sides:
        with m.at(0, 0, z, yaw=s * 90):
            y = h - over * pitch - .01
            gutter(m, (-d / 2 - .12, y, w / 2 + over - .01), (d / 2 + .12, y, w / 2 + over - .01), color)
            for t in pipes:
                downpipe(m, (t * (d / 2 - .2), y - .045, w / 2 + over + .05), w / 2, foot, color)


def chimney(m, x, z, foot, top, a=.52, b=.60, color=WHITE):
    """Rendered, with a cast cap and a clay pot."""
    m.box(x, (foot + top) / 2, z, a, top - foot, b, 'render', color, bevel=.01, skip='y', div=.5, stain=.3)
    m.box(x, top + .05, z, a + .14, .1, b + .14, 'smooth', 0xb9b7ae, bevel=.012, stain=.45)
    if m.level < 2:
        with m.at(x, top + .1, z):
            m.lathe([(.12, 0), (.105, .26), (.125, .28), (.125, .32), (.085, .32), (.08, .05)], 'smooth', 0xa5573f, n=14, stain=.35)


def canopy(m, x, y, w, deep, color):
    """A small roof on two brackets over a door."""
    if m.level == 2:
        return
    a, b = (x - w / 2, y, .02), (x + w / 2, y, .02)
    n = sheet(m, (a[0], y - .16, deep), (b[0], y - .16, deep), (b[0], y + .06, .01), (a[0], y + .06, .01), color, .3)
    m.quad((a[0], y - .19, .01), (b[0], y - .19, .01), (b[0], y - .20, deep - .03), (a[0], y - .20, deep - .03), 'paint', TRIM)
    m.box(x, y - .2, deep - .02, w, .1, .03, 'paint', TRIM, bevel=.004)
    for s in (-1, 1):
        m.beam((x + s * (w / 2 - .08), y - .62, .03), (x + s * (w / 2 - .08), y - .22, deep - .1), .045, .045, 'paint', TRIM)


def bars_of(width, height, stile=.17, transom=.225):
    if width > 2.4:
        out = [('v', .22), ('v', -.22)]
    elif width > 1.17:
        out = [('v', stile)]
    else:
        out = []
    return out + ([('h', transom)] if height > 1. else [])


LOOKS = ['drapes', 'plants', 'lace', 'drapes', 'blind', 'plants', 'lace', 'drapes', 'bare']


class Rooms:
    """Hands out curtains, seeds and lamps, so no two windows of a house are alike."""

    def __init__(self, seed, dark=3):
        self.n, self.dark = seed, dark

    def next(self):
        self.n += 1
        return dict(seed=(self.n * .618) % 1, lit=0. if self.n % self.dark == 0 else 1., style=LOOKS[self.n % len(LOOKS)])


def face(m, rooms, span, h, bays, y, height=1.39, color=WHITE, trim=TRIM, surf='render', plinth=None, basement=(), top=None, way=None, extra=(), depth=.13, age=.7, uv=0., band=.0, foot=-2.6, base=0., frame=.06, step=.6, wear=.1):
    """One wall with its windows. bays: (x, width[, height]); way: (x, floor, w, h) leaves a hole for a door; extra: whole windows (x, y, w, h)."""
    rows = [(b[0], y if len(b) < 4 else b[3], b[1], b[2] if len(b) > 2 else height) for b in bays] + list(extra)
    holes = [(x, yy, ww, hh, depth) for x, yy, ww, hh in rows] + [(x, .63, 1.26, .47, .1) for x in basement]
    if way:
        holes.append((way[0], way[1] + way[3] / 2, way[2], way[3], .17))
    wall(m, span, h, holes, color, surf=surf, plinth=plinth, top=top, uv=(uv, 0), age=age, foot=foot, base=base, step=step, wear=wear)
    for x, yy, ww, hh in rows:
        window(m, x, yy, ww, hh, bars_of(ww, hh), depth=depth, color=trim, band=band, frame=frame, **rooms.next())
    for x in basement:
        window(m, x, .63, 1.26, .47, [('v', 0)], seed=.3 + x * .1 % .5, lit=0., style='shed', depth=.1, color=0xaab2b0, frame=.045)


def entrance(m, x, floor, paint, w=1.12, h=2.12, rail=2, roof=0xb45949, first=1.1, seed=.4, hinge=-1, n=None, glass=(1.44, .62, .8), lamp=.82, cover=True):
    door(m, x, floor, w, h, paint, glass=glass, seed=seed, hinge=hinge)
    with m.at(x):
        steps(m, floor, 1.75, run=.31, first=first, rail=rail, n=n)
    if cover:
        canopy(m, x, floor + 2.62, 2.2, .95, roof)
    if m.level < 2:
        bulkhead(m, x + lamp, floor + 1.95, power=1.)
        m.box(x, floor + .012, .45, .7, .02, .42, 'cloth', 0x3a3630, bevel=.005, skip='y')


def hraun(level):
    """A raised house of 1950 with a green tint in its render, dark blue joinery and a red hipped roof."""
    m = Model(level, 51)
    w, d, h, floor = 11.7, 14.8, 4.18, 1.26
    out, main, wing = 2.5, 9.2, 5.75
    color, trim, roof = 0xdfe3d8, 0xf0f0e8, 0x8b4438
    r = Rooms(3)
    y, plinth = floor + 1.49, (floor, 0x9aa19e, .045)
    kw = dict(y=y, color=color, trim=trim, plinth=plinth, band=.07, age=.75)
    with m.at(out / 2):
        with m.at(z=d / 2):
            face(m, r, main, h, [(-2.12, 2.92), (2.05, 2.77)], basement=[-2.12, 2.05], **kw)
    with m.at(z=-d / 2, yaw=180):
        face(m, r, w, h, [(-4.25, 1.22), (-1.92, 1.36), (1.5, 2.24), (4.14, 1.47)], basement=[-1.92, 4.14], uv=9, **kw)
    with m.at(w / 2, yaw=90):
        face(m, r, d, h, [(-5.37, 2.42), (-1.86, 1.07, 2.04), (1.29, 2.37), (4.31, .92), (5.89, .92)], basement=[-4.86, -1.86, 1.29], uv=21, **kw)
    z = (wing - d) / 2
    with m.at(-w / 2, 0, z, yaw=-90):
        face(m, r, wing, h, [(-1.32, 1.44)], way=(1.255, floor, 1.12, 2.12), uv=37, **kw)
        entrance(m, 1.255, floor, 0x3a5057, roof=roof, n=7)
    with m.at(-w / 2 + out / 2, 0, -d / 2 + wing):
        face(m, r, out, h, [(0, 1.05)], uv=43, **kw)
    with m.at(-w / 2 + out, 0, wing / 2, yaw=-90):
        face(m, r, d - wing, h, [(-2.1, 2.26), (1.95, 2.66)], basement=[-2.1, 1.95], uv=47, **kw)
    with m.at(out / 2):
        eaves(m, main, d, h, .235, 0x3d4d53, .19)
        hip_roof(m, main, d, h, 1.39, .29, (d + .59) / 2 * .43, roof, .42)
        chimney(m, 1.34, -3.58, h + .6, h + 2.05, color=color)
    with m.at(-w / 2 + 2.78, 0, z, yaw=90):
        eaves(m, wing, 5.56, h, .235, 0x3d4d53, .19)
        hip_roof(m, wing, 5.56, h, .92, .29, (5.56 + .59) / 2 * .43, roof, .42)
    if level < 2:
        for yaw, off, span, ax in ((90, w / 2, d, 0), (-90, w / 2 - out, d - wing, wing / 2)):
            with m.at(yaw=yaw):
                c = -ax if yaw == 90 else ax
                gutter(m, (c - span / 2 - .1, h - .03, off + .25), (c + span / 2 + .2, h - .03, off + .25), 0x7d898c)
                downpipe(m, (c + span / 2 - .22, h - .08, off + .31), off, .04, 0x7d898c)
        with m.at(z=d / 2):
            gutter(m, (out / 2 - main / 2 - .2, h - .03, .25), (out / 2 + main / 2 + .2, h - .03, .25), 0x7d898c)
            downpipe(m, (out / 2 - main / 2 + .22, h - .08, .31), 0, .04, 0x7d898c)
    return m


def astun(level):
    """Cream render under a steep red roof with a loft in it, and joinery the colour of dulse."""
    m = Model(level, 52)
    w, d, h, floor, rise = 9.2, 11.6, 3.34, .54, 2.63
    color, trim, roof, plum = 0xf0e9d6, 0xf5f2e8, 0x93473b, 0x6e3430
    r = Rooms(11, 4)
    top = lambda x: h + rise * (1 - np.abs(x) / (w / 2)) + .01
    kw = dict(y=floor + 1.49, color=color, trim=trim, plinth=(floor, 0x9d9f98, .05), band=.075, age=.65)
    for s, yaw in ((1, 0), (-1, 180)):
        with m.at(z=s * d / 2, yaw=yaw):
            face(m, r, w, h, [(-2, 2.21), (1.86, 1.92)], top=top, extra=[(0, h + .911, 1.05, 1.08)], uv=yaw * .1, **kw)
            if s > 0 and level < 2:
                # The name of the farm, cut in a driftwood board.
                m.box(0, h - .12, .03, 1.5, .24, .04, 'wood', 0x7b7362, bevel=.008, wear=.7)
    with m.at(-w / 2, yaw=-90):
        face(m, r, d, h, [(-4.36, 1.27), (.77, 1.64), (3.74, 2.18)], way=(-1.9, floor, 1.12, 2.12), uv=31, **kw)
        entrance(m, -1.9, floor, plum, roof=roof, n=3)
    with m.at(w / 2, yaw=90):
        face(m, r, d, h, [(-3.73, 2.13), (-.38, 1.47), (3.55, 2.29)], uv=47, **kw)
    t, pitch = pitched(m, w, d, h, rise, .3, .26, (roof, roof), .4, verge=trim, lift=.09)
    rains(m, w, d, h + .09, .3, pitch, 0xdcdad0)
    chimney(m, -.8, -2.67, h + rise - 1., h + rise + .74, color=color)
    return m


def saebol(level):
    """Low and long, clad in blue-grey iron, with a glazed room towards the sea under a white roof."""
    m = Model(level, 53)
    w, d, h, rise = 10.5, 20.5, 3.05, 1.43
    a, deep = w / 2, 3.53
    clad, trim, red, pale = 0xaebcc4, 0xf4f3ea, 0x8e4a40, 0xd3d8d3
    r = Rooms(5, 4)
    kw = dict(color=clad, trim=trim, surf='iron', band=.09, age=.35, foot=.196, base=.196, depth=.10)
    plinth = lambda span: wall(m, span, .2, [], 0x6b7275, surf='smooth', step=.9, z=.03, age=.9)
    for s in (1, -1):
        with m.at(z=s * d / 2, yaw=0 if s > 0 else 180):
            plinth(w)
            if s > 0:
                face(m, r, w, h, [], 0, extra=[(-.36, 1.89, 1.11, .455)], **kw)
                if level < 2:
                    n = sheet(m, (-1.0, 2.08, .62), (.28, 2.08, .62), (.28, 2.24, .04), (-1.0, 2.24, .04), 0x4a5a62, .4)
            else:
                face(m, r, w, h, [(1.81, 1.41, 1.03)], 1.73, uv=17, **kw)
            gable(m, w, h, rise, clad, wear=.1)
    with m.at(a, yaw=90):
        # Four windows west of the glazed room, a plain wall behind it.
        plinth(d)
        face(m, r, d, h, [(-x, .94, 1.39) for x in (8.77, 6.56, 4.28, 2.04)], 1.758, uv=29, **kw)
    with m.at(-a, yaw=-90):
        plinth(d)
        face(m, r, d, h, [((i - 2.5) * d / 6, 1.77, 1.26) for i in (0, 2, 3, 4, 5)], 1.64, way=(-1.5 * d / 6, .235, 1.12, 2.16), uv=51, **kw)
        entrance(m, -1.5 * d / 6, .235, 0x526771, roof=pale, n=1, rail=0, first=1.2, cover=False)
        canopy(m, -1.5 * d / 6, 2.86, 1.9, .9, red)
    # Corner boards.
    if level < 2:
        for sx in (-1, 1):
            for sz in (-1, 1):
                m.box(sx * (a + .012), h / 2 + .1, sz * (d / 2 + .012), .15, h - .2, .15, 'paint', trim, bevel=.006, stain=.15)
    # The glazed room.
    east, west = .52, -7.43
    length, mid = east - west, (east + west) / 2
    slope = rise / a
    top = h + rise + .078
    lo = h + rise - (a + deep) * slope
    m.box(a + deep / 2, .10, mid, deep, .92, length, 'smooth', 0x9aa1a1, bevel=.01, skip='y', div=.8, stain=.35)
    m.quad((a, .57, east), (a + deep, .57, east), (a + deep, .57, west), (a, .57, west), 'wood', 0x9a7b55, div=1.)
    x1 = a + deep
    post = lambda p, q, t=.09: m.beam(p, q, t, t, 'paint', trim)
    glassy = lambda p, seed: m.quad(*p, 'glass', (min(np.linalg.norm(np.subtract(p[1], p[0])) / 4, 1), min(np.linalg.norm(np.subtract(p[3], p[0])) / 4, 1), seed), stain=1. if seed < .6 else 0., wear=(.1 if seed < .3 else .5 if seed < .7 else .3), ao=1.)
    n = 7
    for i in range(n):
        z0, z1 = east - length * i / n, east - length * (i + 1) / n
        glassy([(x1 - .04, .6, z0), (x1 - .04, .6, z1), (x1 - .04, lo - .12, z1), (x1 - .04, lo - .12, z0)], (i * .37) % 1)
    for i in range(n + 1):
        z0 = east - length * i / n
        post((x1 - .03, .55, z0), (x1 - .03, lo - .06, z0))
    for y in (.6, 1.72):
        post((x1 - .03, y, east), (x1 - .03, y, west), .08)
    post((x1 - .03, lo - .1, east), (x1 - .03, lo - .1, west), .14)
    for s, z0 in ((1, east), (-1, west)):
        cap = lambda x: h + rise - x * slope - .05
        for i in range(3):
            xa, xb = a + deep * i / 3, a + deep * (i + 1) / 3
            q = [(xa, .6, z0 - s * .04), (xb, .6, z0 - s * .04), (xb, cap(xb), z0 - s * .04), (xa, cap(xa), z0 - s * .04)]
            glassy(q if s > 0 else [q[1], q[0], q[3], q[2]], (i * .29 + .1) % 1)
            post((xb, .55, z0 - s * .03), (xb, cap(xb), z0 - s * .03))
        for y in (.6, 1.72):
            post((a, y, z0 - s * .03), (x1, y, z0 - s * .03), .08)
        post((a, cap(a), z0 - s * .03), (x1, cap(x1), z0 - s * .03), .12)
    # The roof: red, but white over the glazed room.
    y = lambda x: top - x * slope
    z0, z1, over = -d / 2 - .235, d / 2 + .235, .27
    left = sheet(m, (-a - over, y(a + over), z0), (-a - over, y(a + over), z1), (0, top, z1), (0, top, z0), red, .4)
    for za, zb, run, color in ((z1, east + .166, a + over, red), (east + .166, west - .166, x1 + over, pale), (west - .166, z0, a + over, red)):
        right = sheet(m, (run, y(run), za), (run, y(run), zb), (0, top, zb), (0, top, za), color, .4)
        if level < 2:
            m.quad((run, y(run) - .15, za), (run, y(run) - .15, zb), (run, y(run) - .01, zb), (run, y(run) - .01, za), 'paint', trim, div=1.2, stain=.2)
    if level < 2:
        m.quad((-a - over, y(a + over) - .15, z0), (-a - over, y(a + over) - .15, z1), (-a - over, y(a + over) - .01, z1), (-a - over, y(a + over) - .01, z0), 'paint', trim, div=1.2, stain=.2)
        for zz, sg in ((z0, -1), (z1, 1)):
            for s, nn in ((1, right), (-1, left)):
                m.beam((s * (a + over), y(a + over) - .11, zz - sg * .02), (0, top - .11, zz - sg * .02), .035, .19, 'paint', trim, up=nn, stain=.2)
        for zz, sg in ((east + .166, 1), (west - .166, -1)):
            m.beam((a + over, y(a + over) - .11, zz - sg * .02), (x1 + over, y(x1 + over) - .11, zz - sg * .02), .035, .19, 'paint', trim, up=right)
        with m.at(yaw=-90):
            gutter(m, (-d / 2 - .1, y(a + over) - .02, a + over), (d / 2 + .1, y(a + over) - .02, a + over), 0xcfd5d6)
            for t in (-1, 1):
                downpipe(m, (t * (d / 2 - .26), y(a + over) - .07, a + over + .06), a, .05, 0xcfd5d6)
    ridge(m, (0, top, z0), (0, top, z1), right, left, red, .18, wear=.4)
    return m


def boards(m, x0, x1, z0, z1, y, along='x', board=.142, color=0xa88a66):
    """A deck: single boards with gaps, joists and short posts."""
    if m.level == 2:
        m.quad((x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0), 'wood', color, wear=.5)
        return
    w, d = x1 - x0, z1 - z0
    n = max(1, round((d if along == 'x' else w) / board))
    if m.level:
        n = max(1, n // 5)
    for i in range(n):
        c = np.array([color >> 16 & 255, color >> 8 & 255, color & 255]) / 255 * (1 + .16 * (m.random.random() - .5))
        if along == 'x':
            m.box((x0 + x1) / 2, y - .014, z0 + (i + .5) * d / n, w, .028, d / n - (.007 if m.level == 0 else 0), 'wood', c, bevel=.003, skip='y', wear=.62)
        else:
            m.box(x0 + (i + .5) * w / n, y - .014, (z0 + z1) / 2, w / n - (.007 if m.level == 0 else 0), .028, d, 'wood', c, bevel=.003, skip='y', wear=.62)
    for p, q in (((x0, z1), (x1, z1)), ((x0, z0), (x1, z0)), ((x0, z0), (x0, z1)), ((x1, z0), (x1, z1))):
        m.beam((p[0], y - .11, p[1]), (q[0], y - .11, q[1]), .04, .16, 'wood', 0x7e6a50, wear=.6)
    for x in np.linspace(x0 + .1, x1 - .1, max(2, int(w / 1.9) + 1)):
        for z in np.linspace(z0 + .1, z1 - .1, max(2, int(d / 2.2) + 1)):
            m.box(x, y - .55, z, .1, .85, .1, 'wood', 0x6d5b45, bevel=.004, skip='yY', wear=.6)


def south(level):
    """A white block of two floors, brown timber in deep reveals, and a deck round the corner to the evening sun."""
    m = Model(level, 54)
    w, d, h, rise = 11.9, 13.6, 5.06, 1.28
    a, b = w / 2, d / 2
    color, wood, red = 0xefede4, 0x6e4f3d, 0x8f5046
    r = Rooms(7, 4)
    kw = dict(color=color, trim=wood, plinth=(.37, 0xaaa99d, .03), depth=.19, age=.7, frame=.07)
    up, low, low2 = 3.865, .905, 1.18

    def two(span, bays, low_h, uv):
        rows = [(x, up, ww, 1.51) for x, ww in bays] + [(x, .48 + low_h / 2, ww, low_h) for x, ww in bays]
        face(m, r, span, h, [], 0, extra=rows, uv=uv, **kw)
    with m.at(-a, yaw=-90):
        two(d, [(-.377 * d, 1.1), (-.195 * d, 1.14), (.041 * d, 1.88)], .85, 0)
    with m.at(z=b):
        two(w, [(-.255 * w, 1.97), (.277 * w, 1.97)], 1.4, 15)
    with m.at(a, yaw=90):
        two(d, [(-.34 * d, 1.79), (0, 1.79), (.34 * d, 1.79)], 1.4, 29)
    landing = 2.32
    with m.at(z=-b, yaw=180):
        face(m, r, w, h, [], 0, extra=[(-3.84, up, 1.18, 1.51)], way=(-.86, landing, 1.12, 2.14), uv=44, **kw)
        door(m, -.86, landing, 1.12, 2.14, 0x8a6a4e, glass=(1.48, .72, .9), frame=wood, boards=True, seed=.2)
        bulkhead(m, -.86 + .82, landing + 1.85, power=1.)
        # The cast stair with its cheeks.
        n, run, lead = 13, .29, 1.58
        end = lead + (n - 1) * run
        with m.at(-.86):
            steps(m, landing, 1.58, run=run, first=lead, n=n, foot=-.9, color=0xb1b3aa)
            for s in (-1, 1):
                x = s * .86
                p = [(0, -.9), (end, -.9), (end, .92), (lead, landing + .92), (0, landing + .92)]
                with m.at(x, 0, 0, yaw=-90):
                    m.prism(p, -.08, .08, 'render', color, split=1 if level == 0 else 0, stain=.2)
                    if level < 2:
                        m.beam((0, landing + .945, 0), (lead, landing + .945, 0), .2, .05, 'smooth', 0xd5d4c8, stain=.3)
                        m.beam((lead, landing + .945, 0), (end, .945, 0), .2, .05, 'smooth', 0xd5d4c8, stain=.3)
        # The windbreak with a bench behind it.
        if level < 2:
            with m.at(-a + .073, .25, 1.81, yaw=90):
                for i in (-1, 0, 1):
                    m.box(1.59 * i, .67, 0, .086, 1.4, .086, 'wood', 0x97805f, wear=.6)
                for i in range(6):
                    m.box(0, .135 + i * .19, .061, 3.24, .15, .03, 'wood', 0xb09470, bevel=.003, wear=.6)
                    m.box(1.59, .135 + i * .19, .75, .03, .15, 1.36, 'wood', 0xa98d69, bevel=.003, wear=.6)
                m.box(0, .45, .55, 1.94, .05, .42, 'wood', 0xb99b74, bevel=.006, wear=.5)
                for s in (-.73, .73):
                    m.box(s, .22, .55, .07, .44, .36, 'wood', 0x93765a, wear=.6)
        boards(m, -a, -1.81, 0.02, 4.98, .25, 'x')
    boards(m, -a - 2.84, -a - .02, -b, b + 2.66, .36, 'z')
    boards(m, -a, a, b + .02, b + 2.66, .24, 'x')
    eaves(m, w, d, h, .215, 0xd9d6ca, .18)
    hip_roof(m, w, d, h, rise, .24, (b + .24) * .43, red, .45)
    if level < 2:
        for yaw, off, span in ((90, a, d), (-90, a, d), (0, b, w), (180, b, w)):
            with m.at(yaw=yaw):
                gutter(m, (-span / 2 - .18, h - .03, off + .2), (span / 2 + .18, h - .03, off + .2), 0xd7d5cb)
                if span == d:
                    downpipe(m, (span / 2 - .2, h - .08, off + .26), off, .04, 0xd7d5cb)
        m.box(1.31, h + 1.3, -2.67, .26, 1.5, .28, 'metal', 0xb4b7b3, bevel=.01, wear=.4)
        m.box(1.31, h + 2.08, -2.67, .36, .04, .38, 'metal', 0x7d8283, bevel=.005, wear=.4)
    if level == 0:
        # A table, two chairs and a pot on the deck.
        with m.at(-a - 1.5, .36, 3.4, yaw=12):
            m.box(0, .72, 0, 1.4, .04, .8, 'wood', 0xb18c5e, bevel=.006, wear=.4)
            for sx in (-1, 1):
                for sz in (-1, 1):
                    m.box(sx * .6, .36, sz * .3, .06, .7, .06, 'wood', 0x9b7a52, wear=.4)
            for z in (-.75, .75):
                m.box(0, .44, z, 1.4, .04, .3, 'wood', 0xb18c5e, bevel=.006, wear=.4)
                for sx in (-.55, .55):
                    m.box(sx, .22, z, .05, .42, .26, 'wood', 0x9b7a52, wear=.4)
            with m.at(.3, .74, .1):
                m.lathe([(.06, 0), (.085, .12), (.075, .12), (.06, .1), (0, .1)], 'smooth', 0xa5573f, n=12)
    return m


def west(level):
    """Grey iron to the ground, a silver roof, a cream dormer towards the yard and a tall return to the hill."""
    m = Model(level, 55)
    w, d, h, rise, plinth = 13.4, 18.2, 3.14, 3.19, .23
    clad, trim, zinc, cream = 0xc6ced0, 0xf5f4ec, 0xa7b2b5, 0xeadfc4
    out = 1.05
    main = w - out
    r = Rooms(13, 4)
    kw = dict(color=clad, trim=trim, surf='iron', band=.10, age=.3, foot=plinth, base=plinth, depth=.10)
    base = lambda span: wall(m, span, plinth + .01, [], 0x8c9897, surf='smooth', step=.9, z=.04, age=.9)

    def iron_gable(span, hh, rr, color, hole=None):
        gable(m, span, hh, rr, color, hole=hole, wear=.1)
    with m.at(out / 2):
        with m.at(z=d / 2):
            base(main)
            face(m, r, main, h, [(-3.56, 1.68, 1.24), (3.52, 1.68, 1.24)], 1.68, **kw)
            iron_gable(main, h, rise, clad, (0, 4.43, 1.55, 1.19))
            window(m, 0, 4.43, 1.55, 1.19, [('v', 0), ('h', .235)], depth=.1, color=trim, band=.10, **r.next())
        with m.at(z=-d / 2, yaw=180):
            base(main)
            face(m, r, main, h, [(i * main / 3, 1.45, 1.16) for i in (-1, 0, 1)], 1.77, uv=20, **kw)
            iron_gable(main, h, rise, clad, (0, 4.43, 1.13, 1.21))
            window(m, 0, 4.43, 1.13, 1.21, [('h', .235)], depth=.1, color=trim, band=.10, **r.next())
        with m.at(main / 2, yaw=90):
            base(d)
            face(m, r, d, h, [(-7.15, 1.57), (-4.57, .89), (-.24, 1.66), (3.58, .91), (6.7, 1.66)], 1.77, 1.26, way=(-2.76, plinth, 1.1, 2.18), uv=33, **kw)
            entrance(m, -2.76, plinth, 0x8a5638, h=2.18, n=1, rail=0, first=.95, cover=False, glass=None, lamp=.8)
        with m.at(-main / 2, yaw=-90):
            base(d)
            face(m, r, d, h, [(-6.6, 1.4), (5.2, 1.4)], 1.77, 1.2, uv=52, **kw)
        # The dormer runs back into the slope.
        cheek, eave, lift = 4.34, 5.38, .83
        depth = main / 2 - .48
        with m.at(main / 2 - .29, 0, .14, yaw=90):
            wall(m, cheek, eave, [(0, 4.45, 1.66, 1.26, .1)], cream, surf='iron', foot=h - .1, base=h, age=.3, step=.6)
            gable(m, cheek, eave, lift, cream, wear=.08)
            window(m, 0, 4.45, 1.66, 1.26, [('v', .17), ('h', .235)], depth=.1, color=trim, band=.1, **r.next())
            for s in (-1, 1):
                with m.at(s * cheek / 2, 0, -depth / 2, yaw=s * 90):
                    wall(m, depth, eave, [], clad, surf='iron', foot=h, base=h, step=1.2)
            pitched(m, cheek, depth, eave, lift, .21, .16, (zinc, zinc), .35, verge=trim, z=-depth / 2)
        t, pitch = pitched(m, main, d, h, rise, .21, .16, (zinc, zinc), .35, verge=trim, lift=.07)
        rains(m, main, d, h + .07, .21, pitch, 0xb6c3c4)
    if level < 2:
        for sx in (-1, 1):
            for sz in (-1, 1):
                m.box(out / 2 + sx * (main / 2 + .012), (h + plinth) / 2, sz * (d / 2 + .012), .14, h - plinth, .14, 'paint', trim, bevel=.006, stain=.15)
    # The return towards the hill, taller than the eaves of the house.
    half, low, run = 3.29, 5.87, w / 2 + out / 2
    high = h + rise + .135
    zz = -1.26
    with m.at(-w / 2, 0, zz, yaw=-90):
        wall(m, 2 * half, plinth + .01, [], 0x8c9897, surf='smooth', step=.9, z=.04, age=.9)
        face(m, r, 2 * half, low, [], 0, extra=[(-2.46, 3.34, .43, 3.12), (-.66, 4.32, .55, 1.25), (1.63, 4.32, 1.55, 1.21), (.66, 1.65, 1.46, 1.16)], way=(-1.24, plinth, 1.1, 2.18), uv=5, **dict(kw, color=0xf0ede2, surf='render'))
        entrance(m, -1.24, plinth, 0x8a5638, h=2.18, n=1, rail=0, first=.95, cover=False, glass=None, lamp=.75)
        slope = (high - low) / run
        for s in (-1, 1):
            with m.at(s * half, 0, 0, yaw=s * 90):
                x1 = run if s > 0 else -run
                p = [(0, plinth, 0), (x1, plinth, 0), (x1, high - .05, 0), (0, low, 0)]
                m.quad(*(p if s > 0 else [p[1], p[0], p[3], p[2]]), 'render', 0xf0ede2, div=.7, stain=.12)
        sheet(m, (-half - .17, low + .06 - .13 * slope, .13), (half + .17, low + .06 - .13 * slope, .13), (half + .17, high + .06, -run), (-half - .17, high + .06, -run), zinc, .35)
        if level < 2:
            m.box(0, low - .05, .13, 2 * half + .35, .15, .03, 'paint', trim, bevel=.004, stain=.2)
            gutter(m, (-half - .2, low + .02, .14), (half + .2, low + .02, .14), 0xb6c3c4)
            downpipe(m, (half - .2, low - .03, .2), 0, .04, 0xb6c3c4)
    return m


def vonarland(level):
    """Vorblóm's hall: white, with stained oak in its windows, an orange door and a red roof."""
    m = Model(level, 56)
    w, d, h, rise = 6.5, 12.6, 3.35, 2.08
    color, oak, red = 0xf2f1e8, 0x70492f, 0x90443a
    r = Rooms(2, 5)
    top = lambda x: h + rise * (1 - np.abs(x) / (w / 2)) + .01
    base = (.37, 0x8f9089, .05)
    kw = dict(color=color, trim=oak, plinth=base, depth=.12, age=.65)
    hall = lambda x, y, ww, hh, lit, n: window(m, x, y, ww, hh, [('h', 0)] if n == 2 else [('h', -1 / 6), ('h', 1 / 6)], seed=(x * .31 + .2) % 1, lit=lit, style='drapes', depth=.12, color=oak, wood='wood')

    def side(span, rows, uv, **more):
        wall(m, span, h, [(x, y, ww, hh, .12) for x, y, ww, hh in rows] + more.get('way', []), color, plinth=base, top=more.get('top'), uv=(uv, 0), age=.65)
        for i, (x, y, ww, hh) in enumerate(rows):
            hall(x, y, ww, hh, 0. if more.get('dark', lambda i: False)(i) else 1., more.get('bars', 2))
    with m.at(-w / 2, yaw=-90):
        side(d, [(-4.5 + i * 1.22, 2.08, .94, 1.12) for i in range(8)], 0, dark=lambda i: i in (1, 6))
    with m.at(w / 2, yaw=90):
        side(d, [(-3.66, 2.28, .76, .68), (-1.55, 2.28, .76, .68)], 14)
    with m.at(z=-d / 2, yaw=180):
        side(w, [], 28, top=top)
    with m.at(z=d / 2):
        side(w, [(-2.05, 2.46, .77, .68), (2.05, 2.46, .77, .68)], 36, top=top, way=[(0, 4.34, .52, .86, .1), (0, 1.55, 1.10, 2.40, .16)])
        window(m, 0, 4.34, .52, .86, [('h', 0)], seed=.1, lit=0., style='shed', depth=.1, color=oak, wood='wood')
        door(m, 0, .35, 1.10, 2.40, 0xb85a28, glass=(1.6, .26, .9), boards=True, panels=False, frame=oak, depth=.16, seed=.15)
        with m.at(z=0.):
            for i in range(3):
                t = .35 - i * .155
                m.box(0, t - .7, (.75 + .38 * i) / 2, 1.62 + i * .34, 1.4, .75 + .38 * i, 'smooth', 0x8b8c86, bevel=.012, skip='y', div=.5, stain=.35)
        if level < 2:
            # The board for the name; src/farm-buildings.ts writes it.
            m.box(0, 3.25, .05, 1.30, .32, .07, 'wood', 0x3a4a50, bevel=.006)
            m.box(0, 3.25, .078, 1.236, .27, .03, 'paint', 0xf1ede0, bevel=.003)
            bulkhead(m, 0, 3.72, power=1.6)
            m.box(0, h + rise - .5, .12, .146, .071, .24, 'wood', oak)
            # The mast of the flag stands on the gable.
            m.tube([(0, h + rise - .62, .18), (0, h + rise + 3.34, .18)], .036, 'paint', 0xf1f0ea, n=10, wear=.2)
            with m.at(0, h + rise + 3.40, .18):
                m.lathe([(.055 * np.sin(q), -.055 * np.cos(q)) for q in np.linspace(0, np.pi, 8)], 'metal', 0xe2b04a, n=12, sharp=80)
    t, pitch = pitched(m, w, d, h, rise, .24, .23, (red, red), .35, verge=0xe9e6da, lift=.09)
    rains(m, w, d, h + .09, .24, pitch, 0xe4e2d8)
    return m


MODELS = dict(hraun=hraun, astun=astun, saebol=saebol, south=south, west=west, vonarland=vonarland)
