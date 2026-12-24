"""Tyres and rims for everything that ploughs, pulls or carries hay.

    blender -b --factory-startup -P farm.py -- public/cars/farm.car [--quick] [--only "massey rear"]

A tyre is stored as one pitch of its lugs; src/farm-wheel.ts lays the pitches
round. Rims are whole. Every wheel stands with its axle along x, its outer side
towards +x, and is measured in metres.
"""
import os, sys, time
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..', 'fleet')]
import kit
import machine
from kit import *
from machine import Machine, shine, pack
import bake as fleet

machine.OWN += ['tyre', 'rim', 'swept']
X = V(1, 0, 0)

# Radius and width, and the look of the rim: how many nuts, how deep its dish lies.
WHEELS = {
    'massey rear': (.92, .55), 'massey front': (.52, .33), 'rally front': (.615, .33),
    'rod rear': (.76, .69), 'rod front': (.405, .44), 'super rear': (1.01, .69), 'super front': (.39, .21),
    'max rear': (.86, .69), 'max front': (.49, .44),
}
# Rims that are another one made larger or smaller.
CAST = {'rally front': 'massey front', 'super rear': 'massey rear', 'super front': 'massey front', 'max rear': 'rod rear', 'max front': 'rod front'}
# Pitches, height, width at the tip and at the foot (metres on a tyre of .92), sweep in radians.
TREADS = {'standard': (20, .072, .064, .112, .285), 'gravel': (17, .058, .112, .158, .235)}
PARTS = ['wall', 'lug', 'word']
RIM = ['gutter', 'dish', 'bright', 'nut', 'accent', 'iron', 'dark', 'letter']


def catmull(P, n):
    P = np.asarray(P, float)
    Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    L = np.r_[0, np.cumsum(np.hypot(*np.diff(P[:, :2], axis=0).T) + 1e-9)]
    s = np.linspace(0, L[-1], n)
    i = np.clip(np.searchsorted(L, s, side='right') - 1, 0, len(P) - 2)
    t = ((s - L[i]) / (L[i + 1] - L[i]))[:, None]
    a, b, c, d = Q[i], Q[i + 1], Q[i + 2], Q[i + 3]
    return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)


def casing(tread):
    """Half the section of a tyre: half widths, radii. From the bead to the middle of the tread."""
    deep = 0 if tread in ('slick', 'rib') else TREADS[tread][1] / .92
    crown = 1 - deep
    return np.array([(.80, .474), (.885, .492), (.945, .555), (.972, .640), (.968, .730), (.945, .800), (.905, min(.862, crown - .030)),
                     (.835, crown - .014), (.70, crown - .006), (.40, crown - .001), (0, crown)]) if deep else np.array(
        [(.80, .474), (.885, .492), (.945, .555), (.978, .650), (.992, .760), (.985, .860), (.955, .930), (.900, .970), (.80, .986), (.45, .997), (0, 1.)])


def ribs(r):
    """Moulded rings on the side wall, in metres."""
    bump = lambda c, w, h: h * step(w - np.abs(r - c), 0, w * .6)
    return bump(.530, .016, .0060) + bump(.578, .004, .0022) + bump(.592, .004, .0022) + bump(.790, .005, .0028) + bump(.806, .005, .0028)


