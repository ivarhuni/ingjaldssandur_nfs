"""What stands about on an Icelandic farm, each thing on the ground at its own origin."""
import numpy as np
from kit import Model, lines, unit, turn
from parts import ZINC, DARK, TRIM, fade

BLUE, FADED = 0x3d5f7c, 0x7d3b31


def tyre(m, r, inner, width, tread=22, color=0x232425, lugs=True):
    """A worn farm tyre, its axle along z."""
    with m.at(pitch=90):
        h = width / 2
        m.lathe([(inner, -h * .72), (inner + .02, -h * .9), ((r + inner) / 2, -h * 1.04), (r - .05, -h * .98), (r, -h * .8), (r + .006, 0), (r, h * .8), (r - .05, h * .98), ((r + inner) / 2, h * 1.04), (inner + .02, h * .9), (inner, h * .72)],
                'rubber', color, n=36, sharp=50)
        m.lathe([(inner, h * .72), (inner - .03, h * .3), (inner - .03, -h * .3), (inner, -h * .72)], 'rubber', 0x18191a, n=24)
    if lugs and m.level == 0:
        for k in range(tread):
            for s in (-1, 1):
                a = 360 * (k + (.25 if s > 0 else -.25)) / tread
                with m.at(roll=a):
                    m.beam((-.05 * r - .02, r + .004, s * .02), (.10 * r, r - .006, s * width * .46), .045 * r / .6, .03, 'rubber', color, up=(0, 1, 0), bevel=.004)


def wheel(m, r, width, rim=0x8c3a2f, hub=0x5b5f60, lugs=True):
    inner = r * .56
    tyre(m, r, inner, width, lugs=lugs)
    with m.at(pitch=90):
        m.lathe([(0, .02), (inner * .3, .03), (inner * .55, -.01), (inner * .86, -.015), (inner * .95, width * .3), (inner + .012, width * .36), (inner + .012, width * .30)], 'metal', rim, n=26, wear=.75)
        m.lathe([(0, -.02), (inner * .9, -.03), (inner + .01, -width * .3)][::-1], 'metal', rim, n=20, wear=.75)
        m.lathe([(0, .07), (inner * .18, .06), (inner * .2, .02)][::-1], 'metal', hub, n=12)
    if m.level == 0:
        for k in range(5):
            a = k * 2 * np.pi / 5
            m.tube([(np.cos(a) * inner * .32, np.sin(a) * inner * .32, .015), (np.cos(a) * inner * .32, np.sin(a) * inner * .32, .045)], .012, 'metal', 0x7b7f80, n=6)


def tank(level):
    """Diesel on legs, filled in the autumn."""
    m = Model(level, 21)
    y, r, half = 1.92, .56, 1.12
    with m.at(0, y, 0, roll=90):
        dome = [(r * np.sin(a), -half - .15 * np.cos(a) + .0) for a in np.linspace(0, np.pi / 2, 6)]
        m.lathe(dome + [(r, half)] + [(r * np.cos(a), half + .15 * np.sin(a)) for a in np.linspace(0, np.pi / 2, 6)[1:]], 'metal', 0x9fa79c, n=30, sharp=40, wear=.55, stain=.15)
        for v in (-.62, .62):
            m.lathe([(r + .001, v - .03), (r + .012, v - .028), (r + .012, v + .028), (r + .001, v + .03)], 'metal', 0x7f877d, n=30, wear=.8)
    for x in (-.72, .72):
        for z in (-.46, .46):
            m.beam((x, -.35, z * 1.2), (x, y - .33, z * .86), .055, .055, 'metal', 0x6c5f55, wear=.95)
        m.beam((x, .28, -.53), (x, .28, .53), .04, .04, 'metal', 0x6c5f55, wear=.95)
        m.beam((x, .3, -.53), (x, 1.5, .42), .03, .012, 'metal', 0x6c5f55, wear=.95)
        m.box(x, y - .42, 0, .07, .16, .9, 'metal', 0x6c5f55, wear=.9)
        for z in (-.55, .55):
            m.box(x, -.02, z, .34, .12, .3, 'smooth', 0x8e8d86, bevel=.012, stain=.4)
    for z in (-.53, .53):
        m.beam((-.72, .4, z), (.72, 1.35, z * .95), .03, .012, 'metal', 0x6c5f55, wear=.95)
    with m.at(.2, y + r - .02, 0):
        m.lathe([(.09, 0), (.09, .08), (.11, .085), (.11, .12), (0, .13)], 'metal', 0x8e2f28, n=14, wear=.4)
    m.tube([(-.75, y + r - .03, 0), (-.75, y + r + .24, 0), (-.68, y + r + .3, 0), (-.6, y + r + .22, 0)], .02, 'metal', ZINC, n=7)
    # Tap, hose and nozzle on its hook.
    end = 1.2
    m.tube([(end, y - .38, 0), (end + .14, y - .38, 0), (end + .18, y - .44, 0)], .022, 'metal', 0xa0895a, n=7)
    m.box(end + .1, y - .33, 0, .09, .015, .02, 'metal', 0x9c2f26)
    hose = [(end + .18, y - .44, 0), (end + .19, .75, .06), (end + .12, .22, .22), (end + .0, .12, .42), (end - .16, .3, .56), (end - .3, .95, .58), (end - .42, 1.32, .57), (end - .5, 1.22, .57)]
    m.tube(smooth(hose, 26 if level == 0 else 8), .017, 'rubber', 0x151617, n=7)
    m.tube([(end - .5, 1.24, .57), (end - .56, 1.08, .58), (end - .66, .98, .59)], .02, 'metal', 0xb7bcbc, n=7)
    return m


def smooth(pts, n):
    """A soft line through points (Catmull and Rom)."""
    p = np.asarray(pts, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for t in np.linspace(0, len(pts) - 1.0001, n):
        i = int(t); f = t - i
        a, b, c, d = p[i:i + 4]
        out.append(.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3))
    return np.array(out)


