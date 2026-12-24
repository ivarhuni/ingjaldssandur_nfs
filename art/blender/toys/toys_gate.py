"""The yellow gate at the start of every trail, whole and in the pieces it bursts into, and the golden horseshoe."""
import numpy as np
from kit import Model, unit

AMBER, FRESH, TIMBER, RUST = 0xffb914, 0xe2bd7d, 0x8f8676, 0x5b3a26


def hash01(*k):
    return float(np.random.default_rng([int(abs(x) * 977) + 1 for x in k]).random())


def spikes(r, n, long):
    """How far each fibre of a broken end sticks out: neighbours hold together, single ones run far."""
    e = np.cumsum(r.normal(0, 1, n))
    e -= np.linspace(e[0], e[-1], n) * .6
    e = (e - e.mean()) / max(np.ptp(e), 1e-6)
    out = long * (.30 * e + .16 * r.normal(0, 1, n))
    for k in r.choice(n, max(1, n // 4), replace=False):
        out[k] += long * r.uniform(.25, .75) * r.choice([-1, 1])
    return out


def plank(m, x0, x1, w, t, color, left=None, right=None, seed=1, warp=.0, wear=.45, inner='raw', ends=.7):
    """A plank along x, w wide in y, t thick in z, centred on the origin. left and right: the fibres of a broken end, or None where a saw went through."""
    r = np.random.default_rng(seed)
    n = {0: 9, 1: 5, 2: 1}[m.level] if left is not None or right is not None else {0: 4, 1: 2, 2: 1}[m.level]
    b = .006 if m.level < 2 else 0
    ys = np.linspace(-w / 2 + b, w / 2 - b, n + 1)
    pick = lambda e, s: np.zeros(n) if e is None else np.interp((np.arange(n) + .5) / n, (np.arange(len(e)) + .5) / len(e), e) * s
    a, c = x0 + pick(left, 1), x1 + pick(right, 1)
    steps = {0: 7, 1: 3, 2: 1}[m.level]
    bow = lambda x: warp * np.sin(x * 1.9 + seed) + warp * .5 * np.sin(x * 4.3 + 2 * seed)
    lean = lambda x: warp * .35 * np.sin(x * 1.1 + 2.1 * seed)
    worn = lambda x: np.clip(wear + ends * np.exp(-np.minimum(np.abs(x - x0), np.abs(x - x1)) / .16) * .6, 0, 1)
    off = hash01(seed, 3) * 7

    def face(p, q, u0, u1, y0, y1, z0, z1, N, surf, tone, weary):
        """A strip along x between two edges (y0, z0) and (y1, z1) that may start and stop at different places."""
        s = np.linspace(0, 1, steps + 1)
        A, B = p + (q - p) * s, u0 + (u1 - u0) * s
        P = np.concatenate([np.stack([A, np.full_like(A, y0) + lean(A) , z0 + bow(A) + 0 * A], 1), np.stack([B, np.full_like(B, y1) + lean(B), z1 + bow(B) + 0 * B], 1)])
        k = np.arange(steps)
        F = np.concatenate([np.stack([k, k + 1, k + steps + 2], 1), np.stack([k, k + steps + 2, k + steps + 1], 1)])
        N = np.asarray(N, float)
        if np.cross(P[F[0, 1]] - P[F[0, 0]], P[F[0, 2]] - P[F[0, 0]]) @ N < 0:
            F = F[:, ::-1]
        uv = np.stack([P[:, 1] + (P[:, 2] if abs(N[1]) > .5 else 0) + off, P[:, 0] + off], 1)
        m.emit(P, np.tile(N, (len(P), 1)), uv, F, surf, tone, wear=weary(P[:, 0]))

    for s in (1, -1):
        for j in range(n):
            face(a[j], c[j], a[j], c[j], ys[j], ys[j + 1], s * t / 2, s * t / 2, (0, 0, s), 'wood', color, worn)
        if b:
            for v, j in ((-1, 0), (1, n - 1)):
                face(a[j], c[j], a[j], c[j], v * (w / 2 - b), v * w / 2, s * t / 2, s * (t / 2 - b), (0, v * .7, s * .7), 'wood', color, lambda x: np.clip(worn(x) + .35, 0, 1))
    for v, j in ((-1, 0), (1, n - 1)):
        face(a[j], c[j], a[j], c[j], v * w / 2, v * w / 2, -(t / 2 - b), t / 2 - b, (0, v, 0), 'wood', color, lambda x: np.clip(worn(x) + .1, 0, 1))
    # The ends: sawn flat, or fibre by fibre.
    for x, e, s in ((a, left, -1), (c, right, 1)):
        for j in range(n):
            tip = 0 if e is None or m.level == 2 else min(.028, .5 * t + .01) * (1 + hash01(seed, j, s + 2))
            y0, y1, X = ys[j] - (b if j == 0 else 0), ys[j + 1] + (b if j == n - 1 else 0), x[j]
            g = bow(np.array([X]))[0]; l = lean(np.array([X]))[0]
            tone = color if e is None else FRESH
            surf = 'wood' if e is None else inner
            if not tip:
                q = [(X, y0 + l, -t / 2 + g), (X, y0 + l, t / 2 + g), (X, y1 + l, t / 2 + g), (X, y1 + l, -t / 2 + g)]
                m.quad(*(q if s < 0 else q[::-1]), surf, tone, wear=.8)
            else:
                zt = g + t * .5 * (hash01(seed, j, 5) - .5)
                P = np.array([(X, y0 + l, t / 2 + g), (X, y1 + l, t / 2 + g), (X + s * tip, (y0 + y1) / 2 + l, zt), (X, y0 + l, -t / 2 + g), (X, y1 + l, -t / 2 + g)])
                for tri in ((0, 1, 2), (4, 3, 2), (3, 0, 2), (1, 4, 2)):
                    q = P[list(tri)]
                    N = np.cross(q[1] - q[0], q[2] - q[0])
                    if N[0] * s < 0:
                        q, N = q[::-1], -N
                    m.emit(q, np.tile(unit(N), (3, 1)), np.stack([q[:, 1] + q[:, 2], q[:, 0]], 1) + off, [(0, 1, 2)], surf, tone, wear=.1)
            # What shows between two fibres of unlike length.
            if e is not None and j < n - 1 and abs(x[j] - x[j + 1]) > 1e-4:
                lo, hi = sorted((x[j], x[j + 1]))
                far = x[j] if s * x[j] > s * x[j + 1] else x[j + 1]
                side = 1 if far == x[j] else -1
                Y = ys[j + 1] + l
                q = [(lo, Y, -t / 2 + g), (lo, Y, t / 2 + g), (hi, Y, t / 2 + g), (hi, Y, -t / 2 + g)]
                m.quad(*(q if side > 0 else q[::-1]), inner, FRESH, wear=.1)


def nail(m, x, y, z, s=1):
    if m.level:
        return
    t = np.arange(7) / 7 * 2 * np.pi
    P = np.array([(x, y, z + s * .0035)] + [(x + .0085 * np.cos(a), y + .0085 * np.sin(a) * s, z + s * .0008) for a in t])
    m.emit(P, np.tile([0, 0, s], (8, 1)), P[:, :2], [(0, k + 1, (k + 1) % 7 + 1) for k in range(7)], 'metal', 0x6d5446, wear=.9)


HALF = 2.56                                           # half the length of the rails
RAILS = [(.24, .15), (.53, .15), (.82, .15), (1.11, .15), (1.44, .19)]   # height and width
STILES = [-2.47, 0, 2.47]
BREAKS = [(-.95, .72), (-.62, 1.12), (-1.22, .45), (-.78, .92), (-1.05, .86)]
T = .036


def rail_ends(k):
    r = np.random.default_rng(700 + k)
    return spikes(r, 11, .26), spikes(r, 11, .26)


def braces():
    """Two boards from the middle foot up to the outer ends, behind the rails."""
    return [((s * .10, .20), (s * 2.36, 1.38)) for s in (-1, 1)]


def on_line(m, a, b, z):
    a, b = np.array(a), np.array(b)
    c, d = (a + b) / 2, b - a
    return m.at(c[0], c[1], z, roll=np.degrees(np.arctan2(d[1], d[0]))), np.linalg.norm(d)


def gate(level):
    """All of it, on its posts. Without the golden shoe."""
    m = Model(level, 11)
    m.ground = 0.
    for k, (y, w) in enumerate(RAILS):
        with m.at(0, y, 0):
            plank(m, -HALF, HALF, w, T + (.01 if k == 4 else 0), AMBER, seed=20 + k, warp=.006)
            for s in STILES:
                for v in (-.035, .035):
                    nail(m, s + .02 * (1 if v > 0 else -1), v, T / 2 + (.005 if k == 4 else 0))
    for i, x in enumerate(STILES):
        with m.at(x, .84, -T - .004, roll=90):
            plank(m, -.74, .74, .13, T, AMBER, seed=40 + i, warp=.004)
    if level < 2:
        for i, (a, b) in enumerate(braces()):
            put, L = on_line(m, a, b, -2 * T - .006 if False else -T - .002)
            with put:
                plank(m, -L / 2, L / 2, .12, T * .9, AMBER, seed=50 + i, warp=.004)
    return m


def gate_post(level):
    """A driftwood trunk with its top dipped in yellow, two iron hooks and a turn of rope."""
    m = Model(level, 12)
    m.ground = 0.
    r = np.random.default_rng(5)
    ys = np.array([-.7, 0, .25, .7, 1.2, 1.62, 1.66, 1.95, 2.02])
    n = {0: 18, 1: 9, 2: 6}[level]
    t = np.linspace(0, 2 * np.pi, n + 1)
    ph = r.uniform(0, 6.28, 4)
    P, N, UV, T_, W = [], [], [], [], []
    for y in ys:
        rad = .118 - .013 * y + .02 * np.exp(-max(y, 0) / .18) - (.018 if y > 2 else 0)
        q = rad * (1 + .05 * np.cos(2 * t + ph[0] + .5 * y) + .035 * np.cos(3 * t + ph[1] - y) + .02 * np.cos(5 * t + ph[2] + 2 * y))
        cx, cz = .015 * np.sin(1.3 * y + 1), .012 * np.sin(1.9 * y)
        P.append(np.stack([cx + q * np.sin(t), np.full(n + 1, y), cz + q * np.cos(t)], 1))
        N.append(np.stack([np.sin(t), np.full(n + 1, .5 if y > 2 else 0), np.cos(t)], 1)); UV.append(np.stack([t * .11, np.full(n + 1, y)], 1))
    k = len(ys)
    i, j = np.meshgrid(np.arange(n), np.arange(k - 1))
    q = (j * (n + 1) + i).ravel()
    F = np.concatenate([np.stack([q, q + 1, q + n + 2], 1), np.stack([q, q + n + 2, q + n + 1], 1)])
    P, N, UV = np.vstack(P), np.vstack(N), np.vstack(UV)
    low = F[P[F].mean(1)[:, 1] < 1.64]
    top = F[P[F].mean(1)[:, 1] >= 1.64]
    m.emit(P, N, UV, low, 'wood', TIMBER, wear=.95)
    m.emit(P, N, UV, top, 'paint', AMBER, wear=.35)
    c = P[-n - 1:-1]
    m.emit(c + [0, .001, 0], np.tile([0, 1., 0], (n, 1)), c[:, [0, 2]], [(0, a, a + 1) for a in range(1, n - 1)], 'paint', AMBER, wear=.45)
    if level == 0:
        for y in (.34, 1.34):
            m.box(0, y, 0, .285, .05, .285, 'metal', 0x7f888a, bevel=.006, wear=.6)
        for y in (1.74, 1.775, 1.81):
            m.tube([(.108 * np.sin(a), y + .012 * np.sin(a * 2 + y * 40), .108 * np.cos(a)) for a in np.linspace(0, 2 * np.pi, 15)[:-1]], .016, 'cloth', 0xd9cba4, n=6, closed=True)
    return m


def pieces():
    """name: (maker, where it hangs in the gate). Each is modelled about its own middle."""
    out = {}

    def add(name, make, x, y, z, roll=0.):
        out[name] = (make, [x, y, z, roll])

    for k, (y, w) in enumerate(RAILS):
        a, b = BREAKS[k]
        e0, e1 = rail_ends(k)
        thick = T + (.01 if k == 4 else 0)
        for part, (x0, x1, l, r) in enumerate(((-HALF, a, None, e0), (a, b, e0, e1), (b, HALF, e1, None))):
            mid = (x0 + x1) / 2

            def make(level, x0=x0, x1=x1, l=l, r=r, mid=mid, w=w, k=k, thick=thick):
                m = Model(level, 60 + k)
                m.ground = -99.
                plank(m, x0 - mid, x1 - mid, w, thick, AMBER, left=l, right=r, seed=20 + k)
                for s in STILES:
                    if x0 + .1 < s < x1 - .1:
                        nail(m, s - mid - .02, -.035, thick / 2); nail(m, s - mid + .02, .035, thick / 2)
                return m
            add('gate-rail-%d%s' % (k, 'abc'[part]), make, mid, y, 0)
    for i, x in enumerate(STILES):
        def make(level, i=i):
            m = Model(level, 70 + i)
            m.ground = -99.
            plank(m, -.74, .74, .13, T, AMBER, seed=40 + i)
            return m
        add('gate-stile-%d' % i, make, x, .84, -T - .004, 90.)
    for i, (a, b) in enumerate(braces()):
        a, b = np.array(a), np.array(b)
        L = np.linalg.norm(b - a)
        ang = np.degrees(np.arctan2(*(b - a)[::-1]))
        e = spikes(np.random.default_rng(90 + i), 11, .22)
        for part, (x0, x1, l, r) in enumerate(((-L / 2, -.2, None, e), (-.2, L / 2, e, None))):
            mid = (x0 + x1) / 2
            c = (a + b) / 2 + unit(b - a) * mid

            def make(level, x0=x0, x1=x1, l=l, r=r, mid=mid, i=i):
                m = Model(level, 80 + i)
                m.ground = -99.
                plank(m, x0 - mid, x1 - mid, .12, T * .9, AMBER, left=l, right=r, seed=50 + i)
                return m
            add('gate-brace-%d%s' % (i, 'ab'[part]), make, c[0], c[1], -T - .002, ang)
    return out


GOLD = 0xffc654


def shoe(level):
    """A golden horseshoe a metre across, open end up as luck wants it: a fullered groove and eight square nails on either side."""
    m = Model(level, 13)
    m.ground = -99.
    nt, ns = {0: (84, 12), 1: (30, 4), 2: (12, 2)}[level]
    t = np.linspace(-1, 1, nt + 1)
    # The line down the middle of the iron: a round toe, the heels drawn in.
    ang = t * np.radians(151)
    # With the open end up the toe hangs down.
    R = .40 + .035 * np.abs(t) ** 2
    cx, cy = R * np.sin(ang) * (1.02 - .07 * np.abs(t) ** 3), -R * np.cos(ang) * 1.08 - .02
    d = unit(np.stack([np.gradient(cx), np.gradient(cy)], 1))
    out = np.stack([d[:, 1], -d[:, 0]], 1)            # away from the middle
    web = (.092 - .030 * np.abs(t) ** 2.2)           # half the width of the iron
    web = web * np.where(np.abs(t) > .985, .86, 1)
    thick = .044 + .006 * np.exp(-(np.abs(np.abs(t) - .985) / .05) ** 2)
    bev = .016 if level < 2 else .001
    s = np.linspace(-1, 1, ns + 1)
    holes = [q * v for q in (.24, .39, .54, .69) for v in (-1, 1)]
    rows, nor, dark = [], [], []
    groove = lambda T_, S_: np.clip((np.minimum(np.abs(T_) - .15, .80 - np.abs(T_)) / .03), 0, 1) * np.clip(1 - (np.abs(S_ - .12) / .26) ** 4, 0, 1)
    TT, SS = np.meshgrid(t, s, indexing='ij')
    z = np.broadcast_to(thick[:, None], TT.shape).copy()
    if level == 0:
        z -= .017 * groove(TT, SS)
        for h in holes:
            near = (np.abs(TT - h) < .021) & (np.abs(SS - .12) < .17)
            z = np.where(near, z + .013, z)
    flat = np.clip((1 - np.abs(SS)) / .16, 0, 1)
    z -= (1 - np.sqrt(np.clip(1 - (1 - flat) ** 2, 0, 1))) * bev * (level < 2)
    X = cx[:, None] + out[:, 0:1] * web[:, None] * SS
    Y = cy[:, None] + out[:, 1:2] * web[:, None] * SS
    for side in (1, -1):
        P = np.stack([X, Y, side * z], -1)
        n = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1))
        if (n[..., 2] * side).mean() < 0:
            n = -n
        i, j = np.meshgrid(np.arange(ns), np.arange(nt))
        q = (j * (ns + 1) + i).ravel()
        F = np.concatenate([np.stack([q, q + 1, q + ns + 2], 1), np.stack([q, q + ns + 2, q + ns + 1], 1)])
        Q = P.reshape(-1, 3)
        g = np.cross(Q[F[0, 1]] - Q[F[0, 0]], Q[F[0, 2]] - Q[F[0, 0]])
        if g[2] * side < 0:
            F = F[:, ::-1]
        m.emit(Q, n.reshape(-1, 3), Q[:, :2], F, 'gold', GOLD, wear=.2)
    # The two rims and the heels.
    for e in (0, ns):
        v = -1 if e == 0 else 1
        zz = z[:, e]
        nx = np.stack([out[:, 0] * v, out[:, 1] * v, 0 * zz], 1)
        P = np.concatenate([np.stack([X[:, e], Y[:, e], -zz], 1), np.stack([X[:, e], Y[:, e], zz], 1)])
        k = np.arange(nt)
        F = np.concatenate([np.stack([k, k + 1, k + nt + 2], 1), np.stack([k, k + nt + 2, k + nt + 1], 1)])
        if np.cross(P[F[0, 1]] - P[F[0, 0]], P[F[0, 2]] - P[F[0, 0]]) @ nx[0] < 0:
            F = F[:, ::-1]
        m.emit(P, np.vstack([nx, nx]), np.stack([np.concatenate([t, t]), P[:, 2]], 1), F, 'gold', GOLD, wear=.3)
    for e in (0, nt):
        a = np.stack([X[e], Y[e], -z[e]], 1); b = np.stack([X[e], Y[e], z[e]], 1)
        P = np.concatenate([a, b])
        k = np.arange(ns)
        F = np.concatenate([np.stack([k, k + 1, k + ns + 2], 1), np.stack([k, k + ns + 2, k + ns + 1], 1)])
        N = np.array([*(d[e] * (-1 if e == 0 else 1)), 0])
        if np.cross(P[F[0, 1]] - P[F[0, 0]], P[F[0, 2]] - P[F[0, 0]]) @ N < 0:
            F = F[:, ::-1]
        m.emit(P, np.tile(N, (len(P), 1)), P[:, [0, 2]], F, 'gold', GOLD, wear=.4)
    return m


MODELS = {'gate': gate, 'gate-post': gate_post, 'shoe': shoe, **{k: v[0] for k, v in pieces().items()}}
HOMES = {k: v[1] for k, v in pieces().items()}