def tyre(m, name, tread):
    R, w = WHEELS[name]
    h, k = w / 2, R / .92
    half = casing(tread)
    lugs = tread in TREADS
    N, high, tip, foot, sweep = TREADS[tread] if lugs else (24, 0, 0, 0, 0)
    if name.endswith('front') and lugs:
        N = {20: 18, 17: 15}[N]
    pitch = tau / N
    P = catmull(half, 34)
    sec = np.vstack([P, (P * [-1, 1])[::-1][1:]])
    r = sec[:, 1]
    x = sec[:, 0] * h + np.sign(sec[:, 0]) * ribs(r) * k * (np.abs(sec[:, 0]) > .85)
    n = 7
    a = np.linspace(0, pitch, n + 1)
    A, J = np.meshgrid(a, np.arange(len(sec)), indexing='ij')
    rr = r[J] * R
    if lugs:
        # Mud has dried between the lugs. It repeats with them, so the pitches still join.
        u = A / pitch * tau
        lump = .5 + .5 * np.sin(u + 9 * x[J] / h + 1.2) * np.cos(2 * u - 7 * x[J] / h) + .25 * np.sin(3 * u + 17 * x[J] / h)
        rr = rr + .012 * k * np.clip(lump, 0, 1.2) * step(1 - np.abs(sec[J, 0]), .08, .2) * (np.abs(sec[J, 0]) < .92)
    Q = np.stack([x[J], rr * np.cos(A), rr * np.sin(A)], 2).reshape(-1, 3)
    F = quads(len(sec) - 1, n)
    c = smooth(Q, F, None)
    if (c.N * np.stack([c.P[:, 0] * 0, c.P[:, 1], c.P[:, 2]], 1)).sum() < 0:
        c = c.flipped()
    # The first and last column meet round the wheel: give both the mean of their normals.
    g = c.N.reshape(n + 1, len(sec), 3)
    s_, c_ = np.sin(pitch), np.cos(pitch)
    back = np.stack([g[-1][:, 0], g[-1][:, 1] * c_ + g[-1][:, 2] * s_, -g[-1][:, 1] * s_ + g[-1][:, 2] * c_], 1)
    mean = unit(g[0] + back)
    g[0] = mean
    g[-1] = np.stack([mean[:, 0], mean[:, 1] * c_ - mean[:, 2] * s_, mean[:, 1] * s_ + mean[:, 2] * c_], 1)
    c.N = g.reshape(-1, 3)
    c.uv = np.stack([np.zeros(len(c.P)), np.tile(step(sec[:, 1], half[6][1] - .02, half[7][1]), n + 1)], 1)
    c = c.wound()
    out = [c]
    if lugs:
        out += [lug(R, h, k, half, g_, a0, high, tip, foot, sweep) for g_, a0 in ((1, .25 * pitch), (-1, .75 * pitch))]
    return join(out), N


def lug(R, h, k, half, side, a0, high, tip, foot, sweep):
    """One bar from the middle of the tread over the shoulder and down the wall."""
    crown = 1 - high / .92
    # Along it: half width, what it stands on, how far it reaches, how wide it is there.
    q = np.array([
        (-.075, crown, crown - .004, .50), (-.055, crown, crown + .30 * (1 - crown), .60), (-.040, crown, 1 - .006, .74), (.02, crown, 1, .90), (.14, crown, .9995, 1.), (.30, crown - .001, .998, 1.),
        (.46, crown - .002, .9955, 1.), (.62, crown - .005, .992, 1.02), (.76, crown - .010, .987, 1.05), (.865, crown - .020, .981, 1.08), (.925, .872, .969, 1.08), (.965, .850, .946, 1.06),
        (.985, .832, .915, 1.02), (.992, .812, .880, .97), (.985, .792, .842, .90), (.972, .775, .805, .80), (.966, .762, .775, .66)])
    # Finer along the bend.
    q = catmull(q, 24) if kit.LEVEL == 0 else q
    across = np.array([(-.50, 0), (-.435, .05), (-.385, .24), (-.345, .62), (-.318, .90), (-.285, .985), (-.23, 1.), (0, 1.004), (.23, 1.), (.285, .985), (.318, .90), (.345, .62), (.385, .24), (.435, .05), (.50, 0)])
    U, W = np.meshgrid(np.arange(len(q)), np.arange(len(across)), indexing='ij')
    x, lo, hi, fat = q[U].transpose(2, 0, 1)
    v, H = across[W].transpose(2, 0, 1)
    base = np.interp(np.abs(x), half[::-1][:, 0], half[::-1][:, 1])
    lo = np.where(x < .93, np.minimum(lo, base), lo)
    r = (lo - .004) + (hi - lo + .004) * H
    # Down the wall it also stands out sideways, less where it is lower.
    wall = np.interp(r.ravel(), half[:7, 1], half[:7, 0]).reshape(r.shape)
    xx = np.where(x > .90, np.minimum(x, wall - .004 + (x - wall + .004) * np.clip(H * 1.25, 0, 1)), x)
    ang = sweep * (1.22 * np.clip(x, -.1, 2) - .30 * np.clip(x, 0, 2) ** 2)
    # Its width is measured square to it, and it stands at some 45 degrees.
    t_, f_ = tip / .92 / .72 / 2, foot / .92 / .72 / 2
    a = a0 + ang - .5 * sweep + np.sign(v) * fat * np.interp(np.abs(v), [0, .285, .345, .385, .435, .5], [0, t_, t_ * 1.10, t_ + .42 * (f_ - t_), t_ + .74 * (f_ - t_), f_])
    P = np.stack([side * xx * h, r * R * np.cos(a), r * R * np.sin(a)], 2).reshape(-1, 3)
    F = quads(len(across) - 1, len(q) - 1)
    m = smooth(P, F, 34)
    mid = V(0, np.cos(a0), np.sin(a0)) * R * .9
    if (m.N * (m.P - mid) * [.2, 1, 1]).sum() < 0:
        m = m.flipped()
    # Which vertex came from where: smooth() splits corners, so look the height up again.
    rho = np.hypot(m.P[:, 1], m.P[:, 2]) / R
    ax = np.abs(m.P[:, 0]) / h
    lo_ = np.interp(ax, half[::-1][:, 0], half[::-1][:, 1])
    H_ = np.clip((rho - lo_) / np.maximum(1 - lo_, .02), 0, 1)
    # Which flank it is on: at speed the two part, and the bar smears.
    an = np.arctan2(m.P[:, 2], m.P[:, 1])
    mids = np.array([(abs(x_), a0 + sweep * (1.22 * np.clip(x_, -.1, 2) - .30 * np.clip(x_, 0, 2) ** 2) - .5 * sweep) for x_ in np.linspace(-.075, 1, 60)])
    on = side * m.P[:, 0] / h
    middle = np.interp(on, np.linspace(-.075, 1, 60), mids[:, 1])
    m.uv = np.stack([1 + .45 * np.clip(((an - middle + np.pi) % tau - np.pi) / f_, -1, 1), H_], 1)
    return m


