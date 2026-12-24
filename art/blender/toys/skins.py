"""The fine surface of what a toy is made of: python skins.py skins.webp

One grey picture, 512 to a tile. Down: the materials, in the order of LAYERS.
Across: height, brightness (128 is as painted), and a mask of its own (bare
wood, rust, the edge of a strip of film). src/toy-skins.ts turns the heights
into slopes. Grown out of the farms' sheets (art/blender/farms/sheets.py).
"""
import sys, zlib, struct
import numpy as np

N = 512
LAYERS = ['film', 'hay', 'wood', 'gold', 'metal', 'paint', 'vinyl', 'mat', 'cloth', 'knit', 'stone', 'turf', 'snow', 'lid', 'coil', 'macro']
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
    knot = np.exp(-(kx ** 2 * 40 + ky ** 2 * 420))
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


def strokes(count, long, thick, spread, lift, tones, lean=np.pi / 2):
    """Blades or straws thrown over each other. Heights 0 to 1 and tones."""
    h = np.zeros((N, N)); a = np.zeros((N, N))
    for _ in range(count):
        px, py = rng.random(2) * N
        ang = rng.normal(lean, spread) if spread < 3 else rng.uniform(0, 6.283)
        L, w = rng.uniform(*long), rng.uniform(*thick)
        n = int(L * 1.3)
        s = np.arange(n) / n
        bend = rng.normal(0, .35)
        cx = px + np.cos(ang + bend * s) * s * L
        cy = py + np.sin(ang + bend * s) * s * L
        nx, ny = -np.sin(ang), np.cos(ang)
        base, tone = rng.random(), rng.normal(0, tones)
        k = int(np.ceil(w))
        for o in np.arange(-k, k + .1, .5):
            if abs(o) > w: continue
            X, Y = (cx + nx * o).astype(int) % N, (cy + ny * o).astype(int) % N
            top = base + lift * np.sqrt(max(0, 1 - (o / (w + .3)) ** 2))
            hit = top > h[Y, X]
            h[Y[hit], X[hit]] = top; a[Y[hit], X[hit]] = tone + .05 * np.sqrt(max(0, 1 - (o / (w + .3)) ** 2))
    return h, a


def film():
    # A metre of stretched film. Strips half a metre wide lie over each other, so an edge runs down every 25 cm.
    y, x = (np.mgrid[0:N, 0:N] + .5) / N
    h = np.zeros((N, N)); edge = np.zeros((N, N)); a = np.zeros((N, N))
    pull = band(3, 9, .35, 1)                        # creases that run with the strip
    fine = band(30, 120, 1, .10)
    slant = band(10, 40, .5, .5)
    for i, at in enumerate((.11, .37, .60, .86)):
        run = at + .010 * np.sin(2 * np.pi * (y + i * .31)) + .005 * np.sin(2 * np.pi * (3 * y + i * .17)) + .0022 * band(6, 30, .02, 1)
        d = (x - run + .5) % 1 - .5
        edge = np.maximum(edge, np.exp(-(d / .0035) ** 2))
        # Just behind an edge the film lies double and puckers.
        near = np.exp(-np.maximum(d, 0) / .05) * (d > 0)
        h += 1.3 * step(d, -.002, .003) * np.exp(-np.maximum(d, 0) / .12) + near * (.9 * slant + .5 * fine)
        a += .028 * near - .05 * np.exp(-((d + .004) / .005) ** 2)
    taut = np.maximum(np.abs(band(5, 18, 1, .12)) - 1.1, 0)
    h += .45 * pull + .22 * fine + .9 * taut
    return h, .5 + a + .012 * band(2, 7) + .02 * taut, np.clip(edge, 0, 1)


