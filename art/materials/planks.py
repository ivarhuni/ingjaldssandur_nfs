"""Boards sawn from real trunks: the rings of a tree cut at a slant give the flames in the grain, branches give the knots.
planks.py makes festival decking; --driftwood grey and split by weather; --tarred black with creosote. Boards run along u."""
import sys
import numpy as np
from tray import Tray, F, grid, lin, mix, step

kind = next((a[2:] for a in sys.argv if a in ('--driftwood', '--tarred')), 'planks'); seed = dict(planks=161, driftwood=162, tarred=163)[kind]
t = Tray(kind, 2.4, 1024, 2 if '--quick' in sys.argv else 4, seed=seed, spin=0); r = t.r; u, v = grid(t.n); S = t.size; n = t.n
old = dict(planks=.45, driftwood=1., tarred=.8)[kind]; rows = 16; tall = S / rows; gapw = .0055 if kind != 'tarred' else .003
k = np.floor(v * rows).astype(int); f = v * rows - k; q = np.random.default_rng(seed); ends = q.random((rows, 2)); ends[:, 1] = (ends[:, 0] + q.uniform(.38, .62, rows)) % 1
side = (((u - ends[k, 0]) % 1) < ((ends[k, 1] - ends[k, 0]) % 1)).astype(int); b = k * 2 + side; B = rows * 2; near = np.minimum(np.abs((u - ends[k, 0] + .5) % 1 - .5), np.abs((u - ends[k, 1] + .5) % 1 - .5)) * S
pick = lambda lo, hi: q.uniform(lo, hi, B).astype(F)[b]
y = (f - .5) * tall; x = ((u - ends[k, 1 - side] ) % 1) * S                                       # place on the board; the trunk's heart lies some way off and rises along it
bow = .010 * t.noise((1.4, .5), 3, seed=1, v=v + pick(0, 1)) + .0024 * t.noise((.35, .05), 3, seed=2, v=v + pick(0, 1)); yy = y + pick(-.045, .045) + bow; zz = pick(.012, .11) + pick(-.045, .045) * x + .006 * t.noise((.9, .4), 2, seed=3)
knots = np.zeros((n, n), F); bend = np.zeros((n, n), F)
for i in range(46):
    cu, cr = q.random(), q.integers(0, rows); cv = (cr + q.uniform(.12, .88)) / rows; R = q.uniform(.005, .017); dx, dy = ((u - cu + .5) % 1 - .5) * S / 1.35, (v - cv) * S; m = k == cr; d = np.sqrt(dx * dx + dy * dy) / R
    bend = bend + m * R * 1.5 * np.exp(-(d / 2.0) ** 1.4); knots = np.maximum(knots, m * step(1.08, .92, d + .10 * np.sin(np.arctan2(dy, dx) * 5 + i)))
    if i < 46: turn = m * np.sqrt(np.clip(d, 0, 9)); 
rad = np.sqrt(yy * yy + zz * zz) + bend; wide = pick(.0026, .0046); ring = rad / wide + .22 * t.noise((.5, .02), 3, seed=4); fr = ring % 1; late = step(.45, .95, fr) * step(1., .97, fr); year = q.normal(0, 1, 4096).astype(F)[np.floor(ring).astype(int) % 4096]
fibre = t.noise((.22, .0022), 3, .65, seed=5, v=v + pick(0, 1)); split = step(.90, .985, t.noise((.55, .012), 3, .4, seed=6, kind=1, v=v + pick(0, 1))) * step(.1, .5, t.noise((.7, .10), 3, seed=7)) * old; split = np.maximum(split, step(.03, 0, near) * step(.86, .97, t.noise((.3, .010), 2, seed=8, kind=1)) * old)
edge = np.minimum(np.minimum(f, 1 - f) * tall, near); gap = step(gapw * .62, gapw * .38, edge); H = -.003 * (y / tall * 2) ** 2 * pick(-.6, 1) + pick(-.0014, .0014) - .0035 * step(gapw * 1.6, gapw * .5, edge) ** 2
H = H + old * (.0009 * late + .0004 * fibre) + .00018 * fibre - .0045 * split + knots * (.0011 * old + .0002); H = H * (1 - gap) - .030 * gap
nail = np.zeros((n, n), F)
for cr in range(rows):
    for cu in (.125, .375, .625, .875):
        for off in (.24, .76): d = np.hypot(((u - cu - q.normal(0, .0015) + .5) % 1 - .5), v - (cr + off + q.normal(0, .015)) / rows) * S; nail = np.maximum(nail, step(.0046, .0036, d)); H = H - .0012 * step(.0062, .0040, d) + .0010 * step(.0044, .0036, d)
t.H = H.astype(F); ao = t.sky(.03, 16); rustrun = step(.045, 0, np.abs(((u * 4 - .5 + .5) % 1 - .5)) * S / 4)
light, dark = dict(planks=('#c6a271', '#96703f'), driftwood=('#a09d94', '#706d66'), tarred=('#5a4838', '#33281f'))[kind]
c = mix(lin(light), lin(dark), np.clip(.12 + .62 * late + .10 * year + .16 * fibre, 0, 1)) * np.exp(q.normal(0, .15, (B, 1)) + q.normal(0, .03 if kind == 'planks' else .010, (B, 3))).astype(F)[b]
c = mix(c, lin(dict(planks='#5f3d20', driftwood='#5a554c', tarred='#241c16')[kind]) * (1 + .3 * np.sin(rad * 2600))[..., None], .8 * knots); c = mix(c, lin('#8f8b80'), {'planks': .34, 'driftwood': .1, 'tarred': .05}[kind] * step(-.2, .6, t.noise((.6, .1), 5, .6, seed=9)))
c = mix(c, lin('#3a2f25'), np.clip(.75 * split + .30 * step(.012, .002, edge) * step(-.3, .5, t.noise(.2, 3, seed=10)), 0, .9)); blot = step(.18, .5, t.noise((.3, .08), 4, .6, seed=11)); c = mix(c, lin('#4d4a42'), .30 * old * blot)
halo = np.zeros((n, n), F); halo = t.blur(nail, .006) * 6; c = mix(c, lin('#4a3527'), np.clip(.55 * halo, 0, .6)); c = mix(c, lin('#6d6a66'), .85 * nail); c = mix(c, lin('#1f1b17'), gap)
if kind == 'tarred': shine = step(-.1, .5, t.noise((.25, .07), 4, seed=12)); rough = .62 - .24 * shine + .2 * split
else: rough = .80 - .10 * late * (1 - old) + .08 * old
rough = np.clip(rough + .05 * t.noise((.1, .01), 3, seed=13) - .3 * nail, .25, .97); lichen = step(.30, .42, t.noise(.05, 5, .65, seed=14)) * step(.0, .4, t.noise(.7, 3, seed=15)) * (kind == 'driftwood'); c = mix(c, lin('#a8ab8f'), .6 * lichen)
note = dict(planks='sawn boards with gaps, knots and nails', driftwood='grey weathered driftwood boards', tarred='boards black with tar')[kind] + ', 150 mm wide, along u'
t.save(c, rough, ao=ao, metal=nail * .6, swatch=dict(planks='#b08d5a', driftwood='#8d8a83', tarred='#4a3b30')[kind], quality=(78, 60), note=note)
