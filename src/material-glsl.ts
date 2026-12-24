import book from './material-book.json'

// The shader half of material-library.ts: how a surface reads the real ground
// that art/materials lays out. Everything is in metres, so a stone has its
// size on every road, field and hill.

type Card = { size: number, depth: number, spin?: number, slide?: number, paint?: boolean, colour: number[], rough: number }
const cards = book as Record<string, Card>

/** The surfaces of the ground, in the order of their layers. The first three lie under the car and have arrays of their own, twice as sharp. */
export const grounds = ['gravel-loose', 'gravel-hard', 'turf', 'mud', 'moss', 'cliff', 'scree', 'snow', 'shingle', 'sand', 'asphalt', 'heath', 'stubble'] as const
export const nearGrounds = 3
export type GroundId = typeof grounds[number]
export const layerOf = (id: GroundId) => grounds.indexOf(id)
export const cardOf = (id: string): Card => cards[id] ?? { size: 2, depth: .03, colour: [.13, .12, .1], rough: .9 }

const list = (pick: (card: Card) => number) => 'float[](' + grounds.map(id => pick(cardOf(id)).toFixed(5)).join(', ') + ')'
/** GROUND_GRAVEL_LOOSE and so on: the numbers of the layers. */
const names = grounds.map((id, i) => '#define GROUND_' + id.toUpperCase().replace(/-/g, '_') + ' ' + i).join('\n')

/**
 * Paste ahead of main(). Needs the uniforms of groundUniforms (material-library.ts): four textures, or two if you
 * #define GROUND_NEAR ahead of it, for a shader that only reads gravel and turf.
 * p is a place on the surface in metres, dx and dy its dFdx and dFdy (take them outside of any branch).
 */
