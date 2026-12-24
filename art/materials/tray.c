// The tray: real shapes thrown into a square that repeats, seen from straight above.
// Everything wraps at the edges, so every picture tiles. n is a power of two. Lengths in metres.
// Built on first use by tray.py (clang, no dependency).
#include <math.h>
#include <pthread.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
typedef uint64_t u64; typedef uint32_t u32;
#define THREADS 5

static inline u64 next(u64 *s) { u64 z = (*s += 0x9E3779B97F4A7C15ull); z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ull; z = (z ^ (z >> 27)) * 0x94D049BB133111EBull; return z ^ (z >> 31); }
static inline float uni(u64 *s) { return (next(s) >> 40) * (1.f / 16777216.f); }
static inline float nrm(u64 *s) { float u = uni(s) + 1e-7f, v = uni(s); return sqrtf(-2.f * logf(u)) * cosf(6.2831853f * v); }
static inline u32 hash(u32 x, u32 y, u32 s) { u32 h = x * 0x9E3779B1u ^ y * 0x85EBCA77u ^ s * 0xC2B2AE3Du; h ^= h >> 15; h *= 0x2C1B3C6Du; h ^= h >> 12; h *= 0x297A2D39u; h ^= h >> 15; return h; }

typedef struct { void (*fn)(int, int, void *); void *arg; int from, to; } Job;
static void *work(void *p) { Job *j = p; j->fn(j->from, j->to, j->arg); return 0; }
static void rows(int n, void (*fn)(int, int, void *), void *arg) {
  pthread_t t[THREADS]; Job j[THREADS];
  for (int i = 0; i < THREADS; i++) { j[i] = (Job){fn, arg, n * i / THREADS, n * (i + 1) / THREADS}; pthread_create(&t[i], 0, work, &j[i]); }
  for (int i = 0; i < THREADS; i++) pthread_join(t[i], 0);
}

// ---- noise -------------------------------------------------------------------------------------------------------
static inline float grad(u32 h, float x, float y) { float a = (h & 1023) * (6.2831853f / 1024.f); return cosf(a) * x + sinf(a) * y; }
static float G[1024][2]; static int ready;
static void table(void) { if (ready) return; for (int i = 0; i < 1024; i++) { G[i][0] = cosf(i * 6.2831853f / 1024.f); G[i][1] = sinf(i * 6.2831853f / 1024.f); } ready = 1; }
static inline float perlin(float x, float y, int cx, int cy, u32 seed) {
  float fx = floorf(x), fy = floorf(y); int ix = (int)fx, iy = (int)fy; x -= fx; y -= fy;
  int x0 = ((ix % cx) + cx) % cx, y0 = ((iy % cy) + cy) % cy, x1 = x0 + 1 == cx ? 0 : x0 + 1, y1 = y0 + 1 == cy ? 0 : y0 + 1;
  float u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10);
  float *a = G[hash(x0, y0, seed) & 1023], *b = G[hash(x1, y0, seed) & 1023], *c = G[hash(x0, y1, seed) & 1023], *d = G[hash(x1, y1, seed) & 1023];
  float p = a[0] * x + a[1] * y, q = b[0] * (x - 1) + b[1] * y, r = c[0] * x + c[1] * (y - 1), s = d[0] * (x - 1) + d[1] * (y - 1);
  return 1.4142f * (p + u * (q - p) + v * (r - p) + u * v * (p - q - r + s));
}
// u, v in tiles (0..1 is the whole tile); null: the plain grid. kind 0 fbm, 1 ridged, 2 billow.
typedef struct { float *out; const float *u, *v; int n, cx, cy, oct, kind; float gain; u32 seed; } Noise;
static void noiseRows(int a, int b, void *p) {
  Noise *k = p; int n = k->n;
  for (int j = a; j < b; j++) for (int i = 0; i < n; i++) {
    size_t at = (size_t)j * n + i; float x = k->u ? k->u[at] : (i + .5f) / n, y = k->v ? k->v[at] : (j + .5f) / n;
    float sum = 0, amp = 1, all = 0; int cx = k->cx, cy = k->cy;
    for (int o = 0; o < k->oct; o++) {
      float f = perlin(x * cx, y * cy, cx, cy, k->seed + o * 77u);
      if (k->kind == 1) f = 1 - 2 * fabsf(f); else if (k->kind == 2) f = 2 * fabsf(f) - .5f;
      sum += amp * f; all += amp; amp *= k->gain; cx *= 2; cy *= 2;
    }
    k->out[at] = sum / all;
  }
}
void noise(float *out, const float *u, const float *v, int n, int cx, int cy, int oct, float gain, int kind, u32 seed) { table(); Noise k = {out, u, v, n, cx, cy, oct, kind, gain, seed}; rows(n, noiseRows, &k); }

