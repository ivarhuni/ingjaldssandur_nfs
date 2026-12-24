"""An Icelandic horse: small and strong, a deep barrel on short sturdy legs, a broad
neck and a great deal of mane, forelock and tail."""
from form import *

# 1.38 m at the withers.
BONES = [
    ('hips', '', (0, 1.10, -.36)), ('loin', 'hips', (0, 1.12, -.10)), ('chest', 'loin', (0, 1.08, .22)),
    ('neck', 'chest', (0, 1.13, .46)), ('nape', 'neck', (0, 1.36, .68)), ('head', 'nape', (0, 1.585, .86)), ('jaw', 'head', (0, 1.43, .905)),
    ('earL', 'head', (.047, 1.640, .845)), ('earR', 'head', (-.047, 1.640, .845)),
    ('tail', 'hips', (0, 1.22, -.655)), ('tail1', 'tail', (0, 1.02, -.745)), ('tail2', 'tail1', (0, .74, -.775)),
    ('armL', 'chest', (.150, 1.000, .465)), ('foreL', 'armL', (.150, .790, .385)), ('cannonL', 'foreL', (.128, .440, .430)), ('hoofL', 'cannonL', (.128, .170, .425)),
    ('armR', 'chest', (-.150, 1.000, .465)), ('foreR', 'armR', (-.150, .790, .385)), ('cannonR', 'foreR', (-.128, .440, .430)), ('hoofR', 'cannonR', (-.128, .170, .425)),
    ('thighL', 'hips', (.150, 1.080, -.400)), ('shinL', 'thighL', (.165, .800, -.255)), ('hockL', 'shinL', (.125, .520, -.565)), ('toeL', 'hockL', (.125, .175, -.535)),
    ('thighR', 'hips', (-.150, 1.080, -.400)), ('shinR', 'thighR', (-.165, .800, -.255)), ('hockR', 'shinR', (-.125, .520, -.565)), ('toeR', 'hockR', (-.125, .175, -.535)),
]
NAMES = [b[0] for b in BONES]
B = lambda *n: [NAMES.index(x) for x in n]

POLL, ALONG = V(0, 1.625, .875), unit(V(0, -.74, .67))
OVER = np.cross(ALONG, V(1, 0, 0))
OVER = OVER if OVER[1] > 0 else -OVER
AXES = np.stack([V(1, 0, 0), OVER, ALONG])
H = lambda x, h, s: POLL + V(1, 0, 0) * x + OVER * h + ALONG * s


def body():
    f = Form(BONES)
    s = .09
    f.egg('hips', (0, 1.085, -.42), (.250, .265, .265), 0, soft=.14)
    f.egg('hips', (0, 1.17, -.30), (.165, .165, .26), .10, soft=s)
    f.egg('loin', (0, 1.000, -.08), (.275, .298, .38), .12, soft=s)
    f.egg('chest', (0, 1.005, .22), (.245, .310, .30), .12, soft=s)
    f.egg('chest', (0, 1.245, .20), (.085, .120, .24), .13, soft=s)          # the withers
    f.egg('chest', (0, .965, .475), (.170, .205, .150), .10, soft=s)         # the breast
    f.egg('arm*', (.118, .985, .39), (.105, .235, .150), .07, soft=s)
    f.egg('arm*', (.135, .840, .40), (.075, .125, .110), .06, soft=s)
    f.egg('thigh*', (.128, .930, -.43), (.128, .235, .200), .08, soft=.15)
    f.egg('thigh*', (.140, .835, -.335), (.098, .160, .145), .07, soft=.12)
    f.cone('neck', (0, 1.125, .40), (0, 1.345, .635), .248, .184, .12, wide=.64, soft=s)
    f.cone('nape', (0, 1.345, .635), (0, 1.560, .825), .184, .122, .06, wide=.66, soft=s)
    f.egg('nape', (0, 1.445, .640), (.055, .16, .17), .08, soft=s)           # the crest
    f.cone('tail', (0, 1.225, -.63), (0, 1.09, -.735), .052, .034, .05, soft=.05)
    f.cone('shin*', (.150, .80, -.33), (.128, .575, -.515), .102, .053, .06, soft=.05)
    f.egg('shin*', (.145, .735, -.415), (.072, .125, .095), .05, soft=.05)
    f.cone('fore*', (.148, .80, .390), (.130, .480, .425), .082, .044, .05, soft=.05)
    f.egg('fore*', (.146, .715, .400), (.062, .120, .068), .04, soft=.05)
    legs(f)
    return f


