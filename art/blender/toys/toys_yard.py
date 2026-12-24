"""What stands about a yard and rolls away with a clang: milk churns, oil drums and fish tubs. Round things lie along z about their own middle, as the
bodies in src/toy-bodies.ts do; the game stands them up."""
import numpy as np
from kit import Model, unit

ZINC, WHITE = 0xb9c0c1, 0xffffff
CHURN = (.215, .40)                                     # half across, half high
DRUM = (.30, .455)
TUB = (.62, .40, .50)                                   # half long, half high, half deep


def dent(P, N, where, out, deep, wide):
    d = P - np.array(where)
    k = np.exp(-(d ** 2).sum(-1) / wide ** 2)
    return P - np.array(out) * (deep * k)[..., None]


def knocks(m, seed, count, r, half, deep=.016):
    """Dents all round what has been emitted since the model began."""
    g = np.random.default_rng(seed)
    for _ in range(count):
        a, z = g.uniform(0, 6.283), g.uniform(-.8, .8) * half
        w, d = g.uniform(.05, .12), deep * g.uniform(.5, 1.)
        at, out = np.array([r * np.sin(a), r * np.cos(a), z]), np.array([np.sin(a), np.cos(a), 0])
        for p in m.parts:
            k = np.exp(-((p['P'] - at) ** 2).sum(1) / w ** 2)[:, None]
            side = p['P'] - (p['P'] @ out)[:, None] * out
            p['N'] = unit(p['N'] + (p['P'] - at) * k * d / w ** 2 * 2.2)
            p['P'] = p['P'] - out * d * k


def churn(level):
    """A forty-litre milk can, a size larger than life: shoulders, a neck, two ears and a mushroom lid."""
    m = Model(level, 41)
    m.ground, m.reach = -99., .4
    n = {0: 40, 1: 18, 2: 9}[level]
    with m.at(0, 0, -.40, pitch=90):
        body = [(.186, 0), (.200, .012), (.202, .03), (.196, .045), (.208, .06), (.211, .30), (.215, .315), (.211, .33), (.208, .44), (.196, .50), (.168, .556), (.137, .596), (.122, .625), (.120, .672), (.146, .690), (.150, .702)]
        m.lathe(body if level < 2 else body[:-1][::3] + body[-1:], 'metal', ZINC, n=n, sharp=40, wear=.34)
        m.lathe([(.0, .012), (.186, 0)], 'metal', ZINC, n=n, wear=.6)
        lid = [(.152, .694), (.160, .706), (.157, .722), (.128, .746), (.085, .757), (.050, .759), (.047, .784), (.058, .792), (.052, .806), (0, .811)]
        m.lathe(lid if level < 2 else lid[1::3] + lid[-1:], 'metal', 0xc6cccd, n=n, sharp=40, wear=.2)
        if level < 2:
            for s in (-1, 1):
                m.tube([(s * q, y, 0) for q, y in ((.128, .655), (.205, .650), (.243, .615), (.246, .555), (.224, .505), (.190, .490))], .0135, 'metal', ZINC, n=8 if level == 0 else 5, wear=.3)
        if level == 0:                                  # a blue band, so that everybody gets the right one back
            m.lathe([(.2112, .375), (.2122, .378), (.2106, .432), (.2096, .435)], 'paint', 0x2f7fc4, n=n, wear=.75)
    if level == 0:
        knocks(m, 5, 9, .21, .34)
    return m


