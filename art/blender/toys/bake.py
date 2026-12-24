"""Make the toys for the game: zsh $T/bake.zsh roughtoys py art/blender/toys/bake.py public/toys/heath.toys [names] [--flat | --quick]

Three copies of each, with the open sky baked into every corner by Blender. The
file is NFT1, the length of a JSON header, the header, then plain buffers (read
by src/toy-models.ts). Names that are given are made again, the rest is kept.
"""
import sys, os, json, subprocess, tempfile, time, importlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from kit import SURFACES

HERE = os.path.dirname(os.path.abspath(__file__))
BLENDER = os.environ.get('BLENDER', '/Applications/Blender.app/Contents/MacOS/Blender')
SPAN = 16.          # metres covered by a texture place


def collect():
    out, homes = {}, {}
    for f in sorted(os.listdir(HERE)):
        if f.startswith('toys_') and f.endswith('.py'):
            mod = importlib.import_module(f[:-3])
            out.update(mod.MODELS)
            homes.update(mod.HOMES)
    return out, homes


def seen(ao, F, dark=.05):
    """A corner that is buried in another part takes the light of its neighbours."""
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


def shine(jobs, samples):
    if not samples:
        for _, m, *_ in jobs:
            m['A'] = np.where(np.isnan(m['A']), np.clip(.72 + .25 * m['N'][:, 1], .3, 1), m['A'])
        return
    with tempfile.TemporaryDirectory() as work:
        a, b = os.path.join(work, 'in.npz'), os.path.join(work, 'out.npz')
        data = {}
        for k, m, ground, reach in jobs:
            for q in 'PNF':
                data[f'{k}|{q}'] = m[q]
            data[f'{k}|S'] = np.zeros(len(m['P']), int)
            data[f'{k}|L'] = np.zeros((0, 4))
            data[f'{k}|G'] = np.array([ground, reach], float)
        np.savez(a, **data)
        r = subprocess.run([BLENDER, '-b', '--factory-startup', '-P', os.path.join(HERE, 'light.py'), '--', a, b, str(samples)], capture_output=True, text=True)
        if not os.path.exists(b):
            raise SystemExit(r.stdout[-3000:] + r.stderr[-2000:])
        got = np.load(b)
        for k, m, *_ in jobs:
            m['A'] = np.where(np.isnan(m['A']), seen(got[f'{k}|A'], m['F']), m['A'])
            m['A'][m['S'] == SURFACES.index('lamp')] = 1.


def weld(m):
    key = np.hstack([np.round(m['P'] * 4000), np.round(m['N'] * 60), np.round(m['UV'] * 500), np.round(m['T'] * 255), m['S'][:, None], np.round(m['K'] * 60)[:, None], np.round(m['W'] * 30)[:, None]]).astype(np.int64)
    _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
    order = np.argsort(first)
    rank = np.empty(len(order), int); rank[order] = np.arange(len(order))
    keep = first[order]
    out = {k: v[keep] for k, v in m.items() if k != 'F'}
    F = rank[back.ravel()][m['F']]
    out['F'] = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    return out


class File:
    def __init__(self, path):
        self.head, self.body, self.at, self.old = {}, [], 0, None
        if os.path.exists(path):
            with open(path, 'rb') as f:
                b = f.read()
            n = int.from_bytes(b[4:8], 'little')
            self.old = (json.loads(b[8:8 + n]), b[8 + n:])

    def put(self, a):
        a = np.ascontiguousarray(a)
        return self.raw(a.astype(a.dtype.newbyteorder('<')).tobytes(), a.size, a.dtype.name)

    def raw(self, b, n, kind):
        s = {'at': self.at, 'n': int(n), 'type': kind}
        b += b'\0' * (-len(b) % 4)
        self.body.append(b)
        self.at += len(b)
        return s

    def keep(self, entry):
        out = dict(entry)
        for k, s in entry.items():
            if isinstance(s, dict):
                size = np.dtype(s['type']).itemsize * s['n']
                out[k] = self.raw(self.old[1][s['at']:s['at'] + size], s['n'], s['type'])
        return out

    def save(self, path):
        h = json.dumps(self.head, separators=(',', ':')).encode()
        h += b' ' * (-len(h) % 4)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f:
            f.write(b'NFT1' + len(h).to_bytes(4, 'little') + h + b''.join(self.body))


def pack(f, m):
    n = len(m['P'])
    low, size = m['P'].min(0), np.maximum(np.ptp(m['P'], axis=0), 1e-6)
    u8 = lambda a: np.round(np.clip(a, 0, 1) * 255).astype('u1')
    P = np.zeros((n, 4), '<u2')
    P[:, :3] = np.round((m['P'] - low) / size * 65535)
    N = np.zeros((n, 4), 'i1')
    N[:, :3] = np.round(m['N'] * 127)
    uv = m['UV'] - np.round(m['UV'].mean(0))
    if n >= 65536:
        raise SystemExit('too many corners')
    return {'low': [round(float(v), 5) for v in low], 'size': [round(float(v), 5) for v in size],
            'position': f.put(P), 'normal': f.put(N), 'uv': f.put(np.round(np.clip(uv / SPAN, -1, 1) * 32767).astype('<i2')),
            'tint': f.put(np.hstack([u8(m['T']), u8(m['A'])[:, None]])),
            'make': f.put(np.stack([m['S'].astype('u1'), u8(m['K']), u8(m['W']), np.zeros(n, 'u1')], 1)),
            'index': f.put(m['F'].ravel().astype('<u2'))}


def main():
    path, names = sys.argv[1], [b for a in sys.argv[2:] if a[:2] != '--' for b in a.split(',') if b]
    samples = 0 if '--flat' in sys.argv else 24 if '--quick' in sys.argv else 160
    t = time.time()
    models, homes = collect()
    f = File(path)
    want = [n for n in models if not names or any(n.startswith(a) for a in names)] or sys.exit('names: ' + ' '.join(models))
    jobs = []
    for n in want:
        for level in (0, 1, 2):
            made = models[n](level)
            if made is None or not made.parts:
                continue
            jobs.append((f'{n}~{level}', weld(made.joined()), getattr(made, 'ground', 0.), getattr(made, 'reach', 1.)))
    shine(jobs, samples)
    f.head = {'span': SPAN, 'surfaces': SURFACES, 'models': {}}
    new = {k: m for k, m, *_ in jobs}
    for n in models:
        got = {'home': (homes.get(n) or [0, 0, 0]) , 'copies': []}
        for level in (0, 1, 2):
            if f'{n}~{level}' in new:
                m = new[f'{n}~{level}']
                got['copies'].append(pack(f, m))
                if not n.startswith('gate-') or level == 0:
                    print('%-20s copy %d %6d triangles %6d corners' % (n, level, len(m['F']), len(m['P'])))
            elif n not in want and f.old and n in f.old[0]['models'] and level < len(f.old[0]['models'][n]['copies']):
                got['copies'].append(f.keep(f.old[0]['models'][n]['copies'][level]))
        if got['copies']:
            f.head['models'][n] = got
    f.save(path)
    print(path, '%.2f MB' % (os.path.getsize(path) / 1e6), '%.0f s' % (time.time() - t))


if __name__ == '__main__':
    main()
