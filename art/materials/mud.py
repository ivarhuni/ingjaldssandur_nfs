"""Farm mud: tractor lugs and car treads pressed into it from several sides, slumped again, with stones and straw trodden in."""
import numpy as np
from tray import Tray, grid, lin, mix, step
from stone_colours import basalt, pick, paint

t = Tray('mud', 4.0, 1024, 4, seed=31, spin=0); r = t.r; u, v = grid(t.n); S = t.size
t.H += .034 * t.noise(.9, 3, seed=1) + .012 * t.noise(.16, 4, seed=2)
f1, edge, _, _, _ = t.cells(.11, 1, seed=3, u=u + .012 * t.noise(.2, 3, seed=4), v=v + .012 * t.noise(.2, 3, seed=5)); t.H += .012 * step(.0, .35, edge) * step(-.1, .5, t.noise(.6, 3, seed=6)); t.H = t.blur(t.H, .006)   # clods from hooves and spades
deep = np.zeros_like(t.H)
def track(a, b, offset, wide, pitch, depth, lug, share, angle, seed, wave=.11, ribs=0):
    """A wheel that rolled along (a, b) tiles, so that its print meets itself at the edge."""
    global deep
    L = np.hypot(a, b); every = S / L; x, y = u * S, v * S
    c = (-b * x + a * y) / L + offset + wave * t.noise(1.5, 2, seed=seed) + .012 * t.noise(.12, 3, seed=seed + 7); s = (a * x + b * y) / L + .02 * t.noise(.5, 2, seed=seed + 1) + .008 * t.noise(.1, 2, seed=seed + 8)
    c = (c + every / 2) % every - every / 2; q = np.abs(c) / (wide / 2); pitch = every / round(every / pitch)
    phase = ((s - angle * np.abs(c) + np.where(c > 0, .5 * pitch, 0)) / pitch) % 1
    inside = step(1.06, .94, q); bar = step(0, .07, phase) * step(share + .07, share, phase)
    if ribs: bar = np.maximum(bar * step(.1, .16, np.abs(((c / wide * ribs) % 1) - .5) * 2), 0)
    firm = np.clip(.34 + 1.75 * t.noise(.95, 3, .6, seed=seed + 2), 0, 1.15)         # soft ground takes the whole print, hard ground little
    slump = .7 + .3 * t.noise(.07, 3, seed=seed + 3)
    t.H = t.H * (1 - .75 * inside * np.clip(firm, 0, 1)) - firm * inside * (depth * .55 + lug * bar * slump * step(1.0, .9, q))
    t.H += firm * depth * .30 * np.exp(-((q - 1.16) / .14) ** 2) * step(-.35, .55, t.noise(.15, 4, seed=seed + 4))   # what the wheel pushed aside
    deep = np.maximum(deep * (1 - inside), firm * inside * bar)
scuff = t.noise(.05, 3, seed=77)
track(1, -1, .3, .44, .20, .026, .030, .34, .95, 100); t.H = t.blur(t.H, .008)
track(2, 1, .55, .21, .034, .012, .007, .55, .5, 200, ribs=5); t.H = t.blur(t.H, .0025)
track(0, 1, .9, .50, .215, .034, .042, .32, 1.0, 300, wave=.15); t.H = t.blur(t.H, .0035)
track(1, 2, .1, .20, .031, .012, .008, .52, -.4, 400, ribs=6)
t.H = t.blur(t.H, .0018)
# Hooves and boots: a rim, a floor, and what the foot dragged out.
for x, y, a, big in zip(r.uniform(0, S, 110), r.uniform(0, S, 110), r.uniform(0, 6.28, 110), r.uniform(.018, .034, 110)):
    k = int(.16 / t.px); i = int(x / t.px) + np.arange(-k, k); j = int(y / t.px) + np.arange(-k, k); I = np.ix_(j % t.n, i % t.n); X, Y = np.meshgrid(np.arange(-k, k) * t.px, np.arange(-k, k) * t.px)
    p, q = X * np.cos(a) + Y * np.sin(a), -X * np.sin(a) + Y * np.cos(a); d = np.sqrt((p / 1.35) ** 2 + q ** 2 * (1 + .5 * p / .05 * .3)) / big + .75 * scuff[I]; split = step(.12, .03, np.abs(q) / big) * step(-.6, .2, p / big)
    t.H[I] += (-.015 * step(1.15, .5, d) + .006 * np.exp(-((d - 1.3) / .3) ** 2) + .006 * split * step(1, .7, d)) * (big / .036)
t.H = t.blur(t.H, .0022)
# Sticky mud tears when the rubber lets go, and dries to crumbs on the ridges.
torn = t.noise(.03, 5, .6, seed=5, kind=1); ridge = t.H - t.blur(t.H, .06)
t.H += .0030 * torn * step(-.02, .02, ridge) + .0011 * t.noise(.012, 4, .6, seed=6); smooth = t.H.copy()
grade = lambda lo, hi, p=2.: (lambda r, n: lo * (1 + r.random(n) * ((lo / hi) ** p - 1)) ** (-1 / p))
t.stones(4200, grade(.003, .013), tries=3, sink=1.1, worn=(3, 4), tilt=.3)
crumbs = t.stones(44000, grade(.0014, .005), tries=2, sink=.5, worn=(3, 4), rough=.12, flat=(.5, .9))
k = 900; at = r.uniform(0, S, (k, 2)); straw = t.blades(at, t.at(t.H, at) + .002, r.uniform(0, 6.28, k), r.uniform(.03, .12, k), 1.52, r.normal(0, .02, k), r.uniform(.002, .0045, k), fold=-.25, tip=0, segments=6, curl=r.normal(0, .12, k))
t.H = np.maximum(t.H, smooth); id = t.id
c = pick(r, t.count, basalt, .15); c[crumbs:straw] = lin('#4c3d2f') * np.exp(r.normal(0, .16, (straw - crumbs, 1))); c[straw:] = lin('#8f7a4d') * np.exp(r.normal(0, .25, (t.count - straw, 1)))
colour, on = paint(t, 0, c, .12)
dry = step(-.012, .030, t.H - t.blur(t.H, .12)) * (.6 + .4 * t.noise(.2, 4, seed=8))
earth = mix(lin('#2f261e'), lin('#5b4b3b'), np.clip(dry, 0, 1)) * (1 + .20 * t.noise(.02, 5, .62, seed=9) + .10 * t.noise(.004, 2, seed=10))[..., None]
film = np.where(on, .35, 1.)                                                       # mud smears over whatever was trodden in
colour = np.where(on[..., None], mix(colour, earth, (.45 + .35 * t.noise(.03, 3, seed=11)).clip(0, 1)), earth)
ao = t.sky(.12, 16); colour *= (.9 + .1 * step(.15, .85, ao))[..., None]
rough = np.clip(.24 + .52 * np.clip(dry, 0, 1) + .10 * t.noise(.05, 4, seed=12) - .10 * deep, .16, .95)
t.save(colour, rough, ao=ao, swatch='#57493a', quality=(84, 68), note='farm mud with tractor and car prints')