def at(x, u, v):
    """A tile looked up at any place, smoothly, u and v in tiles."""
    a, b = (u % 1) * N - .5, (v % 1) * N - .5
    i, j = np.floor(a).astype(int), np.floor(b).astype(int)
    f, g = a - i, b - j
    i, j, k, l = i % N, j % N, (i + 1) % N, (j + 1) % N
    return (x[j, i] * (1 - f) + x[j, k] * f) * (1 - g) + (x[l, i] * (1 - f) + x[l, k] * f) * g


def lid():
    # The flat end of a wrapped bale, a metre and a half across: the film goes over it end by end while the bale turns
    # below, so two dozen strips lie across each other like the leaves of a shutter, and gather in pleats at the rim.
    y, x = ((np.mgrid[0:N, 0:N] + .5) / N - .5) * 1.5
    r, t = np.hypot(x, y), np.arctan2(y, x)
    pull, fine = band(2, 7, .25, 1), band(24, 110, .08, 1)
    h, a, edge = np.zeros((N, N)), np.zeros((N, N)), np.zeros((N, N))
    count, wide = 23, .335
    for i in range(count):
        ang = i * np.pi / count * 1.0 + .03 * rng.normal()
        along, across = x * np.cos(ang) + y * np.sin(ang), y * np.cos(ang) - x * np.sin(ang) + .02 * rng.normal()
        rim = wide + .008 * np.sin(5 * along + i) + .004 * np.sin(17 * along + 2 * i) + .0016 * at(fine, along * .7, .3 * i)
        d = rim - np.abs(across)
        on = step(d, -.0022, .0022)
        # Stretched tight, a strip is thickest at its own edge and full of long thin creases.
        own = .75 * at(pull, along * .5 + .21 * i, across * 1.1 + .37 * i) + .42 * at(fine, along * .45 + .13 * i, across * .9 + .53 * i)
        own += 1.5 * np.exp(-np.maximum(d, 0) / .010) + .9 * np.exp(-np.maximum(d, 0) / .05) * (1 + .5 * at(fine, across * 2, along * 1.4))
        h = h * (1 - .58 * on) + on * own * .62
        a = a * (1 - .5 * on) + on * (.030 * np.exp(-np.maximum(d, 0) / .04)) - .055 * np.exp(-((d + .004) / .005) ** 2)
        edge = np.maximum(edge * (1 - .8 * on), np.exp(-(d / .0032) ** 2))
    # Pleats, deeper the farther out.
    k = sum(np.cos(n * t + p) * s for n, p, s in ((17, .4, .5), (23, 2.1, .7), (31, 4., .8), (43, 1.3, .6), (59, 5.2, .45)))
    h += 1.15 * k * step(r, .16, .60)
    h -= 2.6 * np.exp(-(r / .035) ** 2)
    return h, .5 + a + .012 * band(2, 7) - .10 * np.exp(-(r / .03) ** 2), np.clip(edge, 0, 1)


def coil():
    # The end of a bale without film: the swath rolled up, straws lying round and round.
    h = np.zeros((N, N)); a = np.zeros((N, N))
    for _ in range(6400):
        rad = N / 2 * np.sqrt(rng.random()) * 1.42
        t0, L, w = rng.random() * 6.283, rng.uniform(40, 190), rng.uniform(1.0, 2.6)
        n = int(L * 1.3)
        s = np.arange(n) / n * L
        off = rng.normal(0, .30) if rng.random() < .82 else rng.uniform(-1.2, 1.2)
        th = t0 + s * np.cos(off) / max(rad, 14.)
        rr = rad + s * np.sin(off)
        layer = (rad / 21) % 1                      # each turn of the roll lies a little under the last
        base, tone = .72 * rng.random() + .28 * layer, rng.normal(0, .085)
        cx, cy = N / 2 + rr * np.cos(th), N / 2 + rr * np.sin(th)
        nx, ny = np.cos(th), np.sin(th)
        for o in np.arange(-int(np.ceil(w)), int(np.ceil(w)) + .1, .5):
            if abs(o) > w: continue
            X, Y = (cx + nx * o).astype(int), (cy + ny * o).astype(int)
            ok = (X >= 0) & (X < N) & (Y >= 0) & (Y < N)
            X, Y = X[ok], Y[ok]
            top = base + .30 * np.sqrt(max(0, 1 - (o / (w + .3)) ** 2))
            hit = top > h[Y, X]
            h[Y[hit], X[hit]] = top; a[Y[hit], X[hit]] = tone + .05 * np.sqrt(max(0, 1 - (o / (w + .3)) ** 2))
    return 5.5 * (h - h.mean()), .5 + a - .30 * step(.62 - h, 0, .5) + .03 * band(2, 7), step(h, .8, 1.15) * .9


