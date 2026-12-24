"""What the houses share: walls with real thickness, windows, doors, iron roofs, gutters, lamps."""
import numpy as np
from kit import WAVE, lines, tint, unit

WHITE, TRIM, ZINC, IRON, STONE, DARK = 0xefece4, 0xf3f2ec, 0xa3adb0, 0x3a4449, 0x9a9c98, 0x14191c


def fade(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def rain_marks(openings, h, age=.6, base=0.):
    """Where water has run: from the ends of the sills, down from the eaves, and earth thrown up at the foot."""
    def at(x, y):
        s = .55 * np.exp(-np.maximum(y - base, 0) / .22) + .12 * fade(y, h - .5, h)
        for ox, oy, w, hh, *_ in openings:
            under = np.maximum(oy - hh / 2 - y, 0)
            side = np.abs(x - ox) - w / 2
            wide = 1 - fade(side, .02, .16)
            ends = .42 + .58 * np.exp(-((np.abs(np.abs(x - ox) - w / 2)) / .11) ** 2)
            s = np.maximum(s, np.where(under > 0, wide * ends * np.exp(-under / .75), 0))
        return np.clip(age * s, 0, 1)
    return at


def arris(m, x, z, r, y0, y1, surf, color, uv=(0, 0), stain=None, step=.55):
    """The rounded edge where a wall meets the next one on its right: quarter round about (x, z)."""
    if m.level or y1 - y0 < .01:
        return
    t = np.linspace(0, np.pi / 2, 4)
    ys = lines(y0, y1, (), step)
    a, b = np.meshgrid(t, ys)
    P = np.stack([x + r * np.sin(a), b, z + r * np.cos(a)], -1).reshape(-1, 3)
    N = np.stack([np.sin(a), 0 * a, np.cos(a)], -1).reshape(-1, 3)
    n, k = 3, len(ys) - 1
    i, j = np.meshgrid(np.arange(n), np.arange(k))
    q = (j * (n + 1) + i).ravel()
    F = np.concatenate([np.stack([q, q + 1, q + n + 2], 1), np.stack([q, q + n + 2, q + n + 1], 1)])
    m.emit(P, N, np.stack([x + r * a.ravel() + uv[0], b.ravel() + uv[1]], 1), F, surf, color, stain=0. if stain is None else stain(np.full(b.size, x), b.ravel()), wear=.4)


def wall(m, width, h, openings=(), color=WHITE, surf='render', foot=-2.6, base=0., top=None, z=0., age=.6, plinth=None, stain=None, uv=(0, 0), step=.55, wear=.4):
    """A wall in its own frame: x to the right as one looks at it, y up, z out. openings: (x, y, w, h, depth) by their centres."""
    fine = m.level == 0
    near = (.06, .2) if fine else ()
    xs, ys = [], [base]
    for x, y, w, hh, *_ in openings:
        xs += [x - w / 2, x + w / 2]; ys += [y - hh / 2, y + hh / 2]
    crown = h if top is None else float(np.max(top(np.linspace(-width / 2, width / 2, 65))))
    if top is not None:
        xs += [0.]
    if plinth:
        ys += [plinth[0]]
    us = lines(-width / 2, width / 2, xs, step if fine else 1.6 if m.level == 1 else 99, near)
    vs = lines(foot, crown, [y for y in ys if foot < y < crown] + ([base + .12, base + .3, h - .08, h - .3] if fine else []) + ([h] if top is not None else []), step if fine else 1.6 if m.level == 1 else 99, near[:1])

    def hole(a, b):
        out = np.zeros(a.shape, bool)
        for x, y, w, hh, *_ in openings:
            out |= (np.abs(a - x) < w / 2) & (np.abs(b - y) < hh / 2)
        return out
    marks = stain or rain_marks(openings, h, age, base)
    if plinth:
        split, tone, out = plinth
        m.grid([0, 0, z + out], [1, 0, 0], [0, 1, 0], us, vs[vs <= split + 1e-6], 'smooth', tone, hole, uv=uv, stain=marks)
        m.quad((-width / 2, split, z + out), (width / 2, split, z + out), (width / 2, split + out * .7, z), (-width / 2, split + out * .7, z), 'smooth', tone, div=.6)
        arris(m, width / 2, z, out, foot, split, 'smooth', tone, uv, marks, step)
        vs = vs[vs >= split - 1e-6]
    m.grid([0, 0, z], [1, 0, 0], [0, 1, 0], us, vs, surf, color, hole, top, uv, stain=marks, wear=wear)
    if surf == 'render' and width > 1.5:
        arris(m, width / 2 - .014, z - .014, .017, vs[0], h if top is not None else crown, surf, color, uv, marks, step)
    for x, y, w, hh, depth, *_ in openings:
        if not depth:
            continue
        x0, x1, y0, y1, b = x - w / 2, x + w / 2, y - hh / 2, y + hh / 2, z - depth
        zz = z + (plinth[2] if plinth and y0 < plinth[0] else 0)
        side = 'render' if surf in ('render', 'iron') else surf
        m.quad((x0, y0, zz), (x0, y0, b), (x0, y1, b), (x0, y1, zz), side, color, div=.4)
        m.quad((x1, y0, b), (x1, y0, zz), (x1, y1, zz), (x1, y1, b), side, color, div=.4)
        m.quad((x0, y1, b), (x1, y1, b), (x1, y1, zz), (x0, y1, zz), side, color, div=.4)
        m.quad((x0, y0, zz), (x1, y0, zz), (x1, y0, b), (x0, y0, b), side, color, div=.4)


STYLES = {'lace': .1, 'drapes': .3, 'plants': .5, 'blind': .7, 'bare': .9, 'shed': 1.}


def window(m, x, y, w, h, bars=(), seed=.5, lit=1., style='drapes', depth=.12, color=TRIM, sill=True, band=.0, ajar=0, frame=.055, wood='paint'):
    """In the frame of its wall, centre of the opening. bars: ('v', place) and ('h', place) as shares of the pane from its centre."""
    with m.at(x, y, 0):
        a, b = w / 2, h / 2
        back = -depth
        glass = back + .03
        m.quad((-a, -b, glass), (a, -b, glass), (a, b, glass), (-a, b, glass), 'glass', (min(w / 4, 1), min(h / 4, 1), seed), stain=lit, wear=STYLES[style], ao=1.)
        if m.level < 2:
            f = frame
            put = lambda px, py, pw, ph, d=.062, zz=0.: m.box(px, py, back + .025 + zz, pw, ph, d, wood, color, bevel=.005, skip='z')
            put(-a + f / 2, 0, f, h); put(a - f / 2, 0, f, h)
            put(0, b - f / 2, w - 2 * f, f); put(0, -b + f / 2, w - 2 * f, f)
            for way, at in bars:
                if way == 'v':
                    put(at * w, 0, .05, h - 2 * f, .066)
                else:
                    put(0, at * h, w - 2 * f, .046, .058)
            # The light that opens has a frame of its own.
            if m.level == 0 and w > .8 and bars and bars[0][0] == 'v':
                x0, x1 = bars[0][1] * w + .025, a - f
                if x1 - x0 > .2:
                    top = next((at * h for way, at in bars if way == 'h'), b - f)
                    for px, py, pw, ph in ((x0 + .016, (top - b + f) / 2, .032, top + b - f), (x1 - .016, (top - b + f) / 2, .032, top + b - f),
                                           ((x0 + x1) / 2, top - .018, x1 - x0, .034), ((x0 + x1) / 2, -b + f + .016, x1 - x0, .032)):
                        put(px, py, pw, ph, .05, .022)
                    m.box(x0 + .03, -.05 * h, back + .085, .016, .09, .02, 'metal', 0xb9b39f, bevel=.002)
        if sill and m.level < 2:
            _sill(m, a, b, depth, 0xe4e2da if sill is True else sill)
        if band and m.level < 2:
            t = .016
            for px, py, pw, ph in ((-a - band / 2, 0, band, h), (a + band / 2, 0, band, h), (0, b + band / 2, w + 2 * band, band)):
                m.box(px, py, t / 2, pw, ph, t, 'render', color, bevel=.006, skip='z', div=0)


def _sill(m, a, b, depth, color):
    """A cast sill that falls outwards, with a drip."""
    y = -b
    p = [(-depth + .02, y + .012), (.055, y - .022), (.055, y - .062), (-.0, y - .058)]
    a += .06
    for (z0, y0), (z1, y1) in zip(p, p[1:]):
        m.quad((-a, y1, z1), (a, y1, z1), (a, y0, z0), (-a, y0, z0), 'render', color, div=.5)
    for s in (-1, 1):
        q = [(s * a, y0, z0) for z0, y0 in p]
        m.poly(q if s > 0 else q[::-1], 'render', color)


def door(m, x, floor, w, h, color, glass=None, depth=.16, frame=TRIM, seed=.3, lit=1., hinge=-1, boards=False, panels=True):
    """A leaf in a white frame, set back in the wall. glass: (y from the floor, w, h)."""
    with m.at(x, floor, 0):
        b = -depth
        if m.level == 2:
            m.quad((-w / 2, 0, b), (w / 2, 0, b), (w / 2, h, b), (-w / 2, h, b), 'paint', color)
            return
        f = .07
        for px, py, pw, ph in ((-w / 2 + f / 2, h / 2, f, h), (w / 2 - f / 2, h / 2, f, h), (0, h - f / 2, w - 2 * f, f)):
            m.box(px, py, b + .035, pw, ph, .09, 'paint', frame, bevel=.006, skip='z')
        lw, lh, z = w - 2 * f, h - f - .02, b + .02
        surf = 'wood' if boards else 'paint'
        if glass:
            gy, gw, gh = glass
            m.grid([0, .02, z], [1, 0, 0], [0, 1, 0], lines(-lw / 2, lw / 2, (-gw / 2, gw / 2), .4), lines(0, lh, (gy - gh / 2, gy + gh / 2), .5), surf, color,
                   lambda u, v: (abs(u) < gw / 2) & (abs(v - gy) < gh / 2), stain=lambda u, v: .5 * np.exp(-v / .2))
            m.quad((-gw / 2, gy - gh / 2 + .02, z - .015), (gw / 2, gy - gh / 2 + .02, z - .015), (gw / 2, gy + gh / 2 + .02, z - .015), (-gw / 2, gy + gh / 2 + .02, z - .015), 'glass',
                   (gw / 4, gh / 4, seed), stain=lit, wear=STYLES['lace'], ao=1.)
            for px, py, pw, ph in ((-gw / 2 - .014, gy, .03, gh + .058), (gw / 2 + .014, gy, .03, gh + .058), (0, gy + gh / 2 + .014, gw, .03), (0, gy - gh / 2 - .014, gw, .03)):
                m.box(px, py + .02, z + .008, pw, ph, .022, surf, color, bevel=.004, skip='z')
        else:
            m.quad((-lw / 2, .02, z), (lw / 2, .02, z), (lw / 2, lh + .02, z), (-lw / 2, lh + .02, z), surf, color, div=.5)
        if panels and m.level == 0:
            low = (glass[0] - glass[2] / 2 - .16) if glass else lh * .42
            for px, pw in ((-lw * .235, lw * .36), (lw * .235, lw * .36)):
                for r, d in ((0, .014), (.05, .02)):
                    m.box(px, .16 + (low - .16) / 2, z + d / 2, pw - 2 * r, low - .16 - 2 * r, d, surf, color, bevel=.008, skip='z')
            if not glass:
                for px, pw in ((-lw * .235, lw * .36), (lw * .235, lw * .36)):
                    m.box(px, lh * .72, z + .008, pw, lh * .42, .016, surf, color, bevel=.008, skip='z')
        m.box(0, .075, z + .008, lw - .03, .13, .01, 'metal', 0xb0a98f, bevel=.002, skip='z', stain=.5)
        s = -hinge
        hx = s * (lw / 2 - .075)
        m.box(hx, 1.02, z + .008, .045, .2, .012, 'metal', 0xc4b27c, bevel=.003, skip='z')
        m.tube([(hx, 1.06, z + .01), (hx, 1.06, z + .055), (hx - s * .11, 1.055, z + .055)], .009, 'metal', 0xd2be83, n=6)
        for y in (.3, h - .35):
            m.tube([(-s * (lw / 2 + .004), y - .05, z + .012), (-s * (lw / 2 + .004), y + .05, z + .012)], .009, 'metal', 0x8d8a80, n=6)


def steps(m, floor, w, run=.3, first=.95, foot=-1.6, rail=0, color=0xaaa9a2, n=None, x=0.):
    """Cast steps up to a door at 'floor', the top one a landing."""
    n = n or max(1, round(floor / .17))
    rise = floor / n
    with m.at(x):
        z = 0.
        for j in range(n):
            d = first if j == 0 else run
            y = floor - j * rise
            ww = w + (0 if j == 0 else .0)
            us, ds = lines(-ww / 2, ww / 2, (), .4), lines(0, d, (d - .04,), .4)
            m.grid([0, y, z + d], [1, 0, 0], [0, 0, -1], us, d - ds[::-1], 'smooth', color, stain=.18, wear=.9)
            m.quad((-ww / 2, y - rise if j < n - 1 else foot, z + d), (ww / 2, y - rise if j < n - 1 else foot, z + d), (ww / 2, y, z + d), (-ww / 2, y, z + d), 'smooth', color, div=.35, stain=.3)
            for s in (-1, 1):
                q = [(s * ww / 2, foot, z + d), (s * ww / 2, foot, z), (s * ww / 2, y, z), (s * ww / 2, y, z + d)]
                m.quad(*(q if s > 0 else [q[1], q[0], q[3], q[2]]), 'smooth', color, div=.4, stain=.3)
            z += d
        if rail and m.level < 2:
            for s in ((-1, 1) if rail == 2 else (rail,)):
                px = s * (w / 2 - .05)
                slope = rise / run
                end = first + (n - 1) * run - .06
                low = floor - (n - 1) * rise
                P = [(px, floor + .9, .03), (px, floor + .9, first - .05), (px, low + .9, end), (px, low + .82, end + .07), (px, low - .02, end + .07)]
                m.tube(P, .019, 'metal', ZINC, n=8)
                m.tube([(px, floor, first - .08), (px, floor + .9, first - .08)], .016, 'metal', ZINC, n=6)
                m.tube([(px, floor + .45, .03), (px, floor + .45, first - .05), (px, low + .45, end + .05)], .012, 'metal', ZINC, n=6)
        return z


def drift(x, k=0.):
    """Slow waves without a pattern, -1 to 1."""
    return (np.sin(x * 1.31 + k * 2.1) + .7 * np.sin(x * 2.77 + k * 4.7 + 1.) + .45 * np.sin(x * 6.1 + k * 1.3)) / 1.9


def snowed(m, a, b, c, d, eaves=True, depth=.16, ice=1.):
    """Snow on a roof face with the corners of sheet(): thicker above, a rounded edge that hangs over the eaves, and icicles below it."""
    a, b, c, d = (np.asarray(p, float) for p in (a, b, c, d))
    low = a if np.linalg.norm(b - a) > .1 else d
    n = unit(np.cross(b - a, d - a) if np.linalg.norm(d - a) > np.linalg.norm(c - b) else np.cross(b - a, c - b))
    along, L = unit(b - a), np.linalg.norm(b - a)
    fall = np.cross(along, n)
    fall = fall if fall[1] < 0 else -fall
    rise = max(np.linalg.norm(((c + d) - (a + b)) / 2), .3)
    seed = float(np.abs(a).sum() + n[0] * 3 + n[2])
    step = (.42 if L < 14 else .62, 1.3, 99)[m.level]
    s = np.linspace(0, 1, max(2, int(np.ceil(L / step)) + 1))
    t = np.linspace(0, 1, max(2, int(np.ceil(rise / step)) + 1))
    # The rounded lip: three more rows below the first.
    curl = [(-.14, -.42), (-.185, .10), (-.145, .62), (-.06, .93)] if m.level == 0 else [(-.17, -.2), (-.08, .8)]
    rows = [(None, *q) for q in curl] + [(v, 0, 1) for v in t]
    P = []
    # In places the sun has let the lower part go, and the colour of the roof shows.
    gone = .55 * np.clip((drift(s * L * .23, seed) - .42) * 5, 0, 1)
    if L > 4:
        for k in range(1 if L < 9 else 2):
            mid, half = L * ((.24 + .52 * (seed * .7311 % 1) + .43 * k) % 1), min(1.3 + 1.9 * ((seed * .317 + .37 * k) % 1), L * .22)
            gone = np.maximum(gone, (1 - .45 * k) * np.clip((half - np.abs(s * L - mid) + .35 * drift(s * L * 2.1, seed + 4 + k)) / .4, 0, 1))
    for v, out, h in rows:
        vv = 0. if v is None else v
        start = gone * .86
        q = start + (1 - start) * vv
        A, B = a + (b - a) * s[:, None], d + (c - d) * s[:, None]
        line = A * (1 - q[:, None]) + B * q[:, None]
        # Along the wind side it is thin, in the lee and under the ridge deep.
        thick = depth * (.72 + .22 * drift(s * L * .9 + vv * rise * 1.7, seed) + .12 * drift(vv * rise * 2.3 + s * L * .3, seed + 2))
        edge = np.minimum(np.minimum(s, 1 - s) * L / .13, 1) if np.linalg.norm(c - d) > .2 * L else np.ones(len(s))
        top = np.minimum((1 - vv) * rise / .10, 1) * .35 + .65
        thick = np.maximum(thick * np.sqrt(np.clip(edge, .04, 1)) * top, .012)
        P.append(line + n * (thick * h)[:, None] - fall * out * (1. if eaves else .15) * (.7 + .3 * drift(s * L * 1.7, seed))[:, None])
    P = np.array(P)
    N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
    if (N.reshape(-1, 3) @ n).mean() < 0:
        N = -N
    k, w = len(rows), len(s)
    i, j = np.meshgrid(np.arange(w - 1), np.arange(k - 1))
    q = (j * w + i).ravel()
    F = np.concatenate([np.stack([q, q + 1, q + w + 1], 1), np.stack([q, q + w + 1, q + w], 1)])
    X = P.reshape(-1, 3)
    if np.cross(X[F[0, 1]] - X[F[0, 0]], X[F[0, 2]] - X[F[0, 0]]) @ N.reshape(-1, 3)[F[0, 0]] < 0:
        F = F[:, ::-1]
    uv = np.stack([np.tile(s * L, k), np.repeat([0 if r[0] is None else r[0] * rise for r in rows], w)], 1)
    with m.named('snow'):
        m.emit(X, N.reshape(-1, 3), uv, F, 'snow', 0xeef2f6)
        if eaves and ice and m.level < 2:
            r = np.random.default_rng(int(seed * 1000) % 9973)
            x = .1
            while x < L - .1:
                wet = drift(np.array([x * .9]), seed + 5)[0]
                if wet > -.25 and np.interp(x / L, s, gone) < .5:
                    long = (.07 + .46 * r.random() ** 2. * (.5 + wet)) * ice
                    p = a + along * x + fall * .135 - n * .03
                    rad = .012 + .036 * long
                    down = np.array([.02 * r.normal(), -1, .02 * r.normal()]) * long
                    sides = 5 if m.level == 0 else 3
                    u = np.linspace(0, 2 * np.pi, sides + 1)
                    ring = np.stack([np.cos(u), 0 * u, np.sin(u)], 1)
                    Q = np.vstack([p + ring * rad, p + down * .45 + ring * rad * .55, p + down + ring * .001])
                    M = np.tile(unit(ring + [0, -.12, 0]), (3, 1))
                    ii, jj = np.meshgrid(np.arange(sides), np.arange(2))
                    g = (jj * (sides + 1) + ii).ravel()
                    m.emit(Q, M, np.stack([np.tile(u * rad, 3), np.repeat([0, .45 * long, long], sides + 1)], 1),
                           np.concatenate([np.stack([g, g + 1, g + sides + 2], 1), np.stack([g, g + sides + 2, g + sides + 1], 1)]), 'ice', 0xcfe2ee, ao=.9)
                    x += r.uniform(.05, .16) if m.level == 0 else r.uniform(.25, .5)
                else:
                    x += .2


def sheet(m, a, b, c, d, color, wear=.3, lip=True, div=.7, surf='iron', under=True):
    """Corrugated iron: a to b along the eaves, left to right as seen from outside, c and d above b and a."""
    a, b, c, d = (np.asarray(p, float) for p in (a, b, c, d))
    m.quad(a, b, c, d, surf, color, div=div, wear=wear)
    if under and surf == 'iron':
        snowed(m, a, b, c, d, eaves=lip)
    n = unit(np.cross(b - a, d - a) if np.linalg.norm(d - a) > np.linalg.norm(c - b) else np.cross(b - a, c - b))
    if m.level < 2 and lip:
        # Whoever stands below sees the under side of what hangs over.
        up = unit(np.cross(n, unit(b - a)))
        in_a, in_b = (d - a) / max(abs((d - a) @ up), .4), (c - b) / max(abs((c - b) @ up), .4)
        w = min(.42, .9 * max((d - a) @ up, (c - b) @ up))
        m.quad(b - n * .012, a - n * .012, a + in_a * w - n * .012, b + in_b * w - n * .012, 'metal', tint(color) * .72, div=1.2, wear=wear * .8)
    if m.level == 0 and lip and surf == 'iron':
        # The cut edge shows its waves.
        L = np.linalg.norm(b - a)
        u = unit(b - a)
        k = int(L / WAVE * (4 if L < 14 else 3))
        t = np.linspace(0, L, k + 1)
        w = .0085 * np.cos((t - L / 2) * 2 * np.pi / WAVE)
        down = -np.cross(n, u)
        top = a + t[:, None] * u + (w + .002)[:, None] * n + down * .004
        low = a + t[:, None] * u + (w - .010)[:, None] * n + down * .004
        P = np.vstack([low, top])
        i = np.arange(k)
        F = np.concatenate([np.stack([i, i + 1, i + k + 2], 1), np.stack([i, i + k + 2, i + k + 1], 1)])
        m.emit(P, np.tile(unit(down + .4 * n), (len(P), 1)), np.stack([np.tile(t - L / 2, 2), np.zeros(2 * k + 2)], 1), F, 'metal', color, wear=wear * .7)
    return n


def ridge(m, a, b, n1, n2, color, width=.17, lift=.016, roll=True, wear=.3):
    """A folded cap along a ridge or a hip, over the faces with the normals n1 and n2."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = unit(b - a)
    for n in (n1, n2):
        o = n2 if n is n1 else n1
        s = np.cross(n, t)
        if s @ o > 0:           # away from the other face
            s = -s
        p = [a + n * lift, b + n * lift, b + n * lift + s * width, a + n * lift + s * width]
        if np.cross(p[1] - p[0], p[3] - p[0]) @ n < 0:
            p = [p[1], p[0], p[3], p[2]]
        m.quad(*p, 'metal', color, div=1.2, wear=wear)
        if m.level == 0:
            q = [p[2], p[3], p[3] - n * lift, p[2] - n * lift]
            if np.cross(q[1] - q[0], q[3] - q[0]) @ s < 0:
                q = [q[1], q[0], q[3], q[2]]
            m.quad(*q, 'metal', color, wear=wear)
    if roll and m.level == 0:
        up = unit(np.asarray(n1) + n2)
        m.tube([a + up * (lift + .004), b + up * (lift + .004)], .022, 'metal', color, n=8, wear=wear)


def gutter(m, a, b, color=ZINC, r=.056, brackets=.85):
    """Half a pipe under the eaves from a to b, the wall on the left hand of who walks it."""
    if m.level == 2:
        return
    n = 7 if m.level == 0 else 4
    t = np.linspace(-np.pi, 0, n)
    out = [(r + r * np.cos(x), r * np.sin(x)) for x in t]
    m.rail(out, a, b, 'metal', color, div=1.5)
    if m.level == 0:
        m.rail([((r - .004) * np.cos(x) + r, (r - .004) * np.sin(x)) for x in t[::-1]], a, b, 'metal', 0x6d7577, div=1.5, stain=.6)
        a, b = np.asarray(a, float), np.asarray(b, float)
        L = np.linalg.norm(b - a)
        d = (b - a) / L
        x = np.cross(d, [0, 1, 0])
        for e, s in ((a, -1), (b, 1)):
            p = [e + x * u + np.array([0, v, 0]) for u, v in out]
            m.poly(p if s < 0 else p[::-1], 'metal', color)
        for k in range(1, int(L / brackets) + 1):
            e = a + d * (k - .5) * L / int(L / brackets)
            p = [e + x * (u * 1.0) + np.array([0, v * 1.08, 0]) for u, v in [(-.01, 0)] + out]
            m.tube(p, .0055, 'metal', color, n=4, caps=False)


def downpipe(m, top, wall_x, foot, color=ZINC, r=.038, side=1, shoe=True):
    """From the gutter at 'top' (x, y, z), back to the wall line and down. The wall faces +z in this frame."""
    x, y, z = top
    P = [(x, y, z), (x, y - .06, z), (x, y - .10, z - .02), (x, y - .30, wall_x + r + .035), (x, y - .36, wall_x + r + .03), (x, foot + .16, wall_x + r + .03)]
    if shoe:
        P += [(x, foot + .09, wall_x + r + .045), (x, foot + .03, wall_x + r + .17)]
    if m.level == 2:
        return
    m.tube(P if m.level == 0 else [P[0], P[3], P[5]], r, 'metal', color, n=10)
    if m.level == 0:
        for k in np.linspace(foot + .5, y - .55, max(2, round((y - foot) / 1.7))):
            m.tube([(x + (r + .005) * np.cos(t), k, wall_x + r + .03 + (r + .005) * np.sin(t)) for t in np.linspace(0, 2 * np.pi, 11)[:-1]], .005, 'metal', color, n=4, closed=True)
            m.box(x, k, wall_x + .014, .03, .022, .03, 'metal', color, bevel=0)


def bulkhead(m, x, y, z=0., color=0x3c4448, power=1.):
    """A round lamp with a cage, as on a ship."""
    with m.at(x, y, z, pitch=90):
        m.lathe([(.0, .0), (.105, .0), (.105, .022), (.092, .035)], 'metal', color, n=18)
        m.lathe([(.085, .03), (.08, .07), (.055, .095), (0, .104)], 'lamp', 0xffd9a0, n=14)
        if m.level == 0:
            for a in (0, 60, 120):
                c, s = np.cos(np.radians(a)), np.sin(np.radians(a))
                m.tube([(c * r, h, s * r) for r, h in ((-.1, .03), (-.092, .075), (-.06, .108), (0, .118), (.06, .108), (.092, .075), (.1, .03))], .005, 'metal', color, n=4)
            m.tube([(.094 * np.cos(t), .06, .094 * np.sin(t)) for t in np.linspace(0, 2 * np.pi, 17)[:-1]], .005, 'metal', color, n=4, closed=True)
    m.lamp(x, y - .02, z + .2, power)
