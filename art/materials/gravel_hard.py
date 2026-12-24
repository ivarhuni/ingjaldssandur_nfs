"""A gravel road driven hard: the same crushed basalt pressed into a crust of fines, its tops worn flat and pale by tyres."""
import numpy as np
from tray import Tray, lin, mix, step
from stone_colours import basalt, rust, pale, pick, paint, edges

t = Tray('gravel-hard', 2.4, 2048, 2, seed=23); r = t.r
many = 1 if t.n == 4096 else .5
grade = lambda lo, hi, p=2.: (lambda r, n: lo * (1 + r.random(n) * ((lo / hi) ** p - 1)) ** (-1 / p))
crushed = dict(planes=(10, 17), worn=(3, 4), cut=.66, rough=.05)
t.H += .004 * t.noise(.8, 3, seed=1)
# The bed: stones of every size lying close, before the fines wash in.
t.stones(30000, grade(.003, .008), tries=5, **crushed); t.stones(9000, grade(.007, .014), tries=9, sink=.35, flat=(.35, .6), tilt=.1, **crushed); t.say('bed')
t.stones(700, grade(.013, .024), tries=9, sink=.6, flat=(.3, .5), tilt=.07, **crushed); t.stones(22000, grade(.0025, .006), tries=12, **crushed)
bed, stone = t.H.copy(), t.id.copy()
# Tyres press everything towards one level: tall stones are pushed down and their tops polished.
level = t.blur(bed, .05); top = level + .0042 + .0016 * t.noise(.3, 3, seed=2)
pressed = np.where(bed > top, top + (bed - top) * .16, bed)
# Fines fill up to a level that varies: bare crust here, washed-out stones there.
wash = t.noise(.55, 4, .55, seed=3); fines = level + .0008 + .0046 * step(-.55, .75, wash) * 1.0 + .0007 * t.noise(.05, 4, seed=4)
t.H = np.maximum(pressed, fines).astype(np.float32); t.id = np.where(pressed > fines, stone, -1).astype(np.int32); crust = t.id < 0
# Loose grit that the last car left on top.
grit = t.stones(int(150000 * many), grade(.0009, .0022), tries=1, **crushed); t.stones(9000, grade(.002, .005), tries=4, sink=.25, **crushed); t.say('fines and grit')
t.H += (.00022 * t.noise(.0035, 3, .6, seed=6)) * (t.id < 0)

n = t.count; kind = r.random(n); c = pick(r, n, basalt, .15); red = kind < .05; c[red] = pick(r, red.sum(), rust, .14); white = kind > .97; c[white] = pick(r, white.sum(), pale); c[grit:] *= .93
colour, on = paint(t, 0, c)
earth = mix(lin('#6b6052'), lin('#7f7363'), step(-.5, .6, t.noise(.35, 5, seed=5))) * (1 + .20 * t.noise(.006, 4, .6, seed=7) + .14 * t.noise(.0022, 2, seed=8))[..., None]
colour = np.where(on[..., None], colour, earth)
ao = t.sky(.03, 16); nx, ny = t.normal(); nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, 0, 1)); e = edges(t)
near = step(.0022, 0, np.abs(t.H - fines)) * on   # fines cling to the foot of a stone
colour = mix(colour, earth * .92, np.clip(.72 * near + .20 * step(.85, 1, nz) * (1 + t.noise(.09, 3, seed=9)), 0, .85))
colour *= (1 + .26 * np.clip(e, 0, 1) - .2 * np.clip(-e, 0, 1))[..., None] * (.9 + .1 * step(.1, .8, ao))[..., None]
polish = on * step(.0005, .0025, t.H - fines) * step(.9, 1, nz)
rough = np.clip(.88 - .20 * polish + .06 * t.noise(.02, 3, seed=10), .5, .97)
t.save(colour, rough, ao=ao, swatch='#b1a48f', note='gravel road driven hard, stones held in fines')
