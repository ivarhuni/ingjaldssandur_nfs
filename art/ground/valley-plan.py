# What lies where in Ingjaldssandur: bog, river gravel, tended grass or heath, rills. From the survey, the rivers, the plots and the farms.
# writes maps/valley-cover.bin (RGBA8 on the survey's own 10 m grid) and a picture of the plan.
import numpy as np, json, base64, os, time, struct, zlib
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
h = v.reshape(H, W) / 10; west, north, dx, dz = -6356., -7805., 9.932, 10.006
P = json.load(open(os.path.join(D, 'plan-input.json')))
rng = np.random.default_rng(11)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def blur(a, r):
    a = a.astype(np.float32)
    for _ in range(3):
        for ax in (0, 1):
            p = np.pad(a, [(r + 1, r) if q == ax else (0, 0) for q in (0, 1)], mode='edge'); c = np.cumsum(p, ax, dtype=np.float64)
            a = ((np.take(c, range(2 * r + 1, c.shape[ax]), ax) - np.take(c, range(0, c.shape[ax] - 2 * r - 1), ax)) / (2 * r + 1)).astype(np.float32)
    return a
def noise(scale):
    small = rng.standard_normal((int(H / scale) + 4, int(W / scale) + 4)).astype(np.float32); y, x = np.arange(H) / scale, np.arange(W) / scale
    iy, ix = y.astype(int), x.astype(int); f = lambda t: (t * t * (3 - 2 * t)).astype(np.float32); fy, fx = f(y - iy)[:, None], f(x - ix)[None]
    a = small[iy][:, ix] * (1 - fx) + small[iy][:, ix + 1] * fx; b = small[iy + 1][:, ix] * (1 - fx) + small[iy + 1][:, ix + 1] * fx
    q = a * (1 - fy) + b * fy; return q / q.std()
fbm = lambda s, o=3: (lambda q: q / q.std())(sum(noise(max(1.01, s / 2 ** j)) * .55 ** j for j in range(o)))
X = west + dx * np.arange(W)[None]; Z = north + dz * np.arange(H)[:, None]
gy, gx = np.gradient(h, dz, dx); slope = np.hypot(gx, gy)
# Nearest of a set of marked cells, by jumping halves: gives the distance and the index.
def nearest(mark):
    yy, xx = np.nonzero(mark); near = np.full((H, W, 2), -10 ** 6, np.int32); near[yy, xx] = np.stack([yy, xx], 1)
    Y, XX = np.mgrid[0:H, 0:W]; best = np.full((H, W), 1e12); best[yy, xx] = 0
    step = 1024
    while step:
        for oy in (-step, 0, step):
            for ox in (-step, 0, step):
                if not (oy or ox): continue
                q = np.full((H, W, 2), -10 ** 6, np.int32)
                sy, sx = slice(max(0, oy), H + min(0, oy)), slice(max(0, ox), W + min(0, ox)); ty, tx = slice(max(0, -oy), H + min(0, -oy)), slice(max(0, -ox), W + min(0, -ox))
                q[ty, tx] = near[sy, sx]; d = (q[..., 0] - Y) ** 2. + (q[..., 1] - XX) ** 2.; better = d < best
                best[better] = d[better]; near[better] = q[better]
        step //= 2
    return np.sqrt(best) * 10, near
def draw(paths, out=None):
    m = np.zeros((H, W), bool) if out is None else out
    for path in paths:
        p = np.array(path)[:, :2]
        for a, b in zip(p[:-1], p[1:]):
            c = max(2, int(np.hypot(*(b - a)) / 4)); t = np.linspace(0, 1, c)[:, None]; q = a + (b - a) * t
            ix, iy = np.round((q[:, 0] - west) / dx).astype(int), np.round((q[:, 1] - north) / dz).astype(int); ok = (ix >= 0) & (iy >= 0) & (ix < W) & (iy < H); m[iy[ok], ix[ok]] = True
    return m
def inside(rings, grow=0):
    m = np.zeros((H, W), bool)
    for r in rings:
        r = np.array(r); a = int((r[:, 0].min() - west) / dx) - 1, int((r[:, 0].max() - west) / dx) + 2; b = int((r[:, 1].min() - north) / dz) - 1, int((r[:, 1].max() - north) / dz) + 2
        x, z = X[0, a[0]:a[1]][None], Z[b[0]:b[1], 0][:, None]; hit = np.zeros((b[1] - b[0], a[1] - a[0]), bool)
        for p, q in zip(r, np.roll(r, -1, 0)):
            if p[1] == q[1]: continue
            hit ^= ((p[1] > z) != (q[1] > z)) & (x < p[0] + (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1]))
        m[b[0]:b[1], a[0]:a[1]] |= hit
    return m
