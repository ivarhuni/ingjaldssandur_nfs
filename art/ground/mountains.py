
# Stacked basalt flows out of a 10 m elevation model: cliff bands, sharpened gullies, chutes down the fall line, scree and moss.
# No simulation: the survey already holds the real gullies, they are only cut sharper. About a minute for the whole valley.
# usage: mountains.py [x0 z0 size]   writes maps/valley-map.bin (RGBA8), maps/valley-delta.bin (int16, cm), maps/valley-open.bin (how much sky
# every fourth sample sees, 8 bits) and a hillshade.
import numpy as np, json, base64, sys, os, time, struct, zlib
from numpy.fft import rfft2, irfft2, fftfreq, rfftfreq
t0 = time.time(); log = lambda *a: print(f'{time.time() - t0:6.1f}s', *a, flush=True)
HERE = os.path.dirname(os.path.abspath(__file__)); D = os.path.join(HERE, '../../.studio/ground/maps')
dem = json.load(open(os.path.join(HERE, '../../src/data/elevation.json')))
raw = base64.b64decode(dem['data']); W, H = dem['width'], dem['height']
v = np.zeros(W * H, np.float32); i = k = prev = 0; n = len(raw)
while i < n:
    c = raw[i]; i += 1
    if c < 254: prev += c - 127
    else:
        m = raw[i] | raw[i + 1] << 8; i += 2
        if c == 254: k += m; prev = 0; continue
        prev = m
    v[k] = prev; k += 1
h10 = v.reshape(H, W) / 10
def catmull(a, axis):
    a = np.moveaxis(a, axis, 0); p = np.concatenate([a[:1], a, a[-1:], a[-1:]])
    mid = (-p[:-3] + 9 * p[1:-2] + 9 * p[2:-1] - p[3:]) / 16
    o = np.empty((2 * a.shape[0] - 1,) + a.shape[1:], np.float32); o[0::2] = a; o[1::2] = mid[:a.shape[0] - 1]
    return np.moveaxis(o, 0, axis)
h = catmull(catmull(h10, 0), 1); cell = 5.0
x0, z0, S = (int(a) for a in sys.argv[1:4]) if len(sys.argv) > 3 else (0, 0, 0)
if S: h = h[z0:z0 + S, x0:x0 + S]
R, C = h.shape; base = h.copy()
rng = np.random.default_rng(7)
def blur(a, s):   # three box passes, no wrap-around
    r = max(1, int(round(s))); a = a.astype(np.float32)
    for _ in range(3):
        for ax in (0, 1):
            p = np.pad(a, [(r + 1, r) if q == ax else (0, 0) for q in (0, 1)], mode='edge'); c = np.cumsum(p, ax, dtype=np.float64)
            a = ((np.take(c, range(2 * r + 1, c.shape[ax]), ax) - np.take(c, range(0, c.shape[ax] - 2 * r - 1), ax)) / (2 * r + 1)).astype(np.float32)
    return a
def noise(scale):
    small = rng.standard_normal((int(R / scale) + 4, int(C / scale) + 4)).astype(np.float32); out = np.zeros((R, C), np.float32); amp = 1.
    y, x = np.arange(R) / scale, np.arange(C) / scale; iy, ix = y.astype(int), x.astype(int); fy, fx = (y - iy), (x - ix)
    fy = (fy ** 3 * (fy * (fy * 6 - 15) + 10))[:, None].astype(np.float32); fx = (fx ** 3 * (fx * (fx * 6 - 15) + 10))[None].astype(np.float32)
    a = small[iy][:, ix] * (1 - fx) + small[iy][:, ix + 1] * fx; b = small[iy + 1][:, ix] * (1 - fx) + small[iy + 1][:, ix + 1] * fx
    out = a * (1 - fy) + b * fy; return out / out.std()
fbm = lambda s, o=4: (lambda q: q / q.std())(sum(noise(max(1.01, s / 2 ** j)) * .55 ** j for j in range(o)))
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def slope(a):
    gy, gx = np.gradient(a, cell); return np.hypot(gx, gy), gx, gy
xx = (np.arange(C) * cell)[None].astype(np.float32); zz = (np.arange(R) * cell)[:, None].astype(np.float32)

