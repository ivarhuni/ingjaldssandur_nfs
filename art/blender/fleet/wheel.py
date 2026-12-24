"""Wheels for the road cars: eight castings, three tyres, a drilled disc and its calliper.

Built about the axle: x points out of the car, y up, z to the rear, in metres
at a rolling radius of R and a half width of W. The game fits them to a car.
A casting is a sheet x = height(place) with everything but its spokes cut away,
so its edges roll over like those of a real one. Spokes, hub and rim run into
each other through hollow fillets (surf.either).
"""
import numpy as np
from surf import *
from mesh import *
import mesh
from body import less, inside, Field

R, W = .345, .1285
tau = 2 * np.pi
polar = lambda P: (np.hypot(P[:, 1], P[:, 2]), np.arctan2(P[:, 2], P[:, 1]))
X = (1, 0, 0)


def ramp(*pts):
    """A smooth function of the radius."""
    return Curve(pts)


class Spokes:
    """n arms along at(radius), half as wide as wide(radius), between two radii."""

    def __init__(s, n, at, wide, start=0., stop=9., phase=0.):
        s.n, s.at, s.wide, s.start, s.stop, s.phase = n, at, wide, start, stop, phase

    def off(s, r, a):
        k = tau / s.n
        d = a - s.phase - s.at(r)
        return d - np.round(d / k) * k

    def __call__(s, r, a):
        h = 1e-3
        lean = r * (s.at(r + h) - s.at(r - h)) / (2 * h)
        f = np.abs(s.off(r, a)) * r / np.sqrt(1 + lean * lean) - s.wide(r)
        return np.maximum(f, np.maximum(s.start - r, r - s.stop))


class Casting:
    """A one-piece alloy. face(r, a) is how far out it stands, open_ what is left of it."""

    hub, ring, fillet, depth, roll, lugs, deep, tilt = .076, .2405, .020, .027, .0022, 5, False, 0.

    def __init__(s, face, spokes, **k):
        s.face, s.spokes = face, spokes
        s.__dict__.update(k)

    def height(s, r, a):
        x = s.face(r)
        if s.tilt:
            # Vanes lean, but they are level where they meet the hub and the rim. A wave, so that no edge runs between two of them.
            n = s.spokes[0].n
            x = x + s.tilt * np.sin(n * s.spokes[0].off(r, a)) / n * r * step(r, s.hub, s.hub + .05) * (1 - step(r, s.ring - .034, s.ring - .004))
        return x

    def solid(s, P):
        r, a = polar(P)
        h = 1e-3
        x = s.height(r, a)
        slope = (s.face(r + h) - s.face(r - h)) / (2 * h)
        return (P[:, 0] - x) / np.sqrt(1 + slope * slope)

    def metal(s, P, Q=None):
        """Negative where there is metal."""
        r, a = polar(P)
        f = None
        for arm in s.spokes:
            f = arm(r, a) if f is None else either(f, arm(r, a), s.fillet * .6)
        f = either(f, r - s.hub, s.fillet)
        return either(f, s.ring - r, s.fillet)

    def nut(s, i):
        a = tau * (i + .5) / s.lugs
        return np.array([.0560 * np.cos(a), .0560 * np.sin(a)])

    def plan(s, spare=.0118):
        """All that is cut out of the sheet: the openings, the seats of the nuts and the bore."""
        seats = [s.nut(i) for i in range(s.lugs)]

        def seat(P, Q):
            d = np.min([np.hypot(P[:, 1] - y, P[:, 2] - z) for y, z in seats], 0)
            return spare - d
        return inside(s.metal, seat, lambda P, Q: .0300 - polar(P)[0], lambda P, Q: polar(P)[0] - s.ring - .0035)

    def net(s, around, rows):
        """A round net that closes on itself."""
        a = np.arange(around) * tau / around
        r = np.asarray(rows)
        Q = np.stack([np.outer(r, np.cos(a)).ravel(), np.outer(r, np.sin(a)).ravel()], 1)
        i, j = np.meshgrid(np.arange(around), np.arange(len(r) - 1))
        i, j = i.ravel(), j.ravel()
        k = (i + 1) % around
        A, B, C, D = j * around + i, j * around + k, (j + 1) * around + i, (j + 1) * around + k
        odd = ((i + j) % 2 == 1)[:, None]
        F = np.vstack([np.where(odd, np.stack([A, D, B], 1), np.stack([A, C, B], 1)), np.where(odd, np.stack([A, C, D], 1), np.stack([B, C, D], 1))])
        ray = lambda Q: (np.stack([np.zeros(len(Q)), Q[:, 0], Q[:, 1]], 1), np.tile([1., 0, 0], (len(Q), 1)), np.full(len(Q), .20))
        return Cut(Patch(s.solid, ray), Q, F)

    def build(s, fine):
        n = max(5, len(s.spokes) and s.spokes[0].n)
        rows = np.linspace(.027, s.ring + .0045, 17)
        m = panel(s.net(n * max(6, round(96 / n)), rows), s.plan(), gap=0., radius=s.roll, depth=s.depth, rings=(0, .45, 1.), dark=.2, fine=fine)
        m = m.wound()
        # What the cutter left bright, the roll at its edge and the painted flanks.
        x = m.N[:, 0]
        tone = np.where(x > .80, 1., np.where(x > .30, 2., 0.))
        m.uv = np.stack([tone, np.zeros(len(tone))], 1)
        return m

    def swept(s, n=30, bins=64):
        """What a spinning casting leaves behind. A row for each radius: the radius, where the metal stands there,
        how much of the way round is metal, and then the same for each of the bins from one arm to the next."""
        out = []
        k, fine = s.spokes[0].n, 16
        a = (np.arange(bins * fine) + .5) * tau / k / (bins * fine)
        for r in np.concatenate([[.0306, .0440, .0560, .0660], np.linspace(s.hub * .96, s.ring + .0030, n)]):
            P = np.stack([np.zeros(len(a)), r * np.cos(a), r * np.sin(a)], 1)
            on = s.metal(P) < 0
            x = s.height(np.full(len(a), r), a)
            out.append([r, float(x[on].mean()) if on.any() else float(s.face(np.array([r]))[0]), float(on.mean())] + list(on.reshape(bins, fine).mean(1)))
        return np.array(out)


