"""Class-A surfaces for the road cars.

A body is an implicit solid: a side field, a top field, a nose and a tail,
each a cubic B-spline with few control values, joined by curvature-continuous
fillets. Points and normals come from the function itself, never from the
triangles, so a reflection cannot wobble whatever the mesh looks like.

Metres. x is half width (>= 0), y up from the road, z positive to the rear.
"""
import numpy as np


def knots(x):
    x = np.asarray(x, float)
    n = len(x)
    inner = [x[j:j + 3].mean() for j in range(1, n - 3)]
    return np.r_[[x[0]] * 4, inner, [x[-1]] * 4]


def greville(t, n):
    return np.array([t[i + 1:i + 4].mean() for i in range(n)])


def basis(t, n, q):
    """Index of the first control value and the four weights at q."""
    q = np.clip(q, t[0], t[-1])
    k = np.clip(np.searchsorted(t, q, side='right') - 1, 3, n - 1)
    N = [np.ones_like(q)]
    left, right = [None] * 4, [None] * 4
    for j in range(1, 4):
        left[j] = q - t[k + 1 - j]
        right[j] = t[k + j] - q
        saved = np.zeros_like(q)
        nxt = []
        for r in range(j):
            tmp = N[r] / (right[r + 1] + left[j - r])
            nxt.append(saved + right[r + 1] * tmp)
            saved = left[j - r] * tmp
        nxt.append(saved)
        N = nxt
    return k - 3, N


class Curve:
    """A smooth function v(x) that follows a control polygon."""

    def __init__(self, pts):
        pts = np.asarray(pts, float)
        x, v = pts[:, 0], pts[:, 1]
        while len(x) < 4:
            i = np.argmax(np.diff(x))
            x = np.insert(x, i + 1, (x[i] + x[i + 1]) / 2)
            v = np.insert(v, i + 1, (v[i] + v[i + 1]) / 2)
        self.n = len(x)
        self.t = knots(x)
        self.v = np.interp(greville(self.t, self.n), x, v)

    def __call__(self, q):
        q = np.asarray(q, float)
        k, w = basis(self.t, self.n, q)
        return sum(w[i] * self.v[k + i] for i in range(4))


class Sheet:
    """A smooth function v(a, b) over a control net. rows follow b."""

    def __init__(self, a, b, net):
        a, b, net = np.asarray(a, float), np.asarray(b, float), np.asarray(net, float)
        assert net.shape == (len(b), len(a)), (net.shape, len(b), len(a))
        self.na, self.nb = len(a), len(b)
        self.ta, self.tb = knots(a), knots(b)
        ga, gb = greville(self.ta, self.na), greville(self.tb, self.nb)
        net = np.array([np.interp(ga, a, row) for row in net])
        self.v = np.array([np.interp(gb, b, col) for col in net.T]).T

    def __call__(self, a, b):
        ka, wa = basis(self.ta, self.na, np.asarray(a, float))
        kb, wb = basis(self.tb, self.nb, np.asarray(b, float))
        out = 0
        for j in range(4):
            for i in range(4):
                out = out + wa[i] * wb[j] * self.v[kb + j, ka + i]
        return out


def step(x, a, b):
    """Fifth-order ramp, continuous in curvature."""
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * t * (t * (6 * t - 15) + 10)


def bump(x, c, w):
    return np.exp(-((x - c) / w) ** 2)


def crest(x, c, w, e=.2):
    """A bump with a pressed edge along its top; e is how round that edge is."""
    t = (x - c) / w
    return np.exp(e - np.sqrt(t * t + e * e))


def both(a, b, r, p=2.6):
    """Intersection of two half spaces with a curvature-continuous fillet."""
    u, v = np.maximum(a + r, 0), np.maximum(b + r, 0)
    m = np.maximum(u, v)
    safe = np.where(m > 0, m, 1)
    d = safe * ((u / safe) ** p + (v / safe) ** p) ** (1 / p) - r
    return np.where((u > 0) & (v > 0), d, np.maximum(a, b))


def either(a, b, k):
    """Union with a hollow fillet of width k."""
    k = np.maximum(k, 1e-5)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * h * k / 6


def height(fn, u, v, value, h=1e-3):
    """Signed distance of a height field: (value - fn(u, v)) over its slope."""
    f = fn(u, v)
    du = (fn(u + h, v) - fn(u - h, v)) / (2 * h)
    dv = (fn(u, v + h) - fn(u, v - h)) / (2 * h)
    return (value - f) / np.sqrt(1 + du * du + dv * dv)


def gradient(d, P, h=4e-4):
    g = np.empty_like(P)
    for k in range(3):
        e = np.zeros(3)
        e[k] = h
        g[:, k] = d(P + e) - d(P - e)
    return g


def normals(d, P):
    g = gradient(d, P)
    # The half body is mirrored: on the centre plane it must close smoothly.
    g[np.abs(P[:, 0]) < 1e-5, 0] = 0
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-12)