def drum(level):
    """Two hundred litres of what used to be oil. White: every one gets its own colour in the game."""
    m = Model(level, 42)
    m.ground, m.reach = -99., .4
    n = {0: 48, 1: 20, 2: 10}[level]
    r, h = DRUM[0], .91
    with m.at(0, 0, -h / 2, pitch=90):
        side = [(r - .012, .004), (r, .0), (r + .004, .010), (r, .020), (r - .008, .028)]
        for y in (.30, .60):
            side += [(r - .008, y - .022), (r + .002, y - .010), (r + .006, y), (r + .002, y + .010), (r - .008, y + .022)]
        side += [(r - .008, h - .028), (r, h - .020), (r + .004, h - .010), (r, h), (r - .012, h - .004)]
        m.lathe(side if level == 0 else [(r, 0), (r - .006, .28), (r + .004, .30), (r - .006, .32), (r - .006, .58), (r + .004, .60), (r - .006, .62), (r, h)] if level == 1 else [(r, 0), (r, h)], 'paint', WHITE, n=n, sharp=50, wear=.85)
        m.lathe([(r - .012, h - .004), (r - .016, h - .026), (r - .05, h - .028), (0, h - .024)] if level < 2 else [(r, h), (0, h)], 'paint', WHITE, n=n, sharp=30, wear=.95)
        m.lathe([(0, .024), (r - .05, .028), (r - .016, .026), (r - .012, .004)] if level < 2 else [(0, 0), (r, 0)], 'paint', WHITE, n=n, sharp=30, wear=1.)
        if level == 0:
            for a, q in ((.4, .036), (3.5, .024)):
                with m.at(.205 * np.sin(a), h - .026, .205 * np.cos(a)):
                    m.lathe([(q + .010, 0), (q + .008, .010), (q, .012), (q * .8, .007), (0, .007)], 'metal', 0x8d9496, n=14, sharp=30, wear=.6)
    # A white belt with a wave in it: painted by somebody who had a brush over.
    if level < 2:
        k = {0: 48, 1: 20}[level]
        t = np.linspace(0, 2 * np.pi, k + 1)
        rows = [np.stack([(r - .0052) * np.sin(t), (r - .0052) * np.cos(t), z + .030 * np.sin(4 * t)], 1) for z in (-.055, .055)]
        P = np.concatenate(rows)
        N = np.concatenate([np.stack([np.sin(t), np.cos(t), 0 * t], 1)] * 2)
        q = np.arange(k)
        F = np.concatenate([np.stack([q, q + 1, q + k + 2], 1), np.stack([q, q + k + 2, q + k + 1], 1)])
        if np.cross(P[F[0, 1]] - P[F[0, 0]], P[F[0, 2]] - P[F[0, 0]]) @ N[0] < 0:
            F = F[:, ::-1]
        m.emit(P, N, np.stack([np.tile(t * r, 2), P[:, 2]], 1), F, 'raw' if False else 'vinyl', 0xf6f3ea, wear=.5, stain=0)
    if level == 0:
        knocks(m, 9, 8, r, .4, .022)
    return m


def ring(w, d, r, n):
    """A rounded rectangle, w and d half its size, anticlockwise from above."""
    out = []
    for cx, cz, a in ((w - r, d - r, 0), (-(w - r), d - r, 90), (-(w - r), -(d - r), 180), (w - r, -(d - r), 270)):
        for q in np.radians(np.linspace(a, a + 90, n)):
            out.append((cx + r * np.cos(q), cz + r * np.sin(q), np.cos(q), np.sin(q)))
    return np.array(out)


def shell(m, rows, corner, color, flip=False, **kw):
    """Rounded rectangles over each other: rows of (half long, half deep, radius, y)."""
    R = [ring(w, d, r, corner) for w, d, r, _ in rows]
    n = len(R[0])
    P = np.array([np.stack([q[:, 0], np.full(n, y), q[:, 1]], 1) for q, (_, _, _, y) in zip(R, rows)])
    P = np.concatenate([P, P[:, :1]], 1)
    N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
    side = np.concatenate([R[0][:, 2:], R[0][:1, 2:]])
    if (N[:, :, 0] * side[None, :, 0] + N[:, :, 2] * side[None, :, 1]).sum() < 0:
        N = -N
    if flip:
        N = -N
    w = n + 1
    i, j = np.meshgrid(np.arange(n), np.arange(len(rows) - 1))
    q = (j * w + i).ravel()
    F = np.concatenate([np.stack([q, q + 1, q + w + 1], 1), np.stack([q, q + w + 1, q + w], 1)])
    X, M = P.reshape(-1, 3), unit(N.reshape(-1, 3))
    a = np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]])
    ok = np.linalg.norm(a, axis=1) > 1e-9
    F, a = F[ok], a[ok]
    if (a * M[F].sum(1)).sum() < 0:
        F = F[:, ::-1]
    run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P[0][:, [0, 2]], axis=0).T))])
    m.emit(X, M, np.stack([np.tile(run, len(rows)), X[:, 1]], 1), F, 'vinyl', color, **kw)


