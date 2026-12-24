"""The giant football of the heath and its goal, and a haystack as grandfather's father built them."""
import numpy as np
from kit import Model, unit
from toys_bale import straws

WHITE, VERM, INK, CYAN = 0xf4f7f8, 0xff4c25, 0x0e1c2c, 0x37bfe6


def ico():
    g = (1 + 5 ** .5) / 2
    P = unit(np.array([(-1, g, 0), (1, g, 0), (-1, -g, 0), (1, -g, 0), (0, -1, g), (0, 1, g), (0, -1, -g), (0, 1, -g), (g, 0, -1), (g, 0, 1), (-g, 0, -1), (-g, 0, 1)], float))
    F = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    return P, np.array(F)


def ball(level):
    """Radius one, a cloth cover laced over a rubber bladder: twelve coloured fives and twenty white sixes, stitched, each a little puffed."""
    m = Model(level, 51)
    m.ground, m.reach = -99., .5
    V, F = ico()
    n = {0: 12, 1: 6, 2: 3}[level]
    # Every face of the twenty is a lattice; each point belongs to the five of a near corner or to the six in the middle.
    third = 1 / 3
    for a, b, c in F:
        A, B, C = V[a], V[b], V[c]
        P, most, edge = [], [], []
        for i in range(n + 1):
            for j in range(n + 1 - i):
                u, v = i / n, j / n
                w = 1 - u - v
                P.append(A * w + B * u + C * v)
                q = max(w, u, v)
                most.append(q)
                # How far from the nearest seam.
                edge.append(min(abs(q - 2 * third) * 1.05, min(w, u, v) * .87 if q < 2 * third + 1e-6 else 9))
        P = unit(np.array(P)); edge = np.array(edge)
        at = {}
        k = 0
        for i in range(n + 1):
            for j in range(n + 1 - i):
                at[i, j] = k; k += 1
        tris = [(at[i, j], at[i + 1, j], at[i, j + 1]) for i in range(n) for j in range(n - i)] + [(at[i + 1, j], at[i + 1, j + 1], at[i, j + 1]) for i in range(n) for j in range(n - 1 - i)]
        puff = np.clip(edge / .10, 0, 1)
        r = .972 + .028 * np.sqrt(puff) if level < 2 else np.ones(len(P))
        X = P * r[:, None]
        # The panel leans down into its seam.
        N = P.copy()
        mid = {0: A, 1: B, 2: C}
        middle = unit(A + B + C)
        for t in (0, 1):
            pick = [f for f in tris if (np.mean([most[q] for q in f]) > 2 * third + 1e-6) == bool(t)]
            if not pick:
                continue
            pick = np.array(pick)
            color = WHITE
            if t:
                color = None
            for corner in ((None,) if not t else (0, 1, 2)):
                f = pick
                if corner is not None:
                    d = np.stack([P @ A, P @ B, P @ C], 1).argmax(1)
                    f = pick[(P[pick].mean(1) @ np.stack([A, B, C], 1)).argmax(1) == corner]
                    if not len(f): continue
                    who = (a, b, c)[corner]
                    color = [VERM, INK, CYAN][who % 3]
                    centre = V[who]
                else:
                    centre = middle
                lean = unit(P - centre * (P @ centre)[:, None])
                M = unit(P + lean * (.75 * np.exp(-edge / .035))[:, None] * (level < 2))
                g = np.cross(X[f[:, 1]] - X[f[:, 0]], X[f[:, 2]] - X[f[:, 0]])
                g_ = f if (g * P[f[:, 0]]).sum() > 0 else f[:, ::-1]
                # The grain lies flat on each panel.
                along = unit(np.cross([.13, 1, .07], centre)); over = np.cross(centre, along)
                m.emit(X, M, np.stack([X @ along, X @ over], 1) * 1.4 + 2, g_, 'leather', color, wear=.35)
    return m


