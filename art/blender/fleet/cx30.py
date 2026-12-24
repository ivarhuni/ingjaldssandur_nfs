"""Mazda CX-30, 2025. Soul Red, box arches, low."""
import numpy as np
from surf import *
from mesh import *
from body import *
import tune


class CX30(Body):
    id = 'cx30'
    length, width, height_ = 4.405, 1.89, 1.46
    front, rear, r = -1.30, 1.36, .353
    arch = .392
    flare = (.044, .056)
    flare_to = (.74, .80)
    ring = .054          # width of the black arches
    fine = 1.            # mesh spacing, 1 = close-up

    def __init__(s):
        z = [-2.35, -1.95, -1.55, -1.1, -.6, -.1, .4, .9, 1.4, 1.85, 2.35]
        s._side = Sheet(z, [.05, .30, .50, .65, .78, .90, 1.02], [
            [.830, .860, .868, .868, .864, .864, .866, .872, .876, .855, .800],
            [.845, .878, .890, .888, .884, .884, .888, .894, .898, .875, .815],
            [.850, .882, .898, .894, .888, .886, .892, .902, .908, .884, .822],
            [.846, .880, .898, .896, .890, .888, .894, .906, .914, .888, .822],
            [.832, .868, .890, .894, .894, .894, .898, .906, .912, .882, .812],
            [.808, .846, .874, .886, .892, .894, .896, .900, .902, .868, .792],
            [.776, .816, .848, .866, .876, .880, .882, .886, .886, .848, .768]])
        s._swoop = Curve([(-1.2, .80), (-.8, .765), (-.3, .70), (.2, .62), (.7, .55), (1.1, .52)])
        s.belt = Curve([(-1.2, .925), (-.7, .945), (-.2, .960), (.4, .978), (1.0, 1.000), (1.5, 1.018), (2.0, 1.012), (2.4, .985)])
        zt = [-2.35, -2.12, -1.85, -1.55, -1.25, -.95, -.65, -.2, .4, 1.0, 1.5, 2.0, 2.4]
        rows = []
        for x, hood in ((0, [.735, .812, .876, .928, .968, .998, 1.012]), (.25, [.733, .810, .873, .925, .965, .996, 1.010]),
                        (.45, [.728, .803, .865, .917, .957, .988, 1.002]), (.62, [.722, .796, .858, .911, .950, .980, .992]),
                        (.76, [.716, .790, .855, .911, .950, .974, .976]), (.88, [.706, .778, .845, .902, .938, .952, .950]),
                        (1.0, [.690, .760, .825, .880, .914, .930, .938])):
            rows.append(hood + [float(s.belt(q)) for q in zt[7:]])
        s._top = Sheet(zt, [0, .25, .45, .62, .76, .88, 1.0], rows)
        s._nose = Curve([(.0, -2.09), (.15, -2.150), (.30, -2.185), (.45, -2.198), (.58, -2.204), (.68, -2.200), (.76, -2.180), (.84, -2.135), (.95, -2.03), (1.1, -1.85)])
        s._sweep = Curve([(0, 0), (.15, .002), (.30, .012), (.45, .038), (.58, .083), (.70, .155), (.80, .245), (.90, .37), (1.0, .53), (1.15, .85)])
        s._wrap = Curve([(.0, .82), (.2, .86), (.4, .94), (.6, 1.0), (.8, 1.04), (1.0, 1.08)])
        s._tail = Curve([(.0, 2.08), (.15, 2.150), (.30, 2.192), (.42, 2.204), (.54, 2.196), (.66, 2.160), (.78, 2.128), (.88, 2.112), (.97, 2.098), (1.06, 2.04), (1.2, 1.90)])
        s._tuck = Curve([(0, 0), (.2, .004), (.4, .026), (.55, .062), (.68, .118), (.80, .205), (.90, .315), (1.0, .46), (1.15, .75)])
        s._glass = Curve([(-1.1, .775), (-.7, .806), (-.3, .826), (.2, .838), (.7, .836), (1.1, .820), (1.5, .782), (1.9, .715), (2.3, .62)])
        s._lean = Curve([(-.2, -.02), (0, 0), (.12, .024), (.25, .062), (.38, .116), (.50, .185), (.7, .33)])
        s._roof = Curve([(-.8, 1.300), (-.45, 1.392), (-.15, 1.440), (.15, 1.461), (.45, 1.464), (.8, 1.456), (1.15, 1.437), (1.5, 1.406), (1.8, 1.368), (2.1, 1.32)])
        s._crown = Curve([(0, 0), (.2, .003), (.4, .015), (.55, .032), (.7, .062), (.9, .13)])
        s._screen = Curve([(.8, -1.20), (.95, -.935), (1.1, -.680), (1.25, -.420), (1.38, -.175), (1.5, .08)])
        s._bow = Curve([(0, 0), (.2, .010), (.4, .046), (.55, .092), (.68, .152), (.80, .225), (.95, .34)])
        s._hatch = Curve([(.85, 2.150), (.97, 2.070), (1.08, 1.980), (1.20, 1.870), (1.32, 1.752), (1.45, 1.615)])
        s._round = Curve([(0, 0), (.2, .006), (.4, .030), (.55, .068), (.68, .125), (.80, .205), (.95, .34)])
        s._seams()

    # ---- form ------------------------------------------------------------
    def side(s, z, y):
        # The upper door turns to the sky, a hollow sweeps down and back below it.
        hollow = .017 * step(z, -1.0, -.35) * (1 - step(z, .55, 1.15)) * bump(y, s._swoop(z), .115)
        cup = sum(.011 * bump(z, (a + b) / 2, .070) * bump(y, c, .027) for (a, b), c in zip(s.grips, s.grip_y))
        return s._side(z, y) + s.flares(z, y) - hollow - cup

    def top(s, x, z):
        # Two soft ridges run from the lamps to the screen pillars.
        ridge = .013 * crest(x, .40 + .10 * step(z, -2.1, -.9), .080, .22) * step(z, -2.12, -1.6) * (1 - step(z, -1.45, -.85))
        return s._top(z, x) + ridge

    def nose(s, x, y):
        # A pressed line runs from the lamp round the corner; below it the face tucks in.
        line = .605 + .03 * step(x, .45, .9)
        press = .011 * crest(y, line, .055, .25) * step(x, .44, .60) * (1 - step(x, .86, 1.0))
        return s._nose(y) + s._sweep(x) * s._wrap(y) - press

    def tail(s, x, y):
        plate = .020 * (1 - step(np.abs(x), .315, .405)) * step(y, .575, .615) * (1 - step(y, .755, .795))
        duck = .014 * bump(y, .965, .030) * (1 - step(np.abs(x), .60, .95))
        return s._tail(y) - s._tuck(x) - plate + duck

    def glass(s, z, y):
        return s._glass(z) - s._lean(y - s.belt(z))

    def roof(s, x, z):
        return s._roof(z) - s._crown(x)

    def screen(s, x, y):
        return s._screen(y) + s._bow(x)

    def hatch(s, x, y):
        return s._hatch(y) - s._round(x)

    def edge_top(s, P): return .060 - .015 * step(P[:, 2], -1.6, -.6)
    def edge_nose(s, P): return .16
    def edge_roof(s, P): return .10 - .04 * step(P[:, 2], -.3, .9)
    def haunch(s, P): return .012 + .11 * step(P[:, 2], .95, 1.55)

    # ---- seams ------------------------------------------------------------
    def turn(s, P, sign, z0, x0=.35):
        """How far round the nose or the tail a point lies: the q of end()."""
        x = np.abs(P[:, 0])
        return np.minimum(x, x0) + .62 * np.arctan2(np.maximum(x - x0, 0), sign * (P[:, 2] - z0))

    def _seams(s):
        s.lip = Curve([(0, .762), (.3, .7625), (.452, .7635), (.62, .7755), (.80, .7875), (.95, .7975), (1.1, .812)])
        s.bonnet = Curve([(-2.3, .60), (-2.0, .665), (-1.8, .706), (-1.6, .738), (-1.3, .768), (-1.0, .782), (-.6, .786)])
        s.cowl = Curve([(0, -.945), (.3, -.932), (.55, -.865), (.70, -.775), (.80, -.665), (.95, -.55)])
        s.hem_plan = Curve([(-1.0, .745), (-.72, .730), (-.5, .704), (-.3, .673), (-.1, .642), (.2, .630), (.6, .632), (1.0, .624), (1.4, .602), (1.7, .588)])
        s.hem_rear = Curve([(.55, .69), (.62, .705), (.70, .716), (.80, .720), (.90, .716), (1.0, .694), (1.1, .650), (1.25, .605), (1.42, .588), (1.5, .588)])
        s.header = Curve([(0, -.165), (.2, -.160), (.4, -.142), (.6, -.100), (.75, -.05)])
        lamp = [(.452, .757), (.62, .771), (.80, .783), (.95, .793), (1.035, .797), (1.047, .785), (.985, .745), (.87, .712), (.72, .694), (.56, .688), (.462, .697)]
        s.r_lamp = Region(soft(rounded(lamp, .012, 5), .007))
        grille = [(0, .752), (.30, .752), (.44, .748), (.470, .735), (.467, .705), (.446, .62), (.402, .52), (.346, .44), (.31, .408), (.25, .396), (0, .394)]
        s.r_vent = Region(rounded([(.300, -1.500), (.425, -1.470), (.470, -1.235), (.345, -1.265)], .022, 5))
        s.r_grille = Region(mirrored(grille))
        s.r_intake = Region(mirrored([(0, .336), (.50, .336), (.615, .326), (.64, .302), (.60, .236), (.56, .222), (0, .222)]))
        s.r_pocket = Region(soft(rounded([(.775, .565), (.90, .588), (.957, .55), (.935, .40), (.90, .362), (.80, .352), (.765, .40)], .030, 8), .009))
        tail = [(.345, .868), (.42, .838), (.55, .815), (.70, .806), (.80, .815), (.862, .845), (.872, .872), (.845, .900), (.76, .912), (.60, .915), (.44, .905), (.36, .888)]
        s.r_tail = Region(soft(rounded(tail, .012, 5), .009))
        gate = [(0, .545), (.50, .548), (.62, .565)] + [(float(s.hem_rear(y)), y) for y in (.63, .70, .78, .86, .93, 1.0, 1.06)] + [(.60, 1.3), (0, 1.3)]
        s.r_gate = Region(mirrored(rounded(gate, [0, .05, .07, .05, 0, 0, 0, 0, 0, 0, 0, 0], 6)))
        belt = [(z, float(s.belt(z)) - .010) for z in np.linspace(-.62, 1.24, 12)]
        a = np.radians
        s.front_door = spline([(-.625, .940), (-.668, .80), (-.690, .60), (-.684, .44), (-.668, .315)], 8)
        s.middle_door = spline([(.448, .968), (.430, .80), (.404, .55), (.392, .315)], 8)
        ring = [(s.rear + .507 * np.cos(a(t)), s.r + .507 * np.sin(a(t))) for t in (118, 130, 142, 154, 166)]
        s.rear_door = spline([(1.262, 1.000), (1.236, .905)] + ring + [(.852, .390), (.846, .315)], 8)
        pts = lambda c: [tuple(p) for p in c]
        s.r_door1 = Region(pts(s.front_door) + pts(s.middle_door)[::-1] + [q for q in belt if -.6 < q[0] < .44][::-1])
        s.r_door2 = Region(pts(s.middle_door) + pts(s.rear_door)[::-1] + [q for q in belt if .46 < q[0] < 1.24][::-1])
        low = [(z, float(s.belt(z)) + .0125 + .055 * float(step(z, 1.02, 1.50))) for z in np.linspace(-.545, 1.50, 14)]
        top = [(1.545, 1.165), (1.47, 1.255), (1.30, 1.325), (1.0, 1.366), (.6, 1.386), (.3, 1.386), (.06, 1.362), (-.16, 1.262), (-.36, 1.130)]
        low[0] = (-.592, float(s.belt(-.592)) + .0125)
        s.r_light = Region(soft(rounded(low + top, [.004] + [.03] * (len(low + top) - 1), 6), .009))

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
        nose = lambda P: np.stack([s.turn(P, -1., -1.45), P[:, 1]], 1)
        rear = lambda P: np.stack([s.turn(P, 1., 1.30), P[:, 1]], 1)
        ahead, behind = (lambda P: P[:, 2] < -1.5), (lambda P: P[:, 2] > 1.5)
        every = lambda P: np.ones(len(P), bool)
        ahead_of_screen = lambda P: (P[:, 2] < -.8) & (P[:, 1] > .8)
        f = s._f = type('F', (), {})()
        f.lamp = s._far(s.r_lamp, ahead, nose)
        f.pocket = s._far(s.r_pocket, ahead, nose)
        f.grille = s._far(s.r_grille, ahead, xy)
        f.intake = s._far(s.r_intake, ahead, xy)
        f.tail = s._far(s.r_tail, behind, rear)
        f.gate = s._far(s.r_gate, behind, xy)
        f.door1 = s._far(s.r_door1, every, zy)
        f.door2 = s._far(s.r_door2, every, zy)
        f.light = s._far(s.r_light, every, zy)
        f.arch = lambda P, Q: np.minimum(s.wheel(P[:, 2], P[:, 1], s.front), s.wheel(P[:, 2], P[:, 1], s.rear)) - s.arch
        f.ring = lambda P, Q: f.arch(P, Q) - s.ring
        f.sash = inside(lambda P, Q: P[:, 1] - s.belt(P[:, 2]) - .011, lambda P, Q: s.belt(P[:, 2]) - .008 - P[:, 1], lambda P, Q: -.62 - P[:, 2], lambda P, Q: P[:, 2] - 1.262)

        def hem(P, Q):
            x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
            w = step(z, 1.2, 1.6)
            return x - (s.hem_plan(np.minimum(z, 1.7)) * (1 - w) + s.hem_rear(np.clip(y, .55, 1.5)) * w)
        f.hem = hem
        f.vent = s._far(s.r_vent, ahead_of_screen, lambda P: np.stack([np.abs(P[:, 0]), P[:, 2]], 1))
        f.lip = lambda P, Q: P[:, 1] - s.lip(s.turn(P, -1., -1.45))
        f.brow = inside(f.lip, lambda P, Q: .7515 - P[:, 1], lambda P, Q: np.abs(P[:, 0]) - .53, lambda P, Q: P[:, 2] + 1.6, beside(f.lamp))
        f.lid = inside(lambda P, Q: np.abs(P[:, 0]) - s.bonnet(P[:, 2]), lambda P, Q: s.lip(s.turn(P, -1., -1.45)) - P[:, 1], lambda P, Q: P[:, 2] - s.cowl(np.abs(P[:, 0])))
        f.nose_seam = lambda P, Q: np.where(P[:, 2] > -1.88, (P[:, 1] - (.585 + .5 * (-1.60 - P[:, 2]))) / 1.118, P[:, 1] - s.lip(s.turn(P, -1., -1.45)))
        f.tail_seam = lambda P, Q: (P[:, 1] - (.600 + 1.54 * (P[:, 2] - 1.727))) / 1.836
        return f

    def skirt(s, P):
        """The line above which the car is painted."""
        z = P[:, 2]
        return .318 + .092 * step(z, 1.80, 2.12) - .108 * step(-z, 1.72, 2.08)

    # ---- for the game -------------------------------------------------------
    def low_light(s, z):
        return s.belt(z) + .0305 + .055 * step(z, 1.02, 1.50)

    def high_light(s, z):
        return np.interp(z, [-.36, -.16, .06, .3, .6, 1.0, 1.30, 1.47, 1.545], [1.130, 1.262, 1.362, 1.386, 1.386, 1.366, 1.325, 1.255, 1.165]) - .018

    def hem_at(s, P):
        return s.fields().hem(P, None) * -1

    def measure(s):
        at = lambda patch, q, y, lift: [round(float(v), 4) for v in s.on(patch, [[q, y]], lift)[0][0]]
        E, R = s.end(s.shell, -1., -1.45), s.end(s.shell, 1., 1.30)
        return {'length': s.length, 'width': s.width, 'height': 1.464, 'front': s.front, 'rear': s.rear, 'r': s.r,
                'belt': .972, 'gutter': .700, 'cowl': -.690, 'deck': 1.975, 'roofF': -.095, 'roofR': 1.60, 'pillar': .439,
                'posts': [[.078, .439, 0.], [.046, 1.214, -.30]],
                'headlamp': at(E, .660, .735, .05), 'taillamp': at(R, .600, .860, .05), 'pipes': [[.592, .296, 2.235]], 'pair': [[.538, .296, 2.235], [.648, .296, 2.235]], 'pipe': .046,
                'wings': tune.places(s),
                'plates': [[0, .470, round(float(s.on(E, [[0, .470]])[0][0, 2]) - .006, 4)], [0, .685, round(float(s.on(R, [[0, .685]])[0][0, 2]) + .012, 4)]]}

    def sail(s, P):
        """Foot of the screen pillar."""
        return s.belt(P[:, 2]) + .004

    # ---- painted sheets ---------------------------------------------------
    def fan(s, z, a0, a1, k=1.):
        """The side of the car as a net: z may be a number pair or a list."""
        g = .036 * k / s.fine
        z = np.arange(z[0], z[1] + g, g) if len(z) == 2 else z
        return s.flank(s.shell).lattice(z, np.arange(a0, a1 + g, g / .52)).drop_bad()

    def fore(s, q, y, g=.034):
        g = g / s.fine
        return s.end(s.shell, -1., -1.45).lattice(np.arange(q[0], q[1] + g, g), np.arange(y[0], y[1] + g, g)).drop_bad()

    def aft(s, q, y, g=.034):
        g = g / s.fine
        return s.end(s.shell, 1., 1.30).lattice(np.arange(q[0], q[1] + g, g), y if len(y) > 2 else np.arange(y[0], y[1] + g, g)).drop_bad()

    def do_bonnet(s):
        g = .036 / s.fine
        lid = inside(s.fields().lid, beside(s.fields().vent))
        net = s.lid(s.shell).lattice(np.arange(0, .84, g), graded((-2.192, .008), (-2.13, .014), (-2.0, g), (-.62, g))).drop_bad()
        out = [('bonnet', 'top', panel(net, lid, radius=.0035))]
        # Two louvred outlets for the hot air.
        f, top = s.fields(), s.lid(s.shell)
        out.append(('vent', 'black', well(top.lattice(np.arange(.28, .50, .016), np.arange(-1.52, -1.21, .016)).drop_bad(), f.vent, gap=.001, depth=.035)))
        for k in range(5):
            t = .13 + .185 * k
            a, b = np.array([.300 + .045 * t, -1.500 + .235 * t]), np.array([.425 + .045 * t, -1.470 + .235 * t])
            q = a + (b - a) * np.linspace(.03, .97, 9)[:, None]
            C, N = s.on(top, q, -.007)
            T = tangent(C)
            A = np.cross(T, N)
            A *= np.sign(A[:, 2:3])
            lean = np.radians(24)
            out.append(('vent blade', 'gloss', rail(C, A * np.cos(lean) + N * np.sin(lean), N * np.cos(lean) - A * np.sin(lean), rounded_box(.036, .005, .002, 2))))
        return out

    def do_wing(s):
        f, g = s.fields(), .036 / s.fine
        wing = inside(beside(f.ring, f.lamp, f.door1), lambda P, Q: s.bonnet(P[:, 2]) - np.abs(P[:, 0]), lambda P, Q: np.where(P[:, 2] > -1.88, -f.nose_seam(P, Q), .76 - P[:, 1]),
                      lambda P, Q: s.skirt(P) - P[:, 1], meet(lambda P, Q: P[:, 2] + .76, lambda P, Q: P[:, 1] - s.sail(P)), lambda P, Q: P[:, 2] + .60)
        return [('wing', 'side', panel(s.fan(graded((-2.03, .012), (-1.80, .022), (-1.6, g), (-.58, g)), -.62, 1.0), wing))]

    def do_door1(s):
        return [('door 1', 'side', panel(s.fan((-.72, .48), -.62, .75, 1.4), s.fields().door1))]

    def do_door2(s):
        return [('door 2', 'side', panel(s.fan((.36, 1.30), -.62, .80, 1.3), s.fields().door2))]

    def do_side(s):
        # Screen pillar, roof rail and quarter in one pressing.
        f, g = s.fields(), .036 / s.fine
        body = inside(beside(f.ring, f.tail, f.gate, f.door1, f.door2, f.light, f.sash, f.lid), lambda P, Q: -f.hem(P, Q),
                      meet(lambda P, Q: s.sail(P) - P[:, 1], lambda P, Q: .70 - P[:, 2]),
                      meet(lambda P, Q: .86 - P[:, 1], lambda P, Q: -f.tail_seam(P, Q)), lambda P, Q: s.skirt(P) - P[:, 1], lambda P, Q: -.76 - P[:, 2])
        return [('side', 'side', panel(s.fan(graded((-.80, g * .7), (.0, g), (1.75, g), (1.95, .016), (2.09, .010)), -.62, 1.42), body))]

    def do_roof(s):
        f, g = s.fields(), .030 / s.fine
        roof = inside(f.hem, lambda P, Q: s.header(np.abs(P[:, 0])) + .006 - P[:, 2], lambda P, Q: P[:, 2] - 1.60)
        return [('roof', 'top', panel(s.lid(s.shell).lattice(np.arange(0, .70, g * 1.5), np.arange(-.20, 1.68, g * 1.8)).drop_bad(), roof))]

    def do_bumper_f(s):
        f = s.fields()
        front = inside(beside(f.ring, f.lamp, f.grille, f.intake, f.pocket, f.brow), f.nose_seam, lambda P, Q: s.skirt(P) - P[:, 1])
        return [('bumper f', 'paint', panel(s.fore((0, 1.16), (.18, .84)), front)), ('brow', 'gloss', panel(s.fore((0, .56), (.74, .79), .010), f.brow, gap=.0006, offset=-.003))]

    def do_gate(s):
        f, g = s.fields(), .034 / s.fine
        gate = inside(f.gate, beside(f.tail), lambda P, Q: P[:, 1] - 1.020)
        return [('gate', 'paint', panel(s.aft((0, .84), graded((.52, g), (.90, g), (1.0, .010), (1.05, .010))), gate))]

    def do_bumper_r(s):
        f = s.fields()
        back = inside(beside(f.ring, f.tail, f.gate), f.tail_seam, lambda P, Q: s.skirt(P) - P[:, 1], lambda P, Q: P[:, 1] - .86)
        return [('bumper r', 'paint', panel(s.aft((0, 1.16), (.30, .88)), back))]

    # ---- black cladding ---------------------------------------------------
    def do_clad(s):
        f = s.fields()
        low = lambda P, Q: .152 - P[:, 1]
        band = inside(f.ring, lambda P, Q: -f.arch(P, Q), low)
        sill = inside(lambda P, Q: P[:, 1] - s.skirt(P), low, lambda P, Q: s.front - P[:, 2], lambda P, Q: P[:, 2] - s.rear, lambda P, Q: -f.arch(P, Q))
        out = []
        for a, b in ((-1.80, -.02), (-.02, 1.86)):
            seam = (lambda P, Q: P[:, 2] + .02) if a < -1 else (lambda P, Q: -.02 - P[:, 2])
            net = s.fan((a, b), -.84, 1.0).keep(seam)
            out.append(('clad', 'trim', panel(net, meet(band, sill), gap=.0015, radius=.006, depth=.045, offset=.007, fine=4.)))
        return out

    def do_liners(s):
        out = []
        for axle in (s.front, s.rear):
            def bowl(u, v):
                a = np.radians(-38 + 256 * u)
                z, y = axle - np.cos(a) * (s.arch + .004), s.r + np.sin(a) * (s.arch + .004)
                x = np.minimum(s.side(z, np.maximum(y, .16)) - .035, .90) * (1 - v) + .50 * v
                return np.stack([x, y, z], 1)
            m = grid(bowl, 40, 3)
            c = np.array([0, s.r, axle])
            m = m if ((c - m.P)[:, 1:] * m.N[:, 1:]).sum() > 0 else m.flipped()
            disc = lathe([(0, .02), (0, s.arch + .004)], (.50, s.r, axle), n=32)
            out += [('liner', 'black', m), ('liner', 'black', facing(disc, (1, 0, 0)))]
        return out

    # ---- glass -------------------------------------------------------------
    def do_light(s):
        f = s.fields()
        x3 = lambda P: 1.222 - .30 * (P[:, 1] - 1.0)
        def panes(k):
            edge = lambda P, Q: f.light(P, Q) + .017 - k
            return [inside(edge, lambda P, Q: P[:, 2] - .400 - k), inside(edge, lambda P, Q: .478 - k - P[:, 2], lambda P, Q: P[:, 2] - x3(P) + .016 - k), inside(edge, lambda P, Q: x3(P) + .016 - k - P[:, 2])]
        net = lambda a, b: s.fan((a, b), .55, 1.40, 1.5)
        frame = s.fan((-.64, 1.62), .55, 1.40, 1.5).near(lambda P, Q: np.where((np.abs(P[:, 2] - .44) < .07) | (np.abs(P[:, 2] - x3(P)) < .045), -.01, f.light(P, Q)), -.035, .015)
        bars = meet(lambda P, Q: -f.light(P, Q) - .017, lambda P, Q: np.abs(P[:, 2] - .439) - .039, lambda P, Q: np.abs(P[:, 2] - x3(P)) - .016)
        out = [('sash', 'gloss', panel(frame, inside(f.light, bars), gap=.0012, radius=.003, depth=.02, offset=-.001, fine=2.6))]
        for p, (a, b) in zip(panes(.008), ((-.62, .46), (.40, 1.30), (1.10, 1.60))):
            out.append(('pane', 'glass', panel(net(a, b), p, gap=0., radius=1e-5, offset=-.0045, wall=False, fine=4.)))
        # The bright strip along the foot of the windows bridges the fold between door and glass.
        def strip(u, v):
            z = -.6195 + 1.881 * u
            foot, w = s.wall(s.shell, .40), np.minimum(np.minimum(u, 1 - u) * 1.881 / .012, 1)
            y = s.belt(z) + .0015
            low, high = s.on(foot, np.stack([z, y - .0085], 1))[0], s.on(foot, np.stack([z, y + .0085], 1))[0]
            N = unit(np.cross([0, 0, 1.], high - low))
            N = N * np.sign(N[:, :1])
            a = (v * 2 - 1) * 1.28
            across, lift = np.sin(a) / np.sin(1.28), (np.cos(a) - np.cos(1.28)) / (1 - np.cos(1.28))
            rise = np.sqrt(np.clip(1 - (1 - w) ** 2, 0, 1))
            return (low + high) / 2 + (high - low) / 2 * across[:, None] + N * (-.006 + .0135 * lift ** .8 * rise)[:, None]
        out.append(('belt', 'chrome', facing(grid(lambda u, v: strip(.5 - .5 * np.cos(np.pi * u) * (1.3 - .3 * np.cos(np.pi * u) ** 2), v), 72, 8), (1, 0, 0))))
        return out

    def do_screen(s):
        f, g = s.fields(), .024 / s.fine
        foot = lambda P, Q: s.screen(np.abs(P[:, 0]), 1.018) - P[:, 2]
        top = lambda P, Q: P[:, 2] - s.header(np.abs(P[:, 0]))
        net = lambda k=1.: s.pane(s.shell, (-.90, .97), (-.08, 1.43)).lattice(np.arange(0, .80, g * 1.6 * k), np.arange(-.02, 1.05, g * 1.8 / .94 * k)).drop_bad()
        band = lambda k: inside(lambda P, Q: f.hem(P, Q) + .028 - k, lambda P, Q: top(P, Q) + .028 - k, lambda P, Q: foot(P, Q) + .052 - k)
        under = inside(lambda P, Q: f.hem(P, Q) - .010, lambda P, Q: top(P, Q) - .010, foot)
        out = [('frit', 'gloss', panel(net().near(band(0), -.030, .090), inside(under, beside(band(0))), gap=0., radius=1e-5, offset=-.0035, wall=False, fine=2.)),
               ('screen', 'glass', panel(net(), band(.008), gap=0., radius=1e-5, offset=-.0045, wall=False, fine=2.))]
        cowl = inside(lambda P, Q: s.cowl(np.abs(P[:, 0])) + .001 - P[:, 2], lambda P, Q: -foot(P, Q) - .012, lambda P, Q: np.abs(P[:, 0]) - .775)
        out.append(('cowl', 'trim', panel(s.lid(s.shell).lattice(np.arange(0, .82, g), np.arange(-1.0, -.60, g * .6)).drop_bad(), cowl, gap=0., offset=-.010, depth=.03)))
        return out

    def do_wipers(s):
        out = []
        up = s.pane(s.shell, (-.90, .97), (-.08, 1.43))
        for a, b, y0, y1, px in ((-.60, .035, .085, .135, -.40), (-.02, .56, .115, .100, .16)):
            u = np.linspace(0, 1, 22)
            Q = np.stack([a + (b - a) * u, y0 + (y1 - y0) * u], 1)
            sign = np.sign(Q[:, 0])
            H = Q.copy(); H[:, 0] = np.abs(H[:, 0])
            C, N = s.on(up, H, .008)
            C[:, 0] *= np.where(sign < 0, -1, 1); N[:, 0] *= np.where(sign < 0, -1, 1)
            T = tangent(C)
            out.append(('wiper whole', 'black', rail(C, np.cross(T, N), N, rounded_box(.012, .015, .004, 2))))
            v = np.linspace(0, 1, 14)
            arm = np.stack([px + (a * .5 + b * .5 - px) * v, .02 + ((y0 + y1) / 2 - .02) * v], 1)
            sg = np.sign(arm[:, 0]); H = arm.copy(); H[:, 0] = np.abs(H[:, 0])
            C, N = s.on(up, H, .010 + .016 * np.sin(np.pi * np.minimum(v * 1.15, 1)))
            C[:, 0] *= np.where(sg < 0, -1, 1); N[:, 0] *= np.where(sg < 0, -1, 1)
            T = tangent(C)
            out.append(('wiper whole', 'black', rail(C, np.cross(T, N), N, rounded_box(.018, .009, .003, 2), scale=np.stack([1.2 - .5 * v, np.ones(14)], 1))))
            out.append(('wiper whole', 'black', lathe([(-.03, .0165), (.004, .0165), (.010, .013), (.012, .001)], C[0], N[0], 20)))
        return out

    def do_back_glass(s):
        f, g = s.fields(), .024 / s.fine
        pane = inside(lambda P, Q: f.hem(P, Q) + .004, lambda P, Q: 1.024 - P[:, 1], lambda P, Q: 1.60 - P[:, 2])
        net = lambda k=1.: s.pane(s.shell, (2.08, .96), (1.56, 1.50)).lattice(np.arange(0, .76, g * 1.4 * k), np.arange(0, 1.06, g * 1.4 / .75 * k)).drop_bad()
        band = lambda k: inside(lambda P, Q: f.hem(P, Q) + .044 - k, lambda P, Q: 1.064 - P[:, 1] - k, lambda P, Q: 1.64 - P[:, 2] - k)
        return [('frit r', 'gloss', panel(net().near(band(0), -.030, .080), inside(pane, beside(band(0))), gap=.0025, radius=.003, depth=.015, offset=-.001, fine=1.6)),
                ('back glass', 'glass', panel(net(), band(.008), gap=0., radius=1e-5, offset=-.0040, wall=False, fine=2.))]

    def do_spoiler(s):
        z0, half = 1.603, s.lip_half
        slope = float((s._roof(1.60) - s._roof(1.50)) / .10)
        tail = s.lip_line

        def section(u, v):
            x = half * np.sin(np.pi / 2 * (2 * u - 1)) ** 1
            x = half * (2 * u - 1)
            end = np.sqrt(np.maximum(1 - (np.abs(2 * u - 1)) ** 40, 0))
            ze = tail(x)
            y0 = s._roof(z0) - s._crown(np.abs(x))
            thick, lip = .052, .013
            # once round: along the top, round the edge, back below
            t = np.clip(v / .46, 0, 1)
            b = np.clip((v - .54) / .46, 0, 1)
            e = np.clip((v - .46) / .08, 0, 1) * np.pi
            z = np.where(v <= .46, z0 + (ze - z0) * t, np.where(v >= .54, ze + (z0 - .02 - ze) * b, ze + lip / 2 * np.sin(e)))
            along = np.clip((z - z0) / (ze - z0), 0, 1)
            top = y0 + slope * (z - z0) + .006 * along ** 3
            deep = thick + (lip - thick) * step(along, 0, 1)
            y = np.where(v <= .46, top, np.where(v >= .54, top - deep, top - lip / 2 + lip / 2 * np.cos(e)))
            mid = top - deep / 2
            return np.stack([x, mid + (y - mid) * end, z], 1)
        m = grid(lambda u, v: section(.5 + .5 * np.sin(np.pi * (u - .5)), v), 72, 34)
        m = facing(m, (0, 0, 1)) if False else (m if (m.N[:, 1] * (m.P[:, 1] - m.P[:, 1].mean())).sum() > 0 else m.flipped())
        u = np.linspace(-.17, .17, 16)
        ze = tail(u) + .0062
        C = np.stack([u, s._roof(z0) - s._crown(np.abs(u)) + slope * (ze - z0) + .006 - .0065, ze], 1)
        return [('spoiler whole', 'paint', m), ('stop whole', 'stop', rail(C, (0, 0, 1), (0, 1, 0), rounded_box(.004, .0085, .0015, 2)))]

    # ---- face ---------------------------------------------------------------
    def spot(s, patch, q, y, lift, lean=.65, way=(0, 0, -1)):
        """A place inside a lamp and the way it looks."""
        P, N = s.on(patch, [[q, y]], lift)
        return P[0], unit(N[0] * (1 - lean) + np.asarray(way, float) * lean)

    def do_lamps(s):
        f, E = s.fields(), s.end(s.shell, -1., -1.45)
        net = lambda: s.fore((.42, 1.08), (.67, .83), .013)
        out = [('lamp', 'gloss', well(net(), f.lamp, gap=.0025, depth=.050)), ('lens', 'lens', panel(net(), f.lamp, gap=.004, radius=.002, depth=.006, offset=-.0015))]
        for q, y, r, lift in ((.585, .728, .031, -.034), (.735, .741, .023, -.032)):
            c, n = s.spot(E, q, y, lift)
            out += [('ring', 'light', lathe([(-.004, r + .0005), (.004, r + .003), (.008, r + .001), (.004, r - .003), (-.004, r - .0025)], c, n, 28)),
                    ('cup', 'chrome', facing(lathe([(-.022, r * .55), (-.004, r - .003), (.002, r - .003)], c, n, 28).flipped(), n)),
                    ('eye', 'lens-dark', facing(lathe([(-.010 + .016 * np.cos(t), .78 * r * np.sin(t)) for t in np.linspace(np.pi / 2, 1e-3, 8)], c, n, 28), n))]
        for label, mat, pts, lift, w in (('line', 'light', [(.47, .707), (.56, .700), (.68, .702), (.80, .713), (.90, .729), (.985, .757), (1.028, .784)], -.010, .0075),
                                         ('amber', 'amber', [(.85, .771), (.93, .779), (1.012, .7865)], -.012, .008)):
            q = spline(pts, 8)
            C, N = s.on(E, q, lift)
            T = tangent(C)
            out.append((label, mat, rail(C, np.cross(T, N), N, rounded_box(w, .006, .002, 2))))
        return out

    def do_grille(s):
        f, E = s.fields(), s.end(s.shell, -1., -1.45)
        out = [('grille', 'gloss', well(s.fore((0, .50), (.38, .77), .020), f.grille, gap=.001, depth=.052))]
        cells, hw, hh = [], .0185, .0062
        for j in range(17):
            y = .404 + .0208 * j
            for i in range(-11, 12):
                x = .0445 * (i + .5 * (j % 2))
                if x < -.001:
                    continue
                tips = np.array([[x - hw, y], [x, y - hh], [x + hw, y], [x, y + hh]])
                if (s.r_grille(tips) < -.004).all():
                    cells.append(tips)
        tips = np.array(cells)
        at = np.abs(tips.reshape(-1, 2)).copy()
        P, _ = s.on(E, at)
        P = P.reshape(-1, 4, 3); P[:, :, 0] = tips[:, :, 0]
        mid = P.mean(1)
        P[:, :, 2] += .024; mid[:, 2] += .011
        V, F = np.concatenate([P, mid[:, None]], 1), []
        for k in range(4):
            F.append([k, (k + 1) % 4, 4])
        F = (np.arange(len(V))[:, None, None] * 5 + np.array(F)[None]).reshape(-1, 3)
        m = facing(smooth(V.reshape(-1, 3), F, 5), (0, 0, -1))
        keep = V.reshape(-1, 3)
        out.append(('mesh', 'dark', m))
        q = spline([(.885, .699), (.76, .680), (.62, .6705), (.53, .664), (.487, .640), (.462, .592), (.420, .507), (.366, .428), (.330, .397), (.27, .384), (.15, .381), (0, .381)], 9)
        C, N = s.on(E, q, .002)
        T = tangent(C)
        a = np.linspace(0, 1, len(q))
        w = np.interp(a, [0, .12, .30, .42, .55, .8, 1.], [.12, .55, 1., 1.25, 1.1, .85, .8])
        out.append(('wing chrome', 'chrome', rail(C, np.cross(T, N), N, rounded_box(.021, .017, .006, 3), scale=np.stack([w, .5 + .5 * np.minimum(w, 1)], 1))))
        return out

    def do_front_low(s):
        f, E = s.fields(), s.end(s.shell, -1., -1.45)
        out = [('intake', 'black', well(s.fore((0, .68), (.20, .36), .02), f.intake, gap=.001, depth=.09)),
               ('pocket', 'gloss', well(s.fore((.74, .99), (.32, .62), .016), f.pocket, gap=.001, depth=.055))]
        x = np.linspace(0, .60, 20)
        for y, lift in ((.262, -.022), (.297, -.026)):
            C, N = s.on(E, np.stack([x, np.full_like(x, y)], 1), lift)
            out.append(('bar', 'trim', rail(C, N, (0, 1, 0), rounded_box(.030, .0085, .003, 2))))
        for y, mat, lift, h in ((.405, 'trim', -.022, .008), (.455, 'trim', -.020, .008), (.505, 'trim', -.018, .008), (.545, 'light', -.006, .010)):
            q = np.linspace(.79, .935, 12)
            C, N = s.on(E, np.stack([q, y + .10 * (q - .86)], 1), lift)
            out.append(('blade', mat, rail(C, N, (0, 1, 0), rounded_box(.026 if mat == 'trim' else .008, h, .003, 2))))
        lip = inside(beside(f.ring, f.intake), lambda P, Q: P[:, 1] - s.skirt(P), lambda P, Q: .150 - P[:, 1])
        out.append(('lip', 'trim', panel(s.fore((0, 1.16), (.13, .35)), lip, gap=.0012, radius=.005, depth=.02, offset=.004)))
        q = np.r_[np.linspace(0, .9, 40), np.linspace(.92, 1.03, 8)]
        C, N = s.on(E, np.stack([q, np.full_like(q, .165)], 1))
        A = unit(N * [1, 0, 1])
        C = C.copy(); C[:, 1] = .143
        reach = .036 * np.interp(q, [0, .85, 1.03], [1, 1.1, .35])
        out.append(('splitter', 'gloss', rail(C + A * (reach - .05)[:, None], A, (0, 1, 0), rounded_box(.10, .013, .005, 3))))
        out.append(('splitter line', 'accent', rail(C + A * (reach + .0005)[:, None], A, (0, 1, 0), rounded_box(.004, .0052, .0015, 2))))
        return out

    # ---- tail ---------------------------------------------------------------
    def do_tail(s):
        f, E = s.fields(), s.end(s.shell, 1., 1.30)
        net = lambda: s.aft((.32, .90), (.79, .93), .012)
        out = [('tail', 'gloss', well(net(), f.tail, gap=.0025, depth=.040)), ('tail lens', 'red', panel(net(), f.tail, gap=.004, radius=.0025, depth=.006, offset=.0005))]
        # A deep ring round the brake light, as on a jet, and two light lines through it.
        c, n = s.spot(E, .575, .8605, -.014, .55, (0, 0, 1))
        out += [('tail ring', 'lamp-red', lathe([(-.010, .0415), (.0005, .0410), (.0045, .0365), (.0005, .0318), (-.012, .0310)], c, n, 48)),
                ('tail cup', 'chrome', facing(lathe([(-.012, .0305), (-.024, .0215)], c, n, 40).flipped(), n)),
                ('stop', 'stop', facing(lathe([(-.018, .0005), (-.0185, .0120), (-.021, .0190), (-.026, .0215)], c, n, 36), n)),
                ('tail ring', 'lamp-red', lathe([(-.018, .0238), (-.014, .0228), (-.018, .0216)], c, n, 40))]
        for mat, w, lift, pts in (('lamp-red', .0165, -.010, [(.6190, .8605), (.70, .8560), (.78, .8605), (.8505, .8775)]), ('lamp-red', .0165, -.010, [(.5310, .8625), (.46, .8665), (.366, .8675)]),
                                  ('stop', .0090, -.014, [(.6215, .8390), (.70, .8325), (.77, .8330), (.838, .8490)]), ('stop', .0090, -.014, [(.529, .8405), (.47, .8450), (.405, .8510)]),
                                  ('amber', .0070, -.014, [(.66, .8825), (.74, .8865), (.832, .8940)])):
            C, N = s.on(E, spline(pts, 10), lift)
            T = tangent(C)
            out.append(('tail line', mat, rail(C, np.cross(T, N), N, rounded_box(w, .006, .002, 2))))
        # Fine upright ribs behind the lines catch what light there is.
        ribs = []
        for q in np.arange(.372, .866, .0105):
            if abs(q - .575) < .042:
                continue
            y = np.linspace(.80, .92, 61)
            y = y[s.r_tail(np.stack([np.full_like(y, q), y], 1)) < -.007]
            if len(y) > 6:
                C, N = s.on(E, np.stack([np.full(3, q), [y[0], y.mean(), y[-1]]], 1), -.030)
                T = tangent(C)
                ribs.append(rail(C, np.cross(T, N), N, circle(.0032, 6), crease=20))
        out.append(('tail ribs', 'dark', join(ribs)))
        return out

    def do_rear_low(s):
        f, E = s.fields(), s.end(s.shell, 1., 1.30)
        r_mid = Region(mirrored([(0, .338), (.37, .338), (.405, .318), (.430, .10), (0, .10)]))
        r_pipe = Region(rounded([(.476, .357), (.700, .357), (.724, .330), (.714, .235), (.498, .235), (.464, .268)], .03, 6))
        behind = lambda P: P[:, 2] > 1.5
        f.mid, f.pipe = s._far(r_mid, behind, lambda P: P[:, :2]), s._far(r_pipe, behind, lambda P: P[:, :2])
        low = inside(beside(f.ring, f.mid, f.pipe), lambda P, Q: P[:, 1] - s.skirt(P), lambda P, Q: .205 - P[:, 1])
        out = [('lower r', 'trim', panel(s.aft((0, 1.16), (.17, .44)), low, gap=.0012, radius=.006, depth=.03, offset=.005)),
               ('pipe well', 'black', well(s.aft((.44, .76), (.22, .37), .016), f.pipe, gap=.001, depth=.09))]
        # The ramp under the tail and its fins.
        ramp = grid(lambda u, v: np.stack([.44 * u, .165 + .172 * v ** 1.5, 1.70 + .455 * v], 1), 8, 14)
        out.append(('ramp', 'gloss', facing(ramp, (0, -.4, 1))))
        for x in (.105, .275):
            z = np.linspace(1.86, 2.215, 16)
            v = (z - 1.70) / .455
            top = np.minimum(.165 + .172 * np.minimum(v, 1.) ** 1.5, .335)
            low_edge = .168 + .040 * step(z, 2.05, 2.215) ** 1
            outline = np.vstack([np.stack([z, top], 1), np.stack([z, low_edge], 1)[::-1]])
            out.append(('fin', 'gloss', plate(outline, .009, lambda a, b, h, x=x: np.stack([x + h, b, a], 1), .002)))
            out.append(('fin', 'gloss', facing(plate(outline, .0005, lambda a, b, h, x=x: np.stack([x - h, b, a], 1), .0002), (-1, 0, 0))))
            C = np.stack([np.full_like(z, x + .0045), low_edge - .001, z], 1)
            C = np.vstack([C, [[x + .0045, float(top[-1]), z[-1] + .001]]])
            out.append(('fin edge', 'accent', rail(C, (1, 0, 0), np.cross((1, 0, 0), tangent(C)), rounded_box(.013, .0050, .0015, 2))))
        # The bright line of the sills and the splitter runs on: along the lower edge and round the ramp.
        # The end is drawn on a plane but bends round the corner: from a place across the car to one along the bumper.
        bend = lambda p: np.stack([np.where(p[:, 0] > .35, .35 + .62 * np.arctan2(p[:, 0] - .35, .78), p[:, 0]), p[:, 1]], 1)
        path = np.vstack([bend(dense(np.array([(.0, .3405), (.368, .3405), (.392, .335), (.4065, .319), (.4245, .222), (.432, .2125), (.448, .2090)]), .010, closed=False)),
                          dense(np.array([(.440, .2086), (.70, .2085), (1.02, .2085)]), .014, closed=False)])
        C, N = s.on(E, path, .0045)
        T = tangent(C)
        out.append(('ramp line', 'accent', rail(C, np.cross(T, N), N, rounded_box(.0068, .0060, .0018, 2))))
        # A polished frame round the opening of the pipes.
        C, N = s.on(E, bend(dense(rounded([(.476, .357), (.700, .357), (.724, .330), (.714, .235), (.498, .235), (.464, .268)], .03, 6), .008)), .002)
        T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0))
        out.append(('pipe frame', 'chrome', rail(C, np.cross(T, N), N, rounded_box(.0085, .0080, .0026, 3), closed=True)))
        # Reflector and the bright line above the black.
        r_ref = Region(rounded([(.70, .462), (.90, .470), (.905, .492), (.70, .484)], .006, 4))
        ref = s._far(r_ref, behind, lambda P: np.stack([s.turn(P, 1., 1.30), P[:, 1]], 1))
        out.append(('reflector', 'red', panel(s.aft((.66, .95), (.44, .52), .012), ref, gap=0., radius=.002, depth=.004, offset=.003)))
        q = np.linspace(0, .99, 44)
        probe, _ = s.on(E, np.stack([q, np.full_like(q, .40)], 1))
        C, N = s.on(E, np.stack([q, s.skirt(probe) - .004], 1), .006)
        T = tangent(C)
        out.append(('garnish', 'dark', rail(C, np.cross(T, N), N, rounded_box(.014, .012, .004, 3))))
        c, n = s.spot(E, .592, .296, -.012, 1., (0, 0, 1))
        # Rolled chrome tips, bare steel behind the lip and soot further in.
        for tag, places, r in (('@-turbo', (.592,), .0575), ('@turbo', (.536, .652), .0500)):
            for x in places:
                c, n = s.spot(E, x, .296, .020, 1., (0, 0, 1))
                out.append(('pipe' + tag, 'chrome', lathe([(-.09, r - .003), (.012, r), (.0185, r - .0008), (.0215, r - .0038), (.0205, r - .0078), (.014, r - .0100), (-.018, r - .0112)], c, n, 44)))
                out.append(('pipe in' + tag, 'dark', facing(lathe([(-.105, r - .0125), (-.018, r - .0112)], c, n, 32).flipped(), n)))
                out.append(('pipe end' + tag, 'black', facing(lathe([(-.105, .001), (-.105, r - .012)], c, n, 24), (0, 0, 1))))
        return out

    # ---- what a tune adds -------------------------------------------------------
    lip_half = .604

    def lip_line(s, x):
        return 1.835 - .16 * x * x - .9 * np.maximum(np.abs(x) - .50, 0) ** 2

    def ridge(s, x, z):
        """Height of the roof and of the spoiler that carries it on."""
        slope = float((s._roof(1.60) - s._roof(1.50)) / .10)
        x = np.minimum(np.abs(x), s.lip_half)
        on = np.clip((z - 1.603) / (s.lip_line(x) - 1.603), 0, 1)
        return np.where(z < 1.603, s._roof(np.minimum(z, 1.603)) - s._crown(x), s._roof(1.603) - s._crown(x) + slope * (z - 1.603) + .006 * on ** 3)

    @property
    def perch(s):
        return 1.60, 1.835, s.ridge

    def do_tune(s):
        return tune.parts(s)

    def kit(s):
        out, top = [], s.lid(s.shell)
        high = lambda x, z, lift: s.on(top, np.stack([np.abs(x), z], 1), 0.)[0][:, 1] + lift

        def scoop(u, v, k=1.):
            x, z = (2 * u - 1) * (.232 - .02 * v), -1.615 + .52 * v
            up = (1 - step(np.abs(x), .150 - .012 * v, .228 - .02 * v)) * (1 - step(v, .10, 1.)) * .070
            return np.stack([x, high(x, z, .0015 + up * k), z + .045 * (2 * u - 1) ** 4], 1)
        out.append(('scoop whole@turbo', 'paint', facing(grid(scoop, 52, 26), (0, 1, 0))))
        u = np.linspace(0, 1, 45)
        lip = scoop(u, 0 * u)
        out.append(('scoop lip whole@turbo', 'paint', rail(lip + [0, -.004, 0], (0, 0, 1), (0, 1, 0), circle(.0055, 10))))
        throat = grid(lambda u, v: scoop(u, 0 * u, 1 - v) + np.stack([0 * u, -.006 + 0 * u, .012 + .05 * np.sin(np.pi * v)], 1), 44, 5)
        out.append(('scoop throat whole@turbo', 'black', facing(throat, (0, 0, -1))))
        for x in (-.075, .075):
            z = -1.600
            y = float(high(np.array([x]), np.array([z]), 0.)[0])
            out.append(('scoop vane whole@turbo', 'gloss', rail([[x, y, z], [x, y + .066, z]], (1, 0, 0), (0, 0, 1), rounded_box(.007, .05, .002, 2))))
        for x, r in ((.170, .088), (.438, .088)):
            z = -2.085 + .10 * x * x
            y = float(high(np.array([x]), np.array([z]), 0.)[0]) + r + .004
            out += [(k + '@rally', mat, m) for k, mat, m in tune.lamp((x, y, z), r)]
            out.append(('stand@rally', 'gloss', rail([[x, y - r - .02, z + .02], [x, y - r + .012, z + .004]], (1, 0, 0), (0, 0, 1), rounded_box(.060, .030, .006, 2))))
        for axle in (s.front, s.rear):
            z = axle + s.arch + .062
            flap = rounded([(.760, .335), (.925, .335), (.945, .100), (.775, .090)], .015, 5)
            for way in (-1, 1):
                out.append(('flap@rally', 'accent', facing(plate(flap, .004, lambda a, b, h, way=way, z=z: np.stack([a, b, z + way * h + .10 * (.335 - b)], 1), .001), (0, 0, way))))

        def vent(u, v, k=1.):
            x, z = (2 * u - 1) * (.150 + .02 * v), .045 + .30 * v
            up = (1 - step(np.abs(x), .100 + .012 * v, .148 + .02 * v)) * (1 - step(v, .12, 1.)) * .058
            return np.stack([x, high(x, z, .0015 + up * k), z], 1)
        out.append(('roof vent whole@rally', 'gloss', facing(grid(vent, 40, 20), (0, 1, 0))))
        out.append(('roof vent whole@rally', 'black', facing(grid(lambda u, v: vent(u, 0 * u, 1 - v) + np.stack([0 * u, -.004 + 0 * u, .010 + 0 * u], 1), 36, 3), (0, 0, -1))))
        return out

    # ---- signs ----------------------------------------------------------------
    def badge(s, c, right, up, half):
        """The oval with its two wings."""
        c, right, up = np.asarray(c, float), unit(right), unit(up)
        out = np.cross(right, up)
        a = np.linspace(0, 2 * np.pi, 45)[:-1]
        ring = c + half * (right * np.cos(a)[:, None] + up * .80 * np.sin(a)[:, None])
        radial = unit(right * np.cos(a)[:, None] * .8 + up * np.sin(a)[:, None])
        parts = [rail(ring, radial, out, rounded_box(.020 * half / .09, .012, .004, 3), closed=True)]
        w = spline([(-.93, -.14), (-.72, .20), (-.45, .37), (-.19, .10), (0, -.20), (.19, .10), (.45, .37), (.72, .20), (.93, -.14)], 6)
        C = c + half * (right * w[:, :1] + up * .80 * w[:, 1:2])
        T = tangent(C)
        k = np.interp(np.abs(w[:, 0]), [0, .19, .45, .72, .93], [.75, 1.05, 1.25, .95, .30])
        parts.append(rail(C, np.cross(out, T), np.broadcast_to(out, C.shape), rounded_box(.017 * half / .09, .010, .003, 2), scale=np.stack([k, np.ones(len(w))], 1)))
        return join(parts)

    def do_signs(s):
        E, R = s.end(s.shell, -1., -1.45), s.end(s.shell, 1., 1.30)
        top = float(s.on(E, [[0, .70]])[0][0, 2]), float(s.on(E, [[0, .55]])[0][0, 2])
        front = s.badge((0, .640, sum(top) / 2 - .008), (-1, 0, 0), (0, 1, 0), .092)
        P, N = s.on(R, [[0, .862]], .003)
        back = s.badge(P[0], (1, 0, 0), np.cross(N[0], (1, 0, 0)), .076)
        out = [('badge f whole', 'chrome', front), ('badge r whole', 'chrome', back)]
        # The badge stands on a plate in the grille.
        disc = plate(np.stack([.088 * np.cos(np.linspace(0, 2 * np.pi, 41)[:-1]), .070 * np.sin(np.linspace(0, 2 * np.pi, 41)[:-1])], 1), .006,
                     lambda a, b, h: np.stack([-a, .640 + b, np.full_like(a, sum(top) / 2 - .004) - h], 1), .002)
        out.append(('badge plate whole', 'gloss', disc))

        def atlas(x, y):
            return np.stack([x / 2048, 1 - y / 1024], 1)
        # The sun strip on the screen.
        pane = s.pane(s.shell, (-.90, .97), (-.08, 1.43))
        u, v = np.meshgrid(np.linspace(0, 1, 25), np.linspace(0, 1, 5))
        u, v = u.ravel(), v.ravel()
        x = (u - .5) * (1.09 - .05 * v)
        t = .782 + .142 * v - .10 * x * x
        P, N = s.on(pane, np.stack([np.abs(x), t], 1), .0015)
        P[:, 0] *= np.where(x < 0, -1, 1); N[:, 0] *= np.where(x < 0, -1, 1)
        # Seen from ahead the letters run from the car's right to its left.
        out.append(('banner whole', 'decal', Mesh(P, N, quads(24, 4), uv=atlas(531 + 988 * (1 - u), 894 - v * 113))))
        # Model and kit on the tailgate, either side of the plate.
        for side, x0, w, uv in ((-1, .525, .165, lambda a, b: atlas(5 + a * 788, 1016 - 96 * b)), (1, .525, .165, lambda a, b: atlas(1001 + a * 507, 1016 - 96 * b))):
            u, v = np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 1, 3))
            u, v = u.ravel(), v.ravel()
            x = side * x0 + (u - .5) * w
            P, N = s.on(R, np.stack([.35 + .62 * np.arctan2(np.abs(x) - .35, .78), .722 + .030 * (v - .5)], 1), .002)
            P[:, 0] *= np.sign(x); N[:, 0] *= np.sign(x)
            out.append(('label whole', 'decal', Mesh(P, N, quads(8, 2), uv=uv(u, v))))
        # One bright line along the foot of the sill, in step with the splitter.
        z = np.linspace(-.80, .87, 40)
        C = np.stack([s.side(z, np.full_like(z, .16)) + .0075, np.full_like(z, .158), z], 1)
        out.append(('sill line', 'accent', rail(C, (1, 0, 0), (0, 1, 0), rounded_box(.004, .0065, .0015, 2))))
        return out

    # ---- small parts ----------------------------------------------------------
    def do_mirror(s):
        c = np.array([.990, 1.062, -.462])
        # The housing seen from behind: x outwards, y up.
        rim = rounded([(-.104, -.040), (.066, -.060), (.112, -.034), (.112, .024), (.078, .056), (-.078, .066), (-.112, .038)], .024, 9)
        long = np.r_[0, np.cumsum(np.hypot(*(np.roll(rim, -1, 0) - rim).T))]
        ring = np.vstack([rim, rim[:1]])
        at = lambda u: np.stack([np.interp((u % 1.) * long[-1], long, ring[:, k]) for k in (0, 1)], 1)
        nose = np.array([-.020, .000])

        def shell(u, v, k=1.):
            t = np.sin(v * np.pi / 2)
            xy = nose + (at(u) - nose) * (np.maximum(1 - t ** 2.7, 0) ** (1 / 2.2))[:, None] * k
            return c + np.stack([xy[:, 0], xy[:, 1] + .06 * xy[:, 0], -(.108 + .16 * xy[:, 0]) * t * k + .10 * xy[:, 0]], 1)
        # Painted above, black below; the two meet in a line that carries the indicator.
        u = np.linspace(0, 1, 721)[:-1]
        q = at(u)
        outer = u[np.argmin(np.abs(q[:, 1] + .010) + 9 * (q[:, 0] < 0))]
        inner = u[np.argmin(np.abs(q[:, 1] + .012) + 9 * (q[:, 0] > 0))]
        first, last = (outer, inner) if outer < inner else (outer, inner + 1)
        above = at(np.array([(first + last) / 2]))[0, 1] > 0
        spans = ((first, last), (last, first + 1)) if above else ((last, first + 1), (first, last))
        out = []
        for mat, (p, r), k in (('paint', spans[0], 1.), ('gloss', spans[1], .975)):
            m = grid(lambda u, v: shell(p + (r - p) * u, v * .999, k), 40, 16)
            out.append(('mirror', mat, m if ((m.P - c) * m.N).sum() > 0 else m.flipped()))
        t = np.linspace(.02, .62, 16)
        C = shell(np.full(16, outer), t, .992)
        out.append(('mirror line', 'amber', rail(C, (0, 1, 0), unit(C - c), rounded_box(.0065, .008, .002, 2))))
        edge = lambda u, k, z: c + np.stack([(nose[0] + (at(u)[:, 0] - nose[0]) * k), nose[1] + (at(u)[:, 1] - nose[1]) * k + .06 * at(u)[:, 0], .10 * at(u)[:, 0] + z], 1)
        m = grid(lambda u, v: edge(u, np.interp(v, [0, .34, .67, 1], [1, .985, .93, .915]), np.interp(v, [0, .34, .67, 1], [0, .006, .005, -.006])), 64, 3)
        out.append(('mirror rim', 'gloss', facing(m, (0, 0, 1))))
        out.append(('mirror glass', 'chrome', facing(grid(lambda u, v: edge(u, .92 * v, -.005 + .002 * (1 - v ** 2)), 48, 5), (0, 0, 1))))
        t = np.linspace(0, 1, 11)
        A, B = np.array([.812, .990, -.482]), np.array([.930, 1.046, -.470])
        C = A + (B - A) * t[:, None] + np.stack([0 * t, -.012 * np.sin(np.pi * t), 0 * t], 1)
        T = tangent(C)
        side = np.broadcast_to([0, 0, 1.], C.shape)
        out.append(('mirror foot', 'gloss', rail(C, side, np.cross(side, T), circle(1, 18), scale=np.stack([.060 - .022 * t, .011 + .008 * t], 1), crease=50)))
        return out

    def do_handles(s):
        out = []
        side = s.wall(s.shell)
        for (z0, z1), y in zip(s.grips, s.grip_y):
            t = np.linspace(0, 1, 22)
            z = z0 + (z1 - z0) * t
            # The skin is dished behind the grip: hang the bar on the skin as if it were not.
            rise = np.minimum(np.sin(np.pi * t) * 2.2, 1) ** .8
            C, N = s.on(side, np.stack([z, y + .006 * (t - .5)], 1), .004 + .024 * rise)
            N = unit([1., .12, 0]) * np.ones((len(t), 1))
            T = np.broadcast_to([0, 0, 1.], C.shape)
            k = .80 + .20 * rise
            out.append(('handle', 'paint', rail(C, np.cross(N, T), N, rounded_box(.027, .013, .006, 4), scale=np.stack([k, k], 1))))
        return out

    grips, grip_y = ((.205, .385), (.985, 1.160)), (.848, .866)

    def do_under(s):
        def floor(u, v):
            z = -2.06 + 4.12 * v
            half = .86 - .32 * np.maximum(1 - step(np.abs(z - s.front), .36, .47), 1 - step(np.abs(z - s.rear), .36, .47)) - .22 * step(np.abs(z), 1.75, 2.06)
            return np.stack([half * u, .152 + 0 * u, z], 1)
        t = np.linspace(-1.5, 1.7, 24)
        C = np.stack([.10 + 0 * t, .150 + 0 * t, t], 1)
        box = np.stack([np.full(8, .0), np.full(8, .150), np.linspace(1.42, 1.86, 8)], 1)
        return [('floor', 'black', facing(grid(floor, 6, 60), (0, -1, 0))), ('pipe run', 'dark', rail(C, (1, 0, 0), (0, 1, 0), circle(.026, 10))),
                ('silencer whole', 'dark', rail(box, (1, 0, 0), (0, 1, 0), rounded_box(.62, .07, .03, 3)))]

    def do_backing(s):
        f = s.fields()
        clear = beside(f.arch, lambda P, Q: f.light(P, Q) + .012)
        fold = lambda P, Q: np.where((P[:, 2] > 1.28) & (P[:, 1] > .955) & (P[:, 1] < 1.13), 1., -1.)
        side = s.fan((-1.95, 2.02), -.74, 1.36, 1.7).keep(inside(clear, fold, lambda P, Q: -f.hem(P, Q) - .012, beside(f.lamp, f.tail, f.pocket), lambda P, Q: np.where(P[:, 1] > 1.0, -1., s.bonnet(P[:, 2]) - .03 - np.abs(P[:, 0])) * (P[:, 2] < -.7)))
        front = s.fore((0, 1.10), (.16, .83), .05).keep(beside(f.arch, f.lamp, f.grille, f.intake, f.pocket))
        back = s.aft((0, 1.10), (.20, 1.02), .05).keep(beside(f.arch, f.tail, lambda P, Q: np.where((P[:, 1] > .95) & (np.abs(P[:, 0]) > .70), -1., 1.), lambda P, Q: np.max([P[:, 1] - .345, np.abs(P[:, 0]) - .72], 0)))
        lid = s.lid(s.shell).lattice(np.arange(0, .86, .06), np.arange(-2.12, -.74, .06)).drop_bad().keep(beside(f.vent))
        top = s.lid(s.shell).lattice(np.arange(.44, .74, .05), np.arange(-.14, 1.66, .07)).drop_bad().keep(lambda P, Q: f.hem(P, Q) - .022)
        out = []
        for m in (side, front, back, lid, top):
            m = m.surface(-.018)
            # Its large faces would cut through the paint where the body folds inwards.
            T = m.P[m.F]
            m.F = m.F[np.max([s.shell(q) for q in (T.mean(1), (T[:, 0] + T[:, 1]) / 2, (T[:, 1] + T[:, 2]) / 2, (T[:, 2] + T[:, 0]) / 2)], 0) < -.010]
            out.append(('backing', 'black', m))
        return out

    def do_look(s):
        """Plain wheels, only for judging the body."""
        out = []
        for axle in (s.front, s.rear):
            c = (.80, s.r, axle)
            w, R, rim = .124, s.r, .246
            prof = [(-w + .02, rim - .012), (-w, rim + .02), (-w - .006, rim + .055), (-w + .006, R - .016), (-w + .024, R), (w - .024, R), (w - .006, R - .016), (w + .006, rim + .055), (w, rim + .02), (w - .02, rim - .012)]
            out.append(('look tyre', 'tyre', lathe(prof[::-1], c, n=72)))
            out.append(('look rim', 'alloy', lathe([(w - .008, rim + .002), (w - .004, rim - .004), (w - .016, rim - .016), (-.06, rim - .030)], c, n=72)))
            for k in range(10):
                a = 2 * np.pi * k / 10
                t = np.linspace(0, 1, 9)
                rr = .035 + (rim - .045) * t
                C = np.stack([c[0] + .085 - .030 * (1 - t) ** 2 + 0 * t, c[1] + rr * np.sin(a), c[2] + rr * np.cos(a)], 1)
                T = tangent(C)
                out.append(('look spoke', 'alloy', rail(C, np.cross(T, [1., 0, 0]), (1, 0, 0), rounded_box(.034, .03, .008, 2), scale=np.stack([1 - .35 * t, 1 - .2 * t], 1))))
            out.append(('look hub', 'alloy', facing(lathe([(.075, .0005), (.078, .03), (.06, .052), (.02, .055)], c, n=36), (1, 0, 0))))
            out.append(('look disc', 'dark', facing(lathe([(.02, .05), (.02, .178)], c, n=48), (1, 0, 0))))
        return out
