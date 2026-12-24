"""Make the farm buildings for the game: python bake.py public/farms/brekka.farm brekka brekka-garage ...

Three copies of each, with the light of the open sky and of the lamps baked into
every corner by Blender. The file is NFF1, the length of a JSON header, the
header, then plain buffers (read by src/farm-models.ts).
"""
import sys, os, json, subprocess, tempfile, time, importlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from kit import SURFACES

HERE = os.path.dirname(os.path.abspath(__file__))
BLENDER = os.environ.get('BLENDER', '/Applications/Blender.app/Contents/MacOS/Blender')
SPAN = 64.          # metres covered by a texture place


def collect():
    out = {}
    for f in sorted(os.listdir(HERE)):
        name = f[:-3]
        if f.endswith('.py') and name not in ('kit', 'parts', 'bake', 'light', 'view', 'sheets'):
            out.update(getattr(importlib.import_module(name), 'MODELS', {}))
    return out


def seen(ao, F, dark=.05):
    """A corner that is buried in another part gets no light at all, and would drag a dark
    veil over the faces round it. It takes the light of its neighbours instead."""
    ao, lost = ao.copy(), ao < dark
    E = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    E = np.vstack([E, E[:, ::-1]])
    for _ in range(12):
        ok = lost[E[:, 0]] & ~lost[E[:, 1]]
        if not ok.any():
            break
        total, count = np.zeros(len(ao)), np.zeros(len(ao))
        np.add.at(total, E[ok, 0], ao[E[ok, 1]]); np.add.at(count, E[ok, 0], 1)
        hit = count > 0
        ao[hit] = .8 * total[hit] / count[hit]
        lost &= ~hit
    return np.maximum(ao, dark)


def shine(meshes, work, samples):
    """Light for a list of (key, mesh, lamps, ground, reach). No samples: only the shapes, for a first look."""
    if not samples:
        for _, m, *_ in meshes:
            m['A'] = np.where(np.isnan(m['A']), np.clip(.62 + .3 * m['N'][:, 1] + .1 * np.minimum(m['P'][:, 1], 2), .3, 1), m['A'])
            m['G'] = np.zeros(len(m['P']))
        return
    a, b = os.path.join(work, 'in.npz'), os.path.join(work, 'out.npz')
    data = {}
    for k, m, lamps, ground, reach in meshes:
        for q in 'PNFS':
            data[f'{k}|{q}'] = m[q]
        data[f'{k}|L'] = np.array(lamps, float).reshape(-1, 4)
        data[f'{k}|G'] = np.array([ground, reach], float)
    np.savez(a, **data)
    r = subprocess.run([BLENDER, '-b', '--factory-startup', '-P', os.path.join(HERE, 'light.py'), '--', a, b, str(samples)], capture_output=True, text=True)
    if not os.path.exists(b):
        raise SystemExit(r.stdout[-3000:] + r.stderr[-2000:])
    got = np.load(b)
    for k, m, *_ in meshes:
        ao = got[f'{k}|A']
        ao = seen(ao, m['F'])
        m['A'] = np.where(np.isnan(m['A']), ao, m['A'])
        m['A'][m['S'] == SURFACES.index('lamp')] = 1.
        m['G'] = got[f'{k}|W']


class File:
    def __init__(self):
        self.head, self.body, self.at = {}, [], 0

    def put(self, a):
        a = np.ascontiguousarray(a)
        s = {'at': self.at, 'n': a.size, 'type': a.dtype.name}
        b = a.astype(a.dtype.newbyteorder('<')).tobytes()
        b += b'\0' * (-len(b) % 4)
        self.body.append(b)
        self.at += len(b)
        return s

    def save(self, path):
        h = json.dumps(self.head, separators=(',', ':')).encode()
        h += b' ' * (-len(h) % 4)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f:
            f.write(b'NFF1' + len(h).to_bytes(4, 'little') + h + b''.join(self.body))


def weld(m):
    """Corners that are the same in every way become one."""
    key = np.hstack([np.round(m['P'] * 2000), np.round(m['N'] * 60), np.round(m['UV'] * 500), np.round(m['T'] * 255), m['S'][:, None], np.round(m['K'] * 30)[:, None], np.round(m['W'] * 30)[:, None]]).astype(np.int64)
    _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
    order = np.argsort(first)
    rank = np.empty(len(order), int); rank[order] = np.arange(len(order))
    keep = first[order]
    out = {k: v[keep] for k, v in m.items() if k != 'F'}
    F = rank[back.ravel()][m['F']]
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    out['F'] = F
    return out


def pack(f, m):
    n = len(m['P'])
    low, size = m['P'].min(0), np.maximum(np.ptp(m['P'], axis=0), 1e-6)
    u8 = lambda a: np.round(np.clip(a, 0, 1) * 255).astype('u1')
    P = np.zeros((n, 4), '<u2')
    P[:, :3] = np.round((m['P'] - low) / size * 65535)
    N = np.zeros((n, 4), 'i1')
    N[:, :3] = np.round(m['N'] * 127)
    # A long wall may not leave the span of its texture; whole waves keep the iron in step.
    uv = m['UV'].copy()
    return {'low': [round(float(v), 5) for v in low], 'size': [round(float(v), 5) for v in size],
            'position': f.put(P), 'normal': f.put(N), 'uv': f.put(np.round(np.clip(uv / SPAN, -1, 1) * 32767).astype('<i2')),
            'tint': f.put(np.hstack([u8(m['T']), u8(m['A'])[:, None]])),
            'make': f.put(np.stack([m['S'].astype('u1'), u8(m['K']), u8(m['G']), u8(m['W'])], 1)),
            'index': f.put(m['F'].ravel().astype('<u2' if n < 65536 else '<u4'))}


def build(names, samples):
    models, jobs = collect(), []
    for name in names:
        for level in (0, 1, 2):
            made = models[name](level)
            if made is None:
                continue
            for group in sorted({p['group'] for p in made.parts}):
                mesh = weld(made.joined(group))
                jobs.append((name, level, group, mesh, made.lamps, getattr(made, 'ground', 0.), getattr(made, 'reach', 2.6)))
    return jobs


def main():
    path, names = sys.argv[1], [a for a in sys.argv[2:] if a[:2] != '--']
    samples = 0 if '--flat' in sys.argv else 16 if '--quick' in sys.argv else 128
    t, f = time.time(), File()
    every = collect()
    if not names:
        raise SystemExit('names: ' + ' '.join(every))
    if names == ['all']:
        names = list(every)
    jobs = build(names, 0)
    with tempfile.TemporaryDirectory() as work:
        shine([(f'{n}~{l}~{g}', m, lamps, ground, reach) for n, l, g, m, lamps, ground, reach in jobs], work, samples)
    f.head['span'] = SPAN
    f.head['models'] = {}
    for n, l, g, m, *_ in jobs:
        f.head['models'].setdefault(n, [{}, {}, {}])[l][g] = pack(f, m)
        print('%-22s copy %d %-5s %6d triangles %6d corners' % (n, l, g, len(m['F']), len(m['P'])))
    f.save(path)
    print(path, '%.2f MB' % (os.path.getsize(path) / 1e6), '%.0f s' % (time.time() - t))


if __name__ == '__main__':
    main()
