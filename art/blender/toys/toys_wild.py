"""What grows in the heath, a metre and a half of it at a time: lupins, buttercups, cotton grass, rows of mown hay and the reeds of a ditch.

Plants stand on their own feet and lean from there (K is how high up a corner
is). They are for the batch that shows both sides of everything.
"""
import numpy as np
from kit import Model, unit, tint

TILE = 1.6
GREEN, FRESH, STRAW = 0x5c8a34, 0x86b34a, 0xb7a662


def tone(m, a, b, at):
    """Colours of the last part, from a below to b above."""
    at = np.clip(np.asarray(at, float), 0, 1)[:, None]
    m.parts[-1]['T'] = tint(a) * (1 - at) + tint(b) * at


def finish(m, high):
    """How far up every corner is, and the shade that a thick growth keeps at its foot."""
    for p in m.parts:
        y = np.clip(p['P'][:, 1] / high, 0, 1)
        p['K'] = np.clip(.02 + y, 0, 1)
        p['A'] = np.clip(.30 + .85 * y, 0, 1)
    return m


def blade(m, foot, way, long, wide, arch, color, end, segs, surf='leaf', up=.7):
    """A ribbon that rises from its foot and arches over towards 'way'."""
    s = np.linspace(0, 1, segs + 1)
    way = unit(np.array([way[0], 0, way[1]]))
    lift = np.cos(arch * s * 1.2)
    out = np.sin(arch * s * 1.2)
    step = long / segs
    y = np.concatenate([[0], np.cumsum(lift[1:] * step)])
    r = np.concatenate([[0], np.cumsum(out[1:] * step)])
    c = np.asarray(foot, float) + way * r[:, None] + np.array([0, 1., 0]) * y[:, None]
    side = np.array([-way[2], 0, way[0]])
    w = wide * np.minimum(1, (1 - s) * 2.4 + .02) * (.55 + .45 * np.minimum(1, s * 5))
    P = np.concatenate([c - side * w[:, None], c + side * w[:, None]])
    k = np.arange(segs)
    F = np.concatenate([np.stack([k, k + segs + 1, k + 1], 1), np.stack([k + 1, k + segs + 1, k + segs + 2], 1)])
    N = unit(np.array([0, up, 0]) - way * .5)
    m.emit(P, np.tile(N, (len(P), 1)), np.concatenate([np.stack([0 * s, s * long], 1), np.stack([0 * s + wide * 2, s * long], 1)]) + foot[0], F, surf, color)
    tone(m, color, end, np.concatenate([s, s]))


def spots(r, n, gap):
    """Places in a tile that keep apart a little."""
    out = []
    for _ in range(n * 30):
        p = r.uniform(-TILE / 2, TILE / 2, 2)
        if all(np.hypot(*(p - q)) > gap for q in out):
            out.append(p)
        if len(out) == n:
            break
    return out


