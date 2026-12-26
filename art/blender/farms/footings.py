# What four farmyards know of the building that stands in them: how much sky the ground beside a wall has lost, and what the
# lamps at the doors reach without going through a corner. No simulation of light at run time: two numbers a place, 9 cm apart.
# usage: python footings.py            (numpy; writes .studio/ground/maps/footings.bin, 4 x 512 x 512 x 2 bytes)
#        python3 art/ground/pack.py footings   (Pillow; lays the four side by side in public/farms/footings.webp)
import numpy as np, json, os, re, struct, sys, time
t0 = time.time(); log = lambda *a: print(f'{time.time() - t0:6.1f}s', *a, flush=True)
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '../../..'); OUT = os.path.join(ROOT, '.studio/ground/maps/'); os.makedirs(OUT, exist_ok=True)
N, ACROSS, REACH, PAD = 512, 48., 3., 8
texel = ACROSS / N

# The finest copy of each building, corners in metres (src/farm-models.ts).
models = {}
for name in ('brekka', 'houses', 'barns'):
    raw = open(os.path.join(ROOT, 'public/farms', name + '.farm'), 'rb').read(); n = struct.unpack('<I', raw[4:8])[0]; head = json.loads(raw[8:8 + n])
    for key, copies in head['models'].items(): models[key] = (raw, 8 + n, copies[0][''])
def sheet(key):
    raw, at, e = models[key]; kind = {'uint16': np.uint16, 'uint32': np.uint32}
    q = np.frombuffer(raw, np.uint16, e['position']['n'], at + e['position']['at']).reshape(-1, 4)[:, :3]
    p = np.array(e['low']) + q / 65535 * np.array(e['size'])
    return p, np.frombuffer(raw, kind[e['index']['type']], e['index']['n'], at + e['index']['at']).reshape(-1, 3)

# Where everything stands (src/farm-parcels.ts), in metres east and south of the first.
rows = re.findall(r"^  \['(\w+)', ([^\]]+)\]", open(os.path.join(ROOT, 'src/farm-parcels.ts')).read(), re.M)
class Place:
    def __init__(self, kind, lat, lon, bearing, w, d, h=0, dx=0, dz=0, name=''):
        self.kind, self.w, self.d, self.name = kind, w, d, name; self.yaw = np.radians(180 - bearing); c, s = np.cos(self.yaw), np.sin(self.yaw)
        self.x = (lon + 23.69) * 45400 + c * dx + s * dz; self.z = (66.04 - lat) * 111500 - s * dx + c * dz
    def world(self, x, z): c, s = np.cos(self.yaw), np.sin(self.yaw); return self.x + c * x + s * z, self.z - s * x + c * z
    def local(self, x, z): c, s = np.cos(self.yaw), np.sin(self.yaw); x, z = x - self.x, z - self.z; return c * x - s * z, s * x + c * z
    def at(self, x, z, turn):
        q = Place.__new__(Place); q.__dict__.update(self.__dict__); q.x, q.z = self.world(x, z); q.yaw = self.yaw + turn; return q
