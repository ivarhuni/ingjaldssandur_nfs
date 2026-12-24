"""A quick picture of a model, without a renderer: python show.py sheep out.png [level]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from form import *
import struct, zlib


def png(path, img):
    a = np.round(np.clip(img, 0, 1) ** (1 / 2.2) * 255).astype('u1')
    h, w = a.shape[:2]
    raw = b''.join(b'\0' + a[i].tobytes() for i in range(h))
    chunk = lambda k, d: struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d))
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b''))


TINT = {HAIR: (.62, .5, .38), FLEECE: (.8, .76, .68), HORN: (.5, .43, .33), RAM: (.5, .43, .33), HOOF: (.09, .08, .07), EYE: (.25, .13, .03),
        SKIN: (.2, .12, .1), EAR: (.7, .52, .42), MANE: (.16, .1, .06), FEATHER: (.8, .8, .8), BILL: (.8, .3, .05), WING: (.6, .62, .66), 12: (.5, .54, .6)}


def picture(part, eye, aim, w=760, h=560, scale=430, paint=None):
    """Seen from far away along eye - aim. scale: pixels a metre."""
    f = unit(np.asarray(aim, float) - np.asarray(eye, float))
    r = unit(np.cross(f, V(0, 1, 0)))
    u = np.cross(r, f)
    P = part.P - np.asarray(aim, float)
    X, Y, D = P @ r * scale + w / 2, h / 2 - P @ u * scale, P @ f
    T = part.T
    col = np.array([TINT[k] for k in range(13)])[part.kind] if paint is None else paint(part)
    fleece = np.isin(part.kind, (FLEECE, MANE))
    shade = part.open * np.where(fleece, .35 + .65 * np.minimum(1, part.t * 1.6), 1)
    a = np.stack([X, Y], 1)[T]
    size = np.maximum(np.ptp(a[..., 0], 1), np.ptp(a[..., 1], 1))
    key = np.zeros((h, w, 3)) + (.42, .5, .58)
    depth = np.full((h, w), 1e9)
    L, S = unit(V(.5, .75, .45)), unit(V(-.6, .3, -.6))
    N = part.N
    lit = np.maximum(0, (N @ L + .25) / 1.25) * 1.15
    sky = .3 + .3 * N[:, 1]
    c = col * (lit[:, None] * V(1, .95, .86) * (.45 + .55 * shade[:, None]) + (sky * shade)[:, None] * V(.75, .88, 1.) + (np.maximum(0, N @ S) * .16)[:, None])
    # Small triangles together, one count of samples at a time.
    for lo, hi, n in ((0, 3, 4), (3, 8, 10), (8, 20, 24), (20, 60, 66), (60, 2000, 220)):
        idx = np.where((size >= lo) & (size < hi))[0]
        if not len(idx):
            continue
        i, j = np.meshgrid(np.arange(n + 1), np.arange(n + 1))
        ok = i + j <= n
        B = np.stack([i[ok] / n, j[ok] / n, 1 - (i[ok] + j[ok]) / n], 1)
        for s in range(0, len(idx), 4000):
            t = T[idx[s:s + 4000]]
            q = np.einsum('kb,tbc->tkc', B, np.concatenate([np.stack([X, Y, D], 1)[t], c[t]], 2)).reshape(-1, 6)
            x, y = np.round(q[:, 0]).astype(int), np.round(q[:, 1]).astype(int)
            on = (x >= 0) & (x < w) & (y >= 0) & (y < h)
            q, x, y = q[on], x[on], y[on]
            o = np.argsort(-q[:, 2])
            q, x, y = q[o], x[o], y[o]
            near = q[:, 2] <= depth[y, x]
            q, x, y = q[near], x[near], y[near]
            depth[y, x] = q[:, 2]
            key[y, x] = q[:, 3:6]
    return key


def sheet(part, path, height=1., head=None, scale=430, paint=None, look=.45):
    m = V(0, height * look, 0)
    views = [picture(part, m + V(5, .4, .4), m, paint=paint, scale=scale), picture(part, m + V(3, 1.2, 4), m, paint=paint, scale=scale),
             picture(part, m + V(.01, .5, 5), m, paint=paint, scale=scale), picture(part, m + V(-3, 1.5, -4), m, paint=paint, scale=scale)]
    if head is not None:
        q = np.asarray(head, float)
        views += [picture(part, q + V(5, .3, 1.), q, scale=scale * 3.4, paint=paint), picture(part, q + V(2.2, .5, 4), q, scale=scale * 3.4, paint=paint)]
    rows = [np.hstack(views[i:i + 2]) for i in range(0, len(views), 2)]
    png(path, np.vstack(rows))