def lupin(level):
    m = Model(level, 71)
    m.ground, m.reach = -99., .3
    r = np.random.default_rng(71)
    for i, (x, z) in enumerate(spots(r, 11, .30)):
        h = r.uniform(.78, 1.22)
        low, top = [(0x4a3fc0, 0xb9b4f2), (0x6a48cf, 0xd8c6f6), (0x3f49c8, 0xa8b8f4), (0xc0549c, 0xf6d3e6)][0 if i % 11 < 5 else 1 if i % 11 < 8 else 2 if i % 11 < 10 else 3]
        with m.at(x, 0, z, yaw=r.uniform(0, 360), pitch=r.uniform(-9, 9), roll=r.uniform(-9, 9)):
            # A slim dark core, and whorl over whorl of small flowers that stand off it.
            m.lathe([(.026, h * .38), (.034, h * .5), (.022, h * .8), (.004, h * .98)], 'bloom', low, n={0: 7, 1: 8, 2: 9}[level], sharp=80)
            tone(m, [c * .55 for c in tint(low)], low, (m.parts[-1]['P'][:, 1] / h - .40) / .60)
            whorls, many, big = {0: (15, 9, 1.), 1: (9, 5, 1.55), 2: (4, 3, 2.7)}[level]
            P, N, F, C = [], [], [], []
            for k in range(whorls):
                t = (k + .3) / whorls
                q = np.interp(t, [0, .10, .5, 1], [.052, .080, .062, .012])
                for j in range(many):
                    b = (j + .5 * (k % 2) + .25 * r.random()) / many * 6.283
                    o, e = np.array([np.sin(b), 0, np.cos(b)]), np.array([np.cos(b), 0, -np.sin(b)])
                    c = np.array([0, h * (.40 + .59 * t), 0])
                    w, l = .021 * big * (1.15 - .6 * t), q * (.94 + .2 * r.random())
                    # Lower lip, hood: a flower is a small pouch.
                    a = c + o * l * .30 - [0, .012 * big, 0]
                    tip = c + o * l + [0, .020 * big, 0]
                    n0 = len(P)
                    P += [a, a + o * l * .45 - e * w + [0, .010 * big, 0], a + o * l * .45 + e * w + [0, .010 * big, 0], tip]
                    N += [unit(o + [0, .5, 0])] * 4
                    F += [(n0, n0 + 1, n0 + 2), (n0 + 1, n0 + 3, n0 + 2)] if level < 2 else [(n0 + 1, n0 + 3, n0 + 2)]
                    g = tint(low) * (1 - t) ** .8 + tint(top) * (1 - (1 - t) ** .8)
                    v = r.uniform(.72, 1.15)
                    C += [np.clip(g * v * .7, 0, 1), np.clip(g * v, 0, 1), np.clip(g * v, 0, 1), np.clip(g * v * .7 + tint(top) * .35, 0, 1)]
            m.emit(np.array(P), np.array(N), np.array(P)[:, :2], F, 'bloom', low)
            m.parts[-1]['T'] = np.array(C)
            if level < 2:
                blade(m, (0, 0, 0), (1, .2), h * .46, .012, .05, GREEN, GREEN, 1)
                for j in range(5 if level == 0 else 3):      # leaves like open hands
                    a, y = j * 2.4 + i, h * (.14 + .06 * j)
                    c = np.array([np.sin(a) * .13, y, np.cos(a) * .13])
                    n = 7 if level == 0 else 4
                    for q in range(n):
                        b = q / n * 6.283
                        d = np.array([np.sin(b), .22, np.cos(b)]) * (.15 if level == 0 else .19)
                        e = np.array([np.cos(b), 0, -np.sin(b)]) * (.022 if level == 0 else .05)
                        P = np.array([c, c + d * .55 - e, c + d * .55 + e, c + d])
                        m.emit(P, np.tile(unit(np.array([0, 1, 0]) + d), (4, 1)), P[:, [0, 2]] * 2, [(0, 1, 2), (1, 3, 2)], 'leaf', GREEN if q % 2 else FRESH)
            else:
                for b in (0, 2.1, 4.2):
                    d = np.array([np.sin(b), 0, np.cos(b)]) * .24
                    P = np.array([(0, .02, 0), (d[0], h * .34, d[2]), (d[0] * .2 + .16 * d[2], h * .42, d[2] * .2 - .16 * d[0])])
                    m.emit(P, np.tile([0, 1., 0], (3, 1)), P[:, [0, 2]], [(0, 1, 2)], 'leaf', GREEN)
    return finish(m, 1.2)


def buttercup(level):
    m = Model(level, 72)
    m.ground, m.reach = -99., .3
    r = np.random.default_rng(72)
    for i, (x, z) in enumerate(spots(r, {0: 44, 1: 34, 2: 24}[level], .13)):
        h, R = r.uniform(.30, .62), r.uniform(.062, .092) * (1 if level < 2 else 1.25)
        w = r.uniform(0, 6.28)
        lean = np.array([np.sin(w), np.cos(w)]) * r.uniform(.02, .12)
        c = np.array([x + lean[0], h, z + lean[1]])
        if level < 2:
            P = np.array([(x - .006, 0, z), (x + .006, 0, z), c])
            m.emit(P, np.tile([0, 1., 0], (3, 1)), P[:, :2], [(0, 1, 2)], 'leaf', GREEN)
        tip = unit(np.array([lean[0], .30, lean[1]]) + r.normal(0, .06, 3))
        a_ = unit(np.cross(tip, [0, 0, 1.])); b_ = np.cross(tip, a_)
        n = 5
        for k in range(n):                              # five petals make a cup
            t0, t1, t2 = (2 * np.pi * (k + q) / n for q in (.06, .5, .94))
            e = lambda t, q, up: c + (a_ * np.cos(t) + b_ * np.sin(t)) * R * q + tip * R * up
            if level == 0:
                P = np.array([c, e(t0, .62, .30), e(t0 + .25, 1, .62), e(t2 - .25, 1, .62), e(t2, .62, .30)])
                F = [(0, 1, 2), (0, 2, 3), (0, 3, 4)]
            elif level == 1:
                P = np.array([c, e(t0, 1, .5), e(t2, 1, .5)]); F = [(0, 1, 2)]
            else:
                if k > 1: break
                P = np.array([e(k * 3.14, 1, .3), e(k * 3.14 + 1.6, 1, .3), e(k * 3.14 + 3.14, 1, .3)]); F = [(0, 1, 2)]
            m.emit(P, np.tile(unit(tip + .2 * unit(P[1] - c + 1e-6)), (len(P), 1)), P[:, [0, 2]], F, 'bloom', 0xffd012)
            if level == 0:
                tone(m, 0xf0a800, 0xffd81e, [0, .6, 1, 1, .6])
        if level == 0:
            P = np.array([c + a_ * .014 + tip * .012, c - a_ * .007 + b_ * .012 + tip * .012, c - a_ * .007 - b_ * .012 + tip * .012])
            m.emit(P, np.tile(tip, (3, 1)), P[:, [0, 2]], [(0, 1, 2)], 'bloom', 0xb98a10)
    for x, z in spots(r, {0: 60, 1: 26, 2: 10}[level], .06):
        w = r.uniform(0, 6.28)
        blade(m, (x, 0, z), (np.sin(w), np.cos(w)), r.uniform(.16, .36), .010 if level == 0 else .02 if level == 1 else .05, r.uniform(.4, 1.2), GREEN, FRESH, 3 if level == 0 else 1)
    return finish(m, .62)


