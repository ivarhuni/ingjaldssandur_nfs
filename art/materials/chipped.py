"""Marine enamel on steel plate: thick, a little orange peel, knocked off in chips through red primer to the steel, the
steel gone brown, scratches from chains. The colour of the paint is the user's (paint)."""
import sys
import numpy as np
from tray import Tray, F, coat, grid, lin, mix, step

t = Tray('chipped', 1.5, 1024, 4 if '--quick' not in sys.argv else 2, seed=201); r = t.r; u, v = grid(t.n); S = t.size
hurt = step(-.05, .55, t.noise(.55, 4, .6, seed=1)); edge = np.zeros_like(u); wu, wv = u + .010 * t.noise(.05, 4, .65, seed=2) / S, v + .010 * t.noise(.05, 4, .65, seed=3) / S
away = np.full_like(u, -9.)                                    # how far inside a chip, in metres
for cell, big, seed in ((.16, .036, 4), (.065, .017, 5), (.024, .0055, 6)):
    f1, e, id, dx, dy = t.cells(cell, 1, seed, wu, wv); k = id.max() + 1; q = np.random.default_rng(seed); size = (big * q.random(k) ** 2).astype(F)[id]; a = q.uniform(0, 6.28, k).astype(F)[id]; p, w = dx * np.cos(a) + dy * np.sin(a), -dx * np.sin(a) + dy * np.cos(a)
    d = np.maximum(np.abs(p) * .72 + .30 * np.abs(w), np.abs(w)) * cell; away = np.maximum(away, size * (.15 + 1.25 * hurt) - d - .002)
flake = t.noise(.24, 7, .60, seed=22) + .35 * t.noise(.9, 2, seed=23); away = np.maximum(away, (flake - .50) * .07)                                    # where water got under it, it lifts in sheets
score, scuffs = np.zeros_like(u), np.zeros_like(u); lines = []
for i in range(13):
    x, y, a = r.random(), r.random(), r.uniform(0, 3.14)
    for j in range(r.integers(3, 12)): lines.append((x + r.normal(0, .016), y + r.normal(0, .016), a + r.normal(0, .06), r.uniform(.008, .055) * (1 + 2 * (j == 0)), r.uniform(.0003, .0009), r.normal(0, .15), j > 1))
for x, y, a, L, w, b, light in lines:
    X, Y = ((u - x + .5) % 1 - .5) * S, ((v - y + .5) % 1 - .5) * S; p, q = X * np.cos(a) + Y * np.sin(a), -X * np.sin(a) + Y * np.cos(a); q = q + b * p * p; mark = step(w * 1.6, w * .5, np.abs(q)) * step(L, L * .3, np.abs(p)); score, scuffs = (score, np.maximum(scuffs, mark)) if light else (np.maximum(score, mark), scuffs)
away = np.maximum(away, score * .0022 - .001 + .0006 * t.noise(.01, 2, seed=8)); primer = step(-.0005, .0006, away); steel = step(.0016, .0032, away + .0012 * t.noise(.012, 3, seed=9)); rim = step(-.0030, -.0002, away) * (1 - primer)
rust = steel * step(-.45, .25, t.noise(.03, 4, .65, seed=10)); bleed = t.runs((rust * (away > .005) * step(-.2, .3, t.noise(.05, 3, seed=24))).astype(F), .07, seed=11) * (1 - primer)
peel = t.noise(.0085, 2, .5, seed=12); t.H = (.0007 * t.noise(.5, 3, seed=13) + (.00055 + .00005 * peel + .00030 * rim) * (1 - primer) + .00020 * (primer - steel) + rust * (.0003 + .0002 * t.noise(.005, 3, .7, seed=14))).astype(F)
white = lin('#efece6') * (1 - .06 * step(-.2, .7, t.noise(.6, 4, seed=15)))[..., None]; white = white * (1 + .10 * scuffs)[..., None]; c = mix(white, lin('#9c3a2a') * (1 + .2 * t.noise(.01, 3, seed=16))[..., None], primer); c = mix(c, lin('#8f9496'), steel); brown = mix(lin('#5a3322'), lin('#96552f'), np.clip(.5 + .8 * t.noise(.012, 4, .65, seed=17), 0, 1)); c = mix(c, brown, rust); c = mix(c, lin('#9a5a34'), .40 * bleed)
scuff = step(.72, .9, t.noise((.3, .004), 3, seed=18, kind=1)) * step(.05, .4, t.noise(.3, 3, seed=19)); dust = step(.1, .7, t.noise(.4, 5, .6, seed=20)); c = mix(c, lin('#8b8474'), .14 * dust * (1 - primer))
paint = coat(white * ((1 - primer) * (1 - .40 * bleed) * (1 - .14 * dust * (1 - primer)))[..., None], c); rough = np.clip(.24 + .22 * scuffs + .10 * scuff + .22 * dust + .42 * primer + .10 * rust - .22 * steel * (1 - rust) + .3 * bleed, .12, .96)
t.save(c, rough, ao=t.sky(.006, 16), metal=steel * (1 - rust), paint=paint, quality=(82, 64), note='enamel on steel (paint = its colour), chips through red primer, scratches')