// Voronoi: distance to the nearest point, to the edge of its cell, its number, and the offset from it (in cells).
typedef struct { float *f1, *edge, *dx, *dy; int *id; const float *u, *v; int n, cx, cy; float jitter; u32 seed; } Cells;
static void cellRows(int a, int b, void *p) {
  Cells *k = p; int n = k->n, cx = k->cx, cy = k->cy;
  for (int j = a; j < b; j++) for (int i = 0; i < n; i++) {
    size_t at = (size_t)j * n + i; float x = (k->u ? k->u[at] : (i + .5f) / n) * cx, y = (k->v ? k->v[at] : (j + .5f) / n) * cy;
    int ix = (int)floorf(x), iy = (int)floorf(y); float best = 1e9f, bx = 0, by = 0; int id = 0;
    float px[25], py[25]; int c = 0;
    for (int t = iy - 2; t <= iy + 2; t++) for (int s = ix - 2; s <= ix + 2; s++) {
      int wx = ((s % cx) + cx) % cx, wy = ((t % cy) + cy) % cy; u32 h = hash(wx, wy, k->seed);
      float qx = s + .5f + k->jitter * ((h & 0xffff) / 65535.f - .5f) - x, qy = t + .5f + k->jitter * ((h >> 16) / 65535.f - .5f) - y;
      float d = qx * qx + qy * qy; px[c] = qx; py[c++] = qy;
      if (d < best) { best = d; bx = qx; by = qy; id = wy * cx + wx; }
    }
    if (k->edge) {
      float e = 1e9f;
      for (int q = 0; q < c; q++) { float ex = px[q] - bx, ey = py[q] - by, l = ex * ex + ey * ey; if (l < 1e-9f) continue; float d = (.5f * (px[q] + bx) * ex + .5f * (py[q] + by) * ey) / sqrtf(l); if (d < e) e = d; }
      k->edge[at] = e;
    }
    if (k->f1) k->f1[at] = sqrtf(best); if (k->id) k->id[at] = id; if (k->dx) { k->dx[at] = -bx; k->dy[at] = -by; }
  }
}
void cells(float *f1, float *edge, int *id, float *dx, float *dy, const float *u, const float *v, int n, int cx, int cy, float jitter, u32 seed) { Cells k = {f1, edge, dx, dy, id, u, v, n, cx, cy, jitter, seed}; rows(n, cellRows, &k); }

