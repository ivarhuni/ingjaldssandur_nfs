"""Panels: clip a surface patch along curves, round its edges, close its gaps."""
import numpy as np
from surf import cast, normals


LITE = 0     # 0 the full car, 1 a middle one, 2 the copy for a distance


def lite(level):
    global LITE
    LITE = level


class Mesh:
    """Triangles with analytic normals, ambient light and two texture axes."""

    def __init__(self, P, N, F, ao=None, uv=None):
        self.P, self.N, self.F = np.asarray(P, float), np.asarray(N, float), np.asarray(F, int).reshape(-1, 3)
        self.ao = np.ones(len(self.P)) if ao is None else np.asarray(ao, float)
        self.uv = np.zeros((len(self.P), 2)) if uv is None else np.asarray(uv, float)

    def copy(self):
        return Mesh(self.P.copy(), self.N.copy(), self.F.copy(), self.ao.copy(), self.uv.copy())

    def compact(self):
        used = np.zeros(len(self.P), bool)
        used[self.F.ravel()] = True
        to = np.cumsum(used) - 1
        return Mesh(self.P[used], self.N[used], to[self.F], self.ao[used], self.uv[used])

    def moved(self, d):
        m = self.copy()
        m.P += np.asarray(d)
        return m

    def mirrored(self):
        m = self.copy()
        m.P[:, 0] *= -1
        m.N[:, 0] *= -1
        m.F = m.F[:, ::-1]
        return m

    def flipped(self):
        m = self.copy()
        m.N *= -1
        m.F = m.F[:, ::-1]
        return m

    def wound(self):
        """Turn every face the way its own normals point."""
        P, F = self.P, self.F
        g = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
        back = (g * self.N[F].sum(1)).sum(1) < 0
        m = self.copy()
        m.F[back] = m.F[back][:, ::-1]
        return m

    def shaded(self, fn):
        m = self.copy()
        m.ao = m.ao * fn(m.P)
        return m


def join(parts):
    parts = [p for p in parts if p is not None and len(p.F)]
    if not parts:
        return Mesh(np.zeros((0, 3)), np.zeros((0, 3)), np.zeros((0, 3), int))
    at, F = 0, []
    for p in parts:
        F.append(p.F + at)
        at += len(p.P)
    return Mesh(np.vstack([p.P for p in parts]), np.vstack([p.N for p in parts]), np.vstack(F),
                np.concatenate([p.ao for p in parts]), np.vstack([p.uv for p in parts]))


def quads(n, m, flip=False):
    """Indices of an (n+1) x (m+1) lattice, n along the fast axis."""
    i, j = np.meshgrid(np.arange(n), np.arange(m))
    a = (j * (n + 1) + i).ravel()
    b, c, d = a + 1, a + n + 1, a + n + 2
    # Alternate the diagonal so no direction is favoured.
    odd = ((i + j) % 2 == 1).ravel()
    T = np.where(odd[:, None, None], np.stack([np.stack([a, b, d], 1), np.stack([a, d, c], 1)], 1),
                 np.stack([np.stack([a, b, c], 1), np.stack([b, d, c], 1)], 1)).reshape(-1, 3)
    return T[:, ::-1] if flip else T


def graded(*k):
    """Positions whose spacing runs smoothly from one (place, gap) to the next."""
    at, gap = [a for a, _ in k], [g for _, g in k]
    x = [at[0]]
    while x[-1] < at[-1]:
        x.append(x[-1] + float(np.interp(x[-1], at, gap)))
    x = np.array(x)
    return at[0] + (x - at[0]) * (at[-1] - at[0]) / (x[-1] - at[0])


class Patch:
    """A piece of an implicit surface reached by rays from inside the body."""

    def __init__(self, d, ray, flip=False):
        self.d, self.ray, self.flip = d, ray, flip

    def at(self, Q):
        O, D, far = self.ray(Q)
        P, bad = cast(self.d, O, D, far)
        return P, bad

    def lattice(self, a, b):
        A, B = np.meshgrid(a, b)
        Q = np.stack([A.ravel(), B.ravel()], 1)
        F = quads(len(a) - 1, len(b) - 1, self.flip)
        return Cut(self, Q, F)