def goal(level):
    """Nine metres of planed posts painted white and red, with a farm's own iron stays. The net hangs by itself."""
    m = Model(level, 52)
    m.ground = 0.
    H, W, D = 3., 4.5, 1.9
    n = {0: 20, 1: 10, 2: 6}[level]
    for s in (-1, 1):
        for k in range(6):
            y0, y1 = -.4 if k == 0 else k * H / 6, (k + 1) * H / 6
            m.tube([(s * W, y0, 0), (s * W, y1, 0)], .075, 'paint', WHITE if k % 2 else VERM, n=n, caps=k in (0, 5), wear=.4)
        m.tube([(s * W, H - .03, .0), (s * W, H - .10, -.62), (s * W, .05, -D)], .032, 'metal', 0xaab2b4, n=8 if level == 0 else 5, wear=.4)
        m.tube([(s * W, .06, 0), (s * W, .05, -D)], .028, 'metal', 0xaab2b4, n=8 if level == 0 else 5, wear=.6)
        if level < 2:                                   # a flag on either post
            m.tube([(s * W, H, 0), (s * W, H + .95, 0)], .016, 'metal', 0xd7dcdd, n=6)
    for k in range(9):
        x0, x1 = -W + k * 2 * W / 9, -W + (k + 1) * 2 * W / 9
        m.tube([(x0, H, 0), (x1, H, 0)], .075, 'paint', VERM if k % 2 == 0 else WHITE, n=n, caps=False, wear=.4)
    m.tube([(-W, .05, -D), (W, .05, -D)], .028, 'metal', 0xaab2b4, n=8 if level == 0 else 5, wear=.6)
    m.tube([(-W, H - .10, -.62), (W, H - .10, -.62)], .022, 'metal', 0xaab2b4, n=8 if level == 0 else 5, wear=.4)
    if level == 0:
        for s in (-1, 1):
            for x in np.linspace(-W, W, 5):
                m.box(x, .07, -D, .05, .12, .05, 'metal', 0x6f7779, bevel=.006, wear=.8)
    return m


def goal_net(level):
    """Cord, bellied by its own weight. K: how free it hangs."""
    m = Model(level, 53)
    m.ground, m.reach = -99., .2
    H, W, D = 2.96, 4.5, 1.9
    nx, ny = {0: (28, 12), 1: (14, 6), 2: (6, 3)}[level]
    prof = np.array([(H, 0), (H - .06, .60), (H * .62, 1.02), (H * .30, 1.42), (.05, D - .03)])
    s = np.linspace(0, 1, ny + 1)
    q = np.linspace(0, 1, len(prof))
    y, z = np.interp(s, q, prof[:, 0]), -np.interp(s, q, prof[:, 1])
    long = np.concatenate([[0], np.cumsum(np.hypot(np.diff(y), np.diff(z)))])
    u, v = np.meshgrid(np.linspace(-W, W, nx + 1), np.arange(ny + 1))
    give = np.sin(np.pi * np.clip(s, 0, 1)) ** .8 * .9
    P = np.stack([u, y[v], z[v] - .10 * np.sin(np.pi * (u / W * .5 + .5)) * np.sin(np.pi * s)[v]], -1).reshape(-1, 3)
    w = nx + 1
    i, j = np.meshgrid(np.arange(nx), np.arange(ny))
    k = (j * w + i).ravel()
    F = np.concatenate([np.stack([k, k + w, k + 1], 1), np.stack([k + 1, k + w, k + w + 1], 1)])
    m.emit(P, np.tile(unit(np.array([0, .5, .8])), (len(P), 1)), np.stack([u.ravel(), long[v].ravel()], 1), F, 'net', 0xf2f5f4, stain=give[v].ravel(), wear=.30, ao=.95)
    for e in (-1, 1):                                   # the two sides
        yy, zz = np.meshgrid(np.linspace(0, 1, 5), np.linspace(0, 1, 5))
        far = np.interp(yy * H, prof[::-1, 0], prof[::-1, 1])
        P = np.stack([np.full(25, e * W), (yy * H).ravel() + .02, -(zz * far).ravel()], 1)
        i, j = np.meshgrid(np.arange(4), np.arange(4))
        k = (j * 5 + i).ravel()
        F = np.concatenate([np.stack([k, k + 1, k + 6], 1), np.stack([k, k + 6, k + 5], 1)])
        m.emit(P, np.tile([e, 0., 0], (25, 1)), np.stack([P[:, 2], P[:, 1]], 1), F, 'net', 0xf2f5f4, stain=0., wear=.30, ao=.95)
    return m


def flag(level):
    """A pennant, a metre of it. K: free at the far end."""
    m = Model(level, 54)
    m.ground, m.reach = -99., .2
    n = {0: 12, 1: 6, 2: 3}[level]
    x = np.linspace(0, 1, n + 1)
    P = np.concatenate([np.stack([x * .92, .26 * (1 - x) + 0 * x, 0 * x], 1), np.stack([x * .92, -.26 * (1 - x), 0 * x], 1)])
    k = np.arange(n)
    F = np.concatenate([np.stack([k, k + n + 1, k + 1], 1), np.stack([k + 1, k + n + 1, k + n + 2], 1)])
    m.emit(P, np.tile([0, 0, 1.], (len(P), 1)), P[:, :2], F, 'cloth', 0xffffff, stain=np.tile(x * .8, 2), ao=1.)
    return m