def words(name, tread, hand=1):
    """What stands on the side wall. src/farm-wheel.ts turns it round for a wheel that is mirrored."""
    R, w = WHEELS[name]
    half, h, k = casing(tread), w / 2, R / .92
    face = lambda r: np.interp(r, half[:7, 1], half[:7, 0]) * h + ribs(r) * k
    out = []

    def ring(text, middle, high, rc, space):
        def frame(a, b, t):
            r = rc * R + b
            ang = middle - hand * a / (rc * R)
            return np.stack([face(r / R) + t, r * np.cos(ang), r * np.sin(ang)], 1)
        m = letters(text, high * k, frame, .0055 * k, 0, 'barlow-condensed/files/barlow-condensed-latin-800-normal.woff', space, .5, 1)
        m.uv = np.tile([2., 1.], (len(m.P), 1))
        return m
    for i in range(2):
        out.append(ring('INGJALDSSANDUR', i * np.pi, .070, .690, 1.25))
    size = '%d-%d' % (round(w * 39.37 * .92), round(R * 2 * .474 * 39.37))
    for i in range(2):
        out.append(ring('SANDUR GRIP  ' + size, np.pi / 2 + i * np.pi, .034, .655, 1.35))
    return join(out)


# ---- rims ---------------------------------------------------------------

def code(m, kind, extra=None):
    """The part goes where the wear was; the wear moves over."""
    m.uv = np.stack([np.full(len(m.P), RIM.index(kind) + .04) + np.clip(m.uv[:, 0], 0, 1) * .9, np.zeros(len(m.P)) if extra is None else np.broadcast_to(extra, len(m.P))], 1)
    return m


def gutter(R, h):
    """The channel the tyre sits in, seen from both sides, with its rolled lip."""
    q = np.array([(-.80, .505), (-.845, .500), (-.850, .484), (-.80, .470), (-.62, .452), (-.30, .432), (.10, .428), (.42, .438), (.70, .458), (.80, .470), (.868, .482), (.885, .488),
                  (.900, .497), (.892, .508), (.872, .510)]) * [h, R]
    q = catmull(q, 26)
    m = turn(q, (0, 0, 0), X, 72, 50, open_=True)
    mid = (m.N[:, 1:] * m.P[:, 1:]).sum()
    if mid > 0:
        m = m.flipped()
    m.uv[:, 0] = np.where(m.P[:, 0] > .84 * h, .55, .05)
    return m


def nuts(n, r, x, size, start=0.):
    out = []
    for i in range(n):
        a = start + tau * i / n
        p = V(x, r * np.cos(a), r * np.sin(a))
        out.append(bolt(p, X, size, True, a))
        out.append(rod(p, p + [size * 1.15, 0, 0], size * .46, 8, wear=.4))
    return join(out)