class Cut:
    """A patch mesh being trimmed. Every vertex keeps its two parameters, so
    a new vertex on a cut lands exactly on the surface and on the curve."""

    def __init__(self, patch, Q, F):
        self.patch, self.Q, self.F = patch, Q, F
        self.P, self.bad = patch.at(Q)
        self.fixed = np.zeros(len(Q), bool)     # vertices that lie on an edge already

    def drop_bad(self):
        self.F = self.F[~self.bad[self.F].any(1)]
        return self

    def value(self, f, Q=None, P=None):
        if P is None:
            P = self.patch.at(Q)[0]
        return f(P, self.Q if Q is None else Q)

    def split(self, f, level=0., snap=.28):
        """Insert the contour f = level into the mesh."""
        v = self.value(f, P=self.P) - level
        E = np.sort(np.vstack([self.F[:, [0, 1]], self.F[:, [1, 2]], self.F[:, [2, 0]]]), 1)
        E = np.unique(E, axis=0)
        hit = v[E[:, 0]] * v[E[:, 1]] < 0
        E = E[hit]
        if len(E):
            t, Q, P = self._roots(f, level, E, v)
            # Pull a vertex onto the curve instead of leaving a sliver beside it.
            near = np.full(len(v), 9.)
            pick = np.full(len(v), -1)
            for side, s in ((0, t), (1, 1 - t)):
                for k in np.argsort(-s):
                    i, o = E[k, side], E[k, 1 - side]
                    # A corner on the centre line may only slide along it, or the halves part.
                    if s[k] < snap and s[k] < near[i] and not self.fixed[i] and (self.Q[i, 0] != 0 or self.Q[o, 0] == 0):
                        near[i], pick[i] = s[k], k
            move = np.where(pick >= 0)[0]
            self.Q[move], self.P[move] = Q[pick[move]], P[pick[move]]
            v[move] = 0
            keep = (v[E[:, 0]] * v[E[:, 1]] < 0)
            E = E[keep]
            if len(E):
                t, Q, P = self._roots(f, level, E, v)
                base = len(self.Q)
                self.Q, self.P = np.vstack([self.Q, Q]), np.vstack([self.P, P])
                self.fixed = np.r_[self.fixed, np.zeros(len(E), bool)]
                v = np.r_[v, np.zeros(len(E))]
                n = base + len(E)
                key = E[:, 0] * n + E[:, 1]
                order = np.argsort(key)
                key = key[order]
                F = self.F
                S = np.sign(v)
                S[np.abs(v) < 1e-9] = 0

                def new(i, j):
                    k = np.minimum(i, j) * n + np.maximum(i, j)
                    at = np.searchsorted(key, k)
                    at = np.minimum(at, len(key) - 1)
                    return np.where(key[at] == k, base + order[at], -1)
                m = [new(F[:, k], F[:, (k + 1) % 3]) for k in range(3)]
                cuts = sum((x >= 0).astype(int) for x in m)
                out = [F[cuts == 0]]
                for k in range(3):
                    a, b, c = F[:, k], F[:, (k + 1) % 3], F[:, (k + 2) % 3]
                    ab, bc, ca = m[k], m[(k + 1) % 3], m[(k + 2) % 3]
                    one = (cuts == 1) & (bc >= 0)          # the curve leaves through a corner
                    out += [np.stack([a, b, bc], 1)[one], np.stack([a, bc, c], 1)[one]]
                    two = (cuts == 2) & (bc < 0)           # it separates corner a
                    out += [np.stack([a, ab, ca], 1)[two], np.stack([ab, b, c], 1)[two], np.stack([ab, c, ca], 1)[two]]
                self.F = np.vstack(out)
        self.v = v
        self.fixed |= v == 0
        return self

    def _roots(self, f, level, E, v):
        a, b = self.Q[E[:, 0]], self.Q[E[:, 1]]
        fa, fb = v[E[:, 0]], v[E[:, 1]]
        lo, hi = np.zeros(len(E)), np.ones(len(E))
        fl, fh = fa.copy(), fb.copy()
        for i in range(5):
            t = lo + (hi - lo) * np.clip(fl / (fl - fh), .02, .98)
            Q = a + (b - a) * t[:, None]
            P = self.patch.at(Q)[0]
            w = f(P, Q) - level
            same = np.sign(w) == np.sign(fl)
            lo, fl = np.where(same, t, lo), np.where(same, w, fl)
            hi, fh = np.where(same, hi, t), np.where(same, fh, w)
        return t, Q, P

    def keep(self, f, level=0.):
        """Cut along f = level and drop the outside, f > level."""
        self.split(f, level)
        c = self.v[self.F]
        ok = (c <= 1e-7).all(1) & ~((np.abs(c) <= 1e-7).all(1) & (self.value(f, P=self.P[self.F].mean(1),
                                                                 Q=self.Q[self.F].mean(1)) > level))
        self.F = self.F[ok]
        return self

    def near(self, f, lo, hi):
        """Only the faces about the contours between lo and hi: a fine net along a seam."""
        v = self.value(f, P=self.P)
        self.F = self.F[(v[self.F].max(1) > lo) & (v[self.F].min(1) < hi)]
        return self

    def refine(self, f=None, seam=.00015, err=.011, least=.0045, rounds=6):
        """Halve the edges along which light would break on the net, and those a seam of f
        would cut a corner from by more than seam. Longest edges go first, so no face turns
        into a needle."""
        d = self.patch.d
        N = normals(d, self.P)
        lines = [] if f is None else leaves(f)
        V = [self.value(p, P=self.P) for p in lines]
        for _ in range(rounds):
            F = self.F
            e = np.stack([F, np.roll(F, -1, 1)], 2).reshape(-1, 2)          # edge k of a face: corners k, k + 1
            e.sort(1)
            E, back = np.unique(e, axis=0, return_inverse=True)
            back = back.reshape(-1, 3)
            a, b = E.T
            L = np.linalg.norm(self.P[a] - self.P[b], axis=1)
            Q = (self.Q[a] + self.Q[b]) / 2
            P, bad = self.patch.at(Q)
            M = normals(d, P)
            flat = N[a] + N[b]
            flat /= np.maximum(np.linalg.norm(flat, axis=1, keepdims=True), 1e-9)
            want = (np.linalg.norm(M - flat, axis=1) > err) & (L > least * 2)
            here = np.ones(len(E), bool) if f is None else self.value(f, Q, P) < L          # what lies outside is cut away
            want &= here
            W = [self.value(p, Q, P) for p in lines]
            for v, w in zip(V, W):
                # f is a distance: how far it bends between the ends is how far the seam does.
                want |= (np.abs(w) < L) & (np.abs(w - (v[a] + v[b]) / 2) > seam) & (L > least) & here
            want &= ~bad
            if not want.any():
                break
            long = np.argmax(L[back], 1)
            rows = np.arange(len(F))
            while True:
                more = want.copy()
                more[back[rows, long][want[back].any(1)]] = True
                if (more == want).all():
                    break
                want = more
            at = np.full(len(E), -1)
            at[want] = len(self.Q) + np.arange(int(want.sum()))
            self.Q, self.P = np.vstack([self.Q, Q[want]]), np.vstack([self.P, P[want]])
            self.bad, self.fixed = np.r_[self.bad, bad[want]], np.r_[self.fixed, np.zeros(int(want.sum()), bool)]
            N = np.vstack([N, M[want]])
            V = [np.r_[v, w[want]] for v, w in zip(V, W)]
            turn = (long[:, None] + np.arange(3)) % 3
            A, B, C = F[rows[:, None], turn].T
            ab, bc, ca = at[back][rows[:, None], turn].T
            out = [F[ab < 0]]
            cut = ab >= 0
            plain = cut & (ca < 0)
            out.append(np.stack([A, ab, C], 1)[plain])
            plain = cut & (ca >= 0)
            out += [np.stack([A, ab, ca], 1)[plain], np.stack([ab, C, ca], 1)[plain]]
            plain = cut & (bc < 0)
            out.append(np.stack([ab, B, C], 1)[plain])
            plain = cut & (bc >= 0)
            out += [np.stack([ab, B, bc], 1)[plain], np.stack([ab, bc, C], 1)[plain]]
            self.F = np.vstack(out)
        return self

    def used(self):
        u = np.zeros(len(self.P), bool)
        u[self.F.ravel()] = True
        to = np.cumsum(u) - 1
        self.F = to[self.F]
        self.Q, self.P, self.bad, self.fixed = self.Q[u], self.P[u], np.zeros(int(u.sum()), bool), self.fixed[u]
        if hasattr(self, 'v') and len(self.v) == len(u):
            self.v = self.v[u]
        return self

    def surface(self, offset=0.):
        self.used()
        N = normals(self.patch.d, self.P)
        return Mesh(self.P + N * offset, N, self.F)


