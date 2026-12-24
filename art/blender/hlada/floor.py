"""The floor of the workshop: concrete that sixty years of boots have polished.

py floor.py <folder>    writes floor-colour.png and floor-form.png (slope, slope, roughness).
The first row lies at the big door (z = -HZ), the first column at x = -HX.
"""
import math
import sys
import numpy as np
from tiles import field, lay, save, smooth, srgb, c, scratches

HX, HZ = 6.6, 11.
W, H = 1536, 2560
folder = sys.argv[1]
f = lambda seed, *a, **k: field(seed, *a, n=H, **k)[:, :W]
z, x = np.meshgrid((np.arange(H) + .5) / H * 2 * HZ - HZ, (np.arange(W) + .5) / W * 2 * HX - HX, indexing='ij')
px = 2 * HX / W
g = np.random.default_rng(1964)
r = np.hypot(x, z)

fine = f(1, .8, low=60)
mid = f(2, 1.6, low=6, high=300)
soft = f(3, 2.3, high=14)
swirl = f(4, 2., (1., .35), low=3, high=120)

# Where people and wheels go it is dark and smooth. Along the walls it stays pale and dusty.
lane = np.exp(-(x / 1.5) ** 2)
walk = np.clip(np.exp(-((x - 4.6) / .9) ** 2) * smooth(3, -1, z) + np.exp(-((x + 4.7) / .8) ** 2) * smooth(1.5, -1, z) + lane * .8 + np.exp(-(r / 3.4) ** 4) * .7, 0, 1)
edge = np.minimum(np.minimum(HX - np.abs(x), z + HZ), HZ - z)
dusty = smooth(1.15, .1, edge + .25 * mid * .4)
polish = np.clip(walk * (.75 + .25 * soft) - dusty * .6 + .14 * mid, 0, 1)

col = np.broadcast_to(c(.255, .245, .228), (H, W, 3)) * (1 + .10 * soft + .075 * mid + .05 * fine + .05 * swirl)[..., None]
col = lay(col, c(.115, .110, .103), polish * .62)
col = lay(col, c(.36, .335, .295), dusty * .5)
rough = .62 - .34 * polish + .20 * dusty + .05 * mid + .03 * fine

# Sand and small stones show where the skin has worn away.
sand = f(8, .6, low=200)
speck = smooth(1.1, 2.0, np.abs(sand)) * smooth(.7, 1.9, mid + .7 * soft)
col = lay(col, (c(.20, .19, .18)[None, None] * (1 + .8 * np.sign(sand))[..., None]), speck * .55)

# Joints cut with a saw, their edges chipped, and the cracks that came anyway.
joint = np.full((H, W), 9.)
for at in (-3.3, 3.3):
    joint = np.minimum(joint, np.abs(x - at))
for at in np.arange(-8.25, 9, 2.75):
    joint = np.minimum(joint, np.abs(z - at))
off = r < 2.86
joint[off] = 9
chip = .0042 + .010 * np.clip(mid - .9, 0, 2) + .001 * fine
slot = smooth(chip + .004, chip, joint)
grime = np.exp(-joint / .05) * .4
crack = np.abs(f(10, 2.5, high=60))
crack = smooth(.014, .003, crack) * smooth(.7, 1.5, f(11, 2.4, high=5)) * ~off
col = lay(col, c(.045, .042, .04), np.clip(slot + crack * .8 + grime, 0, 1))
rough = rough + .3 * slot + .2 * crack

# Rubber: two tracks from the door to the table and the arcs of those who were in a hurry.
tread = np.zeros((H, W))


def track(path, wide, dark):
    """Lays a band along a path of (x, z)."""
    global tread
    q = np.array(path)
    best = np.full((H, W), 9.)
    for (ax, az), (bx, bz) in zip(q[:-1], q[1:]):
        lo = np.array([min(ax, bx), min(az, bz)]) - wide
        hi = np.array([max(ax, bx), max(az, bz)]) + wide
        i0, i1 = int(np.clip((lo[0] + HX) / px, 0, W)), int(np.clip((hi[0] + HX) / px + 1, 0, W))
        j0, j1 = int(np.clip((lo[1] + HZ) / px, 0, H)), int(np.clip((hi[1] + HZ) / px + 1, 0, H))
        if i1 <= i0 or j1 <= j0:
            continue
        X, Z = x[j0:j1, i0:i1], z[j0:j1, i0:i1]
        d = np.array([bx - ax, bz - az])
        t = np.clip(((X - ax) * d[0] + (Z - az) * d[1]) / (d @ d), 0, 1)
        e = np.hypot(X - ax - t * d[0], Z - az - t * d[1])
        best[j0:j1, i0:i1] = np.minimum(best[j0:j1, i0:i1], e)
    m = smooth(wide / 2, wide / 2 - .025, best) * dark
    ribs = .78 + .22 * smooth(-.3, .5, np.sin(best / wide * 2 * np.pi * 3.2))
    tread = np.maximum(tread, m * ribs)


