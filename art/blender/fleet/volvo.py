"""Volvo 240 Estate, 1989. The brick in green and gold: riveted arches, deep spoiler, low."""
import numpy as np
from surf import *
from mesh import *
from body import *
import mesh
import tune


def ramp(t, r):
    """A fold: nothing before it, a straight slope after it, bent over about r."""
    return (t + np.sqrt(t * t + r * r)) / 2


def flow(pts, r=.02, gap=.004):
    """An open path with its corners drawn smooth over about r, its ends kept."""
    p = dense(np.asarray(pts, float), gap, closed=False)
    k = int(np.ceil(4 * r / gap))
    q = np.vstack([2 * p[0] - p[k:0:-1], p, 2 * p[-1] - p[-2:-k - 2:-1]])
    w = np.exp(-.5 * (np.arange(-k, k + 1) * gap / r) ** 2)
    w /= w.sum()
    return np.stack([np.convolve(q[:, j], w, 'valid') for j in range(p.shape[1])], 1)


def thin(C, tol=1.2e-4, most=.14):
    """The stations a path needs to keep within tol of itself."""
    C = np.asarray(C, float)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
    out, i = [0], 0
    while i < len(C) - 1:
        j = i + 1
        while j < len(C) - 1 and L[j + 1] - L[i] < most:
            e, w = C[j + 1] - C[i], C[i + 1:j + 1] - C[i]
            if np.linalg.norm(w - ((w @ e) / (e @ e))[:, None] * e, axis=1).max() > tol:
                break
            j += 1
        out.append(j)
        i = j
    return np.array(out)


def across(fn):
    """Something drawn for the right half, carried over the whole width."""
    def g(Q, *a):
        Q = np.asarray(Q, float)
        way = np.where(Q[:, 0] < 0, -1., 1.)
        P, N = fn(np.stack([np.abs(Q[:, 0]), Q[:, 1]], 1), *a)
        P, N = P.copy(), N.copy()
        P[:, 0] *= way
        N[:, 0] *= way
        return P, N
    return g


_panel = panel


def panel(cut, f, fine=1.7, **k):
    """Flat sheets need a coarser net than the round ones it was made for."""
    return _panel(cut, f, fine=fine, **k)


def coarse():
    """How much wider a small net may be on the copies for a distance."""
    return (1, 1.8, 3.4)[mesh.LITE]