flat = lambda v: ramp((0, v), (.3, v))


def castings():
    face = ramp((0, .0640), (.075, .0640), (.120, .0720), (.180, .0930), (.225, .1090), (.245, .1125), (.30, .1130))
    level = ramp((0, .0760), (.075, .0765), (.130, .0850), (.190, .0985), (.225, .1070), (.245, .1100), (.30, .1100))
    dish = ramp((0, .0690), (.080, .0690), (.130, .0760), (.180, .0830), (.215, .0850), (.30, .0850))
    out = {}
    # Five arms that part half way out.
    legs = [Spokes(5, ramp((.08, .0), (.11, g * .055), (.15, g * .122), (.20, g * .195), (.25, g * .250)), ramp((.08, .0110), (.13, .0098), (.18, .0088), (.25, .0098)), start=.088) for g in (-1, 1)]
    out['fork'] = Casting(face, [Spokes(5, flat(0), ramp((.06, .0215), (.09, .0170), (.13, .0130), (.25, .0130)), stop=.118)] + legs, fillet=.017)
    # Crossed wires behind a deep polished lip.
    wires = [Spokes(12, ramp((.05, g * .02), (.09, g * .125), (.15, g * .345), (.22, g * .600)), ramp((.06, .0074), (.14, .0062), (.22, .0066))) for g in (-1, 1)]
    out['mesh'] = Casting(dish, wires, ring=.2085, hub=.070, fillet=.0085, depth=.022, roll=.0016, deep=True)
    # Six flat arms for the stages.
    out['rally'] = Casting(level, [Spokes(6, ramp((0, 0), (.08, .0), (.25, .02)), ramp((.06, .0205), (.12, .0185), (.18, .0200), (.25, .0260)))], fillet=.026, depth=.032, roll=.0034, lugs=4)
    out['sweep'] = Casting(face, [Spokes(8, ramp((.05, .0), (.09, -.06), (.14, -.185), (.19, -.245), (.25, -.255)), ramp((.06, .0150), (.12, .0125), (.19, .0110), (.25, .0140)))], fillet=.016)
    twins = [Spokes(5, ramp((.05, g * .20), (.09, g * .165), (.15, .02 + g * .180), (.25, .05 + g * .225)), ramp((.06, .0088), (.14, .0074), (.20, .0076), (.25, .0100))) for g in (-1, 1)]
    out['pair'] = Casting(face, twins, fillet=.015)
    out['clover'] = Casting(dish, [Spokes(4, ramp((.05, 0), (.25, .05)), ramp((.06, .0300), (.12, .0310), (.17, .0400), (.22, .0520)))], ring=.2085, hub=.074, fillet=.034, depth=.026, roll=.0034, deep=True, lugs=4)
    out['blade'] = Casting(level, [Spokes(7, ramp((.05, 0), (.10, .06), (.16, .22), (.21, .39), (.25, .50)), ramp((.06, .0175), (.12, .0205), (.18, .0290), (.25, .0400)))], fillet=.013, tilt=.30, roll=.0026)
    out['turbine'] = Casting(face, [Spokes(14, ramp((.05, 0), (.09, -.10), (.14, -.225), (.19, -.245), (.25, -.215)), ramp((.06, .0085), (.12, .0088), (.18, .0105), (.25, .0140)))], fillet=.010, tilt=.42, roll=.0018)
    return out