def trailer(level):
    """The hay wagon, parked on its jack."""
    m = Model(level, 22)
    L, W, y = 4.6, 2.1, .95
    paint = 0x3f6379
    for x in (-W / 2 + .06, W / 2 - .06):
        m.beam((x, y - .1, -L / 2), (x, y - .1, L / 2), .07, .15, 'metal', paint, wear=.8)
    for z in np.linspace(-L / 2 + .05, L / 2 - .05, 6 if level == 0 else 3):
        m.beam((-W / 2, y - .1, z), (W / 2, y - .1, z), .09, .06, 'metal', paint, wear=.8)
    n = 11 if level == 0 else 3
    for k in range(n):
        c = np.array([.47, .44, .37]) * (1 + .22 * (m.random.random() - .5))
        m.box(-W / 2 + (k + .5) * W / n, y + .02, 0, W / n - (.012 if level == 0 else 0), .045, L - .02 * m.random.random(), 'wood', c, bevel=.006, wear=.9, stain=.12)
    # End ladders that keep the hay on.
    for z, lean in ((-L / 2 + .06, -8), (L / 2 - .06, 8)):
        with m.at(0, y, z, pitch=lean):
            for x in (-W / 2 + .1, 0, W / 2 - .1):
                m.beam((x, -.05, 0), (x, 1.35, 0), .05, .05, 'metal', paint, wear=.8)
            for h in (.35, .75, 1.15):
                m.box(0, h, .035, W - .1, .1, .022, 'wood', 0x7a7364, bevel=.005, wear=.85)
    with m.at(0, 0, L / 2 - .1):
        m.beam((-.5, y - .14, 0), (0, y - .3, 1.35), .08, .08, 'metal', paint, wear=.85)
        m.beam((.5, y - .14, 0), (0, y - .3, 1.35), .08, .08, 'metal', paint, wear=.85)
        m.tube([(0, y - .3, 1.3), (0, y - .3, 1.56)], .035, 'metal', 0x5d5a55, n=8, wear=.6)
        with m.at(0, y - .3, 1.63, pitch=90):
            m.lathe([(.035, -.02), (.075, -.02), (.075, .02), (.035, .02), (.035, -.02)], 'metal', 0x5d5a55, n=16, wear=.5)
        m.tube([(.12, y - .05, 1.1), (.12, -.02, 1.1)], .035, 'metal', 0x8b8f8d, n=9, wear=.5)
        m.box(.12, .01, 1.1, .22, .03, .22, 'metal', 0x5d5a55, wear=.9)
        m.tube([(.12, y - .05, 1.1), (.12, y + .02, 1.1), (.3, y + .02, 1.1)], .012, 'metal', 0x8b8f8d, n=6)
    m.beam((-W / 2 + .1, .48, -.35), (W / 2 - .1, .48, -.35), .1, .1, 'metal', 0x55504a, wear=.8)
    for s in (-1, 1):
        m.box(s * (W / 2 - .2), .68, -.35, .12, .42, .16, 'metal', paint, wear=.8)
        with m.at(s * (W / 2 + .06), .46, -.35, yaw=s * 90):
            wheel(m, .47, .28, rim=0xb0552f, lugs=False)
    for s in (-1, 1):
        m.box(s * (W / 2 - .2), y - .1, -L / 2 - .04, .1, .1, .02, 'paint', 0x8f1f1c)
    # A little hay forgotten on the deck.
    if level == 0:
        straw(m, (0, y + .05, -.9), 1.0, 170, 0xb39a52)
    return m


def straw(m, at, spread, n, color):
    """Loose stalks."""
    r = m.random
    at = np.asarray(at, float)
    for _ in range(n):
        a = r.random() * 2 * np.pi
        d = spread * np.sqrt(r.random()) * r.random()
        p = at + [np.cos(a) * d, .004 + .05 * r.random() * (1 - d / spread), np.sin(a) * d * .8]
        b = r.random() * 2 * np.pi
        v = np.array([np.cos(b), .25 * (r.random() - .5), np.sin(b)]) * r.uniform(.07, .2)
        w = np.array([-np.sin(b), 0, np.cos(b)]) * .004
        c = np.array([color >> 16 & 255, color >> 8 & 255, color & 255]) / 255 * r.uniform(.7, 1.15)
        m.quad(p - w, p + v - w, p + v + w, p + w, 'leaf', c) if np.cross(v, w)[1] > 0 else m.quad(p + w, p + v + w, p + v - w, p - w, 'leaf', c)


def cushion(m, w, h, d, surf, color, puff=.35, n=7, **kw):
    """A stuffed sack lying flat."""
    n = {0: n, 1: 4, 2: 2}[m.level]
    t = np.linspace(-1, 1, n + 1)
    a, b = np.meshgrid(t, t)
    edge = (1 - np.abs(a) ** 2.6) * (1 - np.abs(b) ** 2.6)
    for s in (1, -1):
        y = s * h / 2 * np.maximum(edge, 0) ** puff
        x = a * w / 2 * (1 - .05 * np.abs(b) ** 3); z = b * d / 2 * (1 - .05 * np.abs(a) ** 3)
        P = np.stack([x, y, z], -1)
        gx, gz = np.gradient(P, axis=1), np.gradient(P, axis=0)
        N = np.cross(gz, gx) * s
        i, j = np.meshgrid(np.arange(n), np.arange(n))
        k = (j * (n + 1) + i).ravel()
        F = np.concatenate([np.stack([k, k + n + 1, k + n + 2], 1), np.stack([k, k + n + 2, k + 1], 1)])
        m.emit(P.reshape(-1, 3), N.reshape(-1, 3), P.reshape(-1, 3)[:, [0, 2]], F if s > 0 else F[:, ::-1], surf, color, **kw)


def pallet(m, w=1.2, d=.8):
    n = 7 if m.level == 0 else 1
    for k in range(n):
        c = np.array([.52, .46, .36]) * (1 + .25 * (m.random.random() - .5))
        m.box(-w / 2 + (k + .5) * w / n, .135, 0, w / n - (.05 if n > 1 else 0), .022, d, 'wood', c, bevel=.003, wear=.7)
    for z in (-d / 2 + .05, 0, d / 2 - .05):
        m.box(0, .112, z, w, .022, .1, 'wood', 0x7d725e, bevel=.003, wear=.7)
        for x in (-w / 2 + .07, 0, w / 2 - .07) if m.level == 0 else (0,):
            m.box(x, .06, z, .14 if m.level == 0 else w, .085, .1, 'wood', 0x7d725e, bevel=.004, wear=.8, stain=.2)


def sacks(level):
    """Feed for the ewes on a pallet, one sack open."""
    m = Model(level, 23)
    pallet(m)
    colors = (0xdfe0da, 0xe6e4da, 0xd8dcd9)
    for row in range(4):
        for k in range(3):
            turned = row % 2
            x, z = ((k - 1) * .39, 0) if not turned else (0, (k - 1) * .26)
            with m.at(x + .02 * (m.random.random() - .5), .215 + row * .135, z, yaw=(90 if not turned else 0) + m.random.uniform(-4, 4), roll=m.random.uniform(-2, 2)):
                if turned:
                    cushion(m, .98, .17, .30, 'rubber', colors[k], n=8)
                else:
                    cushion(m, .72, .17, .42, 'rubber', colors[k], n=8)
                if level == 0:
                    m.box(0, .083, 0, .3, .004, .16, 'paint', (0x3c7a55, 0xb5402f)[row % 2], bevel=0)
    with m.at(.86, .16, .18, yaw=20, roll=62):
        cushion(m, .72, .24, .42, 'rubber', 0xe2e1d8, n=8)
    return m


