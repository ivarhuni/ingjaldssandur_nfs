"""What the stones of a Westfjords road, slope and shore are made of, and how a stone is painted once it lies there."""
import numpy as np
from tray import lin, mix, step, noise

basalt = [('#4b4845', 6), ('#5a5652', 7), ('#676260', 5), ('#5f574c', 5), ('#6f665a', 3), ('#7b7670', 2), ('#3b3937', 4)]
rust = [('#66463b', 5), ('#75503f', 3), ('#573b34', 4), ('#7f5d49', 1)]
pale = [('#968e82', 3), ('#a39d92', 1), ('#8b8c87', 2)]


def pick(r, count, palette, spread=.10):
    """count colours out of [(hex, weight)], each a little lighter or darker than its neighbour of the same kind."""
    c = np.array([lin(h) for h, _ in palette]); w = np.array([k for _, k in palette], float)
    out = c[r.choice(len(c), count, p=w / w.sum())] * np.exp(r.normal(0, spread, (count, 1))) * np.exp(r.normal(0, spread * .13, (count, 3)))
    return out.astype(np.float32)


def paint(tray, first, colours, speckle=.16, seed=50):
    """Colour per pixel for the stones from number first on: its own base, mineral grain that differs from stone to stone,
    paler broken edges and a darker, damp hollow. Pixels of anything else come back as zeros, with the mask."""
    n = tray.n; id = tray.id - first; on = (id >= 0) & (id < len(colours)); k = np.where(on, id, 0)
    r = np.random.default_rng(seed); off = r.random((len(colours), 2), dtype=np.float32)
    u = (np.arange(n, dtype=np.float32) + .5) / n
    uu = u[None, :] + off[k, 0]; vv = u[:, None] + off[k, 1]
    fine = noise(n, max(4, int(tray.size / .0022)), 2, .7, seed + 1, u=uu, v=vv); broad = noise(n, max(4, int(tray.size / .016)), 3, .55, seed + 2, u=uu, v=vv)
    c = colours[k] * (1 + speckle * (1.5 * fine + .9 * broad))[..., None]
    light = step(.42, .62, fine) * r.random(len(colours), dtype=np.float32)[k] ** 3
    c = mix(c, np.float32([.42, .40, .36]), .55 * light)
    return np.where(on[..., None], np.clip(c, .004, .95), 0).astype(np.float32), on


def edges(tray, metres=.0012):
    """How much a point stands out over (above 0) or lies below (under 0) its close surroundings, about -1..1."""
    d = tray.H - tray.blur(tray.H, metres); return np.clip(d / (metres * .35), -1, 1)
