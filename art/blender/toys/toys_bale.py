"""Round bales in stretched film, and one without it."""
import numpy as np
from kit import Model, unit

R, H = .675, .60                                       # radius and half the width: the baler makes both


def wave(t, seed, parts):
    r = np.random.default_rng(seed)
    out = 0 * t
    for k, a in parts:
        out = out + a * np.sin(k * t + r.uniform(0, 6.28))
    return out


def body(level, seed, wrapped=True):
    """A drum on its side, axis along z, about its own middle. Ends drawn in by the film, sides pressed a little flat."""
    n = {0: 80, 1: 36, 2: 14}[level]
    ends = {0: [0, .05, .11, .19, .28, .38, .47, .545, .60, .637, .660], 1: [0, .14, .32, .5, .615, .655], 2: [0, .55, .66]}[level]
    side = {0: 15, 1: 5, 2: 2}[level]
    t = np.linspace(0, 2 * np.pi, n + 1)
    c = np.cos(t)
    prof = []                                           # radius, z, where: -1 front end, 0 side, 1 back end
    round_ = .075
    # The shoulder: the ends curve over into the side.
    for r in ends:
        over = max(0, r - (R - round_)) / round_
        prof.append((r, H - round_ * (1 - np.sqrt(max(0, 1 - over ** 2))), -1))
    for z in np.linspace(H - round_, -(H - round_), side):
        prof.append((R, z, 0))
    for r in ends[::-1]:
        over = max(0, r - (R - round_)) / round_
        prof.append((r, -(H - round_ * (1 - np.sqrt(max(0, 1 - over ** 2)))), 1))
    pl = wave(t, seed, [(9, .5), (13, .8), (17, .6), (23, .35)])
    big = wave(t, seed + 1, [(2, .5), (3, .6), (5, .4), (7, .3)])
    rows = []
    for r, z, e in prof:
        s = r / R
        rr = r + (s ** 2) * (.011 * big + .004 * pl * (s > .8)) + (.007 * np.sin(z * 9 + seed) if e == 0 else 0)
        if e == 0:
            # Strips of film pull shallow waists into the side.
            rr = rr + .006 * np.sin(8 * t + 2.2 * z + seed) + .004 * np.sin(z * 21 + 3 * np.sin(2 * t))
        zz = z
        if e:
            bulge = .035 * (1 - s ** 2) - .045 * np.exp(-(s / .16) ** 2)
            pleat = .015 * pl * np.clip(s * 2.2, 0, 1) * np.clip((1.02 - s) * 6, 0, 1)
            zz = z + np.sign(z) * (bulge + pleat + .009 * big * s)
        rows.append(np.stack([rr * np.sin(t), rr * c, np.broadcast_to(zz, t.shape)], 1))
    P = np.array(rows)
    N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
    # The seam closes on itself, and the two middles look straight out.
    N[:, 0] = N[:, -1] = N[:, 0] + N[:, -1]
    N = unit(N)
    if (N[len(prof) // 2] * P[len(prof) // 2]).sum(1).mean() < 0:
        N = -N
    N[0], N[-1] = [0, 0, 1], [0, 0, -1]
    return t, prof, P, N


def drum(m, seed, surf, color, wear=.3):
    t, prof, P, N = body(m.level, seed)
    k, w = len(prof), len(t)
    i, j = np.meshgrid(np.arange(w - 1), np.arange(k - 1))
    q = (j * w + i).ravel()
    F = np.concatenate([np.stack([q, q + 1, q + w + 1], 1), np.stack([q, q + w + 1, q + w], 1)])
    X, M = P.reshape(-1, 3), N.reshape(-1, 3)
    a = np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]])
    F, a = F[np.linalg.norm(a, axis=1) > 1e-9], a[np.linalg.norm(a, axis=1) > 1e-9]
    if (a * M[F].sum(1)).sum() < 0:
        F = F[:, ::-1]
    # Strips lie across the ends, and along the sides from end to end.
    uv = []
    for row, (r, z, e) in zip(P, prof):
        uv.append(np.stack([t * R, row[:, 2]], 1) if e == 0 else np.stack([row[:, 0] * np.cos(.5) + row[:, 1] * np.sin(.5), row[:, 1] * np.cos(.5) - row[:, 0] * np.sin(.5)], 1))
    uv = np.array(uv)
    # Where side and end meet each keeps its own way of lying: the row is there twice.
    cut = [j for j in range(k - 1) if (prof[j][2] == 0) != (prof[j + 1][2] == 0)]
    parts, at = [], 0
    for c in cut + [k - 1]:
        parts.append((at, c + 1)); at = c
    for lo, hi in parts:
        z = [prof[j][2] for j in range(lo, hi)]
        flat = sorted(z)[len(z) // 2] != 0
        idx = np.arange(lo * w, hi * w)
        f = F[(F >= lo * w).all(1) & (F < hi * w).all(1)] - lo * w
        pp = P[lo:hi].reshape(-1, 3)
        if flat:
            # The two ends are one picture, seen from either side and turned.
            g = seed * 1.3 + lo
            u = np.stack([pp[:, 0] * np.cos(g) + pp[:, 1] * np.sin(g), pp[:, 1] * np.cos(g) - pp[:, 0] * np.sin(g)], 1) + .75
        else:
            u = np.stack([np.tile(t * R, hi - lo), pp[:, 2]], 1) + seed * .37
        dirt = np.clip(.75 * np.exp(-(pp[:, 1] + R) / .16), 0, 1) if surf == 'film' else 0
        m.emit(pp, M[idx], u, f, {'film': 'lid', 'hay': 'coil'}[surf] if flat else surf, color, stain=1., wear=np.maximum(wear * 0, dirt))


def straws(m, seed, n, color):
    """Loose ends that stand off the bale, so its outline is not a line."""
    if m.level:
        return
    r = np.random.default_rng(seed)
    for _ in range(n):
        t, z = r.uniform(0, 6.28), r.uniform(-H, H)
        end = r.random() < .45
        if end:
            q = R * np.sqrt(r.random()) * .97
            p = np.array([q * np.sin(t), q * np.cos(t), np.sign(z) * (H + .02)]); out = np.array([0, 0, np.sign(z)])
        else:
            p = np.array([R * np.sin(t), R * np.cos(t), z]); out = np.array([np.sin(t), np.cos(t), 0])
        d = unit(out * r.uniform(.12, .8) + r.normal(0, .7, 3)) * r.uniform(.07, .19)
        s = unit(np.cross(d, out + 1e-3)) * r.uniform(.003, .006)
        tip = p + d + np.array([0, -.02, 0])
        P = np.array([p - s, p + s, tip])
        for f, g in (((0, 1, 2), 1), ((1, 0, 2), -1)):
            m.emit(P, np.tile(unit(out + .4 * np.cross(d, s) / max(np.linalg.norm(np.cross(d, s)), 1e-9) * g), (3, 1)), np.array([[0, 0], [.01, 0], [0, .15]]) + r.random() * 3, [f], 'hay', color, ao=.95)


def bale(level, seed=3):
    m = Model(level, seed)
    m.ground, m.reach = -99., .5
    drum(m, seed, 'film', 0xffffff)
    return m


def haybale(level):
    m = Model(level, 7)
    m.ground, m.reach = -99., .5
    drum(m, 7, 'hay', 0xbd9f5c, wear=.2)
    straws(m, 8, 520, 0xcdb273)
    return m


def clump(level, seed=21, size=.30):
    """A torn-off armful of hay."""
    m = Model(level, seed)
    m.ground, m.reach = -99., .3
    r = np.random.default_rng(seed)
    n = {0: 14, 1: 8, 2: 5}[level]
    size *= .82
    u, v = np.meshgrid(np.linspace(0, 2 * np.pi, n + 1), np.linspace(0, np.pi, n // 2 + 1))
    rad = size * (1 + .22 * np.sin(2 * u + seed) * np.sin(v) + .16 * np.sin(3 * u + 2 * v + seed * 2) * np.sin(v) + .10 * np.sin(5 * u - 3 * v) * np.sin(v))
    P = np.stack([rad * np.sin(v) * np.cos(u) * 1.25, rad * np.cos(v) * .62, rad * np.sin(v) * np.sin(u)], -1)
    N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
    N[:, 0] = N[:, -1] = N[:, 0] + N[:, -1]
    if (N * P).sum(-1).mean() < 0:
        N = -N
    N[0], N[-1] = [0, 1, 0], [0, -1, 0]
    w = n + 1
    i, j = np.meshgrid(np.arange(n), np.arange(n // 2))
    q = (j * w + i).ravel()
    F = np.concatenate([np.stack([q, q + 1, q + w + 1], 1), np.stack([q, q + w + 1, q + w], 1)])
    X = P.reshape(-1, 3)
    a = np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]])
    keep = np.linalg.norm(a, axis=1) > 1e-9
    F, a = F[keep], a[keep]
    if (a * unit(N.reshape(-1, 3))[F].sum(1)).sum() < 0:
        F = F[:, ::-1]
    m.emit(X, N.reshape(-1, 3), np.stack([X[:, 0] + X[:, 1], X[:, 2]], 1) + seed * .3, F, 'hay', 0xae9355, wear=.2)
    if level < 2:
        for _ in range({0: 230, 1: 34}[level]):
            d = unit(r.normal(0, 1, 3) * [1, .6, 1])
            p = d * size * [1.1, .5, .9]
            # Most of it lies along the lump, some stands off.
            e = p + unit(d * r.uniform(.1, 1.) + r.normal(0, .8, 3)) * r.uniform(.10, .30)
            s = unit(np.cross(d, r.normal(0, 1, 3))) * (r.uniform(.003, .007) if level == 0 else .014)
            for f in ((0, 1, 2), (1, 0, 2)):
                m.emit(np.array([p - s, p + s, e]), np.tile(d, (3, 1)), np.array([[0, 0], [.01, 0], [0, .15]]) + r.random() * 3, [f], 'hay', [0xcdb270, 0xbb9d59, 0xa99a63][r.integers(3)], ao=.95)
    return m


def taped(level):
    """In white film with a broad band of the festival's tape round the middle: this one bursts."""
    m = Model(level, 3)
    m.ground, m.reach = -99., .5
    drum(m, 3, 'film', 0xffffff)
    t, prof, P, N = body(level, 3)
    side = [i for i, q in enumerate(prof) if q[2] == 0]
    w = len(t)
    for z0, z1 in ((-.17, .17),):
        rows = []
        for z in np.linspace(z0, z1, 3 if level == 0 else 2):
            k = min(side, key=lambda i: abs(prof[i][1] - z))
            q = P[k].copy(); q[:, 2] = z
            n_ = unit(q * [1, 1, 0])
            rows.append(q + n_ * (.012 if level < 2 else .02))
        R_ = np.array(rows); h = len(rows)
        M = unit(R_ * [1, 1, 0]).reshape(-1, 3)
        i, j = np.meshgrid(np.arange(w - 1), np.arange(h - 1))
        q = (j * w + i).ravel()
        F = np.concatenate([np.stack([q, q + 1, q + w + 1], 1), np.stack([q, q + w + 1, q + w], 1)])
        X = R_.reshape(-1, 3)
        a = np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]])
        if (a * M[F].sum(1)).sum() < 0:
            F = F[:, ::-1]
        m.emit(X, M, np.stack([np.tile(t * R, h), X[:, 2]], 1), F, 'vinyl', 0xffbe12, stain=0., wear=.2)
    return m


MODELS = {'bale-tape': taped, 'bale-a': lambda l: bale(l, 3), 'bale-b': lambda l: bale(l, 5), 'haybale': haybale, 'clump-a': lambda l: clump(l, 21, .3), 'clump-b': lambda l: clump(l, 34, .21)}
HOMES = {}
