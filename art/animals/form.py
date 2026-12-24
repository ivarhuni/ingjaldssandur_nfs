"""Bodies of animals as smooth implicit shapes, meshed, weighted to bones and lit.

Metres. +Z is forward, +Y up, +X the animal's left. Every shape names the bone
that carries it: a point of the skin follows the shapes it lies closest to.
"""
import numpy as np

V = lambda *a: np.array(a, float)
unit = lambda v: np.asarray(v, float) / np.linalg.norm(v)


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def cone(p, a, b, ra, rb, wide=1., side=None):
    """A stick with a round end of its own size at each end, wide times as broad across as it is deep."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    ax = b - a
    l = np.linalg.norm(ax)
    if wide != 1:
        side = V(1, 0, 0) if side is None else unit(side)
        side = unit(side - ax * (side @ ax) / l ** 2)
        off = (p - a) @ side
        p = p - np.outer(off * (1 - 1 / wide), side)
    ax = ax / l
    q = p - a
    y = q @ ax
    x = np.sqrt(np.maximum(0, (q * q).sum(1) - y * y))
    s = (ra - rb) / l
    c = np.sqrt(max(1e-9, 1 - s * s))
    k = -s * x + c * y
    return np.where(k < 0, np.sqrt(x * x + y * y) - ra, np.where(k > c * l, np.sqrt(x * x + (y - l) ** 2) - rb, x * c + y * s - ra)) * min(1, wide)


def egg(p, c, r, turn=None):
    """An ellipsoid. turn: rows are its own axes."""
    q = p - np.asarray(c, float)
    if turn is not None:
        q = q @ np.asarray(turn, float).T
    r = np.asarray(r, float)
    k0 = np.sqrt(((q / r) ** 2).sum(1))
    k1 = np.sqrt(((q / r ** 2) ** 2).sum(1))
    return np.where(k1 < 1e-9, -r.min(), k0 * (k0 - 1) / np.maximum(k1, 1e-9))


class Form:
    """Shapes joined one after the other. twin: the same again on the right side."""

    def __init__(self, bones):
        self.names = [b[0] for b in bones]
        self.parent = [self.names.index(b[1]) if b[1] else -1 for b in bones]
        self.rest = np.array([b[2] for b in bones], float)
        self.shapes, self.cuts = [], []

    def bone(self, name, x=None):
        """The bone's number. A name that ends in * is the left one where x > 0 and the right one elsewhere."""
        if not name.endswith('*'):
            return np.full(len(x), self.names.index(name)) if x is not None else self.names.index(name)
        l, r = self.names.index(name[:-1] + 'L'), self.names.index(name[:-1] + 'R')
        return np.where(x >= 0, l, r)

    def add(self, bone, d, k=.03, tag='skin', soft=.035):
        self.shapes.append((bone, d, k, tag, soft))
        return self

    def cone(self, bone, a, b, ra, rb, k=.03, tag='skin', wide=1., side=None, soft=.035):
        twin = bone.endswith('*') or a[0] or b[0]
        return self.add(bone, lambda p: cone(np.abs(p) * V(1, 0, 0) + p * V(0, 1, 1) if twin else p, a, b, ra, rb, wide, side), k, tag, soft)

    def egg(self, bone, c, r, k=.03, tag='skin', turn=None, soft=.035):
        twin = bone.endswith('*') or c[0]
        return self.add(bone, lambda p: egg(np.abs(p) * V(1, 0, 0) + p * V(0, 1, 1) if twin else p, c, r, turn), k, tag, soft)

    def cut(self, d, k=.01):
        self.cuts.append((d, k))
        return self

    def only(self, *tags):
        f = object.__new__(Form)
        f.__dict__.update(self.__dict__)
        f.shapes = [s for s in self.shapes if s[3] in tags]
        return f

    def __call__(self, p):
        d = None
        for _, fn, k, _, _ in self.shapes:
            e = fn(p)
            d = e if d is None else smin(d, e, k)
        for fn, k in self.cuts:
            d = -smin(-d, fn(p), k)
        return d

    def normal(self, p, e=2e-3):
        g = np.stack([self(p + V(*(e if i == j else 0 for j in range(3)))) - self(p - V(*(e if i == j else 0 for j in range(3)))) for i in range(3)], 1)
        return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)

    def weights(self, p, most=3):
        """The bones that carry each point and their shares."""
        n = len(self.names)
        W = np.zeros((len(p), n))
        ds = [fn(p) for _, fn, _, _, _ in self.shapes]
        low = np.min(ds, 0)
        for (bone, _, _, _, soft), d in zip(self.shapes, ds):
            w = np.exp(-np.maximum(0, d - low) / soft * 3)
            np.maximum.at(W, (np.arange(len(p)), self.bone(bone, p[:, 0])), w)
        order = np.argsort(-W, 1)[:, :most]
        w = np.take_along_axis(W, order, 1)
        w = np.maximum(0, w - .04)
        return order, w / w.sum(1, keepdims=True)

    def open(self, p, n, reach=.25, far=None):
        """How much of the sky each point sees past the body, 0 to 1."""
        rays = fan(40)
        far = far or self
        total, weight = np.zeros(len(p)), np.zeros(len(p))
        for r in rays:
            c = n @ r
            use = c > .05
            if not use.any():
                continue
            seen = np.ones(use.sum())
            for t in (.035, .1, .25, .55, 1.):
                q = p[use] + n[use] * .006 + r * t * reach
                seen = np.minimum(seen, np.clip(.5 + far(q) / (t * reach * .7), 0, 1))
            w = c[use] * (.62 + .38 * r[1])
            total[use] += seen * w
            weight[use] += w
        return total / np.maximum(weight, 1e-6)