def tyres(level):
    """Three old ones in a pile and a tractor's rear tyre against the wall behind (at -z)."""
    m = Model(level, 24)
    for k in range(3):
        with m.at(.62 + .05 * np.sin(k * 2.1), .11 + k * .215, .28 + .05 * np.cos(k * 3), yaw=k * 50, pitch=90 + 2 * (k == 2)):
            tyre(m, .33, .19, .2, lugs=False)
    with m.at(-.42, .72, .02, pitch=-13):
        tyre(m, .76, .44, .38, tread=20)
    return m


def drum(m, color=0x35586c, wear=.7, r=.285, h=.87, lid=True):
    m.lathe([(r - .012, 0), (r, .01), (r, h * .33 - .02), (r + .012, h * .33), (r, h * .33 + .02), (r, h * .66 - .02), (r + .012, h * .66), (r, h * .66 + .02), (r, h - .01), (r - .012, h)], 'metal', color, n=22, sharp=70, wear=wear)
    if lid:
        with m.at(0, h - .02, 0):
            m.lathe([(r - .012, .02), (r - .02, 0), (0, 0)], 'metal', color, n=22, wear=wear)


def barrel(level):
    """Rain from the roof."""
    m = Model(level, 25)
    drum(m, 0x3b6277, .6, lid=False)
    with m.at(0, .80, 0):
        m.lathe([(.284, 0), (0, 0)], 'ice', 0x1b2b30, n=20)
    m.box(0, -.03, 0, .7, .1, .7, 'smooth', 0x8c8b84, stain=.4)
    return m


def churn(m, color=0xa8adad):
    """A milk can."""
    m.lathe([(.155, 0), (.165, .02), (.165, .36), (.15, .41), (.10, .47), (.095, .52), (.115, .55), (.115, .575)], 'metal', color, n=20, sharp=40, wear=.3)
    with m.at(0, .56, 0):
        m.lathe([(.12, 0), (.125, .03), (.10, .05), (.04, .055), (.035, .08), (0, .085)], 'metal', color, n=18, wear=.3)
    if m.level == 0:
        for s in (-1, 1):
            m.tube([(s * .10, .50, 0), (s * .19, .49, 0), (s * .20, .42, 0), (s * .165, .38, 0)], .010, 'metal', color, n=6)


def churns(level):
    """The milk platform by the road: cast concrete, three cans waiting for the lorry that no longer comes."""
    m = Model(level, 26)
    m.box(0, .3, 0, 1.9, 1.4, 1.05, 'smooth', 0x9c9b93, bevel=.03, skip='y', div=.4, stain=.45)
    m.box(0, 1.03, 0, 2.02, .1, 1.16, 'smooth', 0xa9a89f, bevel=.02, stain=.35)
    for x, z, a in ((-.55, .05, 20), (-.12, -.1, 80), (.36, .12, 150)):
        with m.at(x, 1.08, z, yaw=a):
            churn(m)
    for k in range(2):
        m.box(1.12 + k * .0, .12 + .22 * k - .1, .2, .34 - .0 * k, .3 + .25 * k, .7, 'smooth', 0x9c9b93, bevel=.02, stain=.5) if k == 0 else None
    return m


def kennel(level):
    """For the farm dog, with a green roof like the big house."""
    m = Model(level, 27)
    w, d, h, r = .86, 1.1, .62, .34
    with m.at(0, .08, 0):
        for yaw, span, out in ((0, w, d / 2), (180, w, d / 2), (90, d, w / 2), (-90, d, w / 2)):
            with m.at(yaw=yaw), m.at(z=out):
                n = 5
                for k in range(n):
                    y = (k + .5) * h / n
                    if yaw == 0 and k < 4:
                        for s in (-1, 1):
                            m.box(s * .315, y, 0, .23, h / n - .006, .022, 'wood', 0xe9e6dc, bevel=.003, wear=.5)
                    else:
                        m.box(0, y, 0, span, h / n - .006, .022, 'wood', 0xe9e6dc, bevel=.003, wear=.5)
                if yaw in (0, 180):
                    m.poly([(-span / 2, h, .01), (span / 2, h, .01), (0, h + r, .01)], 'wood', 0xe9e6dc, wear=.5)
        m.quad((-.2, 0, d / 2 - .12), (.2, 0, d / 2 - .12), (.2, .5, d / 2 - .12), (-.2, .5, d / 2 - .12), 'smooth', 0x0c0d0e)
        a = np.degrees(np.arctan2(r, w / 2))
        for s in (-1, 1):
            with m.at(s * (w / 4 + .035), h + r / 2 - .005, 0, roll=-s * a):
                m.box(0, .02, 0, np.hypot(w / 2, r) + .1, .03, d + .16, 'wood', 0x4f8a62, bevel=.004, wear=.55)
        m.box(0, .02, 0, w - .05, .04, d - .05, 'wood', 0x8a7c62)
        cushion_at(m, 0, .09, .1, .5, .1, .6, 0x6b5b48)
    with m.at(.62, 0, .68):
        m.lathe([(.10, 0), (.12, .06), (.105, .06), (.09, .015), (0, .015)], 'metal', 0xb9bebf, n=16)
    return m


def cushion_at(m, x, y, z, w, h, d, color):
    with m.at(x, y, z):
        cushion(m, w, h, d, 'cloth', color)


