"""The driftwood fence, the stone where the elves live, the parcel they send, the snow toys and the candles of the dark."""
import numpy as np
from kit import Model, unit, tint

AMBER, VERM, CYAN, WHITE = 0xffb914, 0xff4c25, 0x37bfe6, 0xf4f7f8


def trunk(m, y0, y1, r0, r1, seed, n, k, color, surf='wood', wear=.95, bend=.03):
    """A piece of driftwood: never round, never straight, split where it dried."""
    r = np.random.default_rng(seed)
    ph = r.uniform(0, 6.28, 6)
    t, s = np.linspace(0, 2 * np.pi, n + 1), np.linspace(0, 1, k + 1)
    P, UV = [], []
    for q in s:
        y = y0 + (y1 - y0) * q
        R = (r0 + (r1 - r0) * q) * (1 + .13 * np.cos(2 * t + ph[0] + 1.4 * q) + .07 * np.cos(3 * t + ph[1] - 2 * q) + .05 * np.cos(5 * t + ph[2] + 3 * q))
        if n > 9:
            R = R * (1 - .20 * np.exp(-((np.mod(t - ph[3] - .5 * q + np.pi, 2 * np.pi) - np.pi) / .13) ** 2))
        P.append(np.stack([bend * np.sin(2.2 * q + ph[4]) + R * np.sin(t), np.full(n + 1, y), bend * np.sin(2.9 * q + ph[5]) + R * np.cos(t)], 1))
        UV.append(np.stack([t * r0, np.full(n + 1, y)], 1))
    P = np.array(P)
    N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
    N[:, 0] = N[:, -1] = N[:, 0] + N[:, -1]
    if (N * (P - P.mean(1, keepdims=True))).sum(-1).mean() < 0:
        N = -N
    i, j = np.meshgrid(np.arange(n), np.arange(k))
    q = (j * (n + 1) + i).ravel()
    F = np.concatenate([np.stack([q, q + 1, q + n + 2], 1), np.stack([q, q + n + 2, q + n + 1], 1)])
    m.emit(P.reshape(-1, 3), unit(N.reshape(-1, 3)), np.array(UV).reshape(-1, 2), F, surf, color, wear=wear)
    c = P[-1][:-1]
    m.emit(c, np.tile([0, 1., 0], (n, 1)), c[:, [0, 2]], [(0, a, a + 1) for a in range(1, n - 1)], surf, color, wear=wear)


def fence_post(level):
    """About its own middle, 1.7 m of it, the lower half metre in the ground."""
    m = Model(level, 81)
    m.ground, m.reach = -.35, .4
    trunk(m, -.85, .85, .092, .068, 81, {0: 16, 1: 8, 2: 5}[level], {0: 9, 1: 4, 2: 1}[level], 0xa89d8b)
    if level < 2:
        for y in (-.18, .22, .62):
            m.tube([(-.10, y, .0), (-.02, y + .006, .095), (.10, y, .0)], .004 if level == 0 else .007, 'metal', 0x9aa2a4, n=5, wear=.6)
    return m


def fence_net(level):
    """Between two posts, 2.8 m: sheep net with a strand above, and wool where a sheep has scratched itself."""
    m = Model(level, 82)
    m.ground, m.reach = -99., .2
    W, H = 1.4, .94
    x = np.linspace(-W, W, {0: 13, 1: 7, 2: 3}[level])
    sag = .03 * (1 - (x / W) ** 2)
    n = len(x)
    P = np.concatenate([np.stack([x, 0 * x + .04, .03 * np.sin(x * 3)], 1), np.stack([x, H - sag, 0 * x], 1)])
    k = np.arange(n - 1)
    F = np.concatenate([np.stack([k, k + 1, k + n + 1], 1), np.stack([k, k + n + 1, k + n], 1)])
    m.emit(P, np.tile([0, .3, 1.], (2 * n, 1)), np.stack([P[:, 0], P[:, 1]], 1), F, 'net', 0xb9c1c2, wear=.30, ao=.95)
    for y in ((H, 1.12) if level < 2 else (H,)):
        m.tube([(a, y - 1.2 * b, 0) for a, b in zip(x, sag)], .0045 if level == 0 else .008, 'metal', 0xb2babb, n=5 if level == 0 else 3, caps=False, wear=.3)
    r = np.random.default_rng(82)
    for a, y in ((-.62, .74), (.38, .58), (.95, .90))[:{0: 3, 1: 3, 2: 0}[level]]:
        with m.at(a, y, .01, roll=r.uniform(-30, 30)):
            m.lathe([(.002, -.12), (.028, -.07), (.045, 0), (.030, .04), (.002, .06)], 'bloom', 0xf4f0e4, n=8, sharp=80, ao=.95)
            if level == 0:
                for _ in range(26):
                    d = unit(r.normal(0, 1, 3) + [0, -.8, 0]) * r.uniform(.05, .13)
                    e = unit(np.cross(d, [0, 0, 1.])) * .004
                    m.emit(np.array([-e, e, d]), np.tile([0, .4, 1.], (3, 1)), np.zeros((3, 2)), [(0, 1, 2)], 'bloom', 0xfaf6ea, ao=.95)
    return m


