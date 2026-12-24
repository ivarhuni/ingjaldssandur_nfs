"""An Icelandic sheep: stout and short in the leg, a bare face, curled horns and a
long double fleece that hangs in wavy, pointed locks and parts along the back."""
from form import *

# Withers 0.70 m, as an ewe in autumn. The game stands her a little larger.
BONES = [
    ('hips', '', (0, .575, -.29)), ('loin', 'hips', (0, .60, -.10)), ('chest', 'loin', (0, .59, .16)),
    ('neck', 'chest', (0, .625, .30)), ('nape', 'neck', (0, .745, .405)), ('head', 'nape', (0, .855, .49)), ('jaw', 'head', (0, .775, .535)),
    ('earL', 'head', (.052, .865, .50)), ('earR', 'head', (-.052, .865, .50)),
    ('tail', 'hips', (0, .60, -.425)), ('tail1', 'tail', (0, .52, -.475)), ('tail2', 'tail1', (0, .45, -.49)),
    ('armL', 'chest', (.10, .60, .235)), ('foreL', 'armL', (.108, .415, .195)), ('cannonL', 'foreL', (.10, .235, .225)), ('hoofL', 'cannonL', (.10, .078, .222)),
    ('armR', 'chest', (-.10, .60, .235)), ('foreR', 'armR', (-.108, .415, .195)), ('cannonR', 'foreR', (-.10, .235, .225)), ('hoofR', 'cannonR', (-.10, .078, .222)),
    ('thighL', 'hips', (.095, .555, -.27)), ('shinL', 'thighL', (.115, .405, -.185)), ('hockL', 'shinL', (.10, .262, -.350)), ('toeL', 'hockL', (.10, .078, -.326)),
    ('thighR', 'hips', (-.095, .555, -.27)), ('shinR', 'thighR', (-.115, .405, -.185)), ('hockR', 'shinR', (-.10, .262, -.350)), ('toeR', 'hockR', (-.10, .078, -.326)),
]
NAMES = [b[0] for b in BONES]
B = lambda *n: [NAMES.index(x) for x in n]

# The head has axes of its own: along the nose, up from the brow, and to the side.
POLL, ALONG = V(0, .868, .482), unit(V(0, -.56, .83))
OVER = np.cross(ALONG, V(1, 0, 0))
OVER = OVER if OVER[1] > 0 else -OVER
AXES = np.stack([V(1, 0, 0), OVER, ALONG])
H = lambda x, h, s: POLL + V(1, 0, 0) * x + OVER * h + ALONG * s
# Drawn at the size it has, then a fifth larger: a face is what one looks for from the road.
LARGE = 1.22
large = lambda P: POLL + (np.asarray(P, float) - POLL) * LARGE
BONES = [(n, p, tuple(float(v) for v in large(q)) if n in ('jaw', 'earL', 'earR') else q) for n, p, q in BONES]


def grown(part):
    part.P = large(part.P)
    return part


def body():
    f = Form(BONES)
    f.egg('hips', (0, .555, -.28), (.182, .190, .185), 0, 'wool')
    f.egg('loin', (0, .528, -.04), (.212, .212, .29), .09, 'wool')
    f.egg('chest', (0, .530, .20), (.182, .202, .19), .09, 'wool')
    f.egg('chest', (0, .455, .315), (.118, .125, .095), .08, 'wool')
    f.cone('neck', (0, .600, .30), (0, .740, .405), .148, .116, .08, 'wool')
    f.cone('nape', (0, .740, .405), (0, .835, .468), .116, .078, .05, 'wool')
    f.egg('arm*', (.110, .455, .235), (.068, .135, .098), .05, 'wool')
    f.egg('thigh*', (.108, .455, -.265), (.084, .155, .124), .05, 'wool')
    f.cone('shin*', (.108, .40, -.215), (.104, .305, -.305), .074, .042, .04, 'wool')
    f.cone('fore*', (.106, .41, .20), (.103, .310, .216), .056, .036, .04, 'wool')
    f.cone('tail', (0, .605, -.415), (0, .52, -.472), .045, .036, .04, 'wool')
    f.cone('tail1', (0, .52, -.472), (0, .45, -.486), .036, .026, .02, 'wool')
    return f