def cotton(level):
    m = Model(level, 73)
    m.ground, m.reach = -99., .3
    r = np.random.default_rng(73)
    for i, (x, z) in enumerate(spots(r, {0: 34, 1: 30, 2: 22}[level], .15)):
        h = r.uniform(.38, .74)
        lean = np.array([-.10, -.04]) + r.normal(0, .035, 2)
        if level < 2:
            P = np.array([(x - .005, 0, z), (x + .005, 0, z), (x + lean[0], h, z + lean[1])])
            m.emit(P, np.tile([0, 1., 0], (3, 1)), P[:, :2], [(0, 1, 2)], 'leaf', 0x8a9a4a)
        size = r.uniform(.85, 1.25) * (1 if level < 2 else 1.15)
        # The wool hangs a little and streams with the wind.
        with m.at(x + lean[0], h - .02, z + lean[1], yaw=r.uniform(-25, 25) + 67, pitch=0, roll=r.uniform(38, 66)):
            s = np.linspace(0, 1, {0: 6, 1: 4, 2: 3}[level])
            prof = [(size * (.046 if level == 0 else .036 if level == 1 else .050) * np.sin(np.pi * q ** .72) ** .7 * (1 + (.12 * np.sin(q * 31) if level == 0 else 0)) + .001, size * (.16 * q - .02)) for q in s]
            m.lathe(prof, 'bloom', 0xe6e3d6, n=7 if level == 0 else 12 if level == 1 else 15, sharp=80)
            tone(m, 0xb9b096, 0xf0eee4, np.linspace(0, 1, len(prof)).repeat(len(m.parts[-1]['P']) // len(prof)) * 1.6)
            if level < 2:
                for _ in range(26 if level == 0 else 15):
                    a, q = r.uniform(0, 6.28), r.uniform(.2, .95)
                    R = size * .064 * np.sin(np.pi * q ** .72) ** .7
                    c = np.array([R * np.sin(a), size * (.17 * q - .02), R * np.cos(a)])
                    o = unit(np.array([np.sin(a), r.uniform(.3, 1.6), np.cos(a)])) * size * r.uniform(.045, .095)
                    e = np.array([np.cos(a), 0, -np.sin(a)]) * (.007 if level == 0 else .012)
                    P = np.array([c - e, c + e, c + o])
                    m.emit(P, np.tile(unit(o), (3, 1)), P[:, :2], [(0, 1, 2)], 'bloom', 0xf2f0e8)
    for x, z in spots(r, {0: 60, 1: 26, 2: 10}[level], .06):
        w = r.uniform(0, 6.28)
        blade(m, (x, 0, z), (np.sin(w), np.cos(w)), r.uniform(.2, .45), .007 if level == 0 else .016 if level == 1 else .05, r.uniform(.3, .9), 0x7f8c3c, 0xa88d46, 3 if level == 0 else 1)
    return finish(m, .74)


def windrow(level):
    """A piece of a row of raked hay, along x."""
    m = Model(level, 74)
    m.ground, m.reach = -99., .4
    r = np.random.default_rng(74)
    nx, nz = {0: (16, 9), 1: (7, 5), 2: (3, 2)}[level]
    a, b = np.meshgrid(np.linspace(-1, 1, nx + 1), np.linspace(-1, 1, nz + 1))
    # Thrown together by a rake: lumps of every size, and no two alike.
    high = .27 * np.clip(1 - np.abs(b) ** 1.6, 0, 1) * (1 + .10 * np.sin(a * 5 + 2 * b) + .12 * np.sin(a * 11 - 3 * b) + .16 * np.sin(a * 19 + 9 * b) + r.uniform(-.16, .16, a.shape)) - .03
    P = np.stack([a * .92, high, b * (.52 + .08 * np.sin(a * 6) + .05 * np.sin(a * 13))], -1)
    N = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1))
    if N[..., 1].mean() < 0:
        N = -N
    i, j = np.meshgrid(np.arange(nx), np.arange(nz))
    k = (j * (nx + 1) + i).ravel()
    F = np.concatenate([np.stack([k, k + nx + 1, k + 1], 1), np.stack([k + 1, k + nx + 1, k + nx + 2], 1)])
    m.emit(P.reshape(-1, 3), unit(N.reshape(-1, 3)), P.reshape(-1, 3)[:, [2, 0]] * 1.3, F, 'leaf', 0x6b6650)
    m.parts[-1]['T'] = m.parts[-1]['T'] * (.50 + .75 * r.random(len(m.parts[-1]['T'])))[:, None]
    X, M = P.reshape(-1, 3), unit(N.reshape(-1, 3))
    for i in range({0: 620, 1: 300, 2: 64}[level]):
        q = r.integers(len(X))
        wisp = i % 4 == 0                                # whole wisps among the straws: they make the ragged edge that is seen from afar
        d = unit(M[q] * r.uniform(.1, .8) + r.normal(0, .7, 3)) * (r.uniform(.16, .30) if wisp else r.uniform(.10, .30))
        s = unit(np.cross(d, M[q] + .01)) * ({0: .022, 1: .034, 2: .06} if wisp else {0: .0055, 1: .013, 2: .035})[level]
        c = X[q] + r.normal(0, .03, 3) * [1, 0, 1]
        m.emit(np.array([c - s, c + s, c + d]), np.tile(unit(M[q] + [0, .5, 0]), (3, 1)), np.array([[0, 0], [.01, 0], [0, .2]]) + r.random() * 3, [(0, 1, 2)], 'leaf', [0x9a9170, 0x7c7c58, 0xa79d7e, 0x6c7450][r.integers(4)])
    return finish(m, .42)


