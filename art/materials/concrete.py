"""Concrete cast against rough boards, forty winters old: grain and joints of the boards, fins, bubbles, tie holes, hair
cracks, dark runs under the top and pale lime below the cracks. v is up. concrete.py --render makes the painted one."""
import sys
import numpy as np
from tray import Tray, F, coat, grid, lin, mix, step

RENDER = '--render' in sys.argv or __name__ == 'render'
t = Tray('render' if RENDER else 'concrete', 3.0, 1024, 2 if '--quick' in sys.argv else 4, seed=122 if RENDER else 121, spin=0); r = t.r; u, v = grid(t.n); S = t.size; n = t.n
if RENDER:      # a trowel went over it, then many coats of white paint
    H = .0022 * t.noise((.35, .22), 4, seed=1) + .0007 * t.noise((.09, .05), 4, .6, seed=2) + .00025 * t.noise(.008, 3, .7, seed=3); joint = np.zeros((n, n), F); board = np.zeros((n, n), np.int64); along = 0
else:
    rows = 21; y = v * rows + .035 * t.noise((1.2, .3), 3, seed=1); k = np.floor(y).astype(int) % rows; f = y - np.floor(y); q = np.random.default_rng(5)
    ends = q.random((rows, 2)); ends[:, 1] = (ends[:, 0] + q.uniform(.35, .65, rows)) % 1; off = q.normal(0, .0011, (rows, 2)).astype(F)
    side = ((u - ends[k, 0]) % 1) < ((ends[k, 1] - ends[k, 0]) % 1); board = k * 2 + side; near = np.minimum(np.abs((u - ends[k, 0] + .5) % 1 - .5), np.abs((u - ends[k, 1] + .5) % 1 - .5)) * S
    e = np.minimum(np.minimum(f, 1 - f) * S / rows, near); shift = q.random(rows * 2).astype(F)[board]
    grain = t.noise((.9, .010), 4, .6, seed=2, u=u + shift, v=v + shift * 7); rough_board = q.uniform(.4, 1.3, rows * 2).astype(F)[board]
    H = off[k, side.astype(int)] + .0009 * grain * rough_board + .0010 * step(.45, .8, t.noise((.5, .02), 3, seed=3, u=u + shift, v=v + shift * 3)) * rough_board
    joint = step(.0045, .0010, e + .002 * t.noise(.03, 3, seed=4)); fin = joint * step(-.1, .5, t.noise(.25, 3, seed=5)); H = H + .0022 * fin - .0012 * joint * (1 - step(-.1, .5, t.noise(.25, 3, seed=5)))
    H = H + .0016 * t.noise(.5, 3, seed=6) + .00035 * t.noise(.007, 3, .7, seed=7)
bubbles = t.pits(.030, (.0010, .0055), .75, seed=8, share=.16 if RENDER else .42) + t.pits(.011, (.0006, .0022), .7, seed=9, share=.10 if RENDER else .3); H = H + bubbles
if not RENDER:
    for x0 in (.25, .75):
        for y0 in (.26, .76):
            d = np.hypot((u - x0) * S, (v - y0) * S); H = H - .022 * step(.0135, .0115, d) + .0010 * step(.024, .020, d) * step(.012, .0145, d)
wu, wv = u + .035 * t.noise(.5, 4, .6, seed=10), v + .035 * t.noise(.5, 4, .6, seed=11); _, web, *_ = t.cells(1.35 if RENDER else 1.7, 1, 12, wu, wv); web = web * 1.5; open = step(.0018, .0006, web) * step(-.3, .15, t.noise(.9, 3, seed=13))
H = H - .0024 * open; t.H = H.astype(F); ao = t.sky(.03, 16); deep = step(.0006, .003, -bubbles)
flow = t.noise((.045, 1.6), 4, .6, seed=14) + .4 * t.noise((.012, .8), 3, seed=15)
if RENDER:
    paint = 1 - step(.12, .30, t.noise(.26, 5, .62, seed=16) - .27 + .10 * step(.012, 0, web + .010 * t.noise(.02, 3, seed=28)) * step(.0, .4, t.noise(.7, 3, seed=17)))
    H2 = t.H + .0009 * t.blur(paint, .0008); t.H = H2.astype(F)
    white = lin('#f1ede3') * (1 + .035 * t.noise(.5, 5, .6, seed=18))[..., None]; under = lin('#a39d92') * (1 + .2 * t.noise(.02, 4, seed=19))[..., None]
    c = mix(under, white, paint); soot = t.runs(step(.25, .55, t.noise((.06, .3), 3, seed=20)) * step(.20, .55, t.noise(.8, 2, seed=21)), .60, seed=22); dirt = np.clip(.13 * step(-.1, .6, flow) + .34 * soot + .25 * open, 0, .55)
    green = .28 * step(.32, .55, t.noise(.35, 5, .62, seed=23)); c = mix(c, lin('#8a8272'), dirt); c = mix(c, lin('#7d8a5c'), green)
    rough = np.clip(.72 - .10 * paint + .14 * dirt + .05 * t.noise(.03, 3, seed=24), .4, .97); t.save(c, rough, ao=ao, paint=coat(white * (paint * (1 - dirt) * (1 - green))[..., None], c), swatch='#ebe6db', note='plastered wall, painted (paint = its colour), hair cracks, runs; v is up')
else:
    tone = np.random.default_rng(6).normal(0, 1, 64).astype(F)[board]; c = mix(lin('#8f8b83'), lin('#b8b3a9'), np.clip(.5 + .16 * tone + .32 * t.noise(.6, 5, .6, seed=16) + .10 * grain, 0, 1)) * (1 + .10 * t.noise(.006, 3, .7, seed=17))[..., None]
    c = mix(c, lin('#c9c4b8'), .35 * joint * step(0, .5, t.noise(.2, 3, seed=18))); src = step(.25, .6, t.noise((.08, .5), 3, seed=19)) * step(.2, .5, t.noise(1, 2, seed=20)); soot = t.runs(src, .55, seed=21)
    c = mix(c, lin('#4d4a43'), np.clip(.50 * soot + .20 * step(.0, .7, flow), 0, .7)); lime = t.runs(open * step(.1, .4, t.noise(.6, 3, seed=22)), .22, seed=23); c = mix(c, lin('#d8d4c9'), .16 * lime)
    holes = sum(step(.03, .012, np.hypot((u - x) * S, (v - y) * S)) for x in (.25, .75) for y in (.26, .76)); rust = t.runs(holes * .9, .16, seed=24); c = mix(c, lin('#8a5a3a'), .45 * rust)
    c = mix(c, lin('#a3a88c'), .6 * step(.26, .36, t.noise(.09, 5, .65, seed=25)) * step(.0, .4, t.noise(.9, 3, seed=26))); c = mix(c, lin('#5b564d'), .5 * deep + .6 * open)
    rough = np.clip(.86 - .12 * soot + .06 * t.noise(.03, 3, seed=27), .5, .98); t.save(c, rough, ao=ao, swatch='#a8a49c', note='board-marked concrete with tie holes and runs; v is up')