def legs(f):
    s = .035
    f.egg('cannon*', (.129, .440, .437), (.046, .060, .048), .03, 'leg', soft=s)
    f.cone('cannon*', (.128, .43, .428), (.128, .20, .420), .036, .031, .025, 'leg', soft=s)
    f.egg('cannon*', (.128, .172, .418), (.037, .037, .042), .025, 'leg', soft=s)
    f.cone('hoof*', (.128, .165, .424), (.128, .088, .468), .031, .036, .02, 'leg', soft=.025)
    f.cone('hoof*', (.128, .070, .474), (.128, .006, .487), .044, .057, .010, 'claw', soft=.018)
    f.egg('hock*', (.126, .530, -.568), (.037, .066, .050), .03, 'leg', soft=s)
    f.cone('hock*', (.125, .52, -.555), (.125, .21, -.535), .042, .034, .025, 'leg', soft=s)
    f.egg('hock*', (.125, .178, -.540), (.038, .038, .043), .025, 'leg', soft=s)
    f.cone('toe*', (.125, .170, -.532), (.125, .088, -.487), .032, .037, .02, 'leg', soft=.025)
    f.cone('toe*', (.125, .070, -.480), (.125, .006, -.466), .044, .055, .010, 'claw', soft=.018)
    f.cut(lambda p: p[:, 1], .003)
    return f


def head():
    f = Form(BONES)
    s = .04
    f.egg('head', H(0, -.060, .075), (.087, .092, .120), 0, 'face', AXES, s)
    f.egg('head', H(0, -.022, .155), (.076, .056, .105), .04, 'face', AXES, s)
    f.cone('head', H(0, -.045, .20), H(0, -.058, .43), .068, .047, .05, 'face', .92, soft=s)
    f.egg('head', H(0, -.018, .30), (.036, .036, .13), .04, 'face', AXES, s)
    f.egg('head', H(0, -.066, .468), (.052, .050, .052), .035, 'face', AXES, s)
    f.egg('head', H(.030, -.048, .487), (.0235, .0245, .030), .018, 'face', AXES, s)
    f.egg('head', H(.044, -.135, .115), (.038, .092, .105), .05, 'face', AXES, s)
    f.cone('head', H(.028, -.130, .15), H(.020, -.100, .38), .060, .034, .035, 'face', soft=s)
    f.cone('jaw', H(0, -.160, .19), H(0, -.118, .38), .042, .030, .025, 'face', soft=s)
    f.egg('jaw', H(0, -.118, .432), (.033, .026, .038), .018, 'face', AXES, s)
    f.egg('head', H(.070, -.030, .148), (.024, .021, .040), .022, 'face', AXES, s)
    f.egg('head', H(.050, -.070, .235), (.012, .014, .080), .025, 'face', AXES, s)      # the cheekbone
    f.cone('head', H(0, -.05, .03), H(0, -.13, -.09), .085, .110, .06, 'face', .8, soft=s)
    f.cut(lambda p: egg(np.abs(p) * V(1, 0, 0) + p * V(0, 1, 1), H(.092, -.048, .152), (.018, .0185, .026), AXES), .012)
    f.cut(lambda p: egg(np.abs(p) * V(1, 0, 0) + p * V(0, 1, 1), H(.045, -.046, .505), (.013, .010, .017), AXES), .006)
    f.cut(lambda p: egg(p, H(0, -.0985, .465), (.07, .0022, .045), AXES), .005)
    return f


