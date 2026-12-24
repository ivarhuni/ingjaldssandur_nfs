"""The fine surface of what a farm is made of: python sheets.py sheets.png, then to WebP with Pillow.

One grey picture, 512 to a tile. Down: the materials, in the order of LAYERS.
Across: height, brightness (128 is as painted), and a mask of its own (rust,
peeled paint, lichen). src/farm-surface.ts turns the heights into slopes.
"""
import sys, zlib, struct
import numpy as np

N = 512
LAYERS = ['render', 'smooth', 'iron', 'paint', 'wood', 'metal', 'rubber', 'turf', 'stone', 'cloth', 'snow', 'earth', 'macro']
fx, fy = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N)
rng = np.random.default_rng(624)


def band(lo, hi, ax=1., ay=1., soft=.35):
    """Noise that closes on itself, with lo to hi waves across the tile (ax, ay stretch it)."""
    f = np.hypot(fx / ax, fy / ay)
    w = np.exp(-np.maximum(np.log(np.maximum(lo, 1e-3) / np.maximum(f, 1e-3)), 0) ** 2 / soft ** 2) * np.exp(-np.maximum(np.log(np.maximum(f, 1e-3) / hi), 0) ** 2 / soft ** 2)
    w[0, 0] = 0
    x = np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * w).real
    return x / x.std()


def cells(n, jitter=1., sx=1., sy=1.):
    """Distance to the nearest and second point of a jittered lattice, and a number for each cell."""
    gx, gy = int(n * sx), int(n * sy)
    px = (np.arange(gx)[None, :] + .5 + jitter * (rng.random((gy, gx)) - .5)) / gx
    py = (np.arange(gy)[:, None] + .5 + jitter * (rng.random((gy, gx)) - .5)) / gy
    tone = rng.random((gy, gx))
    y, x = (np.mgrid[0:N, 0:N] + .5) / N
    cx, cy = np.floor(x * gx).astype(int), np.floor(y * gy).astype(int)
    a = np.full((N, N), 9.); b = np.full((N, N), 9.); t = np.zeros((N, N))
    ox = np.zeros((N, N)); oy = np.zeros((N, N))
    for j in range(-2, 3):
        for i in range(-2, 3):
            qx, qy = (cx + i) % gx, (cy + j) % gy
            dx = x - px[qy, qx] - np.round(x - px[qy, qx])
            dy = y - py[qy, qx] - np.round(y - py[qy, qx])
            d = np.hypot(dx * gx, dy * gy)
            near = d < a
            b = np.where(near, a, np.minimum(b, d))
            t = np.where(near, tone[qy, qx], t)
            ox = np.where(near, dx * gx, ox); oy = np.where(near, dy * gy, oy)
            a = np.where(near, d, a)
    return a, b, t, ox, oy


