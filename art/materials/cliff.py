"""A basalt wall, v up: flows one on top of the other, split by joints into blocks, a red clay bed between two of them,
ledges with moss and rubble, water stains running down."""
import numpy as np
from tray import Tray, F, grid, lin, mix, step

t = Tray('cliff', 8.0, 1024, 4, seed=61, spin=0, slide=0); r = t.r; u, v = grid(t.n); S = t.size; n = t.n
# The flows from below: height, how far they stand out, width of their blocks, rows of blocks. The red beds are old soil.
beds = [(4.30, .20, .95, 1), (.42, -.16, .20, 2), (.30, -.44, .10, 2), (2.35, .30, .62, 1), (.36, -.10, .17, 2)]
soil = 2; edges = np.cumsum([0] + [b[0] for b in beds]) * S / sum(b[0] for b in beds)
H = np.zeros((n, n), F); gap = np.full((n, n), 9., F); block = np.zeros((n, n), np.int32)
# No border between two flows is a ruled line, and the red soil swells and pinches out.
lines = np.stack([edges[i] + (.34 * t.noise((2.6, 8), 3, seed=80 + i) + .09 * t.noise((.5, 8), 4, .6, seed=90 + i))[0] * (i % len(beds) != 0) for i in range(len(beds) + 1)]).astype(F)
lines[soil + 1] = np.maximum(lines[soil] + .02, lines[soil] + .20 + .42 * t.noise((3.5, 8), 3, seed=99)[0]); y = (v * S + .035 * t.noise(.45, 4, .6, seed=8)) % S
bed = np.zeros((n, n), np.int32)
for i in range(1, len(beds)): bed += y >= lines[i][None]
low, high = np.take_along_axis(lines, bed.astype(np.int64), 0), np.take_along_axis(lines, bed.astype(np.int64) + 1, 0); inside = np.minimum(y - low, high - y)
def broken(id, dx, dy, seed, out, slope, planes=3):
    """The front of a piece of rock: as deep as the lowest of the planes along which it split, so it bulges and has edges."""
    q = np.random.default_rng(seed); k = int(id.max()) + 1; h = None
    for i in range(planes):
        a, b, c = q.normal(0, slope, k).astype(F)[id], q.normal(0, slope, k).astype(F)[id], q.uniform(0, slope * .22, k).astype(F)[id]; p = c * out * 4 + a * dx + b * dy; h = p if h is None else np.minimum(h, p)
    return h + q.normal(0, out, k).astype(F)[id]
wx, wy = .020 * t.noise(.5, 4, .6, seed=3) / S, .020 * t.noise(.5, 4, .6, seed=4) / S
for i, (tall, out, wide, rows) in enumerate(beds):
    m = bed == i; a, b = edges[i], edges[i + 1]; k = max(3, int(round(S / wide * 1.35))); rr = max(3, rows + 1); cw, ch = S / k, (b - a) / rows
    # Joints cross a flow nearly upright: the lava shrank into columns. Each column shows two or three upright faces, and
    # here and there it has snapped across and the piece above or below has fallen out.
    solid = tall > 1; where = (u + wx * .7 + .10 * t.noise((1.6, 5), 3, seed=50 + i) / S + .16 * t.noise((2.4, 8), 2, seed=55 + i) / S, np.clip((y - a) / (b - a), 0, 1) * rows / rr * .999 + (0 if solid else wy)); f1, edge, id, dx, dy = t.cells((cw, S / rr), .95, 60 + i, *where)
    if solid:       # stretches where the lava cooled slowly have columns twice as wide
        _, e2, i2, x2, y2 = t.cells((cw * 2.1, S / rr), .95, 160 + i, *where); slow = (np.random.default_rng(900 + i).random(int(i2.max()) + 1) < .42)[i2]; edge, dx, dy = (np.where(slow, p, o).astype(F) for p, o in ((e2 * 1.6, np.minimum(edge, e2 * 1.6)), (x2 * 1.7, dx), (y2, dy))); id = np.where(slow, i2 + int(id.max()) + 1, id)
        q = np.random.default_rng(700 + i); K = int(id.max()) + 1; face = None
        for s in (-1, 0, 1): p = (q.uniform(.02, .10, K) if s else q.uniform(.03, .07, K)).astype(F)[id] + (s * q.uniform(.10, .55, K) if s else q.normal(0, .08, K)).astype(F)[id] * dx * cw + q.normal(0, .02, K).astype(F)[id] * dy * ch; face = p if face is None else np.minimum(face, p)
        cut = (y - a) / q.uniform(.55, 1.5, K).astype(F)[id] + q.random(K).astype(F)[id] + .10 * dx + .06 * t.noise(.4, 3, seed=40 + i); piece = np.floor(cut).astype(np.int64); fall = np.random.default_rng(800 + i).random(4096)[(id * 31 + piece * 97) % 4096].astype(F)
        f = cut - piece; H0 = out + face - .15 * (fall > .70) - .10 * (fall > .88) - .035 * fall; snap = step(.035, .008, np.minimum(f, 1 - f) * .9) * step(.25, .6, fall); face = H0 - .035 * snap
    else: face = out + broken(id, dx * cw, dy * ch, 700 + i, .085 if out > 0 else .05, .085, 2)
    H = np.where(m, face, H); gap = np.where(m, edge * min(cw, ch), gap); block = np.where(m, id + i * 4096, block)