export const groundGLSL = /* glsl */`
#ifndef GROUND_LIBRARY
#define GROUND_LIBRARY
${names}
uniform highp sampler2DArray groundColour; // rgb reflectance, a height 0..1
uniform highp sampler2DArray groundRelief; // rg slope of the surface as nx ny, b roughness, a open sky
#ifndef GROUND_NEAR
uniform highp sampler2DArray groundColourFar, groundReliefFar; // the same from layer ${nearGrounds} on, half as sharp
#endif
const float groundSize[${grounds.length}] = ${list(c => c.size)};
const float groundDepth[${grounds.length}] = ${list(c => c.depth)};
const float groundSpin[${grounds.length}] = ${list(c => c.spin ?? 1)}; // how far a piece may be turned
const float groundSlide[${grounds.length}] = ${list(c => c.slide ?? 1)}; // and be moved along p.y: the beds of a cliff stay level

struct Ground {
  vec3 colour;  // linear reflectance
  float height; // metres, 0 at the deepest hollow of this surface
  vec2 slope;   // rise per metre along p.x and p.y
  float rough;  // Three's roughness
  float open;   // how much sky a point sees: multiply into fill light
};

vec2 groundHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
vec2 groundSlope(vec2 n) { return -n / sqrt(max(1. - dot(n, n), .04)); }

// Three overlapping hexagons cover the ground, each cut from its own place of the picture and turned its own way.
// A pixel asks only for those that reach it, and higher ground wins where two meet, so no stone is ever half there.
struct GroundCut { vec2 at; vec2 turn; float share; };
void groundCuts(int id, vec2 uv, out GroundCut cuts[3]) {
  vec2 skew = mat2(1., 0., -.57735027, 1.15470054) * uv * 1.15;
  vec2 base = floor(skew), f = fract(skew);
  float flip = step(1., f.x + f.y);
  vec3 w = flip < .5 ? vec3(1. - f.x - f.y, f.x, f.y) : vec3(f.x + f.y - 1., 1. - f.x, 1. - f.y);
  vec2 corner[3];
  corner[0] = base + flip; corner[1] = base + (flip < .5 ? vec2(1., 0.) : vec2(0., 1.)); corner[2] = base + (flip < .5 ? vec2(0., 1.) : vec2(1., 0.));
  for (int i = 0; i < 3; i++) {
    vec2 h = groundHash(corner[i] + float(id) * 17.);
    float a = (h.x - .5) * 6.2831853 * groundSpin[id];
    cuts[i].turn = vec2(cos(a), sin(a));
    cuts[i].at = mat2(cuts[i].turn.x, cuts[i].turn.y, -cuts[i].turn.y, cuts[i].turn.x) * uv + h * vec2(7.31, 5.77 * groundSlide[id]);
    cuts[i].share = w[i] / max(w.x, max(w.y, w.z));
  }
}
vec2 groundTurn(vec2 v, vec2 t) { return vec2(t.x * v.x - t.y * v.y, t.y * v.x + t.x * v.y); }
vec2 groundBack(vec2 v, vec2 t) { return vec2(t.x * v.x + t.y * v.y, t.x * v.y - t.y * v.x); }

Ground groundRead(int id, vec2 at, vec2 dx, vec2 dy, out float high) {
  vec4 c, r;
#ifndef GROUND_NEAR
  if (id >= ${nearGrounds}) { vec3 q = vec3(at, float(id - ${nearGrounds})); c = textureGrad(groundColourFar, q, dx, dy); r = textureGrad(groundReliefFar, q, dx, dy); } else
#endif
  { vec3 q = vec3(at, float(id)); c = textureGrad(groundColour, q, dx, dy); r = textureGrad(groundRelief, q, dx, dy); }
  high = c.a;
  return Ground(c.rgb, c.a * groundDepth[id], groundSlope(r.rg * 2.007843 - 1.003922), r.b, r.a);
}

float groundHigh(int id, vec2 at, float lod) {
#ifndef GROUND_NEAR
  if (id >= ${nearGrounds}) return textureLod(groundColourFar, vec3(at, float(id - ${nearGrounds})), lod - 1.).a;
#endif
  return textureLod(groundColour, vec3(at, float(id)), lod).a;
}

/** The plain picture, which repeats after groundSize: for narrow strips and for anything laid out by hand. */
Ground groundPlain(int id, vec2 p, vec2 dx, vec2 dy) {
  float k = 1. / groundSize[id], high;
  return groundRead(id, p * k, dx * k, dy * k, high);
}

Ground groundJoin(int id, GroundCut cuts[3], vec2 dx, vec2 dy) {
  Ground sum = Ground(vec3(0.), 0., vec2(0.), 0., 0.);
  float all = 0.;
  for (int i = 0; i < 3; i++) {
    float w = cuts[i].share;
    w *= w * w; w *= w;
    if (w < .03) continue;
    vec2 t = cuts[i].turn;
    float high;
    Ground g = groundRead(id, cuts[i].at, groundTurn(dx, t), groundTurn(dy, t), high);
    w *= .04 + high * high * high;
    g.slope = groundBack(g.slope, t);
    sum.colour += w * g.colour; sum.height += w * g.height; sum.slope += w * g.slope; sum.rough += w * g.rough; sum.open += w * g.open;
    all += w;
  }
  all = 1. / max(all, 1e-6);
  return Ground(sum.colour * all, sum.height * all, sum.slope * all, sum.rough * all, sum.open * all);
}

/** Ground without a visible repeat. Reads two to six textures, three on average. */
Ground ground(int id, vec2 p, vec2 dx, vec2 dy) {
  float k = 1. / groundSize[id];
  GroundCut cuts[3];
  groundCuts(id, p * k, cuts);
  return groundJoin(id, cuts, dx * k, dy * k);
}

/**
 * The same with depth, for what lies within about 25 m of the lens: stones stand out, hide each other and throw shadows.
 * eye: unit vector towards the lens, sun: towards the light, both with xy along p and z out of the surface.
 * steps 8 to 24. lit gets the shadow the relief throws on itself, 1 in the sun. The surface keeps its place at the
 * highest stones; everything else lies below.
 */
Ground groundDeep(int id, vec2 p, vec2 dx, vec2 dy, vec3 eye, vec3 sun, int steps, out float lit) {
  float k = 1. / groundSize[id], tall = min(groundDepth[id] * k, .03), shade = 0., all = 0.; // blocks as tall as those of a scree would show their stretched sides
  vec2 gx = dx * k, gy = dy * k;
  GroundCut cuts[3];
  groundCuts(id, p * k, cuts);
  vec2 run = -eye.xy / max(eye.z, .16) * tall;
  float lod = max(0., .5 * log2(max(dot(gx, gx), dot(gy, gy)) * 4194304.) - 1.);
  for (int i = 0; i < 3; i++) {
    float w = cuts[i].share;
    w *= w * w;
    if (w * w < .03) continue;
    vec2 t = cuts[i].turn, dir = groundTurn(run, t), at = cuts[i].at;
    // More steps where the view is flat and the relief tall, then halve the last one until the edge is sharp.
    int count = int(clamp(float(steps) * (.6 + 1.7 * (1. - eye.z)) * clamp(tall * 15., .55, 2.2), 5., 72.));
    float stepped = 1. / float(count), ray = 1., before = 1., here = 1., last = 1.;
    for (int s = 0; s < count; s++) {
      here = groundHigh(id, at + dir * (1. - ray), lod);
      if (here >= ray) break;
      last = here; before = ray; ray -= stepped;
    }
    for (int s = 0; s < 4; s++) {
      float middle = .5 * (before + ray), h = groundHigh(id, at + dir * (1. - middle), lod);
      if (h >= middle) { ray = middle; here = h; } else { before = middle; last = h; }
    }
    float a = before - last, b = here - ray, hit = mix(before, ray, clamp(a / max(a + b, 1e-4), 0., 1.));
    at += dir * (1. - hit);
    cuts[i].at = at;
    vec2 up = groundTurn(sun.xy, t) / max(sun.z, .08) * tall;
    float cover = 0.;
    for (int s = 1; s <= 6; s++) {
      float rise = float(s) * float(s) / 36. * .6;
      cover = max(cover, (groundHigh(id, at + up * rise, lod) - hit - rise - .02) / (.05 + .35 * rise));
    }
    w *= w * (.04 + hit * hit * hit);
    shade += w * (1. - clamp(cover, 0., 1.)); all += w;
  }
  lit = all > 0. ? shade / all : 1.;
  return groundJoin(id, cuts, gx, gy);
}

/** The same ground seen from far off: its pattern grows with distance, so a hillside never turns into flat paint. */
Ground groundFar(int id, vec2 p, vec2 dx, vec2 dy) {
  float k = 1. / groundSize[id];
  float level = max(0., log2(max(length(dx), length(dy)) * k * 150.)), a = floor(level), share = smoothstep(.25, .75, level - a);
  float s = exp2(-a) * k, high;
  vec2 off = vec2(.37, .71) * a;
  Ground g = groundRead(id, p * s + off, dx * s, dy * s, high);
  if (share > .01) {
    s *= .5;
    Ground h = groundRead(id, p * s + off + vec2(.37, .71), dx * s, dy * s, high);
    g = Ground(mix(g.colour, h.colour, share), mix(g.height, h.height, share), mix(g.slope, h.slope, share), mix(g.rough, h.rough, share), mix(g.open, h.open, share));
  }
  return g;
}

/** Two surfaces meet where one stands higher than the other. share 0 is a, 1 is b; soft is the seam in metres. */
Ground groundMix(Ground a, Ground b, float share, float soft) {
  if (share <= 0.) return a;
  if (share >= 1.) return b;
  float span = a.height + b.height + .01, lift = (b.height - a.height) / span + (share * 2. - 1.) * 1.25;
  float w = smoothstep(-.5, .5, lift / max(soft / span, .02));
  return Ground(mix(a.colour, b.colour, w), mix(a.height, b.height, w), mix(a.slope, b.slope, w), mix(a.rough, b.rough, w), mix(a.open, b.open, w));
}

/** Rain. wet 0..1 darkens and polishes; water is the height in metres up to which the hollows stand full. */
Ground groundWet(Ground g, float wet, float water) {
  float pool = smoothstep(-.0015, .0015, water - g.height), damp = max(wet, smoothstep(.012, 0., g.height - water) * step(1e-5, water));
  float porous = clamp((g.rough - .45) * 2., 0., 1.);
  g.colour = mix(g.colour, g.colour * mix(vec3(.72), vec3(.42, .40, .38), porous), damp);
  g.rough = mix(g.rough, mix(g.rough * .55, .32, .5 * porous), damp);
  g.colour = mix(g.colour, g.colour * .8, pool); g.rough = mix(g.rough, .05, pool); g.slope *= 1. - pool; g.open = mix(g.open, 1., pool); g.height = max(g.height, water);
  return g;
}

/**
 * How much of the sun reaches into a surface whose own shadows are too fine to draw: multiply direct light with it.
 * high is dot(surface normal before any relief, sun). The colour maps hold no shade, so without this gaps stay bright.
 */
float groundShade(Ground g, float high) { return mix(g.open * sqrt(g.open), 1., smoothstep(.25, 1., high)); }

/** Tilts a normal by slopes along two directions in the same space as the normal. Several slopes simply add up. */
vec3 groundNormal(vec3 n, vec3 along, vec3 across, vec2 slope) {
  vec3 g = along * slope.x + across * slope.y;
  return normalize(n - (g - n * dot(n, g)));
}

/** A steep face in world space: the two sides that see it best (Quilez' biplanar mapping). Returns the bent normal too. */
Ground groundFace(int id, vec3 p, vec3 n, vec3 dx, vec3 dy, out vec3 bent) {
  vec3 a = abs(n);
  vec3 w = a * a * a * a; w /= w.x + w.y + w.z;
  Ground sum = Ground(vec3(0.), 0., vec2(0.), 0., 0.);
  vec3 tilt = vec3(0.);
  float all = 0.;
  for (int i = 0; i < 3; i++) {
    float share = w[i];
    if (share < .12) continue;
    share -= .12;
    vec2 q = i == 0 ? p.zy : i == 1 ? p.xz : p.xy, qx = i == 0 ? dx.zy : i == 1 ? dx.xz : dx.xy, qy = i == 0 ? dy.zy : i == 1 ? dy.xz : dy.xy;
    Ground g = ground(id, q, qx, qy);
    vec3 s = i == 0 ? vec3(0., g.slope.y, g.slope.x) : i == 1 ? vec3(g.slope.x, 0., g.slope.y) : vec3(g.slope, 0.);
    sum.colour += share * g.colour; sum.height += share * g.height; sum.rough += share * g.rough; sum.open += share * g.open; tilt += share * s; all += share;
  }
  all = 1. / all;
  tilt *= all;
  bent = normalize(n - (tilt - n * dot(n, tilt)));
  return Ground(sum.colour * all, sum.height * all, vec2(0.), sum.rough * all, sum.open * all);
}
#endif
`
