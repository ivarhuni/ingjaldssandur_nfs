"""Birds of the valley, one plan with the measures of each kind. They are drawn
level, as in flight. Two sets of wings: spread ones, and folded ones along the body;
the game shows one or the other (src/creatures/hide.ts, kinds 11 and 12)."""
from form import *

NAMES = ['body', 'neck', 'nape', 'head', 'tail', 'armL', 'handL', 'tipL', 'armR', 'handR', 'tipR', 'legL', 'footL', 'legR', 'footR']
PARENTS = ['', 'body', 'neck', 'nape', 'body', 'body', 'armL', 'handL', 'body', 'armR', 'handR', 'body', 'legL', 'body', 'legR']
B = lambda *n: [NAMES.index(x) for x in n]
FOLD = 12

# size of the body (half width, half height, half length), where the head stands, the bill, the wing and the tail.
KINDS = dict(
    tern=dict(body=(.036, .037, .108), leg=.030, neck=[(0, .010, .080), (0, .026, .110)], head=(0, .032, .138), skull=.0265, bill=(.040, .0060, .10), nec=(.032, .026),
              span=.40, chord=[(0, .034, -.042), (.18, .048, -.036), (.42, .070, -.018), (.70, .036, -.026), (.88, -.022, -.052), (1, -.086, -.090)], tail=(.085, .030, .115), fingers=0),
    gull=dict(body=(.080, .080, .200), leg=.075, neck=[(0, .025, .150), (0, .060, .205)], head=(0, .078, .255), skull=.047, bill=(.062, .0125, .55), nec=(.062, .046),
              span=.74, chord=[(0, .085, -.095), (.18, .115, -.090), (.42, .155, -.062), (.70, .095, -.060), (.88, .010, -.080), (1, -.085, -.105)], tail=(.130, .070, 0), fingers=0),
    raven=dict(body=(.078, .080, .185), leg=.080, neck=[(0, .020, .145), (0, .042, .200)], head=(0, .055, .250), skull=.046, bill=(.075, .0155, .75), nec=(.066, .052),
               span=.60, chord=[(0, .085, -.120), (.18, .110, -.125), (.42, .135, -.110), (.68, .105, -.110), (.80, .080, -.100), (.86, .060, -.080)], tail=(.215, .085, -.09), fingers=6),
    puffin=dict(body=(.068, .066, .120), leg=.045, neck=[(0, .015, .085), (0, .035, .115)], head=(0, .045, .145), skull=.041, bill=(.048, .0230, .30), nec=(.056, .046),
                span=.29, chord=[(0, .045, -.035), (.18, .056, -.036), (.42, .066, -.034), (.70, .046, -.034), (.88, .014, -.034), (1, -.030, -.040)], tail=(.045, .035, -.01), fingers=0),
    eider=dict(body=(.115, .100, .230), leg=.050, neck=[(0, .035, .170), (0, .090, .225)], head=(0, .125, .265), skull=.052, bill=(.072, .0190, .15), nec=(.066, .050),
               span=.50, chord=[(0, .085, -.085), (.18, .100, -.088), (.42, .118, -.076), (.70, .080, -.070), (.88, .025, -.062), (1, -.045, -.060)], tail=(.090, .060, -.03), fingers=0),
    swan=dict(body=(.200, .185, .440), leg=.150, neck=[(0, .150, .370), (0, .420, .480)], head=(0, .660, .560), skull=.055, bill=(.110, .0240, .20), nec=(.075, .045),
              span=1.10, chord=[(0, .160, -.200), (.18, .190, -.215), (.42, .220, -.200), (.70, .170, -.185), (.82, .125, -.165), (.88, .090, -.130)], tail=(.160, .110, -.05), fingers=5),
    plover=dict(body=(.048, .050, .095), leg=.085, neck=[(0, .018, .068), (0, .040, .092)], head=(0, .055, .110), skull=.0265, bill=(.026, .0052, .10), nec=(.036, .026),
                span=.33, chord=[(0, .040, -.042), (.18, .052, -.042), (.42, .070, -.034), (.70, .044, -.036), (.88, .000, -.044), (1, -.052, -.058)], tail=(.060, .034, -.01), fingers=0),
    oystercatcher=dict(body=(.060, .062, .140), leg=.095, neck=[(0, .018, .105), (0, .042, .140)], head=(0, .058, .168), skull=.033, bill=(.085, .0085, .05), nec=(.046, .034),
                       span=.42, chord=[(0, .055, -.060), (.18, .068, -.060), (.42, .088, -.048), (.70, .058, -.048), (.88, .005, -.056), (1, -.058, -.070)], tail=(.085, .045, -.01), fingers=0))


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Bird:
    def __init__(self, name):
        k = self.k = KINDS[name]
        self.name = name
        w, d, l = k['body']
        self.h = h = k['leg'] + d * .92
        self.at = lambda p: V(p[0], p[1] + h, p[2])
        x0 = w * .62
        self.x0, self.y0, self.z0 = x0, h + d * .52, l * .34
        s = k['span']
        lead = lambda q: np.interp(q, [c[0] for c in k['chord']], [c[1] for c in k['chord']])
        rest = {'body': (0, h, 0), 'neck': self.at(k['neck'][0]), 'nape': self.at(k['neck'][1]), 'head': self.at(k['head']), 'tail': (0, h + d * .15, -l * .82),
                'armL': (x0, self.y0, self.z0), 'handL': (x0 + .42 * s, self.y0, self.z0 + lead(.42) * .55), 'tipL': (x0 + .70 * s, self.y0, self.z0 + lead(.70) * .5),
                'legL': (w * .42, h - d * .62, -l * .06), 'footL': (w * .42, .012, -l * .02)}
        for n in ('arm', 'hand', 'tip', 'leg', 'foot'):
            a = rest[n + 'L']
            rest[n + 'R'] = (-a[0], a[1], a[2])
        self.BONES = [(n, p, tuple(float(v) for v in rest[n])) for n, p in zip(NAMES, PARENTS)]
        self.rest = rest
        q = V(*rest['head'])
        self.MEASURE = dict(stand=float(h), muzzle=[float(v) for v in q + V(0, 0, k['bill'][0] + k['skull'])], sole=[0, 0, 0], tall=float(max(.42, s * .9)), long=float(l * 2.4),
                            span=float(x0 + s), leg=float(k['leg']))
        self.HEAD = q
        self.SCALE = 330 / max(s, .3)

    def form(self):
        k, h = self.k, self.h
        w, d, l = k['body']
        f = Form(self.BONES)
        n0, n1, hd = self.at(k['neck'][0]), self.at(k['neck'][1]), self.at(k['head'])
        s = d * .5
        f.egg('body', (0, h, 0), (w, d, l), 0, soft=s)
        f.egg('body', (0, h - d * .10, l * .30), (w * .86, d * .86, l * .62), d * .4, soft=s)
        f.cone('tail', (0, h + d * .10, -l * .62), (0, h + d * .16, -l * 1.12), d * .52, d * .14, d * .4, wide=1.25, soft=s)
        r0, r1 = k['nec']
        long = np.linalg.norm(hd - n0)
        m = (r0 + r1) / 2
        f.cone('neck', n0, n1, r0, m, min(d * .45, long * .5), soft=s)
        f.cone('nape', n1, hd, m, r1 * .92, m * .22, soft=min(s, m) * .7)
        r = k['skull']
        f.egg('head', hd, (r * .86, r * .92, r * 1.12), r * .35, soft=r * .4)
        f.egg('head', hd + V(0, -r * .12, r * .7), (r * .50, r * .48, r * .62), r * .35, soft=r * .4)
        return f

    # ---- colours: second and third, 0 or 1, for a part of the bird
    def paint(self, part, where, s=None, c=None):
        P, n = part.P, len(part.P)
        k, h = self.k, self.h
        w, d, l = k['body']
        hd, r = self.at(k['head']), k['skull']
        y, z = (P[:, 1] - h) / d, P[:, 2] / l
        back = y > .22
        cap = (P[:, 1] > hd[1] + r * .10 - .25 * np.clip(hd[2] - P[:, 2], 0, 1)) & (P[:, 2] > hd[2] - r * 2.1)
        on_head = P[:, 2] > hd[2] - r * 1.1
        wing = where in ('wing', 'fold', 'tail')
        none = np.zeros(n, bool)
        two, three = none, none
        name = self.name
        if name == 'tern':
            two = cap & (where == 'body')
            three = np.full(n, True) if where in ('wing', 'fold') else (back & (z < .55) if where == 'body' else none)
        elif name == 'gull':
            two = (s > .80) if where == 'wing' else (P[:, 2] < -l * .92) if where == 'fold' else none
            three = np.full(n, True) if where in ('wing', 'fold') else ((y > .34) & (z < .5) if where == 'body' else none)
            if where == 'wing':
                three &= ~((c > .86) & (s < .8))
        elif name == 'puffin':
            cheek = on_head & (np.abs(P[:, 0]) > r * .42) & (P[:, 1] < hd[1] + r * .42) & (P[:, 1] > hd[1] - r * .75)
            if where == 'body':
                two = (y > .02) | ((P[:, 2] > l * .62) & (P[:, 2] < hd[2] + r * 2) & (P[:, 1] > h + d * .1))
                two = (two | on_head) & ~cheek
                three = cheek
            else:
                two = np.full(n, True)
        elif name == 'eider':
            if where == 'body':
                two = ((y < .12) & (z < .62)) | (z < -.72) | (cap & on_head & (P[:, 1] > hd[1] + r * .28))
                three = (~on_head) & (P[:, 1] > hd[1] - r * .9) & (P[:, 2] < hd[2] - r * .55) & (P[:, 2] > l * .55)
            elif where == 'wing':
                two = (s > .45) | (c > .72)
            elif where == 'fold':
                two = P[:, 1] < h - d * .02
            else:
                two = np.full(n, True)
        elif name == 'plover':
            if where == 'body':
                edge = .22 + .55 * np.clip(z - .45, 0, 1)
                two = (y < edge - .20) | (on_head & (P[:, 1] < hd[1] + r * .22) & (P[:, 2] > hd[2] - r * .3))
                three = (y > edge + .16) & ~(on_head & (P[:, 1] < hd[1] + r * .5))
            else:
                three = np.full(n, True)
        elif name == 'oystercatcher':
            if where == 'body':
                two = (y > .10) | (z > .56)
            elif where == 'wing':
                two = ~((c > .45) & (c < .8) & (s < .85))
            elif where == 'fold':
                two = np.full(n, True)
            else:
                two = P[:, 2] < -l * 1.25
        part.belly = two.astype(float)
        part.face[:] = 0
        part.legs[:] = 0
        part.spot = np.where(three & ~two, 0., 1.)
        return part

    def wing(self, level):
        k = self.k
        span, chord = k['span'], np.array(k['chord'])
        ns, nc = ((19, 7), (9, 4), (5, 2))[level]
        end = chord[-1, 0]
        S = np.linspace(0, end, ns)
        lead, trail = np.interp(S, chord[:, 0], chord[:, 1]), np.interp(S, chord[:, 0], chord[:, 2])
        # Rounded, not the straight lines between a few measures.
        if level < 2:
            for _ in range(3):
                lead[1:-1] = .25 * lead[:-2] + .5 * lead[1:-1] + .25 * lead[2:]
                trail[1:-1] = .25 * trail[:-2] + .5 * trail[1:-1] + .25 * trail[2:]
        P, s_, c_ = [], [], []
        for i, s in enumerate(S):
            for j in range(nc):
                c = j / (nc - 1)
                z = lead[i] + (trail[i] - lead[i]) * c
                if level == 0 and j == nc - 1 and s > .04:
                    z -= .010 * (i % 2) * span / .4          # the ends of the feathers
                camber = .10 * (lead[i] - trail[i]) * (1 - (2 * c - .7) ** 2) * (1 - .6 * s)
                P.append((self.x0 + s * span, self.y0 + camber, self.z0 * .55 + z))
                s_.append(s)
                c_.append(c)
        T = [q for i in range(ns - 1) for j in range(nc - 1) for a in (i * nc + j,) for q in ((a, a + 1, a + nc + 1), (a, a + nc + 1, a + nc))]
        parts = [self.sheet(P, T, s_, c_, WING)]
        m = k['fingers']
        if m and level < 2:
            # The outer primaries stand apart like fingers.
            z0, z1 = lead[-1], trail[-1]
            for q in range(m):
                f = q / (m - 1)
                a = np.radians(np.interp(f, (0, 1), (-16, 42)))
                base = V(self.x0 + (end - .06) * span, self.y0 + .002 * q, self.z0 * .55 + z0 + (z1 - z0) * (.10 + .75 * f))
                go = V(np.cos(a), 0, -np.sin(a))
                across = V(np.sin(a), 0, np.cos(a))
                long = (1 - end + .06) * span * np.interp(f, (0, .25, .6, 1), (.92, 1.12, 1.05, .78))
                P, T, s_, c_ = [], [], [], []
                for i, t in enumerate((0, .45, .8, 1)):
                    wide = (z0 - z1) * .17 * (1.1, 1., .8, .12)[i]
                    for j in (-1, 1):
                        P.append(base + go * long * t + across * wide * j + V(0, .10 * long * t * t, 0))
                        s_.append(end + (1 - end) * t)
                        c_.append(.5 + .3 * j)
                T = [x for i in range(3) for x in ((2 * i, 2 * i + 1, 2 * i + 3), (2 * i, 2 * i + 3, 2 * i + 2))]
                parts.append(self.sheet(P, T, s_, c_, WING))
        w = join(parts)
        return self.paint(w, 'wing', w.t, w.u)

    def sheet(self, P, T, s, c, kind, bones=None):
        P, T, s, c = np.array(P, float), np.array(T), np.array(s, float), np.array(c, float)
        fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
        if fn[:, 1].sum() < 0:
            T, fn = T[:, ::-1], -fn
        N = np.zeros_like(P)
        for i in range(3):
            np.add.at(N, T[:, i], fn)
        N /= np.linalg.norm(N, axis=1, keepdims=True).clip(1e-9)
        if bones is None:
            hand, tip = smooth(.34, .50, s), smooth(.62, .80, s)
            root = 1 - smooth(-.02, .10, s)
            share = np.stack([(1 - hand) * (1 - .7 * root), hand * (1 - tip), tip], 1)
            b = np.tile(B('armL', 'handL', 'tipL'), (len(P), 1))
            share[:, 0] = 1 - share[:, 1] - share[:, 2]
        else:
            b, share = np.tile(bones, (len(P), 1)), np.tile((1., 0, 0), (len(P), 1))
        return Part(P, N, T, b, share, kind, .95, s, c)

    def tail(self, level):
        long, wide, fork = self.k['tail']
        w, d, l = self.k['body']
        y, z = self.h + d * .20, -l * .95
        m = (9, 5, 3)[level]
        P, s_, c_ = [], [], []
        for i in range(m):
            a = 2 * i / (m - 1) - 1
            far = long * (1 + fork / long * (abs(a) ** 1.6 - .35 if fork > 0 else -(abs(a) ** 2) * -1)) if fork > 0 else long + fork * abs(a) ** 1.7
            root = V(a * w * .34, y, z + l * .16)
            tip = V(a * wide * (1.25 if fork <= 0 else 1.0), y - .01 * abs(a) * long, z - far)
            for t in (0, .55, 1):
                P.append(root + (tip - root) * t)
                s_.append(t)
                c_.append(a * .5 + .5)
        T = [q for i in range(m - 1) for j in range(2) for a in (i * 3 + j,) for q in ((a, a + 1, a + 4), (a, a + 4, a + 3))]
        return self.paint(self.sheet(P, T, s_, c_, FEATHER, B('tail', 'tail', 'tail')), 'tail')

    def folded(self, level):
        """The closed wing: a long leaf along the flank whose tip crosses the tail."""
        w, d, l = self.k['body']
        h = self.h
        f = Form(self.BONES)
        f.egg('body', (w * .74, h + d * .16, l * .02), (w * .34, d * .62, l * .74), 0)
        f.cone('body', (w * .66, h + d * .24, -l * .35), (w * .16, h + d * .28, -l * 1.22), d * .40, d * .07, d * .3)
        P, T = skin(f, (d * .22, d * .42, d * .8)[level], (0.0001 - w * .5, h - d * .7, -l * 1.5), (w * 1.3, h + d * 1.1, l))
        N = f.normal(P)
        keep = np.where(P[:, 0] > 0, 1, 0).astype(bool)
        T = T[keep[T].all(1)]
        P, idx = P, T
        used = np.zeros(len(P), bool)
        used[T.ravel()] = True
        to = np.cumsum(used) - 1
        P, N, T = P[used], N[used], to[T]
        n = len(P)
        t = np.clip((l * .8 - P[:, 2]) / (l * 2), 0, 1)
        u = np.clip(.5 + (P[:, 1] - h) / d * .5, 0, 1)
        return self.paint(Part(P, N, T, np.tile(B('body', 'body', 'body'), (n, 1)), np.tile((1., 0, 0), (n, 1)), FOLD, np.clip(.75 + .25 * N[:, 1], .4, 1), t, u), 'fold')

    def beak(self, level):
        k = self.k
        long, thick, hook = k['bill']
        hd, r = self.at(k['head']), k['skull']
        a = hd + V(0, -r * .10, r * .95)
        n = (8, 4, 2)[level]
        t = np.linspace(0, 1, n)
        P = np.stack([0 * t, a[1] - hook * thick * 1.2 * t ** 3 - long * .06 * t, a[2] + long * t], 1)
        rad = thick * (1 - t ** (2.2 if self.name == 'puffin' else 1.4)) ** .75 + thick * .10
        return tube(P, rad, (10, 6, 3)[level], B('head', 'head', 'head'), (1, 0, 0), BILL, oval=.36 if self.name == 'puffin' else 1.15 if self.name in ('eider', 'swan') else .62)

    def leg(self, level):
        x, y, z = self.rest['legL']
        long = y - .006
        r = max(.0032, self.k['skull'] * .10)
        shank = tube([V(x, y, z), V(x, y - long * .45, z - long * .10), V(x, .010, z + long * .02)], (r * 1.8, r, r), (6, 4, 3)[level], B('legL', 'legL', 'legL'), (1, 0, 0), BILL, up=V(0, 0, 1))
        shank.t[:] = 0
        parts = [shank]
        if level < 2:
            web = self.name in ('tern', 'gull', 'puffin', 'eider', 'swan')
            toe = self.k['skull'] * (.95 if web else 1.15)
            for a in (-.5, 0, .5):
                q = tube([V(x, .007, z + long * .02), V(x + np.sin(a) * toe * .55, .008, z + np.cos(a) * toe * .55), V(x + np.sin(a) * toe, .003, z + np.cos(a) * toe)], (r, r * .85, r * .4), (4, 3, 3)[level],
                         B('footL', 'footL', 'footL'), (1, 0, 0), BILL)
                q.t[:] = 0
                parts.append(q)
            if web:
                pts = [V(x, .005, z + long * .02)] + [V(x + np.sin(a) * toe * .94, .003, z + np.cos(a) * toe * .94) for a in (-.5, 0, .5)]
                w = self.sheet(pts, [(0, 1, 2), (0, 2, 3)], (0, 0, 0, 0), (0, .3, .6, 1), BILL, B('footL', 'footL', 'footL'))
                parts.append(w)
        out = join(parts)
        out.belly[:] = 1                 # the shader tells legs from bills by this
        return out

    def build(self, level):
        k, h = self.k, self.h
        w, d, l = k['body']
        f = self.form()
        hd, r = self.at(k['head']), k['skull']
        parts = []
        size = (min(d * .15, r * .24), d * .34, d * .62)[level]
        P, T = skin(f, size, (-w * 1.5, h - d * 1.5, -l * 1.5), (w * 1.5, max(h + d * 1.5, hd[1] + r * 1.5), hd[2] + r * 2.2))
        b, s = f.weights(P)
        N = f.normal(P, min(2e-3, d * .04))
        skin_ = Part(P, N, T, b, s, FEATHER, f.open(P, N, l * .8))
        skin_.t = np.clip((l - P[:, 2]) / (2 * l), 0, 1)
        skin_.u = np.clip(.5 + np.arctan2(P[:, 0], P[:, 1] - h) / 6.283, 0, 1)
        parts.append(self.paint(skin_, 'body'))
        wing = self.wing(level)
        fold = self.folded(level)
        leg = self.leg(level)
        parts += [wing, swap(wing, NAMES), fold, swap(fold, NAMES), leg, swap(leg, NAMES), self.tail(level), self.beak(level)]
        if level < 2:
            # Where a line out of the head comes through the skin, whatever the neck adds to it.
            q, go = hd + V(0, r * .17, r * .46), unit(V(.96, .06, .20))
            t = np.linspace(0, r * 3, 400)
            t = t[np.argmax(f(q + go * t[:, None]) > 0)]
            size = r * (.21 if self.name in ('tern', 'plover', 'oystercatcher', 'puffin') else .16)
            ball = eye(q + go * (t - size * .62), go, size, B('head', 'head', 'head'), (1, 0, 0), *((4, 12) if level == 0 else (1, 6)))
            parts += [ball, swap(ball, NAMES)]
        out = join(parts)
        out.seed = noise(out.P, .02, 3)
        return out
