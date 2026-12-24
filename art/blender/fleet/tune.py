"""The parts a tune adds: wings, scoop, pipes, rally kit. A label ends in @kit;
@-turbo is there unless the turbo is. Used by every road car."""
import numpy as np
from surf import *
from mesh import *


def foil(chord, thick, camber, n=34):
    """A closed section, nose at 0, that sags in the middle and pushes down."""
    t = np.linspace(0, 2 * np.pi, n + 1)
    x = .5 * (1 + np.cos(t))
    h = 5 * thick * (.2969 * np.sqrt(x) - .126 * x - .3516 * x ** 2 + .2843 * x ** 3 - .1015 * x ** 4) + .010 * x
    return np.stack([x * chord, (-camber * 4 * x * (1 - x) + np.where(t < np.pi, h, -h)) * chord], 1)


def plane(span, y, z, chord, thick, camber, lean, droop=0., sweep=0., taper=0., n=30):
    """A wing from tip to tip: half span, height and place of its nose at the middle."""
    loop = foil(1., thick, camber)

    def fn(u, v):
        s = 2 * v - 1
        k = u * (len(loop) - 1)
        a, b = np.interp(k, np.arange(len(loop)), loop[:, 0]), np.interp(k, np.arange(len(loop)), loop[:, 1])
        c = chord * (1 - taper * s * s)
        w = np.radians(lean)
        return np.stack([span * s, y - droop * s * s + c * (b * np.cos(w) + a * np.sin(w)), z + sweep * s * s + c * (a * np.cos(w) - b * np.sin(w))], 1)
    m = grid(fn, len(loop) - 1, n, crease=48)
    c = np.array([0, y, z])
    return m if ((m.P - c)[:, 1] * m.N[:, 1]).sum() > 0 else m.flipped()


def cheek(outline, x, thick, r=.02, tilt=0.):
    """Both faces of an end plate standing at x, leaning out by tilt."""
    p = rounded(outline, r, 7)
    low = p[:, 1].min()
    out = lambda a, b, h: np.stack([x + tilt * (b - low) + h, b, a], 1)
    inn = lambda a, b, h: np.stack([x + tilt * (b - low) - h, b, a], 1)
    return join([facing(plate(p, thick / 2, out, .0016), (1, 0, 0)), facing(plate(p, thick / 2, inn, .0016), (-1, 0, 0))])


def stalk(foot, head, chord0, chord1, thick, bow=.0):
    """A blade that carries a wing: both ends are places at mid chord."""
    t = np.linspace(0, 1, 12)
    C = np.asarray(foot, float) + (np.asarray(head, float) - foot) * t[:, None]
    C[:, 2] += bow * np.sin(np.pi * t)
    k = chord0 + (chord1 - chord0) * step(t, 0, .8)
    return rail(C, (0, 0, 1), (1, 0, 0), circle(1, 20), scale=np.stack([k / 2, np.full_like(t, thick / 2)], 1), crease=50)


def writing(span, y, z, chord, camber, lean, droop, lo=.18, hi=.70, w=.86):
    """The name of the game on top of a wing, read from behind."""
    u, v = np.meshgrid(np.linspace(0, 1, 25), np.linspace(0, 1, 5))
    u, v = u.ravel(), v.ravel()
    s, a = (2 * u - 1) * w, hi + (lo - hi) * v
    b = -camber * 4 * a * (1 - a) + .062
    c, r = chord, np.radians(lean)
    P = np.stack([span * s, y - droop * s * s + c * (b * np.cos(r) + a * np.sin(r)) + .0025, z + c * (a * np.cos(r) - b * np.sin(r))], 1)
    x = np.stack([(531 + 988 * u) / 2048, 1 - (894 - 113 * v) / 1024], 1)
    return Mesh(P, np.broadcast_to([0, 1., 0], P.shape).copy(), quads(24, 4), uv=x)


