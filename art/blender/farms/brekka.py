"""Brekka: the white house with the green hipped roof, Hlaða and the two fjárhús.

The family's photographs give the openings, eaves and roof; docs/brekka-reference.md
has the record. No chimney. Same frames and heights as src/farm-buildings.ts and
src/brekka-barn.ts, so signs, snow, lights and the drive all still fit.
"""
import numpy as np
from kit import Model, lines, unit, WAVE
from parts import (WHITE, TRIM, ZINC, STONE, DARK, wall, window, door, steps, sheet, ridge, gutter, downpipe, bulkhead, rain_marks, fade, snowed)

GREEN = 0x5a9668


def eaves(m, w, d, h, over, color, fascia=.2):
    """Boards round a hipped roof: a boxed soffit and a white fascia."""
    a, b = w / 2, d / 2
    A, B = a + over, b + over
    y = h - .03
    for yaw, half, out in ((0, A, B), (180, A, B), (90, B, A), (-90, B, A)):
        with m.at(yaw=yaw):
            depth = over
            m.quad((-half, y - fascia, out - .03), (half, y - fascia, out - .03), (half, y, out - .03), (-half, y, out - .03), 'paint', color, div=1.2, stain=.15)
            m.quad((-half, y - fascia, out - .03 - depth), (half, y - fascia, out - .03 - depth), (half, y - fascia, out - .03), (-half, y - fascia, out - .03), 'paint', color, div=.8)


def hip_roof(m, w, d, h, rise, over, ridge_half, color, wear):
    a, b = w / 2 + over, d / 2 + over
    y, top = h + .02, h + rise + .02
    E, W_, S, N_ = (None,) * 4
    e = sheet(m, (a, y, b), (a, y, -b), (0, top, -ridge_half), (0, top, ridge_half), color, wear)
    w_ = sheet(m, (-a, y, -b), (-a, y, b), (0, top, ridge_half), (0, top, -ridge_half), color, wear)
    s = sheet(m, (-a, y, b), (a, y, b), (0, top, ridge_half), (0, top, ridge_half), color, wear)
    n = sheet(m, (a, y, -b), (-a, y, -b), (0, top, -ridge_half), (0, top, -ridge_half), color, wear)
    for sx, face in ((1, e), (-1, w_)):
        for sz, end in ((1, s), (-1, n)):
            ridge(m, (sx * a, y, sz * b), (0, top, sz * ridge_half), face, end, color, wear=wear)
    ridge(m, (0, top, -ridge_half), (0, top, ridge_half), e, w_, color, wear=wear)


