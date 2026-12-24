"""A hard-surface kit for tractors and what they pull: castings, sheet metal, pipes, fasteners.

Runs inside Blender (it thins castings, cuts letters and bakes the light), but
every shape is made here with numpy, so that points and normals are exact.

Metres: x right, y up, z to the rear. A Mesh carries two spare numbers for
every corner: how much the paint there has been knocked about (0 to 1) and how
much oil has soaked into the dirt. src/machine-finish.ts turns them into chips.
"""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'fleet'))
from mesh import Mesh, join, smooth, quads, ears, unit
from surf import Region, step, rounded as _rounded

LEVEL = 0       # 0 beside the camera, 1 a middle one, 2 for a distance and for the shadow
THRIFT = 1.     # below 1 castings and round things get fewer triangles, until the machine fits its budget
tau = 2 * np.pi


def level(n, thrift=1.):
    global LEVEL, THRIFT
    LEVEL, THRIFT = n, thrift


def seg(n, least=3):
    """Facets round something that deserves n of them up close."""
    return max(least, int(round(n * (1, .55, .32)[LEVEL] * (THRIFT ** .3 if n > 8 else 1))))


V = lambda *a: np.array(a, float)


def rounded(q, r, n=6):
    """An outline with its corners rounded, in fewer steps further off."""
    return _rounded(q, r, (n, max(1, n // 2), 1)[LEVEL])


def tagged(m, wear=0., oil=0.):
    m.uv = np.stack([np.broadcast_to(np.asarray(wear, float), len(m.P)), np.broadcast_to(np.asarray(oil, float), len(m.P))], 1).copy()
    return m


def worn(m, more):
    """Add wear: a number, or a function of places and normals."""
    m.uv[:, 0] = np.clip(m.uv[:, 0] + (more(m.P, m.N) if callable(more) else more), 0, 1)
    return m


def oiled(m, more):
    m.uv[:, 1] = np.clip(m.uv[:, 1] + (more(m.P, m.N) if callable(more) else more), 0, 1)
    return m


def turnto(axis, roll=0., toward=None):
    """Columns: a frame whose second axis is the given one."""
    y = unit(np.asarray(axis, float))
    t = np.asarray(toward, float) if toward is not None else (V(0, 0, 1) if abs(y[2]) < .9 else V(0, 1, 0))
    x = unit(np.cross(y, t))
    z = np.cross(x, y)
    c, s = np.cos(roll), np.sin(roll)
    return np.stack([c * x + s * z, y, c * z - s * x], 1)


def euler(rx=0., ry=0., rz=0.):
    cx, sx, cy, sy, cz, sz = np.cos(rx), np.sin(rx), np.cos(ry), np.sin(ry), np.cos(rz), np.sin(rz)
    X = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Z = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Y @ X @ Z


def put(m, at=(0, 0, 0), R=None):
    m = m.copy()
    if R is not None:
        m.P, m.N = m.P @ R.T, m.N @ R.T
        if np.linalg.det(R) < 0:
            m.F = m.F[:, ::-1]
    m.P = m.P + np.asarray(at, float)
    return m


def flip(m):
    """The other hand: mirrored across the middle of the machine."""
    return m.mirrored()


def twin(m):
    return join([m, m.mirrored()])


# ---- boxes and turned parts ---------------------------------------------

def box(at, size, r=.006, n=1, R=None, gap=None, wear=.55):
    """A block with rounded edges. gap is the longest side a face may have, for the light on it."""
    h = np.asarray(size, float) / 2
    r = min(r, h.min() * .98)
    if LEVEL == 2:
        n, gap = 0, None
    elif LEVEL:
        gap = None
    n = max(n, 0)
    a = np.linspace(-np.pi / 4, 0, n + 1) if n else np.array([-np.pi / 4])
    P, N, F, W, base = [], [], [], [], 0
    for k in range(3):
        i, j = (k + 1) % 3, (k + 2) % 3

        def line(q):
            c = h[q] - r
            m = max(1, int(np.ceil(2 * c / gap))) if gap else 1
            flat = np.linspace(-c, c, m + 1)
            if not n:
                return flat * h[q] / max(c, 1e-9), np.zeros(m + 1)
            return np.r_[np.full(n, -c), flat, np.full(n, c)], np.r_[a[:-1], np.zeros(m + 1), -a[:-1][::-1]]
        (pu, au), (pv, av) = line(i), line(j)
        U, Vv = np.meshgrid(np.arange(len(pu)), np.arange(len(pv)))
        U, Vv = U.ravel(), Vv.ravel()
        for s in (1, -1):
            d = np.zeros((len(U), 3))
            d[:, i], d[:, j], d[:, k] = np.tan(au[U]), np.tan(av[Vv]), 1
            d /= np.linalg.norm(d, axis=1, keepdims=True)
            q = np.zeros((len(U), 3))
            q[:, i], q[:, j], q[:, k] = pu[U], pv[Vv], (h[k] - r if n else h[k])
            q += r * d * (1 if n else 0)
            q[:, k] *= s
            d[:, k] *= s
            if not n:
                d[:] = 0
                d[:, k] = s
            P.append(q); N.append(d)
            W.append(wear * np.minimum(1, (np.abs(au[U]) + np.abs(av[Vv])) / (np.pi / 4)) if n else np.zeros(len(U)))
            F.append(quads(len(pu) - 1, len(pv) - 1, s < 0) + base)
            base += len(q)
    m = Mesh(np.vstack(P), np.vstack(N), np.vstack(F))
    tagged(m, np.concatenate(W))
    return put(m, at, R)


def ridge(l, w, h, wear=1.):
    """One raised bar of a tread plate: a hipped little roof."""
    P = [(-l / 2, 0, -w / 2), (l / 2, 0, -w / 2), (l / 2, 0, w / 2), (-l / 2, 0, w / 2), (-l / 2 + w * .7, h, 0), (l / 2 - w * .7, h, 0)]
    m = smooth(np.array(P, float), np.array([[0, 5, 1], [0, 4, 5], [2, 4, 3], [2, 5, 4], [1, 5, 2], [3, 4, 0]]), 60)
    if (m.N[:, 1]).sum() < 0:
        m = m.flipped()
    return tagged(m, wear)


def turn(profile, at=(0, 0, 0), axis=(0, 1, 0), n=24, crease=32, wear=0., arc=None, open_=False):
    """Spin (along, radius) pairs about an axis. The solid lies between them and the axis."""
    q = np.asarray(profile, float)
    n = seg(n, 5)
    a0, a1 = arc or (0, tau)
    a = np.linspace(a0, a1, n + 1)
    R = turnto(axis)
    h, r = q.T
    P = np.stack([np.outer(r, np.cos(a)), np.repeat(h[:, None], n + 1, 1), np.outer(r, np.sin(a))], 2).reshape(-1, 3)
    F = quads(n, len(q) - 1)
    # Which side is out follows from the way round the section runs.
    (mh, mr), k, (oh, or_) = _outward(q)
    rows = F // (n + 1)
    f = F[(rows.min(1) == k) & (rows.max(1) == k + 1)]
    g = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]])
    c = P[f].mean(1)
    s = c / np.maximum(np.hypot(c[:, 0], c[:, 2]), 1e-9)[:, None]
    # All of the ring together: on the axis every second face is only a line.
    if ((g[:, 0] * s[:, 0] * or_ + g[:, 1] * oh + g[:, 2] * s[:, 2] * or_).sum() < 0) != open_:
        F = F[:, ::-1]
    return put(tagged(smooth(P, F, crease), wear), at, R)