def hay():
    h, a = strokes(5200, (60, 210), (1.1, 2.8), 9, .30, .085)
    dark = h < .42
    return 5.5 * (h - h.mean()), .5 + a - .30 * step(.62 - h, 0, .5) + .03 * band(2, 7), step(h, .8, 1.15) * .9


def gold():
    # Cast, hammered and polished by a hundred hands: shallow facets, fine scratches, dirt in the low places.
    a0, b0, t, ox, oy = cells(11, .9)
    dent = np.sqrt(np.maximum(0, 1 - np.minimum(a0, 1) ** 2))
    scratch = step(band(40, 200, .05, 1.), 2.4, 3.) + step(band(40, 200, 1., .05), 2.5, 3.1)
    return -.75 * dent + .10 * band(3, 9) - .12 * scratch, .5 + .018 * (t - .5) + .015 * scratch, step(band(4, 20), .6, 2.)


def vinyl():
    y, x = np.mgrid[0:N, 0:N] / N
    fold = np.abs(band(3, 11, 1., .5))
    weave = np.sin(2 * np.pi * 64 * x) * np.sin(2 * np.pi * 64 * y)
    crease = np.exp(-(fold / .10) ** 2)
    return 1.1 * crease + .6 * band(2, 6) + .10 * weave, .5 + .02 * band(3, 12) + .05 * crease, step(band(5, 24) + .4 * crease, 1., 2.2)


def mat():
    y, x = np.mgrid[0:N, 0:N] / N
    u, v = np.sin(2 * np.pi * 32 * x), np.sin(2 * np.pi * 32 * y)
    over = np.sign(np.sin(2 * np.pi * 16 * x) * np.sin(2 * np.pi * 16 * y))
    weave = np.where(over > 0, np.abs(u), np.abs(v))
    return .9 * weave, .5 + .06 * (weave - .6) + .015 * band(3, 12), step(band(6, 30), 1., 2.4)


def knit():
    # Stocking stitch: columns of little hearts, eight across a tile of ten centimetres.
    y, x = (np.mgrid[0:N, 0:N] + .5) / N
    cx, cy = (x * 16) % 1 - .5, (y * 20)
    v = (cy + 1.0 * np.abs(cx) * 1.5) % 1 - .5
    loop = np.sqrt(np.maximum(0, 1 - (v / .47) ** 2)) * np.sqrt(np.maximum(0, 1 - ((np.abs(cx) - .25) / .27) ** 2))
    fuzz = band(60, 240)
    return 3.2 * loop + .35 * fuzz, .5 + .16 * (loop - .6) + .02 * fuzz, step(loop, .1, .6)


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
import subprocess
raw = b''.join(b'\0' + r.tobytes() for r in img)
chunk = lambda k, d: struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d))
png = sys.argv[1].rsplit('.', 1)[0] + '.tmp.png'
with open(png, 'wb') as f:
    f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', img.shape[1], img.shape[0], 8, 0, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b''))
subprocess.run(['/opt/homebrew/bin/cwebp', '-quiet', '-q', '88', '-m', '6', png, '-o', sys.argv[1]], check=True)
import os
os.rename(png, sys.argv[2]) if len(sys.argv) > 2 else os.remove(png)