def parts(s):
    """s.perch: z where the roof ends, half width there, z of the trailing edge, how high the roof stands at (x, z)."""
    out = []
    end, tail, roof = s.perch
    y = float(roof(0, tail))
    # The blade: one plane close above the roof, on two slim blades.
    span, top, nose, chord, lean, droop = s.width / 2 - .235, y + .118, tail - .165, .245, 9., .020
    out += [('blade whole@blade', 'gloss', plane(span, top, nose, chord, .115, .055, lean, droop, .012, .10)),
            ('blade name whole@blade', 'decal', writing(span, top, nose, chord, .055, lean, droop))]
    edge = np.linspace(-1, 1, 41)
    w = np.radians(lean)
    c = chord * (1 - .10 * edge ** 2)
    C = np.stack([span * edge, top - droop * edge ** 2 + c * np.sin(w) + .004, nose + .012 * edge ** 2 + c * np.cos(w) + .001], 1)
    out.append(('blade lip whole@blade', 'accent', rail(C, (0, 1, 0), (0, 0, 1), rounded_box(.014, .0045, .002, 2))))
    z0, y0 = nose, top - droop
    plate_ = [(z0 - .055, y0 + .050), (z0 + .075, y0 + .066), (z0 + .235, y0 + .092), (z0 + .300, y0 + .084), (z0 + .282, y0 - .010), (z0 + .215, y0 - .048), (z0 + .050, y0 - .052), (z0 - .025, y0 - .020)]
    out.append(('blade cheek@blade', 'gloss', cheek(plate_, span, .011, .022, .10)))
    line = [(z0 - .040, y0 + .052), (z0 + .075, y0 + .0665), (z0 + .235, y0 + .0925), (z0 + .292, y0 + .086)]
    q = spline(line, 8)
    C = np.stack([np.full(len(q), span + .10 * .118), q[:, 1], q[:, 0]], 1)
    out.append(('blade cheek line@blade', 'accent', rail(C, (1, 0, 0), (0, 1, 0), rounded_box(.013, .005, .002, 2))))
    x = .30
    out.append(('blade stalk@blade', 'gloss', stalk((x, float(roof(x, end + .02)) - .006, end + .02), (x, top - .006, nose + .105), .150, .095, .016, .010)))
    # The big wing on swan necks that hold it from above.
    span, top, nose, chord, lean, droop = s.width / 2 - .055, y + .215, tail - .20, .270, 8., .012
    out += [('gt whole@gt', 'gloss', plane(span, top, nose, chord, .105, .060, lean, droop, 0, .06)),
            ('gt flap whole@gt', 'gloss', plane(span, top + .072, nose + .245, .120, .10, .05, 24., droop, 0, .06)),
            ('gt name whole@gt', 'decal', writing(span, top, nose, chord, .060, lean, droop, w=.62))]
    edge = np.linspace(-1, 1, 41)
    a = np.radians(24.)
    C = np.stack([span * edge, top + .072 - droop * edge ** 2 + .120 * np.sin(a) + .003, np.full_like(edge, nose + .245 + .120 * np.cos(a) + .001)], 1)
    out.append(('gt lip whole@gt', 'accent', rail(C, (0, 1, 0), (0, 0, 1), rounded_box(.011, .0045, .002, 2))))
    z0, y0 = nose, top - droop
    big = [(z0 - .070, y0 + .060), (z0 + .060, y0 + .105), (z0 + .300, y0 + .170), (z0 + .400, y0 + .165), (z0 + .385, y0 - .060), (z0 + .300, y0 - .115), (z0 + .040, y0 - .100), (z0 - .050, y0 - .040)]
    out.append(('gt cheek@gt', 'gloss', cheek(big, span, .012, .028)))
    q = spline([(z0 - .055, y0 + .066), (z0 + .060, y0 + .1055), (z0 + .300, y0 + .1705), (z0 + .388, y0 + .167)], 8)
    out.append(('gt cheek line@gt', 'accent', rail(np.stack([np.full(len(q), span), q[:, 1], q[:, 0]], 1), (1, 0, 0), (0, 1, 0), rounded_box(.0135, .006, .002, 2))))
    for k in range(3):
        q = np.array([[z0 + .10 + .075 * k, y0 + .075 + .018 * k], [z0 + .135 + .075 * k, y0 + .030 + .018 * k]])
        out.append(('gt slot@gt', 'accent', rail(np.stack([np.full(2, span + .0065), q[:, 1], q[:, 0]], 1), (0, .6, .8), (1, 0, 0), rounded_box(.010, .002, .0008, 1))))
    x = .38
    foot = np.array([x, float(roof(x, end - .03)) - .006, end - .03])
    neck = spline([(foot[2], foot[1]), (foot[2] - .015, foot[1] + .10), (nose - .055, top + .030), (nose - .010, top + .092), (nose + .060, top + .080), (nose + .115, top + .030)], 8)
    C = np.stack([np.full(len(neck), x), neck[:, 1], neck[:, 0]], 1)
    T = tangent(C)
    t = np.linspace(0, 1, len(neck))
    out.append(('gt neck@gt', 'gloss', rail(C, np.cross(T, (1, 0, 0)), (1, 0, 0), circle(1, 18), scale=np.stack([np.interp(t, [0, .35, .7, 1], [.062, .034, .026, .030]), np.full_like(t, .0075)], 1), crease=50)))
    out.append(('gt foot@gt', 'chrome', rail(foot + np.array([[0, .004, -.055], [0, .004, .055]]), (1, 0, 0), (0, 1, 0), rounded_box(.050, .010, .004, 2))))
    # The second deck: a dark lip floating over the painted one.
    reach = s.lip_line
    u = np.linspace(-1, 1, 49)
    x = u * s.lip_half
    ze = reach(x)

    def deck(a, v):
        k = 2 * v - 1
        X = k * s.lip_half * 1.01
        e = reach(X)
        loop = foil(1., .10, .02)
        i = a * (len(loop) - 1)
        c, b = np.interp(i, np.arange(len(loop)), loop[:, 0]), np.interp(i, np.arange(len(loop)), loop[:, 1])
        long, w = .185 * (1 - .22 * k ** 4), np.radians(11.)
        return np.stack([X, roof(np.abs(X), e) + .034 - .030 * k ** 6 + long * (b * np.cos(w) + (c - .55) * np.sin(w)), e - .10 + long * (c * np.cos(w) - b * np.sin(w))], 1)
    m = grid(deck, 34, 40, crease=48)
    m = m if ((m.P[:, 1] - m.P[:, 1].mean()) * m.N[:, 1]).sum() > 0 else m.flipped()
    out.append(('deck whole@lip', 'gloss', m))
    e = ze + .0835 - .185 * .22 * u ** 4
    C = np.stack([x * 1.01, roof(np.abs(x), ze) + .034 - .030 * u ** 6 + .185 * (1 - .22 * u ** 4) * .45 * np.sin(np.radians(11.)) + .001, e], 1)
    out.append(('deck line whole@lip', 'accent', rail(C, (0, 1, 0), (0, 0, 1), rounded_box(.008, .0045, .0018, 2))))
    for x in (.0, .26, .50):
        z = float(reach(x)) - .055
        if x == 0:
            continue
        out.append(('deck stand@lip', 'gloss', stalk((x, float(roof(x, z)) - .004, z), (x, float(roof(x, z)) + .030, z + .004), .070, .060, .010)))
    out += s.kit()
    return out