places = [Place(kind, *(float(v) for v in rest.split(','))) for kind, rest in rows]
first = lambda kind, k=0: [p for p in places if p.kind == kind][k]
# The lamps of the houses are read where the game has them, x, z, breadth, depth and strength of each.
source = open(os.path.join(ROOT, 'src/farm-buildings.ts')).read()
pools = lambda kind: eval(re.search(r'^  ' + kind + r': (\[\[.*\]\]),$', source, re.M).group(1))
house, garage, front, back, astun = first('brekka'), first('garage'), first('sheepFront'), first('sheepBack'), first('astun')
hall, wing = first('hraunBarn'), first('hraunBarn', 1)
hraun = Place('hraunBarn', *(float(v) for v in [r for k, r in rows if k == 'hraunBarn'][0].split(',')[:3]), 0, 0)      # the middle both wings are measured from
# A tile: its frame, the buildings that shade it with their models, the lamps, and whoever owns the ground beyond the middle.
tiles = [
    (house, [(house, 'brekka')], [(house, p) for p in pools('brekka')], [garage, front, back]),
    (garage.at(6, 0, 0), [(garage, 'brekka-garage'),      # six metres east, so that both sheep houses lie on it to their far doors
      (front, 'brekka-sheepFront'), (back, 'brekka-sheepBack')], [(garage, (0, garage.d / 2 + 1.11, 7, 5, .22))], [house]),
    (astun, [(astun, 'astun')], [(astun, p) for p in pools('astun')], [first('astunBarn')]),
    (hraun, [(hall, 'barn-hraun'), (wing, 'barn-hraun-wing')], [(hall, (1.6, hall.d / 2 + 2.2, 6.4, 6, .2)), (wing, (1.4, wing.d / 2 + 2, 6, 6, .18))], []),
]
low, high, step = -.7, 3.1, .05; tall = int(round((high - low) / step))
def outside(p, x, z): u, v = p.local(x, z); return np.hypot(np.maximum(np.abs(u) - p.w / 2, 0), np.maximum(np.abs(v) - p.d / 2, 0))
mid = (np.arange(N) + .5) * texel - ACROSS / 2; U, V = np.meshgrid(mid, mid)      # a row runs along x, rows follow z
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
out = np.zeros((4, N, N, 2), np.uint8)
for k, (frame, stands, lamps, others) in enumerate(tiles):
    solid = np.zeros((tall, N, N), bool)
    for place, key in stands:
        p, index = sheet(key); a, b, c = (p[index[:, i]] for i in range(3))
        near = (np.minimum(np.minimum(a[:, 1], b[:, 1]), c[:, 1]) < high); a, b, c = a[near], b[near], c[near]
        long = np.sqrt(np.maximum(np.maximum(((a - b) ** 2).sum(1), ((b - c) ** 2).sum(1)), ((c - a) ** 2).sum(1))); cuts = np.maximum(1, np.ceil(long / .04)).astype(int)
        for n in np.unique(cuts):
            i, j = np.meshgrid(np.arange(n + 1), np.arange(n + 1)); keep = i + j <= n; s, t = i[keep] / n, j[keep] / n; who = np.flatnonzero(cuts == n)
            for part in np.array_split(who, max(1, len(who) * len(s) // 4000000 + 1)):
                q = a[part, None] + (b - a)[part, None] * s[None, :, None] + (c - a)[part, None] * t[None, :, None]; q = q.reshape(-1, 3)
                x, z = frame.local(*place.world(q[:, 0], q[:, 2])); ix, iz, iy = ((np.floor(v)).astype(int) for v in ((x + ACROSS / 2) / texel, (z + ACROSS / 2) / texel, (q[:, 1] - low) / step))
                ok = (ix >= 0) & (ix < N) & (iz >= 0) & (iz < N) & (iy >= 0) & (iy < tall); solid[iy[ok], iz[ok], ix[ok]] = True
    log(k, frame.kind, 'solid', int(solid.sum()))
    flat = solid.ravel()
    def blocked(x, y, z):
        ix, iz, iy = np.floor((x + ACROSS / 2) / texel).astype(np.int32), np.floor((z + ACROSS / 2) / texel).astype(np.int32), np.floor((y - low) / step).astype(np.int32)
        ok = (ix >= 0) & (ix < N) & (iz >= 0) & (iz < N) & (iy >= 0) & (iy < tall); return ok & flat[np.where(ok, (iy * N + iz) * N + ix, 0)]
    # Ground nobody can reach from the edge of the plot lies below the house.
    wall = solid[int((.10 - low) / step):int((1.9 - low) / step)].any(0); open_ = np.zeros((N, N), bool); open_[0] = open_[-1] = open_[:, 0] = open_[:, -1] = True; open_ &= ~wall
    while True:
        grown = open_.copy()
        for ax, sh in ((0, 1), (0, -1), (1, 1), (1, -1)): grown |= np.roll(open_, sh, ax)
        grown &= ~wall
        if (grown == open_).all(): break
        open_ = grown
    # Four times 24 directions, thick where the sky counts most, each as far as three metres; what is near takes more.
    loss = np.zeros((N, N)); way = np.arange(.05, REACH, .06)
    for i in range(96):
        r, turn = np.sqrt((i + .5) / 96), i * 2.39996; dx, dz, dy = r * np.cos(turn), r * np.sin(turn), np.sqrt(1 - r * r); hit = np.zeros((N, N))
        for t in way[::-1]: hit = np.where(blocked(U + dx * t, .03 + dy * t, V + dz * t), (1 - t / REACH) ** 2, hit)
        loss += hit / 96
    log('sky', float(loss[open_].max()))
    warm = np.zeros((N, N))
    for place, (x, z, wide, deep, strength) in lamps:
        u, v = place.local(*frame.world(U, V)); fall = np.maximum(0, 1 - 4 * (((u - x) / wide) ** 2 + ((v - z) / deep) ** 2)) ** 2
        # It hangs a foot from the wall it belongs to, and is as broad as a door.
        ex, ez = np.clip(x, -place.w / 2, place.w / 2), np.clip(z, -place.d / 2, place.d / 2); l = np.hypot(x - ex, z - ez) or 1; ax, az = (x - ex) / l, (z - ez) / l; seen = np.zeros((N, N))
        off = max(.45, (6.45 - place.w / 2 if place.kind == 'astun' and x < 0 else 0) if ax < 0 else .45)
        for s in (-.4, -.2, 0, .2, .4):
            lx, lz = frame.local(*place.world(ex + ax * off - az * s, ez + az * off + ax * s)); clear = np.ones((N, N), bool)
            for t in np.linspace(.015, .97, 90): clear &= ~blocked(U + (lx - U) * t, .06 + 2.24 * t, V + (lz - V) * t)
            seen += clear / 5
        warm = np.maximum(warm, fall * seen * strength / .25)
    # Below the house the last value before the wall goes on, so that no pale seam shows along it.
    for field in (loss, warm):
        known = open_.copy(); field[~known] = 0
        for _ in range(12):
            total, count = np.zeros((N, N)), np.zeros((N, N))
            for sy in (-1, 0, 1):
                for sx in (-1, 0, 1): total += np.roll(field * known, (sy, sx), (0, 1)); count += np.roll(known, (sy, sx), (0, 1))
            fresh = ~known & (count > 0); field[fresh] = (total / np.maximum(count, 1))[fresh]; known |= fresh
    # A plot ends where the next house is nearer, and at its own edge.
    wx, wz = frame.world(U, V); mine = np.min([outside(p, wx, wz) for p, _ in stands], 0); keep = smooth(0, PAD * texel + 1.2, ACROSS / 2 - np.maximum(np.abs(U), np.abs(V)) - PAD * texel)
    if others: keep *= smooth(-.3, .3, np.min([outside(p, wx, wz) for p in others], 0) - mine)
    out[k, ..., 0] = np.round(np.clip(2 * loss * keep, 0, 1) * 255); out[k, ..., 1] = np.round(np.clip(warm * keep, 0, 1) * 255)
    log(frame.kind, 'loss at the foot', float(loss[(mine > .05) & (mine < .15) & open_].mean()), 'at 1.5 m', float(loss[(mine > 1.45) & (mine < 1.55)].mean()), 'warm', float(warm.max()))
out.tofile(OUT + 'footings.bin'); log('done')
