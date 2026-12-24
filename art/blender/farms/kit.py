"""Parts for the farm buildings and what stands in the yards.

Metres, y up, the front towards +z, as in src/farm-kit.ts. A Model collects
triangles with a surface (what it is made of), a tint, a texture place in
metres and how much rain has run down it. Level 0 is the close copy, 1 a plain
one, 2 the shape for a distance.
"""
from contextlib import contextmanager
import numpy as np

SURFACES = ['render', 'smooth', 'iron', 'paint', 'wood', 'metal', 'rubber', 'turf', 'stone', 'cloth', 'glass', 'lamp', 'snow', 'ice', 'earth', 'leaf']
SURF = {k: i for i, k in enumerate(SURFACES)}
WAVE = .076          # one wave of Icelandic corrugated iron


def tint(c):
    if isinstance(c, int):
        return np.array([c >> 16 & 255, c >> 8 & 255, c & 255]) / 255
    return np.asarray(c, float)


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def turn(yaw=0., pitch=0., roll=0.):
    """Degrees: roll about z, then pitch about x, then yaw about y (Three's YXZ)."""
    a, b, c = np.radians([yaw, pitch, roll])
    Y = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
    X = np.array([[1, 0, 0], [0, np.cos(b), -np.sin(b)], [0, np.sin(b), np.cos(b)]])
    Z = np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]])
    return Y @ X @ Z


def ears(p):
    """Triangles of a simple polygon given anticlockwise."""
    ids, out = list(range(len(p))), []
    area = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    guard = 0
    while len(ids) > 3 and guard < 9999:
        guard += 1
        for k in range(len(ids)):
            i, j, l = ids[k - 1], ids[k], ids[(k + 1) % len(ids)]
            if area(p[i], p[j], p[l]) <= 1e-12:
                continue
            if any(area(p[i], p[j], p[q]) >= 0 and area(p[j], p[l], p[q]) >= 0 and area(p[l], p[i], p[q]) >= 0 for q in ids if q not in (i, j, l)):
                continue
            out.append((i, j, l))
            ids.pop(k)
            break
    return np.array(out + [tuple(ids)])


def lines(lo, hi, marks=(), step=.5, near=()):
    """Places from lo to hi with every mark on one of them, closer together beside the marks."""
    at = {round(lo, 5), round(hi, 5)}
    for m in marks:
        for d in (0, *near):
            for s in (-1, 1):
                if lo - 1e-6 <= m + s * d <= hi + 1e-6:
                    at.add(round(m + s * d, 5))
    at = sorted(at)
    keep = [at[0]]
    must = {round(m, 5) for m in marks} | {round(lo, 5), round(hi, 5)}
    for a in at[1:]:
        if a - keep[-1] < .012:
            if a in must and keep[-1] not in must:
                keep[-1] = a
            elif a in must:
                keep.append(a)
            continue
        keep.append(a)
    out = [keep[0]]
    for a in keep[1:]:
        n = max(1, int(np.ceil((a - out[-1]) / step - 1e-6)))
        b = out[-1]
        out += [b + (a - b) * k / n for k in range(1, n + 1)]
    return np.array(out)


