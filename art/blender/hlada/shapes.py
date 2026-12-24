"""Shapes for the workshop at Brekka, in plain numpy.

Everything is in metres in the frame of the room: x to the right, y up, z away
from the big door. A Mesh carries points, normals, a place on its material in
metres, the number of the material, a tint, a roughness and a metal share for
every point. Every edge of a box or plate is broken, so that it catches light.
"""
import math
import numpy as np

LAYERS = ['paint', 'steel', 'iron', 'timber', 'boards', 'concrete', 'rubber', 'canvas', 'card', 'cast', 'straw']
# How many metres one tile of each covers, along u and along v.
SIZES = dict(paint=(1., 1.), steel=(.7, .7), iron=(1.6, 1.6), timber=(2.4, .6), boards=(2.4, .6), concrete=(3., 3.),
             rubber=(.5, .5), canvas=(.8, .8), card=(1., 1.), cast=(.4, .4), straw=(.6, .6))
rng = np.random.default_rng(624)


class Mesh:
    def __init__(self, p, n, uv, tri):
        self.p = np.asarray(p, float).reshape(-1, 3)
        self.n = np.asarray(n, float).reshape(-1, 3)
        self.uv = np.asarray(uv, float).reshape(-1, 2)
        self.tri = np.asarray(tri, np.int64).reshape(-1, 3)
        k = len(self.p)
        self.layer = np.zeros(k, np.uint8)
        self.tint = np.ones((k, 3))
        self.rough = np.full(k, .5)
        self.metal = np.zeros(k)

    def copy(self):
        m = Mesh(self.p.copy(), self.n.copy(), self.uv.copy(), self.tri.copy())
        for a in ('layer', 'tint', 'rough', 'metal'):
            setattr(m, a, getattr(self, a).copy())
        return m

    def paint(self, layer, tint=(1, 1, 1), rough=.5, metal=0., shift=True):
        """Lays a material on. uv becomes tiles of it, each piece cut from another place."""
        self.layer[:] = LAYERS.index(layer)
        self.tint[:] = colour(tint)
        self.rough[:] = rough
        self.metal[:] = metal
        self.uv = self.uv / np.array(SIZES[layer])
        if shift:
            self.uv = self.uv + rng.random(2)
        return self

    def move(self, x=0., y=0., z=0.):
        self.p = self.p + np.array([x, y, z])
        return self

    def turn(self, rx=0., ry=0., rz=0.):
        """Degrees, about x, then z, then y."""
        r = rot(1, ry) @ rot(2, rz) @ rot(0, rx)
        self.p = self.p @ r.T
        self.n = self.n @ r.T
        return self

    def scale(self, x, y=None, z=None):
        s = np.array([x, x if y is None else y, x if z is None else z], float)
        self.p = self.p * s
        n = self.n / s
        self.n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        if np.prod(s) < 0:
            self.tri = self.tri[:, ::-1]
        return self

    def aim(self, a, b):
        """Takes its own y axis from a to b."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        f = b - a
        f /= np.linalg.norm(f)
        side = np.cross([0, 0, 1.] if abs(f[2]) < .9 else [1., 0, 0], f)
        side /= np.linalg.norm(side)
        r = np.stack([side, f, np.cross(side, f)], 1)
        self.p = self.p @ r.T + a
        self.n = self.n @ r.T
        return self


def colour(c):
    """'#rrggbb' as it looks on a screen, or linear numbers."""
    if isinstance(c, str):
        v = np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)]) / 255
        return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)
    return np.asarray(c, float)


def rot(axis, degrees):
    a = math.radians(degrees)
    c, s = math.cos(a), math.sin(a)
    r = np.eye(3)
    i, j = [(1, 2), (2, 0), (0, 1)][axis]
    r[i, i] = r[j, j] = c
    r[i, j], r[j, i] = -s, s
    return r


def join(*parts):
    flat = []
    for m in parts:
        flat.extend(m if isinstance(m, (list, tuple)) else [m])
    out = Mesh(np.concatenate([m.p for m in flat]), np.concatenate([m.n for m in flat]), np.concatenate([m.uv for m in flat]), np.zeros((0, 3)))
    first, tri = 0, []
    for m in flat:
        tri.append(m.tri + first)
        first += len(m.p)
    out.tri = np.concatenate(tri)
    for a in ('layer', 'tint', 'rough', 'metal'):
        setattr(out, a, np.concatenate([getattr(m, a) for m in flat]))
    return out


def box(w, h, d, r=.004, step=None, grain=None):
    """A box about its centre with broken edges. step is the longest quad, for the light. grain is the axis its wood runs along."""
    size = np.array([w, h, d], float)
    r = min(r, *(size * .45))
    count = [max(1, math.ceil(s / step)) if step else 1 for s in size]
    grain = int(np.argmax(size)) if grain is None else grain
    p, n, uv, tri, ids = [], [], [], [], {}
    total = 0
    for axis in range(3):
        a, b = [(1, 2), (2, 0), (0, 1)][axis]
        na, nb = count[a], count[b]
        ca = np.linspace(-size[a] / 2 + r, size[a] / 2 - r, na + 1)
        cb = np.linspace(-size[b] / 2 + r, size[b] / 2 - r, nb + 1)
        for s in (-1, 1):
            grid = np.zeros((na + 1, nb + 1, 3))
            grid[..., axis] = s * size[axis] / 2
            grid[..., a] = ca[:, None]
            grid[..., b] = cb[None, :]
            ids[axis, s] = np.arange(total, total + (na + 1) * (nb + 1)).reshape(na + 1, nb + 1)
            total += (na + 1) * (nb + 1)
            p.append(grid.reshape(-1, 3))
            nn = np.zeros(3)
            nn[axis] = s
            n.append(np.tile(nn, ((na + 1) * (nb + 1), 1)))
            # Along the grain first. End grain runs whichever way.
            u, v = (a, b) if a == grain else (b, a)
            uv.append(np.stack([grid[..., u].ravel(), grid[..., v].ravel() + axis * .137 + s * .071], 1))
            q = ids[axis, s]
            quads(tri, q[:-1, :-1], q[1:, :-1], q[1:, 1:], q[:-1, 1:], s < 0)
    # Edges join the borders of two faces, corners three.
    for axis in range(3):
        a, b = [(1, 2), (2, 0), (0, 1)][axis]
        for sa in (-1, 1):
            for sb in (-1, 1):
                fa, fb = ids[a, sa], ids[b, sb]
                # Face a runs over (b, axis), face b over (axis, a).
                la = fa[-1 if sb > 0 else 0, :]
                lb = fb[:, -1 if sa > 0 else 0]
                quads(tri, la[:-1], la[1:], lb[1:], lb[:-1], sa * sb > 0)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                i, j, k = [-1 if s > 0 else 0 for s in (sx, sy, sz)]
                t = [ids[0, sx][j, k], ids[1, sy][k, i], ids[2, sz][i, j]]
                tri.append([t if sx * sy * sz > 0 else t[::-1]])
    return Mesh(np.concatenate(p), np.concatenate(n), np.concatenate(uv), np.concatenate([np.reshape(t, (-1, 3)) for t in tri]))


def quads(tri, a, b, c, d, flip=False):
    a, b, c, d = (np.ravel(x) for x in (a, b, c, d))
    if flip:
        b, d = d, b
    tri.append(np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)]))


def sheet(w, h, nx=1, ny=1, f=None):
    """A patch in x and y that faces +z. f(x, y) lifts it."""
    x, y = np.meshgrid(np.linspace(-w / 2, w / 2, nx + 1), np.linspace(-h / 2, h / 2, ny + 1), indexing='ij')
    z = f(x, y) if f else np.zeros_like(x)
    p = np.stack([x, y, z], -1)
    n = np.zeros_like(p)
    if f:
        e = 1e-4
        n[..., 0] = -(f(x + e, y) - f(x - e, y)) / (2 * e)
        n[..., 1] = -(f(x, y + e) - f(x, y - e)) / (2 * e)
    n[..., 2] = 1
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    q, tri = np.arange(x.size).reshape(x.shape), []
    quads(tri, q[:-1, :-1], q[1:, :-1], q[1:, 1:], q[:-1, 1:])
    return Mesh(p, n, np.stack([x, y], -1), tri[0])


def soften(m):
    """New smooth normals after a shape was bent by hand. Points that share a place share one."""
    keys = np.round(m.p * 5000).astype(np.int64)
    _, same = np.unique(keys, axis=0, return_inverse=True)
    same = same.reshape(-1)
    a, b, c = (m.p[m.tri[:, i]] for i in range(3))
    g, sums = np.cross(b - a, c - a), np.zeros((same.max() + 1, 3))
    for i in range(3):
        np.add.at(sums, same[m.tri[:, i]], g)
    n = sums[same]
    m.n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    return m


def _split(profile, sharp):
    """The runs of a profile between its hard corners, with a smooth normal inside each."""
    p = np.asarray(profile, float)
    d = np.diff(p, axis=0)
    keep = np.linalg.norm(d, axis=1) > 1e-7
    p = np.concatenate([p[:1], p[1:][keep]])
    d = np.diff(p, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    runs, start = [], 0
    for i in range(1, len(p) - 1):
        if d[i - 1] @ d[i] < math.cos(math.radians(sharp)):
            runs.append((start, i))
            start = i
    runs.append((start, len(p) - 1))
    for a, b in runs:
        t = np.zeros((b - a + 1, 2))
        t[:-1] += d[a:b]
        t[1:] += d[a:b]
        t /= np.linalg.norm(t, axis=1, keepdims=True)
        yield p[a:b + 1], t


def lathe(profile, n=24, sharp=40, turn=360.):
    """Turns (radius, y) about y. The outside is on the right of the way the profile runs up."""
    p, nn, uv, tri, first, length = [], [], [], [], 0, 0.
    a = np.radians(np.linspace(0, turn, n + 1))
    c, s = np.cos(a), np.sin(a)
    wide = max(1e-3, max(abs(q[0]) for q in profile))
    for pts, t in _split(profile, sharp):
        k = len(pts)
        r, y = pts[:, 0][:, None], pts[:, 1][:, None]
        nr, ny = t[:, 1][:, None], -t[:, 0][:, None]
        p.append(np.stack([r * c, np.broadcast_to(y, (k, n + 1)), r * s], -1).reshape(-1, 3))
        nn.append(np.stack([nr * c, np.broadcast_to(ny, (k, n + 1)), nr * s], -1).reshape(-1, 3))
        long = length + np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
        length = long[-1]
        uv.append(np.stack([np.broadcast_to(a * wide, (k, n + 1)), np.broadcast_to(long[:, None], (k, n + 1))], -1).reshape(-1, 2))
        q = first + np.arange(k * (n + 1)).reshape(k, n + 1)
        quads(tri, q[:-1, :-1], q[1:, :-1], q[1:, 1:], q[:-1, 1:])
        first += k * (n + 1)
    return Mesh(np.concatenate(p), np.concatenate(nn), np.concatenate(uv), _solid(np.concatenate(p), np.concatenate(tri)))


def _solid(p, tri):
    a, b, c = p[tri[:, 0]], p[tri[:, 1]], p[tri[:, 2]]
    return tri[np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-12]


def rod(r, h, n=16, bevel=None, r2=None):
    """A cylinder about y that stands on y = 0, with its ends."""
    r2 = r if r2 is None else r2
    b = min(.12 * min(r, r2), .003) if bevel is None else bevel
    if b <= 0:
        return lathe([(0, 0), (r, 0), (r2, h), (0, h)], n)
    return lathe([(0, 0), (r - b, 0), (r, b), (r2, h - b), (r2 - b, h), (0, h)], n, 30)


def ball(r, n=16, k=10, flat=1.):
    a = np.linspace(-math.pi / 2, math.pi / 2, k + 1)
    return lathe(np.stack([np.maximum(0, r * np.cos(a)), r * flat * np.sin(a)], 1), n, 180)


def tube(path, r, n=8, closed=False, caps=True, twist=0.):
    """A hose, cable, bar or ring along a path of points. r may change along it."""
    c = np.asarray(path, float)
    k = len(c)
    if closed:
        t = np.roll(c, -1, 0) - np.roll(c, 1, 0)
    else:
        t = np.gradient(c, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    up = np.array([0, 1., 0]) if abs(t[0][1]) < .9 else np.array([1., 0, 0])
    s = np.cross(t[0], up)
    s /= np.linalg.norm(s)
    side = [s]
    for i in range(1, k):
        s = s - t[i] * (s @ t[i])
        s /= np.linalg.norm(s)
        side.append(s)
    side = np.array(side)
    other = np.cross(t, side)
    if closed:
        # Spread what is left of the turn over the whole ring.
        last = side[-1] - t[0] * (side[-1] @ t[0])
        off = math.atan2(last @ other[0], last @ side[0])
        w = -off * np.arange(k) / k
        side, other = side * np.cos(w)[:, None] + other * np.sin(w)[:, None], other * np.cos(w)[:, None] - side * np.sin(w)[:, None]
    a = np.linspace(0, 2 * math.pi, n + 1)
    nn = side[:, None] * np.cos(a)[None, :, None] + other[:, None] * np.sin(a)[None, :, None]
    rr = np.broadcast_to(np.asarray(r, float), (k,))
    p = c[:, None] + nn * rr[:, None, None]
    long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))])
    uv = np.stack([np.broadcast_to(long[:, None], (k, n + 1)), np.broadcast_to(a * rr.mean(), (k, n + 1))], -1)
    q, tri = np.arange(k * (n + 1)).reshape(k, n + 1), []
    if closed:
        q = np.concatenate([q, q[:1]])
    quads(tri, q[:-1, :-1], q[1:, :-1], q[1:, 1:], q[:-1, 1:], True)
    m = Mesh(p.reshape(-1, 3), nn.reshape(-1, 3), uv.reshape(-1, 2), tri[0])
    if closed or not caps:
        return m
    ends = [m]
    for i, s in ((0, -1), (-1, 1)):
        disc = Mesh(np.concatenate([c[i][None], p[i]]), np.tile(t[i] * s, (n + 2, 1)), np.zeros((n + 2, 2)),
                    [[0, j + 1, j + 2] if s < 0 else [0, j + 2, j + 1] for j in range(n)])
        ends.append(disc)
    return join(ends)


def bar(a, b, r, n=10):
    return tube(np.linspace(a, b, 2), r, n)


def curve(points, k=24, closed=False):
    """A smooth way through points (Catmull and Rom)."""
    c = np.asarray(points, float)
    if closed:
        c = np.concatenate([c[-1:], c, c[:2]])
    else:
        c = np.concatenate([2 * c[:1] - c[1:2], c, 2 * c[-1:] - c[-2:-1]])
    out = []
    for i in range(1, len(c) - 2):
        for f in np.linspace(0, 1, k, endpoint=False):
            out.append(.5 * ((2 * c[i]) + (c[i + 1] - c[i - 1]) * f + (2 * c[i - 1] - 5 * c[i] + 4 * c[i + 1] - c[i + 2]) * f * f
                             + (3 * c[i] - c[i - 1] - 3 * c[i + 1] + c[i + 2]) * f ** 3))
    if not closed:
        out.append(c[-2])
    return np.array(out)


def ring(R, r, n=32, k=8, axis=1):
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    c = np.zeros((n, 3))
    i, j = [(1, 2), (2, 0), (0, 1)][axis]
    c[:, i], c[:, j] = R * np.cos(a), R * np.sin(a)
    return tube(c, r, k, True)


def ears(poly):
    """Cuts a simple outline into triangles."""
    p = np.asarray(poly, float)
    left = list(range(len(p)))
    area = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    out, guard = [], 0
    while len(left) > 3 and guard < 20000:
        for i in range(len(left)):
            guard += 1
            a, b, c = left[i - 1], left[i], left[(i + 1) % len(left)]
            if area(p[a], p[b], p[c]) <= 1e-14:
                continue
            if any(j not in (a, b, c) and area(p[a], p[b], p[j]) >= 0 and area(p[b], p[c], p[j]) >= 0 and area(p[c], p[a], p[j]) >= 0 for j in left):
                continue
            out.append([a, b, c])
            left.pop(i)
            break
        else:
            break
    out.append(left[:3])
    return out


def plate(outline, d, r=.0015, sharp=35):
    """An outline in x and y as a plate from z = 0 to z = d, with broken edges."""
    p = np.asarray(outline, float)
    a = np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1])
    if a < 0:
        p = p[::-1]
    k = len(p)
    e = np.roll(p, -1, 0) - p
    e /= np.maximum(np.linalg.norm(e, axis=1, keepdims=True), 1e-9)
    out = np.stack([e[:, 1], -e[:, 0]], 1)            # the outward side of edge i, from point i to i + 1
    prev = np.roll(out, 1, 0)
    mid = out + prev
    mid /= np.maximum((mid * mid).sum(1, keepdims=True), 1e-9) / 2
    inner = p - np.clip(mid, -2.5, 2.5) * r
    face = ears(inner)
    parts = []
    for z, s in ((d, 1), (0, -1)):
        parts.append(Mesh(np.c_[inner, np.full(k, z)], np.tile([0, 0, s], (k, 1)), inner, [t if s > 0 else t[::-1] for t in face]))
    pts, nn, uv, tri = [], [], [], []
    long = 0.
    for i in range(k):
        j = (i + 1) % k
        first = len(pts)
        for q in (i, j):
            # Round outlines stay smooth, corners stay corners.
            there = prev[q] if q == i else out[q]
            own = out[i]
            m = own + there if own @ there > math.cos(math.radians(sharp)) else own
            m = m / np.linalg.norm(m)
            for z, base, w in ((0, inner[q], [0, 0, -1]), (min(r, d / 2), p[q], [*m, 0]), (d - min(r, d / 2), p[q], [*m, 0]), (d, inner[q], [0, 0, 1])):
                pts.append([*base, z])
                nn.append(w)
                uv.append([long + (0 if q == i else np.linalg.norm(p[j] - p[i])), z])
        long += np.linalg.norm(p[j] - p[i])
        for f in range(3):
            a0, a1, b0, b1 = first + f, first + f + 1, first + 4 + f, first + 5 + f
            tri += [[a0, b0, b1], [a0, b1, a1]]
    parts.append(Mesh(pts, nn, uv, tri))
    return join(parts)


def arc(x, y, r, a, b, n=8, ry=None):
    t = np.radians(np.linspace(a, b, n + 1))
    return [(x + r * math.cos(v), y + (r if ry is None else ry) * math.sin(v)) for v in t]


def upright(m):
    """Turns every triangle to the side its corners look to."""
    a, b, c = (m.p[m.tri[:, i]] for i in range(3))
    s = (np.cross(b - a, c - a) * m.n[m.tri].mean(1)).sum(1)
    m.tri[s < 0] = m.tri[s < 0][:, ::-1]
    return m


def mix(*many):
    return [m for one in many for m in (one if isinstance(one, (list, tuple)) else [one])]