def fan(n):
    i = np.arange(n) + .5
    y, a = 1 - 2 * i / n, np.pi * (1 + 5 ** .5) * i
    r = np.sqrt(1 - y * y)
    return np.stack([r * np.cos(a), y, r * np.sin(a)], 1)


def skin(form, h, low, high, relax=4, keep=None):
    """Triangles over the zero level: surface nets, then evened out along the surface."""
    low, high = np.asarray(low, float), np.asarray(high, float)
    n = np.ceil((high - low) / h).astype(int) + 1
    n[0] += 1 - n[0] % 2
    if low[0] == -high[0]:
        low = low.copy()
        low[0] = -(n[0] - 1) / 2 * h        # a column of cells either side of the middle
    ax = [low[i] + h * np.arange(n[i]) for i in range(3)]
    G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    D = np.concatenate([form(G[i:i + 400000]) for i in range(0, len(G), 400000)]).reshape(n)
    s = D < 0
    m = n - 1
    total, count = np.zeros((*m, 3)), np.zeros(m)
    I = np.stack(np.meshgrid(*[np.arange(k) for k in m], indexing='ij'), -1).astype(float)
    corner = lambda o: tuple(slice(o[i], n[i] - 1 + o[i]) for i in range(3))
    for a in range(3):
        for u in (0, 1):
            for v in (0, 1):
                o = [0, 0, 0]
                o[(a + 1) % 3], o[(a + 2) % 3] = u, v
                e = o.copy()
                e[a] = 1
                d0, d1 = D[corner(o)], D[corner(e)]
                hit = (d0 < 0) != (d1 < 0)
                t = np.where(hit, d0 / np.where(hit, d0 - d1, 1), 0)
                p = np.zeros((*m, 3)) + np.array(o, float)
                p[..., a] += t
                total += p * hit[..., None]
                count += hit
    on = count > 0
    at = np.full(m, -1)
    at[on] = np.arange(on.sum())
    P = low + h * (I[on] + total[on] / count[on][:, None])
    F = []
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3
        lo = [slice(None)] * 3
        hi = [slice(None)] * 3
        lo[a], hi[a] = slice(0, n[a] - 1), slice(1, n[a])
        s0, s1 = s[tuple(lo)], s[tuple(hi)]
        hit = s0 != s1
        hit[tuple(slice(0, 1) if i in (b,) else slice(None) for i in range(3))] = False
        hit[tuple(slice(0, 1) if i in (c,) else slice(None) for i in range(3))] = False
        hit[tuple(slice(n[b] - 1, None) if i == b else slice(None) for i in range(3))] = False
        hit[tuple(slice(n[c] - 1, None) if i == c else slice(None) for i in range(3))] = False
        q = np.argwhere(hit)
        if not len(q):
            continue
        eb, ec = np.eye(3, dtype=int)[b], np.eye(3, dtype=int)[c]
        g = lambda k: at[tuple(k.T)]
        A, B, C_, E = g(q - eb - ec), g(q - ec), g(q), g(q - eb)
        flip = s0[tuple(q.T)]
        quad = np.where(flip[:, None], np.stack([A, B, C_, E], 1), np.stack([A, E, C_, B], 1))
        F.append(quad)
    Q = np.vstack(F)
    Q = Q[(Q >= 0).all(1)]
    P = settle(form, P)
    # Cut each square along its shorter diagonal.
    d1, d2 = np.linalg.norm(P[Q[:, 0]] - P[Q[:, 2]], axis=1), np.linalg.norm(P[Q[:, 1]] - P[Q[:, 3]], axis=1)
    for _ in range(relax):
        P = ease(P, Q, form)
    T = np.where((d1 < d2)[:, None, None], np.stack([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]], 1), np.stack([Q[:, [0, 1, 3]], Q[:, [1, 2, 3]]], 1)).reshape(-1, 3)
    if keep is not None:
        T = T[keep(P)[T].all(1)]
    return tidy(P, T)