river = draw(P['rivers']); main = draw(P['rivers'][:1]); dist, near = nearest(river); above = h - h[near[..., 0].clip(0), near[..., 1].clip(0)]
plots = inside([p['ring'] for p in P['plots']]); farms = np.array([f['at'] for f in P['farms']])
log('rivers', int(river.sum()), 'plots ha', plots.sum() / 100)
# Water gathers: every cell hands its rain to its lower neighbours, highest cell first.
s = blur(h, 1) + .02 * noise(1.5); order = np.argsort(-s, axis=None); area = np.ones(H * W); f = s.ravel()
near8 = [(-W - 1, 1.414), (-W, 1), (-W + 1, 1.414), (-1, 1), (1, 1), (W - 1, 1.414), (W, 1), (W + 1, 1.414)]
drops = np.stack([np.clip(f - np.roll(f, -o), 0, None) / l for o, l in near8]) ** 1.6; total = drops.sum(0); drops /= np.maximum(total, 1e-9)
rank = np.empty(H * W, np.int64)
# Work in slabs of the sorted order; 60 slabs a sweep are exact enough for a picture of wetness.
for chunk in np.array_split(order, 900):
    for (o, l), q in zip(near8, drops):
        t = chunk + o; ok = (t >= 0) & (t < H * W); np.add.at(area, t[ok], area[chunk[ok]] * q[chunk[ok]])
area = area.reshape(H, W); wetness = np.log(area * 10 / np.maximum(slope, .006)); log('water', float(np.percentile(wetness, 50)), float(np.percentile(wetness, 99)))
sea = h <= .3
atlas = (X + 676.46) - .32 * (Z + 1917.8); floor = (slope < .14) & (h < 125) & ~sea & (atlas > -900) & (atlas < 1250) & (Z > -2150) & (Z < 3300)
track = np.zeros((H, W), bool); draw([[(p[0], p[1]) for p in t['pts']] for t in P['tracks']], track)
broad, mid = fbm(34), fbm(11)
# River gravel: where the ground lies less than a metre above the water and is flat, wider in the bends the noise picks.
reach = 12 + 34 * ss(-.4, 1.3, broad); bank = above + .010 * np.maximum(0, dist - reach) + .8 * slope * 10
gravel = ss(1.05, .15, bank + .18 * mid) * ss(1.9, .8, dist / reach) * ~sea * (h < 160)
gravel = np.maximum(gravel, ss(14, 6, dist) * ss(.25, .1, slope))
# Bog: water stands on flat ground at the foot of slopes. The wettest share of the floor, never on a mown plot.
w = blur(wetness, 1) + .5 * mid - 9 * slope; ok = floor & ~plots & (gravel < .4); cut = np.percentile(w[ok], [80, 91, 97]); wet = np.interp(w, cut, [0, .62, 1]) * ss(.20, .08, slope) * (1 - gravel) * ~sea
# Tended ground: green round farms and plots and on the south-facing foot of the hill, heath away from them and higher up.
dp, _ = nearest(plots | inside([[(a[0] - 60, a[1] - 60), (a[0] + 60, a[1] - 60), (a[0] + 60, a[1] + 60), (a[0] - 60, a[1] + 60)] for a in farms]))
tended = np.clip(ss(210, 20, dp + 70 * mid + 40 * broad) + .25 * ss(.0, .25, -gy) * ss(.05, .2, slope) + .25 * ss(9.5, 12.5, wetness) * ss(.05, .25, slope) - .5 * ss(90, 240, h), 0, 1) * ~sea
# Rills: green strings of moss and grass where springs run down the hill.
rill = np.clip(np.interp(wetness - np.log(10) , [6.4, 8.4], [0, 1]), 0, 1) * ss(.10, .22, slope) * ~sea
cover = np.stack([wet, gravel, tended, rill], -1); (np.clip(cover, 0, 1) * 255).round().astype(np.uint8).tofile(D + '/valley-cover.bin')
A = floor.sum(); print('floor ha', A / 100, 'plots %.3f gravel %.3f bog %.3f tended %.3f heath %.3f' % tuple(float((m & floor).sum() / A) for m in (plots, (gravel > .5) & ~plots, (wet > .5) & ~plots, (tended > .5) & ~plots & (gravel <= .5) & (wet <= .5), (tended <= .5) & ~plots & (gravel <= .5) & (wet <= .5))), 'grid', W, H)
def png(path, a):
    hh, ww = a.shape[:2]; r_ = b''.join(b'\0' + a[y].tobytes() for y in range(hh)); c = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + c(b'IHDR', struct.pack('>IIBBBBB', ww, hh, 8, 2, 0, 0, 0)) + c(b'IDAT', zlib.compress(r_, 4)) + c(b'IEND', b''))
lit = np.clip((.62 * gx + .45 * gy + .64) / np.sqrt(1 + slope ** 2) * 1.3 + .1, .2, 1.4)[..., None]
col = np.ones((H, W, 3)) * [.525, .502, .29]
def lay(c, t): 
    global col; col = col * (1 - t[..., None]) + np.array(c) * t[..., None]
lay([.56, .60, .30], tended * .8); lay([.46, .72, .22], rill * .9); lay([.37, .42, .23], ss(.3, .7, wet)); lay([.54, .54, .52], ss(.35, .6, gravel)); lay([.54, .65, .235], plots.astype(float)); lay([.36, .33, .30], ss(.75, 1.1, slope)); lay([.25, .45, .62], (sea | main).astype(float)); lay([.9, .5, .2], track * .8)
for a in farms: iy, ix = int((a[1] - north) / dz), int((a[0] - west) / dx); col[iy - 1:iy + 2, ix - 1:ix + 2] = [.9, .1, .1]
y0, y1, x0, x1 = 520, 1180, 470, 820
crop = np.clip(col * lit, 0, 1)[y0:y1, x0:x1]; png(D + '/plan.png', (np.repeat(np.repeat(crop, 2, 0), 2, 1) * 255).astype(np.uint8)); log('done')
