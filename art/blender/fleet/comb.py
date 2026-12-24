"""Lay the edges of a net the way its light runs.

A mirror image on a panel breaks at every edge that crosses a bend. Turned along the
bend, the same number of faces shows a clean line."""
import numpy as np
from surf import normals


def lift(cut, a, b):
    """How far the light in the middle of an edge is off, were it drawn straight from a to b."""
    P, bad = cut.patch.at((cut.Q[a] + cut.Q[b]) / 2)
    flat = cut.N_[a] + cut.N_[b]
    flat /= np.maximum(np.linalg.norm(flat, axis=1, keepdims=True), 1e-9)
    return np.where(bad, 9., np.linalg.norm(normals(cut.patch.d, P) - flat, axis=1))


def comb(cut, rounds=6, sliver=.10):
    cut.N_ = normals(cut.patch.d, cut.P)
    known = {}
    for _ in range(rounds):
        F = cut.F
        n = len(cut.P)
        A = np.concatenate([F[:, 0], F[:, 1], F[:, 2]]); B = np.concatenate([F[:, 1], F[:, 2], F[:, 0]]); C = np.concatenate([F[:, 2], F[:, 0], F[:, 1]])
        face = np.tile(np.arange(len(F)), 3)
        key, back = A * n + B, B * n + A
        order = np.argsort(key)
        at = np.clip(np.searchsorted(key[order], back), 0, len(key) - 1)
        twin = order[at]
        two = (key[twin] == back) & (A < B)
        i = np.nonzero(two)[0]
        a, b, c, d, f, g = A[i], B[i], C[i], C[twin[i]], face[i], face[twin[i]]
        # The other diagonal must lie inside the four corners and leave no needle.
        q = cut.Q
        turn = lambda i, j, k: (q[j, 0] - q[i, 0]) * (q[k, 1] - q[i, 1]) - (q[j, 1] - q[i, 1]) * (q[k, 0] - q[i, 0])
        was = np.sign(turn(a, b, c))
        s, t = turn(a, d, c) * was, turn(d, b, c) * was
        p = cut.P
        def thin(i, j, k):
            l2 = lambda u, v: ((p[u] - p[v]) ** 2).sum(1)
            area = np.linalg.norm(np.cross(p[j] - p[i], p[k] - p[i]), axis=1)
            return area / np.maximum(np.maximum(l2(i, j), np.maximum(l2(j, k), l2(k, i))), 1e-18)
        least = np.minimum(thin(a, d, c), thin(d, b, c))
        now = np.minimum(thin(a, b, c), thin(b, a, d))
        lo, hi = np.minimum(c, d), np.maximum(c, d)
        there = np.isin(lo * n + hi, np.minimum(A, B) * n + np.maximum(A, B))
        ok = (s > 1e-12) & (t > 1e-12) & (least > np.minimum(sliver, now)) & ~there
        a, b, c, d, f, g = (v[ok] for v in (a, b, c, d, f, g))
        if not len(a):
            break
        def look(u, v):
            k = np.minimum(u, v) * n + np.maximum(u, v)
            out = np.array([known.get(x, -1.) for x in k.tolist()])
            new = out < 0
            if new.any():
                out[new] = lift(cut, u[new], v[new])
                known.update(zip(k[new].tolist(), out[new].tolist()))
            return out
        gain = look(a, b) - look(c, d)
        good = gain > .0012
        a, b, c, d, f, g, gain = (v[good] for v in (a, b, c, d, f, g, gain))
        best = np.zeros(len(F))
        np.maximum.at(best, f, gain); np.maximum.at(best, g, gain)
        win = (gain >= best[f]) & (gain >= best[g])
        # Two equal gains must not turn the same face.
        used = np.full(len(F), -1)
        k = np.arange(len(a))
        used[f[win]] = k[win]; used[g[win]] = k[win]
        win &= (used[f] == k) & (used[g] == k)
        if not win.any():
            break
        F = F.copy()
        F[f[win]] = np.stack([a, d, c], 1)[win]
        F[g[win]] = np.stack([d, b, c], 1)[win]
        cut.F = F
    return cut


def panel(cut, f, fine=1.3, **k):
    """mesh.panel with its net combed: between the halvings, and before the seams are cut."""
    import mesh
    if fine and mesh.LITE < 2:
        a, b, c = (fine * v for v in mesh.FINE[mesh.LITE])
        cut.refine(f, a, b * 1.5, c)
        comb(cut)
        cut.refine(f, a, b, c)
        comb(cut)
    return mesh.panel(cut, f, fine=fine, **k)