def legs():
    f = Form(BONES)
    s = .02
    f.cone('fore*', (.106, .42, .20), (.10, .24, .226), .037, .0235, 0, 'leg', soft=s)
    f.egg('fore*', (.10, .237, .231), (.0245, .031, .0255), .02, 'leg', soft=s)
    f.cone('cannon*', (.10, .235, .224), (.10, .085, .221), .0205, .0172, .015, 'leg', soft=s)
    f.egg('cannon*', (.10, .080, .219), (.0212, .021, .023), .014, 'leg', soft=s)
    f.cone('hoof*', (.10, .078, .223), (.10, .040, .243), .0185, .0195, .012, 'leg', soft=s)
    f.cone('hoof*', (.1115, .030, .244), (.1105, .013, .268), .0170, .0125, .008, 'claw', soft=s)
    f.cone('hoof*', (.0885, .030, .244), (.0895, .013, .268), .0170, .0125, .003, 'claw', soft=s)
    f.cone('shin*', (.112, .40, -.200), (.10, .272, -.338), .060, .0265, .02, 'leg', soft=s)
    f.egg('shin*', (.10, .276, -.358), (.0195, .030, .020), .022, 'leg', soft=s)
    f.cone('hock*', (.10, .262, -.346), (.10, .085, -.327), .0225, .0178, .015, 'leg', soft=s)
    f.egg('hock*', (.10, .080, -.329), (.0215, .021, .023), .014, 'leg', soft=s)
    f.cone('toe*', (.10, .078, -.325), (.10, .040, -.305), .0185, .0195, .012, 'leg', soft=s)
    f.cone('toe*', (.1115, .030, -.304), (.1105, .013, -.280), .0170, .0125, .008, 'claw', soft=s)
    f.cone('toe*', (.0885, .030, -.304), (.0895, .013, -.280), .0170, .0125, .003, 'claw', soft=s)
    f.cut(lambda p: p[:, 1] - 0, .002)
    return f


def head():
    f = Form(BONES)
    s = .02
    f.egg('head', H(0, -.018, .036), (.060, .056, .066), 0, 'face', AXES, s)
    f.egg('head', H(0, .003, .076), (.050, .035, .047), .025, 'face', AXES, s)
    f.cone('head', H(0, -.012, .085), H(0, -.031, .200), .0435, .0300, .03, 'face', .93, soft=s)
    # A nose that bows a little, as theirs do.
    f.egg('head', H(0, .002, .137), (.0265, .0265, .062), .02, 'face', AXES, s)
    f.egg('head', H(0, -.038, .209), (.0375, .0315, .0310), .02, 'face', AXES, s)
    f.egg('head', H(.0150, -.0300, .2310), (.0135, .0120, .0135), .010, 'face', AXES, s)
    f.egg('head', H(.0120, -.0490, .2310), (.0190, .0140, .0160), .010, 'face', AXES, s)
    f.egg('head', H(.036, -.052, .062), (.0265, .048, .050), .03, 'face', AXES, s)
    # The cheekbone under the eye, down to the corner of the mouth.
    f.cone('head', H(.0470, -.0330, .062), H(.0270, -.0370, .150), .0125, .0080, .020, 'face', soft=s)
    f.cone('head', H(.016, -.055, .075), H(.012, -.050, .19), .036, .0215, .02, 'face', soft=s)
    f.cone('jaw', H(0, -.074, .085), H(0, -.067, .178), .0345, .0210, .012, 'face', 1.1, soft=s)
    f.egg('jaw', H(0, -.0705, .2060), (.0225, .0140, .0215), .008, 'face', AXES, s)
    f.egg('head', H(.0430, .0190, .072), (.0170, .0100, .028), .018, 'face', AXES, s)
    f.cone('head', H(0, -.02, .02), H(0, -.05, -.035), .060, .078, .03, 'face', soft=s)
    twin = lambda p: np.abs(p) * V(1, 0, 0) + p * V(0, 1, 1)
    f.cut(lambda p: egg(twin(p), H(.0560, -.0070, .0870), (.0160, .0175, .0215), AXES), .008)
    # Nostrils like two commas, the cleft between them, and a mouth that turns up at its corners.
    f.cut(lambda p: egg(twin(p), H(.0165, -.0262, .2415), (.0062, .0034, .0100), AXES), .003)
    f.cut(lambda p: egg(twin(p), H(.0222, -.0305, .2330), (.0040, .0052, .0050), AXES), .003)
    f.cut(lambda p: egg(p, H(0, -.0420, .2470), (.0014, .0120, .0100), AXES), .003)
    f.cut(lambda p: egg(p, H(0, -.0600, .218), (.046, .0024, .034), AXES), .0035)
    f.cut(lambda p: cone(twin(p), H(.0290, -.0595, .192), H(.0385, -.0515, .166), .0026, .0016), .0035)
    return f