t = np.linspace(-HZ, -1.2, 30)
for k in range(5):
    lean_ = g.normal(0, .10)
    for s in (-1, 1):
        track([(s * .76 + lean_ + .05 * math.sin(a * .8 + k) + lean_ * .04 * a, a) for a in t], .20, g.uniform(.10, .26))
for s in (-1, 1):
    a = np.linspace(0, 1.15, 24)
    track([(3.9 * math.cos(v) - 3.4 + s * .74 * math.cos(v), -2.4 - 4.6 * math.sin(v) + s * .4 * math.sin(v) + 7.6) for v in a], .21, .34)
    track([(s * .76 - .2, v) for v in np.linspace(1.5, HZ, 12)], .20, .20)
# Mud and wet that came in with them, close to the door.
wear = np.clip(.55 + .30 * mid + .22 * soft + .1 * fine, 0, 1.2)
col = lay(col, c(.030, .029, .030), np.clip(tread * wear * 1.5, 0, .85))
rough = rough - .06 * tread
mud = np.clip(smooth(-7.0, -10.8, z) * (.42 + .35 * mid + .30 * soft + .15 * fine) * (.35 + .65 * np.exp(-(x / 2.3) ** 4)), 0, 1)
col = lay(col, c(.15, .115, .080), mud * .75)
wet = smooth(.55, 1.15, soft + .5 * mid + 1.35 * smooth(-7.3, -10.6, z) * np.exp(-(x / 2.4) ** 4))
wet = wet * smooth(-5.6, -8.5, z)
col = col * (1 - .42 * wet)[..., None]
rough = rough * (1 - .80 * wet) + .06 * wet
grit = smooth(1.5, 2.3, f(12, .5, low=240)) * smooth(-7.6, -10.9, z) * smooth(-.2, 1., fine + soft * .5)
col = lay(col, c(.24, .21, .18), grit * .8)

# Oil, old and new.
oil = np.zeros((H, W))
ring_ = np.zeros((H, W))
for cx, cz, R, dark in ((4.4, -1.1, .55, .9), (4.7, -2.4, .3, .7), (-4.9, -3.5, .45, .8), (.35, 4.4, .38, .75), (-1.9, 5.2, .26, .6), (3.2, 3.3, .3, .6), (1.7, -4.4, .22, .6),
                        (-5.2, .6, .35, .8), (5.5, 8.0, .5, .8), (-2.6, -6.4, .28, .55), (4.9, -5.2, .34, .5)):
    e = np.hypot(x - cx, (z - cz) * g.uniform(.8, 1.25)) + R * (.17 * mid + .20 * soft)
    oil = np.maximum(oil, smooth(R, R * .45, e) * dark)
    ring_ = np.maximum(ring_, np.exp(-((e - R) / .025) ** 2) * dark * .5)
for _ in range(260):
    if g.random() < .6:
        cx, cz = g.normal(0, .55), g.normal(-.4, 1.0)
    else:
        cx, cz = g.uniform(-5.5, 5.5), g.uniform(-8, 9)
    R = g.uniform(.008, .035)
    i, j = int((cx + HX) / px), int((cz + HZ) / px)
    k = int(R / px) + 3
    if k < i < W - k and k < j < H - k:
        s_ = np.s_[j - k:j + k + 1, i - k:i + k + 1]
        oil[s_] = np.maximum(oil[s_], smooth(R, R * .6, np.hypot(x[s_] - cx, z[s_] - cz)) * g.uniform(.4, .9))
col = lay(col, c(.028, .024, .020), np.clip(oil * .82 + ring_ * .4, 0, 1))
rough = rough * (1 - .55 * oil) + .13 * oil

