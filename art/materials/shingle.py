"""River shingle: stones rolled round by the water, from walnuts to loaves, with grit and sand between them."""
import numpy as np
from tray import Tray, lin, mix, step
from stone_colours import basalt, rust, pale, pick, paint

t = Tray('shingle', 2.0, 1024, 4, seed=91); r = t.r
grade = lambda lo, hi, p=2.: (lambda r, n: lo * (1 + r.random(n) * ((lo / hi) ** p - 1)) ** (-1 / p))
rolled = dict(planes=(26, 42), worn=(2, 3), cut=.80, rough=.022, long=(.62, .95))
t.H += .03 * t.noise(1.1, 3, seed=1)
t.stones(40000, grade(.0018, .005), tries=2, **rolled); t.stones(7100, grade(.005, .013), tries=5, flat=(.4, .75), **rolled); t.say('grit')
t.stones(1900, grade(.012, .030), tries=10, flat=(.35, .7), sink=.25, **rolled); t.stones(190, grade(.028, .062), tries=12, flat=(.32, .62), sink=.4, tilt=.16, **rolled); t.say('stones')
t.stones(2700, grade(.006, .015), tries=14, flat=(.4, .75), spread=.03, **rolled); t.stones(27000, grade(.0016, .004), tries=14, spread=.02, **rolled); t.say('fallen between')
n = t.count; kind = r.random(n); c = pick(r, n, [('#6b6c6b', 6), ('#7c7d7b', 6), ('#8d8d89', 4), ('#5a5b5b', 4), ('#83796d', 3), ('#9b9a94', 2)], .17); red = kind < .035; c[red] = pick(r, red.sum(), rust, .14); white = kind > .955; c[white] = pick(r, white.sum(), pale)
colour, on = paint(t, 0, c, .11); id = np.maximum(t.id, 0)
# Some carry a pale vein of zeolite or calcite straight through them.
a = r.uniform(0, np.pi, n).astype(np.float32)[id]; u = (np.arange(t.n) + .5) * t.px; line = u[None] * np.cos(a) + u[:, None] * np.sin(a) + .004 * t.noise(.05, 3, seed=4); w = r.uniform(.02, .06, n).astype(np.float32)[id]
vein = (r.random(n) < .10)[id] * step(.0016, .0004, np.abs(((line + r.random(n).astype(np.float32)[id]) % w) - w / 2)); colour = mix(colour, lin('#c9c5ba'), .6 * vein)
colour = np.where(on[..., None], colour, lin('#6e6a62') * (1 + .3 * t.noise(.005, 3, seed=5))[..., None])
ao = t.sky(.06, 16); nx, ny = t.normal(); nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, 0, 1))
colour = mix(colour, lin('#8d887c'), .22 * step(.8, 1, nz) * step(-.2, .5, t.noise(.3, 4, seed=6)))                  # silt dried on the tops
colour = mix(colour, lin('#565d45'), .35 * step(.55, .25, ao) * step(.0, .4, t.noise(.7, 3, seed=7)))              # algae down between
rough = np.clip(.62 + .10 * t.noise(.02, 3, seed=8) + .12 * (1 - ao), .4, .95)
t.save(colour, rough, ao=ao, swatch='#8a8a86', quality=(84, 68), note='river shingle, rolled stones of 10 to 120 mm')