t.say('flows')
for cell, deep, slope, seed, tall in ((.50, .012, .07, 5, 1.7), (.21, .0070, .12, 6, 1.3), (.085, .0040, .20, 7, 1.), (.035, .0014, .22, 8, 1.)):
    f1, edge, id, dx, dy = t.cells((cell, cell * tall), 1, seed, u + wx * cell * 2, v + wy * cell * 2); some = step(-.05, .40, t.noise(cell * 5, 4, .6, seed=seed + 70))
    H += (.06 + .94 * some) * broken(id, dx * cell, dy * cell * tall, seed, deep, slope, 2)
H += .20 * t.noise((2.2, 2.6), 4, .55, seed=43) + .016 * t.noise((.35, .7), 5, .55, seed=41) - .030 * step(.12, 0, gap + .05 * t.noise(.14, 4, .65, seed=42)) + .006 * t.noise(.09, 6, .6, seed=9) + .0022 * t.noise(.018, 3, .7, seed=10)
crack = step(.012, .002, gap + .006 * t.noise(.12, 3, seed=11)) * step(.0, .4, t.noise(.9, 3, seed=12))
H -= .07 * crack + .08 * step(.05, 0, inside) * step(-.1, .5, t.noise(.5, 3, seed=13)); H -= .012 * step(.03, 0, gap)       # split joints, worn edges
red = (bed == soil).astype(F); H = np.where(bed == soil, -.30 + .10 * t.noise((.5, .16), 5, .6, seed=14) + .03 * t.noise(.06, 4, .6, seed=15), H)
t.H = t.blur(H.astype(F), .0035); base = t.H.copy()
# What the frost has broken off lies on the ledges: anywhere the wall steps back.
back = t.blur(np.roll(base, -int(.05 / t.px), 0), .03) - t.blur(np.roll(base, int(.05 / t.px), 0), .03)   # above minus below: < 0 is a ledge
where = r.uniform(0, S, (60000, 2)); where = where[t.at(back, where) < -.085][:9000]
grade = lambda lo, hi, p=2.: lo * (1 + r.random(len(where)) * ((lo / hi) ** p - 1)) ** (-1 / p)
t.stones(grade(.008, .045), grade(.008, .045), at=where, tries=3, sink=.5, spread=.02, worn=(4, 5), planes=(9, 14), cut=.6); t.say('rubble')
ledge = step(-.05, -.16, back + .05 * t.noise(.25, 4, seed=16)); moss = ledge * step(.0, .4, t.noise(.8, 4, seed=17))
wool = np.abs(t.noise(.02, 4, .7, seed=18)); t.H = (t.H + moss * (.018 + .022 * wool)).astype(F)
nx, ny = t.normal(); ao = t.sky(.35, 20); up = np.clip(ny, 0, 1)
q = np.random.default_rng(9); tone = q.normal(0, 1, 65536).astype(F)[(block * 7919) & 65535]; bt = np.array([.0, .16, 0, -.07, .12], F)[bed]
stone = mix(lin('#57544f'), lin('#726d67'), np.clip(.45 + .16 * tone + bt * 2 + .28 * t.noise(.5, 5, .6, seed=20), 0, 1)); stone = stone * (1 + .16 * t.noise(.03, 5, .65, seed=21) + .10 * t.noise(.008, 2, seed=22))[..., None]
rusty = step(.12, .5, t.noise((.8, .35), 5, .6, seed=23)); stone = mix(stone, lin('#7a5f48'), .40 * rusty); clay = mix(lin('#6b473a'), lin('#80604f'), step(-.4, .4, t.noise((.6, .08), 4, seed=24)))
stone = mix(stone, clay, red * .75);
wash = t.noise((.16, 5), 4, .6, seed=25) + .5 * t.noise((.05, 3), 3, seed=26); stain = step(.12, .5, wash) * step(.3, .8, ao); stone = mix(stone, lin('#2f2d2b'), .55 * stain); lime = step(.32, .6, -wash) * step(.0, .4, t.noise(2, 2, seed=27)); stone = mix(stone, lin('#a19c90'), .30 * lime)
lichen = step(.16, .30, t.noise(.09, 5, .62, seed=28)) * step(.45, .8, ao) * step(-.2, .3, t.noise(1.4, 3, seed=29)); stone = mix(stone, lin('#a4a596'), .55 * lichen); gold = step(.36, .44, t.noise(.07, 5, .6, seed=30)) * step(.5, .8, ao); stone = mix(stone, lin('#9a7c3a'), .45 * gold)
d = np.clip((t.H - t.blur(t.H, .012)) / .006, -1, 1); stone = stone * (1 + .24 * np.clip(d, 0, 1) - .2 * np.clip(-d, 0, 1))[..., None]
green = mix(lin('#434b2a'), lin('#6c7046'), np.clip(.5 + .9 * t.noise(.05, 4, .6, seed=31), 0, 1)) * (.7 + .7 * wool)[..., None]
colour = mix(stone, green, np.clip(moss * 1.2, 0, 1)) * (.9 + .1 * step(.05, .75, ao))[..., None]
rough = np.clip(.82 - .22 * stain + .14 * moss + .06 * t.noise(.05, 4, seed=32), .4, 1)
t.save(colour, rough, ao=ao, quality=(84, 68), swatch='#605851', note='basalt flows with joints, a red bed, ledges with moss; v is up')
