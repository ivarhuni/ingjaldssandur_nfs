"""An Icelandic calf, four months old: long in the leg, knobbly at the knee, a broad wet
nose, ears that stand out like spoons and a tassel on its tail."""
from form import *

# 0.88 m at the withers.
BONES = [
    ('hips', '', (0, .74, -.30)), ('loin', 'hips', (0, .755, -.08)), ('chest', 'loin', (0, .72, .17)),
    ('neck', 'chest', (0, .765, .34)), ('nape', 'neck', (0, .865, .47)), ('head', 'nape', (0, .960, .585)), ('jaw', 'head', (0, .875, .640)),
    ('earL', 'head', (.066, .972, .580)), ('earR', 'head', (-.066, .972, .580)),
    ('tail', 'hips', (0, .805, -.460)), ('tail1', 'tail', (0, .680, -.538)), ('tail2', 'tail1', (0, .470, -.555)),
    ('armL', 'chest', (.095, .670, .285)), ('foreL', 'armL', (.100, .525, .235)), ('cannonL', 'foreL', (.088, .300, .270)), ('hoofL', 'cannonL', (.088, .115, .265)),
    ('armR', 'chest', (-.095, .670, .285)), ('foreR', 'armR', (-.100, .525, .235)), ('cannonR', 'foreR', (-.088, .300, .270)), ('hoofR', 'cannonR', (-.088, .115, .265)),
    ('thighL', 'hips', (.100, .710, -.310)), ('shinL', 'thighL', (.112, .530, -.205)), ('hockL', 'shinL', (.090, .345, -.400)), ('toeL', 'hockL', (.090, .115, -.375)),
    ('thighR', 'hips', (-.100, .710, -.310)), ('shinR', 'thighR', (-.112, .530, -.205)), ('hockR', 'shinR', (-.090, .345, -.400)), ('toeR', 'hockR', (-.090, .115, -.375)),
]
NAMES = [b[0] for b in BONES]
B = lambda *n: [NAMES.index(x) for x in n]

POLL, ALONG = V(0, .990, .590), unit(V(0, -.60, .80))
OVER = np.cross(ALONG, V(1, 0, 0))
OVER = OVER if OVER[1] > 0 else -OVER
AXES = np.stack([V(1, 0, 0), OVER, ALONG])
H = lambda x, h, s: POLL + V(1, 0, 0) * x + OVER * h + ALONG * s
EYE_AT = H(.0590, -.032, .098)
both = lambda p: np.abs(p) * V(1, 0, 0) + p * V(0, 1, 1)


