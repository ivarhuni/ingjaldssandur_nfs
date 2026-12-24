"""Mountain birch: papery bark that peels round the trunk in curls, dark pores in rows, cracked black plates. v runs up the trunk."""
import sys
import numpy as np
from tray import Tray, F, grid, lin, mix, step

t = Tray('bark', .8, 1024, 4 if '--quick' not in sys.argv else 2, seed=211, spin=0); r = t.r; u, v = grid(t.n); S = t.size
H = .006 * t.noise((.3, .5), 3, seed=1) + .0008 * t.noise((.25, .006), 4, .6, seed=2)
sheet = np.zeros((t.n, t.n), np.int32); lift = np.zeros_like(H); tone = np.zeros_like(H); q = np.random.default_rng(5)       # sheets of paper on top of each other, torn along u
for i in range(5):
    m = t.noise((.34, .10), 5, .55, seed=20 + i) - .10 * i + .04; on = step(-.004, .006, m); H = H + .00050 * on; curl = step(.05, .0, m) * step(-.002, .004, m); H = H + .0020 * curl * step(-.1, .4, t.noise((.09, .05), 2, seed=30 + i)); sheet += (m > 0); lift = np.maximum(lift, curl); tone = np.where(m > 0, q.normal(0, 1), tone)
f1, e, id, dx, dy = t.cells((.055, .021), 1, 6); k = id.max() + 1; L, w, some = (q.random(k).astype(F)[id] for _ in range(3)); pore = step(1, .75, np.sqrt((dx / (.12 + .33 * L)) ** 2 + (dy / (.05 + .05 * w)) ** 2)) * (some < .62); H = H + .0007 * pore - .0006 * step(.5, 1, pore)
wu, wv = u + .02 * t.noise(.08, 4, .6, seed=7) / S, v + .02 * t.noise(.08, 4, .6, seed=8) / S; _, ce, cid, *_ = t.cells((.030, .055), 1, 9, wu, wv); plate = step(.10, .32, t.noise((.16, .26), 4, .55, seed=10)); gap = step(.0050, .0008, ce * .03); rough_ = .0045 * plate * (.6 + .5 * q.random(cid.max() + 1).astype(F)[cid] - 1.3 * gap + .25 * t.noise(.012, 4, .65, seed=11)); t.H = (H + rough_).astype(F)
paper = mix(lin('#d9d3c6'), lin('#c3b39d'), np.clip(.4 + .22 * tone + .5 * t.noise((.3, .02), 4, .6, seed=12), 0, 1)); fresh = step(1.6, .3, sheet.astype(F)); paper = mix(paper, lin('#b98a68'), .55 * fresh)
c = mix(paper, lin('#4a3d34'), .85 * pore); c = mix(c, lin('#e9e4d8'), .45 * lift); black = mix(lin('#3b342e'), lin('#6b6157'), np.clip(.5 + .7 * t.noise(.014, 4, .6, seed=13), 0, 1)); c = mix(c, black, plate); c = mix(c, lin('#1e1a18'), .8 * plate * gap)
moss = step(.28, .45, t.noise(.09, 5, .62, seed=14)); c = mix(c, lin('#8f9479'), .55 * moss)
t.save(c, np.clip(.60 + .28 * plate + .12 * moss + .05 * t.noise(.02, 3, seed=15) - .08 * lift, .35, .97), ao=t.sky(.02, 16), quality=(80, 60), note='birch bark, peeling; v runs up the trunk')
