"""The tray and the camera above it: shapes in a square that repeats, rendered to the two pictures the game reads.

A maker (one script per material, fixed seed) throws real shapes into a Tray, colours what lies on top, and calls
save(). Lengths are metres, colours are linear reflectance, row 0 is v = 0 (the bottom of a wall). Run one with
    zsh bake.zsh materials py art/materials/gravel_loose.py [--quick]
Its size, relief and mean colour go into src/material-book.json, and two WebP files into public/materials: <name>-c.webp (colour, sRGB) and <name>-n.webp, a grey sheet of five
planes at full lightness resolution, because WebP halves the resolution of colour differences:
    normal x | normal y      each n x n, 128 is flat
    height | roughness | occlusion | metal      each n/2 x n/2, in one row below
src/material-library.ts puts them back together on the GPU.
"""
import ctypes, glob, hashlib, json, os, struct, subprocess, sys, tempfile, time, zlib
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, 'public/materials')
LOOK = os.environ.get('MATERIAL_LOOK', os.path.join(ROOT, '.studio/materials'))
QUICK = '--quick' in sys.argv
CWEBP = os.environ.get('CWEBP', '/opt/homebrew/bin/cwebp')
F, I = np.float32, np.int32


def _kernel():
    source = open(os.path.join(HERE, 'tray.c'), 'rb').read()
    lib = os.path.join(tempfile.gettempdir(), 'sandur-tray-' + hashlib.sha1(source).hexdigest()[:12] + '.dylib')
    if not os.path.exists(lib):
        part = lib + '.%d' % os.getpid()
        # A linker older than the newest system headers refuses them, so take the first set it accepts.
        for kit in [None] + sorted(glob.glob('/Library/Developer/CommandLineTools/SDKs/MacOSX??.*.sdk')):
            done = subprocess.run(['/usr/bin/clang', '-O3', '-ffast-math', '-fno-finite-math-only', '-mcpu=native', '-w', '-shared'] + (['-isysroot', kit] if kit else []) + ['-o', part, os.path.join(HERE, 'tray.c')], capture_output=True, text=True)
            if not done.returncode: break
        else: raise SystemExit(done.stderr)
        os.replace(part, lib)
    return ctypes.CDLL(lib)


C = _kernel()
fl, u32, u64 = ctypes.c_float, ctypes.c_uint32, ctypes.c_uint64
def P(a, kind=ctypes.c_float): return None if a is None else a.ctypes.data_as(ctypes.POINTER(kind))
def PI(a): return P(a, ctypes.c_int)
def F32(a): return np.ascontiguousarray(a, dtype=F)


