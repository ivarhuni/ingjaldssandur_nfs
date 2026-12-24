"""Look for holes: blender -b -P gaps.py -- car.npz [step in mm]

Rays come in from six sides and from above the corners. Where the first thing
they meet is the lining behind the panels, or the back of a panel, there is a
gap. Prints where the gaps are, largest first."""
import bpy, sys, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

args = sys.argv[sys.argv.index('--') + 1:]
step = float(args[1]) / 1000 if len(args) > 1 else .006
data = np.load(args[0])
V, F, owner, names = [], [], [], []
at = 0
for k in data.files:
    if not k.endswith('|P'):
        continue
    i, label, mat, _ = k.split('|')
    if 'look' in label or label.startswith('tyre'):
        continue
    P, T = data[k], data[k[:-1] + 'F']
    for s in ((1,) if 'whole' in label else (1, -1)):
        V.append(P * [s, 1, 1]); F.append((T if s > 0 else T[:, ::-1]) + at); at += len(P)
        owner += [len(names)] * len(T)
        names.append((label, mat))
V, F = np.vstack(V), np.vstack(F)
tree = BVHTree.FromPolygons(V.tolist(), F.tolist(), all_triangles=True)
hidden = ('backing', 'liner', 'under')
found = {}


def shoot(view, O, D):
    d = Vector(D)
    for o in O:
        hit, n, f, _ = tree.ray_cast(Vector(o), d)
        if hit is None:
            continue
        label, mat = names[owner[f]]
        # The far side of the car, seen through the glass, does not count.
        if label in hidden[:1] or (n.dot(d) > .15 and mat in ('side', 'top', 'paint', 'gloss')):
            cell = tuple(np.round(np.array(hit) / .04).astype(int))
            found.setdefault((view, label, 'back' if n.dot(d) > 0 else 'lining'), {}).setdefault(cell, []).append(tuple(hit))


def net(a, b):
    u, v = np.arange(a[0], a[1], step), np.arange(b[0], b[1], step)
    return np.stack(np.meshgrid(u, v, indexing='ij'), -1).reshape(-1, 2)


g = net((-2.2, 2.25), (.20, 1.47))
shoot('side', np.stack([np.full(len(g), 2.), g[:, 1], g[:, 0]], 1), (-1, 0, 0))
g = net((0, .95), (-2.2, 2.25))
shoot('top', np.stack([g[:, 0], np.full(len(g), 2.5), g[:, 1]], 1), (0, -1, 0))
g = net((0, .92), (.20, 1.46))
shoot('front', np.stack([g[:, 0], g[:, 1], np.full(len(g), -3.)], 1), (0, 0, 1))
shoot('rear', np.stack([g[:, 0], g[:, 1], np.full(len(g), 3.)], 1), (0, 0, -1))
for name, z in (('corner f', -1), ('corner r', 1)):
    d = np.array([-.62, -.42, -z * .66]); d /= np.linalg.norm(d)
    u = np.cross(d, [0, 1, 0]); u /= np.linalg.norm(u); w = np.cross(u, d)
    g = net((-1.9, 1.9), (-1.1, 1.1))
    shoot(name, np.array([.45, .8, z * .9]) - d * 3 + g[:, :1] * u + g[:, 1:] * w, d)
rows = []
for (view, label, kind), cells in found.items():
    for c, pts in cells.items():
        rows.append((len(pts), view, label, kind, np.mean(pts, 0).round(3).tolist()))
rows.sort(key=lambda r: -r[0])
print('GAPS %d places, %d rays' % (len(rows), sum(r[0] for r in rows)))
for r in rows[:60]:
    print('  %4d %-9s %-12s %-7s %s' % r)
