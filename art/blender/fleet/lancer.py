"""Mitsubishi Lancer, 1995. A small three-box saloon in Group A gravel trim."""
import numpy as np
from surf import *
from mesh import *
from body import *
import tune


class LANCER(Body):
    id = 'lancer'
    length, width, height_ = 4.294, 1.78, 1.31
    front, rear, r = -1.27, 1.23, .303
    arch = .352
    flare = (.058, .059)
    flare_to = (.655, .640)
    fine = 1.            # mesh spacing, 1 = close-up
    z0f, z0r = -1.45, 1.42       # where the two bumpers begin to turn
    level = 0            # 0 the close copy, 1 a middle one, 2 the plain one (bake.py)
    leave_out = {0: (), 1: ('wipers',), 2: ('wipers', 'backing', 'under', 'arches')}
    grips, grip_y = ((.180, .352), (.822, .994)), (.768, .786)

    def __init__(s):
        z = [-2.30, -1.90, -1.50, -1.05, -.6, -.1, .4, .9, 1.35, 1.80, 2.30]
        s._side = Sheet(z, [.05, .26, .42, .56, .68, .79, .92], [
            [.765, .796, .808, .806, .802, .802, .804, .809, .813, .790, .735],
            [.782, .816, .830, .829, .825, .824, .826, .831, .834, .810, .750],
            [.788, .824, .841, .838, .833, .832, .834, .840, .844, .819, .757],
            [.786, .824, .844, .842, .839, .838, .840, .845, .848, .821, .758],
            [.774, .812, .834, .837, .838, .839, .841, .845, .845, .814, .748],
            [.748, .787, .811, .820, .824, .826, .828, .831, .826, .793, .727],
            [.706, .744, .770, .786, .794, .797, .799, .801, .793, .757, .694]])
        s._line = Curve([(-2.1, .640), (-1.6, .662), (-1.1, .680), (-.6, .694), (.0, .708), (.6, .722), (1.1, .736), (1.6, .752), (2.1, .770)])
        s.belt = Curve([(-1.2, .818), (-.7, .836), (-.2, .850), (.4, .865), (1.0, .884), (1.5, .900), (2.0, .902), (2.4, .890)])
        zt = [-2.30, -2.08, -1.85, -1.58, -1.30, -1.05, -.80, -.40, .2, .8, 1.25, 1.65, 2.0, 2.30]
        rows = []
        for x, hood, drop, deck in ((0, [.606, .676, .732, .776, .811, .837, .853], 0, [.903, .921, .925, .915]), (.25, [.605, .675, .731, .775, .810, .836, .852], 0, [.902, .920, .924, .914]),
                                    (.45, [.602, .672, .728, .772, .806, .831, .847], 0, [.898, .916, .920, .910]), (.62, [.595, .665, .721, .765, .798, .821, .835], .002, [.891, .908, .912, .902]),
                                    (.74, [.586, .656, .713, .757, .788, .808, .818], .010, [.880, .896, .899, .888]), (.86, [.572, .642, .699, .743, .772, .788, .794], .034, [.858, .872, .873, .862]),
                                    (1.0, [.550, .618, .672, .712, .738, .752, .760], .070, [.822, .832, .832, .822])):
            rows.append(hood + [float(s.belt(q)) - drop for q in zt[7:10]] + deck)
        s._top = Sheet(zt, [0, .25, .45, .62, .74, .86, 1.0], rows)
        s._nose = Curve([(.0, -2.02), (.12, -2.082), (.24, -2.122), (.36, -2.140), (.46, -2.145), (.54, -2.138), (.60, -2.118), (.66, -2.090), (.74, -2.035), (.84, -1.92), (1.0, -1.72)])
        s._sweep = Curve([(0, 0), (.15, .003), (.30, .014), (.45, .042), (.58, .090), (.68, .152), (.77, .245), (.85, .375), (.93, .54), (1.1, .90)])
        s._tail = Curve([(.0, 2.03), (.13, 2.094), (.26, 2.128), (.38, 2.143), (.48, 2.143), (.56, 2.130), (.64, 2.114), (.74, 2.102), (.84, 2.086), (.92, 2.056), (1.05, 1.96)])
        s._tuck = Curve([(0, 0), (.2, .005), (.4, .026), (.55, .063), (.66, .115), (.76, .195), (.84, .295), (.92, .43), (1.05, .72)])
        s._glass = Curve([(-1.1, .700), (-.7, .744), (-.3, .768), (.2, .780), (.7, .778), (1.1, .758), (1.5, .714), (1.9, .65), (2.3, .58)])
        s._lean = Curve([(-.2, -.02), (0, 0), (.10, .020), (.20, .050), (.30, .092), (.40, .148), (.55, .27)])
        s._roof = Curve([(-.9, 1.140), (-.55, 1.232), (-.25, 1.285), (.05, 1.307), (.32, 1.311), (.6, 1.305), (.85, 1.288), (1.1, 1.258), (1.4, 1.205), (1.8, 1.12)])
        s._crown = Curve([(0, 0), (.2, .003), (.4, .015), (.55, .032), (.7, .064), (.9, .14)])
        s._screen = Curve([(.70, -1.19), (.85, -.935), (.98, -.718), (1.10, -.514), (1.22, -.308), (1.32, -.132), (1.42, .05)])
        s._bow = Curve([(0, 0), (.2, .010), (.4, .046), (.55, .094), (.68, .158), (.80, .240), (.95, .37)])
        s._hatch = Curve([(.70, 1.665), (.85, 1.478), (.95, 1.344), (1.05, 1.202), (1.15, 1.050), (1.25, .886), (1.35, .710), (1.45, .52)])
        s._round = Curve([(0, 0), (.2, .007), (.4, .032), (.55, .072), (.68, .130), (.80, .21), (.95, .34)])
        s._seams()

    # ---- form ------------------------------------------------------------
    def flares(s, z, y):
        # Blisters: out at full width round the wheel, then down to the door in one curve.
        out = 0
        for axle, h, to in zip((s.front, s.rear), s.flare, s.flare_to):
            out = out + h * (1 - step(s.wheel(z, y, axle), s.arch + .030, to))
        # They stay under the shoulder, so the line from lamp to lamp runs through.
        return out * (1 - .55 * step(y, s._line(z) - .005, s._line(z) + .125))

    def side(s, z, y):
        line = s._line(z)
        fade = step(z, -1.98, -1.62) * (1 - step(z, 1.72, 2.02))
        press = .0080 * crest(y, line, .042, .14) * fade
        hollow = .0100 * bump(y, line - .088, .058) * step(z, -.92, -.20) * (1 - step(z, .20, .90))
        return s._side(z, y) + s.flares(z, y) + press - hollow

    def top(s, x, z):
        # The middle of the bonnet stands a little proud, from the grille to the screen pillars.
        half = .335 + .225 * step(z, -2.15, -.80)
        dome = .0125 * (1 - step(np.abs(x), half - .050, half + .050)) * step(z, -2.10, -1.70) * (1 - step(z, -1.02, -.80))
        return s._top(z, x) + dome

    def nose(s, x, y):
        # The bumper stands ahead of the lamps, as they did then.
        # Between that bar and the lip the face is set in, with a clean edge above and below.
        ledge = .020 * (1 - step(y, .528, .562))
        inset = .015 * step(y, .200, .232) * (1 - step(y, .408, .440)) * (1 - step(np.abs(x), .72, .86))
        return s._nose(y) + s._sweep(x) - ledge + inset + .007

    def tail(s, x, y):
        ledge = .016 * (1 - step(y, .526, .557))
        plate = .018 * (1 - step(np.abs(x), .285, .345)) * step(y, .566, .596) * (1 - step(y, .690, .716))
        pan = .010 * step(y, .318, .342) * (1 - step(y, .462, .488)) * (1 - step(np.abs(x), .55, .66))
        return s._tail(y) - s._tuck(x) + ledge - .008 - plate - pan

    def glass(s, z, y):
        return s._glass(z) - s._lean(y - s.belt(z))

    def roof(s, x, z):
        return s._roof(z) - s._crown(x)

    def screen(s, x, y):
        return s._screen(y) + s._bow(x)

    def hatch(s, x, y):
        return s._hatch(y) - s._round(x)

    def edge_top(s, P):
        z = P[:, 2]
        return .064 - .028 * step(z, -1.7, -.9) - .004 * step(z, 1.7, 2.0)

    def edge_nose(s, P): return .13
    def edge_tail(s, P): return .10
    def edge_roof(s, P): return .080 - .020 * step(P[:, 2], -.3, .6)
    def edge_pillar(s, P): return .045
    def edge_hatch(s, P): return .055
    def haunch(s, P): return .008 + .024 * step(P[:, 2], .85, 1.35)

    z_turn, bend = 1.78, .46

    def flank(s, d, lo=.12):
        """(z, a): as the shared one, from a point that suits a lower belt. Past z_turn the
        rays swing round to the tail, so one net runs over the whole quarter."""
        def ray(Q):
            z, a = Q[:, 0], Q[:, 1]
            b = np.maximum(z - s.z_turn, 0) / s.bend
            O = np.stack([np.full_like(z, .36), np.full_like(z, .52), np.minimum(z, s.z_turn)], 1)
            return O, np.stack([np.cos(a) * np.cos(b), np.sin(a), np.cos(a) * np.sin(b)], 1), 1.2
        return Patch(d, ray, flip=True)

    def over(s, d, y0=.60, z1=1.80):
        """(x, t): over the lid of the boot and down its face; t is z as far as z1."""
        def ray(Q):
            x, t = Q[:, 0], Q[:, 1]
            a = np.maximum(t - z1, 0) / .30
            return np.stack([x, np.full_like(x, y0), np.minimum(t, z1)], 1), np.stack([0 * x, np.cos(a), np.sin(a)], 1), 1.0
        return Patch(d, ray, flip=True)

    # ---- seams ------------------------------------------------------------
    def turn(s, P, sign, z0, x0=.35):
        """How far round the nose or the tail a point lies: the q of end()."""
        x = np.abs(P[:, 0])
        return np.minimum(x, x0) + .62 * np.arctan2(np.maximum(x - x0, 0), sign * (P[:, 2] - z0))

    def _seams(s):
        s.lip = Curve([(0, .650), (.3, .652), (.5, .659), (.7, .672), (.9, .687), (1.06, .697), (1.2, .702)])
        s.shelf = Curve([(0, .566), (.5, .566), (.8, .563), (1.1, .556), (1.4, .550)])
        s.bonnet = Curve([(-2.3, .56), (-2.05, .605), (-1.85, .640), (-1.6, .668), (-1.3, .690), (-1.0, .702), (-.6, .706)])
        s.cowl = Curve([(0, -.972), (.3, -.958), (.52, -.902), (.64, -.832), (.74, -.735), (.90, -.60)])
        s.hem_plan = Curve([(-1.0, .672), (-.80, .668), (-.6, .652), (-.4, .624), (-.2, .596), (.1, .582), (.5, .582), (.9, .588), (1.15, .606), (1.45, .634), (1.8, .640), (2.2, .630)])
        s.header = Curve([(0, -.272), (.2, -.265), (.4, -.240), (.55, -.200), (.65, -.160), (.8, -.10)])
        s.header_r = Curve([(0, .828), (.2, .822), (.4, .800), (.55, .768), (.65, .736), (.8, .68)])
        s.foot_r = Curve([(0, 1.398), (.2, 1.392), (.4, 1.370), (.55, 1.336), (.68, 1.292), (.8, 1.23)])
        # Lamps and grille fill the band between the bonnet and the bumper.
        s.r_lamp = Region([(.346, .80), (.364, .48), (.965, .48), (1.000, .56), (1.040, .66), (1.075, .80)])
        s.r_grille = Region(mirrored([(0, .80), (.331, .80), (.349, .48), (0, .48)]))
        s.r_vent = Region(soft(rounded([(.330, -1.620), (.500, -1.572), (.530, -1.330), (.392, -1.366)], .022, 6), .008))
        s.r_mouth = Region(mirrored(rounded([(0, .408), (.392, .408), (.436, .330), (.402, .206), (0, .206)], [0, .040, .050, .045, 0], 9)))
        s.r_pocket = Region(soft(rounded([(.522, .408), (.800, .412), (.838, .330), (.800, .222), (.560, .214), (.500, .300)], .040, 9), .010))
        s.r_duct = Region(soft(rounded([(.330, .514), (.735, .519), (.762, .498), (.730, .468), (.345, .461), (.322, .486)], .014, 7), .005))
        tail = [(.418, .712), (.60, .706), (.80, .708), (.925, .720), (.992, .752), (1.004, .800), (.972, .846), (.86, .864), (.62, .866), (.418, .864)]
        s.r_tail = Region(soft(rounded(tail, .016, 6), .009))
        s.r_band = Region(mirrored(rounded([(0, .722), (.388, .720), (.388, .857), (0, .858)], [0, .012, .012, 0], 6)))
        s.r_gate = Region(mirrored(rounded([(0, .30), (.392, .30), (.404, .60), (.403, .8765), (.70, .8765), (.70, 1.30), (0, 1.30)], [0, 0, .06, .030, .022, 0, 0], 8)))
        s.r_slot = Region(soft(rounded([(.700, .478), (.935, .486), (.952, .455), (.925, .362), (.745, .352), (.700, .390)], .026, 8), .008))
        belt = [(z, float(s.belt(z)) - .010) for z in np.linspace(-.58, 1.04, 11)]
        a = np.radians
        s.front_door = spline([(-.585, .826), (-.622, .700), (-.642, .540), (-.638, .380), (-.622, .238)], 8)
        s.middle_door = spline([(.392, .855), (.378, .700), (.358, .480), (.348, .238)], 8)
        ring = [(s.rear + .456 * np.cos(a(t)), s.r + .456 * np.sin(a(t))) for t in (120, 132, 144, 156, 167)]
        s.rear_door = spline([(1.062, .877), (1.046, .790)] + ring + [(.770, .315), (.766, .238)], 8)
        pts = lambda c: [tuple(p) for p in c]
        s.r_door1 = Region(pts(s.front_door) + pts(s.middle_door)[::-1] + [q for q in belt if -.57 < q[0] < .38][::-1])
        s.r_door2 = Region(pts(s.middle_door) + pts(s.rear_door)[::-1] + [q for q in belt if .41 < q[0] < 1.04][::-1])
        for (z0, z1), y, k in zip(s.grips, s.grip_y, (1, 2)):
            setattr(s, 'r_grip%d' % k, Region(soft(rounded([(z0, y - .021), (z1, y - .017), (z1, y + .025), (z0, y + .021)], .018, 8), .006)))
            setattr(s, 'r_flap%d' % k, Region(soft(rounded([(z0 + .004, y - .008), (z1 - .004, y - .004), (z1 - .004, y + .0215), (z0 + .004, y + .0175)], .014, 8), .005)))
        # The side windows keep one breadth of metal to the screen and to the roof.
        v = np.linspace(.18, .93, 5)
        front = s.corner(v, False)
        yc = np.array([float(s.belt(z)) + .004 + t * float(s.eaves(z) - s.belt(z) - .004) for z, t in zip(front, v)])
        low = [(z, float(s.belt(z)) + .0125) for z in np.linspace(-.500, 1.066, 10)]
        head = [(z, float(s.eaves(z)) + .012) for z in (.70, .52, .32, .12, -.03)]
        side = [(1.052, .945), (.975, 1.045), (.880, 1.135)]
        post = [(z + .056, y) for z, y in zip(front, yc)][::-1]
        s.r_light = Region(soft(rounded([(-.602, float(s.belt(-.602)) + .0125)] + low + side + head + post, [.010] + [.02] * 10 + [.05] * 13, 6), .009))
        s._edge = np.array(sorted([(1.052, .945), (.975, 1.045), (.880, 1.135)] + head + post))

    def eaves(s, z):
        return s._roof(z) - s._crown(.60) - .038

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
        nose = lambda P: np.stack([s.turn(P, -1., s.z0f), P[:, 1]], 1)
        rear = lambda P: np.stack([s.turn(P, 1., s.z0r), P[:, 1]], 1)
        ahead, behind = (lambda P: P[:, 2] < -1.4), (lambda P: P[:, 2] > 1.4)
        every = lambda P: np.ones(len(P), bool)
        hood = lambda P: (P[:, 2] < -.8) & (P[:, 1] > .70)
        f = s._f = type('F', (), {})()
        f.lip = lambda P, Q: P[:, 1] - s.lip(s.turn(P, -1., s.z0f))
        f.shelf = lambda P, Q: P[:, 1] - s.shelf(s.turn(P, -1., s.z0f))
        f.nose_seam = f.shelf
        lamp, grille = s._far(s.r_lamp, ahead, nose), s._far(s.r_grille, ahead, xy)
        # Round corners where the band meets the ends of the lamp.
        f.lamp = lambda P, Q: both(both(lamp(P, Q), f.lip(P, Q), .012), -f.shelf(P, Q), .014)
        f.grille = lambda P, Q: both(both(grille(P, Q), f.lip(P, Q), .008), -f.shelf(P, Q), .010)
        f.mouth = s._far(s.r_mouth, ahead, xy)
        f.pocket = s._far(s.r_pocket, ahead, nose)
        f.duct = s._far(s.r_duct, ahead, nose)
        f.tail = s._far(s.r_tail, behind, rear)
        f.band = s._far(s.r_band, behind, xy)
        f.slot = s._far(s.r_slot, behind, rear)
        f.door1 = s._far(s.r_door1, every, zy)
        f.door2 = s._far(s.r_door2, every, zy)
        f.grip1, f.grip2 = s._far(s.r_grip1, every, zy), s._far(s.r_grip2, every, zy)
        f.flap1, f.flap2 = s._far(s.r_flap1, every, zy), s._far(s.r_flap2, every, zy)
        f.light = s._far(s.r_light, every, zy)
        f.arch = lambda P, Q: np.minimum(s.wheel(P[:, 2], P[:, 1], s.front), s.wheel(P[:, 2], P[:, 1], s.rear)) - s.arch
        f.sash = inside(lambda P, Q: P[:, 1] - s.belt(P[:, 2]) - .011, lambda P, Q: s.belt(P[:, 2]) - .008 - P[:, 1], lambda P, Q: -.604 - P[:, 2], lambda P, Q: P[:, 2] - 1.062)
        f.hem = lambda P, Q: np.abs(P[:, 0]) - s.hem_plan(P[:, 2])
        f.vent = s._far(s.r_vent, hood, lambda P: np.stack([np.abs(P[:, 0]), P[:, 2]], 1))
        f.lid = inside(lambda P, Q: np.abs(P[:, 0]) - s.bonnet(P[:, 2]), lambda P, Q: -f.lip(P, Q), lambda P, Q: P[:, 2] - s.cowl(np.abs(P[:, 0])))
        # The lid of the boot: along the wings, over the edge, in above the lamps and down beside them.
        f.gate = lambda P, Q: np.where(P[:, 2] > 1.9, s.r_gate(P[:, :2]), -.5)
        f.tail_seam = lambda P, Q: P[:, 1] - .556
        f.boot = inside(f.hem, lambda P, Q: s.foot_r(np.abs(P[:, 0])) + .050 - P[:, 2], f.gate, lambda P, Q: -f.tail_seam(P, Q))
        return f

    def skirt(s, P):
        """The line above which the car is painted."""
        z = P[:, 2]
        return .232 - .040 * step(-z, 1.66, 1.98) + .044 * step(z, 1.62, 1.98)

    # ---- for the game -------------------------------------------------------
    def low_light(s, z):
        return s.belt(z) + .0305

    def high_light(s, z):
        return np.interp(z, s._edge[:, 0], s._edge[:, 1]) - .018

    def hem_at(s, P):
        return s.fields().hem(P, None) * -1

    def measure(s):
        at = lambda patch, q, y, lift: [round(float(v), 4) for v in s.on(patch, [[q, y]], lift)[0][0]]
        E, R = s.end(s.shell, -1., s.z0f), s.end(s.shell, 1., s.z0r)
        return {'length': s.length, 'width': s.width, 'height': 1.311, 'front': s.front, 'rear': s.rear, 'r': s.r,
                'belt': .862, 'gutter': .640, 'cowl': -.735, 'deck': 1.36, 'roofF': -.170, 'roofR': .80, 'pillar': .385, 'saloon': True, 'enamel': True, 'halogen': True,
                'posts': [[.072, .385, 0.], [.034, .925, -.10]],
                'headlamp': at(E, .560, .614, .05), 'taillamp': at(R, .600, .786, .05), 'pipes': [[s.pipe_x, s.pipe_y, 2.170]],
                'pair': [[s.pipe_x - .052, s.pipe_y, 2.170], [s.pipe_x + .052, s.pipe_y, 2.170]], 'pipe': .042,
                'wings': s.places(),
                'plates': [[0, .489, round(float(s.on(E, [[0, .489]])[0][0, 2]) - .006, 4)], [0, .641, round(float(s.on(R, [[0, .641]])[0][0, 2]) + .012, 4)]]}

    pipe_x, pipe_y = .548, .236

    def house(self):
        """The cabin as tables: shares along and up, then x, y, z (src/coachwork-body.ts)."""
        nu, nv, nx = 41, 21, 17
        v = np.linspace(0, 1, nv)
        zA, zD = self.corner(v, False), self.corner(v, True)
        U, V = np.meshgrid(np.linspace(0, 1, nu), v, indexing='ij')
        z = zA + (zD - zA) * U
        y = self.belt(z) + .004 + V * (self.eaves(z) - self.belt(z) - .004)
        side = self.ray(np.stack([0 * z, y, z], -1), (1, 0, 0), 1.3, self.cabin).reshape(nu, nv, 3)
        out = {'side': side}
        X = np.linspace(0, 1, nx)
        for name, edge, way, start in (('front', side[0], -1., .30), ('back', side[-1], 1., .30)):
            w, yc = edge[:, 0], edge[:, 1]
            x = X[:, None] * w
            rise = (self._roof(edge[-1, 2]) - self._crown(0) - .045 - yc[-1]) * v ** 2
            y = yc + (1 - X[:, None] ** 2) * rise
            out[name] = self.ray(np.stack([x, y, np.full_like(x, start)], -1), (0, 0, way), 1.9, self.cabin).reshape(nx, nv, 3)
        u = np.linspace(0, 1, nu)
        w, zc = side[:, -1, 0], side[:, -1, 2]
        x = X[:, None] * w
        z = zc + (2 * u - 1) * (1 - X[:, None] ** 2) * .05
        out['roof'] = self.ray(np.stack([x, np.full_like(x, .95), z], -1), (0, 1, 0), .9).reshape(nx, nu, 3)
        zs = np.linspace(-1.3, 2.3, 61)
        out['sill'] = np.stack([zs, self.belt(zs) + .004], 1)

        def share(z, y):
            v1 = (y - self.belt(z) - .004) / (self.eaves(z) - self.belt(z) - .004)
            a, d = np.interp(v1, v, zA), np.interp(v1, v, zD)
            return np.stack([(z - a) / (d - a), v1], -1)
        rows, line = [], np.linspace(-.8, 1.4, 1600)
        for t in np.linspace(0, 1, 13):
            h = lambda z: self.low_light(z) * (1 - t) + self.high_light(z) * t
            within = line[self.r_light(np.stack([line, h(line)], 1)) < -.0165]
            z = within.min() + (within.max() - within.min()) * np.linspace(0, 1, 25)
            rows.append(share(z, h(z)))
        out['window'] = np.array(rows).transpose(1, 0, 2)
        for name in ('front', 'back'):
            face, grid_ = out[name], []
            for a in np.linspace(0, 1, 9):
                col = []
                for t in np.linspace(0, 1, 9):
                    vv = (.055 + .87 * t) if name == 'front' else (.075 + .83 * t)
                    P = np.array([[np.interp(vv, v, face[-1, :, k]) for k in range(3)]])
                    half = float(np.abs(P[0, 0]) + self.hem_at(P)) - .030
                    col.append([a * half / np.interp(vv, v, face[-1, :, 0]), vv])
                grid_.append(col)
            out['pane ' + name] = np.array(grid_)
        return out

    def corner(self, v, tail):
        z = np.full_like(v, 1.2 if tail else -.5)
        for _ in range(60):
            y = self.belt(z) + .004 + v * (self.eaves(z) - self.belt(z) - .004)
            x = self.glass(z, y)
            z = .5 * z + .5 * (self.hatch(x, y) if tail else self.screen(x, y))
        return z

    def sail(s, P):
        """Foot of the screen pillar."""
        return s.belt(P[:, 2]) + .004

    # ---- painted sheets ---------------------------------------------------
    def fan(s, z, a0, a1, k=1.):
        """The side of the car as a net: z may be a number pair or a list."""
        g = .034 * k / s.fine
        z = np.arange(z[0], z[1] + g, g) if len(z) == 2 else z
        return s.flank(s.shell).lattice(z, np.arange(a0, a1 + g, g / .52)).drop_bad()

    def fore(s, q, y, g=.032):
        g = g / s.fine
        return s.end(s.shell, -1., s.z0f).lattice(np.arange(q[0], q[1] + g, g), y if len(y) > 2 else np.arange(y[0], y[1] + g, g)).drop_bad()

    # Rows of the two bumpers lie along their folds, or light would break into teeth there.
    rows_f = np.r_[.170, np.linspace(.200, .232, 5), np.linspace(.232, .408, 7)[1:-1], np.linspace(.408, .440, 5), .470, .500, np.linspace(.528, .562, 6), .590]
    rows_r = np.r_[.220, .250, .284, np.linspace(.318, .342, 5), .372, .402, .432, np.linspace(.462, .488, 5), .507, np.linspace(.526, .557, 6), .590]

    def aft(s, q, y, g=.032):
        g = g / s.fine
        return s.end(s.shell, 1., s.z0r).lattice(np.arange(q[0], q[1] + g, g), y if len(y) > 2 else np.arange(y[0], y[1] + g, g)).drop_bad()

    def ruled(s, net, part):
        """Lines of the net where the form needs them: along the shoulder, and a little way out from
        each arch, so the shade of the wheel house ends there and does not run up the panel in rays.
        What lies well outside the part goes first: it only costs time."""
        net = net.near(part, -9., .09)
        net.split(lambda P, Q: P[:, 1] - s._line(P[:, 2]))
        arch = s.fields().arch
        net.split(lambda P, Q: np.where(P[:, 1] < .75, arch(P, Q), .5), .020)
        return net

    def do_bonnet(s):
        g, f, top = .034 / s.fine, s.fields(), s.lid(s.shell)
        net = top.lattice(np.arange(0, .76, g), graded((-2.142, .007), (-2.09, .012), (-1.95, g), (-.66, g))).drop_bad()
        out = [('bonnet', 'top', panel(net, inside(f.lid, beside(f.vent)), radius=.0035, fine=1.7))]
        # Two louvred outlets for the hot air, the front edge of each a little raised.
        v = .022 if s.level == 2 else .014  # far off a coarser net will do
        out.append(('vent', 'black', well(top.lattice(np.arange(.30, .56, v), np.arange(-1.65, -1.30, v)).drop_bad(), f.vent, gap=.001, depth=.035)))
        A, B, C, D = (np.array(p) for p in ((.330, -1.620), (.500, -1.572), (.530, -1.330), (.392, -1.366)))
        for k in range(6) if s.level < 2 else ():
            t = .10 + .152 * k
            a, b = A + (D - A) * t, B + (C - B) * t
            q = a + (b - a) * np.linspace(.035, .965, 11)[:, None]
            P, N = s.on(top, q, -.0095)
            T = tangent(P)
            R = np.cross(T, N)
            R *= np.sign(R[:, 2:3])
            lean = np.radians(22)
            out.append(('vent blade', 'gloss', rail(P, R * np.cos(lean) + N * np.sin(lean), N * np.cos(lean) - R * np.sin(lean), rounded_box(.034, .0048, .002, 2))))
        # Pins that hold the lid.
        P, N = s.on(top, [[.452, -1.905]], 0.)
        out += [] if s.level else [('bonnet pin', 'chrome', facing(lathe([(.0, .021), (.0022, .0205), (.0030, .019), (.0030, .0075)], P[0], N[0], 28), N[0])),
                ('bonnet pin', 'chrome', facing(lathe([(.002, .0060), (.016, .0055), (.019, .0040), (.020, .001)], P[0], N[0], 20), N[0])),
                ('bonnet pin', 'accent', rail(P[0] + N[0] * .010 + np.array([[-.030, 0, .004], [-.012, 0, 0], [.012, 0, 0], [.018, 0, .002]]), (0, 0, 1), N[0], rounded_box(.0045, .0035, .0012, 2)))]
        return out

    def do_wing(s):
        f, g = s.fields(), .034 / s.fine
        wing = inside(beside(f.arch, f.lamp, f.door1), lambda P, Q: s.bonnet(P[:, 2]) - np.abs(P[:, 0]), meet(lambda P, Q: -f.shelf(P, Q), lambda P, Q: s.front - P[:, 2]),
                      lambda P, Q: s.skirt(P) - P[:, 1], meet(lambda P, Q: P[:, 2] + .80, lambda P, Q: P[:, 1] - s.sail(P)), lambda P, Q: P[:, 2] + .57)
        # The little lamp on its flank, ahead of the door.
        z0, y0 = -.800, .652
        r_side = Region(soft(rounded([(z0 - .032, y0 - .011), (z0 + .034, y0 - .009), (z0 + .032, y0 + .012), (z0 - .030, y0 + .010)], .008, 6), .003))
        mark = s._far(r_side, lambda P: (P[:, 2] > -.9) & (P[:, 2] < -.7), lambda P: P[:, (2, 1)])
        net = lambda: s.wall(s.shell, .3).lattice(np.arange(z0 - .042, z0 + .046, .010), np.arange(y0 - .020, y0 + .022, .010)).drop_bad()
        extra = [] if s.level > 1 else [('repeater', 'amber', panel(net(), mark, gap=.0014, radius=.004, depth=.004, offset=.0022, fine=4.)),
                                        ('repeater base', 'gloss', panel(net(), lambda P, Q: mark(P, Q) - .0030, gap=0., radius=.002, depth=.004, offset=.0008, fine=4.))]
        return extra + [('wing', 'side', panel(s.ruled(s.fan(graded((-2.02, .010), (-1.80, .018), (-1.6, g), (-.55, g)), -.66, 1.05), wing), wing, depth=.020, fine=2.1))]

    def do_door1(s):
        f = s.fields()
        door = inside(f.door1, beside(f.grip1))
        return s.grip(1) + [('door 1', 'side', panel(s.ruled(s.fan((-.68, .43), -.66, .86, 1.3), door), door, fine=2.2))]

    def do_door2(s):
        f = s.fields()
        door = inside(f.door2, beside(f.grip2))
        return s.grip(2) + [('door 2', 'side', panel(s.ruled(s.fan((.31, 1.09), -.66, .90, 1.2), door), door, fine=2.2))]

    def grip(s, k):
        """A pull-up handle of its day: a dished well with a flap over its upper half."""
        f, (z0, z1), y = s.fields(), s.grips[k - 1], s.grip_y[k - 1]
        cup, flap = (f.grip1, f.flap1) if k == 1 else (f.grip2, f.flap2)
        net = lambda g: s.wall(s.shell, .3).lattice(np.arange(z0 - .012, z1 + .014, g), np.arange(y - .032, y + .036, g)).drop_bad()
        return [('grip', 'black', well(net(.012), cup, gap=.0012, depth=.020)), ('handle', 'paint', panel(net(.012), flap, gap=.0005, radius=.0045, depth=.012, offset=.0035))] + s.key(z1 + .026, y + .002)

    def key(s, z, y):
        if s.level:
            return []
        P, N = s.on(s.wall(s.shell, .3), [[z, y]], 0.)
        return [('lock', 'chrome', facing(lathe([(-.002, .0095), (.0012, .0090), (.0018, .0076), (.0010, .0062), (.0012, .001)], P[0], N[0], 22), N[0])),
                ('lock', 'black', rail(P[0] + N[0] * .0014 + np.array([[0, -.0038, 0], [0, .0038, 0]]), (0, 0, 1), N[0], rounded_box(.0014, .0012, .0003, 1)))]

    def do_side(s):
        # Screen pillar, roof rail and quarter in one pressing.
        f, g = s.fields(), .034 / s.fine
        body = inside(beside(f.arch, f.tail, f.door1, f.door2, f.light, f.sash, f.lid, f.boot), meet(lambda P, Q: -f.hem(P, Q), lambda P, Q: s.foot_r(np.abs(P[:, 0])) + .050 - P[:, 2]),
                      meet(lambda P, Q: s.sail(P) - P[:, 1], lambda P, Q: .60 - P[:, 2]),
                      meet(lambda P, Q: P[:, 2] - 1.30, lambda P, Q: -f.tail_seam(P, Q)), lambda P, Q: s.skirt(P) - P[:, 1], lambda P, Q: -.80 - P[:, 2])
        return [('side', 'side', panel(s.ruled(s.fan(graded((-.83, g * .7), (.0, g), (1.78, g), (2.50, g)), -.66, 1.48), body), body, depth=.020, fine=2.6))]

    def do_roof(s):
        f, g = s.fields(), .030 / s.fine
        roof = inside(f.hem, lambda P, Q: s.header(np.abs(P[:, 0])) + .006 - P[:, 2], lambda P, Q: P[:, 2] - s.header_r(np.abs(P[:, 0])) + .006)
        out = [('roof', 'top', panel(s.lid(s.shell).lattice(np.arange(0, .66, g * 1.5), np.arange(-.31, .86, g * 1.8)).drop_bad(), roof))]
        # A rubber bead lies in the ditch beside the roof.
        z = np.linspace(-.155, .705, 40)
        C, N = s.on(s.lid(s.shell), np.stack([s.hem_plan(z), z], 1), -.0012)
        T = tangent(C)
        out.append(('ditch', 'trim', rail(C, np.cross(T, N), N, rounded_box(.0085, .006, .0022, 2))))
        return out

    def do_nose(s):
        f = s.fields()
        front = inside(beside(f.arch, f.mouth, f.pocket, f.duct), f.shelf, lambda P, Q: s.skirt(P) - P[:, 1])
        bridge = inside(beside(f.lamp, f.grille), f.lip, lambda P, Q: -f.shelf(P, Q), lambda P, Q: s.turn(P, -1., s.z0f) - .60)
        return [('bumper f', 'paint', panel(s.ruled(s.fore((0, 1.36), s.rows_f), front), front, depth=.020, fine=2.2)),
                ('bridge', 'paint', panel(s.fore((.28, .44), (.54, .69), .010), bridge, gap=.0012, radius=.002))]

    def do_boot(s):
        f, g = s.fields(), .032 / s.fine
        net = s.over(s.shell).lattice(np.arange(0, .72, g), graded((1.32, g), (1.84, g), (1.95, .014), (2.10, .014), (2.16, g), (2.36, g))).drop_bad()
        out = [('boot', 'top', panel(net, inside(f.boot, beside(f.band)), radius=.0030, fine=1.8))]
        # Seal between the lid and the rear screen.
        strip = inside(lambda P, Q: P[:, 2] - s.foot_r(np.abs(P[:, 0])) - .0505, lambda P, Q: s.foot_r(np.abs(P[:, 0])) - .004 - P[:, 2], lambda P, Q: np.abs(P[:, 0]) - .646)
        out.append(('boot seal', 'trim', panel(s.lid(s.shell).lattice(np.arange(0, .70, g), np.arange(1.22, 1.50, g * .5)).drop_bad(), strip, gap=0., radius=.002, offset=-.0045, depth=.02)))
        return out

    def do_bumper_r(s):
        f = s.fields()
        back = inside(beside(f.arch, f.slot), f.tail_seam, lambda P, Q: s.skirt(P) - P[:, 1])
        return [('bumper r', 'paint', panel(s.ruled(s.aft((0, 1.36), s.rows_r), back), back, depth=.020, fine=2.2))]

    def do_arches(s):
        """The rolled lip of each arch."""
        out, wall = [], s.flank(s.shell)
        for axle in (s.front, s.rear):
            t = np.radians(np.linspace(-14, 194, 52))
            z, y = axle - np.cos(t) * (s.arch + .0035), s.r + np.sin(t) * (s.arch + .0035)
            low = y < s.r
            z = np.where(low, axle - np.sign(np.cos(t)) * (s.arch + .0035), z)
            ok = y > s.skirt(np.stack([0 * z, y, z], 1)) - .002
            z, y = z[ok], y[ok]
            C, N = s.on(s.wall(s.shell, .3), np.stack([z, y], 1), -.0045)
            T = tangent(C)
            out.append(('arch lip', 'paint', rail(C, np.cross(T, N), N, rounded_box(.0110, .0130, .0048, 3))))
        return out

    # ---- black below --------------------------------------------------------
    def do_clad(s):
        """The sills: a step that stands out and runs from wheel to wheel."""
        f = s.fields()
        sill = inside(lambda P, Q: P[:, 1] - s.skirt(P) - .010, lambda P, Q: .138 - P[:, 1], lambda P, Q: s.front + .25 - P[:, 2], lambda P, Q: P[:, 2] - s.rear + .25, lambda P, Q: -f.arch(P, Q) - .002)
        out = [('clad', 'trim', panel(s.fan((-1.02, .98), -.90, -.30, 1.0), sill, gap=.0010, radius=.008, depth=.045, offset=.017, fine=4.))]
        z = np.linspace(-.885, .845, 46)
        C, N = s.on(s.wall(s.shell, .3), np.stack([z, np.full_like(z, .154)], 1), .0185)
        out.append(('sill line', 'accent', rail(C, (0, 1, 0), N, rounded_box(.0065, .004, .0015, 2))))
        return out

    def do_liners(s):
        out = []
        for axle in (s.front, s.rear):
            def bowl(u, v):
                a = np.radians(-25 + 230 * u)
                z, y = axle - np.cos(a) * (s.arch + .006), s.r + np.sin(a) * (s.arch + .006)
                x = np.minimum(s.side(z, np.maximum(y, .14)) - .022, .885) * (1 - v) + .46 * v
                return np.stack([x, y, z], 1)
            m = grid(bowl, 40, 3)
            c = np.array([0, s.r, axle])
            m = m if ((c - m.P)[:, 1:] * m.N[:, 1:]).sum() > 0 else m.flipped()
            disc = grid(lambda u, v: np.stack([0 * u + .46, np.maximum(s.r + (s.arch + .006) * v * np.sin(2 * np.pi * u), .143), axle + (s.arch + .006) * v * np.cos(2 * np.pi * u)], 1), 36, 3)
            out += [('liner', 'black', m), ('liner', 'black', facing(disc, (1, 0, 0)))]
        return out

    # ---- glass -------------------------------------------------------------
    def do_light(s):
        f = s.fields()
        x3 = lambda P: .925 - .10 * (P[:, 1] - .88)
        def panes(k):
            edge = lambda P, Q: f.light(P, Q) + .017 - k
            return [inside(edge, lambda P, Q: P[:, 2] - .349 - k, lambda P, Q: -.500 - k - P[:, 2]), inside(edge, lambda P, Q: .421 - k - P[:, 2], lambda P, Q: P[:, 2] - x3(P) + .014 - k), inside(edge, lambda P, Q: x3(P) + .014 - k - P[:, 2])]
        net = lambda a, b: s.fan((a, b), .55, 1.44, 1.4)
        frame = s.fan((-.63, 1.10), .55, 1.44, 1.4).near(lambda P, Q: np.where((np.abs(P[:, 2] - .385) < .065) | (np.abs(P[:, 2] - x3(P)) < .042) | (P[:, 2] < -.47), -.01, f.light(P, Q)), -.035, .015)
        bars = meet(lambda P, Q: -f.light(P, Q) - .017, lambda P, Q: np.abs(P[:, 2] - .385) - .036, lambda P, Q: np.abs(P[:, 2] - x3(P)) - .014, lambda P, Q: P[:, 2] + .500)
        out = [('sash', 'gloss', panel(frame, inside(f.light, bars), gap=.0012, radius=.003, depth=.02, offset=-.001, fine=3.6))]
        for p, (a, b) in zip(panes(.008), ((-.60, .37), (.35, .95), (.86, 1.09))):
            out.append(('pane', 'glass', panel(net(a, b), p, gap=0., radius=1e-5, offset=-.0045, wall=False, fine=4.)))
        # The rubber along the foot of the windows bridges the fold between door and glass.
        z0, long = -.603, 1.664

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

    screen_low, screen_high = (-.995, .812), (-.105, 1.337)

    def do_screen(s):
        f, g = s.fields(), .024 / s.fine
        foot = lambda P, Q: s.screen(np.abs(P[:, 0]), .868) - P[:, 2]
        top = lambda P, Q: P[:, 2] - s.header(np.abs(P[:, 0]))
        net = lambda k=1.: s.pane(s.shell, s.screen_low, s.screen_high).lattice(np.arange(0, .74, g * 1.6 * k), np.arange(-.02, 1.05, g * 1.8 / 1.03 * k)).drop_bad()
        band = lambda k: inside(lambda P, Q: f.hem(P, Q) + .026 - k, lambda P, Q: top(P, Q) + .026 - k, lambda P, Q: foot(P, Q) + .046 - k)
        under = inside(lambda P, Q: f.hem(P, Q) - .010, lambda P, Q: top(P, Q) - .010, foot)
        out = [('frit', 'gloss', panel(net().near(band(0), -.030, .085), inside(under, beside(band(0))), gap=0., radius=1e-5, offset=-.0035, wall=False, fine=2.)),
               ('screen', 'glass', panel(net(), band(.008), gap=0., radius=1e-5, offset=-.0045, wall=False, fine=2.))]
        cowl = inside(lambda P, Q: s.cowl(np.abs(P[:, 0])) + .001 - P[:, 2], lambda P, Q: -foot(P, Q) - .012, lambda P, Q: np.abs(P[:, 0]) - .694)
        out.append(('cowl', 'trim', panel(s.lid(s.shell).lattice(np.arange(0, .76, g), np.arange(-1.02, -.62, g * .6)).drop_bad(), cowl, gap=0., offset=-.010, depth=.03)))
        return out

    def do_wipers(s):
        out = []
        up = s.pane(s.shell, s.screen_low, s.screen_high)
        for a, b, y0, y1, px in ((-.56, .02, .085, .130, -.36), (-.03, .50, .112, .100, .15)):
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
        foot = lambda P, Q: P[:, 2] - s.foot_r(np.abs(P[:, 0]))
        top = lambda P, Q: s.header_r(np.abs(P[:, 0])) - P[:, 2]
        pane = inside(lambda P, Q: f.hem(P, Q) + .004, foot, top)
        net = lambda k=1.: s.pane(s.shell, (1.59, .775), (.62, 1.40)).lattice(np.arange(0, .70, g * 1.4 * k), np.arange(.05, 1.06, g * 1.4 / 1.15 * k)).drop_bad()
        band = lambda k: inside(lambda P, Q: f.hem(P, Q) + .038 - k, lambda P, Q: foot(P, Q) + .036 - k, lambda P, Q: top(P, Q) + .032 - k)
        out = [('frit r', 'gloss', panel(net().near(band(0), -.030, .080), inside(pane, beside(band(0))), gap=.0025, radius=.003, depth=.015, offset=-.001, fine=1.6)),
               ('back glass', 'glass', panel(net(), band(.008), gap=0., radius=1e-5, offset=-.0040, wall=False, fine=2.))]
        # Heating wires, and a brake light on the shelf behind the glass.
        up = s.pane(s.shell, (1.59, .775), (.62, 1.40))
        for t in np.linspace(.34, .78, 9) if not s.level else ():
            x = np.linspace(0, s.hem_plan(1.59 - .97 * t) - .060, 9)
            C, N = s.on(up, np.stack([x, np.full_like(x, t)], 1), -.0036)
            out.append(('heat wire', 'dark', rail(C, np.cross(tangent(C), N), N, rounded_box(.0022, .0012, .0004, 1))))
        return out

    # ---- face ---------------------------------------------------------------
    def spot(s, patch, q, y, lift, lean=.65, way=(0, 0, -1)):
        """A place inside a lamp and the way it looks."""
        P, N = s.on(patch, [[q, y]], lift)
        return P[0], unit(N[0] * (1 - lean) + np.asarray(way, float) * lean)

    def seat(s, patch, q, y, deep, sign):
        """A place straight behind a cover, square to the way the bumper runs there, and the way it looks."""
        P, _ = s.on(patch, [[q, y]])
        a = max(q - .35, 0) / .62
        D = np.array([np.sin(a), 0, sign * np.cos(a)])
        return P[0] - D * deep, unit(D * .72 + np.array([0, .02, sign]) * .28)

    def case(s, cut, f, gap, deep, sign):
        """The housing of a lamp: like a well, but its floor lies straight behind the cover and so never folds."""
        trim(cut, f, -gap)
        d = cut.patch.d
        N = normals(d, cut.P)
        a = np.maximum(cut.Q[:, 0] - .35, 0) / .62
        D = np.stack([np.sin(a), 0 * a, sign * np.cos(a)], 1)
        out = [Mesh(cut.P - D * deep, D, cut.F, np.full(len(cut.P), .5))]
        E = boundary(cut.F)
        v = cut.value(f, P=cut.P)
        E = E[np.abs(v[E] + gap).max(1) < 3e-4]
        ids, inv = np.unique(E.ravel(), return_inverse=True)
        inv, m = inv.reshape(-1, 2), len(ids)
        G, _ = slide(d, cut.P[ids], N[ids], f, cut.Q[ids])
        W = np.vstack([cut.P[ids] - N[ids] * .002, cut.P[ids] - D[ids] * deep])
        a, b = inv[:, 0], inv[:, 1]
        out.append(Mesh(W, np.vstack([-G, -G]), np.vstack([np.stack([a, b, a + m], 1), np.stack([b, b + m, a + m], 1)]), np.r_[np.full(m, .9), np.full(m, .35)]))
        return join(out)

    def do_lamps(s):
        f, E = s.fields(), s.end(s.shell, -1., s.z0f)
        net = lambda: s.fore((.32, 1.12), (.53, .74), .013)
        out = [('lamp', 'gloss', s.case(net(), f.lamp, .0022, .098, -1.)), ('lens', 'lens', panel(net(), f.lamp, gap=.0035, radius=.003, depth=.008, offset=-.0012))]
        # Two halogen bowls: a mirror, a bulb with its shield, and the glow in the middle of the mirror.
        n0 = (44, 26, 14)[s.level]
        for q, y, r, lift in ((.466, .6110, .0370, .036), (.668, .6165, .0440, .040)):
            c, n = s.seat(E, q, y, lift, -1.)
            out += [('cup', 'chrome', facing(lathe([(-.030, r * .24), (-.026, r * .48), (-.014, r * .80), (.003, r), (.007, r + .0008)], c, n, n0), n)),
                    ('bezel', 'gloss', facing(lathe([(.006, r + .0008), (.0100, r + .0030), (.0060, r + .0060), (-.004, r + .0070)], c, n, n0), n)),
                    ('eye', 'light', facing(lathe([(-.0285, r * .14), (-.0268, r * .36)], c, n, n0), n)),
                    ('eye', 'light', facing(lathe([(-.0200, r * .60), (-.0178, r * .665)], c, n, n0), n)),
                    ('bulb', 'light', facing(lathe([(-.028, .0050), (-.010, .0050), (-.0085, .0040)], c, n, 12), n)),
                    ('bulb cap', 'chrome', facing(lathe([(-.0010, .0004), (-.0020, .0052), (-.0100, .0062)], c, n, 14), n))]
        # The indicator fills the corner: an amber glass over bright ribs.
        corner = lambda P, Q: .838 + .22 * (P[:, 1] - .60) - s.turn(P, -1., s.z0f)
        out.append(('blink lens', 'orange', panel(net(), inside(f.lamp, corner), gap=.0050, radius=.002, depth=.006, offset=-.0085, fine=2.)))
        for k in range(0, 21, (1, 2, 5)[s.level]):
            q0 = .846 + .0098 * k
            y = np.linspace(.560, .705, 80)
            P, _ = s.on(E, np.stack([q0 + .22 * (y - .60), y], 1))
            ok = f.lamp(P, None) < -.006
            if ok.sum() < 8:
                continue
            y = np.linspace(y[ok][0], y[ok][-1], 7)
            for mat, lift in (('chrome', -.024), ('orange', -.0125))[k % 2:]:
                C, N = s.on(E, np.stack([q0 + .22 * (y - .60), y], 1), lift)
                out.append(('blink rib', mat, rail(C, np.cross(tangent(C), N), N, circle(.0047, 6), crease=50)))
        y = np.linspace(.560, .705, 80)
        P, _ = s.on(E, np.stack([.824 + .22 * (y - .60), y], 1))
        ok = f.lamp(P, None) < -.005
        y = np.linspace(y[ok][0], y[ok][-1], 9)
        C, N = s.on(E, np.stack([.824 + .22 * (y - .60), y], 1), -.013)
        out.append(('divide', 'chrome', rail(C, np.cross(tangent(C), N), N, rounded_box(.0085, .022, .002, 2))))
        return out

    def do_grille(s):
        f, E = s.fields(), s.end(s.shell, -1., s.z0f)
        out = [('grille', 'black', well(s.fore((0, .37), (.54, .69), .016), f.grille, gap=.001, depth=.045))]
        # A net of fine cells, one bright bar across it and a frame.
        if True:
            lines = []
            for j in range(10):
                y = .5725 + .0092 * j
                x = np.linspace(0, .345, 16)
                P, N = s.on(E, np.stack([x, np.full_like(x, y)], 1), -.016)
                if (f.grille(s.on(E, np.stack([x[:10], np.full(10, y)], 1))[0], None) < -.003).all():
                    keep = f.grille(s.on(E, np.stack([x, np.full_like(x, y)], 1))[0], None) < -.001
                    lines.append(rail(P[keep], N[keep], (0, 1, 0), rounded_box(.016, .0026, .0010, 1)))
            for x in np.arange(.012, .345, .0235) if s.level < 2 else ():
                y = np.linspace(.566, .656, 24)
                P, N = s.on(E, np.stack([np.full_like(y, x), y], 1), -.018)
                keep = f.grille(s.on(E, np.stack([np.full_like(y, x), y], 1))[0], None) < -.001
                if keep.sum() > 4:
                    ends = np.where(keep)[0][[0, -1]]
                    lines.append(rail(P[ends], (1, 0, 0), N[ends], rounded_box(.0026, .014, .0010, 1)))
            out.append(('mesh', 'gloss', join(lines)))
        x = np.linspace(.0, .346, 18)
        for y, mat, h in ((.6095, 'chrome', .0062),):
            C, N = s.on(E, np.stack([x, np.full_like(x, y)], 1), -.007)
            out.append(('grille bar', mat, rail(C, N, (0, 1, 0), rounded_box(.016, h, .0026, 3))))
        return out

    def strap(s, patch, q, y, long):
        """A loop of webbing to pull her out of the ditch with."""
        P, _ = s.on(patch, [[q, y]])
        sign = np.sign(P[0, 2])
        a = spline([(-.020, .004), (.006, .006), (.022, -.004), (.030, -.35 * long), (.026, -.80 * long), (.015, -long), (.004, -.92 * long), (.002, -.55 * long), (-.004, -.20 * long)], 5)
        C = P[0] + np.stack([.004 * np.sin(3. * a[:, 1] / long), a[:, 1], sign * a[:, 0]], 1)
        T = tangent(C)
        return rail(C, (1, 0, 0), np.cross(T, (1., 0, 0)), rounded_box(.031, .0034, .0012, 2))

    def do_front_low(s):
        f, E = s.fields(), s.end(s.shell, -1., s.z0f)
        out = [('mouth', 'black', well(s.fore((0, .50), (.19, .43), .018), f.mouth, gap=.001, depth=.105)),
               ('pocket', 'black', well(s.fore((.47, .87), (.19, .44), .014), f.pocket, gap=.001, depth=.060))]
        # Cold air for the brakes comes in between the plate and the lamp.
        out.append(('duct', 'black', well(s.fore((.30, .79), (.44, .54), .012), f.duct, gap=.001, depth=.045)))
        q = np.linspace(.338, .742, 22)
        C, N = s.on(E, np.stack([q, .4885 + .006 * (q - .33)], 1), -.010)
        out.append(('duct bar', 'gloss', rail(C, N, (0, 1, 0), rounded_box(.024, .0060, .002, 2))))
        # The cooler of the turbo stands behind the mouth: tubes, fins and its two end tanks.
        zc = float(s.on(E, [[0, .30]])[0][0, 2]) + .078
        for y in np.arange(.216, .402, .0205):
            x = np.linspace(0, .372, 4)
            out.append(('cooler', 'chrome', rail(np.stack([x, np.full_like(x, y), np.full_like(x, zc)], 1), (0, 0, 1), (0, 1, 0), rounded_box(.020, .0068, .0030, 2))))
        fins = [rail([[x, .214, zc + .006], [x, .398, zc + .006]], (1, 0, 0), (0, 0, 1), rounded_box(.0016, .014, .0006, 1)) for x in (np.arange(.0085, .372, .0125) if not s.level else ())]
        out += [('cooler fins', 'dark', join(fins)), ('cooler tank', 'dark', rail([[.390, .206, zc], [.390, .404, zc]], (1, 0, 0), (0, 0, 1), rounded_box(.034, .050, .012, 3)))]
        # One bar across the mouth, in step with the bumper.
        x = np.linspace(0, .412, 16)
        C, N = s.on(E, np.stack([x, np.full_like(x, .318)], 1), -.014)
        out.append(('bar', 'trim', rail(C, N, (0, 1, 0), rounded_box(.034, .0150, .005, 3))))
        # Big round lamps in the corners.
        P, N = s.on(E, [[.668, .312]], -.004)
        c, n = P[0], unit(N[0] * .30 + np.array([0, 0, -1.]) * .70)
        r = .074
        out += [('fog shell', 'gloss', lathe([(-.050, .72 * r), (-.030, .94 * r), (.002, 1.05 * r), (.010, 1.045 * r), (.012, 1.0 * r), (.006, .955 * r)], c, n, 48)),
                ('fog bowl', 'chrome', facing(lathe([(-.034, .10 * r), (-.030, .34 * r), (-.018, .66 * r), (.004, .955 * r)], c, n, 44), n)),
                ('fog eye', 'light', facing(lathe([(-.0325, .10 * r), (-.0290, .28 * r)], c, n, 32), n)),
                ('fog cap', 'chrome', facing(lathe([(-.010, .001), (-.012, .13 * r), (-.032, .15 * r)], c, n, 20), n)),
                ('fog ring', 'chrome', facing(lathe([(.0065, .965 * r), (.0085, .93 * r), (.0060, .895 * r)], c, n, 48), n)),
                ('fog cover', 'lens', facing(lathe([(.014, .001), (.013, .45 * r), (.008, .95 * r)], c, n, 40), n))]
        # Tape across the glass, so a stone does not take it out of the lamp.
        side = unit(np.cross(n, [0, 1., 0]))
        up = np.cross(side, n)
        k = np.linspace(-.90, .90, 11)
        for way in (-1, 1) if s.level < 2 else ():
            d = unit(side * way + up)
            C = c + d * (k * r)[:, None] + n * np.interp(np.abs(k), [0, .45, .95], [.0150, .0140, .0092])[:, None]
            out.append(('tape', 'accent', rail(C, np.cross(d, n), n, rounded_box(.0125, .0008, .0003, 1))))
        lip = inside(beside(f.arch), lambda P, Q: P[:, 1] - s.skirt(P), lambda P, Q: .142 - P[:, 1])
        out.append(('lip', 'trim', panel(s.fore((0, 1.36), (.11, .27)), lip, gap=.0012, radius=.005, depth=.02, offset=.004)))
        q = np.r_[np.linspace(0, .95, 40), np.linspace(.97, 1.10, 8)]
        C, N = s.on(E, np.stack([q, np.full_like(q, .155)], 1))
        A = unit(N * [1, 0, 1])
        C = C.copy(); C[:, 1] = .134
        reach = .044 * np.interp(q, [0, .85, 1.10], [1, 1.1, .30])
        out.append(('splitter', 'gloss', rail(C + A * (reach - .05)[:, None], A, (0, 1, 0), rounded_box(.10, .013, .005, 3))))
        out.append(('splitter line', 'accent', rail(C + A * (reach + .0005)[:, None], A, (0, 1, 0), rounded_box(.004, .0056, .0015, 2))))
        # A strap to pull her out of the ditch with.
        out.append(('tow strap whole', 'accent', s.strap(E, .285, .228, .072)))
        return out

    # ---- tail ---------------------------------------------------------------
    def do_tail(s):
        f, E = s.fields(), s.end(s.shell, 1., s.z0r)
        net = lambda: s.aft((.39, 1.03), (.68, .89), .012)
        out = [('tail', 'gloss', s.case(net(), f.tail, .0025, .085, 1.)), ]
        # Three glasses in one frame: red over the two round lamps, amber and clear in the corner.
        round_ = lambda P: s.turn(P, 1., s.z0r)
        for name, mat, part in (('tail lens', 'red', [lambda P, Q: round_(P) - .7985]), ('tail blinker', 'orange', [lambda P, Q: .7965 - round_(P), lambda P, Q: .7740 - P[:, 1]]),
                                ('tail reverse', 'lens', [lambda P, Q: .7965 - round_(P), lambda P, Q: P[:, 1] - .7760])):
            out.append((name, mat, panel(net(), inside(f.tail, *part), gap=.0020, radius=.003, depth=.008, offset=.0008)))
        # Two square stacks with a clear divide: a light pipe round each and a field of diodes inside it.
        for a, b in ((.440, .596), (.622, .778)):
            box = dense(rounded([(a, .727), (b, .727), (b, .846), (a, .846)], .020, 7), .010)
            C, N = s.on(E, box, -.010)
            T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0))
            out.append(('tail pipe', 'lamp-red', rail(C, np.cross(T, N), N, rounded_box(.0105, .006, .002, 2), closed=True)))
            frame = dense(rounded([(a + .013, .740), (b - .013, .740), (b - .013, .833), (a + .013, .833)], .012, 6), .010)
            C, N = s.on(E, frame, -.013)
            T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0))
            out.append(('tail frame', 'chrome', rail(C, np.cross(T, N), N, rounded_box(.0035, .012, .001, 1), closed=True)))
            # A bulb in a round bowl of its own, as lamps were then.
            c, n = s.spot(E, (a + b) / 2, .7865, -.034, .6, (0, 0, 1))
            r, k = .0425, (40, 22, 10)[s.level]
            out += [('tail bowl', 'chrome', facing(lathe([(-.016, .30 * r), (-.010, .62 * r), (.004, .88 * r), (.014, r), (.012, 1.05 * r)], c, n, k), n)),
                    ('stop', 'stop', facing(lathe([(.0010, .001), (-.0005, .30 * r), (-.0045, .52 * r), (-.0100, .64 * r)], c, n, k), n)),
                    ('stop', 'stop', facing(lathe([(.0062, .80 * r), (.0088, .84 * r), (.0092, .90 * r)], c, n, k), n))]
        # Bright ribs behind the amber and the clear glass.
        for k in range(0, 21, (1, 2, 5)[s.level]):
            q0 = .806 + .0098 * k
            y = np.linspace(.700, .870, 90)
            inside_ = s.r_tail(np.stack([np.full_like(y, q0), y], 1)) < -.007
            if inside_.sum() < 10:
                continue
            yy = np.linspace(y[inside_][0], y[inside_][-1], 7)
            C, N = s.on(E, np.stack([np.full_like(yy, q0), yy], 1), -.022)
            out.append(('tail prism', 'chrome', rail(C, np.cross(tangent(C), N), N, circle(.0047, 6), crease=50)))
            if yy[-1] > .800:
                yy = np.linspace(.780, yy[-1], 5)
                C, N = s.on(E, np.stack([np.full_like(yy, q0), yy], 1), -.0075)
                out.append(('tail flute', 'orange', rail(C, np.cross(tangent(C), N), N, circle(.0047, 6), crease=50)))
        q = np.linspace(.800, .990, 14)
        C, N = s.on(E, np.stack([q, np.full_like(q, .775)], 1), -.010)
        out.append(('tail divide', 'gloss', rail(C, np.cross(tangent(C), N), N, rounded_box(.0055, .016, .0015, 2))))
        return out

    def do_band(s):
        """The panel that joins the lamps across the lid."""
        f, E = s.fields(), s.end(s.shell, 1., s.z0r)
        net = lambda: s.aft((0, .42), (.70, .88), .014)
        out = [('band', 'gloss', well(net(), f.band, gap=.0012, depth=.030)), ('band lens', 'red', panel(net(), f.band, gap=.0022, radius=.003, depth=.008, offset=.0006))]
        # Red paint behind the glass, so the panel is red in the shade too, not only with a lamp on it.
        # A car far off is drawn without its glasses: there the painted panel lies outermost.
        far = s.level == 2
        out.append(('band floor', 'accent', panel(net(), f.band, gap=.0040, radius=1e-5, wall=False, offset=-.0020 if far else -.0170)))
        ribs = []
        for y in np.arange(.734, .850, .0115) if s.level < 2 else ():
            q = np.linspace(0, .378, 12)
            C, N = s.on(E, np.stack([q, np.full_like(q, y)], 1), -.0150)
            ribs.append(rail(C, np.cross(tangent(C), N), N, circle(.0040, 6), crease=20))
        if ribs:
            out.append(('band ribs', 'accent', join(ribs)))
        # A light line above and below runs from lamp to lamp.
        q = np.linspace(.0, .372, 16)
        for y, h in ((.7345, .0085), (.8460, .0060)):
            C, N = s.on(E, np.stack([q, np.full_like(q, y)], 1), -.008)
            out.append(('band line', 'lamp-red', rail(C, np.cross(tangent(C), N), N, rounded_box(h, .005, .0018, 2))))
        return out

    def do_rear_low(s):
        f, E = s.fields(), s.end(s.shell, 1., s.z0r)
        px, py = s.pipe_x, s.pipe_y
        hole = [(px - .108, py + .062), (px + .108, py + .062), (px + .130, py + .036), (px + .120, py - .056), (px - .090, py - .056), (px - .122, py - .026)]
        r_mid = Region(mirrored([(0, .285), (.350, .285), (.382, .266), (.404, .08), (0, .08)]))
        r_pipe = Region(rounded(hole, .028, 6))
        behind = lambda P: P[:, 2] > 1.5
        f.mid, f.pipe = s._far(r_mid, behind, lambda P: P[:, :2]), s._far(r_pipe, behind, lambda P: P[:, :2])
        low = inside(beside(f.arch, f.mid, f.pipe), lambda P, Q: P[:, 1] - s.skirt(P), lambda P, Q: .166 - P[:, 1])
        out = [('lower r', 'trim', panel(s.aft((0, 1.36), (.13, .33)), low, gap=.0012, radius=.006, depth=.03, offset=.005)),
               ('pipe well', 'black', well(s.aft((.40, .74), (.16, .32), .016), f.pipe, gap=.001, depth=.09)),
               ('slot', 'black', well(s.aft((.67, .98), (.33, .51), .012), f.slot, gap=.001, depth=.040))]
        # Air leaves through slats beside the wheels.
        for k in range(3):
            q = np.linspace(.712 + .008 * k, .938 - .004 * k, 14)
            C, N = s.on(E, np.stack([q, .387 + .0305 * k + .03 * (q - .82)], 1), -.012)
            out.append(('slot blade', 'gloss', rail(C, N * .86 + np.array([0, .5, 0]), np.cross(tangent(C), N * .86 + np.array([0, .5, 0])), rounded_box(.026, .0055, .002, 2))))
        ramp = grid(lambda u, v: np.stack([.41 * u, .142 + .148 * v ** 1.5, 1.66 + .435 * v], 1), 8, 14)
        out.append(('ramp', 'gloss', facing(ramp, (0, -.4, 1))))
        for x in (.095, .245):
            z = np.linspace(1.80, 2.150, 16)
            v = np.clip((z - 1.66) / .435, 0, 1)
            top = np.minimum(.142 + .148 * v ** 1.5, .286)
            low_edge = .146 + .036 * step(z, 1.98, 2.150)
            outline = np.vstack([np.stack([z, top], 1), np.stack([z, low_edge], 1)[::-1]])
            out.append(('fin', 'gloss', plate(outline, .008, lambda a, b, h, x=x: np.stack([x + h, b, a], 1), .002)))
            out.append(('fin', 'gloss', facing(plate(outline, .0005, lambda a, b, h, x=x: np.stack([x - h, b, a], 1), .0002), (-1, 0, 0))))
            C = np.stack([np.full_like(z, x + .004), low_edge - .001, z], 1)
            C = np.vstack([C, [[x + .004, float(top[-1]), z[-1] + .001]]])
            out.append(('fin edge', 'accent', rail(C, (1, 0, 0), np.cross((1, 0, 0), tangent(C)), rounded_box(.012, .0050, .0015, 2))))
        bend = lambda p: np.stack([np.where(p[:, 0] > .35, .35 + .62 * np.arctan2(p[:, 0] - .35, 2.13 - s.z0r), p[:, 0]), p[:, 1]], 1)
        path = np.vstack([bend(dense(np.array([(.0, .2875), (.348, .2875), (.371, .281), (.3835, .266), (.399, .184), (.407, .1735), (.424, .1695)]), .010, closed=False)),
                          dense(np.array([(.418, .1695), (.70, .1695), (1.12, .1695)]), .028, closed=False)])
        C, N = s.on(E, path, .0045)
        out.append(('ramp line', 'accent', rail(C, np.cross(tangent(C), N), N, rounded_box(.0066, .0060, .0018, 2))))
        C, N = s.on(E, bend(dense(rounded(hole, .028, 6), .013)), .002)
        T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0))
        out.append(('pipe frame', 'chrome', rail(C, np.cross(T, N), N, rounded_box(.0080, .0080, .0026, 3), closed=True)))
        r_ref = Region(rounded([(.760, .222), (.900, .226), (.902, .248), (.760, .243)], .006, 4))
        ref = s._far(r_ref, behind, lambda P: np.stack([s.turn(P, 1., s.z0r), P[:, 1]], 1))
        out.append(('reflector', 'red', panel(s.aft((.73, .93), (.20, .27), .012), ref, gap=0., radius=.002, depth=.004, offset=.0075)))
        # Rolled tips, bare steel behind the lip and soot further in.
        for tag, places, r in (('@-turbo', (px,), .0540), ('@turbo', (px - .052, px + .052), .0440)):
            for x in places:
                c, n = s.spot(E, bend(np.array([[x, py]]))[0, 0], py, .018, 1., (0, 0, 1))
                out.append(('pipe' + tag, 'chrome', lathe([(-.09, r - .003), (.012, r), (.0185, r - .0008), (.0215, r - .0038), (.0205, r - .0078), (.014, r - .0100), (-.018, r - .0112)], c, n, 44)))
                out.append(('pipe in' + tag, 'dark', facing(lathe([(-.105, r - .0125), (-.018, r - .0112)], c, n, 32).flipped(), n)))
                out.append(('pipe end' + tag, 'black', facing(lathe([(-.105, .001), (-.105, r - .012)], c, n, 24), (0, 0, 1))))
        out.append(('tow strap whole', 'accent', s.strap(E, .170, .300, .088)))
        # A rubber strip against stones and gateposts, from wheel to wheel.
        q = np.linspace(0, 1.165, 60)
        C, N = s.on(E, np.stack([q, np.full_like(q, .5205)], 1), .0008)
        out.append(('rub strip', 'trim', rail(C, np.cross(tangent(C), N), N, rounded_box(.0175, .0090, .0032, 2))))
        # Two small lamps look down on the plate.
        P, N = s.on(E, [[.135, .7125]], .004)
        run = np.array([[-.024, 0, 0], [.024, 0, 0]])
        out += [('plate lamp', 'gloss', rail(P[0] + run, N[0], (0, 1, 0), rounded_box(.017, .0115, .003, 2))),
                ('plate lamp', 'light', rail(P[0] + run * .74 + [0, -.0062, .002], N[0], (0, 1, 0), rounded_box(.009, .0022, .0008, 1)))]
        return out

    # ---- what a tune adds -------------------------------------------------------
    lip_half = .585

    def lip_line(s, x):
        return 2.092 - .085 * x * x - .55 * np.maximum(np.abs(x) - .44, 0) ** 2

    def deck(s, x, z):
        """Height of the lid of the boot."""
        return s.top(np.abs(x), np.minimum(z, 2.02)) - .10 * np.maximum(z - 2.02, 0)

    def places(s):
        got = tune.places(s.stand(.150))
        y = float(s.deck(0, 2.0))
        return {**got, 'blade': [.735, y + .318, 2.03, [.560, y - .01, 1.86]]}

    def stand(s, rise):
        """What tune.parts asks of a car, with its big wing lifted clear of a boot."""
        class Stand:
            width, lip_half, lip_line = s.width, s.lip_half, staticmethod(s.lip_line)
            perch = 1.79, 2.085, lambda x, z: s.deck(x, z) + rise * step(np.asarray(z, float), 1.90, 2.04)
            kit = staticmethod(lambda: [])
        return Stand

    def do_tune(s):
        of = lambda parts, k: [p for p in parts if p[0].endswith('@' + k)]
        return of(tune.parts(s.stand(0.)), 'lip') + of(tune.parts(s.stand(.150)), 'gt') + s.blade() + s.kit()

    def blade(s):
        """The tall wing of a gravel saloon: one deep plane on two swept pylons and a post in the middle."""
        out = []
        base = float(s.deck(0, 2.0))
        span, top, nose, chord, lean, droop = .735, base + .300, 1.905, .250, 7., .014
        out += [('blade whole@blade', 'paint', tune.plane(span, top, nose, chord, .125, .050, lean, droop, .020, .10, 40))]
        u = np.linspace(-1, 1, 49)
        w = np.radians(lean)
        c = chord * (1 - .10 * u * u)
        z = nose + .020 * u * u
        # A black flap close behind the plane, its edge in the accent.
        C = np.stack([span * u, top - droop * u * u + c * np.sin(w) + .021, z + c * np.cos(w) + .018], 1)
        tilt = np.radians(34.)
        out.append(('blade flap whole@blade', 'gloss', rail(C, (0, np.sin(tilt), np.cos(tilt)), (0, np.cos(tilt), -np.sin(tilt)), rounded_box(.062, .0075, .003, 3))))
        edge = C + np.array([0, np.sin(tilt), np.cos(tilt)]) * .0315
        out.append(('blade lip whole@blade', 'accent', rail(edge, (0, np.sin(tilt), np.cos(tilt)), (0, np.cos(tilt), -np.sin(tilt)), rounded_box(.0045, .0085, .0018, 2))))
        z0, y0 = nose + .020, top - droop
        cheek = [(z0 - .035, y0 + .028), (z0 + .085, y0 + .052), (z0 + .236, y0 + .092), (z0 + .312, y0 + .096), (z0 + .300, y0 - .010), (z0 + .225, y0 - .075), (z0 + .060, y0 - .082), (z0 - .020, y0 - .030)]
        out.append(('blade cheek@blade', 'gloss', tune.cheek(cheek, span, .012, .024, .05)))
        q = spline([(z0 - .025, y0 + .0315), (z0 + .085, y0 + .0525), (z0 + .236, y0 + .0925), (z0 + .304, y0 + .0965)], 8)
        out.append(('blade cheek line@blade', 'accent', rail(np.stack([span + .05 * (q[:, 1] - y0 + .082), q[:, 1], q[:, 0]], 1), (1, 0, 0), (0, 1, 0), rounded_box(.0140, .005, .002, 2))))
        # Pylons: broad at the lid, swept back and in at the plane.
        x0, x1 = .565, .520
        t = np.linspace(0, 1, 22)
        foot, head = np.array([x0, float(s.deck(x0, 1.85)) - .004, 1.850]), np.array([x1, top - .010, nose + .118])
        C = foot + (head - foot) * t[:, None]
        C[:, 0] += .020 * np.sin(np.pi * t)
        C[:, 2] = foot[2] + (head[2] - foot[2]) * t ** 1.5
        long = np.interp(t, [0, .06, .2, .6, 1], [.300, .262, .218, .180, .176])
        thick = np.interp(t, [0, .06, .2, .6, 1], [.058, .040, .031, .027, .027])
        out.append(('blade pylon@blade', 'paint', rail(C, (0, 0, 1), (1, 0, 0), circle(1, 28), scale=np.stack([long / 2, thick / 2], 1), crease=50)))
        foot, head = np.array([0, float(s.deck(0, 1.92)) - .004, 1.920]), np.array([0, top - .012, nose + .130])
        t = np.linspace(0, 1, 12)
        C = foot + (head - foot) * t[:, None]
        out.append(('blade post whole@blade', 'gloss', rail(C, (0, 0, 1), (1, 0, 0), circle(1, 20), scale=np.stack([np.interp(t, [0, .1, 1], [.085, .062, .060]), np.interp(t, [0, .1, 1], [.020, .011, .010])], 1), crease=50)))
        # The brake light sits in the edge of the plane.
        x = np.linspace(-.15, .15, 12)
        out.append(('stop whole@blade', 'stop', rail(np.stack([x, np.full_like(x, top + chord * np.sin(w) - .008), np.full_like(x, nose + chord * np.cos(w) + .001)], 1), (0, 0, 1), (0, 1, 0), rounded_box(.005, .0085, .0015, 2))))
        return out

    def kit(s):
        out, top = [], s.lid(s.shell)
        high = lambda x, z, lift: s.on(top, np.stack([np.abs(x), z], 1), 0.)[0][:, 1] + lift

        def hood(tag, z0, long, wide, tall, mat='paint'):
            def scoop(u, v, k=1.):
                x, z = (2 * u - 1) * (wide - .02 * v), z0 + long * v
                up = (1 - step(np.abs(x), wide * .66 - .012 * v, wide * .985 - .02 * v)) * (1 - step(v, .10, 1.)) * tall
                return np.stack([x, high(x, z, .0015 + up * k), z + .040 * (2 * u - 1) ** 4], 1)
            out.append(('scoop whole' + tag, mat, facing(grid(scoop, 52, 26), (0, 1, 0))))
            u = np.linspace(0, 1, 45)
            out.append(('scoop lip whole' + tag, mat, rail(scoop(u, 0 * u) + [0, -.004, 0], (0, 0, 1), (0, 1, 0), circle(.0050, 10))))
            throat = grid(lambda u, v: scoop(u, 0 * u, 1 - v) + np.stack([0 * u, -.006 + 0 * u, .012 + .05 * np.sin(np.pi * v)], 1), 44, 5)
            out.append(('scoop throat whole' + tag, 'black', facing(throat, (0, 0, -1))))
            for x in (-.33 * wide, .33 * wide):
                z = z0 + .012
                y = float(high(np.array([x]), np.array([z]), 0.)[0])
                out.append(('scoop vane whole' + tag, 'gloss', rail([[x, y, z], [x, y + tall - .004, z]], (1, 0, 0), (0, 0, 1), rounded_box(.006, .05, .002, 2))))
        hood('@-turbo', -1.310, .330, .205, .036, 'gloss')
        hood('@turbo', -1.440, .460, .235, .070)
        # The rally kit: a pod of four lamps on the nose, flaps behind the wheels and air through the roof.
        z0, half, tall, r = -2.012, .452, .176, .0785
        place = lambda x: z0 + .18 * x * x
        base = lambda x, z: high(np.clip(x, -.60, .60), z, 0.)

        def pod(u, v, k=1.):
            x = (2 * u - 1) * (half - .03 * v)
            z = place(x) + .330 * v
            up = np.maximum(1 - np.abs(x / (half - .03 * v)) ** 9, 0) ** .5 * (1 - step(v, .02, 1.)) * tall
            return np.stack([x, base(x, z) + .0015 + up * k, z], 1)
        turned = lambda u: .5 - .5 * np.cos(np.pi * u)
        out.append(('pod whole@rally', 'paint', facing(grid(lambda u, v: pod(turned(u), v ** 1.3), 60, 24), (0, 1, 0))))
        u = turned(np.linspace(0, 1, 61))
        rim = pod(u, 0 * u)
        out.append(('pod rim whole@rally', 'paint', rail(rim + [0, -.0035, .0035], np.cross(tangent(rim), (0, 0, 1.)), (0, 0, 1), circle(.0072, 12))))
        out.append(('pod face whole@rally', 'gloss', facing(grid(lambda u, v: np.stack([pod(turned(u), 0 * u)[:, 0], pod(turned(u), 0 * u, v)[:, 1], pod(turned(u), 0 * u)[:, 2] + .012], 1), 60, 6), (0, 0, -1))))
        for x in (.1050, .3130):
            z = float(place(x)) - .008
            y = float(base(np.array([x]), np.array([z + .03]))[0]) + r + .011
            out += [(k + '@rally', mat, m) for k, mat, m in tune.lamp((x, y, z), r)]
        for axle in (s.front, s.rear):
            z = axle + s.arch + .048
            flap = rounded([(.700, .300), (.880, .300), (.905, .082), (.715, .072)], .015, 5)
            for way in (-1, 1):
                out.append(('flap@rally', 'accent', facing(plate(flap, .004, lambda a, b, h, way=way, z=z: np.stack([a, b, z + way * h + .10 * (.300 - b)], 1), .001), (0, 0, way))))

        def vent(u, v, k=1.):
            x, z = (2 * u - 1) * (.145 + .02 * v), -.105 + .30 * v
            up = (1 - step(np.abs(x), .098 + .012 * v, .143 + .02 * v)) * (1 - step(v, .12, 1.)) * .056
            return np.stack([x, high(x, z, .0015 + up * k), z], 1)
        out.append(('roof vent whole@rally', 'gloss', facing(grid(vent, 40, 20), (0, 1, 0))))
        out.append(('roof vent whole@rally', 'black', facing(grid(lambda u, v: vent(u, 0 * u, 1 - v) + np.stack([0 * u, -.004 + 0 * u, .010 + 0 * u], 1), 36, 3), (0, 0, -1))))
        return out

    # ---- signs ----------------------------------------------------------------
    def badge(s, c, right, up, high):
        """Three diamonds that meet in one point, on a bright bed (src/brand-badge.ts)."""
        c, right, up = np.asarray(c, float), unit(right), unit(up)
        out = np.cross(right, up)
        k = high / 98.
        at = lambda a, b, h: c + right * (a * k)[:, None] + up * (b * k)[:, None] + out * h[:, None]
        shapes = ([(84, 5), (103, 38), (84, 71), (65, 38)], [(82, 71), (63, 104), (25, 104), (44, 71)], [(86, 71), (124, 71), (143, 104), (105, 104)])
        bed, face = [], []
        for shape in shapes:
            p = np.array([(x - 84, 60 - y) for x, y in shape], float)
            m = p.mean(0)
            bed.append(plate(rounded(p, 2.2, 4), .0065, at, .0022 / k * k))
            inner = m + (p - m) * .80
            face.append(plate(rounded(inner, 1.6, 4), .0025, lambda a, b, h: at(a, b, h + .0062), .0008))
        return join(bed), join(face)

    def do_signs(s):
        E, R = s.end(s.shell, -1., s.z0f), s.end(s.shell, 1., s.z0r)
        P, N = s.on(E, [[0, .612]], -.004)
        lean = N[0] * [0, 1, 1]
        bed, face = s.badge(P[0], (-1, 0, 0), np.cross(unit(lean), (-1., 0, 0)), .086)
        out = [('badge f whole', 'chrome', bed), ('badge f whole', 'accent', face)]
        P, N = s.on(R, [[0, .796]], .001)
        bed, face = s.badge(P[0], (1, 0, 0), np.cross(unit(N[0] * [0, 1, 1]), (1., 0, 0)), .088)
        # On the red panel the badge is bright all through: red on red would vanish.
        out.append(('badge r whole', 'chrome', join([bed, face])))

        def atlas(x, y):
            return np.stack([x / 2048, 1 - y / 1024], 1)
        # The sun strip on the screen.
        pane = s.pane(s.shell, s.screen_low, s.screen_high)
        u, v = np.meshgrid(np.linspace(0, 1, 25), np.linspace(0, 1, 5))
        u, v = u.ravel(), v.ravel()
        x = (u - .5) * (1.02 - .05 * v)
        t = .700 + .118 * v - .10 * x * x
        P, N = s.on(pane, np.stack([np.abs(x), t], 1), .0015)
        P[:, 0] *= np.where(x < 0, -1, 1); N[:, 0] *= np.where(x < 0, -1, 1)
        # Seen from ahead the letters run from the car's right to its left.
        out.append(('banner whole', 'decal', Mesh(P, N, quads(24, 4), uv=atlas(531 + 988 * (1 - u), 894 - v * 113))))
        # Model and kit under the lamps.
        for side, x0, w, uv in ((-1, .520, .165, lambda a, b: atlas(5 + a * 788, 1016 - 96 * b)), (1, .520, .165, lambda a, b: atlas(1001 + a * 507, 1016 - 96 * b))):
            u, v = np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 1, 3))
            u, v = u.ravel(), v.ravel()
            x = side * x0 + (u - .5) * w
            P, N = s.on(R, np.stack([.35 + .62 * np.arctan2(np.abs(x) - .35, 2.10 - s.z0r), .632 + .032 * (v - .5)], 1), .002)
            P[:, 0] *= np.sign(x); N[:, 0] *= np.sign(x)
            out.append(('label whole', 'decal', Mesh(P, N, quads(8, 2), uv=uv(u, v))))
        return out

    # ---- small parts ----------------------------------------------------------
    def do_mirror(s):
        c = np.array([.893, .934, -.418])
        # The housing seen from behind: x outwards, y up.
        rim = rounded([(-.088, -.044), (.062, -.052), (.092, -.034), (.092, .030), (.072, .049), (-.070, .055), (-.092, .036)], .018, 9)
        long = np.r_[0, np.cumsum(np.hypot(*(np.roll(rim, -1, 0) - rim).T))]
        ring = np.vstack([rim, rim[:1]])
        at = lambda u: np.stack([np.interp((u % 1.) * long[-1], long, ring[:, k]) for k in (0, 1)], 1)
        nose = np.array([-.014, .000])

        def shell(u, v, k=1.):
            t = np.sin(v * np.pi / 2)
            xy = nose + (at(u) - nose) * (np.maximum(1 - t ** 3.0, 0) ** (1 / 2.4))[:, None] * k
            return c + np.stack([xy[:, 0], xy[:, 1] + .04 * xy[:, 0], -(.092 + .14 * xy[:, 0]) * t * k + .10 * xy[:, 0]], 1)
        out = []
        m = grid(lambda u, v: shell(u, v * .999), 60, 11)
        out.append(('mirror', 'accent', m if ((m.P - c) * m.N).sum() > 0 else m.flipped()))
        edge = lambda u, k, z: c + np.stack([(nose[0] + (at(u)[:, 0] - nose[0]) * k), nose[1] + (at(u)[:, 1] - nose[1]) * k + .04 * at(u)[:, 0], .10 * at(u)[:, 0] + z], 1)
        m = grid(lambda u, v: edge(u, np.interp(v, [0, .34, .67, 1], [1, .985, .93, .915]), np.interp(v, [0, .34, .67, 1], [0, .006, .005, -.006])), 64, 3)
        out.append(('mirror rim', 'gloss', facing(m, (0, 0, 1))))
        out.append(('mirror glass', 'chrome', facing(grid(lambda u, v: edge(u, .92 * v, -.005 + .002 * (1 - v ** 2)), 48, 5), (0, 0, 1))))
        t = np.linspace(0, 1, 11)
        A, B = np.array([.748, .884, -.500]), np.array([.835, .908, -.440])
        C = A + (B - A) * t[:, None] + np.stack([0 * t, -.008 * np.sin(np.pi * t), 0 * t], 1)
        T = tangent(C)
        side = np.broadcast_to([0, 0, 1.], C.shape)
        out.append(('mirror foot', 'gloss', rail(C, side, np.cross(side, T), circle(1, 18), scale=np.stack([.056 - .014 * t, .016 + .008 * t], 1), crease=50)))
        return out

    def do_under(s):
        def floor(u, v):
            z = -2.00 + 4.02 * v
            half = .81 - .32 * np.maximum(1 - step(np.abs(z - s.front), .31, .42), 1 - step(np.abs(z - s.rear), .31, .42)) - .22 * step(np.abs(z), 1.70, 2.00)
            return np.stack([half * u, .138 + 0 * u, z], 1)
        t = np.linspace(-1.4, 1.6, 24)
        C = np.stack([.10 + 0 * t, .136 + 0 * t, t], 1)
        box = np.stack([np.full(8, .0), np.full(8, .138), np.linspace(1.36, 1.74, 8)], 1)
        return [('floor', 'black', facing(grid(floor, 6, 60), (0, -1, 0))), ('pipe run', 'dark', rail(C, (1, 0, 0), (0, 1, 0), circle(.024, 10))),
                ('silencer whole', 'dark', rail(box, (1, 0, 0), (0, 1, 0), rounded_box(.56, .065, .03, 3)))]

    def do_backing(s):
        f = s.fields()
        wide = lambda cut: lambda P, Q: cut(P, Q) - .016      # its coarse net would show through a lamp
        clear = beside(f.arch, lambda P, Q: f.light(P, Q) + .012, lambda P, Q: f.grip1(P, Q) - .004, lambda P, Q: f.grip2(P, Q) - .004)
        side = s.fan((-1.92, 2.47), -.78, 1.46, 1.7).keep(inside(clear, lambda P, Q: np.where((P[:, 2] < 1.40) | (P[:, 1] < .80), -f.hem(P, Q) - .012, -1.) * np.where(P[:, 1] < .80, -np.sign(-f.hem(P, Q) - .012), 1.), beside(wide(f.lamp), wide(f.tail), f.pocket, f.slot),
                                                               lambda P, Q: np.where(P[:, 1] > .90, -1., s.bonnet(P[:, 2]) - .03 - np.abs(P[:, 0])) * (P[:, 2] < -.72)))
        front = s.fore((0, 1.30), (.15, .72), .05).keep(beside(f.arch, wide(f.lamp), wide(f.grille), f.mouth, f.pocket, f.duct))
        back = s.aft((0, 1.30), (.16, .90), .05).keep(beside(f.arch, wide(f.tail), wide(f.band), f.slot, lambda P, Q: np.max([P[:, 1] - .300, np.abs(P[:, 0]) - .69], 0)))
        lid = s.lid(s.shell).lattice(np.arange(0, .80, .06), np.arange(-2.07, -.80, .06)).drop_bad().keep(beside(f.vent, wide(f.lamp), wide(f.grille)))
        boot = s.lid(s.shell).lattice(np.arange(0, .80, .06), np.arange(1.47, 2.05, .06)).drop_bad().keep(beside(wide(f.tail), wide(f.band)))
        top = s.lid(s.shell).lattice(np.arange(.40, .68, .05), np.arange(-.24, .74, .07)).drop_bad().keep(lambda P, Q: f.hem(P, Q) - .022)
        out = []
        for m in (side, front, back, lid, boot, top):
            m = m.keep(lambda P, Q: .150 - P[:, 1]).surface(-.018)
            # Its large faces would cut through the paint where the body folds inwards.
            T = m.P[m.F]
            m.F = m.F[np.max([s.shell(q) for q in (T.mean(1), (T[:, 0] + T[:, 1]) / 2, (T[:, 1] + T[:, 2]) / 2, (T[:, 2] + T[:, 0]) / 2)], 0) < -.010]
            out.append(('backing', 'black', m))
        return out

    def do_look(s):
        """Plain wheels, only for judging the body."""
        out = []
        for axle in (s.front, s.rear):
            c = (.764, s.r, axle)
            w, R, rim = .124, s.r, .210
            prof = [(-w + .02, rim - .012), (-w, rim + .02), (-w - .006, rim + .05), (-w + .006, R - .016), (-w + .024, R), (w - .024, R), (w - .006, R - .016), (w + .006, rim + .05), (w, rim + .02), (w - .02, rim - .012)]
            out.append(('look tyre', 'tyre', lathe(prof[::-1], c, n=72)))
            out.append(('look rim', 'white', lathe([(w - .008, rim + .002), (w - .004, rim - .004), (w - .016, rim - .016), (-.06, rim - .030)], c, n=72)))
            for k in range(6):
                a = 2 * np.pi * k / 6
                t = np.linspace(0, 1, 9)
                rr = .035 + (rim - .045) * t
                C = np.stack([c[0] + .085 - .030 * (1 - t) ** 2 + 0 * t, c[1] + rr * np.sin(a), c[2] + rr * np.cos(a)], 1)
                T = tangent(C)
                out.append(('look spoke', 'white', rail(C, np.cross(T, [1., 0, 0]), (1, 0, 0), rounded_box(.044, .03, .008, 2), scale=np.stack([1 - .25 * t, 1 - .2 * t], 1))))
            out.append(('look hub', 'white', facing(lathe([(.075, .0005), (.078, .03), (.06, .052), (.02, .055)], c, n=36), (1, 0, 0))))
            out.append(('look disc', 'dark', facing(lathe([(.02, .05), (.02, .165)], c, n=48), (1, 0, 0))))
        return out