def _outward(q):
    """The middle of the widest stretch of a section, which one that is, and which way is out there."""
    H, S = np.r_[q[0, 0], q[:, 0], q[-1, 0]], np.r_[0, q[:, 1], 0]
    sense = np.sign((H * np.roll(S, -1) - np.roll(H, -1) * S).sum()) or 1
    d = np.diff(q, axis=0)
    k = int(np.argmax(np.hypot(*d.T) * (q[1:, 1] + q[:-1, 1])))
    e = d[k] / np.hypot(*d[k])
    return (q[k] + q[k + 1]) / 2, k, V(e[1], -e[0]) * sense


def rod(a, b, r, n=12, bevel=None, rb=None, wear=.3, cap=True):
    """A round bar from a to b with its ends broken."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    L = np.linalg.norm(b - a)
    rb = r if rb is None else rb
    e = min(.12 * r, .003) if bevel is None else bevel
    e = min(e, L * .4)
    p = [(0, 1e-5), (0, r - e), (e, r), (L - e, rb), (L, rb - e), (L, 1e-5)] if cap else [(0, r), (L, rb)]
    if LEVEL == 2 and cap:
        p = [(0, 1e-5), (0, r), (L, rb), (L, 1e-5)]
    m = turn(p, a, b - a, n)
    m.uv[:, 0] = np.where(np.abs(m.N @ unit(b - a)) > .3, wear, 0)
    return m


def path(pts, r, n=6):
    """A line with its corners rounded to radius r (a number, or one for each corner)."""
    p = np.asarray(pts, float)
    out = [p[0]]
    rs = np.broadcast_to(np.asarray(r, float), (len(p),))
    n = seg(n, 2)
    for i in range(1, len(p) - 1):
        u, w = unit(p[i - 1] - p[i]), unit(p[i + 1] - p[i])
        half = np.arccos(np.clip(u @ w, -1, 1)) / 2
        if np.pi / 2 - half < .02:
            out.append(p[i])
            continue
        lim = .49 * min(np.linalg.norm(p[i - 1] - p[i]), np.linalg.norm(p[i + 1] - p[i]))
        t = min(rs[i] / np.tan(half), lim)
        R = t * np.tan(half)
        mid = unit(u + w)
        c = p[i] + mid * R / np.sin(half)
        s, e = p[i] + u * t - c, p[i] + w * t - c
        ang = np.pi - 2 * half
        for k in range(n + 1):
            f = k / n
            out.append(c + (np.sin((1 - f) * ang) * s + np.sin(f * ang) * e) / np.sin(ang))
    out.append(p[-1])
    keep = [out[0]]
    for q in out[1:]:
        if np.linalg.norm(q - keep[-1]) > 1e-5:
            keep.append(q)
    return np.array(keep)


def carried(C, start=None):
    """Frames along a line that do not twist."""
    T = np.empty_like(C)
    d = np.diff(C, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    T[0], T[-1] = d[0], d[-1]
    T[1:-1] = unit(d[:-1] + d[1:])
    a = np.asarray(start, float) if start is not None else (V(0, 1, 0) if abs(T[0][1]) < .9 else V(0, 0, 1))
    A = [unit(a - T[0] * (a @ T[0]))]
    for i in range(1, len(C)):
        v = A[-1] - T[i] * (A[-1] @ T[i])
        A.append(unit(v))
    A = np.array(A)
    return T, A, np.cross(T, A)


def bar(C, profile, start=None, scale=None, cap=True, crease=38, closed=False):
    """Drag a section (a, b) along a line: a goes along start, b square to it."""
    C, q = np.asarray(C, float), np.asarray(profile, float)
    T, A, B = carried(C, start)
    if closed:
        T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0))
        A = unit(np.broadcast_to(np.asarray(start, float), C.shape) - T * (T @ np.asarray(start, float))[:, None])
        B = np.cross(T, A)
    s = np.ones((len(C), 2)) if scale is None else np.asarray(scale, float).reshape(len(C), -1) * np.ones((len(C), 2))
    # Sections stay true where the line turns.
    k = len(q)
    P = C[:, None] + A[:, None] * (q[None, :, 0, None] * s[:, None, None, 0]) + B[:, None] * (q[None, :, 1, None] * s[:, None, None, 1])
    rows = len(C)
    i, j = np.meshgrid(np.arange(k), np.arange(rows if closed else rows - 1))
    i, j = i.ravel(), j.ravel()
    a, b, c, e = j * k + i, j * k + (i + 1) % k, ((j + 1) % rows) * k + i, ((j + 1) % rows) * k + (i + 1) % k
    F = np.vstack([np.stack([a, b, c], 1), np.stack([b, e, c], 1)])
    x, y = q.T
    sense = (x * np.roll(y, -1) - np.roll(x, -1) * y).sum()
    if sense < 0:
        F = F[:, ::-1]
    P = P.reshape(-1, 3)
    F = [F]
    if cap and not closed:
        E = ears(q if sense > 0 else q[::-1])
        E = E if sense > 0 else k - 1 - E
        F += [E[:, ::-1], (rows - 1) * k + E]
    return tagged(smooth(P, np.vstack(F), crease))


def tube(pts, r, n=10, bend=0., ends='flat', scale=None, bends=6):
    """A round pipe or rod through pts."""
    C = path(pts, bend, bends) if bend else np.asarray(pts, float)
    if scale is not None:
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
        scale = scale(L / L[-1])
    k = seg(n, 4 if LEVEL == 2 else 5)
    a = np.arange(k) * tau / k
    return bar(C, np.stack([np.cos(a), np.sin(a)], 1) * r, scale=scale, cap=ends == 'flat')


def ribbed(pts, r, pitch=.012, deep=.0022, n=12, bend=.05):
    """A corrugated hose."""
    C = path(pts, bend, 8)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
    if LEVEL:
        return tube(C, r, n)
    s = np.linspace(0, L[-1], max(4, int(L[-1] / pitch * 4)) + 1)
    C = np.stack([np.interp(s, L, C[:, k]) for k in range(3)], 1)
    a = np.arange(n) * tau / n
    return bar(C, np.stack([np.cos(a), np.sin(a)], 1) * r, scale=1 + deep / r * np.cos(s / pitch * tau), crease=60)


def spring(a, b, r, wire, turns, n=6):
    a, b = np.asarray(a, float), np.asarray(b, float)
    if LEVEL == 2:
        return rod(a, b, r, 6)
    R = turnto(b - a)
    t = np.linspace(0, 1, int(turns * seg(14, 8)) + 1)
    L = np.linalg.norm(b - a)
    P = np.stack([r * np.cos(t * turns * tau), wire + t * (L - 2 * wire), r * np.sin(t * turns * tau)], 1) @ R.T + a
    return tube(P, wire, n)


# ---- fasteners ----------------------------------------------------------

_stamps = {}


def _stamp(key, make):
    k = (key, LEVEL)
    if k not in _stamps:
        _stamps[k] = make()
    return _stamps[k]


def _hex(washer):
    def make():
        out = []
        h = .70
        a = np.arange(6) * tau / 6
        ring = lambda y, r: np.stack([r * np.cos(a), np.full(6, y), r * np.sin(a)], 1)
        rows = [ring(0, 1.), ring(h * .86, 1.), ring(h, .86)]
        P = np.vstack(rows + [[[0, h, 0]]])
        F = []
        for j in range(2):
            for i in range(6):
                p, q = j * 6 + i, j * 6 + (i + 1) % 6
                F += [[p, p + 6, q], [q, p + 6, q + 6]]
        for i in range(6):
            F.append([12 + i, 18, 12 + (i + 1) % 6])
        m = smooth(P, np.array(F), 25)
        if ((m.P - V(0, .3, 0)) * m.N).sum() < 0:
            m = m.flipped()
        tagged(m)
        m.uv[:, 0] = np.where(m.P[:, 1] > h * .5, .75, .3)
        out.append(m)
        if washer:
            w = turn([(0, 1.42), (.13, 1.42), (.17, 1.36), (.17, .9)], n=12)
            w.uv[:, 0] = .5
            out.append(w)
        return join(out)
    return make


def bolt(at, axis, r=.010, washer=True, roll=None, wear=0.):
    """A hexagon head standing on a surface. r is half its width across the corners."""
    if LEVEL == 2 or (LEVEL == 1 and r < .009):
        return None
    m = _stamp(('hex', washer and not LEVEL), _hex(washer and not LEVEL))
    at = np.asarray(at, float)
    if roll is None:
        roll = float(np.sin(at @ V(127.1, 311.7, 74.7)) * 43.7 % 1.) * tau
    m = put(m, (0, 0, 0), None)
    m.P = m.P * r
    m = put(m, at, turnto(axis, roll))
    m.uv[:, 0] = np.clip(m.uv[:, 0] + wear, 0, 1)
    return m


def bolts(ats, axis, r=.010, **k):
    return join([bolt(a, axis, r, **k) for a in ats])


def ring(c, axis, R, n, start=0.):
    """n places round an axis."""
    f = turnto(axis)
    a = start + np.arange(n) * tau / n
    return np.asarray(c, float) + R * (np.outer(np.cos(a), f[:, 0]) + np.outer(np.sin(a), f[:, 2]))


def screw(at, axis, r=.006):
    """A round head with a slot's worth of shade."""
    if LEVEL:
        return None
    m = _stamp('screw', lambda: turn([(0, 1.), (.25, .96), (.5, .74), (.62, .4), (.64, 1e-4)], n=10, crease=60))
    m = put(m)
    m.P = m.P * r
    m = put(m, at, turnto(axis))
    m.uv[:, 0] = .6
    return m