# The eye: a ball that sits in lids of its own.
EYE_AT, EYE_LOOK, EYE_R = H(.0388, -.0080, .0850), unit(V(.80, .17, .57)), .0222


def lids(n, sides):
    """The upper lid with its fold and the lower one, along the almond of the opening. Dark on the side of the eye."""
    side = unit(np.cross(V(0, 1, 0), EYE_LOOK))
    up = np.cross(EYE_LOOK, side)
    a = np.linspace(-1, 1, n)
    parts = []
    for high, r, big, dark in ((.70, 1.045, .0044, 1), (1.00, .965, .0056, 0), (-.55, 1.035, .0036, 1)):
        reach = 1.16 if dark else 1.0
        lift = high * np.sqrt(np.maximum(0, 1 - np.abs(a) ** 2.2)) - .03 - .06 * a
        az = a * reach
        d = EYE_LOOK * (np.cos(az) * np.cos(lift))[:, None] + side * (np.sin(az) * np.cos(lift))[:, None] + up * np.sin(lift)[:, None]
        path = EYE_AT + d * EYE_R * r
        g = tube(path, big * (.45 + .55 * np.sqrt(np.maximum(0, 1 - a * a))), sides, B('head', 'head', 'head'), (1, 0, 0), HAIR, up=EYE_LOOK, cap=False)
        to = np.repeat(-np.sign(high) * up[None] * .8 + EYE_LOOK[None] * -.35, len(path), 0)
        g.u = np.clip(.40 + .75 * (g.N * np.repeat(to, sides, 0)).sum(1), 0, 1) * dark
        g.t[:] = 0
        parts.append(g)
    return join(parts)


def ruff(level, skull, rng):
    """Short hair on the cheeks that grows longer and longer until it is fleece: there is no edge between the face and the wool."""
    rows = ((.056, 46, .026, .0085, .006), (.040, 54, .038, .011, .008), (.021, 60, .054, .0145, .011), (.000, 64, .074, .0180, .014), (-.024, 64, .096, .0210, .018)) if level == 0 else \
           ((.034, 20, .060, .030, .010), (-.006, 22, .100, .044, .016))
    parts = []
    for s, n, long, wide, lift in rows:
        a = (np.arange(n) + rng.random(n) * .9) / n * 2 * np.pi
        X = np.stack([H(.075 * np.sin(q), -.022 + .075 * np.cos(q), s + .011 * (rng.random() - .5)) for q in a])
        X = settle(skull, X, 6)
        clear = np.linalg.norm(np.abs(X) * V(1, 0, 0) + X * V(0, 1, 1) - EYE_AT, axis=1) > .036
        # The forehead keeps its fringe, the nose stays bare.
        clear &= ~((np.cos(a) > .72) & (s > .01))
        X, a = X[clear], a[clear]
        N = skull.normal(X)
        b, w = skull.weights(X)
        F = -ALONG + V(0, -.75, 0) + V(1, 0, 0) * X[:, :1] * 5
        parts.append(locks(X, N, F, long * (.8 + .4 * rng.random(len(X))), wide, rng, b, w, rows=(0, .4, .75) if level == 0 else (0, .5), lift=lift, curl=.004, sway=.004, tent=level == 0, drop=.10, clear=skull))
    return join(parts)