def bicycle(level):
    """A small child's, red, with a bell, left on its stand."""
    m = Model(level, 28)
    red = 0xb3231f
    r = .2
    with m.at(0, 0, 0, roll=8):
        for z in (-.31, .31):
            with m.at(0, r, z, yaw=90 if z < 0 else 66):
                m.tube([(r * .92 * np.cos(t), r * .92 * np.sin(t), 0) for t in np.linspace(0, 2 * np.pi, 25 if level == 0 else 11)[:-1]], .021, 'rubber', 0x1d1e1f, n=8, closed=True)
                m.tube([(r * .8 * np.cos(t), r * .8 * np.sin(t), 0) for t in np.linspace(0, 2 * np.pi, 25 if level == 0 else 11)[:-1]], .009, 'metal', 0xc9cdce, n=6, closed=True)
                if level == 0:
                    for k in range(12):
                        a = k * np.pi / 6
                        m.tube([(0, 0, .012 * (-1) ** k), (r * .8 * np.cos(a), r * .8 * np.sin(a), 0)], .0016, 'metal', 0xc9cdce, n=3, caps=False)
                m.tube([(0, 0, -.045), (0, 0, .045)], .013, 'metal', 0xaab0b1, n=8)
        A, B, C, D = (0, .24, .0), (0, .46, -.05), (0, .44, .23), (0, .2, -.31)
        tube = lambda a, b, w=.013: m.tube([a, b], w, 'paint', red, n=8)
        tube(A, B); tube(B, C); tube(A, (0, .39, .245), .015); tube(C, (0, .36, .255), .017)
        for s in (-.035, .035):
            tube((s, .2, -.31), (s * .3, .24, 0), .008); tube((s, .2, -.31), (s * .4, .43, -.045), .008)
            tube((s, .2, .31), (s * .8, .36, .262), .009)
        m.tube([(0, .46, -.05), (0, .54, -.062)], .011, 'metal', 0xc3c8c9, n=7)
        with m.at(0, .56, -.075):
            cushion(m, .13, .05, .2, 'rubber', 0x1c1c1e)
        m.tube([(0, .44, .23), (0, .60, .205)], .012, 'metal', 0xc3c8c9, n=7)
        m.tube(smooth([(-.2, .64, .13), (-.13, .645, .17), (-.05, .61, .205), (.05, .61, .205), (.13, .645, .17), (.2, .64, .13)], 15), .009, 'metal', 0xc3c8c9, n=7)
        for s in (-1, 1):
            m.tube([(s * .15, .644, .16), (s * .21, .64, .125)], .015, 'rubber', 0x2f6fae, n=8)
        with m.at(.08, .64, .195):
            m.lathe([(.026, 0), (.024, .014), (.012, .024), (0, .026)], 'metal', 0xe0e4e5, n=12)
        with m.at(0, .24, 0, yaw=90):
            m.disc(0, 0, .04, .055, 'metal', 0x9ea4a5, n=14)
            m.tube([(-.08, -.05, .055), (.08, .05, .055)], .007, 'metal', 0x9ea4a5, n=5)
        for s in (-1, 1):
            m.box(s * .10, .24 - s * .05, -s * .08, .09, .02, .05, 'rubber', 0x1c1c1e)
        # Mudguards.
        for z in (-.31, .31):
            t = np.radians(np.linspace(20, 165, 9))
            for a, b in zip(t, t[1:]):
                p = lambda q, x: (x, r + (r + .025) * np.sin(q), z + (r + .025) * np.cos(q) * (1 if z < 0 else 1) * -1)
                m.quad(p(a, .028), p(a, -.028), p(b, -.028), p(b, .028), 'paint', 0xe8e6df) if level == 0 else None
        m.tube([(.02, .22, -.05), (.14, -.02, -.12)], .007, 'metal', 0x9ea4a5, n=5)
    return m


def ball(level):
    m = Model(level, 29)
    n, k = (26, 13) if level == 0 else (12, 7)
    r = .125
    for s in range(6):
        c = (0xd33226, 0xf0eee6, 0x2d63b0)[s % 3]
        t = np.linspace(0, np.pi, k)
        with m.at(0, r - .012, 0, yaw=60 * s, pitch=0, roll=0):
            m.lathe([(r * np.sin(a), -r * np.cos(a)) for a in t], 'rubber', c, n=n // 4, sharp=80, arc=(0, 60))
    m.parts = [dict(p, P=(p['P'] - [0, r - .012, 0]) @ turn(0, 34, 22).T + [0, r - .012, 0], N=p['N'] @ turn(0, 34, 22).T) for p in m.parts]
    return m


def toy(level):
    """A tin tractor in the sand box."""
    m = Model(level, 30)
    red = 0xb52a22
    for x, z, a, b in ((0, -.62, 1.4, .04), (0, .62, 1.4, .04), (-.68, 0, .04, 1.2), (.68, 0, .04, 1.2)):
        m.box(x, .09, z, a, .24, b, 'wood', 0x8f8874, bevel=.006, wear=.85, stain=.2)
    us = np.linspace(-.66, .66, 13 if level == 0 else 4)
    a, b = np.meshgrid(us, us * .9)
    y = .1 + .05 * np.sin(a * 5 + 1) * np.cos(b * 6) + .10 * np.exp(-((a - .3) ** 2 + (b + .2) ** 2) / .03)
    P = np.stack([a, y, b], -1); N = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1))
    n = len(us) - 1
    i, j = np.meshgrid(np.arange(n), np.arange(n))
    k = (j * (n + 1) + i).ravel()
    m.emit(P.reshape(-1, 3), N.reshape(-1, 3), P.reshape(-1, 3)[:, [0, 2]], np.concatenate([np.stack([k, k + n + 1, k + n + 2], 1), np.stack([k, k + n + 2, k + 1], 1)]), 'earth', 0xb7a680)
    with m.at(-.22, .11, .12, yaw=35):
        m.box(0, .13, .06, .07, .07, .17, 'paint', red, bevel=.012)
        m.box(0, .12, -.06, .06, .05, .12, 'paint', red, bevel=.01)
        m.box(0, .19, -.06, .08, .02, .07, 'paint', 0x222426, bevel=.004)
        for s in (-1, 1):
            for z, r in ((-.09, .075), (.11, .042)):
                with m.at(s * .065, r, z, yaw=90):
                    m.tube([(0, 0, -.018), (0, 0, .018)], r, 'rubber', 0x202122, n=16)
                    m.tube([(0, 0, -.021), (0, 0, .021)], r * .5, 'paint', 0xd8d3c4, n=12)
        m.tube([(.0, .17, .1), (0, .24, .1)], .006, 'metal', 0x303335, n=6)
    with m.at(.28, .2, .28, roll=70, yaw=30):
        m.lathe([(.05, 0), (.07, .12), (.062, .12), (.045, .01), (0, .01)], 'paint', 0x2d63b0, n=16)
    with m.at(.05, .15, -.35, yaw=100):
        m.beam((0, .02, -.1), (0, .05, .06), .02, .012, 'paint', 0xd8a52a); m.box(0, .01, -.14, .06, .008, .09, 'paint', 0xd8a52a, bevel=.002)
    return m