# ---- small tools -----------------------------------------------------------------------------------------------
def lin(hexed):
    """'#8a8078' as linear reflectance."""
    c = np.array([int(hexed[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4).astype(F)
def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= .0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4, dtype=F) - .055).astype(F)
def coat(white, colour):
    """The paint mask of a painted surface: which part of its light still comes from the paint. white: what the bare paint would give
    after everything that lies on it took its share; colour: the finished picture. So a stain on dark paint does not shine white."""
    k = np.array([.2126, .7152, .0722], F); return np.clip(white @ k / np.maximum(colour @ k, 1e-4), 0, 1)
def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return (t * t * (3 - 2 * t)).astype(F)
def mix(a, b, t):
    t = np.asarray(t, dtype=F)
    if np.ndim(a) and np.shape(a)[-1:] == (3,) or np.ndim(b) and np.shape(b)[-1:] == (3,):
        t = t[..., None] if np.ndim(t) else t
    return a + (b - a) * t
def noise(n, cells, oct=4, gain=.5, seed=1, kind=0, u=None, v=None):
    """Periodic noise in about -1..1. cells: a number or (across, along). kind 1 ridged, 2 billow."""
    cx, cy = (cells, cells) if np.isscalar(cells) else cells
    out = np.empty((n, n), F)
    u, v = None if u is None else F32(u), None if v is None else F32(v)
    C.noise(P(out), P(u), P(v), n, int(cx), int(cy), int(oct), fl(gain), kind, u32(seed & 0xffffffff))
    return out
def grid(n):
    """u, v of every pixel in tiles."""
    a = (np.arange(n, dtype=F) + .5) / n
    return np.broadcast_to(a, (n, n)).copy(), np.broadcast_to(a[:, None], (n, n)).copy()
def cells(n, count, jitter=1., seed=1, u=None, v=None):
    """Voronoi: distance to the point, distance to the edge (both in cells), number, and the way from the point."""
    cx, cy = (count, count) if np.isscalar(count) else count
    f1, edge, dx, dy, id = (np.empty((n, n), F) for _ in range(5)); id = np.empty((n, n), I)
    u, v = None if u is None else F32(u), None if v is None else F32(v)
    C.cells(P(f1), P(edge), PI(id), P(dx), P(dy), P(u), P(v), n, int(cx), int(cy), fl(jitter), u32(seed & 0xffffffff))
    return f1, edge, id, dx, dy
def blur(a, sigma, along=None):
    """Gaussian blur, wrapping. sigma in pixels, or two for across and along."""
    r = lambda s: max(0, int(round((np.sqrt(4 * s * s + 1) - 1) / 2)))
    out = np.empty_like(a, dtype=F); a = F32(a)
    C.blur(P(a), P(out), a.shape[0], r(sigma), r(sigma if along is None else along))
    return out
def half(a):
    n = a.shape[0] // 2
    return a.reshape(n, 2, n, 2, *a.shape[2:]).mean((1, 3), dtype=np.float32)
def shrink(a, n):
    while a.shape[0] > n: a = half(a)
    return a
def norm01(a, low=.5, high=99.5):
    p, q = np.percentile(a[::7, ::7], (low, high)); return np.clip((a - p) / max(q - p, 1e-9), 0, 1).astype(F)


def png(path, a):
    b = np.clip(a * 255 + .5, 0, 255).astype(np.uint8); h, w = b.shape[:2]
    raw = np.empty((h, 1 + w * 3), np.uint8); raw[:, 0] = 1; raw[:, 1:4] = b[:, 0]; raw[:, 4:] = (b[:, 1:].astype(np.int16) - b[:, :-1]).astype(np.uint8).reshape(h, -1)
    part = lambda kind, data: struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))
    with open(path, 'wb') as f: f.write(b'\x89PNG\r\n\x1a\n' + part(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + part(b'IDAT', zlib.compress(raw.tobytes(), 4)) + part(b'IEND', b''))


# ---- the tray --------------------------------------------------------------------------------------------------
class Tray:
    """size: side of the square in metres. n: pixels of the finished picture. fine: how much finer the tray itself is."""
    def __init__(self, name, size, n=2048, fine=2, seed=1, spin=1, slide=1):
        self.slide = slide # and whether it may move a piece along v: 0 keeps the beds of a cliff level
        self.spin = spin   # how far the game may turn a piece of it to hide the repeat: 1 any way, 0 it has a direction
        if QUICK: n, fine = (n // 2, max(1, fine)) if n > 1024 else (n, 2)
        self.name, self.size, self.out, self.n = name, float(size), n, n * fine
        self.px, self.seed, self.r = size / self.n, seed, np.random.default_rng(seed)
        self.H = np.zeros((self.n, self.n), F); self.id = np.full((self.n, self.n), -1, I); self.count = 0
        self.began = time.time()
    def runs(self, source, reach, wander=.25, seed=0, spread=.04):
        """What water carries down a wall (towards v = 0) from a source of 0..1: rust, soot, lime. reach: metres until it has faded."""
        n = self.n; keep = np.exp(-self.px / (reach * np.exp(1.1 * self.noise((.02, 1.5), 3, seed=seed)))).astype(F); drift = self.noise((.25, .5), 3, seed=seed + 1)
        out = np.zeros((n, n), F); now = np.zeros(n, F); at = np.arange(n)
        for lap in (0, 1):
            for j in range(n - 1, -1, -1):
                now = now * keep[j]; now = (1 - 2 * spread) * now + spread * (np.roll(now, 1) + np.roll(now, -1))
                if wander and j % max(1, int(.012 / self.px)) == 0: move = (np.abs(drift[j]) > .5 - wander) * np.sign(drift[j]).astype(int); now = now[(at + move) % n]
                now = np.maximum(now, source[j]); out[j] = now
        return out
    def pits(self, metres, radius, deep, seed=0, share=1.):
        """Round hollows, one to a cell of so many metres at most: air bubbles, tie holes. Returns the height to add (0 or less)."""
        f1, edge, id, dx, dy = self.cells(metres, 1, seed); q = np.random.default_rng(self.seed * 77 + seed); k = id.max() + 1
        r = (radius[0] * (radius[1] / radius[0]) ** (q.random(k) ** 2.2)).astype(F)[id]; on = (q.random(k) < share)[id]; d = f1 * metres / r
        return np.where(on, -deep * r * np.sqrt(np.clip(1 - d * d, 0, 1)), 0).astype(F)
    def say(self, what): print('%6.1f s  %s: %s' % (time.time() - self.began, self.name, what), flush=True)
    def noise(self, metres, oct=4, gain=.5, seed=0, kind=0, u=None, v=None):
        """Noise whose largest feature is about so many metres (a number or across, along)."""
        m = (metres, metres) if np.isscalar(metres) else metres
        return noise(self.n, tuple(max(1, int(round(self.size / a))) for a in m), oct, gain, self.seed * 1009 + seed, kind, u, v)
    def cells(self, metres, jitter=1., seed=0, u=None, v=None):
        m = (metres, metres) if np.isscalar(metres) else metres
        return cells(self.n, tuple(max(3, int(round(self.size / a))) for a in m), jitter, self.seed * 1013 + seed, u, v)
    def blur(self, a, metres): return blur(a, metres / self.px)

    def stones(self, count, radius, flat=(.45, .8), long=(.68, 1.), planes=(14, 22), worn=4, cut=.72, rough=.05, tilt=.22,
               sink=.16, tries=10, spread=None, at=None, hold=None):
        """Throws count stones. radius: an array of half lengths, or a function of the random generator and the count.
        flat: height over length, long: width over length. worn: 5 or 6 freshly broken, 4 road, 3 rolled, 2 beach eggs.
        Returns the first number; self.id then holds that plus the stone's index."""
        r = self.r; a = np.asarray(radius(r, count) if callable(radius) else radius, dtype=F); count = len(a)
        pick = lambda v, k=count: r.uniform(v[0], v[1], k) if isinstance(v, tuple) else np.full(k, v)
        s = np.zeros((count, 16), F); where = r.uniform(0, self.size, (count, 2)) if at is None else np.asarray(at)
        s[:, 0:2] = where; s[:, 2] = a; s[:, 3] = a * pick(long); s[:, 4] = a * pick(flat); s[:, 5] = r.uniform(0, 2 * np.pi, count)
        s[:, 6] = pick(tilt); s[:, 7] = r.integers(planes[0], planes[1] + 1, count); s[:, 8] = pick(worn) if not isinstance(worn, tuple) else r.integers(worn[0], worn[1] + 1, count)
        s[:, 9] = cut; s[:, 10] = pick(rough); s[:, 11] = pick(sink); s[:, 12] = tries; s[:, 13] = a * 2.2 if spread is None else spread
        if hold is not None: s[:, 14] = np.where(np.abs(hold) < 1e-6, 1e-6, hold)
        first = self.count; self.count += count
        C.drop(P(self.H), PI(self.id), self.n, fl(self.px), P(s), count, first, u64(int(r.integers(1, 2**40))), None)
        return first
    def triangles(self, verts, tris, ids, extra):
        """verts: x, y, z in metres. extra: values per corner that come back per pixel in the array self.A."""
        k = extra.shape[1]
        if getattr(self, 'A', None) is None or self.A.shape[2] != k: self.A = np.zeros((self.n, self.n, k), F)
        V = np.empty((len(verts), 3 + k), F); V[:, :2] = verts[:, :2] / self.px; V[:, 2] = verts[:, 2]; V[:, 3:] = extra
        T = np.ascontiguousarray(tris, dtype=I); D = np.ascontiguousarray(ids, dtype=I)
        C.triangles(P(self.H), PI(self.id), P(self.A), k, self.n, P(V), PI(T), PI(D), len(T))
    def blades(self, root, z, turn, length, lean, droop, width, fold=.25, segments=5, tip=2.2, base=.75, curl=None, roll=None, first=None):
        """Ribbons: grass, straw, hair, needles. root n x 2 metres, z their height, turn the way they point, lean from
        upright (radians), droop how far they bend over (0..1), fold the depth of the keel over the width, tip how late they
        taper (0: not at all), roll turns the flat side. self.A gets per pixel: along 0..1, across -1..1, nx, ny. Returns the first number."""
        k = len(root); g = lambda a: np.broadcast_to(np.asarray(a, dtype=F), (k,))[:, None]
        t = np.linspace(0, 1, segments + 1, dtype=F)[None]; L, le, dr, w = g(length), g(lean), g(droop), g(width)
        a = g(turn) + (0 if curl is None else g(curl) * t * t)
        angle = le + dr * 1.5 * t; dt = 1 / segments          # from upright, more and more
        run = np.concatenate([np.zeros((k, 1), F), np.cumsum(.5 * (np.sin(angle[:, 1:]) + np.sin(angle[:, :-1])), 1) * dt], 1) * L
        up = np.concatenate([np.zeros((k, 1), F), np.cumsum(.5 * (np.cos(angle[:, 1:]) + np.cos(angle[:, :-1])), 1) * dt], 1) * L
        ca, sa = np.cos(a), np.sin(a); root = np.asarray(root, dtype=F)
        px, py, pz = root[:, :1] + run * ca, root[:, 1:2] + run * sa, g(z) + up
        T = np.stack([np.sin(angle) * ca, np.sin(angle) * sa, np.cos(angle)], -1); S = np.stack([-sa, ca, np.zeros_like(sa)], -1)
        N = np.cross(T, S); flip = np.where(N[..., 2:] < 0, -1, 1); N = N * flip
        if roll is not None: c, s = np.cos(g(roll))[..., None], np.sin(g(roll))[..., None]; S, N = S * c + N * s, N * c - S * s
        half = .5 * w * (base + (1 - base) * np.minimum(1, t * 4)) * (np.sqrt(np.clip(1 - t ** max(tip, .01), 0, 1)) if tip else 1)
        mid = np.stack([px, py, pz], -1); keel = -N * (half * 2 * fold)[..., None]
        V = np.stack([mid - S * half[..., None], mid + keel, mid + S * half[..., None]], 2)
        n3 = np.stack([N + S * fold * 1.6, N, N - S * fold * 1.6], 2); n3 /= np.linalg.norm(n3, axis=-1, keepdims=True); n3 *= np.where(n3[..., 2:] < 0, -1, 1)
        E = np.empty(V.shape[:3] + (4,), F); E[..., 0] = t[..., None]; E[..., 1] = np.array([-1, 0, 1], F); E[..., 2:] = n3[..., :2]
        m = segments; q = np.arange(m)[:, None] * 3 + np.array([[0, 1, 3, 1, 4, 3, 1, 2, 4, 2, 5, 4]]); q = q.reshape(-1, 3)
        tri = (np.arange(k)[:, None, None] * (m + 1) * 3 + q[None]).reshape(-1, 3)
        first = self.count if first is None else first; self.count = max(self.count, first + k)
        self.triangles(V.reshape(-1, 3), tri, np.repeat(np.arange(k) + first, len(q)), E.reshape(-1, 4)); return first
    def at(self, a, where):
        """The value of a picture (such as self.H) at places in metres."""
        i = (np.floor(np.asarray(where) / self.px).astype(int)) % self.n; return a[i[:, 1], i[:, 0]]
    def sky(self, reach=.05, dirs=16, H=None):
        H = F32(self.H if H is None else H); out = np.empty_like(H); C.sky(P(H), P(out), self.n, fl(self.px), dirs, fl(reach / self.px)); return out
    def normal(self, H=None, strength=1.):
        """nx, ny of the surface (nz makes the length 1)."""
        H = self.H if H is None else H; k = strength / (2 * self.px)
        dx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * k; dy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * k
        inv = 1 / np.sqrt(1 + dx * dx + dy * dy); return -dx * inv, -dy * inv

    def save(self, colour, rough, depth=None, ao=None, metal=None, normal=None, H=None, quality=(76, 46), note='', swatch=None, paint=None):
        """colour: linear, n x n x 3, without any light or shade in it: that is what ao is for. swatch: the mean colour that the art
        direction wants, met at every size of the picture. depth: metres between the lowest and the highest height that is kept
        (measured if left out). paint: for single materials, where the paint is (1) that a colour of the user's choice may take."""
        H = self.H if H is None else H; n = self.out
        if n <= 1024 and quality == (76, 46): quality = (93, 90)     # single materials are small: here the fine grain is worth its bytes
        low, high = np.percentile(H[::5, ::5], (.05, 99.97)); depth = depth or float(high - low); base = high - depth
        nx, ny = self.normal(H) if normal is None else normal
        ao = self.sky(H=H) if ao is None else ao
        nx, ny, h, rough, ao = (shrink(F32(a), n) for a in (nx, ny, np.clip((H - base) / depth, 0, 1), np.broadcast_to(rough, H.shape), ao))
        metal = np.zeros((n, n), F) if metal is None else shrink(F32(metal), n); c = shrink(F32(colour), n)
        if paint is not None: h = shrink(F32(np.broadcast_to(paint, H.shape)), n)
        low3, high3 = lin('#1a1b1d'), lin('#f2eee5'); c = np.clip(c, low3, high3)
        if swatch:
            for _ in range(6): c = np.clip(c * (lin(swatch) / c.mean((0, 1), dtype=np.float64)).astype(F), low3, high3)
        # What the finished pixel cannot show as a slope it shows as a duller shine.
        nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, 0, 1)); self.finish(c, nx, ny, nz, h, rough, ao, metal, depth, base, quality, note, paint)
    def finish(self, c, nx, ny, nz, h, rough, ao, metal, depth, base0, quality, note, paint=None):
        n = self.out; os.makedirs(OUT, exist_ok=True); os.makedirs(LOOK, exist_ok=True)
        byte = lambda a: np.clip(np.rint(a * 255), 0, 255).astype(np.uint8)
        col = byte(srgb(c)); m = n // 2
        sheet = np.empty((n + m // 1 * 1, 2 * n), np.uint8)
        signed = lambda a: np.clip(np.rint(a * 127 + 128), 0, 255).astype(np.uint8)
        sheet[:n, :n] = signed(nx); sheet[:n, n:] = signed(ny)
        for i, a in enumerate((h, rough, ao, metal)): sheet[n:, i * m:(i + 1) * m] = byte(half(a))
        self.say('writing'); sizes = []
        for end, img, q in (('c', col, quality[0]), ('n', sheet, quality[1])):
            raw = os.path.join(tempfile.gettempdir(), '%s-%s-%d.%s' % (self.name, end, os.getpid(), 'ppm' if img.ndim == 3 else 'pgm'))
            with open(raw, 'wb') as f: f.write(b'P%d\n%d %d\n255\n' % (6 if img.ndim == 3 else 5, img.shape[1], img.shape[0])); f.write(img.tobytes())
            to = os.path.join(LOOK if QUICK else OUT, '%s-%s.webp' % (self.name, end))
            subprocess.run([CWEBP, '-quiet', '-q', str(q), '-m', '6', '-sns', '30', '-mt', raw, '-o', to], check=True); os.remove(raw); sizes.append(os.path.getsize(to))
        mean = c.mean((0, 1)); card = dict(size=self.size, depth=round(depth, 5), pixels=n, colour=[round(float(x), 4) for x in mean], rough=round(float(rough.mean()), 3), spin=self.spin, slide=self.slide, **(dict(paint=True) if paint is not None else {}), note=note)
        if not QUICK:
            book = os.path.join(ROOT, 'src/material-book.json'); lock = os.path.join(tempfile.gettempdir(), 'sandur-material-book.lock')
            while True:
                try: os.close(os.open(lock, os.O_CREAT | os.O_EXCL)); break
                except FileExistsError: time.sleep(.05)
            try:
                all = json.load(open(book)) if os.path.exists(book) else {}
                all[self.name] = card
                with open(book, 'w') as f: json.dump(dict(sorted(all.items())), f, indent=1); f.write('\n')
            finally: os.remove(lock)
        self.preview(c * (1 - .45 * metal[..., None]), nx, ny, nz, (shrink(F32(np.clip((self.H - base0) / depth, 0, 1)), n) if paint is not None else h) * depth, rough, ao)
        self.say('done, %.2f + %.2f MB, relief %.1f mm, mean %s' % (sizes[0] / 1e6, sizes[1] / 1e6, depth * 1e3, np.round(mean, 3)))
    def preview(self, c, nx, ny, nz, h, rough, ao):
        """A quick look: from straight above under a sun 28 degrees high, whole and a quarter close up."""
        n = self.out; s = np.empty((n, n), F); hh = F32(h); C.sun(P(hh), P(s), n, fl(self.size / n), fl(-.8), fl(.6), fl(.53), fl(min(n / 4, .5 * n)))
        L = np.array([-.8, .6, .53]); L /= np.linalg.norm(L); d = np.clip(nx * L[0] + ny * L[1] + nz * L[2], 0, 1) * s
        img = c * (2.9 * d[..., None] * np.array([1.06, 1, .9], F) + .95 * (ao * (.75 + .25 * nz))[..., None] * np.array([.8, .92, 1.15], F))
        img = img * min(1.6, .42 / float(np.median(img[::9, ::9].mean(-1)))); full = srgb(1 - np.exp(-img * 1.25)); near = full[:n // 4, :n // 4]; small = shrink(img, 1024) if n > 1024 else img
        small = srgb(1 - np.exp(-small * 1.25)); k = 1024 // near.shape[0]; near = near.repeat(k, 0).repeat(k, 1) if k > 1 else near[:1024, :1024]
        pic = np.concatenate([small[:1024, :1024], np.ones((1024, 8, 3), F), near], 1)[::-1]
        png(os.path.join(LOOK, self.name + '.png'), pic)
