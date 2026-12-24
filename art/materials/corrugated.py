"""Corrugated iron, painted: 24 waves of 76 mm, 18 mm deep, side laps, one end lap, screws with washers on the crests.
Rust starts at the cut edge, the laps and the screws and runs down from there. v is up."""
import numpy as np
from tray import Tray, F, coat, grid, lin, mix, step

import sys
t = Tray('corrugated', 1.824, 1024, 2 if '--quick' in sys.argv else 4, seed=131, spin=0); r = t.r; u, v = grid(t.n); S = t.size; n = t.n
wave = 24; phase = u * wave + .012 * t.noise((.4, 1.2), 2, seed=1); H = .009 * np.cos(2 * np.pi * phase); crest = np.cos(2 * np.pi * phase)
H = H + .0016 * t.noise((.5, .8), 3, seed=2) + .0010 * t.noise((.12, .3), 3, seed=3)
# Two sheets side by side, lapping one wave; the upper row hangs over the lower one.
lapx = ((u * 2 + .02) % 1) * S / 2; H = H + .0016 * step(.0, .0012, lapx) * step(.10, .085, lapx) + .0009 * np.where((u * 2 + .02) % 2 < 1, 1, 0); edgex = step(.010, 0, np.minimum(lapx, S / 2 - lapx))
cut = .31 + .0012 * np.sin(2 * np.pi * u * 2); below = v < cut; H = H + np.where(below, -.0011, .0011) * step(0, .0010, np.abs(v - cut) * S); edgey = step(.030, .0, (v - cut) * S) * (v >= cut); under = step(.012, 0, (cut - v) * S) * below
# Dents where a stone or a ladder hit it.
for x, y, a in zip(r.random(9), r.random(9), r.uniform(.03, .08, 9)):
    d = np.hypot((u - x + .5) % 1 - .5, (v - y + .5) % 1 - .5) * S / a; H = H - .0030 * np.exp(-d * d * 2.2)
t.H = H.astype(F); heads = np.zeros((n, n), F)
places = [((3 * k + off) / wave, y) for y, off in ((.345, 0), (.67, 1), (.98, 0)) for k in range(8)]
for x, y in places:
    x += r.normal(0, .0012); y += r.normal(0, .0016); k = int(.013 / t.px); i = int(x * n) + np.arange(-k, k); j = int(y * n) + np.arange(-k, k); I = np.ix_(j % n, i % n); X, Y = np.meshgrid(np.arange(-k, k) * t.px, np.arange(-k, k) * t.px); d = np.hypot(X, Y); a = np.arctan2(Y, X) + r.uniform(0, 1); hexa = d * np.cos((a % (np.pi / 3)) - np.pi / 6)
    seat = t.H[int(y * n) % n, int(x * n) % n]; washer = seat + .0016 * step(.0098, .0086, d) - .0010 * (d / .009) ** 2; head = seat + .0062 * step(.0050, .0044, hexa) - .0008 * (d / .005) ** 2
    t.H[I] = np.maximum(t.H[I], np.where(d < .0098, np.maximum(washer, np.where(hexa < .005, head, -1)), -1)); heads[I] = np.maximum(heads[I], (d < .0098) * 1.)
ring = np.zeros((n, n), F)
for x, y in places: d = np.hypot((u - x + .5) % 1 - .5, (v - y + .5) % 1 - .5) * S; ring = np.maximum(ring, step(.024, .009, d) * r.uniform(.2, 1.15))
# Rust: eats inwards from where water stands, in a front that noise frays.
fray = t.noise(.05, 5, .65, seed=5); near = np.maximum(step(.26, .0, (v - cut) * S) * (v >= cut), .8 * step(.09, .0, np.minimum(lapx, S / 2 - lapx)) * step(-.1, .4, t.noise((1, .6), 3, seed=20))); wet = np.maximum.reduce([.95 * edgey * np.clip(.62 + 1.1 * t.noise(.30, 4, .6, seed=6), .1, 1.25), .80 * step(.10, .55, t.noise(.11, 5, .65, seed=19)) * near, .85 * under, .55 * edgex * step(-.1, .5, t.noise((1, .5), 3, seed=7)), .9 * ring])
scratch = step(.965, .985, t.noise((.012, .5), 2, seed=8, kind=1)) * step(.25, .5, t.noise(.6, 3, seed=9)); wet = np.maximum(wet, .7 * scratch)
rust = step(.44, .60, wet + .34 * fray); halo = step(.16, .5, wet + .30 * fray); lost = step(.30, .48, wet + .34 * fray)                       # the paint lifts before the iron is brown
stain = t.runs((rust * (.3 + .7 * step(-.2, .4, t.noise(.10, 3, seed=10)))).astype(F), .30, seed=11); stain = t.blur(stain, .0012) * (.55 + .45 * step(.8, -.6, crest))        # water keeps to the valleys
paint = 1 - np.clip(lost + scratch, 0, 1); film = t.blur(paint.astype(F), .0007); t.H = (t.H + .00025 * film + .0004 * rust * t.noise(.006, 3, .7, seed=12) - .0003 * rust + .00008 * t.noise(.003, 2, seed=13) * paint).astype(F)
chalk = .5 + .5 * t.noise((.3, .9), 5, .6, seed=14); white = lin('#efece4') * (1 - .24 * chalk + .05 * crest)[..., None]; c = white; zinc = lin('#9aa3a8') * (1 + .12 * t.noise(.01, 3, seed=15))[..., None]
brown = mix(lin('#6b3a22'), lin('#a35c33'), np.clip(.5 + .8 * t.noise(.014, 4, .65, seed=16), 0, 1)); brown = mix(brown, lin('#4a2a1e'), .6 * step(.1, .6, t.noise(.04, 4, seed=17)))
c = mix(zinc, c, paint); c = mix(c, brown, rust); over = np.clip(.80 * stain * (1 - rust) + .26 * halo * (1 - rust), 0, .75); c = mix(c, lin('#a8653c'), over); grime = step(-.25, .6, t.noise((.03, 1.1), 4, .6, seed=18)) * step(.4, -1, crest); c = mix(c, lin('#6f6a5e'), .22 * grime)
c = np.where(heads[..., None] > .5, mix(zinc * .9, brown, .55 * step(.0, .5, fray)), c); mask = coat(white * (paint * (1 - rust) * (1 - over) * (1 - heads) * (1 - .22 * grime))[..., None], c)
metal = np.clip((1 - paint) * (1 - rust) + .5 * heads, 0, 1) * .85; rough = np.clip(mix(.44 + .12 * chalk, .92, np.clip(rust + .5 * stain, 0, 1)) - .12 * (1 - paint) * (1 - rust) + .10 * grime, .25, .97)
t.save(c, rough, ao=t.sky(.04, 20), metal=metal, paint=mask, quality=(80, 66), note='painted corrugated iron (paint = its colour), rust at laps and screws; v is up')