class Model:
    def __init__(self, level=0, seed=1):
        self.level, self.parts, self.lamps = level, [], []
        self.R, self.O = np.eye(3), np.zeros(3)
        self.random = np.random.default_rng(seed)
        self.group = ''

    @contextmanager
    def at(self, x=0., y=0., z=0., yaw=0., pitch=0., roll=0., scale=1.):
        R, O = self.R, self.O
        self.O = O + R @ np.array([x, y, z], float)
        self.R = R @ turn(yaw, pitch, roll) * scale
        try:
            yield self
        finally:
            self.R, self.O = R, O

    @contextmanager
    def named(self, group):
        """Parts the game may leave out or move: 'snow', 'door'."""
        was, self.group = self.group, group
        try:
            yield self
        finally:
            self.group = was

    def emit(self, P, N, UV, F, surf, color, stain=0., wear=0., ao=None):
        P, N, F = np.asarray(P, float), np.asarray(N, float), np.asarray(F, int).reshape(-1, 3)
        n = len(P)
        if not n or not len(F):
            return
        T = np.broadcast_to(tint(color), (n, 3)).copy()
        full = lambda v: np.clip(np.broadcast_to(np.asarray(v, float), n), 0, 1).copy()
        self.parts.append(dict(P=self.O + P @ self.R.T, N=unit(N @ self.R.T), UV=np.asarray(UV, float), F=F, T=T,
                               S=np.full(n, SURF[surf]), K=full(stain), W=full(wear), A=None if ao is None else full(ao), group=self.group))

    def lamp(self, x, y, z, power=1., aim=None):
        """Light for the bake of what a lamp reaches at night."""
        self.lamps.append((*(self.O + self.R @ np.array([x, y, z], float)), power))

    # ---- flat things
    def grid(self, O, U, V, us, vs, surf, color, hole=None, top=None, uv=(0, 0), stain=0., wear=0., ao=None):
        """A flat lattice: us along U, vs along V, facing U x V. hole(u, v) leaves a cell out, top(u) caps the v of a gable."""
        O, U, V = (np.asarray(a, float) for a in (O, U, V))
        us, vs = np.asarray(us, float), np.asarray(vs, float)
        a, b = np.meshgrid(us, vs)
        if top is not None:
            b = np.minimum(b, top(a))
        P = O + a[..., None] * U + b[..., None] * V
        n, m = len(us) - 1, len(vs) - 1
        i, j = np.meshgrid(np.arange(n), np.arange(m))
        ca, cb = (us[:-1] + us[1:]) / 2, (vs[:-1] + vs[1:]) / 2
        keep = np.ones((m, n), bool)
        if hole is not None:
            A, B = np.meshgrid(ca, cb)
            keep &= ~hole(A, B)
        k = (j * (n + 1) + i)[keep]
        F = np.concatenate([np.stack([k, k + 1, k + n + 2], 1), np.stack([k, k + n + 2, k + n + 1], 1)])
        a, b = a.ravel(), b.ravel()
        P = P.reshape(-1, 3)
        # A gable leaves flat cells above its slope.
        area = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1)
        F = F[area > 1e-9]
        call = lambda f: f(a, b) if callable(f) else f
        used = np.unique(F)
        to = np.full(len(P), -1)
        to[used] = np.arange(len(used))
        pick = lambda v: v[used] if isinstance(v, np.ndarray) and v.ndim else v
        self.emit(P[used], np.tile(np.cross(U, V), (len(used), 1)), np.stack([a + uv[0], b + uv[1]], 1)[used], to[F], surf, color,
                  pick(call(stain)), pick(call(wear)), None if ao is None else pick(call(ao)))

    def quad(self, a, b, c, d, surf, color, div=0, uv=(0, 0), plumb=False, **kw):
        """Four corners anticlockwise from the front; u runs from a to b, or level when the piece is plumb."""
        a, b, c, d = (np.asarray(p, float) for p in (a, b, c, d))
        n = 1 if not div or self.level == 2 else max(1, int(np.ceil(max(np.linalg.norm(b - a), np.linalg.norm(c - d)) / div)))
        m = 1 if not div or self.level == 2 else max(1, int(np.ceil(max(np.linalg.norm(d - a), np.linalg.norm(c - b)) / div)))
        s, t = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, 1, m + 1))
        s, t = s.ravel()[:, None], t.ravel()[:, None]
        P = (a * (1 - s) + b * s) * (1 - t) + (d * (1 - s) + c * s) * t
        N = unit(np.cross(b - a + c - d, d - a + c - b))
        U = unit(np.cross([0, 1, 0], N)) if plumb else unit(b - a + c - d)
        V = np.cross(N, U)
        o = np.zeros(3) if plumb else (a + b) / 2
        i, j = np.meshgrid(np.arange(n), np.arange(m))
        k = (j * (n + 1) + i).ravel()
        F = np.concatenate([np.stack([k, k + 1, k + n + 2], 1), np.stack([k, k + n + 2, k + n + 1], 1)])
        self.emit(P, np.tile(N, (len(P), 1)), np.stack([(P - o) @ U + uv[0], (P - o) @ V + uv[1]], 1), F, surf, color, **kw)

    def poly(self, pts, surf, color, uv=(0, 0), split=0, **kw):
        """A flat polygon, anticlockwise from the front."""
        P = np.asarray(pts, float)
        N = np.zeros(3)
        for i in range(len(P)):
            N += np.cross(P[i - 1], P[i])
        N = unit(N)
        U = unit(np.cross([0, 1, 0], N)) if abs(N[1]) < .95 else np.array([1., 0, 0])
        V = np.cross(N, U)
        F = ears(np.stack([P @ U, P @ V], 1))
        for _ in range(split if self.level < 2 else 0):
            P, F = midpoints(P, F)
        self.emit(P, np.tile(N, (len(P), 1)), np.stack([P @ U + uv[0], P @ V + uv[1]], 1), F, surf, color, **kw)

    def prism(self, pts, z0, z1, surf, color, split=0, ends=True, **kw):
        """A polygon of the x-y plane (anticlockwise from +z) with thickness from z0 to z1."""
        p = [tuple(q) for q in pts]
        if ends:
            self.poly([(x, y, z1) for x, y in p], surf, color, split=split, **kw)
            self.poly([(x, y, z0) for x, y in reversed(p)], surf, color, split=split, **kw)
        for (x, y), (u, v) in zip(p, p[1:] + p[:1]):
            self.quad((x, y, z1), (x, y, z0), (u, v, z0), (u, v, z1), surf, color, div=.6 if split else 0, **kw)

    def box(self, x, y, z, w, h, d, surf, color, bevel=.006, skip='', div=0, **kw):
        """Centre and size. The rounded edge is two rows of normals, so it costs 24 corners. skip: any of -x +x -y +y -z +z as xXyYzZ."""
        s = np.array([w, h, d], float) / 2
        b = 0 if self.level else min(bevel, .45 * s.min())
        c = np.array([x, y, z], float)
        if div and self.level < 2:
            for ax, sg, name in ((0, -1, 'x'), (0, 1, 'X'), (1, -1, 'y'), (1, 1, 'Y'), (2, -1, 'z'), (2, 1, 'Z')):
                if name in skip:
                    continue
                n = np.zeros(3); n[ax] = sg
                U = np.array([[0, 0, -sg], [sg, 0, 0], [sg, 0, 0]][ax], float)
                V = np.cross(n, U)
                hu, hv = np.abs(U) @ s, np.abs(V) @ s
                o = c + n * s[ax]
                self.quad(o - U * hu - V * hv, o + U * hu - V * hv, o + U * hu + V * hv, o - U * hu + V * hv, surf, color, div=div, **kw)
            return
        P, N, UV, ids = [], [], [], {}
        long = int(np.argmax(s))
        for ax in range(3):
            for sg in (-1, 1):
                p, q = (ax + 1) % 3, (ax + 2) % 3
                along, over = (p, q) if p == long else (q, p)
                if long == ax:
                    along, over = (1, p if q == 1 else q) if ax != 1 else (2, 0)
                for i in (-1, 1):
                    for j in (-1, 1):
                        v = np.zeros(3)
                        v[ax], v[p], v[q] = sg * s[ax], i * (s[p] - b), j * (s[q] - b)
                        n = np.zeros(3); n[ax] = sg
                        ids[ax, sg, i, j] = len(P)
                        P.append(c + v); N.append(n); UV.append((v[over] + .37 * ax * sg, v[along]))
        F = []
        name = lambda ax, sg: 'xyz'[ax] if sg < 0 else 'XYZ'[ax]
        for ax in range(3):
            for sg in (-1, 1):
                if name(ax, sg) in skip:
                    continue
                a, e, f, g = (ids[ax, sg, i, j] for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)))
                F += [(a, e, f), (a, f, g)]
        if b:
            for ax in range(3):
                p, q = (ax + 1) % 3, (ax + 2) % 3
                for i in (-1, 1):
                    for j in (-1, 1):       # the edge along ax between the faces p=i and q=j
                        if name(p, i) in skip and name(q, j) in skip:
                            continue
                        # face p has axes (q, ax), face q has axes (ax, p)
                        a0, a1 = ids[p, i, j, -1], ids[p, i, j, 1]
                        b0, b1 = ids[q, j, -1, i], ids[q, j, 1, i]
                        F += [(a0, a1, b1), (a0, b1, b0)]
            for i in (-1, 1):
                for j in (-1, 1):
                    for k in (-1, 1):
                        F.append((ids[0, i, j, k], ids[1, j, k, i], ids[2, k, i, j]))
        P, N, F = np.array(P), np.array(N), np.array(F)
        g = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
        back = (g * N[F].sum(1)).sum(1) < 0
        F[back] = F[back][:, ::-1]
        self.emit(P, N, UV, F, surf, color, **kw)

    def beam(self, a, b, w, d, surf, color, up=(0, 1, 0), **kw):
        """A box from a to b, w across and d along 'up'."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        y = b - a
        n = np.linalg.norm(y)
        y = y / n
        z = np.asarray(up, float)
        if abs(z @ y) > .98:
            z = np.array([0, 0, 1.]) if abs(y[2]) < .9 else np.array([1., 0, 0])
        z = unit(z - (z @ y) * y)
        x = np.cross(y, z)
        R, O = self.R, self.O
        self.O, self.R = O + R @ ((a + b) / 2), R @ np.stack([x, y, z], 1)
        self.box(0, 0, 0, w, n, d, surf, color, **kw)
        self.R, self.O = R, O

    # ---- round things
    def tube(self, pts, r, surf, color, n=8, closed=False, caps=True, **kw):
        P = np.asarray(pts, float)
        r = np.broadcast_to(np.asarray(r, float), len(P))
        n = {0: n, 1: max(3, n // 2), 2: 3}[self.level]
        d = np.gradient(P, axis=0) if len(P) > 2 else np.tile(P[1] - P[0], (2, 1))
        if closed:
            d = np.roll(P, -1, 0) - np.roll(P, 1, 0)
        d = unit(d)
        x = np.cross(d[0], [0, 1, 0] if abs(d[0][1]) < .9 else [1, 0, 0])
        ring, N, UV = [], [], []
        run = 0.
        t = np.arange(n + 1) / n * 2 * np.pi
        for i in range(len(P)):
            x = unit(x - (x @ d[i]) * d[i])
            y = np.cross(d[i], x)
            if i:
                run += np.linalg.norm(P[i] - P[i - 1])
            q = np.cos(t)[:, None] * x + np.sin(t)[:, None] * y
            ring.append(P[i] + r[i] * q); N.append(q); UV.append(np.stack([t * max(r.max(), .01), np.full(n + 1, run)], 1))
        m = len(P)
        if closed:
            ring.append(ring[0]); N.append(N[0]); UV.append(UV[0] + [0, run + np.linalg.norm(P[0] - P[-1])]); m += 1
        i, j = np.meshgrid(np.arange(n), np.arange(m - 1))
        k = (j * (n + 1) + i).ravel()
        F = np.concatenate([np.stack([k, k + 1, k + n + 2], 1), np.stack([k, k + n + 2, k + n + 1], 1)])
        self.emit(np.vstack(ring), np.vstack(N), np.vstack(UV), F, surf, color, **kw)
        if caps and not closed:
            for e, s in ((0, -1), (len(P) - 1, 1)):
                c = ring[e][:-1]
                f = np.array([(0, a, a + 1) if s > 0 else (0, a + 1, a) for a in range(1, n - 1)])
                self.emit(c, np.tile(s * d[e], (n, 1)), (c - P[e])[:, :2], f, surf, color, **kw)

    def lathe(self, profile, surf, color, n=16, sharp=35, arc=(0, 360), **kw):
        """A profile of (radius, y) from the bottom up, turned round the y axis. Corners sharper than 'sharp' degrees stay edges."""
        p = np.asarray(profile, float)
        n = {0: n, 1: max(5, n // 2), 2: max(4, n // 3)}[self.level]
        e = np.diff(p, axis=0)
        nrm = unit(np.stack([e[:, 1], -e[:, 0]], 1))
        rows = []
        for i in range(len(p)):
            a = nrm[i - 1] if i else None
            b = nrm[i] if i < len(e) else None
            if a is None or b is None:
                rows.append((p[i], a if b is None else b, i > 0, i < len(e)))
            elif a @ b > np.cos(np.radians(sharp)):
                rows.append((p[i], unit(a + b), True, True))
            else:
                rows.append((p[i], a, True, False)); rows.append((p[i], b, False, True))
        t = np.radians(np.linspace(*arc, n + 1))
        P, N, UV, v = [], [], [], 0.
        for i, (q, m, _, _) in enumerate(rows):
            if i:
                v += np.linalg.norm(q - rows[i - 1][0])
            P.append(np.stack([q[0] * np.sin(t), np.full(n + 1, q[1]), q[0] * np.cos(t)], 1))
            N.append(np.stack([m[0] * np.sin(t), np.full(n + 1, m[1]), m[0] * np.cos(t)], 1))
            UV.append(np.stack([t * max(p[:, 0].max(), .02), np.full(n + 1, v)], 1))
        F = []
        for j in range(len(rows) - 1):
            if not rows[j][3]:
                continue
            k = j * (n + 1) + np.arange(n)
            F += [np.stack([k, k + 1, k + n + 2], 1), np.stack([k, k + n + 2, k + n + 1], 1)]
        P, N, F = np.vstack(P), np.vstack(N), np.vstack(F)
        area = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1)
        self.emit(P, N, np.vstack(UV), F[area > 1e-10], surf, color, **kw)

    def disc(self, x, y, z, r, surf, color, n=12, **kw):
        n = {0: n, 1: max(6, n // 2), 2: 6}[self.level]
        t = np.arange(n) / n * 2 * np.pi
        self.poly([(x + r * np.cos(a), y + r * np.sin(a), z) for a in t], surf, color, **kw)

    def rail(self, profile, a, b, surf, color, up=(0, 1, 0), caps=True, div=0, **kw):
        """A flat-sided profile of (out, up) drawn from a to b. 'out' is to the right of someone who looks from a to b."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        d = unit(b - a)
        y = np.asarray(up, float)
        y = unit(y - (y @ d) * d)
        x = np.cross(d, y)
        q = [a + x * u + y * v for u, v in profile]
        L = b - a
        for i in range(len(q) - 1):
            self.quad(q[i], q[i] + L, q[i + 1] + L, q[i + 1], surf, color, div=div, **kw)

    def sag(self, a, b, drop, n=8):
        """Points of a hanging line."""
        t = np.linspace(0, 1, n + 1)[:, None]
        P = np.asarray(a, float) * (1 - t) + np.asarray(b, float) * t
        P[:, 1] -= 4 * drop * (t * (1 - t))[:, 0]
        return P

    # ---- the whole
    def joined(self, group=None):
        """One mesh of the parts that carry this name."""
        parts = [p for p in self.parts if group is None or p['group'] == group]
        if not parts:
            return None
        at, F = 0, []
        for p in parts:
            F.append(p['F'] + at)
            at += len(p['P'])
        m = {k: np.concatenate([p[k] for p in parts]) for k in ('P', 'N', 'UV', 'T', 'S', 'K', 'W')}
        m['A'] = np.concatenate([np.full(len(p['P']), np.nan) if p['A'] is None else p['A'] for p in parts])
        m['F'] = np.vstack(F)
        return m


def midpoints(P, F):
    """Every triangle in four."""
    E = np.sort(np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1)
    E, back = np.unique(E, axis=0, return_inverse=True)
    n, m = len(P), len(F)
    P = np.vstack([P, (P[E[:, 0]] + P[E[:, 1]]) / 2])
    a, b, c = n + back.ravel()[:m], n + back.ravel()[m:2 * m], n + back.ravel()[2 * m:]
    return P, np.vstack([np.stack([F[:, 0], a, c], 1), np.stack([a, F[:, 1], b], 1), np.stack([c, b, F[:, 2]], 1), np.stack([a, b, c], 1)])