def body():
    f = Form(BONES)
    s = .06
    f.egg('hips', (0, .735, -.340), (.148, .160, .165), 0, soft=.09)
    f.egg('hips', (0, .795, -.245), (.108, .098, .170), .07, soft=s)
    f.egg('hips', (.085, .835, -.250), (.030, .024, .038), .035, soft=s)      # the hip bones
    f.egg('loin', (0, .672, -.065), (.166, .200, .275), .08, soft=s)
    f.cone('loin', (0, .838, -.20), (0, .838, .10), .040, .040, .08, soft=s)       # a straight back
    f.egg('chest', (0, .690, .155), (.152, .200, .200), .08, soft=s)
    f.egg('chest', (0, .838, .135), (.054, .066, .150), .08, soft=s)          # the withers
    f.egg('chest', (0, .655, .325), (.104, .132, .092), .06, soft=s)          # the breast
    f.cone('neck', (0, .600, .375), (0, .765, .520), .048, .034, .05, wide=.42, soft=s)
    f.egg('arm*', (.078, .665, .265), (.060, .145, .092), .05, soft=s)
    f.egg('arm*', (.090, .565, .262), (.045, .078, .066), .04, soft=s)
    f.egg('thigh*', (.084, .630, -.335), (.080, .152, .128), .06, soft=.09)
    f.egg('thigh*', (.094, .560, -.270), (.060, .104, .094), .05, soft=.08)
    f.cone('neck', (0, .765, .300), (0, .868, .455), .146, .110, .08, wide=.66, soft=s)
    f.cone('nape', (0, .868, .455), (0, .950, .562), .110, .090, .04, wide=.76, soft=s)
    f.cone('tail', (0, .808, -.452), (0, .690, -.534), .027, .018, .03, soft=.03)
    f.cone('tail1', (0, .690, -.534), (0, .470, -.555), .018, .0125, .01, soft=.03)
    f.cone('tail2', (0, .470, -.555), (0, .345, -.550), .0125, .008, .01, soft=.03)
    f.cone('shin*', (.100, .530, -.245), (.092, .385, -.378), .062, .034, .04, soft=.035)
    f.egg('shin*', (.098, .492, -.300), (.045, .078, .062), .035, soft=.035)
    f.cone('fore*', (.098, .530, .244), (.090, .325, .267), .050, .0295, .035, soft=.035)
    s = .024
    f.egg('cannon*', (.089, .302, .275), (.035, .043, .038), .02, 'leg', soft=s)
    f.cone('cannon*', (.088, .290, .268), (.088, .140, .262), .0250, .0215, .018, 'leg', soft=s)
    f.egg('cannon*', (.088, .118, .262), (.0285, .029, .031), .018, 'leg', soft=s)
    f.cone('hoof*', (.088, .115, .266), (.088, .062, .291), .0225, .026, .014, 'leg', soft=.018)
    f.cone('hoof*', (.088, .046, .297), (.088, .005, .305), .030, .0375, .008, 'claw', soft=.013)
    f.egg('hock*', (.090, .352, -.402), (.0275, .049, .038), .02, 'leg', soft=s)
    f.cone('hock*', (.090, .345, -.395), (.090, .142, -.378), .029, .0230, .018, 'leg', soft=s)
    f.egg('hock*', (.090, .120, -.380), (.029, .029, .032), .018, 'leg', soft=s)
    f.cone('toe*', (.090, .115, -.376), (.090, .062, -.344), .023, .0265, .014, 'leg', soft=.018)
    f.cone('toe*', (.090, .046, -.338), (.090, .005, -.328), .030, .0365, .008, 'claw', soft=.013)
    # Two toes to each foot.
    f.cut(lambda p: egg(both(p), (.088, .022, .335), (.0034, .046, .036)), .006)
    f.cut(lambda p: egg(both(p), (.090, .022, -.298), (.0034, .046, .036)), .006)
    f.cut(lambda p: p[:, 1], .003)
    return f


def head():
    f = Form(BONES)
    s = .03
    f.egg('head', H(0, -.040, .048), (.082, .074, .086), 0, 'face', AXES, s)
    f.egg('head', H(0, -.010, .084), (.072, .046, .080), .03, 'face', AXES, s)
    f.cone('head', H(0, -.040, .125), H(0, -.047, .222), .062, .051, .04, 'face', 1.04, soft=s)
    f.egg('head', H(0, -.049, .246), (.062, .046, .040), .03, 'face', AXES, s)          # the broad nose
    f.egg('head', H(.036, -.037, .259), (.022, .022, .023), .016, 'face', AXES, s)
    f.egg('head', H(.037, -.085, .075), (.033, .062, .074), .04, 'face', AXES, s)
    f.cone('head', H(.024, -.086, .095), H(.019, -.075, .212), .044, .033, .03, 'face', soft=s)
    f.cone('jaw', H(0, -.106, .115), H(0, -.086, .212), .036, .029, .02, 'face', soft=s)
    f.egg('jaw', H(0, -.085, .234), (.041, .023, .029), .015, 'face', AXES, s)
    f.egg('head', H(.064, -.012, .096), (.020, .016, .034), .018, 'face', AXES, s)
    f.cone('head', H(0, -.035, .020), H(0, -.088, -.060), .070, .086, .05, 'face', .85, soft=s)
    f.egg('head', H(.045, .020, .010), (.013, .015, .013), .012, 'face', AXES, s)       # where horns will be
    f.cut(lambda p: egg(both(p), H(.077, -.033, .099), (.0175, .0200, .0245), AXES), .010)
    f.cut(lambda p: egg(both(p), H(.036, -.032, .279), (.0100, .0085, .012), AXES), .006)
    f.cut(lambda p: egg(p, H(0, -.0690, .247), (.072, .0019, .034), AXES), .004)
    return f


