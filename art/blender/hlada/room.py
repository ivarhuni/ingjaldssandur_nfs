"""The workshop in the old hay barn at Brekka, sixty years of one family's work.

Local frame: the car stands at the origin, the big door is in the wall at
z = -HZ, the camera lives at the other end. art is a picture painted by
src/barn-art.ts: only its place is known here.
"""
import math
import numpy as np
from shapes import *

HX, HZ, EAVE, RIDGE = 6.6, 11., 3.6, 6.3
DOOR, TOP = 2.4, 3.5          # half the width of the opening and its height
PITCH = math.degrees(math.atan2(RIDGE - EAVE, HX))
SLOPE = math.hypot(RIDGE - EAVE, HX)

parts = {}       # wall or place -> meshes, so that a wall can leave when the lens is behind it
lights = []      # (group, kind, position, more)
glow = []        # what shines: (group, mesh, strength)
pictures = []    # (name, mesh)
occluders = []   # stand-ins that only the light sees


def add(place, *meshes):
    parts.setdefault(place, []).extend(mix(*meshes))


def wood(w, h, d, tint=1., r=.006, step=.45, old=False, rough=.62, grain=None):
    v = rng.uniform(.82, 1.12)
    warm = rng.uniform(-.04, .04)
    t = (np.array([1 + warm, 1., 1 - warm]) * v) * np.asarray(colour(tint) if isinstance(tint, (tuple, list, str)) else tint)
    return box(w, h, d, r, step, grain).paint('boards' if old else 'timber', t, rough)


def metal(m, tint=(1, 1, 1), rough=.4):
    return m.paint('steel', tint, rough, 1.)


def painted(m, tint, rough=.42, loud=1.):
    """Sixty years have been at the paint in here: only the car has fresh colour."""
    c = np.array(colour(tint) if isinstance(tint, str) else tint, float)
    grey = float(c @ [.2126, .7152, .0722])
    return m.paint('paint', tuple(((grey + (c - grey) * .60 * loud) * (.62 + .24 * loud)).tolist()), rough)


def beam_to(a, b, w, h, **k):
    """A timber from a to b. h is measured as upright as it can be."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    long = np.linalg.norm(b - a)
    m = wood(long, h, w, **k)
    f = (b - a) / long
    up = np.array([0, 1., 0]) - f * f[1]
    if np.linalg.norm(up) < 1e-3:
        up = np.array([0, 0, 1.])
    up /= np.linalg.norm(up)
    r = np.stack([f, up, np.cross(f, up)], 1)
    m.p, m.n = m.p @ r.T + (a + b) / 2, m.n @ r.T
    return m


def bolt(r=.014, h=.012):
    a = np.radians(np.arange(6) * 60)
    return plate(np.stack([r * np.cos(a), r * np.sin(a)], 1), h, .0015)


def picture(name, w, h, place='room', nx=4, ny=4, curl=0., **at):
    m = sheet(w, h, nx, ny, (lambda x, y: curl * (x / w * 2) ** 2 * w + curl * .6 * (y / h) * h) if curl else None)
    m.uv = np.stack([m.p[:, 0] / w + .5, m.p[:, 1] / h + .5], 1)
    m.rough[:] = .7
    move = {k: at.pop(k) for k in ('x', 'y', 'z') if k in at}
    m.turn(**at).move(**move)
    pictures.append((name, m, place))
    return m


# ---- the building --------------------------------------------------------------

def iron_sheet(w, h, nx, ny):
    """Corrugated iron: the waves are in its material, so flat here. They run along y."""
    m = sheet(w, h, nx, ny)
    m.paint('iron', (.80, .82, .84), .5, .85, False)
    m.uv += rng.random(2) * [0, 1]
    return m


def walls():
    for s in (-1, 1):
        place = 'left' if s < 0 else 'right'
        # Cast concrete to the height of a man's belt, then a frame of timber with iron outside it.
        base = box(.26, 1.18, 2 * HZ, .012, .22).paint('concrete', (1, 1, 1), .8)
        n = base.n.copy()
        side = np.abs(n[:, 0]) > .5
        base.uv[side] = np.stack([base.p[side, 2], base.p[side, 1]], 1) / 3.
        add(place, base.move(s * (HX + .03), .59, 0))
        add(place, iron_sheet(2 * HZ, EAVE - 1.1, 66, 9).turn(ry=-90 * s).move(s * (HX + .075), (EAVE + 1.1) / 2, 0))
        add(place, wood(.19, .09, 2 * HZ, .8).move(s * (HX - .01), 1.225, 0))
        for i in range(9):
            z = -HZ + 2.75 * i
            z = min(max(z, -HZ + .1), HZ - .1)
            add(place, wood(.19, EAVE - 1.2, .2, .8).move(s * (HX - .02), (EAVE + 1.24) / 2, z))
            if 0 < i < 8:
                for t in (-1, 1):
                    add(place, beam_to([s * (HX - .03), 2.55, z + t * .1], [s * (HX - .03), EAVE - .02, z + t * 1.02], .07, .12, tint=.85))
                # Iron shoes with bolts at the foot of every post.
                add(place, painted(box(.012, .34, .26, .002), '#2b2f31').move(s * (HX - .122), 1.36, z))
                for a in (-.08, .08):
                    for b in (1.27, 1.45):
                        add(place, metal(bolt(), (.6, .58, .55)).turn(ry=-90 * s).move(s * (HX - .127), b, z + a))
            for k in (1, 2):
                if i < 8:
                    add(place, wood(.10, EAVE - 1.2, .055, .74, step=.6).move(s * (HX + .015), (EAVE + 1.24) / 2, z + k * .917))
        for y in (2.02, 2.83):
            add(place, wood(.05, .10, 2 * HZ, .78, step=.5).move(s * (HX + .045), y, 0))
        add(place, wood(.24, .18, 2 * HZ, .84).move(s * (HX - .03), EAVE - .03, 0))


def gable(z, s, place, opening):
    """s is the way the wall looks."""
    k = 1 if s > 0 else -1
    if opening:
        for t in (-1, 1):
            w = HX - DOOR
            m = box(w, 1.18, .26, .012, .22).paint('concrete', (1, 1, 1), .8)
            side = np.abs(m.n[:, 2]) > .5
            m.uv[side] = m.p[side][:, :2] / 3. + rng.random(2) * [1, 0]
            add(place, m.move(t * (DOOR + w / 2), .59, z - s * .03))
            # Lined reveals of the opening.
            add(place, wood(.24, TOP + .1, .30, .80).move(t * (DOOR + .10), TOP / 2, z))
        add(place, wood(2 * DOOR + .46, .28, .30, .80).move(0, TOP + .16, z))
    else:
        m = box(2 * HX, 1.18, .26, .012, .22).paint('concrete', (1, 1, 1), .8)
        side = np.abs(m.n[:, 2]) > .5
        m.uv[side] = m.p[side][:, :2] / 3.
        add(place, m.move(0, .59, z - s * .03))
    # Iron above, cut along the roof and round the door.
    cut = sorted({-HX - .1, HX + .1, 0., *(([-DOOR, DOOR]) if opening else [])})
    xs = np.unique(np.concatenate([np.linspace(-HX - .1, HX + .1, 41), cut]))
    ys = np.unique(np.concatenate([np.linspace(1.1, RIDGE + .05, 18), [TOP]]))
    roof = lambda x: RIDGE + .06 - abs(x) * (RIDGE - EAVE) / HX
    p, uv, tri = [], [], []
    for x0, x1 in zip(xs[:-1], xs[1:]):
        for y0, y1 in zip(ys[:-1], ys[1:]):
            if opening and abs((x0 + x1) / 2) < DOOR and y1 <= TOP + 1e-6:
                continue
            a, b = min(y1, roof(x0)), min(y1, roof(x1))
            if a <= y0 + 1e-4 and b <= y0 + 1e-4:
                continue
            f = len(p)
            p += [[x0, y0, 0], [x1, y0, 0], [x1, max(b, y0), 0], [x0, max(a, y0), 0]]
            tri += [[f, f + 1, f + 2], [f, f + 2, f + 3]]
    p = np.array(p)
    m = Mesh(p, np.tile([0, 0, 1.], (len(p), 1)), p[:, :2] / 1.6, tri)
    m.layer[:] = LAYERS.index('iron')
    m.tint[:] = (.80, .82, .84)
    m.rough[:], m.metal[:] = .5, .85
    if s < 0:
        m.turn(ry=180)
    add(place, m.move(z=z - s * .075))
    # The frame of the gable.
    add(place, wood(2 * HX, .20, .18, .82).move(0, EAVE - .02, z + s * .01))
    for x in np.arange(-5.5, 5.6, 1.1):
        if opening and abs(x) < DOOR + .2:
            lo, hi = TOP + .3, roof(x) - .1
        else:
            lo, hi = 1.24, roof(x) - .1
        if hi - lo > .3:
            add(place, wood(.06, hi - lo, .10, .76, step=.5).move(x, (hi + lo) / 2, z - s * .015))
    for t in (-1, 1):
        add(place, wood(.2, EAVE - 1.2, .2, .8).move(t * (HX - .1), (EAVE + 1.24) / 2, z + s * .02))
        for y in (2.02, 2.83):
            lo = DOOR + .22 if opening else 0.
            add(place, wood(HX - lo, .10, .05, .78).move(t * (HX + lo) / 2, y, z - s * .045))
        add(place, beam_to([t * HX, EAVE + .02, z], [0, RIDGE - .08, z], .16, .16, tint=.82))


def roof():
    for s in (-1, 1):
        m = iron_sheet(2 * HZ + .1, SLOPE + .1, 60, 16)
        m.turn(ry=-90 * s)
        # Lean it onto the rafters: up along the slope, the face down into the room.
        up = np.array([-s * HX, RIDGE - EAVE, 0]) / SLOPE
        inn = np.array([-s * (RIDGE - EAVE), -HX, 0]) / SLOPE
        z, y = m.p[:, 2].copy(), m.p[:, 1].copy()
        mid = np.array([s * HX / 2, (EAVE + RIDGE) / 2, 0]) - inn * .16
        m.p = mid + up * y[:, None] + np.array([0, 0, 1.]) * z[:, None]
        m.n = np.tile(inn, (len(m.p), 1))
        add('roof', m)
        # Purlins, and a skylight of milky plastic in two bays.
        for i in range(8):
            f = (i + .35) / 7.6
            c = np.array([s * HX * (1 - f), EAVE + (RIDGE - EAVE) * f, 0]) - inn * .085
            b = wood(.075, .13, 2 * HZ, .74, step=.55)
            r = rot(2, s * -PITCH)
            b.p, b.n = b.p @ r.T + c, b.n @ r.T
            add('roof', b)
        for z0 in (-6.85, -1.35, 4.15):
            w, h = .98, 2.05
            f = .60
            c = np.array([s * HX * (1 - f), EAVE + (RIDGE - EAVE) * f, z0]) - inn * .142
            m = sheet(w, h, 2, 4)
            m.turn(ry=-90 * s)
            z, y = m.p[:, 2].copy(), m.p[:, 1].copy()
            m.p = c + up * y[:, None] + np.array([0, 0, 1.]) * z[:, None]
            m.n = np.tile(inn, (len(m.p), 1))
            glow.append(('door', m, 'skylight'))
            lights.append(('door', 'area', c + inn * .02, dict(normal=inn, up=up, w=w, h=h, color=(.45, .45, .45), power=1.)))


def trusses():
    for i in range(1, 8):
        z = -HZ + 2.75 * i
        # Two planks with the posts between them, bolted through.
        for t in (-1, 1):
            add('roof', wood(2 * HX - .1, .21, .055, .80).move(0, EAVE + .16, z + t * .075))
        for s in (-1, 1):
            foot, top = [s * (HX - .05), EAVE + .10, z], [0, RIDGE - .12, z]
            add('roof', beam_to(foot, top, .09, .19, tint=.80))
            add('roof', beam_to([s * .12, EAVE + .30, z], [s * HX * .47, EAVE + (RIDGE - EAVE) * .49, z], .085, .12, tint=.78))
            add('roof', beam_to([s * HX * .5, EAVE + .2, z], [s * HX * .5, EAVE + (RIDGE - EAVE) * .46, z], .08, .11, tint=.78))
            for a, b in ((s * .18, .16), (s * (HX - .35), .16), (s * HX * .5, .16)):
                for t in (-1, 1):
                    add('roof', metal(bolt(.017, .014), (.45, .42, .38)).turn(ry=0 if t > 0 else 180).move(a, EAVE + b, z + t * .104))
        add('roof', wood(.15, RIDGE - EAVE - .2, .09, .80).move(0, (EAVE + RIDGE) / 2 + .02, z))
    add('roof', wood(.10, .20, 2 * HZ, .76).move(0, RIDGE - .06, 0))


def big_door():
    """Two leaves on a rail, slid open. The blue paint is older than the driver."""
    z = -HZ + .30
    add('door', painted(box(2 * 5.15, .09, .035, .004, .5), '#3a3d3f').move(0, TOP + .30, z - .02))
    for s in (-1, 1):
        x0 = s * (DOOR + 1.27)
        for j in range(15):
            w = 2.44 / 15
            v = rng.uniform(.75, 1.15)
            c = np.array(colour('#5d7f96')) * v * 1.9
            b = box(w - .006, TOP - .06, .028, .004, .28).paint('boards', c * [2.0, 1.5, 1.4], .72)
            add('door', b.move(x0 - 1.22 + (j + .5) * w, TOP / 2 + .02, z))
        for y in (.32, 1.72, 3.18):
            add('door', box(2.40, .17, .035, .004, .3).paint('boards', colour('#5d7f96') * 1.9 * [1.9, 1.45, 1.35], .72).move(x0, y, z + .032))
        for a, b in ((.40, 1.63), (1.80, 3.10)):
            m = beam_to([x0 - s * 1.12, a, z + .032], [x0 + s * 1.12, b, z + .032], .034, .15)
            m.paint('boards', colour('#5d7f96') * 1.9 * [1.9, 1.45, 1.35], .72)
            add('door', m)
        for x in (-.85, .85):
            add('door', painted(box(.07, .42, .012, .002), '#25292b').move(x0 + x, TOP + .08, z + .055))
            add('door', painted(rod(.075, .03, 20).turn(rx=90), '#34383a').move(x0 + x, TOP + .31, z + .02))
            for y in (-.08, .05):
                add('door', metal(bolt(.012), (.5, .48, .45)).move(x0 + x, TOP + .1 + y, z + .061))
        # A worn iron handle on the edge that meets the other leaf.
        hx = x0 - s * 1.08
        add('door', metal(tube(curve([[0, -.17, 0], [0, -.15, .05], [0, 0, .062], [0, .15, .05], [0, .17, 0]], 5), .011, 8), (.7, .68, .64)).move(hx, 1.25, z + .015))
        add('door', painted(box(.06, .40, .006, .001), '#2b2e2f').move(hx, 1.25, z + .017))
    # The threshold and the lip of concrete outside.
    add('door', painted(box(2 * DOOR + .1, .02, .16, .003, .4), '#4a4a48').move(0, .006, -HZ - .02))


# ---- light ---------------------------------------------------------------------

def softboxes():
    """Sailcloth over a frame of laths, a row of tubes inside: what draws the lines on a car."""
    for s in (-1, 1):
        w, h, tilt = .80, 7.4, s * -16
        c = np.array([s * 2.02, 3.42, -.2])
        r = rot(2, tilt)
        put = lambda m: (setattr(m, 'p', m.p @ r.T + c), setattr(m, 'n', m.n @ r.T), m)[2]
        for t in (-1, 1):
            add('soft', put(wood(.035, .17, h + .07, .95, r=.004).move(t * (w / 2 + .018), .05, 0)))
            add('soft', put(wood(w, .17, .035, .95, r=.004).move(0, .05, t * (h / 2 + .018))))
        for z in np.linspace(-h / 2, h / 2, 6)[1:-1]:
            add('soft', put(wood(w, .05, .03, .95, r=.003).move(0, .115, z)))
        add('soft', put(box(w, .004, h, .0005, .4).paint('canvas', (1.2, 1.2, 1.2), .8).move(0, .135, 0)))
        cloth = sheet(w, h, 10, 60, lambda x, y: .010 * np.sin(y * 5.1) ** 2 * (1 - (2 * x / w) ** 2) + .012 * (1 - (2 * x / w) ** 2))
        cloth.turn(rx=90)
        glow.append(('soft', put(cloth.move(0, -.028, 0)), 'cloth'))
        n = r @ np.array([0, -1., 0])
        lights.append(('soft', 'area', c + n * .06, dict(normal=n, up=np.array([0, 0, 1.]), w=w, h=h, color=(1., .97, .93), power=1.)))
        for z in (-2.9, 0, 2.9):
            for t in (-1, 1):
                a = c + r @ np.array([t * w / 2, .13, z])
                add('soft', metal(tube(np.linspace(a, [a[0], EAVE + .16, z], 2), .004, 5), (.4, .4, .4)))
    # Cables that feed them, looped along a beam.
    pts = [[-2.0, 3.62, -3.7], [-1.6, 3.9, -4.4], [0, 3.99, -5.4], [2.2, 3.98, -5.5], [4.6, 3.96, -5.5], [6.3, 3.9, -5.4], [6.46, 3.2, -5.38], [6.47, 1.9, -5.38]]
    add('soft', tube(curve(pts, 8), .009, 6).paint('rubber', (.6, .6, .6), .6))


def festoon():
    """The party lights that stayed up after somebody's fiftieth birthday."""
    def run(points, sag, gap, phase=0.):
        line = []
        for a, b in zip(points[:-1], points[1:]):
            a, b = np.array(a, float), np.array(b, float)
            t = np.linspace(0, 1, 13)[:, None]
            q = a + (b - a) * t
            q[:, 1] -= sag * np.linalg.norm(b - a) * (4 * t * (1 - t))[:, 0]
            line.extend(q[:-1])
        line.append(points[-1])
        line = np.array(line, float)
        add('roof', tube(line, .0065, 5).paint('rubber', (.7, .7, .7), .6))
        long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
        for d in np.arange(gap * (.5 + phase), long[-1], gap):
            i = min(len(long) - 2, int(np.searchsorted(long, d)) - 1)
            f = (d - long[i]) / (long[i + 1] - long[i])
            q = line[i] + (line[i + 1] - line[i]) * f
            sway = rng.normal(0, .010, 2)
            foot = q + [sway[0], -.075, sway[1]]
            add('roof', rod(.017, .055, 9, .003).paint('rubber', (.9, .9, .9), .5).move(q[0] + sway[0] * .5, q[1] - .068, q[2] + sway[1] * .5))
            bulb = lathe([(.0115, 0), (.013, -.010), (.026, -.034), (.030, -.052), (.026, -.071), (.013, -.084), (0, -.087)][::-1], 12, 180)
            glow.append(('bulbs', bulb.move(*foot), 'bulb'))
            lights.append(('bulbs', 'point', foot + [0, -.05, 0], dict(radius=.028, color=(1., .56, .22), power=1.)))
    for s in (-1, 1):
        run([[s * 4.35, EAVE + .04, -HZ + 2.75 * i] for i in range(1, 8)], .055, .58)
    run([[-HX + .3, EAVE - .1, -HZ + 2.75], [0, EAVE + .02, -HZ + 2.75], [HX - .3, EAVE - .1, -HZ + 2.75]], .045, .55, .3)
    run([[HX - .3, EAVE - .1, -HZ + 8.25], [0, EAVE + .02, -HZ + 8.25], [-HX + .3, EAVE - .1, -HZ + 8.25]], .045, .55, .1)


