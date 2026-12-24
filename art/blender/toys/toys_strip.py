"""What stands on the airfield: a row of cones to send flying, and the little club aeroplane that everybody drives round."""
import numpy as np
from kit import Model, unit, tint

WHITE, VERM, CYAN, AMBER, INK, GLASS = 0xf2f4f3, 0xf0431c, 0x22a9d4, 0xffb914, 0x10171f, 0x0b1a26


def cone(level):
    """A traffic cone, a size larger than life. Along z about its own middle, foot at -z, as loose round things are."""
    m = Model(level, 91)
    m.ground, m.reach = -99., .4
    n = {0: 32, 1: 14, 2: 8}[level]
    H = .92
    r = lambda y: .185 + (.040 - .185) * (y - .05) / (H - .05)
    with m.at(0, 0, -H / 2, pitch=90):
        m.box(0, .025, 0, .52, .05, .52, 'raw', 0x1b1c1e, bevel=.014 if level == 0 else 0, wear=.5)
        def ring(a, b, c, out=0., wear=.45):
            m.lathe([(r(a) + out, a), (r(b) + out, b)], 'vinyl', c, n=n, sharp=50, wear=wear)
        if level < 2:
            m.lathe([(.215, .05), (.205, .072), (r(.095), .095)], 'vinyl', VERM, n=n, sharp=60, wear=.5)
            for a, b, c in ((.095, .33, VERM), (.33, .47, WHITE), (.47, .60, VERM), (.60, .72, WHITE), (.72, .90, VERM)):
                ring(a, b, c, .003 if c == WHITE else 0.)
            m.lathe([(r(.90), .90), (r(.90) - .006, .915), (r(.90) - .016, .918), (.018, .86)], 'vinyl', VERM, n=n, sharp=60, wear=.3)
        else:
            for a, b, c in ((.05, .33, VERM), (.33, .47, WHITE), (.47, .60, VERM), (.60, .72, WHITE), (.72, .92, VERM)):
                ring(a, b, c)
    return m


def smooth(S, k):
    """Sections put between sections, on a curve through them all."""
    S = np.asarray(S, float)
    if k < 2:
        return S
    n, out = len(S), []
    for i in range(n - 1):
        a, b, c, d = S[max(0, i - 1)], S[i], S[i + 1], S[min(n - 1, i + 2)]
        for j in range(k):
            t = j / k
            out.append(b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))))
    return np.array(out + [S[-1]])


def skin(m, P, surf, color, out, uv=1., **kw):
    """A lattice of points (rows, columns, 3) as one smooth sheet that faces away from 'out' (rows, 3)."""
    P = np.asarray(P, float)
    N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
    if (N * (P - out)).sum() < 0:
        N = -N
    h, w = P.shape[:2]
    i, j = np.meshgrid(np.arange(w - 1), np.arange(h - 1))
    k = (j * w + i).ravel()
    F = np.concatenate([np.stack([k, k + 1, k + w + 1], 1), np.stack([k, k + w + 1, k + w], 1)])
    X, M = P.reshape(-1, 3), unit(N.reshape(-1, 3))
    g = np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]])
    ok = np.linalg.norm(g, axis=1) > 1e-9
    F, g = F[ok], g[ok]
    if (g * M[F].sum(1)).sum() < 0:
        F = F[:, ::-1]
    u = np.concatenate([np.zeros((h, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), 1)], 1)
    m.emit(X, M, np.stack([P[..., 2].ravel(), u.ravel()], 1) * uv * .45, F, surf, color, **kw)


# Nose at -z. Each: z, half width, belly, back, how square.
BODY = [(-3.42, .27, .93, 1.43, 2.2), (-3.36, .40, .80, 1.53, 2.4), (-3.12, .49, .71, 1.60, 2.7), (-2.55, .545, .63, 1.665, 2.9), (-1.95, .575, .60, 1.69, 3.1), (-1.1, .59, .59, 1.68, 3.2), (-.2, .585, .60, 1.67, 3.1), (.6, .53, .66, 1.66, 2.9),
        (1.4, .39, .81, 1.64, 2.6), (2.3, .24, 1.00, 1.60, 2.4), (3.1, .12, 1.17, 1.56, 2.2), (3.62, .045, 1.28, 1.52, 2.)]