def house(level):
    m = Model(level, 11)
    w, d, h, rise = 7.1, 13.6, 5.35, 1.27
    cross = lambda width: ([('v', .04)] if width > .8 else []) + [('h', .23)]
    side = lambda width: [('v', .205)] if width > .8 else [('h', .23)]
    row = lambda span, items, upper, ht=1.15: [((f - .5) * span, (4.675 if upper else 2.055) - hh / 2, ww, hh) for f, ww, hh in [(i + (ht,))[:3] for i in items]]
    plan = [
        # yaw, length, how far out, windows below, windows above, door
        (0, w, d / 2, [(.25, 1.08), (.75, 1.08)], [(.25, 1.08), (.75, 1.08)], None),
        (180, w, d / 2, [(.17, 1.04, .94), (.83, 1.04, .94)], [(.17, 1.04, .94), (.83, 1.04, .94)], None),
        (-90, d, w / 2, [(.15, 1.14), (.41, 1.14), (.56, .57), (.85, 1.14)], [(.15, 1.14), (.41, 1.14), (.62, 1.08), (.85, 1.14)], (2.3, 0x6f2d29)),
        (90, d, w / 2, [(.37, .88), (.51, .92), (.70, .62), (.84, .94)], [(.37, .88), (.51, .92), (.70, .62), (.84, .94)], (1.5, 0x4a5a5e)),
    ]
    looks = ['plants', 'drapes', 'lace', 'drapes', 'plants', 'blind', 'drapes', 'lace']
    n = 0
    for k, (yaw, span, out, low, high, way) in enumerate(plan):
        with m.at(yaw=yaw), m.at(z=out):
            rows = row(span, low, False) + row(span, high, True)
            holes = [(x, y, ww + .07, hh + .07, .125) for x, y, ww, hh in rows]
            if way:
                holes.append((way[0], .346 + 1.03, 1.02, 2.08, .17))
            wall(m, span, h, holes, WHITE, plinth=(.3, 0x8b9190, .035), uv=(k * 7.3, 0), age=.72)
            for x, y, ww, hh in rows:
                n += 1
                bars = cross(ww) if yaw == 90 else side(ww) if ww > .8 else [('h', .23)]
                # Someone is up: most rooms have a lamp on, two are dark.
                window(m, x, y, ww + .07, hh + .07, bars, seed=(n * .618) % 1, lit=0. if n in (3, 14, 19) else 1., style=looks[n % 8], band=.085)
            if way:
                x, paint = way
                door(m, x, .346, 1.02, 2.07, paint, glass=(1.36, .34, .84), hinge=1 if yaw == -90 else -1, seed=.77)
                for s in (-1, 1):
                    m.box(x + s * .57, 1.40, .012, .1, 2.28, .024, 'render', TRIM, bevel=.004, skip='z') if level < 2 else None
                if level < 2:
                    m.box(x, 2.50, .012, 1.24, .1, .024, 'render', TRIM, bevel=.004, skip='z')
                    bulkhead(m, x, 2.78, power=1.)
                with m.at(x):
                    end = steps(m, .346, 1.5, run=.42, first=.95, rail=1 if yaw == 90 else -1, n=2)
                if level == 0:
                    # A mat, a scraper and a bell.
                    m.box(x, .354, .36, .66, .018, .42, 'cloth', 0x3a3630, bevel=.006, skip='y')
                    m.box(x + .66, 1.42, .018, .05, .09, .02, 'paint', 0xf2efe6, bevel=.004, skip='z')
                    m.tube([(x - .92, .02, .5), (x - .92, .2, .5), (x - .60, .2, .5), (x - .60, .02, .5)], .008, 'metal', 0x4b4f50, n=5)
            if level < 2:
                # Rain water: a gutter on every side, pipes at the corners of the long walls.
                r = out + .23 - out
                gutter(m, (-span / 2 - .22, h - .035, r - .01), (span / 2 + .22, h - .035, r - .01), 0xe9e8e2)
                if span == d:
                    for s in (-1, 1):
                        downpipe(m, (s * (span / 2 - .16), h - .08, r + .05), 0, .3, 0xe4e4df)
            if level == 0 and yaw == -90:
                dish(m, 5.7, 3.1)
            if level == 0 and yaw == 90:
                meter(m, -6.1, 1.25)
    eaves(m, w, d, h, .235, TRIM, .19)
    hip_roof(m, w, d, h, rise, .27, (d / 2 + .23) * .43, GREEN, .34)
    stair(m, d, WHITE)
    if level == 0:
        # The line from the pole lands on a bracket under the eaves.
        with m.at(yaw=180), m.at(-w / 2 + .5, h - .45, d / 2):
            m.beam((0, 0, 0), (0, .02, .42), .045, .045, 'metal', ZINC)
            for z in (.18, .36):
                m.lathe([(0, .02), (.03, .02), (.045, .04), (.028, .06), (.042, .08), (.022, .1), (0, .1)], 'smooth', 0x3c5a53, n=10) if z > .2 else None
    return m


def dish(m, x, y):
    """The set in the kitchen gets its picture from the south."""
    with m.at(x, y, 0):
        m.tube([(0, 0, 0), (0, 0, .2), (0, .16, .3)], .02, 'metal', ZINC, n=8)
        with m.at(0, .22, .38, yaw=-38, pitch=62):
            t = np.linspace(0, 1, 7)
            m.lathe([(.36 * a, .10 * a * a) for a in t], 'paint', 0xcfd2cf, n=22, sharp=80)
            m.lathe([(.36 * a, .10 * a * a - .006) for a in t[::-1]], 'paint', 0xb9bdba, n=22, sharp=80)
            m.tube([(0, .02, -.3), (0, .3, -.14), (0, .36, 0)], .009, 'metal', 0x70777a, n=5)
            m.box(0, .37, .01, .05, .05, .09, 'rubber', 0x2c2f31)


def meter(m, x, y):
    with m.at(x, y, 0):
        m.box(0, 0, .07, .42, .6, .14, 'metal', 0x8c9492, bevel=.01, skip='z', stain=.2)
        m.box(.15, 0, .146, .02, .08, .012, 'metal', 0x3f4749, bevel=.002)
        m.tube([(0, -.3, .05), (0, -1.2, .05)], .02, 'rubber', 0x33383a, n=6)


