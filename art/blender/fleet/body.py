"""The parametric body shared by the road cars."""
from concurrent.futures import ProcessPoolExecutor
from multiprocessing import get_context
import numpy as np
from surf import *
from mesh import *


def merge(*xs):
    return np.unique(np.round(np.concatenate([np.atleast_1d(x) for x in xs]), 6))


def region(outline, axes):
    """Signed distance to a closed outline drawn over two of the axes."""
    r = Region(outline)
    return lambda P, Q: r(P[:, axes])


class Field:
    """Seams joined by max or min. panel() measures each seam on its own, so
    the gap keeps its width right into a corner."""

    def __init__(self, parts, most):
        self.parts, self.most = parts, most

    def __call__(self, P, Q):
        return (np.max if self.most else np.min)([f(P, Q) for f in self.parts], 0)


def less(f):
    if isinstance(f, Field):
        return Field([less(p) for p in f.parts], not f.most)
    return lambda P, Q: -f(P, Q)


def inside(*fs):
    """Within every one of them."""
    return Field(list(fs), True)


def beside(*fs):
    """Outside every one of them."""
    return Field([less(f) for f in fs], True)


def meet(*fs):
    """Within any one of them."""
    return Field(list(fs), False)


def mirrored(outline):
    """A half outline that starts and ends on the centre line, closed."""
    p = np.asarray(outline, float)
    return np.vstack([p, p[::-1] * [-1, 1]])


def curve(pts, n=10):
    return spline(pts, n)


_car = None


def _make(car, name):
    out = getattr(car, 'do_' + name)()
    return [(label, mat, m.compact().wound()) for label, mat, m in out if len(m.F)]