class VOLVO(Body):
    id = 'volvo'
    length, width, height_ = 4.785, 1.82, 1.43
    front, rear, r = -1.41, 1.24, .312
    arch = .346
    flare, flare_to = (0., 0.), (.7, .7)
    square = 2.25        # how boxy the arches run
    reach = .9165        # half width over the arches
    fine = 1.
    FZ, RZ = -2.04, 2.05 # where the two ends turn about

    def __init__(s):
        s._plan = Curve([(-2.45, .826), (-2.2, .846), (-1.9, .856), (-1.4, .862), (-.6, .866), (.3, .867), (1.2, .865), (1.8, .857), (2.2, .846), (2.5, .830)])
        s.fold = Curve([(-2.4, .757), (-2.1, .772), (-1.8, .787), (-1.4, .806), (-1.0, .823), (-.6, .836), (0, .845), (.6, .850), (1.3, .853), (2.0, .853), (2.4, .850)])
        s.belt = Curve([(-1.3, .846), (-.9, .866), (-.5, .879), (0, .886), (.6, .891), (1.2, .894), (1.8, .894), (2.4, .889)])
        s._lid = Curve([(-2.45, .772), (-2.29, .785), (-2.1, .799), (-1.8, .818), (-1.5, .835), (-1.2, .851), (-.9, .866), (-.5, .879), (0, .886), (.6, .891), (1.2, .894), (1.8, .894), (2.4, .889)])
        s._nose = Curve([(.0, -2.25), (.3, -2.29), (.48, -2.316), (.60, -2.317), (.70, -2.305), (.80, -2.291), (.95, -2.268)])
        s._sweep = Curve([(0, 0), (.15, .001), (.30, .005), (.45, .013), (.58, .026), (.68, .043), (.77, .067), (.87, .108), (1.0, .18)])
        s._tail = Curve([(0, 2.25), (.35, 2.300), (.55, 2.314), (.72, 2.313), (.86, 2.305), (.95, 2.291), (1.1, 2.25)])
        s._tuck = Curve([(0, 0), (.15, .001), (.30, .004), (.45, .009), (.58, .017), (.68, .029), (.77, .046), (.87, .077), (1.0, .13)])
        s._glass = Curve([(-1.1, .800), (-.8, .810), (-.4, .819), (.2, .825), (.9, .824), (1.5, .816), (2.0, .803), (2.4, .788)])
        s._roof = Curve([(-.95, 1.290), (-.65, 1.366), (-.40, 1.398), (-.1, 1.419), (.4, 1.430), (1.0, 1.429), (1.6, 1.416), (2.0, 1.396), (2.35, 1.366)])
        s._crown = Curve([(0, 0), (.2, .0025), (.4, .011), (.55, .021), (.66, .033), (.8, .060)])
        s._screen = Curve([(.80, -1.085), (.885, -.990), (1.0, -.870), (1.1, -.768), (1.2, -.666), (1.3, -.562), (1.4, -.452), (1.5, -.34)])
        s._bow = Curve([(0, 0), (.2, .006), (.4, .026), (.55, .053), (.68, .088), (.80, .135), (.95, .22)])
        s._hatch = Curve([(.70, 2.17), (.80, 2.262), (.875, 2.302), (.94, 2.281), (1.0, 2.249), (1.1, 2.200), (1.2, 2.149), (1.3, 2.095), (1.4, 2.037), (1.5, 1.975)])
        s._round = Curve([(0, 0), (.2, .002), (.4, .010), (.55, .023), (.66, .042), (.78, .076), (.95, .15)])
        s._seams()

    # ---- form ------------------------------------------------------------
    def side(s, z, y):
        # Crowned by a few millimetres, folded under the windows, tucked in above the sill.
        return s._plan(z) - .10 * (y - .66) ** 2 - .36 * ramp(y - s.fold(z), .012) - .22 * ramp(.285 - y, .030)

    def top(s, x, z):
        # The middle of the bonnet stands proud and runs into the top of the grille.
        edge = .278 + .165 * (z + 2.3) / 1.3
        middle = .018 * (1 - step(x, edge - .020, edge + .022)) * (1 - step(z, -1.42, -1.03))
        return s._lid(z) + middle - (.013 * (x / .75) ** 2 + .14 * ramp(x - .755, .015)) * (1 - step(z, -1.1, -.8))

    def nose(s, x, y):
        return s._nose(y) + s._sweep(x)

    def tail(s, x, y):
        return s._tail(y) - s._tuck(x)

    def glass(s, z, y):
        h = y - s.belt(z)
        low = np.maximum(-.015 - h, 0)          # below the windows the cabin draws back inside the body
        h = np.maximum(h, -.015)
        return s._glass(z) - .235 * h - .16 * h * h - .5 * low

    def roof(s, x, z):
        return s._roof(z) - s._crown(x)

    def screen(s, x, y):
        return s._screen(y) + s._bow(x)

    def hatch(s, x, y):
        return s._hatch(y) - s._round(x)

    def edge_top(s, P): return .026 + .006 * step(P[:, 2], -.9, -.4)
    def edge_nose(s, P): return .080
    def edge_tail(s, P): return .055
    def edge_roof(s, P): return .042
    def edge_pillar(s, P): return .030
    def edge_hatch(s, P): return .040
    def haunch(s, P): return .018 + .05 * step(P[:, 2], 1.9, 2.15)

    def eaves(s, z):
        return s._roof(z) - s._crown(.66) - .036

    def wheel(s, z, y, axle):
        p = s.square
        return (np.abs(z - axle) ** p + np.maximum(y - s.r, 0) ** p) ** (1 / p)

    def rim(s, axle, R, n=60, low=.165):
        """The line of an arch: up the front leg, over the wheel, down the rear leg, as (z, y)."""
        a = np.linspace(np.pi, 0, n)
        c, e = np.cos(a), np.abs(np.sin(a))
        k = (np.abs(c) ** s.square + e ** s.square) ** (-1 / s.square)
        arc = np.stack([axle + R * c * k, s.r + R * e * k], 1)
        m = max(3, n // 9)
        leg = np.linspace(low, s.r, m, endpoint=False)
        return np.vstack([np.stack([np.full(m, axle - R), leg], 1), arc, np.stack([np.full(m, axle + R), leg[::-1]], 1)])

    # The spoiler under the front bumper and the valance under the rear one are solids of their own.
    def dam(s, P):
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
        side = x - (.871 - .10 * ramp(.24 - y, .02))
        face = -(z - (-2.374 + .13 * (y - .15) + s._sweep(x)))
        return both(both(side, face, .085), y - .43, .006)

    def skirt_r(s, P):
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
        side = x - (.867 - .10 * ramp(.24 - y, .02))
        face = z - (2.352 - .10 * ramp(.30 - y, .03) - s._tuck(x))
        return both(both(side, face, .070), y - .43, .006)

    # ---- seams ------------------------------------------------------------
    def end(s, d, sign, z0=None, x0=.60, R=.26):
        """(q, y) round an end: straight ahead as far as x0, then turning about (x0, z0)."""
        z0 = (s.FZ if sign < 0 else s.RZ) if z0 is None else z0

        def ray(Q):
            q, y = Q[:, 0], Q[:, 1]
            a = np.maximum(q - x0, 0) / R
            O = np.stack([np.minimum(q, x0), y, np.full_like(q, z0)], 1)
            D = np.stack([np.sin(a), 0 * a, sign * np.cos(a)], 1)
            return O, D, 1.9
        return Patch(d, ray, flip=sign > 0)

    def turn(s, P, sign, x0=.60, R=.26):
        x, z0 = np.abs(P[:, 0]), s.FZ if sign < 0 else s.RZ
        return np.minimum(x, x0) + R * np.arctan2(np.maximum(x - x0, 0), sign * (P[:, 2] - z0))

    def _seams(s):
        s.bonnet = Curve([(-2.4, .722), (-2.0, .731), (-1.6, .738), (-1.2, .744), (-.8, .748)])
        s.cowl = Curve([(0, -1.040), (.3, -1.030), (.55, -.992), (.70, -.945), (.80, -.905)])
        s.hem_plan = Curve([(-.95, .818), (-.845, .789), (-.75, .762), (-.647, .734), (-.55, .707), (-.46, .681), (-.38, .662), (-.28, .653), (0, .652), (.5, .654), (1.0, .652), (1.6, .644), (2.1, .630)])
        s.header = Curve([(0, -.418), (.2, -.412), (.4, -.391), (.55, -.363), (.70, -.322)])
        s.r_lamp = Region(rounded([(.2765, .576), (.669, .576), (.669, .7565), (.2765, .7565)], .011, 6))
        s.r_amber = Region(rounded([(.679, .576), (.905, .576), (.905, .7565), (.679, .7565)], [.008, .016, .016, .008], 6))
        s.r_grille = Region(mirrored(rounded([(0, .562), (.260, .562), (.260, .7935), (0, .7935)], [0, .010, .010, 0], 6)))
        s.r_intake = Region(mirrored(rounded([(0, .196), (.372, .196), (.386, .352), (0, .352)], [0, .020, .020, 0], 6)))
        s.r_duct = Region(rounded([(.462, .218), (.690, .218), (.700, .338), (.474, .338)], .018, 6))
        s.r_tail = Region(rounded([(.653, .535), (.872, .535), (.872, .902), (.653, .902)], [.008, .018, .018, .008], 6))
        s.r_mid = Region(mirrored(rounded([(0, .10), (.392, .10), (.372, .336), (0, .336)], [0, 0, .022, 0], 6)))
        s.pipe_frame = rounded([(.448, .212), (.664, .212), (.654, .322), (.440, .322)], .024, 7)
        s.r_pipe = Region(s.pipe_frame)
        s.gate_x = Curve([(.50, .644), (.90, .643), (1.0, .632), (1.15, .612), (1.30, .592), (1.42, .576)])
        s.r_plate = Region(mirrored(rounded([(0, .612), (.318, .612), (.318, .792), (0, .792)], [0, .012, .012, 0], 6)))
        gate = [(0, .535), (.642, .535)] + [(float(s.gate_x(y)), y) for y in (.62, .75, .86, .93, 1.0, 1.1, 1.2, 1.30)] + [(float(s.gate_x(1.362)), 1.362), (0, 1.362)]
        s.r_gate = Region(mirrored(rounded(gate, [0, .020] + [0] * 8 + [.022, 0], 6)))
        s.r_rear = Region(mirrored(rounded([(0, .944), (.574, .944), (.527, 1.322), (0, 1.330)], [0, .040, .045, 0], 8)))
        foot = lambda z: float(s.belt(z))
        a = np.radians
        s.front_door = [(-.792, .885), (-.800, .80), (-.803, .60), (-.798, .42), (-.790, .262)]
        s.middle_door = [(.246, .900), (.246, .80), (.243, .60), (.238, .42), (.234, .262)]
        s.rear_door = np.array([(1.106, y) for y in (.905, .84, .78, .70, .60, .45, .262)])        # the arch cuts its corner
        low = .266
        s.front_door, s.middle_door = spline(s.front_door, 8), spline(s.middle_door, 8)
        belt = [(z, foot(z) - .009) for z in np.linspace(-.80, 1.12, 17)]
        pts = lambda c: [tuple(p) for p in c if p[1] < foot(p[0]) - .009 and p[1] > low]
        at = lambda c, y: float(np.interp(y, c[::-1, 1], c[::-1, 0]))

        def door(a, b):
            za, zb = at(a, foot(-.8 if a is s.front_door else .24) - .009), at(b, foot(at(b, .88)) - .009)
            up = [(za, foot(za) - .009)] + [q for q in belt if za + .01 < q[0] < zb - .01] + [(zb, foot(zb) - .009)]
            shape = up + pts(b) + [(at(b, low), low), (at(a, low), low)] + pts(a)[::-1]
            corners = [.004] + [0] * (len(up) - 2) + [.004] + [0] * len(pts(b)) + [.022, .022] + [0] * len(pts(a))
            return Region(rounded(shape, corners, 6))
        s.r_door1, s.r_door2 = door(s.front_door, s.middle_door), door(s.middle_door, s.rear_door)
        # The glass of a side: one opening in the paint, three windows in black frames within it.
        lean = [(.90, -.752), (1.0, -.660), (1.1, -.568), (1.2, -.474), (1.3, -.374), (1.35, -.324)]
        s._lean = np.array(lean)
        up = lambda z: float(s.eaves(z)) - .020
        zs = np.linspace(-.70, 1.95, 16)
        y1, y2 = foot(-.75) + .0125, up(1.88)
        low_ = [(float(s.before(y1)), y1)] + [(z, foot(z) + .0125) for z in zs] + [(float(s.after(foot(2.0) + .0125)), foot(2.0) + .0125)]
        top_ = [(float(s.after(y2)), y2)] + [(z, up(z)) for z in np.linspace(1.80, -.24, 14)] + [(float(s.before(up(-.33))), up(-.33))]
        s.r_light = Region(rounded(low_ + top_, [.006] + [0] * 16 + [.020, .034] + [0] * 14 + [.020], 6))
        s.posts = (.246, 1.106)
        b, t = (lambda z: foot(z) + .036), (lambda z: up(z) - .026)

        def window(z0, z1, r):
            """Between two fields of y."""
            q = [(float(z0(b(0))), b(float(z0(b(0)))))] + [(z, b(z)) for z in np.linspace(float(z0(.9)) + .05, float(z1(.9)) - .05, 6)] + [(float(z1(b(1))), b(float(z1(b(1)))))]
            q += [(float(z1(t(float(z1(1.31))))), t(float(z1(1.31))))] + [(z, t(z)) for z in np.linspace(float(z1(1.31)) - .05, float(z0(1.31)) + .05, 6)] + [(float(z0(t(float(z0(1.31))))), t(float(z0(1.31))))]
            return rounded(q, [r[0]] + [0] * 6 + [r[1], r[2]] + [0] * 6 + [r[3]], 7)
        flat = lambda v: lambda y: v
        s.windows = [window(lambda y: s.before(y) + .040, flat(.205), (.010, .014, .014, .014)), window(flat(.287), flat(1.062), (.014,) * 4),
                     window(flat(1.150), lambda y: s.after(y) - .034, (.014, .024, .034, .014))]

    def before(s, y):
        """Where the side glass starts behind the screen pillar, and where it ends."""
        return np.interp(y, s._lean[:, 0], s._lean[:, 1])

    def after(s, y):
        return 2.022 - .345 * (y - .90) - .06 * (y - .90) ** 2

    def _far(s, region, on, axes):
        """A region that only exists where on(P) holds."""
        def f(P, Q):
            m = on(P)
            out = np.full(len(P), .5)
            if m.any():
                out[m] = region(axes(P[m]))
            return out
        return f

    grips, grip_y = ((.048, .206), (.900, 1.058)), (.800, .803)

    def fields(s):
        """Every seam as a signed distance, negative inside the part."""
        if hasattr(s, '_f'):
            return s._f
        zy, xy = (lambda P: P[:, (2, 1)]), (lambda P: np.stack([np.abs(P[:, 0]), P[:, 1]], 1))
        nose = lambda P: np.stack([s.turn(P, -1.), P[:, 1]], 1)
        rear = lambda P: np.stack([s.turn(P, 1.), P[:, 1]], 1)
        ahead, behind = (lambda P: P[:, 2] < -1.9), (lambda P: P[:, 2] > 1.75)
        behind_ = lambda P: P[:, 2] > 1.4
        every = lambda P: np.ones(len(P), bool)
        f = s._f = type('F', (), {})()
        f.lamp, f.amber = s._far(s.r_lamp, ahead, nose), s._far(s.r_amber, ahead, nose)
        f.grille, f.intake, f.duct = s._far(s.r_grille, ahead, xy), s._far(s.r_intake, ahead, xy), s._far(s.r_duct, ahead, nose)
        f.tail, f.gate, f.rear = s._far(s.r_tail, behind, rear), s._far(s.r_gate, behind, xy), s._far(s.r_rear, behind, xy)
        f.door1, f.door2, f.light = s._far(s.r_door1, every, zy), s._far(s.r_door2, every, zy), s._far(s.r_light, every, zy)
        f.windows = [s._far(Region(w), every, zy) for w in s.windows]
        f.grips = [s._far(Region(rounded([(a, y - .0215), (b, y - .0215), (b, y + .0215), (a, y + .0215)], .012, 7)), every, zy) for (a, b), y in zip(s.grips, s.grip_y)]
        f.flap = s._far(Region(rounded([(1.722, .7595), (1.880, .7595), (1.880, .8465), (1.722, .8465)], .016, 7)), behind_, zy)
        f.plate = s._far(s.r_plate, behind, xy)
        f.mid, f.pipe = s._far(s.r_mid, behind, xy), s._far(s.r_pipe, behind, rear)
        f.arch = lambda P, Q: np.minimum(s.wheel(P[:, 2], P[:, 1], s.front), s.wheel(P[:, 2], P[:, 1], s.rear)) - s.arch
        f.ring = lambda P, Q: f.arch(P, Q) - .034
        f.hem = lambda P, Q: np.abs(P[:, 0]) - s.hem_plan(P[:, 2])
        f.top = inside(f.hem, meet(lambda P, Q: P[:, 2] - 1.6, lambda P, Q: 1.362 - P[:, 1]))
        f.lip = lambda P, Q: .7615 - P[:, 1]
        f.lid = inside(lambda P, Q: np.abs(P[:, 0]) - s.bonnet(P[:, 2]), f.lip, lambda P, Q: P[:, 2] - s.cowl(np.abs(P[:, 0])), beside(f.grille))
        return f

    def skirt(s, P):
        """The line above which the car is painted: the bumpers and the sills cover what is below."""
        z = P[:, 2]
        return .262 + .150 * step(-z, 1.70, 1.80) + .150 * step(z, 1.60, 1.70)

    def sail(s, P):
        return s.belt(P[:, 2]) + .004

    def build(s, only=None):
        out = super().build(only)
        for label, _, m in out:
            if 'whole' not in label:
                # What runs on into the other half lies on the centre plane and faces along it.
                at = (np.abs(m.P[:, 0]) < 2.5e-4) & (np.abs(m.N[:, 0]) < .5)
                m.P[at, 0] = m.N[at, 0] = 0
                m.N[at] /= np.linalg.norm(m.N[at], axis=1, keepdims=True)
        return out

    # ---- painted sheets ---------------------------------------------------
    def fan(s, z, a0, a1, k=1.):
        """The side of the car as a net: z may be a number pair or a list."""
        g = .036 * k / s.fine
        z = np.arange(z[0], z[1] + g, g) if len(z) == 2 else z
        return s.flank(s.shell).lattice(z, np.arange(a0, a1 + g, g / .52)).drop_bad()

    def round_end(s, sign, q, y, g=.034, d=None):
        g = g / s.fine
        return s.end(d or s.shell, sign).lattice(np.arange(q[0], q[1] + g, g), y if len(y) > 2 else np.arange(y[0], y[1] + g, g)).drop_bad()

    def do_bonnet(s):
        g = .036 / s.fine
        net = s.lid(s.shell).lattice(np.arange(0, .80, g), graded((-2.312, .008), (-2.27, .014), (-2.18, g), (-.86, g))).drop_bad()
        return [('bonnet', 'top', panel(net, s.fields().lid, radius=.0032, fine=1.6))]

    def do_wing(s):
        f, g = s.fields(), .036 / s.fine
        wing = inside(beside(f.ring, f.lamp, f.amber, f.door1), lambda P, Q: s.bonnet(P[:, 2]) - np.abs(P[:, 0]), lambda P, Q: s.skirt(P) - P[:, 1],
                      meet(lambda P, Q: P[:, 2] + .84, lambda P, Q: P[:, 1] - s.sail(P)), lambda P, Q: P[:, 2] + .70,
                      beside(inside(lambda P, Q: f.hem(P, Q) - .002, lambda P, Q: s.screen(np.abs(P[:, 0]), .902) - .002 - P[:, 2])), lambda P, Q: .735 - s.turn(P, -1.) - 9 * (P[:, 2] > -2.0))
        return [('wing', 'side', panel(s.fan(graded((-2.32, .010), (-2.24, .012), (-2.1, .020), (-1.95, g), (-.68, g)), -.67, .95), wing))]

    def do_face(s):
        f = s.fields()
        low = inside(beside(f.lamp, f.amber, f.grille), lambda P, Q: P[:, 1] - .5745, lambda P, Q: .44 - P[:, 1], lambda P, Q: s.turn(P, -1.) - .735)
        return [('face', 'paint', panel(s.round_end(-1., (0, .78), (.42, .62), .022), low))]

    def do_door1(s):
        f = s.fields()
        return [('door 1', 'side', panel(s.fan((-.84, .28), -.66, .75, 1.3), inside(f.door1, beside(f.grips[0]))))]

    def do_door2(s):
        f = s.fields()
        return [('door 2', 'side', panel(s.fan((.20, 1.14), -.66, .75, 1.3), inside(f.door2, beside(f.grips[1], f.ring))))]

    def do_side(s):
        # Screen pillar, roof edge, tail pillar and quarter in one pressing.
        f, g = s.fields(), .036 / s.fine
        body = inside(beside(f.ring, f.tail, f.gate, f.door1, f.door2, f.light, f.top, f.flap), lambda P, Q: s.skirt(P) - P[:, 1], lambda P, Q: -.85 - P[:, 2],
                      meet(lambda P, Q: s.sail(P) - P[:, 1], lambda P, Q: 1.0 - P[:, 2]), meet(lambda P, Q: P[:, 2] + .73, lambda P, Q: 1.104 - P[:, 2], lambda P, Q: s.belt(P[:, 2]) + .024 - P[:, 1]),
                      meet(lambda P, Q: P[:, 2] - 2.225, lambda P, Q: .56 - P[:, 1]))
        flap = panel(s.wall(s.shell, .30).lattice(np.arange(1.70, 1.90, .022), np.arange(.74, .87, .020)), f.flap, gap=.0014, radius=.003, fine=1.6)
        c, n = s.on(s.wall(s.shell, .30), [[1.862, .803]], -.0005)
        lock = facing(lathe([(0, .0105), (.0020, .0100), (.0030, .0085), (.0026, .0004)], c[0], n[0], 20), n[0])
        return [('flap', 'side', flap), ('flap lock', 'chrome', lock), ('side', 'side', panel(s.fan(graded((-.88, .018), (-.40, .024), (-.2, g), (1.8, g), (2.0, .018), (2.33, .009)), -.62, 1.42), body, fine=2.3))]

    def do_roof(s):
        f, g = s.fields(), .030 / s.fine
        roof = inside(f.top, lambda P, Q: s.header(np.abs(P[:, 0])) - P[:, 2])
        return [('roof', 'top', panel(s.lid(s.shell).lattice(np.arange(0, .72, g * 1.5), graded((-.45, .02), (-.3, g * 1.8), (1.85, g * 1.8), (2.02, .014), (2.10, .010))).drop_bad(), roof, fine=1.8))]

    def do_gate(s):
        f, g = s.fields(), .034 / s.fine
        net = s.end(s.shell, 1., 1.70, .80).lattice(np.arange(0, .70, g), graded((.52, g), (.86, .024), (.95, .020), (1.02, g), (1.30, g), (1.38, .014))).drop_bad()
        flat = s.end(s.shell, 1., 1.70, .80).lattice(np.arange(0, .36, .022 / s.fine), np.arange(.59, .82, .022 / s.fine)).drop_bad()
        return [('gate', 'paint', panel(net, inside(f.gate, beside(f.rear, f.plate)))), ('plate floor', 'paint', panel(flat, f.plate, gap=.0022, radius=.004, depth=.002, offset=-.012, wall=False))]

    def do_low(s):
        """Spoiler and valance."""
        f = s.fields()
        base = lambda P, Q: .158 - P[:, 1]
        lid = lambda P, Q: P[:, 1] - .405
        front = inside(beside(f.ring, f.intake, f.duct), base, lid, lambda P, Q: P[:, 2] + 1.5)
        out = [('dam', 'paint', panel(s.round_end(-1., (0, 1.26), (.14, .42), .034, s.dam), front))]
        back = inside(beside(f.ring, f.mid, f.pipe), base, lid, lambda P, Q: 1.35 - P[:, 2])
        out.append(('valance', 'paint', panel(s.round_end(1., (0, 1.34), (.14, .42), .034, s.skirt_r), back)))
        return out

    def do_arches(s):
        out = []
        X = s.reach
        table = np.array([  # outwards from the opening, height over the skin, share of the full reach
            (.0660, .0000, 0), (.0655, .0030, 0), (.0630, .0040, 0), (.0500, .0042, 0), (.0460, .0052, 0), (.0430, .0085, .02), (.0405, .010, .25), (.0375, .010, .62), (.0345, .010, .88), (.0300, .010, .985),
            (.0240, .010, 1.), (.0120, .010, 1.004), (.0040, .010, .99), (.0010, .010, .94), (.0000, .010, .82), (.0005, .010, .5), (.0030, .010, .0)])
        for axle in (s.front, s.rear):
            line = lambda R: s.rim(axle, s.arch + R, 44)
            n = len(line(0.))

            def fn(u, v):
                k = v * (len(table) - 1)
                off, lift, full = (np.interp(k, np.arange(len(table)), table[:, j]) for j in range(3))
                q = np.empty((len(u), 2))
                for o in np.unique(off):
                    m = off == o
                    L = line(o)
                    q[m] = np.stack([np.interp(u[m] * (n - 1), np.arange(n), L[:, j]) for j in (0, 1)], 1)
                z, y = q.T
                skin = s.side(z, y)
                x = skin + lift
                full_x = X - .35 * np.maximum(.20 - y, 0) ** 1.5
                x = x + (full_x - x) * full
                return np.stack([np.where((v > .97), skin - .05, x), y, z], 1)
            m = grid(fn, n - 1, 22)
            out.append(('arch', 'paint', facing(m, (1, 0, 0))))
            rivets = dense(line(.0575)[3:-3], .050, closed=False)
            for z, y in rivets if not mesh.LITE else ():
                x = float(s.side(np.array([z]), np.array([y]))[0]) + .0038
                out.append(('rivet', 'chrome', facing(lathe([(0, .0062), (.0022, .0050), (.0036, .0003)], (x, y, z), n=8), (1, 0, 0))))
        return out

    # ---- bumpers ------------------------------------------------------------
    def beam(s, sign, lift=0.):
        """The path of a bumper: across the end and round the corner, as (x, z)."""
        sweep, z0, stop = (s._sweep, 2.342, 1.826) if sign < 0 else (s._tuck, 2.342, 1.662)
        x = np.linspace(0, .80, 30)
        p = np.vstack([np.stack([x, sign * (z0 - sweep(x))], 1), [[.866, sign * 2.215]], [[.8665, sign * stop]]])
        return flow(p, .030)

    def do_beams(s):
        out = []
        for sign, tag in ((-1., 'f'), (1., 'r')):
            p = s.beam(sign)
            C = np.stack([p[:, 0], np.full(len(p), .462), p[:, 1]], 1)
            T = tangent(C)
            A = np.cross(T, (0, 1., 0)) * (1 if sign > 0 else -1)
            long = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
            left = long[-1] - long
            keep = np.unique(np.r_[thin(C[left > .034]), np.where(left <= .034)[0][::2], len(C) - 1])
            C, A, left = C[keep], unit(A)[keep], left[keep]
            A[0] = (0, 0, sign)          # the other half carries on from here
            k = np.sqrt(np.clip(1 - np.clip(1 - left / .030, 0, 1) ** 2, .02, 1))
            up = np.array([0, 1., 0])
            out.append(('beam ' + tag, 'gloss', rail(C, A, up, rounded_box(.096, .134, .017, 3), scale=np.stack([k, .55 + .45 * k], 1), cap=False)))
            on = left > .020
            out.append(('beam rubber ' + tag, 'trim', rail((C + A * .0475)[on], A[on], up, rounded_box(.016, .062, .005, 2), cap=False)))
            for y in (.0355, -.0355):
                out.append(('beam bead ' + tag, 'chrome', rail((C + A * .0485 + up * y)[on], A[on], up, rounded_box(.009, .0085, .003, 1), cap=False)))
        return out

    def do_sills(s):
        z = np.linspace(s.front + s.arch + .058, s.rear - s.arch - .058, 16)
        C = np.stack([s.side(z, np.full_like(z, .262)), np.full_like(z, .205), z], 1)
        prof = np.array([(-.05, .062), (.004, .062), (.010, .058), (.026, .030), (.031, .010), (.031, -.040), (.026, -.050), (.012, -.053), (-.05, -.053)])
        out = [('sill', 'gloss', rail(C, (1, 0, 0), (0, 1, 0), rounded(prof, .004, 3), crease=46))]
        out.append(('sill line', 'accent', rail(C + [.0315, -.0445, 0], (1, 0, 0), (0, 1, 0), rounded_box(.004, .0075, .0015, 2))))
        return out

    def do_liners(s):
        out = []
        for axle in (s.front, s.rear):
            L = s.rim(axle, s.arch + .004, 40, .13)

            def bowl(u, v):
                z, y = (np.interp(u * (len(L) - 1), np.arange(len(L)), L[:, j]) for j in (0, 1))
                return np.stack([(s.side(z, np.maximum(y, .16)) - .012) * (1 - v) + .50 * v, y, z], 1)
            m = grid(bowl, len(L) - 1, 3)
            c = np.array([0, s.r, axle])
            m = m if ((c - m.P)[:, 1:] * m.N[:, 1:]).sum() > 0 else m.flipped()
            disc = lathe([(0, .02), (0, s.arch * 1.05)], (.50, s.r, axle), n=32)
            out += [('liner', 'black', m), ('liner', 'black', facing(disc, (1, 0, 0)))]
        return out

    # ---- glass -------------------------------------------------------------
    def do_light(s):
        f = s.fields()
        out = []
        b, c = s.posts
        spans = ((-.80, b), (b, c), (c, 2.08))
        for k, (a, e) in enumerate(spans):
            f_ = inside(f.light, beside(f.windows[k]), *([lambda P, Q, a=a: a - P[:, 2]] if k else []), *([lambda P, Q, e=e: P[:, 2] - e] if k < 2 else []))
            net = s.fan((a - .04, e + .04), .52, 1.40, 1.2)
            out.append(('frame', 'trim', panel(net, f_, gap=.0014, radius=1e-5, depth=.018, offset=-.0005, fine=4.)))
            pane = lambda P, Q, k=k: f.windows[k](P, Q) - .004
            out.append(('pane', 'glass', panel(s.fan((a - .02, e + .02), .52, 1.40, 1.5), pane, gap=0., radius=1e-5, offset=-.0065, wall=False, fine=4.)))
            if mesh.LITE < 2:
                w = dense(s.windows[k], .004)
                C, N = s.on(s.wall(s.shell, .30), w, -.0005)
                T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0))
                k_ = thin(C, 1e-4 * (1 + 3 * mesh.LITE)) if not mesh.LITE else np.arange(0, len(C), 6)
                C, N, T = C[k_], N[k_], T[k_]
                out.append(('window bead', 'chrome', rail(C, np.cross(T, N), N, rounded_box(.0058, .0060, .0022, 1), closed=True)))
        # The bright strip along the foot of the windows.
        z = np.r_[np.linspace(-.846, -.826, 6), np.linspace(-.78, 1.98, 35), np.linspace(2.035, 2.055, 6)]
        w = s.wall(s.shell, .30)
        lo, hi = s.on(w, np.stack([z, s.belt(z) - .0075], 1))[0], s.on(w, np.stack([z, s.belt(z) + .0135], 1))[0]
        up = unit(hi - lo)
        N = unit(np.cross([0, 0, 1.], up)); N *= np.sign(N[:, :1])
        e = np.minimum(np.minimum(z + .846, 2.055 - z) / .015, 1)
        k = np.sqrt(np.clip(1 - (1 - e) ** 2, .03, 1))
        out.append(('belt', 'chrome', rail((lo + hi) / 2 - N * .001, up, N, circle(1, 10), scale=np.stack([.0130 * k, .0066 * k], 1), crease=60)))
        return out

    def do_screen(s):
        f, g = s.fields(), .024 / s.fine
        foot = lambda P, Q: s.screen(np.abs(P[:, 0]), .902) - P[:, 2]
        top = lambda P, Q: P[:, 2] - s.header(np.abs(P[:, 0]))
        net = lambda k=1.: s.pane(s.shell, (-1.02, .86), (-.36, 1.485)).lattice(np.arange(0, .84, g * 1.6 * k), np.arange(-.02, 1.05, g * 1.8 / .90 * k)).drop_bad()
        band = lambda k: inside(lambda P, Q: f.hem(P, Q) + .034 - k, lambda P, Q: top(P, Q) + .034 - k, lambda P, Q: foot(P, Q) + .040 - k)
        under = inside(lambda P, Q: f.hem(P, Q) + .004, lambda P, Q: top(P, Q) + .002, foot)
        out = [('frit', 'gloss', panel(net().near(band(0), -.030, .090), inside(under, beside(band(0))), gap=0., radius=1e-5, offset=-.0035, wall=False, fine=2.)),
               ('screen', 'glass', panel(net(), band(.008), gap=0., radius=1e-5, offset=-.0045, wall=False, fine=2.))]
        cowl = inside(lambda P, Q: s.cowl(np.abs(P[:, 0])) + .001 - P[:, 2], lambda P, Q: -foot(P, Q) - .012, lambda P, Q: np.abs(P[:, 0]) - s.bonnet(P[:, 2]))
        out.append(('cowl', 'trim', panel(s.lid(s.shell).lattice(np.arange(0, .82, g), np.arange(-1.08, -.76, g * .8)).drop_bad(), cowl, gap=0., offset=-.008, depth=.03)))
        return out

    def do_back_glass(s):
        f, g = s.fields(), .024 / s.fine
        net = lambda k=1.: s.end(s.shell, 1., 1.70, .80).lattice(np.arange(0, .66, g * 1.4 * k), np.arange(.92, 1.36, g * 1.3 * k)).drop_bad()
        band = lambda k: (lambda P, Q: f.rear(P, Q) + .026 - k)
        out = [('frit r', 'gloss', panel(net().near(band(0), -.030, .080), inside(f.rear, beside(band(0))), gap=0., radius=1e-5, offset=-.0045, wall=False, fine=2.)),
               ('back glass', 'glass', panel(net(), band(.008), gap=0., radius=1e-5, offset=-.0055, wall=False, fine=2.))]
        return out

    # ---- face ---------------------------------------------------------------
    def fluted(s, patch, q, y, depth, flutes, way='q', rough=.0022, n=5, bulge=.6):
        """A pressed reflector: a shallow bowl of ribs. depth is negative inwards."""
        count = max(6, flutes * n)

        def fn(u, v):
            Q = np.stack([q[0] + (q[1] - q[0]) * u, y[0] + (y[1] - y[0]) * v], 1)
            a, b = 2 * u - 1, 2 * v - 1
            rib = np.abs(np.sin(np.pi * flutes * (u if way == 'q' else v)))
            lift = depth * (1 - bulge * np.maximum(a * a, 0) ** 1.5) * (1 - bulge * b ** 4) + rough * rib
            return s.on(patch, Q, lift)[0]
        return facing(grid(fn, *((count, 8) if way == 'q' else (10, count))), (0, 0, -1 if patch.sign < 0 else 1))

    def streaks(s, patch, q, y, depth, flutes, mat, label, way='q', fill=.62, lift=.0036, bulge=.6):
        """Light in a pressed reflector: a pointed streak on every rib, longest in the middle. An old lamp burns all over."""
        out, n = [], (10, 6, 4)[mesh.LITE]
        mid, half = ((q[0] + q[1]) / 2, (y[0] + y[1]) / 2), ((q[1] - q[0]) / 2, (y[1] - y[0]) / 2)
        for i in range(flutes):
            e = (i + .5) / flutes * 2 - 1

            def fn(u, v, e=e):
                t = 2 * v - 1
                across_ = e + (2 * u - 1) * fill / flutes * np.sqrt(np.clip(1 - t * t, .03, 1))
                along = .88 * t * np.sqrt(1 - .82 * e * e)
                a, b = (across_, along) if way == 'q' else (along, across_)
                return s.on(patch, np.stack([mid[0] + half[0] * a, mid[1] + half[1] * b], 1),
                            depth * (1 - bulge * np.abs(a) ** 3) * (1 - bulge * b ** 4) + lift)[0]
            out.append((label, mat, facing(grid(fn, 2, n), (0, 0, patch.sign))))
        return out

    def dyed(s, m, y):
        """One of the plain colours kept on the unused part of the wrap: 349 the red strap, 393 amber (src/volvo-livery.ts)."""
        m.uv = np.broadcast_to([(1536 + 440) / 2048, 1 - y / 1024], (len(m.P), 2)).copy()
        return m

    def burner(s, c, r, way):
        """A round lamp with a bulb: the whole bowl burns, not a ring round its edge."""
        out = [p for p in tune.lamp(c, r, way) if p[0] != 'halo']
        out.append(('glow', 'light', facing(lathe([(-.0425, .03 * r), (-.0418, .14 * r), (-.0380, .30 * r), (-.0245, .60 * r), (-.0110, .78 * r)], c, way, (36, 24, 14)[mesh.LITE]), way)))
        return out

    def bend(s, sign, d=None):
        p = s.end(d or s.shell, sign)
        p.sign = sign
        return p

    def frame(s, patch, outline, lift, w, h, r=.002, mat='chrome', label='frame', n=1):
        """A raised edge that follows a closed outline on a patch."""
        if mesh.LITE > 1:
            return []
        q = dense(outline, .004)
        C, N = s.on(patch, q, lift)
        T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0))
        k = thin(C, 1e-4) if not mesh.LITE else np.arange(0, len(C), 4)
        return [(label, mat, rail(C[k], np.cross(T[k], N[k]), N[k], rounded_box(w, h, r, n), closed=True))]

    def do_lamps(s):
        f, E = s.fields(), s.bend(-1.)
        lamp, amber = (.2765, .669, .576, .7565), (.679, .905, .576, .7565)
        box = lambda b, k, r: rounded([(b[0] + k, b[2] + k), (b[1] - k, b[2] + k), (b[1] - k, b[3] - k), (b[0] + k, b[3] - k)], r, 6)
        net = lambda q: s.round_end(-1., q, (.56, .775), .013 * coarse())
        out = [('lamp', 'gloss', well(net((.26, .69)), f.lamp, gap=.0015, depth=.062)), ('lamp', 'gloss', well(net((.665, .92)), f.amber, gap=.0015, depth=.048)),
               ('lens', 'lens', panel(net((.26, .69)), f.lamp, gap=.004, radius=.004, depth=.008, offset=.002)),
               ('amber lens', 'orange', panel(net((.665, .92)), f.amber, gap=.003, radius=.004, depth=.010, offset=.0025))]
        out += s.frame(E, box(lamp, .0015, .011), .0015, .0065, .012, label='lamp frame')
        # The bowl: ribbed chrome with the light of the bulb in every rib, and the hooded bulb in the middle.
        out.append(('bowl', 'chrome', s.fluted(E, (.284, .6615), (.584, .7495), -.056, 13)))
        out.append(('amber bowl', 'print', s.dyed(s.fluted(E, (.686, .899), (.583, .7495), -.040, 9), 393)))
        c, n = s.spot(E, .4725, .666, -.040, .8)
        out += [('bulb', 'light', facing(lathe([(.000, .0205), (.010, .0190), (.017, .0125), (.020, .0005)], c, n, 28), n)),
                ('bulb ring', 'chrome', lathe([(-.012, .030), (.006, .0345), (.011, .0330), (.007, .0290), (-.010, .0255)], c, n, 36)),
                ('hood', 'chrome', lathe([(.020, .0002), (.0285, .0105), (.0265, .0125), (.022, .0118)], c, n, 24))]
        out += s.streaks(E, (.284, .6615), (.584, .7495), -.056, 13 if mesh.LITE < 2 else 7, 'light', 'glow')
        for q in (.735, .790, .848):
            C, N = s.on(E, [[q, .604], [q, .666], [q, .728]], -.022)
            out.append(('amber bulb', 'amber', rail(C, np.cross(tangent(C), N), N, circle(.0065, 10), crease=60)))
        # Fine ribs pressed into the covers.
        if not mesh.LITE:
            for (a, b), mat, k in (((.300, .646), 'lens', 24), ((.700, .888), 'orange', 14)):
                for q in np.linspace(a, b, k):
                    C, N = s.on(E, [[q, .588], [q, .666], [q, .745]], .0022)
                    out.append(('rib', mat, rail(C, np.cross(tangent(C), N), N, np.array([(.0034, 0), (0, .0016), (-.0034, 0), (0, -.001)]), cap=False, crease=20)))
        return out

    def spot(s, patch, q, y, lift, lean=.65):
        """A place inside a lamp and the way it looks."""
        P, N = s.on(patch, [[q, y]], lift)
        return P[0], unit(N[0] * (1 - lean) + np.array([0, 0, patch.sign]) * lean)

    def do_grille(s):
        f, E = s.fields(), s.bend(-1.)
        wide = across(lambda Q, lift=0.: s.on(E, Q, lift))
        out = [('grille', 'gloss', well(s.round_end(-1., (0, .28), (.54, .81), .018), f.grille, gap=.001, depth=.066))]
        edge = flow(np.vstack([[0, .5625], [.2595, .5625], [.2595, .7930], [0, .7930]]), .004, .002)
        edge[:, 0] = np.maximum(edge[:, 0], 0)
        C, N = s.on(E, edge, .004)
        N[:, 0] = np.where(edge[:, 0] < 1e-6, 0, N[:, 0])
        T = tangent(C)
        k = thin(C, 1e-4)
        out.append(('grille frame', 'chrome', rail(C[k], unit(np.cross(T[k], N[k])), N[k], rounded_box(.0155, .020, .0055, 4), cap=False)))
        for x in np.arange(.0, .250, .0205):
            C, _ = s.on(E, [[x, .568], [x, .678], [x, .788]], 0.)
            C[:, 2] += .020
            tag = ' whole' if x == 0 else ''
            out.append(('slat' + tag, 'gloss', rail(C, (1, 0, 0), (0, 0, 1), rounded_box(.0050, .026, .0012, 1))))
            if not mesh.LITE:
                out.append(('slat edge' + tag, 'chrome', rail(C + [0, 0, -.0132], (1, 0, 0), (0, 0, 1), np.array([(.0021, .0008), (.0012, -.0012), (-.0012, -.0012), (-.0021, .0008)]), crease=30)))
        for y in np.linspace(.590, .766, 7) if mesh.LITE < 2 else ():
            C, _ = s.on(E, np.stack([np.linspace(0, .254, 6), np.full(6, y)], 1), 0.)
            C[:, 2] += .029
            out.append(('slat', 'trim', rail(C, (0, 1, 0), (0, 0, 1), rounded_box(.0040, .026, .0015, 1), cap=False)))
        # The bar runs from the lower left to the upper right of whoever stands in front of the car.
        t = np.linspace(0, 1, 9)
        Q = np.stack([.247 - .494 * t, .5745 + .2065 * t], 1)
        C, N = wide(Q, .0005)
        T = tangent(C)
        N = unit(np.broadcast_to([0, .1, -1.], C.shape))
        out.append(('grille bar whole', 'chrome', rail(C, np.cross(T, N), N, np.array([(.0098, -.004), (.0085, .003), (.0022, .0075), (-.0022, .0075), (-.0085, .003), (-.0098, -.004)]), crease=24)))
        return out

    def do_front_low(s):
        f, E = s.fields(), s.bend(-1., s.dam)
        net = lambda q, y, g: s.round_end(-1., q, y, g, s.dam)
        out = [('intake', 'black', well(net((0, .41), (.17, .37), .02), f.intake, gap=.001, depth=.09)),
               ('duct', 'gloss', well(net((.44, .73), (.20, .36), .018), f.duct, gap=.001, depth=.060))]
        # A net of folded lozenges stands in the opening.
        cells, hw, hh = [], .0165, .0078
        for j in range(16):
            y = .196 + .0104 * j
            for i in range(-12, 13):
                x = .0375 * (i + .5 * (j % 2))
                if x > -.001:
                    tips = np.array([[x - hw, y], [x, y - hh], [x + hw, y], [x, y + hh]])
                    if (s.r_intake(tips) < .004).all():
                        cells.append(tips)
        tips = np.array(cells if mesh.LITE < 2 else cells[:1])
        P, _ = s.on(E, np.abs(tips.reshape(-1, 2)))
        P = P.reshape(-1, 4, 3); P[:, :, 0] = tips[:, :, 0]
        mid = P.mean(1)
        P[:, :, 2] += .034; mid[:, 2] += .023
        V = np.concatenate([P, mid[:, None]], 1)
        F = (np.arange(len(V))[:, None, None] * 5 + np.array([[k, (k + 1) % 4, 4] for k in range(4)])[None]).reshape(-1, 3)
        out.append(('mesh', 'dark', facing(smooth(V.reshape(-1, 3), F, 5), (0, 0, -1))))
        x = np.linspace(0, .378, 10)
        C, N = s.on(E, np.stack([x, np.full_like(x, .274)], 1), -.012)
        out.append(('bar', 'gloss', rail(C, N, (0, 1, 0), rounded_box(.034, .0095, .003, 2), cap=False)))
        out += s.frame(E, rounded([(.462, .218), (.690, .218), (.700, .338), (.474, .338)], .018, 7), .002, .007, .009, label='duct frame', mat='gloss')
        # A fog lamp in each brake duct.
        c, n = s.spot(E, .580, .278, -.030, .95)
        out += [('fog ' + k, mat, m) for k, mat, m in s.burner(c, .047, n) if k != 'shell']
        out.append(('fog ring', 'chrome', lathe([(-.03, .0455), (.012, .0490), (.0155, .0480), (.0140, .0440), (.004, .0435)], c, n, 40)))
        q = np.linspace(.470, .694, 14)
        for y in (.240, .316):
            for side in (0, 1):
                m = np.abs(q - .580) > .050
                r = q[m & ((q > .58) == bool(side))]
                if len(r) > 1:
                    C, N = s.on(E, np.stack([r, np.full_like(r, y)], 1), -.022)
                    out.append(('blade', 'trim', rail(C, N, (0, 1, 0), rounded_box(.026, .007, .002, 1))))
        # Splitter on two chrome stays, with a bright edge.
        p = s.low_path(-1., .153)
        T = tangent(p)
        A = unit(np.cross((0, 1., 0), T))
        left = np.linalg.norm(np.diff(p, axis=0), axis=1)[::-1].cumsum()[::-1]
        left = np.r_[left, 0]
        reach = .046 * np.clip(left / .30, 0, 1) ** .7
        k = thin(p, 1.5e-4, .10)
        out.append(('splitter', 'gloss', rail((p + A * (reach - .055)[:, None])[k], A[k], (0, 1, 0), rounded_box(.112, .012, .005, 3), cap=False)))
        out.append(('splitter line', 'accent', rail((p + A * (reach + .0012)[:, None])[k], A[k], (0, 1, 0), rounded_box(.004, .0065, .0015, 2), cap=False)))
        foot, _ = s.on(E, [[.415, .176]], .002)
        for x in (.410,):
            a, b = np.array([x, .158, foot[0, 2] - .036]), np.array([x, .222, foot[0, 2] - .001])
            out.append(('stay', 'chrome', rail(np.stack([a, (a + b) / 2, b]), (1, 0, 0), unit(np.cross(b - a, (1, 0, 0))), circle(.0038, 10), crease=60)))
            for p_ in (a, b):
                out.append(('stay', 'chrome', ellipsoid(p_, (.0075, .0075, .0075), 12, 8)))
        # Tow eye on the right.
        c = np.array([.424, .300, foot[0, 2] - .010])
        t = np.linspace(0, 2 * np.pi, 37)[:-1]
        ring = c + np.stack([0 * t, .0270 * np.sin(t), -.018 + .0270 * np.cos(t)], 1)
        T = unit(np.roll(ring, -1, 0) - np.roll(ring, 1, 0))
        out.append(('tow whole', 'accent', rail(ring, np.cross(T, (1., 0, 0)), (1, 0, 0), rounded_box(.0095, .010, .003, 2), closed=True)))
        return out

    def low_path(s, sign, y):
        """The foot of the spoiler or the valance, as points from the centre plane to the arch."""
        sweep, z0, half = (s._sweep, 2.374, .866) if sign < 0 else (s._tuck, 2.337, .862)
        x = np.linspace(0, .79, 30)
        stop = 1.826 if sign < 0 else 1.662
        p = flow(np.vstack([np.stack([x, sign * (z0 - sweep(x))], 1), [[half, sign * 2.215]], [[half, sign * stop]]]), .030)
        return np.stack([p[:, 0], np.full(len(p), y), p[:, 1]], 1)

    # ---- tail ---------------------------------------------------------------
    def do_tail(s):
        f, E = s.fields(), s.bend(1.)
        net = lambda y=(.52, .92): s.round_end(1., (.63, .89), y, .012 * min(coarse(), 2))
        out = [('tail', 'gloss', well(net(), f.tail, gap=.0015, depth=.046))]
        out += s.frame(E, rounded([(.6555, .5375), (.8695, .5375), (.8695, .8995), (.6555, .8995)], [.008, .018, .018, .008], 6), .0005, .0060, .009, mat='gloss', label='tail frame')
        bands = ((.535, .627, 'red'), (.627, .712, 'lens'), (.712, .800, 'orange'), (.800, .902, 'red'))
        for k, (a, b, mat) in enumerate(bands):
            cover = inside(f.tail, lambda P, Q, a=a: a - P[:, 1] + (.0012 if a > .54 else -9), lambda P, Q, b=b: P[:, 1] - b + (.0012 if b < .90 else -9))
            out.append(('tail lens', mat, panel(net((a - .012, b + .012)), cover, gap=.0040 if 0 < k < 3 else .0040, radius=.0045, depth=.010, offset=.0045)))
            bowl = s.fluted(E, (.664, .862), (a + .011, b - .011), -.036, 6, 'y', .0030, 3, .5)
            out.append(('tail bowl', 'print', s.dyed(bowl, 393)) if mat == 'orange' else ('tail bowl', 'chrome', bowl))
            if k:
                q = np.linspace(.6590, .8670, 12)
                C, N = s.on(E, np.stack([q, np.full(12, a)], 1), -.001)
                out.append(('tail bar', 'gloss', rail(C, N, (0, 1, 0), rounded_box(.014, .0050, .0015, 1))))
        # Four streaks of red in the lowest lamp, and two that hold the brake light between them.
        out += s.streaks(E, (.664, .862), (.546, .616), -.036, 4, 'lamp-red', 'tail glow', 'y', .74, .0044, .5)
        for a, b in ((.8095, .8245), (.8775, .8925)):
            out += s.streaks(E, (.664, .862), (a, b), -.014, 1, 'lamp-red', 'tail glow', 'y', .50, .0010, .2)
        # The brake light: a block of nine by three cells inside the upper ring.
        for i in range(8 if not mesh.LITE else 0):
            for j in range(3):
                q, y = .6935 + .0198 * i, .833 + .0178 * j
                c, n = s.spot(E, q, y, -.014, .2)
                side = unit(np.cross((0, 1., 0), n))
                out.append(('stop', 'stop', plate(rounded([(-.0083, -.0070), (.0083, -.0070), (.0083, .0070), (-.0083, .0070)], .002, 2), .004,
                                                  lambda a, b, h, c=c, n=n, side=side: c + side * a[:, None] + np.array([0, 1., 0]) * b[:, None] + n * h[:, None], .0012)))
        if mesh.LITE:
            C, N = s.on(E, [[.688, .851], [.763, .851], [.838, .851]], -.012)
            out.append(('stop', 'stop', rail(C, (0, 1, 0), N, rounded_box(.050, .004, .001, 1))))
        for q in (.715, .763, .811):
            C, N = s.on(E, [[q, .728], [q, .756], [q, .784]], -.020)
            out.append(('amber bulb', 'amber', rail(C, np.cross(tangent(C), N), N, circle(.0060, 10), crease=60)))
        c, n = s.spot(E, .763, .6695, -.024, .3)
        out.append(('reverse bulb', 'chrome', facing(lathe([(.0, .021), (.010, .0185), (.016, .011), (.018, .0005)], c, n, 24), n)))
        if not mesh.LITE:
            for a, b, mat in bands:
                for q in np.linspace(.672, .853, 15):
                    C, N = s.on(E, [[q, a + .008], [q, (a + b) / 2], [q, b - .008]], .0046)
                    out.append(('rib', mat, rail(C, np.cross(tangent(C), N), N, np.array([(.0036, 0), (0, .0016), (-.0036, 0), (0, -.001)]), cap=False, crease=20)))
        return out

    def do_rear_low(s):
        f, E = s.fields(), s.bend(1., s.skirt_r)
        net = lambda q, y, g: s.round_end(1., q, y, g, s.skirt_r)
        out = [('pipe well', 'black', well(net((.42, .69), (.19, .34), .016), f.pipe, gap=.001, depth=.10)),
               ('mid wall', 'black', well(net((0, .42), (.14, .36), .03), f.mid, gap=.001, depth=.05, floor=False))]
        ramp_ = grid(lambda u, v: np.stack([.41 * u, .165 + .172 * v ** 1.5, 1.86 + .470 * v], 1), 8, 14)
        out.append(('ramp', 'gloss', facing(ramp_, (0, -.4, 1))))
        for x in (.100, .245):
            z = np.linspace(2.00, 2.372, (16, 7, 4)[mesh.LITE])
            v = (z - 1.86) / .470
            up = np.minimum(.165 + .172 * np.minimum(v, 1.) ** 1.5, .333)
            low = .164 + .036 * step(z, 2.20, 2.372)
            outline = np.vstack([np.stack([z, up], 1), np.stack([z, low], 1)[::-1]])
            for way in (1, -1):
                out.append(('fin', 'gloss', facing(plate(outline, .0045, lambda a, b, h, x=x, way=way: np.stack([x + way * h, b, a], 1), .0015), (way, 0, 0))))
            C = np.vstack([np.stack([np.full_like(z, x), low - .001, z], 1), [[x, float(up[-1]), z[-1] + .001]]])
            out.append(('fin edge', 'accent', rail(C, (1, 0, 0), np.cross((1, 0, 0), tangent(C)), rounded_box(.012, .0050, .0015, 1))))
        path = flow(np.array([(.0, .3385), (.3725, .3385), (.3945, .1560)]), .008, .003)
        path = np.vstack([path[:-3], dense(np.array([(.3950, .1560), (.55, .1560), (.80, .1560), (1.27, .1560)]), .012, closed=False)])
        path[:, 0] = np.maximum(path[:, 0], 0)
        C, N = s.on(E, path, .0040)
        T = tangent(C)
        k = thin(C, 1.5e-4)
        ok = C[k][:, 2] > 1.664
        out.append(('ramp line', 'accent', rail(C[k][ok], np.cross(T, N)[k][ok], N[k][ok], rounded_box(.0070, .0060, .0018, 2), cap=False)))
        out += s.frame(E, s.pipe_frame, .002, .0085, .0080, .0026, label='pipe frame')
        for tag, places, r in (('@-turbo', (.548,), .0480), ('@turbo', (.500, .600), .0435)):
            for x in places:
                c, n = s.spot(E, x, .267, .022, 1.)
                out.append(('pipe' + tag, 'chrome', lathe([(-.10, r - .003), (.012, r), (.0185, r - .0008), (.0215, r - .0038), (.0205, r - .0078), (.014, r - .0100), (-.018, r - .0112)], c, n, 44)))
                out.append(('pipe in' + tag, 'dark', facing(lathe([(-.105, r - .0125), (-.018, r - .0112)], c, n, 32).flipped(), n)))
                out.append(('pipe end' + tag, 'black', facing(lathe([(-.105, .001), (-.105, r - .012)], c, n, 24), (0, 0, 1))))
        # A red strap to pull him out by, under the bumper, and rubber behind the wheels.
        t = np.linspace(0, 1, (30, 14, 8)[mesh.LITE])
        k = np.linspace(0, 1, 9)
        y = np.interp(t, k, [.372, .356, .315, .268, .230, .220, .234, .285, .365])
        lift = np.interp(t, k, [.004, .015, .026, .029, .022, .012, .005, .004, .004])
        for _ in range(2):
            y[1:-1], lift[1:-1] = (y[:-2] + 2 * y[1:-1] + y[2:]) / 4, (lift[:-2] + 2 * lift[1:-1] + lift[2:]) / 4
        rim_ = [s.on(E, np.stack([np.full_like(t, d), y], 1), lift)[0] for d in (-.017, .017)]
        C, A = (rim_[0] + rim_[1]) / 2, unit(rim_[1] - rim_[0])
        strap = rail(C, A, np.cross(tangent(C), A), rounded_box(.034, .0042, .0015, 1), cap=False)
        out.append(('strap whole', 'print', s.dyed(strap, 349)))
        c, n = s.spot(E, 0., .352, .018, 1.)
        out.append(('strap bolt whole', 'chrome', lathe([(-.010, .0085), (.002, .0085), (.0045, .0060), (.0045, .0001)], c, n, 14)))
        flap = rounded([(.700, .240), (.900, .240), (.908, .078), (.706, .074)], .012, 4)
        for way in (-1, 1):
            out.append(('flap@-rally', 'trim', facing(plate(flap, .004, lambda a, b, h, way=way: np.stack([a, b, s.rear + s.arch + .074 + way * h + .10 * (.240 - b)], 1), .001), (0, 0, way))))
        # What closes the bodywork between tailgate and bumper, and the grip with the lamps over the plate.
        shut = inside(lambda P, Q: P[:, 1] - .5325, lambda P, Q: .46 - P[:, 1])
        out.append(('sash r', 'trim', panel(s.round_end(1., (0, .90), (.45, .55), .02), shut, gap=0., radius=.001, depth=.01, offset=-.002)))
        x = np.linspace(0, .262, 12)
        G = s.bend(1.)
        C, N = s.on(G, np.stack([x, np.full_like(x, .779)], 1), .008)
        k = np.sqrt(np.clip(1 - np.clip((x - .240) / .022, 0, 1) ** 2, .05, 1))
        out.append(('grip', 'gloss', rail(C, N, (0, 1, 0), rounded_box(.042, .034, .010, 4), scale=np.stack([.6 + .4 * k, k], 1), cap=False)))
        C, N = s.on(G, np.stack([x[:11], np.full(11, .789)], 1), .0285)
        out.append(('grip line', 'chrome', rail(C, N, (0, 1, 0), rounded_box(.005, .006, .002, 2), cap=False)))
        C, _ = s.on(G, [[.110, .7625], [.150, .7625], [.190, .7625]], .010)
        out.append(('plate lamp', 'light', rail(C, (0, 0, 1), (0, 1, 0), rounded_box(.018, .006, .002, 1))))
        return out

    # ---- roof ---------------------------------------------------------------
    lip_half = .575

    def lip_line(s, x):
        return 2.128 - .09 * x * x - .8 * np.maximum(np.abs(x) - .50, 0) ** 2

    def ridge(s, x, z):
        """Height of the roof and of the lip that carries it on."""
        x = np.minimum(np.abs(x), s.lip_half)
        z0 = 1.965
        slope = float((s._roof(1.96) - s._roof(1.86)) / .10)
        on = np.clip((z - z0) / (s.lip_line(x) - z0), 0, 1)
        return np.where(z < z0, s._roof(np.minimum(z, z0)) - s._crown(x), s._roof(z0) - s._crown(x) + .003 + slope * (z - z0) + .012 * on ** 2)

    @property
    def perch(s):
        return 1.955, 2.120, s.ridge

    def do_spoiler(s):
        z0 = 1.965

        def section(u, v):
            x = s.lip_half * (2 * u - 1)
            end = np.sqrt(np.maximum(1 - np.abs(2 * u - 1) ** 40, 0))
            ze = s.lip_line(x)
            t, b = np.clip(v / .46, 0, 1), np.clip((v - .54) / .46, 0, 1)
            e = np.clip((v - .46) / .08, 0, 1) * np.pi
            z = np.where(v <= .46, z0 + (ze - z0) * t, np.where(v >= .54, ze + (z0 + .02 - ze) * b, ze + .0065 * np.sin(e)))
            y = s.ridge(x, np.minimum(z, ze))
            along = np.clip((z - z0) / (ze - z0), 0, 1)
            deep = .040 + (.013 - .040) * step(along, 0, 1)
            y = np.where(v <= .46, y, np.where(v >= .54, y - deep, y - .0065 + .0065 * np.cos(e)))
            mid = s.ridge(x, np.minimum(z, ze)) - deep / 2
            return np.stack([x, mid + (y - mid) * end, z], 1)
        m = grid(section, 44, 26)
        m = m if (m.N[:, 1] * (m.P[:, 1] - m.P[:, 1].mean())).sum() > 0 else m.flipped()
        u = np.linspace(-.15, .15, 12)
        C = np.stack([u, s.ridge(u, s.lip_line(u)) - .0065, s.lip_line(u) + .0062], 1)
        return [('spoiler whole', 'paint', m), ('stop whole', 'stop', rail(C, (0, 0, 1), (0, 1, 0), rounded_box(.004, .0085, .0015, 2)))]

    def do_roof_rails(s):
        """Drip rails from the foot of the screen to the tail, and the long bars above them."""
        top = s.lid(s.shell)
        z = np.r_[np.linspace(-.862, -.842, 5), np.linspace(-.80, -.26, 26), np.linspace(-.20, 1.92, 38), np.linspace(1.945, 1.965, 5)]
        C, N = s.on(top, np.stack([s.hem_plan(z) + .002, z], 1), .0015)
        T = tangent(C)
        e = np.minimum(np.minimum(z + .862, 1.965 - z) / .02, 1)
        k = np.sqrt(np.clip(1 - (1 - e) ** 2, .04, 1))
        side = unit(np.cross(T, N))
        out = [('gutter', 'chrome', rail(C, side, N, np.array([(.0070, -.003), (.0066, .0032), (.0036, .0062), (0, .0050), (-.0036, .0040), (-.0060, 0), (-.0060, -.003)]), scale=np.stack([k, k], 1), crease=44))]
        z = np.r_[-.060, -.060 + .10 * np.linspace(0, 1, 11)[1:] ** 1.8, np.linspace(.10, 1.62, 12), 1.780 - .10 * np.linspace(1, 0, 11)[:-1] ** 1.8, 1.780]
        x = .566 - .010 * step(z, .9, 1.8)
        e = np.minimum(z + .060, 1.780 - z)
        up = .040 * np.sqrt(np.clip(1 - np.clip(1 - e / .10, 0, 1) ** 2.4, 0, 1)) + .004
        C = s.on(top, np.stack([x, z], 1), 0.)[0] + np.stack([0 * z, up, 0 * z], 1)
        T = tangent(C)
        out.append(('rail', 'gloss', rail(C, np.cross(T, (1., 0, 0)), (1, 0, 0), circle(.0095, 14, .0125), crease=60)))
        for zf in (-.045, .56, 1.16, 1.765):
            base, _ = s.on(top, [[float(np.interp(zf, z, x)), zf]], .003)
            tip = np.array([base[0, 0], float(np.interp(zf, z, C[:, 1])), zf])
            out.append(('rail foot', 'trim', rail(np.stack([base[0], base[0] + [0, .006, 0]]), (1, 0, 0), (0, 0, 1), rounded_box(.036, .078, .010, 2))))
            if .1 < zf < 1.6:
                out.append(('rail post', 'gloss', rail(np.stack([base[0], tip]), (1, 0, 0), (0, 0, 1), rounded_box(.014, .042, .006, 2))))
        return out

    # ---- small parts ----------------------------------------------------------
    def do_strip(s):
        """The rubber strip along the flank, in as many pieces as there are panels."""
        out, w = [], s.wall(s.shell, .30)
        y0 = .7335
        cuts = ((-2.150, -.8045), (-.7985, .2425), (.2485, 1.1025), (1.1085, 2.186))
        for a, b in cuts:
            z = np.r_[a, a + .003, a + .008, np.linspace(a + .02, b - .02, max(4, int((b - a) / .09))), b - .008, b - .003, b]
            C, N = s.on(w, np.stack([z, np.full_like(z, y0)], 1), 0.)
            up = unit(np.cross(tangent(C), N)); up *= np.sign(up[:, 1:2])
            e = np.minimum(z - a, b - z) / .008
            k = np.sqrt(np.clip(1 - np.clip(1 - e, 0, 1) ** 2, .12, 1))
            out.append(('strip', 'trim', rail(C, up, N, np.array([(.0130, -.002), (.0130, .005), (.0105, .0095), (.004, .0110), (-.004, .0110), (-.0105, .0095), (-.0130, .005), (-.0130, -.002)]), scale=np.stack([k, k], 1), crease=50)))
            if mesh.LITE < 2:
                out.append(('strip line', 'chrome', rail((C + N * .0108)[2:-2], up[2:-2], N[2:-2], np.array([(.0036, -.001), (.0022, .0016), (-.0022, .0016), (-.0036, -.001)]), crease=50)))
        return out

    def do_handles(s):
        out, f = [], s.fields()
        w = s.wall(s.shell, .30)
        for (a, b), y, g in zip(s.grips, s.grip_y, f.grips):
            out.append(('grip well', 'black', well(w.lattice(np.arange(a - .02, b + .025, .010 * min(coarse(), 2.4)), np.arange(y - .032, y + .036, .010 * min(coarse(), 2))), g, gap=.001, depth=.024)))
            out += s.frame(w, rounded([(a, y - .0215), (b, y - .0215), (b, y + .0215), (a, y + .0215)], .012, 6), .0005, .0062, .0075, label='grip frame')
            z = np.linspace(a + .010, b - .048, 8)
            C, N = s.on(w, np.stack([z, np.full(8, y + .003)], 1), -.004)
            up = np.broadcast_to([0, 1., 0], C.shape)
            out.append(('handle', 'gloss', rail(C, up, np.cross((0, 0, 1.), up) * [-1, 1, 1], rounded_box(.0285, .013, .005, 3))))
            c, n = s.on(w, [[b - .026, y]], -.018)
            out.append(('lock', 'chrome', facing(lathe([(0, .0125), (.012, .0120), (.0145, .0095), (.0140, .0006)], c[0], n[0], 22), n[0])))
        return out

    def do_mirror(s):
        c = np.array(s.mirror)
        rim = rounded([(-.092, -.052), (.080, -.060), (.098, -.050), (.100, .034), (.086, .054), (-.080, .056), (-.096, .040)], .018, 8)
        ring = np.vstack([rim, rim[:1]])
        long = np.r_[0, np.cumsum(np.hypot(*np.diff(ring, axis=0).T))]
        at = lambda u: np.stack([np.interp((u % 1.) * long[-1], long, ring[:, k]) for k in (0, 1)], 1)

        def shell(u, v, k=1.):
            t = np.sin(v * np.pi / 2)
            xy = at(u) * (np.maximum(1 - t ** 3.4, 0) ** (1 / 2.6))[:, None] * k
            return c + np.stack([xy[:, 0], xy[:, 1] + .03 * xy[:, 0], -(.092 + .12 * xy[:, 0]) * t * k + .14 * xy[:, 0]], 1)
        u = np.linspace(0, 1, 721)[:-1]
        q = at(u)
        outer = u[np.argmin(np.abs(q[:, 1] + .012) + 9 * (q[:, 0] < 0))]
        inner = u[np.argmin(np.abs(q[:, 1] + .012) + 9 * (q[:, 0] > 0))]
        first, last = (outer, inner) if outer < inner else (outer, inner + 1)
        above = at(np.array([(first + last) / 2]))[0, 1] > 0
        spans = ((first, last), (last, first + 1)) if above else ((last, first + 1), (first, last))
        out = []
        for mat, (p, r), k in (('accent', spans[0], 1.), ('gloss', spans[1], .975)):
            m = grid(lambda u, v: shell(p + (r - p) * u, v * .999, k), 32, 10)
            out.append(('mirror', mat, m if ((m.P - c) * m.N).sum() > 0 else m.flipped()))
        edge = lambda u, k, z: c + np.stack([at(u)[:, 0] * k, at(u)[:, 1] * k + .03 * at(u)[:, 0], .14 * at(u)[:, 0] + z], 1)
        m = grid(lambda u, v: edge(u, np.interp(v, [0, .34, .67, 1], [1, .985, .93, .915]), np.interp(v, [0, .34, .67, 1], [0, .006, .005, -.006])), 60, 3)
        out.append(('mirror rim', 'gloss', facing(m, (0, 0, 1))))
        out.append(('mirror glass', 'chrome', facing(grid(lambda u, v: edge(u, .92 * v, -.005 + .002 * (1 - v ** 2)), 44, 5), (0, 0, 1))))
        # A black corner plate carries it.
        t = np.linspace(0, 1, 9)
        foot, _ = s.on(s.wall(s.shell, .30), [[float(c[2]) - .03, float(s.belt(c[2])) + .050]], -.004)
        A, B = foot[0], c + [-.060, -.030, -.040]
        C = A + (B - A) * t[:, None]
        T = tangent(C)
        side = np.broadcast_to([0, 0, 1.], C.shape)
        out.append(('mirror foot', 'gloss', rail(C, side, np.cross(side, T), circle(1, 16), scale=np.stack([.046 - .012 * t, .015 - .002 * t], 1), crease=50)))
        tri = rounded([(-.735, .912), (-.560, .918), (-.560, 1.030), (-.640, 1.030)], .012, 5)
        return out

    mirror = (.985, .992, -.478)

    def do_wipers(s):
        out = []
        up = across(lambda Q, lift: s.on(s.pane(s.shell, (-1.02, .86), (-.36, 1.485)), Q, lift))
        for a, b, y0, y1, px in ((-.62, -.02, .165, .205, -.42), (-.05, .55, .178, .190, .12)):
            u = np.linspace(0, 1, 20)
            C, N = up(np.stack([a + (b - a) * u, y0 + (y1 - y0) * u], 1), .008)
            T = tangent(C)
            out.append(('wiper whole', 'black', rail(C, np.cross(T, N), N, rounded_box(.012, .015, .004, 2))))
            v = np.linspace(0, 1, 12)
            C, N = up(np.stack([px + (a * .5 + b * .5 - px) * v, .068 + ((y0 + y1) / 2 - .068) * v], 1), .010 + .016 * np.sin(np.pi * np.minimum(v * 1.15, 1)))
            T = tangent(C)
            out.append(('wiper whole', 'black', rail(C, np.cross(T, N), N, rounded_box(.018, .009, .003, 2), scale=np.stack([1.2 - .5 * v, np.ones(12)], 1))))
            out.append(('wiper whole', 'black', lathe([(-.03, .0165), (.004, .0165), (.010, .013), (.012, .001)], C[0], N[0], 20)))
        return out

    def do_trimmings(s):
        """Cowl louvres, bonnet pins and aerial."""
        out, f = [], s.fields()
        pane = s.pane(s.shell, (-1.02, .86), (-.36, 1.485))
        # Louvres in the cowl.
        lid = s.lid(s.shell)
        for x in np.arange(.02, .70, .022) if not mesh.LITE else ():
            a, b = float(s.cowl(x)) + .012, float(s.screen(x, .902)) - .006
            if b - a > .02:
                C, _ = s.on(lid, [[x, a], [x, b]], -.004)
                out.append(('louvre', 'black', rail(C, (1, 0, 0), (0, 1, 0), np.array([(.0033, -.004), (.0022, .004), (-.0022, .004), (-.0033, -.004)]))))
        # Bonnet pins with their loops.
        for x, z in ((.560, -2.150),):
            c, n = s.on(lid, [[x, z]], 0.)
            out.append(('pin', 'chrome', facing(lathe([(0, .026), (.0022, .0252), (.0034, .0235), (.0034, .0095), (.012, .0070), (.0135, .0050), (.0135, .0004)], c[0], n[0], 30), n[0])))
            C, _ = s.on(lid, [[x - .018, z + .003], [x + .020, z - .003]], .0095)
            out.append(('pin', 'accent', rail(C, (0, 0, 1), (0, 1, 0), circle(.0028, 8), crease=60)))
        # A short aerial at the back of the roof.
        base, _ = s.on(lid, [[0., 1.62]], 0.)
        out.append(('aerial whole', 'gloss', lathe([(0, .022), (.004, .021), (.014, .012), (.020, .006)], base[0], (0, 1, 0), 24)))
        t = np.linspace(0, 1, 8)
        C = base[0] + np.stack([0 * t, .016 + .17 * t, .17 * t + .03 * t * t], 1)
        out.append(('aerial whole', 'gloss', rail(C, (1, 0, 0), np.cross(tangent(C), (1., 0, 0)), circle(1, 8), scale=np.stack([.0032 - .0016 * t] * 2, 1), crease=60)))
        return out

    # ---- what a tune adds -------------------------------------------------------
    def do_tune(s):
        return tune.parts(s)

    def kit(s):
        out, top = [], s.lid(s.shell)
        high = lambda x, z, lift: s.on(top, np.stack([np.abs(x), z], 1), 0.)[0][:, 1] + lift

        def scoop(u, v, k=1.):
            x, z = (2 * u - 1) * (.205 - .015 * v), -1.840 + .56 * v
            up = (1 - step(np.abs(x), .150 - .012 * v, .200 - .015 * v)) * (1 - step(v, .22, 1.)) * .066
            return np.stack([x, high(x, z, .0015 + up * k), z + .020 * (2 * u - 1) ** 4], 1)
        out.append(('scoop whole@turbo', 'paint', facing(grid(scoop, 56, 26), (0, 1, 0))))
        lip = scoop(np.linspace(0, 1, 49), np.zeros(49))
        out.append(('scoop lip whole@turbo', 'accent', rail(lip + [0, -.004, 0], (0, 0, 1), (0, 1, 0), circle(.0055, 10))))
        throat = grid(lambda u, v: scoop(u, 0 * u, 1 - v) + np.stack([0 * u, -.006 + 0 * u, .012 + .05 * np.sin(np.pi * v)], 1), 44, 5)
        out.append(('scoop throat whole@turbo', 'black', facing(throat, (0, 0, -1))))
        for x in (-.085, 0., .085):
            z = -1.828
            y = float(high(np.array([x]), np.array([z]), 0.)[0])
            out.append(('scoop vane whole@turbo', 'gloss', rail([[x, y, z], [x, y + .062, z]], (1, 0, 0), (0, 0, 1), rounded_box(.007, .05, .002, 2))))
        # Four lamps stand on the bumper in front of the grille.
        for x, r in ((.135, .083), (.405, .083)):
            z = -2.425 + float(s._sweep(x))
            y = .5285 + r + .016
            out += [(k + '@rally', mat, m) for k, mat, m in s.burner((x, y, z), r, (0, 0, -1))]
            out.append(('stand@rally', 'gloss', rail([[x, .524, z + .050], [x, y - r + .010, z + .020]], (1, 0, 0), (0, 0, 1), rounded_box(.052, .030, .006, 2))))
        for axle in (s.front, s.rear):
            z = axle + s.arch + .074
            flap = rounded([(.700, .300), (.900, .300), (.915, .085), (.705, .080)], .015, 5)
            for way in (-1, 1):
                out.append(('flap@rally', 'accent', facing(plate(flap, .004, lambda a, b, h, way=way, z=z: np.stack([a, b, z + way * h + .10 * (.300 - b)], 1), .001), (0, 0, way))))

        def vent(u, v, k=1.):
            x, z = (2 * u - 1) * (.150 + .02 * v), -.215 + .32 * v
            up = (1 - step(np.abs(x), .108 + .012 * v, .148 + .02 * v)) * (1 - step(v, .12, 1.)) * .056
            return np.stack([x, high(x, z, .0015 + up * k), z], 1)
        out.append(('roof vent whole@rally', 'gloss', facing(grid(vent, 40, 20), (0, 1, 0))))
        out.append(('roof vent whole@rally', 'black', facing(grid(lambda u, v: vent(u, 0 * u, 1 - v) + np.stack([0 * u, -.004 + 0 * u, .010 + 0 * u], 1), 36, 3), (0, 0, -1))))
        return out

    # ---- signs ----------------------------------------------------------------
    def badge(s, c, right, up, half):
        """The ring with its arrow and the name across it, in relief."""
        c, right, up = np.asarray(c, float), unit(right), unit(up)
        out_ = unit(np.cross(right, up))
        k = half / 50.
        put = lambda a, b, h: c + right * np.reshape(a, (-1, 1)) * k + up * np.reshape(b, (-1, 1)) * k + out_ * np.reshape(h, (-1, 1))
        a = np.linspace(0, 2 * np.pi, 57)[:-1]
        ring = put(43.5 * np.cos(a), 43.5 * np.sin(a), 0 * a)
        out = [('chrome', rail(ring, unit(ring - c), out_, rounded_box(12.5 * k, .010, .003, 3), closed=True))]
        out.append(('gloss', plate(np.stack([38 * np.cos(a), 38 * np.sin(a)], 1), .0035, put, .0008)))
        arrow = np.array([(26, 49), (51, 49), (51, 24), (42, 33), (35.5, 26.5), (28, 34), (34.5, 40.5)])
        out.append(('chrome', plate(arrow, .006, put, .0012, crease=25)))
        band = np.array([(-39, -10.5), (39, -10.5), (39, 10.5), (-39, 10.5)])
        out.append(('gloss', plate(band, .0062, put, .0010, crease=25)))
        glyph = {'V': [np.array([(0, 0), (4.4, 0), (6.2, 8.6), (8, 0), (12.4, 0), (8.6, 14), (3.8, 14)])], 'L': [np.array([(0, 0), (4.4, 0), (4.4, 10.4), (10.6, 10.4), (10.6, 14), (0, 14)])]}
        for i, ch in enumerate('VOLVO'):
            x0 = -36.6 + 14.9 * i
            if ch == 'O':
                t = np.linspace(0, 2 * np.pi, 29)[:-1]
                C = put(x0 + 6.4 + 4.7 * np.cos(t), 5.3 * np.sin(t), .0068 + 0 * t)
                T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0))
                out.append(('chrome', rail(C, np.cross(T, out_), out_, rounded_box(3.6 * k, .0022, .0006, 1), closed=True)))
            else:
                for g in glyph[ch]:
                    out.append(('chrome', plate(np.stack([x0 + g[:, 0], 7 - g[:, 1]], 1), .0022, lambda a, b, h: put(a, b, h + .0056), .0004, crease=25)))
        return out

    def do_signs(s):
        E, R = s.end(s.shell, -1.), s.end(s.shell, 1.)
        P, N = s.on(E, [[0, .6778]], .0085)
        out = [('badge f whole', mat, m) for mat, m in s.badge(P[0], (-1, 0, 0), np.cross(N[0], (-1., 0, 0)), .056)]
        P, N = s.on(R, [[0, .866]], .003)
        out += [('badge r whole', mat, m) for mat, m in s.badge(P[0], (1, 0, 0), np.cross(N[0], (1., 0, 0)), .036)]

        def atlas(x, y):
            return np.stack([x / 2048, 1 - y / 1024], 1)
        # The sun strip on the screen: read from ahead the letters run from the car's right to its left.
        pane = across(lambda Q, lift: s.on(s.pane(s.shell, (-1.02, .86), (-.36, 1.485)), Q, lift))
        u, v = (q.ravel() for q in np.meshgrid(np.linspace(0, 1, 25), np.linspace(0, 1, 5)))
        x = (u - .5) * (1.13 - .07 * v)
        P, N = pane(np.stack([x, .655 + .118 * v - .03 * x * x], 1), .0015)
        out.append(('banner whole', 'decal', Mesh(P, N, quads(24, 4), uv=atlas(531 + 988 * (1 - u), 894 - v * 113))))
        # The number on a white field in the corner of the rear window: what the car behind reads.
        u, v = (q.ravel() for q in np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 1, 5)))
        P, N = across(lambda Q, lift: s.on(R, Q, lift))(np.stack([.338 + (u - .5) * .250, 1.188 + (v - .5) * .205], 1), -.0030)
        out.append(('number whole', 'print', Mesh(P, N, quads(8, 4), uv=atlas(1671 + 242 * u, 413 - 84 * v))))
        for x0, w, uv in ((-.494, .230, lambda a, b: atlas(5 + a * 788, 1016 - 96 * b)), (.494, .150, lambda a, b: atlas(1001 + a * 507, 1016 - 96 * b))):
            u, v = (q.ravel() for q in np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 1, 3)))
            P, N = across(lambda Q, lift: s.on(R, Q, lift))(np.stack([x0 + (u - .5) * w, .585 + .030 * (v - .5)], 1), .002)
            out.append(('label whole', 'decal', Mesh(P, N, quads(8, 2), uv=uv(u, v))))
        return out

    # ---- unseen ---------------------------------------------------------------
    def do_under(s):
        def floor(u, v):
            z = -2.24 + 4.44 * v
            half = .845 - .32 * np.maximum(1 - step(np.abs(z - s.front), .34, .45), 1 - step(np.abs(z - s.rear), .34, .45)) - .10 * step(np.abs(z), 2.0, 2.24)
            return np.stack([half * u, .156 + 0 * u, z], 1)
        t = np.linspace(-1.5, 1.7, 24)
        C = np.stack([.10 + 0 * t, .150 + 0 * t, t], 1)
        box = np.stack([np.full(8, .0), np.full(8, .150), np.linspace(1.50, 1.88, 8)], 1)
        return [('floor', 'black', facing(grid(floor, 6, 60), (0, -1, 0))), ('pipe run', 'dark', rail(C, (1, 0, 0), (0, 1, 0), circle(.026, 10))),
                ('silencer whole', 'dark', rail(box, (1, 0, 0), (0, 1, 0), rounded_box(.62, .07, .03, 3)))]

    def do_backing(s):
        f = s.fields()
        clear = beside(f.arch, lambda P, Q: f.light(P, Q) + .014)
        side = s.fan((-2.26, 2.27), -.72, 1.30, 2.4).keep(inside(clear, lambda P, Q: -f.hem(P, Q) - .012, beside(f.lamp, f.amber, f.tail, f.gate, *f.grips), lambda P, Q: np.where(P[:, 1] > 1.0, -1., s.bonnet(P[:, 2]) - .03 - np.abs(P[:, 0])) * (P[:, 2] < -.8)))
        front = s.round_end(-1., (0, .90), (.40, .78), .05).keep(beside(f.lamp, f.amber, f.grille))
        back = s.round_end(1., (0, .90), (.42, .92), .05).keep(beside(f.tail))
        lid = s.lid(s.shell).lattice(np.arange(0, .84, .06), np.arange(-2.27, -.88, .06)).drop_bad()
        top = s.lid(s.shell).lattice(np.arange(.44, .74, .05), np.arange(-.36, 1.96, .07)).drop_bad().keep(lambda P, Q: f.hem(P, Q) - .022)
        out = []
        for m in (side, front, back, lid, top):
            m = m.surface(-.018)
            T = m.P[m.F]          # large faces would cut through the paint where the body folds inwards
            m.F = m.F[np.max([s.shell(q) for q in (T.mean(1), (T[:, 0] + T[:, 1]) / 2, (T[:, 1] + T[:, 2]) / 2, (T[:, 2] + T[:, 0]) / 2)], 0) < -.010]
            out.append(('backing', 'black', m))
        return out

    # ---- for the game -------------------------------------------------------
    def low_light(s, z):
        return s.belt(z) + .0125 + .017

    def high_light(s, z):
        return s.eaves(z) - .020 - .017

    def hem_at(s, P):
        return .574 - (np.asarray(P)[:, 1] - .944) * (.047 / .378) - np.abs(np.asarray(P)[:, 0])

    def measure(s):
        at = lambda patch, q, y, lift: [round(float(v), 4) for v in s.on(patch, [[q, y]], lift)[0][0]]
        E, R = s.end(s.shell, -1.), s.end(s.shell, 1.)
        return {'length': s.length, 'width': s.width, 'enamel': True, 'halogen': True, 'height': 1.430, 'front': s.front, 'rear': s.rear, 'r': s.r,
                'belt': .889, 'gutter': .690, 'cowl': -.930, 'deck': 2.225, 'roofF': -.405, 'roofR': 1.99, 'pillar': .246,
                'posts': [[.078, .246, 0.], [.086, 1.106, 0.]],
                'headlamp': at(E, .470, .666, .05), 'taillamp': at(R, .760, .845, .05), 'pipes': [[.548, .267, 2.360]], 'pair': [[.500, .267, 2.360], [.600, .267, 2.360]], 'pipe': .040,
                'wings': tune.places(s),
                'plates': [[0, .462, -2.408], [0, .700, round(float(s.on(R, [[0, .700]])[0][0, 2]) - .001, 4)]]}

    def house(s):
        out = super().house()
        # The glass of a side as one opening, then the two screens, as shares of those faces.
        v = np.linspace(0, 1, 21)
        zA, zD = s.corner(v, False), s.corner(v, True)

        def share(z, y):
            v1 = (y - s.belt(z) - .004) / (s.eaves(z) - s.belt(z) - .004)
            a, d = np.interp(v1, v, zA), np.interp(v1, v, zD)
            return np.stack([(z - a) / (d - a), v1], -1)
        rows, line = [], np.linspace(-.9, 2.1, 2400)
        for t in np.linspace(0, 1, 13):
            h = lambda z: s.low_light(z) * (1 - t) + s.high_light(z) * t
            on = line[s.r_light(np.stack([line, h(line)], 1)) < -.0165]
            z = on.min() + (on.max() - on.min()) * np.linspace(0, 1, 25)
            rows.append(share(z, h(z)))
        out['window'] = np.array(rows).transpose(1, 0, 2)
        for name, lo, hi, half in (('front', .094, .905, lambda y: np.interp(y, [.93, 1.35], [.740, .620])), ('back', .125, .875, lambda y: np.interp(y, [.944, 1.322], [.556, .510]))):
            face, cols = out[name], []
            for a in np.linspace(0, 1, 9):
                col = []
                for t in np.linspace(0, 1, 9):
                    vv = lo + (hi - lo) * t
                    P = [np.interp(vv, v, face[-1, :, k]) for k in range(3)]
                    col.append([a * float(half(P[1])) / P[0], vv])
                cols.append(col)
            out['pane ' + name] = np.array(cols)
        return out


    def relight(s, parts):
        """Paint runs on under the strip and the arches and is black there. That must not leak out beside them."""
        for label, mat, m in parts:
            if mat not in ('paint', 'side', 'top') or '@' in label:
                continue
            hid = (m.ao < .12) & (np.abs(s.shell(m.P)) < .0022)
            E = np.vstack([m.F[:, [0, 1]], m.F[:, [1, 2]], m.F[:, [2, 0]]])
            E = np.vstack([E, E[:, ::-1]])
            for _ in range(24):
                e = E[hid[E[:, 0]] & ~hid[E[:, 1]]]
                if not len(e):
                    break
                n = np.bincount(e[:, 0], minlength=len(hid))
                got = n > 0
                m.ao[got] = np.bincount(e[:, 0], m.ao[e[:, 1]], len(hid))[got] / n[got]
                hid &= ~got

    def do_look(s):
        """Plain wheels, only for judging the body."""
        out = []
        for axle in (s.front, s.rear):
            c = (.7845, s.r, axle)
            w, R, rim = .1285, s.r, .222
            prof = [(-w + .02, rim - .012), (-w, rim + .02), (-w - .001, rim + .045), (-w + .006, R - .016), (-w + .024, R), (w - .024, R), (w - .006, R - .016), (w + .001, rim + .045), (w, rim + .02), (w - .02, rim - .012)]
            out.append(('look tyre', 'tyre', lathe(prof[::-1], c, n=72)))
            out.append(('look rim', 'alloy', lathe([(w - .008, rim + .002), (w - .004, rim - .004), (w - .016, rim - .016), (-.06, rim - .030)], c, n=72)))
            for k in range(12):
                a = 2 * np.pi * k / 12
                t = np.linspace(0, 1, 9)
                rr = .035 + (rim - .045) * t
                C = np.stack([c[0] + .085 - .030 * (1 - t) ** 2 + 0 * t, c[1] + rr * np.sin(a), c[2] + rr * np.cos(a)], 1)
                T = tangent(C)
                out.append(('look spoke', 'alloy', rail(C, np.cross(T, [1., 0, 0]), (1, 0, 0), rounded_box(.028, .03, .008, 2), scale=np.stack([1 - .35 * t, 1 - .2 * t], 1))))
            out.append(('look hub', 'alloy', facing(lathe([(.075, .0005), (.078, .03), (.06, .052), (.02, .055)], c, n=36), (1, 0, 0))))
            out.append(('look disc', 'dark', facing(lathe([(.02, .05), (.02, .178)], c, n=48), (1, 0, 0))))
        return out
