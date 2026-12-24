"""Grazed turf: short blades of several grasses, clover and lady's mantle, dead straw and moss at the root, on small tussocks."""
import numpy as np
from tray import Tray, F, lin, mix, step
from stone_colours import pick

t = Tray('turf', 2.0, 2048, 2, seed=41); r = t.r; S = t.size; many = 1 if t.n == 4096 else .5
soil = .020 * t.noise(.42, 3, seed=1) + .010 * t.noise(.13, 3, seed=2); t.H = (soil + .002 * t.noise(.012, 4, .6, seed=3)).astype(F)
bitten = t.noise(.7, 3, seed=4)                                             # sheep leave longer grass here, a lawn there
colours = []
def grass(tufts, per, length, width, lean, droop, palette, spread, z=0, tip=2.4, fold=.3, dry=.2, reach=.006):
    tufts = int(tufts * many ** .5) if t.n < 4096 else tufts
    root = r.uniform(0, S, (tufts, 2)); want = .55 + .45 * np.clip(t.at(bitten, root) * 1.6, -1, 1); base = pick(r, tufts, palette, spread)
    k = np.repeat(np.arange(tufts), per); n = len(k); turn = r.uniform(0, 6.283, n); way = r.uniform(0, 6.283, tufts)[k]
    at = root[k] + r.normal(0, reach, (n, 2)); ln = r.uniform(*length, n) * (.55 + .75 * want[k]) * np.exp(r.normal(0, .18, n))
    t.blades(at, t.at(soil, at) + z, np.where(r.random(n) < .45, way + r.normal(0, .5, n), turn), ln, np.abs(r.normal(*lean, n)), np.abs(r.normal(*droop, n)), r.uniform(*width, n), fold=fold, tip=tip, curl=r.normal(0, .35, n), roll=r.normal(0, .5, n))
    c = base[k] * np.exp(r.normal(0, .12, (n, 1))); old = r.random(n) < dry * .5; c[old] = pick(r, old.sum(), straw, .16); colours.append(c)
green = [('#667f3d', 5), ('#748944', 4), ('#5a7537', 4), ('#83924c', 2)]; lush = [('#4a6a31', 4), ('#567a38', 3), ('#41602d', 3)]; yellow = [('#8b8f4d', 3), ('#7c8443', 3), ('#9a9658', 2)]
straw = [('#9c8c60', 4), ('#857449', 3), ('#b0a274', 2), ('#6d5b3b', 2)]
grass(26000, 3, (.012, .035), (.0009, .002), (1.35, .15), (.1, .1), straw, .2, z=.001, dry=0, tip=6); t.say('thatch')       # dead grass that lies flat
grass(30000, 4, (.008, .018), (.0008, .0014), (.7, .4), (.3, .2), [('#6e7a35', 3), ('#5c6b2e', 3), ('#80863f', 1)], .15, z=-.002, dry=0); t.say('moss')
grass(26000, 6, (.022, .046), (.0013, .0026), (.75, .35), (.45, .25), green, .16); t.say('bent and fescue')
grass(7000, 6, (.026, .055), (.0022, .0040), (.8, .3), (.45, .2), lush, .14, reach=.004); t.say('meadow grass')
grass(5000, 5, (.025, .05), (.0012, .0022), (.7, .3), (.5, .2), yellow, .14)
def leaves(plants, parts, stalk, size, wide, palette, seed):
    """Small round leaves on stalks: each a short, very wide blade."""
    q = r.uniform(0, S, (int(plants * 1.7), 2)); q = q[t.at(t.noise(.45, 3, seed=seed), q) > .06]; p = len(q); base = pick(r, p, palette, .12); k = np.repeat(np.arange(p), parts); n = len(k)
    a = r.uniform(0, 6.283, p)[k] + np.tile(np.arange(parts), p) * 6.283 / parts + r.normal(0, .1, n); s = r.uniform(*size, p)[k]; h = r.uniform(*stalk, p)
    t.blades(q[k], (t.at(soil, q) + h)[k], a, s, r.normal(1.28, .14, n), .18, s * wide, fold=.10, tip=3.2, base=.22, segments=6); colours.append(base[k] * np.exp(r.normal(0, .06, (n, 1))))
leaves(1150, 3, (.012, .030), (.007, .012), .95, [('#53713a', 3), ('#476433', 3), ('#5f7b41', 1)], 21)
leaves(420, 5, (.004, .014), (.010, .018), .42, [('#5b7440', 3), ('#4e6839', 2)], 22); t.say('clover')
colours = np.concatenate(colours); on = t.id >= 0; k = np.maximum(t.id, 0); along, across, bx, by = (t.A[..., i] for i in range(4))
c = colours[k] * (1 + .10 * np.cos(across * 9))[..., None] * (1 + .16 * t.noise(.004, 3, seed=6))[..., None]                 # veins
c = mix(c, lin('#8f8a55'), .5 * step(.35, 0, along) * .6); c = mix(c, lin('#a59a62'), .55 * step(.86, 1, along) * (np.sin(k * 12.9898) * .5 + .5))    # pale foot, dry tip
patch = t.noise(.5, 4, seed=7)[..., None]; c = c * (1 + .16 * patch * np.array([1.2, .5, .3], F))
colour = np.where(on[..., None], c, lin('#3d3023') * (1 + .3 * t.noise(.01, 4, seed=8))[..., None])
ao = t.sky(.045, 16); hx, hy = t.normal(t.blur(t.H, .006), .8)
nx = np.where(on, .62 * bx + .5 * hx, hx); ny = np.where(on, .62 * by + .5 * hy, hy); l = np.maximum(1, np.sqrt(nx * nx + ny * ny) / .93); nx /= l; ny /= l
colour = colour * (.86 + .14 * step(.02, .7, ao))[..., None]
rough = np.clip(.62 + .16 * (1 - ao) + .06 * t.noise(.01, 2, seed=9) + .3 * ~on, .5, .98)
t.save(colour, rough, ao=.15 + .85 * ao, normal=(nx, ny), swatch='#82994a', note='turf grazed short, with clover, moss and dead straw')