def reed(level):
    m = Model(level, 75)
    m.ground, m.reach = -99., .3
    r = np.random.default_rng(75)
    for _ in range({0: 46, 1: 26, 2: 11}[level]):
        a, q = r.uniform(0, 6.28), .30 * np.sqrt(r.random())
        w = a + r.normal(0, .5)
        blade(m, (q * np.sin(a), 0, q * np.cos(a)), (np.sin(w), np.cos(w)), r.uniform(.6, 1.35), .010 if level == 0 else .017 if level == 1 else .04, r.uniform(.15, .95), 0x5a7a30, [0xa8a24c, 0x8fa545, 0xc0a860][r.integers(3)], {0: 5, 1: 3, 2: 1}[level])
    for _ in range({0: 9, 1: 6, 2: 0}[level]):
        a, q, h = r.uniform(0, 6.28), .22 * np.sqrt(r.random()), r.uniform(.95, 1.4)
        with m.at(q * np.sin(a), 0, q * np.cos(a), yaw=np.degrees(a), pitch=r.uniform(2, 13)):
            blade(m, (0, 0, 0), (1, 0), h, .013 if level == 0 else .020, .02, 0x7d8a3c, 0x9a8a4a, 1)
            m.lathe([(.004, h - .02), (.013, h + .02), (.015, h + .12), (.010, h + .17), (.002, h + .19)], 'leaf', 0x5b3a20, n=7 if level == 0 else 8, sharp=80)
    return finish(m, 1.3)


def powder(level):
    """Deep new snow, as the wind has laid it."""
    m = Model(level, 76)
    m.ground, m.reach = -99., .4
    n = {0: 14, 1: 7, 2: 3}[level]
    a, b = np.meshgrid(np.linspace(-1, 1, n + 1), np.linspace(-1, 1, n + 1))
    q = np.hypot(a, b)
    y = .36 * np.clip(1 - q ** 2.2, 0, 1) ** .8 * (1 + .16 * np.sin(a * 5 + 3 * b) + .10 * np.sin(b * 9 - 4 * a)) - .05 * (q > .95)
    P = np.stack([a * 1.15, y, b * 1.15], -1)
    N = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1))
    if N[..., 1].mean() < 0:
        N = -N
    i, j = np.meshgrid(np.arange(n), np.arange(n))
    k = (j * (n + 1) + i).ravel()
    F = np.concatenate([np.stack([k, k + n + 1, k + 1], 1), np.stack([k + 1, k + n + 1, k + n + 2], 1)])
    # The corners of the square lie in the ground.
    F = F[(q.ravel()[F] < 1.02).any(1)]
    m.emit(P.reshape(-1, 3), unit(N.reshape(-1, 3)), P.reshape(-1, 3)[:, [0, 2]], F, 'snow', 0xf3f7fc)
    finish(m, .4)
    m.parts[-1]['A'][:] = 1.
    return m


MODELS = {'powder': powder, 'lupin': lupin, 'buttercup': buttercup, 'cotton': cotton, 'windrow': windrow, 'reed': reed}
HOMES = {}