def rim(name, style):
    """Returns what stays the same however fast it turns, what blurs, and the dish it blurs into."""
    R, w = WHEELS[name]
    h, k = w / 2, R / .92
    rear = name.endswith('rear')
    res = .0060 * max(k, .62)
    n = 8 if rear else 6
    ang = lambda i, m=n, s=0.: (V(0, np.cos(tau * (i + s) / m), np.sin(tau * (i + s) / m)))
    deep = min(h, .55 * R) / h                    # wide wheels do not get longer hubs
    Xh = lambda f: h - (1 - f) * h * 1.0 * deep if f > 0 else f * h
    still, turning = [code(gutter(R, h), 'gutter')], []
    hub_r = .118 * R
    if style == 'stock':
        # A pressed dish, bolted to eight lugs in the gutter. It curls over at the holes.
        c = Casting(res, .085)
        c.add(lathed(rounded([(Xh(.30), .428 * R), (Xh(.42), .428 * R), (Xh(.50), .375 * R), (Xh(.665), .275 * R), (Xh(.70), .235 * R), (Xh(.70), .05 * R), (Xh(.66), .05 * R), (Xh(.645), .235 * R), (Xh(.60), .262 * R), (Xh(.45), .360 * R)][::-1], .010 * k, 3), (0, 0, 0), X), .004)
        for i in range(8):
            o, t = ang(i, 8, .5), ang(i + 2, 8, .5)
            mid = o * .335 * R + V(Xh(.58), 0, 0)
            axis = unit(V(1, 0, 0) * .85 + o * .5)
            c.cut(slab(rounded(np.array([(-.052, -.030), (.052, -.030), (.066, .034), (-.066, .034)]) * R, .026 * R, 5), mid, t, unit(np.cross(axis, t)) * (1 if np.cross(axis, t) @ o > 0 else -1), -.09, .09, .002), .012 * k)
        turning.append(code(c.mesh(1.1), 'dish'))
        lugs = []
        for i in range(8):
            o = ang(i, 8)
            t = np.cross(X, o)
            f = np.stack([X, o, t], 1)
            lugs.append(box(o * .418 * R + V(Xh(.455), 0, 0), (.055 * k, .030 * k, .072 * k), .006 * k, 2, f))
        turning.append(code(join(lugs), 'dish'))
        turning.append(code(join([bolt(ang(i, 8) * .398 * R + V(Xh(.475), 0, 0), unit(V(.9, 0, 0) + ang(i, 8) * .45), .0190 * k) for i in range(8)]), 'nut'))
        if rear:
            # Cast iron rings, so she does not spin all day.
            c = Casting(res, .08)
            c.add(lathed(rounded([(Xh(.70), .205 * R), (Xh(.70), .262 * R), (Xh(.76), .272 * R), (Xh(.905), .262 * R), (Xh(.915), .250 * R), (Xh(.915), .214 * R), (Xh(.90), .205 * R)], .012 * k, 4), (0, 0, 0), X), .004)
            for i in range(4):
                o = ang(i, 4, .5)
                c.cut(slab(rounded(np.array([(-.030, -.012), (.030, -.012), (.030, .012), (-.030, .012)]) * R, .011 * R, 4), o * .234 * R + V(Xh(.92), 0, 0), np.cross(X, o), o, -.022, .022, .002), .006)
            still.append(code(c.mesh(1.4), 'iron'))
            turning.append(code(join([bolt(ang(i, 4) * .236 * R + V(Xh(.915), 0, 0), X, .0165 * k) for i in range(4)]), 'nut'))
        seat, nut_r = Xh(.70), .165 * R
    elif style == 'mesh':
        # Cast: sixteen webs that cross, each pair meeting at a nut.
        c = Casting(res, .11)
        c.add(lathed(rounded([(Xh(.32), .430 * R), (Xh(.62), .432 * R), (Xh(.66), .405 * R), (Xh(.60), .392 * R), (Xh(.34), .398 * R)], .008 * k, 3), (0, 0, 0), X), .006)
        c.add(drum((Xh(.50), 0, 0), (Xh(.74), 0, 0), .222 * R, .212 * R, .012 * k), .006)
        for i in range(8):
            for s in (-1, 1):
                a, b = tau * i / 8, tau * i / 8 + s * .56
                p, q = V(Xh(.70 + .012 * s), np.cos(a) * .19 * R, np.sin(a) * .19 * R), V(Xh(.60 + .012 * s), np.cos(b) * .408 * R, np.sin(b) * .408 * R)
                d = unit(q - p)
                t = unit(np.cross(d, X))
                L = np.linalg.norm(q - p)
                c.add(slab([(0, -.030 * R), (L, -.021 * R), (L, .021 * R), (0, .030 * R)], p, d, t, *((-.052 * k, .0) if np.cross(d, t)[0] > 0 else (.0, .052 * k)), .008 * k), .016 * k)
        turning.append(code(c.mesh(1.2), 'dish'))
        seat, nut_r = Xh(.74), .165 * R
    else:
        # A flat plate with a ring of round holes, their edges rolled inwards.
        c = Casting(res, .085)
        c.add(lathed(rounded([(Xh(.42), .430 * R), (Xh(.62), .430 * R), (Xh(.745), .388 * R), (Xh(.76), .360 * R), (Xh(.76), .05 * R), (Xh(.725), .05 * R), (Xh(.725), .355 * R), (Xh(.60), .412 * R), (Xh(.42), .412 * R)][::-1], .008 * k, 3), (0, 0, 0), X), .004)
        for i in range(12):
            o = ang(i, 12) * .300 * R
            c.cut(drum(o + V(Xh(.5), 0, 0), o + V(Xh(1.), 0, 0), .044 * R), .010 * k)
        turning.append(code(c.mesh(1.), 'dish'))
        if kit.LEVEL == 0:
            turning.append(code(join([turn([(-.018 * k, .0435 * R), (.001 * k, .0475 * R), (.004 * k, .0510 * R), (.0, .0530 * R)], ang(i, 12) * .300 * R + V(Xh(.76), 0, 0), X, 20, 60, open_=False) for i in range(12)]), 'bright'))
        seat, nut_r = Xh(.76), .165 * R
    # Hub: a flange, the nuts, a turned cap with a coloured heart.
    still.append(code(turn([(seat - .03, .02), (seat - .03, .214 * R), (seat + .004 * k, .214 * R), (seat + .008 * k, .208 * R), (seat + .008 * k, .02)], (0, 0, 0), X, 48), 'bright' if style != 'stock' else 'dish'))
    turning.append(code(nuts(n, nut_r, seat + .008 * k, .0245 * k * (1 if rear else 1.25), tau / n / 2), 'nut'))
    top = min(h * 1.02, seat + .30 * h * deep + .02)
    still.append(code(turn([(seat, hub_r * 1.10), (seat + .012 * k, hub_r * 1.08), (seat + .02 * k, hub_r * .98), (top - .022 * k, hub_r * .90), (top - .008 * k, hub_r * .82), (top - .004 * k, hub_r * .70)], (0, 0, 0), X, 40, 40), 'accent'))
    still.append(code(turn([(top - .004 * k, hub_r * .70), (top + .002 * k, hub_r * .66), (top + .008 * k, hub_r * .50), (top + .010 * k, 0)], (0, 0, 0), X, 32, 40), 'bright'))
    still.append(code(rod((top + .008 * k, 0, 0), (top + .022 * k, 0, 0), .008 * k, 8), 'nut'))
    # The pinstripe on the rim, and the dark behind it all.
    still.append(code(turn(np.array([(.80, .4695), (.845, .4785), (.868, .4818)]) * [h, R] + [(.0030, -.0015)], (0, 0, 0), X, 72, 60, open_=True), 'accent'))
    still.append(code(turn([(-.30 * h, .0), (-.30 * h, .428 * R)], (0, 0, 0), X, 32), 'dark'))

    # What the dish turns into once it cannot be followed: a turned surface, and how much of the way round is metal.
    solid = join(turning)
    rows = np.linspace(.12, .428, 24) * R
    count = 96
    front = np.full((len(rows), count), np.nan)
    T, Pt = solid.F, solid.P
    rad, an = np.hypot(Pt[:, 1], Pt[:, 2]), np.arctan2(Pt[:, 2], Pt[:, 1])
    # Rays along the axle on to every triangle, by barycentric coordinates in y and z.
    for j, r0 in enumerate(rows):
        th = np.arange(count) * tau / count
        q = np.stack([np.cos(th), np.sin(th)], 1) * r0
        near = (rad[T].min(1) < r0 + .03) & (rad[T].max(1) > r0 - .03)
        a, b, c_ = Pt[T[near, 0]], Pt[T[near, 1]], Pt[T[near, 2]]
        d = (b[:, 1] - a[:, 1]) * (c_[:, 2] - a[:, 2]) - (c_[:, 1] - a[:, 1]) * (b[:, 2] - a[:, 2])
        ok = np.abs(d) > 1e-12
        a, b, c_, d = a[ok], b[ok], c_[ok], d[ok]
        for i, (y, z) in enumerate(q):
            u = ((y - a[:, 1]) * (c_[:, 2] - a[:, 2]) - (c_[:, 1] - a[:, 1]) * (z - a[:, 2])) / d
            v = ((b[:, 1] - a[:, 1]) * (z - a[:, 2]) - (y - a[:, 1]) * (b[:, 2] - a[:, 2])) / d
            hit = (u >= 0) & (v >= 0) & (u + v <= 1)
            if hit.any():
                front[j, i] = (a[hit, 0] + u[hit] * (b[hit, 0] - a[hit, 0]) + v[hit] * (c_[hit, 0] - a[hit, 0])).max()
    share = np.isfinite(front).mean(1)
    x = np.array([np.nanmedian(f) if np.isfinite(f).any() else np.nan for f in front])
    good = np.isfinite(x)
    x = np.interp(rows, rows[good], x[good])
    m = turn(np.stack([x + .002 * k, rows], 1), (0, 0, 0), X, 64, 60)
    if m.N[:, 0].sum() < 0:
        m = m.flipped()
    rho = np.hypot(m.P[:, 1], m.P[:, 2])
    m.uv = np.stack([np.full(len(m.P), RIM.index('dish') + .04), np.interp(rho, rows, share)], 1)
    return join(still), solid, m


