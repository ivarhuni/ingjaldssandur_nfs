"""Old asphalt: stones polished flush by tyres, bitumen worn out between them, cracks, tar run into some."""
import numpy as np
from tray import Tray, F, grid, lin, mix, step
from stone_colours import basalt, pale, pick, paint

t = Tray('asphalt', 3.6, 1024, 4, seed=111); r = t.r; u, v = grid(t.n); S = t.size
t.H = (.006 * t.noise(1.6, 3, seed=1)).astype(F); ground = t.H.copy()
grade = lambda lo, hi, p=1.6: (lambda r, n: lo * (1 + r.random(n) * ((lo / hi) ** p - 1)) ** (-1 / p))
stone = dict(planes=(9, 15), worn=(3, 4), cut=.66, rough=.03, flat=(.6, .95))
t.stones(260000, grade(.0013, .003), tries=1, **stone); t.stones(60000, grade(.0028, .0062), tries=5, sink=.5, **stone); t.say('aggregate')
flush = t.blur(t.H, .03); top = flush + .0011; H = np.where(t.H > top, top + (t.H - top) * .08, t.H)
lost = step(.05, .55, t.noise(.7, 4, .6, seed=2)); tar = flush - .0009 - .0012 * lost; bare = H > tar; H = np.maximum(H, tar + .00015 * t.noise(.004, 2, seed=3))     # bitumen holds, or has washed out
# No square patch here: the ground is cut into hexagons, and half a patch would give that away.
x, y = u * S - 1.0 + .02 * t.noise(.5, 3, seed=4), v * S - 2.3 + .02 * t.noise(.5, 3, seed=5); d = np.maximum(np.abs(x) - .52, np.abs(y) - .36); inside = 0 * d; seam = 0 * d; H = H * (1 - seam) + seam * (t.blur(H, .008) + .0012)
# Cracks: a few long ones that wander, and a net of small ones where the ground gave way.
warp = lambda s, m: (u + .05 * m / S * t.noise(m, 4, .6, seed=s) * 4, v + .05 * m / S * t.noise(m, 4, .6, seed=s + 1) * 4)
a, b = warp(20, .5); _, long, *_ = t.cells(1.8, 1, 8, a, b); long = long * 1.8; a, b = warp(24, .15); _, net, *_ = t.cells(.17, 1, 9, a, b); net = net * .17; weak = step(.16, .42, t.noise(1.0, 3, seed=10)) * (1 - inside)
width = .0036 + .0030 * t.noise(.3, 3, seed=11); crack = step(width, width * .35, long) * (1 - inside) * step(-.15, .15, t.noise(1.2, 2, seed=12)); fine = step(.0030, .0008, net) * weak; sealed = step(-.05, .15, t.noise(1.5, 2, seed=13))
band = step(.019, .013, long + .007 * t.noise(.06, 3, seed=14)) * sealed * (1 - inside) * step(-.10, .15, t.noise(1.2, 2, seed=12)); open = np.maximum(crack * (1 - sealed), fine)
H = H * (1 - band) + band * (t.blur(H, .006) + .0014); H = H - .009 * open - .0012 * step(.02, 0, long) * (1 - sealed) * (1 - inside); t.H = H.astype(F)
c = pick(r, t.count, [('#46474a', 5), ('#54555a', 5), ('#65666a', 3), ('#393a3d', 3), ('#6f675e', 2), ('#86857f', 1)], .16); colour, on = paint(t, 0, c, .10); bitumen = mix(lin('#2b2b2d'), lin('#46464a'), .4 + .5 * lost) * (1 + .15 * t.noise(.01, 4, seed=15))[..., None]
show = np.clip(bare * (.55 + .45 * lost), 0, 1); colour = np.where(on[..., None], mix(bitumen, colour, show), bitumen)
colour = mix(colour, lin('#2c2c2f') * (1 + .22 * t.noise(.006, 3, .7, seed=16))[..., None], .85 * inside); colour = mix(colour, lin('#1f1f21'), np.clip(band + seam, 0, 1) * .72); colour = mix(colour, lin('#26231f'), open * .8)
dust = step(.0, .6, t.noise(.8, 5, .6, seed=17)) * .20 + .35 * step(.03, 0, long) * (1 - band) * (1 - inside); colour = mix(colour, lin('#6d6459'), np.clip(dust, 0, .5))
ao = t.sky(.02, 16); rough = np.clip(.82 - .16 * show - .34 * np.clip(band + seam, 0, 1) + .05 * t.noise(.05, 3, seed=18), .3, .97)
t.save(colour, rough, ao=ao, swatch='#434448', quality=(84, 68), note='worn asphalt with cracks, tar seams')