# ---- round parts --------------------------------------------------------

def turned(profile, n, crease=34, way=None):
    m = lathe(profile, (0, 0, 0), X, n, crease)
    return m if way is None else facing_out(m, way)


def facing_out(m, sign):
    """Turned parts look away from the axle, or towards it."""
    r = np.hypot(m.P[:, 1], m.P[:, 2])
    s = (m.N[:, 1] * m.P[:, 1] + m.N[:, 2] * m.P[:, 2])[r > .01].sum()
    return m if s * sign > 0 else m.flipped()


def forward(m):
    return facing(m, X)


def lip(c):
    if c.deep:
        out = [('lip', 'lip', forward(turned([(.0852, c.ring + .0030), (.0846, .2140), (.0850, .2200), (.0885, .2290), (.0965, .2378), (.1085, .2448), (.1165, .2478), (.1212, .2508), (.1236, .2545), (.1236, .2575), (.1212, .2598), (.1160, .2606)], 96)))]
        bolts = []
        for i in range(20):
            a = tau * (i + .5) / 20
            at = np.array([.0846, .2168 * np.cos(a), .2168 * np.sin(a)])
            bolts.append(lathe([(.0044, .0002), (.0042, .0024), (.0030, .0034), (-.002, .0036)], at, X, 7, 30))
        out.append(('bolts', 'nut', join([facing(b, X) for b in bolts])))
        back = .083
    else:
        e = float(c.face(np.array([c.ring]))[0])
        out = [('lip', 'lip', forward(turned([(e - .0040, c.ring + .0032), (e - .0036, .2446), (e - .0018, .2462), (e + .0020, .2478), (.1172, .2500), (.1212, .2522), (.1234, .2550), (.1234, .2577), (.1212, .2598), (.1160, .2606)], 96)))]
        back = e - .003
    # The barrel behind it, looked into through the openings, and the end of the well.
    out.append(('barrel', 'barrel', facing_out(turned([(back, c.ring + .0036), (back - .018, .2370), (.045, .2335), (.010, .2318), (-.050, .2318), (-.085, .2345), (-.110, .2400)], 72), -1)))
    out.append(('well', 'dark', forward(turned([(-.098, .001), (-.098, .120), (-.094, .238)], 40))))
    return out


