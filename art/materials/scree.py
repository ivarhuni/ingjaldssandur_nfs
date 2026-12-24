"""Scree under a basalt cliff: sharp slabs and blocks up to half a metre, lichen on the old ones, moss and grit in between."""
import numpy as np
from tray import Tray, lin, mix, step
from stone_colours import basalt, rust, pick, paint, edges

t = Tray('scree', 5.0, 1024, 4, seed=71); r = t.r
grade = lambda lo, hi, p=2.: (lambda r, n: lo * (1 + r.random(n) * ((lo / hi) ** p - 1)) ** (-1 / p))
sharp = dict(planes=(8, 14), worn=(4, 6), cut=.55, rough=.018)
t.H += .07 * t.noise(2, 3, seed=1)
t.stones(60000, grade(.004, .014), tries=2, **sharp); t.say('grit')
t.stones(7000, grade(.014, .045), tries=6, flat=(.35, .7), **sharp)
t.stones(1500, grade(.04, .11), tries=12, sink=.25, flat=(.28, .6), tilt=.3, **sharp)
t.stones(150, grade(.10, .22), tries=14, sink=.35, flat=(.3, .6), tilt=.26, **sharp); t.say('blocks')
t.stones(2600, grade(.02, .06), tries=12, flat=(.35, .7), tilt=.35, **sharp)
t.stones(20000, grade(.006, .02), tries=18, spread=.09, **sharp); t.stones(40000, grade(.003, .008), tries=16, spread=.07, **sharp); t.say('fallen between')
n = t.count; kind = r.random(n); c = pick(r, n, basalt, .2); red = kind < .03; c[red] = mix(pick(r, red.sum(), rust, .12), c[red], .45)
colour, on = paint(t, 0, c, .13); on3 = on[..., None]
colour = np.where(on3, colour, lin('#4a4238'))
nx, ny = t.normal(); nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, 0, 1)); ao = t.sky(.25, 16); e = edges(t, .004)
old = (r.random(n, dtype=np.float32) ** 2)[np.maximum(t.id, 0)]                        # how long a stone has lain still
spots = step(.18, .34, t.noise(.05, 4, .6, seed=3)) * step(.55, .9, nz) * step(.25, .7, old)
colour = mix(colour, lin('#a3a595'), .62 * spots); dark = step(.24, .36, t.noise(.032, 4, .6, seed=4)) * step(.4, .8, old); colour = mix(colour, lin('#35342f'), .5 * dark)
yellow = step(.42, .5, t.noise(.045, 4, .6, seed=5)) * step(.5, .8, nz) * step(.45, .8, old); colour = mix(colour, lin('#8d8a52'), .6 * yellow)
low = step(.62, .3, ao) * step(-.1, .35, t.noise(.8, 4, seed=6)); colour = mix(colour, lin('#59603a') * (1 + .35 * t.noise(.01, 3, seed=7))[..., None], .8 * low)
colour *= (1 + .26 * np.clip(e, 0, 1) - .12 * np.clip(-e, 0, 1))[..., None] * (.9 + .1 * step(.05, .75, ao))[..., None]
rough = np.clip(.80 + .12 * spots + .12 * low + .05 * t.noise(.03, 3, seed=8), .6, 1)
t.save(colour, rough, ao=ao, swatch='#93897b', quality=(84, 68), note='sharp basalt blocks up to half a metre, lichen and moss')