def boulder(m, c, size, seed, nu, nv, color=0x7c7d74, moss=.55, flat=.0):
    """A block of lava rounded by the ice, with moss on its back."""
    r = np.random.default_rng(seed)
    a, b = np.meshgrid(np.linspace(0, 2 * np.pi, nu + 1), np.linspace(.02, np.pi * .72, nv + 1))
    d = np.stack([np.sin(b) * np.cos(a), np.cos(b), np.sin(b) * np.sin(a)], -1)
    q = np.zeros(d.shape[:2])
    for f, w in ((1.3, .22), (2.3, .15), (4.1, .08), (7.7, .045), (13., .022)):
        o = r.uniform(-9, 9, (3, 3))
        q += w * np.sin((d @ o[0]) * f * .35 + o[1, 0]) * np.sin((d @ o[2]) * f * .33 + o[1, 1])
    # Struck flat here and there, as blocks of basalt are.
    for _ in range(7):
        v = unit(r.normal(0, 1, 3) * [1, .7, 1]); lim = r.uniform(.70, .88)
        reach = (d @ v)
        q = np.where(reach > .3, np.minimum(1 + q, lim / np.maximum(reach, .3) + .05 * q) - 1, q)
    P = d * (1 + q)[..., None] * np.asarray(size, float) + np.asarray(c, float)
    N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
    N[:, 0] = N[:, -1] = N[:, 0] + N[:, -1]
    if (N * (P - np.asarray(c, float))).sum(-1).mean() < 0:
        N = -N
    N[0] = (0, 1, 0)
    N = unit(N)
    w = nu + 1
    i, j = np.meshgrid(np.arange(nu), np.arange(nv))
    k = (j * w + i).ravel()
    F = np.concatenate([np.stack([k, k + 1, k + w + 1], 1), np.stack([k, k + w + 1, k + w], 1)])
    X, M = P.reshape(-1, 3), N.reshape(-1, 3)
    g = np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]])
    ok = np.linalg.norm(g, axis=1) > 1e-9
    F, g = F[ok], g[ok]
    if (g * M[F].sum(1)).sum() < 0:
        F = F[:, ::-1]
    # Round the block and over it, so that no side is drawn out into stripes.
    girth = .5 * (size[0] + size[2])
    uv = np.stack([a.ravel() * girth * .92, b.ravel() * .5 * (girth + size[1])], 1)
    m.emit(X, M, uv, F, 'stone', color, wear=.4)
    # The moss dips into the rock where it ends, so its edge follows no triangle.
    lies = np.clip((M[:, 1] + .14 * np.sin(X @ [3.1, 2., 4.3]) + .08 * np.sin(X @ [9.1, 7., -8.3]) - moss) / .16, -1, 1)
    some = (lies[F] > -.9).any(1)
    if some.any():
        m.emit(X + M * (.045 * lies)[:, None], M, uv, F[some], 'turf', 0x6f8a35, wear=.3)
    return X, M


