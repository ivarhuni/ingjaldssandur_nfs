"""Make a car's file for the game: python bake.py cx30 public/cars/cx30.car
or the one with all the wheels: python bake.py wheels public/cars/wheels.car

Three copies of it: the full one, a middle one and a plain one for a distance.
Parts that come with a kit or a wing carry its name (tune.py), so one file
holds every tune. The file is NFC1, the length of a JSON header, the header,
then plain buffers.
"""
import sys, os, json, subprocess, tempfile, time, importlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import mesh

HERE = os.path.dirname(os.path.abspath(__file__))
BLENDER = os.environ.get('BLENDER', '/Applications/Blender.app/Contents/MacOS/Blender')
# What the game calls the finishes (src/coachwork-body.ts).
FINISH = {'paint': 'paint', 'side': 'wrap', 'top': 'wrap', 'glass': 'glass', 'trim': 'trim', 'black': 'black', 'gloss': 'gloss', 'lens-dark': 'gloss', 'chrome': 'chrome',
          'dark': 'steel', 'accent': 'accent', 'lens': 'lens', 'red': 'red', 'orange': 'orange', 'light': 'light', 'lamp-red': 'tail', 'stop': 'stop', 'amber': 'amber', 'decal': 'decal', 'print': 'wrap'}


def livery(car, kind, m):
    """The wrap is one sheet for each side and one for the top (src/body-livery.ts)."""
    x, y, z = m.P.T
    u = np.clip((z + car.length / 2) / car.length, 0, 1)
    if kind == 'side':
        t = np.clip((y - .143) / (car.belt(z) - .143), .004, .988)
        px, py = 4 + 1528 * u, 388 + (1 - t) * 376
    else:
        half = np.where(z > -.3, .713, .86)
        px, py = 1792 + np.clip(x / half, -.99, .99) * 244, 5 + u * 1014
    return np.stack([px / 2048, 1 - py / 1024], 1)


def panes(label, m):
    """Glass that shows the cabin starts at u = 1 (src/cabin-glass.ts)."""
    a = m.P[:, 2] if 'pane' in label else m.P[:, 0]
    b = m.P[:, 1]
    lo, hi = (a.min(), a.max()) if 'pane' in label else (-np.abs(a).max(), np.abs(a).max())
    return np.stack([1 + (a - lo) / max(hi - lo, 1e-6), (b - b.min()) / max(np.ptp(b), 1e-6)], 1)


def build(name, level, fine):
    mod = importlib.import_module(name)
    mesh.lite(level)
    car = getattr(mod, {'cx30': 'CX30'}.get(name, name.upper()))()
    car.fine, car.level = fine, level
    skip = {'look'} | set(car.leave_out[level])
    parts = [p for p in car.build([n for n in car.names() if n not in skip])]
    out = []
    for label, mat, m in parts:
        if mat in ('side', 'top'):
            if not m.uv.any():       # a part may have chosen its own place on the sheet
                m.uv = livery(car, mat, m)
        elif mat == 'glass':
            m.uv = panes(label, m)
        elif mat not in ('decal', 'print'):      # these know their own place on the sheet
            m.uv = np.zeros((len(m.P), 2))
        out.append((label, mat, m))
    return car, out


def option(label):
    """The kit a part belongs to: '' always there, 'gt' with it, '-turbo' without."""
    return label.partition('@')[2]


def light(parts, work, samples):
    """Every kit is lit on the car it sits on; the car itself is lit without any."""
    kits = sorted({option(p[0]) for p in parts} - {''} - {o for o in map(lambda p: option(p[0]), parts) if o.startswith('-')})
    plain = [p for p in parts if option(p[0])[:1] in ('', '-')]
    with ThreadPoolExecutor(3) as pool:
        jobs = [pool.submit(shine, plain, plain, os.path.join(work, 'plain'), samples)]
        for k in kits:
            own = [p for p in parts if option(p[0]) == k]
            jobs.append(pool.submit(shine, [p for p in plain if option(p[0]) != '-' + k] + own, own, os.path.join(work, k), samples))
        for job in jobs:
            job.result()


def shine(parts, wanted, work, samples, ground=True):
    os.makedirs(work, exist_ok=True)
    a, b = os.path.join(work, 'in.npz'), os.path.join(work, 'out.npz')
    if os.path.exists(b):
        os.remove(b)
    # A sticker lies so close that it would put the paint under it in the dark.
    np.savez(a, **{f'{i}|{l}|{mat}|{k}': v for i, (l, mat, m) in enumerate(parts) if not l.startswith('sticker') for k, v in (('P', m.P), ('N', m.N), ('F', m.F))})
    r = subprocess.run([BLENDER, '-b', '--factory-startup', '-P', os.path.join(HERE, 'light.py'), '--', a, b, str(samples)] + ([] if ground else ['air']), capture_output=True, text=True)
    if not os.path.exists(b):
        raise SystemExit(r.stdout[-3000:] + r.stderr[-2000:])
    got, mine = np.load(b), {id(m) for _, _, m in wanted}
    for i, (l, mat, m) in enumerate(parts):
        if id(m) in mine:
            k = f'{i}|{l}|{mat}|A'
            m.ao = got[k] if k in got.files else np.ones(len(m.P))
            # Polished tips stand out into the open behind the car, further than the baked ground allows.
            if l.startswith('pipe') and mat == 'chrome':
                m.ao = np.maximum(m.ao, .55)
    # A number lies flat on the paint and is lit like it.
    coat = [m for l, mat, m in parts if mat in ('paint', 'side', 'top') and not l.startswith('print')]
    for l, mat, m in parts:
        if l.startswith('print') and id(m) in mine:
            P, A = np.vstack([c.P for c in coat]), np.concatenate([c.ao for c in coat])
            P, Q = np.abs(P * [1, 0, 0]) + P * [0, 1, 1], np.abs(m.P * [1, 0, 0]) + m.P * [0, 1, 1]
            near = ((P > Q.min(0) - .06) & (P < Q.max(0) + .06)).all(1)
            d = ((Q[:, None] - P[near][None]) ** 2).sum(2) + 1e-7
            k = np.argsort(d, 1)[:, :6]
            w = 1 / np.take_along_axis(d, k, 1)
            m.ao = (w * A[near][k]).sum(1) / w.sum(1)