def step(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def run_down(m, reach):
    """What washes out of a mask and down the tile (rows run upwards)."""
    out, carry = m.copy(), np.zeros(N)
    k = np.exp(-1 / reach)
    for _ in range(2):
        for r in range(N - 1, -1, -1):
            carry = np.maximum(carry * k, m[r])
            out[r] = np.maximum(out[r], carry)
    return out


def render():
    # Shell sand and small stones thrown at wet mortar, painted over many times.
    lumps = np.maximum(band(110, 210) + .45 * band(70, 120), -.4)
    h = .80 * lumps + .07 * band(2, 6) + .10 * band(24, 48)
    a = .5 + .045 * np.minimum(lumps, 1.4) + .007 * band(3, 9) + .02 * band(150, 250)
    return h, a, step(band(3, 10) + .6 * band(20, 60), .9, 2.4)


def smooth():
    a0, b0, *_ = cells(4, .95)
    warp = band(6, 24)
    crack = np.exp(-((b0 - a0 + .018 * warp) / .012) ** 2) * step(band(2, 5), .2, 1.2)
    p, _, t, *_ = cells(64)
    holes = step(.13 * t ** 2 - p * .5, 0, .05) * (t > .82)
    h = .16 * band(2, 7) + .16 * band(12, 40) + .30 * band(90, 220) - 1.6 * holes - 1.8 * crack
    a = .5 + .010 * band(3, 9) + .012 * band(20, 80) + .022 * band(120, 250) - .09 * holes - .10 * crack
    return h, a, np.clip(crack + step(band(3, 9), .7, 2.2), 0, 1)


def iron():
    # 8 waves across, 2.43 m along: one sheet between two laps.
    y, x = (np.mgrid[0:N, 0:N] + .5) / N
    head = np.zeros((N, N)); seat = np.zeros((N, N))
    for j in range(4):
        for i in range(2):
            u, v = (i * 4 + (j % 2) * 2) / 8, (j + .06) / 4
            dx = (x - u - np.round(x - u)) * .608
            dy = (y - v - np.round(y - v)) * 2.432
            r = np.hypot(dx, dy)
            head = np.maximum(head, step(.0085 - r, 0, .003)); seat = np.maximum(seat, step(.018 - r, 0, .012))
    lap = np.exp(-(y / .012)) + np.exp(-((1 - y) / .004))
    dents = band(1.5, 5, 1, 1)
    grime = band(20, 90, 1, .04)
    rust = np.clip(.9 * seat * (.5 + .5 * rng.random()) + .75 * step(lap + .25 * band(6, 40), .55, 1.1), 0, 1)
    rust = np.clip(run_down(rust * step(band(3, 12, 1, .2) + .4, -.3, 1.2), 46) * (.75 + .3 * band(30, 120, 1, .1)) + .7 * step(band(3, 9, 1, .4) + .5 * band(18, 60), 1.4, 2.9), 0, 1)
    h = 1.3 * dents + 6 * head + .12 * band(60, 200) - 5. * np.exp(-((y - .004) / .006) ** 2)
    a = .5 + .05 * grime + .05 * band(1, 4, 1, .5) + .12 * head - .10 * seat * (1 - head) - .22 * np.exp(-((y - .006) / .007) ** 2) + .015 * band(100, 240)
    return h, a, rust


def paint():
    strokes = band(40, 160, 1, .03)
    split = np.maximum(band(24, 80, 1, .02) - 1.7, 0)
    flake = step(band(6, 30, 1, .5) + .5 * band(40, 120), 1.55, 1.9)
    h = .5 * strokes - 2.2 * split + .25 * band(2, 8) - 1.4 * flake
    return h, .5 + .02 * strokes - .10 * split + .02 * band(3, 12), np.clip(flake + .6 * split, 0, 1)


def wood():
    y, x = (np.mgrid[0:N, 0:N] + .5) / N
    bend = .9 * band(1, 3, 1, 1)
    ring = np.sin(2 * np.pi * 9 * x + bend * 1.6 + .5 * band(2, 5, 1, .5))
    fibre = band(60, 220, 1, .025)
    split = step(band(10, 40, 1, .03), 1.75, 2.5)
    kx, ky = cells(3, .9)[3:]
    knot = np.exp(-(kx ** 2 * 26 + ky ** 2 * 60)) * (cells(3)[2] * 0 + 1)
    h = .5 * ring + .55 * fibre - 3.6 * split - .8 * knot
    a = .5 + .05 * ring + .055 * fibre - .26 * split - .15 * knot + .03 * band(1, 5, 1, .3)
    return h, a, np.clip(split + .5 * knot, 0, 1)


def metal():
    a0, _, t, *_ = cells(34)
    rust = step(band(3, 14) + .5 * band(30, 100), .9, 2.1)
    scratch = step(band(30, 200, .04, 1.) , 2.6, 3.2) + step(band(30, 200, 1., .04), 2.6, 3.2)
    h = .5 * band(2, 6) + .12 * band(60, 220) - .8 * scratch + .5 * rust * band(60, 200)
    a = .5 + .05 * (t - .5) + .02 * band(4, 20) + .06 * scratch
    return h, a, np.clip(np.maximum(rust, .8 * run_down(rust * (rng.random((1, N)) > .6), 26)), 0, 1)


def rubber():
    fold = np.abs(band(5, 18, 1., .35))
    h = 1.4 * np.exp(-(fold / .22) ** 2) + .4 * band(3, 9) + .1 * band(80, 200)
    return h, .5 + .03 * band(3, 12) + .05 * np.exp(-(fold / .16) ** 2), step(band(4, 20), .7, 2.)


def turf():
    h = np.zeros((N, N)); a = np.zeros((N, N))
    y, x = np.mgrid[0:N, 0:N]
    for _ in range(5200):       # single short blades, thrown over each other
        px, py = rng.random(2) * N
        ang = rng.normal(np.pi / 2, .75)
        L, w = rng.uniform(16, 42), rng.uniform(1.0, 2.2)
        n = int(L)
        s = np.arange(n) / n
        cx = (px + np.cos(ang + .5 * s) * s * L).astype(int)
        cy = (py + np.sin(ang + .5 * s) * s * L).astype(int)
        top = rng.random() * .7 + .5 * s
        tone = rng.normal(0, .10) + .16 * s
        for o in range(-int(np.ceil(w)), int(np.ceil(w)) + 1):
            if abs(o) > w: continue
            X, Y = (cx + o) % N, cy % N
            hit = top > h[Y, X]
            h[Y[hit], X[hit]] = top[hit]; a[Y[hit], X[hit]] = tone[hit] - .02 * abs(o)
    return 4.6 * (h - h.mean()), .5 + a - .30 * (h < .16) + .04 * band(2, 6), step(band(3, 12), .5, 1.6)


def stone():
    a0, b0, t, ox, oy = cells(5, .95)
    edge = step(b0 - a0, .02, .20)
    face = (t - .5) * (ox + oy) * 2.2
    h = 2.6 * edge + face + .5 * band(8, 40) + .35 * band(60, 200)
    return h, .5 + .12 * (t - .5) - .26 * (1 - edge) + .05 * band(6, 40) + .05 * band(80, 220), step(band(5, 22) + .6 * band(40, 120), 1.0, 1.7) * edge


def cloth():
    y, x = np.mgrid[0:N, 0:N] / N
    weave = np.sin(2 * np.pi * 48 * x) * np.sin(2 * np.pi * 48 * y)
    return .5 * weave + .5 * band(2, 6, 1, .5), .5 + .06 * weave + .03 * band(3, 14), step(band(30, 140), .6, 2)


def snow():
    h = 1.6 * band(2, 6, .5, 1) + .5 * band(8, 24, .5, 1) + .12 * band(100, 240)
    return h, .5 + .02 * band(2, 8) + .02 * band(120, 250), step(band(140, 250), 2.4, 3.2)


def earth():
    h = np.zeros((N, N)); a = np.zeros((N, N))
    for n, s in ((46, .5), (24, .8), (12, 1.)):
        a0, b0, t, ox, oy = cells(n, .95)
        r = .22 + .30 * t
        dome = np.sqrt(np.maximum(1 - (a0 / r) ** 2, 0)) * (t > .35)
        top = s * (dome * r * 2.2 + (t - .5) * (ox + oy) * .8 * (dome > 0))
        hit = top > h
        h = np.where(hit, top, h); a = np.where(hit, (t * 7 % 1 - .5) * .32, a)
    fines = band(40, 200)
    return 3.4 * h + .3 * fines, .5 + a + .04 * fines - .14 * (h < .03), step(band(3, 10), .3, 1.4)


def macro():
    return None, .5 + .16 * band(40, 160, 1, .035), .5 + .17 * (band(3, 9) + .5 * band(9, 30))


def grey(x):
    return np.clip(np.round(x * 255), 0, 255).astype('u1')


rows = []
for name in LAYERS:
    h, a, m = globals()[name]()
    if h is None:
        h = .5 + .17 * (band(1, 3) + .5 * band(3, 8))
    else:
        h = .5 + (h - h.mean()) / 14
    rows.append(np.hstack([grey(h), grey(a), grey(m)])[::-1])      # rows of a picture run down
    print(name, 'height %.3f, tone %.3f, mask %.3f' % (h.std(), a.mean(), m.mean()))
img = np.vstack(rows)
raw = b''.join(b'\0' + r.tobytes() for r in img)
chunk = lambda k, d: struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d))
with open(sys.argv[1], 'wb') as f:
    f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', img.shape[1], img.shape[0], 8, 0, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b''))