def shade_lamp(x, z, y=2.55, hang=1.1, place='room', reach=0.):
    """An enamelled tin shade over somebody's work."""
    tin = lathe([(.205, .0), (.200, .004), (.155, .062), (.072, .118), (.045, .150), (.040, .19), (0, .192)], 28, 60)
    inner = lathe([(0, .150), (.040, .146), (.070, .112), (.152, .058), (.200, .002)], 28, 180)
    add(place, painted(tin, '#24523f', .26).move(x, y, z), painted(inner, '#f1ead8', .35).move(x, y, z))
    add(place, painted(ring(.202, .005, 28, 6), '#d8d2c0', .3).move(x, y + .001, z))
    add(place, tube([[x, y + .19, z], [x, y + hang, z]], .006, 6).paint('rubber', (.6, .6, .6), .5))
    glow.append(('bulbs', ball(.042, 14, 10).move(x, y + .055, z), 'lamp'))
    lights.append(('bulbs', 'spot', np.array([x, y + .05, z]), dict(radius=.045, color=(1., .60, .27), power=11.)))


def bench_tube(x, z, long, y, place):
    add(place, painted(box(.07, .05, long, .006), '#d7dad8').move(x, y, z))
    glow.append(('soft', tube([[x, y - .042, z - long / 2 + .03], [x, y - .042, z + long / 2 - .03]], .014, 10), 'tube'))
    lights.append(('soft', 'area', np.array([x, y - .06, z]), dict(normal=np.array([0, -1., 0]), up=np.array([0, 0, 1.]), w=.05, h=long, color=(.86, .95, 1.), power=.55, bare=True)))


# ---- tools ---------------------------------------------------------------------

def spanner(size, open_end=True):
    """size is across the flats, in metres."""
    L, R = size * 11 + .04, size * 1.02
    j = size / 2
    head = arc(0, 0, R, 155, 25 + 360 - 0, 14)
    a = math.radians(15)
    c, s = math.cos(a), math.sin(a)
    jaw = [(-j, R * .72), (-j, -size * .25), (-j * .5, -size * .48), (j * .5, -size * .48), (j, -size * .25), (j, R * .72)]
    jaw = [(x * c - y * s, x * s + y * c) for x, y in jaw]
    outline = [q for q in arc(0, 0, R, 128, 360 + 82, 20)]
    h = size * .30
    body = []
    for x, y in outline:
        body.append((x, y))
    m1 = plate(body + jaw[::-1][:0] + [jaw[5], jaw[4], jaw[3], jaw[2], jaw[1], jaw[0]], size * .30, .0008)
    shank = plate([(-h, -L + R), (h, -L + R), (h * .9, -R * .7), (-h * .9, -R * .7)], size * .2, .0008).move(z=size * .05)
    eye = lathe([(size * .56, 0), (R * .86, 0), (R * .92, size * .1), (R * .92, size * .3), (R * .86, size * .4), (size * .56, size * .4), (size * .56, 0)], 24, 40).turn(rx=90).move(0, -L, size * .35)
    return metal(join(m1, shank, eye), (1.15, 1.15, 1.16), .28)


def hammer(k=1.):
    grip = tube(curve([[0, -.33, 0], [0, -.30, 0], [0, -.18, 0], [0, -.06, 0], [0, .02, 0]], 5), np.interp(np.linspace(0, 1, 21), [0, .1, .4, .8, 1], [.014, .017, .013, .011, .011]) * k, 10)
    grip.scale(1, 1, 1.35).paint('timber', (1.15, 1.05, .95), .45)
    head = join(box(.034, .032, .030, .004).move(-.0, 0, 0), rod(.0135, .024, 16).turn(rz=90).move(-.016, 0, 0), rod(.0165, .020, 18, .003).turn(rz=90).move(-.036, 0, 0),
                plate([(.016, -.013), (.030, -.010), (.066, .001), (.066, .004), (.030, .011), (.016, .013)], .024, .002).move(z=-.012))
    return [grip, metal(head.scale(k), (.75, .74, .73), .33)]