def stair(m, d, color):
    """White concrete against the sea end, with no door at the top (docs/brekka-reference.md)."""
    foot, count, tread, floor = -2.95, 17, .28, 2.65
    riser = floor / count
    run = (count - 1) * tread
    head, end = foot + run, 3.28
    with m.at(0, 0, -d / 2):
        # In this frame x runs along the wall and -z is out: the flight fills z from 0 to -1.62.
        inner, outer = -.01, -1.60
        for i in range(count - 1):
            x, y = foot + i * tread, (i + 1) * riser
            if m.level < 2:
                m.quad((x, y - riser, inner), (x, y - riser, outer), (x, y, outer), (x, y, inner), 'smooth', color, div=.5, stain=.12)
                m.quad((x, y, inner), (x, y, outer), (x + tread, y, outer), (x + tread, y, inner), 'smooth', 0xc9c9c2, div=.5, stain=.25, wear=.8)
        if m.level == 2:
            m.quad((foot, 0, inner), (foot, 0, outer), (head, floor, outer), (head, floor, inner), 'smooth', color)
        m.quad((head, floor - riser, inner), (head, floor - riser, outer), (head, floor, outer), (head, floor, inner), 'smooth', color, div=.5)
        m.quad((head, floor, inner), (head, floor, outer), (end, floor, outer), (end, floor, inner), 'smooth', 0xc9c9c2, div=.5, stain=.2, wear=.8)
        rise = floor - riser
        soffit = lambda x: (x - foot) / run * rise + riser - .34
        # The cheek with its parapet, one cast piece from the ground to the landing.
        P = [(foot - .06, -2.2), (foot + .42, -2.2), (foot + .42, soffit(foot + .42)), (head, soffit(head)), (head, floor - .24), (end, floor - .24), (end, floor + .74), (head - .08, floor + .74),
             (foot + .12, riser + .74), (foot - .06, riser + .74)]
        m.prism([(x, y) for x, y in P], outer - .15, outer, 'render', color, split=2, stain=.2)
        m.prism([(x, y) for x, y in [(head - .02, floor - .24), (end, floor - .24), (end, floor + .74), (end - .15, floor + .74), (end - .15, floor), (head - .02, floor)]], outer, inner, 'render', color, split=1, stain=.1)
        # A coping that sheds the rain.
        for a, b in (((foot - .08, riser + .76), (foot + .13, riser + .76)), ((foot + .13, riser + .76), (head - .08, floor + .76)), ((head - .08, floor + .76), (end + .02, floor + .76))):
            m.beam((*a, outer - .075), (*b, outer - .075), .06, .21, 'render', 0xe7e5dd, up=(0, 0, 1), stain=.15)
        m.beam((end - .075, floor + .76, outer), (end - .075, floor + .76, inner), .21, .06, 'render', 0xe7e5dd, stain=.15)
        # Underside of the flight and the landing.
        m.quad((head, soffit(head), inner), (head, soffit(head), outer), (foot + .4, soffit(foot + .4), outer), (foot + .4, soffit(foot + .4), inner), 'smooth', color, div=.5, stain=.2)
        for x in (head + .16, end - .16):
            m.box(x, (floor - .24 - 2.2) / 2, outer - .02, .22, floor - .24 + 2.2, .22, 'render', color, bevel=.02, skip='yY', stain=.22, div=.4)


# ---------------------------------------------------------------- the barns
RED, MINT, TEAL, STEEL = 0x94493c, 0x86b5a0, 0x2f756d, 0xa9b1b2


