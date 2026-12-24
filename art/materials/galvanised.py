"""Hot-dip galvanised sheet: flowers of zinc, each crystal with its own shine, white bloom, scratches and dull runs."""
import numpy as np
from tray import Tray, F, grid, lin, mix, step

t = Tray('galvanised', 1.2, 1024, 2, seed=141); r = t.r; u, v = grid(t.n)
wu, wv = u + .006 * t.noise(.03, 4, .6, seed=1), v + .006 * t.noise(.03, 4, .6, seed=2); q = np.random.default_rng(4)
def flowers(metres, seed):
    f1, edge, id, dx, dy = t.cells(metres, 1, seed, wu, wv); k = id.max() + 1; tone, a = q.normal(0, 1, k).astype(F)[id], q.uniform(0, 6.283, k).astype(F)[id]; soft = step(.0, .16, edge)
    rays = np.cos(np.arctan2(dy, dx) * q.integers(3, 7, k)[id] + a); fern = np.cos((dx * np.cos(a) + dy * np.sin(a)) * 40 + 2 * rays); tilt = (q.normal(0, 1, k).astype(F)[id] * dx + q.normal(0, 1, k).astype(F)[id] * dy); return tone * (.35 + .65 * soft), fern * soft, rays * soft, tilt * soft
big, small = flowers(.040, 3), flowers(.018, 5); which = step(-.12, .12, t.noise(.10, 4, .6, seed=6)); tone, fern, rays, tilt = (mix(a, b, which) for a, b in zip(small, big))     # large flowers grow among small ones
t.H = (.0012 * t.noise(.35, 3, seed=7) + .00005 * tilt + .000016 * fern + .00002 * t.noise(.002, 2, seed=8)).astype(F)
bloom = step(.10, .60, t.noise(.22, 6, .62, seed=9)); drip = step(.0, .6, t.noise((.04, .8), 5, .6, seed=10)); score = step(.965, .99, t.noise((.7, .012), 2, seed=11, kind=1)) * step(.0, .4, t.noise(.3, 3, seed=12))
c = lin('#a3abb0') * np.exp(.050 * tone + .022 * fern + .03 * rays)[..., None]; c = mix(c, lin('#b6bcbe'), .16 * bloom); c = mix(c, lin('#79807f'), .34 * drip); c = mix(c, lin('#c9cfd2'), .5 * score)
rough = np.clip(.42 + .030 * tone + .02 * fern + .12 * bloom + .12 * drip - .10 * score, .18, .85); metal = np.clip(1 - .22 * bloom, 0, 1)
t.save(c, rough, ao=np.ones_like(t.H), metal=metal, depth=.004, swatch='#9aa3a8', quality=(80, 64), note='galvanised sheet with zinc flowers and white bloom')