def barrow(level):
    m = Model(level, 31)
    green = 0x3a6b4c
    with m.at(0, .16, .55, yaw=90):
        m.tube([(0, 0, -.035), (0, 0, .035)], .16, 'rubber', 0x1e1f20, n=18)
        m.tube([(0, 0, -.04), (0, 0, .04)], .07, 'metal', 0x9ea4a5, n=12)
    for s in (-1, 1):
        m.tube([(s * .05, .16, .55), (s * .24, .32, .0), (s * .27, .56, -.75)], .017, 'metal', 0x6b706f, n=7, wear=.6)
        m.tube([(s * .275, .55, -.72), (s * .28, .58, -.86)], .021, 'rubber', 0x232425, n=8)
        m.tube([(s * .24, .33, -.12), (s * .24, 0, -.3)], .015, 'metal', 0x6b706f, n=6, wear=.6)
    top = [(-.33, .66, -.42), (.33, .66, -.42), (.3, .62, .5), (-.3, .62, .5)]
    low = [(-.2, .36, -.24), (.2, .36, -.24), (.17, .34, .22), (-.17, .34, .22)]
    for i in range(4):
        a, b, c, d = low[i], low[(i + 1) % 4], top[(i + 1) % 4], top[i]
        m.quad(a, d, c, b, 'metal', green, div=.3, wear=.7) ; m.quad(a, b, c, d, 'metal', green, div=.3, wear=.7)
    m.quad(low[3], low[2], low[1], low[0], 'metal', green, wear=.8); m.quad(low[0], low[1], low[2], low[3], 'metal', green, wear=.8)
    m.tube(top + [top[0]], .011, 'metal', green, n=6, wear=.7)
    return m


def tools(level):
    """A fork, a spade and a hay rake against the wall behind (at -z)."""
    m = Model(level, 32)
    for x, lean, kind in ((-.4, 3, 'fork'), (0, -4, 'spade'), (.42, 5, 'rake')):
        with m.at(x, 0, .34, pitch=-11, roll=lean):
            L = 1.75 if kind == 'rake' else 1.45
            m.tube([(0, .3, 0), (0, L, 0)], .015, 'wood', 0xa4875c, n=7, wear=.3)
            if kind == 'spade':
                m.quad((-.1, .02, .0), (.1, .02, .0), (.11, .32, .012), (-.11, .32, .012), 'metal', 0x6e7273, wear=.6); m.quad((.1, .02, -.004), (-.1, .02, -.004), (-.11, .32, .008), (.11, .32, .008), 'metal', 0x6e7273, wear=.6)
                m.tube([(-.055, L, 0), (.055, L, 0)], .014, 'wood', 0xa4875c, n=7)
            elif kind == 'fork':
                m.tube([(-.09, .3, 0), (.09, .3, 0)], .009, 'metal', 0x5d6162, n=6)
                for k in (-.09, -.03, .03, .09):
                    m.tube([(k, .3, 0), (k, .1, .02), (k, .0, -.01)], .006, 'metal', 0x7e8485, n=5)
            else:
                with m.at(0, L, 0):
                    m.box(0, .02, 0, .62, .035, .03, 'wood', 0x9b8a68, bevel=.004)
                    for k in np.linspace(-.28, .28, 11):
                        m.tube([(k, .02, 0), (k, .02, .09)], .005, 'wood', 0x9b8a68, n=5)
    m.lathe([(.1, 0), (.135, .27), (.128, .27), (.095, .012), (0, .012)], 'metal', 0xa5abab, n=18, wear=.35)
    return m


def driftwood(level):
    """Logs the sea brought from Siberia, sorted for posts."""
    m = Model(level, 33)
    r = m.random
    rows = [(k, 0) for k in range(5)] + [(k + .5, 1) for k in range(4)] + [(k + 1.1, 2) for k in range(2)]
    for k, j in rows:
        rad = r.uniform(.085, .15)
        L = r.uniform(2.4, 3.6)
        off, a = r.uniform(-.3, .3), r.uniform(-.03, .03)
        c = np.array([.60, .57, .51]) * r.uniform(.78, 1.08)
        x, y = (k - 2) * .27, .13 + j * .215
        P = [(x + a * z, y + .02 * np.sin(z * 1.7 + k), z * L / 2 + off) for z in np.linspace(-1, 1, 6 if level == 0 else 2)]
        m.tube(P, np.linspace(rad, rad * .8, len(P)), 'wood', c, n=12, wear=.9, stain=.1)
    for s in (-1, 1):
        for z in (-.8, .8):
            m.tube([(s * .82, -.3, z), (s * .86, .85, z)], .045, 'wood', 0x7f7867, n=8, wear=.9)
    return m


def rake_machine(level):
    """An old wheel rake that turned its last swath years ago: four spider wheels on a bent frame."""
    m = Model(level, 34)
    red, rust = 0x8d3a2c, 0x74452f
    m.tube([(-1.7, .75, -1.0), (1.5, .75, 1.2)], .045, 'metal', red, n=9, wear=1.)
    m.tube([(1.5, .75, 1.2), (1.8, .62, 2.3), (1.6, .5, 2.9)], .04, 'metal', red, n=9, wear=1.)
    m.tube([(-.2, .75, .02), (.9, .7, -.9)], .035, 'metal', red, n=8, wear=1.)
    for x, z in ((.9, -.9), (1.75, 2.1)):
        with m.at(x, .28, z, yaw=70):
            wheel(m, .28, .12, rim=red, lugs=False)
        m.tube([(x, .28, z), (x, .74, z)], .025, 'metal', rust, n=7, wear=1.)
    for k in range(4):
        t = (k + .5) / 4
        with m.at(-1.7 + 3.2 * t, .62, -1.0 + 2.2 * t - .28, yaw=-8):
            m.tube([(.58 * np.cos(a), .58 * np.sin(a), 0) for a in np.linspace(0, 2 * np.pi, 29 if level == 0 else 13)[:-1]], .012, 'metal', rust, n=6, closed=True, wear=1.)
            m.tube([(0, 0, -.05), (0, 0, .3)], .03, 'metal', rust, n=8, wear=1.)
            for i in range(20 if level == 0 else 8):
                a = i * 2 * np.pi / (20 if level == 0 else 8)
                c, s = np.cos(a), np.sin(a)
                m.tube([(.05 * c, .05 * s, 0), (.58 * c, .58 * s, 0), (.74 * c - .05 * s, .74 * s + .05 * c, .03)], .0055, 'metal', rust, n=4, caps=False, wear=1.)
    return m