def boundary(F):
    """Directed boundary edges."""
    E = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    n = E.max() + 1
    k, r = E[:, 0] * n + E[:, 1], E[:, 1] * n + E[:, 0]
    return E[~np.isin(k, r)]


def slide(d, P, N, f, Q, h=5e-4):
    """Gradient of f along the surface: outward direction and slope."""
    t = np.cross(N, np.where(np.abs(N[:, [1]]) < .8, [[0, 1., 0]], [[1., 0, 0]]))
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    b = np.cross(N, t)
    ga = (f(P + t * h, Q) - f(P - t * h, Q)) / (2 * h)
    gb = (f(P + b * h, Q) - f(P - b * h, Q)) / (2 * h)
    g = t * ga[:, None] + b * gb[:, None]
    L = np.linalg.norm(g, axis=1, keepdims=True)
    return g / np.maximum(L, 1e-9), L[:, 0]


def evenly(d):
    """Measure a seam along the surface instead of in its projection."""
    def wrap(f):
        def g(P, Q):
            v = f(P, Q)
            near = np.abs(v) < .12
            if near.any():
                _, L = slide(d, P[near], normals(d, P[near]), f, Q[near])
                v = v.copy()
                v[near] = v[near] / np.clip(L, .25, 1.2)
            return v
        return g
    return wrap