def pliers(tint, k=1.):
    left = plate([(-.004, .010), (.003, .040), (.004, .062), (0, .064), (-.010, .040), (-.014, .012), (-.008, -.012), (.006, -.016), (.012, .0)], .009, .0012)
    out = [metal(left, (.8, .8, .8), .3), metal(left.copy().scale(-1, 1, 1).move(z=.0005), (.8, .8, .8), .3), metal(rod(.0062, .013, 14).turn(rx=90).move(0, -.002, .0), (1, 1, 1), .25)]
    for s in (-1, 1):
        out.append(tube(curve([[s * .006, -.012, .0045], [s * .017, -.035, .0045], [s * .023, -.075, .0045], [s * .018, -.12, .0045], [s * .020, -.128, .0045]], 5), .0062, 8).paint('card', tint, .35))
    return [m.scale(k) for m in out]


def driver(tint, long=.13):
    grip = lathe([(0, -.095), (.010, -.095), (.0145, -.088), (.0150, -.05), (.0125, -.022), (.0135, -.010), (.010, -.001), (.0045, 0), (0, 0)], 12, 40)
    return [grip.paint('card', tint, .22), metal(rod(.0031, long, 8, 0), (1.1, 1.1, 1.1), .25), metal(box(.0062, .012, .0014, .0003).move(0, long, 0), (1.1, 1.1, 1.1), .25)]


def saw():
    blade = plate([(0, 0), (.50, .02), (.50, .075), (.0, .125)], .0014, .0002)
    teeth = plate([(0, .0)] + [q for i in range(60) for q in ((i * .5 / 60 + .004, -.0045 + i * .02 / 60), ((i + 1) * .5 / 60, (i + 1) * .02 / 60))] + [(.5, .006), (0, .004)], .0014, .0001)
    hold = plate([(-.095, -.02), (-.03, -.03), (.03, -.004), (.045, .04), (.02, .12), (-.02, .145), (-.05, .135), (-.045, .11), (-.09, .07), (-.108, .03)], .022, .004)
    gap = None
    return [metal(blade, (1.05, 1.05, 1.05), .22), metal(teeth, (1.1, 1.1, 1.1), .3), hold.paint('timber', (.9, .72, .6), .35).move(0, 0, -.0103)] + [metal(rod(.006, .024, 10).turn(rx=90), (1.3, 1., .5), .3).move(x, y, -.0115) for x, y in ((.012, .035), (.004, .1))]


def tape_roll(r, tint):
    return lathe([(r * .62, 0), (r, 0), (r, .022), (r * .62, .022), (r * .62, 0)], 28, 30).paint('card', tint, .4)


def tool_wall(x, z0, z1, place):
    """Every tool has its own place, painted white behind it. Faces -x."""
    y0, y1 = 1.32, 2.42
    L = z1 - z0
    panels = 3
    for i in range(panels):
        add(place, wood(.022, y1 - y0, L / panels - .008, (.92, .86, .78), r=.002, step=.12, rough=.7).move(x, (y0 + y1) / 2, z0 + (i + .5) * L / panels))
    add(place, wood(.034, .05, L + .06, .9, step=.3).move(x - .006, y1 + .02, (z0 + z1) / 2), wood(.034, .05, L + .06, .9, step=.3).move(x - .006, y0 - .02, (z0 + z1) / 2))

    def hang(meshes, z, y, tilt=0., hook=True, stand=.026, shadow=True):
        many = join([m.copy() for m in mix(meshes)])
        many.turn(rz=tilt)
        if shadow:
            # The painted outline: the tool itself, pressed flat and a little larger.
            c = (many.p[:, :2].min(0) + many.p[:, :2].max(0)) / 2
            flat = many.copy()
            flat.p[:, 2] *= .0002
            grow = many.n * [1, 1, 0]
            flat.p += grow * .006
            flat.paint('card', (1.05, 1.05, 1.0), .6)
            flat.turn(ry=-90)
            add(place, flat.move(x - .0125, y, z))
        many.turn(ry=-90)
        add(place, many.move(x - stand, y, z))
        if hook:
            add(place, metal(tube([[x - .010, y + .012, z], [x - .040, y + .008, z], [x - .046, y + .022, z]], .0022, 5), (.5, .5, .5)))

    step = L
    z = z0 + .16
    for i in range(11):
        size = .032 - i * .0019
        hang(spanner(size), z, y1 - .13, 0)
        z += size * 2 + .026
    for i, (tint, long) in enumerate(zip(['#c8322a', '#c8322a', '#d9a21c', '#d9a21c', '#2f6c9c', '#2f6c9c', '#2d2f31'], [.20, .16, .15, .12, .11, .09, .07])):
        hang(driver(tint, long), z0 + .16 + i * .055, y0 + .30, 180, False, .028)
    for i, (k, tint) in enumerate(((1.15, '#b52a22'), (1., '#26506e'), (.95, '#c8941a'), (.85, '#b52a22'))):
        hang(pliers(tint, k * 1.35), z0 + .66 + i * .115, y0 + .34)
    hang(hammer(1.25), z0 + 1.24, y1 - .10)
    hang(hammer(1.0), z0 + 1.40, y1 - .10)
    hang(saw(), z0 + 1.62, y1 - .28, 0)
    hang(saw(), z0 + 1.55, y0 + .22, -4)
    # A square, a level, clamps and a big shifting spanner.
    hang([metal(plate([(0, 0), (.30, 0), (.30, .035), (.035, .035), (.035, .22), (0, .22)], .003, .0004), (1.05, 1.05, 1.05), .25)], z0 + 2.26, y1 - .36)
    hang([painted(box(.60, .052, .024, .003), '#d8b21e'), painted(box(.05, .03, .026, .002), '#e9f4c4').move(.0), metal(box(.60, .004, .025, .0005).move(0, .026, 0), (1, 1, 1))], z0 + L - .46, y1 - .11)
    for i in range(3):
        k = 1.25 - i * .22
        body = plate([(0, 0), (.022, 0), (.022, .125), (.10, .125), (.10, .105), (.118, .105), (.118, .147), (0, .147), (0, -.0)][:-1], .014, .002)
        foot = plate([(0, 0), (.118, 0), (.118, .022), (0, .022)], .014, .002).move(0, -.02, 0)
        screw = metal(rod(.0055, .15, 10).move(.108, -.055, .007), (.9, .9, .9))
        bar_ = metal(rod(.003, .07, 8).turn(rz=90).move(.143, -.050, .007), (.9, .9, .9))
        hang([m.scale(k) for m in [painted(body, '#2c5f86'), painted(foot, '#2c5f86'), screw, bar_]], z0 + 2.62 + i * .19, y1 - .42)
    hang([m.scale(1.55) for m in [spanner(.03)]], z0 + L - .16, y1 - .16)
    hang(tape_roll(.055, '#1d1f22').turn(rx=0), z0 + 2.72, y0 + .24, 0, True, .03, False)
    hang(tape_roll(.050, '#b8271f'), z0 + 2.86, y0 + .24, 0, True, .03, False)
    hang(tape_roll(.050, '#d8a81f'), z0 + 2.99, y0 + .24, 0, True, .03, False)
    # Coiled hose and leads.
    for i, (tint, r) in enumerate((('#c4501e', .15), ('#1e2226', .13))):
        coil = [ring(r * f, .0075, 30, 6, 2).move(rng.normal(0, .006), -r + rng.normal(0, .006), j * .008) for j, f in enumerate((1., .97, 1.03, .99, 1.02))]
        hang([join(coil).paint('rubber' if i else 'card', (1.5, 1.5, 1.5) if i else tint, .5)], z0 + L - .62 - i * .36, y1 - .52, 0, True, .03, False)


def bench(x, z0, z1, place):
    """Top against the wall at x, looking -x."""
    L, m = z1 - z0, (z0 + z1) / 2
    d = .74
    for i in range(4):
        add(place, wood(d / 4 - .003, .075, L, (.80, .74, .68), r=.005, step=.16, rough=.48).move(x - d + (i + .5) * d / 4, .905, m))
    for z in np.linspace(z0 + .12, z1 - .12, 4):
        for dx in (-d + .08, -.08):
            add(place, wood(.09, .86, .09, .8, step=.2).move(x + dx, .43, z))
        add(place, wood(d - .1, .08, .05, .8, step=.2).move(x - d / 2, .82, z))
    add(place, wood(.04, .10, L, .82, step=.25).move(x - d + .03, .815, m))
    add(place, wood(d - .16, .03, L - .3, .72, step=.25).move(x - d / 2, .22, m))
    # Under it: crates, cans, a box of rags.
    for i, z in enumerate(np.linspace(z0 + .45, z1 - .4, 6)):
        if i % 3 == 0:
            crate(x - d / 2 - .02, .24, z, .46, .30, .40, place)
        elif i % 3 == 1:
            for j in range(3):
                can(x - d / 2 + rng.normal(0, .06), .235, z + (j - 1) * .17, .066, .19, ['#6d4a42', '#2d5d7f', '#a08a4c'][(i + j) % 3], place)
        else:
            jerrycan(x - d / 2 - .04, .235, z - .1, '#4b5a3a', place, 90)
            jerrycan(x - d / 2 - .04, .235, z + .12, '#3d4d55', place, 90)
    y = .944
    vise(x - d + .16, y, z0 + .55, place)
    # A tin of brushes, jars of screws, a rag, an open box of sockets, a mug.
    for i in range(6):
        jar(x - .13 - .02 * (i % 2), y, z0 + 1.02 + i * .105, place, ['#8d8f90', '#a8843c', '#7a5a35'][i % 3])
    can(x - .20, y, z0 + 1.80, .05, .12, '#d8d2c2', place, False)
    for i in range(4):
        a = [x - .20 + rng.normal(0, .012), y + .02, z0 + 1.80 + rng.normal(0, .012)]
        b = np.array(a) + [rng.normal(0, .05), .19, rng.normal(0, .05)]
        add(place, bar(a, b, .006, 7).paint('timber', (1.2, 1.1, .9), .4), painted(box(.03, .05, .012, .002), '#3a3632').aim(b, b + (b - np.array(a)) * .2))
    socket_box(x - .36, y, z0 + 2.15, place)
    mug(x - .52, y, z0 + 2.52, '#e9e4d6', place)
    mug(x - .44, y, z0 + 2.68, '#b8322a', place)
    radio(x - .22, y, z1 - .55, place)
    grinder(x - d + .30, y, z1 - .22, place)
    oil_can(x - .42, y, z0 + 1.52, place)
    for i in range(3):
        add(place, metal(spanner(.024 - .004 * i)).turn(rx=-90, ry=rng.uniform(40, 130)).move(x - .50 + .05 * i, y + .002, z0 + 1.10 + .10 * i))
    add(place, *[m.turn(rx=-90, ry=35).move(x - .36, y + .018, z0 + 1.42) for m in hammer(1.1)])


def jar(x, y, z, place, tint):
    add(place, lathe([(0, .002), (.030, .002), (.034, .006), (.034, .058)], 14, 40).paint('cast', colour(tint), .5).move(x, y, z))
    add(place, lathe([(0, 0), (.036, 0), (.039, .004), (.039, .082), (.033, .092), (.033, .098)], 14, 40).paint('card', (.30, .36, .36), .08).move(x, y, z))
    add(place, metal(lathe([(.035, .094), (.0355, .110), (.033, .113), (0, .113)], 14, 40), (1.0, .85, .5), .3).move(x, y, z))