def screws(ats, axis, r=.006):
    return join([screw(a, axis, r) for a in ats])


def clamp(at, axis, r, wide=.012):
    """A hose clip: a band with its worm housing."""
    if LEVEL == 2:
        return None
    f = turnto(axis)
    out = [turn([(-wide / 2, r), (-wide / 2, r + .0016), (wide / 2, r + .0016), (wide / 2, r)], at, axis, 18)]
    if not LEVEL:
        out.append(box(np.asarray(at) + f[:, 0] * (r + .005), (.009, wide * 1.1, .020), .002, 1, f))
        out.append(bolt(np.asarray(at) + f[:, 0] * (r + .005) + f[:, 2] * .010, f[:, 2], .0055, False))
    return join(out)


# ---- sheet metal --------------------------------------------------------

def skin(fn, n, m, thick=.0025, hem=(1, 1, 1, 1), bead=0., crease=None, inside=True, wear=.35, out=None):
    """A pressed sheet fn(u, v). hem says which edges (u0, u1, v0, v1) are finished, bead is the wire rolled into them,
    out a direction its good side faces, or a function of places."""
    # Fewer cells further off, but the pressings keep their edges.
    n, m = seg(n, 2), seg(m, 2)
    u, v = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, 1, m + 1))
    P = np.asarray(fn(u.ravel(), v.ravel()), float)
    if P.shape[0] == 3 and P.shape[1] != 3:
        P = P.T
    if out is not None:
        N = smooth(P, quads(n, m), None).N
        if (N * (out(P) if callable(out) else np.asarray(out, float))).sum() < 0:
            P = P.reshape(m + 1, n + 1, 3)[:, ::-1].reshape(-1, 3)
            hem = (hem[1], hem[0], hem[2], hem[3])
    return hemmed(P, n, m, thick, hem, bead, crease, inside, wear)