def leaves(f):
    """The single seams a composite field is made of."""
    return [x for p in f.parts for x in leaves(p)] if hasattr(f, 'parts') else [f]


def each(f, fn):
    """The same composite with fn applied to every seam."""
    if not hasattr(f, 'parts'):
        return fn(f)
    parts = [each(p, fn) for p in f.parts]
    return lambda P, Q: (np.max if f.most else np.min)([p(P, Q) for p in parts], 0)


def trim(cut, f, level, wrap=lambda f: f):
    """Keep f < level, one seam after the other, so corners stay sharp."""
    if not hasattr(f, 'parts'):
        cut.keep(wrap(f), level)
        cut.used()
    elif f.most:
        for p in f.parts:
            trim(cut, p, level, wrap)
    else:
        for p in leaves(f):
            cut.split(wrap(p), level)
        mid = cut.P[cut.F].mean(1), cut.Q[cut.F].mean(1)
        # Measured the way the seams were cut, or slivers beside a flat seam would go missing.
        cut.F = cut.F[each(f, wrap)(*mid) <= level + 1e-6]
        cut.used()


FINE = ((.00016, .011, .0040), (.0009, .035, .014), (.004, .110, .045))      # seam, light, shortest: for each level


def panel(cut, f, gap=.0017, radius=.0024, depth=.013, offset=0., wall=True, rings=(0, 1.), dark=.12, fine=1.3):
    """A pressed panel inside f < 0: rolled edge and a return flange.

    f is a signed distance in some projection. It is measured again along the
    surface, so a shut line keeps its width where the body turns away."""
    d = cut.patch.d
    if LITE:
        wall, rings = wall and LITE < 2, (0,)
    if LITE == 2:
        gap, radius = min(gap, .0004), 1e-5

    def along(P, Q):
        N = np.full_like(P, np.nan)

        def even(f):
            if hasattr(f, 'parts'):
                return (np.max if f.most else np.min)([even(p) for p in f.parts], 0)
            v = f(P, Q)
            near = np.abs(v) < .12
            if near.any():
                new = near & np.isnan(N[:, 0])
                if new.any():
                    N[new] = normals(d, P[new])
                _, L = slide(d, P[near], N[near], f, Q[near])
                v = v.copy()
                v[near] = v[near] / np.clip(L, .25, 1.2)
            return v
        return even(f)
    if fine:
        cut.refine(f, *(fine * k for k in FINE[LITE]))
    trim(cut, f, -gap, evenly(d))
    # Each seam has its own ring: a strip can be narrower than a cell of the net.
    for k in rings[1:] if radius > 1e-4 else ():
        for p in leaves(f):
            cut.split(evenly(d)(p), -gap - radius * k, snap=.22)
    cut.used()
    N = normals(d, cut.P)
    v = along(cut.P, cut.Q)
    G, _ = slide(d, cut.P, N, f, cut.Q)
    inset = np.clip((-gap - v) / radius, 0, 1)
    sin = 1 - inset if radius > 1e-4 else np.zeros(len(v))      # towards the edge the normal turns outwards
    cos = np.sqrt(np.maximum(1 - sin * sin, 0))
    drop = radius * (1 - cos)
    P = cut.P + N * (offset - drop[:, None])
    turn = np.clip(sin, 0, .92)[:, None]
    M = N * np.sqrt(1 - turn ** 2) + G * turn
    skin = Mesh(P, M / np.linalg.norm(M, axis=1, keepdims=True), cut.F, 1 - .35 * sin ** 2)
    if not wall:
        return skin
    E = boundary(cut.F)
    on = np.abs(v[E] + gap).max(1) < 3e-4
    E = E[on]
    if not len(E):
        return skin
    ids, inv = np.unique(E.ravel(), return_inverse=True)
    inv = inv.reshape(-1, 2)
    m = len(ids)
    top = skin.P[ids]
    low = cut.P[ids] + N[ids] * (offset - depth)
    W = np.vstack([top, low])
    WN = np.vstack([G[ids], G[ids]])
    a, b = inv[:, 0], inv[:, 1]
    WF = np.vstack([np.stack([a, a + m, b], 1), np.stack([b, a + m, b + m], 1)])
    return join([skin, Mesh(W, WN, WF, np.r_[np.full(m, .62), np.full(m, dark)])])


