"""Bale wrap: layers of white stretch film wound at a slant, pulled into fans of fine folds, slack here, taut over a stalk there."""
import sys
import numpy as np
from tray import Tray, F, coat, grid, lin, mix, step

t = Tray('wrap', 2.0, 1024, 4 if '--quick' not in sys.argv else 2, seed=181, spin=0); r = t.r; u, v = grid(t.n); S = t.size
H = .010 * t.noise(.5, 3, seed=1) + .004 * t.noise(.12, 3, seed=2)                                                  # the bale underneath
for i, (slope, rows, tall) in enumerate(((1, 5, .0011), (-1, 5, .0009))):                                             # two windings that cross
    y = v * rows + slope * u + .05 * t.noise((1.4, .5), 3, seed=10 + i); f = y - np.floor(y); H = H + tall * step(.0, .012, f) * step(1.4, .2, f); lap = step(.030, .0, f) * step(0, .004, f); roll = step(.85, .97, t.noise((.5, .03), 3, .5, seed=12 + i, kind=1)); H = H + .0018 * lap * (1 + .8 * roll)
    # Tension folds: they run along the film, which goes round and round, so one strip is rows times as long as the tile.
    far = (u - slope * np.floor(y) + .02 * t.noise(.4, 2, seed=20 + i)) / rows; fold = t.noise((1.3 / rows, .036), 3, .55, seed=14 + i, kind=1, u=far, v=f / rows + .15 * far); fold = np.clip((fold - .30) / .70, 0, 1) ** 1.8; H = H + .0056 * fold * step(-.35, .45, t.noise((.8, .35), 3, seed=16 + i))
crumple = t.noise(.16, 4, .55, seed=30, kind=1, u=u + .02 * t.noise(.2, 3, seed=31), v=v + .02 * t.noise(.2, 3, seed=32)); slack = step(.0, .5, t.noise(.7, 3, seed=33)); H = H + .0048 * np.clip((crumple - .3) / .7, 0, 1) ** 1.6 * slack
poke = np.zeros_like(H)
for x, y, a, L in zip(r.random(46), r.random(46), r.uniform(0, 3.14, 46), r.uniform(.02, .07, 46)):                  # stalks that press against the film from inside
    X, Y = ((u - x + .5) % 1 - .5) * S, ((v - y + .5) % 1 - .5) * S; p, q = X * np.cos(a) + Y * np.sin(a), -X * np.sin(a) + Y * np.cos(a); poke = np.maximum(poke, np.exp(-(q / .0045) ** 2 - (p / L) ** 4))
t.H = t.blur((H + .0016 * poke).astype(F), .0011); ao = t.sky(.03, 16); d = np.clip((t.H - t.blur(t.H, .01)) / .002, -1, 1)
c = mix(lin('#e6e9e4'), lin('#f1f2ee'), np.clip(.5 + .5 * d, 0, 1)); film = step(.2, .7, t.noise(.6, 3, seed=40)); c = mix(c, lin('#c7cdbd'), .25 * film)                       # the hay shows through where it is thin
dirt = step(.12, .6, t.noise(.3, 5, .65, seed=41)) * step(.3, -.7, d); white = c; share = np.clip(.40 * dirt + .5 * step(.62, .72, t.noise(.010, 2, seed=42)) * step(.0, .5, t.noise(.6, 3, seed=43)), 0, .7); c = mix(c, lin('#8f8468'), share)
rough = np.clip(.30 + .06 * t.noise(.05, 3, seed=44) + .34 * dirt - .05 * d, .16, .9)
t.save(c, rough, ao=.3 + .7 * ao, paint=coat(white * (1 - share)[..., None], c), swatch='#e9ece6', quality=(80, 66), note='bale wrap, white film with folds (paint = its colour), wound along u')
