"""Surfaces for the constructions on the course: steel, plate, timber, sheet, rope, rubber, stone.

Everything is grown here from numbers with fixed seeds, nothing is scanned or
downloaded. A surface is a height field in metres first. Colour, roughness and
shade follow from what lies high, what lies low and where water runs.

    zsh bake.zsh trackside py art/trackside/skins.py <out dir> [name ...]
    python3 art/trackside/pack.py <out dir> public/trackside/yard.skins

Two pictures each, 1024 square and tileable:
  <name>-a  colour (sRGB) and, in alpha, how long paint holds there (or the height)
  <name>-b  normal x, normal y, roughness, shade
"""
import sys, os, zlib, struct
import numpy as np

N = 1024
out = sys.argv[1]
only = sys.argv[2:]
os.makedirs(out, exist_ok=True)

V, U = np.meshgrid((np.arange(N) + .5) / N, (np.arange(N) + .5) / N, indexing='ij')
FY, FX = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.rfftfreq(N) * N, indexing='ij')


def rng(seed): return np.random.default_rng(seed)
def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
def mix(a, b, t):
    t = np.asarray(t)
    if np.ndim(a) == 1 or np.ndim(b) == 1 or (np.ndim(a) == 3 and np.ndim(t) == 2): t = t[..., None]
    return np.asarray(a) * (1 - t) + np.asarray(b) * t
def unit(x):
    x = x - x.mean()
    return x / (x.std() + 1e-9)
def rank(x):
    """Spread evenly from 0 to 1, so a threshold is a share of the surface."""
    r = np.empty(x.size)
    r[np.argsort(x, axis=None)] = np.linspace(0, 1, x.size)
    return r.reshape(x.shape)

def noise(seed, beta=1.8, low=1, high=N, sx=1., sy=1.):
    """Tileable noise with a power spectrum. sx and sy stretch it along u and v."""
    g = rng(seed).standard_normal((N, N))
    f = np.hypot(FX * sx, FY * sy)
    amp = np.where((f >= low) & (f <= high), np.maximum(f, 1e-6) ** (-beta), 0)
    return unit(np.fft.irfft2(np.fft.rfft2(g) * amp, s=(N, N)))

def blur(x, px, py=None):
    py = px if py is None else py
    k = np.exp(-2 * (np.pi / N) ** 2 * ((FX * px) ** 2 + (FY * py) ** 2))
    return np.fft.irfft2(np.fft.rfft2(x) * k, s=(N, N))

def sample(x, du, dv):
    """x read at a displaced place, wrapping, bilinear. du and dv in tiles."""
    a, b = ((U + du) * N - .5), ((V + dv) * N - .5)
    i, j = np.floor(a).astype(int), np.floor(b).astype(int)
    f, g = a - i, b - j
    if x.ndim == 3: f, g = f[..., None], g[..., None]
    i0, i1, j0, j1 = i % N, (i + 1) % N, j % N, (j + 1) % N
    return (x[j0, i0] * (1 - f) + x[j0, i1] * f) * (1 - g) + (x[j1, i0] * (1 - f) + x[j1, i1] * f) * g

def cells(seed, nx, ny, jitter=.8, warp=None):
    """Distance to the nearest and second nearest point of a jittered grid, and the nearest one's number."""
    r = rng(seed)
    px, py = r.random((ny, nx)) * jitter + (1 - jitter) / 2, r.random((ny, nx)) * jitter + (1 - jitter) / 2
    x, y = U * nx, V * ny
    if warp is not None: x, y = x + warp[0], y + warp[1]
    ix, iy = np.floor(x).astype(int), np.floor(y).astype(int)
    a = np.full((N, N), 9.); b = a.copy(); who = np.zeros((N, N), int)
    dx = np.zeros((N, N)); dy = np.zeros((N, N))
    for oy in (-1, 0, 1):
        for ox in (-1, 0, 1):
            cx, cy = (ix + ox) % nx, (iy + oy) % ny
            ex, ey = ix + ox + px[cy, cx] - x, iy + oy + py[cy, cx] - y
            d = np.hypot(ex, ey)
            near = d < a
            b = np.where(near, a, np.minimum(b, d))
            who = np.where(near, cy * nx + cx, who)
            dx, dy = np.where(near, ex, dx), np.where(near, ey, dy)
            a = np.minimum(a, d)
    return a, b, who, dx, dy

