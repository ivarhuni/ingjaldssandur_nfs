"""A wall of stacked tyres seen from the side: eight high, 200 mm each, treads worn to different depths, brown dust in the
grooves. u runs round the stack, v is up."""
import sys
import numpy as np
from tray import Tray, F, grid, lin, mix, step

t = Tray('tyres', 1.6, 1024, 4 if '--quick' not in sys.argv else 2, seed=191, spin=0); r = t.r; u, v = grid(t.n); S = t.size
rows = 8; k = np.floor(v * rows).astype(int); f = v * rows - k; q = np.random.default_rng(3); get = lambda lo, hi: q.uniform(lo, hi, rows).astype(F)[k]
c = f * 2 - 1; a = np.abs(c); wide = get(.60, .70); H = .085 * (np.sqrt(np.clip(1 - np.clip((a - wide * .92) / (1.03 - wide * .92), 0, 1) ** 2, 0, 1)) - 1) + get(-.012, .012) - .004 * (c / wide) ** 2 * (a < wide)
s = u + q.random(rows).astype(F)[k]; kind = q.permutation(np.arange(rows) % 4)[k]; tread = step(wide + .02, wide - .03, a); m = 44; groove = np.zeros_like(H)
saw = lambda x, share: step(share, share * .55, np.abs((x % 1) - .5) * 2 * 1.0)
ribs = np.maximum(saw((c / wide + 1) * 2.0 + .5, .16), saw(s * m + .9 * np.abs(c) / wide * 1.6 + .10 * np.sin(c * 9), .17) * step(.12, .2, np.abs(c)))                                   # road tyre: long grooves, slanted sipes
chev = np.maximum(saw(s * 22 + np.abs(c) * 2.2 + np.where(c > 0, .5, 0), .38), step(.05, .02, np.abs(c)))                                                                            # mud tyre
block = np.maximum(saw((c / wide + 1) * 2.5, .20), saw(s * 36 + .5 * np.floor((c / wide + 1) * 2.5), .26)); zig = np.maximum(saw((c / wide + 1) * 1.5 + .16 * np.sin(s * 6.2832 * m), .15), saw(s * m * 2, .12) * (np.abs(((c / wide + 1) * 1.5) % 1 - .5) < .22))
groove = np.select([kind == 0, kind == 1, kind == 2], [ribs, chev, block], zig) * tread; left = get(.35, 1); H = H - groove * .0085 * left
wall = step(wide, wide + .06, a) * step(1., .93, a); rib = wall * (.0010 * np.cos(a * 160) + .0022 * step(.55, .62, np.cos((a - wide - .13) * 60))); wear = t.noise(.05, 4, seed=5) * tread
marks = step(.55, .7, t.noise((.012, .06), 2, seed=6)) * wall * step(.80, .77, a) * step(.70, .73, a); H = H + rib + .0010 * marks + .0005 * wear + .00016 * t.noise(.004, 3, .7, seed=7) - .02 * step(.05, 0, 1 - a)
t.H = H.astype(F); ao = t.sky(.05, 20); top = step(.1, .9, c) * wall
col = lin('#2a292a') * np.exp(.10 * t.noise(.2, 4, seed=8) + np.log(get(.8, 1.25)))[..., None]; polish = tread * (1 - groove); col = mix(col, lin('#3a3837'), .55 * polish)
dust = np.clip(.50 * groove + .55 * top + .22 * step(-.3, .6, t.noise(.3, 5, .6, seed=9)) + .25 * wall * step(.1, .5, t.noise((.05, .3), 4, seed=10)), 0, .85); col = mix(col, lin('#6e604c') * (1 + .2 * t.noise(.01, 3, seed=11))[..., None], dust * .8)
rough = np.clip(.66 - .10 * polish + .24 * dust + .05 * t.noise(.02, 3, seed=12), .4, .97)
t.save(col, rough, ao=ao, swatch='#34302d', quality=(78, 58), note='tyre wall, eight stacked tyres of 200 mm, u goes round; v is up')