def places(s):
    """For the mirror image in the rear window: half span, height, middle, and where a stalk stands."""
    end, tail, roof = s.perch
    y = float(roof(0, tail))
    return {'blade': [s.width / 2 - .235, y + .125, tail - .045, [.30, float(roof(.30, end + .02)), end + .02]],
            'gt': [s.width / 2 - .055, y + .235, tail - .065, [.38, float(roof(.38, end - .03)), end - .03]]}


def lamp(c, r, way=(0, 0, -1)):
    """A round rally lamp: shell, bowl, glass and a ring of light."""
    c = np.asarray(c, float)
    return [('shell', 'gloss', lathe([(-.085, .001), (-.080, .30 * r), (-.062, .62 * r), (-.030, .90 * r), (.004, 1.0 * r), (.012, .985 * r), (.012, .93 * r), (.004, .92 * r)], c, way, 40)),
            ('bowl', 'chrome', facing(lathe([(-.045, .10 * r), (-.040, .30 * r), (-.026, .60 * r), (-.002, .92 * r)], c, way, 36), way)),
            ('bulb', 'light', facing(lathe([(-.018, .001), (-.020, .16 * r), (-.030, .24 * r)], c, way, 24), way)),
            ('halo', 'light', facing(lathe([(.0015, .90 * r), (.0035, .87 * r), (.0015, .84 * r)], c, way, 40), way)),
            ('cover', 'lens', facing(lathe([(.012, .001), (.011, .45 * r), (.006, .93 * r)], c, way, 32), way))]