def ear(n, m):
    """A big soft spoon that stands out to the side and hangs a little."""
    root = V(.060, .973, .578)
    ax = V(.158, -.022, -.030)
    front = unit(V(.12, -.22, 1.))
    side = unit(np.cross(ax, front))
    front = unit(np.cross(side, ax))
    front = front if front[2] > 0 else -front
    P, t_, u_ = [], [], []
    for i in range(n):
        t = i / (n - 1)
        w = .048 * np.sin(np.pi * min(1, .17 + .83 * t) ** .86) ** .62 * (1 - .10 * t) + .0015
        for j in range(m):
            v = 2 * j / (m - 1) - 1
            P.append(root + ax * t + side * (w * v * (1 - .10 * v * v)) + front * (.036 * (1 - .75 * t) * (v * v - .5)) + V(0, -.030, 0) * t * t)
            t_.append(t)
            u_.append(v * .5 + .5)
    P = np.array(P)
    T = np.array([q for i in range(n - 1) for j in range(m - 1) for a in (i * m + j,) for q in ((a, a + 1, a + m + 1), (a, a + m + 1, a + m))])
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    if (fn @ front).sum() < 0:
        T, fn = T[:, ::-1], -fn
    N = np.zeros_like(P)
    for k in range(3):
        np.add.at(N, T[:, k], fn)
    N /= np.linalg.norm(N, axis=1, keepdims=True).clip(1e-9)
    k = len(P)
    on = np.clip(np.array(t_) * 5, 0, 1)
    return Part(P, N, T, np.tile(B('earL', 'head', 'head'), (k, 1)), np.stack([on, 1 - on, 0 * on], 1), EAR, 1, np.array(t_), np.array(u_), face=0.)


def marks(P):
    """belly: the tassel of the tail and the soft hair inside the legs. spot: a star and a white nose first, then the patches."""
    x, y, z = P.T
    h, a = (P - POLL) @ OVER, (P - POLL) @ ALONG
    legs = np.clip((.34 - y + .05 * (noise(P, .06, 4) - .5)) / .10, 0, 1)
    under = np.clip((.560 - y + .04 * (noise(P, .05, 6) - .5)) / .05, 0, 1) * (np.abs(z) < .30) * (np.abs(x) < .115) * np.clip((y - .44) / .04, 0, 1)
    spot = .24 + .76 * (.70 * noise(np.abs(P * V(0, 1, 1)) + P * V(1, 0, 0) + V(.3, 0, 0), .30, 9) + .30 * noise(P, .10, 5))
    face = (y > .70) & (z > .53) & (a > -.02)
    width = np.interp(a, (.0, .05, .10, .16, .22, .26), (.004, .034, .022, .017, .060, .080))
    edge = np.clip((width - np.abs(x) + .006 * (noise(P, .02, 3) - .5)) / .007, 0, 1) * face * (h > np.interp(a, (.0, .18, .235), (-.04, -.05, -.10)))
    spot = np.where(edge > 0, spot * (1 - edge) + .05 * edge, spot)
    sock = np.clip((.175 - y + .03 * (noise(P, .04, 8) - .5)) / .015, 0, 1)
    spot = spot * (1 - sock) + .16 * sock
    return dict(belly=under * .8, face=0 * x, legs=legs, spot=spot)


def dress(part, tress=False):
    for f, v in marks(part.P).items():
        setattr(part, f, v)
    if tress:
        part.belly[:] = 1
        part.legs[:] = 0
        part.spot[:] = 1
    return part


SIZE = [dict(body=.0230, limb=.0105, head=.0092, fluff=1300, fringe=44, tassel=54, rows=(0, .3, .62)),
        dict(body=.0430, limb=.0210, head=.0210, fluff=0, fringe=12, tassel=14, rows=(0, .5)),
        dict(body=.0760, limb=0, head=0, fluff=0, fringe=0, tassel=6, rows=(0, .5))]