def octa(N):
    """A unit vector in two whole numbers."""
    N = np.where(np.isfinite(N).all(1, keepdims=True) & (np.abs(N).sum(1, keepdims=True) > 1e-6), N, [0, 1., 0])      # a face without area has none
    n = N / np.abs(N).sum(1, keepdims=True)
    s = np.where(n[:, :2] >= 0, 1, -1)
    p = np.where(n[:, 2:3] < 0, (1 - np.abs(n[:, [1, 0]])) * s, n[:, :2])
    return np.round(np.clip(p, -1, 1) * 32767).astype('<i2')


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
            f.write(b'NFC1' + len(h).to_bytes(4, 'little') + h + b''.join(self.body))


def pack(f, parts):
    """One entry per finish, side and kit: mirrored halves, sheets with a wrap, and whole pieces."""
    groups = {}
    for label, mat, m in parts:
        sheet = mat if mat in ('side', 'top') else 'top' if mat == 'print' else '' if mat != 'glass' else 'pane' if 'pane' in label else 'screen'
        k = (FINISH.get(mat, mat), sheet, 'whole' in label, option(label))
        groups.setdefault(k, []).append(m)
    out, count = [], 0
    for (finish, sheet, whole, kit), ms in groups.items():
        m = mesh.join(ms)
        low, size = m.P.min(0), np.maximum(np.ptp(m.P, axis=0), 1e-6)
        n = len(m.P)
        e = {'finish': finish, 'whole': whole, 'index': f.put(m.F.ravel().astype('<u2' if n < 65536 else '<u4')),
             'position': {**f.put(np.round((m.P - low) / size * 65535).astype('<u2')), 'low': [round(float(v), 6) for v in low], 'size': [round(float(v), 6) for v in size]},
             'normal': f.put(octa(m.N)), 'light': f.put(np.round(np.clip(m.ao, 0, 1) * 255).astype('u1'))}
        if kit:
            e['kit'] = kit
        if sheet:
            e['sheet'] = sheet
        if sheet or finish in ('decal', 'alloy', 'rubber'):
            e['uv'] = f.put(m.uv.astype('<f4'))
        out.append(e)
        if kit[:1] in ('', '-'):
            count += len(m.F) * (1 if whole else 2)
    return out, count


def wheels(path, samples):
    """Every casting, tyre and brake in one copy. They spin, so no ground darkens them."""
    import wheel
    t, f = time.time(), File()
    parts = wheel.build()
    with tempfile.TemporaryDirectory() as work, ThreadPoolExecutor(3) as pool:
        def one(k, scene, wanted, share):
            shine(scene, wanted, os.path.join(work, str(k)), samples, False)
            for _, _, m in wanted:
                m.ao = m.ao * share
        for job in [pool.submit(one, k, *s) for k, s in enumerate(wheel.bright(parts))]:
            job.result()
    entries, _ = pack(f, parts)
    f.head['copies'] = [entries]
    f.head['measure'] = {'r': wheel.R, 'half': wheel.W}
    swept = {k: c.swept().astype('<f4') for k, c in wheel.castings().items()}
    f.head['house'] = {k: {**f.put(v), 'shape': list(v.shape), 'arms': wheel.castings()[k].spokes[0].n} for k, v in swept.items()}
    f.save(path)
    count = {}
    for label, _, m in parts:
        count[option(label)] = count.get(option(label), 0) + len(m.F)
    print(count)
    print(path, '%.2f MB' % (os.path.getsize(path) / 1e6), '%.0f s' % (time.time() - t))


if __name__ == '__main__':
    name, path = sys.argv[1:3]
    quick = '--quick' in sys.argv
    if name == 'wheels':
        wheels(path, 24 if quick else 160)
        sys.exit()
    t = time.time()
    f = File()
    f.head['copies'] = []
    with tempfile.TemporaryDirectory() as work:
        for level, fine in ((0, 1.), (1, .62), (2, .40)):
            car, parts = build(name, level, fine)
            light(parts, work, 24 if quick else 160)
            if hasattr(car, 'relight'):
                car.relight(parts)
            entries, count = pack(f, parts)
            f.head['copies'].append(entries)
            print('copy %d: %d triangles, %.0f s' % (level, count, time.time() - t))
    mesh.lite(0)
    f.head['measure'] = car.measure()
    f.head['house'] = {k: {**f.put(np.asarray(v, '<f4')), 'shape': list(np.shape(v))} for k, v in car.house().items()}
    f.save(path)
    print(path, '%.2f MB' % (os.path.getsize(path) / 1e6), '%.0f s' % (time.time() - t))
