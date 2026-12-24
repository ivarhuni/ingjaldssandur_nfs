"""What the land round the farms carries: fallen turf walls, the boat house at Sæból with its boat,
and the small things by a door that say who lives there."""
import numpy as np
from kit import Model, lines, tint, unit
from parts import (WHITE, TRIM, ZINC, wall, window, door, sheet, ridge, bulkhead, drift, fade, snowed)
from houses import pitched
from yard import rock, cushion

GRASS, HAY, SOD = 0x56683a, 0x7d7747, 0x54432f


def noise(x, y, k=0.):
    return (np.sin(x * 2.3 + k) * np.cos(y * 2.9 + k * 1.7) + .6 * np.sin(x * 5.1 - y * 3.7 + k * 2.3) + .4 * np.cos(x * 9.3 + y * 8.1 + k)) / 2


def loaf(m, L, foot, crown, high, seed=0., z0=0., ends=(True, True), color=GRASS, step=.16, surf='turf', y0=-.35, grow=1.):
    """A wall of turf along x that has settled: broad below, rounded above, with a rolled lip of grass."""
    nx = max(2, int(L / (step if m.level == 0 else step * 2.4 if m.level == 1 else L)))
    ny = (13, 7, 4)[m.level]
    x = np.linspace(-L / 2, L / 2, nx + 1)
    t = np.linspace(-1, 1, ny + 1)
    X, T_ = np.meshgrid(x, t)
    near = np.ones_like(X)
    for on, e in ((ends[0], X + L / 2), (ends[1], L / 2 - X)):
        if on:
            near = near * np.sqrt(np.clip(e / min(.55, L / 3), 0, 1))
    H = high * (1 + .16 * noise(X, X * .3, seed)) * (.25 + .75 * near)
    a = np.abs(T_)
    side = np.sign(T_) * np.where(a > .55, crown / 2 + (foot - crown) / 2 * np.clip((a - .55) / .45, 0, 1) ** 1.1, crown / 2 * (a / .55))
    Y = y0 + (H - y0) * np.where(a > .55, 1 - np.clip((a - .55) / .45, 0, 1) ** 1.5, 1 + .05 * np.cos(a / .55 * np.pi / 2))
    side = side * (.55 + .45 * near) + .05 * noise(X, Y * 3, seed + 2)
    Y = Y + .035 * noise(X * 2.4, T_ * 3, seed + 4) * (a < .9)
    P = np.stack([X, Y, z0 + side], -1)
    N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
    if N[ny // 2, nx // 2, 1] < 0:
        N = -N
    n = nx + 1
    i, j = np.meshgrid(np.arange(nx), np.arange(ny))
    q = (j * n + i).ravel()
    F = np.concatenate([np.stack([q, q + 1, q + n + 1], 1), np.stack([q, q + n + 1, q + n], 1)])
    X3 = P.reshape(-1, 3)
    if np.cross(X3[F[0, 1]] - X3[F[0, 0]], X3[F[0, 2]] - X3[F[0, 0]]) @ N.reshape(-1, 3)[F[0, 0]] < 0:
        F = F[:, ::-1]
    dry = np.clip(.5 + .9 * noise(X * 1.7, T_ * 2, seed + 7), 0, 1)[..., None]
    bare = np.clip((a - .62) * 3, 0, 1)[..., None] * np.clip(.35 + 1.2 * noise(X * 1.3, T_, seed + 9), 0, 1)[..., None]
    T3 = tint(color) * (1 - .55 * dry) + tint(HAY) * .55 * dry
    T3 = T3 * (1 - bare) + tint(SOD) * bare
    m.emit(X3, N.reshape(-1, 3), np.stack([X, np.cumsum(np.full_like(T_, foot / ny), 0)], -1).reshape(-1, 2), F, surf, T3.reshape(-1, 3), stain=.1)
    if m.level == 0:
        r = np.random.default_rng(int(seed * 97) + 5)
        for k in range(int(L * 26 * grow)):
            px, pt = r.uniform(-L / 2, L / 2), r.uniform(-.72, .72)
            col, row = np.clip((px + L / 2) / L * nx, 0, nx), (pt + 1) / 2 * ny
            tuft(m, P[int(row), int(col)] + [0, -.02, 0], r, .10 + .13 * r.random())


def tuft(m, at, r, high, blades=6, color=None):
    """Grass that has not been cut: single blades that lean out from one root."""
    P, N, UV, F, T = [], [], [], [], []
    for k in range(blades):
        a = r.uniform(0, 2 * np.pi)
        d = np.array([np.cos(a), 0, np.sin(a)])
        w = np.array([-d[2], 0, d[0]]) * high * r.uniform(.045, .075)
        h, out = high * r.uniform(.7, 1.25), high * r.uniform(.12, .6)
        root = np.asarray(at) + d * high * r.uniform(0, .18)
        mid, tip = root + d * out * .35 + [0, h * .62, 0], root + d * out + [0, h * .95, 0]
        i = len(P)
        P += [root - w, root + w, mid - w * .8, mid + w * .8, tip]
        N += [unit(d * .4 + [0, 1, 0])] * 5
        UV += [(0, 0), (.01, 0), (0, h * .6), (.01, h * .6), (.005, h)]
        F += [(i, i + 1, i + 3), (i, i + 3, i + 2), (i + 2, i + 3, i + 4), (i, i + 3, i + 1), (i, i + 2, i + 3), (i + 2, i + 4, i + 3)]
        c = tint(color or [0x4c6432, 0x5c7238, 0x857f47][r.integers(3)])
        T += [c * .55, c * .55, c, c, c * 1.15]
    m.emit(np.array(P), np.array(N), np.array(UV), np.array(F), 'leaf', np.clip(np.array(T), 0, 1), ao=np.tile([.45, .45, .85, .85, 1.], blades))


def stones(m, L, z, high, r, y=-.1, size=.3):
    """Two or three courses of dry stone along x at the depth z."""
    row = 0
    while y < high:
        x = -L / 2 + r.uniform(0, .15)
        h = size * r.uniform(.30, .42)
        while x < L / 2 - .1:
            a = size * r.uniform(.45, .8)
            if r.random() < .9 - .16 * row:
                with m.at(x + a, y + h, z + r.uniform(-.05, .05), yaw=r.uniform(-9, 9), pitch=r.uniform(-6, 6), roll=r.uniform(-5, 5)):
                    rock(m, a * 1.02, h * 1.06, size * .55, r)
            x += 2 * a
        y += 2 * h * .92
        row += 1


def ruin(k):
    """A metre and a half of a wall that fell in long ago."""
    def make(level):
        m = Model(level, 80 + k)
        m.reach = 1.4
        r = m.random
        loaf(m, 1.75, 1.25, .5, [.92, .70, .50][k], seed=3.1 * k + 1, ends=(True, True))
        if level < 2 or k == 0:
            stones(m, 1.55, .47, [.42, .3, .12][k], r, size=.26 if level < 2 else .5)
            stones(m, 1.4, -.49, [.3, .32, .1][k], r, size=.26 if level < 2 else .5)
        if level == 0:
            for i in range([2, 4, 5][k]):
                with m.at(r.uniform(-.8, .8), .02, r.choice([-1, 1]) * r.uniform(.75, 1.15), yaw=r.uniform(0, 180), roll=r.uniform(-20, 20)):
                    rock(m, r.uniform(.09, .2), r.uniform(.06, .11), r.uniform(.08, .15), r)
        return m
    return make


def naust(level):
    """The boat house at Sæból: walls of stone and turf, a timber front to the sea and an iron roof held down with stones."""
    m = Model(level, 90)
    r = m.random
    w, d, h, rise = 4.3, 7.6, 1.95, 1.35
    for s in (-1, 1):
        with m.at(s * (w / 2 + .42), 0, 0, yaw=90):
            loaf(m, d + .5, 1.5, .62, h - .12, seed=5 + s, step=.22, ends=(True, True), grow=.7)
            if level < 2:
                stones(m, d * .9, s * .60, .95, r, size=.42)
                stones(m, d * .96, -s * .42, .75, r, size=.40)
    with m.at(0, 0, -d / 2 + .1):
        loaf(m, w + 1.6, 1.4, .6, h + .25, seed=9, step=.22, grow=.7)
        if level < 2:
            stones(m, w + .6, -.55, .8, r, size=.42)
    tar = 0x4a3f35
    with m.at(z=d / 2):
        # The front: upright boards, wide doors, one leaf standing open on its hook.
        dw, dh = 2.5, 2.05
        n = 26 if level == 0 else 8 if level == 1 else 2
        xs = np.linspace(-w / 2, w / 2, n + 1)
        top = lambda x: h + rise * (1 - abs(x) / (w / 2))
        for a, b in zip(xs, xs[1:]):
            c = tint(tar) * (1 + .22 * (r.random() - .5))
            lo = dh if abs((a + b) / 2) < dw / 2 else -.35
            m.poly([(a, lo, 0), (b, lo, 0), (b, max(top(b), lo + .02), 0), (a, max(top(a), lo + .02), 0)], 'wood', c, uv=(r.random() * 9, r.random() * 9), wear=.62)
        if level < 2:
            m.box(0, dh + .05, .03, dw + .3, .12, .06, 'wood', 0x7a6c58, bevel=.006, wear=.6)
            for s in (-1, 1):
                m.box(s * (dw / 2 + .06), dh / 2 - .1, .03, .12, dh + .3, .06, 'wood', 0x7a6c58, bevel=.006, wear=.6)
                m.box(s * (w / 2 - .02), h / 2 - .1, .02, .16, h + .3, .14, 'wood', 0x7a6c58, bevel=.006, wear=.6)
            # A light over the doors.
            m.box(0, h + .62, .02, .66, .52, .05, 'wood', 0xcfc9b8, bevel=.005, wear=.5)
            m.quad((-.25, h + .43, .05), (.25, h + .43, .05), (.25, h + .81, .05), (-.25, h + .81, .05), 'glass', (.12, .1, .4), stain=0., wear=1., ao=1.)
            for a in ((.5, .03), (.03, .4)):
                m.box(0, h + .62, .055, a[0], a[1], .02, 'wood', 0xcfc9b8, bevel=0)
        blue = 0x6d8a9c
        for s, yaw in ((-1, 0), (1, 112)):
            with m.at(s * dw / 2, 0, .02, yaw=yaw * 1.):
                q = 7 if level == 0 else 2 if level == 1 else 1
                lw = dw / 2 - .01
                for k in range(q):
                    m.box(-s * (k + .5) * lw / q, dh / 2 - .02, 0, lw / q - .006, dh - .02, .032, 'wood', tint(blue) * (1 + .16 * (r.random() - .5)), bevel=.004, wear=.68)
                if level < 2:
                    for y in (.35, 1.6):
                        m.box(-s * lw / 2, y, .024, lw - .05, .12, .024, 'wood', blue, bevel=.004, wear=.68)
                        m.box(-s * .32, y, .04, .62, .04, .01, 'metal', 0x2c3030, bevel=.001)
                    m.beam((-s * .1, .42, .024), (-s * (lw - .1), 1.52, .024), .11, .022, 'wood', blue, up=(0, 0, 1), wear=.68)
        m.quad((-dw / 2, -.3, -2.2), (dw / 2, -.3, -2.2), (dw / 2, dh, -2.2), (-dw / 2, dh, -2.2), 'smooth', 0x0d0e0e, ao=.15)
        if level < 2:
            for s in (-1, 1):
                q = [(s * dw / 2, -.3, -.02), (s * dw / 2, -.3, -2.2), (s * dw / 2, dh, -2.2), (s * dw / 2, dh, -.02)]
                m.quad(*(q if s < 0 else [q[1], q[0], q[3], q[2]]), 'wood', 0x2f2a24, div=.6)
            m.quad((-dw / 2, dh, -2.2), (dw / 2, dh, -2.2), (dw / 2, dh, -.02), (-dw / 2, dh, -.02), 'wood', 0x2a2620, div=.6)
            m.quad((-dw / 2, -.12, -.02), (dw / 2, -.12, -.02), (dw / 2, -.02, -2.2), (-dw / 2, -.02, -2.2), 'earth', 0x5d5140, div=.5)
        # Rollers down to the sea.
        for k in range(6 if level < 2 else 3):
            z = .7 + k * .85
            m.tube([(-1.1 + r.uniform(-.1, .1), -.05 - .02 * k, z), (1.1 + r.uniform(-.1, .1), -.05 - .02 * k, z + r.uniform(-.12, .12))], .075, 'wood', 0x9a9486, n=9, wear=.9)
    t, pitch = pitched(m, w, d, h, rise, .34, .22, (0x7e8a8c, 0x8a5b48), .85, verge=0x7a6c58, lift=.06)
    if level < 2:
        # Stones on ropes keep the sheets on when it blows from the north.
        for z in (-2.6, -.2, 2.3):
            m.tube([(-w / 2 - .38, h - .28, z), (-w / 4, (h + t) / 2 + .03, z), (0, t + .04, z), (w / 4, (h + t) / 2 + .03, z), (w / 2 + .38, h - .28, z)], .012, 'cloth', 0x8a7f62, n=5)
            for s in (-1, 1):
                m.tube([(s * (w / 2 + .38), h - .28, z), (s * (w / 2 + .40), h - .75, z)], .012, 'cloth', 0x8a7f62, n=5)
                with m.at(s * (w / 2 + .41), h - .85, z):
                    rock(m, .15, .12, .13, r)
    return m


def boat(level):
    """A small open boat of the west: clinker planks, white above and blue below, three thwarts and the oars laid in."""
    m = Model(level, 91)
    L, B, D = 4.6, 1.52, .62
    n = (22, 10, 6)[level]
    planks = 7 if level < 2 else 3
    s = np.linspace(-1, 1, n + 1)
    # Half breadth and height of a rib at the share v from the keel to the rail.
    def rib(s, v):
        full = np.clip(1 - np.abs(s) ** 2.4, 0, 1) ** .75
        rake = .22 * np.sign(s) * v * np.abs(s) ** 3
        y = .10 + (D + .26 * s * s) * v ** 1.15 + .16 * np.abs(s) ** 4 * (1 - v)
        x = B / 2 * full * np.sin(np.clip(v, 0, 1) * np.pi / 2) ** .72
        return np.stack([x, y, s * (L / 2 - .12) + rake], -1)
    vs = np.linspace(0, 1, planks + 1)
    colors = [0x3c6076] * 2 + [0xe9e6da] * 4 + [0x8c3f35] if level < 2 else [0x3c6076, 0xe9e6da, 0xe9e6da]
    for side in (-1, 1):
        for k in range(planks):
            a, b = rib(s, vs[k]), rib(s, vs[k + 1])
            a = a + [.018, 0, 0]
            for face, lift in ((1, 0.), (-1, -.02)):
                P = np.concatenate([a, b]) + [lift, 0, 0]
                P[:, 0] = np.maximum(P[:, 0], .012)
                P = P * [side, 1, 1]
                e = P[n + 1:] - P[:n + 1]
                g = np.gradient(P[:n + 1], axis=0)
                N = np.cross(g, e)
                N = N * np.where(N[:, :1] * side * face < 0, -1, 1)
                i = np.arange(n)
                F = np.concatenate([np.stack([i, i + 1, i + n + 2], 1), np.stack([i, i + n + 2, i + n + 1], 1)])
                c = np.cross(P[F[n // 2, 1]] - P[F[n // 2, 0]], P[F[n // 2, 2]] - P[F[n // 2, 0]])
                if c @ N[n // 2] < 0:
                    F = F[:, ::-1]
                uv = np.stack([np.tile(s * L / 2, 2), np.repeat([k * .13, k * .13 + .12], n + 1)], 1)[:, ::-1]
                m.emit(P, np.tile(N, (2, 1)), uv, F, 'wood', colors[k] if face > 0 else 0x9b8a6e, wear=.55 if face > 0 else .4, stain=.15 if k < 2 else 0)
        rail = rib(s, np.ones_like(s)) * [side, 1, 1]
        m.tube(rail, .028, 'wood', 0x9c7f58, n=6, wear=.5)
    keel = [(0, rib(np.array(v), np.array(0.))[1] - .02, v * (L / 2 - .1)) for v in np.linspace(-1, 1, n + 1)]
    m.tube(keel, .035, 'wood', 0x6d5b45, n=6, wear=.6)
    for e in (-1, 1):
        a, b = rib(np.array(float(e)), np.array(0.)), rib(np.array(float(e)), np.array(1.))
        m.beam((0, a[1] - .05, a[2]), (0, b[1] + .1, b[2]), .06, .09, 'wood', 0x9c7f58, up=(0, 0, 1), wear=.5)
    if level < 2:
        for z in (-1.15, .1, 1.2):
            half = float(rib(np.array(z / (L / 2)), np.array(.72))[0])
            m.box(0, .10 + D * .66, z, 2 * half - .02, .03, .24, 'wood', 0xa38a63, bevel=.005, wear=.5)
        for x in (-.18, .2):
            m.tube([(x, .60, -1.75), (x * 1.3, .66, 1.2)], .02, 'wood', 0xb59c72, n=7, wear=.4)
            m.box(x * 1.36, .67, 1.45, .13, .018, .62, 'wood', 0xb59c72, bevel=.005, wear=.4)
        # Props that keep her upright on land.
        for side in (-1, 1):
            m.beam((side * .92, -.1, .3), (side * .66, .48, .3), .07, .07, 'wood', 0x8d8574, wear=.8)
    if level == 0:
        coil = [(.16 * np.cos(q) * (1 - .02 * q), .74 + .006 * q, -.62 + .16 * np.sin(q) * (1 - .02 * q)) for q in np.linspace(0, 6 * np.pi, 40)]
        m.tube(coil, .011, 'cloth', 0xc77a34, n=5)
        for x, z, c in ((-.3, -1.9, 0xc9622c), (.12, -1.95, 0xd9d3c0)):
            with m.at(x * .7, .52, z * .9):
                m.lathe([(0, -.13), (.09, -.1), (.13, 0), (.09, .1), (0, .13)], 'paint', c, n=12, sharp=80, wear=.3)
    return m


def bench(level):
    """A plank bench against a wall that faces the sun."""
    m = Model(level, 92)
    m.box(0, .44, .2, 1.5, .045, .34, 'wood', 0xa39274, bevel=.008, wear=.6)
    for x in (-.58, .58):
        m.box(x, .21, .2, .06, .42, .28, 'wood', 0x978767, bevel=.006, wear=.6)
    m.box(0, .3, .2, 1.2, .08, .03, 'wood', 0x978767, bevel=.004, wear=.6)
    if level < 2:
        with m.at(.45, .465, .2, yaw=20):
            m.lathe([(.04, 0), (.045, .09), (.04, .09), (.036, .015), (0, .015)], 'paint', 0x4a7690, n=12)
    return m


def boots(level):
    """Two pairs of rubber boots on the step: his and a child's."""
    m = Model(level, 93)
    if level == 2:
        return None
    for x, z, yaw, k, c in ((-.13, 0, 8, 1., 0x2c4a37), (.02, .03, -6, 1., 0x2c4a37), (.24, .06, 22, .66, 0xb8412f), (.36, .02, -14, .66, 0xb8412f)):
        with m.at(x, 0, z, yaw=yaw, scale=k):
            m.tube([(0, .02, -.02), (0, .16, -.03), (0, .34, -.03)], [.052, .05, .062], 'rubber', c, n=10, caps=False)
            m.tube([(0, .05, -.06), (0, .055, .05), (0, .045, .14), (0, .035, .19)], [.05, .052, .046, .02], 'rubber', c, n=10)
            m.box(0, .012, .055, .10, .024, .29, 'rubber', 0xb9a274, bevel=.01)
    return m


def pots(level):
    """Pansies in a bucket and a wooden box by the door."""
    m = Model(level, 94)
    r = m.random
    m.box(0, .14, 0, .8, .26, .24, 'wood', 0x7f9a93, bevel=.008, wear=.45)
    m.quad((-.37, .262, .09), (.37, .262, .09), (.37, .262, -.09), (-.37, .262, -.09), 'earth', 0x3b2e22)
    with m.at(.66, 0, .04):
        m.lathe([(.11, 0), (.145, .25), (.15, .26), (.135, .26), (.12, .2), (0, .2)], 'metal', 0xa6adad, n=14, wear=.4)
    if level < 2:
        for k in range(30 if level == 0 else 8):
            bucket = k % 4 == 0
            x, z = (.66 + r.uniform(-.09, .09), .04 + r.uniform(-.09, .09)) if bucket else (r.uniform(-.34, .34), r.uniform(-.08, .08))
            y = .2 if bucket else .26
            tuft(m, (x, y, z), r, .11, blades=4, color=0x486430)
            c = [0xe0b23c, 0x7d5aa0, 0xd9d3e6, 0xc9553f][r.integers(4)]
            with m.at(x + r.uniform(-.02, .02), y + r.uniform(.09, .15), z + r.uniform(-.02, .02), yaw=r.uniform(0, 360), pitch=r.uniform(20, 70)):
                m.lathe([(0, 0), (.016, .003), (.026, .010)], 'leaf', c, n=6, sharp=80, ao=1.)
    return m


def weeds(level):
    """Long grass that the scythe does not reach, along the foot of a wall. Two metres of it."""
    m = Model(level, 95)
    m.reach = .5
    if level == 2:
        return None
    r = m.random
    for k in range(46 if level == 0 else 14):
        z = abs(r.normal(0, .13)) + .02
        tuft(m, (r.uniform(-1, 1), -.05, z), r, (.34 - .5 * z) * r.uniform(.6, 1.25), blades=6 if level == 0 else 4)
    if level == 0:
        # Docks and dandelions.
        for k in range(5):
            x, z = r.uniform(-.95, .95), r.uniform(.05, .3)
            h = r.uniform(.2, .42)
            dock = r.random() < .4
            m.tube([(x, 0, z), (x + r.uniform(-.03, .03), h, z + .03)], .005, 'leaf', 0x6d6a3a if not dock else 0x7a4a33, n=4, ao=.9)
            with m.at(x, h, z + .03):
                m.lathe([(0, -.012), (.022, 0), (.016, .014), (0, .016)] if not dock else [(0, -.14), (.018, -.08), (.014, 0), (0, .03)], 'leaf', 0xe0b52c if not dock else 0x8a4e36, n=7, sharp=80, ao=1.)
    return m


def church_snow(level):
    """Winter at the church, which is built in src/saebol-church.ts: its steep roof lets most of the snow go."""
    m = Model(level, 97)
    for s in (-1, 1):
        with m.at(yaw=s * 90), m.at(z=3.25):
            snowed(m, (-4.72, 3.204, .22), (4.72, 3.204, .22), (4.72, 6.63, -3.2), (-4.72, 6.63, -3.2), depth=.11, ice=.8)
    m.box(-1.38, 7.45, -4.395, .70, .09, .69, 'snow', 0xeef2f6, bevel=.03)
    if level < 2:
        for x, y, w in ((0, 8.72, .235), (-.45, 8.15, .36), (.45, 8.15, .36)):
            m.box(x, y, 4.84, w, .07, .26, 'snow', 0xeef2f6, bevel=.025)
        m.box(0, 7.09, 4.84, .39, .07, .40, 'snow', 0xeef2f6, bevel=.025)
        for z in np.linspace(-3.9, 3.9, 3):
            m.box(0, 6.71, z, .16, .06, 2.4, 'snow', 0xeef2f6, bevel=.02)
    return m


MODELS = {'church-snow': church_snow, 'ruin-a': ruin(0), 'ruin-b': ruin(1), 'ruin-c': ruin(2), 'naust': naust, 'boat': boat, 'bench': bench, 'boots': boots, 'pots': pots, 'weeds': weeds}
