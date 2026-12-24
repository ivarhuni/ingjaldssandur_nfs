"""Make an animal's file for the game: python bake.py sheep public/animals/sheep.beast [--show folder]

Three copies: near, middle and far. NFC1, the length of a JSON header, the
header, then plain buffers (src/creatures/pack.ts reads them)."""
import sys, os, time, importlib
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..', 'blender', 'fleet')]
import numpy as np
from form import join
import importlib.util
spec = importlib.util.spec_from_file_location('fleet_bake', os.path.join(HERE, '..', 'blender', 'fleet', 'bake.py'))
fleet = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fleet)


def pack(f, m):
    low, size = m.P.min(0), np.maximum(np.ptp(m.P, axis=0), 1e-6)
    byte = lambda *a: np.round(np.clip(np.stack(a, 1), 0, 1) * 255).astype('u1')
    share = np.round(m.shares * 255)
    share[:, 0] += 255 - share.sum(1)
    order = lru(m.T)
    return {'triangles': len(m.T), 'index': f.put(order.ravel().astype('<u2' if len(m.P) < 65536 else '<u4')),
            'position': {**f.put(np.round((m.P - low) / size * 65535).astype('<u2')), 'low': [round(float(v), 6) for v in low], 'size': [round(float(v), 6) for v in size]},
            'normal': f.put(fleet.octa(m.N)),
            'joint': f.put(np.column_stack([m.bones, m.kind]).astype('u1')),
            'weight': f.put(np.column_stack([share, np.round(np.clip(m.open, 0, 1) * 255)]).astype('u1')),
            'mark': f.put(byte(m.t, m.u, m.seed, m.long)),
            'coat': f.put(byte(m.belly, m.face, m.legs, m.spot))}


def lru(T):
    return T


if __name__ == '__main__':
    name, path = sys.argv[1:3]
    t = time.time()
    beast = importlib.import_module(name)
    f = fleet.File()
    f.head['bones'] = [{'name': n, 'parent': beast.NAMES.index(p) if p else -1, 'at': [round(float(v), 5) for v in at]} for n, p, at in beast.BONES]
    f.head['measure'] = beast.MEASURE
    f.head['copies'] = []
    for level in range(3):
        m = beast.build(level)
        f.head['copies'].append(pack(f, m))
        print(name, 'copy', level, len(m.T), 'triangles', len(m.P), 'points', '%.0f s' % (time.time() - t))
        if '--show' in sys.argv:
            import show
            where = sys.argv[sys.argv.index('--show') + 1]
            os.makedirs(where, exist_ok=True)
            show.sheet(m, os.path.join(where, '%s-%d.png' % (name, level)), beast.MEASURE['tall'], getattr(beast, 'HEAD', None), getattr(beast, 'SCALE', 430))
    f.save(path)
    print(path, '%.2f MB' % (os.path.getsize(path) / 1e6))