def around(S, t):
    """Points of the sections at angle t from the back, 0, to the belly, 180."""
    z, w, lo, hi, p = [S[:, i][:, None] for i in range(5)]
    s, c = np.sin(np.radians(t))[None], np.cos(np.radians(t))[None]
    x = w * np.sign(s) * np.abs(s) ** (2 / p)
    y = (lo + hi) / 2 + (hi - lo) / 2 * np.sign(c) * np.abs(c) ** (2 / p)
    return np.stack([x, y, np.broadcast_to(z, x.shape)], -1)


def wing(m, stations, surf, color, n, up=0, **kw):
    """Sections of a wing from hand to hand: (along, y, front, back, thick). up=1 stands it on end as a fin."""
    t = np.linspace(0, 2 * np.pi, 2 * n + 1)
    q = .5 - .5 * np.cos(t)                             # 0 at the nose, 1 at the tail, twice
    th = np.where(t < np.pi, 1., -.62) * 2.6 * (.2969 * np.sqrt(np.clip(q, 0, 1)) - .126 * q - .3516 * q ** 2 + .2843 * q ** 3 - .1036 * q ** 4) * 1.9
    P = []
    for a, y, f, b, d in stations:
        z, o = f + (b - f) * q, th * d
        P.append(np.stack([o + y, np.full_like(q, a), z], 1) if up else np.stack([np.full_like(q, a), y + o, z], 1))
    P = np.array(P)
    c = P.mean(1, keepdims=True)
    skin(m, P, surf, color, c, **kw)


def spat(m, x, y, z, r, w, color, level):
    """The trousers of a wheel: a drop that is round in front."""
    S = smooth([(z - r * 1.40, .002, y + .006, y + .010, 2), (z - r * 1.25, w * .7, y - r * .62, y + r * .6, 2.2), (z - r * .5, w, y - r * .80, y + r * 1.12, 2.4), (z + r * .5, w * .95, y - r * .72, y + r * 1.10, 2.3), (z + r * 1.7, w * .5, y - r * .30, y + r * .72, 2.1), (z + r * 2.5, .012, y + r * .1, y + r * .3, 2)], {0: 3, 1: 1, 2: 1}[level])
    t = np.linspace(0, 360, {0: 21, 1: 11, 2: 7}[level])
    P = around(S, t)
    P[..., 0] += x
    c = np.stack([np.full(len(S), x), (S[:, 2] + S[:, 3]) / 2, S[:, 0]], 1)[:, None]
    skin(m, P, 'paint', color, c, wear=.12)


