"""Chequer plate: raised lozenges that alternate their direction, worn bright on top by boots and tyres, grime between."""
import numpy as np
from tray import Tray, F, grid, lin, mix, step

t = Tray('chequer', .96, 1024, 4 if '--quick' not in __import__('sys').argv else 2, seed=151, spin=0); r = t.r; u, v = grid(t.n); S = t.size
m = 32; x, y = u * m, v * m; i, j = np.floor(x), np.floor(y); fx, fy = (x - i - .5) * S / m, (y - j - .5) * S / m; way = np.where((i + j) % 2 < 1, 1., -1.) * np.pi / 4
p, q = fx * np.cos(way) + fy * np.sin(way), -fx * np.sin(way) + fy * np.cos(way)
half = .0042 * np.clip(1 - (np.abs(p) / .0155) ** 2.4, 0, 1); d = (half - np.abs(q)) * 1.0; bar = step(-.0003, .0021, d); H = .0019 * bar + .0009 * t.noise(.4, 3, seed=1) + .00006 * t.noise(.004, 3, .7, seed=2)
traffic = step(-.5, .5, t.noise(.5, 4, seed=3)); worn = bar * step(.55, 1, bar) * (.35 + .65 * traffic); nicks = t.pits(.012, (.0004, .0016), .25, seed=4, share=.25) * bar; t.H = (H + nicks).astype(F)
score = step(.955, .985, t.noise((.45, .006), 2, seed=5, kind=1)) + step(.96, .985, t.noise((.008, .4), 2, seed=6, kind=1)); score = np.clip(score, 0, 1) * step(-.1, .4, t.noise(.2, 3, seed=7)) * (.25 + .75 * bar)
foot = step(.0040, 0, np.abs(d) + (1 - bar) * .001) * (1 - bar); grime = np.clip(step(-.45, .5, t.noise(.22, 5, .6, seed=8)) * (1 - bar) * .42 + .5 * foot, 0, 1); rust = step(.32, .55, t.noise(.10, 5, .65, seed=9)) * (1 - worn) * step(-.1, .4, t.noise(.5, 3, seed=10))
c = lin('#7d8285') * (1 + .10 * t.noise(.03, 4, seed=11))[..., None]; c = mix(c, lin('#c4c8ca'), .85 * worn + .5 * score * (1 - worn)); c = mix(c, lin('#3b3733'), .80 * grime); c = mix(c, lin('#7b4a2e') * (1 + .4 * t.noise(.006, 3, seed=12))[..., None], .75 * rust)
metal = np.clip(1 - grime * .9 - rust, 0, 1); rough = np.clip(.50 - .20 * worn - .10 * score + .34 * grime + .38 * rust + .05 * t.noise(.02, 3, seed=13), .16, .95)
t.save(c, rough, ao=t.sky(.008, 16), metal=metal, quality=(80, 64), note='steel chequer plate, 30 mm pitch, worn bright on top')