def elfstone(level):
    """Three metres of lava with a small red door in it. Nobody has ever seen it open."""
    m = Model(level, 83)
    m.ground, m.reach = 0., 1.5
    nu, nv = {0: (72, 34), 1: (28, 14), 2: (12, 6)}[level]
    X, N = boulder(m, (0, .2, -.35), (1.9, 2.75, 1.6), 9, nu, nv)
    boulder(m, (1.75, .0, .25), (1.05, 1.25, .95), 14, nu // 2 + 2, nv // 2 + 1)
    boulder(m, (-1.85, -.05, .1), (.85, .85, .8), 23, nu // 2 + 2, nv // 2 + 1)
    # The front of the house stands a little proud of the rock.
    z = 1.30
    with m.at(-.12, 0, z, yaw=-6):
        arch = lambda w, h, n: [(-w, 0)] + [(w, 0)] + [(w * np.cos(t), h + w * np.sin(t)) for t in np.linspace(0, np.pi, n)]
        n = {0: 13, 1: 7, 2: 4}[level]
        m.prism(arch(.50, .78, n), -.5, .0, 'stone', 0x8d8c82, wear=.3)
        m.prism(arch(.41, .78, n), -.4, .035, 'wood', 0xf1ead8, wear=.45)
        m.prism(arch(.33, .78, n), -.3, .055, 'paint', 0xd3281c, wear=.35)
        if level < 2:
            for x in (-.2, -.07, .07, .2):
                m.box(x, .52, .057, .008, .98, .008, 'wood', 0x7c150e, bevel=0)
            for y in (.28, .82):
                m.box(-.10, y, .064, .44, .04, .014, 'metal', 0x20262b, bevel=.003, wear=.5)
            with m.at(.2, .56, .085):
                m.lathe([(.002, -.03), (.022, -.02), (.028, 0), (.022, .02), (.002, .03)], 'gold', 0xffc654, n=10)
            # A light over the step, and a slab to stand on.
            m.box(0, 1.36, .07, .12, .16, .12, 'metal', 0x20262b, bevel=.006)
            m.box(0, 1.35, .075, .09, .11, .125, 'lamp', 0xffb040, bevel=0)
            m.box(0, .02, .32, 1.05, .12, .5, 'stone', 0x94948b, bevel=.02, wear=.3)
    # Windows set into the rock, wherever its face is at that height.
    for x, y in ((-1.05, 1.15), (.92, 1.30), (.18, 2.05)):
        k = np.argmin((X[:, 0] - x) ** 2 + (X[:, 1] - y) ** 2 + 9 * (X[:, 2] < 0))
        o = X[k] - N[k] * .085
        with m.at(*o, yaw=np.degrees(np.arctan2(N[k][0], N[k][2])), pitch=-np.degrees(np.arcsin(np.clip(N[k][1], -.35, .35)))):
            m.box(0, 0, 0, .46, .46, .22, 'wood', 0xf1ead8, bevel=.012, wear=.45)
            m.box(0, 0, .06, .36, .36, .12, 'lamp', 0xffb648, bevel=0)
            if level < 2:
                m.box(0, 0, .125, .03, .36, .02, 'wood', 0xf1ead8, bevel=0, wear=.4)
                m.box(0, 0, .125, .36, .03, .02, 'wood', 0xf1ead8, bevel=0, wear=.4)
    if level < 2:                                       # a chimney pipe with a hat
        with m.at(-.42, 2.72, -.3, roll=6):
            m.lathe([(.085, -.5), (.085, .30), (.10, .30), (.10, .34), (.0, .36)], 'metal', 0x3b4348, n=14, wear=.6)
            m.lathe([(.17, .44), (.0, .56)], 'metal', 0x3b4348, n=14, wear=.6)
            m.lathe([(.0, .43), (.17, .44)], 'metal', 0x3b4348, n=14, wear=.6)
    r = np.random.default_rng(83)
    if level < 2:                                       # white pebbles lead to the step
        for i in range(16):
            s = -1 if i % 2 else 1
            y = i // 2 * .30
            with m.at(-.2 + s * (.62 + .05 * r.random()) + .1 * np.sin(y * 2), .02, 1.95 + y, yaw=r.uniform(0, 360)):
                m.lathe([(.001, -.05), (.085, -.02), (.10, .02), (.065, .065), (.001, .08)], 'stone', 0xe9ece8, n=9, sharp=80)
    return m


def turnip(level):
    """The golden turnip: as big as a sheep, with the rings and the crooked root of a real one, and a head of leaves. Its middle at the origin."""
    m = Model(level, 95)
    m.ground, m.reach = -99., .5
    r = np.random.default_rng(95)
    n, k = {0: (44, 30), 1: (18, 12), 2: (9, 6)}[level]
    prof = np.array([(.0, -.86), (.018, -.80), (.045, -.68), (.085, -.56), (.17, -.45), (.30, -.33), (.40, -.18), (.445, .0), (.44, .14), (.39, .27), (.29, .35), (.17, .385), (.10, .39), (.0, .40)])
    t = np.linspace(0, len(prof) - 1, k + 1)
    R, Y = (np.interp(t, np.arange(len(prof)), prof[:, i]) for i in (0, 1))
    a = np.linspace(0, 2 * np.pi, n + 1)
    q = np.linspace(0, 1, k + 1)[:, None]
    lump = 1 + .035 * np.sin(3 * a + 1) + .025 * np.sin(5 * a + 4 * Y[:, None])
    if level == 0:                                      # the rings round its shoulder and the seams down its side
        lump = lump - .020 * np.exp(-((Y[:, None] - .20 - .015 * np.sin(4 * a)) / .014) ** 2) - .016 * np.exp(-((Y[:, None] - .275 - .01 * np.sin(3 * a)) / .012) ** 2) - .012 * np.clip(np.sin(9 * a + 2 * np.sin(5 * Y[:, None])), .6, 1)
    bend = .10 * np.clip(-Y - .42, 0, 1) ** 1.3 * 2.2
    P = np.stack([R[:, None] * lump * np.sin(a) + bend[:, None], np.repeat(Y[:, None], n + 1, 1), R[:, None] * lump * np.cos(a)], -1)
    N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
    c = np.stack([bend, Y, 0 * Y], 1)[:, None]
    if (N * (P - c)).sum() < 0:
        N = -N
    N[:, 0] = N[:, -1] = N[:, 0] + N[:, -1]
    N[0], N[-1] = (0, -1, 0), (0, 1, 0)
    i, j = np.meshgrid(np.arange(n), np.arange(k))
    z = (j * (n + 1) + i).ravel()
    F = np.concatenate([np.stack([z, z + 1, z + n + 2], 1), np.stack([z, z + n + 2, z + n + 1], 1)])
    X, M = P.reshape(-1, 3), unit(N.reshape(-1, 3))
    g = np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]])
    ok = np.linalg.norm(g, axis=1) > 1e-9
    F, g = F[ok], g[ok]
    if (g * M[F].sum(1)).sum() < 0:
        F = F[:, ::-1]
    m.emit(X, M, np.stack([np.tile(a, k + 1) * .42, X[:, 1]], 1), F, 'gold', 0xffc02e)
    m.parts[-1]['T'] = m.parts[-1]['T'] * np.where(X[:, 1] > .24, .80, 1.)[:, None]
    # The leaves: a stalk each and a blade with a wave in its edge, seen from both sides.
    many, bits = {0: (9, 11), 1: (7, 5), 2: (5, 2)}[level]
    for b in range(many):
        w = b * 6.283 / many + r.normal(0, .12)
        lean, tall, wide = r.uniform(.16, .62), r.uniform(.62, .90), r.uniform(.13, .18)
        s = np.linspace(0, 1, bits + 1)
        out = .06 + tall * (lean * s + .42 * lean * s ** 2.6)
        up = .36 + tall * (s - .34 * s ** 3 * (.6 + lean))
        half = np.where(s < .30, .016, .016 + wide * np.sin(np.clip((s - .30) / .70, 0, 1) ** .8 * np.pi) ** .75)
        wave = .030 * np.sin(s * 17 + b) * (s > .3)
        d, e = np.array([np.sin(w), 0, np.cos(w)]), np.array([np.cos(w), 0, -np.sin(w)])
        mid = out[:, None] * d + up[:, None] * np.array([0, 1., 0])
        rows = [mid - half[:, None] * e + (wave + .35 * half)[:, None] * np.array([0, 1., 0]), mid, mid + half[:, None] * e + (.35 * half - wave)[:, None] * np.array([0, 1., 0])]
        Q = np.stack(rows, 1)
        G = np.cross(np.gradient(Q, axis=1), np.gradient(Q, axis=0))
        G = unit(np.where(G[..., 1:2] < 0, -G, G).reshape(-1, 3) + 1e-9)
        i, j = np.meshgrid(np.arange(2), np.arange(bits))
        z = (j * 3 + i).ravel()
        f = np.concatenate([np.stack([z, z + 1, z + 4], 1), np.stack([z, z + 4, z + 3], 1)])
        V = Q.reshape(-1, 3)
        h = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]])
        if (h * G[f].sum(1)).sum() < 0:
            f = f[:, ::-1]
        uv = np.stack([np.tile([-1, 0, 1], bits + 1) * .15, np.repeat(s, 3) * tall], 1)
        for sg in (1, -1):
            m.emit(V, G * sg, uv, f if sg > 0 else f[:, ::-1], 'turf', [0x62943a, 0x72a546, 0x588534][b % 3])
            m.parts[-1]['T'] = m.parts[-1]['T'] * np.where(np.tile([0, 1, 0], bits + 1)[:, None] > 0, 1.35, 1.)
    return m


