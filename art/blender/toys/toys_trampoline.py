"""A garden trampoline that last autumn's storm set down in the field, five metres across: its near edge lies in the grass, its far edge on its legs."""
import numpy as np
from kit import Model, unit

RING, MAT = 2.5, 2.02
TILT = 15.5
BLUE, STAR, STEEL = 0x1466c8, 0xffc21a, 0xa7b0b2
SIN, COS = np.sin(np.radians(TILT)), np.cos(np.radians(TILT))
MIDDLE = RING * SIN + .06                               # height of the middle


def polar(m, rs, t, z, surf, color, N=None, keep=None, two=False, **kw):
    """A surface over rings rs[i, j] and angles t, z[i, j] high."""
    k, w = rs.shape
    P = np.stack([rs * np.sin(t), z, rs * np.cos(t)], -1)
    n = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1))
    n[:, 0] = n[:, -1] = n[:, 0] + n[:, -1]
    if n[..., 1].mean() < 0:
        n = -n
    n[np.linalg.norm(n, axis=-1) < 1e-9] = (0, 1, 0)
    i, j = np.meshgrid(np.arange(w - 1), np.arange(k - 1))
    q = (j * w + i).ravel()
    F = np.concatenate([np.stack([q, q + 1, q + w + 1], 1), np.stack([q, q + w + 1, q + w], 1)])
    X = P.reshape(-1, 3)
    a = np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]])
    fine = np.linalg.norm(a, axis=1) > 1e-9
    F, a = F[fine], a[fine]
    if (a * n.reshape(-1, 3)[F].sum(1)).sum() < 0:
        F = F[:, ::-1]
    m.emit(X, n.reshape(-1, 3), X[:, [0, 2]], F, surf, color, **kw)


def frame(level):
    m = Model(level, 31)
    m.ground, m.reach = 0., .8
    with m.at(0, MIDDLE, 0, pitch=TILT):
        n = {0: 64, 1: 32, 2: 14}[level]
        t = np.linspace(0, 2 * np.pi, n + 1)
        m.tube([(RING * np.sin(a), 0, RING * np.cos(a)) for a in t[:-1]], .030, 'metal', STEEL, n=8, closed=True, wear=.45)
        # The padding: twelve quilted lengths sewn end to end, a piped seam between them.
        n = {0: 144, 1: 48, 2: 24}[level]
        t = np.linspace(0, 2 * np.pi, n + 1)
        s = np.linspace(0, 1, {0: 9, 1: 5, 2: 3}[level])
        seam = np.abs(((t * 12 / (2 * np.pi)) % 1) - .5) * 2
        puff = 1 - .75 * np.clip((seam - .86) / .14, 0, 1) ** 1.5
        rs = np.broadcast_to((2.13 + s * .46)[:, None], (len(s), len(t))).copy()
        y = .012 + (.058 * (1 - np.abs(2 * s - 1) ** 3.2))[:, None] * puff[None] + .006 * np.sin(9 * t) * (s * (1 - s) * 4)[:, None]
        y[-1] -= .03
        polar(m, rs, t, y, 'vinyl', BLUE, wear=.3)
        if level < 2:                                   # the apron over the ring and the underside
            q = np.array([0, .5, 1.])
            rr = np.broadcast_to((2.59 - .004 * q)[:, None], (3, len(t))) + .012 * np.sin(24 * t)[None] * q[:, None]
            yy = np.broadcast_to((-.018 - .13 * q)[:, None], rr.shape)
            P = np.stack([rr * np.sin(t), yy, rr * np.cos(t)], -1)
            N = np.stack([np.sin(t), 0 * t, np.cos(t)], -1)[None].repeat(3, 0)
            w = len(t)
            i, j = np.meshgrid(np.arange(w - 1), np.arange(2))
            q_ = (j * w + i).ravel()
            F = np.concatenate([np.stack([q_, q_ + w, q_ + 1], 1), np.stack([q_ + 1, q_ + w, q_ + w + 1], 1)])
            X = P.reshape(-1, 3)
            if np.cross(X[F[0, 1]] - X[F[0, 0]], X[F[0, 2]] - X[F[0, 0]]) @ N.reshape(-1, 3)[0] < 0:
                F = F[:, ::-1]
            m.emit(X, N.reshape(-1, 3), np.stack([np.tile(t * 2.59, 3), np.repeat([0, .06, .13], w)], 1), F, 'vinyl', BLUE, wear=.45)
            m.emit(X, -N.reshape(-1, 3), np.stack([np.tile(t * 2.59, 3), np.repeat([0, .06, .13], w)], 1), F[:, ::-1], 'vinyl', 0x0d3f7e, wear=.45)
        if level == 0:
            for a in np.arange(12) / 12 * 2 * np.pi:    # white piping on the seams
                m.tube([((2.13 + q * .46) * np.sin(a + np.pi / 12 * 0), .022 + .012 * (1 - abs(2 * q - 1) ** 3), (2.13 + q * .46) * np.cos(a)) for q in np.linspace(.02, .98, 6)], .009, 'vinyl', 0xf2f5f7, n=5)
            m.tube([(2.135 * np.sin(a), .014, 2.135 * np.cos(a)) for a in np.linspace(0, 2 * np.pi, 97)[:-1]], .011, 'vinyl', 0xf2f5f7, n=5, closed=True)
        if level < 2:
            k = {0: 72, 1: 36}[level]
            for a in (np.arange(k) + .5) / k * 2 * np.pi:   # the springs
                p = lambda r_, h=0.: (r_ * np.sin(a), -.004 + h, r_ * np.cos(a))
                if level == 0:
                    m.tube([p(MAT - .02), p(MAT + .015), p(MAT + .03), p(MAT + .2), p(2.30)], [.004, .005, .0125, .0125, .0125], 'metal', 0xc2c8ca, n=6, caps=False, wear=.15)
                else:
                    m.tube([p(MAT - .02), p(2.28)], .011, 'metal', 0xb4babc, n=4, caps=False)
        # Bulbs from the Christmas box, round the outer edge.
        for i, a in enumerate((np.arange(20) + .5) / 20 * 2 * np.pi):
            if level == 2:
                break
            with m.at(2.60 * np.sin(a), .045, 2.60 * np.cos(a), yaw=np.degrees(a), pitch=62):
                m.lathe([(.017, -.03), (.019, .014)], 'metal', 0x2c3033, n=7)
                m.lathe([(.017, .012), (.034, .045), (.036, .066), (.022, .095), (0, .103)], 'lamp', [0xffd27a, 0xff6a4a, 0x7fe0ff, 0xa6ff8a][i % 4], n=9)
    # Legs: two pairs carry the far side, two short ones the flanks.
    for deg in (-38, 38, -104, 104):
        a = np.radians(deg)
        x, z = RING * np.sin(a), -RING * np.cos(a)
        top = MIDDLE + (-z) * SIN
        zz = z * COS
        tang = np.array([np.cos(a), 0, np.sin(a)])
        lean = np.array([np.sin(a) * .05, 0, -np.cos(a) * .05 + SIN * .16])
        foot = [np.array([x, 0, zz]) + s * tang * .46 + lean * top for s in (-1, 1)]
        head = [np.array([x, top - .02, zz]) + s * tang * .46 * .98 + np.array([0, s * tang[2] * -SIN * .46, 0]) for s in (-1, 1)]
        for f, h in zip(foot, head):
            m.tube([h, f + (0, .045, 0)], .024, 'metal', STEEL, n=8, wear=.6)
            m.tube([h + (0, .02, 0), h - (0, .09, 0)], .031, 'metal', STEEL, n=8, wear=.5)
        m.tube([foot[0] - tang * .10 + (0, .032, 0), foot[1] + tang * .10 + (0, .032, 0)], .026, 'metal', STEEL, n=8, wear=.8)
    return m


