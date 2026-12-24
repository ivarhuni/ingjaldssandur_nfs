"""Surtur 900, the motorbike: a fire giant in red over black, all of it to be looked at.

Places of the hubs, the seat, the grips, the pegs, the plate, the lamps and the
two pipes are those of src/motorbike.ts: the rider sits on them.
"""
import numpy as np
import kit
from kit import *
from machine import Machine
from racers import heated, shell

X, Y, Z = V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)
R = .318                                        # both wheels
HUB, TAIL = V(0, R, -.735), V(0, R, .735)
HEAD = V(0, .991, -.404)                        # where the fork ends
UP = unit(HEAD - HUB)                           # along the fork
FORE = unit(np.cross(X, UP))                    # square to it, forwards and up
PIVOT = V(0, .371, .130)                        # the swing arm turns here
WIDE = {'front': .136, 'rear': .206}
BUDGET = (210000, 70000, 12000)
RIM = ['gutter', 'dish', 'bright', 'nut', 'accent', 'iron', 'dark', 'letter']        # the finishes of src/farm-wheel.ts
STYLES = {'fork': 5, 'mesh': 8, 'rally': 6, 'sweep': 8, 'pair': 5, 'clover': 4, 'blade': 7, 'turbine': 14}


# ---- curved panels --------------------------------------------------------

def _through(P, n, axis):
    """Points on a line through P that never overshoots, n steps in all, along an axis of the net."""
    P = np.moveaxis(np.asarray(P, float), axis, 0)
    k = len(P)
    if k == 2:
        t = np.linspace(0, 1, n + 1).reshape(-1, *[1] * (P.ndim - 1))
        return np.moveaxis(P[0] + (P[1] - P[0]) * t, 0, axis)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=-1).reshape(k - 1, -1).mean(1))]
    h = np.diff(L).reshape(-1, *[1] * (P.ndim - 1))
    d = np.diff(P, axis=0) / h
    m = np.empty_like(P)
    a, b = d[:-1], d[1:]
    w1, w2 = 2 * h[1:] + h[:-1], h[1:] + 2 * h[:-1]
    with np.errstate(divide='ignore', invalid='ignore'):
        mid = (w1 + w2) / (w1 / a + w2 / b)
    # Between the strict line and a loose one: round, but no waves.
    mid = np.where(a * b > 0, mid, 0)
    m[1:-1] = .45 * mid + .55 * (a * h[1:] + b * h[:-1]) / (h[1:] + h[:-1])
    m[0], m[-1] = 1.5 * d[0] - .5 * m[1], 1.5 * d[-1] - .5 * m[-2]
    s = np.linspace(0, L[-1], n + 1)
    i = np.clip(np.searchsorted(L, s, side='right') - 1, 0, k - 2)
    t = ((s - L[i]) / (L[i + 1] - L[i])).reshape(-1, *[1] * (P.ndim - 1))
    H = h[i]
    Q = (1 + 2 * t) * (1 - t) ** 2 * P[i] + t * (1 - t) ** 2 * H * m[i] + t * t * (3 - 2 * t) * P[i + 1] + t * t * (t - 1) * H * m[i + 1]
    return np.moveaxis(Q, 0, axis)


def panel(net, nu, nv, out, thick=.0028, hem=(1, 1, 1, 1), wear=.3, middle=False, inside=True, bow=0.):
    """A smooth sheet through a net of points net[v][u]. out: which way its good side looks."""
    nu, nv = seg(nu, 2), seg(nv, 2)
    P = _through(_through(np.asarray(net, float), nu, 1), nv, 0)
    if bow:
        # A flat middle looks pressed in: let it swell a little.
        u, v = np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1)
        P = P + np.asarray(out, float) * bow * (np.sin(np.pi * u)[None, :, None] * np.sin(np.pi * v)[:, None, None])
    P = P.reshape(-1, 3)
    if (smooth(P, quads(nu, nv), None).N * np.asarray(out, float)).sum() < 0:
        P = P.reshape(nv + 1, nu + 1, 3)[:, ::-1].reshape(-1, 3)
        hem = (hem[1], hem[0], hem[2], hem[3])
    m = hemmed(P, nu, nv, thick, hem, 0, None, inside, wear)
    if middle:
        on = np.abs(m.P[:, 0]) < 1e-5
        m.N[on, 0] = 0
        m.N[on] = unit(m.N[on])
    return m


def edge(net, row, n):
    """The line a panel ends in."""
    return _through(np.asarray(net, float)[row], n, 0)


def hoop(section, at=(0, 0, 0), axis=(1, 0, 0), n=48, crease=35, wear=0.):
    """A closed section (along, radius) all the way round: a ring with a hole."""
    q = np.asarray(section, float)
    x, y = q.T
    if (x * np.roll(y, -1) - np.roll(x, -1) * y).sum() < 0:
        q = q[::-1]
    k, n = len(q), seg(n, 8)
    a = np.linspace(0, tau, n + 1)[:-1]
    P = np.stack([np.outer(q[:, 1], np.cos(a)), np.repeat(q[:, :1], n, 1), np.outer(q[:, 1], np.sin(a))], 2).reshape(-1, 3)
    i, j = [v.ravel() for v in np.meshgrid(np.arange(n), np.arange(k))]
    A, B, C, D = j * n + i, j * n + (i + 1) % n, (j + 1) % k * n + i, (j + 1) % k * n + (i + 1) % n
    F = np.vstack([np.stack([A, B, C], 1), np.stack([B, D, C], 1)])
    vol = (P[F[:, 0]] * np.cross(P[F[:, 1]], P[F[:, 2]])).sum()
    return put(tagged(smooth(P, F if vol > 0 else F[:, ::-1], crease), wear), at, turnto(axis))


def drilled(r0, r1, thick, around, rows, hole, at=0., twist=.35):
    """A brake disc about the x axis: a ring full of round holes, both faces and the walls of the holes."""
    if kit.LEVEL:
        return hoop([(at - thick / 2, r0), (at + thick / 2, r0), (at + thick / 2, r1), (at - thick / 2, r1)], n=64)
    cells = around * 2
    P, F = [], []
    count = 0
    e = 8
    b = np.array([(-1, -1), (0, -1), (1, -1), (1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0)], float)
    ca = np.arctan2(b[:, 1], b[:, 0])
    for j in range(rows):
        lo, hi = r0 + (r1 - r0) * j / rows, r0 + (r1 - r0) * (j + 1) / rows
        for i in range(cells):
            mid = (i + .5) * tau / cells + twist * j / rows
            half = np.pi / cells
            rm = (lo + hi) / 2
            pts = np.stack([mid + b[:, 0] * half, rm + b[:, 1] * (hi - lo) / 2], 1)
            if (i + j) % 2:
                q = np.vstack([pts, [[mid, rm]]])
                f = [(k, (k + 1) % e, 8) for k in range(e)]
            else:
                q = np.vstack([pts, np.stack([mid + hole * np.cos(ca) / rm, rm + hole * np.sin(ca)], 1)])
                f = [(k, (k + 1) % e, e + k) for k in range(e)] + [((k + 1) % e, e + (k + 1) % e, e + k) for k in range(e)]
            for s in (1, -1):
                P.append(np.stack([np.full(len(q), at + s * thick / 2), q[:, 1] * np.cos(q[:, 0]), q[:, 1] * np.sin(q[:, 0])], 1))
                F.append(np.array(f)[:, ::s] + count)
                count += len(q)
            if (i + j) % 2 == 0:
                a_, b_ = count - 2 * len(q) + e, count - len(q) + e
                k = np.arange(e)
                F.append(np.vstack([np.stack([a_ + k, a_ + (k + 1) % e, b_ + k], 1), np.stack([a_ + (k + 1) % e, b_ + (k + 1) % e, b_ + k], 1)]))
    P, F = np.vstack(P), np.vstack(F)
    m = tagged(smooth(P, F, 30))
    # Faces look along the axle, whatever order they were cut in.
    face = np.abs(np.cross(m.P[m.F[:, 1]] - m.P[m.F[:, 0]], m.P[m.F[:, 2]] - m.P[m.F[:, 0]])[:, 0])
    g = np.cross(m.P[m.F[:, 1]] - m.P[m.F[:, 0]], m.P[m.F[:, 2]] - m.P[m.F[:, 0]])
    flat = face > .5 * np.linalg.norm(g, axis=1)
    side = np.sign(m.P[m.F].mean(1)[:, 0] - at)
    bad = flat & (g[:, 0] * side < 0)
    m.F[bad] = m.F[bad][:, ::-1]
    m = smooth(m.P, m.F, 30)
    rim = hoop([(at - thick / 2, r1 - 1e-4), (at + thick / 2, r1 - 1e-4), (at + thick / 2 - .0008, r1 + .0006), (at - thick / 2 + .0008, r1 + .0006)], n=96)
    return join([tagged(m, .1), rim])


def coded(m, kind):
    """Rims have a finish of their own, picked by a number (src/farm-wheel.ts)."""
    m.uv = np.stack([RIM.index(kind) + .04 + .9 * np.clip(m.uv[:, 0], 0, 1), np.zeros(len(m.P))], 1)
    return m