def tub(level):
    """The big double-walled box that the catch is landed in, open, with feet for the forklift and ropes in its corners."""
    m = Model(level, 43)
    m.ground, m.reach = -99., .5
    c = {0: 6, 1: 3, 2: 2}[level]
    w, h, d = TUB
    outer = [(w - .05, d - .05, .06, -h + .10), (w - .035, d - .035, .07, -h + .115), (w - .020, d - .020, .075, h - .13), (w - .018, d - .018, .075, h - .115), (w, d, .085, h - .105), (w, d, .085, h - .012), (w - .012, d - .012, .08, h)]
    if level == 2:
        outer = [outer[0], outer[3], outer[-1]]
    shell(m, outer, c, WHITE, wear=.55)
    if level == 0:                                      # ribs pressed into the walls
        for x in (-.32, 0, .32):
            for s in (-1, 1):
                m.box(x, -.02, s * (d - .022), .10, .42, .020, 'vinyl', WHITE, bevel=.008, wear=.6)
        for z in (-.2, .2):
            for s in (-1, 1):
                m.box(s * (w - .022), -.02, z, .020, .42, .10, 'vinyl', WHITE, bevel=.008, wear=.6)
    rim = [(w - .012, d - .012, .08, h), (w - .055, d - .055, .06, h)]
    P = np.array([np.stack([q[:, 0], np.full(len(q), y), q[:, 1]], 1) for q, (_, _, _, y) in ((ring(a, b, r, c), (a, b, r, y)) for a, b, r, y in rim)])
    n = P.shape[1]
    X = P.reshape(-1, 3)
    k = np.arange(n)
    F = np.concatenate([np.stack([k, (k + 1) % n, (k + 1) % n + n], 1), np.stack([k, (k + 1) % n + n, k + n], 1)])
    if np.cross(X[F[0, 1]] - X[F[0, 0]], X[F[0, 2]] - X[F[0, 0]])[1] < 0:
        F = F[:, ::-1]
    m.emit(X, np.tile([0, 1., 0], (len(X), 1)), X[:, [0, 2]], F, 'vinyl', WHITE, wear=.7)
    shell(m, [(w - .055, d - .055, .06, h), (w - .075, d - .075, .07, -h + .16)], c, WHITE, flip=True, wear=.5)
    q = ring(w - .075, d - .075, .07, c)
    floor = np.stack([q[:, 0], np.full(len(q), -h + .16), q[:, 1]], 1)
    F = np.array([(0, k + 1, k) for k in range(1, len(q) - 1)])
    m.emit(floor, np.tile([0, 1., 0], (len(q), 1)), floor[:, [0, 2]], F, 'vinyl', WHITE, wear=.8)
    q = ring(w - .05, d - .05, .06, c)
    low = np.stack([q[:, 0], np.full(len(q), -h + .10), q[:, 1]], 1)
    m.emit(low, np.tile([0, -1., 0], (len(q), 1)), low[:, [0, 2]], F[:, ::-1], 'vinyl', WHITE, wear=.8)
    for x in (-.48, 0, .48):
        m.box(x, -h + .05, 0, .17, .11, 2 * d - .12, 'vinyl', WHITE, bevel=.012 if level == 0 else 0, wear=.9)
    if level == 0:
        for x in (-1, 1):                               # rope handles
            m.tube([(x * (w + .004), h - .16, -.13), (x * (w + .045), h - .20, -.09), (x * (w + .055), h - .225, 0), (x * (w + .045), h - .20, .09), (x * (w + .004), h - .16, .13)], .013, 'cloth', 0xe8a33a, n=7, caps=False)
        with m.at(w - .03, -h + .19, .30, roll=-90):
            m.lathe([(.040, 0), (.040, .022), (.026, .028), (0, .028)], 'vinyl', 0x20262a, n=12)
    return m


MODELS = {'churn': churn, 'drum': drum, 'tub': tub}
HOMES = {}