def cast(d, O, D, far):
    """First surface point along O + s D, coming from outside."""
    hi = np.broadcast_to(np.asarray(far, float), (len(O),)).copy()
    lo = np.zeros(len(O))
    fh = d(O + D * hi[:, None])
    fl = d(O + D * lo[:, None])
    bad = (fh < 0) | (fl > 0)
    for i in range(34):
        s = hi - fh * (hi - lo) / np.where(fh - fl == 0, 1, fh - fl)
        mid = (lo + hi) / 2
        s = np.where(i % 3 == 2, mid, np.clip(s, lo + .02 * (hi - lo), hi - .02 * (hi - lo)))
        f = d(O + D * s[:, None])
        out = f > 0
        hi, fh = np.where(out, s, hi), np.where(out, f, fh)
        lo, fl = np.where(out, lo, s), np.where(out, fl, f)
        if np.max(np.where(bad, 0, hi - lo)) < 2e-6:
            break
    s = (lo + hi) / 2
    return O + D * s[:, None], bad


# ---- plane curves -------------------------------------------------------

def spline(pts, n=24, closed=False):
    """Centripetal Catmull-Rom through pts."""
    p = np.asarray(pts, float)
    if closed:
        p = np.vstack([p[-1], p, p[0], p[1]])
    else:
        p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        t0 = 0
        t1 = t0 + max(np.linalg.norm(b - a), 1e-9) ** .5
        t2 = t1 + max(np.linalg.norm(c - b), 1e-9) ** .5
        t3 = t2 + max(np.linalg.norm(d - c), 1e-9) ** .5
        t = np.linspace(t1, t2, n, endpoint=False)[:, None]
        A1 = (t1 - t) / (t1 - t0) * a + (t - t0) / (t1 - t0) * b
        A2 = (t2 - t) / (t2 - t1) * b + (t - t1) / (t2 - t1) * c
        A3 = (t3 - t) / (t3 - t2) * c + (t - t2) / (t3 - t2) * d
        B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2
        B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3
        out.append((t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2)
    if not closed:
        out.append(p[-2][None])
    return np.vstack(out)


def rounded(pts, r, n=7):
    """Closed polygon with circular-ish corners. r is a number or one per corner."""
    p = np.asarray(pts, float)
    m = len(p)
    r = np.broadcast_to(np.asarray(r, float), (m,))
    out = []
    for i in range(m):
        a, b, c = p[i - 1], p[i], p[(i + 1) % m]
        u, v = a - b, c - b
        lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        if r[i] <= 0 or lu < 1e-9 or lv < 1e-9:
            out.append(b[None])
            continue
        k = min(r[i], .49 * lu, .49 * lv)
        s, e = b + u / lu * k, b + v / lv * k
        t = np.linspace(0, 1, n)[:, None]
        out.append((1 - t) ** 2 * s + 2 * t * (1 - t) * b + t * t * e)
    return np.vstack(out)


def dense(p, gap, closed=True):
    """Even spacing along a polyline."""
    p = np.asarray(p, float)
    q = np.vstack([p, p[0]]) if closed else p
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    n = max(3, int(np.ceil(L[-1] / gap)))
    s = np.linspace(0, L[-1], n + 1)
    if closed:
        s = s[:-1]
    return np.stack([np.interp(s, L, q[:, k]) for k in range(q.shape[1])], 1)


def soft(pts, r=.010, tol=6e-5, gap=.003):
    """A closed outline whose curvature runs smoothly, in as few points as that takes."""
    q = dense(pts, gap)
    n = len(q)
    k = np.exp(-2 * (np.pi * r / gap * np.fft.fftfreq(n)) ** 2)[:, None]
    q = np.fft.ifft(np.fft.fft(q, axis=0) * k, axis=0).real
    out, i = [0], 0
    while i < n - 1:
        j = i + 1
        while j < n - 1 and j - i < 60:
            e = q[j + 1] - q[i]
            w = q[i + 1:j + 1] - q[i]
            if np.abs(w[:, 0] * e[1] - w[:, 1] * e[0]).max() / max(np.hypot(*e), 1e-9) > tol:
                break
            j += 1
        out.append(j)
        i = j
    return q[out[:-1]] if np.linalg.norm(q[out[-1]] - q[0]) < gap * 1.5 else q[out]


class Region:
    """Signed distance to a closed outline in a plane, negative inside."""

    def __init__(self, pts):
        self.p = np.asarray(pts, float)
        self.q = np.roll(self.p, -1, axis=0)

    def __call__(self, X):
        X = np.asarray(X, float)
        out = np.empty(len(X))
        n = max(1000, 2400000 // len(self.p))
        for s in range(0, len(X), n):
            out[s:s + n] = self._part(X[s:s + n])
        return out

    def _part(self, X):
        a, b = self.p[None], self.q[None]
        e = b - a
        w = X[:, None] - a
        t = np.clip((w * e).sum(-1) / np.maximum((e * e).sum(-1), 1e-18), 0, 1)
        d = np.sqrt(((w - e * t[..., None]) ** 2).sum(-1).min(1))
        ay, by = a[..., 1], b[..., 1]
        y = X[:, None, 1]
        cross = e[..., 0] * w[..., 1] - e[..., 1] * w[..., 0]
        wind = ((ay <= y) & (by > y) & (cross > 0)).sum(1) - ((ay > y) & (by <= y) & (cross < 0)).sum(1)
        return np.where(wind != 0, -d, d)
