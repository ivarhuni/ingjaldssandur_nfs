"""Pale shell sand: wind ripples, a print of the last wave, broken shells, small pebbles and shreds of weed."""
import numpy as np
from tray import Tray, F, grid, lin, mix, step
from stone_colours import basalt, pick, paint

t = Tray('sand', 2.5, 1024, 4, seed=101, spin=.12); r = t.r; u, v = grid(t.n); S = t.size
sway = .55 * t.noise((.9, 1.4), 3, seed=2) + .10 * t.noise(.22, 3, seed=3); f = (v * 34 + sway * 3.4) % 1                       # ripples 7 cm apart, steep side towards v
wave = np.where(f < .68, f / .68, (1 - f) / .32); wave = wave * wave * (3 - 2 * wave); strong = step(-.45, .35, t.noise(1.1, 3, seed=4))
t.H = (.012 * t.noise(1.4, 3, seed=1) + .0060 * wave * strong + .0012 * t.noise(.05, 4, seed=5)).astype(F); t.H = t.blur(t.H, .0022)
bed = t.H.copy(); t.H += .00035 * t.noise(.0030, 2, .8, seed=6)
bits = lambda n, a, b, **k: t.stones(r.uniform(a, b, n) * r.uniform(.6, 1, n), None or r.uniform(a, b, n), **k)
grains = t.stones(120000, lambda r, n: r.uniform(.0008, .0014, n), tries=1, sink=.9, worn=3, rough=0)
hollow = lambda n: (lambda q: q[np.argsort(t.at(bed - t.blur(bed, .05), q))[:n]])(r.uniform(0, S, (n * 3, 2)))                      # everything light collects between the ripples
shells = t.stones(5200, lambda r, n: r.uniform(.0015, .0062, n), at=hollow(5200), flat=(.10, .25), long=(.4, .9), planes=(7, 12), worn=(4, 5), cut=.55, rough=.03, tilt=.18, tries=2, sink=.3)
pebbles = t.stones(420, lambda r, n: r.uniform(.002, .009, n), at=hollow(420), planes=(26, 40), worn=(2, 3), cut=.8, rough=.02, tries=2, sink=.6)
k = 60; q = hollow(k); weed = t.blades(q, t.at(t.H, q) + .0012, r.uniform(0, 6.28, k), r.uniform(.012, .06, k), 1.5, .03, r.uniform(.0015, .005, k), fold=-.2, tip=0, segments=7, curl=r.normal(0, 1.1, k))
c = np.empty((t.count, 3), F); c[grains:shells] = pick(r, shells - grains, [('#e6d6b2', 6), ('#d8c294', 4), ('#f0e8d2', 3), ('#b59d74', 1), ('#8d7c66', 1)], .10)
c[shells:pebbles] = pick(r, pebbles - shells, [('#efe9dc', 7), ('#e2cfae', 3), ('#d7a98a', 1), ('#6d7183', 1), ('#b98d6a', 1)], .06); c[pebbles:weed] = pick(r, weed - pebbles, basalt, .15); c[weed:] = pick(r, t.count - weed, [('#4a3a26', 3), ('#5d4a2a', 2), ('#3e4426', 1)], .15)
colour, on = paint(t, 0, c, .07); base = mix(lin('#e2d1ab'), lin('#d2bd92'), step(-.4, .5, t.noise(.6, 4, seed=7))) * (1 + .11 * t.noise(.0024, 2, .8, seed=8))[..., None]
dark = step(.35, 0, wave) * strong * .30; base = mix(base, lin('#a8946f'), dark * step(-.3, .5, t.noise(.2, 3, seed=9)))   # heavy dark grains settle in the troughs
small = (t.id < shells); colour = np.where(on[..., None], np.where(small[..., None], mix(base, colour, .55), colour), base)
ao = t.sky(.02, 16); rough = np.where(on & (t.id >= shells) & (t.id < weed), .42, .93).astype(F)
t.save(colour, rough, ao=ao, swatch='#e0cfa9', quality=(84, 68), note='pale shell sand with wind ripples along x')
