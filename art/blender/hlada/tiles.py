"""The surfaces of the workshop as tiles, in numpy: colour, relief and roughness.

Every tile repeats without a seam. Colours are what a dry surface returns, in
linear light. The strip of all tiles goes into one picture for colour and one
for the slope of the relief (red, green) and the roughness (blue).
"""
import sys
import numpy as np
from shapes import LAYERS, SIZES

N = 1024


def field(seed, beta=1.8, stretch=(1., 1.), low=0., high=1e9, n=N):
    """Noise that repeats, about 0 with a spread of 1. stretch lengthens it along u and v. low and high are the waves on a tile it keeps."""
    g = np.random.default_rng(seed)
    f = np.fft.fftfreq(n) * n
    fu, fv = np.meshgrid(f * stretch[0], f * stretch[1], indexing='xy')
    k = np.hypot(fu, fv)
    a = np.zeros_like(k)
    ok = (k >= max(low, .5)) & (k <= high)
    a[ok] = k[ok] ** (-beta / 2 - .5)
    spec = np.fft.fft2(g.standard_normal((n, n))) * a
    out = np.real(np.fft.ifft2(spec))
    return (out - out.mean()) / max(out.std(), 1e-12)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def cells(seed, count, n=N):
    """Distance to the nearest and second nearest of some points, and which one it is. Repeats."""
    g = np.random.default_rng(seed)
    pts = g.random((count, 2))
    v, u = np.meshgrid((np.arange(n) + .5) / n, (np.arange(n) + .5) / n, indexing='ij')
    d1 = np.full((n, n), 9.)
    d2 = np.full((n, n), 9.)
    who = np.zeros((n, n), int)
    for i, (x, y) in enumerate(pts):
        du = np.abs(u - x)
        dv = np.abs(v - y)
        d = np.hypot(np.minimum(du, 1 - du), np.minimum(dv, 1 - dv))
        near = d < d1
        d2 = np.where(near, d1, np.minimum(d2, d))
        who = np.where(near, i, who)
        d1 = np.where(near, d, d1)
    return d1, d2, who


def uv(n=N):
    v, u = np.meshgrid((np.arange(n) + .5) / n, (np.arange(n) + .5) / n, indexing='ij')
    return u, v


def scratches(seed, count, long=(.05, .4), wide=.7, spread=180, n=N):
    """Thin lines, each brighter at one end."""
    g = np.random.default_rng(seed)
    out = np.zeros((n, n))
    for _ in range(count):
        x, y = g.random(2) * n
        a = np.radians(g.normal(0, spread))
        length = g.uniform(*long) * n
        bend = g.normal(0, .0006)
        k = int(length * 1.5) + 2
        t = np.linspace(0, length, k)
        aa = a + bend * t
        px = x + np.cumsum(np.cos(aa)) * (length / k)
        py = y + np.cumsum(np.sin(aa)) * (length / k)
        s = np.linspace(1, .1, k) * g.uniform(.3, 1)
        ix, iy = np.floor(px).astype(int), np.floor(py).astype(int)
        fx, fy = px - ix, py - iy
        for dx in (0, 1):
            for dy in (0, 1):
                w = (fx if dx else 1 - fx) * (fy if dy else 1 - fy) * s * wide
                np.maximum.at(out, ((iy + dy) % n, (ix + dx) % n), w)
    return out


def c(*rgb):
    return np.array(rgb, float)


def lay(base, top, mask):
    return base * (1 - mask[..., None]) + top * mask[..., None]