def hemmed(P, n, m, thick=.0025, hem=(1, 1, 1, 1), bead=0., crease=None, inside=True, wear=.35):
    top = smooth(P, quads(n, m), None)
    N = top.N
    face = top if crease is None else smooth(P, quads(n, m), crease)
    tagged(face)
    edge = np.zeros(len(P)).reshape(m + 1, n + 1)
    if hem[0]: edge[:, 0] = 1
    if hem[1]: edge[:, -1] = 1
    if hem[2]: edge[0] = 1
    if hem[3]: edge[-1] = 1
    if crease is None:
        face.uv[:, 0] = edge.ravel() * wear
    out = [face]
    if thick and LEVEL < 2:
        if inside:
            back = tagged(Mesh(P - N * thick, -N, quads(n, m, True)))
            out.append(back)
        grid = np.arange((m + 1) * (n + 1)).reshape(m + 1, n + 1)
        for on, line, sign in ((hem[0], grid[:, 0], 1), (hem[1], grid[:, -1], -1), (hem[2], grid[0], -1), (hem[3], grid[-1], 1)):
            if not on or len(line) < 2:
                continue
            A, B = P[line], P[line] - N[line] * thick
            k = len(line)
            T = unit(np.gradient(A, axis=0))
            O = unit(np.cross(T, N[line])) * sign
            Q = np.vstack([A, (A + B) / 2 + O * thick * .5, B])
            M = np.vstack([unit(N[line] + O), O, unit(O - N[line])])
            i = np.arange(k - 1)
            F = np.vstack([np.vstack([np.stack([r * k + i, r * k + i + 1, (r + 1) * k + i], 1), np.stack([r * k + i + 1, (r + 1) * k + i + 1, (r + 1) * k + i], 1)]) for r in range(2)])
            strip = tagged(Mesh(Q, M, F).wound(), np.r_[np.full(k, .8), np.full(k, 1.), np.full(k, .5)] * min(1, wear * 1.8))
            out.append(strip)
            if bead:
                roll = tube(A - N[line] * bead * .55, bead, 8)
                roll.uv[:, 0] = wear
                out.append(roll)
    return join(out)