def can(x, y, z, r, h, tint, place, lid=True, label=None):
    prof = [(0, 0), (r * .97, 0), (r, .004), (r * .985, .008), (r * .985, h - .008), (r, h - .004), (r * .97, h)]
    prof += [(r * .92, h - .004), (0, h - .004)] if lid else [(r * .93, h - .002), (r * .93, .01), (0, .01)]
    add(place, painted(lathe(prof, 18, 40), tint, .33).move(x, y, z))
    if label is not None and h > .12:
        a, b = h * .20, h * .80
        m = lathe([(r * .985 + .0012, a), (r * .985 + .0012, b)], 9, 60, turn=170)
        m.uv = np.stack([1 - (np.degrees(np.arctan2(m.p[:, 2], m.p[:, 0])) % 360) / 170, (m.p[:, 1] - a) / (b - a)], 1)
        m.rough[:] = .5
        pictures.append(('can%d' % rng.integers(1, 6), m.turn(ry=label + 85 + rng.normal(0, 22)).move(x, y, z), place))
    if lid and h > .15:
        add(place, metal(tube(curve([[-r, h - .02, 0], [-r * .7, h + .045, .01], [0, h + .07, .015], [r * .7, h + .045, .01], [r, h - .02, 0]], 5), .0022, 5), (.8, .8, .8)).turn(ry=rng.uniform(0, 180)).move(x, y, z))


def jerrycan(x, y, z, tint, place, ry=0.):
    o = [(-.17, 0), (.17, 0), (.17, .36), (.10, .42), (-.13, .42), (-.17, .38)]
    body = [painted(plate(o, .15, .012), tint).move(z=-.075)]
    for a, b in (((-.12, .06), (.12, .33)), ((-.12, .33), (.12, .06))):
        for s in (-1, 1):
            body.append(painted(tube(np.linspace([*a, s * .074], [*b, s * .074], 2), .011, 7), tint))
    for s in (-1, 0, 1):
        body.append(painted(tube(curve([[-.09, .42, s * .045], [-.08, .46, s * .045], [.05, .46, s * .045], [.06, .42, s * .045]], 4), .008, 6), tint))
    body.append(painted(rod(.026, .05, 14).turn(rz=-35).move(.125, .39, 0), '#22262a'))
    for m in body:
        add(place, m.turn(ry=ry).move(x, y, z))


def crate(x, y, z, w, h, d, place, ry=0., tint=1.):
    out = []
    for i in range(3):
        yy = .035 + (i + .5) * (h - .03) / 3
        for s in (-1, 1):
            out.append(wood(w, h / 3 - .02, .014, tint, r=.002, step=.2, old=i % 2 == 0).move(0, yy, s * (d / 2 - .007)))
            out.append(wood(.014, h / 3 - .02, d - .03, tint, r=.002, step=.2).move(s * (w / 2 - .02), yy, 0))
    for sx in (-1, 1):
        for sz in (-1, 1):
            out.append(wood(.03, h, .03, tint, r=.002, step=.2).move(sx * (w / 2 - .045), h / 2, sz * (d / 2 - .03)))
    out.append(wood(w - .03, .012, d - .03, tint, r=.002).move(0, .03, 0))
    for m in out:
        add(place, m.turn(ry=ry).move(x, y, z))


def vise(x, y, z, place):
    t = '#2a4a66'
    out = [painted(rod(.085, .03, 22), t), painted(rod(.06, .05, 20, .006).move(y=.03), t), painted(box(.20, .06, .085, .010).move(.02, .11, 0), t),
           painted(box(.055, .085, .15, .008).move(-.045, .165, 0), t), painted(box(.055, .085, .15, .008).move(-.125, .165, 0), t),
           painted(box(.14, .045, .06, .006).move(-.17, .10, 0), t),
           metal(box(.010, .022, .155, .001).move(-.0755, .195, 0), (.8, .8, .8)), metal(box(.010, .022, .155, .001).move(-.0945, .195, 0), (.8, .8, .8)),
           metal(rod(.013, .15, 12).turn(rz=90).move(-.17, .118, 0), (.9, .9, .9), .25), metal(rod(.017, .03, 12).turn(rz=90).move(-.31, .118, 0), (.8, .8, .8)),
           metal(bar([-.325, .02, .012], [-.325, .215, -.012], .0065, 8), (1, 1, 1), .22), metal(ball(.011, 8, 6).move(-.325, .02, .012)), metal(ball(.011, 8, 6).move(-.325, .215, -.012))]
    for m in out:
        add(place, m.move(x, y, z))


def mug(x, y, z, tint, place):
    m = lathe([(0, 0), (.036, 0), (.040, .004), (.041, .088), (.039, .091), (.037, .088), (.036, .062), (0, .062)], 20, 40).paint('card', tint, .15)
    h = tube(curve([[.040, .075, 0], [.062, .072, 0], [.068, .045, 0], [.058, .022, 0], [.040, .020, 0]], 5), .0055, 7).paint('card', tint, .15)
    a = rng.uniform(0, 360)
    add(place, m.move(x, y, z), h.turn(ry=a).move(x, y, z))


def oil_can(x, y, z, place):
    add(place, painted(lathe([(0, 0), (.058, 0), (.060, .005), (.058, .055), (.030, .085), (.012, .095), (.010, .11), (0, .11)], 22, 40), '#4b5f57', .25).move(x, y, z))
    add(place, metal(tube(curve([[0, .10, 0], [0, .15, 0], [.03, .20, 0], [.10, .235, 0]], 5), np.linspace(.0065, .0028, 16), 8), (1., .8, .4), .25).move(x, y, z))