def settle(form, P, times=3):
    for _ in range(times):
        d = form(P)
        e = 1.5e-3
        g = np.stack([(form(P + np.eye(3)[i] * e) - form(P - np.eye(3)[i] * e)) / (2 * e) for i in range(3)], 1)
        P = P - np.clip(d, -.03, .03)[:, None] * g / np.maximum((g * g).sum(1, keepdims=True), .2)
    return P


def ease(P, Q, form):
    total, n = np.zeros_like(P), np.zeros(len(P))
    for i in range(4):
        a, b = Q[:, i], Q[:, (i + 1) % 4]
        np.add.at(total, a, P[b])
        np.add.at(total, b, P[a])
        np.add.at(n, a, 1)
        np.add.at(n, b, 1)
    to = total / np.maximum(n, 1)[:, None]
    N = form.normal(P)
    move = (to - P) * .6
    move -= N * (move * N).sum(1, keepdims=True)
    return settle(form, P + move, 1)


def tidy(P, T):
    used = np.zeros(len(P), bool)
    used[T.ravel()] = True
    to = np.cumsum(used) - 1
    return P[used], to[T]


# --------------------------------------------------------------------------
# What a part is made of. The shader (src/creatures/hide.ts) knows the numbers.
HAIR, FLEECE, HORN, RAM, HOOF, EYE, SKIN, EAR, MANE, FEATHER, BILL, WING = range(12)


class Part:
    """Points with all that the game needs of them."""

    def __init__(self, P, N, T, bones, shares, kind, open_=1., t=0., u=0., seed=0., long=0., belly=0., face=0., legs=0., spot=.5):
        n = len(P)
        full = lambda a: np.broadcast_to(np.asarray(a, float), (n,)).copy()
        self.P, self.N, self.T = np.asarray(P, float), np.asarray(N, float), np.asarray(T, int).reshape(-1, 3)
        self.bones, self.shares = np.asarray(bones, int), np.asarray(shares, float)
        self.kind = np.broadcast_to(np.asarray(kind), (n,)).astype(int).copy()
        self.open, self.t, self.u, self.seed, self.long = map(full, (open_, t, u, seed, long))
        self.belly, self.face, self.legs, self.spot = map(full, (belly, face, legs, spot))

    def __len__(self):
        return len(self.P)


FIELDS = ('P', 'N', 'bones', 'shares', 'kind', 'open', 't', 'u', 'seed', 'long', 'belly', 'face', 'legs', 'spot')


def join(parts):
    out = object.__new__(Part)
    at, T = 0, []
    for p in parts:
        T.append(p.T + at)
        at += len(p.P)
    out.T = np.vstack(T)
    for f in FIELDS:
        setattr(out, f, np.concatenate([getattr(p, f) for p in parts]))
    return out


def mirrored(p):
    """The other side of a part that hangs on left bones."""
    q = join([p])
    q.P[:, 0] *= -1
    q.N[:, 0] *= -1
    q.T = q.T[:, ::-1]
    return q


def swap(p, names):
    """Left bones to right ones."""
    to = np.arange(len(names))
    for i, n in enumerate(names):
        if n.endswith('L') and n[:-1] + 'R' in names:
            to[i] = names.index(n[:-1] + 'R')
            to[names.index(n[:-1] + 'R')] = i
    q = mirrored(p)
    q.bones = to[q.bones]
    return q


def noise(P, scale, seed=0):
    """Smooth value noise, 0 to 1."""
    q = P / scale + 31.7 * seed + 100
    i = np.floor(q).astype(int)
    f = q - i
    f = f * f * (3 - 2 * f)

    def h(x, y, z):
        n = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 1274126177) & 0xffffffff
        n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
        return ((n ^ (n >> 16)) & 0xffff) / 65535
    out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (f[:, 0] if a else 1 - f[:, 0]) * (f[:, 1] if b else 1 - f[:, 1]) * (f[:, 2] if c else 1 - f[:, 2])
                out = out + w * h(i[:, 0] + a, i[:, 1] + b, i[:, 2] + c)
    return out


