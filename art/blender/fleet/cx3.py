"""Mazda CX-3, 2018. Machine silver, short tail, blacked rear pillar, cyan light."""
import numpy as np
from surf import *
from mesh import *
from body import *
import tune


def crease(d, up, down, e):
    """A pressed edge that runs out over up above it and over down below it."""
    t = np.where(d > 0, d / up, d / down)
    return np.exp(e - np.sqrt(t * t + e * e))


def skin(cut, f, **how):
    """A painted panel whose reflections run clean (turned in mesh.py)."""
    return turned(panel(cut, f, **how), cut.patch.d)


def dyed(label, mat, m, d, *vinyl):
    """Vinyl on a panel: its own faces in another finish, so nothing lies on top of it and flickers."""
    mid, left, out = m.P[m.F].mean(1), np.ones(len(m.F), bool), []
    for finish, on in vinyl:
        mine = left & (on(mid) < 0)
        left &= ~mine
        if mine.any():
            out.append((label + ' vinyl', finish, turned(Mesh(m.P, m.N, m.F[mine], m.ao).compact(), d)))
    return [(label, mat, turned(Mesh(m.P, m.N, m.F[left], m.ao).compact(), d))] + out


# Places on the livery sheet (src/body-stripes.ts): cloth and tape lie where a wheel hides the side, the number is the one on the door.
RED, WHITE, NUMBER = (328, 290), (1247, 298), (655, 219)


def dipped(m, spot):
    """One colour of the livery sheet for a whole part."""
    m.uv = np.tile([spot[0] / 2048, 1 - spot[1] / 1024], (len(m.P), 1))
    return m