def purlin_roof(m, w, d, h, rise, over, ends, split, far_color, near_color, wear, inner=0, lights=()):
    """A low gable roof along z in two colours. inner: the side (-1, 1) that ends in a valley against the next house."""
    pitch = rise / (w / 2)
    top = h + rise + .1
    z0, z1 = -d / 2 - ends[0], d / 2 + ends[1]
    face = {}
    for s in (-1, 1):
        span = w / 2 + (0 if s == inner else over)
        low = top - pitch * span
        for a, b, c, k in ((z0, split, far_color, 0), (split, z1, near_color, 1)):
            p = [(s * span, low, b), (s * span, low, a), (0, top, a), (0, top, b)]
            n = sheet(m, *(p if s > 0 else [p[1], p[0], p[3], p[2]]), c, wear[k], lip=s != inner, under=False)
            face[s] = n
        p = [(s * span, low, z1), (s * span, low, z0), (0, top, z0), (0, top, z1)]
        snowed(m, *(p if s > 0 else [p[1], p[0], p[3], p[2]]), eaves=s != inner)
        # The lap where one owner's paint ends and the next begins.
        for z in (z0, z1):
            e = np.array([s * span, low, z]), np.array([0, top, z])
            sg = 1 if z > 0 else -1
            m.beam(e[0] - face[s] * .10 - [0, 0, sg * .02], e[1] - face[s] * .10 - [0, 0, sg * .02], .035, .17, 'paint', 0xe4e3db, up=face[s], stain=.25) if m.level < 2 else None
            q = [(s * span, low, z), (0, top, z)]
            up, ins = face[s] * .02, np.array([0, 0, -sg * .13])
            p = [np.array(q[0]) + up, np.array(q[1]) + up, np.array(q[1]) + up + ins, np.array(q[0]) + up + ins]
            if np.cross(p[1] - p[0], p[3] - p[0]) @ face[s] < 0:
                p = [p[1], p[0], p[3], p[2]]
            m.quad(*p, 'metal', STEEL, div=1.5, wear=.4)
        if m.level == 0 and s != inner:
            m.quad(*[(s * span, low - .02, z1), (s * (w / 2 - .02), low - .02 + pitch * over, z1), (s * (w / 2 - .02), low - .02 + pitch * over, z0), (s * span, low - .02, z0)][::s], 'wood', 0x6f695e, div=1.5)
    ridge(m, (0, top, z0), (0, top, z1), face[1], face[-1], STEEL, .2, wear=.45, roll=False)
    for s, z, ww, ll in lights:
        # A pane of clear sheet let into the roof, on a kerb.
        n = face[s]
        x = s * w * .23
        with m.at(x, top - pitch * abs(x), z, roll=-s * np.degrees(np.arctan(pitch))):
            m.box(0, .035, 0, ww + .12, .11, ll + .12, 'metal', STEEL, bevel=.008, skip='y')
            m.box(0, .10, 0, ww, .03, ll, 'metal', 0x93b3c4, bevel=.006, skip='y') if m.level else None
            if m.level == 0:
                m.quad((-ww / 2, .098, ll / 2), (ww / 2, .098, ll / 2), (ww / 2, .098, -ll / 2), (-ww / 2, .098, -ll / 2), 'glass', (ww / 4, ll / 4, .4), stain=0, wear=1., ao=1.)
                m.box(0, .104, 0, .04, .012, ll, 'metal', STEEL, bevel=.002)
    return top, pitch


def gable(m, w, h, rise, color, hole=None, z=0., surf='iron', wear=.35, step=.45):
    """The triangle above a wall, in corrugated iron with the waves standing."""
    top = lambda x: h + rise * (1 - np.abs(x) / (w / 2)) + .02
    xs = [0.] + ([hole[0] - hole[2] / 2, hole[0] + hole[2] / 2] if hole else [])
    us, vs = lines(-w / 2, w / 2, xs, step if m.level < 2 else 99), lines(h, h + rise + .02, ([hole[1] - hole[3] / 2, hole[1] + hole[3] / 2] if hole else []), .3 if m.level < 2 else 99)
    # Every column needs its own top corner, so clip the lattice by rows of the slope.
    for a, b in zip(us, us[1:]):
        ta, tb = top(a), top(b)
        n = 1 if m.level == 2 else max(1, int(np.ceil(max(ta, tb) - h) / .3))
        if hole and a >= xs[1] - 1e-6 and b <= xs[2] + 1e-6:
            y0, y1 = hole[1] - hole[3] / 2, hole[1] + hole[3] / 2
            if y0 > h + 1e-3:
                m.quad((a, h, z), (b, h, z), (b, y0, z), (a, y0, z), surf, color, div=.28, plumb=True, wear=wear)
            m.quad((a, y1, z), (b, y1, z), (b, tb, z), (a, ta, z), surf, color, div=.28, plumb=True, wear=wear)
            continue
        for k in range(n):
            y = lambda t, k: h + (t - h) * k / n
            m.quad((a, y(ta, k), z), (b, y(tb, k), z), (b, y(tb, k + 1), z), (a, y(ta, k + 1), z), surf, color, plumb=True, wear=wear, stain=.12)


