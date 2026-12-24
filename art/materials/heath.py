"""Dwarf shrub heath: crowberry mats, creeping dwarf birch with small round leaves, tufts of dry grass, moss and lichen in between."""
import numpy as np
from tray import Tray, F, grid, lin, mix, step
from stone_colours import basalt, pick, paint

t = Tray('heath', 2.4, 1024, 4, seed=231); r = t.r; S = t.size; q = 1 if t.n == 4096 else .4; w = lambda s, m, o=3: t.noise(m, o, seed=s)
soil = (.050 * w(1, .8, 3) + .016 * w(2, .22, 3)).astype(F); t.H = (soil + .003 * w(3, .02, 4)).astype(F); shrub = w(4, .62, 4); wet = w(5, .75, 3); colours = []; kinds = []
stones = t.stones(26, lambda r, n: r.uniform(.012, .055, n), tries=3, sink=.8, flat=(.4, .7), worn=(3, 4), rough=.02); rocks = t.count
def add(c, kind): colours.append(c.astype(F)); kinds.append(np.full(len(c), kind, np.int8))
add(pick(r, rocks, basalt, .12), 0)
# Moss and lichen cover the ground.
def wool(count, length, width, lean, palette, where, z=0.):
    p = r.uniform(0, S, (int(count * q), 2)); p = p[where(p)]; k = np.repeat(np.arange(len(p)), 4); n = len(k); c = pick(r, len(p), palette, .14)
    t.blades(p[k], t.at(soil, p)[k] + z, r.uniform(0, 6.283, n), r.uniform(*length, n), np.abs(r.normal(*lean, n)), r.uniform(0, .25, n), r.uniform(*width, n), fold=.2, tip=1.6, segments=3); add(c[k] * np.exp(r.normal(0, .1, (n, 1))), 1)
wool(150000, (.006, .013), (.0010, .0018), (.8, .35), [('#6f7043', 4), ('#7f7f4e', 3), ('#5f6239', 3), ('#8d8a5c', 2)], lambda p: np.ones(len(p), bool))
wool(26000, (.004, .011), (.0012, .0022), (.9, .4), [('#a9aa92', 3), ('#b7b6a0', 2)], lambda p: t.at(w(6, .28, 4), p) > .22, .002); t.say('moss and lichen')
# Crowberry: long stems that lie on each other, needles all round.
def twigs(count, where, length, height, bend, steps):
    p = r.uniform(0, S, (int(count * 6 * q), 2)); p = p[where(p)][:int(count * q)]; m = len(p); a = (6.3 * t.at(w(7, .5, 2), p) + r.normal(0, .8, m))[:, None] + r.normal(0, bend, m)[:, None] * np.linspace(0, 1, steps)[None]; L = r.uniform(*length, m)[:, None] / steps
    x, y = p[:, :1] + np.cumsum(np.cos(a), 1) * L, p[:, 1:] + np.cumsum(np.sin(a), 1) * L; z = t.at(soil, np.stack([x, y], -1).reshape(-1, 2)).reshape(x.shape) + r.uniform(*height, m)[:, None] * np.sin(np.linspace(.12, 2.6, steps))[None]
    return np.stack([x, y], -1), z, a, L