def centre(c):
    e = float(c.face(np.array([.03]))[0])
    out = [('cap ring', 'cut', forward(turned([(e - .008, .0302), (e + .0020, .0302), (e + .0032, .0290), (e + .0030, .0268), (e - .001, .0262)], 40))),
           ('cap', 'dark', forward(turned([(e - .001, .0264), (e + .0022, .0246), (e + .0050, .0200), (e + .0066, .0120), (e + .0072, .0010)], 40, 60)))]
    seat, nuts = [], []
    for i in range(c.lugs):
        y, z = c.nut(i)
        at = lambda d: (d, y, z)
        seat.append(lathe([(0, .0119), (-.004, .0117), (-.016, .0110), (-.017, .0005)], at(e - .001), X, 20, 40))
        nuts.append(facing(lathe([(-.017, .0092), (-.0030, .0092), (-.0008, .0080), (0, .0046), (-.004, .0040), (-.006, .0004)], at(e + .0010), X, 6, 20), X))
    out.append(('seats', 'seat', facing(join(seat), X)))
    out.append(('nuts', 'nut', join(nuts)))
    # The name on the cap.
    out.append(('mark', 'accent', letters('S', .0165, lambda a, b: np.stack([np.full(len(a), e + .0074), b, -a], 1))))
    return out


# ---- letters ------------------------------------------------------------
# Strokes on a grid four wide and six high.
GLYPHS = {
    'I': [[(0, 0), (0, 6)]], 'N': [[(0, 0), (0, 6), (4, 0), (4, 6)]], 'L': [[(0, 6), (0, 0), (3.5, 0)]],
    'G': [[(4, 5), (3, 6), (1, 6), (0, 5), (0, 1), (1, 0), (3, 0), (4, 1), (4, 2.9), (2.3, 2.9)]],
    'J': [[(0, 1.2), (1, 0), (2, 0), (3, 1), (3, 6)]], 'A': [[(0, 0), (0, 4.4), (1.3, 6), (2.7, 6), (4, 4.4), (4, 0)], [(0, 2.2), (4, 2.2)]],
    'D': [[(0, 0), (0, 6), (2.7, 6), (4, 4.6), (4, 1.4), (2.7, 0), (0, 0)]], 'S': [[(4, 5), (3, 6), (1, 6), (0, 5), (0, 4), (1, 3), (3, 3), (4, 2), (4, 1), (3, 0), (1, 0), (0, 1)]],
    'U': [[(0, 6), (0, 1), (1, 0), (3, 0), (4, 1), (4, 6)]], 'R': [[(0, 0), (0, 6), (3, 6), (4, 5), (4, 4), (3, 3), (0, 3)], [(2, 3), (4, 0)]],
    'Y': [[(0, 6), (2, 3), (4, 6)], [(2, 3), (2, 0)]], 'E': [[(3.6, 6), (0, 6), (0, 0), (3.6, 0)], [(0, 3), (3, 3)]], '6': [[(4, 5), (3, 6), (1, 6), (0, 5), (0, 1), (1, 0), (3, 0), (4, 1), (4, 2.4), (3, 3.4), (0, 3.4)]],
    '2': [[(0, 5), (1, 6), (3, 6), (4, 5), (4, 3.8), (0, 0), (4, 0)]], '4': [[(3, 0), (3, 6), (0, 2), (4, 2)]]}
WIDE = {'I': 0, 'L': 3.5, 'J': 3, 'E': 3.6}


def stroke(line, w):
    """A flat ribbon with mitred corners."""
    p = np.asarray(line, float)
    d = unit(np.diff(p, axis=0))
    n = np.stack([-d[:, 1], d[:, 0]], 1)
    m = np.vstack([n[:1], unit(n[1:] + n[:-1]) / np.maximum(np.sqrt((1 + (n[1:] * n[:-1]).sum(1, keepdims=True)) / 2), .5), n[-1:]])
    a, b = p.copy(), p.copy()
    a[0] -= d[0] * w * .5 * 0
    P = np.vstack([a + m * w / 2, b - m * w / 2])
    k = len(p)
    i = np.arange(k - 1)
    return P, np.vstack([np.stack([i, i + k, i + 1], 1), np.stack([i + 1, i + k, i + k + 1], 1)])