def washing(level):
    """Two iron T-posts and a line of clothes. How far a corner may swing is written where others keep their wear."""
    m = Model(level, 35)
    m.reach = 1.2
    span = 5.4
    for s in (-1, 1):
        x = s * span / 2
        m.tube([(x, -.5, 0), (x, 1.95, 0)], .03, 'metal', 0x8f9694, n=9, wear=.6)
        m.beam((x, 1.95, -.55), (x, 1.95, .55), .04, .04, 'metal', 0x8f9694, wear=.6)
        m.tube([(x, 1.6, 0), (x, 1.95, .35)], .012, 'metal', 0x8f9694, n=5); m.tube([(x, 1.6, 0), (x, 1.95, -.35)], .012, 'metal', 0x8f9694, n=5)
    lines_ = (-.45, 0, .45)
    hang = lambda x, z: 1.95 - .10 * (1 - (2 * x / span) ** 2) - .02 * abs(z)
    for z in lines_:
        t = np.linspace(-span / 2, span / 2, 13)
        m.tube([(x, hang(x, z), z) for x in t], .0035, 'rubber', 0xd9d8d0, n=4, caps=False)

    def cloth(x0, x1, z, long, color, stripes=None, cut=None):
        nu, nv = (10, 9) if level == 0 else (3, 3)
        a, b = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1))
        x = x0 + (x1 - x0) * a
        if cut is not None:
            x = (x0 + x1) / 2 + (x - (x0 + x1) / 2) * cut(b)
        top = hang(x, z) - .012 * np.sin(np.pi * a)
        P = np.stack([x, top - long * b, z + .03 * np.sin(a * 9 + x0 * 5) * b], -1)
        N = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1))
        i, j = np.meshgrid(np.arange(nu), np.arange(nv))
        k = (j * (nu + 1) + i).ravel()
        F = np.concatenate([np.stack([k, k + nu + 1, k + nu + 2], 1), np.stack([k, k + nu + 2, k + 1], 1)])
        for flip in (1, -1):
            c = color
            T = np.tile(np.array([c >> 16 & 255, c >> 8 & 255, c & 255]) / 255, (P.shape[0] * P.shape[1], 1))
            if stripes:
                s = np.array([stripes >> 16 & 255, stripes >> 8 & 255, stripes & 255]) / 255
                T[(np.floor(b * 7) % 2 == 1).ravel()] = s
            off = flip * unit(N.reshape(-1, 3)) * .0
            m.emit(P.reshape(-1, 3) + off, flip * N.reshape(-1, 3), np.stack([a, -b], -1).reshape(-1, 2), F if flip > 0 else F[:, ::-1], 'cloth', (1, 1, 1), wear=(b ** 1.4).ravel(), ao=.85)
            m.parts[-1]['T'] = T
        if level == 0:
            for q in (.04, .5, .96):
                xx = x0 + (x1 - x0) * q
                m.box(xx, hang(xx, z) - .01, z, .014, .07, .016, 'wood', 0xb79a69, bevel=.002)
    # The clothes can stay indoors.
    m.group = 'clothes'
    cloth(-2.35, -1.05, .45, .95, 0xefece2)
    cloth(-.85, .5, .45, .92, 0xb9cbd6)
    cloth(.75, 1.15, .45, .55, 0xb23a2e)
    cloth(1.35, 1.75, .45, .55, 0xe7e2d2, 0x3c6a94)
    cloth(1.95, 2.3, .45, .5, 0x35608a)
    shirt = lambda b: np.where(b < .32, 1.25, .8)
    cloth(-2.3, -1.75, -.45, .72, 0x4b6b4f, cut=shirt)
    cloth(-1.5, -.95, -.45, .72, 0xc9b27c, 0x8f3b2f, cut=shirt)
    for x in (-.6, -.42, -.2, -.02, .2, .38):
        cloth(x, x + .1, -.45, .26, 0x7a7f86 if x < -.3 else 0xb9443a if x < .1 else 0xe8e4d8)
    cloth(.8, 1.05, -.45, .42, 0x31506e); cloth(1.09, 1.34, -.45, .42, 0x31506e)
    cloth(1.6, 2.25, -.45, 1.0, 0xe9e4d6, 0xc26a58)
    return m


def pole(level):
    """A line pole: tarred trunk, crossarm, two green insulators."""
    m = Model(level, 36)
    m.reach = 1.
    y = np.linspace(-1.2, 7.99, 6 if level == 0 else 2)
    m.tube([(0, a, 0) for a in y], np.linspace(.125, .085, len(y)), 'wood', 0x5d4f40, n=12, wear=.45, stain=.1)
    m.box(0, 7.47, .085, 2.34, .11, .09, 'wood', 0x6b5d4a, bevel=.006, wear=.5)
    for s in (-1, 1):
        m.beam((0, 6.95, .1), (s * .7, 7.42, .1), .035, .006, 'metal', 0x81898a, wear=.6)
        with m.at(s, 7.52, .085):
            m.tube([(0, 0, 0), (0, .16, 0)], .011, 'metal', 0x6d7475, n=6)
            m.lathe([(.03, .10), (.062, .12), (.058, .16), (.036, .18), (.052, .20), (.05, .24), (.028, .26), (.04, .29), (.036, .345), (.014, .37), (0, .37)], 'ice', 0x3f6d5f, n=14, sharp=60)
    if level == 0:
        m.box(0, 1.75, .115, .16, .11, .008, 'paint', 0xd9b42c, bevel=.002)
        for h in np.arange(2.4, 6.8, .42):
            s = 1 if round(h / .42) % 2 else -1
            m.tube([(s * .06, h, 0), (s * .2, h, 0), (s * .2, h + .05, 0)], .009, 'metal', 0x6d7475, n=5)
        m.tube([(.11, -.3, .03), (.1, 2.5, .03)], .012, 'metal', 0x6d7475, n=5)
    return m


def post_box(level):
    """The letter box at the road: folded steel with a lid that sheds the rain, on a driftwood post."""
    m = Model(level, 37)
    m.reach = .8
    red, dark = 0x8f3a30, 0x2a2623
    w, d, back, front = .31, .19, 1.52, 1.44
    m.tube([(0, -.5, -.02), (.004, .6, -.018), (0, 1.13, -.02)], [.062, .058, .055], 'wood', 0x8a816c, n=11, wear=.85, stain=.15)
    m.box(0, 1.135, 0, .24, .028, .17, 'wood', 0x8a816c, bevel=.004, wear=.8)
    # The box, higher at the back than at the front.
    side = [(-d / 2, 1.15), (d / 2, 1.15), (d / 2, front), (-d / 2, back)]
    with m.at(yaw=-90):
        m.prism(side, -w / 2, w / 2, 'paint', red, wear=.55)
    lean = np.degrees(np.arctan2(back - front, d))
    with m.at(0, (back + front) / 2 + .008, .012, pitch=lean):
        m.box(0, 0, 0, w + .035, .012, d + .055, 'paint', red, bevel=.004, wear=.6)
        m.box(0, -.012, d / 2 + .024, w + .035, .024, .008, 'paint', red, bevel=.002, wear=.6)
    if level < 2:
        # The slot, the little door below it and its lock.
        m.box(0, front - .055, d / 2 + .001, .235, .026, .004, 'rubber', dark, bevel=0)
        m.box(0, front - .036, d / 2 + .009, .25, .008, .018, 'paint', red, bevel=.002, wear=.6)
        m.box(0, 1.255, d / 2 + .003, .25, .17, .007, 'paint', red, bevel=.003, wear=.45)
        m.tube([(.09, 1.255, d / 2), (.09, 1.255, d / 2 + .012)], .012, 'metal', ZINC, n=9)
    if level == 0:
        for y in (1.2, 1.31):
            m.tube([(-.128, y - .02, d / 2 + .007), (-.128, y + .02, d / 2 + .007)], .006, 'metal', 0x6f7778, n=6)
        # Yesterday's paper did not quite fit.
        m.box(.02, front - .053, d / 2 + .018, .16, .014, .045, 'paint', 0xdedbd0, bevel=.003)
    return m