def turned(m, d, gain=4e-4, rounds=10):
    """The same panel with the inner edge of every pair of faces laid the way the light
    runs over the true surface: no face more, and no saw teeth along a bright reflection."""
    P, N, F = m.P, unit(m.N), m.F.copy()
    own = np.linalg.norm(normals(d, P) - N, axis=1) < .003          # rolled edges and flanges stay as they are
    n = len(P)
    known, worth = np.zeros(0, np.int64), np.zeros(0)

    def stray(i, j):
        """How far the light half way along an edge is from the light of the surface there."""
        nonlocal known, worth
        k = np.minimum(i, j) * n + np.maximum(i, j)
        new = np.setdiff1d(k, known)
        if len(new):
            a, b = new // n, new % n
            v = np.linalg.norm(normals(d, (P[a] + P[b]) / 2) - unit(N[a] + N[b]), axis=1)
            known, worth = np.r_[known, new], np.r_[worth, v]
            o = np.argsort(known)
            known, worth = known[o], worth[o]
        return worth[np.searchsorted(known, k)]

    for _ in range(rounds):
        rows = np.repeat(np.arange(len(F)), 3)
        a, b, c = F.ravel(), np.roll(F, -1, 1).ravel(), np.roll(F, -2, 1).ravel()
        k, back = a * n + b, b * n + a
        o = np.argsort(k)
        at = np.minimum(np.searchsorted(k[o], back), len(k) - 1)
        mate = np.where(k[o][at] == back, o[at], -1)
        i = np.where((mate >= 0) & (a < b))[0]
        j = mate[i]
        A, B, C, E = a[i], b[i], c[i], c[j]
        ok = own[A] & own[B] & own[C] & own[E] & (C != E)
        i, j, A, B, C, E = (x[ok] for x in (i, j, A, B, C, E))
        # The new faces A E C and E B C must lie as flat and be no needles.
        up = N[A] + N[B]
        area = lambda x, y, z: (np.cross(P[y] - P[x], P[z] - P[x]) * up).sum(1)
        one, two = area(A, E, C), area(E, B, C)
        ok = np.minimum(one, two) > .22 * (one + two)
        i, j, A, B, C, E = (x[ok] for x in (i, j, A, B, C, E))
        if not len(i):
            break
        won = stray(A, B) - stray(C, E)
        ok = won > gain
        i, j, A, B, C, E, won = (x[ok] for x in (i, j, A, B, C, E, won))
        if not len(i):
            break
        # Every face turns with one neighbour at a time, the one that gains most.
        best = np.zeros(len(F))
        f, g = rows[i], rows[j]
        won = won + np.arange(len(won)) * 1e-12
        np.maximum.at(best, f, won)
        np.maximum.at(best, g, won)
        go = (best[f] == won) & (best[g] == won)
        F[f[go]] = np.stack([A, E, C], 1)[go]
        F[g[go]] = np.stack([E, B, C], 1)[go]
    return Mesh(m.P, m.N, F, m.ao, m.uv)