def letters(text, high, place, w=1.15, gap=1.7, cut=0.):
    """A word as flat strokes. place(a, b) puts its plane on a surface; a runs along the word from its middle."""
    unit_ = high / 6
    at, P, F, n = 0., [], [], 0
    for ch in text:
        if ch == ' ':
            at += 3
            continue
        for line in GLYPHS[ch]:
            p, f = stroke(dense(np.asarray(line, float), cut, closed=False) if cut else line, w)
            P.append(p + [at, 0])
            F.append(f + n)
            n += len(p)
        at += WIDE.get(ch, 4) + gap
    P = np.vstack(P)
    P[:, 0] -= (at - gap) / 2
    P[:, 1] -= 3
    Q = place(P[:, 0] * unit_, P[:, 1] * unit_)
    return facing(smooth(Q, np.vstack(F)), X)


# ---- the brake ----------------------------------------------------------

def disc():
    face, big, small = .034, .1840, .1150
    out = [('disc', 'iron', facing_out(turned([(face - .0012, .1138), (face, small), (face, big - .0012), (face - .0012, big), (.0265, big), (.0265, big - .012)], 96, 30), 1)),
           ('disc', 'iron', facing_out(turned([(.0115, big - .012), (.0115, big), (.0050, big)], 72, 30), 1)),
           ('vents', 'black', facing_out(turned([(.0266, big - .010), (.0114, big - .010)], 48), 1)),
           ('bell', 'dark', forward(turned([(face - .008, .1150), (face - .0035, .1128), (face + .003, .1085), (face + .0115, .1040), (face + .0145, .0985), (face + .0150, .0920), (face + .0150, .030)], 72, 50)))]
    pins = []
    for i in range(10):
        a = tau * (i + .5) / 10
        pins.append(facing(lathe([(.0042, .0004), (.0040, .0040), (.0024, .0052), (-.003, .0054)], (face - .002, .1108 * np.cos(a), .1108 * np.sin(a)), X, 10, 30), X))
    out.append(('pins', 'pin', join(pins)))
    holes = []
    for i in range(32):
        for k, r in enumerate((.1255, .1425, .1595, .1755)):
            a = tau * (i + k * .27) / 32
            holes.append(facing(lathe([(0, .0002), (0, .0033)], (face + .00025, r * np.cos(a), r * np.sin(a)), X, 8), X))
    out.append(('holes', 'hole', join(holes)))
    # What is seen of a wheel from under the car.
    out.append(('back', 'black', facing(turned([(-.1000, .001), (-.1004, .2620)], 40), (-1, 0, 0))))
    return out


def calliper():
    """Six pistons, centred behind the axle (towards +z)."""
    def arc(t, r):
        return np.stack([np.zeros_like(t), r * np.sin(t), r * np.cos(t)], 1), np.stack([np.zeros_like(t), np.sin(t), np.cos(t)], 1)

    def bar(x, r, wide, high, reach, ends, corner, n=30, power=4.):
        t = np.linspace(-1, 1, n)
        s = np.sign(t) * (1 - (1 - np.abs(t)) ** 1.6)             # closer together where the ends round off
        C, out = arc(s * reach, r)
        C[:, 0] = x
        k = np.maximum(1 - np.abs(s) ** power, 0) ** (1 / power)
        k = ends + (1 - ends) * k
        return rail(C, X, out, rounded_box(wide, high, corner, 5), np.stack([.55 + .45 * k, k], 1), crease=44)
    body = [bar(.0445, .1790, .0270, .0780, .60, .30, .0095, 34, 5.), bar(-.006, .1790, .0230, .0720, .58, .30, .0085, 20, 5.)]
    # Three ribs over the disc, with the pads and pins between them.
    for a in (-.44, .0, .44):
        t = np.linspace(-.105, .105, 9) + a
        C, out = arc(t, .2050)
        C[:, 0] = .019
        body.append(rail(C, X, out, rounded_box(.072, .0200, .0070, 4), crease=44))
    out = [('calliper', 'body', join(body))]
    # The pads, and the covers over the pistons.
    t = np.linspace(-.46, .46, 14)
    C, up = arc(t, .1560)
    C[:, 0] = .0375
    out.append(('pads', 'black', rail(C, X, up, rounded_box(.0060, .0560, .0015, 2), crease=40)))
    caps = []
    for a, r in ((-.36, .0150), (0., .0165), (.36, .0150)):
        c, _ = arc(np.array([a]), .1700)
        c = c[0] + [.0572, 0, 0]
        caps.append(facing(lathe([(.0030, .0002), (.0030, r * .62), (.0018, r * .74), (.0026, r * .86), (.0016, r), (-.003, r + .0008)], c, X, 26, 32), X))
    out.append(('caps', 'body', join(caps)))
    bolts = []
    for a in (-.53, .53):
        c, _ = arc(np.array([a]), .1850)
        bolts.append(facing(lathe([(.0035, .0002), (.0035, .0040), (.0050, .0045), (.0050, .0068), (-.004, .0070)], c[0] + [.0545, 0, 0], X, 6, 20), X))
    out.append(('bolts', 'nut', join(bolts)))
    return out