def scatter(P, T, n, rng, weight=None):
    """About n points spread evenly over triangles, with the triangle and the shares of its corners."""
    A, B, C_ = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    area = np.linalg.norm(np.cross(B - A, C_ - A), axis=1)
    w = area * (1 if weight is None else weight[T].mean(1))
    many = n * 14
    t = rng.choice(len(T), many, p=w / w.sum())
    r1, r2 = np.sqrt(rng.random(many)), rng.random(many)
    S = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1)
    X = (P[T[t]] * S[..., None]).sum(1)
    dense = 1 if weight is None else np.sqrt(weight[T].mean(1)[t].clip(.05))
    # Drop darts and keep those that lie clear of the ones before.
    lo, hi = .2 * np.sqrt(area.sum() / 2 / n), 2.2 * np.sqrt(area.sum() / 2 / n)
    best = None
    for _ in range(11):
        r = (lo + hi) / 2
        kept = darts(X, r / dense * np.ones(many))
        if len(kept) > n:
            lo = r
        else:
            hi = r
            best = kept
        if abs(len(kept) - n) < n * .015:
            best = kept
            break
    return X[best], t[best], S[best]


def darts(X, r):
    cell = r.max()
    key = {}
    kept = []
    I = np.floor(X / cell).astype(int)
    for j in range(len(X)):
        c = tuple(I[j])
        ok = True
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    for k in key.get((c[0] + dx, c[1] + dy, c[2] + dz), ()):
                        d = X[j] - X[k]
                        if d @ d < r[j] * r[j]:
                            ok = False
                            break
                    if not ok: break
                if not ok: break
            if not ok: break
        if ok:
            key.setdefault(c, []).append(j)
            kept.append(j)
    return np.array(kept)


def locks(root, N, flow, long, wide, rng, bones, shares, kind=FLEECE, rows=(0, .38, .74), lift=.022, curl=.014, sway=.012, ridge=.32,
          round_=.5, tent=True, drop=0., clear=None, open_=1., extra=None, waves=6.5):
    """Tapered tufts of hair that hang over one another like shingles. Real shapes: no holes to test, soft at the edge by themselves.

    root, N, flow: where each grows, the skin's normal and the way it lies. long, wide: metres."""
    n = len(root)
    long, wide = np.broadcast_to(long, (n,)).astype(float), np.broadcast_to(wide, (n,)).astype(float)
    flow = flow - N * (flow * N).sum(1, keepdims=True)
    flow /= np.maximum(np.linalg.norm(flow, axis=1, keepdims=True), 1e-9)
    side = np.cross(N, flow)
    seed = rng.random(n)
    turn = (rng.random(n) - .5) * .5
    flow = flow * np.cos(turn)[:, None] + side * np.sin(turn)[:, None]
    side = np.cross(N, flow)
    phase = rng.random(n) * 6.28
    across = (-1, 0, 1) if tent else (-1, 1)
    P, Nn, t_, u_, T = [], [], [], [], []
    k = len(across)
    stations = list(rows) + [1.]
    for j, t in enumerate(stations):
        tip = j == len(stations) - 1
        w = wide * (1 - t ** 2.1) * (.80 + .25 * np.sin(min(1, t * 1.7 + .25) * np.pi) + .10 * np.sin(phase * 2.3 + 9 * t))
        up = lift * np.sin(np.pi * min(1, t * .62 + .12)) + curl * max(0, t - .55) ** 1.5 * 3.2 * (seed > .3) + .004
        mid = root + flow * (long * t)[:, None] + N * (up * np.ones(n))[:, None]
        mid = mid + side * (sway * np.sin(phase + waves * t) * t ** .7)[:, None] + N * (sway * .45 * np.sin(phase * 1.7 + (waves + 1) * t) * t)[:, None]
        mid[:, 1] -= drop * long * t ** 2
        if clear is not None:
            # Never inside the body.
            d = clear(mid)
            g = clear.normal(mid)
            mid = mid + g * np.maximum(0, .006 + .012 * t - d)[:, None]
        for a in ((0,) if tip else across):
            P.append(mid + side * (a * w * .5)[:, None] + N * (w * ridge * (1 - abs(a)) * (.7 if j else .3))[:, None])
            own = N + side * a * round_ + flow * (.5 * (t - .45))
            Nn.append(own / np.linalg.norm(own, axis=1, keepdims=True))
            t_.append(np.full(n, t))
            u_.append(np.full(n, a * .5 + .5))
    for j in range(len(stations) - 1):
        a = j * k
        b = a + k
        if j < len(stations) - 2:
            for i in range(k - 1):
                T += [(a + i, b + i, b + i + 1), (a + i, b + i + 1, a + i + 1)]
        else:
            for i in range(k - 1):
                T.append((a + i, b, a + i + 1))
    m = len(P)
    P, Nn = np.stack(P, 1).reshape(-1, 3), np.stack(Nn, 1).reshape(-1, 3)
    T = (np.arange(n)[:, None, None] * m + np.array(T)[None]).reshape(-1, 3)
    # Wound so that the outside is the front.
    a = P[T]
    face = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0])
    back = (face * Nn[T].sum(1)).sum(1) < 0
    T[back] = T[back][:, ::-1]
    rep = lambda x: np.repeat(np.broadcast_to(x, (n,)), m)
    part = Part(P, Nn, T, np.repeat(bones, m, 0), np.repeat(shares, m, 0), kind, rep(open_), np.stack(t_, 1).ravel(), np.stack(u_, 1).ravel(),
                rep(seed), rep(np.clip(long / .25, 0, 1)))
    for f, v in (extra or {}).items():
        setattr(part, f, rep(v))
    return part