def ear(n, m):
    """A leaf, cupped, that stands out to the side and a little back."""
    root, tip = V(.050, .864, .496), V(.170, .846, .478)
    ax = tip - root
    up = unit(V(.05, .8, -.55))
    front = unit(np.cross(ax, up))
    front = front if front[2] > 0 else -front
    P, u_, t_ = [], [], []
    for i in range(n):
        t = i / (n - 1)
        w = .0335 * np.sin(np.pi * min(1, .17 + .83 * t) ** .80) ** .85 + .0015
        for j in range(m):
            v = 2 * j / (m - 1) - 1
            cup = .020 * (1 - .5 * t) * (v * v - .45)
            P.append(root + ax * t + V(0, -.018, -.004) * t * t + up * (v * w) + front * cup)
            t_.append(t)
            u_.append(v * .5 + .5)
    P = np.array(P)
    T = []
    for i in range(n - 1):
        for j in range(m - 1):
            a = i * m + j
            T += [(a, a + 1, a + m + 1), (a, a + m + 1, a + m)]
    T = np.array(T)
    N = np.zeros_like(P)
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    if (fn @ front).sum() < 0:
        T, fn = T[:, ::-1], -fn
    for k in range(3):
        np.add.at(N, T[:, k], fn)
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    k = len(P)
    return Part(P, N, T, np.tile(B('earL', 'head', 'head'), (k, 1)), np.stack([np.clip(np.array(t_) * 6, 0, 1), 1 - np.clip(np.array(t_) * 6, 0, 1), np.zeros(k)], 1),
                EAR, 1, np.array(t_), np.array(u_), face=1.)


def fringe(rng):
    """Down along the rims of an ear and out of its mouth."""
    root, tip = V(.050, .864, .496), V(.170, .846, .478)
    ax = tip - root
    up = unit(V(.05, .8, -.55))
    front = unit(np.cross(ax, up))
    front = front if front[2] > 0 else -front
    n = 34
    t, v = rng.random(n) * .82 + .04, np.where(rng.random(n) < .62, np.sign(rng.random(n) - .5) * .92, rng.random(n) * 1.2 - .6)
    w = .0335 * np.sin(np.pi * np.minimum(1, .17 + .83 * t) ** .80) ** .85
    X = root + ax * t[:, None] + V(0, -.018, -.004) * (t * t)[:, None] + up * (v * w)[:, None] + front * (.020 * (1 - .5 * t) * (v * v - .45))[:, None]
    N = up * np.sign(v)[:, None] * .5 + front
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    F = ax[None] / np.linalg.norm(ax) + up * (v * .7)[:, None]
    return locks(X, N, F, .017 + .014 * rng.random(n), .0065, rng, np.tile(B('earL', 'head', 'head'), (n, 1)), np.tile((1, 0, 0), (n, 1)), rows=(0, .5), lift=.003, curl=.002, sway=.002, extra=dict(face=1.))


def horn(kind, turns, radius, thick, n, sides):
    """A ridged spiral: back, down and forward past the ear. The ram's goes round once more."""
    a = np.linspace(0, turns * 2 * np.pi, n)
    grow = 1 - .30 * a / a[-1]
    c = H(.030, .040, .016)
    # In the plane that leans out from the head: v back, w up.
    out, back = unit(V(.62, .06, -.06)), unit(V(.34, -.06, -1))
    up = unit(np.cross(back, out))
    up = up if up[1] > 0 else -up
    y = np.stack([radius * grow * (1 - np.cos(a)), radius * grow * np.sin(a)], 1)
    far = a / a[-1]
    P = c + back * y[:, :1] + up * y[:, 1:] * (.80 if kind == HORN else .84) + out * (far ** .9 * (.074 if kind == HORN else .140))[:, None] - V(0, 1, 0) * (far ** 1.4 * (.012 if kind == HORN else .046))[:, None]
    r = thick * (1 - (a / a[-1]) ** 1.35 * .80)
    ribs = .075 * np.sin(np.arange(n) * np.pi * .5) * (1 - np.linspace(0, 1, n) * .7) if sides > 6 else None
    return tube(P, r, sides, B('head', 'head', 'head'), (1, 0, 0), kind, oval=.78, ribs=ribs)