def well(cut, f, gap=.003, depth=.05, top=-.002, floor=True):
    """A recess: its floor and the walls that look into it."""
    trim(cut, f, -gap)
    d = cut.patch.d
    N = normals(d, cut.P)
    out = [Mesh(cut.P - N * depth, N, cut.F, np.full(len(cut.P), .5))] if floor else []
    E = boundary(cut.F)
    v = cut.value(f, P=cut.P)
    E = E[np.abs(v[E] + gap).max(1) < 3e-4]
    if len(E):
        ids, inv = np.unique(E.ravel(), return_inverse=True)
        inv = inv.reshape(-1, 2)
        m = len(ids)
        G, _ = slide(d, cut.P[ids], N[ids], f, cut.Q[ids])
        W = np.vstack([cut.P[ids] + N[ids] * top, cut.P[ids] - N[ids] * depth])
        a, b = inv[:, 0], inv[:, 1]
        out.append(Mesh(W, np.vstack([-G, -G]), np.vstack([np.stack([a, b, a + m], 1), np.stack([b, b + m, a + m], 1)]), np.r_[np.full(m, .9), np.full(m, .35)]))
    return join(out)


# ---- built parts --------------------------------------------------------

def smooth(P, F, crease=None):
    """Area-weighted vertex normals, split where faces meet at more than crease degrees."""
    P, F = np.asarray(P, float), np.asarray(F, int)
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    L = np.linalg.norm(n, axis=1)
    F, n, L = F[L > 1e-14], n[L > 1e-14], L[L > 1e-14]
    if crease is None:
        N = np.zeros_like(P)
        for k in range(3):
            np.add.at(N, F[:, k], n)
        return Mesh(P, N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12), F)
    unit = n / L[:, None]
    # Weld by position, then average only the faces on the same side of a crease.
    key = np.unique(np.round(P * 2e5).astype(np.int64), axis=0, return_inverse=True)[1].ravel()
    corner = key[F].ravel()
    face = np.repeat(np.arange(len(F)), 3)
    order = np.argsort(corner, kind='stable')
    corner, face = corner[order], face[order]
    starts = np.r_[0, np.where(np.diff(corner))[0] + 1, len(corner)]
    CN = np.empty((len(F) * 3, 3))
    c = np.cos(np.radians(crease))
    for s, e in zip(starts[:-1], starts[1:]):
        fs = face[s:e]
        near = unit[fs] @ unit[fs].T > c
        CN[order[s:e]] = near @ n[fs]
    CN /= np.maximum(np.linalg.norm(CN, axis=1, keepdims=True), 1e-12)
    raw = np.hstack([np.round(P[F].reshape(-1, 3) * 2e5), np.round(CN * 200)]).astype(np.int64)
    _, first, inv = np.unique(raw, axis=0, return_index=True, return_inverse=True)
    return Mesh(P[F].reshape(-1, 3)[first], CN[first], inv.ravel().reshape(-1, 3))


def grid(fn, n, m, flip=False, crease=None):
    """A free surface fn(u, v) with u, v in 0..1."""
    if LITE:
        n, m = max(2, n // (2, 4)[LITE - 1]), max(2, m // (2, 3)[LITE - 1])
    u, v = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, 1, m + 1))
    P = np.asarray(fn(u.ravel(), v.ravel()), float)
    if P.shape[0] == 3 and P.shape[1] != 3:
        P = P.T
    g = smooth(P, quads(n, m, flip), crease)
    if crease is None:
        # Close the seam of a loop so its light runs through.
        N = g.N.reshape(m + 1, n + 1, 3)
        Q = P.reshape(m + 1, n + 1, 3)
        if np.abs(Q[:, 0] - Q[:, -1]).max() < 1e-7:
            s = N[:, 0] + N[:, -1]
            N[:, 0] = N[:, -1] = s / np.maximum(np.linalg.norm(s, axis=1, keepdims=True), 1e-12)
        if np.abs(Q[0] - Q[-1]).max() < 1e-7:
            s = N[0] + N[-1]
            N[0] = N[-1] = s / np.maximum(np.linalg.norm(s, axis=1, keepdims=True), 1e-12)
        g.N = N.reshape(-1, 3)
        g.uv = np.stack([u.ravel(), v.ravel()], 1)
    return g


def frames(C, up, closed=False):
    C = np.asarray(C, float)
    T = np.roll(C, -1, 0) - np.roll(C, 1, 0) if closed else np.gradient(C, axis=0)
    T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-12)
    U = np.broadcast_to(np.asarray(up, float), C.shape)
    S = np.cross(T, U)
    S /= np.maximum(np.linalg.norm(S, axis=1, keepdims=True), 1e-12)
    return T, S, np.cross(S, T)