def socket_box(x, y, z, place):
    add(place, painted(box(.17, .035, .36, .004), '#23272a').move(x, y + .018, z), painted(box(.012, .19, .36, .004), '#23272a').turn(rz=-14).move(x + .10, y + .12, z))
    for i in range(12):
        r = .0075 + i * .0011
        add(place, metal(lathe([(0, .004), (r * .6, .004), (r * .62, .026), (r, .027), (r, .0), (0, 0)][::-1], 12, 40), (1.1, 1.1, 1.1), .2).move(x - .035 + (i % 2) * .062, y + .034, z - .15 + (i // 2) * .055))


def radio(x, y, z, place):
    add(place, wood(.12, .20, .34, (1.0, .66, .45), r=.012, step=.1, rough=.25).move(x, y + .105, z))
    picture('radio', .31, .17, place, 2, 2, ry=-90, x=x - .0615, y=y + .105, z=z)
    for s in (-1, 1):
        add(place, metal(rod(.013, .016, 16).turn(rz=90), (1.2, .95, .55), .25).move(x - .061, y + .045, z + s * .12))
    add(place, metal(bar([x + .03, y + .20, z - .15], [x + .05, y + .62, z - .34], .0022, 6), (1.2, 1.2, 1.2), .15))


def grinder(x, y, z, place):
    t = '#3e6b52'
    out = [painted(box(.10, .05, .12, .008).move(0, .025, 0), t), painted(rod(.062, .20, 22, .012).turn(rx=90).move(0, .115, .10 - .2), t)]
    out[-1].move(0, 0, 0)
    for s in (-1, 1):
        out += [lathe([(0, -.011), (.074, -.011), (.076, -.008), (.076, .008), (.074, .011), (0, .011)], 28, 40).turn(rx=90).paint('cast', (.75, .72, .70), .9).move(0, .115, s * .165),
                painted(lathe([(.082, -.018), (.086, -.016), (.086, .016), (.082, .018)], 20, 40, turn=235).turn(rx=90, rz=-20).move(0, .115, s * .165), t),
                metal(rod(.011, .05, 10).turn(rx=90).move(0, .115, s * .165 - .02)), metal(box(.05, .006, .05, .001).move(-.095, .10, s * .165))]
    for m in out:
        add(place, m.move(x, y, z))


# ---- big things ----------------------------------------------------------------

def tyre(R=.32, w=.215, rim=.205, n=40, grooves=3, lugs=0):
    """Stands on y = 0 .. w when lying. Axis is y."""
    h = w / 2
    side = [(rim, -h * .72), (rim + .012, -h * .86), (rim + (R - rim) * .35, -h * 1.0), (rim + (R - rim) * .62, -h * 1.0), (R - .025, -h * .90), (R - .006, -h * .78)]
    tread = []
    g = np.linspace(-h * .62, h * .62, grooves + 2)[1:-1]
    for y in g:
        k = w * .025
        tread += [(R, y - k), (R - .009, y - k * .8), (R - .009, y + k * .8), (R, y + k)]
    prof = side + [(R, -h * .72)] + tread + [(R, h * .72)] + [(r, -y) for r, y in side[::-1]] + [(rim - .004, h * .5), (rim - .004, -h * .5), (rim, -h * .72)]
    out = [lathe(prof, n, 42).paint('rubber', (1, 1, 1), .62)]
    if lugs:
        for i in range(lugs):
            for s in (-1, 1):
                b = box(.020, w * .52, R * .10, .004).turn(rx=s * 38).move(R + .006, s * h * .42, 0).turn(ry=360 * (i + (s > 0) * .5) / lugs)
                out.append(b.paint('rubber', (1, 1, 1), .7))
    return out


def rim(kind, R=.205, w=.20, n=36, tint=None):
    h = w / 2
    barrel = lathe([(R + .004, -h), (R - .004, -h - .002), (R - .012, -h * .92), (R - .020, -h * .5), (R - .032, h * .2), (R - .018, h * .82), (R - .010, h * .92), (R + .001, h + .003), (R + .006, h)], n, 60)
    out = [metal(barrel, tint or (1., 1., 1.02), .24)]
    y = h * .55
    if kind == 'steel':
        disc = lathe([(0, y), (.055, y + .004), (.075, y + .018), (.13, y - .012), (R - .03, y - .03), (R - .022, y - .03)][::-1], n, 60)
        out.append(painted(disc, tint or '#c9cccb', .35))
        for i in range(12):
            out.append(painted(rod(.013, .003, 12), '#101214', .6).move(.152, y - .0165, 0).turn(ry=i * 30))
    else:
        arms = {'five': 5, 'six': 6, 'mesh': 10}[kind]
        for i in range(arms):
            width = .052 if arms < 8 else .020
            arm = plate([(.03, -width * .6), (R - .02, -width * .42), (R - .02, width * .42), (.03, width * .6)], .022, .004).turn(rx=-90).move(0, y - .012, 0)
            arm.p[:, 1] += .03 * np.cos(np.clip(arm.p[:, 0] / R, 0, 1) * math.pi / 2)
            out.append(metal(arm, tint or (1.05, 1.05, 1.07), .2).turn(ry=360 * i / arms))
        out.append(metal(rod(.052, .05, 24, .006), tint or (1., 1., 1.), .2).move(0, y - .01, 0))
    for i in range(5):
        out.append(metal(bolt(.009, .012).turn(rx=-90), (.8, .8, .8), .25).move(.034, y + .036 if kind != 'steel' else y + .004, 0).turn(ry=i * 72))
    return out


def tyre_rack(x, z0, z1, place, face, show):
    """Steel shelves with wheels, looking face * x. The ones to show turn their rims to the room, the others stand in a row."""
    L, m, d = z1 - z0, (z0 + z1) / 2, .52
    s = face
    for z in np.linspace(z0, z1, 3):
        for dx in (0, d):
            add(place, painted(box(.045, 2.72, .045, .004, .4), '#2f4a5c').move(x + s * dx, 1.36, z))
        for y in (.3, 1.2, 2.1):
            add(place, painted(tube([[x, y, z], [x + s * d, y + .4, z]], .009, 6), '#2f4a5c'))
    for y in (.16, .98, 1.80, 2.62):
        for dx in (.07, d - .07):
            add(place, painted(tube([[x + s * dx, y, z0], [x + s * dx, y, m], [x + s * dx, y, z1]], .019, 8), '#2f4a5c'))
    kinds = ['steel', 'five', 'mesh', 'six', 'steel', 'five']
    slot = 0
    for row, y in enumerate((.16, .98, 1.80)):
        if show:
            n = int(L // .70)
            for i in range(n):
                z = z0 + (i + .5) * L / n
                R = .325 if row else .345
                some = tyre(R, .215, .205, 36) + rim(kinds[slot % 6], tint=[None, (.33, .33, .35), None, (1.15, .80, .40), None, (.9, .9, .92), (.33, .33, .35)][slot % 7])
                slot += 1
                tilt = rng.uniform(0, 360)
                for t in some:
                    add(place, t.turn(ry=tilt).turn(rx=0, rz=-90 if s > 0 else 90).turn(rz=s * 5).move(x + s * d * .52, y + .019 + R, z))
            continue
        n = int(L // .27)
        for i in range(n):
            if rng.random() < .10:
                continue
            z = z0 + (i + .5) * L / n
            R = rng.uniform(.295, .325)
            some = tyre(R, .205, .205, 20, 1)
            lift = math.sqrt((R + .018) ** 2 - ((d - .14) / 2) ** 2)
            tilt = rng.uniform(0, 360)
            for t in some:
                add(place, t.turn(ry=tilt).turn(rx=90 + rng.normal(0, 1.4)).turn(rz=0).turn(ry=0).move(x + s * d / 2, y + lift, z))
    for i in range(3):
        for t in tyre(.40, .24, .21, 30, 1, 18):
            add(place, t.turn(ry=20 * i).move(x + s * .31 + rng.normal(0, .01), 2.66 + .13 + i * .0, z0 + .45 + i * .86))


def drum(x, z, tint, place, y=0., label=None, ry=0.):
    prof = [(0, .012), (.275, .012), (.285, 0), (.292, .006), (.292, .02), (.286, .03)]
    for c in (.30, .58):
        prof += [(.286, c - .025), (.296, c - .008), (.296, c + .008), (.286, c + .025)]
    prof += [(.286, .85), (.292, .86), (.292, .876), (.285, .88), (.275, .868), (0, .868)]
    add(place, painted(lathe(prof, 40, 36), tint, .38).move(x, y, z))
    a = math.radians(rng.uniform(0, 360))
    add(place, metal(rod(.028, .012, 12), (.7, .7, .7)).move(x + .19 * math.cos(a), y + .868, z + .19 * math.sin(a)))
    if label:
        m = lathe([(.2875, .33), (.2875, .555)], 14, 60, turn=86)
        m.uv = np.stack([1 - (np.degrees(np.arctan2(m.p[:, 2], m.p[:, 0])) % 360) / 86, (m.p[:, 1] - .33) / .225], 1)
        m.rough[:] = .5
        pictures.append((label, m.turn(ry=ry + 43).move(x, y, z), place))


def tool_chest(x, z, place, ry=0.):
    """The one on wheels. Everybody in the family knows which drawer sticks."""
    w, d = .72, .46
    t = '#2f4a55'
    out = [painted(box(w, .76, d, .008), t, .24).move(0, .53, 0), painted(box(w + .02, .03, d + .02, .006), '#1c1f22', .5).move(0, .925, 0),
           painted(box(w - .04, .30, d - .06, .008), t, .24).move(0, 1.09, -.01), painted(box(w - .03, .05, d - .05, .012), t, .24).move(0, 1.262, -.01)]
    y = .19
    for h in (.20, .14, .10, .10, .08, .08):
        out.append(painted(box(w - .05, h - .008, .014, .004), t, .22).move(0, y + h / 2, d / 2 + .004))
        out.append(metal(box(w - .09, .013, .016, .003), (1.1, 1.1, 1.1), .2).move(0, y + h - .022, d / 2 + .016))
        y += h
    y = .955
    for h in (.09, .09, .07):
        out.append(painted(box(w - .08, h - .007, .012, .003), t, .22).move(0, y + h / 2, d / 2 - .038))
        out.append(metal(box(w - .12, .011, .014, .003), (1.1, 1.1, 1.1), .2).move(0, y + h - .018, d / 2 - .028))
        y += h
    for sx in (-1, 1):
        for sz in (-1, 1):
            out.append(lathe([(0, -.017), (.050, -.017), (.056, -.010), (.056, .010), (.050, .017), (0, .017)], 20, 40).turn(rz=90).paint('rubber', (1.2, 1.2, 1.2), .5).move(sx * (w / 2 - .08), .057, sz * (d / 2 - .07)))
            out.append(metal(box(.05, .06, .05, .004), (.7, .7, .7)).move(sx * (w / 2 - .08), .125, sz * (d / 2 - .07)))
    out.append(metal(tube(curve([[w / 2, .80, -.15], [w / 2 + .06, .80, -.15], [w / 2 + .06, .80, .15], [w / 2, .80, .15]], 5), .010, 8), (1, 1, 1), .2))
    for m in out:
        add(place, m.turn(ry=ry).move(x, 0, z))


def engine(x, z, place, ry=0.):
    """A six in line on its stand, half way back together."""
    g, blue, al = (.62, .60, .57), '#3d6f86', (.95, .95, .95)
    L = .74
    block = plate([(-.17, .03), (.17, .03), (.19, .15), (.15, .20), (.15, .36), (-.15, .36), (-.15, .20), (-.19, .15)], L, .012).move(z=-L / 2)
    out = [painted(block, blue, .5), painted(plate([(-.13, -.10), (.13, -.10), (.165, .03), (-.165, .03)], L * .92, .010).move(z=-L * .46), '#24282b', .4)]
    out.append(box(.25, .11, L * .97, .010).paint('cast', g, .5).move(0, .42, 0))
    out.append(painted(box(.17, .075, L * .92, .028), '#8f9698', .25).move(0, .51, 0))
    for zz in np.linspace(-.27, .27, 6):
        out.append(metal(tube(curve([[-.14, .43, zz], [-.21, .44, zz * .92], [-.25, .39, zz * .72], [-.25, .30, zz * .52], [-.245, .20, zz * .35]], 5), .021, 10), (.55, .42, .34), .55))
        out.append(tube(curve([[.125, .43, zz], [.20, .45, zz * .95], [.26, .47, zz * .9]], 4), .021, 10).paint('cast', al, .4))
        out.append(metal(rod(.009, .05, 10), (.9, .9, .9), .2).move(.105, .47, zz + .045))
        out.append(tube(curve([[.105, .52, zz + .045], [.12, .59, zz + .03], [.15, .57, zz * .5], [.20, .33, .16 + zz * .06]], 6), .0045, 6).paint('rubber', (1.4, .5, .4), .4))
    out.append(tube([[.27, .47, -.32], [.27, .47, .32]], .034, 14).paint('cast', al, .4))
    for zz in (-.17, .17):
        out += [box(.07, .09, .09, .008).paint('cast', al, .42).move(.325, .49, zz), metal(rod(.045, .05, 20, .004), (1., .82, .45), .25).move(.335, .535, zz)]
    out.append(painted(rod(.055, .10, 18, .008), '#1b1e20', .35).move(.20, .24, .17))
    # The front: pulleys, belt, fan, water pump.
    zf = L / 2
    out.append(painted(rod(.095, .035, 28, .004).turn(rx=90), '#202326', .4).move(0, .08, zf + .012))
    out.append(painted(rod(.062, .03, 24, .004).turn(rx=90), '#202326', .4).move(0, .30, zf + .016))
    out.append(painted(rod(.045, .03, 22, .004).turn(rx=90), '#202326', .4).move(-.20, .30, zf + .016))
    out.append(rod(.065, .13, 22, .01).turn(rx=90).paint('cast', al, .42).move(-.20, .30, zf - .125))
    belt = np.array(arc(0, .08, .098, 190, 350, 8) + arc(0, .30, .065, 10, 75, 4) + arc(-.20, .30, .048, 100, 190, 5))
    out.append(tube(np.c_[belt, np.full(len(belt), zf + .03)], .008, 6, True).paint('rubber', (1, 1, 1), .5))
    for i in range(4):
        out.append(painted(box(.05, .13, .003, .001), '#c9a41c', .4).turn(ry=24).move(0, .115, 0).turn(rz=i * 90 + 20).move(0, .30, zf + .062))
    out.append(metal(rod(.024, .03, 14).turn(rx=90), (.9, .9, .9)).move(0, .30, zf + .05))
    # The stand.
    red = '#4b545a'
    c = .80
    out = [m.move(0, c, 0) for m in out]
    zb = -L / 2 - .16
    out += [painted(rod(.09, .07, 20, .006).turn(rx=90), red).move(0, c + .16, zb), painted(rod(.045, .22, 16).turn(rx=90), red).move(0, c + .16, zb - .10)]
    for a in (35, 145, 215, 325):
        out.append(painted(bar([.04 * math.cos(math.radians(a)), c + .16 + .04 * math.sin(math.radians(a)), zb + .05], [.13 * math.cos(math.radians(a)), c + .18 + .13 * math.sin(math.radians(a)), -L / 2 + .01], .014, 8), red))
    out.append(painted(box(.09, .92, .09, .006), red).move(0, .52, zb - .12))
    out.append(painted(beam_to([0, .14, -.02], [0, .62, zb - .09], .05, .05), red))
    out.append(painted(box(.08, .08, 1.06, .006), red).move(0, .11, .0))
    out.append(painted(box(.72, .08, .08, .006), red).move(0, .11, zb - .12))
    out.append(painted(box(.40, .08, .08, .006), red).move(0, .11, .50))
    out.append(metal(bar([.02, c + .16, zb - .24], [.26, c + .22, zb - .26], .010, 8), (.9, .9, .9)))
    for a, b in ((-.33, zb - .12), (.33, zb - .12), (-.17, .5), (.17, .5)):
        out.append(lathe([(0, -.016), (.034, -.016), (.040, -.009), (.040, .009), (.034, .016), (0, .016)], 16, 40).turn(rz=90).paint('rubber', (1.2, 1.2, 1.2), .5).move(a, .041, b))
    for m in out:
        add(place, m.turn(ry=ry).move(x, 0, z))
    add(place, lathe([(0, .004), (.21, .004), (.235, .05), (.24, .052), (.225, .006), (.215, 0), (0, 0)][::-1], 26, 40).paint('steel', (.5, .5, .5), .25, 1.).move(x + .05, 0, z + .05))


def lathe_machine(x, z, place, face):
    """The old lathe from a shipyard. face is the way it looks along x."""
    t = '#4e6b5a'
    out = [painted(box(.42, .66, .50, .014, .25), t).move(0, .33, -.72), painted(box(.36, .66, .34, .014, .25), t).move(0, .33, .70),
           painted(box(.40, .13, 1.95, .010, .3), t).move(0, .74, 0)]
    for s in (-1, 1):
        out.append(metal(box(.055, .05, 1.90, .006, .3), (.95, .95, .95), .2).move(s * .11, .825, .03))
    out += [painted(box(.34, .36, .46, .020), t).move(0, 1.02, -.72), painted(box(.30, .05, .40, .02), t).move(0, 1.215, -.72)]
    out.append(metal(rod(.115, .075, 30, .005).turn(rx=90), (.85, .85, .85), .28).move(0, 1.02, -.485))
    for i in range(3):
        out.append(metal(box(.035, .055, .05, .003), (.75, .75, .75), .3).move(0, .065, 0).turn(rz=120 * i).move(0, 1.02, -.39))
    out.append(metal(rod(.022, .62, 16).turn(rx=90), (1.1, 1.1, 1.1), .16).move(0, 1.02, -.36))
    out += [painted(box(.18, .20, .24, .02), t).move(0, .95, .62), metal(rod(.045, .24, 18, .005).turn(rx=90), (.95, .95, .95), .2).move(0, 1.02, .36), metal(rod(.022, .12, 14, 0, .001).turn(rx=-90), (1.1, 1.1, 1.1), .15).move(0, 1.02, .38)]
    out += [painted(box(.42, .07, .26, .010), t).move(0, .885, .02), painted(box(.05, .22, .26, .010), t).move(.215, .76, .02), metal(box(.12, .06, .15, .005), (.85, .85, .85)).move(.05, .95, .02), metal(box(.055, .055, .055, .004), (.6, .6, .6)).move(.03, 1.005, .0)]

    def wheel(R, at, axis):
        parts_ = [ring(R, .009, 26, 8, 2), rod(.02, .03, 12).turn(rx=90).move(z=-.0)]
        parts_ += [bar([0, 0, 0], [R * math.cos(a), R * math.sin(a), 0], .005, 6) for a in np.radians([0, 120, 240])]
        parts_.append(rod(.009, .06, 10).turn(rx=90).move(R * .92, 0, 0))
        m = metal(join(parts_), (1.1, 1.1, 1.1), .18)
        return m.turn(ry=axis).move(*at)
    out += [wheel(.085, (.27, .77, -.04), 90), wheel(.055, (.27, .93, .02), 90), wheel(.075, (0, 1.02, .78), 0)]
    out.append(metal(tube([[.20, .69, -.9], [.20, .69, .85]], .012, 8), (.9, .9, .9), .25))
    for i, (y, zz) in enumerate(((1.12, -.86), (1.12, -.74), (1.0, -.86))):
        out.append(metal(bar([.17, y, zz], [.24, y + .06, zz + .01], .006, 7), (.9, .9, .9)))
        out.append(ball(.013, 10, 8).paint('card', '#7d1712' if i else '#151719', .2).move(.24, y + .06, zz + .01))
    for m in out:
        add(place, m.turn(ry=0 if face > 0 else 180).move(x, 0, z))
    # Swarf under it.
    for _ in range(26):
        a = rng.uniform(0, 6.28)
        r = rng.uniform(.006, .014)
        c = np.array([x + face * rng.uniform(-.2, .42), .012, z + rng.uniform(-.55, .4)])
        t_ = np.linspace(0, rng.uniform(9, 20), 26)
        add(place, metal(tube(np.stack([c[0] + r * np.cos(t_), c[1] + r * np.sin(t_) * .8 + .004, c[2] + t_ * .0035], 1), .0014, 4), (1.2, 1.15, 1.05), .2).turn())


def drill_press(x, z, place, face):
    t = '#5a6f7d'
    out = [painted(box(.44, .05, .32, .012), t).move(.06, .025, 0), metal(rod(.045, 1.68, 20, .004), (.95, .95, .95), .22).move(-.06, .05, 0),
           painted(box(.30, .03, .30, .008), t).move(.13, .92, 0), painted(rod(.062, .10, 18), t).move(-.06, .88, 0),
           painted(box(.42, .20, .19, .03), t).move(.06, 1.58, 0), painted(plate(arc(-.10, 0, .11, 90, 270, 10) + arc(.16, 0, .085, -90, 90, 10), .09, .012).turn(rx=-90), '#c49a1e').move(.02, 1.69, 0),
           metal(rod(.028, .15, 16), (.95, .95, .95), .2).move(.16, 1.335, 0), metal(rod(.022, .07, 16, .004, .028), (.8, .8, .8), .3).move(.16, 1.265, 0), metal(rod(.005, .11, 8), (1, 1, 1), .2).move(.16, 1.16, 0),
           painted(rod(.075, .22, 20, .01), '#2c3135').move(-.17, 1.50, 0)]
    for i in range(3):
        a = math.radians(i * 120 + 25)
        out += [metal(bar([.10, 1.54, .10], [.10 + .17 * math.cos(a), 1.54 + .17 * math.sin(a), .12], .006, 7), (1, 1, 1), .2), ball(.014, 10, 8).paint('card', '#141618', .2).move(.10 + .17 * math.cos(a), 1.54 + .17 * math.sin(a), .12)]
    for m in out:
        add(place, m.turn(ry=0 if face > 0 else 180).move(x, 0, z))


def compressor(x, z, place, ry=0.):
    t = '#2b5b86'
    a = np.linspace(0, math.pi / 2, 7)
    prof = [(.17 * math.sin(v), -.42 - .07 * math.cos(v)) for v in a] + [(.17 * math.sin(v), .42 + .07 * math.cos(v)) for v in a[::-1]]
    out = [painted(lathe(prof, 28, 60).turn(rx=90), t, .3).move(0, .30, 0)]
    for s in (-1, 1):
        out += [t_.scale(.40).turn(rz=90).move(s * .19, .13, -.30) for t_ in tyre(.32, .2, .205, 24, 1) + rim('steel', n=22)]
        out.append(painted(box(.03, .15, .05, .004), t).move(s * .10, .08, .34))
    out += [painted(box(.22, .02, .56, .004), t).move(0, .475, 0), painted(rod(.075, .20, 20, .01).turn(rx=90), '#2a2e31').move(0, .56, -.05), box(.12, .17, .14, .01).paint('cast', (.55, .55, .55), .5).move(0, .56, .19)]
    for i in range(6):
        out.append(box(.15, .006, .16, .002).paint('cast', (.8, .8, .8), .4).move(0, .66 + i * .016, .19))
    guard = plate(arc(0, .10, .10, 180, 360, 12) + arc(0, .19, .13, 0, 180, 12), .05, .006).turn(ry=90)
    out += [painted(guard, '#c23a22', .35).move(.10, .47, .06), metal(tube(curve([[0, .78, .19], [0, .82, .10], [-.09, .74, -.10], [-.10, .48, -.22]], 6), .008, 7), (1.2, .7, .4), .25),
            metal(tube(curve([[-.12, .52, -.46], [-.12, .80, -.62], [0, .84, -.66], [.12, .80, -.62], [.12, .52, -.46]], 5), .012, 8), (.9, .9, .9), .25),
            metal(rod(.03, .012, 18).turn(rx=90), (1.2, 1., .5), .25).move(.02, .56, .39)]
    for m in out:
        add(place, m.turn(ry=ry).move(x, 0, z))


def trolley_jack(x, z, place, ry=0.):
    t = '#8d7a48'
    out = []
    for s in (-1, 1):
        out.append(painted(plate([(-.32, .05), (.30, .05), (.33, .09), (.30, .15), (.05, .155), (-.30, .12)], .012, .002).move(z=s * .10 - .006), t, .3))
        out.append(metal(rod(.042, .025, 18).turn(rx=90), (.6, .6, .6)).move(-.30, .042, s * .125))
        out.append(metal(rod(.028, .025, 16).turn(rx=90), (.6, .6, .6)).move(.29, .028, s * .11))
    out += [painted(plate([(-.05, .10), (.02, .09), (-.27, .19), (-.29, .165)], .09, .004).move(z=-.045), t, .3), metal(rod(.045, .025, 20), (.55, .55, .55)).move(-.27, .185, 0),
            metal(rod(.03, .26, 16).turn(rz=-90).move(.02, .10, 0), (.8, .8, .8), .25), painted(rod(.035, .10, 14), t).move(.29, .10, 0),
            painted(bar([.29, .17, 0], [.86, .66, 0], .015, 10), t, .3), bar([.80, .61, 0], [.97, .755, 0], .020, 12).paint('rubber', (1.2, 1.2, 1.2), .6)]
    for m in out:
        add(place, m.turn(ry=ry).move(x, 0, z))


def axle_stand(x, z, place, ry=0., tint='#c8931c'):
    out = [painted(bar([.0, .28, 0], [a * .14, .01, b * .14], .012, 7), tint) for a in (-1, 1) for b in (-1, 1)]
    out += [painted(tube([[-.14, .012, -.14], [.14, .012, -.14], [.14, .012, .14], [-.14, .012, .14]], .010, 6, True), tint), painted(rod(.026, .10, 14), tint).move(0, .24, 0), metal(rod(.018, .12, 12), (.8, .8, .8)).move(0, .33, 0),
            metal(plate([(-.05, 0), (.05, 0), (.055, .035), (.03, .015), (-.03, .015), (-.055, .035)], .03, .002).move(0, .45, -.015), (.7, .7, .7))]
    for m in out:
        add(place, m.turn(ry=ry).move(x, 0, z))


def bale(x, y, z, place, ry=0., rx=0.):
    """A small square bale with two strings. Straw sticks out."""
    m = box(.86, .36, .46, .03, .06)
    q = m.p
    bump = np.sin(q[:, 0] * 47 + q[:, 1] * 31) * np.sin(q[:, 2] * 53 + q[:, 0] * 11) * .008 + rng.normal(0, .004, len(q))
    m.p = q + m.n * bump[:, None]
    m.paint('straw', (1., 1., 1.), .8)
    out = [m]
    for t in (-.17, .17):
        out.append(tube(np.array([[t, -.183, -.235], [t, .183, -.235], [t, .183, .235], [t, -.183, .235]]), .0035, 5, True).paint('card', '#b7562c', .6))
    for _ in range(150):
        f = rng.integers(0, len(q))
        a = m.p[f]
        b = a + m.n[f] * rng.uniform(.01, .04) + rng.normal(0, .03, 3)
        out.append(Mesh([a, b, a + rng.normal(0, .0022, 3)], np.tile(m.n[f], (3, 1)), np.zeros((3, 2)), [[0, 1, 2], [0, 2, 1]]).paint('card', np.array([.62, .46, .19]) * rng.uniform(.6, 1.2), .8))
    for o in out:
        add(place, o.turn(rx=rx, ry=ry).move(x, y + .19, z))


def floats(x, y, z, place):
    """Glass and cork from the shore, in their nets."""
    spots = [(0, 0, 0, .15, '#2f7a5a'), (.17, -.20, .05, .11, '#3f8f78'), (-.15, -.25, .02, .12, '#24606a'), (.03, -.44, .03, .13, '#4c8a4a'), (.22, -.52, .0, .09, '#8a5a20')]
    for dx, dy, dz, r, tint in spots:
        c = np.array([x + dz * 1. - .04, y + dy, z + dx])
        add(place, ball(r * .98, 22, 14).paint('card', colour(tint) * .8, .05).move(*c))
        for k in range(6):
            a = math.radians(k * 30)
            t = np.linspace(0, 2 * math.pi, 26, endpoint=False)
            loop = np.stack([np.cos(t) * math.cos(a), np.sin(t), np.cos(t) * math.sin(a)], 1) * r * 1.015
            add(place, tube(loop + c, .0032, 4, True).paint('canvas', (.55, .45, .30), .9))
        for lat in (-.5, 0, .5):
            add(place, ring(r * 1.018 * math.cos(lat), .0032, 26, 4).paint('canvas', (.55, .45, .30), .9).move(*(c + [0, r * 1.018 * math.sin(lat), 0])))
        add(place, tube(curve([c + [0, r, 0], c + [.0, r + .10, 0], [x - .03, y + .34, z]], 4), .005, 5).paint('canvas', (.55, .45, .30), .9))


def buoy(x, y, z, place, tint):
    add(place, painted(lathe([(0, -.20), (.05, -.195), (.13, -.13), (.165, -.02), (.15, .09), (.09, .17), (.045, .20), (.04, .25), (0, .25)], 24, 60), tint, .35).move(x, y, z))
    add(place, ring(.030, .010, 14, 6, 2).paint('card', tint, .35).move(x, y + .275, z))
    add(place, tube(curve([[x, y + .30, z], [x + .01, y + .42, z], [x, y + .55, z + .02]], 5), .006, 5).paint('canvas', (.8, .7, .5), .9))


def rope_coil(x, y, z, place, r=.17, tint=(.9, .75, .5), face=-1):
    out = []
    for i in range(9):
        a = np.linspace(0, 2 * math.pi, 34, endpoint=False)
        k = r + rng.normal(0, .010)
        out.append(tube(np.stack([np.full(34, i * .009 - .03) + .008 * np.sin(a * 3 + i), k * 1.25 * np.sin(a) - r, k * np.cos(a)], 1) + rng.normal(0, .001, (34, 3)), .0085, 6, True))
    add(place, join(out).paint('canvas', tint, .9).scale(-face, 1, 1).move(x, y, z))
    add(place, painted(bar([x + face * -.06, y - .01, z], [x + face * .09, y + .02, z], .010, 8), '#2d3032'))


def boots(x, z, place, k, tint, ry):
    """Wellies. A big pair and a small one, side by side."""
    for s in (-1, 1):
        leg = lathe([(.062, .10), (.058, .18), (.064, .28), (.068, .335), (.066, .338), (.060, .335), (.054, .20)], 18, 60)
        leg.p[:, 2] += (leg.p[:, 1] - .1) * -.05
        foot = lathe([(0, 0), (.9, 0), (1., .03), (1., .10), (.92, .32), (.72, .62), (.45, .9), (.2, 1.0), (0, 1.02)], 24, 60)
        w = np.where(foot.p[:, 2] > 0, .175, .072)
        foot.p *= np.stack([np.full(len(w), .053), np.full(len(w), .115), w], 1)
        foot.n /= np.stack([np.full(len(w), .053), np.full(len(w), .115), w], 1)
        foot.n /= np.linalg.norm(foot.n, axis=1, keepdims=True)
        sole = plate(arc(0, .10, .052, 0, 180, 8, .082) + arc(0, -.02, .046, 180, 360, 6, .058), .022, .004).turn(rx=90).scale(1.06, 1, 1.05)
        for m in (leg.paint('card', tint, .28), foot.paint('card', tint, .28), sole.paint('card', '#d9cfae', .6).move(y=.022)):
            add(place, m.move(s * .068, 0, 0).scale(k).turn(ry=ry + s * 4).move(x, 0, z))


def pedal_tractor(x, z, place, ry=0.):
    """The small red one, for whoever is four."""
    red = '#a8352a'
    out = [painted(box(.19, .20, .42, .03), red, .24).move(0, .36, .20), painted(box(.17, .15, .02, .006), '#1a1c1e', .5).move(0, .35, .412), painted(box(.10, .06, .60, .01), '#2a2d30').move(0, .23, .02)]
    for i in range(6):
        out.append(metal(box(.15, .006, .006, .001), (1, 1, 1), .2).move(0, .30 + i * .020, .425))
    for s in (-1, 1):
        out += [t.scale(.72, .52, .72).turn(rz=90).move(s * .235, .232, -.22) for t in tyre(.32, .2, .205, 26, 1, 12) + rim('steel', n=24, tint='#e8dfc4')]
        out += [t.scale(.40, .36, .40).turn(rz=90).move(s * .175, .130, .34) for t in tyre(.32, .2, .205, 24, 1) + rim('steel', n=22, tint='#e8dfc4')]
        guard = lathe([(.27, -.05), (.275, -.048), (.275, .048), (.27, .05)], 16, 40, turn=130).turn(rx=90, ry=90)
        m = lathe([(.262, -.055), (.268, -.052), (.268, .052), (.262, .055)], 18, 40, turn=135)
        m.turn(rz=90)
        out.append(painted(m.turn(rx=-160).move(s * .235, .232, -.22), red, .24))
        out.append(metal(ball(.026, 12, 8), (1.1, 1.1, 1.1), .1).move(s * .115, .40, .40))
    out.append(painted(plate([(-.10, 0), (.10, 0), (.12, .13), (.08, .17), (-.08, .17), (-.12, .13)], .015, .004).turn(rx=-12).move(0, .40, -.24), red, .3))
    out.append(painted(box(.21, .018, .17, .008), red, .3).move(0, .395, -.16))
    out.append(metal(bar([0, .40, .06], [0, .55, -.02], .008, 8), (.9, .9, .9)))
    out.append(ring(.085, .009, 24, 8).paint('rubber', (1.2, 1.2, 1.2), .4).turn(rx=-28).move(0, .553, -.022))
    out.append(metal(rod(.012, .16, 10), (.9, .9, .9), .2).move(.05, .45, .26))
    for m in out:
        add(place, m.turn(ry=ry).move(x, 0, z))


def jumper(x, y, z, place, ry=0.):
    """The wool jumper nobody hangs up properly. Knitted on this farm."""
    y0, wool = -.66, {}
    prof = [(.235, y0), (.250, y0 + .012), (.246, y0 + .06), (.232, y0 + .075), (.236, -.42), (.244, -.26), (.236, -.16), (.200, -.095), (.150, -.045), (.105, -.012), (.085, .004), (.080, .030), (.074, .034), (.070, .010)]
    bands = [(y0 + .07, '#4a4640'), (-.215, '#a9a294'), (-.19, '#3b3732'), (-.165, '#d8d2c2'), (-.145, '#6b5a48'), (-.12, '#d8d2c2'), (-.095, '#3b3732'), (-.07, '#a9a294'), (-.045, '#4a4640'), (.04, '#a9a294')]
    fine = [prof[0]]
    for a, b in zip(prof, prof[1:]):
        n = max(1, int(abs(b[1] - a[1]) / .024))
        fine += [(a[0] + (b[0] - a[0]) * (i + 1) / n, a[1] + (b[1] - a[1]) * (i + 1) / n) for i in range(n)]
    out = []
    for low, high, tint in [(lo, hi, t) for (lo, _), (hi, t) in zip([(y0 - .01, '')] + bands, bands)]:
        rows = [p for p in fine if low - .012 <= p[1] <= high + .012]
        if len(rows) > 1:
            out.append(lathe(rows, 34, 70).paint('canvas', colour(tint), .9))
    for s in (-1, 1):
        arm = tube(curve([[s * .16, -.10, 0], [s * .235, -.20, .01], [s * .262, -.40, .015], [s * .258, -.60, .0]], 9), np.linspace(.105, .052, 28), 12)
        out.append(arm.paint('canvas', colour('#a9a294'), .9))
        out.append(tube([[s * .258, -.585, .0], [s * .257, -.635, .0]], .056, 12).paint('canvas', colour('#4a4640'), .9))
    for m in out:
        a, h = np.arctan2(m.p[:, 2], m.p[:, 0]), np.clip(-m.p[:, 1] / .6, 0, 1)
        m.p[:, 0] *= 1 + .10 * h * np.sin(a * 5 + m.p[:, 1] * 9)
        m.p[:, 2] = m.p[:, 2] * .42 + .020 * h * np.sin(m.p[:, 0] * 46 + m.p[:, 1] * 7)
        m.p[:, 0] += .03 * h * h
        add(place, soften(m).turn(ry=ry).move(x, y, z))


def shovel(place, at, top, tint='#3f5a68'):
    """For the snow. It is used."""
    at, top = np.array(at, float), np.array(top, float)
    shaft = top - at
    k = shaft / np.linalg.norm(shaft)
    add(place, bar(at + k * .34, top, .016, 9).paint('timber', (1.15, 1.0, .82), .45))
    side = np.cross(k, [0, 0, 1.])
    side /= np.linalg.norm(side)
    add(place, bar(top - side * .06, top + side * .06, .014, 8).paint('timber', (1.1, .95, .8), .45))
    face = np.cross(side, k)
    blade = sheet(.40, .44, 8, 6, lambda x, y: .05 * (x / .2) ** 2 + .03 * (y / .22) ** 2)
    for back in (False, True):
        m = blade.copy()
        if back:
            m.tri, m.n = m.tri[:, ::-1], -m.n
        for f in ('p', 'n'):
            v = getattr(m, f)
            setattr(m, f, v[:, :1] * side + v[:, 1:2] * k + v[:, 2:3] * face)
        m.p += at + k * .22 - face * (.002 if back else 0)
        add(place, painted(m, tint, .5))


def thermos(x, y, z, place, tint='#4a5f56'):
    add(place, painted(lathe([(0, 0), (.044, 0), (.047, .005), (.047, .205), (.040, .222), (0, .222)], 22, 40), tint, .3).move(x, y, z),
        metal(lathe([(.041, .218), (.043, .224), (.041, .285), (.036, .292), (0, .292)], 22, 40), (.95, .95, .95), .22).move(x, y, z),
        metal(lathe([(.0475, .03), (.0485, .032), (.0485, .040), (.0475, .042)], 22, 40), (.95, .95, .95), .22).move(x, y, z))


def grease_gun(x, y, z, place):
    out = [metal(rod(.027, .25, 18, .004), (.75, .77, .8), .35), painted(rod(.031, .035, 18, .004).move(y=.25), '#2f3438'), metal(rod(.007, .10, 8).move(0, -.10, 0), (.9, .9, .9)),
           metal(tube(curve([[.025, .275, 0], [.07, .30, 0], [.075, .20, 0], [.066, .06, 0]], 6), .007, 7), (.7, .7, .7)), tube(curve([[-.02, .275, 0], [-.09, .30, .01], [-.11, .18, .02], [-.09, .02, .02]], 7), .007, 7).paint('rubber', (1.3, 1.3, 1.3), .5)]
    for m in out:
        add(place, m.turn(ry=-90).move(x, y, z))


def ladder(place, a, b, w=.42, rungs=11):
    a, b = np.array(a, float), np.array(b, float)
    f = (b - a) / np.linalg.norm(b - a)
    side = np.array([0, 0, 1.])
    for s in (-1, 1):
        add(place, beam_to(a + side * s * w / 2, b + side * s * w / 2, .028, .075, tint=(1.05, .95, .85)))
    for i in range(rungs):
        c = a + (b - a) * (i + .7) / (rungs + .4)
        add(place, bar(c - side * w / 2, c + side * w / 2, .016, 8).paint('timber', (1.1, 1., .9), .5))


def shelf_of_cans(x, z0, z1, place, face):
    d = .34
    for y in (.38, 1.02, 1.62, 2.18):
        add(place, wood(d, .032, z1 - z0, .86, step=.16).move(x + face * d / 2, y, (z0 + z1) / 2))
        z = z0 + .12
        while z < z1 - .14:
            r = rng.uniform(.045, .088)
            z += r
            tint = ['#7c4038', '#2f5f84', '#a8924e', '#cdc8ba', '#3b6b4c', '#7b7f80', '#1f2427', '#6b7f86'][rng.integers(0, 8)]
            if rng.random() < .16:
                b = rng.uniform(.13, .2)
                add(place, box(.2, b, .17, .003).paint('card', (.62, .45, .27), .8).move(x + face * .17, y + .017 + b / 2, z))
                add(place, box(.202, .003, .045, .001).paint('card', (.80, .66, .42), .3).move(x + face * .17, y + .017 + b, z), box(.003, .05, .045, .001).paint('card', (.80, .66, .42), .3).move(x + face * .271, y + .017 + b - .024, z))
                picture('box%d' % rng.integers(1, 3), .115, .07, place, 1, 1, ry=90 * face, x=x + face * .2715, y=y + .017 + b * .40, z=z + rng.normal(0, .012))
                z += .10
            elif rng.random() < .92:
                can(x + face * rng.uniform(.11, .22), y + .016, z, r, rng.uniform(1.6, 2.7) * r, tint, place, label=0 if face > 0 else 180)
            z += r + rng.uniform(.01, .05)
    for z in (z0, z1):
        for dx in (.03, d - .03):
            add(place, wood(.045, 2.26, .045, .84, step=.25).move(x + face * dx, 1.13, z))


def tractor_shape():
    """What stands under the cloth: only its outline matters, and the wheels that show."""
    red = '#8a3a30'
    out = [painted(box(.62, .55, 1.45, .06), red, .3).move(0, 1.22, .82), painted(box(.52, .5, .8, .04), '#2e3234').move(0, .80, .5), painted(box(.44, .50, 1.1, .05), '#2e3234').move(0, .74, -.45),
           painted(box(.50, .10, .46, .04), '#23272a').move(0, 1.32, -.62), painted(box(.46, .40, .06, .03), '#23272a').move(0, 1.56, -.88)]
    out.append(ring(.21, .018, 24, 8).paint('rubber', (1, 1, 1), .5).turn(rx=-35).move(0, 1.70, -.10))
    out.append(metal(bar([0, 1.36, .10], [0, 1.68, -.08], .02), (.8, .8, .8)))
    out.append(painted(rod(.035, .75, 14), '#26292b').move(.17, 1.45, 1.05))
    for s in (-1, 1):
        for t in tyre(.72, .36, .36, 44, 1, 20):
            out.append(t.turn(rz=90).move(s * .78, .725, -.55))
        for t in rim('steel', .36, .30, 36, '#c9c4b4'):
            out.append(t.turn(rz=90 if s < 0 else -90).move(s * .78, .725, -.55))
        for t in tyre(.40, .20, .215, 40, 2):
            out.append(t.turn(rz=90).move(s * .66, .40, 1.32))
        for t in rim('steel', .215, .17, 30, '#c9c4b4'):
            out.append(t.turn(rz=90 if s < 0 else -90).move(s * .66, .40, 1.32))
        m = lathe([(.80, -.20), (.812, -.195), (.812, .195), (.80, .20)], 18, 40, turn=125)
        m.turn(rz=90)
        out.append(painted(m.turn(rx=-150).move(s * .76, .74, -.55), red, .3))
    return out


def build():
    walls()
    gable(-HZ, 1, 'door', True)
    gable(HZ, -1, 'back', False)
    roof()
    trusses()
    big_door()
    softboxes()
    festoon()
    R = HX - .13          # the face of the frame on the right
    # Right: the bench with its tools, the red chest, the engine.
    tool_wall(R - .02, -6.35, -2.95, 'right')
    bench(R - .02, -6.6, -2.8, 'right')
    bench_tube(R - .42, -4.65, 2.7, 2.62, 'right')
    tool_chest(R - .36, -2.20, 'right', -90)
    drill_press(R - .42, -7.15, 'right', -1)
    engine(4.55, -1.15, 'right', 158)
    shade_lamp(4.75, -1.2, 2.72, 1.05, 'right')
    compressor(R - .45, -.25, 'right', 8)
    tyre_rack(R - .03, 1.1, 4.6, 'right', -1, False)
    shelf_of_cans(R - .02, 5.2, 7.6, 'right', -1)
    for x, z, t in ((6.0, 8.3, '#4f6152'), (5.95, 8.98, '#2d5a7d'), (5.4, 8.7, '#8a7c55')):
        drum(x, z, t, 'right', label='drum', ry=150)
    # The corner by the door: a drum, the broom, wellies and the little tractor.
    # The big one sleeps under a cloth beside the door (cloth.py).
    boots(2.95, -10.35, 'door', 1., '#2f4b3a', 14)
    boots(3.28, -10.32, 'door', .62, '#b98f2c', -8)
    pedal_tractor(3.45, -8.95, 'right', 208)
    # Left: tyres nearest the door, the lathe, shelves, then hay.
    tyre_rack(-R + .03, -9.4, -5.7, 'left', 1, True)
    lathe_machine(-R + .42, -3.95, 'left', 1)
    shade_lamp(-R + .55, -3.95, 2.45, 1.32, 'left')
    shelf_of_cans(-R + .02, -2.5, -.3, 'left', 1)
    for i, (x, z, t) in enumerate(((-6.02, .35, '#4f6152'), (-6.0, 1.02, '#37424a'), (-5.42, .62, '#3d6078'))):
        drum(x, z, t, 'left', label='drum', ry=[20, 0, -10][i])
    shade_lamp(-5.5, 2.4, 2.7, 1.08, 'left')
    # Two over the way in from the house, behind whoever holds the camera.
    for s in (-1, 1):
        shade_lamp(s * 2.7, 7.6, 2.75, 2.0, 'roof')
    for i in range(3):
        for j in range(3 - i):
            bale(-5.75, i * .37, 2.3 + (j + i * .5) * .90, 'left', 90 + rng.normal(0, 2.5))
    for i in range(2):
        bale(-4.95, 0, 3.0 + i * .92, 'left', 90 + rng.normal(0, 4))
    ladder('left', [-5.2, 0, 7.1], [-6.35, 3.5, 7.1])
    crate(-5.9, 0, 8.4, .62, .42, .5, 'left', 12)
    crate(-5.85, .42, 8.42, .60, .38, .48, 'left', -6)
    for i in range(5):
        for t in tyre(.31 + .01 * (i % 2), .205):
            add('back', t.turn(ry=31 * i).move(-4.4 + rng.normal(0, .015), .103 + i * .205, 9.9 + rng.normal(0, .015)))
    trolley_jack(4.35, 1.15, 'right', 238)
    axle_stand(4.75, 2.35, 'right', 20)
    axle_stand(5.05, 1.95, 'right', 55)
    axle_stand(-3.95, -5.0, 'left', 20)
    axle_stand(-4.3, -5.35, 'left', 60)
    # The winter tyres wait their turn, the largest at the bottom.
    y = 0.
    for i, R_ in enumerate((.37, .345, .32, .295)):
        w = .24 - .015 * i
        for t in tyre(R_, w, .205 if i < 3 else .19, lugs=22):
            add('left', t.turn(ry=37 * i).move(-4.30 + rng.normal(0, .014), y + w / 2, -8.85 + rng.normal(0, .014)))
        y += w - .012
    jumper(-R + .20, 2.24, -5.42, 'left', 90)
    add('left', metal(tube(curve([[-R + .02, 2.25, -5.42], [-R + .12, 2.24, -5.42], [-R + .20, 2.25, -5.42], [-R + .21, 2.30, -5.42]], 5), .006, 7), (.6, .6, .6)))
    shovel('door', [-3.05, .02, -HZ + .42], [-3.18, 1.42, -HZ + .19])
    jerrycan(-5.25, 0, -9.95, '#4b5a3a', 'left', 24)
    jerrycan(-5.05, 0, -10.25, '#3d4d55', 'left', 8)
    thermos(R - .34, .944, -6.6 + 2.66, 'right')
    for i in range(2):
        grease_gun(R - .07, 1.72, -7.62 - i * .17, 'right')
    # High up: what the sea and the summers left.
    floats(R - .10, 3.05, -8.6, 'right')
    buoy(R - .26, 2.55, -9.55, 'right', '#d8551f')
    buoy(R - .20, 2.35, -9.95, 'right', '#d9b22a')
    rope_coil(R - .05, 2.62, .35, 'right', .19)
    rope_coil(-R + .05, 2.60, -4.95, 'left', .17, (.45, .62, .75), 1)
    rope_coil(-R + .05, 2.70, 4.8, 'left', .20, (.9, .75, .5), 1)
    for i, x in enumerate((1.0, 1.35)):
        add('roof', bar([x - 1.9, EAVE + .30, -5.72 + .1 * i], [x + 1.5, EAVE + .30, -5.35 + .1 * i], .020, 9).paint('timber', (1.1, .95, .8), .5))
        blade = box(.62, .014, .13, .006, .1).paint('timber', (1.1, .95, .8), .5)
        add('roof', blade.turn(ry=-6).move(x + 1.75, EAVE + .30, -5.33 + .1 * i))
    # The hoist on its rail across the room.
    add('roof', painted(box(7.6, .16, .012, .003, .5), '#7d7350', .45).move(1.6, EAVE - .06, -2.9), painted(box(7.6, .014, .10, .003, .5), '#7d7350', .45).move(1.6, EAVE + .02, -2.9), painted(box(7.6, .014, .10, .003, .5), '#7d7350', .45).move(1.6, EAVE - .14, -2.9))
    hx = 4.5
    add('roof', painted(box(.20, .20, .16, .02), '#3a4348').move(hx, EAVE - .30, -2.9), metal(tube([[hx - .04, EAVE - .4, -2.9], [hx - .04, 2.15, -2.9]], .007, 6), (.7, .7, .7)), metal(tube([[hx + .06, EAVE - .4, -2.9], [hx + .10, 1.45, -2.9], [hx + .13, 1.40, -2.9], [hx + .16, EAVE - .4, -2.9]], .004, 5), (.7, .7, .7)))
    add('roof', metal(tube(curve([[hx - .04, 2.16, -2.9], [hx - .04, 2.08, -2.9], [hx + .0, 2.03, -2.9], [hx + .015, 1.985, -2.9], [hx - .03, 1.955, -2.9], [hx - .075, 1.98, -2.9]], 5), .011, 8), (.75, .75, .75)))
    # Pictures.
    picture('sign', 2.9, .72, 'door', 16, 4, x=0, y=4.32, z=-HZ + .20)
    add('door', wood(3.0, .80, .035, .8, step=.2).move(0, 4.32, -HZ + .178))
    picture('flag', 1.35, .97, 'back', 8, 6, .02, ry=180, x=1.6, y=2.6, z=HZ - .18)
    picture('heights', .10, 1.5, 'door', 1, 8, x=DOOR + .10, y=1.02, z=-HZ + .1515)
    picture('clock', .34, .34, 'door', 3, 3, x=5.72, y=3.05, z=-HZ + .135)
    add('door', painted(ring(.175, .016, 36, 8, 2), '#23282b', .3).move(5.72, 3.05, -HZ + .135))
    picture('poster', .56, .80, 'door', 3, 4, .012, x=5.78, y=2.22, z=-HZ + .125)
    for i, (name, y, z, w, h, t) in enumerate((('drawing1', 2.86, -5.9, .42, .30, 3), ('drawing2', 2.88, -5.38, .42, .30, -4), ('drawing3', 2.85, -3.55, .42, .30, 2), ('plan', 2.98, -1.45, .80, .56, 0))):
        picture(name, w, h, 'right', 3, 3, .01, ry=-90, rz=0, x=R - .06, y=y, z=z)
    for i in range(3):
        picture('plate' + str(i + 1), .46, .13, 'right', 2, 1, ry=-90, x=R - .035, y=2.62 + .0 * i, z=-7.75 - .0 - i * .0 + (i - 1) * .52)
    picture('calendar', .30, .45, 'right', 2, 3, .006, ry=-90, x=R - .04, y=2.0, z=-2.55)
    picture('photo1', .24, .18, 'right', 1, 1, ry=-90, x=R - .045, y=2.55, z=-2.62)
    picture('photo2', .24, .18, 'right', 1, 1, ry=-90, x=R - .045, y=2.55, z=-2.32)
    picture('624', .62, .62, 'left', 4, 4, ry=90, x=-R + .06, y=2.75, z=-1.4)
    picture('flagsmall', .5, .36, 'left', 3, 3, .01, ry=90, x=-R + .06, y=2.8, z=1.2)
    return parts


if __name__ == '__main__':
    build()
    total = 0
    for k, v in parts.items():
        n = sum(len(m.p) for m in v)
        total += n
        print(k, len(v), 'meshes', n, 'points', sum(len(m.tri) for m in v), 'triangles')
    print('all', total, 'lights', len(lights), 'glow', len(glow), 'pictures', len(pictures))
    bad = 0
    for v in parts.values():
        for m in v:
            a, b, c = (m.p[m.tri[:, i]] for i in range(3))
            g = np.cross(b - a, c - a)
            s = (g * (m.n[m.tri].mean(1))).sum(1)
            area = np.linalg.norm(g, axis=1)
            bad += int(((s < 0) & (area > 1e-9)).sum())
            assert np.isfinite(m.p).all() and np.isfinite(m.n).all() and np.isfinite(m.uv).all()
    print('turned the wrong way', bad)