def gift(level):
    """A parcel, half a metre each way, in the colours of the festival with a bow as big as itself."""
    m = Model(level, 84)
    m.ground, m.reach = -99., .4
    s = .27
    m.box(0, 0, 0, 2 * s, 2 * s, 2 * s, 'paint', VERM, bevel=.018, wear=.0)
    for q in (0, 90):
        with m.at(yaw=q):
            m.box(0, 0, 0, .13, 2 * s + .016, 2 * s + .016, 'vinyl', WHITE, bevel=.004)
    if level < 2:
        n = {0: 17, 1: 8}[level]
        for a in (45, 135, 225, 315):
            with m.at(0, s + .01, 0, yaw=a):
                t = np.linspace(0, 1, n)
                x = .24 * np.sin(np.pi * t) * (1 - .15 * t)
                y = .20 * np.sin(2 * np.pi * t * .94) * .9 + .06 * t
                P = np.concatenate([np.stack([x, y, 0 * t - .055 * np.sin(np.pi * t) - .01], 1), np.stack([x, y, 0 * t + .055 * np.sin(np.pi * t) + .01], 1)])
                k = np.arange(n - 1)
                F = np.concatenate([np.stack([k, k + n, k + 1], 1), np.stack([k + 1, k + n, k + n + 1], 1)])
                N = unit(np.concatenate([np.stack([np.gradient(y), -np.gradient(x), 0 * t], 1)] * 2) + 1e-9)
                m.emit(P, N, P[:, [0, 2]], F, 'vinyl', WHITE)
                m.emit(P, -N, P[:, [0, 2]], F[:, ::-1], 'vinyl', WHITE)
        m.lathe([(.001, s - .01), (.05, s + .01), (.055, s + .05), (.03, s + .08), (.001, s + .09)], 'vinyl', WHITE, n=12)
    return m