def sliding(m, w, h, color, z=.10, leaves=2, ajar=0.):
    """Big doors of upright boards on a rail in front of the wall."""
    rail = w * (1.5 if leaves == 2 else 2.02)
    if m.level == 2:
        m.quad((-w / 2, 0, z), (w / 2, 0, z), (w / 2, h, z), (-w / 2, h, z), 'wood', color)
        return
    m.quad((-w / 2, 0, -.2), (w / 2, 0, -.2), (w / 2, h, -.2), (-w / 2, h, -.2), 'smooth', 0x15181a, div=1.)
    m.box(0, h + .13, z + .035, rail, .07, .05, 'metal', 0x6d7577, bevel=.004)
    m.box(0, h + .235, z + .03, rail + .1, .012, .2, 'metal', STEEL, bevel=0, wear=.6)
    if m.level == 0:
        for k in np.linspace(-rail / 2 + .1, rail / 2 - .1, 7):
            m.box(k, h + .17, z - .03, .04, .13, .12, 'metal', 0x565e60, bevel=.003)
    lw = w / leaves
    for i in range(leaves):
        s = (i - (leaves - 1) / 2) * 2
        cx = (i + .5) * lw - w / 2 + (s * ajar)
        n = max(3, round(lw / .165))
        bw = lw / n
        if m.level == 0:
            for k in range(n):
                shade = np.array([color >> 16 & 255, color >> 8 & 255, color & 255]) / 255 * (1 + .10 * (m.random.random() - .5))
                m.box(cx - lw / 2 + (k + .5) * bw, h / 2 + .03, z, bw - .006, h - .04, .028, 'wood', shade, bevel=.004, skip='z', stain=.0, wear=.5)
            for y in (.35, h * .5, h - .28):
                m.box(cx, y, z + .026, lw - .1, .13, .026, 'wood', color, bevel=.005, skip='z')
            m.beam((cx - s * (lw / 2 - .12), .42, z + .024), (cx + s * (lw / 2 - .12), h * .5 - .07, z + .024), .12, .022, 'wood', color, up=(0, 0, 1))
            for k in (-1, 1):
                x = cx + k * (lw / 2 - .28)
                m.box(x, h - .04, z + .045, .07, .42, .012, 'metal', 0x3d4648, bevel=.003)
                with m.at(x, h + .165, z + .055, pitch=90):
                    m.lathe([(0, -.014), (.045, -.014), (.045, .014), (0, .014)], 'metal', 0x50585a, n=14)
            hx = cx - s * (lw / 2 - .13)
            m.tube([(hx, 1.0, z + .015), (hx, 1.02, z + .075), (hx, 1.26, z + .075), (hx, 1.28, z + .015)], .011, 'metal', 0x2b3031, n=6)
        else:
            m.box(cx, h / 2, z, lw - .01, h - .03, .04, 'wood', color)
    m.box(0, -.01, .12, w + .3, .06, .34, 'smooth', 0x9c9a92, bevel=.01, stain=.4)


def round_window(m, y, r, color):
    """The one round light in the gable of Hlaða."""
    if m.level == 2:
        m.disc(0, y, .02, r, 'glass', (.2, .2, .6), stain=1., wear=.9)
        return
    with m.at(0, y, 0, pitch=90):
        m.lathe([(r + .09, -.02), (r + .09, .05), (r + .07, .065), (r, .065), (r, -.06)], 'smooth', color, n=30)
    m.disc(0, y, -.02, r + .01, 'glass', (r / 2, r / 2, .6), n=26, uv=(0, -y), stain=1., wear=.9, ao=1.)
    m.box(0, y, .0, .035, 2 * r, .04, 'paint', TRIM, bevel=.004)
    m.box(0, y, .0, 2 * r, .035, .04, 'paint', TRIM, bevel=.004)


def rung_ladder(m, h):
    for x in (-.2, .2):
        m.beam((x, 0, .42), (x, h, .05), .035, .06, 'wood', 0x8d8574, up=(0, 0, 1), wear=.6)
    for k in range(int(h / .29)):
        t = (k + .7) * .29 / h
        m.tube([(-.2, h * t, .42 - .37 * t), (.2, h * t, .42 - .37 * t)], .013, 'wood', 0x9b9280, n=6)


