"""Subaru Legacy saloon, 2003. Green and gold, three boxes, slim lamps swept round the corner."""
import numpy as np
from surf import *
from mesh import *
from body import *
from legacy import Legacy, ZF, ZR, far, box
from comb import panel
import mesh
import tune


class LEGACY03(Legacy):
    id = 'legacy03'
    length, width, height_ = 4.656, 1.84, 1.34
    front, rear, r = -1.35, 1.32, .322
    flare = (.056, .059)
    glass_f = (-.935, .900), (-.112, 1.360)
    foot_y = .930
    grips, grip_y = ((.196, .360), (.872, 1.030)), (.760, .772)
    belt_end = 1.066
    press = .0140, .034, .13
    brow = -2.170
    scoops = (.246, .046, -1.600, .480), (.300, .086, -1.680, .620)
    mirror_at = (.948, .968, -.470)

    def __init__(s):
        z = [-2.5, -2.05, -1.6, -1.1, -.6, -.1, .4, .9, 1.4, 1.95, 2.5]
        s._side = Sheet(z, [.05, .25, .42, .57, .70, .82, .93], [
            [.792, .822, .836, .836, .833, .833, .833, .835, .838, .818, .770],
            [.806, .840, .854, .854, .850, .850, .850, .852, .855, .836, .786],
            [.812, .848, .863, .864, .862, .862, .863, .865, .866, .847, .797],
            [.808, .847, .865, .868, .868, .868, .869, .871, .871, .851, .800],
            [.796, .837, .859, .866, .868, .869, .870, .872, .872, .851, .798],
            [.774, .816, .842, .854, .859, .862, .863, .865, .864, .842, .788],
            [.742, .786, .816, .832, .840, .844, .845, .846, .843, .820, .766]])
        s._line = Curve([(-2.3, .732), (-1.8, .750), (-1.0, .772), (0, .790), (1.0, .808), (1.9, .824), (2.4, .824)])
        s.belt = Curve([(-1.2, .854), (-.7, .866), (-.2, .876), (.4, .889), (1.0, .905), (1.5, .918), (2.0, .922), (2.5, .916)])
        zt = [-2.5, -2.3, -2.1, -1.85, -1.5, -1.2, -.95, -.65, -.2, .4, .9, 1.3, 1.6, 1.9, 2.15, 2.5]
        hood, boot, rows = [.698, .744, .779, .817, .857, .885, .906, .926], [.932, .947, .955, .953, .934], []
        for x, off, fall in ((0, 0, 0), (.25, .002, .001), (.45, .008, .004), (.62, .015, .012), (.74, .021, .025), (.84, .031, .046), (1.0, .060, .090)):
            rows.append([h - off * (1 if k < 7 else .9) for k, h in enumerate(hood)] + [float(s.belt(q)) for q in zt[8:11]] + [h - fall for h in boot])
        s._top = Sheet(zt, [0, .25, .45, .62, .74, .84, 1.0], rows)
        s._nose = Curve([(.0, -2.226), (.15, -2.279), (.30, -2.313), (.42, -2.329), (.52, -2.331), (.60, -2.318), (.68, -2.292), (.75, -2.250), (.82, -2.170), (.92, -2.01), (1.05, -1.80)])
        s._sweep = Curve([(0, 0), (.15, .003), (.30, .015), (.45, .042), (.58, .092), (.70, .170), (.80, .268), (.90, .405), (1.0, .59), (1.15, .90)])
        s._wrap = Curve([(.0, .82), (.2, .88), (.4, .96), (.6, 1.0), (.8, 1.05), (1.0, 1.08)])
        s._tail = Curve([(.0, 2.172), (.15, 2.244), (.30, 2.300), (.42, 2.328), (.50, 2.331), (.60, 2.314), (.70, 2.297), (.80, 2.288), (.88, 2.284), (.94, 2.270), (1.0, 2.22), (1.15, 2.05)])
        s._tuck = Curve([(0, 0), (.2, .004), (.4, .021), (.55, .052), (.68, .108), (.80, .202), (.90, .33), (1.0, .49), (1.15, .78)])
        s._glass = Curve([(-1.1, .750), (-.7, .784), (-.3, .803), (.2, .813), (.7, .811), (1.1, .796), (1.5, .760), (1.9, .70), (2.3, .63)])
        s._lean = Curve([(-.2, -.02), (0, 0), (.10, .021), (.2, .055), (.3, .099), (.38, .144), (.55, .26)])
        s._roof = Curve([(-.9, 1.146), (-.6, 1.222), (-.35, 1.275), (-.1, 1.312), (.15, 1.332), (.40, 1.338), (.65, 1.331), (.9, 1.309), (1.15, 1.270), (1.45, 1.21), (1.8, 1.12)])
        s._crown = Curve([(0, 0), (.2, .003), (.4, .014), (.55, .031), (.7, .062), (.9, .13)])
        s._screen = Curve([(.75, -1.20), (.90, -.945), (1.03, -.725), (1.16, -.500), (1.27, -.295), (1.36, -.11), (1.45, .09)])
        s._bow = Curve([(0, 0), (.2, .010), (.4, .044), (.55, .088), (.68, .146), (.80, .218), (.95, .34)])
        s._hatch = Curve([(.70, 1.900), (.85, 1.712), (.95, 1.578), (1.05, 1.434), (1.15, 1.278), (1.25, 1.104), (1.32, .960), (1.40, .77), (1.48, .55)])
        s._round = Curve([(0, 0), (.2, .007), (.4, .031), (.55, .068), (.68, .124), (.80, .205), (.95, .335)])
        s._seams()

    # ---- form ------------------------------------------------------------
    def tail(s, x, y):
        plate = .018 * (1 - step(np.abs(x), .300, .385)) * step(y, .528, .562) * (1 - step(y, .682, .712))
        shelf = .020 * step(y, .500, .528)
        return s._tail(y) - s._tuck(x) - plate - shelf

    def edge_top(s, P): return .046
    def edge_hatch(s, P): return .060
    def edge_pillar(s, P): return .050
    def edge_roof(s, P): return .080 - .025 * step(P[:, 2], -.3, .6)
    def haunch(s, P): return .012 + .024 * step(P[:, 2], .85, 1.40)

    def hem(s, P, Q):
        return np.abs(P[:, 0]) - s.hem_plan(np.clip(P[:, 2], -1.1, 2.4))

    lamp_line = [(.376, .7165), (.50, .7240), (.65, .7335), (.80, .7440), (.93, .7530), (1.030, .7585), (1.058, .7510), (1.032, .716), (.970, .678), (.88, .648), (.76, .631), (.60, .627), (.46, .636), (.366, .652)]
    grille_line = [(0, .7265), (.29, .7250), (.350, .7140), (.336, .640), (.300, .604), (0, .598)]

    def _tail_seams(s):
        s.lip = Curve([(0, .7405), (.3, .7385), (.40, .7300), (.55, .7395), (.70, .7490), (.85, .7600), (1.0, .7690), (1.15, .7760)])
        s.wing_low = Curve([(0, .68), (.60, .68), (.75, .665), (.90, .648), (1.0, .622), (1.12, .600), (1.3, .594), (1.45, .594), (1.6, .42), (1.75, .25), (2.3, .25)])
        s.header = Curve([(0, -.205), (.2, -.200), (.4, -.178), (.55, -.140), (.7, -.075)])
        s.header_r = Curve([(0, .942), (.2, .936), (.4, .914), (.55, .884), (.65, .853), (.8, .80)])
        s.foot_r = Curve([(0, 1.592), (.2, 1.585), (.4, 1.561), (.55, 1.524), (.68, 1.474), (.8, 1.41)])
        s.hem_plan = Curve([(-1.0, .722), (-.75, .706), (-.5, .677), (-.3, .646), (-.1, .612), (.2, .596), (.6, .596), (.95, .606), (1.2, .624), (1.5, .648), (1.7, .656), (2.0, .654), (2.4, .646)])
        s.r_pocket = Region(soft(rounded([(.515, .472), (.79, .502), (.868, .474), (.836, .352), (.778, .316), (.550, .304), (.492, .332)], .026, 8), .008))
        # The daylight of the frameless doors ends in a pillar that leans with the rear screen.
        low = [(z, float(s.belt(z)) + .0125) for z in np.linspace(-.52, 1.052, 13)]
        low[0] = (-.585, float(s.belt(-.585)) + .0125)
        top = [(1.018, 1.000), (.960, 1.086), (.880, 1.162), (.790, 1.212), (.60, 1.238), (.3, 1.246), (.08, 1.232), (-.08, 1.196), (-.21, 1.134), (-.40, 1.022)]
        s.r_light = Region(soft(rounded(low + top, [.004] + [.025] * (len(low + top) - 1), 6), .008))
        s._edge = np.array(sorted(top))
        a = np.radians
        s.front_door = spline([(-.640, float(s.belt(-.64)) - .013), (-.682, .735), (-.700, .57), (-.693, .42), (-.678, s.sill_y)], 8)
        s.middle_door = spline([(.400, float(s.belt(.40)) + .001), (.391, .74), (.373, .54), (.362, s.sill_y)], 8)
        ring = [(s.rear + .468 * np.cos(a(t)), s.r + .468 * np.sin(a(t))) for t in (123, 134, 145, 156)]
        s.rear_door = spline([(1.088, float(s.belt(1.088)) + .011), (1.092, .815)] + ring + [(.850, .402), (.836, s.sill_y)], 8)
        belt = [(z, float(s.belt(z)) - .010) for z in np.linspace(-.64, 1.08, 12)]
        pts = lambda c: [tuple(p) for p in c]
        s.r_door1 = Region(pts(s.front_door) + pts(s.middle_door)[::-1] + [q for q in belt if -.60 < q[0] < .38][::-1])
        s.r_door2 = Region(pts(s.middle_door) + pts(s.rear_door)[::-1] + [q for q in belt if .42 < q[0] < 1.06][::-1])
        # One band crosses the tail; the lid of the boot takes the middle of it and a share of each lamp.
        band = [(0, .754), (.350, .752), (.400, .716), (.47, .700), (.60, .700), (.72, .714), (.800, .748), (.824, .802), (.806, .856), (.74, .878), (.60, .876), (.46, .870), (.392, .858), (.350, .846), (0, .848)]
        s.r_tail = Region(mirrored(rounded(band, [0, .03, .03, 0, 0, .03, .03, .02, .02, .02, 0, 0, .02, .02, 0], 6)))
        s.r_gate = Region(mirrored(rounded([(0, .524), (.520, .524), (.592, .530), (.618, .60), (.640, .72), (.654, .86), (.654, 1.3), (0, 1.3)], [0, 0, .045, 0, 0, 0, 0, 0], 6)))
        s.rear_line = Curve([(0, .516), (.5, .516), (.8, .518), (1.1, .524), (1.5, .530)])

    def fields(s):
        if hasattr(s, '_f'):
            return s._f
        f = super().fields()
        gate = lambda P, Q: np.where(P[:, 2] > 1.9, s.r_gate(P[:, :2]), -.5)
        f.boot = inside(f.hem, lambda P, Q: s.foot_r(np.abs(P[:, 0])) + .050 - P[:, 2], gate, lambda P, Q: .60 - np.where(P[:, 2] > 1.9, .70, P[:, 1]))
        return f

    # ---- for the game ---------------------------------------------------------------
    roof_end = .95
    lip_half = .598
    badge_r = .800, .078, .0065
    label = .458, .578
    tank = 1.742, .800

    def low_light(s, z):
        return s.belt(z) + .0305

    def high_light(s, z):
        return np.interp(z, s._edge[:, 0], s._edge[:, 1]) - .018

    def corner(s, v, tail):
        z = np.full_like(v, 1.2 if tail else -.5)
        for _ in range(60):
            y = s.belt(z) + .004 + v * (s.eaves(z) - s.belt(z) - .004)
            x = s.glass(z, y)
            z = .5 * z + .5 * (s.hatch(x, y) if tail else s.screen(x, y))
        return z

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
            rise = (s._roof(edge[-1, 2]) - s._crown(0) - .045 - yc[-1]) * v ** 2
            y = yc + (1 - X[:, None] ** 2) * rise
            out[name] = s.ray(np.stack([x, y, np.full_like(x, .30)], -1), (0, 0, way), 1.9, s.cabin).reshape(nx, nv, 3)
        u = np.linspace(0, 1, nu)
        w, zc = side[:, -1, 0], side[:, -1, 2]
        x = X[:, None] * w
        z = zc + (2 * u - 1) * (1 - X[:, None] ** 2) * .05
        out['roof'] = s.ray(np.stack([x, np.full_like(x, .95), z], -1), (0, 1, 0), .9).reshape(nx, nu, 3)
        zs = np.linspace(-1.3, 2.3, 61)
        out['sill'] = np.stack([zs, s.belt(zs) + .004], 1)

        def share(z, y):
            v1 = (y - s.belt(z) - .004) / (s.eaves(z) - s.belt(z) - .004)
            a, d = np.interp(v1, v, zA), np.interp(v1, v, zD)
            return np.stack([(z - a) / (d - a), v1], -1)
        rows, line = [], np.linspace(-.8, 1.4, 1600)
        for t in np.linspace(0, 1, 13):
            h = lambda z: s.low_light(z) * (1 - t) + s.high_light(z) * t
            within = line[s.r_light(np.stack([line, h(line)], 1)) < -.0165]
            z = within.min() + (within.max() - within.min()) * np.linspace(0, 1, 25)
            rows.append(share(z, h(z)))
        out['window'] = np.array(rows).transpose(1, 0, 2)
        for name in ('front', 'back'):
            face, table = out[name], []
            for a in np.linspace(0, 1, 9):
                col = []
                for t in np.linspace(0, 1, 9):
                    vv = (.055 + .87 * t) if name == 'front' else (.075 + .83 * t)
                    P = np.array([[np.interp(vv, v, face[-1, :, k]) for k in range(3)]])
                    half = float(np.abs(P[0, 0]) + s.hem_at(P)) - .030
                    col.append([a * half / np.interp(vv, v, face[-1, :, 0]), vv])
                table.append(col)
            out['pane ' + name] = np.array(table)
        return out

    def measure(s):
        E, R = s.E, s.R
        at = lambda patch, q, y, lift: [round(float(v), 4) for v in s.on(patch, [[q, y]], lift)[0][0]]
        back = round(float(s.pipe_at(.570)[0][2]) + .020, 4)
        return {'length': s.length, 'width': s.width, 'height': s.height_, 'front': s.front, 'rear': s.rear, 'r': s.r, 'saloon': True, 'wiper': False,
                'belt': .882, 'gutter': .668, 'cowl': -.770, 'deck': 1.545, 'roofF': -.140, 'roofR': .885, 'pillar': .395,
                'posts': [[.036, .395, -.030]],
                'headlamp': at(E, .650, .684, .05), 'taillamp': at(R, .668, .792, .05), 'pipes': [[.570, .258, back]], 'pair': [[.517, .258, back], [.627, .258, back]], 'pipe': .042,
                'wings': tune.places(s),
                'plates': [[0, .521, round(float(s.on(E, [[0, .521]])[0][0, 2]) - .006, 4)], [0, .612, round(float(s.on(R, [[0, .612]])[0][0, 2]) + .012, 4)]]}

    # ---- sheets ----------------------------------------------------------------------
    def swing(s, z, a0, a1):
        """The side net in one with the corner of the tail: past z 1.80 the rays turn rearwards.
        Rays that stay in planes of z graze the corner below the lamps, and the net tears there."""
        def ray(Q):
            z, a = Q[:, 0], Q[:, 1]
            b = np.maximum(z - 1.80, 0) / .46
            O = np.stack([np.full_like(z, .40), np.full_like(z, .60), np.minimum(z, 1.80)], 1)
            return O, np.stack([np.cos(a) * np.cos(b), np.sin(a), np.cos(a) * np.sin(b)], 1), 1.2
        g = .036 / s.fine
        return Patch(s.shell, ray, flip=True).lattice(z, np.arange(a0, a1 + g, g / .52)).drop_bad()

    def do_side(s):
        # Screen pillar, roof rail, rear pillar and quarter in one pressing.
        f, g = s.fields(), .038 / s.fine
        body = inside(beside(f.arch, f.tail, f.door1, f.door2, f.light, f.sash, f.lid, f.boot), meet(lambda P, Q: -f.hem(P, Q), lambda P, Q: s.foot_r(np.abs(P[:, 0])) + .050 - P[:, 2]),
                      meet(lambda P, Q: s.sail(P) - P[:, 1], lambda P, Q: .70 - P[:, 2]), meet(less(f.bumper_r), lambda P, Q: P[:, 2] - s.rear),
                      lambda P, Q: s.sill_y - P[:, 1], lambda P, Q: -.76 - P[:, 2])
        return [('side', 'side', panel(s.swing(graded((-.80, g * .7), (.0, g), (1.80, g), (1.84, g * .7), (2.42, g * .7)), -.72, 1.46), body, fine=2.5))]

    def do_roof(s):
        f, g = s.fields(), .030 / s.fine
        roof = inside(f.hem, lambda P, Q: s.header(np.abs(P[:, 0])) + .006 - P[:, 2], lambda P, Q: P[:, 2] - s.header_r(np.abs(P[:, 0])) + .006)
        out = [('roof', 'top', panel(s.lid(s.shell).lattice(np.arange(0, .68, g * 1.5), np.arange(-.24, 1.00, g * 1.8)).drop_bad(), roof, fine=1.9))]
        # A rubber bead lies in the ditch beside the roof.
        z = np.linspace(-.075, .835, 40)
        C, N = s.on(s.lid(s.shell), np.stack([s.hem_plan(z), z], 1), -.0012)
        out.append(('ditch', 'trim', rail(C, np.cross(tangent(C), N), N, rounded_box(.0085, .006, .0022, 2))))
        return out

    def over(s, d, y0=.60, z1=1.95):
        """(x, t): over the lid of the boot and down its face; t is z as far as z1."""
        def ray(Q):
            x, t = Q[:, 0], Q[:, 1]
            a = np.maximum(t - z1, 0) / .32
            return np.stack([x, np.full_like(x, y0), np.minimum(t, z1)], 1), np.stack([0 * x, np.cos(a), np.sin(a)], 1), 1.0
        return Patch(d, ray, flip=True)

    def do_boot(s):
        """The lid of the boot, over the edge and down to the bumper in one."""
        f, g = s.fields(), .032 / s.fine
        net = s.over(s.shell).lattice(np.arange(0, .74, g), graded((1.44, g), (1.92, g), (2.16, .014), (2.30, .014), (2.36, g), (2.58, g))).drop_bad()
        out = [('boot', 'top', panel(net, inside(f.boot, beside(f.tail)), radius=.0030, fine=2.0))]
        # Seal between the lid and the rear screen.
        strip = inside(lambda P, Q: P[:, 2] - s.foot_r(np.abs(P[:, 0])) - .0505, lambda P, Q: s.foot_r(np.abs(P[:, 0])) - .004 - P[:, 2], lambda P, Q: np.abs(P[:, 0]) - .652)
        out.append(('boot seal', 'trim', panel(s.lid(s.shell).lattice(np.arange(0, .72, g), np.arange(1.40, 1.70, g * .5)).drop_bad(), strip, gap=0., radius=.002, offset=-.0045, depth=.02, fine=2.6)))
        return out

    def do_back_glass(s):
        f, g = s.fields(), .024 / s.fine
        low, high = (1.730, .845), (.800, 1.410)
        foot = lambda P, Q: P[:, 2] - s.foot_r(np.abs(P[:, 0]))
        top = lambda P, Q: s.header_r(np.abs(P[:, 0])) - P[:, 2]
        pane = inside(lambda P, Q: f.hem(P, Q) + .004, foot, top)
        net = lambda k=1.: s.pane(s.shell, low, high).lattice(np.arange(0, .72, g * 1.4 * k), np.arange(.05, 1.02, g * 1.4 / 1.09 * k)).drop_bad()
        band = lambda k: inside(lambda P, Q: f.hem(P, Q) + .038 - k, lambda P, Q: foot(P, Q) + .036 - k, lambda P, Q: top(P, Q) + .032 - k)
        out = [('frit r', 'gloss', panel(net().near(band(0), -.030, .080), inside(pane, beside(band(0))), gap=.0025, radius=.003, depth=.015, offset=-.001, fine=2.6)),
               ('back glass', 'glass', panel(net(), band(.008), gap=0., radius=1e-5, offset=-.0040, wall=False, fine=2.))]
        up = s.pane(s.shell, low, high)
        for t in np.linspace(.24, .74, 10) if not mesh.LITE else ():
            x = np.linspace(0, s.hem_plan(low[0] + (high[0] - low[0]) * t) - .060, 14)
            C, N = s.on(up, np.stack([x, np.full_like(x, t)], 1), -.0036)
            out.append(('heat wire', 'dark', rail(C, np.cross(tangent(C), N), N, rounded_box(.0022, .0012, .0004, 1))))
        return out

    def do_tow(s):
        return []

    # ---- the lip on the boot -------------------------------------------------------------
    lip_from = 2.085

    def lip_line(s, x):
        return 2.296 - .10 * x * x - .9 * np.maximum(np.abs(x) - .44, 0) ** 2

    def ridge(s, x, z):
        """Height of the lid of the boot and of the lip that ends it."""
        x, z0 = np.minimum(np.abs(x), s.lip_half), s.lip_from
        z = np.asarray(z, float) + 0 * x
        on = np.clip((z - z0) / (s.lip_line(x) - z0), 0, 1)
        return s.top(x, np.minimum(z, 2.16)) + .030 * on ** 1.6

    @property
    def perch(s):
        return 1.930, 2.296, s.ridge

    def do_spoiler(s):
        z0, half = s.lip_from, s.lip_half

        def section(u, v):
            x = half * (2 * u - 1)
            end = np.sqrt(np.maximum(1 - np.abs(2 * u - 1) ** 30, 0))
            ze, lip = s.lip_line(x), .012
            t, b, e = np.clip(v / .46, 0, 1), np.clip((v - .54) / .46, 0, 1), np.clip((v - .46) / .08, 0, 1) * np.pi
            z = np.where(v <= .46, z0 + (ze - z0) * t, np.where(v >= .54, ze + (z0 - ze) * b, ze + lip / 2 * np.sin(e)))
            along = np.clip((z - z0) / (ze - z0), 0, 1)
            top = s.ridge(x, z) + .0010
            deep = lip + .040 * (1 - step(along, .15, 1.)) + .010 * (1 - step(along, 0., .2))
            y = np.where(v <= .46, top, np.where(v >= .54, top - deep, top - lip / 2 + lip / 2 * np.cos(e)))
            mid = top - deep / 2 - .004
            return np.stack([x, mid + (y - mid) * end, z], 1)
        m = grid(lambda u, v: section(.5 + .5 * np.sin(np.pi * (u - .5)), v), 56, 28)
        m = m if (m.N[:, 1] * (m.P[:, 1] - m.P[:, 1].mean())).sum() > 0 else m.flipped()
        x = np.linspace(-.17, .17, 16)
        ze = s.lip_line(x) + .0056
        C = np.stack([x, s.ridge(x, ze) - .0050, ze], 1)
        return [('spoiler whole', 'gloss', m), ('stop whole', 'stop', rail(C, (0, 0, 1), (0, 1, 0), rounded_box(.004, .0080, .0015, 2)))]

    # ---- face ----------------------------------------------------------------------------
    def do_lamps(s):
        """Slim lamps that sweep round the corner: two eyes in a dark house, a small bowl beside them."""
        f = s.fields()
        net = lambda: s.fore((.34, 1.10), (.61, .78), .013)
        out = [('lamp', 'gloss', box(net(), f.lamp, s.way(-1.))), ('lens', 'lens', panel(net(), f.lamp, gap=.0034, radius=.003, depth=.008, offset=.0005, fine=2.))]
        for q, y, r in ((.578, .6785, .0435), (.752, .6885, .0465)):
            c, n = s.spot(-1., q, y, -.024)
            out += s.projector(c, n, r)
        # The main beam: a fluted bowl where the lamp runs out to the grille.
        q0, q1 = .388, .492
        def bowl(u, v):
            a, b = 2 * u - 1, 2 * v - 1
            q = q0 + (q1 - q0) * u
            lo, hi = np.interp(q, [.38, .46, .50], [.6575, .6440, .6410]), np.interp(q, [.38, .50], [.7095, .7165])
            dip = .036 * (1 - np.maximum(np.abs(a), np.abs(b)) ** 2.6) ** .75
            return s.deep(-1., np.stack([q, lo + (hi - lo) * v], 1), -.014 - dip - .0014 * np.abs(np.sin(6 * np.pi * u)))[0]
        out.append(('bowl', 'chrome', facing(grid(bowl, 36, 12), (0, 0, -1))))
        c, n = s.spot(-1., .442, .6795, -.040)
        out += [('bulb', 'light', facing(lathe([(.010, .0005), (.008, .008), (.001, .0125), (-.010, .0135)], c, n, 22), n)),
                ('bulb ring', 'chrome', lathe([(-.012, .0190), (-.003, .0186), (-.001, .0160), (-.010, .0135)], c, n, 26))]
        # The turn signal fills the point of the lamp on the wing.
        def turn(u, v):
            q = .852 + .166 * u
            lo, hi = np.interp(q, [.85, .88, .970, 1.02], [.6580, .6660, .6960, .7240]), np.interp(q, [.85, 1.02], [.7355, .7470])
            rib = (.5 - .5 * np.cos(16 * np.pi * u)) * (1 - (2 * v - 1) ** 4)
            return s.deep(-1., np.stack([q, lo + (hi - lo) * v], 1), -.018 - .0028 * rib - .009 * (2 * v - 1) ** 2)[0]
        out.append(('turn', 'amber', facing(grid(turn, 64, 14), (.6, 0, -1))))
        # Ribs of chrome part the lamps and a bright line runs along the brow and the sill.
        for q, y in ((.5085, (.640, .7180)), (.6660, (.634, .7270)), (.8370, (.648, .7380))):
            C, N = s.deep(-1., np.stack([np.linspace(q - .004, q + .004, 7), np.linspace(*y, 7)], 1), -.026)
            out.append(('fence', 'chrome', rail(C, np.cross(tangent(C), N), N, rounded_box(.0042, .026, .0014, 2))))
        for pts in ([(.388, .7110), (.50, .7180), (.65, .7272), (.80, .7378), (.93, .7468), (1.020, .7520)], [(.385, .6530), (.46, .6420), (.60, .6330), (.76, .6370), (.875, .6535), (.962, .6820), (1.022, .7170)]):
            C, N = s.deep(-1., spline(pts, 5), -.009)
            out.append(('brow', 'chrome', rail(C, np.cross(tangent(C), N), N, rounded_box(.0046, .007, .002, 2))))
        return out

    def do_grille(s):
        """Three wide bars under a wing of chrome that carries the badge."""
        f, E = s.fields(), s.E
        out = [('grille', 'black', well(s.fore((0, .40), (.57, .75), .018), f.grille, gap=.001, depth=.060))]
        half = lambda y: float(np.interp(y, [.598, .604, .640, .714, .725], [.285, .300, .336, .350, .300]))
        for y in (.6205, .6435, .6900, .7110):
            x = np.linspace(-1, 1, 25) * (half(y) - .004)
            C, N = s.on(E, np.stack([np.abs(x), np.full_like(x, y)], 1), -.016)
            C[:, 0] = x
            out.append(('slat whole', 'gloss', rail(C, (0, .25, -.97), (0, .97, .25), rounded_box(.030, .0062, .002, 2))))
            C = C + [0, .0036, -.0142]
            out.append(('slat edge whole', 'chrome', rail(C, (0, .25, -.97), (0, .97, .25), rounded_box(.0030, .0024, .0006, 1))))
        for x in np.arange(.020, .34, .020) if mesh.LITE < 2 else ():
            y = np.linspace(.606, .7215, 60)
            y = y[np.array([half(q) for q in y]) > x + .004]
            C, _ = s.on(E, np.stack([np.full(5, x), np.linspace(y[0], y[-1], 5)], 1), -.034)
            out.append(('upright', 'dark', rail(C, (1, 0, 0), (0, 0, 1), rounded_box(.0024, .012, .0008, 1))))
        ring = mirrored(s.grille_line)
        ring = dense(rounded(ring[np.r_[True, np.linalg.norm(np.diff(ring, axis=0), axis=1) > 1e-6]][:-1], .012, 4), .016)
        C, N = s.on(E, np.stack([np.abs(ring[:, 0]), ring[:, 1]], 1), .0005)
        sign = np.where(ring[:, 0] < 0, -1, 1)
        C[:, 0] *= sign; N[:, 0] *= sign
        T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0))
        out.append(('frame whole', 'chrome', rail(C, np.cross(T, N), N, rounded_box(.0110, .016, .0042, 2), closed=True)))
        # The wing: it rises a little and thins towards the lamps.
        x = np.linspace(-1, 1, 57) * (half(.672) + .001)
        C, N = s.on(E, np.stack([np.abs(x), .6655 + .016 * (np.abs(x) / .34) ** 1.5], 1), -.002)
        C[:, 0] = x
        thick = .55 + 1.25 * np.exp(-(np.abs(x) / .16) ** 2)
        out.append(('bar whole', 'chrome', rail(C, (0, 0, -1), (0, 1, 0), rounded_box(.020, .0125, .0045, 4), scale=np.stack([np.ones(57), thick], 1))))
        return out

    # ---- tail ----------------------------------------------------------------------------
    def do_tail(s):
        """Two rings of light on either side of a gold band."""
        f, R, way = s.fields(), s.R, s.way(1.)
        out = []
        gold = lambda P, Q: np.abs(P[:, 0]) - .372 - .16 * (P[:, 1] - .80)
        out.append(('band', 'accent', panel(s.aft((0, .42), (.73, .87), .022), inside(f.tail, gold), gap=.0020, radius=.0045, depth=.012, offset=.0030, fine=2.)))
        for part, q in ((inside(f.gate, less(gold)), (.34, .62)), (less(f.gate), (.52, .87))):
            net = lambda g=.016: s.aft(q, (.67, .90), g)
            out += [('tail', 'gloss', box(net(), inside(f.tail, part), way, .0020, .052)),
                    ('tail lens', 'red', panel(net(), inside(f.tail, part), gap=.0026, radius=.003, depth=.008, offset=.0010, fine=2.))]
        for q, y, r, lean in ((.478, .788, .0490, .25), (.668, .7950, .0585, .10)):
            c, n = s.spot(1., q, y, -.0165, lean)
            out += [('tail ring', 'lamp-red', lathe([(-.004, r + .0008), (.0045, r + .0030), (.0080, r + .0008), (.0045, r - .0062), (-.004, r - .0050)], c, n, 48)),
                    ('tail cup', 'dark', facing(lathe([(-.026, r * .52), (-.018, r * .70), (-.004, r * .92)], c, n, 44).flipped(), n)),
                    ('stop', 'stop', facing(lathe([(-.006, .0005), (-.008, r * .24), (-.014, r * .42), (-.024, r * .54)], c, n, 36), n)),
                    ('tail eye', 'chrome', lathe([(-.020, r * .54), (-.012, r * .575), (-.011, r * .615), (-.020, r * .65)], c, n, 36))]
            if mesh.LITE < 2:
                # A fine cross of prisms over the brake light.
                side = unit(np.cross((0, 1, 0), n))
                up = np.cross(n, side)
                for k in (-.24, 0., .24):
                    w = np.sqrt(.2025 - k * k) * r
                    out += [('tail ribs', 'red', rail(np.array([c + up * k * r - side * w - n * .003, c + up * k * r + side * w - n * .003]), up, n, rounded_box(.0014, .003, .0004, 1))),
                            ('tail ribs', 'red', rail(np.array([c + side * k * r - up * w - n * .003, c + side * k * r + up * w - n * .003]), side, n, rounded_box(.0014, .003, .0004, 1)))]

        def line(label, mat, pts, lift, w, h=.006):
            C, N = s.deep(1., spline(pts, 4), lift)
            out.append((label, mat, rail(C, np.cross(tangent(C), N), N, rounded_box(w, h, .002, 2))))
        line('amber', 'amber', [(.7420, .7420), (.7700, .7620), (.7900, .7980), (.7800, .8360), (.7560, .8560)], -.014, .0110)
        line('back lamp', 'light', [(.440, .7200), (.480, .7170), (.530, .7175)], -.014, .0090)
        ribs = []
        for q in np.arange(.392, .816, .0116) if mesh.LITE < 2 else ():
            y = np.linspace(.69, .89, 81)
            y = y[s.r_tail(np.stack([np.full_like(y, q), y], 1)) < -.008]
            if len(y) > 6 and abs(q - .572) > .012:
                C, N = s.deep(1., np.stack([np.full(3, q), [y[0], y.mean(), y[-1]]], 1), -.044)
                ribs.append(rail(C, np.cross(tangent(C), N), N, circle(.0034, 5), crease=20))
        out.append(('tail ribs', 'dark', join(ribs)))
        q = np.linspace(0, .312, 14)
        C, N = s.on(R, np.stack([q, np.full_like(q, .7330)], 1), .006)
        out.append(('plate bar', 'chrome', rail(C, np.cross(tangent(C), N), N, rounded_box(.015, .020, .006, 3))))
        return out

    # ---- lining ----------------------------------------------------------------------------
    def do_backing(s):
        f = s.fields()
        clear = beside(f.arch, lambda P, Q: f.light(P, Q) + .012)
        lamp = lambda P, Q: .045 - f.lamp(P, Q)
        side = s.fan((-2.10, 2.22), -.78, 1.40, 2.2).keep(inside(clear, lambda P, Q: np.where(P[:, 2] < s.foot_r(np.abs(P[:, 0])) + .06, -f.hem(P, Q) - .012, -1.), lamp, beside(f.tail, f.pocket),
                                                                  lambda P, Q: np.where(P[:, 1] > .92, -1., s.bonnet(P[:, 2]) - .03 - np.abs(P[:, 0])) * (P[:, 2] < -.7)))
        front = s.fore((0, 1.30), (.16, .73), .034).keep(inside(beside(f.arch, f.grille, f.intake, f.pocket), lamp))
        back = s.aft((0, 1.30), (.18, .90), .05).keep(beside(f.arch, f.tail, lambda P, Q: np.max([P[:, 1] - .30, np.abs(P[:, 0]) - .70], 0)))
        lid = s.lid(s.shell).lattice(np.arange(0, .82, .07), np.arange(-2.22, -.80, .07)).drop_bad().keep(inside(lambda P, Q: f.edge(P, Q) - .010, lambda P, Q: .012 - f.lip(P, Q), lamp))
        boot = s.lid(s.shell).lattice(np.arange(0, .82, .06), np.arange(1.66, 2.22, .06)).drop_bad()
        top = s.lid(s.shell).lattice(np.arange(.40, .70, .05), np.arange(-.16, .92, .07)).drop_bad().keep(lambda P, Q: f.hem(P, Q) - .022)
        out = []
        for m in (side, front, back, lid, boot, top):
            m = m.surface(-.018)
            # Its large faces would cut through the paint where the body folds inwards.
            T = m.P[m.F]
            m.F = m.F[np.max([s.shell(q) for q in (T.mean(1), (T[:, 0] + T[:, 1]) / 2, (T[:, 1] + T[:, 2]) / 2, (T[:, 2] + T[:, 0]) / 2)], 0) < -.010]
            out.append(('backing', 'black', m))
        return out