class CX3(Body):
    id = 'cx3'
    level = 0            # which of the three copies is being made
    length, width, height_ = 4.274, 1.82, 1.42
    front, rear, r = -1.23, 1.34, .334
    arch = .372
    flare = (.050, .050)
    flare_to = (.70, .76)
    ring = .058          # width of the black arches
    fine = 1.            # mesh spacing, 1 = close-up
    ahead, behind = -1.385, 1.24     # the bumpers are drawn turning about these

    def __init__(s):
        z = [-2.27, -1.88, -1.48, -1.04, -.56, -.08, .42, .92, 1.38, 1.80, 2.27]
        s._side = Sheet(z, [.05, .30, .52, .68, .82, .94, 1.06], [
            [.790, .824, .836, .834, .830, .829, .831, .837, .841, .816, .755],
            [.806, .842, .856, .853, .847, .846, .850, .857, .862, .836, .772],
            [.810, .846, .861, .857, .849, .847, .852, .862, .870, .845, .778],
            [.806, .843, .859, .856, .850, .848, .853, .864, .874, .848, .776],
            [.792, .831, .850, .852, .850, .850, .854, .862, .871, .843, .766],
            [.766, .806, .831, .841, .845, .847, .850, .855, .860, .828, .746],
            [.733, .774, .804, .820, .828, .832, .835, .840, .842, .806, .720]])
        s._wave = Curve([(-1.85, .860), (-1.50, .893), (-1.15, .902), (-.80, .872), (-.40, .790), (0, .680), (.40, .565), (.90, .46)])
        s._haunch = Curve([(-.60, .825), (-.10, .835), (.35, .850), (.80, .880), (1.25, .920), (1.70, .948), (2.20, .965)])
        s._band = Curve([(0, .8360), (.30, .8370), (.50, .8405), (.70, .8480), (.85, .8570), (1.0, .8660), (1.2, .8740)])
        s.belt = Curve([(-1.2, .934), (-.7, .958), (-.2, .978), (.4, 1.002), (1.0, 1.032), (1.5, 1.056), (2.0, 1.056), (2.4, 1.03)])
        zt = [-2.28, -2.06, -1.80, -1.50, -1.20, -.90, -.62, -.2, .4, 1.0, 1.5, 2.0, 2.4]
        rows = []
        for x, hood in ((0, [.795, .866, .916, .958, .988, 1.008, 1.020]), (.24, [.794, .864, .914, .956, .986, 1.006, 1.018]),
                        (.43, [.789, .858, .907, .949, .979, .999, 1.011]), (.59, [.783, .851, .900, .942, .972, .991, 1.000]),
                        (.72, [.777, .846, .899, .943, .970, .985, .987]), (.84, [.766, .834, .888, .932, .955, .961, .959]),
                        (.96, [.748, .814, .866, .907, .929, .938, .943])):
            rows.append(hood + [float(s.belt(q)) for q in zt[7:]])
        s._top = Sheet(zt, [0, .24, .43, .59, .72, .84, .96], rows)
        s._nose = Curve([(.0, -2.030), (.15, -2.085), (.30, -2.116), (.45, -2.130), (.58, -2.138), (.69, -2.138), (.785, -2.122), (.865, -2.080), (.97, -1.97), (1.13, -1.78)])
        s._sweep = Curve([(0, 0), (.15, .005), (.30, .017), (.44, .042), (.56, .083), (.67, .152), (.77, .250), (.86, .370), (.96, .54), (1.1, .84)])
        s._wrap = Curve([(.0, .80), (.2, .85), (.4, .94), (.6, 1.0), (.8, 1.05), (1.0, 1.10)])
        s._tail = Curve([(.0, 2.010), (.15, 2.080), (.30, 2.124), (.42, 2.139), (.54, 2.134), (.65, 2.104), (.75, 2.070), (.86, 2.054), (.96, 2.050), (1.055, 2.016), (1.18, 1.91)])
        s._tuck = Curve([(0, 0), (.2, .004), (.38, .024), (.52, .058), (.65, .114), (.76, .200), (.86, .312), (.95, .455), (1.1, .75)])
        s._glass = Curve([(-1.1, .735), (-.7, .769), (-.3, .791), (.2, .803), (.7, .801), (1.1, .783), (1.5, .744), (1.9, .676), (2.3, .58)])
        # Below the belt the cabin draws back inside the body, or it bulges out of the doors and the tail.
        s._lean = Curve([(-.38, .20), (-.24, .070), (-.12, -.014), (0, 0), (.12, .026), (.25, .068), (.38, .128), (.50, .205), (.7, .36)])
        s._roof = Curve([(-.8, 1.258), (-.45, 1.348), (-.15, 1.397), (.15, 1.418), (.45, 1.421), (.8, 1.411), (1.15, 1.389), (1.45, 1.357), (1.75, 1.316), (2.1, 1.26)])
        s._crown = Curve([(0, 0), (.2, .003), (.38, .014), (.52, .031), (.66, .062), (.86, .135)])
        s._screen = Curve([(.8, -1.110), (.95, -.845), (1.08, -.620), (1.21, -.390), (1.34, -.150), (1.46, .080)])
        s._bow = Curve([(0, 0), (.2, .011), (.38, .046), (.52, .092), (.65, .152), (.77, .226), (.92, .35)])
        s._hatch = Curve([(.72, 1.76), (.84, 1.90), (.94, 1.985), (1.02, 1.995), (1.10, 1.930), (1.20, 1.848), (1.30, 1.760), (1.43, 1.635)])
        s._round = Curve([(0, 0), (.2, .006), (.38, .029), (.52, .067), (.65, .124), (.77, .204), (.92, .345)])
        s._seams()

    def some(s, n):
        """The steps a curve takes on this copy of the car."""
        return max(3, int(round(n * (1., .55, .34)[s.level])))

    # ---- form ------------------------------------------------------------
    def side(s, z, y):
        # One wave falls from the lamp over the front wheel through the doors; a second one
        # rises behind it, over the rear wheel and into the tail lamp.
        wave = .016 * crease(y - s._wave(z), .150, .085, .10) * step(z, -1.85, -1.40) * (1 - step(z, -.25, .85))
        haunch = .017 * crease(y - s._haunch(z), .090, .120, .10) * step(z, -.25, .90)
        hollow = .007 * bump(y, s._wave(z) - .165, .105) * step(z, -1.0, -.25) * (1 - step(z, .35, 1.10))
        cup = sum(.011 * bump(z, (a + b) / 2, .068) * bump(y, c, .026) for (a, b), c in zip(s.grips, s.grip_y))
        return s._side(z, y) + s.flares(z, y) + wave + haunch - hollow - cup

    def top(s, x, z):
        # A raised middle runs from the corners of the grille to the screen pillars,
        # and the wings stand up again outside it.
        ridge = .013 * crease(x - s.edge(z), .075, .110, .12) * step(z, -2.14, -1.62) * (1 - step(z, -1.15, -.68))
        wing = .010 * crease(x - .775, .060, .060, .22) * step(z, -1.95, -1.40) * (1 - step(z, -1.00, -.52))
        return s._top(z, x) + ridge + wing

    def edge(s, z): return .335 + .150 * step(z, -2.05, -.75)
    def fold(s, x): return .672 + .032 * step(x, .45, .9)
    def ledge(s, x): return .994 - .020 * step(x, .5, .9)

    def nose(s, x, y):
        # A pressed line runs from the wing of the grille round the corner to the wheel.
        press = .012 * crease(y - s.fold(x), .050, .070, .16) * step(x, .42, .60) * (1 - step(x, .84, .98))
        return s._nose(y) + s._sweep(x) * s._wrap(y) - press

    def tail(s, x, y):
        x = np.abs(x)
        plate = .022 * (1 - step(x, .305, .390)) * step(y, .585, .625) * (1 - step(y, .785, .825))
        # The edge between the lamps, sharp above the badge.
        shelf = .024 * crease(y - s.ledge(x), .030, .080, .12) * (1 - step(x, .52, .92))
        return s._tail(y) - s._tuck(x) - plate + shelf

    def glass(s, z, y):
        return s._glass(z) - s._lean(y - s.belt(z))

    def roof(s, x, z):
        return s._roof(z) - s._crown(x)

    def screen(s, x, y):
        return s._screen(y) + s._bow(x)

    def hatch(s, x, y):
        return s._hatch(y) - s._round(x)

    def edge_top(s, P): return .052 - .012 * step(P[:, 2], -1.6, -.6)
    def edge_nose(s, P): return .13
    def edge_tail(s, P): return .085
    def edge_roof(s, P): return .090 - .040 * step(P[:, 2], -.3, .9)
    def haunch(s, P): return .012 + .10 * step(P[:, 2], .95, 1.52)

    def eaves(s, z):
        return s._roof(z) - s._crown(.625) - .036

    # ---- seams ------------------------------------------------------------
    def turn(s, P, sign, x0=.35):
        """How far round the nose or the tail a point lies: the q of end()."""
        x, z0 = np.abs(P[:, 0]), s.ahead if sign < 0 else s.behind
        return np.minimum(x, x0) + .62 * np.arctan2(np.maximum(x - x0, 0), sign * (P[:, 2] - z0))

    @property
    def E(s): return s.end(s.shell, -1., s.ahead)

    @property
    def R(s): return s.end(s.shell, 1., s.behind)

    def _seams(s):
        s.lip = Curve([(0, .8220), (.3, .8225), (.43, .8240), (.60, .8355), (.78, .8505), (.92, .8635), (1.02, .8720), (1.1, .8785)])
        s.bonnet = Curve([(-2.24, .565), (-1.95, .628), (-1.75, .664), (-1.55, .694), (-1.25, .722), (-.95, .735), (-.50, .738)])
        s.cowl = Curve([(0, -.800), (.3, -.788), (.53, -.728), (.67, -.645), (.77, -.545), (.92, -.43)])
        s.hem_plan = Curve([(-1.0, .708), (-.68, .694), (-.46, .667), (-.26, .636), (-.06, .606), (.22, .596), (.6, .597), (1.0, .588), (1.35, .568), (1.70, .553)])
        s.hem_rear = Curve([(.53, .652), (.62, .668), (.73, .682), (.84, .688), (.94, .684), (1.04, .662), (1.13, .624), (1.24, .580), (1.36, .556), (1.45, .552)])
        s.header = Curve([(0, -.150), (.2, -.145), (.38, -.128), (.56, -.086), (.72, -.03)])
        lamp = [(.425, .8150), (.60, .8265), (.78, .8415), (.92, .8545), (1.018, .8635), (1.030, .8545), (.950, .8150), (.830, .7790), (.695, .7580), (.560, .7520), (.446, .7610)]
        s.r_lamp = Region(soft(rounded(lamp, .010, 5), .006))
        grille = [(0, .8105), (.30, .8110), (.414, .8115), (.434, .798), (.434, .770), (.417, .690), (.378, .585), (.324, .497), (.283, .461), (.22, .4465), (0, .4440)]
        s.r_grille = Region(mirrored(grille))
        s.r_vent = Region(rounded([(.215, -1.470), (.352, -1.440), (.440, -1.095), (.352, -1.110)], .020, 5))
        s.r_intake = Region(mirrored([(0, .338), (.42, .338), (.545, .354), (.594, .340), (.552, .240), (.505, .222), (0, .222)]))
        s.r_pocket = Region(soft(rounded([(.690, .316), (.790, .320), (.868, .348), (.925, .440), (.966, .600), (.948, .652), (.858, .640), (.768, .560), (.712, .450), (.668, .362)], [.020, .03, .03, .04, .03, .018, .03, .03, .04, .020], 8), .006))
        s.r_breather = Region(soft(rounded([(-.716, .500), (-.708, .640), (-.676, .760), (-.638, .760), (-.656, .640), (-.659, .500)], [.012, .05, .012, .012, .05, .012], 6), .004))
        tail = [(.335, .9460), (.42, .9200), (.55, .8970), (.69, .8870), (.80, .8950), (.878, .9230), (.891, .9490), (.856, .9730), (.76, .9820), (.60, .9820), (.45, .9740), (.350, .9610)]
        s.r_tail = Region(soft(rounded(tail, .010, 5), .007))
        gate = [(0, .545), (.46, .548), (.585, .565)] + [(float(s.hem_rear(y)), y) for y in (.64, .72, .80, .89, .97, 1.04, 1.10)] + [(.57, 1.30), (0, 1.30)]
        s.r_gate = Region(mirrored(rounded(gate, [0, .05, .07, .05, 0, 0, 0, 0, 0, 0, 0, 0], 6)))
        belt = [(z, float(s.belt(z)) - .010) for z in np.linspace(-.525, 1.20, 12)]
        a = np.radians
        s.front_door = spline([(-.530, .956), (-.582, .83), (-.622, .64), (-.624, .47), (-.610, .315)], 8)
        s.middle_door = spline([(.430, .990), (.411, .83), (.386, .56), (.374, .315)], 8)
        ring = [(s.rear + .487 * np.cos(a(t)), s.r + .487 * np.sin(a(t))) for t in (118, 130, 142, 154, 166)]
        s.rear_door = spline([(1.232, 1.028), (1.206, .920)] + ring + [(.850, .385), (.844, .315)], 8)
        pts = lambda c: [tuple(p) for p in c]
        s.r_door1 = Region(pts(s.front_door) + pts(s.middle_door)[::-1] + [q for q in belt if -.505 < q[0] < .42][::-1])
        s.r_door2 = Region(pts(s.middle_door) + pts(s.rear_door)[::-1] + [q for q in belt if .44 < q[0] < 1.20][::-1])
        foot = lambda z: float(s.belt(z)) + .0125
        low = [(z, foot(z)) for z in np.linspace(-.46, 1.150, 13)]
        low[0] = (-.505, foot(-.505))
        top = [(1.186, foot(1.186)), (1.150, 1.200), (1.108, 1.3035), (1.0, 1.3165), (.6, 1.3390), (.3, 1.3395), (.06, 1.314), (-.135, 1.222), (-.33, 1.098)]
        s.r_light = Region(soft(rounded(low + top, [.004] + [.03] * 12 + [.010, .03, .012] + [.03] * 6, 6), .007))
        # The rear pillar is black from the door to the tailgate, so the roof floats.
        s.r_post = Region([(1.10, foot(1.186)), (1.186, foot(1.186)), (1.33, 1.100), (1.50, 1.137), (1.72, 1.178), (2.0, 1.215), (2.0, 1.22), (1.72, 1.2320), (1.50, 1.2620), (1.30, 1.2870), (1.108, 1.3035), (1.05, 1.3035)])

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
        nose = lambda P: np.stack([s.turn(P, -1.), P[:, 1]], 1)
        rear = lambda P: np.stack([s.turn(P, 1.), P[:, 1]], 1)
        ahead, behind = (lambda P: P[:, 2] < -1.44), (lambda P: P[:, 2] > 1.44)
        every = lambda P: np.ones(len(P), bool)
        ahead_of_screen = lambda P: (P[:, 2] < -.78) & (P[:, 1] > .8)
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
        f.post = s._far(s.r_post, every, zy)
        f.breather = s._far(s.r_breather, every, zy)
        f.arch = lambda P, Q: np.minimum(s.wheel(P[:, 2], P[:, 1], s.front), s.wheel(P[:, 2], P[:, 1], s.rear)) - s.arch
        f.ring = lambda P, Q: f.arch(P, Q) - s.ring
        f.sash = inside(lambda P, Q: P[:, 1] - s.belt(P[:, 2]) - .011, lambda P, Q: s.belt(P[:, 2]) - .008 - P[:, 1], lambda P, Q: -.525 - P[:, 2], lambda P, Q: P[:, 2] - 1.232)

        def hem(P, Q):
            x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
            w = step(z, 1.20, 1.60)
            return x - (s.hem_plan(np.minimum(z, 1.70)) * (1 - w) + s.hem_rear(np.clip(y, .53, 1.45)) * w)
        f.hem = hem
        f.vent = s._far(s.r_vent, ahead_of_screen, lambda P: np.stack([np.abs(P[:, 0]), P[:, 2]], 1))
        f.lip = lambda P, Q: P[:, 1] - s.lip(s.turn(P, -1.))
        f.brow = inside(f.lip, lambda P, Q: .8100 - P[:, 1], lambda P, Q: np.abs(P[:, 0]) - .50, lambda P, Q: P[:, 2] + 1.55, beside(f.lamp))
        f.lid = inside(lambda P, Q: np.abs(P[:, 0]) - s.bonnet(P[:, 2]), lambda P, Q: s.lip(s.turn(P, -1.)) - P[:, 1], lambda P, Q: P[:, 2] - s.cowl(np.abs(P[:, 0])))
        f.nose_seam = lambda P, Q: np.where(P[:, 2] > -1.79, (P[:, 1] - (.600 + .72 * (-1.535 - P[:, 2]))) / 1.232, P[:, 1] - s.lip(s.turn(P, -1.)))
        f.tail_seam = lambda P, Q: (P[:, 1] - (.600 + 1.54 * (P[:, 2] - 1.683))) / 1.836
        return f

    def skirt(s, P):
        """The line above which the car is painted."""
        z = P[:, 2]
        return .322 + .108 * step(z, 1.76, 2.06) - .112 * step(-z, 1.66, 2.02)

    # ---- for the game -------------------------------------------------------
    def low_light(s, z):
        return s.belt(z) + .0305

    def high_light(s, z):
        return np.interp(z, [-.33, -.135, .06, .3, .6, 1.0, 1.108, 1.150, 1.186], [1.098, 1.222, 1.314, 1.3395, 1.3390, 1.3165, 1.3035, 1.200, 1.055]) - .018

    def hem_at(s, P):
        return s.fields().hem(P, None) * -1

    def measure(s):
        at = lambda patch, q, y, lift: [round(float(v), 4) for v in s.on(patch, [[q, y]], lift)[0][0]]
        E, R = s.E, s.R
        x, y = s.pipe_at
        z = round(float(s.on(R, [[x, y]])[0][0, 2]) + .040, 4)
        return {'length': s.length, 'width': s.width, 'height': 1.421, 'front': s.front, 'rear': s.rear, 'r': s.r,
                'belt': .990, 'gutter': .670, 'cowl': -.590, 'deck': 1.935, 'roofF': -.085, 'roofR': 1.60, 'pillar': .418,
                'posts': [[.078, .418, 0.]],
                'headlamp': at(E, .600, .790, .05), 'taillamp': at(R, .640, .934, .05), 'pipes': [[x, y, z]], 'pair': [[x - .054, y, z], [x + .054, y, z]], 'pipe': .046,
                'wings': tune.places(s),
                'plates': [[0, .510, round(float(s.on(E, [[0, .510]])[0][0, 2]) - .010, 4)], [0, .705, round(float(s.on(R, [[0, .705]])[0][0, 2]) + .012, 4)]]}

    pipe_at = .555, .283

    def sail(s, P):
        """Foot of the screen pillar."""
        return s.belt(P[:, 2]) + .004

    # ---- painted sheets ---------------------------------------------------
    def pressed(s, net, *names):
        """Lay the net along these edges, so that light breaks on the line and not on the mesh."""
        across = lambda P: np.abs(P[:, 0])
        lines = {'wave': (lambda P: P[:, 1] - s._wave(P[:, 2]), .014), 'haunch': (lambda P: P[:, 1] - s._haunch(P[:, 2]), .012),
                 'ridge': (lambda P: across(P) - s.edge(P[:, 2]), .011), 'wing': (lambda P: across(P) - .775, .013),
                 'fold': (lambda P: P[:, 1] - s.fold(across(P)), .010), 'ledge': (lambda P: P[:, 1] - s.ledge(across(P)), .007),
                 'plate high': (lambda P: P[:, 1] - .805, .012), 'plate low': (lambda P: P[:, 1] - .605, .012)}
        for f, w in (lines[n] for n in names):
            for k in (-w, 0., w) if s.level == 0 else (0.,) if s.level == 1 else ():
                net.split(lambda P, Q, f=f, k=k: f(P) - k)
        return net.used()

    def fan(s, z, a0, a1, k=1.):
        """The side of the car as a net: z may be a number pair or a list."""
        g = .036 * k / s.fine
        z = np.arange(z[0], z[1] + g, g) if len(z) == 2 else z
        return s.flank(s.shell).lattice(z, np.arange(a0, a1 + g, g / .52)).drop_bad()

    def fore(s, q, y, g=.034):
        g = g / s.fine
        return s.E.lattice(np.arange(q[0], q[1] + g, g), np.arange(y[0], y[1] + g, g)).drop_bad()

    def aft(s, q, y, g=.034):
        g = g / s.fine
        return s.R.lattice(np.arange(q[0], q[1] + g, g), y if len(y) > 2 else np.arange(y[0], y[1] + g, g)).drop_bad()

    def bend(s, p, deep):
        """From a place across the car to one along the bumper."""
        p = np.asarray(p, float)
        return np.stack([np.where(p[:, 0] > .35, .35 + .62 * np.arctan2(p[:, 0] - .35, deep), p[:, 0]), p[:, 1]], 1)

    def do_bonnet(s):
        g = .034 / s.fine
        lid = inside(s.fields().lid, beside(s.fields().vent))
        net = s.lid(s.shell).lattice(np.arange(0, .78, g), graded((-2.128, .008), (-2.07, .014), (-1.94, g), (-.46, g))).drop_bad()
        out = [('bonnet', 'top', skin(s.pressed(net, 'ridge'), lid, radius=.0035, fine=1.5))]
        # Two long outlets for the hot air inside the raised edges, each with six blades.
        f, top = s.fields(), s.lid(s.shell)
        out.append(('vent', 'black', well(top.lattice(*(np.arange(a, b, (.016, .034, .050)[s.level]) for a, b in ((.17, .49), (-1.52, -1.04)))).drop_bad(), f.vent, gap=.001, depth=.038)))
        inner, outer = np.array([[.215, -1.470], [.352, -1.110]]), np.array([[.352, -1.440], [.440, -1.095]])
        for k in range(6) if s.level < 2 else ():
            t = .11 + .155 * k
            a, b = inner[0] + (inner[1] - inner[0]) * t, outer[0] + (outer[1] - outer[0]) * t
            q = a + (b - a) * np.linspace(.06, .94, s.some(9))[:, None]
            C, N = s.on(top, q, -.0125)
            T = tangent(C)
            A = np.cross(T, N)
            A *= np.sign(A[:, 2:3])
            lean = np.radians(26)
            out.append(('vent blade', 'gloss', rail(C, A * np.cos(lean) + N * np.sin(lean), N * np.cos(lean) - A * np.sin(lean), rounded_box(.046, .005, .002, 2))))
        # A pin on each side holds the bonnet down, with its clip on a ring.
        if s.level < 2:
            C, N = s.on(top, [[.520, -1.985]], .0005)
            c, n = C[0], N[0]
            out += [('pin plate', 'chrome', lathe([(-.002, .0205), (.0016, .0205), (.0026, .0190), (.0030, .0070)], c, n, 28)), ('pin', 'gloss', lathe([(.0025, .0068), (.0125, .0064), (.0150, .0045), (.0156, .0005)], c, n, 18))]
            a = np.linspace(0, 2 * np.pi, s.some(26))[:-1]
            T, B = np.array([1., 0, 0]), unit(np.cross(n, [1., 0, 0]))
            ring = c + n * .0085 + T * (.0125 * np.cos(a) + .011)[:, None] + B * (.0125 * np.sin(a))[:, None] - n * (.0045 * (np.cos(a) + .5))[:, None]
            out.append(('pin ring', 'chrome', rail(ring, unit(ring - ring.mean(0)), n, circle(.0016, 6), closed=True)))
        return out

    def do_wing(s):
        f, g = s.fields(), .034 / s.fine
        wing = inside(beside(f.ring, f.lamp, f.door1, f.breather), lambda P, Q: s.bonnet(P[:, 2]) - np.abs(P[:, 0]), lambda P, Q: np.where(P[:, 2] > -1.79, -f.nose_seam(P, Q), .822 - P[:, 1]),
                      lambda P, Q: s.skirt(P) - P[:, 1], meet(lambda P, Q: P[:, 2] + .665, lambda P, Q: P[:, 1] - s.sail(P)), lambda P, Q: P[:, 2] + .505)
        out = [('wing', 'side', skin(s.pressed(s.fan(graded((-1.98, .012), (-1.74, .020), (-1.55, g), (-.48, g)), -.62, 1.06), 'wave', 'wing'), wing, fine=1.8))]
        # Air leaves the front arch through a slot ahead of the door.
        net = lambda: s.fan((-.775, -.63), -.32, .52, .42)
        out.append(('breather', 'black', well(net(), f.breather, gap=.001, depth=.030)))
        wall = s.wall(s.shell)
        for k in range(4) if s.level < 2 else ():
            t = .16 + .22 * k
            y = .505 + .235 * t
            a, b = np.array([-.710 + .030 * t ** 2, y]), np.array([-.662 + .018 * t ** 2, y + .014])
            C, N = s.on(wall, a + (b - a) * np.linspace(0, 1, 5)[:, None], -.0125)
            out.append(('breather blade', 'gloss', rail(C, N * .8 - np.array([0, .6, 0]), (0, 1, 0), rounded_box(.022, .005, .002, 2))))
        # Its front edge is painted.
        C, N = s.on(wall, spline([(-.7225, .503), (-.7145, .640), (-.6830, .757)], s.some(10)), .0006)
        T = tangent(C)
        out.append(('breather line', 'accent', rail(C, np.cross(T, N), N, rounded_box(.0062, .0034, .001, 2), scale=np.stack([np.interp(np.linspace(0, 1, len(C)), [0, .08, .8, 1], [.3, 1, 1, .2]), np.ones(len(C))], 1))))
        return out

    def do_door1(s):
        return [('door 1', 'side', skin(s.pressed(s.fan((-.65, .46), -.62, .84, 1.3), 'wave', 'haunch'), s.fields().door1, fine=1.7))]

    def do_door2(s):
        return [('door 2', 'side', skin(s.pressed(s.fan((.34, 1.27), -.62, .88, 1.2), 'wave', 'haunch'), s.fields().door2, fine=1.7))]

    def do_side(s):
        # Screen pillar, roof rail and quarter in one pressing.
        f, g = s.fields(), .034 / s.fine
        body = inside(beside(f.ring, f.tail, f.gate, f.door1, f.door2, f.light, f.post, f.sash, f.lid), lambda P, Q: -f.hem(P, Q),
                      meet(lambda P, Q: s.sail(P) - P[:, 1], lambda P, Q: .70 - P[:, 2]),
                      meet(lambda P, Q: .934 - P[:, 1], lambda P, Q: -f.tail_seam(P, Q)), lambda P, Q: s.skirt(P) - P[:, 1], lambda P, Q: -.665 - P[:, 2])
        out = [('side', 'side', skin(s.pressed(s.fan(graded((-.71, g * .7), (.0, g), (1.66, g), (1.86, .016), (2.04, .010)), -.62, 1.42), 'haunch'), body, fine=2.3))]
        # The shut line of the fuel flap, on the left only.
        if s.level < 2:
            a = np.linspace(0, 2 * np.pi, s.some(48) + 1)[:-1]
            box = np.stack([np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .72, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .72], 1)
            C, N = s.on(s.wall(s.shell), [1.470, .8300] + .056 * box, .0002)
            T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0))
            for v in (C, N, T):
                v[:, 0] *= -1
            out.append(('fuel flap whole', 'black', rail(C, np.cross(T, N), N, rounded_box(.0036, .0012, .0004, 1), closed=True)))
        return out

    def do_roof(s):
        f, g = s.fields(), .030 / s.fine
        roof = inside(f.hem, lambda P, Q: s.header(np.abs(P[:, 0])) + .006 - P[:, 2], lambda P, Q: P[:, 2] - 1.602)
        out = [('roof', 'top', skin(s.lid(s.shell).lattice(np.arange(0, .66, g * 1.5), np.arange(-.19, 1.68, g * 1.8)).drop_bad(), roof, fine=1.1))]
        # A small fin for the radio.
        base = float(s.roof(0., 1.30))
        fin = [(1.225, base - .006), (1.262, base + .018), (1.318, base + .046), (1.358, base + .056), (1.372, base + .052), (1.376, base - .010)]
        p = rounded(fin, [0, .03, .03, .008, .008, 0], 5)
        half = lambda way: facing(plate(p, .0085, lambda a, b, h, way=way: np.stack([way * h * np.clip(1.25 - (b - base) / .075, .2, 1), b, a], 1), .004), (way, 0, 0))
        out += [('aerial whole', 'gloss', half(1)), ('aerial whole', 'gloss', half(-1))]
        return out

    def do_bumper_f(s):
        f = s.fields()
        front = inside(beside(f.ring, f.lamp, f.grille, f.intake, f.pocket, f.brow), f.nose_seam, lambda P, Q: s.skirt(P) - P[:, 1])
        return [('bumper f', 'paint', skin(s.pressed(s.fore((0, 1.16), (.18, .91), .032), 'fold'), front, fine=1.6)), ('brow', 'gloss', panel(s.fore((0, .52), (.790, .85), .010), f.brow, gap=.0006, offset=-.003))]

    def do_gate(s):
        f, g = s.fields(), .032 / s.fine
        gate = inside(f.gate, beside(f.tail), lambda P, Q: P[:, 1] - 1.056)
        net = s.pressed(s.aft((0, .80), graded((.51, g), (.92, g), (.97, .014), (1.04, .010), (1.09, .010))), 'ledge', 'plate high', 'plate low')
        out = dyed('gate', 'paint', panel(s.striped(net), gate, fine=1.2), s.shell, *s.stripes)
        # The number stands on its white panel right of the plate, as it does on the doors.
        a, b = (v.ravel() for v in np.meshgrid(np.linspace(-1, 1, 17), np.linspace(-1, 1, 11)))
        k = .42 / 357
        P, N = s.on(s.R, s.bend(np.stack([.512 + k * (90 * a + .19 * 78 * b), .690 + 78 * b * .42 / 442], 1), .80), (.0012, .0025, .005)[s.level])
        uv = np.stack([(NUMBER[0] + 90 * a + .19 * 78 * b) / 2048, 1 - (NUMBER[1] - 78 * b) / 1024], 1)
        out.append(('sticker number whole', 'side', Mesh(P, N, quads(16, 10), uv=uv)))
        # A handle over the plate with two small lamps under it.
        if s.level < 2:
            x = np.linspace(-.215, .215, s.some(24))
            C, N = s.on(s.R, np.stack([np.abs(x), np.full_like(x, .8050)], 1), .004)
            C[:, 0], N[:, 0] = x, N[:, 0] * np.sign(x)
            out.append(('gate handle whole', 'gloss', rail(C, (0, 1, 0), (0, 0, 1), rounded_box(.0135, .017, .004, 3))))
            x = np.linspace(.098, .146, 5)
            C, N = s.on(s.R, np.stack([x, np.full_like(x, .7975)], 1), .0045)
            out.append(('plate lamp', 'light', rail(C, (0, 0, 1), (0, 1, 0), rounded_box(.010, .0045, .001, 1))))
        return out

    def band(s, P):
        """Height over the line that runs from one rear wheel round the tail to the other."""
        return P[:, 1] - s._band(s.turn(P, 1.))

    @property
    def stripes(s):
        cyan = ('accent', lambda P: np.abs(s.band(P)) - .0115)
        return (cyan, ('gloss', lambda P: np.abs(s.band(P) + .0205) - .0035)) if s.level < 2 else (cyan,)

    def striped(s, net):
        for k in (.0115, -.0115, -.0170, -.0240)[:4 if s.level < 2 else 2]:
            net.split(lambda P, Q, k=k: s.band(P) - k)
        return net.used()

    def do_bumper_r(s):
        f = s.fields()
        back = inside(beside(f.ring, f.tail, f.gate), f.tail_seam, lambda P, Q: s.skirt(P) - P[:, 1], lambda P, Q: P[:, 1] - .934)
        return dyed('bumper r', 'paint', panel(s.striped(s.aft((0, 1.16), (.30, .96))), back, fine=1.), s.shell, *s.stripes)

    # ---- black cladding ---------------------------------------------------
    def do_clad(s):
        f = s.fields()
        low = lambda P, Q: .150 - P[:, 1]
        band = inside(f.ring, lambda P, Q: -f.arch(P, Q), low)
        sill = inside(lambda P, Q: P[:, 1] - s.skirt(P), low, lambda P, Q: s.front - P[:, 2], lambda P, Q: P[:, 2] - s.rear, lambda P, Q: -f.arch(P, Q))
        out = []
        for a, b in ((-1.72, .04), (.04, 1.82)):
            seam = (lambda P, Q: P[:, 2] - .04) if a < -1 else (lambda P, Q: .04 - P[:, 2])
            net = s.fan((a, b), -.84, 1.0).keep(seam)
            out.append(('clad', 'trim', panel(net, meet(band, sill), gap=.0015, radius=.006, depth=.045, offset=.007, fine=6.5)))
        # The arches are bolted on: made in the barn, and it shows.
        if s.level == 0:
            wall, bolts = s.wall(s.shell), []
            for axle in (s.front, s.rear):
                a = np.radians(np.arange(24, 160, 18.5))
                C, N = s.on(wall, np.stack([axle + (s.arch + .030) * np.cos(a), s.r + (s.arch + .030) * np.sin(a)], 1), .0066)
                bolts += [lathe([(0, .0082), (.0010, .0080), (.0012, .0056), (.0042, .0050), (.0046, .0005)], c, n, 10) for c, n in zip(C, N)]
            out.append(('bolts', 'dark', join(bolts)))
        return out

    def do_skirt(s):
        # A blade along the foot of the sill, with a fence ahead of the rear wheel.
        z = np.linspace(-.775, .885, s.some(40))
        t = (z - z[0]) / (z[-1] - z[0])
        foot = s.side(z, np.full_like(z, .165))
        reach = np.interp(t, [0, .08, .5, .92, 1], [.004, .014, .030, .016, .010])
        C = np.stack([foot + reach - .032, np.full_like(z, .1475), z], 1)
        out = [('skirt', 'gloss', rail(C, (1, 0, 0), (0, 1, 0), rounded_box(.064, .011, .004, 3))),
               ('skirt line', 'accent', rail(C + [[.0325, 0, 0]], (1, 0, 0), (0, 1, 0), rounded_box(.0035, .0060, .0015, 2)))]
        x = float(s.side(np.array([.78]), np.array([.165]))[0]) + .012
        fence = rounded([(.640, .150), (.860, .150), (.885, .236), (.850, .244), (.775, .205)], [0, 0, .010, .014, .06], s.some(6))
        for way in (-1, 1):
            out.append(('skirt fence', 'gloss', facing(plate(fence, .0035, lambda a, b, h, way=way: np.stack([x + (a - .64) * .050 + way * h, b, a], 1), .0012), (way, 0, 0))))
        return out

    def do_liners(s):
        out = []
        for axle in (s.front, s.rear):
            def bowl(u, v):
                a = np.radians(-27 + 234 * u)
                z, y = axle - np.cos(a) * (s.arch + .004), s.r + np.sin(a) * (s.arch + .004)
                x = np.minimum(s.side(z, np.maximum(y, .16)) - .035, .865) * (1 - v) + .47 * v
                return np.stack([x, y, z], 1)
            m = grid(bowl, 40, 3)
            c = np.array([0, s.r, axle])
            m = m if ((c - m.P)[:, 1:] * m.N[:, 1:]).sum() > 0 else m.flipped()
            disc = lathe([(0, .02), (0, s.arch + .004)], (.47, s.r, axle), n=32)
            out += [('liner', 'black', m), ('liner', 'black', facing(disc, (1, 0, 0)))]
        return out

    # ---- glass -------------------------------------------------------------
    def do_light(s):
        f = s.fields()
        def panes(k):
            edge = lambda P, Q: f.light(P, Q) + .017 - k
            return [inside(edge, lambda P, Q: P[:, 2] - .379 - k), inside(edge, lambda P, Q: .457 - k - P[:, 2])]
        net = lambda a, b: s.fan((a, b), .55, 1.40, 1.5)
        frame = s.fan((-.56, 1.24), .55, 1.40, 1.5).near(lambda P, Q: np.where(np.abs(P[:, 2] - .418) < .07, -.01, f.light(P, Q)), -.035, .015)
        bars = meet(lambda P, Q: -f.light(P, Q) - .017, lambda P, Q: np.abs(P[:, 2] - .418) - .039)
        out = [('sash', 'gloss', skin(frame, inside(f.light, bars), gap=.0012, radius=.003, depth=.02, offset=-.001, fine=4.4))]
        for p, (a, b) in zip(panes(.008), ((-.54, .44), (.38, 1.24))):
            out.append(('pane', 'glass', skin(net(a, b), p, gap=0., radius=1e-5, offset=-.0045, wall=False, fine=3.)))
        out.append(('post', 'gloss', skin(s.fan(graded((1.04, .03), (1.5, .026), (1.80, .016)), .50, 1.40, 1.), inside(f.post, beside(f.light), lambda P, Q: -f.hem(P, Q)), gap=.0014, radius=.003, depth=.02, offset=-.0005, fine=2.)))
        # The bright strip along the foot of the windows bridges the fold between door and glass.
        z0, z1 = -.5245, 1.2315

        def strip(u, v):
            z = z0 + (z1 - z0) * u
            foot, w = s.wall(s.shell, .40), np.minimum(np.minimum(u, 1 - u) * (z1 - z0) / .012, 1)
            y = s.belt(z) + .0015
            tall = .0085 * np.minimum((1 - u) * (z1 - z0) / .060 + .25, 1)
            low, high = s.on(foot, np.stack([z, y - tall], 1))[0], s.on(foot, np.stack([z, y + .0085], 1))[0]
            N = unit(np.cross([0, 0, 1.], high - low))
            N = N * np.sign(N[:, :1])
            a = (v * 2 - 1) * 1.28
            across, lift = np.sin(a) / np.sin(1.28), (np.cos(a) - np.cos(1.28)) / (1 - np.cos(1.28))
            rise = np.sqrt(np.clip(1 - (1 - w) ** 2, 0, 1))
            return (low + high) / 2 + (high - low) / 2 * across[:, None] + N * (-.006 + .0135 * lift ** .8 * rise)[:, None]
        out.append(('belt', 'gloss', facing(grid(lambda u, v: strip(.5 - .5 * np.cos(np.pi * u) * (1.3 - .3 * np.cos(np.pi * u) ** 2), v), 72, 8), (1, 0, 0))))
        return out

    @property
    def up(s):
        return s.pane(s.shell, (-.758, 1.0), (-.052, 1.390))

    def do_screen(s):
        f, g = s.fields(), .024 / s.fine
        foot = lambda P, Q: s.screen(np.abs(P[:, 0]), 1.032) - P[:, 2]
        top = lambda P, Q: P[:, 2] - s.header(np.abs(P[:, 0]))
        net = lambda k=1.: s.up.lattice(np.arange(0, .76, g * 1.6 * k), np.arange(-.02, 1.05, g * 1.8 / .807 * k)).drop_bad()
        band = lambda k: inside(lambda P, Q: f.hem(P, Q) + .028 - k, lambda P, Q: top(P, Q) + .028 - k, lambda P, Q: foot(P, Q) + .052 - k)
        under = inside(lambda P, Q: f.hem(P, Q) - .010, lambda P, Q: top(P, Q) - .010, foot)
        out = [('frit', 'gloss', panel(net().near(band(0), -.030, .090), inside(under, beside(band(0))), gap=0., radius=1e-5, offset=-.0035, wall=False, fine=2.)),
               ('screen', 'glass', skin(net(), band(.008), gap=0., radius=1e-5, offset=-.0045, wall=False, fine=2.))]
        cowl = inside(lambda P, Q: s.cowl(np.abs(P[:, 0])) + .001 - P[:, 2], lambda P, Q: -foot(P, Q) - .012, lambda P, Q: np.abs(P[:, 0]) - .732)
        out.append(('cowl', 'trim', panel(s.lid(s.shell).lattice(np.arange(0, .78, g), np.arange(-.86, -.46, g * .6)).drop_bad(), cowl, gap=0., offset=-.010, depth=.03, fine=2.2)))
        return out

    def do_wipers(s):
        out, up = [], s.up
        for a, b, y0, y1, px in ((-.565, .035, .064, .112, -.375), (-.02, .525, .094, .080, .150)):
            u = np.linspace(0, 1, 22)
            Q = np.stack([a + (b - a) * u, y0 + (y1 - y0) * u], 1)
            sign = np.sign(Q[:, 0])
            H = Q.copy(); H[:, 0] = np.abs(H[:, 0])
            C, N = s.on(up, H, .008)
            C[:, 0] *= np.where(sign < 0, -1, 1); N[:, 0] *= np.where(sign < 0, -1, 1)
            T = tangent(C)
            out.append(('wiper whole', 'black', rail(C, np.cross(T, N), N, rounded_box(.012, .015, .004, 2))))
            v = np.linspace(0, 1, 14)
            arm = np.stack([px + (a * .5 + b * .5 - px) * v, .005 + ((y0 + y1) / 2 - .005) * v], 1)
            sg = np.sign(arm[:, 0]); H = arm.copy(); H[:, 0] = np.abs(H[:, 0])
            C, N = s.on(up, H, .010 + .016 * np.sin(np.pi * np.minimum(v * 1.15, 1)))
            C[:, 0] *= np.where(sg < 0, -1, 1); N[:, 0] *= np.where(sg < 0, -1, 1)
            T = tangent(C)
            out.append(('wiper whole', 'black', rail(C, np.cross(T, N), N, rounded_box(.018, .009, .003, 2), scale=np.stack([1.2 - .5 * v, np.ones(14)], 1))))
            out.append(('wiper whole', 'black', lathe([(-.03, .0165), (.004, .0165), (.010, .013), (.012, .001)], C[0], N[0], 20)))
        return out

    def do_back_glass(s):
        f, g = s.fields(), .024 / s.fine
        pane = inside(lambda P, Q: f.hem(P, Q) + .004, lambda P, Q: 1.060 - P[:, 1], lambda P, Q: 1.604 - P[:, 2])
        net = lambda k=1.: s.pane(s.shell, (2.020, .98), (1.648, 1.42)).lattice(np.arange(0, .72, g * 1.4 * k), np.arange(0, 1.06, g * 1.4 / .576 * k)).drop_bad()
        band = lambda k: inside(lambda P, Q: f.hem(P, Q) + .042 - k, lambda P, Q: 1.098 - P[:, 1] - k, lambda P, Q: 1.644 - P[:, 2] - k)
        return [('frit r', 'gloss', panel(net().near(band(0), -.030, .080), inside(pane, beside(band(0))), gap=.0025, radius=.003, depth=.015, offset=-.001, fine=1.6)),
                ('back glass', 'glass', skin(net(), band(.008), gap=0., radius=1e-5, offset=-.0040, wall=False, fine=2.))]

    def do_spoiler(s):
        z0, half = 1.605, s.lip_half
        slope = float((s._roof(1.60) - s._roof(1.50)) / .10)
        tail = s.lip_line

        def section(u, v):
            x = half * (2 * u - 1)
            end = np.sqrt(np.maximum(1 - (np.abs(2 * u - 1)) ** 40, 0))
            ze = tail(x)
            y0 = s._roof(z0) - s._crown(np.abs(x))
            thick, lip = .050, .012
            # once round: along the top, round the edge, back below
            t = np.clip(v / .46, 0, 1)
            b = np.clip((v - .54) / .46, 0, 1)
            e = np.clip((v - .46) / .08, 0, 1) * np.pi
            z = np.where(v <= .46, z0 + (ze - z0) * t, np.where(v >= .54, ze + (z0 - .02 - ze) * b, ze + lip / 2 * np.sin(e)))
            along = np.clip((z - z0) / (ze - z0), 0, 1)
            top = y0 + slope * (z - z0) + s.kick * along ** 3
            deep = thick + (lip - thick) * step(along, 0, 1)
            y = np.where(v <= .46, top, np.where(v >= .54, top - deep, top - lip / 2 + lip / 2 * np.cos(e)))
            mid = top - deep / 2
            return np.stack([x, mid + (y - mid) * end, z], 1)
        m = grid(lambda u, v: section(.5 + .5 * np.sin(np.pi * (u - .5)), v), 72, 34)
        m = m if (m.N[:, 1] * (m.P[:, 1] - m.P[:, 1].mean())).sum() > 0 else m.flipped()
        u = np.linspace(-.17, .17, 16)
        ze = tail(u) + .0058
        C = np.stack([u, s._roof(z0) - s._crown(np.abs(u)) + slope * (ze - z0) + s.kick - .0062, ze], 1)
        return [('spoiler whole', 'paint', m), ('stop whole', 'stop', rail(C, (0, 0, 1), (0, 1, 0), rounded_box(.004, .0080, .0015, 2)))]

    kick = .012

    # ---- face ---------------------------------------------------------------
    def spot(s, patch, q, y, lift, lean=.65, way=(0, 0, -1)):
        """A place inside a lamp and the way it looks."""
        P, N = s.on(patch, [[q, y]], lift)
        return P[0], unit(N[0] * (1 - lean) + np.asarray(way, float) * lean)

    def line(s, patch, pts, lift, w, h=.006, r=.002, n=8):
        """A light guide: a bar that follows the skin through these places."""
        C, N = s.on(patch, spline(pts, n), lift)
        T = tangent(C)
        return rail(C, np.cross(T, N), N, rounded_box(w, h, r, 2))

    def do_lamps(s):
        f, E = s.fields(), s.E
        net = lambda: s.fore((.40, 1.07), (.735, .885), .012)
        out = [('lamp', 'gloss', well(net(), f.lamp, gap=.0025, depth=.052)), ('lens', 'lens', panel(net(), f.lamp, gap=.004, radius=.002, depth=.006, offset=-.0015))]
        # Three projectors, each smaller than the one before: only the first wears the ring of light.
        round_ = (32, 22, 14)[s.level]
        for k, (q, y, r, lift) in enumerate(((.520, .7885, .0265, -.022), (.636, .7935, .0215, -.024), (.742, .8025, .0165, -.024))):
            c, n = s.spot(E, q, y, lift)
            out += [('ring', 'light' if k == 0 else 'chrome', lathe([(-.004, r + .0005), (.004, r + .003), (.008, r + .001), (.004, r - .003), (-.004, r - .0025)], c, n, round_)),
                    ('cup', 'chrome', facing(lathe([(-.022, r * .55), (-.004, r - .003), (.002, r - .003)], c, n, round_).flipped(), n)),
                    ('eye', 'lens-dark', facing(lathe([(-.010 + .016 * np.cos(t), .78 * r * np.sin(t)) for t in np.linspace(np.pi / 2, 1e-3, (8, 5, 3)[s.level])], c, n, round_), n))]
        out += [('line', 'light', s.line(E, [(.455, .7735), (.500, .7646), (.562, .7630), (.695, .7694), (.828, .7898), (.944, .8240), (1.012, .8545)], -.009, .0080)),
                ('amber', 'amber', s.line(E, [(.850, .8385), (.920, .8455), (.998, .8545)], -.012, .0070)),
                ('lid line', 'chrome', s.line(E, [(.444, .8070), (.540, .8122), (.660, .8202), (.780, .8308)], -.012, .0042))]
        # Fine ribs behind the outer end of the light.
        if s.level == 2:
            return out
        ribs = []
        for q in np.arange(.812, .975, (.0125, .025)[s.level]):
            y = np.linspace(.74, .87, 66)
            y = y[s.r_lamp(np.stack([np.full_like(y, q), y], 1)) < -.008]
            if len(y) > 6:
                C, N = s.on(E, np.stack([np.full(3, q), [y[0], y.mean(), y[-1]]], 1), -.030)
                T = tangent(C)
                ribs.append(rail(C, np.cross(T, N), N, rounded_box(.0030, .016, .001, 1), crease=20))
        out.append(('lamp ribs', 'dark', join(ribs)))
        return out

    def do_grille(s):
        f, E = s.fields(), s.E
        out = [('grille', 'black', well(s.fore((0, .48), (.425, .83), .020), f.grille, gap=.001, depth=.066))]
        # A fine mesh lies deep behind the blades.
        big = 1. if s.level == 0 else 1.6
        cells, hw, hh = [], .0125 * big, .0052 * big
        for j in range(int(25 / big)):
            y = .453 + .0145 * big * j
            for i in range(-14, 15):
                x = .031 * big * (i + .5 * (j % 2))
                if x < -.001:
                    continue
                tips = np.array([[x - hw, y], [x, y - hh], [x + hw, y], [x, y + hh]])
                if (s.r_grille(tips) < -.003).all():
                    cells.append(tips)
        tips = np.array(cells)
        P, _ = s.on(E, s.bend(np.abs(tips.reshape(-1, 2)), .72))
        P = P.reshape(-1, 4, 3); P[:, :, 0] = tips[:, :, 0]
        mid = P.mean(1)
        P[:, :, 2] += .050; mid[:, 2] += .040
        V, F = np.concatenate([P, mid[:, None]], 1), []
        for k in range(4):
            F.append([k, (k + 1) % 4, 4])
        F = (np.arange(len(V))[:, None, None] * 5 + np.array(F)[None]).reshape(-1, 3)
        if s.level < 2:
            out.append(('mesh', 'dark', facing(smooth(V.reshape(-1, 3), F, 5), (0, 0, -1))))
        # Five blades across, each with a bright edge below.
        lean = np.radians(20)
        for j, y in enumerate(s.blades):
            x = np.linspace(0, .46, 231)
            reach = x[s.r_grille(np.stack([x, np.full_like(x, y)], 1)) < -.0085].max()
            x = np.linspace(0, reach, s.some(22))
            C, N = s.on(E, s.bend(np.stack([x, np.full_like(x, y)], 1), .72), -.019)
            C[:, 0] = x
            A = unit(N * [1, 0, 1])
            up = np.broadcast_to([0, 1., 0], C.shape)
            a, b = A * np.cos(lean) - up * np.sin(lean), up * np.cos(lean) + A * np.sin(lean)
            thin = np.interp(x / reach, [0, .75, 1], [1, .95, .62])
            out.append(('blade', 'gloss', rail(C, a, b, np.array([[.021, -.0035], [.0195, .0035], [.012, .0085], [-.004, .0080], [-.020, .0025], [-.020, -.0025], [-.004, -.0070], [.013, -.0085]]), scale=np.stack([np.ones(len(x)), thin], 1), crease=34)))
            out.append(('blade edge', 'chrome', rail(C + a * .0172 - b * (.0066 * thin)[:, None], a, b, np.array([[.0052, 0], [.0030, .0016], [-.0052, .0016], [-.0052, -.0016], [.0030, -.0016]]), scale=np.stack([thin, thin], 1))))
        # One of them wears the accent, on the driver's side only.
        x = np.linspace(.235, .335, 9)
        C, N = s.on(E, np.stack([x, np.full_like(x, s.blades[3])], 1), .0035)
        C[:, 0] = -x; N[:, 0] *= -1
        out.append(('blade mark whole', 'accent', rail(C + [0, .0005, 0], (0, 1, 0), N, rounded_box(.0062, .0040, .0012, 2))))
        # The bright wing that carries the grille and runs on under the lamps.
        q = spline([(.861, .7648), (.788, .7480), (.665, .7330), (.565, .7270), (.500, .7170), (.462, .6800), (.429, .6000), (.384, .5130), (.330, .4570), (.280, .4380), (.18, .4320), (0, .4315)], s.some(9))
        C, N = s.on(E, q, .003)
        T = tangent(C)
        a = np.linspace(0, 1, len(q))
        w = np.interp(a, [0, .10, .27, .40, .50, .60, .75, 1.], [.10, .50, .95, 1.35, 1.35, 1.25, 1.15, .95])
        section = np.array([[.0105, -.006], [.0100, .0030], [.0030, .0110], [-.0040, .0100], [-.0100, .0020], [-.0105, -.006]])
        out.append(('wing chrome', 'chrome', rail(C, np.cross(T, N), N, section, scale=np.stack([w, .45 + .60 * np.minimum(w, 1)], 1), crease=30)))
        return out

    blades = .4900, .5480, .6060, .6640, .7220, .7800

    def do_front_low(s):
        f, E = s.fields(), s.E
        out = [('intake', 'black', well(s.fore((0, .64), (.20, .38), .02), f.intake, gap=.001, depth=.09)),
               ('pocket', 'gloss', well(s.fore((.64, .99), (.29, .68), .015), f.pocket, gap=.001, depth=.058))]
        x = np.linspace(0, .560, s.some(18))
        for y, lift in ((.252, -.020), (.282, -.022), (.312, -.024)):
            C, N = s.on(E, s.bend(np.stack([x, np.full_like(x, y)], 1), .70), lift)
            out.append(('bar', 'trim', rail(C, N, (0, 1, 0), rounded_box(.034, .0075, .003, 2))))
        # The corners: a standing light, blades behind it, a lamp for fog at the foot.
        out.append(('fang light', 'light', s.line(E, [(.852, .6240), (.905, .6330), (.9420, .6270), (.9445, .5960), (.9100, .4600), (.8640, .3780)], -.008, .0095)))
        out.append(('fang line', 'accent', s.line(E, [(.690, .3560), (.706, .3320), (.780, .3350), (.846, .3560)], -.008, .0050)))
        for y, a, b in ((.436, .722, .885), (.488, .742, .900), (.540, .770, .915), (.588, .810, .925)):
            q = np.linspace(a, b, s.some(8))
            C, N = s.on(E, np.stack([q, y + .16 * (q - a)], 1), -.022)
            out.append(('blade', 'trim', rail(C, N, (0, 1, 0), rounded_box(.034, .0085, .003, 2))))
        c, n = s.spot(E, .762, .3820, -.030, .75)
        r, round_ = .0235, (32, 20, 12)[s.level]
        out += [('fog', 'chrome', lathe([(-.006, r + .001), (.004, r + .004), (.009, r + .001), (.004, r - .003), (-.010, r - .004)], c, n, round_)),
                ('fog cup', 'chrome', facing(lathe([(-.020, r * .40), (-.010, r * .70), (.000, r - .003)], c, n, round_).flipped(), n)),
                ('fog eye', 'lens-dark', facing(lathe([(-.012 + .016 * np.cos(t), .70 * r * np.sin(t)) for t in np.linspace(np.pi / 2, 1e-3, (8, 5, 3)[s.level])], c, n, round_), n))]
        lip = inside(beside(f.ring, f.intake), lambda P, Q: P[:, 1] - s.skirt(P), lambda P, Q: .150 - P[:, 1])
        out.append(('lip', 'trim', panel(s.fore((0, 1.16), (.13, .36)), lip, gap=.0012, radius=.005, depth=.02, offset=.004)))
        q = np.r_[np.linspace(0, .9, s.some(34)), np.linspace(.92, 1.00, 8)]
        C, N = s.on(E, np.stack([q, np.full_like(q, .165)], 1))
        A = unit(N * [1, 0, 1])
        C = C.copy(); C[:, 1] = .140
        reach = .046 * np.interp(q, [0, .30, .42, .85, 1.00], [.80, .80, 1.05, 1.15, .45])
        out.append(('splitter', 'gloss', rail(C + A * (reach - .055)[:, None], A, (0, 1, 0), rounded_box(.11, .012, .004, 3))))
        out.append(('splitter line', 'accent', rail(C + A * (reach + .0005)[:, None], A, (0, 1, 0), rounded_box(.004, .0056, .0015, 2))))
        # A small fence stands on its end, and two rods hold it from the bumper.
        k = len(q) - 9
        base, out_ = C[k] + A[k] * (reach[k] - .012), A[k]
        along = unit(C[k + 4] - C[k - 4])
        fence = rounded([(-.075, 0), (.070, 0), (.092, .060), (.060, .068), (-.020, .040)], [0, 0, .008, .012, .05], s.some(6))
        for way in (-1, 1):
            out.append(('splitter fence', 'gloss', facing(plate(fence, .0035, lambda a, b, h, way=way: base + along * a[:, None] + np.array([0, 1., 0]) * (b[:, None] + .004) + out_ * (way * h + .10 * b)[:, None], .0012), out_ * way)))
        # A short wing on the corner, where the black meets the paint.
        q = np.linspace(.690, .962, s.some(20))
        probe, _ = s.on(E, np.stack([q, np.full_like(q, .32)], 1))
        C, N = s.on(E, np.stack([q, s.skirt(probe) + .010], 1))
        A = unit(N * [1, 0, 1])
        reach = .036 * np.interp(q, [.690, .76, .90, .962], [.12, .80, 1.0, .30])
        T = tangent(C)
        up = unit(np.cross(A, T))
        up *= np.sign(up[:, 1:2])
        out.append(('canard', 'gloss', rail(C + A * (reach / 2 - .003)[:, None], A, up, rounded_box(1., .0055, .002, 2), scale=np.stack([reach + .006, np.ones(len(q))], 1))))
        out.append(('canard line', 'accent', rail(C + A * (reach + .0004)[:, None], A, up, rounded_box(.0030, .0060, .0012, 2))))
        out.append(('strap whole', 'side', s.strap(-.405, .306, -1.)))
        return out

    def strap(s, x, y, way):
        """A red strap to tow by: a loop of webbing out of the bumper."""
        skin = s.E if way < 0 else s.R
        z = float(s.on(skin, [[abs(x), y - .03]])[0][0, 2])
        loop = spline([(y + .004, -.030), (y + .003, .006), (y - .012, .030), (y - .046, .036), (y - .066, .020), (y - .058, -.004), (y - .050, -.030)], s.some(6))
        C = np.stack([np.full(len(loop), x), loop[:, 0], z + way * loop[:, 1]], 1)
        T = tangent(C)
        return dipped(rail(C, (1, 0, 0), np.cross(T, (1, 0, 0)), rounded_box(.030, .0034, .001, 1)), RED)

    # ---- tail ---------------------------------------------------------------
    def do_tail(s):
        f, R = s.fields(), s.R
        net = lambda: s.aft((.31, .92), (.87, 1.0), .011)
        # The lamp is cut where the tailgate opens.
        lid, body = (lambda P, Q: f.hem(P, Q)), (lambda P, Q: -f.hem(P, Q))
        out = [('tail', 'gloss', well(net(), f.tail, gap=.0025, depth=.042))]
        for half in (lid, body):
            out.append(('tail lens', 'red', panel(net(), inside(f.tail, half), gap=.0022, radius=.0025, depth=.012, offset=.0005)))
        c, n = s.spot(R, .748, .9350, -.014, .50, (0, 0, 1))
        round_ = (48, 30, 18)[s.level]
        out += [('tail ring', 'lamp-red', lathe([(-.010, .0385), (.0005, .0380), (.0045, .0338), (.0005, .0292), (-.012, .0285)], c, n, round_)),
                ('tail cup', 'chrome', facing(lathe([(-.012, .0280), (-.024, .0200)], c, n, round_).flipped(), n)),
                ('stop', 'stop', facing(lathe([(-.018, .0005), (-.0185, .0110), (-.021, .0175), (-.026, .0200)], c, n, round_), n)),
                ('tail ring', 'lamp-red', lathe([(-.018, .0222), (-.014, .0212), (-.018, .0200)], c, n, round_))]
        for mat, w, lift, pts in (('lamp-red', .0150, -.010, [(.7045, .9365), (.62, .9400), (.50, .9450), (.364, .9510)]), ('lamp-red', .0150, -.010, [(.7915, .9385), (.836, .9430), (.875, .9480)]),
                                  ('stop', .0085, -.014, [(.7060, .9130), (.62, .9145), (.52, .9215), (.422, .9340)]), ('amber', .0065, -.014, [(.700, .9655), (.58, .9660), (.455, .9615)])):
            out.append(('tail line', mat, s.line(R, pts, lift, w)))
        if s.level == 2:
            return out
        ribs = []
        for q in np.arange(.366, .872, (.0100, .0230)[s.level]):
            if abs(q - .748) < .040:
                continue
            y = np.linspace(.87, .99, 61)
            y = y[s.r_tail(np.stack([np.full_like(y, q), y], 1)) < -.006]
            if len(y) > 6:
                C, N = s.on(R, np.stack([np.full(3, q), [y[0], y.mean(), y[-1]]], 1), -.030)
                T = tangent(C)
                ribs.append(rail(C, np.cross(T, N), N, circle(.0032, 6), crease=20))
        out.append(('tail ribs', 'dark', join(ribs)))
        return out

    pipe_shape = [(.436, .336), (.640, .350), (.668, .326), (.652, .226), (.470, .216), (.446, .238)]

    def do_rear_low(s):
        f, R = s.fields(), s.R
        r_mid = Region(mirrored([(0, .336), (.350, .336), (.382, .316), (.412, .10), (0, .10)]))
        hole = rounded(s.pipe_shape, .016, 6)
        r_pipe = Region(hole)
        behind = lambda P: P[:, 2] > 1.44
        f.mid, f.pipe = s._far(r_mid, behind, lambda P: P[:, :2]), s._far(r_pipe, behind, lambda P: P[:, :2])
        low = inside(beside(f.ring, f.mid, f.pipe), lambda P, Q: P[:, 1] - s.skirt(P), lambda P, Q: .200 - P[:, 1])
        out = [('lower r', 'trim', panel(s.aft((0, 1.16), (.17, .47)), low, gap=.0012, radius=.006, depth=.03, offset=.005)),
               ('pipe well', 'black', well(s.aft((.41, .74), (.20, .37), .016), f.pipe, gap=.001, depth=.09))]
        # The ramp under the tail and its fins.
        rise = lambda v: .160 + .172 * np.minimum(v, 1.) ** 1.5
        ramp = grid(lambda u, v: np.stack([.42 * u, rise(v), 1.63 + .465 * v], 1), 8, 14)
        out.append(('ramp', 'gloss', facing(ramp, (0, -.4, 1))))
        for x, deep in ((.088, 2.160), (.196, 2.152), (.304, 2.140)):
            z = np.linspace(1.80, deep, s.some(12))
            top = np.minimum(rise((z - 1.63) / .465), .330)
            low_edge = .158 + .052 * step(z, deep - .17, deep)
            outline = np.vstack([np.stack([z, top], 1), np.stack([z, low_edge], 1)[::-1]])
            lean = lambda b, x=x: x + .18 * (b - .16) * (x > .1)
            for way in (-1, 1):
                out.append(('fin', 'gloss', facing(plate(outline, .004, lambda a, b, h, way=way, lean=lean: np.stack([lean(b) + way * h, b, a], 1), .001), (way, 0, 0))))
            # Only the edge that is seen from behind is painted: a crisp upright, no loops under the car.
            b = np.linspace(low_edge[-1] - .001, top[-1], 4)
            C = np.stack([lean(b), b, np.full(4, z[-1] + .001)], 1)
            out.append(('fin edge', 'accent', rail(C, (1, 0, 0), np.cross((1, 0, 0), tangent(C)), rounded_box(.0105, .0046, .0015, 2))))
        # The lamp a racing car shows in the rain.
        box = rounded([(-.052, .292), (.052, .292), (.040, .222), (-.040, .222)], .008, 4)
        back = 2.118
        out.append(('rain lamp whole', 'gloss', plate(box, .034, lambda a, b, h: np.stack([a, b, back - .034 + h], 1), .003)))
        for k, w in enumerate((.074, .066, .058)):
            y = .278 - .0205 * k
            out.append(('rain light whole', 'lamp-red', rail([[-w / 2, y, back + .001], [w / 2, y, back + .001]], (0, 1, 0), (0, 0, 1), rounded_box(.0105, .006, .002, 2))))
        # The bright line of the sills and the splitter runs on: along the lower edge and round the ramp.
        path = np.vstack([s.bend(dense(np.array([(.0, .3385), (.349, .3385), (.372, .333), (.3855, .316), (.405, .216), (.412, .2075), (.428, .2040)]), .022, closed=False), .78),
                          dense(np.array([(.424, .2036), (.68, .2035), (.818, .2035)]), .030, closed=False)])
        C, N = s.on(R, path, .0045)
        T = tangent(C)
        out.append(('ramp line', 'accent', rail(C, np.cross(T, N), N, rounded_box(.0068, .0060, .0018, 2))))
        # A polished frame round the opening of the pipes.
        C, N = s.on(R, s.bend(dense(hole, (.014, .024, .040)[s.level]), .78), .002)
        T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0))
        out.append(('pipe frame', 'chrome', rail(C, np.cross(T, N), N, rounded_box(.0080, .0080, .0024, 3), closed=True)))
        # Reflector and the line above the black.
        r_ref = Region(rounded([(.655, -.0560), (.808, -.0560), (.811, -.0370), (.655, -.0370)], .005, 4))
        ref = s._far(r_ref, behind, lambda P: np.stack([s.turn(P, 1.), P[:, 1] - s.skirt(P)], 1))
        out.append(('reflector', 'red', panel(s.aft((.63, .84), (.25, .42), .012), ref, gap=0., radius=.002, depth=.004, offset=.0085)))
        end = .818           # where the black arch begins
        q = np.linspace(0, end, s.some(34))
        probe, _ = s.on(R, np.stack([q, np.full_like(q, .42)], 1))
        C, N = s.on(R, np.stack([q, s.skirt(probe) - .004], 1), .006)
        T = tangent(C)
        out.append(('garnish', 'dark', rail(C, np.cross(T, N), N, rounded_box(.013, .012, .004, 3))))
        # Rolled chrome tips, bare steel behind the lip and soot further in.
        px, py = s.pipe_at
        for tag, places, r in (('@-turbo', (px,), .0540), ('@turbo', (px - .054, px + .054), .0465)):
            for x in places:
                c, n = s.spot(R, .35 + .62 * float(np.arctan2(x - .35, .78)), py, .026, 1., (0, 0, 1))
                c = np.array([x, py, c[2]])
                out.append(('pipe' + tag, 'chrome', lathe([(-.10, r - .003), (.012, r), (.0185, r - .0008), (.0215, r - .0038), (.0205, r - .0078), (.014, r - .0100), (-.018, r - .0112)], c, n, (44, 28, 14)[s.level])))
                out.append(('pipe in' + tag, 'dark', facing(lathe([(-.115, r - .0125), (-.018, r - .0112)], c, n, (32, 20, 14)[s.level]).flipped(), n)))
                out.append(('pipe end' + tag, 'black', facing(lathe([(-.115, .001), (-.115, r - .012)], c, n, 24), (0, 0, 1))))
        out.append(('strap whole', 'side', s.strap(-.30, .418, 1.)))
        # Rubber behind the rear wheels.
        flap = rounded([(.690, .300), (.846, .300), (.852, .092), (.698, .086)], .012, s.some(4))
        z = s.rear + s.arch + .022
        for way in (-1, 1):
            out.append(('flap@-rally', 'trim', facing(plate(flap, .003, lambda a, b, h, way=way: np.stack([a, b, z + way * h + .12 * (.300 - b)], 1), .001), (0, 0, way))))
        return out

    # ---- what a tune adds -------------------------------------------------------
    lip_half = .562

    def lip_line(s, x):
        return 1.845 - .16 * x * x - .9 * np.maximum(np.abs(x) - .46, 0) ** 2

    def ridge(s, x, z):
        """Height of the roof and of the spoiler that carries it on."""
        slope = float((s._roof(1.60) - s._roof(1.50)) / .10)
        x = np.minimum(np.abs(x), s.lip_half)
        on = np.clip((z - 1.605) / (s.lip_line(x) - 1.605), 0, 1)
        return np.where(z < 1.605, s._roof(np.minimum(z, 1.605)) - s._crown(x), s._roof(1.605) - s._crown(x) + slope * (z - 1.605) + s.kick * on ** 3)

    @property
    def perch(s):
        return 1.60, 1.845, s.ridge

    def do_tune(s):
        return tune.parts(s)

    def kit(s):
        out, top = [], s.lid(s.shell)
        high = lambda x, z, lift: s.on(top, np.stack([np.abs(x), z], 1), 0.)[0][:, 1] + lift

        def scoop(u, v, k=1.):
            x, z = (2 * u - 1) * (.204 - .015 * v), -1.560 + .49 * v
            up = (1 - step(np.abs(x), .130 - .010 * v, .200 - .015 * v)) * (1 - step(v, .10, 1.)) * .068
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
            out.append(('scoop vane whole@turbo', 'gloss', rail([[x, y, z], [x, y + .064, z]], (1, 0, 0), (0, 0, 1), rounded_box(.007, .05, .002, 2))))
        for x, r in ((.160, .084), (.415, .084)):
            z = -2.005 + .10 * x * x
            y = float(high(np.array([x]), np.array([z]), 0.)[0]) + r + .004
            out += [(k + '@rally', mat, m) for k, mat, m in tune.lamp((x, y, z), r)]
            # Tape across the glass keeps the pieces together when a stone hits it.
            t = np.linspace(-.90, .90, 9)
            for dx, dy in ((.707, .707), (.707, -.707)):
                C = np.stack([x + dx * r * t, y + dy * r * t, z - .0128 + .0070 * t ** 2], 1)
                out.append(('tape@rally', 'side', dipped(rail(C, np.cross(tangent(C), (0, 0, -1.)), (0, 0, -1.), rounded_box(.0125, .0008, .0003, 1)), WHITE)))
            out.append(('stand@rally', 'gloss', rail([[x, y - r - .02, z + .02], [x, y - r + .012, z + .004]], (1, 0, 0), (0, 0, 1), rounded_box(.058, .030, .006, 2))))
        for axle in (s.front, s.rear):
            z = axle + s.arch + .058
            flap = rounded([(.728, .320), (.888, .320), (.905, .095), (.742, .085)], .015, 5)
            for way in (-1, 1):
                out.append(('flap@rally', 'accent', facing(plate(flap, .004, lambda a, b, h, way=way, z=z: np.stack([a, b, z + way * h + .10 * (.320 - b)], 1), .001), (0, 0, way))))

        def vent(u, v, k=1.):
            x, z = (2 * u - 1) * (.142 + .018 * v), .060 + .29 * v
            up = (1 - step(np.abs(x), .094 + .012 * v, .140 + .018 * v)) * (1 - step(v, .12, 1.)) * .056
            return np.stack([x, high(x, z, .0015 + up * k), z], 1)
        out.append(('roof vent whole@rally', 'gloss', facing(grid(vent, 40, 20), (0, 1, 0))))
        out.append(('roof vent whole@rally', 'black', facing(grid(lambda u, v: vent(u, 0 * u, 1 - v) + np.stack([0 * u, -.004 + 0 * u, .010 + 0 * u], 1), 36, 3), (0, 0, -1))))
        return out

    # ---- signs ----------------------------------------------------------------
    def badge(s, c, right, up, half):
        """The oval with its two wings."""
        c, right, up = np.asarray(c, float), unit(right), unit(up)
        out = np.cross(right, up)
        a = np.linspace(0, 2 * np.pi, s.some(40))[:-1]
        ring = c + half * (right * np.cos(a)[:, None] + up * .80 * np.sin(a)[:, None])
        radial = unit(right * np.cos(a)[:, None] * .8 + up * np.sin(a)[:, None])
        parts = [rail(ring, radial, out, rounded_box(.020 * half / .09, .012, .004, 3), closed=True)]
        w = spline([(-.93, -.14), (-.72, .20), (-.45, .37), (-.19, .10), (0, -.20), (.19, .10), (.45, .37), (.72, .20), (.93, -.14)], s.some(5))
        C = c + half * (right * w[:, :1] + up * .80 * w[:, 1:2])
        T = tangent(C)
        k = np.interp(np.abs(w[:, 0]), [0, .19, .45, .72, .93], [.75, 1.05, 1.25, .95, .30])
        parts.append(rail(C, np.cross(out, T), np.broadcast_to(out, C.shape), rounded_box(.017 * half / .09, .010, .003, 2), scale=np.stack([k, np.ones(len(w))], 1)))
        return join(parts)

    def do_signs(s):
        E, R = s.E, s.R
        y = .700
        front = float(s.on(E, [[0, y]])[0][0, 2])
        P, N = s.on(R, [[0, .908]], .003)
        out = [('badge f whole', 'chrome', s.badge((0, y, front - .010), (-1, 0, 0), (0, 1, 0), .086)),
               ('badge r whole', 'chrome', s.badge(P[0], (1, 0, 0), np.cross(N[0], (1, 0, 0)), .070))]
        # The badge stands on a plate in the grille.
        a = np.linspace(0, 2 * np.pi, 41)[:-1]
        disc = plate(np.stack([.083 * np.cos(a), .066 * np.sin(a)], 1), .012, lambda a, b, h: np.stack([-a, y + b, np.full_like(a, front + .006) - h], 1), .003)
        out.append(('badge plate whole', 'gloss', disc))

        def atlas(x, y):
            return np.stack([x / 2048, 1 - y / 1024], 1)
        # The sun strip on the screen.
        u, v = np.meshgrid(np.linspace(0, 1, 25), np.linspace(0, 1, 5))
        u, v = u.ravel(), v.ravel()
        x = (u - .5) * (1.03 - .05 * v)
        t = .738 + .142 * v - .10 * x * x
        P, N = s.on(s.up, np.stack([np.abs(x), t], 1), .0015)
        P[:, 0] *= np.where(x < 0, -1, 1); N[:, 0] *= np.where(x < 0, -1, 1)
        # Seen from ahead the letters run from the car's right to its left.
        out.append(('sticker banner whole', 'decal', Mesh(P, N, quads(24, 4), uv=atlas(531 + 988 * (1 - u), 894 - v * 113))))
        # Model and kit on the tailgate, either side of the plate.
        for side, x0, w, uv in ((-1, .500, .136, lambda a, b: atlas(5 + a * 788, 1016 - 96 * b)), (1, .505, .128, lambda a, b: atlas(1001 + a * 507, 1016 - 96 * b))):
            u, v = np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 1, 3))
            u, v = u.ravel(), v.ravel()
            x = side * x0 + (u - .5) * w
            P, N = s.on(R, s.bend(np.stack([np.abs(x), .7955 + .024 * (v - .5)], 1), .80), .002)
            P[:, 0] *= np.sign(x); N[:, 0] *= np.sign(x)
            out.append(('sticker label whole', 'decal', Mesh(P, N, quads(8, 2), uv=uv(u, v))))
        return out

    # ---- small parts ----------------------------------------------------------
    def do_mirror(s):
        c = np.array([.952, 1.076, -.335])       # where the cabin of the driver's seat hangs its own (src/cockpit/road.ts)
        # The housing seen from behind: x outwards, y up.
        rim = rounded([(-.098, -.036), (.058, -.058), (.108, -.036), (.106, .018), (.068, .052), (-.080, .060), (-.108, .034)], [.022, .026, .016, .022, .024, .024, .022], 9)
        long = np.r_[0, np.cumsum(np.hypot(*(np.roll(rim, -1, 0) - rim).T))]
        ring = np.vstack([rim, rim[:1]])
        at = lambda u: np.stack([np.interp((u % 1.) * long[-1], long, ring[:, k]) for k in (0, 1)], 1)
        nose = np.array([-.022, .002])

        def shell(u, v, k=1.):
            t = np.sin(v * np.pi / 2)
            xy = nose + (at(u) - nose) * (np.maximum(1 - t ** 2.7, 0) ** (1 / 2.2))[:, None] * k
            return c + np.stack([xy[:, 0], xy[:, 1] + .10 * xy[:, 0], -(.104 + .20 * xy[:, 0]) * t * k + .10 * xy[:, 0]], 1)
        # The cap wears the accent, black below; the two meet in a line that carries the indicator.
        u = np.linspace(0, 1, 721)[:-1]
        q = at(u)
        outer = u[np.argmin(np.abs(q[:, 1] + .010) + 9 * (q[:, 0] < 0))]
        inner = u[np.argmin(np.abs(q[:, 1] + .012) + 9 * (q[:, 0] > 0))]
        first, last = (outer, inner) if outer < inner else (outer, inner + 1)
        above = at(np.array([(first + last) / 2]))[0, 1] > 0
        spans = ((first, last), (last, first + 1)) if above else ((last, first + 1), (first, last))
        out = []
        for mat, (p, r), k in (('accent', spans[0], 1.), ('gloss', spans[1], .975)):
            m = grid(lambda u, v: shell(p + (r - p) * u, v * .999, k), 40, 16)
            out.append(('mirror', mat, m if ((m.P - c) * m.N).sum() > 0 else m.flipped()))
        t = np.linspace(.02, .62, 16)
        C = shell(np.full(16, outer), t, .992)
        out.append(('mirror line', 'amber', rail(C, (0, 1, 0), unit(C - c), rounded_box(.0060, .008, .002, 2))))
        edge = lambda u, k, z: c + np.stack([(nose[0] + (at(u)[:, 0] - nose[0]) * k), nose[1] + (at(u)[:, 1] - nose[1]) * k + .10 * at(u)[:, 0], .10 * at(u)[:, 0] + z], 1)
        m = grid(lambda u, v: edge(u, np.interp(v, [0, .34, .67, 1], [1, .985, .93, .915]), np.interp(v, [0, .34, .67, 1], [0, .006, .005, -.006])), 64, 3)
        out.append(('mirror rim', 'gloss', facing(m, (0, 0, 1))))
        out.append(('mirror glass', 'chrome', facing(grid(lambda u, v: edge(u, .92 * v, -.005 + .002 * (1 - v ** 2)), 48, 5), (0, 0, 1))))
        t = np.linspace(0, 1, 11)
        A, B = np.array([.772, 1.006, -.362]), np.array([.886, 1.058, -.344])
        C = A + (B - A) * t[:, None] + np.stack([0 * t, -.012 * np.sin(np.pi * t), 0 * t], 1)
        T = tangent(C)
        side = np.broadcast_to([0, 0, 1.], C.shape)
        out.append(('mirror foot', 'gloss', rail(C, side, np.cross(side, T), circle(1, 18), scale=np.stack([.056 - .020 * t, .010 + .008 * t], 1), crease=50)))
        return out

    def do_handles(s):
        out = []
        side = s.wall(s.shell)
        for (z0, z1), y in zip(s.grips, s.grip_y):
            t = np.linspace(0, 1, s.some(18))
            z = z0 + (z1 - z0) * t
            # The skin is dished behind the grip: hang the bar on the skin as if it were not.
            rise = np.minimum(np.sin(np.pi * t) * 2.2, 1) ** .8
            C, N = s.on(side, np.stack([z, y + .012 * (t - .5)], 1), .004 + .024 * rise)
            N = unit([1., .12, 0]) * np.ones((len(t), 1))
            T = np.broadcast_to([0, 0, 1.], C.shape)
            k = .80 + .20 * rise
            out.append(('handle', 'paint', rail(C, np.cross(N, T), N, rounded_box(.026, .013, .006, 3), scale=np.stack([k, k], 1))))
            q = np.linspace(.12, .88, 9)
            C, _ = s.on(side, np.stack([z0 + (z1 - z0) * q, np.full(9, y - .0145)], 1), .027)
            out.append(('handle line', 'chrome', rail(C, (0, 1, 0), N[:9], rounded_box(.0036, .0050, .001, 2))))
        return out

    grips, grip_y = ((.190, .366), (.950, 1.122)), (.904, .932)

    def do_under(s):
        def floor(u, v):
            z = -1.99 + 3.98 * v
            half = .83 - .31 * np.maximum(1 - step(np.abs(z - s.front), .34, .45), 1 - step(np.abs(z - s.rear), .34, .45)) - .22 * step(np.abs(z), 1.68, 1.99)
            return np.stack([half * u, .150 + 0 * u, z], 1)
        t = np.linspace(-1.45, 1.64, 24)
        C = np.stack([.10 + 0 * t, .148 + 0 * t, t], 1)
        box = np.stack([np.full(8, .0), np.full(8, .148), np.linspace(1.36, 1.78, 8)], 1)
        out = [('floor', 'black', facing(grid(floor, 6, 60), (0, -1, 0))), ('pipe run', 'dark', rail(C, (1, 0, 0), (0, 1, 0), circle(.026, 10))),
               ('silencer whole', 'dark', rail(box, (1, 0, 0), (0, 1, 0), rounded_box(.60, .07, .03, 3)))]
        # What a crest shows from behind: the beam between the rear wheels, its arms and the painted springs.
        beam = np.array([[-.63, .262, s.rear], [-.44, .250, s.rear - .05], [.44, .250, s.rear - .05], [.63, .262, s.rear]])
        out.append(('beam whole', 'dark', rail(beam, (0, 0, 1), (0, 1, 0), rounded_box(.075, .055, .015, 2))))
        arm = np.array([[.555, .255, s.rear - .42], [.590, .235, s.rear - .20], [.612, .262, s.rear + .06]])
        out.append(('arm', 'dark', rail(arm, (1, 0, 0), (0, 1, 0), rounded_box(.045, .055, .012, 2))))
        if s.level == 0:
            t = np.linspace(0, 1, 76)
            a = 2 * np.pi * 5.5 * t
            C = np.stack([.515 + .046 * np.cos(a), .285 + .185 * t, s.rear + .015 + .046 * np.sin(a)], 1)
            out.append(('spring', 'accent', rail(C, np.stack([np.cos(a), 0 * a, np.sin(a)], 1), (0, 1, 0), circle(.0062, 6))))
        return out

    def do_backing(s):
        f = s.fields()
        clear = beside(f.arch, lambda P, Q: f.breather(P, Q) - .022, lambda P, Q: f.light(P, Q) + .012)
        fold = lambda P, Q: np.where((P[:, 2] > 1.24) & (P[:, 1] > .992) & (P[:, 1] < 1.14), 1., -1.)
        side = s.fan((-1.88, 1.95), -.74, 1.36, 1.7 if s.level == 0 else 1.9).keep(inside(clear, fold, lambda P, Q: -f.hem(P, Q) - .012, beside(f.lamp, f.tail, lambda P, Q: f.pocket(P, Q) - .012), lambda P, Q: np.where(P[:, 1] > 1.022, -1., s.bonnet(P[:, 2]) - .03 - np.abs(P[:, 0])) * (P[:, 2] < -.61)))
        wide = .055
        front = s.fore((0, 1.08), (.16, .90), wide).keep(beside(f.arch, f.lamp, f.grille, lambda P, Q: f.intake(P, Q) - .014, lambda P, Q: f.pocket(P, Q) - .012))
        back = s.aft((0, 1.08), (.20, 1.06), wide).keep(beside(f.arch, f.tail, lambda P, Q: np.where((P[:, 1] > .99) & (np.abs(P[:, 0]) > .67), -1., 1.), lambda P, Q: np.max([P[:, 1] - .350, np.abs(P[:, 0]) - .69], 0)))
        lid = s.lid(s.shell).lattice(np.arange(0, .80, .06), np.arange(-2.05, -.60, .06)).drop_bad().keep(beside(lambda P, Q: f.vent(P, Q) - .012))
        top = s.lid(s.shell).lattice(np.arange(.42, .70, .05), np.arange(-.12, 1.64, .07)).drop_bad().keep(lambda P, Q: f.hem(P, Q) - .022)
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
            c = (.785, s.r, axle)
            w, R, rim = .1285, s.r, .236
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