def slope(h, su, sv):
    """Normal of a height in metres on a tile of su by sv metres. v grows down the picture and up in the game."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * N / (2 * su)
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * N / (2 * sv)
    l = 1 / np.sqrt(dx * dx + dy * dy + 1)
    return -dx * l, -dy * l

def shade(h, reach, strength):
    """Sky that a place in a hollow still sees."""
    s = np.zeros_like(h)
    for k in (1., 2.5, 6.): s += np.maximum(blur(h, reach * k) - h, 0) / (reach * k)
    return 1 / (1 + strength * s)

def runs(seed, count, long, wide, start=None):
    """Streaks that water leaves running down (towards larger v)."""
    r, s = rng(seed), np.zeros((N, N))
    for k in range(count):
        x, y = (r.random(), r.random()) if start is None else start[k % len(start)]
        l, w = long * (.4 + r.random()), wide * (.5 + r.random())
        dv = (V - y) % 1.
        du = (U - x + .5 + .006 * np.sin(dv * 17 + k)) % 1. - .5
        s = np.maximum(s, np.exp(-(du / (w * (1 + dv * .8))) ** 2) * (dv < l) * np.clip(1 - dv / l, 0, 1) ** 1.3 * (.5 + .5 * r.random()))
    return s

def png(path, rgba):
    data = np.clip(np.rint(rgba * 255), 0, 255).astype(np.uint8)
    raw = np.zeros((N, N * 4 + 1), np.uint8)
    raw[:, 1:] = data.reshape(N, -1)
    def chunk(k, d): return struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d))
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', N, N, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw.tobytes(), 3)) + chunk(b'IEND', b''))

def put(name, colour, hold, h, su, sv, rough, ao, relief=1.):
    nx, ny = slope(h * relief, su, sv)
    c = np.clip(colour, 0, 1)
    a = np.dstack([c, np.clip(hold, 0, 1)])
    b = np.dstack([nx * .5 + .5, ny * .5 + .5, np.clip(rough, .02, 1), np.clip(ao, 0, 1)])
    png(os.path.join(out, name + '-a.png'), a)
    png(os.path.join(out, name + '-b.png'), b)
    print(name, 'mean', np.round(c.reshape(-1, 3).mean(0), 3), 'rough', round(float(np.mean(rough)), 3), flush=True)

def rgb(r, g, b): return np.array([r, g, b]) / 255.


def oxide():
    """Rolled steel: blue-grey mill scale that rust has eaten through in blooms. 1.6 m."""
    big, mid, fine = noise(11, 1.5, 2, 40), noise(12, 1.2, 8, 200), noise(13, .55, 60)
    bloom = rank(big * .8 + mid * .55 + fine * .25)
    rust = smooth(.34, .62, bloom)
    deep = smooth(.7, .95, bloom)
    pit = np.maximum(0, -noise(14, .3, 90)) * rust
    h = rust * (.00035 * unit(noise(15, 1.1, 20)) * .5 + .0004) - .00022 * pit - .0005 * deep * smooth(.2, 1.4, noise(16, .7, 40))
    scale = mix(rgb(74, 78, 84), rgb(98, 100, 102), smooth(-1.4, 1.6, noise(17, 1.1, 3, 300, 1, .3)))
    tint = rank(noise(18, 1.3, 6))
    red = mix(mix(rgb(94, 47, 28), rgb(141, 78, 41), smooth(.2, .8, tint)), rgb(176, 108, 58), smooth(.75, 1, tint) * .6)
    red = mix(red, rgb(58, 32, 24), deep * .7) * (1 + .13 * fine[..., None])
    c = mix(scale, red, rust)
    s = runs(19, 16, .5, .012) * .5
    c = mix(c, rgb(120, 66, 36), s)
    # Paint lets go in flakes that follow the blooms, with crisp edges.
    a, b, who, *_ = cells(21, 26, 26, .95, (.55 * noise(22, 1.6, 2, 60), .55 * noise(23, 1.6, 2, 60)))
    flake = rng(24).random(26 * 26)[who]
    hold = rank(-(big * .9 + mid * .5) * .9 + flake * .9 + fine * .16 + smooth(0, .12, b - a) * .25)
    put('oxide', c, hold, h, 1.6, 1.6, .52 + .33 * rust + .06 * fine, shade(h, 3, 900), 1.)


def zinc():
    """Hot-dip galvanised: large flat crystals, each with its own sheen, white bloom in the wet corners. 1.2 m."""
    w = (.35 * noise(31, 1.7, 2, 80), .35 * noise(32, 1.7, 2, 80))
    a, b, who, dx, dy = cells(33, 58, 58, 1., w)
    r = rng(34)
    tone, turn = r.random(58 * 58)[who], r.random(58 * 58)[who] * np.pi
    feather = np.sin((dx * np.cos(turn) + dy * np.sin(turn)) * 26 + 3 * noise(35, 1.2, 10, 200))
    white = smooth(.80, .97, rank(noise(36, 1.6, 2, 120) + .25 * noise(37, .6, 60)))
    g = .60 + .13 * (tone - .5) + .025 * feather + .02 * noise(38, .4, 80)
    c = np.dstack([g * .985, g, g * 1.02])
    c = mix(c, rgb(206, 208, 206), white * .55)
    s = runs(39, 14, .45, .008)
    c = mix(c, rgb(120, 92, 66), s * .45)
    h = .00002 * feather + .00006 * noise(40, 1.4, 3, 60) + .00008 * white * noise(41, .5, 50)
    put('zinc', c, rank(tone + noise(42, 1.4, 4, 90) * .4), h, 1.2, 1.2, .36 + .12 * (tone - .5) + .3 * white + .2 * s, np.ones((N, N)), 1.)


def chequer():
    """Tread plate: five raised lozenges turn about, polished on top and full of old mud below. 0.6 m."""
    n = 5                                    # squares of five bars, alternating direction
    x, y = U * n * 2, V * n * 2
    ix, iy = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - ix - .5, y - iy - .5
    flip = ((ix + iy) % 2).astype(bool)
    along, across = np.where(flip, fx, fy), np.where(flip, fy, fx)
    k = np.clip(np.rint(across * 5.2), -2, 2)
    d = np.hypot(across - k / 5.2, np.maximum(np.abs(along) - .27, 0) * 1.) / .062
    taper = np.hypot((across - k / 5.2) / .062, along / .40)
    ridge = smooth(1.12, .72, np.maximum(d, taper))
    fine, mid = noise(51, .5, 60), noise(52, 1.4, 3, 90)
    wear = smooth(-.6, 1.3, mid)
    h = .0020 * ridge + .00006 * fine - .0001 * smooth(.6, 1.8, noise(53, .8, 40))
    mud = (1 - ridge) * smooth(.35, .8, rank(mid * .7 + noise(54, 1.1, 10) * .6))
    steel = mix(rgb(96, 98, 101), rgb(120, 121, 122), smooth(-1, 1, noise(55, 1.0, 6, 300, 1, .25)))
    c = mix(steel, rgb(74, 55, 43), (1 - ridge) * smooth(.4, .9, rank(noise(56, 1.2, 5))) * .75)
    c = mix(c, rgb(112, 97, 78), mud * .55)
    bright = ridge * (.55 + .45 * wear)
    c = mix(c, rgb(188, 189, 188), bright * .8) * (1 + .05 * fine[..., None])
    ao = shade(h, 5, 260) * mix(1., .82, (1 - ridge) * smooth(1.9, 1.05, np.maximum(d, taper)))
    put('chequer', c, .15 + .8 * ridge, h, .6, .6, .62 - .33 * bright + .2 * mud + .05 * fine, ao, 1.)


def timber(name, seed, boards, su, sv, young, old, dark, tar=0., crack=1., grain=.5, knotty=3):
    """Boards along u. The soft wood between the rings weathers away, so rings stand proud and catch the light."""
    r = rng(seed)
    row = np.floor(V * boards).astype(int)
    y = V * boards - row                                    # 0 to 1 across one board
    wide = sv / boards
    pick = lambda lo, hi: (lo + (hi - lo) * r.random(boards))[row]
    # Heartwood runs somewhere under each board, so the rings crowd to one side.
    centre, rise = pick(-.4, 1.4), pick(.16, .42)
    drift = noise(seed + 1, 1.9, 1, 60, 3.2, 1) * .17 * grain
    q = y + drift + .010 * noise(seed + 2, 1.2, 2, 120, 9, 1)
    knots = np.zeros((N, N)); ringed = np.zeros((N, N)); push = np.zeros((N, N))
    for b in range(boards):
        for _ in range(r.integers(1, 4) if knotty > 1 else r.integers(0, 2)):
            kx, ky, s = r.random(), .15 + .7 * r.random(), .10 + .13 * r.random()
            dx = ((U - kx + .5) % 1 - .5) * su / wide
            dy = y - ky
            e = np.hypot(dx / 1.35, dy) / s
            on = (row == b)
            push += on * np.exp(-(e / 2.0) ** 2) * np.sign(dy) * s * .75 * np.exp(-(dx / (s * 5)) ** 2)
            knots = np.maximum(knots, on * smooth(1., .78, e))
            ringed = np.where(on & (e < 1.25), .5 + .5 * np.cos(e * 24), ringed)
    ring = np.abs((q - push) - centre) ** 1.25 / rise * 9
    late = .5 + .5 * np.cos(2 * np.pi * ring)
    late = late ** 1.6
    late = mix(late, ringed, smooth(0, .4, knots))
    fibre = noise(seed + 3, .45, 30, N, 26, 1)
    check = np.zeros((N, N))                                 # long drying cracks
    for _ in range(int(boards * 26 * crack)):
        b = r.integers(boards); x0, l = r.random(), .05 + .22 * r.random() ** 2; yy = .06 + .88 * r.random()
        dx = (U - x0) % 1.
        t = dx / l
        wob = drift * .9 - drift[min(N - 1, int((b + yy) / boards * N)), int(x0 * N)] * .9 + .004 * np.sin(dx * 57 + yy * 9)
        w = (.0035 + .009 * r.random() ** 3) * np.sin(np.pi * np.clip(t, 0, 1)) ** .6
        check = np.maximum(check, (row == b) * (t < 1) * smooth(w * 1.6 + 1e-6, w * .5, np.abs(y - yy - wob)))
    ragged = .012 * noise(seed + 4, 1.4, 4, 200, 3, 1)
    side = np.minimum(y, 1 - y) + ragged
    edge = smooth(.0, .06, side)
    h = (.0011 * late + .00022 * fibre) * (1 - .5 * tar) - .005 * check + .0008 * knots - .004 * (1 - edge)
    grey = rank(noise(seed + 5, 1.4, 1, 60, 4, 1) + pick(-1.2, 1.2) + fibre * .35)
    c = mix(mix(young, old, smooth(.12, .7, grey)), dark, (1 - late) * grain)
    c = mix(c, dark * .72, knots * 1.2 * grain)
    c = c * (1 + .10 * fibre[..., None]) * pick(.84, 1.13)[..., None]
    stain = smooth(.72, .98, rank(noise(seed + 6, 1.7, 1, 40, 1.4, 1)))
    c = mix(c, c * rgb(150, 138, 122) * 1.1, stain * .8)
    if tar:
        spread = smooth(.25, .8, rank(noise(seed + 7, 1.5, 2, 90, 4, 1) - late * .5 + fibre * .3))
        c = mix(c, rgb(30, 25, 22), spread * tar)
    c = mix(c, rgb(22, 17, 13), np.maximum(check, (1 - edge) * .55))
    ao = shade(h, 2.5, 120) * (1 - .55 * check)
    hold = rank(-late * .8 + fibre * .25 + noise(seed + 8, 1.5, 2, 90, 3, 1) * .8 - check * 3)
    put(name, c, hold, h, su, sv, .84 - .12 * late - .22 * tar + .04 * fibre, ao, 1.)


def sheet():
    """Corrugated iron as the farms have it: zinc under old paint that let go, rust round the screws. Waves run along v. 0.912 by 1.8 m."""
    wave = .5 + .5 * np.cos(2 * np.pi * U * 12)
    big, mid, fine = noise(71, 1.5, 1, 40), noise(72, 1.2, 8, 200), noise(73, .55, 70)
    screws = [((k + .5 * 0) / 12 * 1. + 0., y) for y in (.16, .66) for k in range(0, 12, 2)]
    head = np.zeros((N, N)); halo = np.zeros((N, N))
    for x, y in screws:
        dx, dy = ((U - x + .5) % 1 - .5) * .912, ((V - y + .5) % 1 - .5) * 1.8
        d = np.hypot(dx, dy)
        head = np.maximum(head, smooth(.0085, .0065, d)); halo = np.maximum(halo, np.exp(-(d / .022) ** 2))
    drip = runs(74, 26, .36, .010, screws)
    lap = smooth(.012, .0, np.abs(V - .92))                  # where one sheet lies on the next
    h = .009 * wave + .0035 * head + .00005 * fine + .0014 * smooth(.905, .925, V) * smooth(1.0, .99, V)
    zn = .60 + .03 * noise(75, 1.1, 20, 300) + .02 * fine
    c = np.dstack([zn, zn * 1.01, zn * 1.02])
    rust = np.clip(halo * .9 + drip * .9 + smooth(.86, .99, rank(big + mid * .4)) + lap * smooth(-.3, .8, mid), 0, 1)
    red = mix(rgb(112, 58, 32), rgb(160, 92, 48), smooth(-1, 1, mid)) * (1 + .12 * fine[..., None])
    c = mix(c, red, rust * .92)
    c = mix(c, c * .62, (1 - wave) ** 3 * .5)                # dirt sits in the valleys
    c = mix(c, rgb(150, 151, 150), head * .6)
    hold = rank(big * .5 + mid * .6 + fine * .2 - rust * 2.4 + wave * -.35)
    put('sheet', c, hold, h, .912, 1.8, .44 + .4 * rust + .04 * fine, (.62 + .38 * smooth(0, .8, wave)) * (1 - .35 * lap), 1.)


def concrete():
    """Cast against rough boards on a farm: board lines, blow holes, rain streaks, a little lichen. 2.4 m."""
    row = np.floor(V * 12).astype(int); y = V * 12 - row
    r = rng(81)
    step, tone = (r.random(12) - .5)[row], r.random(12)[row]
    grain = noise(82, .8, 6, 500, 16, 1)
    big, mid, fine = noise(83, 1.7, 1, 30), noise(84, 1.2, 8, 200), noise(85, .35, 90)
    joint = smooth(.05, .0, np.minimum(y, 1 - y))
    hole = np.zeros((N, N))
    a, b, who, *_ = cells(86, 60, 60, 1.)
    size = (rng(87).random(3600) ** 7 * .42)[who]
    hole = smooth(size, size * .6, a) * (size > .04)
    h = .0022 * step + .0005 * grain + .0016 * joint * smooth(-.6, .6, mid) - .003 * hole + .00025 * fine + .001 * big
    g = .50 + .05 * (tone - .5) + .035 * big + .03 * mid + .025 * fine + .02 * grain
    c = np.dstack([g * 1.01, g, g * .955])
    s = runs(88, 34, .7, .014)
    c = mix(c, c * .52, s * .65)
    c = mix(c, rgb(66, 64, 58), hole * .8)
    li = smooth(.93, .99, rank(noise(89, 1.0, 12) + big * .5))
    c = mix(c, mix(rgb(196, 190, 160), rgb(186, 132, 44), smooth(-.2, .6, noise(90, 1.4, 3, 30))), li * .75)
    put('concrete', c, rank(mid + big * .6 + fine * .2), h, 2.4, 2.4, .86 + .04 * fine, shade(h, 3, 90), 1.)


def tyre():
    """A tractor or lorry tyre unrolled: lugs that meet in a chevron over the middle third, plain cracked sides. u runs round. 1 by 0.5 m."""
    n = 8
    y = V * 2 - 1                                            # across the tread from side to side
    p = (U * n + np.abs(y) * .85 + (y > 0) * .5) % 1.
    bar = smooth(.0, .06, p) * smooth(.56, .5, p)
    tread = smooth(.66, .60, np.abs(y))
    lug = bar * tread
    fine, mid = noise(91, .5, 60), noise(92, 1.3, 4, 100)
    rings = .5 + .5 * np.cos(np.abs(y) * 60)
    side = smooth(.66, .72, np.abs(y))
    crackle = smooth(.05, .0, (lambda a, b: b - a)(*cells(93, 34, 70, 1.)[:2])) * side
    h = .024 * lug + .001 * side * rings + .0002 * fine - .001 * crackle
    g = .115 + .022 * mid * .5 + .012 * fine
    c = np.dstack([g * 1.03, g, g * .97])
    dust = np.clip((1 - lug) * smooth(.2, .9, rank(mid + fine * .3)) * .8 + side * smooth(.4, 1., rank(mid)) * .5, 0, 1)
    c = mix(c, rgb(128, 112, 92), dust * .55)
    put('tyre', c, rank(mid + fine * .3 + lug), h, 1., .5, .78 + .12 * dust, shade(h, 7, 26) * mix(1., .7, crackle), .8)


def rope():
    """Three-strand laid rope, round it once for every tile of v. 0.24 m along u."""
    y = V
    strand = (U * 6 + y * 3) % 1.
    f = np.sin(np.pi * strand)
    yarn = np.sin(2 * np.pi * (U * 6 * 5 - y * 9 + strand * 2))
    fine = noise(101, .5, 60)
    h = .004 * np.sqrt(np.maximum(f, 0)) + .0005 * yarn
    g = .62 + .16 * f + .05 * yarn + .05 * fine
    c = np.dstack([g, g * .93, g * .78])
    c = mix(c, rgb(70, 58, 42), smooth(.45, .0, f) * .8)
    put('rope', c, rank(fine + f), h, .24, .08, .9 + .03 * fine, mix(.45, 1., smooth(0, .7, f)), 1.)


def cloth():
    """Tarpaulin and banner cloth: a weave, creases from being folded away, one double seam. 1 m."""
    t = 128
    warpy, weft = np.sin(2 * np.pi * U * t), np.sin(2 * np.pi * V * t)
    over = np.sign(np.sin(np.pi * U * t) * np.sin(np.pi * V * t))
    weave = np.where(over > 0, np.abs(warpy), np.abs(weft))
    fold = np.exp(-((U - .5) / .004) ** 2) + np.exp(-((V - .5) / .004) ** 2)
    crumple = np.abs(noise(111, 1.7, 2, 50)) * .6 + np.abs(noise(112, 1.5, 6, 90)) * .3
    mid = noise(113, 1.6, 1, 60)
    h = .00016 * weave + .0011 * fold + .0024 * crumple
    g = .90 - .05 * (1 - weave) + .025 * mid - .05 * fold
    c = np.dstack([g, g * .995, g * .975])
    c = mix(c, rgb(170, 158, 138), smooth(.75, 1, rank(mid)) * .35)
    put('cloth', c, np.clip(.5 + .2 * mid, 0, 1), h, 1., 1., .84 + .05 * weave, .88 + .12 * weave, 1.)


def stone():
    """Basalt out of the scree: rough broken faces, small gas holes, grey and yellow lichen, moss where it is damp. 1 m."""
    w = (.8 * noise(121, 1.8, 1, 20), .8 * noise(122, 1.8, 1, 20))
    a, b, who, dx, dy = cells(123, 7, 7, 1., w)
    r = rng(124)
    tx, ty = (r.random(49) - .5)[who], (r.random(49) - .5)[who]
    facet = dx * tx + dy * ty
    mid, fine = noise(125, 1.4, 4, 200), noise(126, .8, 40)
    c1 = cells(127, 90, 90, 1.)
    size = (rng(128).random(8100) ** 5 * .4)[c1[2]]
    holes = smooth(size, size * .5, c1[0]) * (size > .06)
    h = .020 * facet + .004 * mid * .5 + .0007 * fine - .0022 * holes
    g = .30 + .10 * facet + .03 * mid + .02 * fine
    c = np.dstack([g * 1.04, g, g * .95])
    c = mix(c, rgb(112, 74, 52), smooth(.72, .97, rank(noise(129, 1.5, 2, 60))) * .5)
    li = smooth(.80, .90, rank(noise(130, .95, 10, 300) + .5 * noise(131, 1.5, 2, 20)))
    c = mix(c, rgb(168, 168, 156) * (1 + .06 * fine[..., None]), li * .8)
    ye = smooth(.955, .985, rank(noise(132, 1.0, 14, 300)))
    c = mix(c, rgb(186, 142, 52), ye * .8)
    c = mix(c, rgb(40, 38, 36), holes * .8)
    moss = smooth(.80, .97, rank(noise(133, 1.6, 2, 80) - h * 60))
    c = mix(c, rgb(84, 92, 40) * (1 + .18 * noise(134, .4, 80)[..., None]), moss * .85)
    put('stone', c, moss, h, 1., 1., .88 + .04 * fine, shade(h, 5, 22), 1.)


def earth():
    """Rammed road gravel, for fills and for what wheels carry up on a deck. 2 m."""
    h = .003 * noise(141, 1.7, 1, 40)
    c = mix(rgb(112, 95, 76), rgb(86, 73, 60), smooth(-1.2, 1.2, noise(142, 1.4, 2, 200)))
    r = rng(143)
    for k, (n, s) in enumerate([(130, .46), (64, .42), (30, .38), (15, .30)]):
        a, b, who, dx, dy = cells(144 + k, n, n, 1., (.10 * noise(150 + k, 1.2, n * .7, n * 2.2), .10 * noise(160 + k, 1.2, n * .7, n * 2.2)))
        big = r.random(n * n)[who]; tone = r.random(n * n)[who]
        rad = s * (.35 + .65 * big) * (r.random(n * n)[who] < (.75, .5, .3, .2)[k])
        body = np.sqrt(np.maximum(1 - (a / np.maximum(rad, 1e-3)) ** 2, 0)) * (rad > .05)
        top = body * rad * 2. / n * .55
        new = top > h - h.mean() - .002
        stone_c = mix(mix(rgb(88, 84, 80), rgb(140, 132, 122), tone), rgb(142, 88, 62), (tone > .88) * .7)
        c = np.where((body > .12)[..., None] & new[..., None], stone_c * (.8 + .25 * body[..., None]), c)
        h = np.where(body > .12, np.maximum(h, top + h * .6), h)
    fine = noise(170, .4, 80)
    c = c * (1 + .08 * fine[..., None])
    put('earth', c, rank(h), h, 2., 2., .93 + .02 * fine, shade(h, 3, 60), 1.)


def net():
    """A trawl net: knotted twine in diamonds. Alpha is where there is twine. 0.8 m."""
    n = 8
    p, q = (U * n + V * n) % 1., (U * n - V * n) % 1.
    wob = .02 * noise(181, 1.4, 4, 60)
    d1, d2 = np.minimum(p, 1 - p) + wob, np.minimum(q, 1 - q) - wob
    line = np.minimum(np.abs(d1), np.abs(d2))
    knot = np.hypot(d1, d2)
    on = np.maximum(smooth(.060, .040, line), smooth(.155, .115, knot))
    body = np.sqrt(np.clip(1 - (line / .055) ** 2, 0, 1)) + smooth(.15, .05, knot)
    twist = np.sin(2 * np.pi * (U * 120 + V * 40))
    g = .74 + .09 * twist + .12 * noise(182, .8, 20)
    c = np.dstack([g, g, g]) * (.55 + .45 * np.clip(body, 0, 1))[..., None]
    put('net', c, on, .004 * body + .0004 * twist, .8, .8, np.full((N, N), .88), .5 + .5 * np.clip(body, 0, 1), 1.)


def buoy():
    """Hard plastic of floats, drums and barriers: scuffed, chalky from the sun, salt in the scratches. 1 m."""
    fine, mid, big = noise(191, .5, 60), noise(192, 1.2, 6, 160), noise(193, 1.7, 1, 20)
    r = rng(194); scratch = np.zeros((N, N))
    for _ in range(150):
        x, y, t, l = r.random(), r.random(), r.random() * np.pi, .03 + .16 * r.random() ** 2
        dx, dy = (U - x + .5) % 1 - .5, (V - y + .5) % 1 - .5
        s, d = dx * np.cos(t) + dy * np.sin(t), -dx * np.sin(t) + dy * np.cos(t) + .8 * (dx * np.cos(t) + dy * np.sin(t)) ** 2
        scratch = np.maximum(scratch, smooth(.0016, .0004, np.abs(d)) * (np.abs(s) < l / 2) * r.random())
    chalk = smooth(.3, .9, rank(big + mid * .4))
    g = .86 + .08 * chalk + .02 * fine - .05 * smooth(.6, 1.6, mid)
    c = mix(np.dstack([g, g, g]), rgb(236, 234, 228), scratch * .6)
    c = mix(c, rgb(120, 104, 84), smooth(.82, 1., rank(mid + fine * .3)) * .4)
    h = .00012 * mid - .0003 * scratch + .00003 * fine
    put('buoy', c, np.clip(.5 + .3 * mid, 0, 1), h, 1., 1., .42 + .22 * chalk + .25 * scratch + .03 * fine, np.ones((N, N)), 1.)


todo = {
    'oxide': oxide, 'zinc': zinc, 'chequer': chequer,
    'board': lambda: timber('board', 200, 4, 2.4, .8, rgb(176, 152, 120), rgb(158, 153, 143), rgb(112, 97, 80), crack=.6, grain=.30, knotty=1),
    'sleeper': lambda: timber('sleeper', 260, 3, 2.4, .72, rgb(104, 78, 56), rgb(98, 88, 78), rgb(48, 38, 31), .72, 1.7),
    'sheet': sheet, 'concrete': concrete, 'tyre': tyre, 'rope': rope, 'cloth': cloth, 'stone': stone, 'earth': earth, 'net': net, 'buoy': buoy,
}
for name, make in todo.items():
    if not only or name in only: make()