def timber(seed, old):
    u, v = uv()
    g = np.random.default_rng(seed)
    U, V = SIZES['timber']
    x, y = u * U, v * V
    way = y + .010 * field(seed + 1, 2.6, (1., .25), high=9) + .0025 * field(seed + 2, 2.2, (.5, 1.), low=4, high=40)
    knot = np.zeros((N, N))
    ringed = np.zeros((N, N))
    for _ in range(9):
        kx, ky, r = g.random() * U, g.random() * V, g.uniform(.007, .019)
        dx = (x - kx + U / 2) % U - U / 2
        dy = (y - ky + V / 2) % V - V / 2
        d = np.hypot(dx / 1.35, dy)
        # The fibres part round a knot and close again behind it.
        way = way + np.sign(dy) * r * 1.25 * np.exp(-(dx / (r * 5)) ** 2) * np.exp(-np.abs(dy) / (r * 2.6)) * (1 - np.exp(-(dy / (.4 * r)) ** 2))
        inside = smooth(r * 1.12, r * .86, d + .0012 * field(seed + 9, 1.5, high=60))
        knot = np.maximum(knot, inside)
        ringed = np.where(inside > .02, np.sin(d / r * 21 + 2 * np.sin(np.arctan2(dy, dx) * 3)), ringed)
    line = np.random.default_rng(seed + 3).standard_normal(256)
    spec = np.fft.rfft(line)
    spec[70:] = 0
    line = np.fft.irfft(spec, 2048 * 2)
    line = (line - line.mean()) / line.std()
    late = line[(np.floor((way / V) % 1 * 4096)).astype(int) % 4096]
    ring = smooth(.1, 1.7, late)
    fibre = field(seed + 4, .9, (1., .022), low=.3, high=420)
    fine = field(seed + 5, .4, (1., .03), low=20)
    blotch = field(seed + 6, 2.4, (1., .4), high=20)
    crack = np.zeros((N, N))
    for _ in range(13 if old else 6):
        kx, ky, length = g.random(), g.random(), g.uniform(.08, .32)
        du = (u - kx + .5) % 1 - .5
        at = ky + .012 * np.sin(du * 17 + kx * 9) + (way - y) * .5
        dv = ((v - at + .5) % 1 - .5) * V
        w = g.uniform(.0005, .0017) * np.sqrt(np.clip(1 - (du / length) ** 2, 0, 1))
        crack = np.maximum(crack, smooth(w * 1.6 + 1e-5, w * .5, np.abs(dv)) * (w > 1e-5))
    tone = np.clip(.5 + .16 * fibre + .10 * fine + .16 * blotch, 0, 1.3)
    if old:
        col = lay(np.broadcast_to(c(.30, .27, .235), (N, N, 3)), c(.13, .115, .10), np.clip(ring * .55 + (1 - tone) * .55, 0, 1))
        col = lay(col, c(.36, .24, .14), smooth(.6, 2., blotch) * .4)
    else:
        col = lay(np.broadcast_to(c(.42, .255, .125), (N, N, 3)), c(.20, .098, .040), np.clip(ring * .62 + (1 - tone) * .42, 0, 1))
        col = lay(col, c(.16, .085, .042), smooth(.4, 2.2, -blotch) * .5)
    col = lay(col, lay(np.broadcast_to(c(.115, .052, .022), (N, N, 3)), c(.05, .022, .010), .5 + .5 * ringed), knot * .92)
    col = col * (1 - .88 * crack[..., None])
    relief = -.00035 * ring - .0011 * crack + .00009 * fibre + (.00025 if old else .00007) * fine + .0002 * knot
    if old:
        # The marks of the saw, a little askew.
        saw = np.sin((u * U / .0062 + .5 * np.sin(v * 2 * np.pi) + field(seed + 7, 2., high=8) * .5) * 2 * np.pi)
        relief += .00006 * saw * (.5 + .5 * smooth(-1, 1, blotch))
        col *= (1 + .05 * saw)[..., None]
    rough = np.clip((.80 if old else .66) + .10 * ring - .10 * knot + .05 * fine + .2 * crack, .3, 1)
    return col, relief, rough


