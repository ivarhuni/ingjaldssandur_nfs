"""Moss heath: cushions of woolly fringe-moss, grey-green with silver hair tips, crowberry creeping over them, lichened stones."""
import numpy as np
from tray import Tray, F, grid, lin, mix, step
from stone_colours import basalt, pick, paint

t = Tray('moss', 2.4, 1024, 4, seed=53); r = t.r; S = t.size; q = many = 1 if t.n == 4096 else .4
t.H = (.035 * t.noise(1.2, 3, seed=1)).astype(F); bare = t.H.copy()
rock = t.stones(17, lambda r, n: r.uniform(.03, .10, n), tries=3, sink=.75, flat=(.4, .7), worn=(3, 4), rough=.02, tilt=.2); stones = t.count
stone, sid = t.H.copy(), t.id.copy()
# Cushions: a thick carpet of round hummocks that have grown into each other, soft dips between them.
u, v = grid(t.n); w = lambda s, m, o=3: t.noise(m, o, seed=s); H = bare + .020 * w(5, .45, 3)
for cell, tall, seed in ((.26, .040, 2), (.13, .021, 3), (.06, .008, 4)):
    f1, edge, id, dx, dy = t.cells(cell, 1, seed, u + .10 * cell * w(seed + 20, cell * .8), v + .10 * cell * w(seed + 30, cell * .8))
    q0 = np.random.default_rng(seed); k = id.max() + 1; high = q0.uniform(.1, 1, k).astype(F)[id]; dome = np.clip(1 - (f1 * 1.25) ** 2, 0, 1)
    H = H + tall * high * t.blur(dome.astype(F), cell * .05)
H = (H + .007 * w(9, .035, 4)).astype(F); cushion = H.copy(); smooth = t.blur(H, .010); gx, gy = t.normal(smooth)
t.H = np.maximum(H, stone).astype(F); t.id = np.where(stone > H, sid, -1).astype(np.int32); free = stone <= H + .002
# The wool: shoots with a star of hair points, standing square to the cushion.
kinds = []
def wool(count, length, width, open, palette, spread, z=0., rays=5):
    root = r.uniform(0, S, (int(count * q), 2)); root = root[t.at(free, root)]; m = len(root); k = np.repeat(np.arange(m), rays); n = len(k); c = pick(r, m, palette, spread)
    bx, by = t.at(gx, root)[k], t.at(gy, root)[k]; a = r.uniform(0, 6.283, n); o = np.abs(r.normal(*open, n)); dx, dy = np.sin(o) * np.cos(a) + 1.1 * bx, np.sin(o) * np.sin(a) + 1.1 * by
    lean = np.arctan2(np.hypot(dx, dy), np.cos(o)); t.blades(root[k] + r.normal(0, .0007, (n, 2)), t.at(cushion, root)[k] + z, np.arctan2(dy, dx), r.uniform(*length, n), lean, r.uniform(0, .25, n), r.uniform(*width, n), fold=.2, tip=1.6, segments=3, curl=r.normal(0, .4, n))
    kinds.append(c[k] * np.exp(r.normal(0, .1, (n, 1))))