def sweep(C, profile, up, closed=False, scale=None, cap=True, crease=38):
    """Drag a closed profile (side, up) along a path. scale: per point (s, u)."""
    C, profile = np.asarray(C, float), np.asarray(profile, float)
    n, k = len(C), len(profile)
    _, S, U = frames(C, up, closed)
    s = np.ones((n, 2)) if scale is None else np.asarray(scale, float).reshape(n, -1) * np.ones((n, 2))
    P = C[:, None] + S[:, None] * (profile[None, :, 0, None] * s[:, None, None, 0]) + \
        U[:, None] * (profile[None, :, 1, None] * s[:, None, None, 1])
    P = P.reshape(-1, 3)
    i, j = np.meshgrid(np.arange(k), np.arange(n if closed else n - 1))
    i, j = i.ravel(), j.ravel()
    a, b = j * k + i, j * k + (i + 1) % k
    c, e = ((j + 1) % n) * k + i, ((j + 1) % n) * k + (i + 1) % k
    F = [np.stack([a, b, c], 1), np.stack([b, e, c], 1)]
    if cap and not closed:
        q = np.arange(1, k - 1)
        F += [np.stack([np.zeros_like(q), q + 1, q], 1), (n - 1) * k + np.stack([np.zeros_like(q), q, q + 1], 1)]
    F = np.vstack(F)
    # Wind outwards whatever way round the profile was drawn.
    x, y = profile.T
    if (x * np.roll(y, -1) - np.roll(x, -1) * y).sum() < 0:
        F = F[:, ::-1]
    # side x up = -tangent for this frame, hence the last flip.
    return smooth(P, F[:, ::-1], crease)


def rail(C, A, B, profile, scale=None, cap=True, crease=38, closed=False):
    """Drag a convex profile along C with its axes given: P = C + A px + B py."""
    C, profile = np.asarray(C, float), np.asarray(profile, float)
    A, B = np.broadcast_to(np.asarray(A, float), C.shape), np.broadcast_to(np.asarray(B, float), C.shape)
    if LITE:
        # Fewer stations along the path, a plain bar for a section.
        keep = np.unique(np.round(np.linspace(0, len(C) - 1, min(len(C), (18, 7)[LITE - 1]))).astype(int))
        if closed:
            keep = np.arange(0, len(C), (2, 4)[LITE - 1])
        C, A, B = C[keep], A[keep], B[keep]
        if scale is not None:
            scale = np.asarray(scale, float).reshape(-1, 2)[keep]
        w, h = np.abs(profile).max(0)
        profile = np.array([[w, h], [-w, h], [-w, -h], [w, -h]])
    n, k = len(C), len(profile)
    A, B = np.broadcast_to(np.asarray(A, float), C.shape), np.broadcast_to(np.asarray(B, float), C.shape)
    s = np.ones((n, 2)) if scale is None else np.asarray(scale, float).reshape(n, -1) * np.ones((n, 2))
    P = (C[:, None] + A[:, None] * (profile[None, :, 0, None] * s[:, None, None, 0]) + B[:, None] * (profile[None, :, 1, None] * s[:, None, None, 1])).reshape(-1, 3)
    i, j = np.meshgrid(np.arange(k), np.arange(n if closed else n - 1))
    i, j = i.ravel(), j.ravel()
    a, b = j * k + i, j * k + (i + 1) % k
    c, e = ((j + 1) % n) * k + i, ((j + 1) % n) * k + (i + 1) % k
    F = np.vstack([np.stack([a, b, c], 1), np.stack([b, e, c], 1)])
    g = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    back = (g * (P[F].mean(1) - C[F // k].mean(1))).sum(1) < 0
    F[back] = F[back][:, ::-1]
    if cap and not closed:
        q = np.arange(1, k - 1)
        for at, way in ((0, C[0] - C[1]), (n - 1, C[-1] - C[-2])):
            T = at * k + np.stack([np.zeros_like(q), q, q + 1], 1)
            g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]).sum(0)
            F = np.vstack([F, T if g @ way > 0 else T[:, ::-1]])
    return smooth(P, F, crease)


def tangent(C):
    T = np.gradient(np.asarray(C, float), axis=0)
    return T / np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-12)


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def facing(m, way):
    """Flip a mesh whose normals look away from the given direction."""
    return m if (m.N @ np.asarray(way, float)).sum() > 0 else m.flipped()


def circle(r, n=10, ry=None, start=0.):
    a = start + np.arange(n) * 2 * np.pi / n
    return np.stack([r * np.cos(a), (ry or r) * np.sin(a)], 1)