def iron(seed):
    u, v = uv()
    d1, d2, who = cells(seed, 2600)
    shade = np.random.default_rng(seed).random(2600)[who]
    wash = field(seed + 1, 2.2, (1., .12), high=60)
    dirt = field(seed + 2, 2., high=30)
    fine = field(seed + 3, .8, low=30)
    col = np.broadcast_to(c(.43, .45, .46), (N, N, 3)) * (.86 + .20 * shade + .07 * wash + .05 * dirt)[..., None]
    # White bloom of old zinc, then rust that ran down from the screws.
    bloom = smooth(.2, 1.8, dirt + .5 * wash + .25 * fine)
    col = lay(col, c(.55, .56, .55), bloom * .55)
    rust = np.zeros((N, N))
    g = np.random.default_rng(seed + 5)
    for row in (.06, .56):
        for i in range(21):
            x, s = (i + .5 + g.normal(0, .04)) / 21, g.random() ** 1.6
            du = (u - x + .5) % 1 - .5
            dv = (row - v) % 1
            spot = np.exp(-(du ** 2 + np.minimum(dv, 1 - dv) ** 2) / .0052 ** 2)
            run = np.exp(-(du / (.0032 + .006 * dv)) ** 2) * np.exp(-dv / (.05 + .24 * s)) * s
            rust = np.maximum(rust, np.maximum(spot, run * (.65 + .35 * smooth(-1, 1, field(77 + i, 1.2, (1., .06), high=300))) if i % 3 == 0 else run * .7))
    rust = np.maximum(rust, .8 * smooth(1.75, 2.7, dirt + .45 * fine + .3 * wash))
    col = lay(col, lay(np.broadcast_to(c(.20, .072, .022), (N, N, 3)), c(.36, .16, .06), np.clip(.5 + .3 * fine, 0, 1)), np.clip(rust, 0, 1))
    relief = .00005 * shade + .00004 * fine * (1 + 5 * rust) + .0004 * rust * (.4 + .3 * fine)
    rough = np.clip(.38 + .10 * shade + .22 * bloom + .42 * rust + .04 * fine, .2, 1)
    return col, relief, rough


def paint(seed):
    dirt = field(seed, 2.1, high=24)
    fine = field(seed + 1, .7, low=40)
    wear = field(seed + 2, 1.5, low=2, high=300)
    chip = smooth(2.05, 2.25, wear + .5 * smooth(0, 2, dirt))
    rim = smooth(1.86, 2.05, wear + .5 * smooth(0, 2, dirt)) - chip
    lines = scratches(seed + 3, 150, (.02, .16)) * .7
    col = np.broadcast_to(c(.80, .80, .80), (N, N, 3)) * (1 - .10 * smooth(-.5, 2.2, dirt) - .02 * fine)[..., None]
    col = lay(col, c(.66, .56, .42), smooth(.9, 2.4, dirt) * .35)
    col = lay(col, c(1., 1., 1.), np.clip(rim, 0, 1) * .25)
    col = lay(col, c(.16, .11, .08), chip)
    col = lay(col, c(.93, .93, .93), lines * .4)
    relief = .00002 * field(seed + 4, 1.6, low=30, high=160) - .00016 * chip - .00004 * lines
    rough = np.clip(.42 + .09 * dirt + .03 * fine + .4 * chip + .15 * lines, .16, 1)
    return col, relief, rough


def steel(seed):
    dirt = field(seed, 2., high=30)
    fine = field(seed + 1, .9, low=30)
    lines = scratches(seed + 2, 420, (.04, .5), .8)
    oil = smooth(.5, 1.9, field(seed + 3, 2.4, high=18))
    rust = smooth(1.55, 2.5, dirt + .5 * fine)
    col = np.broadcast_to(c(.50, .49, .475), (N, N, 3)) * (1 + .06 * dirt + .03 * fine)[..., None]
    col = lay(col, c(.75, .75, .74), lines * .35)
    col = lay(col, c(.17, .14, .11), oil * .5)
    col = lay(col, c(.20, .085, .032), rust * .8)
    relief = .000015 * fine - .00005 * lines + .00012 * rust * (1 + .5 * fine)
    rough = np.clip(.36 + .07 * dirt + .16 * lines - .10 * oil + .45 * rust, .14, 1)
    return col, relief, rough