def ear(n, m):
    """A short pointed leaf that stands up, open to the front and side."""
    root, tip = V(.047, 1.632, .842), V(.066, 1.752, .858)
    ax = tip - root
    front = unit(V(.45, -.05, .9))
    side = unit(np.cross(ax, front))
    front = unit(np.cross(side, ax))
    front = front if front[2] > 0 else -front
    P, t_, u_ = [], [], []
    for i in range(n):
        t = i / (n - 1)
        w = .037 * np.sin(np.pi * min(1, .30 + .70 * t) ** 1.0) ** .75 * (1 - .12 * t) + .0015
        for j in range(m):
            v = 2 * j / (m - 1) - 1
            P.append(root + ax * t + side * (w * v * (1 - .22 * v * v)) + front * (.034 * (1 - .7 * t) * (v * v - .5)) + V(-.010, 0, .006) * t * t)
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
    return Part(P, N, T, np.tile(B('earL', 'head', 'head'), (k, 1)), np.stack([np.clip(np.array(t_) * 5, 0, 1), 1 - np.clip(np.array(t_) * 5, 0, 1), np.zeros(k)], 1),
                EAR, 1, np.array(t_), np.array(u_), face=0.)


def marks(P):
    """belly: the mane and tail. legs: the points. spot: a star and blaze first, then the patches of a pinto."""
    x, y, z = P.T
    h, a = (P - POLL) @ OVER, (P - POLL) @ ALONG
    legs = np.clip((.56 - y + .05 * (noise(P, .08, 4) - .5)) / .16, 0, 1)
    spot = .24 + .76 * (.66 * noise(np.abs(P * V(0, 1, 1)) + P * V(1, 0, 0), .42, 3) + .34 * noise(P, .16, 5))
    # The blaze: broad on the brow, narrow down the nose.
    width = np.interp(a, (.02, .10, .18, .40, .47), (.0, .036, .022, .015, .0))
    blaze = (y > 1.05) & (z > .8) & (h > -.085) & (np.abs(x) < width)
    edge = np.clip((width - np.abs(x)) / .008, 0, 1) * (y > 1.05) * (z > .8) * (h > -.085)
    spot = np.where(edge > 0, spot * (1 - edge) + .05 * edge, spot)
    # White socks on some feet.
    sock = np.clip((.27 - y + .03 * (noise(P, .05, 8) - .5)) / .02, 0, 1) * ((z < 0) & (x > 0) | (z > 0) & (x < 0))
    spot = spot * (1 - sock) + .17 * sock
    return dict(belly=0 * x, face=0 * x, legs=legs, spot=spot)


def dress(part, tress=False):
    for f, v in marks(part.P).items():
        setattr(part, f, v)
    if tress:
        part.belly[:] = 1
        part.legs[:] = 0
        part.spot[:] = .24 + .76 * part.spot.mean()
    return part


SIZE = [dict(body=.034, limb=.0165, head=.0145, mane=210, tail=120, fore=34, feather=90, rows=(0, .22, .44, .64, .82), wide=1.),
        dict(body=.062, limb=.034, head=.034, mane=56, tail=34, fore=10, feather=0, rows=(0, .35, .7), wide=1.9),
        dict(body=.115, limb=0, head=0, mane=18, tail=12, fore=0, feather=0, rows=(0, .5), wide=3.4)]


def hang(part, chain):
    """Hair that hangs along several bones: each point goes with the bone at its height."""
    y = part.P[:, 1]
    ids, ys = [NAMES.index(n) for n, _ in chain], np.array([h for _, h in chain])
    at = np.clip(np.interp(-y, -ys, np.arange(len(ys))), 0, len(ys) - 1 - 1e-6)
    i = np.floor(at).astype(int)
    f = at - i
    part.bones = np.stack([np.array(ids)[i], np.array(ids)[i + 1], np.array(ids)[i]], 1)
    part.shares = np.stack([1 - f, f, 0 * f], 1)
    return part