def plane(level):
    """A little club aeroplane with its wings on top, freshly washed and tied down. It is pleased to see everybody."""
    m = Model(level, 92)
    m.ground, m.reach = 0., 1.6
    f = {0: 3, 1: 1, 2: 1}[level]
    S = smooth(BODY, f)
    if level == 2:
        S = S[[0, 2, 4, 6, 8, 11]]
    mid = np.stack([0 * S[:, 0], (S[:, 2] + S[:, 3]) / 2, S[:, 0]], 1)[:, None]
    k = {0: 1, 1: .5, 2: .3}[level]
    band = lambda a, b, n: np.linspace(a, b, max(2, int(round(n * k)) + 1))
    # White above, a stripe along the side, red below: three sheets, so that the edges are sharp.
    for a, b, n, c in ((-92, 92, 26, WHITE), (92, 107, 4, CYAN), (107, 253, 20, VERM), (253, 268, 4, CYAN)):
        skin(m, around(S, band(a, b, n)), 'paint', c, mid, wear=.10)
    # Its face: a dark mouth that smiles, and two lamps.
    z = -3.43
    with m.at(0, 0, z):
        for s in (-1, 1):
            with m.at(s * .285, 1.24, .035, yaw=180, pitch=90):
                m.lathe([(.088, -.05), (.092, .0), (.080, .012)] if level < 2 else [(.09, 0), (.08, .01)], 'metal', 0xc9ced0, n=18, sharp=40, wear=.1)
                m.lathe([(.080, .006), (.05, .018), (0, .022)] if level < 2 else [(.08, .01), (0, .015)], 'lamp', 0xfff0cf, n=18, sharp=80)
        q = np.linspace(-1, 1, {0: 13, 1: 7, 2: 4}[level])
        top = np.stack([.235 * q, .965 + .085 * q ** 2, 0 * q - .004], 1)
        low = np.stack([.235 * q, .965 + .085 * q ** 2 - .072 * np.sqrt(np.clip(1 - q ** 2, 0, 1)) - .004, 0 * q - .004], 1)
        P = np.concatenate([top, low]); n = len(q); i = np.arange(n - 1)
        F = np.concatenate([np.stack([i, i + 1, i + n + 1], 1), np.stack([i, i + n + 1, i + n], 1)])
        m.emit(P, np.tile([0, 0, -1.], (len(P), 1)), P[:, :2], F, 'vinyl', INK, ao=.6)
        m.emit(*(lambda t: (np.stack([.262 * np.sin(t), 1.18 + .245 * np.cos(t), 0 * t], 1), np.tile([0, 0, -1.], (len(t), 1)), np.zeros((len(t), 2)), [(0, a + 1, a) for a in range(1, len(t) - 1)]))(np.linspace(0, 2 * np.pi, {0: 33, 1: 15, 2: 9}[level])), 'paint', WHITE, wear=.1)
    # The cabin: dark glass between white frames, the wing for a roof.
    sill, roof = 1.60, 2.05
    side = [(-1.98, 1.655), (.98, 1.60), (.30, roof), (-1.22, roof)]
    for s in (-1, 1):
        pts = [(s * (.565 if y < 1.8 else .50) * (.80 if z > .9 else 1), y, z) for z, y in side]
        a = np.array(pts)
        g = np.cross(a[1] - a[0], a[3] - a[0]); g = unit(g if g[0] * s > 0 else -g)
        F = [(0, 1, 2), (0, 2, 3)] if g @ np.cross(a[1] - a[0], a[2] - a[0]) > 0 else [(0, 2, 1), (0, 3, 2)]
        m.emit(a, np.tile(g, (4, 1)), a[:, [2, 1]], F, 'vinyl', GLASS)
    for lo, hi in ((( -1.98, 1.655, .565), (-1.22, roof, .50)), ((.98, 1.60, .452), (.30, roof, .50))):
        a = np.array([(-lo[2], lo[1], lo[0]), (lo[2], lo[1], lo[0]), (hi[2], hi[1], hi[0]), (-hi[2], hi[1], hi[0])])
        g = unit(np.cross(a[1] - a[0], a[2] - a[0])); out = np.sign(lo[0] + .4)
        turned = g[2] * out < 0
        # The pane bulges, as a windscreen does.
        g = -g if turned else g
        F = [(0, 2, 1), (0, 3, 2)] if turned else [(0, 1, 2), (0, 2, 3)]
        M = unit(np.tile(g, (4, 1)) + np.array([[-.35, 0, 0], [.35, 0, 0], [.35, 0, 0], [-.35, 0, 0]]))
        m.emit(a, M, a[:, :2], F, 'vinyl', GLASS)
    if level < 2:
        w = .045
        for s in (-1, 1):
            for a, b in (((.565, 1.655, -1.98), (.50, roof, -1.22)), ((.566, 1.64, -.72), (.505, roof, -.72)), ((.560, 1.62, .18), (.503, roof, .18)), ((.452, 1.60, .98), (.50, roof, .30))):
                m.beam([a[0] * s, a[1], a[2]], [b[0] * s, b[1], b[2]], w, .03, 'paint', WHITE, up=(s, .1, 0), wear=.1)
            m.beam([.572 * s, 1.655, -1.98], [.570 * s, 1.625, .2], .04, .03, 'paint', WHITE, up=(s, 0, 0), wear=.1)
        m.beam([0, 1.66, -1.98], [0, roof, -1.22], .03, .03, 'paint', WHITE, up=(0, .7, -.7), wear=.1)
        # The door and its handle.
        for s in (-1, 1):
            for z0, z1, y0, y1 in ((-.72, -.72, .78, 1.62), (.18, .18, .84, 1.60), (-.72, .18, .78, .84)):
                m.beam([.598 * s, y0, z0], [.592 * s, y1, z1], .010, .012, 'raw', 0x5f6669, up=(s, 0, 0))
            m.box(.602 * s, 1.36, .05, .02, .03, .13, 'metal', 0x9aa2a5, bevel=.004)
    # The wing, one piece from hand to hand, its ends red, and the struts that hold it.
    n = {0: 13, 1: 7, 2: 4}[level]
    A, Y = 4.8, 2.10
    y = lambda x: Y + .018 * abs(x)
    chord = lambda x: (-1.50 + .05 * abs(x) / A, .06 - .22 * (abs(x) / A) ** 2)
    st = lambda xs, d=.088: [(x, y(x), *chord(x), d - .022 * abs(x) / A) for x in xs]
    wing(m, st({0: [-4.0, -2.6, -1.2, 0, 1.2, 2.6, 4.0], 1: [-4.0, 0, 4.0], 2: [-4.0, 0, 4.0]}[level]), 'paint', WHITE, n, wear=.08)
    for s in (-1, 1):
        e = st([s * 4.0, s * 4.12]); wing(m, e, 'paint', CYAN, n, wear=.08)
        tip = st([s * 4.12, s * 4.55]) + [(s * 4.72, y(4.7), -1.36, -.22, .045), (s * A, y(A) + .02, -1.16, -.42, .004)]
        wing(m, tip, 'paint', VERM, n, wear=.08)
        if level < 2:
            for q in (-.06, .06):
                pass
            m.tube([(.50 * s, .80, -.92), (1.55 * s, 1.44, -.86), (2.55 * s, y(2.55) - .05, -.80)], .036, 'paint', WHITE, n=9 if level == 0 else 5, wear=.12)
            for a, b, z in ((.72, 2.35, -.235), (2.42, 3.92, -.255)):      # flap and aileron, a dark seam each
                m.beam([a * s, y(a) + .062, z], [b * s, y(b) + .058, z], .012, .010, 'raw', 0x596064, up=(0, 1, 0))
        else:
            m.beam([.50 * s, .80, -.92], [2.55 * s, y(2.55) - .05, -.80], .07, .05, 'paint', WHITE)
    # The tail.
    for xs, c in (([-1.35, -.6, 0, .6, 1.35], WHITE),):
        wing(m, [(x, 1.47, 2.80 + .16 * abs(x), 3.66, .036) for x in (xs if level < 2 else xs[::2])], 'paint', c, max(3, n - 3), wear=.08)
    for s in (-1, 1):
        wing(m, [(s * 1.35, 1.47, 3.016, 3.66, .036), (s * 1.55, 1.47, 3.08, 3.62, .028), (s * 1.66, 1.47, 3.22, 3.52, .004)], 'paint', VERM, max(3, n - 3), wear=.08)
    fin = lambda h: (2.55 + 1.02 * h ** .8, 3.62 + .20 * h)
    wing(m, [(1.50 + 1.10 * h, 0, *fin(h), .040 - .014 * h) for h in ((0, .25, .55) if level < 2 else (0, .55))], 'paint', WHITE, max(3, n - 3), up=1, wear=.08)
    wing(m, [(1.50 + 1.10 * h, 0, *fin(h), .040 - .014 * h) for h in (.55, .66)], 'paint', CYAN, max(3, n - 3), up=1, wear=.08)
    wing(m, [(1.50 + 1.10 * h, 0, *fin(h), .040 - .014 * h) for h in (.66, .95)] + [(2.60, 0, 3.66, 3.78, .004)], 'paint', VERM, max(3, n - 3), up=1, wear=.08)
    with m.at(0, 2.58, 3.72):                            # the red lamp on top
        m.lathe([(.035, 0), (.035, .02), (.030, .05), (.016, .072), (0, .078)], 'lamp', 0xff2a10, n=10, sharp=70)
    # Three wheels in trousers.
    for x, z, r, c in ((-1.12, -.22, .23, WHITE), (1.12, -.22, .23, WHITE), (0, -2.72, .20, WHITE)):
        with m.at(x - .075, r, z, roll=-90):
            m.lathe([(r * .55, 0), (r * .92, .008), (r, .035), (r, .115), (r * .92, .142), (r * .55, .15)], 'raw', 0x1d1e20, n=22, sharp=40, wear=.4)
        spat(m, x, r + .035, z, r, .118, c, level)
        if level < 2:
            spat_y = r + r * 1.12
            if x:
                m.beam([np.sign(x) * .42, .70, z - .02], [x, spat_y, z], .15, .035, 'paint', WHITE, wear=.12)
            else:
                m.tube([(0, .72, z + .04), (0, spat_y - .02, z)], .035, 'metal', 0xc4cacc, n=9 if level == 0 else 5, wear=.1)
        else:
            m.beam([np.sign(x) * .42, .70, z], [x, r * 2, z], .15, .05, 'paint', WHITE)
    # Blocks at its wheels and ropes to the ground, for the wind here is no joke.
    if level < 2:
        for s in (-1, 1):
            for q in (-1, 1):
                m.prism([(-.10, 0), (.10, 0), (.03 * q + .02, .13), (.03 * q - .05, .13)], s * 1.12 - .13, s * 1.12 + .13, 'paint', AMBER, wear=.7) if False else m.box(s * 1.12, .05, -.22 + q * .40, .26, .10, .12, 'paint', AMBER, bevel=.02 if level == 0 else 0, wear=.7)
            m.tube(m.sag((2.62 * s, y(2.6) - .10, -.80), (2.95 * s, .02, -.70), .05, n=8 if level == 0 else 4), .011 if level == 0 else .016, 'raw', 0xe8dfc4, n=5 if level == 0 else 3)
            m.box(2.95 * s, .03, -.70, .05, .14, .05, 'metal', 0x8b9194, bevel=.006 if level == 0 else 0, wear=.5)
    return m


