"""A washing line between two larch poles, with a week of a family's clothes on it. Each piece hangs from its own middle at the line, so that it can fly away by itself."""
import numpy as np
from kit import Model, unit

SPAN = 10.


def hang(x):
    """How low the line hangs."""
    return -.16 * (1 - (2 * x / SPAN) ** 2)


def poles(level):
    m = Model(level, 61)
    m.ground = 0.
    n = {0: 16, 1: 8, 2: 5}[level]
    for s in (-1, 1):
        x = s * (SPAN / 2 + .05)
        lean = s * .05
        m.tube([(x, -.5, 0), (x + lean * .3, .8, .01), (x + lean, 2.02, 0), (x + lean * 1.2, 2.62, -.01)], [.072, .064, .056, .050], 'wood', 0x97897a, n=n, wear=.9)
        with m.at(x + lean * 1.1, 2.42, 0):
            m.box(0, 0, 0, .09, .09, 1.1, 'wood', 0xa09484, bevel=.01 if level < 2 else 0, wear=.8)
        if level == 0:
            for z in (-.4, 0, .4):
                m.tube([(x + lean * 1.1 - s * .05, 2.42, z), (x + lean * 1.1 - s * .10, 2.44, z), (x + lean * 1.1 - s * .11, 2.50, z)], .006, 'metal', 0x6f7779, n=6, wear=.8)
        m.tube([(x + lean * .9, 2.2, 0), (x + s * 1.25, .02, 0)], .006 if level < 2 else .012, 'cloth', 0xd8cfb8, n=5 if level == 0 else 3, caps=False)
        with m.at(x + s * 1.27, .06, 0, roll=s * 20):
            m.box(0, 0, 0, .05, .34, .05, 'wood', 0x9a8a72, bevel=0, wear=.9)
    for z in ((-.4, .4) if level < 2 else (.0,)):
        t = np.linspace(-SPAN / 2, SPAN / 2, {0: 33, 1: 13, 2: 7}[level])
        m.tube([(x, 2.42 + hang(x) + (0 if z else 0), z) for x in t], .0045 if level == 0 else .007, 'cloth', 0xece6d8, n=5 if level == 0 else 3, caps=False)
    return m


def cloth(m, w, h, color, cut=None, nu=10, nv=10, surf='cloth', paint=None, pegs=(.06, .94), sag=.03, thick=0., tile=1., top=0.):
    """One layer, both sides of it seen. cut(b): how much of the width is there at depth b. paint(u, v): colours."""
    if m.level:
        nu, nv = (max(3, nu // 2), max(3, nv // 2)) if m.level == 1 else (2, 2)
    a, b = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1))
    x = (a - .5) * w * (1 if cut is None else cut(b))
    # Held by its pegs, the hem droops between them.
    q = np.min([np.abs(a - p) for p in pegs], 0)
    y = top - h * b - sag * np.clip(q * 3, 0, 1) * (1 - b * .6)
    z = .035 * np.sin(a * 11 + w * 7) * (.25 + .75 * b) + thick * np.sin(np.pi * a)
    P = np.stack([x, y, z], -1)
    N = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1))
    if N[..., 2].mean() < 0:
        N = -N
    i, j = np.meshgrid(np.arange(nu), np.arange(nv))
    k = (j * (nu + 1) + i).ravel()
    F = np.concatenate([np.stack([k, k + nu + 1, k + nu + 2], 1), np.stack([k, k + nu + 2, k + 1], 1)])
    m.emit(P.reshape(-1, 3), unit(N.reshape(-1, 3)), np.stack([(x * tile).ravel(), (y * tile).ravel()], 1), F, surf, color, stain=((b ** 1.25) * h / 1.5).ravel(), ao=(1 - .22 * np.clip(q, 0, 1) * 0 - .10 * (1 - b)).ravel() if False else 1.)
    if paint is not None:
        m.parts[-1]['T'] = np.array([paint(u, v) for u, v in zip(a.ravel(), b.ravel())])
    if m.level == 0:
        for p in pegs:
            for s in (-1, 1):
                m.box((p - .5) * w * (1 if cut is None else float(cut(np.array(0.)))), top + .004, s * .009, .013, .085, .012, 'wood', 0xd6b27c, bevel=.002, wear=.1)
    return P


rgb = lambda c: np.array([c >> 16 & 255, c >> 8 & 255, c & 255]) / 255


