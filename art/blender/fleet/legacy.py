"""What the two Legacys share: how their panels are cut and every part that is bolted on.
The shape itself, and where the seams of the tail run, is each car's own (legacy01.py, legacy03.py)."""
import numpy as np
from surf import *
from mesh import *
from body import *
from comb import panel
import mesh
import tune

ZF, ZR = -1.60, 1.47      # the nose and the tail turn about these


def far(region, on, axes):
    """A region that only exists where on(P) holds."""
    def f(P, Q):
        m = on(P)
        out = np.full(len(P), .5)
        if m.any():
            out[m] = region(axes(P[m]))
        return out
    return f


def box(cut, f, way, gap=.0022, depth=.066, top=-.002):
    """A well whose walls and floor go straight in along way(points), however the skin above it turns."""
    trim(cut, f, -gap)
    N = normals(cut.patch.d, cut.P)
    D = way(cut.P)
    E = boundary(cut.F)
    v = cut.value(f, P=cut.P)
    E = E[np.abs(v[E] + gap).max(1) < 3e-4]
    ids, inv = np.unique(E.ravel(), return_inverse=True)
    inv, m = inv.reshape(-1, 2), len(ids)
    G, _ = slide(cut.patch.d, cut.P[ids], N[ids], f, cut.Q[ids])
    W = np.vstack([cut.P[ids] + N[ids] * top, cut.P[ids] - D[ids] * depth])
    a, b = inv[:, 0], inv[:, 1]
    return join([Mesh(cut.P - D * depth, D, cut.F, np.full(len(cut.P), .5)),
                 Mesh(W, np.vstack([-G, -G]), np.vstack([np.stack([a, b, a + m], 1), np.stack([b, b + m, a + m], 1)]), np.r_[np.full(m, .9), np.full(m, .35)])])


def outside(m):
    """A closed piece whose skin looks out, whichever way it was turned."""
    return m if ((m.P - m.P.mean(0)) * m.N).sum() > 0 else m.flipped()


def atlas(x, y):
    return np.stack([x / 2048, 1 - y / 1024], 1)