# Paint: the bay, worn off where wheels crossed it, and a spill of tractor red.
line = smooth(.045, .038, np.abs(np.abs(x) - 2.95)) * (np.abs(z) < 5.2) * ~off
line = np.maximum(line, smooth(.045, .038, np.abs(np.abs(z) - 5.2)) * (np.abs(x) < 2.99) * (np.abs(x) > 1.35))
left = smooth(-.35, .35, .35 + .55 * mid + .5 * fine - 1.0 * walk * .6 - .5 * soft)
col = lay(col, c(.50, .37, .085), line * left * .72)
drops = np.zeros((H, W))
for _ in range(38):
    a, d = g.uniform(0, 6.3), abs(g.normal(0, .28))
    cx, cz, R = 3.95 + d * math.cos(a), -6.4 + d * math.sin(a), g.uniform(.006, .05) * math.exp(-d * 2)
    drops = np.maximum(drops, smooth(R, R * .8, np.hypot(x - cx, z - cz)))
col = lay(col, c(.30, .022, .016), drops * .85)

# Chalk: a road somebody small drew for a small tractor, a sun and a house.
chalk = np.zeros((H, W))


def draw(path, wide=.016):
    global chalk
    q = np.array(path)
    for (ax, az), (bx, bz) in zip(q[:-1], q[1:]):
        i0, i1 = sorted((int((ax + HX) / px), int((bx + HX) / px)))
        j0, j1 = sorted((int((az + HZ) / px), int((bz + HZ) / px)))
        s_ = np.s_[max(0, j0 - 5):j1 + 6, max(0, i0 - 5):i1 + 6]
        d = np.array([bx - ax, bz - az])
        tt = np.clip(((x[s_] - ax) * d[0] + (z[s_] - az) * d[1]) / max(d @ d, 1e-9), 0, 1)
        e = np.hypot(x[s_] - ax - tt * d[0], z[s_] - az - tt * d[1])
        chalk[s_] = np.maximum(chalk[s_], smooth(wide * .62, wide * .30, e))


a = np.linspace(0, 2 * np.pi, 80)
cx, cz = 2.95, -6.55
wob = lambda v, k: 1 + .05 * np.sin(3 * v + k) + .03 * np.sin(7 * v + 2 * k)
draw([(cx + 1.05 * math.cos(v) * wob(v, 1), cz + .78 * math.sin(v) * wob(v, 2)) for v in a])
draw([(cx + .74 * math.cos(v) * wob(v, 1.2), cz + .47 * math.sin(v) * wob(v, 2.3)) for v in a])
for v in a[::4]:
    draw([(cx + .90 * math.cos(v + q) * wob(v, 1.1), cz + .63 * math.sin(v + q) * wob(v, 2.1)) for q in (0, .07)], .013)
draw([(cx + .16 * math.cos(v), cz + .02 + .16 * math.sin(v)) for v in a[::3]])
for v in np.linspace(0, 2 * np.pi, 9)[:-1]:
    draw([(cx + q * math.cos(v), cz + .02 + q * math.sin(v)) for q in (.20, .30)])
draw([(cx - .05, cz - .03), (cx - .05, cz + .0)], .02)
draw([(cx + .05, cz - .03), (cx + .05, cz + .0)], .02)
draw([(cx + .09 * math.cos(v), cz + .04 + .07 * math.sin(v)) for v in np.linspace(.3, np.pi - .3, 10)])
chalk = chalk * smooth(-1.2, .5, fine + .3 * mid) * .85
col = lay(col, c(.80, .79, .74), chalk * .72)
rough = rough + .25 * chalk + .06 * line

relief = .00020 * mid + .00006 * fine - .0035 * slot - .0012 * crack - .0006 * speck + .0009 * grit + .0004 * mud * mid
relief = relief * (1 - .85 * wet)
du = (np.roll(relief, -1, 1) - np.roll(relief, 1, 1)) / (2 * px)
dv = (np.roll(relief, -1, 0) - np.roll(relief, 1, 0)) / (2 * px)
form = np.stack([np.clip(-du * 2, -1, 1) * .5 + .5, np.clip(-dv * 2, -1, 1) * .5 + .5, np.clip(rough, .05, 1)], -1)
save(folder + '/floor-colour.png', srgb(col))
save(folder + '/floor-form.png', form)
print('mean', col.reshape(-1, 3).mean(0), 'rough', rough.mean())