def sheet(level, color=0xf6f7f4, seed=1):
    m = Model(level, 62 + seed)
    m.ground, m.reach = -99., .2
    hem = rgb(color)
    cloth(m, 1.62, 1.55, color, nu=16, nv=14, pegs=(.03, .35, .66, .97), sag=.05)
    return m


def striped(level):
    m = Model(level, 65)
    m.ground, m.reach = -99., .2
    a, b = rgb(0xf4f2ea), rgb(0x37a7d8)
    cloth(m, 1.5, 1.45, 0xffffff, nu=30, nv=12, pegs=(.03, .5, .97), sag=.05, paint=lambda u, v: b if int(u * 30 + .5) % 6 in (1, 2) else a)
    return m


def sleeve(m, side, y, long, r0, r1, surf, color, droop, paint=None, n=9, k=7):
    """A soft flattened tube from a shoulder down."""
    if m.level:
        n, k = (6, 4) if m.level == 1 else (4, 2)
    t = np.linspace(0, 2 * np.pi, n + 1)
    s = np.linspace(0, 1, k + 1)
    out, down = np.sin(np.radians(droop)), np.cos(np.radians(droop))
    P, K, U, col = [], [], [], []
    for q in s:
        r = r0 + (r1 - r0) * q
        c = np.array([side * (out * long * q), y - down * long * q, 0])
        ex = np.array([side * down, out, 0])
        for a in t:
            P.append(c + ex * r * np.sin(a) + np.array([0, 0, 1]) * r * .42 * np.cos(a)); K.append(.15 + .75 * q); U.append((a * r0, q * long)); col.append(paint(q) if paint else rgb(color))
    P = np.array(P)
    w = n + 1
    i, j = np.meshgrid(np.arange(n), np.arange(k))
    q = (j * w + i).ravel()
    F = np.concatenate([np.stack([q, q + 1, q + w + 1], 1), np.stack([q, q + w + 1, q + w], 1)])
    mid = np.repeat(np.array([[side * (out * long * v), y - down * long * v, 0] for v in s]), w, 0)
    N = unit(P - mid + 1e-6)
    if np.cross(P[F[0, 1]] - P[F[0, 0]], P[F[0, 2]] - P[F[0, 0]]) @ N[F[0, 0]] < 0:
        F = F[:, ::-1]
    m.emit(P, N, np.array(U), F, surf, color, stain=np.array(K), ao=1.)
    m.parts[-1]['T'] = np.array(col)


def yoke(q, a, base):
    """The pattern of an Icelandic jumper, by how far down the shoulders and which way round: bands of diamonds and steps, our own."""
    dark, light, mid = rgb(0x2b2f36), rgb(0xf3efe4), rgb(0x7d8a93)
    row = int(q * 13)
    beat = int(np.floor(a * 28)) % 4
    if row in (0,): return dark
    if row in (1, 9): return light
    if row in (2, 8): return dark if beat % 2 else light
    if row in (3, 7): return light if beat in (0, 3) else dark
    if row in (4, 6): return mid if beat in (1, 2) else light
    if row == 5: return dark if beat in (1, 2) else mid
    if row == 10: return dark if beat == 0 else base
    return base


def jumper(level):
    """A lopapeysa hung by its hem? Never: over the line by the shoulders, arms down. The game lets one arm wave."""
    m = Model(level, 66)
    m.ground, m.reach = -99., .2
    base = rgb(0xb9b2a4)
    nu, nv = {0: (28, 22), 1: (10, 8), 2: (4, 3)}[level]
    for s in (1, -1):
        a, b = np.meshgrid(np.linspace(-1, 1, nu + 1), np.linspace(0, 1, nv + 1))
        wide = .34 + .03 * b - .20 * np.clip(1 - b / .16, 0, 1) ** 2
        x = a * wide
        y = -.76 * b
        z = s * (.075 * np.sqrt(np.clip(1 - np.abs(a) ** 2.6, 0, 1)) * (.55 + .45 * np.sin(np.pi * np.clip(b * 1.1, 0, 1))) + .008 * np.sin(b * 11 + a * 3))
        P = np.stack([x, y, z], -1)
        N = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1))
        if (N[..., 2] * s).mean() < 0:
            N = -N
        i, j = np.meshgrid(np.arange(nu), np.arange(nv))
        k = (j * (nu + 1) + i).ravel()
        F = np.concatenate([np.stack([k, k + nu + 1, k + nu + 2], 1), np.stack([k, k + nu + 2, k + 1], 1)])
        if s < 0:
            F = F[:, ::-1]
        col = []
        for u, v in zip(a.ravel(), b.ravel()):
            r = np.hypot(u * .34, v * .76) / .40
            col.append(yoke(r, u * .5 + .5, base) if r < 1 else (rgb(0x2b2f36) if .90 < v < .935 or v > .97 else rgb(0xf3efe4) if .935 <= v <= .97 else base))
        m.emit(P.reshape(-1, 3), unit(N.reshape(-1, 3)), np.stack([x.ravel(), y.ravel()], 1), F, 'knit', 0xffffff, stain=(.8 * b ** 1.2).ravel(), ao=1.)
        m.parts[-1]['T'] = np.array(col)
    for s in (-1, 1):
        sleeve(m, s, -.10, .62, .085, .055, 'knit', 0xb9b2a4, 26, paint=lambda q: rgb(0x2b2f36) if q > .93 or .80 < q < .86 else rgb(0xf3efe4) if q > .86 else base)
        with m.at(s * .25, -.09, 0):
            pass
    if level < 2:
        with m.at(0, -.015, 0):
            m.lathe([(.088, -.03), (.092, .0), (.088, .032), (.080, .034)], 'knit', 0x2b2f36, n=14 if level == 0 else 8)
    return m


