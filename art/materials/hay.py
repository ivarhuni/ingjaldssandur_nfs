"""The face of a bale: thousands of stalks and blades pressed flat over each other, some seed heads, a little green left."""
import sys
import numpy as np
from tray import Tray, F, grid, lin, mix, step
from stone_colours import pick

t = Tray('hay', 1.4, 1024, 4 if '--quick' not in sys.argv else 2, seed=171); r = t.r; S = t.size
lump = t.cells(.17, 1, 9, *(a + .03 * t.noise(.12, 3, seed=s) for a, s in zip(grid(t.n), (7, 8)))); t.H = (.022 * t.noise(.5, 3, seed=1) + .010 * t.noise((.30, .10), 3, seed=2) + .007 * step(.0, .5, lump[1])).astype(F); bed = t.H.copy(); sway = t.noise(.6, 2, seed=3); colours = []
def straw(count, length, width, z, palette, fold, spread=.16):
    q = r.uniform(0, S, (count, 2)); a = 3.0 * t.at(sway, q) + r.normal(0, .95, count) + np.where(r.random(count) < .5, np.pi, 0); L = r.uniform(*length, count)
    h = t.at(bed, q) + z * r.random(count); t.blades(q - .5 * L[:, None] * np.stack([np.cos(a), np.sin(a)], 1), h, a, L, 1.571 + r.normal(0, .06, count), r.normal(0, .02, count), r.uniform(*width, count), fold=fold, tip=9, segments=8, curl=r.normal(0, .35, count) , roll=r.normal(0, .5, count)); colours.append(pick(r, count, palette, spread))
gold = [('#c0ac74', 5), ('#ad975e', 4), ('#d0bf8c', 3), ('#94804d', 2)]; green = [('#a09c62', 3), ('#8a8b52', 2), ('#b3a76c', 3)]
straw(26000, (.05, .16), (.0012, .0032), .010, [('#8a774a', 4), ('#75643d', 3), ('#9b8755', 2)], -.2); t.say('under'); straw(26000, (.05, .20), (.0012, .0036), .020, gold, -.28); straw(9000, (.05, .16), (.0022, .0055), .022, green, .12); straw(5200, (.08, .24), (.0022, .0040), .028, gold, -.45, .12); t.say('stalks')
q = r.uniform(0, S, (340, 2)); k = np.repeat(np.arange(340), 34); a = r.uniform(0, 6.283, 340)[k]; along = np.tile(np.linspace(0, 1, 34), 340); at = q[k] + (along * .05)[:, None] * np.stack([np.cos(a), np.sin(a)], 1)        # seed heads
t.blades(at, t.at(bed, at) + .022, a + np.where(np.arange(len(k)) % 2, .5, -.5) + r.normal(0, .15, len(k)), r.uniform(.006, .011, len(k)), 1.4, .05, .0018, fold=-.3, tip=2, segments=2); colours.append(pick(r, len(k), [('#a88f58', 3), ('#8c7a50', 2), ('#b9a56e', 2)], .1))
colours = np.concatenate(colours); on = t.id >= 0; i = np.maximum(t.id, 0); along, across, bx, by = (t.A[..., j] for j in range(4)); node = step(.985, .995, np.cos(along * 19 + i * 1.7))
c = colours[i] * (1 + .10 * np.cos(across * 8) + .10 * np.sin(along * 7 + i))[..., None]; c = mix(c, lin('#6b5a38'), .5 * node); c = np.where(on[..., None], c, lin('#5b4c30')); c = c * (1 + .24 * t.noise(.20, 4, seed=5))[..., None] * (.55 + .45 * step(-.022, .004, t.H - t.blur(t.H, .05)))[..., None]
ao = t.sky(.03, 16); hx, hy = t.normal(t.blur(t.H, .0012)); nx, ny = .6 * bx * on + .55 * hx, .6 * by * on + .55 * hy; l = np.maximum(1, np.hypot(nx, ny) / .92)
t.save(c * (.86 + .14 * ao)[..., None], np.clip(.70 + .12 * (1 - ao), .4, .95), ao=ao, normal=(nx / l, ny / l), swatch='#b5a468', quality=(78, 56), note='hay pressed into a bale')
