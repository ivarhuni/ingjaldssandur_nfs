"""Packs the lit workshop into one file for the game: public/cars/hlada.car.

py export.py <folder> <out>

The file is NFC1, the length of a header in JSON, the header, then what it
names. The tables are squeezed: the bytes of a number lie apart, corners are
written as steps from the last one, and the lot is deflated. Pictures are WebP.
"""
import json
import os
import struct
import sys
import zlib
import numpy as np
import OpenImageIO as oiio

folder, out = sys.argv[1], sys.argv[2]
LEAN, HX, HZ = .75, 6.6, 11.
d = np.load(folder + '/baked.npz')
spans, art = json.loads(str(d['spans'])), json.loads(str(d['art']))
groups = ['door', 'bulbs', 'soft']
# The evening is grey in here: red holds what the sky brings, green what the low sun does.
grey = lambda where: np.stack([d[where + 'door'].mean(-1), d[where + 'sun'].mean(-1), 0 * d[where + 'sun'].mean(-1)], -1)
blobs, head = [], {}
at = 0


def put(data):
    global at
    blobs.append(data)
    at += len(data)
    if at % 4:
        blobs.append(b'\0' * (4 - at % 4))
        at += 4 - at % 4
    return at


def table(name, a):
    a = np.ascontiguousarray(a)
    planes = a.reshape(-1).view(np.uint8).reshape(-1, a.itemsize)
    if a.ndim > 1:
        # Numbers that belong to one axis lie together too.
        planes = a.T.copy().reshape(-1).view(np.uint8).reshape(-1, a.itemsize)
    raw = planes.T.tobytes()
    z = zlib.compressobj(9, zlib.DEFLATED, -15)
    packed = z.compress(raw) + z.flush()
    head.setdefault('tables', {})[name] = dict(at=at, size=len(packed), type=a.dtype.name, count=int(a.shape[0]), wide=int(a.shape[1]) if a.ndim > 1 else 1)
    put(packed)
    print('%-9s %9d -> %8d' % (name, len(raw), len(packed)))


def webp(name, path, quality, crop=None):
    src = oiio.ImageBuf(path)
    a = src.get_pixels(oiio.UINT8)[..., :3]
    if crop is not None:
        a = crop(a)
    temp = folder + '/' + name + '.webp'
    spec = oiio.ImageSpec(a.shape[1], a.shape[0], 3, 'uint8')
    spec.attribute('Compression', 'webp:%d' % quality)
    o = oiio.ImageOutput.create(temp)
    assert o.open(temp, spec), o.geterror()
    assert o.write_image(np.ascontiguousarray(a)), o.geterror()
    o.close()
    data = open(temp, 'rb').read()
    head.setdefault('pictures', {})[name] = dict(at=at, size=len(data), w=a.shape[1], h=a.shape[0])
    put(data)
    print('%-9s %d x %d %8d' % (name, a.shape[1], a.shape[0], len(data)))


def octa(n):
    n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9)
    x, y = n[:, 0].copy(), n[:, 1].copy()
    m = n[:, 2] < 0
    x[m], y[m] = ((1 - np.abs(n[m, 1])) * np.where(n[m, 0] < 0, -1, 1), (1 - np.abs(n[m, 0])) * np.where(n[m, 1] < 0, -1, 1))
    return np.round(np.stack([x, y], 1) * 32767).astype(np.int16)


p, tri = d['p'], d['tri']
light = [grey('point_').astype(float)] + [d['point_' + g].astype(float) for g in groups[1:]]
# Points that the light reached by a hair only are noise: let each lean a little on its neighbours.
edges = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
edges = np.concatenate([edges, edges[:, ::-1]])
long = np.linalg.norm(p[edges[:, 0]] - p[edges[:, 1]], axis=1)
same = (d['n'][edges[:, 0]] * d['n'][edges[:, 1]]).sum(1)
w = np.clip(same, 0, 1) ** 4 * np.exp(-long / .10)
total = np.zeros(len(p))
np.add.at(total, edges[:, 0], w)