def johns(level):
    """Long johns with a flap: grandfather's, red."""
    m = Model(level, 67)
    m.ground, m.reach = -99., .2
    red = 0xd8322a
    for s in (1, -1):
        nu, nv = {0: (14, 6), 1: (6, 3), 2: (3, 2)}[level]
        a, b = np.meshgrid(np.linspace(-1, 1, nu + 1), np.linspace(0, 1, nv + 1))
        x, y = a * (.25 + .02 * b), -.30 * b
        z = s * .075 * np.sqrt(np.clip(1 - np.abs(a) ** 2.4, 0, 1)) * (.7 + .3 * b)
        P = np.stack([x, y, z], -1)
        N = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1))
        if (N[..., 2] * s).mean() < 0:
            N = -N
        i, j = np.meshgrid(np.arange(nu), np.arange(nv))
        k = (j * (nu + 1) + i).ravel()
        F = np.concatenate([np.stack([k, k + nu + 1, k + nu + 2], 1), np.stack([k, k + nu + 2, k + 1], 1)])
        m.emit(P.reshape(-1, 3), unit(N.reshape(-1, 3)), np.stack([x.ravel(), y.ravel()], 1), F if s > 0 else F[:, ::-1], 'cloth', red, stain=(.3 * b).ravel(), ao=1.)
        m.parts[-1]['T'] = np.where((b.ravel() < .14)[:, None], rgb(0xf3efe4), rgb(red))
        with m.at(s * .125, -.02, 0):
            sleeve(m, s, -.24, .82, .125, .062, 'cloth', red, 4, paint=lambda q: rgb(0xf3efe4) if q > .93 else rgb(red), n=12, k=9)
    if level == 0:                                      # the flap and its two buttons
        m.box(0, -.17, .082, .24, .17, .008, 'cloth', 0xc42a23, bevel=.003, stain=.15)
        for s in (-1, 1):
            with m.at(s * .10, -.10, .088, pitch=90):
                m.lathe([(.013, 0), (.013, .004), (0, .006)], 'vinyl', 0xf6f4ee, n=10)
    return m


def socks(level):
    """A pair, unlike."""
    m = Model(level, 68)
    m.ground, m.reach = -99., .2
    for s, one, two in ((-1, 0xffc61a, 0xff4c25), (1, 0x37bfe6, 0xf6f4ee)):
        a, b = rgb(one), rgb(two)
        with m.at(s * .13, 0, 0):
            sleeve(m, 1, 0, .34, .058, .050, 'knit', one, 0, paint=lambda q, a=a, b=b: b if int(q * 9) % 2 else a, k=9)
            with m.at(.0, -.33, 0, roll=78):
                sleeve(m, 1, 0, .17, .052, .036, 'knit', one, 0, paint=lambda q, a=a, b=b: b if q > .62 else a, k=5)
    return m


def grown(m, k):
    """A little bigger than life, as a child sees them."""
    for p in m.parts:
        p['P'] = p['P'] * k
    return m


MODELS = {'line-poles': poles, 'line-sheet': lambda l: sheet(l), 'line-stripes': striped, 'line-jumper': lambda l: grown(jumper(l), 1.4), 'line-johns': lambda l: grown(johns(l), 1.25), 'line-socks': lambda l: grown(socks(l), 1.7)}
HOMES = {}
