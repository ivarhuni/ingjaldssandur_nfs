# The streams that run down the hills of Ingjaldssandur: where rain gathers on the carved hill, traced from the head to the valley floor.
# usage: python3 art/ground/rills.py   (needs Pillow and public/land/lift.webp; writes src/data/rills.json)
import json, base64, os, math
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '../..')
dem = json.load(open(ROOT + '/src/data/elevation.json')); raw = base64.b64decode(dem['data']); W, H = dem['width'], dem['height']
h = [0.] * (W * H); i = k = prev = 0; n = len(raw)
while i < n:
    c = raw[i]; i += 1
    if c < 254: prev += c - 127
    else:
        m = raw[i] | raw[i + 1] << 8; i += 2
        if c == 254: k += m; prev = 0; continue
        prev = m
    h[k] = prev / 10; k += 1
lift = Image.open(ROOT + '/public/land/lift.webp').convert('RGB').split()[0]; up = lift.load()
west, north, dx, dz = -6356., -7805., 12712 / 1280, 15610 / 1560
for j in range(H):
    for i in range(W): h[i + j * W] += (up[2 * i, 2 * j] - 128) * .15
P = json.load(open(ROOT + '/.studio/ground/maps/plan-input.json'))
near8 = [(-W - 1, 1.414), (-W, 1), (-W + 1, 1.414), (-1, 1), (1, 1), (W - 1, 1.414), (W, 1), (W + 1, 1.414)]
order = sorted(range(W * H), key=h.__getitem__, reverse=True); area = [1.] * (W * H); to = [-1] * (W * H)
for c in order:
    y, x = divmod(c, W)
    if not (0 < x < W - 1 and 0 < y < H - 1) or h[c] < .5: continue
    best, way = 0., -1
    for o, l in near8:
        d = (h[c] - h[c + o]) / l
        if d > best: best, way = d, c + o
    to[c] = way
    if way >= 0: area[way] += area[c]
# The surveyed rivers have water of their own.
wet = set()
for r in P['rivers']:
    for (ax, az), (bx, bz) in zip(r, r[1:]):
        m = max(1, int(math.hypot(bx - ax, bz - az) / 5))
        for q in range(m + 1):
            i, j = round((ax + (bx - ax) * q / m - west) / dx), round((az + (bz - az) * q / m - north) / dz)
            for a in (-2, -1, 0, 1, 2):
                for b in (-2, -1, 0, 1, 2): wet.add(i + a + (j + b) * W)
tracks = [(p[0], p[1]) for t in P['tracks'] for p in t['pts'][::12]]
least = 280; heads = []
fed = [0] * (W * H)
for c in range(W * H):
    if area[c] >= least and to[c] >= 0: fed[to[c]] = 1
for c in range(W * H):
    if area[c] >= least and not fed[c] and h[c] > 90 and c not in wet: heads.append(c)
heads.sort(key=lambda c: -h[c]); used, out = set(), []
for c in heads:
    path = []
    while c >= 0 and c not in wet and h[c] > 26:
        path.append(c)
        if c in used: break
        c = to[c]
    used.update(path)
    if len(path) < 22: continue
    pts = [(west + (c % W) * dx, north + (c // W) * dz) for c in path]; mid = pts[len(pts) // 2]
    d = min(math.hypot(mid[0] - x, mid[1] - z) for x, z in tracks)
    if d > 1500: continue
    # The grid runs in eight directions, water does not.
    for _ in range(3): pts = [pts[0]] + [((a[0] + 2 * b[0] + e[0]) / 4, (a[1] + 2 * b[1] + e[1]) / 4) for a, b, e in zip(pts, pts[1:], pts[2:])] + [pts[-1]]
    out.append({'d': round(d), 'top': round(h[path[0]]), 'fall': round(h[path[0]] - h[path[-1]]), 'area': round(area[path[-2]]), 'pts': [[round(x), round(z)] for x, z in pts[::2] + ([pts[-1]] if len(pts) % 2 == 0 else [])]})
# The tall ones near a road first.
out.sort(key=lambda r: -r['fall'] * r['area'] ** .25 / (r['d'] + 350)); out = out[:110]
for r in out[:20]: print(r['d'], r['top'], r['fall'], r['area'], len(r['pts']))
json.dump([[min(255, round(math.sqrt(r['area'])))] + [v for p in r['pts'] for v in p] for r in out], open(ROOT + '/src/data/rills.json', 'w'), separators=(',', ':'))
print(len(out), 'streams', sum(len(r['pts']) for r in out), 'points', os.path.getsize(ROOT + '/src/data/rills.json') // 1024, 'KB')