def build(level):
    rng = np.random.default_rng(11)
    s = SIZE[level]
    trunk, skull = body(), head()
    whole = lambda p: np.minimum(trunk(p), skull(p))
    parts = []

    def mesh(form, h, low, high, kind, keep=None, reach=.45):
        P, T = skin(form, h, low, high, keep=keep)
        b, w = form.weights(P)
        N = form.normal(P)
        return Part(P, N, T, b, w, kind, form.open(P, N, reach, whole))
    if level < 2:
        cut = .56
        parts.append(dress(mesh(trunk, s['body'], (-.42, .48, -.88), (.42, 1.80, 1.12), HAIR, lambda P: P[:, 1] > cut - .001)))
        shank = mesh(trunk, s['limb'], (-.26, -.03, -.70), (.26, .64, .58), HAIR, lambda P: P[:, 1] < cut + s['limb'] * .9)
        shank.kind[shank.P[:, 1] < .078] = HOOF
        parts.append(dress(shank))
        face = mesh(skull, s['head'], (-.16, 1.14, .74), (.16, 1.75, 1.34), HAIR, lambda P: ((P - POLL) @ ALONG) > -.045)
        P = face.P
        Q = np.abs(P) * V(1, 0, 0) + P * V(0, 1, 1)
        nose = np.clip(1.25 - np.linalg.norm((Q - H(.030, -.070, .490)) / .062, axis=1), 0, 1)
        lip = np.clip(1 - np.abs((P - POLL) @ OVER + .0985) / .016, 0, 1) * np.clip(((P - POLL) @ ALONG - .40) / .03, 0, 1)
        face.t = np.clip(np.maximum(nose * 1.1, lip * .8), 0, 1)
        face.u = np.clip(1 - (np.linalg.norm(Q - H(.080, -.046, .152), axis=1) - .024) / .016, 0, 1)
        parts.append(dress(face))
        ball = eye(H(.0655, -.0455, .152), unit(V(.93, .14, .30)), .0270, B('head', 'head', 'head'), (1, 0, 0), *((5, 14) if level == 0 else (2, 8)))
        parts += [ball, swap(ball, NAMES)]
        leaf = ear(*((9, 7) if level == 0 else (4, 3)))
        leaf = dress(leaf)
        parts += [leaf, swap(leaf, NAMES)]
    else:
        both = object.__new__(Form)
        both.__dict__.update(trunk.__dict__)
        both.shapes = trunk.shapes + skull.shapes
        both.cuts = []
        parts.append(dress(mesh(both, s['body'] * .82, (-.42, .30, -.88), (.42, 1.86, 1.40), HAIR, lambda P: P[:, 1] > .60)))
        for side in 'LR':
            x = 1 if side == 'L' else -1
            for q, r, names in ((((.148, .74, .39), (.129, .44, .432), (.128, .17, .420), (.128, .07, .470), (.128, .0, .487)), (.075, .046, .037, .044, .056), ('fore', 'cannon', 'hoof')),
                                (((.150, .74, -.38), (.126, .52, -.560), (.125, .17, -.537), (.125, .07, -.482), (.125, .0, -.466)), (.092, .050, .038, .044, .056), ('shin', 'hock', 'toe'))):
                p = tube([V(x * a[0], *a[1:]) for a in q], r, 5, B(names[0] + side,) * 3, (1, 0, 0), HAIR, up=V(0, 0, 1), cap=False)
                for ring, (i, j) in enumerate(((0, 0), (0, 1), (1, 2), (2, 2), (2, 2))):
                    p.bones[5 * ring:5 * ring + 5] = B(names[i] + side, names[j] + side, names[j] + side)
                    p.shares[5 * ring:5 * ring + 5] = (.5, .5, 0)
                p.kind[15:] = HOOF
                p.open[:] = .75
                parts.append(dress(p))
    # The mane: along the crest from the brow to the withers, thick, more of it to the left.
    crest = np.array([(0, 1.640, .858), (0, 1.625, .780), (0, 1.575, .690), (0, 1.500, .600), (0, 1.420, .520), (0, 1.350, .430), (0, 1.325, .350)])
    bones = ['head', 'nape', 'nape', 'nape', 'neck', 'neck', 'chest']
    n = s['mane']
    t = (np.arange(n) + rng.random(n)) / n * (len(crest) - 1)
    k = np.minimum(t.astype(int), len(crest) - 2)
    X = crest[k] + (crest[k + 1] - crest[k]) * (t - k)[:, None]
    left = np.where(rng.random(n) < .66, 1., -1.)
    X[:, 0] = left * .030 * rng.random(n) ** 1.6 - left * .006
    X = settle(trunk, X)
    N = unit_rows(np.stack([left * (.45 + .5 * rng.random(n)), np.full(n, .85), np.full(n, .0)], 1))
    F = np.stack([left * (.42 + .22 * rng.random(n)), np.full(n, -.62), .16 * (rng.random(n) - .4)], 1)
    long = .40 * (.78 + .4 * rng.random(n)) * np.interp(t, (0, 1, 4, 5.4, 6), (.72, 1., 1.05, .8, .5))
    bid = np.stack([[NAMES.index(bones[i]) for i in k], [NAMES.index(bones[i + 1]) for i in k], [0] * n], 1)
    share = np.stack([1 - (t - k), t - k, 0 * t], 1)
    clear = lambda p: whole(p)
    clear.normal = lambda p: trunk.normal(p)
    mane = locks(X, N, F, long, .058 * s['wide'] * (.8 + .4 * rng.random(n)), rng, bid, share, MANE, rows=s['rows'], lift=.018, curl=.0, sway=.020, ridge=.20, round_=.5,
                 tent=level == 0, drop=.50, clear=clear, open_=.80)
    parts.append(dress(mane, True))
    if s['fore']:
        n = s['fore']
        a = rng.random(n) - .5
        X = settle(skull, np.stack([H(.055 * a[i], .02, .012 + .035 * rng.random()) for i in range(n)]))
        N = skull.normal(X)
        F = ALONG + V(1, 0, 0) * a[:, None] * .9
        c2 = lambda p: skull(p)
        c2.normal = lambda p: skull.normal(p)
        lock = locks(X, N, F, .27 * (.7 + .5 * rng.random(n)), .040 * s['wide'], rng, np.tile(B('head', 'head', 'head'), (n, 1)), np.tile((1., 0, 0), (n, 1)), MANE, rows=s['rows'], lift=.022,
                     curl=.0, sway=.014, ridge=.22, tent=level == 0, drop=.1, clear=c2, open_=.9)
        parts.append(dress(lock, True))
    # The tail reaches almost to the ground.
    n = s['tail']
    a, r = rng.random(n) * 2 * np.pi, np.sqrt(rng.random(n))
    v = rng.random(n)
    X = np.stack([.036 * r * np.cos(a), 1.215 - .17 * v, -.655 - .085 * v - .030 * r * np.abs(np.sin(a))], 1)
    N = unit_rows(np.stack([np.cos(a) * .7, np.full(n, .25), -.45 - .55 * np.abs(np.sin(a))], 1))
    F = np.stack([np.cos(a) * .07, np.full(n, -1.), -.05 - .07 * rng.random(n)], 1)
    tail = locks(X, N, F, (.74 + .22 * rng.random(n)) * (1 - .16 * v), .070 * s['wide'], rng, np.tile(B('tail', 'tail', 'tail'), (n, 1)), np.tile((1., 0, 0), (n, 1)), MANE, rows=s['rows'], lift=.034,
                 curl=.0, sway=.035, ridge=.24, tent=level == 0, drop=.10, open_=.85)
    parts.append(dress(hang(tail, (('tail', 1.12), ('tail1', .86), ('tail2', .50))), True))
    if s['feather']:
        n = s['feather']
        X, N, bid = [], [], []
        for i in range(n):
            hind, side = i % 2, 1 if i % 4 < 2 else -1
            c = V(.125, .165, -.545) if hind else V(.128, .160, .412)
            b = (rng.random() - .5) * 2.6
            d = V(np.sin(b), 0, -np.cos(b))
            X.append((c + d * .036 + V(0, .05 * (rng.random() - .3), 0)) * V(side, 1, 1))
            N.append(d * V(side, 1, 1))
            bid.append(NAMES.index(('hock' if hind else 'cannon') + ('L' if side > 0 else 'R')))
        X, N = np.array(X), np.array(N)
        tuft = locks(X, N, np.tile(V(0, -1, -.25), (n, 1)), .085 * (.7 + .6 * rng.random(n)), .030, rng, np.stack([bid] * 3, 1), np.tile((1., 0, 0), (n, 1)), MANE, rows=(0, .5), lift=.012, curl=.0,
                     sway=.004, tent=True, open_=.8)
        tuft = dress(tuft)
        parts.append(tuft)
    return join(parts)


def unit_rows(a):
    return a / np.linalg.norm(a, axis=1, keepdims=True)


MEASURE = dict(stand=1.06, muzzle=[float(v) for v in H(0, -.09, .515)], sole=[0, .0, .060], tall=1.6, long=2.1)
HEAD = H(0, -.05, .24)
SCALE = 250