def gate(level):
    """A field gate of steel tube, 3.7 m, hung on its left end."""
    m = Model(level, 38)
    m.reach = .8
    L, z0 = 3.7, .16
    r = .021
    for h in (.0, .2, .4, .62, .85, 1.08):
        m.tube([(0, z0 + h, 0), (L, z0 + h, 0)], r if h in (.0, 1.08) else .014, 'metal', 0xa9b1b1, n=8, wear=.35)
    for x in (0, L):
        m.tube([(x, z0 - .02, 0), (x, z0 + 1.10, 0)], r + .003, 'metal', 0xa9b1b1, n=8, wear=.35)
    for x in (L * .33, L * .67):
        m.box(x, z0 + .54, 0, .035, 1.08, .012, 'metal', 0xa9b1b1, wear=.35)
    m.beam((.02, z0 + .02, .014), (L * .5, z0 + 1.06, .014), .035, .01, 'metal', 0xa9b1b1, up=(0, 0, 1), wear=.35)
    if level == 0:
        for h in (.12, .95):
            m.tube([(-.09, z0 + h, 0), (.02, z0 + h, 0)], .012, 'metal', 0x6f7677, n=6)
        m.tube([(L + .015 * np.sin(k * 1.9), z0 + 1.0 - .035 * k, .02 + .012 * np.cos(k * 2.3)) for k in range(9)], .006, 'metal', 0x777d7e, n=4)
    return m


def strainer(level):
    """The stout post a gate or a corner hangs on."""
    m = Model(level, 39)
    m.reach = .8
    m.tube([(0, -.7, 0), (0, .5, 0), (0, 1.32, 0)], [.11, .105, .095], 'wood', 0x7d7462, n=14, wear=.85, stain=.12)
    return m


def cairn(level):
    """A cairn: rounded stones laid dry, larger below."""
    m = Model(level, 40)
    r = m.random
    y = 0
    for k in range(8 if level < 2 else 3):
        R = .78 * (1 - k / 9) + .06
        n = max(1, int(2 * np.pi * R / .36)) if k < 7 else 1
        for i in range(n):
            a = 2 * np.pi * (i + .5 * (k % 2) + r.uniform(-.12, .12)) / n
            with m.at(np.cos(a) * (R - .12) * (n > 1), y + .1, np.sin(a) * (R - .12) * (n > 1), yaw=-np.degrees(a) + r.uniform(-15, 15), pitch=r.uniform(-7, 7), roll=r.uniform(-7, 7)):
                rock(m, .25 + .05 * r.random(), .115, .19, r)
        y += .185
    m.lathe([(.62, -.2), (.5, .5), (.3, 1.1), (.0, 1.4)], 'stone', 0x2b2c2b, n=10)
    return m


def rock(m, a, b, c, r, color=None):
    """One stone: a box with broken corners."""
    q = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float)
    n = 4 if m.level == 0 else 2
    t = np.linspace(-1, 1, n + 1)
    grey = color or [0x7b7a74, 0x6a6b69, 0x84817a, 0x5f625f][int(r.integers(4))]
    skew = r.uniform(-.16, .16, (3, 3))
    for ax in range(3):
        for sg in (-1, 1):
            u, v = np.meshgrid(t, t)
            P = np.zeros((n + 1, n + 1, 3))
            P[..., ax] = sg; P[..., (ax + 1) % 3] = u; P[..., (ax + 2) % 3] = v
            s = P / (np.abs(P) ** 4).sum(-1, keepdims=True) ** .25
            s = s + (s @ skew)
            W = s * [a, b, c]
            N = np.sign(P) * np.abs(P) ** 3 / np.array([a, b, c])
            N = P ** 3 / np.array([a, b, c])
            i, j = np.meshgrid(np.arange(n), np.arange(n))
            k = (j * (n + 1) + i).ravel()
            F = np.concatenate([np.stack([k, k + 1, k + n + 2], 1), np.stack([k, k + n + 2, k + n + 1], 1)])
            m.emit(W.reshape(-1, 3), N.reshape(-1, 3), W.reshape(-1, 3)[:, [(ax + 1) % 3, (ax + 2) % 3]] + r.random() * 3, F if sg > 0 else F[:, ::-1], 'stone', grey)


def feeder(level):
    """A round rack for hay in the winter field."""
    m = Model(level, 41)
    R = 1.05
    ring = lambda y, r=.02: m.tube([(R * np.cos(a), y, R * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 33 if level == 0 else 13)[:-1]], r, 'metal', 0x9aa2a3, n=7, closed=True, wear=.7)
    ring(.05); ring(.52); ring(1.12)
    for k in range(18 if level == 0 else 9):
        a = 2 * np.pi * k / (18 if level == 0 else 9)
        c, s = np.cos(a), np.sin(a)
        m.tube([(R * c, .52, R * s), (R * c * 1.04 - .05 * s, 1.12, R * s * 1.04 + .05 * c)], .014, 'metal', 0x9aa2a3, n=5, wear=.7)
    if level == 0:
        straw(m, (0, .1, 0), 1.0, 220, 0xa08a4c)
    return m