def drift(level):
    """A drift one metre across and one high, for the game to stretch: a long back, a steep lee side with a lip that the wind has cut."""
    m = Model(level, 85)
    m.ground, m.reach = 0., .5
    nu, nv = {0: (56, 20), 1: (24, 9), 2: (10, 4)}[level]
    a, q = np.meshgrid(np.linspace(0, 2 * np.pi, nu + 1), np.linspace(0, 1, nv + 1))
    x, z = .5 * q * np.cos(a) * (1 + .06 * np.sin(3 * a + 1)), .5 * q * np.sin(a) * (1 + .05 * np.sin(2 * a + 2))
    u = np.clip(np.hypot((x - .07) / .52, z / .51), 0, 1)
    y = (1 - u ** 2) ** 1.3 * (1 + .10 * np.sin(x * 9 + z * 5)) + .035 * np.sin(x * 26 + 3 * np.sin(z * 7)) * (1 - u) + .02 * np.sin(z * 31 + x * 11) * (1 - u)
    y = y - .05 * (q > .98)
    P = np.stack([x, y, z], -1)
    N = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1))
    N[:, 0] = N[:, -1] = N[:, 0] + N[:, -1]
    if N[..., 1].mean() < 0:
        N = -N
    N[0] = (0, 1, 0)
    w = nu + 1
    i, j = np.meshgrid(np.arange(nu), np.arange(nv))
    k = (j * w + i).ravel()
    F = np.concatenate([np.stack([k, k + 1, k + w + 1], 1), np.stack([k, k + w + 1, k + w], 1)])
    X, M = P.reshape(-1, 3), unit(N.reshape(-1, 3))
    g = np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]])
    ok = np.linalg.norm(g, axis=1) > 1e-9
    F, g = F[ok], g[ok]
    if (g * M[F].sum(1)).sum() < 0:
        F = F[:, ::-1]
    m.emit(X, M, X[:, [0, 2]] * 3, F, 'snow', 0xf3f7fc)
    return m