def name(side):
    """The word on the calliper runs with it. A wheel on the left is a mirror image, so its letters come mirrored."""
    def place(a, b):
        a = a * side
        t, r = a / .2020, .2020 + b
        return np.stack([np.full(len(a), .0586) - np.maximum(np.abs(b) - .004, 0) * .10, r * np.sin(t), r * np.cos(t)], 1)
    return letters('SANDUR', .0115, place, w=1.25, cut=.8)


# ---- tyres --------------------------------------------------------------

def wall(kind):
    """The casing from the bead to where the tread starts, on the outer side."""
    foot = {'standard': .3372, 'gravel': .3340, 'slick': .3450}[kind]
    side = [(.1130, .2602), (.1172, .2612), (.1212, .2640), (.1232, .2678), (.1236, .2712), (.1228, .2738), (.1236, .2768), (.1262, .2830), (.1279, .2900), (.1284, .2965), (.1279, .3030), (.1268, .3080), (.1274, .3090), (.1262, .3140), (.1262 - .0040, .3200)]
    if kind == 'slick':
        return side + [(.1190, .3290), (.1145, .3370), (.1080, .3425), (.1000, .3446), (.0820, .3450), (.0400, .3450), (0, .3450)], foot
    if kind == 'gravel':
        return side + [(.1165, .3250), (.1080, .3300), (.0960, .3330), (.0800, foot), (.0400, foot), (0, foot)], foot
    return side + [(.1176, .3255), (.1110, .3310), (.1020, .3350), (.0880, .3366), (.0400, foot), (0, foot)], foot


def casing(kind):
    half, _ = wall(kind)
    p = np.asarray(half, float)
    whole = np.vstack([p[:-1], (p * [-1, 1])[::-1]])
    m = facing_out(turned(whole[::-1], 80, 40), 1)
    # How far it has to swell to close the grooves: what the turning lugs look like at speed.
    r, x = np.hypot(m.P[:, 1], m.P[:, 2]), np.abs(m.P[:, 0])
    xs, rs = SHOULDER.get(kind, ([0, 1], [0, 0]))
    top = np.where(x < .0590, crown(x), np.interp(x, xs, rs, right=0))
    m.uv = np.stack([x, np.where(r > .3180, np.maximum(top - r, 0), 0) if kind != 'slick' else 0 * r], 1) / [W, R]
    return m


# The outer lugs of both treads: how far out and how high they reach.
SHOULDER = {'standard': ([.0600, .0800, .0950, .1060, .1135, .1180], [.3442, .3437, .3420, .3382, .3325, .3262]),
            'gravel': ([.0660, .0850, .1000, .1100, .1180, .1225], [.3441, .3434, .3412, .3360, .3275, .3180])}


def crown(x):
    return R - .0016 * (np.asarray(x) / .085) ** 2