def pressed(outline, thick, frame, bevel=.0015, back=True, wear=.4, fine=None):
    """A flat plate cut to an outline (a, b), its upper edge broken, placed by frame(a, b, h)."""
    p = np.asarray(outline, float)
    x, y = p.T
    if (x * np.roll(y, -1) - np.roll(x, -1) * y).sum() < 0:
        p = p[::-1]
    k = len(p)
    e = np.roll(p, -1, 0) - p
    nrm = np.stack([e[:, 1], -e[:, 0]], 1)
    nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-12)
    mi = nrm + np.roll(nrm, 1, 0)
    mi /= np.maximum((mi * mi).sum(1, keepdims=True), .25) / 2
    inner = p - mi * bevel
    rows = [(inner, 0.), (p, bevel), (p, thick - bevel), (inner, thick)] if back and LEVEL < 2 else [(p, 0.), (p, thick - bevel), (inner, thick)]
    P = np.vstack([np.asarray(frame(q[:, 0], q[:, 1], np.full(k, h)), float) for q, h in rows])
    i = np.arange(k)
    j = (i + 1) % k
    F = []
    for r in range(len(rows) - 1):
        a, b, c, d = r * k + i, r * k + j, (r + 1) * k + i, (r + 1) * k + j
        F += [np.stack([a, b, c], 1), np.stack([b, d, c], 1)]
    E = ears(inner)
    F.append((len(rows) - 1) * k + E)
    if back and LEVEL < 2:
        F.append(E[:, ::-1])
    # The frame may be left-handed.
    o, a, b, h = (np.asarray(frame(np.array([s]), np.array([t]), np.array([w])), float)[0] for s, t, w in ((0, 0, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1)))
    F = np.vstack(F)
    if np.cross(a - o, b - o) @ (h - o) < 0:
        F = F[:, ::-1]
    m = tagged(smooth(P, F, 28))
    # Broken edges lose their paint first.
    lay = np.abs(m.N @ unit(h - o))
    m.uv[:, 0] = np.where((lay > .12) & (lay < .97), wear, 0)
    return m