def calm(v, times=2):
    v = v.reshape(len(p), -1).copy()
    for _ in range(times):
        s = np.zeros_like(v)
        for k in range(v.shape[1]):
            s[:, k] = np.bincount(edges[:, 0], v[edges[:, 1], k] * w, len(p))
        v = (v + s) / (1 + total[:, None])
    return v


light = [calm(v) for v in light]
full = light[0][:, 0] + light[1].mean(1) + light[2].mean(1)
leans = [np.clip((calm(d['lean_' + k])[:, 0] - full) / np.maximum(full, 1e-4), -1, 1) for k in 'uv']
top = [float(np.percentile(v, 99.8)) for v in light]
code = lambda v, t: np.round(np.clip(v / t, 0, 1) ** .4 * 255).astype(np.uint8)
low, high = p.min(0), p.max(0)
place = np.zeros((len(p), 4), np.uint16)
place[:, :3] = np.round((p - low) / (high - low) * 65535)
place[:, 3] = d['layer'].astype(int) * 256 + np.round(np.clip(d['rough'], 0, 1) * 255).astype(int)
for i, a in enumerate(art):
    place[a['first']:a['first'] + a['points'], 3] = 255 * 256 + 150
table('place', place)
table('normal', octa(d['n']))
uv = d['uv'].copy()
table('uv', np.round(np.clip(uv, 0, 16) * 4095).astype(np.uint16))
table('tint', np.c_[np.round(np.clip(d['tint'] / 2.2, 0, 1) ** .5 * 255), np.round(d['metal'] * 255)].astype(np.uint8))
signed = lambda v: np.round(v * 127 + 128).astype(np.uint8)
table('light0', np.c_[code(light[0], top[0]), signed(leans[0])])
table('light1', np.c_[code(light[1], top[1]), signed(leans[1])])
table('light2', np.c_[code(light[2], top[2]), np.zeros(len(p), np.uint8)])
step = np.diff(tri.reshape(-1).astype(np.int64), prepend=0)
table('index', ((step << 1) ^ (step >> 63)).astype(np.uint32))
table('shine', np.c_[d['gp'], d['gn']].astype(np.float32))
table('shineAt', np.c_[d['guv'], d['gk']].astype(np.float32))
table('shineIndex', d['gt'].reshape(-1).astype(np.uint32))
head |= dict(low=low.tolist(), size=(high - low).tolist(), top=top, spans=spans, art=[{k: a[k] for k in ('name', 'at', 'n', 'first', 'points', 'place')} for a in art], half=[HX, HZ], lean=LEAN,
             waves=21)

# The floor's light: a soft filter takes the grain out and leaves the shadows of the legs.
g = np.exp(-np.arange(-3, 4) ** 2 / (2 * 1.3 ** 2))
g /= g.sum()
ground = []
for name in groups:
    a = (grey('floor_') if name == 'door' else d['floor_' + name]).astype(float)
    for axis in (0, 1):
        q = np.pad(a, [(3, 3) if i == axis else (0, 0) for i in range(3)], 'edge')
        a = sum(g[i] * np.take(q, np.arange(i, i + a.shape[axis]), axis) for i in range(7))
    ground.append(a)
floor_top = [float(np.percentile(a, 99.9)) for a in ground]
head['floorTop'] = floor_top
from tiles import save
for i, a in enumerate(ground):
    # Row 0 at the door. Baked with v from the camera's end.
    save(folder + '/ground%d.png' % i, (np.clip(a[::-1] / floor_top[i], 0, 1) ** .4))
    webp('ground%d' % i, folder + '/ground%d.png' % i, 90)
webp('colour', folder + '/colour.png', 86)
webp('form', folder + '/form.png', 88)
webp('floorColour', folder + '/floor-colour.png', 86)
webp('floorForm', folder + '/floor-form.png', 86)
for name in ('sunset', 'aurora'):
    webp(name, folder + '/' + name + '.png', 86)
text = json.dumps(head, separators=(',', ':')).encode()
text += b' ' * (-len(text) % 4)
with open(out, 'wb') as o:
    o.write(b'NFC1' + struct.pack('<I', len(text)) + text)
    for b in blobs:
        o.write(b)
print('tops', np.round(top, 3), np.round(floor_top, 3), 'whole file', os.path.getsize(out))