def concrete(seed):
    u, v = uv()
    U, V = SIZES['concrete']
    fine = field(seed, 1., low=20)
    soft = field(seed + 1, 2.2, high=22)
    run = field(seed + 2, 2., (1., .10), high=70)
    rows = 20
    board = np.floor(v * rows).astype(int)
    within = (v * rows) % 1
    g = np.random.default_rng(seed + 3)
    step = g.normal(0, 1, rows)[board]
    joint = np.minimum(within, 1 - within) * V / rows
    lip = smooth(.0045, .0008, joint + .0009 * field(seed + 4, 1.4, (1., .3), high=200))
    print_ = np.concatenate([np.roll(field(seed + 5, .9, (1., .04), low=2, high=300), int(k * 131), 1)[int(j * N / rows):int((j + 1) * N / rows)]
                             for j, k in zip(range(rows), g.permutation(rows))])
    print_ = np.resize(print_, (N, N)) if print_.shape != (N, N) else print_
    d1, _, who = cells(seed + 6, 900)
    size = (np.random.default_rng(seed + 7).random(900) ** 5 * .0042 + .0006)[who]
    pit = smooth(size * 1.15, size * .7, d1 * U + .0004 * fine)
    # The holes of the ties that held the forms together.
    tie = np.zeros((N, N))
    for x in (.125, .375, .625, .875):
        for y in (.175, .675):
            d = np.hypot((u - x + .5) % 1 - .5, (v - y + .5) % 1 - .5) * U
            tie = np.maximum(tie, smooth(.016, .0125, d))
    crack = np.abs(field(seed + 8, 2.6, high=40))
    crack = smooth(.022, .006, crack) * smooth(.6, 1.6, field(seed + 9, 2.4, high=6))
    col = np.broadcast_to(c(.335, .325, .305), (N, N, 3)) * (1 + .055 * step + .05 * soft + .045 * fine + .035 * print_)[..., None]
    col = lay(col, c(.46, .455, .44), smooth(.6, 2.2, run + .4 * soft) * .5)
    col = lay(col, c(.15, .135, .115), smooth(.7, 2.4, -run + .3 * soft) * .55)
    col = lay(col, c(.27, .17, .09), smooth(1.4, 2.6, field(seed + 10, 2., (1., .14), high=50)) * .5)
    col = lay(col, c(.09, .085, .08), np.clip(.7 * pit + .85 * tie + .75 * crack + .35 * lip, 0, 1))
    relief = .0011 * step * .6 + .00022 * print_ + .00012 * fine + .0016 * lip * np.sign(step) - .0022 * pit - .009 * tie - .0012 * crack
    rough = np.clip(.80 + .05 * fine - .05 * soft + .1 * pit, .5, 1)
    return col, relief, rough


def rubber(seed):
    fine = field(seed, .8, low=20)
    dust = smooth(-.3, 2.2, field(seed + 1, 1.9, high=60) + .3 * fine)
    lines = scratches(seed + 2, 160, (.03, .2))
    col = lay(np.broadcast_to(c(.026, .026, .028), (N, N, 3)), c(.15, .13, .105), dust * .32)
    col = lay(col, c(.10, .10, .10), lines * .35)
    return col, .00003 * fine - .00005 * lines, np.clip(.74 + .12 * dust + .04 * fine, .4, 1)


def canvas(seed):
    u, v = uv()
    k = 150
    warp = np.abs(np.sin(u * k * np.pi)) ** .6
    weft = np.abs(np.sin(v * k * np.pi)) ** .6
    over = (np.floor(u * k) + np.floor(v * k)) % 2
    weave = np.where(over > .5, warp * (.6 + .4 * weft), weft * (.6 + .4 * warp))
    fine = field(seed, .8, low=30)
    stain = field(seed + 1, 2.2, high=18)
    fold = field(seed + 2, 2.8, low=1.5, high=26)
    col = np.broadcast_to(c(.50, .47, .40), (N, N, 3)) * (.72 + .30 * weave + .035 * fine + .06 * stain)[..., None]
    edge = smooth(.10, .02, np.abs(stain - .9)) * .35 + smooth(.9, 2.2, stain) * .30
    col = lay(col, c(.22, .165, .105), edge)
    return col, .00016 * weave + .0011 * fold, np.clip(.86 + .04 * fine, .5, 1)


def card(seed):
    fine = field(seed, .9, low=20)
    soft = field(seed + 1, 2.2, high=20)
    fold = smooth(.05, .0, np.abs(field(seed + 2, 2.6, low=1, high=8)))
    col = np.broadcast_to(c(.80, .79, .77), (N, N, 3)) * (1 + .02 * fine + .035 * soft - .08 * fold)[..., None]
    return col, .00005 * fine - .0002 * fold, np.clip(.78 + .04 * fine, .4, 1)