def post(level):
    """A round fence post, sharpened end down, cut on the skew."""
    m = Model(level, 42)
    m.reach = .5
    n = 9 if level == 0 else 5
    t = np.arange(n + 1) / n * 2 * np.pi
    rows = [(-.45, .046), (.02, .047), (.6, .044), (1.24, .040)]
    P, N, UV = [], [], []
    for y, r in rows:
        lift = .012 * np.sin(t) if y > 1 else 0 * t
        P.append(np.stack([r * np.sin(t), y + lift, r * np.cos(t)], 1)); N.append(np.stack([np.sin(t), 0 * t, np.cos(t)], 1)); UV.append(np.stack([t * .045, np.full(n + 1, y)], 1))
    i, j = np.meshgrid(np.arange(n), np.arange(len(rows) - 1))
    k = (j * (n + 1) + i).ravel()
    P = np.vstack(P)
    m.emit(P, np.vstack(N), np.vstack(UV), np.concatenate([np.stack([k, k + 1, k + n + 2], 1), np.stack([k, k + n + 2, k + n + 1], 1)]), 'wood', 0x8b8371, wear=.85, stain=np.clip(.75 * np.exp(-np.maximum(P[:, 1], 0) / .13), 0, 1))
    top = P[-n - 1:-1]
    m.emit(top, np.tile([0, 1., .1], (n, 1)), top[:, [0, 2]], [(0, a, a + 1) for a in range(1, n - 1)], 'wood', 0xb3a98f, wear=.4)
    return m



def yard_lamp(level):
    """The light over the yard: a tarred trunk with an enamel shade on a swan's neck."""
    m = Model(level, 43)
    m.reach = 1.2
    y = np.linspace(-1., 6.35, 5 if level == 0 else 2)
    m.tube([(0, a, 0) for a in y], np.linspace(.115, .085, len(y)), 'wood', 0x64574a, n=12, wear=.55, stain=.1)
    m.lathe([(.105, 6.34), (.09, 6.39), (0, 6.42)], 'metal', ZINC, n=12)
    neck = smooth([(0, 5.35, .08), (.12, 5.95, .05), (.55, 6.32, 0), (1.05, 6.36, 0), (1.36, 6.22, 0), (1.4, 6.08, 0)], 20 if level == 0 else 6)
    m.tube(neck, .024, 'metal', 0x8f989a, n=9, wear=.4)
    m.tube([(.05, 5.2, .03), (.62, 6.28, .0)], .012, 'metal', 0x8f989a, n=6, wear=.4)
    for h in (5.36, 5.6):
        m.box(0, h, .1, .2, .05, .03, 'metal', 0x6f7778, bevel=.004, wear=.6)
    with m.at(1.4, 5.86, 0):
        m.lathe([(.31, .0), (.305, .012), (.25, .08), (.12, .17), (.07, .2), (.06, .27), (0, .28)], 'paint', 0x2f5a4a, n=24, wear=.35)
        m.lathe([(0, .19), (.1, .165), (.24, .076), (.305, .004)], 'paint', 0xf0ede2, n=24)
        m.lathe([(0, -.045), (.045, -.03), (.066, .01), (.05, .07), (.03, .11)], 'lamp', 0xffe0b0, n=14)
    m.box(.11, 1.45, 0, .09, .34, .22, 'metal', 0x8b9394, bevel=.01, wear=.4)
    m.tube([(.12, 1.3, 0), (.12, -.2, 0)], .014, 'rubber', 0x1d2021, n=6)
    m.tube([(.10, 1.62, 0), (.095, 5.4, .03)], .008, 'rubber', 0x1d2021, n=5)
    m.lamp(1.4, 5.8, 0, 6.)
    return m


def flag_pole(level):
    """White, with a gilded ball, a line and a cleat, in a cast foot."""
    m = Model(level, 44)
    m.reach = 1.
    y = np.linspace(.12, 7.78, 5 if level == 0 else 2)
    m.tube([(0, a, 0) for a in y], np.linspace(.058, .034, len(y)), 'paint', 0xf1f0ea, n=14, wear=.2, stain=.06)
    with m.at(0, 7.86, 0):
        r = .085
        m.lathe([(r * np.sin(a), -r * np.cos(a)) for a in np.linspace(0, np.pi, 11 if level == 0 else 5)], 'metal', 0xe2b04a, n=18, sharp=80)
    m.box(0, -.05, 0, .46, .3, .46, 'smooth', 0xa8a69e, bevel=.02, stain=.45)
    for s in (-1, 1):
        m.box(s * .075, .32, 0, .018, .62, .09, 'metal', 0x8b9394, bevel=.004, wear=.45)
        for h in (.2, .52):
            m.tube([(s * .062, h, 0), (s * .1, h, 0)], .014, 'metal', 0x6f7778, n=6)
    if level < 2:
        for s, off in ((-1, .0), (1, .012)):
            m.tube([(.04 + .02 * s, a, .055 - .0045 * a / 2 + off) for a in np.linspace(1.12, 7.7, 5)], .004, 'cloth', 0xe8e5da, n=4, caps=False)
        m.box(0, 1.14, .066, .022, .16, .02, 'metal', 0x9ea4a5, bevel=.004)
        m.tube([(.0 + .035 * np.cos(t), 1.1 - .02 * t / 6 + .03 * np.sin(t), .09) for t in np.linspace(0, 12, 22)], .005, 'cloth', 0xe8e5da, n=4)
    return m


def wool(level):
    """A tuft left on the wire. It stirs in the wind."""
    m = Model(level, 45)
    r = m.random
    n = {0: 7, 1: 4, 2: 0}[level]
    if not n:
        return m
    for k in range(3 if level == 0 else 1):
        with m.at(r.uniform(-.03, .03), -.012 - .022 * k, r.uniform(-.012, .012), yaw=r.uniform(0, 180), roll=r.uniform(-30, 30)):
            cushion(m, .095 - .016 * k, .042, .05, 'cloth', 0xe9e2cf, n=n, wear=.12 + .1 * k)
    if level == 0:
        for k in range(6):
            a, L = r.uniform(0, 6.28), r.uniform(.05, .12)
            p, v = np.array([r.uniform(-.03, .03), -.03, 0]), np.array([.5 * np.cos(a), -.8, .3 * np.sin(a)]) * L
            w = np.array([.006, 0, .004])
            for q in ((p - w, p + w, p + v), (p + w, p - w, p + v)):
                N = np.cross(q[1] - q[0], q[2] - q[0])
                m.emit(q, np.tile(N, (3, 1)), np.array(q)[:, :2], [(0, 1, 2)], 'cloth', 0xe3dbc6, wear=[.15, .15, .5])
    return m


MODELS = {k: v for k, v in dict(tank=tank, trailer=trailer, sacks=sacks, tyres=tyres, barrel=barrel, churns=churns, kennel=kennel, bicycle=bicycle, ball=ball, toy=toy, barrow=barrow, tools=tools,
                                driftwood=driftwood, rake=rake_machine, washing=washing, pole=pole, postbox=post_box, gate=gate, strainer=strainer, cairn=cairn, feeder=feeder, post=post, yardlamp=yard_lamp, flagpole=flag_pole, wool=wool).items()}
