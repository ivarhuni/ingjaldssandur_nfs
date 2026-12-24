"""Wind crust: sastrugi cut by a wind that blows along u, thin eroded ledges, ripples, and loose snow in the lee."""
import numpy as np
from tray import Tray, F, grid, lin, mix, step

t = Tray('snow', 8.0, 1024, 2 if '--quick' in __import__('sys').argv else 4, seed=83, spin=.06); r = t.r; u, v = grid(t.n); S = t.size
H = .045 * t.noise((3.2, 1.6), 3, .45, seed=1)
def fronts(period, tall, across, seed, share):
    """Drifts cut from the front: steep where the wind bites, running out behind. The front of each lies as far back as
    a noise says that changes fast across the wind, so it breaks up into long tongues with a point to the wind."""
    push = 1.9 * t.noise((period * 1.5, across), 3, .55, seed=seed) + .5 * t.noise((period * .5, across * .4), 3, .5, seed=seed + 1)
    f = (u * round(S / period) + push) % 1; size = step(share, share + .45, t.noise((period * 1.6, across * 2.2), 3, seed=seed + 2) * .9 + .15)
    return tall * size * step(0, .055, f) * np.clip(1 - f, 0, 1) ** 1.5
H = H + fronts(2.0, .050, .30, 10, -.02) + fronts(.9, .026, .13, 20, .0) + fronts(.42, .012, .06, 30, .0) + .010 * t.noise((.7, .09), 4, .6, seed=40, kind=1)
H = t.blur(H.astype(F), .0030); t.say('sastrugi')
# The crust is layered: where the wind has cut into it the layers stand out as fine ledges.
layer = .0085; w = (H + .010 * t.noise((.9, .35), 4, seed=4)) / layer; f = w - np.floor(w); ledge = (np.floor(w) + step(.45, .97, f)) * layer
slope = np.abs(np.roll(H, -2, 1) - np.roll(H, 2, 1)) / (4 * t.px); bare = step(.12, .5, t.noise((1.6, .8), 3, seed=9)) * step(.35, .05, slope)
H = H + (ledge - w * layer) * bare * .45
ripple = np.sin(2 * np.pi * (u * 88 + 1.4 * t.noise((1.1, .5), 3, seed=10) * 3)); calm = step(.12, .5, t.noise((1.3, .9), 3, seed=11)) * (1 - bare)
H += .0013 * (ripple - .35 * np.cos(2 * np.pi * (u * 176))) * calm
t.H = (H + .0030 * t.noise((.10, .030), 5, .62, seed=12) + .00075 * t.noise(.010, 3, .8, seed=13)).astype(F)
ao = t.sky(.35, 24); hollow = step(.004, -.012, t.H - t.blur(t.H, .10))
# Clean snow is nearly white; the hard crust is a little greyer and glazed, the hollows hold blue light.
colour = np.broadcast_to(lin('#f0f3f6'), t.H.shape + (3,)) * (1 + .012 * t.noise(.02, 4, .7, seed=14))[..., None]
colour = mix(colour, lin('#dfe7ef'), .55 * bare); colour = mix(colour, lin('#e3e8ee'), .5 * hollow)
grit = step(.60, .72, t.noise(.02, 2, seed=15)) * step(.1, .5, t.noise(1.4, 3, seed=16)); colour = mix(colour, lin('#a9a294'), .18 * grit)
rough = np.clip(.74 - .30 * bare + .08 * calm + .10 * t.noise(.05, 4, seed=17) + .06 * t.noise(.006, 1, seed=18), .3, .95)
t.save(colour, rough, ao=.25 + .75 * ao, quality=(84, 68), swatch='#efede8', note='wind crust with sastrugi, the wind blows along x')
