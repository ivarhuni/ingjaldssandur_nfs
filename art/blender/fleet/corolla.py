"""Toyota Corolla, 1998. The saloon with the round eyes, as a touring car of its year."""
import numpy as np
from surf import *
from mesh import *
from body import *
import mesh
import tune
from tune import plane


def oval(c, w, h, tilt=0., p=2.3, n=72, back=None):
    """A soft oval in a plane. back is the reach on the far side, if it differs."""
    a = np.linspace(0, 2 * np.pi, n + 1)[:-1]
    f = lambda v: np.sign(v) * np.abs(v) ** (2 / p)
    x, y = f(np.cos(a)), f(np.sin(a)) * h
    x = x * np.where(x > 0, back or w, w)
    t = np.radians(tilt)
    return np.stack([c[0] + x * np.cos(t) - y * np.sin(t), c[1] + x * np.sin(t) + y * np.cos(t)], 1)


class COROLLA(Body):
    id = 'corolla'
    length, width, height_ = 4.318, 1.75, 1.36
    front, rear, r = -1.27, 1.20, .302
    arch = .334
    flare = (.043, .043)
    flare_to = (.68, .72)
    fine = 1.            # mesh spacing, 1 = close-up
    grips, grip_y = ((.045, .205), (.805, .965)), (.800, .812)      # door handles
    leave_out = {0: (), 1: ('wipers',), 2: ('wipers', 'backing', 'under', 'handles', 'trinkets')}

    def __init__(s):
        z = [-2.30, -1.95, -1.60, -1.20, -.70, -.20, .40, .90, 1.30, 1.75, 2.30]
        s._side = Sheet(z, [.05, .22, .38, .52, .64, .76, .86, .96], [
            [.766, .796, .806, .805, .800, .797, .797, .800, .805, .791, .738],
            [.782, .812, .823, .824, .820, .817, .817, .821, .825, .809, .756],
            [.788, .820, .832, .834, .833, .831, .832, .835, .837, .821, .768],
            [.786, .820, .834, .838, .839, .839, .840, .842, .843, .827, .774],
            [.777, .812, .829, .836, .840, .842, .843, .844, .843, .826, .772],
            [.756, .794, .815, .827, .834, .837, .838, .838, .837, .819, .763],
            [.728, .766, .790, .804, .813, .817, .819, .820, .817, .799, .742],
            [.688, .726, .751, .767, .776, .781, .784, .785, .782, .763, .706]])
        s._line = Curve([(-2.3, .690), (-1.7, .722), (-1.1, .742), (-.4, .754), (.4, .764), (1.2, .774), (1.8, .778), (2.3, .772)])
        s.belt = Curve([(-1.2, .852), (-.75, .872), (-.2, .888), (.4, .902), (1.0, .914), (1.5, .924), (2.0, .922), (2.4, .905)])
        zt = [-2.35, -2.12, -1.90, -1.65, -1.35, -1.05, -.75, -.20, .40, 1.00, 1.40, 1.75, 2.02, 2.20, 2.40]
        rows = []
        for x, hood, boot in ((0, [.612, .708, .775, .829, .874, .907, .930], [.952, .971, .968, .944, .89]),
                              (.25, [.610, .705, .772, .826, .872, .905, .927], [.950, .968, .965, .941, .887]),
                              (.45, [.602, .694, .762, .818, .865, .898, .918], [.945, .962, .958, .933, .879]),
                              (.62, [.588, .676, .745, .804, .852, .884, .900], [.937, .951, .946, .920, .866]),
                              (.76, [.568, .652, .722, .784, .833, .862, .876], [.927, .937, .931, .903, .848]),
                              (.88, [.540, .622, .694, .758, .807, .836, .856], [.914, .920, .912, .882, .826]),
                              (1.0, [.505, .585, .658, .724, .774, .805, .832], [.897, .900, .890, .858, .80])):
            rows.append(hood + [float(s.belt(q)) for q in zt[7:10]] + boot)
        s._top = Sheet(zt, [0, .25, .45, .62, .76, .88, 1.0], rows)
        s._nose = Curve([(.0, -2.07), (.13, -2.122), (.26, -2.146), (.38, -2.155), (.48, -2.156), (.57, -2.143), (.65, -2.112), (.73, -2.058), (.82, -1.965), (.95, -1.79)])
        s._sweep = Curve([(0, 0), (.15, .003), (.30, .016), (.45, .048), (.58, .100), (.70, .182), (.80, .285), (.90, .42), (1.0, .60), (1.15, .90)])
        s._wrap = Curve([(.0, .84), (.2, .90), (.4, .96), (.6, 1.0), (.8, 1.05), (1.0, 1.1)])
        s._tail = Curve([(.0, 2.04), (.14, 2.100), (.27, 2.132), (.39, 2.143), (.50, 2.142), (.60, 2.130), (.70, 2.112), (.80, 2.096), (.88, 2.080), (.95, 2.050), (1.04, 1.96), (1.15, 1.83)])
        s._tuck = Curve([(0, 0), (.2, .006), (.4, .030), (.55, .068), (.68, .130), (.80, .225), (.90, .345), (1.0, .50), (1.15, .80)])
        s._glass = Curve([(-1.1, .690), (-.8, .724), (-.4, .753), (.1, .770), (.6, .768), (1.0, .750), (1.35, .710), (1.7, .635), (2.1, .50)])
        s._lean = Curve([(-.2, -.02), (0, 0), (.1, .019), (.2, .048), (.30, .086), (.40, .135), (.5, .197), (.7, .34)])
        s._roof = Curve([(-.8, 1.180), (-.55, 1.262), (-.30, 1.322), (-.05, 1.354), (.20, 1.365), (.45, 1.363), (.70, 1.352), (.95, 1.326), (1.25, 1.272), (1.6, 1.18)])
        s._crown = Curve([(0, 0), (.2, .004), (.4, .017), (.55, .035), (.7, .066), (.9, .14)])
        s._screen = Curve([(.80, -1.045), (.92, -.845), (1.04, -.650), (1.16, -.455), (1.28, -.255), (1.40, -.04)])
        s._bow = Curve([(0, 0), (.2, .011), (.4, .046), (.55, .090), (.68, .148), (.80, .222), (.95, .34)])
        s._hatch = Curve([(.82, 1.665), (.94, 1.505), (1.05, 1.355), (1.16, 1.190), (1.26, 1.015), (1.36, .800)])
        s._round = Curve([(0, 0), (.2, .006), (.4, .026), (.55, .058), (.68, .106), (.80, .180), (.95, .30)])
        s._seams()

    # ---- form ------------------------------------------------------------
    def flares(s, z, y):
        """Soft arches with a pressed lip round the opening."""
        out = 0
        for axle, h, to in zip((s.front, s.rear), s.flare, s.flare_to):
            d = s.wheel(z, y, axle)
            out = out + h * (1 - step(d, s.arch + .012, to)) + .0055 * (1 - step(d, s.arch + .012, s.arch + .038))
        return out

    def side(s, z, y):
        line = .0065 * crest(y, s._line(z), .050, .30)
        cup = sum(.011 * bump(z, (a + b) / 2, .066) * bump(y, c, .024) for (a, b), c in zip(s.grips, s.grip_y))
        return s._side(z, y) + s.flares(z, y) + line - cup

    def top(s, x, z):
        # Two soft ridges run from the eyes to the screen pillars.
        ridge = .010 * crest(x, .335 + .20 * step(z, -2.0, -.85), .085, .30) * step(z, -2.10, -1.65) * (1 - step(z, -1.35, -.85))
        duck = .010 * bump(z, 2.055, .055) * (1 - step(np.abs(x), .50, .72))
        return s._top(z, x) + ridge + duck

    def nose(s, x, y):
        # The bumper stands a little proud below the grille, and the eyes bulge.
        shelf = .013 * (1 - step(y, .545, .586)) * (1 - step(x, .36, .56))
        eye = .011 * bump(x, .505, .135) * bump(y, .655, .085)
        return s._nose(y) + s._sweep(x) * s._wrap(y) - shelf - eye

    def tail(s, x, y):
        ax = np.abs(x)
        shelf = .017 * (1 - step(y, .542, .588)) * (1 - step(ax, .36, .58))
        plate = .015 * (1 - step(ax, .285, .345)) * step(y, .622, .652) * (1 - step(y, .778, .808))
        lamp = .006 * bump(ax, .62, .17) * bump(y, .772, .095)
        return s._tail(y) - s._tuck(x) + shelf - plate + lamp

    def glass(s, z, y):
        return s._glass(z) - s._lean(y - s.belt(z))

    def roof(s, x, z):
        return s._roof(z) - s._crown(x)

    def screen(s, x, y):
        return s._screen(y) + s._bow(x)

    def hatch(s, x, y):
        return s._hatch(y) - s._round(x)

    def edge_top(s, P): return .074 - .014 * step(P[:, 2], -1.6, -.7)
    def edge_nose(s, P): return .17
    def edge_tail(s, P): return .13
    def edge_roof(s, P): return .095
    def edge_pillar(s, P): return .060
    def edge_hatch(s, P): return .085
    def haunch(s, P): return .010 + .085 * step(P[:, 2], .85, 1.40) * step(np.abs(P[:, 0]), .50, .66)

    # ---- seams ------------------------------------------------------------
    nose0, tail0 = -1.45, 1.40

    def turn(s, P, sign, z0, x0=.35):
        """How far round the nose or the tail a point lies: the q of end()."""
        x = np.abs(P[:, 0])
        return np.minimum(x, x0) + .62 * np.arctan2(np.maximum(x - x0, 0), sign * (P[:, 2] - z0))

    def _seams(s):
        s.lip = Curve([(0, .624), (.70, .624), (.90, .618), (1.02, .592), (1.12, .548), (1.24, .480), (1.38, .36), (1.52, .02), (1.8, -1.2)])
        s.sill_r = Curve([(0, .702), (.70, .702), (.88, .694), (1.02, .660), (1.13, .604), (1.24, .520), (1.38, .39), (1.53, .02), (1.8, -1.2)])
        s.bonnet = Curve([(-2.3, .47), (-2.1, .508), (-2.0, .548), (-1.9, .594), (-1.75, .640), (-1.5, .682), (-1.2, .706), (-.9, .716), (-.6, .718)])
        s.cowl = Curve([(0, -.925), (.3, -.910), (.55, -.838), (.70, -.745), (.80, -.65), (.95, -.52)])
        s.hem_plan = Curve([(-1.0, .690), (-.78, .676), (-.58, .654), (-.38, .628), (-.18, .604), (.1, .590), (.4, .588), (.8, .580), (1.2, .57), (1.6, .56)])
        s.hem_rear = Curve([(.80, .622), (.95, .618), (1.05, .604), (1.15, .588), (1.25, .574), (1.40, .566)])
        s.gate_x = Curve([(.45, .394), (.62, .400), (.72, .430), (.80, .490), (.87, .560), (.915, .590), (.98, .602)])
        s.header = Curve([(0, -.232), (.2, -.226), (.4, -.204), (.6, -.156), (.75, -.10)])
        s.r_lamp = Region(oval((.516, .656), .142, .099, 5., 2.25, 96))
        s.r_side = Region(soft(oval((.768, .668), .080, .066, 3., 2.25, 72, .136), .006))
        s.r_grille = Region(oval((0, .668), .205, .057, 0, 2.5, 96))
        s.r_intake = Region(mirrored(rounded([(0, .400), (.33, .400), (.452, .385), (.492, .330), (.470, .235), (.43, .214), (0, .214)], [0, .10, .06, .05, .05, .03, 0], 8)))
        s.r_pocket = Region(oval((.682, .322), .088, .079, 0, 2.4, 64))
        tail = [(.404, .676), (.60, .668), (.80, .674), (.985, .700), (.945, .792), (.862, .862), (.70, .878), (.52, .874), (.416, .846)]
        s.r_tail = Region(soft(rounded(tail, [.045, 0, 0, .040, .05, .05, 0, 0, .055], 7), .009))
        belt = [(z, float(s.belt(z)) - .010) for z in np.linspace(-.655, 1.02, 12)]
        a = np.radians
        s.front_door = spline([(-.660, .868), (-.700, .74), (-.722, .56), (-.718, .40), (-.704, .215)], 8)
        s.middle_door = spline([(.262, .892), (.250, .72), (.232, .48), (.224, .215)], 8)
        ring = [(s.rear + .438 * np.cos(a(t)), s.r + .438 * np.sin(a(t))) for t in (112, 124, 136, 148, 160)]
        s.rear_door = spline([(1.040, .910), (1.036, .830)] + ring + [(.772, .360), (.766, .215)], 8)
        pts = lambda c: [tuple(p) for p in c]
        s.r_door1 = Region(pts(s.front_door) + pts(s.middle_door)[::-1] + [q for q in belt if -.64 < q[0] < .25][::-1])
        s.r_door2 = Region(pts(s.middle_door) + pts(s.rear_door)[::-1] + [q for q in belt if .27 < q[0] < 1.02][::-1])
        low = [(z, float(s.belt(z)) + .0125) for z in np.linspace(-.622, 1.050, 13)]
        top = [(1.088, .975), (1.066, 1.058), (.985, 1.142), (.845, 1.206), (.62, 1.248), (.35, 1.263), (.10, 1.254), (-.08, 1.218), (-.235, 1.146), (-.395, 1.045)]
        s.r_light = Region(soft(rounded(low + top, [.006] + [.03] * (len(low + top) - 1), 6), .010))

    def edge(s, P):
        """Half width of what lies between the sides: screen, roof, back window, boot."""
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
        w = step(z, .75, 1.15)
        cab = s.hem_plan(np.minimum(z, 1.6)) * (1 - w) + s.hem_rear(np.clip(y, .8, 1.4)) * w
        d = step(z + s._round(np.minimum(x, .95)), 1.42, 1.54)
        g = step(z, 1.90, 2.03)
        return cab * (1 - d) + (.602 * (1 - g) + s.gate_x(np.clip(y, .45, .98)) * g) * d

    def foot(s, x):
        """Front edge of the boot lid."""
        return 1.530 - s._round(np.minimum(x, .95))

    def _far(s, region, on, axes):
        """A region that only exists where on(P) holds."""
        def f(P, Q):
            m = on(P)
            out = np.full(len(P), .5)
            if m.any():
                out[m] = region(axes(P[m]))
            return out
        return f

    def fields(s):
        """Every seam as a signed distance, negative inside the part."""
        if hasattr(s, '_f'):
            return s._f
        zy = lambda P: P[:, (2, 1)]
        xy = lambda P: P[:, :2]
        nose = lambda P: np.stack([s.turn(P, -1., s.nose0), P[:, 1]], 1)
        rear = lambda P: np.stack([s.turn(P, 1., s.tail0), P[:, 1]], 1)
        ahead, behind = (lambda P: P[:, 2] < -1.5), (lambda P: P[:, 2] > 1.5)
        every = lambda P: np.ones(len(P), bool)
        f = s._f = type('F', (), {})()
        f.lamp = s._far(s.r_lamp, ahead, nose)
        f.wink = s._far(s.r_side, ahead, nose)
        f.grille = s._far(s.r_grille, ahead, xy)
        f.intake = s._far(s.r_intake, ahead, xy)
        f.pocket = s._far(s.r_pocket, ahead, nose)
        f.tail = s._far(s.r_tail, behind, rear)
        f.door1 = s._far(s.r_door1, every, zy)
        f.door2 = s._far(s.r_door2, every, zy)
        f.light = s._far(s.r_light, every, zy)
        f.arch = lambda P, Q: np.minimum(s.wheel(P[:, 2], P[:, 1], s.front), s.wheel(P[:, 2], P[:, 1], s.rear)) - s.arch
        f.sash = inside(lambda P, Q: P[:, 1] - s.belt(P[:, 2]) - .011, lambda P, Q: s.belt(P[:, 2]) - .008 - P[:, 1], lambda P, Q: -.650 - P[:, 2], lambda P, Q: P[:, 2] - 1.052)
        f.hem = lambda P, Q: np.abs(P[:, 0]) - s.edge(P)
        f.lip = lambda P, Q: P[:, 1] - s.lip(s.turn(P, -1., s.nose0))
        f.lid = inside(lambda P, Q: np.abs(P[:, 0]) - s.bonnet(P[:, 2]), lambda P, Q: .586 - P[:, 1], lambda P, Q: P[:, 2] - s.cowl(np.abs(P[:, 0])))
        f.boot = inside(f.hem, lambda P, Q: .588 - P[:, 1], lambda P, Q: s.foot(np.abs(P[:, 0])) - P[:, 2])
        f.sill_r = lambda P, Q: P[:, 1] - s.sill_r(s.turn(P, 1., s.tail0))
        return f

    def skirt(s, P):
        """The line above which the car is painted."""
        z = P[:, 2]
        return .218 + .088 * step(z, 1.72, 2.05) - .016 * step(-z, 1.66, 2.0)

    def sail(s, P):
        """Foot of the screen pillar."""
        return s.belt(P[:, 2]) + .004

    # ---- nets ---------------------------------------------------------------
    def fan(s, z, a0, a1, k=1.):
        """The side of the car as a net: z may be a number pair or a list."""
        g = .036 * k / s.fine
        z = np.arange(z[0], z[1] + g, g) if len(z) == 2 else z
        return s.flank(s.shell).lattice(z, np.arange(a0, a1 + g, g / .52)).drop_bad()

    def fore(s, q, y, g=.034):
        g = g / s.fine
        return s.end(s.shell, -1., s.nose0).lattice(np.arange(q[0], q[1] + g, g), np.arange(y[0], y[1] + g, g)).drop_bad()

    def aft(s, q, y, g=.034):
        g = g / s.fine
        return s.end(s.shell, 1., s.tail0).lattice(np.arange(q[0], q[1] + g, g), np.arange(y[0], y[1] + g, g)).drop_bad()

    def over(s, sign, z0, y0=.50):
        """(x, q): straight up, and past z0 turning over the end until it looks ahead or behind."""
        def ray(Q):
            x, q = Q[:, 0], Q[:, 1]
            a = np.maximum(sign * (q - z0), 0) / .40
            O = np.stack([x, np.full_like(x, y0), np.where(sign * (q - z0) > 0, z0, q)], 1)
            return O, np.stack([0 * a, np.cos(a), sign * np.sin(a)], 1), .95
        return Patch(s.shell, ray, flip=True)

    # ---- painted sheets ---------------------------------------------------
    def do_bonnet(s):
        f, g = s.fields(), .036 / s.fine
        net = s.over(-1., -1.78).lattice(np.arange(0, .80, g), graded((-2.345, g * .5), (-2.0, g * .7), (-1.7, g), (-.60, g))).drop_bad()
        return [('bonnet', 'top', panel(net, inside(f.lid, beside(f.lamp, f.grille)), radius=.0032))]

    def do_boot(s):
        f, g = s.fields(), .036 / s.fine
        net = s.over(1., 1.78).lattice(np.arange(0, .70, g), graded((1.36, g * .7), (1.7, g), (2.0, g * .7), (2.345, g * .5))).drop_bad()
        return [('boot', 'top', panel(net, inside(f.boot, beside(f.tail)), radius=.0032))]

    def do_wing(s):
        f, g = s.fields(), .036 / s.fine
        wing = inside(beside(f.arch, f.lamp, f.wink, f.door1), lambda P, Q: s.bonnet(P[:, 2]) - np.abs(P[:, 0]), less(f.lip),
                      lambda P, Q: s.skirt(P) - P[:, 1], meet(lambda P, Q: P[:, 2] + .775, lambda P, Q: P[:, 1] - s.sail(P)), lambda P, Q: P[:, 2] + .63)
        return [('wing', 'side', panel(s.fan(graded((-2.06, .010), (-1.85, .018), (-1.6, g), (-.60, g)), -.78, 1.05), wing, radius=.003, fine=1.6))]

    def do_door1(s):
        return [('door 1', 'side', panel(s.fan((-.76, .30), -.78, .75, 1.4), s.fields().door1))]

    def do_door2(s):
        return [('door 2', 'side', panel(s.fan((.19, 1.09), -.78, .75, 1.3), s.fields().door2))]

    def do_side(s):
        # Screen pillar, roof rail and quarter in one pressing.
        f, g = s.fields(), .036 / s.fine
        body = inside(beside(f.arch, f.tail, f.door1, f.door2, f.light, f.sash), less(f.hem),
                      meet(lambda P, Q: s.sail(P) - P[:, 1], lambda P, Q: .60 - P[:, 2]), less(f.sill_r), lambda P, Q: s.skirt(P) - P[:, 1], lambda P, Q: -.775 - P[:, 2])
        return [('side', 'side', panel(s.fan(graded((-.82, g * .7), (.0, g), (1.6, g), (1.85, .018), (2.09, .009)), -.78, 1.44), body, fine=1.7))]

    def do_roof(s):
        f, g = s.fields(), .030 / s.fine
        roof = inside(f.hem, lambda P, Q: s.header(np.abs(P[:, 0])) + .006 - P[:, 2], lambda P, Q: P[:, 2] - s.brow(np.abs(P[:, 0])))
        return [('roof', 'top', panel(s.lid(s.shell).lattice(np.arange(0, .66, g * 1.5), np.arange(-.27, .98, g * 1.8)).drop_bad(), roof))]

    def brow(s, x):
        """Where the roof ends above the back window."""
        return (.905) - .9 * s._round(np.minimum(x, .95))

    def do_bumper_f(s):
        f = s.fields()
        front = inside(beside(f.arch, f.lamp, f.wink, f.grille, f.intake, f.pocket, f.lid), f.lip, lambda P, Q: s.skirt(P) - P[:, 1])
        return [('bumper f', 'top', s.white(panel(s.fore((0, 1.30), (.16, .68)), front, fine=1.6)))]

    def do_bumper_r(s):
        f = s.fields()
        back = inside(beside(f.arch, f.tail, f.boot), f.sill_r, lambda P, Q: s.skirt(P) - P[:, 1])
        return [('bumper r', 'top', s.white(panel(s.aft((0, 1.32), (.17, .74)), back, fine=1.6)))]

    def white(s, m):
        """Both bumpers are white with the bands running through: a strip of their own on the livery sheet."""
        half = np.where(m.P[:, 2] > -.3, .713, .86)
        m.uv = np.stack([(1792 + np.clip(m.P[:, 0] / half, -.99, .99) * 244) / 2048, np.full(len(m.P), 1 - 397 / 1024)], 1)
        return m

    # ---- black below --------------------------------------------------------
    def do_sill(s):
        f = s.fields()
        sill = inside(lambda P, Q: P[:, 1] - s.skirt(P), lambda P, Q: .134 - P[:, 1], lambda P, Q: s.front - P[:, 2], lambda P, Q: P[:, 2] - s.rear, lambda P, Q: -f.arch(P, Q))
        return [('sill', 'trim', panel(s.fan((-1.00, .94), -.88, -.40), sill, gap=.0015, radius=.007, depth=.045, offset=.012, fine=3.))]

    def do_liners(s):
        out = []
        for axle in (s.front, s.rear):
            def bowl(u, v):
                # From the foot of the bumper round to the foot of the sill: nothing hangs below them.
                a = np.radians(-28.5 + 237 * u)
                z, y = axle - np.cos(a) * (s.arch + .004), s.r + np.sin(a) * (s.arch + .004)
                x = np.minimum(s.side(z, np.maximum(y, .16)) - .030, .86) * (1 - v) + .46 * v
                return np.stack([x, y, z], 1)
            m = grid(bowl, 40, 3)
            c = np.array([0, s.r, axle])
            m = m if ((c - m.P)[:, 1:] * m.N[:, 1:]).sum() > 0 else m.flipped()
            def wall(u, v):
                P = bowl(u, 0 * u + 1)
                P[:, 1:] = [.142, axle] + (P[:, 1:] - [.142, axle]) * (.02 + .98 * v)[:, None]
                return P
            out += [('liner', 'black', m), ('liner', 'black', facing(grid(wall, 40, 1), (1, 0, 0)))]
        return out

    # ---- glass -------------------------------------------------------------
    post, bar = .252, .868      # middle of the B pillar and of the bar in the rear door

    def do_light(s):
        f = s.fields()
        def panes(k):
            edge = lambda P, Q: f.light(P, Q) + .016 - k
            return [inside(edge, lambda P, Q: P[:, 2] - s.post + .036 - k), inside(edge, lambda P, Q: s.post + .036 - k - P[:, 2], lambda P, Q: P[:, 2] - s.bar + .013 - k), inside(edge, lambda P, Q: s.bar + .013 - k - P[:, 2])]
        net = lambda a, b: s.fan((a, b), .50, 1.40, 1.5)
        frame = s.fan((-.66, 1.13), .50, 1.40, 1.5).near(lambda P, Q: np.where((np.abs(P[:, 2] - s.post) < .07) | (np.abs(P[:, 2] - s.bar) < .045), -.01, f.light(P, Q)), -.035, .015)
        bars = meet(lambda P, Q: -f.light(P, Q) - .016, lambda P, Q: np.abs(P[:, 2] - s.post) - .036, lambda P, Q: np.abs(P[:, 2] - s.bar) - .013)
        out = [('sash', 'gloss', panel(frame, inside(f.light, bars), gap=.0012, radius=.003, depth=.02, offset=-.001, fine=2.6))]
        for p, (a, b) in zip(panes(.008), ((-.65, .27), (.20, .90), (.83, 1.11))):
            out.append(('pane', 'glass', panel(net(a, b), p, gap=0., radius=1e-5, offset=-.0045, wall=False, fine=4.)))
        # The seal along the foot of the windows bridges the fold between door and glass.
        z0, long = -.6495, 1.7005
        def strip(u, v):
            z = z0 + long * u
            foot, w = s.wall(s.shell, .40), np.minimum(np.minimum(u, 1 - u) * long / .012, 1)
            y = s.belt(z) + .0015
            low, high = s.on(foot, np.stack([z, y - .0085], 1))[0], s.on(foot, np.stack([z, y + .0085], 1))[0]
            N = unit(np.cross([0, 0, 1.], high - low))
            N = N * np.sign(N[:, :1])
            a = (v * 2 - 1) * 1.28
            across, lift = np.sin(a) / np.sin(1.28), (np.cos(a) - np.cos(1.28)) / (1 - np.cos(1.28))
            rise = np.sqrt(np.clip(1 - (1 - w) ** 2, 0, 1))
            return (low + high) / 2 + (high - low) / 2 * across[:, None] + N * (-.006 + .0135 * lift ** .8 * rise)[:, None]
        out.append(('belt', 'gloss', facing(grid(lambda u, v: strip(.5 - .5 * np.cos(np.pi * u) * (1.3 - .3 * np.cos(np.pi * u) ** 2), v), 72, 8), (1, 0, 0))))
        return out

    glass_f = (-.90, .885), (-.10, 1.360)
    glass_r = (1.555, .915), (.840, 1.335)

    def do_screen(s):
        f, g = s.fields(), .024 / s.fine
        foot = lambda P, Q: s.screen(np.abs(P[:, 0]), .950) - P[:, 2]
        top = lambda P, Q: P[:, 2] - s.header(np.abs(P[:, 0]))
        net = lambda k=1.: s.pane(s.shell, *s.glass_f).lattice(np.arange(0, .74, g * 1.6 * k), np.arange(-.02, 1.05, g * 1.8 / .93 * k)).drop_bad()
        band = lambda k: inside(lambda P, Q: f.hem(P, Q) + .026 - k, lambda P, Q: top(P, Q) + .028 - k, lambda P, Q: foot(P, Q) + .050 - k)
        under = inside(lambda P, Q: f.hem(P, Q) - .010, lambda P, Q: top(P, Q) - .010, foot)
        out = [('frit', 'gloss', panel(net().near(band(0), -.030, .090), inside(under, beside(band(0))), gap=0., radius=1e-5, offset=-.0035, wall=False, fine=2.)),
               ('screen', 'glass', panel(net(), band(.008), gap=0., radius=1e-5, offset=-.0045, wall=False, fine=2.))]
        cowl = inside(lambda P, Q: s.cowl(np.abs(P[:, 0])) + .001 - P[:, 2], lambda P, Q: -foot(P, Q) - .012, lambda P, Q: np.abs(P[:, 0]) - .706)
        out.append(('cowl', 'trim', panel(s.lid(s.shell).lattice(np.arange(0, .76, g), np.arange(-.98, -.56, g * .6)).drop_bad(), cowl, gap=0., offset=-.010, depth=.03)))
        return out

    def do_back_glass(s):
        f, g = s.fields(), .024 / s.fine
        top = lambda P, Q: s.brow(np.abs(P[:, 0])) - P[:, 2]
        foot = lambda P, Q: .970 - P[:, 1]
        pane = inside(lambda P, Q: f.hem(P, Q) + .004, foot, lambda P, Q: top(P, Q) + .001)
        net = lambda k=1.: s.pane(s.shell, *s.glass_r).lattice(np.arange(0, .70, g * 1.4 * k), np.arange(-.05, 1.08, g * 1.4 / .82 * k)).drop_bad()
        band = lambda k: inside(lambda P, Q: f.hem(P, Q) + .034 - k, lambda P, Q: foot(P, Q) + .030 - k, lambda P, Q: top(P, Q) + .040 - k)
        gutter = inside(f.hem, lambda P, Q: P[:, 1] - .972, lambda P, Q: P[:, 2] - s.foot(np.abs(P[:, 0])))
        out = [('frit r', 'gloss', panel(net().near(band(0), -.030, .080), inside(pane, beside(band(0))), gap=.0025, radius=.003, depth=.015, offset=-.001, fine=1.6)),
               ('back glass', 'glass', panel(net(), band(.008), gap=0., radius=1e-5, offset=-.0040, wall=False, fine=2.)),
               ('wires', 'black', join(s.wires())),
               ('gutter', 'trim', panel(s.lid(s.shell).lattice(np.arange(0, .68, g), np.arange(1.30, 1.55, g * .5)).drop_bad(), gutter, gap=.001, offset=-.007, depth=.02, fine=2.))]
        return out

    def wires(s):
        pane, out = s.pane(s.shell, *s.glass_r), []
        for t in np.linspace(.20, .84, (10, 7, 4)[mesh.LITE]):
            x = np.linspace(0, .50, (18, 7, 5)[mesh.LITE])
            C, N = s.on(pane, np.stack([x, np.full_like(x, t)], 1), -.0030)
            T = tangent(C)
            out.append(rail(C, np.cross(T, N), N, np.array([[.5, .5], [-.5, .5], [-.5, -.5], [.5, -.5]]) * [.0021, .0008], cap=False))
        return out

    def do_under(s):
        def floor(u, v):
            z = -2.02 + 4.06 * v
            half = .80 - .32 * np.maximum(1 - step(np.abs(z - s.front), .32, .42), 1 - step(np.abs(z - s.rear), .32, .42)) - .22 * step(np.abs(z), 1.72, 2.02)
            return np.stack([half * u, .134 + 0 * u, z], 1)
        t = np.linspace(-1.4, 1.7, 24)
        C = np.stack([.10 + 0 * t, .132 + 0 * t, t], 1)
        box = np.stack([np.full(8, .0), np.full(8, .132), np.linspace(1.42, 1.84, 8)], 1)
        return [('floor', 'black', facing(grid(floor, 6, 60), (0, -1, 0))), ('pipe run', 'dark', rail(C, (1, 0, 0), (0, 1, 0), circle(.024, 10))),
                ('silencer whole', 'dark', rail(box, (1, 0, 0), (0, 1, 0), rounded_box(.58, .06, .025, 3)))]

    def do_look(s):
        """Plain wheels, only for judging the body."""
        out = []
        for axle in (s.front, s.rear):
            c = (.7495, s.r, axle)
            w, R, rim = .1285, s.r, .212
            prof = [(-w + .02, rim - .012), (-w, rim + .02), (-w - .004, rim + .045), (-w + .006, R - .016), (-w + .024, R), (w - .024, R), (w - .006, R - .016), (w + .004, rim + .045), (w, rim + .02), (w - .02, rim - .012)]
            out.append(('look tyre', 'tyre', lathe(prof[::-1], c, n=72)))
            out.append(('look rim', 'alloy', lathe([(w - .008, rim + .002), (w - .004, rim - .004), (w - .016, rim - .016), (-.06, rim - .030)], c, n=72)))
            for k in range(4):
                a = 2 * np.pi * k / 4 + .4
                t = np.linspace(0, 1, 9)
                rr = .035 + (rim - .045) * t
                C = np.stack([c[0] + .085 - .030 * (1 - t) ** 2 + 0 * t, c[1] + rr * np.sin(a), c[2] + rr * np.cos(a)], 1)
                T = tangent(C)
                out.append(('look spoke', 'alloy', rail(C, np.cross(T, [1., 0, 0]), (1, 0, 0), rounded_box(.080, .03, .008, 2), scale=np.stack([1 - .25 * t, 1 - .2 * t], 1))))
            out.append(('look hub', 'alloy', facing(lathe([(.075, .0005), (.078, .03), (.06, .052), (.02, .055)], c, n=36), (1, 0, 0))))
            out.append(('look disc', 'dark', facing(lathe([(.02, .05), (.02, .165)], c, n=48), (1, 0, 0))))
        return out

    # ---- face ---------------------------------------------------------------
    @property
    def E(s):
        return s.end(s.shell, -1., s.nose0)

    @property
    def R(s):
        return s.end(s.shell, 1., s.tail0)

    def spot(s, patch, q, y, lift, lean=.65, way=(0, 0, -1)):
        """A place inside a lamp and the way it looks."""
        P, N = s.on(patch, [[q, y]], lift)
        return P[0], unit(N[0] * (1 - lean) + np.asarray(way, float) * lean)

    def net(s, region, place, pitch, bar, deep, skew=0.):
        """Honeycomb inside a region of the plane: place(x, y) puts it on the car. One half."""
        pitch = pitch * (1, 1.9, 2.4)[mesh.LITE]
        h, seen, out = pitch / np.sqrt(3), set(), []
        lo, hi = region.p.min(0), region.p.max(0)
        for j in range(int((hi[1] - lo[1]) / (1.5 * h)) + 3):
            for i in range(int(hi[0] / pitch) + 3):
                c = np.array([(i + .5 * (j % 2)) * pitch, lo[1] + 1.5 * h * j])
                a = np.radians(60 * np.arange(6) + 30)
                p = c + h * np.stack([np.cos(a), np.sin(a)], 1)
                for k in range(6):
                    e = np.stack([p[k], p[(k + 1) % 6]])
                    key = tuple(np.round(e.mean(0) * 1e4).astype(int))
                    if key in seen or e[:, 0].min() < -1e-6:
                        continue
                    seen.add(key)
                    d = region(e)
                    if (d > -.001).all():
                        continue
                    if (d > -.001).any():
                        t = np.linspace(0, 1, 24)[:, None]
                        q = e[0] + (e[1] - e[0]) * t
                        q = q[region(q) < -.001]
                        if len(q) < 3:
                            continue
                        e = np.stack([q[0], q[-1]])
                    out.append(e)
        E = np.array(out)
        C = place(E[:, :, 0].ravel(), E[:, :, 1].ravel()).reshape(-1, 2, 3)
        parts = []
        box = np.array([[.5, .5], [-.5, .5], [-.5, -.5], [.5, -.5]]) * [bar, deep]
        for q in C:
            t = unit(q[1] - q[0])
            z = np.array([0, 0, 1.])
            parts.append(rail(q, np.cross(t, z), z, box, cap=False))
        return join(parts)

    def do_lamps(s):
        f, E = s.fields(), s.E
        net = lambda g=.013: s.fore((.36, .69), (.54, .78), g)
        eyes = [(*s.spot(E, .470, .650, -.012, .72), .0660), (*s.spot(E, .598, .668, -.012, .72), .0410)]
        clear = [lambda P, Q, c=c, r=r: r + .005 - np.linalg.norm(P - c, axis=1) for c, n, r in eyes]
        out = [('lamp', 'gloss', well(net(), f.lamp, gap=.0025, depth=.062)),
               ('mask', 'chrome', panel(net(.010), inside(f.lamp, *clear), gap=.0045, radius=.003, depth=.030, offset=-.013, fine=2.)),
               ('lens', 'lens', panel(net(), f.lamp, gap=.0035, radius=.0025, depth=.007, offset=-.0005))]
        for c, n, r in eyes:
            k = r / .066
            bowl = [(-.046 * k, .010), (-.044 * k, .018 * k), (-.034 * k, .036 * k), (-.018 * k, .053 * k), (.000, .063 * k)]
            out += [('bowl', 'chrome', facing(lathe(bowl, c, n, 56, crease=60), n)),
                    ('ring', 'light', lathe([(-.003, r - .0035), (.004, r - .0045), (.0065, r - .0015), (.004, r + .0025), (-.003, r + .003)], c, n, 52)),
                    ('eye rim', 'gloss', lathe([(-.010, r + .0030), (.0025, r + .0034), (.0048, r + .0056), (.0025, r + .0082), (-.010, r + .0086)], c, n, 52)),
                    ('bulb', 'light', facing(lathe([(-.010 * k, .0005), (-.0115 * k, .0070 * k), (-.018 * k, .0110 * k), (-.044 * k, .0110 * k)], c, n, 24), n)),
                    ('cap', 'chrome', facing(lathe([(-.006 * k, .0005), (-.007 * k, .0095 * k), (-.011 * k, .0135 * k), (-.016 * k, .0138 * k)], c, n, 28), n))]
        # The indicator beside it is a smaller oval of amber flutes.
        wink = lambda: s.fore((.66, .94), (.58, .76), .012)
        out += [('wink', 'gloss', well(wink(), f.wink, gap=.0025, depth=.030)),
                ('wink rim', 'chrome', panel(wink(), inside(f.wink, lambda P, Q: -.0125 - f.wink(P, Q)), gap=.0032, radius=.002, depth=.016, offset=-.010, fine=2.)),
                ('wink lens', 'lens', panel(wink(), f.wink, gap=.0035, radius=.0025, depth=.006, offset=-.0005))]
        far = mesh.LITE == 2
        for q in np.arange(.690, .905, .0290 if far else .0132):
            y = np.linspace(.58, .76, 61)
            y = y[s.r_side(np.stack([np.full_like(y, q), y], 1)) < -.0135]
            if len(y) > 5:
                C, N = s.on(E, np.stack([np.full(7, q), np.linspace(y[0], y[-1], 7)], 1), -.018)
                T = tangent(C)
                keep = slice(None, None, 3 if mesh.LITE else 1)
                out.append(('wink rib', 'amber', rail(C[keep], np.cross(T, N)[keep], N[keep], circle(.0088 if far else .0040, 8), crease=60)))
        return out

    def do_grille(s):
        f, E = s.fields(), s.E
        out = [('grille', 'black', well(s.fore((0, .24), (.59, .75), .016), f.grille, gap=.001, depth=.055))]
        out.append(('comb', 'dark', s.net(s.r_grille, lambda x, y: np.stack([x, y, s.nose(np.abs(x), y) + .016], 1), .0215, .0034, .016)))
        a = np.linspace(0, 2 * np.pi, 73)[:-1]
        q = oval((0, .668), .2085, .0605, 0, 2.5, 96)
        C, N = s.on(E, np.stack([np.abs(q[:, 0]), q[:, 1]], 1), .0015)
        C[:, 0] *= np.where(q[:, 0] < 0, -1, 1); N[:, 0] *= np.where(q[:, 0] < 0, -1, 1)
        T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0))
        out.append(('ring whole', 'chrome', rail(C, np.cross(T, N), N, rounded_box(.0125, .012, .0045, 3), closed=True)))
        return out

    def do_front_low(s):
        f, E = s.fields(), s.E
        out = [('intake', 'black', well(s.fore((0, .52), (.19, .43), .02), f.intake, gap=.001, depth=.10)),
               ('intake comb', 'dark', s.net(s.r_intake, lambda x, y: np.stack([x, y, s.nose(np.abs(x), y) + .046], 1), .0360, .0042, .020)),
               ('pocket', 'gloss', well(s.fore((.57, .79), (.22, .42), .014), f.pocket, gap=.001, depth=.050))]
        # One body-coloured bar crosses the mouth, a hollow blade above it.
        x = np.linspace(0, .475, 26)
        for y, mat, lift, w, h in ((.300, 'gloss', .010, .050, .016),):
            C = np.stack([x, np.full_like(x, y), s.nose(x, np.full_like(x, y)) + lift + .012], 1)
            T = tangent(C)
            A = np.cross(T, (0, 1., 0))
            out.append(('bar', mat, rail(C, A, (0, 1, 0), rounded_box(w, h, .005, 3))))
        c, n = s.spot(E, .682, .322, -.018, .80)
        out += [('driving ' + k, mat, m) for k, mat, m in tune.lamp(c, .056, n)]
        lip = inside(beside(f.arch), lambda P, Q: P[:, 1] - s.skirt(P), lambda P, Q: .134 - P[:, 1])
        out.append(('lip', 'trim', panel(s.fore((0, 1.28), (.115, .24)), lip, gap=.0012, radius=.005, depth=.02, offset=.004)))
        q = np.r_[np.linspace(0, .95, 40), np.linspace(.97, 1.10, 9)]
        C, N = s.on(E, np.stack([q, np.full_like(q, .150)], 1))
        A = unit(N * [1, 0, 1])
        C = C.copy(); C[:, 1] = .127
        reach = .046 * np.interp(q, [0, .55, .90, 1.10], [.90, 1., 1.05, .35])
        out.append(('splitter', 'gloss', rail(C + A * (reach - .055)[:, None], A, (0, 1, 0), rounded_box(.11, .012, .005, 3))))
        out.append(('splitter line', 'accent', rail(C + A * (reach + .0005)[:, None], A, (0, 1, 0), rounded_box(.004, .0056, .0015, 2))))
        # A red strap to be towed by, sewn to a loop.
        z = float(s.nose(np.array([.30]), np.array([.252]))[0])
        return out + s.strap(-.300, [(z + .080, .268), (z + .015, .270), (z - .022, .266), (z - .038, .250), (z - .030, .233), (z + .005, .226), (z + .080, .222)])

    def strap(s, x, path):
        """Webbing 38 mm wide with a stitched seam down each edge: path in z and y."""
        q = spline(path, 7)
        C = np.stack([np.full(len(q), x), q[:, 1], q[:, 0]], 1)
        N = np.cross((1, 0, 0), tangent(C))
        out = [('strap whole', 'paint', rail(C, (1, 0, 0), N, rounded_box(.038, .0042, .0016, 2)))]
        for way in (-1, 1):
            out.append(('strap whole', 'accent', rail(C + [way * .0135, 0, 0], (1, 0, 0), N, rounded_box(.0022, .0052, .0008, 1))))
        return out

    # ---- tail ---------------------------------------------------------------
    def do_tail(s):
        f, E = s.fields(), s.R
        net = lambda g=.012: s.aft((.37, 1.02), (.64, .91), g)
        cut = lambda P: P[:, 1] - (.744 + .012 * step(s.turn(P, 1., s.tail0), .5, 1.0))
        up, low = inside(f.tail, lambda P, Q: -cut(P)), inside(f.tail, lambda P, Q: cut(P))
        out = [('tail', 'gloss', well(net(), f.tail, gap=.0025, depth=.042)),
               ('tail lens', 'red', panel(net(), up, gap=.0030, radius=.0030, depth=.008, offset=.0010)),
               ('tail lens', 'lens', panel(net(), low, gap=.0030, radius=.0030, depth=.008, offset=.0010))]
        # Two round lights sit side by side behind the red.
        for q, y, r in ((.752, .812, .0480), (.612, .812, .0480)):
            c, n = s.spot(E, q, y, -.013, .50, (0, 0, 1))
            out += [('tail ring', 'lamp-red', lathe([(-.010, r + .0005), (.001, r), (.0045, r - .0045), (.001, r - .0095), (-.012, r - .0105)], c, n, 48)),
                    ('tail cup', 'chrome', facing(lathe([(-.012, r - .0110), (-.020, r - .0190), (-.024, r - .027)], c, n, 40).flipped(), n)),
                    ('stop', 'stop', facing(lathe([(-.017, .0005), (-.0175, .0110), (-.0195, .0170), (-.024, .0215)], c, n, 36), n)),
                    ('tail bezel', 'dark', lathe([(-.012, r + .0065), (-.002, r + .0060), (.000, r + .0035), (-.012, r + .0025)], c, n, 44))]
        for mat, w, lift, pts in (('lamp-red', .0085, -.010, [(.430, .8580), (.60, .8685), (.75, .8690), (.860, .8450), (.925, .7900)]),
                                  ('stop', .0110, -.012, [(.425, .7620), (.500, .7625), (.555, .7640)]), ('stop', .0110, -.012, [(.812, .7680), (.870, .7700), (.930, .7740)])):
            C, N = s.on(E, spline(pts, 10), lift)
            T = tangent(C)
            out.append(('tail line', mat, rail(C, np.cross(T, N), N, rounded_box(w, .006, .002, 2))))
        # Below: a clear reversing lamp inside, the indicator round the corner.
        def deck(q0, q1):
            r = Region(rounded([(q0, .682), (q1, .690 if q1 > .8 else .682), (q1 - (.022 if q1 > .8 else 0), .745), (q0, .739)], .010, 4))
            return s._far(r, lambda P: P[:, 2] > 1.5, lambda P: np.stack([s.turn(P, 1., s.tail0), P[:, 1]], 1))
        out.append(('back lamp', 'chrome', panel(net(), deck(.424, .655), gap=.001, radius=.003, depth=.012, offset=-.018)))
        ribs, glow, far = [], [], mesh.LITE == 2
        for q in np.arange(.434, .958, .0262 if far else .0118):
            C, N = s.on(E, np.stack([np.full(3, q), [.688, .714, .738]], 1), -.0125 if q < .66 else -.0130)
            T = tangent(C)
            (ribs if q < .66 else glow).append(rail(C, np.cross(T, N), N, circle(.0098 if far else .0044, 8) * [1, .45 if far else 1], crease=60))
        out += [('back ribs', 'chrome', join(ribs)), ('blink ribs', 'amber', join(glow))]
        ribs = []
        for q in np.arange(.424, .955, (.0110, .0170)[mesh.LITE]) if not far else ():
            if min(abs(q - .752), abs(q - .612)) < .052:
                continue
            y = np.linspace(.748, .88, 61)
            y = y[s.r_tail(np.stack([np.full_like(y, q), y], 1)) < -.008]
            if len(y) > 6:
                C, N = s.on(E, np.stack([np.full(3, q), [y[0], y.mean(), y[-1]]], 1), -.032)
                T = tangent(C)
                ribs.append(rail(C, np.cross(T, N), N, circle(.0034, 6), crease=20))
        if ribs:
            out.append(('tail ribs', 'dark', join(ribs)))
        # A bright strip above the number plate.
        x = np.linspace(-.292, .292, 40)
        C, N = s.on(E, np.stack([np.abs(x), np.full_like(x, .8035)], 1), .003)
        C[:, 0] *= np.where(x < 0, -1, 1); N[:, 0] *= np.where(x < 0, -1, 1)
        w = np.minimum(1, (.300 - np.abs(x)) / .03) ** .5
        out.append(('garnish whole', 'chrome', rail(C, (0, 1, 0), N, rounded_box(.0155, .011, .004, 3), scale=np.stack([w, w], 1))))
        return out

    def do_stop(s):
        # The third brake light under the roof edge.
        x = np.linspace(-.115, .115, 16)
        z = s.brow(np.abs(x)) + .022
        P, N = s.on(s.lid(s.shell), np.stack([np.abs(x), z], 1), .0035)
        P[:, 0] = x; N[:, 0] *= np.where(x < 0, -1, 1)
        T = tangent(P)
        return [('stop whole', 'stop', rail(P, np.cross(T, N), N, rounded_box(.0125, .004, .0014, 2))),
                ('stop bed whole', 'gloss', rail(P - N * .003, np.cross(T, N), N, rounded_box(.024, .006, .0025, 2), scale=np.stack([np.ones(16), np.ones(16)], 1)))]

    pipe_at = .500, .246

    def do_rear_low(s):
        f, E = s.fields(), s.R
        px, py = s.pipe_at
        r_mid = Region(mirrored([(0, .292), (.330, .292), (.362, .276), (.392, .10), (0, .10)]))
        frame = oval((px, py), .098, .053, 0, 2.6, 64)
        behind = lambda P: P[:, 2] > 1.5
        f.mid, f.pipe = s._far(r_mid, behind, lambda P: P[:, :2]), s._far(Region(frame), behind, lambda P: P[:, :2])
        low = inside(beside(f.arch, f.mid, f.pipe), lambda P, Q: P[:, 1] - s.skirt(P), lambda P, Q: .160 - P[:, 1])
        out = [('lower r', 'trim', panel(s.aft((0, 1.30), (.13, .35)), low, gap=.0012, radius=.006, depth=.03, offset=.005)),
               ('pipe well', 'black', well(s.aft((.34, .66), (.18, .31), .016), f.pipe, gap=.001, depth=.09))]
        # The ramp under the tail and its fins.
        z0, z1 = 1.60, 2.118
        ramp = grid(lambda u, v: np.stack([.40 * u, .142 + .148 * v ** 1.5, z0 + (z1 - z0) * v], 1), 8, 14)
        out.append(('ramp', 'gloss', facing(ramp, (0, -.4, 1))))
        for x in (.0, .125, .250):
            z = np.linspace(1.78, 2.165, (16, 9, 5)[mesh.LITE])
            top = np.minimum(.142 + .148 * np.clip((z - z0) / (z1 - z0), 0, 1) ** 1.5, .287)
            low_edge = .140 + .036 * step(z, 2.00, 2.165)
            outline = np.vstack([np.stack([z, top], 1), np.stack([z, low_edge], 1)[::-1]])
            tag = ' whole' if x == 0 else ''
            out.append(('fin' + tag, 'gloss', plate(outline, .0045, lambda a, b, h, x=x: np.stack([x + h, b, a], 1), .0015)))
            out.append(('fin' + tag, 'gloss', plate(outline, .0045, lambda a, b, h, x=x: np.stack([x - h, b, a], 1), .0015).flipped()))
            C = np.vstack([np.stack([np.full_like(z, x), low_edge - .001, z], 1), [[x, float(top[-1]), z[-1] + .001]]])
            out.append(('fin edge' + tag, 'accent', rail(C, (1, 0, 0), np.cross((1, 0, 0), tangent(C)), rounded_box(.0125, .0050, .0015, 2))))
        # The bright line of the sills and the splitter runs on along the lower edge and round the ramp.
        bend = lambda p: np.stack([np.where(p[:, 0] > .35, .35 + .62 * np.arctan2(p[:, 0] - .35, .70), p[:, 0]), p[:, 1]], 1)
        path = np.vstack([bend(dense(np.array([(.0, .2945), (.331, .2945), (.352, .2885), (.3645, .274), (.3800, .186), (.388, .170), (.402, .1655)]), .010, closed=False)),
                          dense(np.array([(.420, .1650), (.80, .1645), (1.17, .1640)]), .014, closed=False)])
        C, N = s.on(E, path, .0045)
        T = tangent(C)
        out.append(('ramp line', 'accent', rail(C, np.cross(T, N), N, rounded_box(.0064, .0060, .0018, 1))))
        C, N = s.on(E, bend(dense(frame, .008)), .002)
        T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0))
        out.append(('pipe frame', 'dark', rail(C, np.cross(T, N), N, rounded_box(.0085, .0080, .0026, 2), closed=True)))
        z = float(s.tail(np.array([.190]), np.array([.310]))[0])
        out += s.strap(.1875, [(z - .110, .276), (z - .030, .281), (z + .012, .268), (z + .020, .240), (z + .004, .218), (z - .018, .226), (z - .030, .250), (z - .060, .272)])
        r_ref = Region(rounded([(.735, .400), (.925, .400), (.925, .420), (.735, .420)], .008, 5))
        ref = s._far(r_ref, behind, lambda P: np.stack([s.turn(P, 1., s.tail0), P[:, 1]], 1))
        out.append(('reflector', 'red', panel(s.aft((.70, .96), (.39, .46), .012), ref, gap=0., radius=.002, depth=.004, offset=.0095)))
        q = np.linspace(0, 1.16, 50)
        probe, _ = s.on(E, np.stack([q, np.full_like(q, .30)], 1))
        C, N = s.on(E, np.stack([q, s.skirt(probe) - .003], 1), .005)
        T = tangent(C)
        out.append(('seam r', 'dark', rail(C, np.cross(T, N), N, rounded_box(.010, .010, .003, 1))))
        for tag, places, r in (('@-turbo', (px,), .0470), ('@turbo', (px - .047, px + .047), .0405)):
            for x in places:
                c, n = s.spot(E, .35 + .62 * np.arctan2(x - .35, .70), py, .018, 1., (0, 0, 1))
                out.append(('pipe' + tag, 'chrome', lathe([(-.09, r - .003), (.012, r), (.0185, r - .0008), (.0215, r - .0038), (.0205, r - .0078), (.014, r - .0100), (-.018, r - .0112)], c, n, 44)))
                out.append(('pipe in' + tag, 'dark', facing(lathe([(-.105, r - .0125), (-.018, r - .0112)], c, n, 32).flipped(), n)))
                out.append(('pipe end' + tag, 'black', facing(lathe([(-.105, .001), (-.105, r - .012)], c, n, 24), (0, 0, 1))))
        return out

    # ---- small parts ----------------------------------------------------------
    strip_y = .402

    def do_strip(s):
        """The rubbing strip along the doors. As a print it leaves no smears of shade on the white beside it."""
        f = s.fields()
        k = (1, 1.6, 3)[mesh.LITE]
        band = lambda P, Q: np.abs(P[:, 1] - s.strip_y - .008 * step(P[:, 2], -1., 1.)) - .0175
        clear = lambda P, Q: .014 - f.arch(P, Q)
        out = []
        for part, a, b in ((inside(band, clear, beside(f.door1), lambda P, Q: P[:, 2] + .5), -1.0, -.66), (inside(band, f.door1), -.76, .28),
                           (inside(band, f.door2, clear), .20, .86), (inside(band, clear, beside(f.door2), lambda P, Q: .6 - P[:, 2]), .72, .92)):
            net = s.wall(s.shell, .3).lattice(np.arange(a, b + .012 * k, .024 * k), np.arange(.372, .441, (.011, .017, .034)[mesh.LITE])).drop_bad()
            out.append(('print strip', 'trim', panel(net, part, gap=.0022, radius=.0065, depth=.012, offset=.0065, fine=2.6)))
        # It runs on round the corners of both bumpers.
        for patch, sign, z0, q0, y, on in ((s.E, -1., s.nose0, .815, .394, lambda P: P[:, 2] < -1.2), (s.R, 1., s.tail0, .640, .410, lambda P: P[:, 2] > 1.1)):
            r = Region(rounded([(q0, y - .0175), (1.45, y - .0175), (1.45, y + .0175), (q0, y + .0175)], [.0172, 0, 0, .0172], 8))
            seam = s._far(r, on, lambda P, sign=sign, z0=z0: np.stack([s.turn(P, sign, z0), P[:, 1]], 1))
            net = patch.lattice(np.arange(q0 - .024, 1.30, .024 * k), np.arange(y - .030, y + .036, (.011, .015, .030)[mesh.LITE])).drop_bad()
            out.append(('print strip', 'trim', panel(net, inside(seam, clear), gap=0., radius=.0065, depth=.012, offset=.0065, fine=2.6)))
        return out

    def do_mirror(s):
        c = np.array([.918, .982, -.500])
        big = .94
        # The housing seen from behind: x outwards, y up.
        rim = rounded(np.array([(-.104, -.044), (.060, -.062), (.108, -.034), (.108, .026), (.070, .060), (-.074, .066), (-.112, .034)]) * big, .032, 9)
        long = np.r_[0, np.cumsum(np.hypot(*(np.roll(rim, -1, 0) - rim).T))]
        ring = np.vstack([rim, rim[:1]])
        at = lambda u: np.stack([np.interp((u % 1.) * long[-1], long, ring[:, k]) for k in (0, 1)], 1)
        nose = np.array([-.016, .000])

        def shell(u, v, k=1.):
            t = np.sin(v * np.pi / 2)
            xy = nose + (at(u) - nose) * (np.maximum(1 - t ** 2.5, 0) ** (1 / 2.1))[:, None] * k
            return c + np.stack([xy[:, 0], xy[:, 1] + .05 * xy[:, 0], -(.104 + .16 * xy[:, 0]) * t * k + .10 * xy[:, 0]], 1)
        u = np.linspace(0, 1, 721)[:-1]
        q = at(u)
        outer = u[np.argmin(np.abs(q[:, 1] + .022) + 9 * (q[:, 0] < 0))]
        inner = u[np.argmin(np.abs(q[:, 1] + .024) + 9 * (q[:, 0] > 0))]
        first, last = (outer, inner) if outer < inner else (outer, inner + 1)
        above = at(np.array([(first + last) / 2]))[0, 1] > 0
        spans = ((first, last), (last, first + 1)) if above else ((last, first + 1), (first, last))
        out = []
        for mat, (p, r), k in (('accent', spans[0], 1.), ('gloss', spans[1], .975)):
            m = grid(lambda u, v: shell(p + (r - p) * u, v * .999, k), 40, 16)
            out.append(('mirror', mat, m if ((m.P - c) * m.N).sum() > 0 else m.flipped()))
        edge = lambda u, k, z: c + np.stack([(nose[0] + (at(u)[:, 0] - nose[0]) * k), nose[1] + (at(u)[:, 1] - nose[1]) * k + .05 * at(u)[:, 0], .10 * at(u)[:, 0] + z], 1)
        m = grid(lambda u, v: edge(u, np.interp(v, [0, .34, .67, 1], [1, .985, .93, .915]), np.interp(v, [0, .34, .67, 1], [0, .006, .005, -.006])), 64, 3)
        out.append(('mirror rim', 'gloss', facing(m, (0, 0, 1))))
        out.append(('mirror glass', 'chrome', facing(grid(lambda u, v: edge(u, .92 * v, -.005 + .002 * (1 - v ** 2)), 48, 5), (0, 0, 1))))
        t = np.linspace(0, 1, 11)
        A, B = np.array([.742, .918, -.535]), np.array([.856, .964, -.512])
        C = A + (B - A) * t[:, None] + np.stack([0 * t, -.010 * np.sin(np.pi * t), 0 * t], 1)
        T = tangent(C)
        side = np.broadcast_to([0, 0, 1.], C.shape)
        out.append(('mirror foot', 'gloss', rail(C, side, np.cross(side, T), circle(1, 18), scale=np.stack([.058 - .022 * t, .012 + .008 * t], 1), crease=50)))
        return out

    def do_handles(s):
        out = []
        side = s.wall(s.shell)
        for (z0, z1), y in zip(s.grips, s.grip_y):
            t = np.linspace(0, 1, 22)
            z = z0 + (z1 - z0) * t
            rise = np.minimum(np.sin(np.pi * t) * 2.2, 1) ** .8
            C, N = s.on(side, np.stack([z, y + .004 * (t - .5)], 1), .004 + .021 * rise)
            N = unit([1., .16, 0]) * np.ones((len(t), 1))
            T = np.broadcast_to([0, 0, 1.], C.shape)
            k = .80 + .20 * rise
            out.append(('handle', 'paint', rail(C, np.cross(N, T), N, rounded_box(.029, .012, .0055, 4), scale=np.stack([k, k], 1))))
        # The lock beside it.
        P, N = s.on(side, [[s.grips[0][1] + .022, s.grip_y[0]]], .0)
        out.append(('lock', 'chrome', facing(lathe([(-.002, .0085), (.0018, .0080), (.0024, .0066), (.0014, .0005)], P[0], N[0], 20), (1, 0, 0))))
        return out

    def do_wipers(s):
        out = []
        up = s.pane(s.shell, *s.glass_f)
        for a, b, y0, y1, px in ((-.55, .035, .105, .150, -.36), (-.02, .51, .135, .120, .15)):
            u = np.linspace(0, 1, 22)
            Q = np.stack([a + (b - a) * u, y0 + (y1 - y0) * u], 1)
            sign = np.sign(Q[:, 0])
            H = Q.copy(); H[:, 0] = np.abs(H[:, 0])
            C, N = s.on(up, H, .008)
            C[:, 0] *= np.where(sign < 0, -1, 1); N[:, 0] *= np.where(sign < 0, -1, 1)
            T = tangent(C)
            out.append(('wiper whole', 'black', rail(C, np.cross(T, N), N, rounded_box(.012, .015, .004, 2))))
            v = np.linspace(0, 1, 14)
            arm = np.stack([px + (a * .5 + b * .5 - px) * v, .035 + ((y0 + y1) / 2 - .035) * v], 1)
            sg = np.sign(arm[:, 0]); H = arm.copy(); H[:, 0] = np.abs(H[:, 0])
            C, N = s.on(up, H, .010 + .016 * np.sin(np.pi * np.minimum(v * 1.15, 1)))
            C[:, 0] *= np.where(sg < 0, -1, 1); N[:, 0] *= np.where(sg < 0, -1, 1)
            T = tangent(C)
            out.append(('wiper whole', 'black', rail(C, np.cross(T, N), N, rounded_box(.018, .009, .003, 2), scale=np.stack([1.2 - .5 * v, np.ones(14)], 1))))
            out.append(('wiper whole', 'black', lathe([(-.03, .0165), (.004, .0165), (.010, .013), (.012, .001)], C[0], N[0], 20)))
        return out

    def do_trinkets(s):
        """Bonnet pins, washer jets, the mouldings on the roof and the aerial."""
        out, top = [], s.lid(s.shell)
        for x, z in ((.330, -1.905), (.560, -1.02)):
            P, N = s.on(top, [[x, z]])
            P, N = P[0], N[0]
            out += [('pin', 'chrome', facing(lathe([(.0005, .0190), (.0022, .0184), (.0028, .0168), (.0022, .0060)], P, N, 28), N)),
                    ('pin', 'dark', facing(lathe([(.0020, .0075), (.0100, .0060), (.0130, .0040), (.0135, .0005)], P, N, 20), N))]
            C = P + N * .0062 + np.array([[-.013, 0, .0], [.017, 0, .0]])
            out.append(('pin', 'chrome', rail(C, (0, 0, 1), N, circle(.0015, 6))))
        P, N = s.on(top, [[.235, -.985]])
        out.append(('jet', 'black', facing(lathe([(-.002, .0110), (.0045, .0100), (.0070, .0060), (.0078, .0005)], P[0], N[0], 18), N[0])))
        z = np.linspace(-.135, .800, 30)
        x = s.edge(np.stack([np.full_like(z, .6), np.full_like(z, 1.3), z], 1))
        for _ in range(3):
            P, N = s.on(top, np.stack([x, z], 1))
            x = s.edge(P)
        C = P + N * .0005
        T = tangent(C)
        out.append(('ditch', 'trim', rail(C, np.cross(T, N), N, rounded_box(.0135, .0065, .0024, 2))))
        q = oval((1.500, .800), .066, .058, 0, 3.4, 40)
        C, N = s.on(s.wall(s.shell), q, .0002)
        T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0))
        flap = rail(C, np.cross(T, N), N, rounded_box(.0036, .0012, .0004, 1), closed=True).mirrored()
        out.append(('flap whole', 'black', flap))
        P, N = s.on(top, [[0., .735]])
        t = np.linspace(0, 1, 14)
        C = P[0] + np.stack([0 * t, .004 + .255 * t, .012 + .20 * t + .045 * t * t], 1)
        out += [('aerial whole', 'black', facing(lathe([(-.002, .0190), (.004, .0180), (.013, .0115), (.022, .0065), (.030, .0045)], P[0], unit([0, 1., .35]), 24), (0, 1, 0))),
                ('aerial whole', 'black', rail(C, (1, 0, 0), np.cross((1, 0, 0), tangent(C)), circle(1, 8), scale=np.interp(t, [0, 1], [.0036, .0016])[:, None] * np.ones(2), crease=60))]
        return out

    def do_backing(s):
        f, k = s.fields(), 1.7 if mesh.LITE else 1.
        clear = beside(f.arch, lambda P, Q: f.light(P, Q) + .012)
        fold = lambda P, Q: np.where((P[:, 2] > 1.0) & (P[:, 1] > .90) & (P[:, 1] < 1.05), 1., -1.)
        side = s.fan((-1.92, 1.98), -.80, 1.36, 1.7 * k).keep(inside(clear, fold, lambda P, Q: -f.hem(P, Q) - .012, beside(f.lamp, f.wink, f.tail, f.pocket), lambda P, Q: np.where(P[:, 1] > .92, -1., s.bonnet(P[:, 2]) - .03 - np.abs(P[:, 0])) * (P[:, 2] < -.7)))
        front = s.fore((0, 1.18), (.15, .72), .05 * k).keep(beside(f.arch, f.lamp, f.wink, f.grille, f.intake, f.pocket))
        back = s.aft((0, 1.18), (.18, .90), .05 * k).keep(beside(f.arch, f.tail, lambda P, Q: np.max([P[:, 1] - .300, np.abs(P[:, 0]) - .66], 0)))
        lid = s.lid(s.shell).lattice(np.arange(0, .80, .06 * k), np.arange(-2.02, -.74, .06 * k)).drop_bad().keep(beside(f.lamp, f.wink, f.grille))
        boot = s.lid(s.shell).lattice(np.arange(0, .76, .06 * k), np.arange(1.50, 2.02, .06 * k)).drop_bad().keep(beside(f.tail))
        top = s.lid(s.shell).lattice(np.arange(.38, .66, .05 * k), np.arange(-.20, .92, .07 * k)).drop_bad().keep(lambda P, Q: f.hem(P, Q) - .022)
        out = []
        for m in (side, front, back, lid, boot, top):
            m = m.surface(-.018)
            # Its large faces would cut through the paint where the body folds inwards.
            T = m.P[m.F]
            m.F = m.F[np.max([s.shell(q) for q in (T.mean(1), (T[:, 0] + T[:, 1]) / 2, (T[:, 1] + T[:, 2]) / 2, (T[:, 2] + T[:, 0]) / 2)], 0) < -.010]
            out.append(('backing', 'black', m))
        return out

    # ---- signs ----------------------------------------------------------------
    def badge(s, c, right, up, half):
        """Three ovals: one round all, one upright, and a bow that hangs through it."""
        c, right, up = np.asarray(c, float), unit(right), unit(up)
        out = np.cross(right, up)
        a = np.linspace(0, 2 * np.pi, 57)[:-1]
        k, parts = half / .062, []
        for rx, ry, w in ((1., .63, .0092), (.215, .455, .0070)):
            C = c + half * (right * rx * np.cos(a)[:, None] + up * ry * np.sin(a)[:, None])
            radial = unit(right * np.cos(a)[:, None] * ry + up * np.sin(a)[:, None] * rx)
            fat = 1 + .28 * np.cos(a) ** 2 if rx == 1 else np.ones_like(a)
            parts.append(rail(C, radial, out, rounded_box(w * k, .0090 * k, .0032 * k, 3), scale=np.stack([fat, np.ones_like(a)], 1), closed=True))
        t = np.linspace(-1, 1, 33)
        x, y = .68 * np.sin(t * np.pi / 2), .40 - .42 * np.cos(t * np.pi / 2) ** .9
        C = c + half * (right * x[:, None] + up * y[:, None])
        T = tangent(C)
        fat = np.interp(np.abs(t), [0, .6, .92, 1], [1., 1.05, .95, .60])
        parts.append(rail(C, np.cross(out, T), np.broadcast_to(out, C.shape), rounded_box(.0082 * k, .0084 * k, .0030 * k, 2), scale=np.stack([fat, np.ones(33)], 1)))
        return join(parts)

    def do_signs(s):
        E, R = s.E, s.R
        zf = float(s.nose(np.array([0.]), np.array([.668]))[0])
        tilt = unit([0, 1., .22])
        out = [('badge f whole', 'chrome', s.badge((0, .668, zf - .006), (-1, 0, 0), tilt, .0640))]
        a = np.linspace(0, 2 * np.pi, 45)[:-1]
        disc = plate(np.stack([.061 * np.cos(a), .0385 * np.sin(a)], 1), .006, lambda a, b, h: np.stack([-a, .668 + b, np.full_like(a, zf - .001) + .22 * b - h], 1), .002)
        out.append(('badge plate whole', 'gloss', disc))
        P, N = s.on(R, [[0, .853]], .002)
        out.append(('badge r whole', 'chrome', s.badge(P[0], (1, 0, 0), np.cross(N[0], (1, 0, 0)), .0540)))

        def atlas(x, y):
            return np.stack([x / 2048, 1 - y / 1024], 1)
        # The sun strip on the screen.
        pane = s.pane(s.shell, *s.glass_f)
        u, v = np.meshgrid(np.linspace(0, 1, 25), np.linspace(0, 1, 5))
        u, v = u.ravel(), v.ravel()
        x = (u - .5) * (1.02 - .05 * v)
        t = .688 + .122 * v - .10 * x * x
        P, N = s.on(pane, np.stack([np.abs(x), t], 1), .0015)
        P[:, 0] *= np.where(x < 0, -1, 1); N[:, 0] *= np.where(x < 0, -1, 1)
        # Seen from ahead the letters run from the car's right to its left.
        out.append(('banner whole', 'decal', Mesh(P, N, quads(24, 4), uv=atlas(531 + 988 * (1 - u), 894 - v * 113))))
        # Model and kit on the boot, either side of the badge.
        for side, x0, y0, w, uv in ((1, .236, .872, .196, lambda a, b: atlas(5 + a * 788, 1016 - 96 * b)), (1, .271, .839, .126, lambda a, b: atlas(1001 + a * 507, 1016 - 96 * b))):
            u, v = np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 1, 3))
            u, v = u.ravel(), v.ravel()
            x = side * x0 + (u - .5) * w
            P, N = s.on(R, np.stack([.35 + .62 * np.arctan2(np.maximum(np.abs(x) - .35, 0), .70) + np.minimum(np.abs(x) - .35, 0), y0 + w * (.123 if w > .15 else .19) * (v - .5)], 1), .002)
            P[:, 0] *= np.sign(x); N[:, 0] *= np.sign(x)
            out.append(('label whole', 'decal', Mesh(P, N, quads(8, 2), uv=uv(u, v))))
        # The number: big on the right of the rear bumper, and the roundel of the doors on the bonnet.
        u, v = np.meshgrid(np.linspace(0, 1, 11), np.linspace(0, 1, 7))
        u, v = u.ravel(), v.ravel()
        x = .372 + .218 * u
        P, N = s.on(R, np.stack([.35 + .62 * np.arctan2(np.maximum(x - .35, 0), .70), .421 + .150 * v], 1), .0022)
        out.append(('print whole', 'top', Mesh(P, N, quads(10, 6), uv=atlas(1886 + 150 * (u - .5), 787 - 103 * (v - .5)))))
        rings, n = ([.02, .5, 1], 16) if mesh.LITE == 2 else ([.02, .35, .68, .9, 1], 48)
        r, a = np.meshgrid(rings, np.linspace(0, 2 * np.pi, n + 1))
        r, a = r.ravel(), a.ravel()
        P, N = s.on(s.over(-1., -1.78), np.stack([.452 + .128 * r * np.cos(a), -1.430 + .140 * r * np.sin(a)], 1), .0020)
        disc = facing(Mesh(P, N, quads(len(rings) - 1, n), uv=atlas(676 - 70.4 * r * np.cos(a), 137 - 102.2 * r * np.sin(a))), (0, 1, 0))
        out.append(('print whole', 'side', disc))
        # One bright line along the foot of the sill, in step with the splitter.
        z = np.linspace(-.895, .830, 40)
        C = np.stack([s.side(z, np.full_like(z, .16)) + .0125, np.full_like(z, .1385), z], 1)
        out.append(('sill line', 'accent', rail(C, (1, 0, 0), (0, 1, 0), rounded_box(.004, .0065, .0015, 2))))
        return out

    # ---- what a tune adds -------------------------------------------------------
    lip_half = .565

    def lip_line(s, x):
        return 2.074 - .30 * x * x - .9 * np.maximum(np.abs(x) - .42, 0) ** 2

    def deck_at(s, x, z):
        """Height of the boot lid."""
        x, z = np.broadcast_arrays(np.abs(np.asarray(x, float)), np.asarray(z, float))
        P, _ = s.on(s.over(1., 1.78), np.stack([x.ravel(), np.minimum(z.ravel(), 1.78)], 1))
        far = z.ravel() > 1.78
        y = P[:, 1]
        if far.any():
            # Past the turn the lid is found by its own height.
            y[far] = s.top(x.ravel()[far], z.ravel()[far]) - .004
        return y.reshape(x.shape)

    @property
    def perch(s):
        return 1.80, 2.025, lambda x, z: s.deck_at(x, z)

    def do_tune(s):
        # The big wing and the lip are the family's own. The high blade is this car's.
        out = [p for p in tune.parts(s) if not p[0].endswith('@blade')]
        w = s.high_wing
        span, top, nose, chord, lean = w['span'], w['y'], w['z'], w['chord'], w['lean']
        out += [('blade whole@blade', 'paint', plane(span, top, nose, chord, .120, .055, lean, -.004, .020, .06, 36)),
                ('blade name whole@blade', 'decal', tune.writing(span, top, nose, chord, .055, lean, -.004, lo=.20, hi=.72, w=.80))]
        edge = np.linspace(-1, 1, 41)
        a, c = np.radians(lean), chord * (1 - .06 * edge ** 2)
        C = np.stack([span * edge, top + .004 * edge ** 2 + c * np.sin(a) + .005, nose + .020 * edge ** 2 + c * np.cos(a) + .001], 1)
        out.append(('blade lip whole@blade', 'accent', rail(C, (0, 1, 0), (0, 0, 1), rounded_box(.017, .0050, .002, 2))))
        z0, y0 = nose + .020, top
        cheek = oval((z0 + .116, y0 + .006), .152, .072, 9., 3.2, 44, .160)
        out.append(('blade cheek@blade', 'accent', tune.cheek(cheek, span, .013, 0., .0)))
        inner = oval((z0 + .116, y0 + .006), .140, .060, 9., 3.2, 40, .148)
        out.append(('blade cheek face@blade', 'paint', facing(plate(inner, .003, lambda a, b, h: np.stack([span + .0062 + h, b, a], 1), .0015), (1, 0, 0))))
        for a, b in ((-.066, -.010), (.086, .014)):
            out.append(('blade bolt@blade', 'chrome', facing(lathe([(.000, .0095), (.0035, .0088), (.0050, .0060), (.0050, .0005)], (span + .0085, y0 + .006 + b, z0 + .116 + a), (1, 0, 0), 20), (1, 0, 0))))
        # Two stands grow out of the lid and lean outwards to the blade.
        fx, hx, zf = w['foot'], w['head'], w['stand']
        yf = float(s.deck_at(fx, zf))
        t = np.linspace(0, 1, 26)
        rise = step(t, 0, 1) * .35 + .65 * t
        C = np.stack([fx + (hx - fx) * t ** 1.4, yf - .012 + (top + .012 - yf + .012) * rise, zf + (nose + .125 - zf) * t + .012 * np.sin(np.pi * t)], 1)
        flare = np.exp(-t / .10)
        k = np.stack([(.088 - .016 * t) + .026 * flare, .0140 - .002 * t + .022 * flare], 1)
        a = np.arange(28) * 2 * np.pi / 28
        prof = np.stack([np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .85, np.sin(a)], 1)
        out.append(('blade stand@blade', 'paint', rail(C, (0, 0, 1), (1, 0, 0), prof, scale=k, crease=60)))
        return out

    high_wing = dict(span=.700, y=1.168, z=1.880, chord=.235, lean=8., foot=.512, head=.590, stand=1.905)

    def places(s):
        w, big = s.high_wing, tune.places(s)['gt']
        return {'blade': [w['span'], w['y'] + .012, w['z'] + .118, [w['foot'], float(s.deck_at(w['foot'], w['stand'])), w['stand']]], 'gt': [float(v) if not isinstance(v, list) else [float(q) for q in v] for v in big]}

    def kit(s):
        out, top = [], s.lid(s.shell)
        high = lambda x, z, lift: s.on(top, np.stack([np.abs(x), z], 1), 0.)[0][:, 1] + lift

        def scoop(u, v, k=1.):
            x, z = (2 * u - 1) * (.205 - .02 * v), -1.560 + .48 * v
            up = (1 - step(np.abs(x), .128 - .012 * v, .202 - .02 * v)) * (1 - step(v, .10, 1.)) * .064
            return np.stack([x, high(x, z, .0015 + up * k), z + .045 * (2 * u - 1) ** 4], 1)
        out.append(('scoop whole@turbo', 'paint', facing(grid(scoop, 52, 26), (0, 1, 0))))
        u = np.linspace(0, 1, 45)
        lip = scoop(u, 0 * u)
        out.append(('scoop lip whole@turbo', 'paint', rail(lip + [0, -.004, 0], (0, 0, 1), (0, 1, 0), circle(.0055, 10))))
        throat = grid(lambda u, v: scoop(u, 0 * u, 1 - v) + np.stack([0 * u, -.006 + 0 * u, .012 + .05 * np.sin(np.pi * v)], 1), 44, 5)
        out.append(('scoop throat whole@turbo', 'black', facing(throat, (0, 0, -1))))
        for x in (-.065, .065):
            z = -1.545
            y = float(high(np.array([x]), np.array([z]), 0.)[0])
            out.append(('scoop vane whole@turbo', 'gloss', rail([[x, y, z], [x, y + .060, z]], (1, 0, 0), (0, 0, 1), rounded_box(.007, .05, .002, 2))))
        for x, r in ((.135, .080), (.350, .080)):
            z = -1.985 + .22 * x * x
            y = float(high(np.array([x]), np.array([z]), 0.)[0]) + r + .004
            out += [(k + '@rally', mat, m) for k, mat, m in tune.lamp((x, y, z), r)]
            for way in (-1, 1):      # tape, so the glass holds together when a stone finds it
                d = .66 * r * np.array([way, 1., 0])
                out.append(('tape@rally', 'accent', rail(np.array([x, y, z - .0125]) + np.array([-1., 0, 1.])[:, None] * d - [[0, 0, 0], [0, 0, .001], [0, 0, 0]], (way, -1., 0), (0, 0, -1), rounded_box(.0125, .0016, .0006, 1))))
            out.append(('stand@rally', 'gloss', rail([[x, y - r - .02, z + .02], [x, y - r + .012, z + .004]], (1, 0, 0), (0, 0, 1), rounded_box(.055, .028, .006, 2))))
        for axle in (s.front, s.rear):
            z = axle + s.arch + .058
            flap = rounded([(.660, .300), (.850, .300), (.866, .085), (.672, .078)], .015, 5)
            for way in (-1, 1):
                out.append(('flap@rally', 'paint', facing(plate(flap, .004, lambda a, b, h, way=way, z=z: np.stack([a, b, z + way * h + .10 * (.300 - b)], 1), .001), (0, 0, way))))

        def vent(u, v, k=1.):
            x, z = (2 * u - 1) * (.150 + .02 * v), -.060 + .30 * v
            up = (1 - step(np.abs(x), .100 + .012 * v, .148 + .02 * v)) * (1 - step(v, .12, 1.)) * .055
            return np.stack([x, high(x, z, .0015 + up * k), z], 1)
        out.append(('roof vent whole@rally', 'gloss', facing(grid(vent, 40, 20), (0, 1, 0))))
        out.append(('roof vent whole@rally', 'black', facing(grid(lambda u, v: vent(u, 0 * u, 1 - v) + np.stack([0 * u, -.004 + 0 * u, .010 + 0 * u], 1), 36, 3), (0, 0, -1))))
        return out

    # ---- for the game -------------------------------------------------------
    def low_light(s, z):
        return s.belt(z) + .0305

    def high_light(s, z):
        return np.interp(z, [-.395, -.235, -.08, .10, .35, .62, .845, .985, 1.066], [1.045, 1.146, 1.218, 1.254, 1.263, 1.248, 1.206, 1.142, 1.058]) - .018

    def hem_at(s, P):
        return s.fields().hem(P, None) * -1

    def measure(s):
        at = lambda patch, q, y, lift: [round(float(v), 4) for v in s.on(patch, [[q, y]], lift)[0][0]]
        E, R, (px, py) = s.E, s.R, s.pipe_at
        return {'length': s.length, 'width': s.width, 'height': 1.365, 'front': s.front, 'rear': s.rear, 'r': s.r,
                'belt': .892, 'gutter': .650, 'cowl': -.710, 'deck': 1.440, 'roofF': -.180, 'roofR': .900, 'pillar': s.post,
                'posts': [[.072, s.post, 0.], [.026, s.bar, 0.]],
                'headlamp': at(E, .500, .656, .05), 'taillamp': at(R, .690, .805, .05), 'pipes': [[px, py, 2.165]], 'pair': [[px - .047, py, 2.165], [px + .047, py, 2.165]], 'pipe': .038,
                'wings': s.places(), 'saloon': True, 'enamel': True, 'halogen': True,
                'plates': [[0, .489, round(float(s.on(E, [[0, .489]])[0][0, 2]) - .006, 4)], [0, .7155, round(float(s.on(R, [[0, .7155]])[0][0, 2]) + .012, 4)]]}

    def house(s):
        """The cabin as tables: shares along and up, then x, y, z (src/coachwork-body.ts)."""
        nu, nv, nx = 41, 21, 17
        v = np.linspace(0, 1, nv)
        zA, zD = s.corner(v, False), s.corner(v, True)
        U, V = np.meshgrid(np.linspace(0, 1, nu), v, indexing='ij')
        z = zA + (zD - zA) * U
        y = s.belt(z) + .004 + V * (s.eaves(z) - s.belt(z) - .004)
        side = s.ray(np.stack([0 * z, y, z], -1), (1, 0, 0), 1.3, s.cabin).reshape(nu, nv, 3)
        out = {'side': side}
        X = np.linspace(0, 1, nx)
        for name, edge, way in (('front', side[0], -1.), ('back', side[-1], 1.)):
            w, yc = edge[:, 0], edge[:, 1]
            x = X[:, None] * w
            rise = (s._roof(edge[-1, 2]) - s._crown(0) - .055 - yc[-1]) * v ** 2
            y = yc + (1 - X[:, None] ** 2) * rise
            # The cabin alone: the bonnet and the lid of the boot stand in front of its foot.
            out[name] = s.ray(np.stack([x, y, np.full_like(x, .25)], -1), (0, 0, way), 1.9, s.cabin).reshape(nx, nv, 3)
        u = np.linspace(0, 1, nu)
        w, zc = side[:, -1, 0], side[:, -1, 2]
        x = X[:, None] * w
        z = zc + (2 * u - 1) * (1 - X[:, None] ** 2) * .06
        out['roof'] = s.ray(np.stack([x, np.full_like(x, 1.0), z], -1), (0, 1, 0), .9).reshape(nx, nu, 3)
        zs = np.linspace(-1.3, 2.3, 61)
        out['sill'] = np.stack([zs, s.belt(zs) + .004], 1)

        # The windows and the two screens as shares of those faces.
        def share(z, y):
            v1 = (y - s.belt(z) - .004) / (s.eaves(z) - s.belt(z) - .004)
            a, d = np.interp(v1, v, zA), np.interp(v1, v, zD)
            return np.stack([(z - a) / (d - a), v1], -1)
        rows, line = [], np.linspace(-.8, 1.3, 1600)
        for t in np.linspace(0, 1, 13):
            h = lambda z: s.low_light(z) * (1 - t) + s.high_light(z) * t
            inner = line[s.r_light(np.stack([line, h(line)], 1)) < -.014]
            z = inner.min() + np.ptp(inner) * np.linspace(0, 1, 25)
            rows.append(share(z, h(z)))
        out['window'] = np.array(rows).transpose(1, 0, 2)
        for name, low, tall in (('front', .175, .75), ('back', .175, .72)):
            face, grid_ = out[name], []
            for a in np.linspace(0, 1, 9):
                col = []
                for t in np.linspace(0, 1, 9):
                    vv = low + tall * t
                    P = np.array([[np.interp(vv, v, face[-1, :, k]) for k in range(3)]])
                    half = float(np.abs(P[0, 0]) + s.hem_at(P)[0]) - .030
                    col.append([a * half / np.interp(vv, v, face[-1, :, 0]), vv])
                grid_.append(col)
            out['pane ' + name] = np.array(grid_)
        # The bonnet, the nose and the tail, to stand things on.
        xs, zs, ys = np.linspace(0, .76, 15), np.linspace(-1.96, -.80, 29), np.linspace(.16, .84, 33)
        A, B = np.meshgrid(xs, zs, indexing='ij')
        out['lid'] = s.ray(np.stack([A, np.full_like(A, .5), B], -1), (0, 1, 0), 1.0).reshape(15, 29, 3)
        A, B = np.meshgrid(np.linspace(0, .80, 18), ys, indexing='ij')
        out['nose'] = s.ray(np.stack([A, B, np.full_like(A, -1.2)], -1), (0, 0, -1), 1.4).reshape(18, 33, 3)
        out['tail'] = s.ray(np.stack([A, B, np.full_like(A, 1.2)], -1), (0, 0, 1), 1.4).reshape(18, 33, 3)
        return out