// ---- stones ------------------------------------------------------------------------------------------------------
// A stone is a block cut by planes, its edges worn by a p-norm: rough and sharp when freshly crushed, an egg when rolled by the sea.
#define MAXP 48
typedef struct { float m[MAXP][3]; int n, pow2; } Body;
static void body(Body *b, u64 seed, int planes, int pow2, float dmin, const float r[3], const float R[9]) {
  u64 s = seed; b->n = planes; b->pow2 = pow2; float off = uni(&s) * 6.28f;
  for (int i = 0; i < planes; i++) {
    float z = 1 - 2 * (i + .5f) / planes, a = i * 2.3999632f + off, q = sqrtf(1 - z * z);
    float v[3] = {q * cosf(a) + .34f * nrm(&s), q * sinf(a) + .34f * nrm(&s), z + .34f * nrm(&s)}, l = 1.f / sqrtf(v[0] * v[0] + v[1] * v[1] + v[2] * v[2] + 1e-9f);
    float d = dmin + (1 - dmin) * uni(&s); for (int c = 0; c < 3; c++) v[c] *= l / (d * r[c]);
    for (int c = 0; c < 3; c++) b->m[i][c] = R[c * 3] * v[0] + R[c * 3 + 1] * v[1] + R[c * 3 + 2] * v[2];
  }
}
static inline float hard(const Body *b, float x, float y, float up) { // top (up 1) or bottom (up -1) of the uncut block; <0 away from the body: NAN
  float z = 1e9f, low = -1e9f;
  for (int i = 0; i < b->n; i++) { const float *m = b->m[i]; float k = 1 - m[0] * x - m[1] * y, c = m[2] * up; if (c > 1e-7f) { float t = k / c; if (t < z) z = t; } else if (c < -1e-7f) { float t = k / c; if (t > low) low = t; } else if (k < 0) return NAN; }
  return z > low ? z * up : NAN;
}
static inline float top(const Body *b, float x, float y, float up) {
  float z = hard(b, x, y, up); if (z != z) return z;
  float q[MAXP];
  for (int it = 0; it < 6; it++) {
    float big = 1e-9f; for (int i = 0; i < b->n; i++) { const float *m = b->m[i]; q[i] = m[0] * x + m[1] * y + m[2] * z; if (q[i] > big) big = q[i]; }
    float sum = 0, slope = 0;
    for (int i = 0; i < b->n; i++) if (q[i] > .02f * big) { float r = q[i] / big, p = r; for (int k = 0; k < b->pow2; k++) p *= p; sum += p; slope += p / r * b->m[i][2]; }
    float root = sum; for (int k = 0; k < b->pow2; k++) root = sqrtf(root);
    float g = big * root, d = slope * root / sum; // G and dG/dz
    if (d * up < .02f * fabsf(d) + 1e-6f) return NAN;
    float step = (g - 1) / d; z -= step; if (fabsf(step) * fabsf(d) < .0015f) return z;
  }
  return z;
}
static void turn(float R[9], float yaw, float tx, float ty) {
  float cy = cosf(yaw), sy = sinf(yaw), cx = cosf(tx), sx = sinf(tx), cz = cosf(ty), sz = sinf(ty);
  // Rz(yaw) * Rx(tx) * Ry(ty)
  float A[9] = {cz, 0, sz, sx * sz, cx, -sx * cz, -cx * sz, sx, cx * cz};
  for (int c = 0; c < 3; c++) { R[c] = cy * A[c] - sy * A[3 + c]; R[3 + c] = sy * A[c] + cy * A[3 + c]; R[6 + c] = A[6 + c]; }
}
// Per stone: x y a b c yaw tilt planes pow2 dmin rough sink tries spread hold sag. Stones fall one after the other; each tries
// a few places round its own and stays where it lies lowest. sink: how far it nests into the ones below, as a share of c.
// hold > 0: does not fall but hangs with its middle at that height (metres, from -1e3 up). rest gets the height of its middle.
#define ST 16
void drop(float *H, int *id, int n, float px, const float *st, int count, int first, u64 seed, float *rest) {
  int mask = n - 1; table();
  for (int k = 0; k < count; k++) {
    const float *s = st + (size_t)k * ST; u64 q = seed * 7919u + (u64)k * 104729u, keep = q; float r[3] = {s[2], s[3], s[4]}, R[9], reach = 1.45f * fmaxf(r[0], r[1]);
    int tries = (int)s[12], planes = (int)s[7]; if (planes > MAXP) planes = MAXP; float bz = 1e9f, bx = s[0], by = s[1]; Body best, b;
    u64 shape = next(&q);
    for (int t = 0; t < (tries < 1 ? 1 : tries); t++) {
      float x = s[0] + (t ? s[13] * nrm(&q) : 0), y = s[1] + (t ? s[13] * nrm(&q) : 0);
      turn(R, s[5] + (t ? 1.2f * nrm(&q) : 0), s[6] * nrm(&q), s[6] * nrm(&q));
      body(&b, shape, planes, (int)s[8], s[9], r, R);
      if (s[14] != 0) { best = b; bz = s[14]; break; }
      float z0 = -1e9f, mean = 0; int g = 9, c = 0;
      for (int j = 0; j < g; j++) for (int i = 0; i < g; i++) {
        float ox = ((i + .5f) / g * 2 - 1) * reach * .8f, oy = ((j + .5f) / g * 2 - 1) * reach * .8f, zb = hard(&b, ox, oy, -1); if (zb != zb) continue;
        int ix = (int)floorf((x + ox) / px) & mask, iy = (int)floorf((y + oy) / px) & mask; float h = H[(size_t)iy * n + ix]; float up = h - zb; if (up > z0) z0 = up; mean += h; c++;
      }
      if (!c) { int ix = (int)floorf(x / px) & mask, iy = (int)floorf(y / px) & mask; z0 = H[(size_t)iy * n + ix] + r[2]; }
      if (z0 < bz) { bz = z0; bx = x; by = y; best = b; }
    }
    if (s[14] == 0) bz -= s[11] * r[2]; if (rest) rest[k] = bz;
    int x0 = (int)floorf((bx - reach) / px), x1 = (int)ceilf((bx + reach) / px), y0 = (int)floorf((by - reach) / px), y1 = (int)ceilf((by + reach) / px);
    float rough = s[10] * cbrtf(r[0] * r[1] * r[2]), fr = 2.2f / fmaxf(r[0], r[1]); u32 ns = (u32)keep;
    for (int j = y0; j <= y1; j++) for (int i = x0; i <= x1; i++) {
      float ox = (i + .5f) * px - bx, oy = (j + .5f) * px - by, z = top(&best, ox, oy, 1); if (z != z) continue;
      if (rough > 0) { float u = ox * fr + 40, v = oy * fr + 40; float w = perlin(u, v, 97, 97, ns) + .55f * (1 - 2 * fabsf(perlin(u * 2.3f, v * 2.3f, 211, 211, ns + 1))) + .4f * perlin(u * 5.1f, v * 5.1f, 499, 499, ns + 2) + .24f * perlin(u * 11.f, v * 11.f, 997, 997, ns + 3); z += rough * w; }
      size_t at = (size_t)(j & mask) * n + (i & mask); if (bz + z > H[at]) { H[at] = bz + z; id[at] = first + k; }
    }
  }
}