def plane(o, a, b):
    """A frame for pressed(): origin, and the two directions of the outline."""
    o, a, b = (np.asarray(v, float) for v in (o, a, b))
    n = np.cross(a, b)
    n = n / np.linalg.norm(n)
    return lambda s, t, h: o + np.outer(s, a) + np.outer(t, b) + np.outer(h, n)


def rect(w, h, r=.0, n=4, at=(0, 0)):
    c = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    p = rounded(c, r, seg(n, 2)) if r else np.array(c, float)
    return p + np.asarray(at, float)


def disc(r, n=24, at=(0, 0)):
    a = np.arange(seg(n, 6)) * tau / seg(n, 6)
    return np.stack([np.cos(a), np.sin(a)], 1) * r + np.asarray(at, float)


# ---- castings -----------------------------------------------------------

class Prim:
    def __init__(s, f, lo, hi):
        s.f, s.lo, s.hi = f, np.asarray(lo, float), np.asarray(hi, float)


def block(at, size, r=.012, R=None):
    c, h = np.asarray(at, float), np.asarray(size, float) / 2
    r = min(r, h.min() * .98)

    def f(P):
        q = P - c
        if R is not None:
            q = q @ R
        q = np.abs(q) - (h - r)
        return np.sqrt((np.maximum(q, 0) ** 2).sum(-1)) + np.minimum(q.max(-1), 0) - r
    e = h if R is None else np.abs(R) @ h
    return Prim(f, c - e, c + e)