def star(t, out, deep):
    """Radius of a five-pointed star with its first point up the slope."""
    a = np.abs(((t - np.pi) * 5 / (2 * np.pi) + .5) % 1 - .5) * 2      # 0 on a point, 1 between two
    ang = a * np.pi / 5
    x0, y0, x1, y1 = out, 0., deep * np.cos(np.pi / 5), deep * np.sin(np.pi / 5)
    # Where the ray at 'ang' meets the straight edge from a point to a notch.
    return (x0 * y1 - x1 * y0) / ((y1 - y0) * np.cos(ang) - (x1 - x0) * np.sin(ang))


def mat(level):
    """The cloth about its own middle, level. K: how far each corner gives."""
    m = Model(level, 32)
    m.ground, m.reach = -99., .3
    n = {0: 100, 1: 40, 2: 20}[level]
    t = np.linspace(0, 2 * np.pi, n + 1)
    st = star(t, 1.32, .60)
    give = lambda r: np.clip(1 - (r / MAT) ** 2, 0, 1) ** 1.15
    inner = np.array({0: [0, .2, .4, .6, .8, 1.], 1: [0, .5, 1.], 2: [0, 1.]}[level])[:, None] * st
    outer = lambda a, b, k: a + (b - a) * np.linspace(0, 1, k)[:, None]
    step = {0: 6, 1: 3, 2: 2}[level]
    band = np.full_like(t, 1.62)
    for rs, color, surf in ((inner, STAR, 'mat'), (outer(st, band, step), 0x17191c, 'mat'), (outer(band, np.full_like(t, 1.76), 2), 0xf1f4f6, 'mat'),
                            (outer(np.full_like(t, 1.76), np.full_like(t, MAT), 2 + (level == 0)), 0x17191c, 'mat')):
        polar(m, rs, t, 0 * rs, surf, color, stain=give(rs).ravel(), wear=.2)
    if level == 0:                                      # the hem, folded over its cord, with an eye for every spring
        m.tube([(MAT * np.sin(a), .003, MAT * np.cos(a)) for a in np.linspace(0, 2 * np.pi, 97)[:-1]], .010, 'mat', 0x2a2d31, n=5, closed=True)
    return m


MODELS = {'trampoline': frame, 'trampoline-mat': mat}
HOMES = {'trampoline-mat': [0, MIDDLE, 0, 0, TILT]}