def marks(P, form):
    """What a coat can colour: the pale or dark belly, the face, the legs and where a spot falls."""
    x, y, z = P.T
    belly = np.clip((.475 - y + .10 * np.clip(np.abs(z) - .2, 0, 1)) / .10, 0, 1)
    face = np.clip((((P - POLL) @ ALONG) + .02) / .03, 0, 1) * (y > .6)
    legs = np.clip((.36 - y) / .05, 0, 1)
    # A pied one has a dark head and neck and one saddle, as they draw it: two patches, not a cow's many.
    rough = .30 * (noise(P, .11, 5) - .5)
    hood = np.clip((z - .30 + .35 * (y - .60)) / .10, 0, 1)
    saddle = np.clip(1.25 - np.sqrt(((z + .17) / .175) ** 2 + ((y - .70 - .10 * np.sign(x)) / .24) ** 2), 0, 1) * 1.6
    spot = np.clip(.86 + rough - .75 * np.maximum(hood, saddle), 0, 1)
    return dict(belly=belly, face=face, legs=legs, spot=spot)


def dress(part, form):
    for f, v in marks(part.P, form).items():
        setattr(part, f, v)
    return part


def flow(P, N):
    """Down the flank from the parting on the back, a little towards the tail."""
    x = P[:, 0]
    d = np.stack([np.sign(x + 1e-9) * np.clip(1.1 * N[:, 1], 0, 1) * 1.2, -np.ones(len(P)), -.38 - .3 * np.clip(P[:, 2], -.3, .3)], 1)
    front = np.clip((P[:, 2] - .30) / .1, 0, 1)[:, None]
    d = d * (1 - front) + front * np.stack([x * 2.5, -np.ones(len(P)), np.full(len(P), .12)], 1)
    # They lie in groups: a hand's breadth of locks leans one way, the next one another.
    return d + np.stack([np.zeros(len(P)), np.zeros(len(P)), 1.9 * (noise(P, .085, 3) - .5) + 1.1 * (noise(P, .038, 6) - .5)], 1)


SIZE = [dict(body=.040, leg=.0135, head=.0062, locks=2700, long=.158, wide=.0205, rows=(0, .24, .48, .74)),
        dict(body=.060, leg=.022, head=.0175, locks=520, long=.170, wide=.054, rows=(0, .5)),
        dict(body=.105, leg=0, head=.036, locks=0)]