def rounded_box(w, h, r, n=3):
    """Profile of a bar with rolled edges."""
    out = []
    for cx, cy, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
        a = (a0 + np.linspace(0, 1, n + 1)) * np.pi / 2
        out.append(np.stack([cx * (w / 2 - r) + r * np.cos(a), cy * (h / 2 - r) + r * np.sin(a)], 1))
    return np.vstack(out)


def ellipsoid(c, r, n=24, m=14, e=1., clip=None):
    """Superellipsoid: e < 1 is boxier."""
    def fn(u, v):
        a, b = u * 2 * np.pi, (v - .5) * np.pi
        p = lambda x: np.sign(x) * np.abs(x) ** e
        return np.stack([c[0] + r[0] * p(np.cos(b)) * p(np.sin(a)), c[1] + r[1] * p(np.sin(b)), c[2] + r[2] * p(np.cos(b)) * p(np.cos(a))], 1)
    return grid(fn, n, m)


def plate(outline, thick, frame, bevel=.0012, crease=30, back=False):
    """An extruded outline (a, b) with a chamfer, placed by frame(a, b, h)."""
    p = np.asarray(outline, float)
    x, y = p.T
    if (x * np.roll(y, -1) - np.roll(x, -1) * y).sum() < 0:
        p = p[::-1]
    k = len(p)
    e = np.roll(p, -1, 0) - p
    n = np.stack([e[:, 1], -e[:, 0]], 1)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    m = n + np.roll(n, 1, 0)
    m /= np.maximum((m * m).sum(1, keepdims=True), .25) / 2
    inner = p - m * bevel
    rows = [(p, 0.), (p, thick - bevel), (inner, thick)]
    P = np.vstack([frame(q[:, 0], q[:, 1], np.full(k, h)) for q, h in rows])
    F = []
    i = np.arange(k)
    j = (i + 1) % k
    for r in range(len(rows) - 1):
        a, b, c, d = r * k + i, r * k + j, (r + 1) * k + i, (r + 1) * k + j
        F += [np.stack([a, b, c], 1), np.stack([b, d, c], 1)]
    F.append((len(rows) - 1) * k + ears(inner))
    if back:
        F.append(ears(p)[:, ::-1])
    return smooth(P, np.vstack(F), crease)


def ears(p):
    """Triangles of a simple counter-clockwise polygon."""
    p = np.asarray(p, float)
    idx, out = list(range(len(p))), []
    guard = 0
    while len(idx) > 3 and guard < 4 * len(p):
        guard += 1
        best, at = -1, None
        for i in range(len(idx)):
            a, b, c = p[idx[i - 1]], p[idx[i]], p[idx[(i + 1) % len(idx)]]
            u, v = b - a, c - b
            z = u[0] * v[1] - u[1] * v[0]
            if z <= 0:
                continue
            others = p[[k for k in idx if k not in (idx[i - 1], idx[i], idx[(i + 1) % len(idx)])]]
            if len(others):
                def side(s, e):
                    return (e[0] - s[0]) * (others[:, 1] - s[1]) - (e[1] - s[1]) * (others[:, 0] - s[0])
                if ((side(a, b) > -1e-12) & (side(b, c) > -1e-12) & (side(c, a) > -1e-12)).any():
                    continue
            q = z / (np.linalg.norm(u) * np.linalg.norm(v) + np.linalg.norm(c - a) ** 2)
            if q > best:
                best, at = q, i
        if at is None:
            break
        out.append([idx[at - 1], idx[at], idx[(at + 1) % len(idx)]])
        idx.pop(at)
    for i in range(1, len(idx) - 1):
        out.append([idx[0], idx[i], idx[i + 1]])
    return np.array(out, int)


def lathe(profile, centre, axis=(1, 0, 0), n=40, crease=32, start=0., stop=2 * np.pi):
    """Turn (along, radius) pairs about an axis."""
    if LITE:
        n = max(8, n // (2, 4)[LITE - 1])
    axis = np.asarray(axis, float) / np.linalg.norm(axis)
    side = np.cross(axis, [0, 1., 0] if abs(axis[1]) < .9 else [0, 0, 1.])
    side /= np.linalg.norm(side)
    up = np.cross(side, axis)
    q = np.asarray(profile, float)
    a = np.linspace(start, stop, n + 1)
    C, S = np.cos(a), np.sin(a)
    P = np.asarray(centre)[None, None] + axis * q[:, None, 0, None] + \
        (side * C[None, :, None] + up * S[None, :, None]) * q[:, None, 1, None]
    return smooth(P.reshape(-1, 3), quads(n, len(q) - 1), crease)