class Body:
    """Fields a car fills in:
    side(z, y), top(x, z), nose(x, y), tail(x, y)          the tub
    glass(z, y), roof(x, z), screen(x, y), hatch(x, y)     the cabin
    Every field returns a coordinate; fillets are functions of the point."""

    front, rear, r = -1.3, 1.36, .353
    arch = .398          # opening radius
    flare = (.040, .050) # how far the arches stand out, front and rear
    flare_to = (.70, .74)
    sill = .175

    def wheel(self, z, y, axle):
        """Distance from an axle, dropping straight down below its centre."""
        return np.hypot(z - axle, np.maximum(y - self.r, 0))

    def flares(self, z, y):
        out = 0
        for axle, h, to in zip((self.front, self.rear), self.flare, self.flare_to):
            out = out + h * (1 - step(self.wheel(z, y, axle), self.arch + .035, to))
        return out

    # fillets
    def edge_top(self, P): return .055
    def edge_nose(self, P): return .12
    def edge_tail(self, P): return .10
    def edge_roof(self, P): return .06
    def edge_pillar(self, P): return .055
    def edge_hatch(self, P): return .07
    def haunch(self, P): return .004 + .10 * step(P[:, 2], 1.0, 1.55)

    def tub(self, P):
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
        s = height(self.side, z, y, x)
        t = height(self.top, x, z, y)
        n = -height(self.nose, x, y, z)
        r = height(self.tail, x, y, z)
        return both(both(both(s, n, self.edge_nose(P)), r, self.edge_tail(P)), t, self.edge_top(P))

    def cabin(self, P):
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
        s = height(self.glass, z, y, x)
        t = height(self.roof, x, z, y)
        w = -height(self.screen, x, y, z)
        h = height(self.hatch, x, y, z)
        return both(both(both(s, w, self.edge_pillar(P)), h, self.edge_hatch(P)), t, self.edge_roof(P))

    def shell(self, P):
        return either(self.tub(P), self.cabin(P), self.haunch(P))

    # ---- building: every method named do_* makes some parts ---------------
    def names(self):
        return [k[3:] for k in type(self).__dict__ if k.startswith('do_')]

    def build(self, only=None):
        todo = [n for n in self.names() if not only or n in only]
        with ProcessPoolExecutor(min(12, len(todo)), mp_context=get_context('fork')) as pool:
            jobs = [(n, pool.submit(_make, self, n)) for n in todo]
            return [part for n, job in jobs for part in job.result()]

    def on(self, patch, Q, lift=0.):
        """Points on a patch at the given parameters, raised by lift, and their normals."""
        P, _ = patch.at(np.asarray(Q, float))
        N = normals(patch.d, P)
        return P + N * np.reshape(lift, (-1, 1)), N

    # ---- what the game asks of a body ------------------------------------
    leave_out = {0: (), 1: ('wipers',), 2: ('wipers', 'backing', 'under', 'handles')}

    def ray(self, O, D, far, d=None):
        O, D = np.broadcast_arrays(np.asarray(O, float), np.asarray(D, float))
        P, bad = cast(d or self.shell, O.reshape(-1, 3).copy(), D.reshape(-1, 3).copy(), far)
        return P

    def eaves(self, z):
        """Height of the edge between the side of the cabin and its roof."""
        return self._roof(z) - self._crown(.66) - .036

    def corner(self, v, tail):
        """Where the side of the cabin meets a screen, at share v of its height."""
        z = np.full_like(v, 1.9 if tail else -.5)
        for _ in range(40):
            y = self.belt(z) + .004 + v * (self.eaves(z) - self.belt(z) - .004)
            x = self.glass(z, y)
            z = .5 * z + .5 * (self.hatch(x, y) if tail else self.screen(x, y))
        return z

    def house(self):
        """The cabin as tables: shares along and up, then x, y, z (src/coachwork-body.ts)."""
        nu, nv, nx = 41, 21, 17
        v = np.linspace(0, 1, nv)
        zA, zD = self.corner(v, False), self.corner(v, True)
        U, V = np.meshgrid(np.linspace(0, 1, nu), v, indexing='ij')
        z = zA + (zD - zA) * U
        y = self.belt(z) + .004 + V * (self.eaves(z) - self.belt(z) - .004)
        side = self.ray(np.stack([0 * z, y, z], -1), (1, 0, 0), 1.3, self.cabin).reshape(nu, nv, 3)
        out = {'side': side}
        X = np.linspace(0, 1, nx)
        for name, edge, way in (('front', side[0], -1.), ('back', side[-1], 1.)):
            w, yc = edge[:, 0], edge[:, 1]
            x = X[:, None] * w
            rise = (self._roof(edge[-1, 2]) - self._crown(0) - .055 - yc[-1]) * v ** 2
            y = yc + (1 - X[:, None] ** 2) * rise
            start = .35 if way < 0 else 1.0
            # The cabin alone: the bonnet and the lid of the boot stand in front of its foot.
            out[name] = self.ray(np.stack([x, y, np.full_like(x, start)], -1), (0, 0, way), 1.9, self.cabin).reshape(nx, nv, 3)
        u = np.linspace(0, 1, nu)
        w, zc = side[:, -1, 0], side[:, -1, 2]
        x = X[:, None] * w
        z = zc + (2 * u - 1) * (1 - X[:, None] ** 2) * .06
        out['roof'] = self.ray(np.stack([x, np.full_like(x, 1.0), z], -1), (0, 1, 0), .9).reshape(nx, nu, 3)
        zs = np.linspace(-1.3, 2.3, 61)
        out['sill'] = np.stack([zs, self.belt(zs) + .004], 1)
        # The windows and the two screens as shares of those faces.
        def share(z, y):
            v1 = (y - self.belt(z) - .004) / (self.eaves(z) - self.belt(z) - .004)
            a, d = np.interp(v1, v, zA), np.interp(v1, v, zD)
            return np.stack([(z - a) / (d - a), v1], -1)
        rows = []
        line = np.linspace(-.8, 1.9, 1600)
        for t in np.linspace(0, 1, 13):
            y = 1.012 + t * .352
            zf, zr = -.5, 1.4
            for _ in range(3):
                h = lambda z: self.low_light(z) * (1 - t) + self.high_light(z) * t
                inside = line[self.r_light(np.stack([line, h(line)], 1)) < -.017]
                zf, zr = inside.min(), inside.max()
            z = zf + (zr - zf) * np.linspace(0, 1, 25)
            rows.append(share(z, h(z)))
        out['window'] = np.array(rows).transpose(1, 0, 2)
        for name in ('front', 'back'):
            face = out[name]
            grid = []
            for a in np.linspace(0, 1, 9):
                col = []
                for t in np.linspace(0, 1, 9):
                    vv = (.055 + .87 * t) if name == 'front' else (.085 + .80 * t)
                    P = np.array([[np.interp(vv, v, face[-1, :, k]) for k in range(3)]])
                    half = float(np.abs(P[0, 0]) + self.hem_at(P)) - .030
                    col.append([a * half / np.interp(vv, v, face[-1, :, 0]), vv])
                grid.append(col)
            out['pane ' + name] = np.array(grid)
        # The lid, the nose and the tail, to stand things on.
        xs, zs, ys = np.linspace(0, .84, 15), np.linspace(-2.06, -.72, 29), np.linspace(.18, .98, 33)
        A, B = np.meshgrid(xs, zs, indexing='ij')
        out['lid'] = self.ray(np.stack([A, np.full_like(A, .5), B], -1), (0, 1, 0), 1.0).reshape(15, 29, 3)
        A, B = np.meshgrid(np.linspace(0, .86, 18), ys, indexing='ij')
        out['nose'] = self.ray(np.stack([A, B, np.full_like(A, -1.2)], -1), (0, 0, -1), 1.4).reshape(18, 33, 3)
        out['tail'] = self.ray(np.stack([A, B, np.full_like(A, 1.2)], -1), (0, 0, 1), 1.4).reshape(18, 33, 3)
        return out

    # ---- patches: parameters are roughly metres along the surface --------
    def flank(self, d, lo=.12):
        """(z, a): a section fan, a = angle, from the sill up over the shoulder."""
        def ray(Q):
            z, a = Q[:, 0], Q[:, 1]
            O = np.stack([np.full_like(z, .40), np.full_like(z, .60), z], 1)
            D = np.stack([np.cos(a), np.sin(a), 0 * a], 1)
            return O, D, 1.2
        return Patch(d, ray, flip=True)

    def wall(self, d, x0=0.):
        """(z, y): straight out sideways."""
        def ray(Q):
            z, y = Q[:, 0], Q[:, 1]
            O = np.stack([np.full_like(z, x0), y, z], 1)
            return O, np.broadcast_to([1., 0, 0], O.shape), 1.4
        return Patch(d, ray, flip=True)

    def lid(self, d, y0=.5):
        """(x, z): straight up."""
        def ray(Q):
            O = np.stack([Q[:, 0], np.full(len(Q), y0), Q[:, 1]], 1)
            return O, np.broadcast_to([0, 1., 0], O.shape), 1.4
        return Patch(d, ray, flip=True)

    def end(self, d, sign, z0, x0=.35):
        """(q, y): around a bumper. q runs from the centre plane, straight
        ahead as far as x0, then turning about (x0, z0) to face sideways."""
        def ray(Q):
            q, y = Q[:, 0], Q[:, 1]
            a = np.maximum(q - x0, 0) / .62
            O = np.stack([np.minimum(q, x0), y, np.full_like(q, z0)], 1)
            D = np.stack([np.sin(a), 0 * a, sign * np.cos(a)], 1)
            return O, D, 1.9
        return Patch(d, ray, flip=sign > 0)

    def pane(self, d, low, high, depth=.45):
        """(x, t): square to a raked pane from low to high, both (z, y)."""
        low, high = np.asarray(low, float), np.asarray(high, float)
        e = high - low
        n = np.array([-e[1], e[0]]) / np.hypot(*e)
        n = n if n[1] > 0 else -n

        def ray(Q):
            c = low + e * Q[:, 1:2] - n * depth
            O = np.stack([Q[:, 0], c[:, 1], c[:, 0]], 1)
            return O, np.broadcast_to([0, n[1], n[0]], O.shape), depth + .35
        return Patch(d, ray)