P, Z, A, L = twigs(4600, lambda p: t.at(shrub, p) > -.06 + .16 * r.random(len(p)), (.05, .13), (.010, .036), .9, 26); m, s = Z.shape
t.blades(P[:, :-1].reshape(-1, 2), Z[:, :-1].reshape(-1), A[:, :-1].reshape(-1), np.repeat(L[:, 0] * 1.3, s - 1), 1.5, 0, .0016, fold=.4, tip=0, segments=1); add(np.tile(lin('#5c4030'), (m * (s - 1), 1)), 2)
n = m * s * 8; side = np.tile(np.arange(8) * .8, m * s); t.blades(np.repeat(P.reshape(-1, 2), 8, 0), np.repeat(Z.reshape(-1), 8) + .001 * np.sin(side * 3), np.repeat(A.reshape(-1), 8) + side * 2.4 + r.normal(0, .3, n), r.uniform(.0032, .0052, n), r.uniform(.5, 1.4, n), .1, r.uniform(.0010, .0015, n), fold=-.3, tip=4, segments=2)
base = pick(r, m, [('#4b5230', 5), ('#5a5f38', 3), ('#6a5a38', 2), ('#3f4a2c', 3)], .16); add(np.repeat(base, s * 8, 0) * np.exp(r.normal(0, .15, (n, 1))), 3); t.say('crowberry')
# Dwarf birch: brown twigs that creep, toothed round leaves the size of a fingernail, some already red.
P, Z, A, L = twigs(1500, lambda p: (t.at(shrub, p) < .16) & (t.at(wet, p) > -.04), (.06, .20), (.010, .038), 1.6, 22); m, s = Z.shape
t.blades(P[:, :-1].reshape(-1, 2), Z[:, :-1].reshape(-1), A[:, :-1].reshape(-1), np.repeat(L[:, 0] * 1.3, s - 1), 1.5, 0, .0024, fold=.5, tip=0, segments=1); add(np.tile(lin('#5b4032'), (m * (s - 1), 1)), 2)
leaf = np.flatnonzero(r.random(m * s * 3) < .40); n = len(leaf); side = np.tile([-1.25, 1.25, .2], m * s)[leaf]; size = r.uniform(.006, .014, n); t.blades(np.repeat(P.reshape(-1, 2), 3, 0)[leaf] + r.normal(0, .0065, (n, 2)), np.repeat(Z.reshape(-1), 3)[leaf] + r.uniform(-.006, .008, n), np.repeat(A.reshape(-1), 3)[leaf] + side + r.normal(0, .6, n), size, r.normal(1.2, .22, n), .15, size * .98, fold=.10, tip=3.4, base=.30, segments=6, roll=r.normal(0, .3, n))
base = pick(r, m, [('#66763a', 5), ('#768240', 4), ('#8f8a3f', 2), ('#a3683a', .4), ('#8f4a33', .3)], .10); add(np.repeat(base, s * 3, 0)[leaf] * np.exp(r.normal(0, .14, (n, 1))), 4); t.say('dwarf birch')
# Tufts of last year's grass with some green in them.
p = r.uniform(0, S, (int(2400 * q ** .5), 2)); p = p[(t.at(wet, p) < .02 + .2 * r.random(len(p))) & (t.at(shrub, p) < .10 + .15 * r.random(len(p)))]; k = np.repeat(np.arange(len(p)), 26); n = len(k); way = r.uniform(0, 6.283, len(p))[k]; tall = r.uniform(.5, 1, len(p))[k]
at = p[k] + r.normal(0, .008, (n, 2)); t.blades(at, t.at(soil, at), np.where(r.random(n) < .5, way + r.normal(0, .6, n), r.uniform(0, 6.283, n)), r.uniform(.05, .15, n) * tall, np.abs(r.normal(.55, .35, n)), np.abs(r.normal(.65, .25, n)), r.uniform(.0011, .0024, n), fold=.3, tip=2.4, segments=7, curl=r.normal(0, .5, n), roll=r.normal(0, .5, n))
base = pick(r, n, [('#b0a068', 5), ('#9b8a58', 4), ('#c2b482', 2), ('#7f8a48', 3)], .14); add(base, 5); t.say('dry grass')
colours, kinds = np.concatenate(colours), np.concatenate(kinds); on = t.id >= 0; k = np.maximum(t.id, 0); kind = np.where(on, kinds[k], -1); along, across, bx, by = (t.A[..., i] for i in range(4)); rock = kind == 0
c = colours[k] * np.where(kind == 1, .72 + .42 * along, np.where(kind == 4, .92 + .14 * np.abs(across), 1 + .10 * np.cos(across * 8)))[..., None]; stone, _ = paint(t, 0, colours[:rocks], .14); stone = mix(stone, lin('#a8aa98'), .5 * step(.0, .4, w(11, .03, 5))); c = np.where(rock[..., None], stone, c)
c = np.where(on[..., None], c, lin('#57482f')) * (1 + .16 * w(12, .35, 4))[..., None]; ao = t.sky(.06, 16); hx, hy = t.normal(t.blur(t.H, .005), .9); gx, gy = t.normal(); blade = on & ~rock
nx = np.where(blade, .6 * bx + .55 * hx, gx); ny = np.where(blade, .6 * by + .55 * hy, gy); l = np.maximum(1, np.hypot(nx, ny) / .94); c = c * (.86 + .14 * step(.05, .8, ao))[..., None]
rough = np.choose(np.clip(kind + 1, 0, 6), [.95, .85, .93, .8, .72, .56, .74]).astype(F)
t.save(c, rough, ao=.12 + .88 * ao, normal=(nx / l, ny / l), swatch='#86804a', quality=(84, 68), note='dwarf shrub heath: crowberry, dwarf birch, dry grass, moss and lichen')
