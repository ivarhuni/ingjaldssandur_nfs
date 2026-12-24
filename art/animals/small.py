"""Small beasts of prey on one plan: the Icelandic sheepdog, the arctic fox and the farm
cat. Drawn at the size of the dog, then made longer or lower in the leg and scaled."""
from form import *

KINDS = dict(
    # A thick double coat, pricked ears, a curled tail, white on chest, feet and nose.
    dog=dict(head=1.16, size=1., leg=1., fat=1., muzzle=.062, thin=1.06, skull=1., ear=(.066, .029, 0), curl=True, coat=2300, long=.056, ruff=.036, brush=340, plume=.088, tail=.024),
    fox=dict(head=1.10, size=.66, leg=.80, fat=1.06, muzzle=.056, thin=.84, skull=1.0, ear=(.056, .027, 1), curl=False, coat=1800, long=.050, ruff=.030, brush=300, plume=.125, tail=.044),
    cat=dict(head=1.78, size=.58, leg=.80, fat=1.02, muzzle=.022, thin=1.12, skull=1.06, ear=(.048, .029, 0), curl=False, coat=0, long=0, ruff=0, brush=0, plume=0, tail=.021))
LEGS = .30


class Small:
    def __init__(self, name):
        k = self.k = KINDS[name]
        self.name = name
        if k['curl']:
            self.tail = [V(0, .425, -.250), V(0, .500, -.305), V(0, .560, -.245), V(0, .535, -.165)]
        else:
            self.tail = [V(0, .405, -.250), V(0, .335, -.345), V(0, .265, -.445), V(0, .225, -.565 if name == 'fox' else -.60)]
        t = self.tail
        side = lambda n, p, q: [(n + 'L', p + ('L' if p in ('arm', 'fore', 'cannon', 'thigh', 'shin', 'hock') else ''), q), (n + 'R', p + ('R' if p in ('arm', 'fore', 'cannon', 'thigh', 'shin', 'hock') else ''), (-q[0], q[1], q[2]))]
        B_ = [('hips', '', (0, .385, -.19)), ('loin', 'hips', (0, .400, -.04)), ('chest', 'loin', (0, .385, .13)), ('neck', 'chest', (0, .415, .225)),
              ('nape', 'neck', (0, .495, .295)), ('head', 'nape', (0, .565, .335)), ('jaw', 'head', (0, .552, .365)), *side('ear', 'head', (.034, .624, .318)),
              ('tail', 'hips', tuple(t[0])), ('tail1', 'tail', tuple(t[1])), ('tail2', 'tail1', tuple(t[2]))]
        for n, p, q in (('arm', 'chest', (.060, .385, .180)), ('fore', 'arm', (.068, .262, .140)), ('cannon', 'fore', (.062, .120, .172)), ('hoof', 'cannon', (.062, .040, .172)),
                        ('thigh', 'hips', (.060, .375, -.165)), ('shin', 'thigh', (.070, .250, -.110)), ('hock', 'shin', (.060, .125, -.215)), ('toe', 'hock', (.060, .040, -.190))):
            B_ += side(n, p, q)
        self.raw = B_
        self.NAMES = [b[0] for b in B_]
        self.BONES = [(n, p, tuple(float(v) for v in self.shape(V(*q)[None])[0])) for n, p, q in B_]
        self.poll, self.along = V(0, .592, .322), unit(V(0, -.26, .965))
        self.over = np.cross(self.along, V(1, 0, 0)) * -1
        self.over = self.over if self.over[1] > 0 else -self.over
        self.axes = np.stack([V(1, 0, 0), self.over, self.along])
        s = k['size']
        muzzle = self.shape(self.H(0, -.02, .09 + k['muzzle'])[None])[0]
        self.MEASURE = dict(stand=float(self.BONES[0][2][1]), muzzle=[float(v) for v in muzzle], sole=[0, 0, .024 * s], tall=float(.66 * s), long=float(.95 * s))
        self.HEAD = self.shape(self.H(0, 0, .06)[None])[0]
        self.SCALE = 620 / s / 1.3

    def H(self, x, h, s):
        return self.poll + V(1, 0, 0) * x + self.over * h + self.along * s

    def shape(self, P):
        """From the drawing board to the animal: shorter in the leg, then to size."""
        P = np.array(P, float)
        if self.name == 'cat':
            # Hardly any neck: the head sits close on its shoulders.
            up = unit(V(0, .150, .110))
            along = (P - V(0, .415, .225)) @ up
            P = P - up * (.128 * np.clip(along / .19, 0, 1) * np.clip((P[:, 1] - .36) / .05, 0, 1) * np.clip((P[:, 2] - .10) / .08, 0, 1))[:, None]
        P[:, 1] = np.where(P[:, 1] < LEGS, P[:, 1] * self.k['leg'], P[:, 1] - LEGS * (1 - self.k['leg']))
        return P * self.k['size']

    def B(self, *n):
        return [self.NAMES.index(x) for x in n]

    def body(self):
        k, f = self.k, Form(self.raw)
        g, s = k['fat'], .035
        f.egg('hips', (0, .382, -.170), (.068 * g, .078 * g, .098), 0, soft=s * 1.4)
        f.egg('loin', (0, .386, -.02), (.070 * g, .080 * g, .165), .05, soft=s)
        f.egg('chest', (0, .366, .125), (.080 * g, .108 * g, .125), .05, soft=s)
        f.egg('chest', (0, .360, .210), (.055 * g, .074 * g, .056), .04, soft=s)
        f.egg('arm*', (.060 * g, .335, .165), (.036, .088, .054), .03, soft=s)
        f.egg('thigh*', (.060 * g, .328, -.165), (.043, .098, .074), .04, soft=s * 1.4)
        n = 1.25 if self.name == 'cat' else 1.
        f.cone('neck', (0, .405, .200), (0, .490, .288), .072 * g * n, .058 * g * n, .04, soft=s)
        f.cone('nape', (0, .490, .288), (0, .582, .312), .060 * g * n, .050 * g, .03, soft=s)
        f.cone('shin*', (.066, .258, -.122), (.060, .148, -.204), .036, .0165, .025, soft=.02)
        f.cone('fore*', (.066, .262, .145), (.062, .135, .170), .027, .0165, .025, soft=.02)
        t, r = self.tail, k['tail'] * (.55 if k['brush'] else .62)
        f.cone('tail', t[0] + V(0, 0, .02), t[1], r * 1.15, r, .02, soft=.02)
        f.cone('tail1', t[1], t[2], r, r * .92, .01, soft=.02)
        f.cone('tail2', t[2], t[3], r * .92, r * .55, .01, soft=.02)
        s = .015
        f.cone('cannon*', (.062, .125, .171), (.062, .045, .172), .0165, .0150, .012, 'leg', soft=s)
        f.egg('hoof*', (.062, .0205, .190), (.0215, .0200, .0330), .014, 'leg', soft=s)
        f.cone('hock*', (.060, .132, -.212), (.060, .045, -.192), .0160, .0145, .012, 'leg', soft=s)
        f.egg('toe*', (.060, .0205, -.174), (.0205, .0200, .0320), .014, 'leg', soft=s)
        # Toes.
        for z, n in ((.224, 'hoof*'), (-.140, 'toe*')):
            f.cut(lambda p, z=z: egg(np.abs(p) * V(1, 0, 0) + p * V(0, 1, 1), (.0555, .030, z), (.0013, .02, .016)), .004)
            f.cut(lambda p, z=z: egg(np.abs(p) * V(1, 0, 0) + p * V(0, 1, 1), (.0675, .030, z), (.0013, .02, .016)), .004)
        return f

    def head(self):
        k, f, H, A = self.k, Form(self.raw), self.H, self.axes
        m, q, w, s = k['muzzle'], k['thin'], k['skull'], .015
        cat = self.name == 'cat'
        f.egg('head', H(0, 0, .028), (.050 * w, .046 * w, .054 * w), 0, 'face', A, s)
        f.egg('head', H(.024, -.022, .045), (.027 * w, .029 * w, .034), .02, 'face', A, s)
        f.cone('head', H(0, -.020, .068), H(0, -.028, .070 + m), .032 * q, (.0195 if not cat else .023) * q, .022, 'face', .92, soft=s)
        f.egg('head', H(0, -.0165, .080 + m), (.0125 * q, .0098 * q, .0095), .006, 'nose', A, s)
        f.egg('head', H(.0085, -.034, .070 + m), (.0125 * q, .0115 * q, .014), .008, 'face', A, s)
        f.cone('jaw', H(0, -.044, .050), H(0, -.044, .052 + m * .88), .021 * q, .0125 * q, .010, 'face', soft=s)
        f.cone('head', H(0, -.01, .0 if not cat else .006), H(0, -.045 if not cat else -.050, -.045 if not cat else -.020), .044 * w if not cat else .040, .052 if not cat else .030, .025, 'face', soft=s)
        f.cut(lambda p: egg(np.abs(p) * V(1, 0, 0) + p * V(0, 1, 1), self.eye_at(), (.0128, .0105, .0128) if not cat else (.0165, .0150, .0150), A), .006)
        return f

    def eye_at(self):
        cat = self.name == 'cat'
        return self.H(.0265 if not cat else .0270, .0065 if not cat else .001, .0735 if not cat else .079)

    def ear(self, n, m):
        tall, broad, round_ = self.k['ear']
        root = V(.031, .618, .312)
        tip = root + V(.020, tall, .002)
        ax = tip - root
        front = unit(V(.34, -.05, .95))
        side = unit(np.cross(ax, front))
        front = unit(np.cross(side, ax))
        front = front if front[2] > 0 else -front
        P, t_, u_ = [], [], []
        for i in range(n):
            t = i / (n - 1)
            w = broad * (np.sqrt(max(0, 1 - t ** 2.6)) if round_ else (1 - t) ** .82 * (1 + .35 * t)) + .0012
            for j in range(m):
                v = 2 * j / (m - 1) - 1
                P.append(root + ax * t + side * (w * v) + front * (.020 * (1 - .6 * t) * (v * v - .6)))
                t_.append(t)
                u_.append(v * .5 + .5)
        P = np.array(P)
        T = np.array([q for i in range(n - 1) for j in range(m - 1) for a in (i * m + j,) for q in ((a, a + 1, a + m + 1), (a, a + m + 1, a + m))])
        fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
        if (fn @ front).sum() < 0:
            T, fn = T[:, ::-1], -fn
        N = np.zeros_like(P)
        for i in range(3):
            np.add.at(N, T[:, i], fn)
        N /= np.linalg.norm(N, axis=1, keepdims=True).clip(1e-9)
        c = len(P)
        on = np.clip(np.array(t_) * 5, 0, 1)
        return Part(P, N, T, np.tile(self.B('earL', 'head', 'head'), (c, 1)), np.stack([on, 1 - on, 0 * on], 1), EAR, 1, np.array(t_), np.array(u_))

    def marks(self, part, tail=None):
        """belly: the pale underside. spot: white, or a cat's stripes."""
        x, y, z = part.P.T
        h, a = (part.P - self.poll) @ self.over, (part.P - self.poll) @ self.along
        rough = noise(part.P, .035, 5) - .5
        face = a > -.01
        body = ~face & (y < .60)
        under = np.clip((.325 - y + .03 * rough) / .035, 0, 1) * (np.abs(z) < .24)
        if self.name == 'fox':
            under = under * np.clip((y - .235) / .03, 0, 1)
        cheek = np.clip((-.014 - h + .01 * rough) / .012, 0, 1) * face * (a < .09)
        if self.name == 'cat':
            # White round the mouth, up to the pink of its nose.
            cheek = np.clip((np.where(a > .075, -.004, -.016) - h + .008 * rough) / .008, 0, 1) * face * (np.abs(x) > .0012)
        part.belly = np.clip(np.maximum(np.where(body, under, 0), cheek), 0, 1)
        if tail is not None:
            part.belly = np.full(len(x), tail)
        white = np.zeros(len(x))
        if self.name == 'dog':
            blaze = np.clip((.0085 + .012 * np.clip((a - .05) / .04, 0, 1) - np.abs(x)) / .004, 0, 1) * face * (h > -.03)
            nose = np.clip((a - .098) / .012, 0, 1) * face
            paws = np.clip((.085 - y + .03 * rough) / .012, 0, 1) * (np.abs(z) < .26)
            chest = np.clip((z - .185 - .30 * np.clip(y - .40, 0, 1) + .03 * rough) / .02, 0, 1) * (y < .49) * (y > .10) * ~face
            collar = np.clip((.036 - np.abs((part.P - V(0, .445, .245)) @ unit(V(0, .55, .83))) + .02 * rough) / .012, 0, 1) * (y > .3) * ~face * (z > .1)
            white = np.max([blaze, nose, paws, chest, collar], 0)
        elif self.name == 'cat':
            band = .5 + .5 * np.sin(z * 118 + 2.2 * np.sin(y * 26) + 5 * rough)
            legs = .5 + .5 * np.sin(y * 150 + 4 * rough)
            brow = .5 + .5 * np.cos(x * 330)
            stripe = np.where(face, brow * (h > .012), np.where((y < .27) & (np.abs(z) < .24), legs, band))
            white = np.clip((stripe - .60) / .16, 0, 1) * (part.belly < .5)
            bib = np.clip((z - .200 + .03 * rough) / .015, 0, 1) * (y < .50) * ~face * (y > .1)
            part.belly = np.maximum(part.belly, bib)
            white *= 1 - bib
        part.spot = 1 - white
        part.face[:] = part.legs[:] = 0
        return part

    def build(self, level):
        k = self.k
        rng = np.random.default_rng(5)
        body, skull = self.body(), self.head()
        whole = lambda p: np.minimum(body(p), skull(p))
        size, hs = (.0125, .024, .044)[level], (.0062, .0135, .034)[level]
        parts = []

        def mesh(form, h, low, high, keep=None):
            P, T = skin(form, h, low, high, keep=keep)
            N = form.normal(P)
            b, w = form.weights(P)
            return Part(P, N, T, b, w, HAIR, form.open(P, N, .22, whole))
        shaggy = k['coat'] > 0
        trunk = mesh(body, size, (-.16, -.01, -.66), (.16, .64, .40), None if level else None)
        if level == 2 and shaggy:
            # From afar the coat is only a little more body.
            trunk.P += trunk.N * np.where(trunk.P[:, 1] > .16, .018, 0)[:, None]
        trunk.t[:] = 0
        trunk.u[:] = 0
        parts.append(self.marks(trunk))
        face = mesh(skull, hs, (-.10, .42, .16), (.10, .70, .56))
        a, h = (face.P - self.poll) @ self.along, (face.P - self.poll) @ self.over
        tip = self.H(0, -.0165, .082 + k['muzzle'])
        nose = np.clip(1.9 - np.linalg.norm((face.P - tip) / V(.0135, .0115, .0115) / k['thin'], axis=1) * 1.0, 0, 1)
        lip = np.clip(1 - np.abs(h + .0385) / .0035, 0, 1) * np.clip((a - .06) / .01, 0, 1)
        face.t = np.clip(np.maximum(nose, lip * .9), 0, 1)
        ring = np.linalg.norm(np.abs(face.P) * V(1, 0, 0) + face.P * V(0, 1, 1) - self.eye_at(), axis=1)
        face.u = np.clip(1 - (ring - .0095) / .0045, 0, 1)
        skullparts = [self.marks(face)]
        if shaggy and level < 2:
            # Short on the brow, a ruff on the cheeks, none on the muzzle.
            n = 620 if level == 0 else 120
            a, h = (face.P - self.poll) @ self.along, (face.P - self.poll) @ self.over
            ring = np.linalg.norm(np.abs(face.P) * V(1, 0, 0) + face.P * V(0, 1, 1) - self.eye_at(), axis=1)
            want = ((a < .058) & (ring > .019)).astype(float)
            X, t, S = scatter(face.P, face.T, n, rng, want + 1e-6)
            keep = want[face.T[t]].min(1) > .5
            X, t, S = X[keep], t[keep], S[keep]
            N = (face.N[face.T[t]] * S[..., None]).sum(1)
            N /= np.linalg.norm(N, axis=1, keepdims=True)
            a, h, x = (X - self.poll) @ self.along, (X - self.poll) @ self.over, X[:, 0]
            cheek = np.clip((.012 - h) / .03, 0, 1) * np.clip((np.abs(x) - .012) / .02, 0, 1)
            F = -self.along + np.outer(cheek * .9, V(0, -1, 0)) + np.outer(np.sign(x) * .25 * cheek, V(1, 0, 0))
            c = len(X)
            skullparts.append(self.marks(locks(X, N, F, (.017 + .030 * cheek + .014 * np.clip(-a / .04, 0, 1)) * (.8 + .4 * rng.random(c)), (.0095 if level == 0 else .024) * (.8 + .4 * rng.random(c)), rng,
                                               np.tile(self.B('head', 'head', 'head'), (c, 1)), np.tile((1., 0, 0), (c, 1)), kind=MANE, rows=(0, .5), lift=.006, curl=.004, sway=.002, round_=.4, drop=.06, tent=level == 0)))
        if shaggy and level < 2:
            close = mesh(body, .017, (-.16, -.01, -.66), (.16, .64, .40))
            y, z = close.P[:, 1], close.P[:, 2]
            want = np.where(y < .15, 0, np.where(y < .24, .45, 1.)) * (skull(close.P) > .008)
            want *= np.where((z < -.28), 0, 1)
            n = k['coat'] if level == 0 else k['coat'] // 6
            X, t, S = scatter(close.P, close.T, n, rng, want + 1e-6)
            ok = (X[:, 1] > .15) & (skull(X) > .008)
            X, t, S = X[ok], t[ok], S[ok]
            N = (close.N[close.T[t]] * S[..., None]).sum(1)
            N /= np.linalg.norm(N, axis=1, keepdims=True)
            b, w = body.weights(X)
            x, y, z = X.T
            long = k['long'] * (.8 + .4 * rng.random(len(X))) * np.interp(y, (.15, .24, .34), (.55, .8, 1))
            ruff = np.clip((z - .15) / .07, 0, 1) * np.clip((y - .27) / .06, 0, 1)
            seat = np.clip((-.19 - z) / .04, 0, 1) * (y < .40)
            long = long + k['ruff'] * np.maximum(ruff, seat)
            wide = (.0155 if level == 0 else .036) * (.8 + .4 * rng.random(len(X)))
            F = np.stack([np.sign(x) * .25, -.55 - .5 * ruff, np.full(len(X), -1.) + .75 * ruff], 1)
            parts.append(self.marks(locks(X, N, F, long, wide, rng, b, w, kind=MANE, rows=(0, .34, .68) if level == 0 else (0, .5), open_=body.open(X, N, .2, whole), lift=.012, curl=.006, sway=.004,
                                          round_=.4, drop=.10, tent=level == 0)))
        if k['brush']:
            # The tail: hair all round it, longest in the middle.
            n = k['brush'] if level == 0 else k['brush'] // 4 if level == 1 else 14
            q = self.tail
            at = np.sort(rng.random(n)) * 2.75 + .1
            i = np.minimum(2, at.astype(int))
            f = at - i
            Q = np.array(q)
            c = Q[i] * (1 - f)[:, None] + Q[i + 1] * f[:, None]
            go = Q[i + 1] - Q[i]
            go /= np.linalg.norm(go, axis=1, keepdims=True)
            v = rng.normal(size=(n, 3))
            v -= go * (v * go).sum(1, keepdims=True)
            v /= np.linalg.norm(v, axis=1, keepdims=True)
            X = c + v * k['tail'] * .4
            b = np.stack([np.array(self.B('tail', 'tail1', 'tail2'))[i], np.array(self.B('tail1', 'tail2', 'tail2'))[i], np.array(self.B('tail', 'tail1', 'tail2'))[i]], 1)
            w = np.stack([1 - f * .6, f * .6, 0 * f], 1)
            long = k['plume'] * np.interp(at, (0, .5, 1.6, 2.85), (.72, .95, 1., .72)) * (.8 + .4 * rng.random(n))
            wide = (.021, .055, .10)[level]
            p = locks(X, v, go + v * (.62 if k['curl'] else .34), long, wide, rng, b, w, kind=MANE, rows=(0, .3, .62) if level == 0 else (0, .5), lift=.010, curl=.012, sway=.008, round_=.4, tent=level == 0)
            under = np.repeat(np.clip(-(v @ V(0, 1, 0)) * 1.5, 0, 1) if k['curl'] else np.clip(-v[:, 1], 0, 1), len(p.P) // n)
            p = self.marks(p, 0.)
            p.belly = under
            p.spot[:] = 1
            if self.name == 'dog':
                p.spot = np.where(np.repeat(at, len(p.P) // n) > 2.35, 0., 1.)
            parts.append(p)
        leaf = self.ear(*((9, 7) if level == 0 else (4, 3) if level == 1 else (3, 2)))
        leaf.spot[:] = 1
        skullparts += [leaf, swap(leaf, self.NAMES)]
        if level < 2:
            ball = eye(self.eye_at() + (V(-.004, 0, -.004) if self.name != 'cat' else V(-.003, 0, -.0075)), unit(V(.60, .10, .79) if self.name != 'cat' else V(.42, .08, .90)), .0100 if self.name != 'cat' else .0150, self.B('head', 'head', 'head'), (1, 0, 0), *((5, 12) if level == 0 else (2, 7)))
            ball.spot[:] = 1
            skullparts += [ball, swap(ball, self.NAMES)]
        skullpart = join(skullparts)
        o = self.H(0, -.02, -.01)
        skullpart.P = o + (skullpart.P - o) * k['head']
        out = join(parts + [skullpart])
        if not np.isfinite(out.P).all():
            raise ValueError('not a number')
        out.P = self.shape(out.P)
        out.seed = np.where(out.kind == MANE, out.seed, noise(out.P, .03, 4))
        return out