def block(top, foot, a0, a1, lean=0., inset=.0010):
    """One lug: a strip of (x, radius) points between two angles, its walls going down to the foot."""
    top = np.asarray(top, float)
    n = len(top)
    at = lambda x, r, a: np.stack([x, r * np.cos(a + lean * np.abs(x)), r * np.sin(a + lean * np.abs(x))], 1)
    x, r = top.T
    P = [at(x, r, a0), at(x, r, a1), at(x, np.full(n, foot), a0 - inset), at(x, np.full(n, foot), a1 + inset)]
    P = np.vstack(P)
    i = np.arange(n - 1)
    F = [np.stack([i, i + 1, i + n], 1), np.stack([i + 1, i + n + 1, i + n], 1),
         np.stack([i + 2 * n, i + 2 * n + 1, i], 1), np.stack([i + 2 * n + 1, i + 1, i], 1),
         np.stack([i + n, i + n + 1, i + 3 * n], 1), np.stack([i + n + 1, i + 3 * n + 1, i + 3 * n], 1)]
    for e in (0, n - 1):
        F.append(np.array([[e, e + n, e + 2 * n], [e + n, e + 3 * n, e + 2 * n]]))
    F = np.vstack(F)
    # Every face away from the middle of the lug.
    mid = P.mean(0) - unit(P.mean(0) * [0, 1, 1]) * .004
    g = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    back = (g * (P[F].mean(1) - mid)).sum(1) < 0
    F[back] = F[back][:, ::-1]
    return P, F


def tread(kind):
    _, foot = wall(kind)
    foot -= .0006
    P, F, n = [], [], 0

    def add(*a, **k):
        nonlocal n
        p, f = block(*a, **k)
        P.append(p); F.append(f + n); n += len(p)
    xs, rs = (np.array(v) for v in SHOULDER[kind])
    if kind == 'standard':
        pitch = 60
        for i in range(pitch):
            a = tau * i / pitch
            w = tau / pitch
            for x0, x1, off, cut in ((-.0535, -.0225, .30, .050), (-.0165, .0165, .0, .036), (.0225, .0535, .55, .050)):
                at = np.linspace(x0, x1, 3)
                add(np.stack([at, crown(at)], 1), foot, a + w * (off + cut), a + w * (off + 1 - cut), lean=.42)
            for s in (-1, 1):
                o = a + (.5 * w if s > 0 else 0)
                add(np.stack([s * xs, rs], 1), foot - .0135, o + w * .09, o + w * .91, lean=.42)
    else:
        pitch = 36
        for i in range(pitch):
            a, w = tau * i / pitch, tau / pitch
            for x0, x1, off, cut, lean in ((-.0580, -.0140, .0, .16, 1.1), (.0140, .0580, .5, .16, 1.1), (-.0110, .0110, .27, .24, .0)):
                at = np.linspace(x0, x1, 3)
                add(np.stack([at, crown(at)], 1), foot, a + w * (off + cut), a + w * (off + 1 - cut), lean=lean)
            for s in (-1, 1):
                o = a + (.5 * w if s > 0 else 0)
                # Every second lug reaches a little further down the wall.
                long = np.array([0, 0, 0, 0, 0, (i % 2) * .0035])
                add(np.stack([s * (xs + long * .3), rs - long], 1), foot - .0190, o + w * .15, o + w * .85, lean=1.1)
    m = smooth(np.vstack(P), np.vstack(F), 34)
    # Bare rubber on top, packed darker towards the foot.
    r = np.hypot(m.P[:, 1], m.P[:, 2])
    m.ao = np.where(np.abs(m.P[:, 0]) < .062, np.clip((r - foot) / (R - foot), .25, 1), np.clip((r - .318) / .012, .45, 1))
    return m