def main():
    args = sys.argv[sys.argv.index('--') + 1:]
    path, quick = args[0], '--quick' in args
    only = args[args.index('--only') + 1] if '--only' in args else None
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    t = time.time()
    f = fleet.File()
    copies, wheels = [], {}
    for name, (R, w) in WHEELS.items():
        if only and name != only:
            continue
        wheels[name] = {'r': R, 'w': w, 'pitches': {}, 'rim': CAST.get(name, name)}
        rims = {}
        for style in ('stock', 'mesh', 'rally') if CAST.get(name, name) == name else ():
            still, turning, swept = rim(name, style)
            rims[style] = still, turning
            m = Machine()
            m.add('still', 'rim', still, option=name + ' ' + style)
            m.add('turning', 'rim', turning, option=name + ' ' + style + '~turning')
            ring, N = tyre(m, name, 'standard')
            ghosts = [dict(label='tyre', mat='rubber', m=round_(ring, N), side=False, option='', ghost=True)]
            shine(m.parts + ghosts, 16 if quick else 96, False, .30 * R)
            swept.ao = np.interp(np.hypot(swept.P[:, 1], swept.P[:, 2]), [.12 * R, .40 * R, .43 * R], [.95, .8, .45])
            m.add('swept', 'swept', swept, option=name + ' ' + style + '~swept')
            copies += pack(f, m.parts)[0]
        # The drag tractors steer on ribs or slicks, and nobody else has ribs (src/farm-wheel.ts).
        for tread in ('slick', 'rib') if name in ('rod front', 'super front', 'max front') else ('standard', 'gravel', 'slick'):
            m = Machine()
            ring, N = tyre(m, name, tread)
            wheels[name]['pitches'][tread] = N
            m.add('tyre', 'tyre', ring, option=name + ' ' + tread)
            others = round_(ring, N, 1)
            ghosts = [dict(label='others', mat='rubber', m=o, side=False, option='', ghost=True) for o in (others, *rims.get('stock', ()))]
            if tread in ('standard', 'slick'):
                m.add('word', 'tyre', words(name, tread), option=name + ' ' + tread + ' word')
            shine(m.parts + ghosts, 16 if quick else 96, False, .14 * R)
            copies += pack(f, m.parts)[0]
        print('%s %.0f s' % (name, time.time() - t))
    f.head['copies'] = [copies, copies[:1], copies[:1]]
    f.head['measure'] = {'wheels': wheels, 'parts': RIM}
    f.head['house'] = {}
    f.save(path)
    for e in copies:
        print(e.get('kit'), e['finish'], e['index']['n'] // 3)
    print(path, '%.2f MB' % (os.path.getsize(path) / 1e6), '%.0f s' % (time.time() - t))


def round_(m, n, first=0):
    """The pitch laid round the wheel."""
    out = []
    for i in range(first, n):
        a = i * tau / n
        R = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
        out.append(put(m, (0, 0, 0), R))
    return join(out)


if __name__ == '__main__':
    main()