heath = [('#8c8f78', 5), ('#7f846a', 4), ('#9a9b88', 3), ('#73795c', 3)]
wool(120000, (.006, .011), (.0009, .0016), (.75, .35), [('#72755f', 4), ('#626651', 3), ('#7f8068', 2)], .14, -.003); t.say('under wool')
wool(170000, (.006, .012), (.0008, .0014), (.85, .35), heath, .12); t.say('wool'); hair = t.count
wool(60000, (.005, .010), (.0006, .0010), (.8, .3), [('#aeaf9f', 3), ('#a1a390', 3)], .10, .002, 4); heather = t.count; t.say('hair points')
# Crowberry: brown stems that creep over the cushions, set with short needles like a bottle brush.
patches = r.uniform(0, S, (400, 2)); patches = patches[t.at(t.blur(free.astype(F), .05), patches) > .985][:34]; kk = np.repeat(np.arange(34), 52); at = patches[kk] + r.normal(0, .055, (len(kk), 2)); turn = r.uniform(0, 6.283, len(kk)); L = r.uniform(.025, .065, len(kk)); bend = r.normal(0, .8, len(kk))
top = t.blur(t.H, .008); steps = 26; tt = np.linspace(0, 1, steps); a = turn[:, None] + bend[:, None] * tt; px = at[:, :1] + np.cumsum(np.cos(a), 1) * L[:, None] / steps; py = at[:, 1:] + np.cumsum(np.sin(a), 1) * L[:, None] / steps
P = np.stack([px, py], -1); hz = t.at(top, P.reshape(-1, 2)).reshape(px.shape) + .006 + .012 * np.sin(tt * 2.4)[None]
stem = t.blades(P[:, :-1].reshape(-1, 2), hz[:, :-1].reshape(-1), a[:, :-1].reshape(-1), np.repeat(L / steps * 1.3, steps - 1), 1.5, 0, .0013, fold=.4, tip=0, segments=1); kinds.append(np.tile(lin('#5a3c28'), (t.count - stem, 1)))
root = np.repeat(P.reshape(-1, 2), 7, 0); n = len(root); side = np.tile(np.arange(7) * .9, len(root) // 7); ahead = np.repeat(a.reshape(-1), 7)
t.blades(root, np.repeat(hz.reshape(-1), 7) + .0008 * np.sin(side * 3), ahead + side * 2.3 + r.normal(0, .3, n), r.uniform(.0026, .0042, n), r.uniform(.6, 1.4, n), .1, r.uniform(.0008, .0012, n), fold=-.3, tip=4, segments=2)
kinds.append(np.repeat(pick(r, len(kk), [('#454f2d', 5), ('#525a34', 3), ('#5f4730', 1), ('#3a4429', 3)], .14), 7 * steps, 0) * np.exp(r.normal(0, .14, (n, 1)))); t.say('crowberry')
berry = t.stones(np.full(90, .0036), None and 0 or np.full(90, .0036), flat=.95, long=.97, planes=(30, 40), worn=2, cut=.95, rough=0, at=patches[r.integers(0, 34, 90)] + r.normal(0, .06, (90, 2)), tries=1)
allc = np.concatenate([pick(r, stones, basalt, .12)] + kinds + [np.tile(lin('#1c1a22'), (90, 1))]); isrock = (t.id >= 0) & (t.id < stones); isberry = t.id >= berry; k = np.maximum(t.id, 0)
along, across, bx, by = (t.A[..., i] for i in range(4)); blade = ~isrock & ~isberry & (t.id >= 0)
c = allc[k] * np.where(blade, .72 + .42 * along, 1)[..., None]; rocks, _ = paint(t, 0, allc[:stones], .14)
nx, ny = t.normal(); nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, 0, 1)); spots = step(.02, .4, t.noise(.03, 5, .7, seed=11)); rocks = mix(rocks, lin('#a8aa98'), .45 * spots); rocks = mix(rocks, lin('#8a7f45'), .4 * step(.3, .38, t.noise(.04, 4, .6, seed=12)))
colour = np.where(isrock[..., None], rocks, np.where((t.id >= 0)[..., None], c, lin('#5a5e3a')))
tone = t.noise(.55, 4, seed=13); green = step(-.1, .5, tone)[..., None] * blade[..., None] * (t.id < heather)[..., None]; colour = colour * (1 + green * np.array([-.10, -.02, -.14], F)); colour = colour * (1 + .10 * t.noise(.2, 3, seed=14))[..., None]
ao = t.sky(.07, 16); hx, hy = t.normal(t.blur(t.H, .004)); mixn = blade * .5; nx = np.where(blade, .5 * bx + .7 * hx, nx); ny = np.where(blade, .5 * by + .7 * hy, ny); l = np.maximum(1, np.sqrt(nx * nx + ny * ny) / .95); nx /= l; ny /= l
colour = colour * (.86 + .14 * step(.05, .8, ao))[..., None]
rough = np.where(isberry, .25, np.where(isrock, .85, .93)).astype(F)
t.save(colour, rough, ao=.1 + .9 * ao, normal=(nx, ny), swatch='#8b9361', quality=(84, 68), note='woolly fringe-moss with crowberry and stones')