def tube(path, radii, sides, bones, shares, kind, up=V(0, 1, 0), oval=1., cap=True, ribs=None, t=None):
    """A horn, a branch or a bill along a path."""
    path, radii = np.asarray(path, float), np.asarray(radii, float)
    n = len(path)
    tan = np.gradient(path, axis=0)
    tan /= np.linalg.norm(tan, axis=1, keepdims=True)
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    P, N = [], []
    ref = np.asarray(up, float)
    for i in range(n):
        s = np.cross(ref, tan[i])
        s /= np.linalg.norm(s)
        b = np.cross(tan[i], s)
        ref = b
        r = radii[i] * (1 if ribs is None else 1 + ribs[i])
        P.append(path[i] + np.outer(np.cos(a), s) * r * oval + np.outer(np.sin(a), b) * r)
        N.append(np.outer(np.cos(a), s) / oval + np.outer(np.sin(a), b))
    P, N = np.vstack(P), np.vstack(N)
    slope = np.repeat(np.gradient(radii), sides) / np.repeat(np.maximum(1e-6, np.linalg.norm(np.gradient(path, axis=0), axis=1)), sides)
    N = N / np.linalg.norm(N, axis=1, keepdims=True) - np.repeat(tan, sides, 0) * slope[:, None]
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    T = []
    for i in range(n - 1):
        for j in range(sides):
            p, q = i * sides + j, i * sides + (j + 1) % sides
            T += [(p, q, q + sides), (p, q + sides, p + sides)]
    tt = np.repeat(np.linspace(0, 1, n) if t is None else t, sides)
    uu = np.tile(a / (2 * np.pi), n)
    if cap:
        P = np.vstack([P, path[-1] + tan[-1] * radii[-1] * .8])
        N = np.vstack([N, tan[-1]])
        tt, uu = np.append(tt, 1), np.append(uu, .5)
        T += [((n - 1) * sides + j, (n - 1) * sides + (j + 1) % sides, n * sides) for j in range(sides)]
    T = np.array(T)
    f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    if (f * N[T].sum(1)).sum() < 0:
        T = T[:, ::-1]
    m = len(P)
    return Part(P, N, T, np.tile(bones, (m, 1)), np.tile(shares, (m, 1)), kind, 1, tt, uu)


def eye(at, look, r, bones, shares, rings=5, sides=12, bulge=1.25):
    """The part of an eyeball that shows. t and u are its own two axes, the middle of the pupil at a half."""
    look = unit(look)
    s = unit(np.cross(V(0, 1, 0), look))
    up = np.cross(look, s)
    P, N, t, u, T = [at + look * r], [look], [.5], [.5], []
    for i in range(1, rings + 1):
        a = i / rings * bulge
        for j in range(sides):
            b = 2 * np.pi * j / sides
            n = look * np.cos(a) + (s * np.cos(b) + up * np.sin(b)) * np.sin(a)
            P.append(at + n * r)
            N.append(n)
            q = i / rings
            t.append(.5 + .5 * q * np.cos(b))
            u.append(.5 + .5 * q * np.sin(b))
    for j in range(sides):
        T.append((0, 1 + j, 1 + (j + 1) % sides))
        for i in range(rings - 1):
            a, b = 1 + i * sides + j, 1 + i * sides + (j + 1) % sides
            T += [(a, a + sides, b + sides), (a, b + sides, b)]
    P, N, T = np.array(P), np.array(N), np.array(T)
    f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    if (f * N[T].sum(1)).sum() < 0:
        T = T[:, ::-1]
    m = len(P)
    return Part(P, N, T, np.tile(bones, (m, 1)), np.tile(shares, (m, 1)), EYE, 1, np.array(t), np.array(u))