def sidewall(kind, side):
    """The maker's name twice round the tyre, and its size between them."""
    parts = []
    for word, high, mid in (('INGJALDSSANDUR', .0200, 0.), ('INGJALDSSANDUR', .0200, np.pi), ('RALLY 624', .0105, np.pi / 2), ('RALLY 624', .0105, -np.pi / 2)):
        def place(a, b, mid=mid):
            r = .2925 + b
            t = mid - a * side / .2925
            half, _ = wall(kind)
            h = np.asarray(half)[:15]
            x = np.interp(r, h[:, 1], h[:, 0]) + .0006
            return np.stack([x, r * np.cos(t), r * np.sin(t)], 1)
        parts.append(letters(word, high, place, w=1.2, cut=1.4))
    return join(parts)


tyres = ('standard', 'gravel', 'slick')


def build(fine=1.):
    """(label, finish, mesh). A label ends in the option it belongs to, as on a car."""
    out = []
    for style, c in castings().items():
        out.append(('casting@' + style, 'alloy', c.build(fine * (1.9 if style in ('mesh', 'turbine') else 1.45))))
        out += [(a + '@' + style, b, m) for a, b, m in lip(c) + centre(c)]
    for kind in tyres:
        out.append(('casing@' + kind, 'rubber', casing(kind)))
        if kind != 'slick':
            out.append(('lugs@' + kind, 'tread', tread(kind)))
        for side, k in ((1, 'right'), (-1, 'left')):
            out.append(('words@' + kind + ' ' + k, 'letters', sidewall(kind, side)))
    out += disc()
    out += [(a + '@calliper', b, m) for a, b, m in calliper()]
    for side, k in ((1, 'right'), (-1, 'left')):
        out.append(('name@calliper ' + k, 'letters', name(side)))
    return [('whole ' + a, b, m.compact().wound()) for a, b, m in out if len(m.F)]


def bright(parts):
    """The scenes the light is baked in: for each, all that stands in it and what is lit there."""
    of = lambda *options: [p for p in parts if p[0].partition('@')[2] in options]
    iron, brake, out = [p for p in of('') if p[1] != 'hole'], of('', 'calliper', 'calliper right', 'calliper left'), []
    for style in castings():
        out.append((of(style) + of('standard') + iron, of(style), 1.))
    for kind in tyres:
        out.append((of(kind) + of('rally'), [p for p in of(kind) if p[1] == 'rubber'], 1.))
    # The arms sweep past the brake: no pattern of theirs stays on it, only their mean shade.
    shell = [p for p in of('fork') if p[1] in ('lip', 'barrel', 'dark') and 'cap' not in p[0]]
    out.append((brake + shell, brake, .82))
    return out


if __name__ == '__main__':
    import sys, time
    # python wheel.py out.npz fork standard : one wheel to look at
    t = time.time()
    path, style, kind = sys.argv[1:4]
    data, total = {}, 0
    paint = {'alloy': 'alloy', 'lip': 'chrome', 'barrel': 'dark', 'dark': 'gloss', 'cut': 'chrome', 'nut': 'chrome', 'iron': 'dark', 'black': 'black', 'hole': 'black', 'body': 'accent',
             'letters': 'white', 'rubber': 'tyre', 'tread': 'tyre', 'accent': 'accent', 'seat': 'gloss', 'pin': 'chrome'}
    count = {}
    for i, (label, finish, m) in enumerate(build()):
        want = label.partition('@')[2]
        if want and any(w not in (style, kind, 'right', 'calliper') for w in want.split()):
            continue
        count[finish] = count.get(finish, 0) + len(m.F)
        total += len(m.F)
        mat = paint[finish]
        parts = [(mat, m.F)]
        if finish == 'alloy':
            tone = m.uv[m.F, 0]
            bright = (tone > 0).all(1)
            parts = [('chrome', m.F[bright]), ('gloss', m.F[~bright])]
        for k, (mat, F) in enumerate(parts):
            key = f'{i}{k}|{label} whole|{mat}|'
            data.update({key + 'P': m.P + [0, R, 0], key + 'N': m.N, key + 'F': F, key + 'A': m.ao})
    np.savez(path, **data)
    print(' '.join('%s %d' % kv for kv in count.items()))
    print('%d triangles, %.1f s' % (total, time.time() - t))