class Legacy(Body):
    arch = .360
    flare = (.055, .060)
    flare_to = (.585, .600)
    fine = 1.
    leave_out = {0: (), 1: ('wipers', 'pins'), 2: ('wipers', 'pins', 'backing', 'under', 'handles')}
    grips, grip_y = ((.196, .360), (.818, .976)), (.775, .786)
    glass_f = (-.955, .905), (-.115, 1.410)      # the plane the screen lies about
    foot_y = .950                                # where the screen begins on the centre line
    sill_y = .300                                # the doors end here
    belt_end = 1.014                             # and the rubber under their windows here
    press = .0115, .046, .11                     # the line along the shoulder: how proud, how wide above and below
    brow = -2.200                                # where the lamps of the rally car stand on the bonnet
    scoops = (.232, .052, -1.640, .500), (.292, .092, -1.700, .640)      # half width, height, front, length: street and turbo

    def names(s):
        return [k[3:] for k in dir(type(s)) if k.startswith('do_')]

    # ---- form ------------------------------------------------------------
    def flares(s, z, y):
        """Blisters over the wheels: short towards the doors, long towards the bumpers."""
        out = 0
        for axle, h, to, way in zip((s.front, s.rear), s.flare, s.flare_to, (-1, 1)):
            d = s.wheel(z, y, axle)
            to = to + .16 * step(way * (z - axle) / np.maximum(d, .05), -.2, .9)
            out = out + h * (1 - step(d, s.arch + .035, to))
        return out

    def side(s, z, y):
        f = s.flares(z, y)
        calm = 1 - f / .060
        line = s._line(z)
        crease = s.press[0] * crest(y, line, *s.press[1:]) * step(z, -2.05, -1.7) * (1 - step(z, 2.0, 2.25)) * calm
        between = step(z, -1.02, -.72) * (1 - step(z, .68, .98))
        hollow = .0075 * bump(y, line - .088, .060) * between
        skirt = .017 * (1 - step(y, .275, .345)) * between
        cup = sum(.014 * bump(z, (a + b) / 2, .066) * bump(y, c, .025) for (a, b), c in zip(s.grips, s.grip_y))
        return s._side(z, y) + f + crease - hollow + skirt - cup

    def top(s, x, z):
        # Two pressed lines run together from the pillars to the grille.
        at = .345 + .185 * step(z, -2.35, -.85)
        ridge = .011 * crest(x, at, .070, .20) * step(z, -2.36, -1.95) * (1 - step(z, -1.25, -.85))
        return s._top(z, x) + ridge

    def nose(s, x, y):
        # The bumper stands proud of the lamps and the grille.
        shelf = .015 * step(y, .546, .580)
        return s._nose(y) + s._sweep(x) * s._wrap(y) + shelf

    def glass(s, z, y): return s._glass(z) - s._lean(y - s.belt(z))
    def roof(s, x, z): return s._roof(z) - s._crown(x)
    def screen(s, x, y): return s._screen(y) + s._bow(x)
    def hatch(s, x, y): return s._hatch(y) - s._round(x)
    def edge_top(s, P): return .052
    def edge_nose(s, P): return .15
    def edge_tail(s, P): return .115
    def edge_roof(s, P): return .085 - .035 * step(P[:, 2], -.3, .7)
    def edge_hatch(s, P): return .075

    # ---- seams -------------------------------------------------------------
    def turn(s, P, sign, z0, x0=.35):
        """How far round the nose or the tail a point lies: the q of end()."""
        x = np.abs(P[:, 0])
        return np.minimum(x, x0) + .62 * np.arctan2(np.maximum(x - x0, 0), sign * (P[:, 2] - z0))

    @property
    def E(s): return s.end(s.shell, -1., ZF)
    @property
    def R(s): return s.end(s.shell, 1., ZR)

    lamp_line = [(.398, .7375), (.55, .7420), (.70, .7475), (.85, .7525), (.955, .7550), (.988, .7480), (.965, .710), (.905, .660), (.82, .626), (.70, .606), (.52, .600), (.354, .604)]
    grille_line = [(0, .7385), (.30, .7385), (.366, .7355), (.322, .612), (.298, .596), (0, .592)]

    def _seams(s):
        s.lip = Curve([(0, .7525), (.3, .7520), (.40, .7495), (.55, .7520), (.70, .7575), (.85, .7625), (1.1, .7720)])
        s.bonnet = Curve([(-2.5, .55), (-2.2, .625), (-2.0, .672), (-1.8, .702), (-1.55, .722), (-1.3, .735), (-1.0, .745), (-.6, .748)])
        s.cowl = Curve([(0, -1.005), (.3, -.985), (.5, -.935), (.65, -.865), (.76, -.785), (.9, -.66)])
        s.header = Curve([(0, -.182), (.2, -.178), (.4, -.158), (.55, -.122), (.7, -.06)])
        s.wing_low = Curve([(0, .70), (.55, .70), (.70, .680), (.84, .655), (.98, .612), (1.12, .594), (1.3, .594), (1.45, .594), (1.6, .42), (1.75, .25), (2.3, .25)])
        s.r_lamp = Region(soft(rounded(s.lamp_line, .014, 5), .006))
        s.r_grille = Region(mirrored(rounded(s.grille_line, [0, 0, .010, .016, 0, 0], 5)))
        s.r_intake = Region(mirrored(rounded([(0, .450), (.385, .450), (.424, .436), (.398, .322), (.366, .304), (0, .302)], [0, .02, .02, .03, .02, 0], 5)))
        s.r_pocket = Region(soft(rounded([(.505, .474), (.755, .486), (.836, .462), (.818, .352), (.775, .318), (.545, .306), (.480, .336)], .030, 8), .008))
        a = np.radians
        s.front_door = spline([(-.655, .885), (-.692, .76), (-.710, .58), (-.702, .42), (-.688, s.sill_y)], 8)
        s.middle_door = spline([(.398, .915), (.389, .76), (.371, .55), (.360, s.sill_y)], 8)
        ring = [(s.rear + .468 * np.cos(a(t)), s.r + .468 * np.sin(a(t))) for t in (123, 134, 145, 156)]
        s.rear_door = spline([(1.036, .936), (1.058, .835)] + ring + [(.822, .402), (.808, s.sill_y)], 8)
        belt = [(z, float(s.belt(z)) - .010) for z in np.linspace(-.65, 1.03, 12)]
        pts = lambda c: [tuple(p) for p in c]
        s.r_door1 = Region(pts(s.front_door) + pts(s.middle_door)[::-1] + [q for q in belt if -.62 < q[0] < .38][::-1])
        s.r_door2 = Region(pts(s.middle_door) + pts(s.rear_door)[::-1] + [q for q in belt if .42 < q[0] < 1.01][::-1])
        s._tail_seams()

    def fields(s):
        """Every seam as a signed distance, negative inside the part."""
        if hasattr(s, '_f'):
            return s._f
        zy, xy = (lambda P: P[:, (2, 1)]), (lambda P: P[:, :2])
        nose = lambda P: np.stack([s.turn(P, -1., ZF), P[:, 1]], 1)
        rear = lambda P: np.stack([s.turn(P, 1., ZR), P[:, 1]], 1)
        ahead, behind, every = (lambda P: P[:, 2] < -1.6), (lambda P: P[:, 2] > 1.7), (lambda P: np.ones(len(P), bool))
        f = s._f = type('F', (), {})()
        f.lamp, f.pocket = far(s.r_lamp, ahead, nose), far(s.r_pocket, ahead, nose)
        f.grille, f.intake = far(s.r_grille, ahead, xy), far(s.r_intake, ahead, xy)
        f.tail, f.gate = far(s.r_tail, behind, rear), far(s.r_gate, behind, xy)
        f.door1, f.door2, f.light = far(s.r_door1, every, zy), far(s.r_door2, every, zy), far(s.r_light, every, zy)
        if hasattr(s, 'r_quarter'):
            f.quarter = far(s.r_quarter, every, zy)
        f.arch = lambda P, Q: np.minimum(s.wheel(P[:, 2], P[:, 1], s.front), s.wheel(P[:, 2], P[:, 1], s.rear)) - s.arch
        f.sash = inside(lambda P, Q: P[:, 1] - s.belt(P[:, 2]) - .011, lambda P, Q: s.belt(P[:, 2]) - .008 - P[:, 1], lambda P, Q: -.600 - P[:, 2], lambda P, Q: P[:, 2] - s.belt_end)
        f.hem = s.hem
        f.lip = lambda P, Q: P[:, 1] - s.lip(s.turn(P, -1., ZF))
        f.edge = lambda P, Q: np.abs(P[:, 0]) - s.bonnet(P[:, 2])
        f.lid = inside(f.edge, lambda P, Q: -f.lip(P, Q), lambda P, Q: P[:, 2] - s.cowl(np.abs(P[:, 0])))
        # The wing: beside the bonnet and above the seam of the bumper.
        f.wing = inside(less(f.edge), lambda P, Q: s.wing_low(s.turn(P, -1., ZF)) - P[:, 1])
        f.bumper_r = lambda P, Q: P[:, 1] - s.rear_line(s.turn(P, 1., ZR))
        return f

    def hem(s, P, Q):
        """How far outside the edge of the screens and the roof panel a point lies."""
        w = step(P[:, 2], 1.85, 2.05)
        return np.abs(P[:, 0]) - (s.hem_plan(np.clip(P[:, 2], -1.1, 2.0)) * (1 - w) + s.hem_rear(np.clip(P[:, 1], .5, 1.42)) * w)

    def skirt(s, P):
        """The line above which the car is painted."""
        z = P[:, 2]
        return .238 + .107 * step(z, 1.72, 2.05) + .012 * step(-z, 1.75, 2.1)

    def sail(s, P):
        """Foot of the screen pillar."""
        return s.belt(P[:, 2]) + .004

    # ---- for the game --------------------------------------------------------
    def hem_at(s, P):
        return -s.hem(P, None)

    # ---- painted sheets --------------------------------------------------------
    def fan(s, z, a0, a1, k=1.):
        """The side of the car as a net: z may be a number pair or a list."""
        g = .036 * k / s.fine
        z = np.arange(z[0], z[1] + g, g) if len(z) == 2 else z
        return s.flank(s.shell).lattice(z, np.arange(a0, a1 + g, g / .52)).drop_bad()

    def fore(s, q, y, g=.034):
        g = g / s.fine
        return s.E.lattice(np.arange(q[0], q[1] + g, g), y if len(y) > 2 else np.arange(y[0], y[1] + g, g)).drop_bad()

    def aft(s, q, y, g=.034):
        g = g / s.fine
        return s.R.lattice(np.arange(q[0], q[1] + g, g), y if len(y) > 2 else np.arange(y[0], y[1] + g, g)).drop_bad()

    def do_bonnet(s):
        g = .036 / s.fine
        net = s.lid(s.shell).lattice(np.arange(0, .84, g), graded((-2.345, .007), (-2.27, .013), (-2.12, g), (-.64, g))).drop_bad()
        return [('bonnet', 'top', panel(net, s.fields().lid, radius=.0032, fine=1.8))]

    def do_wing(s):
        f, g = s.fields(), .036 / s.fine
        wing = inside(beside(f.arch, f.lamp, f.door1), f.wing, lambda P, Q: s.sill_y - P[:, 1],
                      meet(lambda P, Q: P[:, 2] + .76, lambda P, Q: P[:, 1] - s.sail(P)), lambda P, Q: P[:, 2] + .60)
        return [('wing', 'side', panel(s.fan(graded((-2.22, .010), (-1.95, .020), (-1.75, g), (-.58, g)), -.72, 1.0), wing, fine=2.3))]

    def do_door1(s):
        return [('door 1', 'side', panel(s.fan((-.74, .43), -.72, .75, 1.4), s.fields().door1, fine=2.2))]

    def do_door2(s):
        return [('door 2', 'side', panel(s.fan((.33, 1.10), -.72, .80, 1.3), s.fields().door2, fine=2.2))]

    def do_sill(s):
        f = s.fields()
        sill = inside(beside(f.arch), lambda P, Q: P[:, 1] - s.sill_y, lambda P, Q: s.skirt(P) - P[:, 1], lambda P, Q: s.front - P[:, 2], lambda P, Q: P[:, 2] - s.rear)
        return [('sill', 'side', panel(s.fan((-1.04, .97), -.86, -.40, 1.2), sill, fine=2.8))]

    def do_roof(s):
        f, g = s.fields(), .030 / s.fine
        roof = inside(f.hem, lambda P, Q: s.header(np.abs(P[:, 0])) + .006 - P[:, 2], lambda P, Q: P[:, 2] - s.roof_end)
        return [('roof', 'top', panel(s.lid(s.shell).lattice(np.arange(0, .68, g * 1.5), np.arange(-.22, s.roof_end + .08, g * 1.8)).drop_bad(), roof, fine=1.9))]

    def do_bumper_f(s):
        f = s.fields()
        front = inside(beside(f.arch, f.lamp, f.grille, f.intake, f.pocket), f.lip, less(f.wing), lambda P, Q: s.skirt(P) - P[:, 1])
        return [('bumper f', 'side', panel(s.fore((0, 1.36), graded((.20, .034), (.50, .024), (.540, .0060), (.585, .0060), (.62, .024), (.80, .030))), front, fine=1.9))]

    def do_bumper_r(s):
        f = s.fields()
        back = inside(beside(f.arch), f.bumper_r, lambda P, Q: s.skirt(P) - P[:, 1], lambda P, Q: 1.45 - P[:, 2])
        return [('bumper r', 'side', panel(s.aft((0, 1.36), graded((.20, .034), (.44, .026), (.495, .0055), (.532, .0055), (.57, .010))), back, fine=1.9))]

    # ---- arches and the black below -------------------------------------------------
    def do_lips(s):
        """A rolled bead round every arch."""
        out, side = [], s.wall(s.shell)
        for axle in (s.front, s.rear):
            low = np.linspace(.172, s.r, 7)[:-1]
            a = np.linspace(np.pi, 0, 37)
            R = s.arch + .0025
            z = np.r_[np.full(6, axle - R), axle + R * np.cos(a), np.full(6, axle + R)]
            y = np.r_[low, s.r + R * np.sin(a), low[::-1]]
            C, _ = s.on(side, np.stack([z, y], 1))
            out_ = np.stack([0 * z, np.maximum(y - s.r, 0), z - axle], 1)
            A = unit(out_)
            C[:, 0] += -.017
            out.append(('arch lip', 'side', rail(C, A, (1, 0, 0), rounded_box(.0125, .040, .0045, 2))))
        return out

    def do_clad(s):
        f = s.fields()
        low = inside(beside(f.arch), lambda P, Q: P[:, 1] - s.skirt(P), lambda P, Q: .152 - P[:, 1], lambda P, Q: s.front - P[:, 2], lambda P, Q: P[:, 2] - s.rear)
        out = [('blade', 'gloss', panel(s.fan((-1.04, .97), -.95, -.62, .8), low, gap=.001, radius=.004, depth=.040, offset=.006, fine=6.4))]
        z = np.linspace(-.985, .915, 44)
        C = np.stack([s.side(z, np.full_like(z, .158)) + .010, np.full_like(z, .154), z], 1)
        out.append(('sill line', 'accent', rail(C, (1, 0, 0), (0, 1, 0), rounded_box(.0045, .0070, .0015, 2))))
        # Two winglets carry the blade to the rear arch.
        return out

    def do_liners(s):
        out = []
        for axle in (s.front, s.rear):
            def bowl(u, v):
                a = np.radians(-38 + 256 * u)
                z, y = axle - np.cos(a) * (s.arch + .004), s.r + np.sin(a) * (s.arch + .004)
                x = np.minimum(s.side(z, np.maximum(y, .16)) - .030, .88) * (1 - v) + .48 * v
                return np.stack([x, y, z], 1)
            m = grid(bowl, 40, 3)
            c = np.array([0, s.r, axle])
            m = m if ((c - m.P)[:, 1:] * m.N[:, 1:]).sum() > 0 else m.flipped()
            disc = lathe([(0, .02), (0, s.arch + .004)], (.48, s.r, axle), n=32)
            out += [('liner', 'black', m), ('liner', 'black', facing(disc, (1, 0, 0)))]
        return out

    # ---- glass --------------------------------------------------------------------
    def post(s, P):
        return .395 - .075 * (P[:, 1] - .92)

    def do_light(s):
        f = s.fields()
        def panes(k):
            edge = lambda P, Q: f.light(P, Q) + .0115 - k
            return [inside(edge, lambda P, Q: P[:, 2] - s.post(P) + .013 - k), inside(edge, lambda P, Q: s.post(P) + .013 - k - P[:, 2])]
        net = lambda a, b: s.fan((a, b), .55, 1.42, 1.5)
        frame = s.fan((-.62, s.belt_end + .046), .55, 1.42, 1.5).near(lambda P, Q: np.where(np.abs(P[:, 2] - s.post(P)) < .05, -.01, f.light(P, Q)), -.030, .015)
        bars = meet(lambda P, Q: -f.light(P, Q) - .0115, lambda P, Q: np.abs(P[:, 2] - s.post(P)) - .013)
        out = [('sash', 'gloss', panel(frame, inside(f.light, bars), gap=.0012, radius=.0025, depth=.02, offset=-.001, fine=6.4))]
        for p, (a, b) in zip(panes(.006), ((-.60, .44), (.34, s.belt_end + .046))):
            out.append(('pane', 'glass', panel(net(a, b), p, gap=0., radius=1e-5, offset=-.0036, wall=False, fine=4.)))
        # A rubber along the foot of the windows bridges the fold between door and glass.
        def strip(u, v):
            z0, z1 = -.600, s.belt_end - .001
            z = z0 + (z1 - z0) * u
            foot, w = s.wall(s.shell, .40), np.minimum(np.minimum(u, 1 - u) * (z1 - z0) / .012, 1)
            y = s.belt(z) + .0015
            low, high = s.on(foot, np.stack([z, y - .0085], 1))[0], s.on(foot, np.stack([z, y + .0085], 1))[0]
            N = unit(np.cross([0, 0, 1.], high - low))
            N = N * np.sign(N[:, :1])
            a = (v * 2 - 1) * 1.28
            across, lift = np.sin(a) / np.sin(1.28), (np.cos(a) - np.cos(1.28)) / (1 - np.cos(1.28))
            rise = np.sqrt(np.clip(1 - (1 - w) ** 2, 0, 1))
            return (low + high) / 2 + (high - low) / 2 * across[:, None] + N * (-.006 + .0125 * lift ** .8 * rise)[:, None]
        out.append(('belt', 'gloss', facing(grid(lambda u, v: strip(.5 - .5 * np.cos(np.pi * u) * (1.3 - .3 * np.cos(np.pi * u) ** 2), v), 72, 8), (1, 0, 0))))
        return out + s.rear_light()

    def rear_light(s):
        return []

    def do_screen(s):
        f, g = s.fields(), .024 / s.fine
        foot = lambda P, Q: s.screen(np.abs(P[:, 0]), s.foot_y) - P[:, 2]
        top = lambda P, Q: P[:, 2] - s.header(np.abs(P[:, 0]))
        net = lambda k=1.: s.pane(s.shell, *s.glass_f).lattice(np.arange(0, .80, g * 1.6 * k), np.arange(-.02, 1.05, g * 1.8 / .98 * k)).drop_bad()
        band = lambda k: inside(lambda P, Q: f.hem(P, Q) + .026 - k, lambda P, Q: top(P, Q) + .026 - k, lambda P, Q: foot(P, Q) + .050 - k)
        under = inside(lambda P, Q: f.hem(P, Q) - .010, lambda P, Q: top(P, Q) - .010, foot)
        out = [('frit', 'gloss', panel(net().near(band(0), -.030, .090), inside(under, beside(band(0))), gap=0., radius=1e-5, offset=-.0035, wall=False, fine=3.)),
               ('screen', 'glass', panel(net(), band(.008), gap=0., radius=1e-5, offset=-.0045, wall=False, fine=2.))]
        cowl = inside(lambda P, Q: s.cowl(np.abs(P[:, 0])) + .001 - P[:, 2], lambda P, Q: -foot(P, Q) - .012, lambda P, Q: np.abs(P[:, 0]) - .738)
        out.append(('cowl', 'trim', panel(s.lid(s.shell).lattice(np.arange(0, .80, g), np.arange(-1.06, -.62, g * .6)).drop_bad(), cowl, gap=0., offset=-.010, depth=.03, fine=2.6)))
        # Slots that breathe for the cabin.
        x = np.linspace(.08, .56, 25)
        for k in range(2):
            z = s.cowl(x) + .030 + .022 * k
            C, N = s.on(s.lid(s.shell), np.stack([x, z], 1), -.0095)
            out.append(('cowl slot', 'black', rail(C, np.cross(tangent(C), N), N, rounded_box(.010, .003, .001, 1))))
        return out

    def do_wipers(s):
        out = []
        up = s.pane(s.shell, *s.glass_f)
        for a, b, y0, y1, px in ((-.58, .035, .068, .118, -.38), (-.02, .54, .098, .083, .16)):
            u = np.linspace(0, 1, 22)
            Q = np.stack([a + (b - a) * u, y0 + (y1 - y0) * u], 1)
            sign = np.where(Q[:, 0] < 0, -1, 1)
            C, N = s.on(up, np.abs(Q), .008)
            C[:, 0] *= sign; N[:, 0] *= sign
            T = tangent(C)
            out.append(('wiper whole', 'black', outside(rail(C, np.cross(T, N), N, rounded_box(.012, .015, .004, 2)))))
            v = np.linspace(0, 1, 14)
            arm = np.stack([px + (a * .5 + b * .5 - px) * v, .010 + ((y0 + y1) / 2 - .010) * v], 1)
            sign = np.where(arm[:, 0] < 0, -1, 1)
            C, N = s.on(up, np.abs(arm), .010 + .016 * np.sin(np.pi * np.minimum(v * 1.15, 1)))
            C[:, 0] *= sign; N[:, 0] *= sign
            T = tangent(C)
            out.append(('wiper whole', 'black', outside(rail(C, np.cross(T, N), N, rounded_box(.018, .009, .003, 2), scale=np.stack([1.2 - .5 * v, np.ones(14)], 1)))))
            out.append(('wiper whole', 'black', lathe([(-.03, .0165), (.004, .0165), (.010, .013), (.012, .001)], C[0], N[0], 20)))
        return out

    def way(s, sign, q=None):
        """Straight out from the axis the nose or the tail turns about: at q, or at points."""
        def at(P):
            a = np.maximum((s.turn(P, sign, ZF if sign < 0 else ZR) if q is None else np.asarray(q, float)) - .35, 0) / .62
            return np.stack([np.sin(a), 0 * a, sign * np.cos(a)], 1)
        return at if q is None else at(None)

    def deep(s, sign, Q, lift):
        """Places inside a lamp: in from the skin at the same height, and the way out."""
        Q = np.asarray(Q, float)
        P, _ = s.on(s.E if sign < 0 else s.R, Q)
        D = s.way(sign, Q[:, 0])
        return P + D * np.reshape(lift, (-1, 1)), D

    def projector(s, c, n, r):
        """A round lamp behind glass: a turned bowl, the eye in it and a ring of light round both."""
        steps = [(-.034, r * .60), (-.030, r * .64), (-.026, r * .72), (-.020, r * .80), (-.012, r * .90), (-.002, r * .985)]
        return [('ring', 'light', lathe([(-.003, r + .0008), (.0040, r + .0024), (.0068, r + .0008), (.0040, r - .0026), (-.003, r - .0022)], c, n, 44)),
                ('cup', 'chrome', facing(lathe(steps, c, n, 44).flipped(), n)),
                ('eye', 'lens-dark', facing(lathe([(-.034 + .026 * np.cos(a), .60 * r * np.sin(a)) for a in np.linspace(np.pi / 2, 1e-3, 10)], c, n, 36), n)),
                ('eye ring', 'chrome', lathe([(-.034, r * .60), (-.027, r * .63), (-.026, r * .66), (-.034, r * .70)], c, n, 36))]

    # ---- face -----------------------------------------------------------------------
    def spot(s, sign, q, y, lift, lean=.72):
        """A place inside a lamp and the way it looks: more straight ahead than its glass."""
        P, D = s.deep(sign, [[q, y]], lift)
        return P[0], unit(D[0] * (1 - lean) + np.array([0, 0, sign]) * lean)

    def do_lamps(s):
        f = s.fields()
        net = lambda: s.fore((.33, 1.04), (.58, .78), .013)
        out = [('lamp', 'gloss', box(net(), f.lamp, s.way(-1.))), ('lens', 'lens', panel(net(), f.lamp, gap=.0034, radius=.003, depth=.008, offset=.0005, fine=2.))]
        # The main beam: a fluted bowl with a square mouth.
        q0, q1, y0, y1 = .392, .540, .614, .7265
        lean = lambda u, v: q0 + (q1 - q0) * u - .034 * (1 - v) * (1 - u)
        def bowl(u, v):
            a, b = 2 * u - 1, 2 * v - 1
            dip = .044 * (1 - np.maximum(np.abs(a), np.abs(b)) ** 2.6) ** .75
            return s.deep(-1., np.stack([lean(u, v), y0 + (y1 - y0) * v], 1), -.014 - dip - .0016 * np.abs(np.sin(7 * np.pi * u)))[0]
        out.append(('bowl', 'chrome', facing(grid(bowl, 42, 14), (0, 0, -1))))
        rim = rounded([(0, 0), (1, 0), (1, 1), (0, 1)], .07, 4)
        C, N = s.deep(-1., np.stack([lean(rim[:, 0], rim[:, 1]), y0 + (y1 - y0) * rim[:, 1]], 1), -.012)
        T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0))
        out.append(('rim', 'chrome', rail(C, np.cross(T, N), N, rounded_box(.0050, .006, .0018, 2), closed=True)))
        c, n = s.spot(-1., .455, .671, -.044)
        out += [('bulb', 'light', facing(lathe([(.012, .0005), (.010, .010), (.001, .0155), (-.010, .0170)], c, n, 24), n)),
                ('bulb ring', 'chrome', lathe([(-.012, .0235), (-.003, .0230), (-.001, .0200), (-.010, .0170)], c, n, 28))]
        # The dipped beam: a projector in a turned bowl with a ring of light.
        r = .0500
        c, n = s.spot(-1., .652, .674, -.024)
        steps = [(-.034, r * .60), (-.030, r * .64), (-.026, r * .72), (-.020, r * .80), (-.012, r * .90), (-.002, r * .985)]
        out += [('ring', 'light', lathe([(-.003, r + .0010), (.0045, r + .0030), (.0078, r + .0010), (.0045, r - .0030), (-.003, r - .0025)], c, n, 44)),
                ('cup', 'chrome', facing(lathe(steps, c, n, 44).flipped(), n)),
                ('eye', 'lens-dark', facing(lathe([(-.034 + .026 * np.cos(a), .60 * r * np.sin(a)) for a in np.linspace(np.pi / 2, 1e-3, 10)], c, n, 36), n)),
                ('eye ring', 'chrome', lathe([(-.034, r * .60), (-.027, r * .63), (-.026, r * .66), (-.034, r * .70)], c, n, 36))]
        # The turn signal fills the corner behind upright prisms.
        k = np.linspace(0, 1, 9)
        q = .768 + .176 * k
        low, high = np.interp(q, [.76, .82, .905, .950], [.634, .642, .677, .709]), np.interp(q, [.76, .95], [.7345, .7405])
        def turn(u, v):
            lo, hi = np.interp(u, k, low), np.interp(u, k, high)
            rib = (.5 - .5 * np.cos(16 * np.pi * u)) * (1 - (2 * v - 1) ** 4)      # they end before the edge, or it would look torn
            return s.deep(-1., np.stack([.768 + .176 * u, lo + (hi - lo) * v], 1), -.020 - .0030 * rib - .010 * (2 * v - 1) ** 2)[0]
        out.append(('turn', 'amber', facing(grid(turn, 64, 14), (.6, 0, -1))))
        # Chrome fences part the three lamps.
        for a, y in ((.5645, (.606, .7345)), (.7480, (.620, .7405))):
            C, N = s.deep(-1., np.stack([np.full(9, a) + np.linspace(-.006, .006, 9), np.linspace(*y, 9)], 1), -.020)
            out.append(('fence', 'chrome', rail(C, np.cross(tangent(C), N), N, rounded_box(.0050, .034, .0016, 2))))
        C, N = s.deep(-1., spline([(.392, .7300), (.55, .7340), (.70, .7395), (.85, .7440), (.945, .7460)], 5), -.009)
        out.append(('brow', 'chrome', rail(C, np.cross(tangent(C), N), N, rounded_box(.0050, .007, .002, 2))))
        C, N = s.deep(-1., spline([(.372, .6085), (.52, .6060), (.70, .6120), (.82, .6325), (.905, .6660), (.950, .7010)], 5), -.009)
        out.append(('sill of the lamp', 'chrome', rail(C, np.cross(tangent(C), N), N, rounded_box(.0050, .007, .002, 2))))
        return out

    def do_grille(s):
        f, E = s.fields(), s.E
        out = [('grille', 'black', well(s.fore((0, .40), (.57, .76), .018), f.grille, gap=.001, depth=.060))]
        # An egg crate of fine bars, the uprights set back.
        half = lambda y: float(np.interp(y, [.590, .596, .612, .7355], [.290, .300, .322, .366]))
        for y in np.arange(.6135, .735, .0172):
            if abs(y - .6655) < .012:
                continue
            x = np.linspace(-1, 1, 21) * (half(y) - .004)
            C, N = s.on(E, np.stack([np.abs(x), np.full_like(x, y)], 1), -.016)
            C[:, 0] = x
            out.append(('slat whole', 'dark', rail(C, (0, .25, -.97), (0, .97, .25), rounded_box(.020, .0036, .0012, 1))))
        for x in np.arange(.022, .36, .044) if mesh.LITE < 2 else ():
            lo, hi = float(np.interp(x, [.290, .366], [.596, .7355])) if x > .29 else .595, .7365
            y = np.linspace(lo, hi, 7)
            C, _ = s.on(E, np.stack([np.full_like(y, x), y], 1), -.026)
            out.append(('upright', 'dark', rail(C, (1, 0, 0), (0, 0, 1), rounded_box(.0032, .018, .001, 1))))
        # The frame and the one broad bar that carries the badge.
        ring = mirrored(s.grille_line)
        ring = dense(rounded(ring[np.r_[True, np.linalg.norm(np.diff(ring, axis=0), axis=1) > 1e-6]][:-1], .012, 4), .016)
        C, N = s.on(E, np.stack([np.abs(ring[:, 0]), ring[:, 1]], 1), .0005)
        sign = np.where(ring[:, 0] < 0, -1, 1)
        C[:, 0] *= sign; N[:, 0] *= sign
        T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0))
        out.append(('frame whole', 'chrome', rail(C, np.cross(T, N), N, rounded_box(.0125, .016, .0045, 2), closed=True)))
        x = np.linspace(-1, 1, 49) * (half(.6655) + .002)
        C, N = s.on(E, np.stack([np.abs(x), np.full_like(x, .6655)], 1), -.003)
        C[:, 0] = x
        w = 1 + 1.1 * np.exp(-(x / .11) ** 4)
        out.append(('bar whole', 'chrome', rail(C, (0, 0, -1), (0, 1, 0), rounded_box(.020, .0115, .0045, 4), scale=np.stack([np.ones(49), w], 1))))
        return out

    def do_front_low(s):
        f, E = s.fields(), s.E
        out = [('intake', 'black', well(s.fore((0, .45), (.28, .47), .018), f.intake, gap=.001, depth=.115)),
               ('pocket', 'gloss', box(s.fore((.45, .87), (.28, .51), .014), f.pocket, s.way(-1.), .001, .075))]
        # The cooler of the turbo stands behind the bars.
        x = np.linspace(-.375, .375, 9)
        for k in range(7 if mesh.LITE < 2 else 0):
            y = .320 + .0195 * k
            z = float(s.on(E, [[0, y]])[0][0, 2]) + .075
            out.append(('cooler whole', 'chrome', rail(np.stack([x, 0 * x + y, 0 * x + z], 1), (0, 0, 1), (0, 1, 0), rounded_box(.020, .0052, .002, 1))))
        z = float(s.on(E, [[0, .378]])[0][0, 2]) + .080
        for x in np.arange(-.36, .361, .012) if mesh.LITE < 2 else ():
            out.append(('cooler fin whole', 'dark', rail([[x, .312, z], [x + .004, .444, z]], (1, 0, 0), (0, 0, 1), rounded_box(.0016, .014, .0004, 1))))
        x = np.linspace(0, .412, 16)
        for y, lift, k in ((.352, -.022, .972), (.402, -.020, .985)):
            C, N = s.on(E, np.stack([x * k, np.full_like(x, y)], 1), lift)
            out.append(('bar', 'gloss', rail(C, N, (0, 1, 0), rounded_box(.034, .0095, .004, 3))))
        # A fin above and below each fog lamp.
        for y0, y1 in ((.456, .466), (.340, .336)):
            q = np.linspace(.505, .800, 14)
            C, N = s.on(E, np.stack([q, y0 + (y1 - y0) * (q - .505) / .295], 1), -.030)
            out.append(('blade', 'trim', rail(C, N, (0, 1, 0), rounded_box(.046, .0085, .003, 2))))
        for tag, r, lift in (('@-rally', .0720, -.012), ('@rally', .0980, .040)):
            c, n = s.spot(-1., .650, .398, lift)
            out += [(k + tag, mat, m) for k, mat, m in tune.lamp(c, r, n)]
            out.append(('trim ring' + tag, 'chrome', lathe([(.004, r * 1.000), (.0125, r * 1.030), (.0175, r * .985), (.0150, r * .930)], c, n, 44)))
            if r > .08:
                out += s.tape(c, n, r, tag)
                out.append(('lamp bar' + tag, 'gloss', rail([c - n * .05 + [0, .02, 0], c - n * .16 + [0, .01, 0]], (1, 0, 0), (0, 1, 0), rounded_box(.070, .050, .012, 3))))
        lip = inside(beside(f.arch), lambda P, Q: P[:, 1] - s.skirt(P), lambda P, Q: .150 - P[:, 1], lambda P, Q: P[:, 2] + 1.45)
        out.append(('lip', 'gloss', panel(s.fore((0, 1.36), (.13, .29)), lip, gap=.0012, radius=.005, depth=.02, offset=.004, fine=2.)))
        q = np.r_[np.linspace(0, 1.05, 46), np.linspace(1.07, 1.20, 9)]
        C, N = s.on(E, np.stack([q, np.full_like(q, .165)], 1))
        A = unit(N * [1, 0, 1])
        C = C.copy(); C[:, 1] = .141
        reach = .046 * np.interp(q, [0, .30, .62, 1.0, 1.20], [.80, .95, 1.15, .95, .22])
        out.append(('splitter', 'gloss', rail(C + A * (reach - .055)[:, None], A, (0, 1, 0), rounded_box(.11, .013, .005, 3))))
        out.append(('splitter line', 'accent', rail(C + A * (reach + .0005)[:, None], A, (0, 1, 0), rounded_box(.0042, .0062, .0015, 2))))
        # Two stays hold the splitter up.
        for q in (.24,):
            P, N = s.on(E, [[q, .262]], .004)
            a = P[0]
            C, N = s.on(E, [[q, .165]])
            b = C[0] + N[0] * [1, 0, 1] * .030
            b[1] = .148
            out.append(('stay', 'chrome', rail([a, b], (1, 0, 0), (0, 0, 1), circle(.0030, 8))))
        # A tow strap in the colour of the kit, on the driver's side only.
        P, N = s.on(E, [[.330, .292]], -.010)
        a = np.linspace(0, 1, 15)
        C = P[0] + np.stack([0 * a, -.012 - .030 * np.sin(np.pi * a), -.062 * np.sin(np.pi * a * .5)], 1)
        out.append(('strap whole', 'accent', rail(C, (1, 0, 0), np.cross(tangent(C), (1, 0, 0)), rounded_box(.026, .0032, .001, 1))))
        return out

    # ---- low at the back -----------------------------------------------------------------
    pipe_y = .258

    def pipe_at(s, x):
        return s.spot(1., .35 + .62 * np.arctan2(max(x - .35, 0), .80), s.pipe_y, .020, 1.)

    def do_rear_low(s):
        f, R = s.fields(), s.R
        py = s.pipe_y
        hole = [(.462, py + .058), (.678, py + .058), (.702, py + .032), (.692, py - .050), (.482, py - .050), (.450, py - .024)]
        r_mid = Region(mirrored([(0, .300), (.350, .300), (.384, .282), (.408, .10), (0, .10)]))
        r_pipe = Region(rounded(hole, .026, 6))
        behind = lambda P: P[:, 2] > 1.7
        f.mid, f.pipe = far(r_mid, behind, lambda P: P[:, :2]), far(r_pipe, behind, lambda P: P[:, :2])
        low = inside(beside(f.arch, f.mid, f.pipe), lambda P, Q: P[:, 1] - s.skirt(P), lambda P, Q: .172 - P[:, 1], lambda P, Q: 1.45 - P[:, 2])
        out = [('lower r', 'gloss', panel(s.aft((0, 1.36), (.14, .37)), low, gap=.0012, radius=.006, depth=.03, offset=.005, fine=2.)),
               ('pipe well', 'black', well(s.aft((.42, .74), (py - .07, py + .075), .016), f.pipe, gap=.001, depth=.09))]
        # The ramp under the tail and its fins.
        reach = float(s.on(R, [[0, .29]])[0][0, 2]) - .012
        high = lambda z: .160 + .140 * np.clip((z - (reach - .46)) / .46, 0, 1) ** 1.5
        ramp = grid(lambda u, v: np.stack([.41 * u, high(reach - .46 + .46 * v), reach - .46 + .46 * v], 1), 8, 14)
        out.append(('ramp', 'gloss', facing(ramp, (0, -.4, 1))))
        for x in (.095, .245):
            z = np.linspace(reach - .30, reach + .045, 16)
            top = np.minimum(high(z), .298)
            low_edge = .160 + .034 * step(z, reach - .12, reach + .045)
            outline = np.vstack([np.stack([z, top], 1), np.stack([z, low_edge], 1)[::-1]])
            out.append(('fin', 'gloss', plate(outline, .009, lambda a, b, h, x=x: np.stack([x + h, b, a], 1), .002)))
            out.append(('fin', 'gloss', facing(plate(outline, .0005, lambda a, b, h, x=x: np.stack([x - h, b, a], 1), .0002), (-1, 0, 0))))
            C = np.stack([np.full_like(z, x + .0045), low_edge - .001, z], 1)
            C = np.vstack([C, [[x + .0045, float(top[-1]), z[-1] + .001]]])
            out.append(('fin edge', 'accent', rail(C, (1, 0, 0), np.cross((1, 0, 0), tangent(C)), rounded_box(.013, .0050, .0015, 2))))
        # The end is drawn on a plane but bends round the corner: from a place across the car to one along the bumper.
        bend = lambda p: np.stack([np.where(p[:, 0] > .35, .35 + .62 * np.arctan2(p[:, 0] - .35, .80), p[:, 0]), p[:, 1]], 1)
        path = np.vstack([bend(dense(np.array([(.0, .3025), (.347, .3025), (.372, .297), (.3865, .281), (.4025, .190), (.410, .1800), (.426, .1765)]), .016, closed=False)),
                          dense(np.array([(.424, .1762), (.70, .1760), (1.16, .1760)]), .030, closed=False)])
        C, N = s.on(R, path, .0045)
        T = tangent(C)
        out.append(('ramp line', 'accent', rail(C, np.cross(T, N), N, rounded_box(.0068, .0060, .0018, 2))))
        # A polished frame round the opening of the pipes.
        C, N = s.on(R, bend(dense(rounded(hole, .026, 6), .014)), .002)
        T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0))
        out.append(('pipe frame', 'dark', rail(C, np.cross(T, N), N, rounded_box(.0080, .0080, .0026, 3), closed=True)))
        # Reflectors in the bumper.
        r_ref = Region(rounded([(.565, .408), (.735, .414), (.741, .436), (.565, .430)], .006, 4))
        ref = far(r_ref, behind, lambda P: np.stack([s.turn(P, 1., ZR), P[:, 1]], 1))
        out += [('reflector', 'red', panel(s.aft((.53, .78), (.39, .46), .012), ref, gap=0., radius=.002, depth=.004, offset=.0045)),
                ('reflector', 'chrome', panel(s.aft((.53, .78), (.39, .46), .012), ref, gap=.0012, radius=1e-5, offset=.0022, wall=False))]
        # Rolled tips, bare steel behind the lip and soot further in.
        for tag, places, r in (('@-turbo', (.570,), .0520), ('@turbo', (.517, .627), .0465)):
            for x in places:
                c, n = s.pipe_at(x)
                out.append(('pipe' + tag, 'chrome', lathe([(-.09, r - .003), (.012, r), (.0185, r - .0008), (.0215, r - .0038), (.0205, r - .0078), (.014, r - .0100), (-.018, r - .0112)], c, n, 44)))
                out.append(('pipe in' + tag, 'dark', facing(lathe([(-.105, r - .0125), (-.018, r - .0112)], c, n, 32).flipped(), n)))
                out.append(('pipe end' + tag, 'black', facing(lathe([(-.105, .001), (-.105, r - .012)], c, n, 24), (0, 0, 1))))
        return out

    def do_tow(s):
        """A swan neck for the trailer and its socket."""
        z = float(s.on(s.R, [[0, .28]])[0][0, 2])
        neck = spline([(z - .22, .172), (z - .08, .158), (z + .035, .160), (z + .088, .190), (z + .098, .250), (z + .098, .292)], 6)
        C = np.stack([0 * neck[:, 0], neck[:, 1], neck[:, 0]], 1)
        ball = C[-1] + [0, .034, 0]
        out = [('tow neck whole', 'gloss', rail(C, (1, 0, 0), np.cross(tangent(C), (1, 0, 0)), rounded_box(.030, .036, .011, 3))),
               ('tow collar whole', 'gloss', outside(lathe([(-.044, .0005), (-.044, .017), (-.022, .017), (-.020, .012)], ball, (0, 1, 0), 20))),
               ('tow ball whole', 'chrome', lathe([(.025 * np.cos(a), .025 * np.sin(a)) for a in np.linspace(.03, 2.55, 12)], ball, (0, 1, 0), 24))]
        P, N = s.on(s.R, [[.155, .315]], .002)
        c, n = P[0], np.array([0, 0, 1.])
        out += [('socket whole', 'gloss', outside(lathe([(-.03, .030), (.010, .030), (.016, .0265), (.0165, .0005)], c, n, 28))), ('socket whole', 'trim', rail([c + [-.020, .031, .014], c + [.020, .031, .014]], (0, 1, 0), (0, 0, 1), rounded_box(.010, .012, .003, 2)))]
        return out

    def do_flaps(s):
        out = []
        for axle in (s.front, s.rear):
            z = axle + s.arch + .030
            flap = rounded([(.705, .318), (.898, .318), (.912, .110), (.718, .102)], .014, 5)
            for way in (-1, 1):
                at = lambda a, b, h, way=way, z=z: np.stack([a, b, z + way * h + .09 * (.318 - b)], 1)
                out.append(('flap@-rally', 'trim', facing(plate(flap, .0045, at, .001), (0, 0, way))))
            q = np.array([(.722, .1165), (.905, .1245)])
            out.append(('flap line@-rally', 'accent', rail(np.stack([q[:, 0], q[:, 1], z + .0055 + .09 * (.318 - q[:, 1])], 1), (0, 1, 0), (0, 0, 1), rounded_box(.010, .002, .0006, 1))))
        return out

    # ---- what a tune adds ------------------------------------------------------------
    def do_tune(s):
        return tune.parts(s)

    def scoop(s, half, high, z0, long, tag, vanes):
        """The scoop that feeds the cooler: a pressing of its own on the bonnet."""
        top = s.lid(s.shell)
        skin = lambda x, z, lift: s.on(top, np.stack([np.abs(x), z], 1), 0.)[0][:, 1] + lift

        def at(u, v):
            a = 2 * u - 1
            w = half * (1 - .13 * v)
            x = w * np.sign(a) * np.abs(a) ** .9
            z = z0 + long * v + .035 * np.abs(a) ** 3 * (1 - v)
            shape = (1 - step(np.abs(a), .74, 1.)) * (1 - step(v, .06, 1.))
            return np.stack([x, skin(x, z, .0010 + high * shape * (1 - .10 * a * a)), z], 1)
        out = [('scoop whole' + tag, 'top', facing(grid(at, 52, 24), (0, 1, 0)))]
        u = np.linspace(0, 1, 57)
        lip = at(u, 0 * u)
        T = tangent(lip)
        out.append(('scoop lip whole' + tag, 'accent', rail(lip + [0, -.0045, .002], np.cross(T, (0, 1, 0)), (0, 1, 0), rounded_box(.016, .011, .005, 3))))

        def throat(u, v):
            p = at(u, 0 * u)
            floor = skin(p[:, 0], p[:, 2] + .01, 0.)
            p[:, 1] = p[:, 1] - .006 - (p[:, 1] - .006 - floor + .002) * step(v, .25, 1.)
            p[:, 2] = p[:, 2] + .006 + .10 * np.sin(v * np.pi / 2)
            return p
        out.append(('scoop throat whole' + tag, 'black', facing(grid(throat, 48, 8), (0, 0, -1))))
        for x in vanes:
            z = z0 + .016
            y = float(skin(np.array([x]), np.array([z]), 0.)[0])
            for side in (-1, 1) if x else (1,):
                out.append(('scoop vane whole' + tag, 'gloss', rail([[side * x, y - .002, z], [side * x, y + high * .95, z + .004]], (1, 0, 0), (0, 0, 1), rounded_box(.006, .050, .002, 2))))
        # Where it meets the bonnet.
        v = np.linspace(.02, 1, 26)
        edge = np.vstack([at(np.ones_like(v), v), at(np.linspace(1, .5, 14)[1:], np.ones(13))])
        C = edge.copy()
        C[:, 1] = skin(C[:, 0], C[:, 2], .0006)
        out.append(('scoop seam' + tag, 'black', rail(C, np.cross(tangent(C), (0, 1, 0)), (0, 1, 0), rounded_box(.0034, .0016, .0004, 1))))
        return out

    def tape(s, c, n, r, tag):
        """Two strips of tape across the glass, so a stone does not scatter it."""
        side = unit(np.cross((0, 1, 0), n))
        up, t, out = np.cross(n, side), np.linspace(-.90, .90, 9), []
        for way in (-1, 1):
            d = unit(side + way * up)
            C = c + d * (t * r)[:, None] + n * (.0135 - .0055 * t ** 2)[:, None]
            m = rail(C, np.cross(n, d), n, rounded_box(.0165, .0012, .0004, 1))
            m.uv = np.broadcast_to(atlas(np.full(1, 650.), np.full(1, 838.)), (len(m.P), 2)).copy()      # white on the sheet
            for hand in (1, -1):
                k = m if hand > 0 else Mesh(m.P * [-1, 1, 1], m.N * [-1, 1, 1], m.F[:, ::-1], uv=m.uv)
                out.append(('tape whole' + tag, 'print', k))
        return out

    def kit(s):
        out, top = [], s.lid(s.shell)
        high = lambda x, z, lift: s.on(top, np.stack([np.abs(x), z], 1), 0.)[0][:, 1] + lift
        out += s.scoop(*s.scoops[0], '@-turbo', (0., .115))
        out += s.scoop(*s.scoops[1], '@turbo', (0., .10, .20))
        # The rally car's lamp pod: a cowling on the lip of the bonnet with four eyes.
        r = .0720
        zs = lambda x: s.brow + .62 * x * x
        yc = lambda x: high(np.abs(x), zs(np.abs(x)), 0.) + r + .012
        def pod(u, v):
            x = .405 * (2 * u - 1)
            end = np.maximum(1 - np.abs(2 * u - 1) ** 9, 0) ** .5
            a = np.pi * (1.02 * v - .02)
            c = yc(x)
            y = c + (r + .016) * np.sin(a) * end - (1 - end) * .03
            z = zs(x) + .012 + (.115 * (1 - np.cos(a)) * .5) * end + .02 * (1 - end)
            y = np.maximum(y, high(x, np.clip(z, -2.25, -1.3), -.004))
            return np.stack([x, y, z], 1)
        m = grid(pod, 72, 18)
        out.append(('pod whole@rally', 'paint', m if (m.N[:, 1]).sum() > 0 else m.flipped()))
        for x in (.108, .296):
            c = np.array([x, float(yc(np.array([x]))[0]), float(zs(x)) - .004])
            n = unit((x * .25, 0, -1))
            out += [(k + '@rally', mat, m) for k, mat, m in tune.lamp(c, r, n)] + s.tape(c, n, r, '@rally')
        for axle in (s.front, s.rear):
            z = axle + s.arch + .040
            flap = rounded([(.700, .330), (.905, .330), (.925, .095), (.715, .085)], .015, 5)
            for way in (-1, 1):
                out.append(('flap@rally', 'accent', facing(plate(flap, .004, lambda a, b, h, way=way, z=z: np.stack([a, b, z + way * h + .10 * (.330 - b)], 1), .001), (0, 0, way))))

        def vent(u, v, k=1.):
            x, z = (2 * u - 1) * (.150 + .02 * v), .060 + .30 * v
            up = (1 - step(np.abs(x), .100 + .012 * v, .148 + .02 * v)) * (1 - step(v, .12, 1.)) * .055
            return np.stack([x, high(x, z, .0015 + up * k), z], 1)
        out.append(('roof vent whole@rally', 'gloss', facing(grid(vent, 40, 20), (0, 1, 0))))
        out.append(('roof vent whole@rally', 'black', facing(grid(lambda u, v: vent(u, 0 * u, 1 - v) + np.stack([0 * u, -.004 + 0 * u, .010 + 0 * u], 1), 36, 3), (0, 0, -1))))
        # A whip for the radio.
        foot = np.array([.20, float(high(np.array([.20]), np.array([.52]), 0.)[0]), .52])
        t = np.linspace(0, 1, 12)
        out += [('whip whole@rally', 'black', rail(foot + np.stack([0 * t, .40 * t, .16 * t ** 1.6], 1), (1, 0, 0), (0, 0, 1), circle(1, 7), scale=np.stack([.0042 - .0026 * t] * 2, 1))),
                ('whip foot whole@rally', 'gloss', lathe([(.026, .0005), (.024, .010), (.006, .020), (-.004, .021)], foot, (0, 1, .1), 20))]
        return out

    # ---- signs ------------------------------------------------------------------------
    # Six stars on an oval: place, half width and half height in the drawing of src/brand-badge.ts, 168 by 110.
    stars = ((60, 47, 43, 24), (124, 47, 20, 12), (105, 61, 18, 11), (137, 61, 14, 10), (83, 74, 19, 13), (118, 74, 16, 10))

    def badge(s, c, right, up, half):
        """Blue enamel in a chrome rim, the stars raised and cut like gems."""
        c, right, up = np.asarray(c, float), unit(right), unit(up)
        out, k = np.cross(right, up), half / 80
        a = np.linspace(0, 2 * np.pi, 57)[:-1]
        put = lambda x, y, h: c + right * (np.asarray(x) * k)[..., None] + up * (np.asarray(y) * k)[..., None] + out * np.asarray(h)[..., None]
        ring = put(77 * np.cos(a), 36.5 * np.sin(a), 0 * a)
        across = unit(right * (np.cos(a) / 77)[:, None] + up * (np.sin(a) / 36.5)[:, None])
        parts = [rail(ring, across, out, rounded_box(7.5 * k, .010, .0032, 3), closed=True)]
        for x, y, w, h in s.stars:
            tip = [(-1, 0), (-.18, -.20), (0, -1), (.18, -.20), (1, 0), (.18, .20), (0, 1), (-.18, .20)]
            p = np.array([(x - 84 + a * w * 1.04, 55 - y - b * h * 1.08) for a, b in tip])
            rim = put(p[:, 0], p[:, 1], np.full(8, .0042))
            mid = put(np.array([x - 84.]), np.array([55. - y]), np.array([.0042 + min(.0042, .16 * h * k)]))
            F = [[i, (i + 1) % 8, 8] for i in range(8)]
            m = smooth(np.vstack([rim, mid]), F, 4)
            parts.append(facing(m, out))
        u, v = np.meshgrid(np.linspace(0, 1, 41), np.linspace(0, 1, 9))
        u, v = u.ravel(), v.ravel()
        X, Y = 74 * v * np.cos(2 * np.pi * u), 34 * v * np.sin(2 * np.pi * u)
        m = facing(smooth(put(X, Y, .0036 - .003 * v ** 2), quads(40, 8)), out)
        m.uv = atlas(811 + 168 * (84 + X) / 168, 921 + 92 * (55 - Y) / 110)
        return join(parts), m

    def do_signs(s):
        f, E, R = s.fields(), s.E, s.R
        z = float(s.on(E, [[0, .6655]])[0][0, 2])
        front, blue = s.badge((0, .6655, z - .0125), (-1, 0, 0), (0, 1, 0), .083)
        out = [('badge f whole', 'chrome', front), ('badge f whole', 'print', blue)]
        y, half, lift = s.badge_r
        P, N = s.on(R, [[0, y]], lift)
        back, blue = s.badge(P[0], (1, 0, 0), np.cross(N[0], (1, 0, 0)), half)
        out += [('badge r whole', 'chrome', back), ('badge r whole', 'print', blue)]
        # The sun strip on the screen.
        pane = s.pane(s.shell, *s.glass_f)
        u, v = np.meshgrid(np.linspace(0, 1, 25), np.linspace(0, 1, 5))
        u, v = u.ravel(), v.ravel()
        x = (u - .5) * (1.07 - .05 * v)
        t = .772 + .136 * v - .10 * x * x
        P, N = s.on(pane, np.stack([np.abs(x), t], 1), .0015)
        P[:, 0] *= np.where(x < 0, -1, 1); N[:, 0] *= np.where(x < 0, -1, 1)
        # Seen from ahead the letters run from the car's right to its left.
        out.append(('banner whole', 'decal', Mesh(P, N, quads(24, 4), uv=atlas(531 + 988 * (1 - u), 894 - v * 113))))
        # Model and kit on the tail, either side of the plate.
        for side, w, uv in ((-1, .236, lambda a, b: atlas(5 + a * 788, 1016 - 96 * b)), (1, .176, lambda a, b: atlas(1001 + a * 507, 1016 - 96 * b))):
            x0, y0 = s.label
            u, v = np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 1, 3))
            u, v = u.ravel(), v.ravel()
            x = side * x0 + (u - .5) * w
            P, N = s.on(R, np.stack([.35 + .62 * np.arctan2(np.maximum(np.abs(x) - .35, 0), .80), y0 + .033 * (v - .5)], 1), .002)
            P[:, 0] *= np.sign(x); N[:, 0] *= np.sign(x)
            out.append(('print label whole', 'decal', Mesh(P, N, quads(8, 2), uv=uv(u, v))))
        return out

    # ---- small parts ---------------------------------------------------------------------
    mirror_at = (.948, 1.000, -.478)

    def do_mirror(s):
        c = np.array(s.mirror_at)
        # The housing seen from behind: x outwards, y up.
        rim = rounded([(-.098, -.050), (.058, -.062), (.104, -.036), (.106, .022), (.072, .052), (-.070, .060), (-.104, .034)], .026, 9)
        long = np.r_[0, np.cumsum(np.hypot(*(np.roll(rim, -1, 0) - rim).T))]
        ring = np.vstack([rim, rim[:1]])
        at = lambda u: np.stack([np.interp((u % 1.) * long[-1], long, ring[:, k]) for k in (0, 1)], 1)
        nose = np.array([-.016, .000])

        def shell(u, v, k=1.):
            t = np.sin(v * np.pi / 2)
            xy = nose + (at(u) - nose) * (np.maximum(1 - t ** 2.7, 0) ** (1 / 2.2))[:, None] * k
            return c + np.stack([xy[:, 0], xy[:, 1] + .05 * xy[:, 0], -(.112 + .16 * xy[:, 0]) * t * k + .12 * xy[:, 0]], 1)
        # Painted above, black below.
        u = np.linspace(0, 1, 721)[:-1]
        q = at(u)
        outer = u[np.argmin(np.abs(q[:, 1] + .026) + 9 * (q[:, 0] < 0))]
        inner = u[np.argmin(np.abs(q[:, 1] + .028) + 9 * (q[:, 0] > 0))]
        first, last = (outer, inner) if outer < inner else (outer, inner + 1)
        above = at(np.array([(first + last) / 2]))[0, 1] > 0
        spans = ((first, last), (last, first + 1)) if above else ((last, first + 1), (first, last))
        out = []
        for mat, (p, r), k in (('accent', spans[0], 1.), ('gloss', spans[1], .975)):
            m = grid(lambda u, v: shell(p + (r - p) * u, v * .999, k), 34, 13)
            out.append(('mirror', mat, m if ((m.P - c) * m.N).sum() > 0 else m.flipped()))
        edge = lambda u, k, z: c + np.stack([(nose[0] + (at(u)[:, 0] - nose[0]) * k), nose[1] + (at(u)[:, 1] - nose[1]) * k + .05 * at(u)[:, 0], .12 * at(u)[:, 0] + z], 1)
        m = grid(lambda u, v: edge(u, np.interp(v, [0, .34, .67, 1], [1, .985, .93, .915]), np.interp(v, [0, .34, .67, 1], [0, .006, .005, -.006])), 64, 3)
        out.append(('mirror rim', 'gloss', facing(m, (0, 0, 1))))
        out.append(('mirror glass', 'chrome', facing(grid(lambda u, v: edge(u, .92 * v, -.005 + .002 * (1 - v ** 2)), 48, 5), (0, 0, 1))))
        t = np.linspace(0, 1, 11)
        A, B = c + [-.176, -.050, -.012], c + [-.058, -.018, -.004]
        C = A + (B - A) * t[:, None] + np.stack([0 * t, -.010 * np.sin(np.pi * t), 0 * t], 1)
        T = tangent(C)
        side = np.broadcast_to([0, 0, 1.], C.shape)
        out.append(('mirror foot', 'gloss', rail(C, side, np.cross(side, T), circle(1, 18), scale=np.stack([.058 - .020 * t, .013 + .007 * t], 1), crease=50)))
        return out

    def do_handles(s):
        out = []
        side = s.wall(s.shell)
        for (z0, z1), y in zip(s.grips, s.grip_y):
            t = np.linspace(0, 1, 22)
            z = z0 + (z1 - z0) * t
            # The skin is dished behind the grip: hang the bar on the skin as if it were not.
            rise = np.minimum(np.sin(np.pi * t) * 2.2, 1) ** .8
            C, N = s.on(side, np.stack([z, y + .004 * (t - .5)], 1), .004 + .023 * rise)
            N = unit([1., .10, 0]) * np.ones((len(t), 1))
            T = np.broadcast_to([0, 0, 1.], C.shape)
            k = .80 + .20 * rise
            out.append(('handle', 'paint', rail(C, np.cross(N, T), N, rounded_box(.026, .013, .006, 4), scale=np.stack([k, k], 1))))
        # The lock beside the front one, and a repeater on the wing.
        P, N = s.on(side, [[.383 - .046, s.grip_y[0] + .040]], .0008)
        out.append(('lock', 'chrome', facing(lathe([(.0018, .0005), (.0018, .0075), (.0002, .0090)], P[0], N[0], 20), N[0])))
        z = np.linspace(-.905, -.835, 12)
        C, N = s.on(side, np.stack([z, np.full_like(z, .676)], 1), .001)
        k = np.sqrt(np.maximum(1 - np.linspace(-1, 1, 12) ** 2, .02))
        out.append(('repeater', 'amber', rail(C, (0, 1, 0), N, rounded_box(.024, .009, .004, 3), scale=np.stack([k, k], 1))))
        return out

    def do_pins(s):
        """Bonnet pins and the flap of the tank."""
        out, top = [], s.lid(s.shell)
        P, N = s.on(top, [[.500, -2.075]], .0005)
        c, n = P[0], N[0]
        out += [('pin', 'gloss', facing(lathe([(.0030, .0060), (.0032, .0200), (.0004, .0230)], c, n, 28), n)),
                ('pin', 'chrome', lathe([(.0165, .0004), (.0160, .0040), (.0125, .0052), (.0030, .0052)], c, n, 16))]
        a = unit(np.cross(n, (1, 0, 0)))
        ring = np.linspace(0, 2 * np.pi, 21)[:-1]
        C = c + n * .0105 + (a * np.cos(ring)[:, None] + unit(np.cross(n, a)) * np.sin(ring)[:, None]) * .0105 + a * .0085
        out.append(('pin ring', 'chrome', rail(C, unit(C - C.mean(0)), n, circle(.0014, 6), closed=True)))
        side = s.wall(s.shell)
        z, y = s.tank
        q = dense(rounded([(z - .066, y - .062), (z + .066, y - .062), (z + .066, y + .062), (z - .066, y + .062)], .020, 5), .010)
        C, N = s.on(side, q, .0009)
        T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0))
        out.append(('print tank whole', 'black', rail(C, np.cross(T, N), N, rounded_box(.0032, .0028, .0003, 1), closed=True)))
        return out

    def do_under(s):
        def floor(u, v):
            z = -2.20 + 4.40 * v
            half = .84 - .32 * np.maximum(1 - step(np.abs(z - s.front), .33, .44), 1 - step(np.abs(z - s.rear), .33, .44)) - .22 * step(np.abs(z), 1.85, 2.20)
            return np.stack([half * u, .152 + 0 * u, z], 1)
        t = np.linspace(-1.5, 1.7, 24)
        C = np.stack([.10 + 0 * t, .150 + 0 * t, t], 1)
        box = np.stack([np.full(8, .0), np.full(8, .150), np.linspace(1.46, 1.88, 8)], 1)
        return [('floor', 'black', facing(grid(floor, 6, 60), (0, -1, 0))), ('pipe run', 'dark', rail(C, (1, 0, 0), (0, 1, 0), circle(.026, 10))),
                ('silencer whole', 'dark', rail(box, (1, 0, 0), (0, 1, 0), rounded_box(.62, .07, .03, 3)))]

    def do_look(s):
        """Plain wheels, only for judging the body."""
        out = []
        for axle in (s.front, s.rear):
            c = (s.width / 2 - .1255, s.r, axle)
            w, R, rim = .1285, s.r, s.r - .098
            prof = [(-w + .02, rim - .012), (-w, rim + .02), (-w - .004, rim + .050), (-w + .006, R - .016), (-w + .024, R), (w - .024, R), (w - .006, R - .016), (w + .004, rim + .050), (w, rim + .02), (w - .02, rim - .012)]
            out.append(('look tyre', 'tyre', lathe(prof[::-1], c, n=72)))
            out.append(('look rim', 'alloy', lathe([(w - .008, rim + .002), (w - .004, rim - .004), (w - .016, rim - .016), (-.06, rim - .030)], c, n=72)))
            for k in range(8):
                a = 2 * np.pi * k / 8
                t = np.linspace(0, 1, 9)
                rr = .035 + (rim - .045) * t
                C = np.stack([c[0] + .085 - .030 * (1 - t) ** 2 + 0 * t, c[1] + rr * np.sin(a), c[2] + rr * np.cos(a)], 1)
                T = tangent(C)
                out.append(('look spoke', 'alloy', rail(C, np.cross(T, [1., 0, 0]), (1, 0, 0), rounded_box(.034, .03, .008, 2), scale=np.stack([1 - .35 * t, 1 - .2 * t], 1))))
            out.append(('look hub', 'alloy', facing(lathe([(.075, .0005), (.078, .03), (.06, .052), (.02, .055)], c, n=36), (1, 0, 0))))
            out.append(('look disc', 'dark', facing(lathe([(.02, .05), (.02, .168)], c, n=48), (1, 0, 0))))
        return out