def hlada(level):
    """The hay barn: a cast foot, iron walls painted white, big doors to the road, a ramp and a round light."""
    m = Model(level, 5)
    w, d, h, rise, foot = 6.4, 36., 3.87, 1.22, 1.15
    iron = 0xe9e7df
    for yaw, span, out in ((0, w, d / 2), (180, w, d / 2), (-90, d, w / 2), (90, d, w / 2)):
        with m.at(yaw=yaw), m.at(z=out):
            front, service = yaw == 0, yaw == 90
            hole = [(0, 1.77, w * .62, 3.54, 0)] if front else [(-3.36, 1.395, 2.13, 2.79, 0)] if service else []
            # High little lights along the side towards the house.
            panes = [(x, 3.05, 1.05, .52, .1) for x in (-13.5, -8.1, -2.7, 2.7, 8.1, 13.5)] if yaw == -90 else []
            wall(m, span, foot, [(x, y, a, b, 0) for x, y, a, b, _ in hole], 0xd9d8d1, foot=-2.6, base=0, age=.95, uv=(yaw * .07, 0), step=.7,
                 stain=rain_marks(hole, 9, .9))
            top = h
            wall(m, span, top, hole + panes, iron, surf='iron', foot=foot, base=foot, z=.035, age=.55, uv=(0, -foot), step=.9)
            if level < 2:
                m.box(0, foot + .012, .04, span + .08, .05, .03, 'metal', 0xc7c8c2, bevel=.003, wear=.7) if not hole else [m.box(cx, foot + .012, .04, ww, .05, .03, 'metal', 0xc7c8c2, bevel=.003, wear=.7) for cx, ww in gaps(span, hole[0])]
                for s in (-1, 1):
                    m.box(s * (span / 2 + .02), (foot + h) / 2, .045, .13, h - foot, .02, 'metal', 0xdad9d1, bevel=.003, wear=.4)
            for x, y, a, b, _ in panes:
                window(m, x, y, a, b, [('v', 0)], seed=abs(x * .13) % 1, lit=0., style='shed', depth=.08, sill=True)
            if front:
                gable(m, w, h, rise, iron, z=.035, hole=(0, h + .62, .80, .80))
                if level < 2:
                    # Boards round the light close the square cut in the sheets.
                    ring = [(np.cos(t), np.sin(t)) for t in np.linspace(0, 2 * np.pi, 33)[:-1]]
                    m.box(0, h + .20, .05, .9, .05, .02, 'metal', 0xdad9d1)
                with m.at(0, h + .62, .01):
                    m.quad((-.40, -.40, .03), (.40, -.40, .03), (.40, .40, .03), (-.40, .40, .03), 'paint', TRIM)
                with m.at(z=.05):
                    round_window(m, h + .62, .33, TRIM)
                sliding(m, w * .62, 3.54, 0x5e696b, z=.13, ajar=.0)
                ramp(m, w * .62 + .7, 2.6)
                if level < 2:
                    # A yard lamp on an arm above the rail.
                    with m.at(w * .5 - .55, h - .1, .05):
                        m.tube([(0, 0, 0), (0, .18, .25), (0, .2, .5), (0, .1, .62)], .016, 'metal', 0x39464a, n=8)
                        with m.at(0, .02, .62):
                            m.lathe([(.17, .0), (.13, .05), (.05, .11), (.03, .16), (0, .16)], 'paint', 0x2f5a4a, n=18)
                            m.lathe([(0, -.05), (.04, -.035), (.05, 0), (.03, .04)], 'lamp', 0xffd9a0, n=12)
                    m.lamp(w * .5 - .55, h - .2, .75, 2.2)
            elif yaw == 180:
                gable(m, w, h, rise, iron, z=.035)
            elif service:
                with m.at(-3.36):
                    sliding(m, 2.13, 2.79, 0x5e696b, z=.12, leaves=1)
            if span == d and level < 2:
                a, b = -span / 2 - .2, span / 2 + .2
                gutter(m, (a, h - .09, .235), (b, h - .09, .235), STEEL)
                downpipe(m, ((1 if yaw == 90 else -1) * (-span / 2 + .3), h - .13, .3), .035, .05, STEEL)
    if level == 0:
        with m.at(-w / 2, 0, 9.4, yaw=-90):
            with m.at(z=.04):
                rung_ladder(m, 3.5)
    purlin_roof(m, w, d, h, rise, .21, (.2, .2), d * .04, STEEL, RED, (.62, .42), lights=[(-1, z, .95, 1.7) for z in (-14., -9., -4., 4.5, 9.5, 14.)] + [(1, z, .95, 1.7) for z in (-14., -9., 9.5, 14.)])
    return m


def gaps(span, hole):
    x, _, ww, _, _ = hole
    left, right = (x - ww / 2) + span / 2, span / 2 - (x + ww / 2)
    return [((-span / 2 + x - ww / 2) / 2, left), ((span / 2 + x + ww / 2) / 2, right)]