def drum(a, b, r, rb=None, e=.006):
    """A round boss from a to b, r wide at a and rb at b, its rims rounded by e."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    L = np.linalg.norm(b - a)
    t = (b - a) / L
    rb = r if rb is None else rb
    cs = L / np.hypot(L, rb - r)
    e = min(e, .45 * L, .9 * min(r, rb))

    def f(P):
        q = P - a
        h = q @ t
        rad = np.sqrt(np.maximum((q * q).sum(-1) - h * h, 0))
        d = (rad - (r + (rb - r) * np.clip(h / L, 0, 1))) * cs + e
        w = np.abs(h - L / 2) - L / 2 + e
        return np.sqrt(np.maximum(d, 0) ** 2 + np.maximum(w, 0) ** 2) + np.minimum(np.maximum(d, w), 0) - e
    m = max(r, rb)
    x = m * np.sqrt(np.maximum(1 - t * t, 0))
    return Prim(f, np.minimum(a, b) - x, np.maximum(a, b) + x)


def pill(a, b, r, rb=None):
    a, b = np.asarray(a, float), np.asarray(b, float)
    rb = r if rb is None else rb
    d = b - a
    L2 = d @ d

    def f(P):
        q = P - a
        t = np.clip(q @ d / L2, 0, 1)
        return np.sqrt(((q - t[..., None] * d) ** 2).sum(-1)) - (r + (rb - r) * t)
    m = max(r, rb)
    return Prim(f, np.minimum(a, b) - m, np.maximum(a, b) + m)


def ball(c, r):
    c = np.asarray(c, float)
    r = np.broadcast_to(np.asarray(r, float), (3,))
    k = r.min()
    return Prim(lambda P: (np.sqrt((((P - c) / r) ** 2).sum(-1)) - 1) * k, c - r, c + r)


def slab(outline, o, a, b, lo, hi, e=.005):
    """An outline (s, t) in the plane of a and b through o, thick from lo to hi, edges rounded by e."""
    o, a, b = (np.asarray(v, float) for v in (o, a, b))
    n = np.cross(a, b)
    q = np.asarray(outline, float)
    reg = Region(q)
    mid, half = (lo + hi) / 2, (hi - lo) / 2

    def f(P):
        w = P.reshape(-1, 3) - o
        d = reg(np.stack([w @ a, w @ b], 1)) + e
        h = np.abs(w @ n - mid) - half + e
        return (np.sqrt(np.maximum(d, 0) ** 2 + np.maximum(h, 0) ** 2) + np.minimum(np.maximum(d, h), 0) - e).reshape(P.shape[:-1])
    c = np.array([o + s * a + t * b + h * n for s, t in q for h in (lo, hi)])
    return Prim(f, c.min(0), c.max(0))


def lathed(section, o, axis, e=.0):
    """A closed section (along, radius) spun about an axis through o."""
    o, t = np.asarray(o, float), unit(np.asarray(axis, float))
    q = np.asarray(section, float)
    reg = Region(q)

    def f(P):
        w = P.reshape(-1, 3) - o
        h = w @ t
        r = np.sqrt(np.maximum((w * w).sum(-1) - h * h, 0))
        return (reg(np.stack([h, r], 1)) - e).reshape(P.shape[:-1])
    m = q[:, 1].max() + e
    a, b = o + t * (q[:, 0].min() - e), o + t * (q[:, 0].max() + e)
    x = m * np.sqrt(np.maximum(1 - t * t, 0))
    return Prim(f, np.minimum(a, b) - x, np.maximum(a, b) + x)


class Casting:
    """Solids run together through hollow fillets, the way sand and iron do it."""

    def __init__(s, res=.006, keep=.14):
        s.ops, s.res, s.keep = [], res, keep

    def add(s, prim, k=.010):
        s.ops.append((prim, k, 1))
        return s

    def cut(s, prim, k=.004):
        s.ops.append((prim, k, -1))
        return s

    def both(s, make, k=.010, cut=False):
        """The same on either side: make(sign)."""
        for g in (1, -1):
            (s.cut if cut else s.add)(make(g), k)
        return s

    @staticmethod
    def _mix(D, d, k, way):
        if way < 0:
            D, d = -D, d
            h = np.maximum(k - np.abs(D - d), 0) / k
            return -(np.minimum(D, d) - h * h * h * k / 6)
        h = np.maximum(k - np.abs(D - d), 0) / k
        return np.minimum(D, d) - h * h * h * k / 6

    def field(s, P):
        D = np.full(len(P), 1., P.dtype)
        for prim, k, way in s.ops:
            pad = 2 * k + 4 * s.res + .012
            on = np.where(((P > prim.lo - pad) & (P < prim.hi + pad)).all(1))[0]
            if len(on):
                D[on] = s._mix(D[on], prim.f(P[on]), max(k, 1e-4), way)
        return D

    def grad(s, P, h=None):
        h = h or s.res * .3
        g = np.empty_like(P)
        for a in range(3):
            e = np.zeros(3)
            e[a] = h
            g[:, a] = s.field(P + e) - s.field(P - e)
        return g / (2 * h)

    def mesh(s, wear=1., keep=None):
        res = s.res * (1, 1.35, 2.)[LEVEL]
        lo = np.min([p.lo for p, _, w in s.ops if w > 0], 0) - 3 * res
        hi = np.max([p.hi for p, _, w in s.ops if w > 0], 0) + 3 * res
        n = np.ceil((hi - lo) / res).astype(int) + 1
        ax = [lo[k] + np.arange(n[k]) * res for k in range(3)]
        D = np.full(n, 1., np.float32)
        for prim, k, way in s.ops:
            pad = 2 * k + 4 * res + .012
            r = [np.searchsorted(ax[a], [prim.lo[a] - pad, prim.hi[a] + pad]) for a in range(3)]
            if any(a >= b for a, b in r):
                continue
            G = np.stack(np.meshgrid(*[ax[a][r[a][0]:r[a][1]] for a in range(3)], indexing='ij'), -1)
            box_ = tuple(slice(a, b) for a, b in r)
            D[box_] = s._mix(D[box_], prim.f(G).astype(np.float32), max(k, 1e-4), way)
        P, F = nets(D, lo, res)
        for _ in range(3):
            d, g = s.field(P), s.grad(P)
            P = P - (d / np.maximum((g * g).sum(1), .2))[:, None] * g
        keep = (keep or s.keep) * (1, .42, .16)[LEVEL] * THRIFT
        P, F = thin(P, F, keep)
        for _ in range(2):
            d, g = s.field(P), s.grad(P)
            P = P - np.clip(d / np.maximum((g * g).sum(1), .2), -res, res)[:, None] * g
        N = unit(s.grad(P, .0012))
        m = Mesh(P, N, F).wound()
        # How round it is here: outside corners lose their paint, hollows hold the dirt.
        h, c = .004, -6 * s.field(P)
        for a in range(3):
            e = np.zeros(3)
            e[a] = h
            c = c + s.field(P + e) + s.field(P - e)
        c = c / (h * h)
        return tagged(m, np.clip(c * .0052, 0, 1) * .62 * wear, 0)


def nets(D, lo, res):
    """Naive surface nets: one point in every cell the surface runs through."""
    S = D < 0
    nx, ny, nz = D.shape
    c = np.zeros((nx - 1, ny - 1, nz - 1), np.int8)
    for i in (0, 1):
        for j in (0, 1):
            for k in (0, 1):
                c += S[i:nx - 1 + i, j:ny - 1 + j, k:nz - 1 + k]
    cell = np.argwhere((c > 0) & (c < 8))
    at = np.full(c.shape, -1, np.int64)
    at[tuple(cell.T)] = np.arange(len(cell))
    P, W = np.zeros((len(cell), 3)), np.zeros(len(cell))
    corner = np.array([[i, j, k] for i in (0, 1) for j in (0, 1) for k in (0, 1)])
    val = [D[tuple((cell + q).T)] for q in corner]
    for a in range(8):
        for b in range(a + 1, 8):
            if np.abs(corner[a] - corner[b]).sum() != 1:
                continue
            va, vb = val[a], val[b]
            on = (va < 0) != (vb < 0)
            t = va[on] / (va[on] - vb[on])
            P[on] += corner[a] + t[:, None] * (corner[b] - corner[a])
            W[on] += 1
    P = lo + (cell + P / W[:, None]) * res
    F = []
    for a in range(3):
        b, e = (a + 1) % 3, (a + 2) % 3
        s0 = [slice(None)] * 3
        s1 = [slice(None)] * 3
        s0[a], s1[a] = slice(0, -1), slice(1, None)
        x = S[tuple(s0)] != S[tuple(s1)]
        E = np.argwhere(x)
        E = E[(E[:, b] > 0) & (E[:, e] > 0) & (E[:, b] < D.shape[b] - 1) & (E[:, e] < D.shape[e] - 1)]
        up = S[tuple(E.T)]
        q = []
        for db, de in ((-1, -1), (0, -1), (0, 0), (-1, 0)):
            o = E.copy()
            o[:, b] += db
            o[:, e] += de
            q.append(at[tuple(o.T)])
        q = np.stack(q, 1)
        q = np.where(up[:, None], q, q[:, ::-1])
        F += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    return P, np.vstack(F)


def thin(P, F, keep):
    """Fewer triangles where the surface hardly bends."""
    import bpy
    me = bpy.data.meshes.new('thin')
    me.from_pydata(P.tolist(), [], F.tolist())
    ob = bpy.data.objects.new('thin', me)
    bpy.context.scene.collection.objects.link(ob)
    mod = ob.modifiers.new('d', 'DECIMATE')
    mod.ratio = keep
    mod.use_collapse_triangulate = True
    got = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    Q = np.empty(len(got.vertices) * 3)
    got.vertices.foreach_get('co', Q)
    got.calc_loop_triangles()
    T = np.empty(len(got.loop_triangles) * 3, int)
    got.loop_triangles.foreach_get('vertices', T)
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    return Q.reshape(-1, 3), T.reshape(-1, 3)


# ---- letters ------------------------------------------------------------

FONTS = os.path.join(HERE, '..', '..', '..', 'node_modules', '@fontsource')
_fonts = {}


def letters(text, high, frame, deep=.004, bevel=.0008, font='barlow-condensed/files/barlow-condensed-latin-700-normal.woff', space=1., wear=.5, res=3):
    """Raised letters. high is the height of a capital, frame(a, b, h) puts the middle of the line somewhere."""
    if LEVEL == 2:
        return None
    import bpy
    if font not in _fonts:
        _fonts[font] = bpy.data.fonts.load(os.path.join(FONTS, font))
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body, cu.font, cu.size = text, _fonts[font], 1
    cu.space_character = space
    cu.align_x = 'CENTER'
    cap = .70
    k = high / cap
    cu.extrude, cu.bevel_depth, cu.bevel_resolution, cu.resolution_u = deep / 2 / k, bevel / k if not LEVEL else 0, 0, (res, 1)[LEVEL > 0]
    ob = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.update()
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    Q = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', Q)
    me.calc_loop_triangles()
    T = np.empty(len(me.loop_triangles) * 3, int)
    me.loop_triangles.foreach_get('vertices', T)
    Q, T = Q.reshape(-1, 3), T.reshape(-1, 3)
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(cu)
    # Nobody sees their backs.
    front = Q[:, 2] * k > -deep / 2 + 1e-4
    T = T[front[T].any(1)]
    P = np.asarray(frame(Q[:, 0] * k, (Q[:, 1] - cap / 2) * k, Q[:, 2] * k + deep / 2), float)
    g = np.cross(Q[T[:, 1]] - Q[T[:, 0]], Q[T[:, 2]] - Q[T[:, 0]])
    if g[:, 2].sum() < 0:
        T = T[:, ::-1]
    o, a, b, h = (np.asarray(frame(np.array([s * .001]), np.array([t * .001]), np.array([w * .001])), float)[0] for s, t, w in ((0, 0, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1)))
    if np.cross(a - o, b - o) @ (h - o) < 0:
        T = T[:, ::-1]
    m = tagged(smooth(P, T, 30).compact())
    m.uv[:, 0] = wear * (np.abs(m.N @ unit(h - o)) < .95)
    return m