def haystack(level):
    """Two metres of loose hay on a few planks, combed downwards against the rain, tied over with a net and stones."""
    m = Model(level, 55)
    m.ground = 0.
    r = np.random.default_rng(55)
    n, k = {0: (72, 22), 1: (28, 9), 2: (11, 4)}[level]
    t = np.linspace(0, 2 * np.pi, n + 1)
    v = np.linspace(0, 1, k + 1)
    prof = np.interp(v, [0, .08, .3, .55, .78, .92, 1], [1.62, 1.78, 1.70, 1.38, .82, .38, 0])
    high = np.interp(v, [0, .08, .3, .55, .78, .92, 1], [-.12, .10, .72, 1.34, 1.80, 1.97, 2.02])
    T, V = np.meshgrid(t, v)
    lump = .055 * np.sin(3 * T + 1) + .055 * np.sin(5 * T + 4 * V) + .040 * np.sin(11 * T - 7 * V) + .030 * np.sin(19 * T + 3 * V) + .035 * np.sin(14 * V + 2 * np.sin(3 * T) + T)
    R = prof[:, None] * (1 + lump * (1 - V ** 4))
    P = np.stack([R * np.sin(T), high[:, None] + .04 * np.sin(4 * T + 2) * (1 - V), R * np.cos(T)], -1)
    N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
    N[:, 0] = N[:, -1] = N[:, 0] + N[:, -1]
    if N[..., 1].mean() < 0:
        N = -N
    N[-1] = (0, 1, 0)
    w = n + 1
    i, j = np.meshgrid(np.arange(n), np.arange(k))
    q = (j * w + i).ravel()
    F = np.concatenate([np.stack([q, q + 1, q + w + 1], 1), np.stack([q, q + w + 1, q + w], 1)])
    X, M = P.reshape(-1, 3), unit(N.reshape(-1, 3))
    a = np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]])
    ok = np.linalg.norm(a, axis=1) > 1e-9
    F, a = F[ok], a[ok]
    if (a * M[F].sum(1)).sum() < 0:
        F = F[:, ::-1]
    long = np.concatenate([[0], np.cumsum(np.hypot(np.diff(prof), np.diff(high)))])
    m.emit(X, M, np.stack([(T * 1.5).ravel(), np.repeat(long, w)], 1), F, 'hay', 0xad9254, wear=.2)
    if level < 2:                                       # tufts, all combed down
        for _ in range({0: 2600, 1: 300}[level]):
            c = r.integers(0, len(X) - w)
            p, o = X[c], M[c]
            down = unit(np.array([0, -1., 0]) + o * (o[1]) + r.normal(0, .35, 3))
            d = unit(down + o * r.uniform(.05, .8) ** 1.4) * r.uniform(.14, .46)
            s = unit(np.cross(d, o)) * r.uniform(.004, .011) * (1 if level == 0 else 2.8)
            for f in ((0, 1, 2), (1, 0, 2)):
                m.emit(np.array([p - s, p + s, p + d]), np.tile(unit(o + .3 * down), (3, 1)), np.array([[0, 0], [.01, 0], [0, .3]]) + r.random() * 3, [f], 'hay', [0xcfb677, 0xbb9f5e, 0xa3975f, 0xc9a864][r.integers(4)], ao=.97)
    if level < 2:                                       # two ropes with stones over the top
        for a in (.5, 2.1):
            pts = []
            for q in np.linspace(-1, 1, 25 if level == 0 else 13):
                vv = 1 - abs(q) * .86
                rr, yy = np.interp(vv, v, prof) * 1.035, np.interp(vv, v, high) + .03
                b = a + (np.pi if q < 0 else 0)
                pts.append((rr * np.sin(b), yy, rr * np.cos(b)))
            m.tube(pts, .016, 'cloth', 0x9a8b66, n=6 if level == 0 else 4)
            for e in (pts[0], pts[-1]):
                e = np.array(e)
                s_ = np.linspace(0, np.pi, 6)
                with m.at(e[0] * 1.02, e[1] - .08, e[2] * 1.02):
                    m.lathe([(.21 * np.sin(x) * (1 + .1 * np.sin(3 * x)), -.17 * np.cos(x)) for x in s_], 'stone', 0x75786f, n=9 if level == 0 else 6, sharp=20)
    return m


MODELS = {'ball': ball, 'goal': goal, 'goal-net': goal_net, 'flag': flag, 'haystack': haystack}
HOMES = {}