def ramp(m, w, run):
    """Cast ground in front of the doors, worn by tyres, falling away to the yard."""
    if m.level == 2:
        return
    us, vs = lines(-w / 2, w / 2, (-1.0, 1.0), .35), lines(0, run, (), .35)
    a, b = np.meshgrid(us, vs)
    y = .0 - .34 * fade(b, .5, run)
    P = np.stack([a, y, b + .1], -1).reshape(-1, 3)
    n, k = len(us) - 1, len(vs) - 1
    i, j = np.meshgrid(np.arange(n), np.arange(k))
    q = (j * (n + 1) + i).ravel()
    F = np.concatenate([np.stack([q, q + n + 1, q + n + 2], 1), np.stack([q, q + n + 2, q + 1], 1)])
    m.emit(P, np.tile([0, 1., .1], (len(P), 1)), P[:, [0, 2]], F, 'smooth', 0x96948b, stain=.35 + .35 * np.exp(-((np.abs(P[:, 0]) - .9) / .22) ** 2), wear=.9)
    for s in (-1, 1):
        for p, r in zip(vs, vs[1:]):
            f = lambda t: -.34 * fade(t, .5, run)
            c = [(s * w / 2, f(p), p + .1), (s * w / 2, f(r), r + .1), (s * w / 2, -.9, r + .1), (s * w / 2, -.9, p + .1)]
            m.quad(*(c if s < 0 else c[::-1]), 'smooth', 0x96948b, stain=.4)


def pens(level, front):
    """One of the two low houses of the fjárhús: cast walls, three teal doors in the gable, seven lights to the south in the nearer one."""
    m = Model(level, 7 if front else 8)
    w, d, h, rise = 9.75, 24.5, 2.12, 1.46
    with m.at(z=d / 2):
        doors = [(i * w / 3, 1.008, w * .229, 2.016, .19) for i in (-1, 0, 1)]
        wall(m, w, h, doors, 0xe9e8e1, age=.95, uv=(3 if front else 40, 0), step=.6)
        gable(m, w, h, rise, 0xd6d8d2, hole=(0, h + rise * .48, .66, .84), z=.012, wear=.5)
        if level < 2:
            with m.at(0, h + rise * .48, .02):
                for x, y, a, b in ((-.31, 0, .06, .86), (.31, 0, .06, .86), (0, .40, .68, .06), (0, -.42, .74, .05)):
                    m.box(x, y, .0, a, b, .08, 'paint', TRIM)
                for k in range(8 if level == 0 else 3):
                    with m.at(0, -.36 + k * (.095 if level == 0 else .3), .0, pitch=32):
                        m.box(0, 0, 0, .58, .012, .1 if level == 0 else .25, 'wood', 0x77807d, bevel=0)
                m.quad((-.3, -.4, -.05), (.3, -.4, -.05), (.3, .4, -.05), (-.3, .4, -.05), 'smooth', 0x101315)
            m.box(0, h - .01, .03, w, .06, .04, 'paint', 0xdedcd4, wear=.4)
        for x, y, a, b, _ in doors:
            with m.at(x, 0, 0):
                pen_door(m, a, b)
        if level < 2 and front:
            with m.at(-w / 6, 2.32, .02):
                bulkhead(m, 0, .0, 0, power=1.2)
    side = -1 if front else 1
    with m.at(side * w / 2, 0, 0, yaw=side * 90):
        if front:
            lights = [(d * (-.41 + i * .119), 1.12, 1.72, .86, .11) for i in range(7)]
            way = (d / 2 - .965, .99, 1.13, 1.98, .19)
            wall(m, d, h, lights + [way], 0xe9e8e1, age=.95, uv=(11, 0), step=.6)
            for i, (x, y, a, b, _) in enumerate(lights):
                window(m, x, y, a, b, [('v', -1 / 6), ('v', 1 / 6)], seed=(i * .37) % 1, lit=1. if i in (1, 2, 5) else 0., style='shed', depth=.11, frame=.045)
            door(m, way[0], 0, 1.13, 1.98, 0x5d6d72, boards=True, panels=False, depth=.18, frame=0xd9d8d0)
        else:
            wall(m, d, h, [], 0xe4e3dc, age=.95, uv=(21, 0), step=.6)
        if level < 2:
            gutter(m, (-d / 2 - .1, h - .07, .22), (d / 2 + .15, h - .07, .22), STEEL)
            downpipe(m, (d / 2 - .22 if front else -d / 2 + .22, h - .11, .28), 0, .05, STEEL)
    # The far wall and the side towards the other house close the volume.
    with m.at(0, 0, -d / 2, yaw=180):
        wall(m, w, h, [], 0xd9d8d1, step=2.)
        gable(m, w, h, rise, 0xd6d8d2)
    with m.at(-side * w / 2, 0, 0, yaw=-side * 90):
        m.quad((-d / 2, -2.6, 0), (d / 2, -2.6, 0), (d / 2, h, 0), (-d / 2, h, 0), 'smooth', 0xd9d8d1)
    top, pitch = purlin_roof(m, w, d, h, rise, .21, (0, .2), d * .025, MINT, RED, (.5, .48), inner=-side,
                             lights=[(side, z, 1.2, 1.7) for z in (-d * .3, -d * .12, d * .12, d * .34)] if front else [(side, z, 1.2, 1.7) for z in (-d * .22, d * .2)])
    if front:
        m.quad((w / 2 - .2, h + .13, d / 2 + .2), (w / 2 + .2, h + .13, d / 2 + .2), (w / 2 + .2, h + .13, -d / 2), (w / 2 - .2, h + .13, -d / 2), 'metal', 0x7c8486, div=2., wear=.7, stain=.6)
    # Air leaves along the ridge through low cowls.
    for z in ((-d * .3, -d * .05, d * .2) if front else (-d * .18, d * .1)):
        with m.at(0, top, z):
            m.box(0, .13, 0, .5, .34, .74, 'metal', 0xb4bbbb, bevel=.008, skip='y', wear=.5)
            for s in (-1, 1):
                with m.at(s * .19, .36, 0, roll=-s * 24):
                    m.box(0, 0, 0, .44, .025, .92, 'metal', STEEL, bevel=.004, wear=.6)
    return m