// ---- triangles: blades, straw, leaves, screws -------------------------------------------------------------------
// V: x, y in pixels (may lie outside: it wraps), z in metres, then k further values that are interpolated into A.
void triangles(float *H, int *id, float *A, int k, int n, const float *V, const int *T, const int *I, int count) {
  int mask = n - 1, w = 3 + k;
  for (int t = 0; t < count; t++) {
    const float *a = V + (size_t)T[3 * t] * w, *b = V + (size_t)T[3 * t + 1] * w, *c = V + (size_t)T[3 * t + 2] * w;
    float area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (fabsf(area) < 1e-9f) continue;
    float x0 = fminf(a[0], fminf(b[0], c[0])), x1 = fmaxf(a[0], fmaxf(b[0], c[0])), y0 = fminf(a[1], fminf(b[1], c[1])), y1 = fmaxf(a[1], fmaxf(b[1], c[1])), inv = 1 / area;
    for (int j = (int)ceilf(y0 - .5f); j <= (int)floorf(y1 - .5f); j++) for (int i = (int)ceilf(x0 - .5f); i <= (int)floorf(x1 - .5f); i++) {
      float x = i + .5f, y = j + .5f, wb = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) * inv, wc = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) * inv, wa = 1 - wb - wc;
      if (wa < 0 || wb < 0 || wc < 0) continue; float z = wa * a[2] + wb * b[2] + wc * c[2];
      size_t at = (size_t)(j & mask) * n + (i & mask); if (z <= H[at]) continue; H[at] = z; id[at] = I[t];
      for (int q = 0; q < k; q++) A[at * k + q] = wa * a[3 + q] + wb * b[3 + q] + wc * c[3 + q];
    }
  }
}

