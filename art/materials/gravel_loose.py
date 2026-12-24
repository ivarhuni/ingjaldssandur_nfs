"""Loose Icelandic road gravel: crushed basalt of 5 to 40 mm, some of it rust red, lying on sand."""
import numpy as np
from tray import Tray, lin, mix, step
from stone_colours import basalt, rust, pale, pick, paint, edges

t = Tray('gravel-loose', 2.0, 2048, 2, seed=11); r = t.r
t.H += .006 * t.noise(.5, 3, seed=1) + .0016 * t.noise(.03, 4, seed=2)
many = 1 if t.n == 4096 else .5
grade = lambda lo, hi, p=2.: (lambda r, n: lo * (1 + r.random(n) * ((lo / hi) ** p - 1)) ** (-1 / p))   # many small, few large
crushed = dict(planes=(9, 16), worn=(4, 5), cut=.62, rough=.055)
t.stones(int(200000 * many), grade(.0011, .003), tries=2, **crushed); t.say('sand')
t.stones(60000, grade(.0025, .0065), tries=6, **crushed); t.say('chips')
t.stones(12500, grade(.0055, .0125), tries=9, sink=.3, **crushed); t.say('stones')
t.stones(900, grade(.011, .019), tries=6, sink=.55, tilt=.14, **crushed); t.say('cobbles')
t.stones(30000, grade(.0022, .007), tries=9, **crushed)
t.stones(int(90000 * many), grade(.0011, .0026), tries=14, spread=.009, **crushed); t.say('fallen between')

n = t.count; kind = r.random(n); c = pick(r, n, basalt, .17); red = kind < .05; c[red] = pick(r, red.sum(), rust, .14); white = kind > .965; c[white] = pick(r, white.sum(), pale)
colour, on = paint(t, 0, c); sand = lin('#5c5347') * (1 + .3 * t.noise(.004, 3, seed=5))[..., None]; colour = np.where(on[..., None], colour, sand)
ao = t.sky(.03, 16); nx, ny = t.normal(); nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, 0, 1)); e = edges(t)
# Road dust lies on whatever faces up and fills the hollows; broken edges are pale; deep between the stones it stays dark and damp.
dust = np.clip(.30 * step(.80, .99, nz) * (1 + .8 * t.noise(.12, 4, seed=7)) + .16 * step(.75, .35, ao), 0, .6)
colour = mix(colour, lin('#74695a'), dust); colour *= (1 + .34 * np.clip(e, 0, 1) - .16 * np.clip(-e, 0, 1))[..., None]
colour *= (.88 + .12 * step(.05, .75, ao))[..., None]      # damp at the bottom; shade is the business of ao
rough = np.clip(.80 + .10 * dust + .07 * t.noise(.01, 2, seed=8), .55, .97)
t.save(colour, rough, ao=ao, swatch='#857c70', note='loose road gravel, 5 to 40 mm')
