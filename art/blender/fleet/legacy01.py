"""Subaru Legacy Wagon, 2001. Red and gold, wide arches, a long roof with rails."""
import numpy as np
from surf import *
from mesh import *
from body import *
from legacy import Legacy, ZR, far, box, outside
from comb import panel
import mesh
import tune


class LEGACY01(Legacy):
    id = 'legacy01'
    length, width, height_ = 4.714, 1.82, 1.41
    front, rear, r = -1.36, 1.29, .323

    def __init__(s):
        z = [-2.5, -2.05, -1.6, -1.1, -.6, -.1, .4, .9, 1.4, 1.95, 2.5]
        s._side = Sheet(z, [.05, .25, .42, .58, .72, .84, .95], [
            [.790, .820, .835, .835, .832, .832, .832, .834, .836, .815, .765],
            [.805, .838, .852, .852, .848, .848, .848, .850, .852, .832, .780],
            [.810, .845, .860, .862, .860, .860, .861, .863, .862, .842, .790],
            [.806, .844, .862, .866, .866, .866, .867, .868, .866, .845, .792],
            [.794, .834, .855, .862, .864, .865, .866, .867, .864, .842, .788],
            [.772, .812, .838, .850, .855, .858, .859, .860, .856, .834, .780],
            [.742, .784, .814, .830, .838, .842, .843, .843, .838, .816, .762]])
        s._line = Curve([(-2.3, .748), (-1.8, .766), (-1.0, .790), (0, .804), (1.0, .814), (1.9, .818), (2.4, .812)])
        s.belt = Curve([(-1.2, .885), (-.7, .898), (-.2, .905), (.4, .914), (1.0, .924), (1.5, .932), (2.0, .938), (2.5, .938)])
        zt = [-2.5, -2.3, -2.1, -1.85, -1.5, -1.2, -.95, -.65, -.2, .4, 1.0, 1.5, 2.0, 2.5]
        hood, rows = [.712, .756, .789, .826, .866, .895, .917, .938], []
        for x, off in ((0, 0), (.25, .002), (.45, .008), (.62, .015), (.74, .021), (.84, .031), (1.0, .060)):
            rows.append([h - off * (1 if k < 7 else .9) for k, h in enumerate(hood)] + [float(s.belt(q)) for q in zt[8:]])
        s._top = Sheet(zt, [0, .25, .45, .62, .74, .84, 1.0], rows)
        s._nose = Curve([(.0, -2.255), (.15, -2.308), (.30, -2.342), (.42, -2.358), (.52, -2.360), (.60, -2.345), (.68, -2.322), (.75, -2.290), (.82, -2.225), (.92, -2.08), (1.05, -1.86)])
        s._sweep = Curve([(0, 0), (.15, .002), (.30, .012), (.45, .036), (.58, .080), (.70, .150), (.80, .240), (.90, .37), (1.0, .55), (1.15, .85)])
        s._wrap = Curve([(.0, .82), (.2, .88), (.4, .96), (.6, 1.0), (.8, 1.05), (1.0, 1.08)])
        s._tail = Curve([(.0, 2.20), (.15, 2.272), (.30, 2.328), (.42, 2.356), (.50, 2.358), (.60, 2.340), (.70, 2.322), (.80, 2.302), (.90, 2.272), (1.0, 2.21), (1.15, 2.05)])
        s._tuck = Curve([(0, 0), (.2, .003), (.4, .018), (.55, .046), (.68, .096), (.80, .185), (.90, .31), (1.0, .47), (1.15, .76)])
        s._glass = Curve([(-1.1, .755), (-.7, .782), (-.3, .797), (.2, .806), (.7, .808), (1.1, .806), (1.5, .800), (1.9, .784), (2.3, .752)])
        s._lean = Curve([(-.2, -.02), (0, 0), (.12, .026), (.25, .070), (.35, .114), (.45, .172), (.65, .33)])
        s._roof = Curve([(-.9, 1.215), (-.6, 1.292), (-.35, 1.344), (-.1, 1.380), (.15, 1.401), (.45, 1.413), (.8, 1.414), (1.2, 1.405), (1.6, 1.386), (1.95, 1.360), (2.3, 1.32)])
        s._crown = Curve([(0, 0), (.2, .003), (.4, .014), (.55, .031), (.7, .062), (.9, .13)])
        s._screen = Curve([(.75, -1.205), (.905, -.965), (1.05, -.735), (1.2, -.485), (1.33, -.255), (1.45, -.02)])
        s._bow = Curve([(0, 0), (.2, .010), (.4, .044), (.55, .088), (.68, .146), (.80, .218), (.95, .34)])
        s._hatch = Curve([(.80, 2.318), (.92, 2.250), (1.05, 2.172), (1.18, 2.090), (1.30, 2.005), (1.42, 1.905)])
        s._round = Curve([(0, 0), (.2, .005), (.4, .026), (.55, .058), (.68, .112), (.80, .195), (.95, .34)])
        s._seams()

    def tail(s, x, y):
        plate = .018 * (1 - step(np.abs(x), .300, .385)) * step(y, .528, .562) * (1 - step(y, .676, .706))
        shelf = .020 * step(y, .500, .528)
        return s._tail(y) - s._tuck(x) - plate - shelf

    def haunch(s, P): return .014 + .03 * step(P[:, 2], 1.6, 2.1)

    def _tail_seams(s):
        s.hem_plan = Curve([(-1.0, .732), (-.75, .714), (-.5, .684), (-.3, .650), (-.1, .612), (.2, .592), (.6, .592), (1.0, .590), (1.4, .583), (1.8, .570), (2.1, .560)])
        s.hem_rear = Curve([(.50, .655), (.60, .665), (.70, .668), (.80, .668), (.90, .662), (.97, .650), (1.05, .630), (1.15, .602), (1.28, .568), (1.42, .548)])
        # The daylight of the frameless doors, a painted pillar that leans ahead, then glass round the corner to the tailgate.
        low = [(z, float(s.belt(z)) + .0125) for z in np.linspace(-.52, 1.000, 13)]
        low[0] = (-.572, float(s.belt(-.572)) + .0125)
        top = [(.893, 1.300), (.80, 1.319), (.6, 1.324), (.3, 1.322), (.06, 1.300), (-.16, 1.208), (-.36, 1.076)]
        s.r_light = Region(soft(rounded(low + top, [.004] + [.025] * (len(low + top) - 1), 6), .008))
        low = [(z, float(s.belt(z)) + .0125) for z in np.linspace(1.152, 2.40, 12)]
        s.r_quarter = Region(soft(rounded(low + [(2.40, 1.20), (2.10, 1.247), (1.95, 1.272), (1.75, 1.294), (1.4, 1.314), (1.030, 1.322)], [.028] + [0] * 16 + [.030], 6), .008))
        low = [(z, float(s.belt(z)) + .0125) for z in np.linspace(-.52, 1.86, 15)]
        low[0] = (-.572, float(s.belt(-.572)) + .0125)
        s.r_all = Region(low + [(1.76, 1.293), (1.4, 1.314), (1.0, 1.322)] + top[1:])
        band = [(0, .738), (.34, .735), (.415, .706), (.50, .696), (.60, .695), (.70, .702), (.752, .724), (.776, .770), (.782, .840), (.768, .878), (.70, .884), (.55, .878), (.35, .868), (0, .864)]
        s.r_tail = Region(mirrored(rounded(band, [0, .05, .05, 0, 0, .03, .03, 0, .02, .02, 0, 0, 0, 0], 6)))
        gate = [(0, .524), (.55, .524), (.655, .528)] + [(float(s.hem_rear(y)), y) for y in (.60, .70, .80, .90, .97, 1.05, 1.15)] + [(.60, 1.3), (0, 1.3)]
        s.r_gate = Region(mirrored(rounded(gate, [0, 0, .045] + [0] * 9, 6)))
        s.rear_line = Curve([(0, .516), (.5, .516), (.8, .518), (1.1, .524), (1.5, .530)])

    # ---- for the game ---------------------------------------------------------------
    roof_end = 1.918
    lip_half = .552
    badge_r = .800, .086, .0065
    label = .500, .590
    tank = 1.735, .806

    def low_light(s, z):
        return s.belt(z) + .0305

    def high_light(s, z):
        return np.interp(z, [-.36, -.16, .06, .3, .6, .8, 1.0, 1.4, 1.76], [1.076, 1.208, 1.300, 1.322, 1.324, 1.322, 1.322, 1.314, 1.293]) - .018

    def house(s):
        # Seen from the seats the windows run on past the painted pillar, which is a post of its own.
        own, s.r_light = s.r_light, s.r_all
        try:
            return super().house()
        finally:
            s.r_light = own

    def measure(s):
        E, R = s.E, s.R
        at = lambda patch, q, y, lift: [round(float(v), 4) for v in s.on(patch, [[q, y]], lift)[0][0]]
        back = round(float(s.pipe_at(.570)[0][2]) + .020, 4)
        return {'length': s.length, 'width': s.width, 'height': s.height_, 'front': s.front, 'rear': s.rear, 'r': s.r,
                'enamel': True, 'halogen': True, 'belt': .908, 'gutter': .665, 'cowl': -.770, 'deck': 2.185, 'roofF': -.120, 'roofR': 1.915, 'pillar': .395,
                'posts': [[.036, .395, -.030], [.152, 1.076, -.130]],
                'headlamp': at(E, .652, .674, .05), 'taillamp': at(R, .690, .790, .05), 'pipes': [[.570, .258, back]], 'pair': [[.517, .258, back], [.627, .258, back]], 'pipe': .042,
                'wings': tune.places(s),
                'plates': [[0, .521, round(float(s.on(E, [[0, .521]])[0][0, 2]) - .006, 4)], [0, .605, round(float(s.on(R, [[0, .605]])[0][0, 2]) + .012, 4)]]}

    # ---- sheets ----------------------------------------------------------------------
    def do_side(s):
        # Screen pillar, roof rail, the leaning pillar and the quarter in one pressing.
        f, g = s.fields(), .040 / s.fine
        body = inside(beside(f.arch, f.tail, f.gate, f.door1, f.door2, f.light, f.quarter, f.sash, f.lid), lambda P, Q: -f.hem(P, Q),
                      meet(lambda P, Q: s.sail(P) - P[:, 1], lambda P, Q: .70 - P[:, 2]), meet(less(f.bumper_r), lambda P, Q: P[:, 2] - s.rear),
                      lambda P, Q: s.sill_y - P[:, 1], lambda P, Q: -.76 - P[:, 2])
        return [('side', 'side', panel(s.fan(graded((-.80, g * .7), (.0, g), (1.80, g), (2.02, .020), (2.27, .012)), -.72, 1.42), body, fine=2.6))]

    def split(s, P):
        """Where the glass of the last window ends and the black round the corner begins."""
        return P[:, 2] - (1.850 - .48 * (P[:, 1] - 1.10))

    def rear_light(s):
        f = s.fields()
        pane = lambda k: inside(lambda P, Q: f.quarter(P, Q) + .0115 - k, lambda P, Q: s.split(P) - k)
        rest = inside(f.quarter, lambda P, Q: -f.hem(P, Q), meet(lambda P, Q: -f.quarter(P, Q) - .0115, lambda P, Q: -s.split(P)))
        net = s.fan(graded((1.00, .050), (1.80, .040), (2.00, .018), (2.24, .010)), .48, 1.44, 1.2)
        return [('sash', 'gloss', panel(net, rest, gap=.0014, radius=.0025, depth=.02, offset=-.001, fine=5.)),
                ('pane', 'glass', panel(s.fan((1.00, 2.02), .48, 1.44, 1.5), pane(.006), gap=0., radius=1e-5, offset=-.0036, wall=False, fine=4.))]

    def do_gate(s):
        f, g = s.fields(), .034 / s.fine
        gate = inside(f.gate, beside(f.tail), lambda P, Q: P[:, 1] - .986)
        return [('gate', 'paint', panel(s.aft((0, .74), graded((.505, g), (.86, g), (.965, .010), (1.01, .010))), gate, fine=1.7))]

    def do_back_glass(s):
        f, g = s.fields(), .024 / s.fine
        pane = inside(lambda P, Q: f.hem(P, Q) + .004, lambda P, Q: .990 - P[:, 1], lambda P, Q: s.roof_end - P[:, 2])
        net = lambda k=1.: s.pane(s.shell, (2.250, .920), (1.900, 1.430)).lattice(np.arange(0, .74, g * 1.4 * k), np.arange(0, 1.06, g * 1.4 / .62 * k)).drop_bad()
        band = lambda k: inside(lambda P, Q: f.hem(P, Q) + .046 - k, lambda P, Q: 1.030 - P[:, 1] - k, lambda P, Q: s.roof_end + .050 - P[:, 2] - k)
        return [('frit r', 'gloss', panel(net().near(band(0), -.030, .080), inside(pane, beside(band(0))), gap=.0022, radius=.003, depth=.015, offset=-.001, fine=2.6)),
                ('back glass', 'glass', panel(net(), band(.008), gap=0., radius=1e-5, offset=-.0040, wall=False, fine=2.))]

    def lip_line(s, x):
        return 2.128 - .16 * x * x - .9 * np.maximum(np.abs(x) - .46, 0) ** 2

    def slope(s):
        return float((s._roof(s.roof_end) - s._roof(s.roof_end - .10)) / .10)

    def do_spoiler(s):
        z0, half, slope, tail = s.roof_end + .003, s.lip_half, s.slope(), s.lip_line

        def section(u, v):
            x = half * (2 * u - 1)
            end = np.sqrt(np.maximum(1 - (np.abs(2 * u - 1)) ** 40, 0))
            ze = tail(x)
            y0 = s._roof(z0) - s._crown(np.abs(x))
            thick, lip = .050, .013
            # once round: along the top, round the edge, back below
            t, b, e = np.clip(v / .46, 0, 1), np.clip((v - .54) / .46, 0, 1), np.clip((v - .46) / .08, 0, 1) * np.pi
            z = np.where(v <= .46, z0 + (ze - z0) * t, np.where(v >= .54, ze + (z0 - .02 - ze) * b, ze + lip / 2 * np.sin(e)))
            along = np.clip((z - z0) / (ze - z0), 0, 1)
            top = y0 + slope * (z - z0) + .008 * along ** 3
            deep = thick + (lip - thick) * step(along, 0, 1)
            y = np.where(v <= .46, top, np.where(v >= .54, top - deep, top - lip / 2 + lip / 2 * np.cos(e)))
            mid = top - deep / 2
            return np.stack([x, mid + (y - mid) * end, z], 1)
        m = grid(lambda u, v: section(.5 + .5 * np.sin(np.pi * (u - .5)), v), 56, 28)
        m = m if (m.N[:, 1] * (m.P[:, 1] - m.P[:, 1].mean())).sum() > 0 else m.flipped()
        u = np.linspace(-.15, .15, 16)
        ze = tail(u) + .0062
        C = np.stack([u, s._roof(z0) - s._crown(np.abs(u)) + slope * (ze - z0) + .008 - .0065, ze], 1)
        return [('spoiler whole', 'paint', m), ('stop whole', 'stop', rail(C, (0, 0, 1), (0, 1, 0), rounded_box(.004, .0085, .0015, 2)))]

    def ridge(s, x, z):
        """Height of the roof and of the spoiler that carries it on."""
        z0 = s.roof_end + .003
        x = np.minimum(np.abs(x), s.lip_half)
        on = np.clip((z - z0) / (s.lip_line(x) - z0), 0, 1)
        return np.where(z < z0, s._roof(np.minimum(z, z0)) - s._crown(x), s._roof(z0) - s._crown(x) + s.slope() * (z - z0) + .008 * on ** 3)

    @property
    def perch(s):
        return s.roof_end, 2.128, s.ridge

    def do_rails(s):
        """Rails on the roof, on three feet each."""
        out, top = [], s.lid(s.shell)
        z = np.r_[np.linspace(-.055, .02, 8), np.linspace(.06, 1.70, 30), np.linspace(1.74, 1.815, 8)]
        x = np.interp(z, [-.06, .3, 1.2, 1.82], [.524, .540, .540, .524])
        skin, _ = s.on(top, np.stack([x, z], 1))
        rise = .037 * np.minimum(step(z, -.075, .055), 1 - step(z, 1.705, 1.835))
        C = np.stack([x, skin[:, 1] + rise + .004, z], 1)
        T = tangent(C)
        out.append(('rail', 'chrome', rail(C, (1, 0, 0), np.cross(T, (1, 0, 0)), rounded_box(.025, .017, .0075, 4))))
        for a, b in ((-.075, .075), (.80, .93), (1.685, 1.835)):
            t = np.linspace(a, b, 12)
            xf = np.interp(t, [-.06, .3, 1.2, 1.82], [.524, .540, .540, .524])
            P, N = s.on(top, np.stack([xf, t], 1))
            k = np.interp(t, z, C[:, 1]) - P[:, 1]
            C2 = P + np.stack([0 * t, np.clip(k, .006, 1) * .5 - .003, 0 * t], 1)
            out.append(('rail foot', 'gloss', rail(C2, (1, 0, 0), (0, 1, 0), rounded_box(1, 1, .2, 3), scale=np.stack([np.full(12, .030), np.clip(k, .006, 1) + .004], 1))))
        return out

    def do_load(s):
        """What a grandfather takes along: his rod in its tube, the landing net and a can of fuel, strapped to two bars."""
        out, top = [], s.lid(s.shell)
        sky = lambda x, z: float(s.on(top, [[abs(x), z]])[0][0, 1])
        bars = 1.180, 1.600
        level = max(sky(.0, z) for z in bars) + .028
        for z in bars:
            x = np.linspace(-.552, .552, 13)
            out.append(('bar whole', 'gloss', rail(np.stack([x, 0 * x + level, 0 * x + z], 1), (0, 0, 1), (0, 1, 0), rounded_box(.034, .020, .008, 3))))
            y = sky(.54, z) + .041
            out.append(('clamp', 'gloss', rail([[.5405, y - .018, z], [.5405, level + .012, z]], (1, 0, 0), (0, 0, 1), rounded_box(.034, .046, .008, 3))))
        floor = level + .010

        def strap(x0, x1, high, z, mat='trim'):
            q = spline([(x0 - .012, floor - .004), (x0 - .002, floor + high * .5), (x0 + .018, floor + high - .002), ((x0 + x1) / 2, floor + high + .003), (x1 - .018, floor + high - .002), (x1 + .002, floor + high * .5), (x1 + .012, floor - .004)], 6)
            C = np.stack([q[:, 0], q[:, 1], 0 * q[:, 0] + z], 1)
            out.append(('strap whole', mat, rail(C, (0, 0, 1), np.cross(tangent(C), (0, 0, 1)), rounded_box(.024, .0035, .001, 1))))
        # The tube of the rod: a cap at each end and rings of varnish.
        r, x, z0, z1 = .034, -.440, .820, 1.870
        c = np.array([x, floor + r, 0])
        out.append(('tube whole', 'gloss', outside(lathe([(z0, r), (z1, r)], c, (0, 0, 1), 28))))
        for a, b in ((z0 - .004, z0 + .060), (z1 - .060, z1 + .004)):
            out.append(('tube cap whole', 'accent', lathe([(a, .0005), (a, r - .004), (a + .004, r + .003), (b - .004, r + .003), (b, r), (b, .0005)], c, (0, 0, 1), 28).flipped()))
        # The landing net lies beside it: a hoop, a handle, the mesh gathered in.
        a = np.linspace(-.5 * np.pi + .22, 1.5 * np.pi - .22, 44)
        mid = np.array([-.235, floor + .014, 1.020])
        C = mid + np.stack([.135 * np.cos(a), 0 * a, .178 * np.sin(a) * -1], 1)
        out.append(('net whole', 'chrome', rail(C, unit((C - mid) * [1, 0, 1]), (0, 1, 0), circle(.0070, 8))))
        t = np.linspace(0, 1, 8)
        C = np.stack([np.full(8, -.235), floor + .014 + 0 * t, 1.190 + .560 * t], 1)
        out += [('net whole', 'accent', rail(C, (1, 0, 0), (0, 1, 0), circle(.0125, 10))), ('net whole', 'trim', rail(C[-3:] + [0, 0, .004], (1, 0, 0), (0, 1, 0), circle(.0160, 10)))]
        for k in np.linspace(-.8, .8, 7 if mesh.LITE < 2 else 0):
            w = np.sqrt(1 - k * k)
            u = np.linspace(-1, 1, 7)
            sag = -.012 * (1 - u * u)
            out.append(('net mesh whole', 'trim', rail(mid + np.stack([.135 * w * u, sag, 0 * u + .178 * k], 1), (0, 0, 1), (0, 1, 0), circle(.0018, 4))))
            out.append(('net mesh whole', 'trim', rail(mid + np.stack([0 * u + .135 * k, sag, .178 * w * u], 1), (1, 0, 0), (0, 1, 0), circle(.0018, 4))))
        strap(-.480, -.400, .072, bars[0]); strap(-.480, -.400, .072, bars[1])
        # The can lies on its side, pressed with the cross every can has.
        x0, x1, z0, z1, high = .125, .455, 1.145, 1.635, .118
        def can(u, v):
            a, b = 2 * u - 1, 2 * v - 1
            # A box with soft edges, once round and from end to end.
            w = np.pi * a
            e = .30
            p = lambda q: np.sign(q) * np.abs(q) ** e
            end = np.maximum(1 - np.abs(b) ** 14, 0) ** .5
            x = (x0 + x1) / 2 + (x1 - x0) / 2 * p(np.sin(w)) * end
            y = floor + high / 2 + high / 2 * p(np.cos(w)) * end
            z = (z0 + z1) / 2 + (z1 - z0) / 2 * np.sign(b) * np.abs(b) ** .8
            X, Z = (x - (x0 + x1) / 2) / (x1 - x0) * 2, (z - (z0 + z1) / 2) / (z1 - z0) * 2
            press = (np.exp(-((np.abs(X) - np.abs(Z)) / .10) ** 4)) * (1 - step(np.maximum(np.abs(X), np.abs(Z)), .60, .74))
            y = y - .006 * press * (np.cos(w) > .3) * end
            return np.stack([x, y, z], 1)
        m = grid(can, 60, 28) if mesh.LITE < 2 else grid(can, 32, 12)
        out.append(('can whole', 'paint', m if (m.N[:, 1] * (m.P[:, 1] - floor - high / 2)).sum() > 0 else m.flipped()))
        out.append(('can cap whole', 'accent', outside(lathe([(-.010, .030), (.016, .030), (.020, .026), (.020, .0005)], (.205, floor + high * .56, z0 + .004), (0, 0, -1), 24))))
        for x in (.300, .340, .380):
            out.append(('can grip whole', 'paint', rail([[x, floor + high * .30, z0 + .004], [x, floor + high * .34, z0 - .026], [x, floor + high * .78, z0 - .026], [x, floor + high * .82, z0 + .004]], (1, 0, 0), (0, .7, .7), circle(.0070, 8))))
        strap(x0, x1, high, bars[0], 'accent'); strap(x0, x1, high, bars[1], 'accent')
        return out

    # ---- tail ----------------------------------------------------------------------------
    def do_tail(s):
        """One band of red across the whole tail, as this car has always had."""
        f, R, way = s.fields(), s.R, s.way(1.)
        out = []
        # Clear glass for the reversing lamp in the lower edge of the lid.
        r_back = Region(rounded([(.456, .7125), (.5905, .7045), (.5905, .7370), (.456, .7430)], .007, 4))
        clear = far(r_back, lambda P: P[:, 2] > 1.7, lambda P: np.stack([s.turn(P, 1., ZR), P[:, 1]], 1))
        # Between the lamps a pressed band in the colour of the kit, the badge in its middle.
        gold = lambda P, Q: np.abs(P[:, 0]) - .418 + .22 * (P[:, 1] - .80)
        out.append(('band', 'accent', panel(s.aft((0, .46), (.70, .89), .022), inside(f.tail, gold), gap=.0020, radius=.0045, depth=.012, offset=.0030, fine=2.)))
        for part, q in ((inside(f.gate, less(gold)), (.36, .67)), (less(f.gate), (.55, .84))):
            net = lambda g=.016: s.aft(q, (.67, .91), g)
            out += [('tail', 'gloss', box(net(), inside(f.tail, part), way, .0020, .050)),
                    ('tail lens', 'red', panel(net(), inside(f.tail, part, less(clear)) if q[0] < .5 else inside(f.tail, part), gap=.0026, radius=.003, depth=.008, offset=.0010, fine=2.))]
        out.append(('clear lens', 'lens', panel(s.aft((.43, .61), (.69, .76), .010), clear, gap=-.0008, radius=1e-5, offset=.0002, wall=False, fine=3.)))

        def line(label, mat, pts, lift, w, h=.006):
            C, N = s.deep(1., spline(pts, 4), lift)
            out.append((label, mat, rail(C, np.cross(tangent(C), N), N, rounded_box(w, h, .002, 2))))
        # The night signature: one line from corner to corner, turning down at its ends.
        line('tail line', 'lamp-red', [(.4150, .8500), (.50, .8535), (.594, .8580)], -.010, .0150)
        line('tail line', 'lamp-red', [(0, .8715), (.20, .8735), (.34, .8770), (.4150, .8785)], .0010, .0070, .008)
        line('tail line', 'lamp-red', [(.6165, .8590), (.70, .8600), (.742, .8520), (.7585, .8250), (.7560, .7800), (.7420, .7420)], -.010, .0140)
        line('tail line', 'lamp-red', [(.6165, .7200), (.68, .7190), (.7180, .7250)], -.012, .0075)
        line('amber', 'amber', [(.628, .7325), (.68, .7315), (.728, .7345)], -.012, .0085)

        def bank(qs, ys, lift):
            """A brake light of small cubes."""
            cells = []
            if mesh.LITE == 2:
                C, N = s.deep(1., np.stack([qs, np.full_like(qs, ys.mean())], 1), lift)
                out.append(('stop', 'stop', rail(C, (0, 1, 0), N, rounded_box(np.ptp(ys) + .014, .010, .003, 1))))
                return
            for q in qs:
                for y in ys:
                    P, N = s.deep(1., [[q, y]], lift)
                    T = unit(np.cross((0, 1, 0), N[0]))
                    cells.append(rail([P[0] - [0, .0082, 0], P[0] + [0, .0082, 0]], T, N[0], rounded_box(.0164, .010, .0030, 1)))
            out.append(('stop', 'stop', join(cells)))
        bank(np.arange(.628, .738, .0215), np.arange(.7480, .840, .0205), -.016)
        bank(np.arange(.463, .592, .0215), np.arange(.7710, .835, .0205), -.018)
        C, N = s.deep(1., [[.464, .7275], [.520, .7250], [.584, .7215]], -.018)
        out.append(('back lamp', 'chrome', rail(C, (0, 1, 0), N, rounded_box(.022, .012, .004, 3))))
        # Fine upright ribs behind the lines catch what light there is.
        ribs = []
        for q in np.arange(.430, .776, .0112) if mesh.LITE < 2 else ():
            y = np.linspace(.69, .89, 81)
            y = y[s.r_tail(np.stack([np.full_like(y, q), y], 1)) < -.008]
            if len(y) > 6 and abs(q - .605) > .010:
                C, N = s.deep(1., np.stack([np.full(3, q), [y[0], y.mean(), y[-1]]], 1), -.034)
                ribs.append(rail(C, np.cross(tangent(C), N), N, circle(.0036, 4), crease=20))
        out.append(('tail ribs', 'dark', join(ribs)))
        # A chrome bar under the band hides the lights of the plate.
        q = np.linspace(0, .322, 14)
        C, N = s.on(R, np.stack([q, np.full_like(q, .7215)], 1), .006)
        out.append(('plate bar', 'chrome', rail(C, np.cross(tangent(C), N), N, rounded_box(.016, .020, .006, 3))))
        return out

    # ---- lining ----------------------------------------------------------------------------
    def do_backing(s):
        f = s.fields()
        clear = beside(f.arch, lambda P, Q: f.light(P, Q) + .012, lambda P, Q: np.maximum(f.quarter(P, Q) + .012, s.split(P)))
        side = s.fan((-2.10, 2.20), -.78, 1.38, 2.2).keep(inside(clear, lambda P, Q: -f.hem(P, Q) - .012, lambda P, Q: .045 - f.lamp(P, Q), beside(f.tail, f.pocket), lambda P, Q: np.where(P[:, 1] > .94, -1., s.bonnet(P[:, 2]) - .03 - np.abs(P[:, 0])) * (P[:, 2] < -.7)))
        front = s.fore((0, 1.30), (.16, .74), .034).keep(inside(beside(f.arch, f.grille, f.intake, f.pocket), lambda P, Q: .045 - f.lamp(P, Q)))
        back = s.aft((0, 1.30), (.18, .97), .05).keep(beside(f.arch, f.tail, lambda P, Q: np.max([P[:, 1] - .30, np.abs(P[:, 0]) - .70], 0)))
        lid = s.lid(s.shell).lattice(np.arange(0, .82, .07), np.arange(-2.25, -.80, .07)).drop_bad().keep(inside(lambda P, Q: f.edge(P, Q) - .010, lambda P, Q: .012 - f.lip(P, Q), lambda P, Q: .045 - f.lamp(P, Q)))
        top = s.lid(s.shell).lattice(np.arange(.40, .70, .05), np.arange(-.14, 1.90, .07)).drop_bad().keep(lambda P, Q: f.hem(P, Q) - .022)
        out = []
        for m in (side, front, back, lid, top):
            m = m.surface(-.018)
            # Its large faces would cut through the paint where the body folds inwards.
            T = m.P[m.F]
            m.F = m.F[np.max([s.shell(q) for q in (T.mean(1), (T[:, 0] + T[:, 1]) / 2, (T[:, 1] + T[:, 2]) / 2, (T[:, 2] + T[:, 0]) / 2)], 0) < -.010]
            out.append(('backing', 'black', m))
        return out