class Bike(Machine):

    def __init__(s):
        super().__init__()
        s.measure = {'hub': HUB.tolist(), 'head': HEAD.tolist(), 'pivot': PIVOT.tolist(), 'tail': TAIL.tolist()}
        s.reach = .30
        s.ghosts, s.apart = [], []
        s.nose()
        s.flanks()
        s.belly()
        s.tank()
        s.seat()
        s.tail()
        s.frame()
        s.rocks = True
        s.engine()
        s.rocks = False
        s.cooling()
        s.pipes()
        s.fork()
        s.bars()
        s.arm()
        s.feet()
        s.wings()
        s.kits()
        s.wheels()

    # ---- bodywork -------------------------------------------------------

    def nose(s):
        lamp = lambda t, v: V(.164 * t, .816 - .006 * t * t + (.04 - .008 * t * t) * v, -.92 + .077 * t ** 4)
        ts = (0, .33, .66, .985)
        brow = [lamp(t, 1) + [0, .007, -.005 + .003 * t] for t in ts]
        top = [brow, [(0, .884, -.872), (.060, .886, -.866), (.124, .883, -.842), (.192, .872, -.776)],
               [(0, .903, -.800), (.068, .901, -.790), (.138, .899, -.760), (.207, .893, -.700)]]
        s.add('cowl', 'paint', panel(top, 14, 10, (0, 1, -.4), middle=True), True)
        # The spine of the nose, a raised blade in the second colour.
        s.add('spine', 'accent', panel([[(0, .8655, -.9265), (.012, .865, -.9265), (.020, .862, -.9255)], [(0, .890, -.8735), (.017, .8895, -.8725), (.030, .885, -.8705)], [(0, .909, -.801), (.022, .908, -.800), (.040, .901, -.797)]], 6, 8, (0, 1, -.4), .004, middle=True), True)
        # Shoulders beside the screen.
        shoulder = [[(.138, .899, -.760), (.172, .898, -.735), (.207, .893, -.700)], [(.150, .915, -.700), (.186, .914, -.672), (.217, .903, -.640)],
                    [(.160, .928, -.620), (.198, .925, -.600), (.227, .911, -.575)], [(.158, .925, -.545), (.194, .921, -.525), (.225, .909, -.500)]]
        s.add('shoulder', 'paint', panel(shoulder, 8, 12, Y), True)
        # Below the lamps a jaw with the mouth that feeds the engine.
        jaw = [[lamp(t, -1) + [0, -.007, -.005 + .003 * t] for t in ts], [(0, .758, -.922), (.050, .758, -.919), (.098, .760, -.901), (.150, .762, -.846)]]
        s.add('jaw', 'paint', panel(jaw, 14, 3, (0, -.3, -1), middle=True), True)
        lip = [[(0, .727, -.900), (.050, .728, -.895), (.095, .732, -.878), (.146, .750, -.838)], [(0, .722, -.912), (.050, .723, -.907), (.097, .728, -.888), (.149, .746, -.841)], [(0, .705, -.900), (.050, .706, -.895), (.094, .712, -.877), (.144, .732, -.832)], [(0, .706, -.835), (.045, .707, -.832), (.085, .713, -.820), (.130, .732, -.790)]]
        s.add('lip', 'paint', panel(lip, 14, 9, (0, -1, -.7), .003, middle=True), True)
        s.add('mouth', 'dark', panel([[(0, .760, -.908), (.050, .760, -.904), (.098, .762, -.887), (.146, .764, -.838)], [(0, .744, -.862), (.050, .744, -.859), (.092, .747, -.844), (.135, .756, -.812)], [(0, .726, -.898), (.050, .727, -.893), (.095, .731, -.876), (.144, .749, -.834)]], 8, 4, (0, 0, -1), 0, (0, 0, 0, 0)), True)
        if kit.LEVEL == 0:
            s.add('mesh', 'black', join([rod((x + d * .015, .759, -.898 + 1.1 * x * x), (x - d * .015, .727, -.889 + 1.1 * x * x), .0010, 4, cap=False) for x in np.linspace(.006, .102, 12) for d in (1, -1)]), True)
        for k in (.028, .062, .095):
            s.add('vane', 'glossy', box((k, .743, -.890 + 1.2 * k * k), (.0028, .032, .024), .0012, 1), True)
        # The slit the lamps look out of: a black tray, its brow lit from below by the game.
        tray = [[lamp(t, 1) + [0, .004, 0] for t in ts], [lamp(t, .9) + [0, 0, .016] for t in ts], [lamp(t, -.9) + [0, 0, .016] for t in ts], [lamp(t, -1) + [0, -.004, 0] for t in ts]]
        s.add('tray', 'glossy', panel(tray, 16, 6, (0, 0, -1), 0, (0, 0, 0, 0)), True)
        s.add('tray', 'glossy', panel([[lamp(.985, 1) + [.001, .004, -.002], lamp(.985, -1) + [.001, -.004, -.002]], [lamp(.985, 1) + [-.004, 0, .02], lamp(.985, -1) + [-.004, 0, .02]]], 2, 2, (-1, 0, -1), 0, (0, 0, 0, 0)), True)
        # A dark roof over the front wheel.
        s.add('liner', 'black', panel([[(0, .722, -.862), (.045, .723, -.858), (.085, .729, -.845), (.128, .748, -.808)], [(0, .768, -.74), (.06, .768, -.735), (.12, .77, -.72), (.190, .775, -.69)], [(0, .80, -.60), (.06, .80, -.60), (.13, .79, -.58), (.205, .765, -.56)]], 8, 8, -Y, .002), True)
        # The screen stands in its rubber; its glass is drawn by the game.
        pane = lambda x, v: V(x * (.168 - .035 * v), .904 + v * .25 - .092 * x * x, -.806 + .25 * v * v + .097 * x * x)
        s.add('screen rim', 'rubber', tube([pane(x, .012) + [0, -.002, -.003] for x in np.linspace(-1, 1, 25)], .0042, 7))
        s.add('screen screw', 'gold', screws([pane(x, .09) + [0, .004, -.004] for x in (.28, .82)], (0, .5, -.86), .0062), True)

    UPPER = [
        [(.166, .852, -.846), (.207, .893, -.700), (.226, .911, -.565), (.224, .910, -.430), (.196, .892, -.315)],
        [(.171, .832, -.850), (.224, .866, -.700), (.249, .872, -.550), (.250, .852, -.400), (.222, .826, -.262)],
        [(.174, .815, -.849), (.238, .836, -.690), (.268, .822, -.520), (.268, .785, -.350), (.240, .748, -.205)],
    ]
    UNDER = [
        [(.174, .815, -.849), (.238, .836, -.690), (.268, .822, -.520), (.268, .785, -.350), (.240, .748, -.205)],
        [(.164, .782, -.846), (.222, .790, -.705), (.254, .762, -.545), (.260, .715, -.385), (.236, .676, -.215)],
        [(.151, .757, -.842), (.206, .744, -.720), (.241, .700, -.570), (.252, .650, -.420), (.232, .612, -.235)],
    ]

    def flanks(s):
        s.add('flank', 'paint', panel(s.UPPER, 34, 9, X, hem=(1, 1, 1, 0), bow=.002), True)
        s.add('flank', 'paint', panel(s.UNDER, 34, 10, X, hem=(1, 1, 0, 1), bow=-.003), True)
        # A blade in the second colour floats off the lower edge and leads the air past the knee.
        low = edge(s.UNDER, 2, 24)
        P = np.stack([low + [.004, -.006, 0], low + np.linspace(0, 1, 25)[:, None] * [.006, 0, 0] + [.010, -.030, .004], low + [-.004, -.046, .010]])
        s.add('blade', 'accent', panel(P[:, ::3], 26, 6, X, .0035), True)
        # The name, laid on the metal.
        net = np.asarray(s.UNDER, float)
        L = _through(_through(net, 60, 1), 20, 0)
        lay = lambda u, v: L[np.clip((v * 20).astype(int), 0, 20), np.clip((u * 60).astype(int), 0, 60)]
        nu, nv = 24, 5
        u, v = [q.ravel() for q in np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1))]
        for g in (1, -1):
            # Behind the winglet, or its blade covers the first letter.
            a = .345 + .545 * u
            f = lambda U, W: _at(L, U, W)
            Pp = f(a, .21 + .57 * v)
            m = smooth(Pp, quads(nu, nv), None)
            if m.N[:, 0].sum() < 0:
                m = smooth(Pp, quads(nu, nv, True), None)
            Pp = Pp + m.N * .0016
            uv = np.stack([1 - u if g > 0 else u, .75 - .50 * v], 1)
            F = m.F
            if g < 0:
                Pp, N, F = Pp * [-1, 1, 1], m.N * [-1, 1, 1], F[:, ::-1]
            else:
                N = m.N
            # Read from the right, the nose is on the right.
            s.add('name', 'decal', Mesh(Pp, N, F, None, uv))
        # Inside of the fairing, and quarter-turn screws with their washers.
        for q in ((.10, .30, 0), (.52, .20, 0), (.93, .42, 0), (.90, .85, 1)):
            net_ = _through(_through(np.asarray(s.UNDER if q[2] else s.UPPER, float), 60, 1), 20, 0)
            p, n_ = _at(net_, np.array([q[0], q[0] + .01, q[0]]), np.array([q[1], q[1], q[1] + .04])), None
            n_ = unit(np.cross(p[1] - p[0], p[2] - p[0]))
            n_ = n_ if n_[0] > 0 else -n_
            s.add('fastener', 'glossy', turn([(-.001, .0098), (.0012, .0092), (.0016, .0070)], p[0], n_, 14), True)
            s.add('fastener', 'gold', screw(p[0] + n_ * .0006, n_, .0066), True)

    LOWER = [
        [(.224, .700, -.612), (.239, .662, -.500), (.243, .628, -.380), (.228, .596, -.270), (.212, .586, -.185)],
        [(.224, .600, -.545), (.241, .562, -.450), (.244, .532, -.340), (.232, .508, -.240), (.216, .494, -.160)],
        [(.216, .450, -.470), (.231, .418, -.390), (.233, .392, -.280), (.224, .364, -.150), (.214, .344, -.030)],
    ]
    KEEL = [
        [(.216, .450, -.470), (.231, .418, -.390), (.233, .392, -.280), (.224, .364, -.150), (.214, .344, -.030)],
        [(.188, .300, -.425), (.202, .274, -.340), (.204, .254, -.200), (.196, .243, -.020), (.182, .243, .165)],
        [(.090, .178, -.385), (.104, .158, -.290), (.108, .148, -.140), (.102, .150, .050), (.088, .174, .245)],
        [(0, .169, -.378), (0, .150, -.284), (0, .141, -.140), (0, .144, .050), (0, .168, .252)],
    ]

    def belly(s):
        s.add('lower', 'paint', panel(s.LOWER, 26, 12, X, hem=(1, 1, 1, 0), bow=.002), True)
        s.add('keel', 'carbon', panel(s.KEEL, 26, 14, (.4, -1, 0), hem=(1, 1, 0, 0), middle=True), True)
        # Three gills with a lip each, and the dark behind them.
        L = _through(_through(np.asarray(s.LOWER, float), 60, 1), 20, 0)
        for i in range(3):
            u = .36 + .155 * i
            v = np.linspace(.16, .80, 9)
            a = _at(L, u + .10 * v, v)
            b = _at(L, u + .05 + .10 * v, v)
            s.add('gill', 'dark', panel([a + [.0012, 0, 0], b + [.0012, 0, 0]], 8, 1, X, 0, (0, 0, 0, 0)), True)
            t = np.sin(np.pi * np.linspace(0, 1, 9))[:, None]
            s.add('gill', 'paint', panel([a + [.0005, 0, 0], a * .55 + b * .45 + X * (.004 + .011 * t), b * .94 + a * .06 + X * (.005 + .015 * t)], 8, 5, X, .002), True)
        # The front edge is closed towards the wheel.
        e0, e1 = edge(np.swapaxes(s.LOWER, 0, 1), 0, 10), edge(np.swapaxes(s.KEEL, 0, 1), 0, 10)
        for e in (e0, e1):
            s.add('lower lip', 'black', panel([e + [-.002, 0, .001], e + [-.030, .0, .022]], 10, 2, -Z, .002), True)
        s.add('drain', 'gold', bolt((.05, .147, .03), -Y, .009), True)

    def tank(s):
        T = [[(-.385, *p) for p in ((0, .868), (.060, .872), (.112, .862), (.140, .825), (.138, .770), (.130, .725))],
             [(-.300, *p) for p in ((0, .926), (.058, .931), (.122, .916), (.166, .868), (.160, .790), (.142, .722))],
             [(-.180, *p) for p in ((0, .929), (.056, .934), (.124, .915), (.172, .862), (.148, .785), (.132, .718))],
             [(-.060, *p) for p in ((0, .905), (.052, .908), (.110, .886), (.150, .838), (.118, .775), (.116, .716))],
             [(.040, *p) for p in ((0, .862), (.048, .862), (.092, .845), (.118, .812), (.104, .765), (.106, .715))],
             [(.105, *p) for p in ((0, .815), (.044, .815), (.082, .805), (.100, .785), (.098, .750), (.100, .714))]]
        net = np.array([[(x, y, z) for z, x, y in row] for row in T])
        s.add('tank', 'paint', panel(net[:, :4], 16, 26, Y, hem=(0, 0, 1, 1), middle=True), True)
        s.add('tank', 'paint', panel(net[:, 3:], 9, 26, X, hem=(0, 1, 1, 1)), True)
        # Rubber where the knees hold on.
        L = _through(_through(net[:, 3:], 20, 1), 60, 0)
        pad = lambda a, b: _at(np.swapaxes(L, 0, 1), a, b)
        g = [[pad(np.array([u]), np.array([v]))[0] for u in np.linspace(.44, .84, 8)] for v in (.26, .50, .76)]
        s.add('knee pad', 'rubber', panel(np.array(g) + [.0022, 0, 0], 12, 7, X, .003), True)
        for v in np.linspace(.34, .68, 4):
            s.add('knee pad', 'rubber', tube([pad(np.array([u]), np.array([v]))[0] + [.0045, 0, 0] for u in np.linspace(.48, .80, 7)], .0016, 5), True)
        # The cap: seven screws in a turned ring, a lid with a key's slot.
        c, n = V(0, .9305, -.205), unit(V(0, 1, .03))
        s.add('cap', 'polished', hoop([(-.004, .034), (-.004, .050), (.002, .051), (.0055, .048), (.0055, .036), (.002, .034)], c, n, 40))
        s.add('cap', 'glossy', turn([(0, .0345), (.0062, .0335), (.0078, .030), (.0085, 0)], c, n, 36))
        s.add('cap', 'steel', join([bolts(ring(c + n * .0052, n, .043, 7), n, .0045, washer=False), box(c + n * .0088, (.020, .003, .007), .001, 1, turnto(n))]))
        # The front end of the tank: a black collar round the lock.
        s.add('collar', 'crackle', panel([[(0, .880, -.383), (.06, .883, -.383), (.118, .870, -.383)], [(0, .868, -.425), (.055, .868, -.422), (.10, .855, -.415)], [(0, .80, -.445), (.05, .80, -.44), (.09, .79, -.43)]], 10, 6, (0, 1, -1), .003, middle=True), True)

    def seat(s):
        rows = [(.072, (0, .808), (.070, .805), (.099, .787), (.104, .752)), (.200, (0, .799), (.085, .797), (.128, .781), (.136, .745)),
                (.320, (0, .806), (.100, .805), (.152, .790), (.160, .752)), (.420, (0, .842), (.105, .841), (.152, .822), (.160, .776)), (.462, (0, .880), (.098, .878), (.140, .856), (.150, .806))]
        net = np.array([[(x, y, z) for x, y in row] for z, *row in rows])
        m = panel(net, 14, 22, Y, .004, (0, 1, 1, 1), middle=True)
        s.add('seat', 'vinyl', worn(m, lambda P, N: .22 * np.exp(-(((P[:, 2] - .26) / .09) ** 2)) * (N[:, 1] > .5)), True)
        # Welts, and a double row of stitches.
        L = _through(_through(net, 30, 1), 60, 0)
        for v in (.24, .42, .60, .78):
            s.add('welt', 'vinyl', tube([_at(L, np.array([u]), np.array([v + .05 * u]))[0] + [0, .0015, 0] for u in np.linspace(0, .80, 9)], .0028, 6), True)
        if kit.LEVEL == 0:
            for off in (.70, .735):
                line = [_at(L, np.array([off]), np.array([v]))[0] for v in np.linspace(.06, .94, 47)]
                s.add('stitch', 'scarlet', join([rod(a * .8 + b * .2 + [.0006, .0012, 0], a * .2 + b * .8 + [.0006, .0012, 0], .0009, 4, cap=False) for a, b in zip(line, line[1:])]), True)

    HUMP = [
        [(0, .876, .440), (.070, .886, .442), (.118, .873, .444), (.151, .835, .446)],
        [(0, .945, .560), (.060, .952, .560), (.110, .936, .560), (.149, .886, .560)],
        [(0, .974, .700), (.052, .980, .700), (.102, .964, .700), (.143, .916, .700)],
        [(0, .988, .850), (.048, .991, .845), (.096, .984, .830), (.134, .953, .812)],
        [(0, .988, .955), (.050, .988, .946), (.096, .985, .920), (.126, .970, .893)],
    ]
    SIDE = [
        [(.151, .835, .446), (.149, .886, .560), (.143, .916, .700), (.134, .953, .812), (.126, .970, .893)],
        [(.156, .806, .448), (.153, .856, .560), (.143, .893, .700), (.133, .931, .812), (.125, .953, .893)],
        [(.146, .782, .452), (.140, .838, .560), (.128, .880, .700), (.120, .915, .812), (.116, .935, .893)],
    ]

    def tail(s):
        s.add('hump', 'paint', panel(s.HUMP, 14, 24, Y, hem=(0, 0, 1, 1), middle=True), True)
        s.add('tail side', 'paint', panel(s.SIDE, 24, 7, X, hem=(1, 1, 0, 1)), True)
        s.add('hump stripe', 'accent', panel([[(0, .880, .438), (.016, .882, .438), (.030, .882, .439)], [(0, .949, .560), (.018, .951, .560), (.034, .953, .560)], [(0, .9775, .700), (.018, .979, .700), (.034, .981, .700)], [(0, .991, .850), (.016, .992, .850), (.031, .993, .848)]], 5, 20, Y, .003, middle=True), True)
        # Under the tail: a black tray, open at the end for the lamps.
        s.add('undertail', 'crackle', panel([[(0, .770, .452), (.08, .772, .452), (.144, .782, .452)], [(0, .838, .560), (.08, .836, .560), (.139, .838, .560)], [(0, .884, .700), (.07, .880, .700), (.127, .880, .700)], [(0, .918, .830), (.06, .915, .820), (.119, .915, .812)], [(0, .934, .945), (.055, .934, .932), (.115, .935, .893)]], 10, 18, -Y, .003, middle=True), True)
        s.add('lamp tray', 'glossy', panel([[(0, .985, .944), (.05, .985, .935), (.095, .982, .908), (.124, .968, .884)], [(0, .962, .922), (.05, .962, .914), (.092, .961, .892), (.118, .956, .872)], [(0, .937, .940), (.055, .937, .927), (.095, .937, .905), (.114, .938, .888)]], 10, 6, Z, 0, (0, 0, 0, 0)), True)
        # Covers under the seat, their edge folded out, with a net of holes to breathe through.
        net = [[(.112, .748, .098), (.146, .744, .250), (.158, .768, .380), (.154, .806, .490), (.144, .834, .600)],
               [(.128, .692, .110), (.158, .696, .255), (.166, .728, .385), (.158, .778, .495), (.143, .826, .605)],
               [(.120, .640, .128), (.142, .652, .262), (.150, .690, .385), (.144, .752, .500), (.132, .818, .612)]]
        s.add('side cover', 'paint', panel(net, 26, 8, X, .003), True)
        L = _through(_through(np.asarray(net, float), 60, 1), 20, 0)
        for i in range(4):
            u = .30 + .10 * i
            a, b = _at(L, np.linspace(u, u + .055, 6), np.linspace(.70, .24, 6)), _at(L, np.linspace(u + .045, u + .10, 6), np.linspace(.70, .24, 6))
            s.add('side vent', 'dark', panel([a + [.0014, 0, 0], b + [.0014, 0, 0]], 5, 1, X, 0, (0, 0, 0, 0)), True)
        # What carries the plate and the turn signals.
        s.add('hanger', 'black', join([bar([(.030, .925, .872), (.034, .880, .930), (.034, .815, .962)], rounded([(-.006, -.010), (.006, -.010), (.006, .010), (-.006, .010)], .003, 3), X),
                                       bar([(.055, .918, .868), (.112, .900, .905), (.160, .874, .934)], rounded([(-.007, -.0045), (.007, -.0045), (.007, .0045), (-.007, .0045)], .003, 3), Y)]), True)
        s.add('hanger', 'black', box((0, .784, .966), (.262, .10, .008), .003, 1))
        s.add('plate lamp', 'black', box((0, .866, .972), (.060, .014, .030), .004, 2))
        s.add('plate bolt', 'zinc', bolts([(.122, .740, .977), (.122, .828, .977)], Z, .006), True)

    # ---- what carries her ----------------------------------------------

    def frame(s):
        line = path([(.052, .842, -.430), (.112, .800, -.360), (.158, .715, -.250), (.160, .600, -.060), (.146, .480, .075), (.138, .345, .140)], [0, .10, .16, .22, .14, 0], 8)
        k = np.linspace(0, 1, len(line))
        q = rounded([(-.013, -.040), (.013, -.040), (.013, .040), (-.013, .040)], .008, 5)
        s.add('spar', 'silver', worn(bar(line, q, X, np.stack([np.ones(len(k)), 1.05 - .18 * np.sin(np.pi * k)], 1)), .1), True)
        # A hollow pressed along it.
        mid = line[3:-3]
        s.add('spar', 'black', bar(mid + [.0095, 0, 0], rounded([(-.004, -.021), (.004, -.021), (.004, .021), (-.004, .021)], .003, 3), X, np.stack([np.ones(len(mid)), .55 + .45 * np.sin(np.pi * np.linspace(0, 1, len(mid)))], 1)), True)
        c = Casting(.0052, .13)
        c.add(drum(HEAD - UP * .035 - FORE * .02 + [0, 0, .03], HEAD - UP * .205 - FORE * .02 + [0, 0, .03], .036))
        c.both(lambda g: pill((g * .030, .885, -.425), (g * .085, .820, -.385), .030, .034), .03)
        s.add('headstock', 'silver', c.mesh())
        c = Casting(.005, .13)
        c.add(slab([(.075, .455), (.190, .470), (.205, .400), (.185, .325), (.120, .300), (.085, .335)], (.140, 0, 0), Z, Y, -.014, .014, .006))
        c.add(drum((.122, *PIVOT[1:]), (.164, *PIVOT[1:]), .036), .010)
        c.cut(drum((.150, .425, .165), (.18, .425, .165), .016), .004)
        s.add('pivot plate', 'silver', c.mesh(), True)
        s.add('pivot plate', 'steel', join([bolt((.164, *PIVOT[1:]), X, .021, False), bolts([(.154, .452, .115), (.154, .330, .165)], X, .0105)]), True)
        s.add('subframe', 'black', join([tube([(.150, .590, -.035), (.136, .690, .10), (.122, .772, .44), (.080, .870, .72)], .0105, 9, .06), tube([(.138, .490, .16), (.130, .600, .26), (.118, .765, .46)], .0095, 9, .05)]), True)
        # Spring and damper lean between arm and frame.
        a, b = V(0, .352, .245), V(0, .640, .172)
        t = unit(b - a)
        s.add('shock', 'scarlet', spring(a + t * .075, b - t * .045, .0335, .0052, 7, 8))
        s.add('shock', 'polished', join([rod(a, a + t * .15, .009, 12), rod(b - t * .16, b, .0235, 20), turn([(0, .036), (.010, .038), (.014, .030)], b - t * .046, t, 26)]))
        s.add('shock', 'gold', join([rod(b + V(.030, -.045, .038), b + V(.030, -.155, .066), .0165, 18), turn([(0, .037), (.007, .037)], a + t * .070, t, 26)]))

    def engine(s):
        c = Casting(.0060, .11)
        # Cases, split along the shafts, the block leaning into the wind.
        c.add(block((0, .345, -.045), (.300, .205, .330), .045))
        c.add(block((0, .372, .085), (.262, .130, .110), .035), .03)
        F = unit(V(0, .90, -.44))
        G = np.stack([X, F, np.cross(X, F)], 1)
        c.add(block(V(0, .500, -.150), (.332, .200, .165), .022, G), .02)
        c.add(block(V(0, .402, -.045), (.306, .018, .345), .006), .008)
        for z in (-.16, -.08, .0, .07):
            c.both(lambda g: block((g * .148, .330, z), (.014, .16, .010), .004), .010)
        s.add('cases', 'cast', oiled(c.mesh(), lambda P, N: .3 * step(P[:, 1], .34, .24)))
        for k in np.linspace(-.055, .080, 7):
            s.add('fins', 'crackle', box(V(0, .500, -.150) + F * k, (.346, .0055, .182), .002, 1, G))
        c = Casting(.0055, .12)
        c.add(block(V(0, .632, -.215), (.336, .088, .180), .018, G)).add(block(V(0, .692, -.244), (.318, .050, .150), .022, G), .010)
        for x in (-.12, -.04, .04, .12):
            c.add(drum(V(x, .585, -.270), V(x, .568, -.305), .027), .012)
        s.add('head', 'crackle', c.mesh())
        s.add('head bolts', 'gold', bolts([V(.150, .700, -.248) + G[:, 2] * z for z in (-.055, 0, .055)], F, .008), True)
        # Covers: the clutch on the right, the generator on the left. Both say how big she is.
        for g, (y, z, r) in ((1, (.362, -.030, .098)), (-1, (.368, -.085, .082))):
            o = V(g * .146, y, z)
            ax = V(g, 0, 0)
            s.add('cover', 'crackle', turn([(0, r), (.018, r), (.024, r - .004), (.030, r - .016), (.032, r * .62), (.029, r * .58), (.029, 0)], o, ax, 48))
            s.add('cover', 'gold', hoop([(.0305, r * .62), (.0305, r * .575), (.0345, r * .59), (.0345, r * .61)], o, ax, 44))
            s.add('cover bolts', 'zinc', bolts(ring(o + ax * .021, ax, r - .008, 9, .2), ax, .0066))
            fr = plane(o + ax * .029, (0, 0, -g), Y)
            s.add('cover letters', 'polished', letters('900', .036, fr, .003, .0005, 'barlow-condensed/files/barlow-condensed-latin-800-italic.woff', 1.1, .2, 2))
        c = Casting(.005, .14)
        c.add(slab([(.050, .425), (.130, .435), (.148, .380), (.132, .318), (.060, .305), (.040, .350)], (.150, 0, 0), Z, Y, -.012, .020, .008))
        s.add('sprocket cover', 'crackle', c.mesh())
        s.add('sprocket cover', 'zinc', bolts([(.170, y, z) for y, z in ((.415, .062), (.420, .124), (.322, .070), (.328, .122))], X, .0066))
        s.add('water pump', 'silver', join([turn([(0, .040), (.012, .040), (.026, .030), (.034, .016), (.036, 0)], (-.150, .325, .062), -X, 28), tube([(-.176, .332, .040), (-.205, .350, -.020), (-.200, .420, -.150), (-.175, .455, -.300)], .013, 12, .06)]))
        s.add('sump', 'cast', box((0, .232, -.03), (.20, .055, .26), .020, 2))
        s.add('oil filter', 'black', turn([(0, .034), (.01, .036), (.075, .036), (.085, .028), (.086, 0)], (.05, .280, -.205), -Z, 24))
        # Plug leads and coils show between spar and tank.
        for x in (-.12, -.04, .04, .12):
            s.add('coil', 'black', join([rod(V(x, .712, -.252), V(x, .752, -.272), .013, 12), box(V(x, .758, -.276), (.030, .014, .036), .004, 1, G)]))

    def cooling(s):
        """A bent radiator behind the front wheel, and the oil cooler under it."""
        for y0, y1, z, wide, deep in ((.425, .668, -.352, .182, .030), (.330, .400, -.350, .120, .026)):
            bend = lambda x: z + .055 * (x / .18) ** 2 * -1.
            xs = np.linspace(-wide, wide, 2 * seg(8) + 1)
            for x0, x1 in zip(xs, xs[1:]):
                a = np.arctan2(bend(x1) - bend(x0), x1 - x0)
                s.add('core', 'dark', box(((x0 + x1) / 2, (y0 + y1) / 2, (bend(x0) + bend(x1)) / 2), (x1 - x0 + .001, y1 - y0, deep * .7), .0005, 0, euler(0, -a, 0)))
            if kit.LEVEL == 0:
                fins = np.arange(-wide + .004, wide, .0065)
                s.add('fins', 'alloy', join([box((x, (y0 + y1) / 2, bend(x) - deep * .36), (.0009, y1 - y0 - .004, .003), .0002, 0) for x in fins]))
                s.add('tubes', 'alloy', join([bar([(x, y, bend(x) - deep * .40) for x in xs], rect(.0025, .0022), Y, cap=False) for y in np.arange(y0 + .010, y1, .013)]))
            for x in (wide, -wide):
                s.add('radiator', 'black', box((x + np.sign(x) * .009, (y0 + y1) / 2, bend(wide)), (.022, y1 - y0 + .008, deep + .006), .006, 2))
            s.add('radiator', 'black', join([bar([(x, y, bend(x)) for x in xs], rounded([(-.004, -deep / 2), (.004, -deep / 2), (.004, deep / 2), (-.004, deep / 2)], .002, 2), Y) for y in (y0, y1)]))
        s.add('radiator cap', 'zinc', turn([(0, .017), (.010, .018), (.014, .012), (.015, 0)], (.150, .672, -.385), Y, 20))
        s.add('hose', 'rubber', tube([(.185, .640, -.372), (.205, .625, -.300), (.172, .600, -.215)], .0135, 12, .04), True)
        s.add('hose clips', 'zinc', clamp((.193, .634, -.345), (.4, -.25, .9), .0138), True)

    def pipes(s):
        """Four from the head, one under the belly, two up to the tail."""
        for i, x in enumerate((-.12, -.04, .04, .12)):
            line = path([(x, .568, -.305), (x, .548, -.338), (x * .92, .350, -.318), (x * .70, .235, -.235), (x * .42, .205, -.085)], [0, .03, .10, .10, 0], 8)
            s.add('header', 'blued', heated(tube(line, .0195, 18), line, .95, .35))
            s.add('header', 'zinc', turn([(0, .029), (.007, .029), (.007, .022)], (x, .570, -.301), (0, -.55, -.85), 20))
        s.add('collector', 'blued', oiled(tube([(0, .205, -.10), (0, .200, .04), (0, .205, .12)], .042, 24, scale=lambda t: np.stack([1.35 - .35 * t, .75 + .25 * t], 1)), .30))
        up = [(.077 * t0, .205, -.02 + .09 * t0) for t0 in (0,)]
        t = np.linspace(0, 1, 22)
        line = np.stack([.020 + .143 * np.sin(t * 1.61), .205 + .246 * t ** 4, .06 + .492 * t], 1)
        s.add('link pipe', 'blued', heated(tube(line, .0265, 20), line, .55, .08), True)
        # Silencers of bare titanium, blue where they begin, a carbon end with a cut mouth.
        o, d = V(.163, .451, .552), V(0, .136, .341)
        L = np.linalg.norm(d)
        ax = d / L
        e1 = X
        e2 = np.cross(ax, e1)
        tri = rounded([(-.050, .034), (-.040, -.050), (.040, -.050), (.050, .034), (.020, .056), (-.020, .056)], .026, 7)
        def can(ts, sc, mat, **k):
            C = np.array([o + d * q for q in ts])
            m = bar(C, tri, X, np.repeat(np.array(sc)[:, None], 2, 1), **k)
            return s.add('silencer', mat, m, True)
        ts = np.linspace(.0, .80, 9)
        m = bar(np.array([o + d * q for q in ts]), tri, X, np.repeat(np.array([.55, .86, 1, 1, 1, 1, 1, 1, 1.])[:, None], 2, 1))
        h = ((m.P - o) @ ax) / L
        m.uv[:, 1] = np.clip(.62 - 1.9 * h, .0, 1)
        s.add('silencer', 'blued', m, True)
        s.add('silencer', 'carbon', bar(np.array([o + d * q for q in (.80, .802, .95, .985, 1.)]), tri, X, np.repeat(np.array([.98, 1.045, 1.045, .98, .86])[:, None], 2, 1)), True)
        for q in (.17, .775):
            s.add('silencer', 'polished', bar(np.array([o + d * (q + .012 * k) for k in (-1, -.8, .8, 1)]), tri, X, np.repeat(np.array([1.0, 1.035, 1.035, 1.0])[:, None], 2, 1)), True)
        tip = o + d
        s.add('silencer', 'blued', oiled(shell([(-.020, .0355), (.006, .0365), (.012, .0355)], [(.012, .0325), (-.05, .0315)], tip, ax, 32), .30), True)
        s.add('silencer', 'dark', turn([(-.050, .0318), (-.050, 0)], tip, ax, 24, open_=True), True)
        s.add('rivets', 'steel', join([screw(o + d * .785 + (e1 * np.cos(a) * .052 + e2 * np.sin(a) * .050) + ax * 0, unit(e1 * np.cos(a) + e2 * np.sin(a)), .0035) for a in np.arange(12) * tau / 12]), True)
        # The strap to the frame and the shield by the heel.
        s.add('can strap', 'silver', join([bar(path([(.158, .548, .655), (.146, .640, .575), (.128, .750, .470)], [0, .08, 0], 5), rounded([(-.003, -.013), (.003, -.013), (.003, .013), (-.003, .013)], .0025, 2), X), bolt((.1605, .560, .645), X, .009), bolt((.133, .738, .482), X, .009)]), True)
        s.add('heel shield', 'carbon', panel([[(.205, .330, .270), (.206, .400, .262), (.196, .470, .255)], [(.214, .345, .345), (.216, .420, .345), (.204, .500, .345)], [(.216, .395, .430), (.219, .450, .440), (.212, .520, .455)]], 8, 9, X, .003), True)

    # ---- the front end ---------------------------------------------------

    def fork(s):
        """head turns with the bars, slider stays with the wheel: between them the fork gives."""
        at = lambda t, x=.108, f=0.: HUB + UP * t + X * x + FORE * f
        D = np.linalg.norm(HEAD - HUB)
        Rr = np.stack([X, UP, np.cross(X, UP)], 1)
        s.add('outer', 'gold', turn([(.235, .0262), (.238, .0285), (.262, .0285), (.268, .0270), (.560, .0278), (.600, .0290), (D + .020, .0290), (D + .022, .0270)], at(0), UP, 28), True, live='head')
        s.add('outer', 'black', turn([(.226, .0225), (.226, .0275), (.236, .0275)], at(0), UP, 24), True, live='head')
        s.add('fork cap', 'glossy', turn([(D + .020, .0255), (D + .030, .0245), (D + .032, .016), (D + .032, 0)], at(0), UP, 24), True, live='head')
        s.add('fork cap', 'scarlet', turn([(D + .032, .011), (D + .040, .010), (D + .041, 0)], at(0), UP, 6), True, live='head')
        s.add('fork print', 'black', turn([(.300, .0274), (.300, .02755), (.350, .02765), (.350, .0275)], at(0), UP, 24), True, live='head')
        # Two bridges hold the legs, each with its slots and pinch bolts.
        for t, h, name in ((D - .010, .024, 'top yoke'), (D - .190, .034, 'bottom yoke')):
            c = Casting(.0048, .12)
            c.both(lambda g: drum(at(t - h / 2, g * .108), at(t + h / 2, g * .108), .0385))
            c.add(slab([(-.108, .036), (.108, .036), (.108, -.012), (.050, -.050), (-.050, -.050), (-.108, -.012)], HUB + UP * t, X, FORE, -h / 2, h / 2, .005), .012)
            c.both(lambda g: block(at(t, g * .108, .040), (.020, h, .020), .004, Rr), .008)
            c.cut(slab(rounded([(-.050, .018), (.050, .018), (.040, -.014), (-.040, -.014)], .010, 3), HUB + UP * t, X, FORE, h / 2 - .006, h / 2 + .02, .002), .003)
            s.add(name, 'crackle', c.mesh(), live='head')
            s.add(name, 'zinc', bolts([at(t + d, .119, .040) for d in ((-.006, .006) if h > .03 else (0,))], X, .0062), True, live='head')
        s.add('stem nut', 'gold', turn([(0, .019), (.010, .019), (.012, .012), (.012, 0)], HUB + UP * (D + .002) - FORE * .022, UP, 6), live='head')
        # The chromed leg, the foot that clasps the axle, the caliper bolted to its back.
        s.add('leg', 'chrome', rod(at(.055), at(.52), .0215, 26, cap=False), True, live='slider')
        s.add('leg', 'rust', turn([(.222, .0217), (.223, .0222), (.226, .0217)], at(0), UP, 20), True, live='slider')
        c = Casting(.0044, .14)
        c.add(drum(at(-.028), at(.090), .0265, .0275))
        c.add(drum(at(0, .078), at(0, .138), .030), .010)
        c.add(block(at(-.030, .110), (.034, .030, .040), .006, Rr), .008)
        c.add(slab([(-.010, -.030), (.115, -.030), (.120, -.052), (.100, -.066), (.075, -.050), (.050, -.050), (.024, -.066), (.0, -.052)], at(.02, .098), UP, FORE, -.010, .010, .004), .010)
        s.add('foot', 'crackle', c.mesh(), True, live='slider')
        s.add('foot', 'zinc', bolts([at(-.038, .110, .010), at(-.038, .110, -.010)], -UP, .0062), True, live='slider')
        s.add('axle', 'polished', join([rod(HUB + X * .136, HUB + X * .148, .017, 24), bolt(HUB + X * .148, X, .012, False)]), True, live='slider')
        a0 = np.arctan2(UP[2], UP[1])
        spot = lambda a, r, x: HUB + V(x, r * np.cos(a), r * np.sin(a))
        c = Casting(.0042, .15)
        for x, r_ in ((.050, .017), (.094, .019)):
            c.add(pill(spot(a0 + .42, .136, x), spot(a0 + .80, .136, x), r_ + .006), .006)
            c.add(pill(spot(a0 + .24, .134, x), spot(a0 + .98, .134, x), r_ - .002), .010)
        c.add(pill(spot(a0 + .24, .166, .072), spot(a0 + .98, .166, .072), .015), .022)
        c.cut(slab([(-.09, .06), (.09, .06), (.09, .1595), (-.09, .1595)], HUB + X * .072, V(0, np.cos(a0 + .61 + np.pi / 2), np.sin(a0 + .61 + np.pi / 2)), V(0, np.cos(a0 + .61), np.sin(a0 + .61)), -.0055, .0055, .001), .002)
        s.add('caliper', 'scarlet', c.mesh(1.2), True, live='slider')
        s.add('caliper', 'polished', join([turn([(0, .0135), (.002, .0135), (.002, .010), (.0005, .0085), (.0005, 0)], spot(a0 + a, .136, .1165), X, 20) for a in (.42, .80)]), True, live='slider')
        s.add('caliper', 'gold', join([bolts([spot(a0 + a, .172, .087) for a in (.28, .94)], V(.4, np.cos(a0 + .6), np.sin(a0 + .6)), .0065), rod(spot(a0 + .61, .163, .030), spot(a0 + .61, .163, .112), .0028, 8)]), True, live='slider')
        s.add('caliper letters', 'white', letters('SURTUR', .0085, plane(spot(a0 + .61, .158, .1125), V(0, -np.sin(a0 + .61), np.cos(a0 + .61)) * -1, V(0, np.cos(a0 + .61), np.sin(a0 + .61))), .0008, 0., space=1.05, wear=0, res=1), True, live='slider')
        s.add('brake hose', 'rubber', tube([spot(a0 + .30, .175, .088), at(.24, .070, -.050), at(.42, .080, -.052)], .0042, 7, .05), True, live='slider')
        # The mudguard and its arms.
        r = .345
        def guard(u, v):
            a = -1.02 + 1.92 * v + .10 * np.cos((u - .5) * 2 * np.pi) * (v - .4)
            b = (u - .5) * 2.62
            w = .092 - .012 * np.abs(v - .45) * 2
            rr = r - .058 * (1 - np.cos(b)) + .004 * np.exp(-((u - .5) / .06) ** 2)
            return np.stack([w * np.sin(b) / np.sin(1.31), rr * np.cos(a + a0), rr * np.sin(a + a0)], 1) + HUB
        s.add('mudguard', 'paint', skin(guard, 18, 26, .0028, out=lambda P: (P - HUB) * [.6, 1, 1]), live='slider')
        s.add('mudguard', 'carbon', panel([[HUB + V(.0905, .288 * np.cos(a + a0), .288 * np.sin(a + a0)) for a in (-.36, -.12, .12, .34)], [HUB + V(.103, .240 * np.cos(a + a0), .240 * np.sin(a + a0)) for a in (-.24, -.08, .10, .26)], [at(.165, .1125, .018), at(.165, .1135, .006), at(.165, .1135, -.006), at(.165, .1125, -.018)]], 6, 8, X, .003), True, live='slider')

    def bars(s):
        g0, g1 = V(.118, 1.000, -.402), V(.372, 1.0055, -.349)
        t = unit(g1 - g0)
        s.add('clip-on', 'crackle', join([rod(g0 + t * .012, g1 - t * .010, .0112, 16), turn([(-.012, .040), (.012, .040), (.014, .037), (.014, .029), (-.014, .029), (-.014, .037)], g0 + V(-.008, -.010, -.004), UP, 26)]), True)
        a = g1 - t * .125
        s.add('grip', 'rubber', turn([(0, .0195), (.004, .0225), (.008, .0175)] + [(.012 + .0062 * i + o, r_) for i in range(17) for o, r_ in ((0, .0160), (.002, .0172), (.0042, .0172))] + [(.118, .0165), (.120, .012)], a, t, 18, 60), True)
        s.add('bar end', 'gold', turn([(-.004, .0125), (0, .0165), (.020, .0165), (.028, .0135), (.030, .006), (.030, 0)], g1, t, 22), True)
        lever = path([a + V(-.055, .004, -.032), a + V(.0, .0, -.058), a + V(.075, -.003, -.056), a + V(.118, -.003, -.046)], [0, .03, .06, 0], 7)
        s.add('lever', 'polished', bar(lever, np.stack([np.cos(np.arange(10) * tau / 10) * .0042, np.sin(np.arange(10) * tau / 10) * .0078], 1), Y, 1 - .25 * np.linspace(0, 1, len(lever))), True)
        s.add('lever', 'crackle', join([box(a + V(-.058, .002, -.014), (.030, .026, .046), .006, 2), box(a + V(-.030, -.002, .0), (.026, .034, .036), .008, 2)]), True)
        s.add('switch', 'scarlet', box(a + V(-.028, .016, .008), (.012, .005, .008), .002, 1))
        s.add('switch', 'yellow', box((a + V(-.028, .016, .008)) * [-1, 1, 1], (.012, .005, .008), .002, 1))
        # The reservoir with its little hose, and wires that swing down behind the nose.
        q = a + V(-.064, .040, -.034)
        s.add('reservoir', 'glossy', turn([(-.022, 0), (-.022, .0165), (.0, .0185), (.012, .0195), (.018, .0185), (.019, 0)], q, Y, 24))
        s.add('reservoir', 'gold', turn([(-.018, .0172), (-.002, .0189)], q, Y, 24, open_=False))
        s.add('cable', 'rubber', join([tube([a + V(-.062, .0, -.030), a + V(-.075, .035, -.075), (.115, 1.015, -.475), (.050, .955, -.500), (.040, .860, -.450)], .0046, 7, .05), tube([a + V(-.030, -.012, -.004), (.150, .965, -.400), (.090, .930, -.440), (.050, .850, -.440)], .0040, 7, .05)]), True)
        # The dash: a slab of glass in a thin shell, on two arms.
        o = V(0, 1.026, -.470)
        Rd = euler(-.62, 0, 0)
        s.add('dash', 'crackle', box(o, (.186, .094, .020), .007, 2, Rd))
        s.add('dash', 'glossy', box(o + Rd @ V(0, 0, .0102), (.170, .078, .002), .0008, 1, Rd))
        s.add('dash arm', 'black', tube([o + Rd @ V(.070, -.030, -.008), (.095, .955, -.555), (.135, .905, -.620)], .0062, 8, .03), True)
        s.add('nose stay', 'black', join([tube([(.040, .840, -.470), (.075, .850, -.600), (.090, .868, -.760)], .0080, 9, .06), tube([(.090, .868, -.760), (-.090, .868, -.760)], .0065, 8)]), True)
        # Mirrors like blades.
        st = path([(.176, .925, -.655), (.262, 1.030, -.650), (.352, 1.098, -.630)], [0, .08, 0], 7)
        s.add('mirror arm', 'glossy', bar(st, np.stack([np.cos(np.arange(12) * tau / 12) * .0042, np.sin(np.arange(12) * tau / 12) * .0125], 1), Y, np.linspace(1.25, .8, len(st))), True)
        c, w, h = V(.402, 1.112, -.622), .078, .036
        Rm = euler(-.04, -.22, .10)
        def back(u, v):
            p, e = u * tau, v * np.pi / 2
            k = (np.abs(np.cos(p)) ** 2.8 + np.abs(np.sin(p)) ** 2.8) ** (-1 / 2.8)
            return (np.stack([w * k * np.cos(p) * np.cos(e) ** .75, h * k * np.sin(p) * np.cos(e) ** .75, .012 - .046 * np.sin(e)], 1)) @ Rm.T + c
        s.add('mirror', 'glossy', skin(back, 26, 9, 0, (0, 0, 0, 0), out=lambda P: P - (c + Rm @ V(0, 0, .02))), True)
        p = np.arange(seg(26, 8)) * tau / seg(26, 8)
        k = (np.abs(np.cos(p)) ** 2.8 + np.abs(np.sin(p)) ** 2.8) ** (-1 / 2.8)
        s.add('mirror', 'glossy', pressed(np.stack([w * k * np.cos(p), h * k * np.sin(p)], 1), .004, plane(c + Rm @ V(0, 0, .009), Rm @ X, Rm @ Y)), True)
        s.add('mirror', 'chrome', pressed(np.stack([.072 * k * np.cos(p), .0305 * k * np.sin(p)], 1), .0014, plane(c + Rm @ V(0, 0, .0128), Rm @ X, Rm @ Y), .0004), True)

    # ---- behind -----------------------------------------------------------

    def arm(s):
        """The swing arm turns about its pivot in the game, with chain, shoe and hugger."""
        a, b = PIVOT, TAIL
        c = Casting(.0056, .12)
        for g in (1, -1):
            x = g * .134
            c.add(slab([(.10, .335), (.10, .408), (.26, .415), (.44, .392), (.62, .352), (.70, .345), (.775, .343), (.775, .293), (.70, .290), (.60, .300), (.40, .318), (.24, .326)], (x, 0, 0), Z, Y, -.0125, .0125, .006))
            c.add(drum((g * .100, *a[1:]), (g * .150, *a[1:]), .036), .010)
        c.add(block((0, .370, .215), (.262, .070, .050), .016), .02)
        c.both(lambda g: slab([(.17, .400), (.24, .470), (.30, .470), (.52, .385), (.50, .372), (.29, .440), (.20, .385)], (g * .134, 0, 0), Z, Y, -.009, .009, .005), .010)
        for z in (.33, .42, .51):
            c.both(lambda g: drum((g * .1445, .357 - .05 * (z - .33), z), (g * .160, .357 - .05 * (z - .33), z), .022), .004, True)
        c.both(lambda g: slab(rounded([(.690, .306), (.760, .306), (.760, .330), (.690, .330)], .010, 3), (g * .134, 0, 0), Z, Y, -.02, .02, .001), .002, True)
        s.add('arm', 'silver', c.mesh(), live='arm')
        s.add('arm end', 'crackle', box((.1345, .318, .735), (.034, .044, .050), .006, 2), True, live='arm')
        s.add('arm end', 'polished', join([rod((.146, .318, .735), (.160, .318, .735), .0185, 26), bolt((.160, .318, .735), X, .0165, False)]), True, live='arm')
        s.add('arm end', 'zinc', join([rod((.134, .318, .762), (.134, .318, .800), .005, 8), bolt((.134, .318, .778), Z, .0085, False)]), True, live='arm')
        s.add('paddock bobbin', 'gold', turn([(0, .012), (.004, .012), (.008, .0075), (.020, .0075), (.024, .012), (.030, .012), (.031, 0)], (.146, .302, .672), X, 18), True, live='arm')
        # The rear caliper hangs under the left leg.
        c = Casting(.0044, .16)
        spot = lambda ang, r, x: TAIL + V(x, r * np.cos(ang), r * np.sin(ang))
        c.add(pill(spot(3.75, .098, -.082), spot(4.22, .098, -.082), .021)).add(pill(spot(3.75, .098, -.112), spot(4.22, .098, -.112), .019), .012).add(pill(spot(3.80, .124, -.097), spot(4.17, .124, -.097), .012), .018)
        s.add('rear caliper', 'scarlet', c.mesh(), live='arm')
        s.add('rear caliper', 'silver', bar([TAIL + V(-.112, 0, 0), spot(3.98, .070, -.112), spot(3.98, .100, -.112)], rect(.010, .030, .003), X), live='arm')
        # Chain: two runs and what goes round the sprockets.
        s.chain()
        s.add('chain guard', 'carbon', panel([[(.098, .452, .24), (.110, .462, .24), (.127, .458, .24), (.129, .436, .24)], [(.098, .470, .42), (.110, .479, .42), (.127, .474, .42), (.129, .450, .42)], [(.098, .463, .62), (.110, .471, .62), (.127, .466, .62), (.129, .440, .62)]], 8, 12, (.2, 1, 0), .0025), live='arm')
        def hug(u, v):
            an = -1.42 + 1.05 * v
            bb = (u - .5) * 2.4
            rr = .350 - .060 * (1 - np.cos(bb))
            return np.stack([.112 * np.sin(bb) / np.sin(1.2), rr * np.cos(an), rr * np.sin(an)], 1) + TAIL
        s.add('hugger', 'carbon', skin(hug, 14, 14, .003, out=lambda P: P - TAIL), live='arm')

    def chain(s):
        c0, r0, c1, r1, x = V(0, .365, .100), .036, TAIL, .1085, .113
        d = c1 - c0
        L = np.hypot(d[1], d[2])
        base = np.arctan2(d[2], d[1])
        off = np.arcsin((r1 - r0) / L)
        # Going round: up along the top, round the wheel, back underneath.
        t0, t1 = base - np.pi / 2 - off, base + np.pi / 2 + off
        P = lambda c, r, a: c + V(0, r * np.cos(a), r * np.sin(a))
        top0, top1 = P(c0, r0, t0), P(c1, r1, t0)
        low0, low1 = P(c1, r1, t1), P(c0, r0, t1)
        arc1 = [P(c1, r1, a) for a in np.linspace(t0, t1 , 40)][1:-1]
        arc0 = [P(c0, r0, a) for a in np.linspace(t1, t0 + tau, 20)][1:-1]
        line = np.vstack([[top0, top1], arc1, [low0, low1], arc0, [top0]])
        S = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
        n = 2 * int(round(S[-1] / .0159 / 2))
        at = lambda q: np.stack([np.interp(np.mod(q, S[-1]), S, line[:, k]) for k in range(3)], -1)
        pitch = S[-1] / n
        s.measure['chain'] = {'c0': c0.tolist(), 'r0': r0, 'c1': c1.tolist(), 'r1': r1, 'x': x, 'pitch': pitch, 'links': n}
        if kit.LEVEL:
            s.add('chain', 'steel', bar(np.array([at(np.array(q)) for q in np.linspace(0, S[-1], 48, endpoint=False)]) + [x, 0, 0], rect(.016, .014), X, closed=True), live='chain')
            return
        plates, pins = [], []
        eight = rounded([(-.0115, 0), (-.008, .0062), (-.001, .0040), (.001, .0040), (.008, .0062), (.0115, 0), (.008, -.0062), (.001, -.0040), (-.001, -.0040), (-.008, -.0062)], .003, 1)
        for i in range(n):
            a, b = at(np.array(i * pitch)), at(np.array((i + 1) * pitch))
            u = unit(b - a)
            w = np.cross(u, X)
            h = .0078 if i % 2 else .0058
            for g in (1, -1):
                plates.append(pressed(eight, .0014, plane((a + b) / 2 + X * (x + g * h - (.0014 if g < 0 else 0)), u, w), .0003, back=False) if g > 0 else pressed(eight, .0014, plane((a + b) / 2 + X * (x - h), w, u), .0003, back=False) if False else pressed(eight, .0014, plane((a + b) / 2 + X * (x + g * h), u * 1., w * g), .0003, back=False))
            pins.append(rod(a + X * (x - .0104), a + X * (x + .0104), .0030, 6, cap=True))
        s.add('chain', 'gold', join(plates), live='chain')
        s.add('chain', 'steel', join(pins), live='chain')

    def feet(s):
        c = Casting(.0046, .14)
        c.add(slab([(.135, .470), (.205, .475), (.215, .440), (.258, .300), (.285, .262), (.262, .240), (.232, .252), (.196, .330), (.150, .420)], (.160, 0, 0), Z, Y, -.006, .006, .003))
        c.cut(slab(rounded([(.172, .455), (.198, .455), (.226, .330), (.206, .338)], .006, 3), (.160, 0, 0), Z, Y, -.02, .02, .001), .002)
        c.add(drum((.150, .265, .254), (.186, .265, .254), .017), .006)
        s.add('rearset', 'silver', c.mesh(), True)
        s.add('rearset', 'gold', bolts([(.166, .455, .160), (.166, .458, .192)], X, .0075), True)
        s.add('peg', 'silver', turn([(0, .011), (.012, .0125)] + [(.016 + .0075 * i + o, r_) for i in range(13) for o, r_ in ((0, .0112), (.0015, .0128), (.0042, .0128), (.0057, .0112))] + [(.118, .0112), (.121, .0135), (.126, .012), (.127, 0)], (.184, .265, .254), X, 14, 40), True)
        s.add('pedal', 'polished', join([bar(path([(.178, .262, .236), (.192, .268, .180), (.205, .282, .110)], [0, .05, 0], 5), rounded([(-.004, -.008), (.004, -.008), (.004, .008), (-.004, .008)], .003, 2), X), turn([(0, .0085), (.030, .0085), (.032, .006), (.032, 0)], (.206, .283, .107), X, 14)]), True)
        s.add('pedal rod', 'zinc', join([rod((.172, .300, .225), (.150, .395, .120), .0032, 7), rod((.172, .300, .225), (.170, .312, .212), .0055, 8)]), True)

    def wings(s):
        """Blades on the nose that hold it down. Which ones is up to the garage."""
        def foil(root, tip, chord0, chord1, lift, mat, option, name='winglet', thick=.0075):
            n = 9
            f = np.concatenate([np.stack([np.linspace(0, 1, n), .5 * np.sqrt(np.linspace(0, 1, n)) * (1 - np.linspace(0, 1, n)) * 2.4], 1), np.stack([np.linspace(1, 0, n)[1:-1], -.22 * np.sqrt(np.linspace(1, 0, n)[1:-1]) * (1 - np.linspace(1, 0, n)[1:-1]) * 2.4], 1)])
            m = seg(12, 3)
            t = np.linspace(0, 1, m + 1)
            q = np.asarray(root, float) + np.outer(t, np.asarray(tip, float) - root) + np.outer(np.sin(t * np.pi / 2) ** 2, [0, lift, 0])
            ch = chord0 + (chord1 - chord0) * t
            P = np.concatenate([q[j] + np.stack([np.zeros(len(f)), f[:, 1] * thick / .5 * (1 - .3 * t[j]) - f[:, 0] * ch[j] * .10, f[:, 0] * ch[j]], 1) for j in range(m + 1)])
            k = len(f)
            i, j = [v.ravel() for v in np.meshgrid(np.arange(k), np.arange(m))]
            A, B, C, D = j * k + i, j * k + (i + 1) % k, (j + 1) * k + i, (j + 1) * k + (i + 1) % k
            F = np.vstack([np.stack([A, C, B], 1), np.stack([B, C, D], 1)])
            cap = ears(f)
            F = np.vstack([F, m * k + cap, m * k + cap[:, ::-1]][:2])
            vol = (P[F[:, 0]] * np.cross(P[F[:, 1]], P[F[:, 2]])).sum()
            s.add(name, mat, tagged(smooth(P, F if vol > 0 else F[:, ::-1], 40)), True, option)
            return q[-1], ch[-1]
        def plate(at_, ch, high, option):
            z = np.array([-.06, .15, .55, 1.0, 1.06, .95, .45, .05]) * ch
            y = np.array([-.25, -.62, -.72, -.60, .0, .58, .62, .25]) * high
            s.add('end plate', 'accent', pressed(rounded(np.stack([z, y - z * .10], 1), .010, 3), .004, plane(at_ + V(-.002, 0, 0), Z, Y), .0012), True, option)
        e, ch = foil((.215, .800, -.770), (.292, .776, -.745), .120, .085, .010, 'carbon', 'lip')
        plate(e, ch, .024, 'lip')
        e, ch = foil((.215, .812, -.780), (.340, .775, -.745), .150, .095, .012, 'carbon', 'blade')
        plate(e, ch, .040, 'blade')
        e, ch = foil((.215, .835, -.790), (.392, .800, -.745), .150, .090, .016, 'carbon', 'gt')
        e2, ch2 = foil((.215, .775, -.765), (.392, .735, -.728), .140, .085, .016, 'carbon', 'gt')
        plate((e + e2) / 2 + [0, 0, 0], .100, .062, 'gt')

    def kits(s):
        # Loose roads: a tall screen, guards for the hands, a shield under the engine.
        s.add('hand guard', 'glossy', panel([[(.225, 1.030, -.455), (.300, 1.040, -.470), (.372, 1.030, -.440), (.402, 1.015, -.375)], [(.222, .995, -.470), (.300, 1.000, -.488), (.380, .992, -.455), (.412, .985, -.380)], [(.228, .962, -.460), (.300, .960, -.475), (.372, .956, -.445), (.402, .960, -.380)]], 14, 7, (0, 0, -1), .004), True, 'rally')
        s.add('hand guard', 'accent', panel([[(.232, 1.012, -.4675), (.300, 1.021, -.4825), (.374, 1.012, -.4515)], [(.232, .998, -.4715), (.300, 1.004, -.4895), (.378, .996, -.4560)]], 10, 2, (0, 0, -1), .002), True, 'rally')
        s.add('hand guard', 'silver', tube([(.200, 1.004, -.392), (.215, 1.000, -.450), (.300, 1.000, -.478), (.395, 1.000, -.440), (.398, 1.006, -.345)], .0062, 9, .04), True, 'rally')
        s.add('sump shield', 'alloy', panel([[(0, .345, -.405), (.10, .345, -.400), (.155, .350, -.385)], [(0, .200, -.375), (.11, .200, -.370), (.180, .235, -.355)], [(0, .128, -.260), (.12, .130, -.260), (.196, .205, -.250)], [(0, .118, -.05), (.12, .120, -.05), (.202, .195, -.04)], [(0, .126, .160), (.11, .130, .160), (.188, .205, .160)]], 10, 22, (0, -1, -.3), .004, middle=True), True, 'rally')
        for z in (-.25, -.15, -.05, .05):
            s.add('sump shield', 'dark', box((.06, .1225 + .1 * max(0, -.15 - z), z), (.070, .004, .012), .001, 0, euler(-.10 if z < -.15 else 0, 0, 0)), True, 'rally')
        s.add('crash bar', 'scarlet', tube([(.165, .640, -.200), (.262, .600, -.260), (.272, .400, -.240), (.225, .270, -.150), (.160, .260, -.060)], .0110, 12, .07), True, 'rally')
        for x in (.075,):
            s.add('rally lamp', 'glossy', turn([(-.030, 0), (-.026, .030), (-.004, .043), (.010, .045), (.012, .041)], (x, .948, -.800), -Z, 28), True, 'rally')
            s.add('rally lamp', 'polished', hoop([(.010, .0445), (.016, .0445), (.016, .038), (.010, .038)], (x, .948, -.800), -Z, 28), True, 'rally')
        # Forced air: a scroll on either side, a pipe to the head and a wastegate.
        o = V(.214, .487, -.178)
        n = seg(34, 10)
        a = .15 + tau * np.linspace(0, 1, n + 1) * .97
        r_ = .040 + .034 * np.linspace(0, 1, n + 1)
        C = np.stack([np.zeros(n + 1), r_ * np.cos(a), r_ * np.sin(a)], 1) + o
        s.add('scroll', 'cast', tube(C, .022, 14, scale=lambda t: np.stack([.62 + .55 * t, .62 + .55 * t], 1)), True, 'turbo')
        s.add('scroll', 'polished', join([shell([(.0, .044), (.026, .046), (.040, .050), (.046, .048)], [(.046, .042), (.022, .034)], o, X, 32), bolts(ring(o + X * .020, X, .058, 8), X, .0058)]), True, 'turbo')
        for i in range(9):
            q = tau * i / 9
            s.add('impeller', 'polished', panel([[o + V(.040, .008 * np.cos(q), .008 * np.sin(q)), o + V(.038, .032 * np.cos(q + .5), .032 * np.sin(q + .5))], [o + V(.020, .010 * np.cos(q - .3), .010 * np.sin(q - .3)), o + V(.020, .034 * np.cos(q + .1), .034 * np.sin(q + .1))]], 3, 2, (.3, -np.sin(q), np.cos(q)), .0012), True, 'turbo')
        s.add('impeller', 'gold', turn([(.020, .010), (.040, .008), (.050, .005), (.052, 0)], o, X, 6), True, 'turbo')
        s.add('impeller', 'dark', turn([(.016, 0), (.016, .036)], o, X, 20), True, 'turbo')
        hose = [C[-1], C[-1] + V(-.002, .012, .06), (.186, .600, -.090), (.150, .640, -.150)]
        s.add('boost hose', 'scarlet', tube(hose, .0215, 16, .05), True, 'turbo')
        s.add('boost hose', 'zinc', join([clamp(C[-1] + V(-.0005, .004, .020), (0, .2, 1), .022), clamp((.168, .620, -.120), (-.7, .55, -.6), .022)]), True, 'turbo')

    # ---- wheels -----------------------------------------------------------

    def wheels(s):
        for name, at_ in (('front', HUB), ('rear', TAIL)):
            w = WIDE[name] / 2
            q = [(w * np.sin(b), R * (1 - (1 - np.cos(b)) * .23)) for b in np.linspace(-np.pi / 2, np.pi / 2, 11)]
            tyre = hoop([(-w * .74, .2156), *q, (w * .74, .2156)], at_, X, 56)
            s.ghosts.append(dict(label='tyre', mat='rubber', m=tyre, side=False, option=''))
            if kit.LEVEL:
                continue
            m = Machine()
            s.rim(m, name)
            s.apart.append(m)
            for p in m.parts:
                s.ghosts.append(dict(label=p['label'], mat=p['mat'], m=put(p['m'], at_), side=p['side'], option=''))
        if kit.LEVEL:
            return
        for style in STYLES:
            m = Machine()
            solid, swept = s.spokes(style)
            m.add('spokes', 'rim', coded(solid, 'dish'), option='rim ' + style + '~turning')
            m.add('swept', 'rim', swept, option='rim ' + style + '~swept')
            s.apart.append(m)
            if style == 'fork':
                for at_ in (HUB, TAIL):
                    s.ghosts.append(dict(label='spokes', mat='alloy', m=put(m.parts[0]['m'], at_), side=False, option=''))

    def rim(s, m, name):
        """Barrel, hub, discs: what is there whatever the spokes look like."""
        lip, o = WIDE[name] * .375, name + ' wheel'
        sec = [(-lip, .2265), (-lip - .003, .2235), (-lip - .002, .2145), (-lip + .008, .2065), (-lip + .022, .2035), (lip - .022, .2035), (lip - .008, .2065), (lip + .002, .2145), (lip + .003, .2235), (lip, .2265), (lip - .010, .2200), (-lip + .010, .2200)]
        m.add('barrel', 'rim', coded(hoop(sec, n=88, crease=40), 'gutter'), option=o)
        for g in (1, -1):
            m.add('stripe', 'rim', coded(hoop([(g * (lip + .0032), .2222), (g * (lip + .0038), .2222), (g * (lip + .0030), .2160), (g * (lip + .0024), .2160)], n=88), 'accent'), option=o)
        m.add('hub', 'rim', coded(hoop([(-.060, .017), (-.060, .030), (-.036, .036), (.036, .036), (.060, .030), (.060, .017)], n=32), 'dish'), option=o)
        m.add('valve', 'gold', rod((.004, .2035, 0), (.012, .178, 0), .0042, 8), option=o)
        if name == 'front':
            for g in (1, -1):
                m.add('disc', 'steel', drilled(.118, .157, .0048, 30, 4, .0036, g * .072), option=o)
                c = Casting(.0036, .16)
                c.add(lathed([(g * .072 - .004, .034), (g * .072 + .004, .034), (g * .072 + .004, .052), (g * .072 - .004, .052)], (0, 0, 0), X, .001))
                for i in range(10):
                    a = tau * i / 10
                    p, q = V(g * .072, .046 * np.cos(a), .046 * np.sin(a)), V(g * .072, .114 * np.cos(a + .22), .114 * np.sin(a + .22))
                    c.add(pill(p, q, .0052, .0062), .006)
                m.add('carrier', 'gold', c.mesh(), option=o)
                m.add('bobbin', 'zinc', join([turn([(-.005, 0), (-.005, .0085), (.005, .0085), (.005, 0)], (g * .072, .1165 * np.cos(tau * i / 10 + .225), .1165 * np.sin(tau * i / 10 + .225)), X, 14) for i in range(10)]), option=o)
        else:
            m.add('disc', 'steel', drilled(.082, .119, .0048, 24, 4, .0034, -.097), option=o)
            m.add('carrier', 'black', hoop([(-.101, .034), (-.093, .034), (-.093, .084), (-.101, .084)], n=40), option=o)
            m.add('carrier', 'zinc', bolts(ring((-.101, 0, 0), X, .070, 6), -X, .007), option=o)
            # The big sprocket, forty-one teeth, holes to save weight.
            n = 41
            a = np.repeat(np.arange(n) * tau / n, 4) + np.tile([0, .036, .070, .110], n)
            r_ = np.tile([.1050, .1130, .1130, .1050], n)
            m.add('sprocket', 'gold', pressed(np.stack([r_ * np.cos(a), r_ * np.sin(a)], 1), .006, plane((.110, 0, 0), Y, Z), .001), option=o)
            m.add('sprocket', 'dark', join([turn([(0, 0), (0, .0125)], (.1165, .083 * np.cos(q), .083 * np.sin(q)), X, 14) for q in np.arange(9) * tau / 9]), option=o)
            m.add('sprocket', 'alloy', hoop([(.062, .030), (.062, .052), (.108, .060), (.120, .060), (.124, .050), (.124, .024), (.118, .018)], n=36), option=o)
            m.add('sprocket', 'zinc', bolts(ring((.1165, 0, 0), X, .069, 5), X, .0095), option=o)

    def spokes(s, style):
        n = STYLES[style]
        c = Casting(.0046, .16)
        c.add(drum((-.028, 0, 0), (.028, 0, 0), .041, e=.008))
        def beam(a, b, ra, rb, wa, wb, k=.014, deep=(.024, .017)):
            """From radius ra at angle a to rb at angle b."""
            m = 5 if abs(a - b) > .12 else 1
            for i in range(m):
                t0, t1 = i / m, (i + 1) / m
                r0, r1 = ra + (rb - ra) * t0, ra + (rb - ra) * t1
                q0, q1 = a + (b - a) * t0, a + (b - a) * t1
                p, q = V(0, r0 * np.cos(q0), r0 * np.sin(q0)), V(0, r1 * np.cos(q1), r1 * np.sin(q1))
                d = unit(q - p)
                e = np.cross(X, d)
                L = np.linalg.norm(q - p)
                w0, w1 = wa + (wb - wa) * t0, wa + (wb - wa) * t1
                dd = deep[0] + (deep[1] - deep[0]) * (t0 + t1) / 2
                c.add(slab([(-.002, -w0), (L + .002, -w1), (L + .002, w1), (-.002, w0)], p, d, e, -dd, dd, .005), k if i == 0 else .006)
        R1 = .208
        for i in range(n):
            a = tau * i / n
            if style == 'fork':
                beam(a, a + .03, .034, .122, .0165, .0125)
                for g in (1, -1):
                    beam(a + .03 + g * .035, a + .06 + g * .26, .112, R1, .0085, .0075)
            elif style == 'mesh':
                for g in (1, -1):
                    beam(a, a + g * .42, .036, R1, .0070, .0058, .008, (.020, .014))
            elif style == 'rally':
                beam(a, a, .034, R1, .0200, .0125)
            elif style == 'sweep':
                beam(a, a - .55, .034, R1, .0100, .0070)
            elif style == 'pair':
                for g in (1, -1):
                    beam(a + g * .20, a + g * .13, .036, R1, .0085, .0065)
            elif style == 'clover':
                beam(a, a, .034, .105, .0230, .0200)
                for g in (1, -1):
                    beam(a + g * .10, a + g * .36, .100, R1, .0110, .0085)
            elif style == 'blade':
                beam(a, a + .62, .034, R1, .0135, .0085)
            else:
                beam(a, a + .50, .036, R1, .0052, .0042, .006, (.022, .013))
        c.add(lathed([(-.018, .203), (.018, .203), (.018, .209), (-.018, .209)], (0, 0, 0), X, .001), .010)
        # What a lens sees of them at speed: two turned faces that know how much of every ring is metal.
        rows, count = np.linspace(.040, .2045, 26), 240
        a = np.arange(count) * tau / count
        share = []
        for r in rows:
            P = np.concatenate([np.stack([np.full(count, x), r * np.cos(a), r * np.sin(a)], 1) for x in (-.016, -.006, .006, .016)])
            share.append((c.field(P).reshape(4, count) < 0).any(0).mean())
        out = []
        for g in (1, -1):
            m = turn(np.stack([g * (.0235 - .0075 * (rows - .04) / .165), rows], 1), (0, 0, 0), X, 72, 70)
            if m.N[:, 0].sum() * g < 0:
                m = m.flipped()
            m.uv = np.stack([np.full(len(m.P), RIM.index('dish') + .04), np.interp(np.hypot(m.P[:, 1], m.P[:, 2]), rows, share)], 1)
            out.append(m)
        return c.mesh(1.1), join(out)


def _at(L, u, v):
    """Between the points of a fine net L[v][u]."""
    u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float))
    nv, nu = L.shape[0] - 1, L.shape[1] - 1
    a, b = np.clip(u, 0, 1) * nu, np.clip(v, 0, 1) * nv
    i, j = np.minimum(a.astype(int), nu - 1), np.minimum(b.astype(int), nv - 1)
    s, t = (a - i)[:, None], (b - j)[:, None]
    return L[j, i] * (1 - s) * (1 - t) + L[j, i + 1] * s * (1 - t) + L[j + 1, i] * (1 - s) * t + L[j + 1, i + 1] * s * t


def make(name='surtur'):
    return Bike()