def build(level):
    rng = np.random.default_rng(7)
    s = SIZE[level]
    wool, bare, skull = body(), legs(), head()
    face_at = lambda p: skull(POLL + (p - POLL) / LARGE) * LARGE
    whole = lambda p: np.minimum(np.minimum(wool(p), bare(p)), face_at(p))
    parts = []

    def mesh(form, h, low, high, kind, keep=None):
        P, T = skin(form, h, low, high, keep=keep)
        N = form.normal(P)
        b, w = form.weights(P)
        return Part(P, N, T, b, w, kind, form.open(P, N, .3, whole))
    low, high = (-.34, -.02, -.62), (.34, 1.02, .82)
    fat = wool
    if level == 2:
        # From afar the locks are lumps of the one skin.
        fat = object.__new__(Form)
        fat.__dict__.update(wool.__dict__)
        base = Form.__call__
        class Fat(Form):
            def __call__(self, p):
                return base(self, p) - .034 - .020 * noise(p, .085, 2)
        fat.__class__ = Fat
    trunk = mesh(fat, s['body'], low, high, FLEECE)
    trunk.t[:] = .12 if level < 2 else .62
    trunk.u = noise(trunk.P, .05, 9)
    trunk.seed = noise(trunk.P, .07, 4)
    trunk.long[:] = .5
    parts.append(dress(trunk, wool))
    if s['locks']:
        close = mesh(wool, .022, low, high, FLEECE)
        want = np.ones(len(close.P))
        y, z = close.P[:, 1], close.P[:, 2]
        want *= np.where(y < .40, .55, 1)
        top = ((close.P - POLL) @ ALONG)
        want *= np.where((face_at(close.P) < .012) | ((top > -.02) & (y > .84)), 0, 1)
        X, t, S = scatter(close.P, close.T, s['locks'], rng, want)
        N = (close.N[close.T[t]] * S[..., None]).sum(1)
        N /= np.linalg.norm(N, axis=1, keepdims=True)
        b, w = wool.weights(X)
        x, y, z = X.T
        long = s['long'] * np.interp(y, (.33, .42, .55, .75), (.62, 1.0, 1.0, .80)) * (.80 + .26 * rng.random(len(X)) + .30 * (noise(X, .07, 8) - .3))
        long *= np.interp(z, (-.52, -.44, .30, .42, .50), (.62, .85, 1, .85, .5))
        limb = (y < .43) & (np.abs(x) > .06) & ((z > .12) | (z < -.14))
        long = np.where(limb, long * .62, long)
        wide = s['wide'] * np.where(limb, .8, 1) * (.62 + .75 * rng.random(len(X)) ** 1.6) * np.interp(z, (.36, .5), (1, .7))
        F = flow(X, N)
        o = wool.open(X, N, .34, whole)
        parts.append(dress(locks(X, N, F, long, wide, rng, b, w, rows=s['rows'], open_=o, drop=.26, clear=wool, sway=.0125, curl=.020, round_=.36, waves=10.5,
                                 tent=level == 0), wool))
        if level == 0:
            # Tog: the long, thin outer hair that hangs over the fine wool and past its hem.
            some = rng.permutation(len(X))[:560]
            some = some[(y[some] > .40) & ~limb[some]]
            parts.append(dress(locks(X[some], N[some], F[some], long[some] * (1.16 + .22 * rng.random(len(some))), .0072, rng, b[some], w[some], rows=(0, .3, .62), open_=o[some], drop=.34, clear=wool, sway=.020, curl=.030, lift=.032, round_=.3, waves=7., tent=False), wool))
        parts.append(grown(dress(ruff(level, skull, rng), skull)))
        # The fringe between the horns.
        n = 74 if level == 0 else 14
        a = rng.random(n) * 2 * np.pi
        r = np.sqrt(rng.random(n))
        X = np.stack([H(.041 * r[i] * np.cos(a[i]), .034, .012 + .040 * r[i] * np.sin(a[i])) for i in range(n)])
        X = settle(skull, X)
        N = skull.normal(X)
        b, w = skull.weights(X)
        F = ALONG + V(1, 0, 0) * X[:, :1] * (12 + 9 * (rng.random(n) - .5))[:, None] + OVER * .1
        parts.append(grown(dress(locks(X, N, F, (.040 + .030 * rng.random(n) if level == 0 else .07), .0155 if level == 0 else .045, rng, b, w, rows=(0, .35, .7) if level == 0 else (0, .5), lift=.017, curl=.014, sway=.009, tent=level == 0), skull)))
    if s['leg']:
        shank = mesh(bare, s['leg'], (-.19, -.01, -.42), (.19, .44, .32), HAIR, lambda P: P[:, 1] < .425)
        shank.kind[(shank.P[:, 1] < .040)] = HOOF
        shank.t[:] = 0
        # White socks, for those that have them.
        shank.seed = np.clip((.125 + .03 * noise(shank.P, .03, 7) - shank.P[:, 1]) / .006 + .5, 0, 1)
        parts.append(dress(shank, bare))
    else:
        for side in (1, -1):
            for (a, k, c, e, names) in (((.104, .40, .20), (.10, .235, .226), (.10, .080, .222), (.10, .0, .262), ('fore', 'cannon', 'hoof')),
                                        ((.106, .40, -.21), (.10, .265, -.346), (.10, .080, -.327), (.10, .0, -.288), ('shin', 'hock', 'toe'))):
                q = [V(side * p[0], *p[1:]) for p in (a, k, c, e)]
                p = tube(q, (.042, .027, .023, .024), 4, B(names[0] + 'L', names[0] + 'L', names[0] + 'L'), (1, 0, 0), HAIR, up=V(0, 0, 1), cap=False)
                p.bones[4:8] = B(names[0] + 'L', names[1] + 'L', names[1] + 'L')
                p.shares[4:8] = (.5, .5, 0)
                p.bones[8:12] = B(names[1] + 'L', names[2] + 'L', names[2] + 'L')
                p.shares[8:12] = (.5, .5, 0)
                p.bones[12:] = B(names[2] + 'L', names[2] + 'L', names[2] + 'L')
                p.kind[12:] = HOOF
                p.t[:] = 0
                if side < 0:
                    p.bones += 0
                    to = {i: NAMES.index(NAMES[i][:-1] + 'R') for i in set(p.bones.ravel())}
                    p.bones = np.vectorize(to.get)(p.bones)
                p.open[:] = (.5,) * 4 + (.7,) * 4 + (.8,) * 8
                parts.append(dress(p, bare))
    face = mesh(skull, s['head'], (-.12, .60, .40), (.12, 1.0, .82), HAIR, (lambda P: ((P - POLL) @ ALONG) > -.03))
    q = P = face.P
    nose = np.clip(1 - np.linalg.norm((np.abs(P) * V(1, 0, 0) + P * V(0, 1, 1) - H(.0125, -.032, .236)) / .027, axis=1), 0, 1)
    lip = np.clip(1 - np.abs((P - POLL) @ OVER + .0585) / .007, 0, 1) * np.clip((((P - POLL) @ ALONG) - .175) / .02, 0, 1)
    face.t = np.clip(np.maximum(nose * 1.6, lip * .9), 0, 1)
    ring = np.linalg.norm(np.abs(P) * V(1, 0, 0) + P * V(0, 1, 1) - (EYE_AT + EYE_LOOK * .012), axis=1)
    face.u = np.clip(1 - (ring - .0178) / .007, 0, 1) * (.9 if level else .75)
    # A blaze from the fringe to the nose, for those that have one.
    along, wide = (P - POLL) @ ALONG, np.abs(P[:, 0])
    face.seed = np.clip((.0125 + .010 * np.clip((along - .15) / .05, 0, 1) + .006 * noise(P, .02, 2) - wide) / .0030 + .5, 0, 1) * ((P - POLL) @ OVER > -.052)
    parts.append(grown(dress(face, skull)))
    if level < 2:
        rim = lids(*((13, 7) if level == 0 else (6, 4)))
        rim.face[:] = 1
        grown(rim)
        parts += [rim, swap(rim, NAMES)]
    if level == 0:
        down = fringe(rng)
        grown(down)
        parts += [down, swap(down, NAMES)]
    leaf = ear(*((9, 7) if level == 0 else (5, 3) if level == 1 else (3, 2)))
    grown(leaf)
    parts += [leaf, swap(leaf, NAMES)]
    for kind, turns, radius, thick in ((HORN, .62, .055, .0165), (RAM, 1.20, .080, .034)):
        g = horn(kind, turns, radius, thick, *((44 if kind == RAM else 30, 10) if level == 0 else (12, 5) if level == 1 else (7, 3)))
        grown(g)
        parts += [g, swap(g, NAMES)]
    ball = eye(EYE_AT, EYE_LOOK, EYE_R if level < 2 else .026, B('head', 'head', 'head'), (1, 0, 0), *((5, 14) if level == 0 else (2, 7) if level == 1 else (1, 4)))
    ball.face[:] = 1
    grown(ball)
    parts += [ball, swap(ball, NAMES)]
    return join(parts)


MEASURE = dict(stand=.555, muzzle=[float(v) for v in large(H(0, -.05, .243))], sole=[0, .0, .040], tall=.82, long=1.2)
HEAD = large(H(0, -.02, .13))