def cast(seed):
    lump = field(seed, 1.7, low=6, high=260)
    dirt = field(seed + 1, 2., high=26)
    grease = smooth(.3, 1.9, field(seed + 2, 2.3, high=20))
    col = np.broadcast_to(c(.62, .62, .61), (N, N, 3)) * (1 + .05 * lump + .06 * dirt)[..., None]
    col = lay(col, c(.10, .08, .06), grease * .62)
    col = lay(col, c(.24, .11, .045), smooth(1.4, 2.6, dirt + .3 * lump) * .7)
    return col, .00016 * lump, np.clip(.56 + .06 * lump - .20 * grease, .16, 1)


MAKERS = dict(paint=lambda: paint(11), steel=lambda: steel(23), iron=lambda: iron(37), timber=lambda: timber(53, False), boards=lambda: timber(71, True),
              concrete=lambda: concrete(97), rubber=lambda: rubber(113), canvas=lambda: canvas(131), card=lambda: card(151), cast=lambda: cast(173), straw=lambda: straw(191))


def straw(seed):
    """Hay from a dry summer, pressed: thousands of stalks on top of each other."""
    g = np.random.default_rng(seed)
    col = np.broadcast_to(c(.10, .070, .026), (N, N, 3)).copy()
    relief = np.zeros((N, N))
    tones = c(.50, .36, .13), c(.62, .47, .20), c(.36, .27, .10), c(.40, .37, .15), c(.70, .56, .29)
    count = 5200
    for i in range(count):
        x, y = g.random(2) * N
        a = np.radians(g.normal(0, 24) if g.random() < .8 else g.uniform(-90, 90))
        length, wide = g.uniform(60, 330), g.uniform(1.2, 3.4)
        k = int(length)
        t = np.arange(k)
        bend = g.normal(0, .0012) * t
        px, py = x + np.cumsum(np.cos(a + bend)), y + np.cumsum(np.sin(a + bend))
        tone = tones[g.integers(0, 5)] * g.uniform(.65, 1.15) * (.42 + .58 * i / count)
        top = i / count
        for off in np.arange(-wide, wide + .5, .7):
            ix = np.round(px - np.sin(a) * off).astype(int) % N
            iy = np.round(py + np.cos(a) * off).astype(int) % N
            f = off / (wide + .7)
            col[iy, ix] = tone * (1 - .45 * f * f) * (1 - .25 * (f > .4))
            relief[iy, ix] = .004 * top + .0009 * np.sqrt(max(0, 1 - f * f))
    return col, relief, np.full((N, N), .82)


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= .0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - .055)


def slopes(relief, name, limit=1.):
    su, sv = SIZES[name]
    du = (np.roll(relief, -1, 1) - np.roll(relief, 1, 1)) / (2 * su / N)
    dv = (np.roll(relief, -1, 0) - np.roll(relief, 1, 0)) / (2 * sv / N)
    return np.clip(np.stack([-du, -dv], -1) / limit, -1, 1)


def strips():
    colour, form, mean = [], [], {}
    for name in LAYERS:
        col, relief, rough = MAKERS[name]()
        mean[name] = [float(x) for x in col.reshape(-1, 3).mean(0)]
        colour.append(srgb(col))
        form.append(np.concatenate([slopes(relief, name) * .5 + .5, rough[..., None]], -1))
        print(name, 'mean', np.round(mean[name], 3), 'rough', round(float(rough.mean()), 2), flush=True)
    return np.concatenate(colour), np.concatenate(form), mean


def save(path, picture):
    import OpenImageIO as oiio
    data = np.round(np.clip(picture, 0, 1) * 255).astype(np.uint8)
    spec = oiio.ImageSpec(data.shape[1], data.shape[0], data.shape[2], 'uint8')
    out = oiio.ImageOutput.create(path)
    out.open(path, spec)
    out.write_image(np.ascontiguousarray(data))
    out.close()


if __name__ == '__main__':
    import json
    import os
    folder = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else sys.argv[1]
    os.makedirs(folder, exist_ok=True)
    a, b, mean = strips()
    save(folder + '/colour.png', a)
    save(folder + '/form.png', b)
    json.dump(mean, open(folder + '/mean.json', 'w'))