// ---- light -------------------------------------------------------------------------------------------------------
// How much of the sky each point sees over its neighbours (cosine weighted), dirs directions, out to reach pixels.
typedef struct { const float *H; float *out; int n, dirs; float px, reach, lean; } Sky;
static void skyRows(int a, int b, void *p) {
  Sky *k = p; int n = k->n, mask = n - 1, steps = 0; float dist[40]; for (float d = 1; d <= k->reach && steps < 40; d = fmaxf(d + 1, d * 1.42f)) dist[steps++] = d;
  int *ox = malloc(sizeof(int) * steps * k->dirs), *oy = malloc(sizeof(int) * steps * k->dirs); float *inv = malloc(sizeof(float) * steps * k->dirs);
  for (int d = 0; d < k->dirs; d++) for (int s = 0; s < steps; s++) { float t = 6.2831853f * (d + .25f * (s & 1)) / k->dirs; int x = (int)roundf(cosf(t) * dist[s]), y = (int)roundf(sinf(t) * dist[s]); ox[d * steps + s] = x; oy[d * steps + s] = y; inv[d * steps + s] = 1.f / (k->px * sqrtf((float)(x * x + y * y))); }
  for (int j = a; j < b; j++) for (int i = 0; i < n; i++) {
    float h = k->H[(size_t)j * n + i], sum = 0;
    for (int d = 0; d < k->dirs; d++) { float m = 0; for (int s = 0; s < steps; s++) { int q = d * steps + s; float t = (k->H[(size_t)((j + oy[q]) & mask) * n + ((i + ox[q]) & mask)] - h) * inv[q]; if (t > m) m = t; } sum += 1 / (1 + m * m); }
    k->out[(size_t)j * n + i] = sum / k->dirs;
  }
  free(ox); free(oy); free(inv);
}
void sky(const float *H, float *out, int n, float px, int dirs, float reach) { Sky k = {H, out, n, dirs, px, reach, 0}; rows(n, skyRows, &k); }
// Sun shadow for previews: 1 lit, 0 in the shade. (dx, dy) towards the sun, rise: its tangent.
typedef struct { const float *H; float *out; int n; float px, dx, dy, rise, reach; } Sun;
static void sunRows(int a, int b, void *p) {
  Sun *k = p; int n = k->n, mask = n - 1;
  for (int j = a; j < b; j++) for (int i = 0; i < n; i++) { float h = k->H[(size_t)j * n + i] + .3f * k->px, lit = 1;
    for (float d = 1; d < k->reach; d += fmaxf(1, d * .06f)) { int x = (int)roundf(i + k->dx * d) & mask, y = (int)roundf(j + k->dy * d) & mask; float over = k->H[(size_t)y * n + x] - h - k->rise * d * k->px, soft = 1 - over / (.05f * d * k->px + .5f * k->px); if (over > 0) { if (soft < lit) lit = soft; if (lit <= 0) { lit = 0; break; } } }
    k->out[(size_t)j * n + i] = lit; }
}
void sun(const float *H, float *out, int n, float px, float dx, float dy, float rise, float reach) { Sun k = {H, out, n, px, dx, dy, rise, reach}; rows(n, sunRows, &k); }

// ---- blur: three box passes each way, wrapping --------------------------------------------------------------------
typedef struct { const float *in; float *out; int n, r; } Box;
static void boxRows(int a, int b, void *p) { // blurs each row of in and writes it as a column of out
  Box *k = p; int n = k->n, mask = n - 1, r = k->r; float *t = malloc(sizeof(float) * n * 2), *u = t + n;
  for (int j = a; j < b; j++) { memcpy(t, k->in + (size_t)j * n, sizeof(float) * n);
    for (int pass = 0; pass < 3; pass++) { double s = 0; for (int i = -r; i <= r; i++) s += t[i & mask]; double inv = 1. / (2 * r + 1); for (int i = 0; i < n; i++) { u[i] = (float)(s * inv); s += t[(i + r + 1) & mask] - t[(i - r) & mask]; } float *w = t; t = u; u = w; }
    for (int i = 0; i < n; i++) k->out[(size_t)i * n + j] = t[i]; }
  free(t < u ? t : u);
}
void blur(const float *in, float *out, int n, int rx, int ry) { float *m = malloc(sizeof(float) * n * n); Box a = {in, m, n, rx}; rows(n, boxRows, &a); Box b = {m, out, n, ry}; rows(n, boxRows, &b); free(m); }