def pen_door(m, w, h):
    """Two leaves of upright boards with long hinges, cut in two halves so the ewes can look out."""
    if m.level == 2:
        m.quad((-w / 2, 0, -.14), (w / 2, 0, -.14), (w / 2, h, -.14), (-w / 2, h, -.14), 'wood', TEAL)
        return
    m.quad((-w / 2, 0, -.18), (w / 2, 0, -.18), (w / 2, h, -.18), (-w / 2, h, -.18), 'smooth', 0x121516)
    f = .07
    for x, y, a, b in ((-w / 2 + f / 2, h / 2, f, h), (w / 2 - f / 2, h / 2, f, h), (0, h - f / 2, w, f)):
        m.box(x, y, -.10, a, b, .1, 'paint', 0xdedcd4, bevel=.006, skip='z')
    for s in (-1, 1):
        lw, cx = w / 2 - f - .008, s * (w / 4 - f / 2 + .002)
        for y0, y1 in ((.03, h * .56), (h * .56 + .012, h - f - .012)):
            if m.level:
                m.box(cx, (y0 + y1) / 2, -.12, lw, y1 - y0, .04, 'wood', TEAL, bevel=0, skip='z')
                continue
            n = 6
            for k in range(n):
                c = np.array([0x2c, 0x7a, 0x72]) / 255 * (1 + .12 * (m.random.random() - .5))
                m.box(cx - lw / 2 + (k + .5) * lw / n, (y0 + y1) / 2, -.12, lw / n - .005, y1 - y0, .028, 'wood', c, bevel=.004, skip='z', wear=.6)
            for y in (y0 + .14, y1 - .14):
                m.box(cx, y, -.094, lw - .04, .1, .024, 'wood', TEAL, bevel=.004, skip='z', wear=.6)
                m.box(cx + s * .12, y, -.08, lw * .72, .035, .008, 'metal', 0x39413f, bevel=.001, skip='z')
                m.tube([(cx + s * lw / 2, y - .04, -.085), (cx + s * lw / 2, y + .04, -.085)], .012, 'metal', 0x39413f, n=6)
        m.box(s * .09, 1.02, -.075, .16, .03, .014, 'metal', 0x6f7674, bevel=.002)
    m.box(0, -.02, -.02, w + .1, .08, .36, 'smooth', 0x97958c, bevel=.01, stain=.5)


MODELS = {'brekka': house, 'brekka-garage': hlada, 'brekka-sheepFront': lambda level: pens(level, True), 'brekka-sheepBack': lambda level: pens(level, False)}