def lump(level, seed, size, nu, dents):
    m = Model(level, seed)
    m.ground, m.reach = -99., .5
    r = np.random.default_rng(seed)
    n = {0: nu, 1: nu // 2, 2: 8 if size > .5 else 6}[level]
    a, b = np.meshgrid(np.linspace(0, 2 * np.pi, n + 1), np.linspace(0, np.pi, n // 2 + 1))
    d = np.stack([np.sin(b) * np.cos(a), np.cos(b), np.sin(b) * np.sin(a)], -1)
    q = np.zeros(d.shape[:2])
    for _ in range(9):
        o = r.normal(0, 1, 3)
        q += dents / 3 * np.sin(d @ o * r.uniform(1.5, 6) + r.uniform(0, 6.28))
    P = d * (size * (1 + q))[..., None]
    N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
    N[:, 0] = N[:, -1] = N[:, 0] + N[:, -1]
    if (N * P).sum(-1).mean() < 0:
        N = -N
    N[0], N[-1] = [0, 1, 0], [0, -1, 0]
    w = n + 1
    i, j = np.meshgrid(np.arange(n), np.arange(n // 2))
    k = (j * w + i).ravel()
    F = np.concatenate([np.stack([k, k + 1, k + w + 1], 1), np.stack([k, k + w + 1, k + w], 1)])
    X, M = P.reshape(-1, 3), unit(N.reshape(-1, 3))
    g = np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]])
    ok = np.linalg.norm(g, axis=1) > 1e-9
    F, g = F[ok], g[ok]
    if (g * M[F].sum(1)).sum() < 0:
        F = F[:, ::-1]
    m.emit(X, M, np.stack([X[:, 0] + X[:, 1] * .6, X[:, 2] + X[:, 1] * .8], 1) * (1.2 if size > .5 else 1), F, 'snow', 0xf4f8fd)
    return m


def jar(level):
    """A jam jar with a candle in it, a foot high, on a wire."""
    m = Model(level, 87)
    m.ground, m.reach = 0., .2
    m.lathe([(.0, .012), (.095, .012), (.105, .04), (.105, .22), (.075, .265), (.075, .28)], 'lamp', 0xffa63c, n=16, sharp=40)
    m.lathe([(.082, .27), (.085, .27), (.085, .305), (.06, .312), (.06, .27)], 'metal', 0xb9c0c2, n=16, wear=.3)
    if level == 0:
        t = np.linspace(0, np.pi, 11)
        m.tube([(.09 * np.cos(a), .285 + .16 * np.sin(a), 0) for a in t], .005, 'metal', 0x8d9698, n=5)
    return m


def mark(level):
    """A pole with a pennant's place at its top: it stands beside whatever throws a car into the air."""
    m = Model(level, 88)
    m.ground, m.reach = 0., .3
    for k in range(5):
        m.tube([(0, -.35 if k == 0 else k * .44, 0), (0, (k + 1) * .44, 0)], .036, 'paint', WHITE if k % 2 else VERM, n=10, caps=k == 4, wear=.4)
    if level < 2:
        m.lathe([(.002, 2.19), (.055, 2.21), (.066, 2.26), (.045, 2.31), (.002, 2.33)], 'gold', 0xffc654, n=12, sharp=80)
    return m


def boards(level):
    """Four old planks laid down on the turf so that wheels do not sink in, their front ends dipped in yellow. Along z, two metres and a half."""
    m = Model(level, 89)
    m.ground, m.reach = 0., .3
    r = np.random.default_rng(89)
    if level == 2:
        m.box(0, .045, .13, 2.9, .055, 1.96, 'wood', 0x9b8f7d, bevel=0, wear=.9)
        m.box(0, .046, -1.0, 2.9, .057, .34, 'paint', AMBER, bevel=0, wear=.5)
        return m
    for k in range(5):
        x = (k - 2) * .60
        with m.at(x + r.normal(0, .02), .045, r.normal(0, .05), yaw=r.normal(0, 1.2)):
            m.box(0, 0, 0, .50, .055, 2.2, 'wood', 0x9b8f7d, bevel=.007, wear=.9, div=0)
            m.box(0, .001, -1.12, .502, .057, .34, 'paint', AMBER, bevel=.007, wear=.5)
    return m


MODELS = {'fence-post': fence_post, 'fence-net': fence_net, 'elfstone': elfstone, 'gift': gift, 'turnip': turnip, 'drift': drift,
          'snowball': lambda l: lump(l, 86, 1., 40, .055), 'snow-a': lambda l: lump(l, 91, .24, 14, .28), 'snow-b': lambda l: lump(l, 92, .15, 16, .30),
          'jar': jar, 'mark': mark, 'boards': boards}
HOMES = {}