def build(level):
    rng = np.random.default_rng(23)
    s = SIZE[level]
    trunk, skull = body(), head()
    whole = lambda p: np.minimum(trunk(p), skull(p))
    parts = []

    def mesh(form, h, low, high, keep=None, reach=.32):
        P, T = skin(form, h, low, high, keep=keep)
        b, w = form.weights(P)
        N = form.normal(P)
        return Part(P, N, T, b, w, HAIR, form.open(P, N, reach, whole))
    if level < 2:
        cut = .38
        parts.append(dress(mesh(trunk, s['body'], (-.26, .32, -.62), (.26, 1.12, .74), lambda P: P[:, 1] > cut - .001)))
        shank = mesh(trunk, s['limb'], (-.17, -.02, -.62), (.17, .44, .38), lambda P: P[:, 1] < cut + s['body'] * 1.6)
        shank.kind[shank.P[:, 1] < .052] = HOOF
        parts.append(dress(shank))
        face = mesh(skull, s['head'], (-.13, .68, .50), (.13, 1.09, .92), lambda P: ((P - POLL) @ ALONG) > -.040)
        P = face.P
        nose = np.clip(1.55 - np.linalg.norm((both(P) - H(.024, -.042, .272)) / V(.046, .032, .030), axis=1), 0, 1)
        lip = np.clip(1 - np.abs((P - POLL) @ OVER + .0690) / .010, 0, 1) * np.clip(((P - POLL) @ ALONG - .210) / .02, 0, 1)
        face.t = np.clip(np.maximum(nose * 1.2, lip * .8), 0, 1)
        face.u = np.clip(1 - (np.linalg.norm(both(P) - EYE_AT, axis=1) - .0235) / .014, 0, 1)
        parts.append(dress(face))
        ball = eye(EYE_AT, unit(V(.88, .10, .46)), .0258, B('head', 'head', 'head'), (1, 0, 0), *((5, 14) if level == 0 else (2, 8)))
        parts += [ball, swap(ball, NAMES)]
        leaf = dress(ear(*((9, 7) if level == 0 else (4, 3))))
        leaf.spot[:] = 1
        parts += [leaf, swap(leaf, NAMES)]
    else:
        both_ = object.__new__(Form)
        both_.__dict__.update(trunk.__dict__)
        both_.shapes = trunk.shapes + skull.shapes
        both_.cuts = []
        parts.append(dress(mesh(both_, s['body'] * .72, (-.26, .20, -.62), (.26, 1.14, .92), lambda P: P[:, 1] > .42)))
        for side in 'LR':
            x = 1 if side == 'L' else -1
            for q, r, names in ((((.098, .50, .245), (.089, .30, .272), (.088, .115, .263), (.088, .05, .295), (.088, .0, .305)), (.046, .033, .026, .030, .037), ('fore', 'cannon', 'hoof')),
                                (((.100, .50, -.275), (.090, .35, -.400), (.090, .115, -.378), (.090, .05, -.340), (.090, .0, -.328)), (.058, .036, .026, .030, .037), ('shin', 'hock', 'toe'))):
                p = tube([V(x * a[0], *a[1:]) for a in q], r, 5, B(names[0] + side,) * 3, (1, 0, 0), HAIR, up=V(0, 0, 1), cap=False)
                for ring, (i, j) in enumerate(((0, 0), (0, 1), (1, 2), (2, 2), (2, 2))):
                    p.bones[5 * ring:5 * ring + 5] = B(names[i] + side, names[j] + side, names[j] + side)
                    p.shares[5 * ring:5 * ring + 5] = (.5, .5, 0)
                p.kind[15:] = HOOF
                p.open[:] = .75
                parts.append(dress(p))
        leaf = dress(ear(3, 3))
        leaf.spot[:] = 1
        parts += [leaf, swap(leaf, NAMES)]
    if s['fluff']:
        # A calf is woolly: short tufts over the whole of it, longest on the neck and the brow.
        close = mesh(trunk, .030, (-.26, .32, -.62), (.26, 1.12, .74))
        y, z = close.P[:, 1], close.P[:, 2]
        want = np.where(y < .46, .25, 1.) * (skull(close.P) > .006)
        X, t, S = scatter(close.P, close.T, s['fluff'], rng, want + 1e-6)
        ok = (skull(X) > .006) & (X[:, 1] > .40)
        X, t, S = X[ok], t[ok], S[ok]
        N = (close.N[close.T[t]] * S[..., None]).sum(1)
        N /= np.linalg.norm(N, axis=1, keepdims=True)
        b, w = trunk.weights(X)
        n = len(X)
        fore = np.clip((X[:, 2] - .15) / .2, 0, 1)
        F = np.stack([np.sign(X[:, 0]) * .25, np.full(n, -.6), np.full(n, -1.)], 1)
        long = (.022 + .020 * fore) * (.75 + .5 * rng.random(n))
        parts.append(dress(locks(X, N, F, long, .017 * (.8 + .5 * rng.random(n)), rng, b, w, kind=MANE, rows=(0, .5), lift=.0035, curl=.003, sway=.003, round_=.25, drop=.06, tent=False, open_=trunk.open(X, N, .3, whole))))
    if s['fringe']:
        n = s['fringe']
        a, d = rng.random(n) * 2 - 1, rng.random(n)
        X = settle(skull, np.stack([H(.040 * a[i], .03, -.020 + .050 * d[i]) for i in range(n)]))
        N = skull.normal(X)
        F = ALONG * (.5 + d[:, None]) + V(1, 0, 0) * a[:, None] * 1.1
        c2 = lambda p: skull(p)
        c2.normal = lambda p: skull.normal(p)
        parts.append(dress(locks(X, N, F, .058 * (.7 + .6 * rng.random(n)), .018 if level == 0 else .036, rng, np.tile(B('head', 'head', 'head'), (n, 1)), np.tile((1., 0, 0), (n, 1)), kind=MANE, rows=s['rows'], lift=.018,
                                 curl=.022, sway=.010, ridge=.22, tent=level == 0, drop=.05, clear=c2, open_=.95)))
    if s['tassel']:
        n = s['tassel']
        a, v = rng.random(n) * 2 * np.pi, rng.random(n)
        X = np.stack([.008 * np.cos(a), .435 - .095 * v, -.553 + .008 * np.sin(a)], 1)
        N = np.stack([np.cos(a), np.full(n, .1), np.sin(a)], 1)
        F = np.stack([np.cos(a) * .22, np.full(n, -1.), np.sin(a) * .22], 1)
        parts.append(dress(locks(X, N, F, .150 * (.7 + .5 * rng.random(n)), (.018, .036, .070)[level], rng, np.tile(B('tail2', 'tail2', 'tail2'), (n, 1)), np.tile((1., 0, 0), (n, 1)), kind=MANE, rows=s['rows'], lift=.012,
                                 curl=.010, sway=.010, ridge=.24, tent=level == 0, drop=.05, open_=.9), True))
    if level == 0:
        # Long lashes, as every calf has.
        for x in (1, -1):
            n = 11
            q = np.linspace(-1, 1, n)
            look, r = unit(V(.88, .10, .46)), .0258
            sd = unit(np.cross(V(0, 1, 0), look))
            up = np.cross(look, sd)
            lid = np.stack([look * np.cos(1.02) + (sd * np.sin(b * .95) + up * np.cos(b * .95)) * np.sin(1.02) for b in q])
            X = EYE_AT + lid * r * 1.04
            F = unit(look + up * .9)[None] + sd[None] * q[:, None] * .7
            p = locks(X * V(x, 1, 1), lid * V(x, 1, 1), F * V(x, 1, 1), .021, .0036, rng, np.tile(B('head', 'head', 'head'), (n, 1)), np.tile((1., 0, 0), (n, 1)), kind=HOOF, rows=(0, .5), lift=.002, curl=.006, sway=0., tent=False)
            parts.append(p)
    out = join(parts)
    if not np.isfinite(out.P).all():
        raise ValueError('not a number')
    return out


MEASURE = dict(stand=.70, muzzle=[float(v) for v in H(0, -.060, .284)], sole=[0, .0, .040], tall=1.08, long=1.45)
HEAD = H(0, -.05, .14)
SCALE = 400