def prop(level):
    """Three blades with amber ends round a red nose. Turns about z, its middle at the origin."""
    m = Model(level, 93)
    m.ground, m.reach = -99., .5
    with m.at(0, 0, 0, pitch=-90):
        m.lathe([(.150, 0), (.146, .06), (.118, .16), (.066, .25), (0, .29)] if level < 2 else [(.15, 0), (.1, .18), (0, .29)], 'paint', VERM, n={0: 24, 1: 12, 2: 8}[level], sharp=60, wear=.1)
    n = {0: 9, 1: 4, 2: 2}[level]
    for a in (0, 120, 240):
        with m.at(0, 0, -.07, roll=a):
            for lo, hi, c, k in ((.10, .74, 0x23282c, n), (.74, .92, AMBER, max(2, n // 3))):
                q = np.linspace(lo, hi, k + 1)
                w = .085 * np.sin(np.clip((q + .10) / 1.06, 0, 1) * np.pi) ** .55 + .012
                th = np.radians(62 - 46 * (q / .92))
                a0 = np.stack([-w * np.cos(th), q, w * np.sin(th)], 1); b0 = np.stack([w * np.cos(th), q, -w * np.sin(th)], 1)
                nr = np.stack([np.sin(th), 0 * q, np.cos(th)], 1)
                for s in (-1, 1):
                    P = np.concatenate([a0 + nr * .008 * s, b0 + nr * .008 * s]); i = np.arange(k)
                    F = np.concatenate([np.stack([i, i + 1, i + k + 2], 1), np.stack([i, i + k + 2, i + k + 1], 1)])
                    g = np.cross(P[F[0, 1]] - P[F[0, 0]], P[F[0, 2]] - P[F[0, 0]])
                    if g @ nr[0] * s < 0:
                        F = F[:, ::-1]
                    m.emit(P, np.concatenate([unit(nr * s + [0, 0, 0])] * 2), P[:, :2], F, 'paint', c, wear=.25)
    return m


MODELS = {'cone': cone, 'plane': plane, 'plane-prop': prop}
HOMES = {}
