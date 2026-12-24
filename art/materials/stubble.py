"""A hayfield after the mower: rows of cut stalks with pale ends, new grass coming up between them, loose hay the rake has missed."""
import numpy as np
from tray import Tray, F, grid, lin, mix, step
from stone_colours import pick

t = Tray('stubble', 2.0, 1024, 4, seed=241); r = t.r; S = t.size; q = 1 if t.n == 4096 else .4; w = lambda s, m, o=3: t.noise(m, o, seed=s)
soil = (.018 * w(1, .5, 3) + .007 * w(2, .12, 3)).astype(F); t.H = (soil + .002 * w(3, .012, 4)).astype(F); thick = w(4, .4, 4); colours = []
def grass(tufts, per, length, width, lean, droop, palette, spread, reach=.007, tip=2.4, z=0, fold=.3, grow=0, segments=5, curl=.35):
    p = r.uniform(0, S, (int(tufts * q), 2)); p = p[t.at(thick, p) * grow + r.random(len(p)) * .5 > .0] if grow else p; k = np.repeat(np.arange(len(p)), per); n = len(k); at = p[k] + r.normal(0, reach, (n, 2)); way = r.uniform(0, 6.283, len(p))[k]
    t.blades(at, t.at(soil, at) + z, np.where(r.random(n) < .4, way + r.normal(0, .5, n), r.uniform(0, 6.283, n)), r.uniform(*length, n), np.abs(r.normal(*lean, n)), np.abs(r.normal(*droop, n)), r.uniform(*width, n), fold=fold, tip=tip, segments=segments, curl=r.normal(0, curl, n), roll=r.normal(0, .5, n)); first = t.count - n
    colours.append(pick(r, len(p), palette, spread)[k] * np.exp(r.normal(0, .12, (n, 1)))); return first
straw = [('#b7aa6e', 5), ('#a5965c', 4), ('#c8bd86', 3), ('#8f7f4e', 2)]; fresh = [('#84953f', 5), ('#93a24a', 4), ('#728338', 3)]
grass(24000, 4, (.015, .04), (.0010, .0022), (1.4, .12), (.05, .05), [('#8b7a4c', 4), ('#76663f', 3), ('#9c8c5a', 2)], .18, tip=6, z=.001); t.say('mulch')
grass(17000, 6, (.020, .046), (.0014, .0028), (.65, .3), (.4, .2), fresh, .14, grow=1.6); t.say('new grass')
stalk = grass(21000, 8, (.022, .042), (.0018, .0036), (.36, .2), (.04, .04), [('#aaa25c', 5), ('#9d9a52', 3), ('#b9ad6c', 3)], .12, tip=0, fold=-.3, segments=3, curl=.1); stub = t.count; t.say('stubble')       # cut straight across: no point
grass(2600, 1, (.05, .17), (.0014, .0034), (1.53, .04), (.02, .02), straw, .14, tip=8, z=.024, fold=-.3, segments=6, curl=.16); grass(120, 22, (.05, .15), (.0013, .0030), (1.5, .07), (.03, .03), straw, .14, reach=.03, tip=8, z=.028, fold=-.3, segments=6, curl=.25); t.say('loose hay')
colours = np.concatenate(colours); on = t.id >= 0; k = np.maximum(t.id, 0); along, across, bx, by = (t.A[..., i] for i in range(4)); cut = (k >= stalk) & (k < stub) & on
c = colours[k] * (1 + .10 * np.cos(across * 9))[..., None]; c = mix(c, lin('#d3c994'), .75 * cut * step(.72, .95, along)); c = np.where(on[..., None], c, lin('#4c3d29')) * (1 + .15 * w(5, .4, 4))[..., None]
ao = t.sky(.045, 16); hx, hy = t.normal(t.blur(t.H, .005), .85); nx = np.where(on, .6 * bx + .5 * hx, hx); ny = np.where(on, .6 * by + .5 * hy, hy); l = np.maximum(1, np.hypot(nx, ny) / .93); c = c * (.86 + .14 * step(.02, .7, ao))[..., None]
rough = np.clip(.66 + .14 * (1 - ao) + .25 * ~on, .5, .97)
t.save(c, rough, ao=.14 + .86 * ao, normal=(nx / l, ny / l), swatch='#a8a85a', quality=(84, 68), note='cut hayfield: stubble with pale ends, new grass, loose hay')