s0, gx0, gy0 = slope(blur(base, 2)); wide = slope(blur(base, 9))[0]
hill = ss(.26, .46, wide) * ss(45, 105, base)
# The survey's own gullies and ribs, cut sharper at two sizes.
sharp = 1.1 * np.clip(base - blur(base, 3), -5, 5) + .55 * np.clip(base - blur(base, 8), -9, 9)
# Chutes: noise dragged down the fall line.
def sample(a, y, x):
    y = np.clip(y, 0, R - 1.001); x = np.clip(x, 0, C - 1.001); iy, ix = y.astype(np.int32), x.astype(np.int32); fy, fx = y - iy, x - ix
    q = iy * C + ix; a = a.ravel(); return a[q] * (1 - fx) * (1 - fy) + a[q + 1] * fx * (1 - fy) + a[q + C] * (1 - fx) * fy + a[q + C + 1] * fx * fy
live = np.flatnonzero(hill > .02); ly, lx = (live // C).astype(np.float32), (live % C).astype(np.float32)
def drag(field, steps, stride=1.):
    total = field.ravel()[live].copy(); q = np.hypot(gx0, gy0) + 1e-4; dx, dy = -gx0 / q, -gy0 / q
    for way in (1, -1):
        y, x = ly.copy(), lx.copy()
        for _ in range(steps):
            ux, uy = sample(dx, y, x), sample(dy, y, x); x += ux * stride * way; y += uy * stride * way; total += sample(field, y, x)
    out = np.zeros((R, C), np.float32); out.ravel()[live] = total; s = out.ravel()[live].std(); return out / s
fineChutes = drag(noise(2.2), 14); broadChutes = drag(noise(6.5), 26, 1.6)
def below(wall, reach, steps):   # how much of the nearest wall uphill still arrives here
    q = np.hypot(gx0, gy0) + 1e-4; ux, uy = gx0 / q, gy0 / q; y, x = ly.copy(), lx.copy()
    far = reach.ravel()[live]; best = np.zeros(live.size, np.float32)
    for k in range(1, steps + 1):
        a, b = sample(ux, y, x), sample(uy, y, x); x += a; y += b
        best = np.maximum(best, sample(wall, y, x) * np.clip(1 - k / far, 0, 1))
    out = np.zeros((R, C), np.float32); out.ravel()[live] = best; return out
log('chutes', live.size)

# The flows: each its own thickness, its own hardness, weakening and dying out along the strike.
level = blur(base, 1) + .015 * xx - .022 * zz + 6 * fbm(90, 3) + 1.2 * noise(9)
edges = [float(level.min()) - 60]
while edges[-1] < level.max() + 60: edges.append(edges[-1] + float(np.clip(9 * np.exp(rng.normal(1., .55)), 10, 68)))
edges = np.array(edges, np.float32); flow = np.clip(np.searchsorted(edges, level.ravel()).reshape(R, C) - 1, 0, len(edges) - 2)
thick = (edges[1:] - edges[:-1])[flow]; f = (level - edges[flow]) / thick
hard = (rng.random(len(edges)) ** 1.3).astype(np.float32)[flow]
strike = np.stack([fbm(80, 3) for _ in range(5)]); along = np.take_along_axis(strike, (flow % 5)[None], 0)[0]
# Walls stand in the upper half; the lower slopes are mostly what fell off them.
strength = np.clip(.42 + .55 * hard + .30 * along + .20 * broadChutes, 0, 1.15) * hill * ss(.31, .55, wide + .14 * ss(120, 420, base)) * (.30 + .70 * ss(95, 290, base + 45 * fbm(110, 2)))
foot, wall = .74, .15; rise = .16 + .46 * hard; under = .96 - rise     # a soft flow barely shows, a hard one is a wall
g = np.where(f < foot, f / foot * under, np.where(f < foot + wall, under + (f - foot) / wall * rise, .96 + (f - foot - wall) / (1 - foot - wall) * .04)).astype(np.float32)
chuteCut = -np.clip(-broadChutes - .55, 0, 2) * 2.6 - np.clip(-fineChutes - .4, 0, 2) * .9   # only the lows cut in
rock = base + hill * (sharp + chuteCut * (.35 + .65 * ss(.45, .75, wide))) + (g - f) * thick * strength
# Loose rock settles against the walls at 35 degrees.
wallMask = ss(foot - .01, foot + .03, f) * (1 - ss(foot + wall, foot + wall + .05, f)) * strength * ss(.12, .40, hard)
# Every wall feeds a fan down the fall line, longest under the chutes, with a ragged foot.
fan = below(wallMask, 2.5 + 11 * np.clip(.42 - .42 * fineChutes, 0, 1.6) + 9 * np.clip(-broadChutes - .1, 0, 1.6), 30)
debris = blur(wallMask, 1) * 1.6 + 2.6 * blur(fan, 1) + .8 * hill * ss(.2, 1.2, -broadChutes)
rest = .70 * cell
for _ in range(40):
    top = rock + debris; move = np.zeros_like(top)
    for ax, sh in ((0, 1), (0, -1), (1, 1), (1, -1)):
        out = np.minimum(np.clip((top - np.roll(top, sh, ax) - rest) * .2, 0, None), debris * .22); move -= out; move += np.roll(out, -sh, ax)
    debris = np.maximum(debris + move, 0)
top = rock + debris
delta = np.clip(top - base, -30, 30); top = base + delta
log('delta', float(delta.min()), float(delta.max()), float(np.abs(delta).mean()), 'flows', len(edges))
# How much of the sky a place sees: in 16 directions the highest thing on the way, and what stands below it is lost.
def openness(a, every=4):
    here = a[::every, ::every]; rows, cols = np.indices(here.shape, np.float32) * every; total = np.zeros_like(here)
    for k in range(16):
        turn = k * np.pi / 8; steep = np.zeros_like(here)
        for far in (20, 40, 80, 160, 320, 640, 1280, 2560):
            y, x = rows + np.sin(turn) * far / cell, cols + np.cos(turn) * far / cell
            there = (y >= 0) & (y <= R - 1) & (x >= 0) & (x <= C - 1)
            steep = np.maximum(steep, np.where(there, (sample(a, y, x) - here) / far, 0))
        total += 1 / (1 + steep * steep)      # the square of the cosine of that angle
    return total / 16
sky = openness(top); log('sky', float(sky.min()), float(sky.mean()), float(sky.max()))
s1, gx, gy = slope(top); nrm = 1 / np.sqrt(1 + gx * gx + gy * gy)
cliff = np.clip(ss(.78, 1.25, s1) + .5 * wallMask, 0, 1) * hill
stone = np.clip(1.05 * ss(.03, .50, fan) + .30 * ss(.4, 1.6, -broadChutes) + .16 * ss(.2, 1.5, -fineChutes) + .30 * ss(.66, .90, s1) - .08, 0, 1) * hill
hold = np.clip(.5 + (blur(top, 4) - top) / 14, 0, 1)      # hollows hold snow and water
out = np.empty((R, C, 4), np.uint8)
out[..., 0] = np.round((-gx * nrm * .5 + .5) * 255); out[..., 1] = np.round((-gy * nrm * .5 + .5) * 255)
out[..., 2] = np.round(np.where(cliff > .5, .5 + cliff / 2, stone * .5) * 255)   # below .5 loose stone, above .5 wall
out[..., 2] = np.round(np.clip(np.maximum(cliff, 0), 0, 1) * 255); out[..., 3] = np.round(hold * 255)
tag = '' if not S else f'-{x0}-{z0}-{S}'
out.tofile(f'{D}/valley-map{tag}.bin'); (np.round(stone * 255)).astype(np.uint8).tofile(f'{D}/valley-stone{tag}.bin'); np.round(delta * 100).astype(np.int16).tofile(f'{D}/valley-delta{tag}.bin')
np.round(np.clip((sky - .45) / .55, 0, 1) * 254 + 1).astype(np.uint8).tofile(f'{D}/valley-open{tag}.bin')
def png(path, a):
    hh, ww = a.shape[:2]; r_ = b''.join(b'\0' + a[y].tobytes() for y in range(hh)); c = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + c(b'IHDR', struct.pack('>IIBBBBB', ww, hh, 8, 2, 0, 0, 0)) + c(b'IDAT', zlib.compress(r_, 4)) + c(b'IEND', b''))
def shade(a):
    _, gx, gy = slope(a); n = 1 / np.sqrt(1 + gx * gx + gy * gy); L = np.array([-.62, -.45, .64]); return np.clip((-gx * L[0] - gy * L[1] + L[2]) * n, 0, 1)
a, b = shade(base), shade(top)
mixc = lambda a, b, t: a + (b - a) * t[..., None]
col = mixc(mixc(np.ones((R, C, 3)) * np.array([.42, .50, .24]), np.array([.46, .43, .40]), stone), np.array([.26, .25, .27]), cliff) * (b * 1.35 + .16)[..., None]
sm = lambda q: q if S else q[::3, ::3]
png(f'{D}/shade{tag or "-all"}.png', (np.clip(sm(np.concatenate([np.stack([a] * 3, -1) * .8, col], 1)), 0, 1) * 255).astype(np.uint8))
log('done')
