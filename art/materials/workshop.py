"""The floor of a workshop: concrete ground smooth and sealed, sand showing through, sawn joints, old oil, rubber where cars
have turned, a drip here and there. What makes it is the shine: read the roughness."""
import sys
import numpy as np
from tray import Tray, F, grid, lin, mix, step

t = Tray('workshop', 4.0, 1024, 4 if '--quick' not in sys.argv else 2, seed=221, spin=0); r = t.r; u, v = grid(t.n); S = t.size
cloud = t.noise(1.3, 5, .6, seed=1); swirl = t.noise(.5, 4, .55, seed=2, u=u + .05 * t.noise(.9, 3, seed=3), v=v + .05 * t.noise(.9, 3, seed=4))
f1, e, id, *_ = t.cells(.013, 1, 5); k = id.max() + 1; q = np.random.default_rng(6); grit = step(.46, .30, f1) * (q.random(k) < .5)[id]; gt = q.normal(0, 1, k).astype(F)[id]; ground = step(-.1, .5, t.noise(.9, 4, seed=7))         # sand and small stones where it was ground deeper
joint = np.minimum(np.abs(((u * 2 + .5) % 1) - .5), np.abs(((v * 2 + .5) % 1) - .5)) * S / 2; saw = step(.0028, .0016, joint); chip = step(.0070, .003, joint + .010 * t.noise(.03, 4, .65, seed=8)) * (1 - saw) * step(.1, .5, t.noise(.3, 3, seed=9))
wu, wv = u + .05 * t.noise(.5, 5, .6, seed=10), v + .05 * t.noise(.5, 5, .6, seed=11); _, w, *_ = t.cells(1.9, 1, 12, wu, wv); hair = step(.0030, .0008, w * 1.9) * step(-.2, .2, t.noise(1.2, 3, seed=13))
t.H = (.0010 * t.noise(1.5, 2, seed=14) + .00008 * swirl - .006 * saw - .0016 * chip - .0007 * hair + .00004 * t.noise(.008, 3, .7, seed=15)).astype(F)
oil, ring = np.zeros_like(u), np.zeros_like(u); fray = t.noise(.16, 5, .6, seed=16) + .8 * t.noise(.5, 3, seed=25)
for x, y, R, a in [(r.random(), r.random(), R, r.uniform(.45, 1)) for R in (.30, .22, .17, .13, .10, .08, .06, .05, .05, .04, .035, .03, .03, .025, .02, .02, .018, .015, .015, .012)]:
    d = np.hypot(((u - x + .5) % 1 - .5), ((v - y + .5) % 1 - .5)) * S / R + .42 * fray; oil = np.maximum(oil, a * step(1.05, .70, d)); ring = np.maximum(ring, a * np.exp(-((d - 1.0) / .07) ** 2))
rubber = np.zeros_like(u)
for x, y, R, a0, a1, w, pair in ((.2, .35, 5.2, .1, .42, .19, 1), (.62, .1, 3.6, 2.1, 2.7, .20, 0), (.9, .75, 6.5, 4.0, 4.22, .18, 0)):       # arcs of a tyre, a pair to a car
    for off in (0, 1.5)[:1 + pair]:
        cx, cy = x * S + R * np.cos(a0) * -1, y * S + R * np.sin(a0) * -1
        for ix in range(-2, 3):
            for iy in range(-2, 3):
                X, Y = u * S - cx - ix * S, v * S - cy - iy * S; d = np.hypot(X, Y) - (R + off); ang = (np.arctan2(Y, X) - a0) % (2 * np.pi); m = (np.abs(d) < w * .6) & (ang < a1 - a0 + .1)
                if m.any(): rubber[m] = np.maximum(rubber[m], (step(w * .55, w * .40, np.abs(d)) * step(0, .08, ang) * step(a1 - a0 + .1, a1 - a0 - .15, ang) * (.62 + .38 * step(.15, .5, np.abs(d) / (w * .55))))[m])
rubber = rubber * np.clip(.45 + 1.0 * t.noise(.30, 5, .62, seed=17), 0, 1); drips = step(.33, .20, t.cells(.09, 1, 18)[0]) * step(.30, .5, t.noise(.9, 3, seed=19))
c = mix(lin('#606264'), lin('#77787a'), np.clip(.5 + .55 * cloud + .25 * swirl, 0, 1)) * (1 + .05 * t.noise(.004, 3, .7, seed=20))[..., None]; c = c * (1 + ground * grit * (.16 * gt))[..., None]
c = mix(c, lin('#34302c'), np.clip(.62 * oil + .30 * ring + .45 * drips, 0, .8)); c = mix(c, lin('#262628'), .46 * rubber); c = mix(c, lin('#2f2d2b'), np.clip(saw * .9 + .55 * hair, 0, 1)); c = mix(c, lin('#8d8a84'), .6 * chip); dust = step(-.1, .7, t.noise(.7, 5, .62, seed=21)); c = mix(c, lin('#8b8880'), .10 * dust)
score = step(.93, .985, t.noise((.9, .02), 3, seed=22, kind=1)) + step(.93, .985, t.noise((.03, 1.1), 3, seed=23, kind=1)); foot = step(-.4, .6, t.noise(.5, 5, .6, seed=24))
rough = np.clip(.24 + .13 * foot + .16 * dust + .10 * cloud + .10 * np.clip(score, 0, 1) + .22 * rubber + .5 * np.clip(saw + chip + hair, 0, 1) - .12 * oil + .20 * ring, .10, .95)
t.save(c, rough, ao=np.maximum(t.sky(.02, 12), .2), swatch='#6a6c6e', quality=(80, 66), note='polished workshop floor, joints every 2 m, oil and rubber')
