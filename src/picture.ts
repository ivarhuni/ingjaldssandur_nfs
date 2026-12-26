import * as T from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { aerialUniforms } from './aerial-fog'
import type { GpuTimer } from './gpu-timer'
import type { Focus } from './focus'
import { gradeShader, gradeUniforms } from './grade'
import { transferGLSL } from './hdr'
import { LateLight, lateUniforms } from './late-light'
import { oneDistance, plainLight } from './light-formats'
import { forMap, linkAhead } from './link-ahead'
import { toneCurveGLSL } from './tone-curve'
import { maxBodies, type Moving } from './camera-motion'

// From the drawn light to the finished picture. High runs, in order: contact
// (half-size distance, ambient occlusion and a short shadow towards the sun,
// both without noise in the result), motion (how far each half pixel travels
// while the shutter is open), smoke and sparks (late-light.ts: whatever flies
// on its own, laid over the exposure), glow (a pyramid of scattered light and shafts
// past the ridges) and the present pass, which exposes, develops and grades.
// Low and Medium keep the glow and the present pass. Every pass reads only the
// current frame, so nothing smears after a cut, a restart or a resize.
// A lens that is asked to focus (focus.ts) adds three more, which a race never pays for.

/** One lens in the frame: its camera and its rectangle in drawing-buffer pixels. */
export type Eye = { camera: T.PerspectiveCamera, x: number, y: number, w: number, h: number, /** Whose picture this is, when two people drive. */ seat?: 0 | 1, moving?: Moving, focus?: Focus }
/** How a frame with two lenses is divided: lens two owns pixels where x*px + y*py + z > 0. */
export type Seam = { x: number, y: number, z: number }
const whole: Seam = { x: 0, y: 0, z: -1 }

const vertexShader = 'void main(){gl_Position=vec4(position,1.);}'
const levels = 6

// The lens of a pixel, its distance in metres and its place in view space.
const eyesGLSL = /* glsl */`
  uniform vec4 rays[2];   // pixel to slope: xy = p * rays.xy + rays.zw
  uniform vec3 depths[2]; // 1/near - 1/far, 1/far, pixels per unit slope
  uniform vec3 seam;
  int eyeAt(vec2 p) { return dot(p, seam.xy) + seam.z > 0. ? 1 : 0; }
  float metres(float d, int e) { return 1. / ((1. - d) * depths[e].x + depths[e].y); }
  vec3 placed(vec2 p, float z, int e) { return vec3((p * rays[e].xy + rays[e].zw) * z, -z); }
`

const halveShader = /* glsl */`
  uniform highp sampler2D relief;
  ${eyesGLSL}
  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy) * 2, hi = textureSize(relief, 0) - 1;
    float d = texelFetch(relief, min(p, hi), 0).r;
    gl_FragColor = vec4(d >= 1. ? 1e5 : metres(d, eyeAt(vec2(p) + .5)), 0., 0., 1.);
  }
`

// Horizon-based occlusion (Jiménez and others, 2016): three slices with five
// taps a side, turned by a 4 x 4 pattern that the blur averages out exactly.
// The same walk also marches a short way towards the sun for the shadows a
// shadow map cannot hold: a tyre on gravel, a stone, a mirror on a door.
const contactShader = /* glsl */`
  uniform highp sampler2D halfDepth;
  uniform vec3 suns[2];
  uniform float sunny;
  ${eyesGLSL}
  const float PI = 3.14159265, REACH = 1.7;
  float dist(ivec2 q) { return texelFetch(halfDepth, clamp(q, ivec2(0), textureSize(halfDepth, 0) - 1), 0).r; }
  vec2 centre(ivec2 q) { return vec2(q * 2) + .5; }
  void main() {
    ivec2 q = ivec2(gl_FragCoord.xy);
    vec2 at = centre(q);
    int e = eyeAt(at);
    float z = dist(q);
    float code = clamp(log2(z) * .08333333 + .42, 0., 1.) * 255.;
    vec2 packed_ = vec2(floor(code) / 255., fract(code));
    if (z > 130.) { gl_FragColor = vec4(1., 1., packed_); return; }
    vec3 P = placed(at, z, e);
    float l = dist(q - ivec2(1, 0)), r = dist(q + ivec2(1, 0)), d = dist(q - ivec2(0, 1)), u = dist(q + ivec2(0, 1));
    vec3 dx = abs(l - z) < abs(r - z) ? P - placed(centre(q - ivec2(1, 0)), l, e) : placed(centre(q + ivec2(1, 0)), r, e) - P;
    vec3 dy = abs(d - z) < abs(u - z) ? P - placed(centre(q - ivec2(0, 1)), d, e) : placed(centre(q + ivec2(0, 1)), u, e) - P;
    vec3 N = normalize(cross(dx, dy)), V = normalize(-P);
    if (dot(N, V) < 0.) N = -N;
    float turn = float((((q.x + q.y) & 3) << 2) + (q.x & 3)) / 16., shift = float((q.y - q.x) & 3) * .25 + .125;
    float spread = min(REACH * depths[e].z * .5 / z, float(textureSize(halfDepth, 0).y) * .11);
    float open = 0.;
    for (int s = 0; s < 3; s++) {
      float phi = (float(s) + turn) * PI / 3.;
      vec2 w = vec2(cos(phi), sin(phi));
      vec3 D = vec3(w, 0.), O = D - dot(D, V) * V;
      vec3 axis = normalize(cross(O, V));
      vec3 flatN = N - axis * dot(N, axis);
      float size = length(flatN);
      float n = (dot(O, flatN) < 0. ? -1. : 1.) * acos(clamp(dot(flatN, V) / max(size, 1e-4), 0., 1.));
      float lowA = cos(n + PI * .5), lowB = cos(n - PI * .5), a = lowA, b = lowB;
      for (int t = 0; t < 5; t++) {
        float f = (float(t) + shift) * .2;
        vec2 step_ = w * (f * f * spread + 1.);
        ivec2 qa = q + ivec2(floor(step_ + .5)), qb = q - ivec2(floor(step_ + .5));
        vec3 A = placed(centre(qa), dist(qa), e) - P, B = placed(centre(qb), dist(qb), e) - P;
        float la = length(A), lb = length(B);
        a = max(a, mix(lowA, dot(A, V) / max(la, 1e-4), clamp((REACH - la) / (.62 * REACH), 0., 1.)));
        b = max(b, mix(lowB, dot(B, V) / max(lb, 1e-4), clamp((REACH - lb) / (.62 * REACH), 0., 1.)));
      }
      float h0 = -acos(clamp(b, -1., 1.)), h1 = acos(clamp(a, -1., 1.));
      open += size * .25 * ((cos(n) + 2. * h0 * sin(n) - cos(2. * h0 - n)) + (cos(n) + 2. * h1 * sin(n) - cos(2. * h1 - n)));
    }
    float light = pow(clamp(open / 3., .02, 1.), 1.45);
    float lit = 1.;
    if (sunny > 0. && z < 60.) {
      vec3 S = suns[e];
      float facing = dot(N, S);
      if (facing > .02) {
        float reach = min(.85, .05 + z * .05);
        vec3 from = P + N * (.004 + z * .0016);
        for (int t = 0; t < 9; t++) {
          vec3 X = from + S * reach * (float(t) + .35 + shift) / 9.;
          if (X.z > -.05) break;
          vec2 p = (X.xy / -X.z - rays[e].zw) / rays[e].xy;
          float gap = -X.z - dist(ivec2(p * .5));
          if (gap > .006 + z * .0012 && gap < .30 + z * .012) { lit = min(lit, .12 + float(t) * .075); break; }
        }
        lit = mix(1., lit, sunny * smoothstep(.02, .14, facing) * (1. - smoothstep(38., 60., z)));
      }
    }
    gl_FragColor = vec4(mix(light, 1., smoothstep(80., 130., z)), lit, packed_);
  }
`

const smoothContact = /* glsl */`
  uniform sampler2D shelter;
  void main() {
    ivec2 q = ivec2(gl_FragCoord.xy), hi = textureSize(shelter, 0) - 1;
    vec4 c = texelFetch(shelter, q, 0);
    float z = c.b + c.a / 255., total = 0.;
    vec2 sum = vec2(0.);
    for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
      vec4 s = texelFetch(shelter, clamp(q + ivec2(x, y), ivec2(0), hi), 0);
      float w = 1. - smoothstep(.0008, .0045, abs(s.b + s.a / 255. - z)) + 1e-4;
      sum += s.rg * w;
      total += w;
    }
    gl_FragColor = vec4(sum / total, c.ba);
  }
`

// How far a point moves on the picture while the shutter is open: from the
// lens's own travel for the world, and from its own for whatever is inside a
// moving vehicle's box. A chase camera that keeps up leaves its car sharp.
const motionShader = /* glsl */`
  uniform highp sampler2D halfDepth;
  uniform mat4 past[2];
  uniform vec4 boxes[2];
  uniform vec2 shutter;  // per lens: exposure over frame time, 0 for a still
  uniform float limit;
  uniform ivec2 bodies;
  uniform mat4 inside[${2 * maxBodies}];
  uniform mat4 gone[${2 * maxBodies}];
  uniform vec4 extent[${2 * maxBodies}]; // half size, and the centre's height
  ${eyesGLSL}
  void main() {
    ivec2 q = ivec2(gl_FragCoord.xy);
    vec2 at = vec2(q * 2) + .5;
    int e = eyeAt(at);
    float z = texelFetch(halfDepth, q, 0).r, open = e == 0 ? shutter.x : shutter.y;
    if (open <= 0.) { gl_FragColor = vec4(0., 0., z, 0.); return; }
    // The dash, the bars and the driver's own hands ride along with the lens (cockpit/material.ts, foremost).
    if (z < .46) { gl_FragColor = vec4(0., 0., z, 1.); return; }
    vec4 here = vec4(placed(at, min(z, 4000.), e), 1.);
    vec4 before = past[e] * here;
    float own = 0.;
    int first = e * ${maxBodies}, last = first + bodies[e];
    if (z < 90.) for (int i = first; i < last; i++) {
      vec4 local = inside[i] * here;
      vec3 far = abs(local.xyz - vec3(0., extent[i].w, 0.)) - extent[i].xyz;
      if (max(far.x, max(far.y, far.z)) < 0.) { before = gone[i] * local; own = 1.; break; }
    }
    vec4 box = boxes[e];
    vec2 was = before.w > .01 ? box.xy + (before.xy / before.w * .5 + .5) * box.zw : at;
    vec2 travel = (at - was) * open;
    float size = length(travel);
    gl_FragColor = vec4(travel * min(1., limit / max(size, 1e-3)), z, own);
  }
`

// What the open shutter gathers, at half size: a moving pixel has no fine
// detail along its path, and the present pass keeps every still one at full
// size. Fixed, even taps. No noise: gravel must not sparkle.
const exposeShader = /* glsl */`
  uniform sampler2D colour;
  uniform sampler2D travel;
  ${eyesGLSL}
  void main() {
    ivec2 q = ivec2(gl_FragCoord.xy);
    vec4 own = texelFetch(travel, q, 0);
    vec2 size = vec2(textureSize(colour, 0)), at = vec2(q * 2) + 1.;
    vec3 still = textureLod(colour, at / size, 0.).rgb;
    float len = length(own.xy);
    if (len < 1.) { gl_FragColor = vec4(still, 1.); return; }
    int lens = eyeAt(at), n = int(clamp(ceil(len * .17), 2., 8.));
    vec3 sum = still * still;
    float total = 1.;
    for (int i = 1; i <= n; i++) {
      vec2 off = own.xy * (float(i) / (float(n) + .5) * .5);
      for (int side = -1; side < 2; side += 2) {
        vec2 there = at + off * float(side);
        vec4 s = textureLod(travel, there / size, 0.);
        // The car in front keeps its edge: nothing sharp is smeared into the
        // road behind it.
        float w = s.z < own.z * .92 - .2 ? smoothstep(.25, .75, length(s.xy) / len) : 1.;
        if (eyeAt(there) != lens) w = 0.;
        vec3 c = textureLod(colour, there / size, 0.).rgb;
        sum += c * c * w;
        total += w;
      }
    }
    gl_FragColor = vec4(sqrt(sum / total), 1.);
  }
`

// ---- the lens out of focus ----------------------------------------------
/** The widest disc, in half-size pixels at 1080 lines. */
const widest = 17
// The finished light at half size, with how far each pixel is out of focus:
// the radius of its disc, below zero for what stands nearer than the sharp part.
const softenShader = /* glsl */`
  uniform sampler2D colour, shelter, travel, exposure_, sparks, smoke;
  uniform highp sampler2D halfDepth;
  uniform bool moving, burning, smoking;
  uniform vec4 focus;      // 1/nearest and 1/furthest sharp metre, radius per 1/metre, widest
  ${transferGLSL}
  void main() {
    ivec2 q = ivec2(gl_FragCoord.xy);
    vec2 uv = gl_FragCoord.xy * 2. / vec2(textureSize(colour, 0));
    float near = 1. / texelFetch(halfDepth, q, 0).r;
    vec4 raw = textureLod(colour, uv, 0.);
    if (moving) raw.rgb = mix(raw.rgb, textureLod(exposure_, uv, 0.).rgb, smoothstep(1.5, 5., length(texelFetch(travel, q, 0).xy)));
    vec3 light = toLight(raw.rgb);
    float fill = 1. - clamp(raw.a, 0., 1.);
    vec2 s = texelFetch(shelter, q, 0).rg;
    light *= mix(1., s.x, fill) * mix(1., s.y, (1. - fill) * smoothstep(.01, .08, fill));
    if (smoking) { vec4 c = texelFetch(smoke, q, 0); light = light * (1. - c.a) + c.rgb; }
    if (burning) light += textureLod(sparks, uv, 0.).rgb;
    float disc = near < focus.y ? (focus.y - near) * focus.z : near > focus.x ? (focus.x - near) * focus.z : 0.;
    gl_FragColor = vec4(min(light, vec3(32.)), clamp(disc, -focus.w, focus.w));
  }
`
// Every pixel gathers the discs that reach it, along one spiral of even steps
// (after Dennis Gustafsson, 2018). What lies further off never spreads over
// something sharp in front of it, and what is near does. Alpha says how much of
// this takes the place of the sharp picture.
const spreadShader = /* glsl */`
  uniform sampler2D from;
  uniform vec4 focus;
  const float STEP = 1.05;
  void main() {
    vec2 px = 1. / vec2(textureSize(from, 0)), uv = gl_FragCoord.xy * px;
    vec4 own = texelFetch(from, ivec2(gl_FragCoord.xy), 0);
    float size = abs(own.a), total = 1., over = 0.;
    vec3 sum = own.rgb;
    float turn = 0.;
    for (float r = STEP; r < focus.w; r += STEP / r) {
      vec4 s = textureLod(from, uv + vec2(cos(turn), sin(turn)) * px * r, 0.);
      float disc = abs(s.a);
      if (s.a > own.a) disc = min(disc, size * 2.);
      float m = smoothstep(r - .5, r + .5, disc);
      sum += mix(sum / total, s.rgb, m);
      if (s.a < own.a - .5 && s.a < 0.) over += m;
      total += 1.;
      turn += 2.39996323;
    }
    gl_FragColor = vec4(sum / total, max(smoothstep(.3, 1.1, size), smoothstep(0., .30, over / total)));
  }
`
// The spiral leaves a faint weave in a wide disc. A small tent takes it out.
const evenShader = /* glsl */`
  uniform sampler2D from, sharp;
  void main() {
    ivec2 q = ivec2(gl_FragCoord.xy), hi = textureSize(from, 0) - 1;
    vec4 c = texelFetch(from, q, 0), sum = c * 4.;
    float own = texelFetch(sharp, q, 0).a, wide = smoothstep(1., 4., max(abs(own), c.a * 2.)), total = 4.;
    for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
      if (x == 0 && y == 0) continue;
      ivec2 p = clamp(q + ivec2(x, y), ivec2(0), hi);
      float w = (x == 0 || y == 0 ? 2. : 1.) * wide * (1. - smoothstep(1.5, 5., abs(texelFetch(sharp, p, 0).a - own)));
      sum += texelFetch(from, p, 0) * w;
      total += w;
    }
    gl_FragColor = sum / total;
  }
`

const firstGlow = /* glsl */`
  uniform sampler2D colour;
  uniform float floor_;
  #ifdef LATE
    uniform sampler2D sparks, smoke;
    uniform bool burning, smoking;
  #endif
  vec3 glowLight(vec2 uv) {
    // Never below nought: one pixel of dark light here would divide by nought in the
    // weights of main() and stand as a white disc over half the sky.
    vec3 c = clamp(textureLod(colour, uv, 0.).rgb, 0., 7.);
    c = c * c * (.30 * c + .70);              // close to the sRGB curve, cheap
    #ifdef LATE
      if (smoking) { vec4 s = textureLod(smoke, uv, 0.); c = c * (1. - clamp(s.a, 0., 1.)) + clamp(s.rgb, 0., 12.); }
      if (burning) c += clamp(textureLod(sparks, uv, 0.).rgb, 0., 40.);
    #endif
    float top = max(c.r, max(c.g, c.b));
    // Everything scatters a little. Lamps, sparks and sun glints scatter most.
    return c * (floor_ + (1. - floor_) * smoothstep(.85, 2.4, top)) / (1. + .10 * top);
  }
  void main() {
    vec2 px = 1. / vec2(textureSize(colour, 0)), uv = gl_FragCoord.xy * 2. * px;
    vec3 a = glowLight(uv + px * vec2(-1., -1.)), b = glowLight(uv + px * vec2(1., -1.));
    vec3 c = glowLight(uv + px * vec2(-1., 1.)), d = glowLight(uv + px * vec2(1., 1.));
    // Weigh by brightness, or a single hot pixel would flash a whole halo.
    vec4 w = 1. / (1. + vec4(dot(a, vec3(.34)), dot(b, vec3(.34)), dot(c, vec3(.34)), dot(d, vec3(.34))));
    gl_FragColor = vec4((a * w.x + b * w.y + c * w.z + d * w.w) / dot(w, vec4(1.)), 1.);
  }
`
const lessGlow = /* glsl */`
  uniform sampler2D from;
  void main() {
    vec2 px = 1. / vec2(textureSize(from, 0)), uv = gl_FragCoord.xy * 2. * px;
    #define G(x, y) textureLod(from, uv + px * vec2(x, y), 0.).rgb
    vec3 inner = G(-1., -1.) + G(1., -1.) + G(-1., 1.) + G(1., 1.);
    vec3 cross_ = G(0., -2.) + G(-2., 0.) + G(2., 0.) + G(0., 2.);
    vec3 corner = G(-2., -2.) + G(2., -2.) + G(-2., 2.) + G(2., 2.);
    gl_FragColor = vec4(inner * .125 + G(0., 0.) * .125 + cross_ * .0625 + corner * .03125, 1.);
  }
`
const moreGlow = /* glsl */`
  uniform sampler2D from;
  uniform float keep;
  void main() {
    vec2 px = 1. / vec2(textureSize(from, 0)), uv = gl_FragCoord.xy * .5 * px;
    #define G(x, y) textureLod(from, uv + px * vec2(x, y), 0.).rgb
    vec3 c = G(0., 0.) * 4. + (G(-1., 0.) + G(1., 0.) + G(0., -1.) + G(0., 1.)) * 2. + G(-1., -1.) + G(1., -1.) + G(-1., 1.) + G(1., 1.);
    gl_FragColor = vec4(c * (keep / 16.), 1.);
  }
`
// Light that streams past a ridge or a cloud edge: sky near the sun, smeared
// away from it in two passes of twelve taps (144 in effect). Land and cars
// block it, which is what draws the shafts.
const shaftShader = /* glsl */`
  uniform sampler2D from;
  uniform highp sampler2D halfDepth;
  uniform vec2 sunAt;
  uniform float reach;
  uniform bool first;
  uniform float aspect;
  void main() {
    vec2 size = vec2(textureSize(from, 0)), uv = gl_FragCoord.xy / vec2(textureSize(halfDepth, 0)) * 2.;
    vec2 way = (sunAt - uv) * reach / 12.;
    vec3 sum = vec3(0.);
    float total = 0.;
    for (int i = 0; i < 12; i++) {
      vec2 p = uv + way * float(i);
      vec3 c = vec3(0.);
      if (all(greaterThanEqual(p, vec2(0.))) && all(lessThan(p, vec2(1.)))) {
        c = textureLod(from, p, 0.).rgb;
        if (first) {
          vec2 off = (p - sunAt) * vec2(aspect, 1.);
          float sky = step(9e3, texelFetch(halfDepth, ivec2(p * vec2(textureSize(halfDepth, 0))), 0).r);
          c *= sky * exp(-dot(off, off) * 5.5);
        }
      }
      float w = 1. - float(i) * .055;
      sum += c * w;
      total += w;
    }
    gl_FragColor = vec4(sum / total, 1.);
  }
`

const presentShader = /* glsl */`
  uniform sampler2D colour;
  uniform sampler2D glow;
  uniform float bloom;
  uniform float vividness;
  ${transferGLSL}
  ${toneCurveGLSL}
  ${gradeShader}
  const vec3 L = vec3(.2126, .7152, .0722);
  #ifdef CONTACT
    uniform highp sampler2D relief;
    uniform sampler2D shelter;
    uniform sampler2D shafts;
    uniform float shaft;
    uniform sampler2D sparks, smoke;
    uniform highp sampler2D halfDepth;
    uniform sampler2D soft;
    uniform bool burning, smoking, focused;
    ${eyesGLSL}
    // Smoke is drawn at half size. At the edge of a car, take it from the
    // side of the edge this pixel is on.
    vec4 beside(sampler2D halfSize, ivec2 p) {
      float d = texelFetch(relief, p, 0).r, z = d >= 1. ? 1e5 : metres(d, eyeAt(vec2(p) + .5)), total = 0.;
      vec2 at = (vec2(p) - .5) * .5;
      ivec2 q = ivec2(floor(at)), hi = textureSize(halfSize, 0) - 1;
      vec2 f = at - vec2(q);
      vec4 sum = vec4(0.);
      for (int i = 0; i < 4; i++) {
        ivec2 o = ivec2(i & 1, i >> 1), c = clamp(q + o, ivec2(0), hi);
        float there = texelFetch(halfDepth, c, 0).r;
        vec2 near = mix(1. - f, f, vec2(o));
        float w = (near.x * near.y + .002) / (.02 + abs(there - z) / min(there, z));
        sum += texelFetch(halfSize, c, 0) * w;
        total += w;
      }
      return sum / total;
    }
    vec3 tapShelter(ivec2 q, ivec2 hi, float code, float w) {
      vec4 s = texelFetch(shelter, clamp(q, ivec2(0), hi), 0);
      w *= 1. - smoothstep(.0010, .0060, abs(s.b + s.a / 255. - code));
      return vec3(s.rg * w, w);
    }
    vec2 sheltered(ivec2 p) {
      float d = texelFetch(relief, p, 0).r;
      if (d >= 1.) return vec2(1.);
      float code = clamp(log2(metres(d, eyeAt(vec2(p) + .5))) * .08333333 + .42, 0., 1.);
      ivec2 q = p / 2, away = (p & 1) * 2 - 1, hi = textureSize(shelter, 0) - 1;
      // A full pixel sits a quarter of a half texel from its own centre.
      vec3 s = tapShelter(q, hi, code, 9.) + tapShelter(q + ivec2(away.x, 0), hi, code, 3.)
             + tapShelter(q + ivec2(0, away.y), hi, code, 3.) + tapShelter(q + away, hi, code, 1.);
      return s.z > .01 ? s.xy / s.z : texelFetch(shelter, clamp(q, ivec2(0), hi), 0).rg;
    }
  #endif
  #ifdef MOTION
    uniform sampler2D travel;
    uniform sampler2D exposure_;
    uniform bool moving;
    // The travel of the nearest half pixel decides, so a still car keeps its
    // edge against the road that streams past behind it.
    vec3 exposed(ivec2 p, vec2 uv, vec3 still) {
      float len = length(texelFetch(travel, min(p / 2, textureSize(travel, 0) - 1), 0).xy);
      return len < 1.5 ? still : mix(still, textureLod(exposure_, uv, 0.).rgb, smoothstep(1.5, 5., len));
    }
  #endif
  #ifdef CRISP
  // Multisampling covers edges of shapes, not glints inside a surface. Pull a
  // lone hot pixel back to its neighbours, then restore the fine contrast the
  // resolve softened. The result never leaves the range of its neighbourhood,
  // so nothing gets a halo.
  vec3 crisp(ivec2 p, vec3 c) {
    ivec2 hi = textureSize(colour, 0) - 1;
    vec3 a = texelFetch(colour, clamp(p - ivec2(1, 0), ivec2(0), hi), 0).rgb, b = texelFetch(colour, clamp(p + ivec2(1, 0), ivec2(0), hi), 0).rgb;
    vec3 u = texelFetch(colour, clamp(p - ivec2(0, 1), ivec2(0), hi), 0).rgb, v = texelFetch(colour, clamp(p + ivec2(0, 1), ivec2(0), hi), 0).rgb;
    vec3 low = min(min(a, b), min(u, v)), top = max(max(a, b), max(u, v));
    c = min(c, top * 1.25 + .06);
    float range = dot(top - low, L);
    vec3 fine = c - (a + b + u + v) * .25;
    return clamp(c + fine * CRISP * (1. - smoothstep(.10, .45, range)), min(low, c), max(top, c));
  }
  #endif
  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy);
    vec2 uv = gl_FragCoord.xy / vec2(textureSize(colour, 0));
    vec4 raw = texelFetch(colour, p, 0);
    vec3 c = raw.rgb;
    #ifdef CRISP
      c = crisp(p, c);
    #endif
    #ifdef MOTION
      if (moving) c = exposed(p, uv, c);
    #endif
    vec3 light = toLight(c);
    #ifdef CONTACT
      float fill = 1. - clamp(raw.a, 0., 1.);
      if (fill > .004) {
        vec2 s = sheltered(p);
        light *= mix(1., s.x, fill) * mix(1., s.y, (1. - fill) * smoothstep(.01, .08, fill));
      }
      vec3 beams = shaft > 0. ? textureLod(shafts, uv, 0.).rgb * shaft : vec3(0.);
      light += beams;
      if (smoking) { vec4 s = beside(smoke, p); light = light * (1. - s.a) + s.rgb; }
      if (burning) light += texelFetch(sparks, p, 0).rgb;
      if (focused) { vec4 s = beside(soft, p); light = mix(light, s.rgb + beams, s.a); }
    #endif
    light = mix(light, textureLod(glow, uv, 0.).rgb, bloom);
    light *= curve.x;
    float y = dot(light, L);
    light = max(vec3(0.), mix(vec3(y), light, mix(vividness, 1., smoothstep(.45, 1.6, y))));
    gl_FragColor = vec4(gradePixel(toDisplay(toneCurve(light))), 1.);
  }
`

const target = (name: string, w: number, h: number, options: T.RenderTargetOptions = {}) => {
  const t = new T.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
    depthBuffer: false, stencilBuffer: false, generateMipmaps: false,
    minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...options,
  })
  t.texture.name = name
  return t
}
const quad = (fragmentShader: string, uniforms: Record<string, T.IUniform>, defines: Record<string, unknown> = {}, extra: Partial<T.ShaderMaterialParameters> = {}) =>
  new FullScreenQuad(new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms, defines,
    depthWrite: false, depthTest: false, toneMapped: false, blending: T.NoBlending, ...extra }))
type Quad = ReturnType<typeof quad>
const materialOf = (q: Quad) => q.material as T.ShaderMaterial

export class Picture {
  private readonly targets: T.WebGLRenderTarget[] = []
  private readonly quads: Quad[] = []
  private readonly colour: T.IUniform<T.Texture | null>
  private readonly eyes = {
    rays: { value: [new T.Vector4(), new T.Vector4()] },
    depths: { value: [new T.Vector3(), new T.Vector3()] },
    seam: { value: new T.Vector3(0, 0, -1) },
  }
  private readonly suns = { value: [new T.Vector3(0, 1, 0), new T.Vector3(0, 1, 0)] }
  private readonly sunny = { value: 0 }
  private readonly motion = {
    past: { value: [new T.Matrix4(), new T.Matrix4()] }, boxes: { value: [new T.Vector4(), new T.Vector4()] },
    shutter: { value: new T.Vector2() }, limit: { value: 1 }, bodies: { value: new T.Vector2() },
    inside: { value: Array.from({ length: maxBodies * 2 }, () => new T.Matrix4()) },
    gone: { value: Array.from({ length: maxBodies * 2 }, () => new T.Matrix4()) },
    extent: { value: Array.from({ length: maxBodies * 2 }, () => new T.Vector4()) },
  }
  private readonly down: T.WebGLRenderTarget[] = []
  private readonly less: Quad[] = []
  private readonly more: Quad[] = []
  private readonly firstPass: Quad
  private readonly present: Quad
  /** Reads depth, so it can take sparks after the world. */
  get late() { return !!this.deep }
  private readonly deep?: {
    half: T.WebGLRenderTarget, raw: T.WebGLRenderTarget, shelter: T.WebGLRenderTarget, travel: T.WebGLRenderTarget, exposure: T.WebGLRenderTarget, rays: T.WebGLRenderTarget[]
    halve: Quad, contact: Quad, smooth: Quad, motion: Quad, expose: Quad, shaft: Quad[], sparks: LateLight, smoke: LateLight
    /** The finished light at half size, its discs, and those evened out. */
    discs: T.WebGLRenderTarget[], soften: Quad, spread: Quad, even: Quad, focus: T.Vector4
  }

  constructor(source: T.WebGLRenderTarget, private readonly timer?: GpuTimer) {
    const { width: w, height: h } = source, relief = source.depthTexture
    this.colour = { value: source.texture }
    const light = source.texture.type === T.HalfFloatType ? plainLight() : {}
    for (let i = 0; i < levels; i++) this.down.push(this.own(target('Scattered light ' + (i + 1), Math.ceil(w / 2 ** (i + 1)), Math.ceil(h / 2 ** (i + 1)), light)))
    const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2)
    // Small lights at full size, smoke with its cover at half.
    const sparks = relief && this.own(target('Sparks and air', w, h, light)), smoke = relief && this.own(target('Smoke and fire', hw, hh, { type: T.HalfFloatType }))
    const over = sparks && smoke ? { sparks: { value: null as T.Texture | null }, smoke: { value: null as T.Texture | null }, burning: { value: false }, smoking: { value: false } } : undefined
    this.firstPass = this.draws(quad(firstGlow, { colour: this.colour, floor_: { value: .14 }, ...over }, over ? { LATE: 1 } : {}))
    for (let i = 1; i < levels; i++) {
      this.less.push(this.draws(quad(lessGlow, { from: { value: this.down[i - 1].texture } })))
      this.more.push(this.draws(quad(moreGlow, { from: { value: this.down[i].texture }, keep: { value: 1 } }, {},
        { blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor })))
    }
    const shared = { colour: this.colour, glow: { value: this.down[0].texture }, ...gradeUniforms }
    if (!relief || !sparks || !smoke) {
      this.present = this.draws(quad(presentShader, shared))
      return
    }
    const sharp = { minFilter: T.NearestFilter, magFilter: T.NearestFilter } as const
    const half = this.own(target('Half-size distance', hw, hh, { ...oneDistance(), ...sharp }))
    const raw = this.own(target('Near contact shading, raw', hw, hh, sharp))
    const shelter = this.own(target('Near contact shading', hw, hh, sharp))
    const travel = this.own(target('Travel during the exposure', hw, hh, { type: T.HalfFloatType, ...sharp }))
    const exposure = this.own(target('Gathered while the shutter was open', hw, hh, light))
    const rays = [0, 1].map(i => this.own(target('Light shafts ' + (i + 1), Math.ceil(w / 4), Math.ceil(h / 4), light)))
    const halfDepth = { value: half.texture }
    const discs = ['Light at half size', 'Discs of light', 'Out of focus'].map(name => this.own(target(name, hw, hh, { type: T.HalfFloatType }))), focus = new T.Vector4()
    this.deep = {
      half, raw, shelter, travel, exposure, rays, discs, focus,
      soften: this.draws(quad(softenShader, { colour: this.colour, shelter: { value: shelter.texture }, travel: { value: travel.texture }, exposure_: { value: exposure.texture },
        halfDepth, moving: { value: false }, focus: { value: focus }, ...over })),
      spread: this.draws(quad(spreadShader, { from: { value: discs[0].texture }, focus: { value: focus } })),
      even: this.draws(quad(evenShader, { from: { value: discs[1].texture }, sharp: { value: discs[0].texture } })),
      sparks: new LateLight('light', sparks, 1, relief, half.texture, source.texture), smoke: new LateLight('smoke', smoke, .5, relief, half.texture, source.texture),
      halve: this.draws(quad(halveShader, { relief: { value: relief }, ...this.eyes })),
      contact: this.draws(quad(contactShader, { halfDepth, suns: this.suns, sunny: this.sunny, ...this.eyes })),
      smooth: this.draws(quad(smoothContact, { shelter: { value: raw.texture } })),
      motion: this.draws(quad(motionShader, { halfDepth, ...this.motion, ...this.eyes })),
      expose: this.draws(quad(exposeShader, { colour: this.colour, travel: { value: travel.texture }, ...this.eyes })),
      shaft: [this.down[1].texture, rays[0].texture].map((from, i) => this.draws(quad(shaftShader, {
        from: { value: from }, halfDepth, sunAt: { value: new T.Vector2() }, reach: { value: i ? .09 : .92 }, first: { value: !i }, aspect: { value: w / h },
      }))),
    }
    this.present = this.draws(quad(presentShader, {
      ...shared, ...this.eyes, relief: { value: relief }, shelter: { value: shelter.texture }, travel: { value: travel.texture }, exposure_: { value: exposure.texture },
      moving: { value: false }, shafts: { value: rays[1].texture }, shaft: { value: 0 }, halfDepth, soft: { value: discs[2].texture }, focused: { value: false }, ...over,
    }, { CONTACT: 1, MOTION: 1, CRISP: '.42' }))
  }

  private own(t: T.WebGLRenderTarget) { this.targets.push(t); return t }
  private draws(q: Quad) { this.quads.push(q); return q }

  // Until the first picture is done. That one is drawn behind the loading screen
  // and goes through every pass, so none has to link when it is first needed.
  private fresh = true

  /** Hands every pass to the driver, while nobody waits for one of them. */
  link(r: T.WebGLRenderer) {
    const lens = new T.Camera(), compile = (q: Quad) => { linkAhead(r, (q as unknown as { _mesh: T.Mesh })._mesh, lens, undefined, 'a pass of the picture') }
    forMap(r, () => { for (const q of this.quads) if (q !== this.present) compile(q) })
    r.setRenderTarget(null)
    compile(this.present)
  }

  /** Turn the resolved light into the picture on the canvas. Set no target: this restores the canvas itself. */
  draw(r: T.WebGLRenderer, lenses: readonly Eye[], divide: Seam = whole) {
    const { timer, deep } = this
    const passes = (span: 'contact' | 'gather' | 'present', body: () => void) => {
      timer?.begin(span)
      try { body() } finally { timer?.end() }
    }
    const into = (t: T.WebGLRenderTarget | null, q: Quad) => { r.setRenderTarget(t); q.render(r) }
    try {
      if (deep && lenses.length) {
        this.aim(lenses, divide)
        const u = materialOf(this.present).uniforms
        passes('contact', () => {
          into(deep.half, deep.halve)
          into(deep.raw, deep.contact)
          into(deep.shelter, deep.smooth)
          u.moving.value = this.motion.shutter.value.x > 0 || this.motion.shutter.value.y > 0
          if (u.moving.value || this.fresh) { into(deep.travel, deep.motion); into(deep.exposure, deep.expose) }
        })
      }
      passes('gather', () => {
        if (deep && lenses.length) {
          lateUniforms.blurred.value = this.fresh ? null : this.down[1].texture
          const u = materialOf(this.present).uniforms, smoking = deep.smoke.draw(r, lenses, divide), burning = deep.sparks.draw(r, lenses, divide)
          lateUniforms.blurred.value = null
          u.smoking.value = smoking
          u.burning.value = burning
          // An older frame's picture is not even bound.
          u.smoke.value = smoking ? deep.smoke.target.texture : null
          u.sparks.value = burning ? deep.sparks.target.texture : null
          this.focus(lenses, into)
        }
        into(this.down[0], this.firstPass)
        this.less.forEach((q, i) => into(this.down[i + 1], q))
        if (deep) this.shafts(r, lenses, into)
        // Each wider ring adds to the finer one. The sum of the weights is 1.
        const clear = r.autoClear
        r.autoClear = false
        for (let i = levels - 2; i >= 0; i--) into(this.down[i], this.more[i])
        r.autoClear = clear
      })
    } finally {
      r.setRenderTarget(null)
    }
    passes('present', () => this.present.render(r))
    this.fresh = false
  }

  /** Only the last pass, over what the others left. */
  again(r: T.WebGLRenderer) {
    if (this.fresh) return false
    this.present.render(r)
    return true
  }

  // One lens at a time: two people who drive both want everything sharp.
  private focus(lenses: readonly Eye[], into: (t: T.WebGLRenderTarget, q: Quad) => void) {
    const deep = this.deep!, u = materialOf(this.present).uniforms, wanted = lenses.length === 1 ? lenses[0].focus : undefined
    u.focused.value = !!wanted
    if (!wanted && !this.fresh) return
    const { at, deep: stretch, lens, widest: disc = widest } = wanted ?? { at: 5, deep: 1, lens: 0 }, h = deep.half.height
    // Radius in half-size pixels for a difference of one in 1/distance.
    deep.focus.set(1 / Math.max(.05, at - stretch), 1 / (at + stretch), lens * h * .5, disc * h / 540)
    materialOf(deep.soften).uniforms.moving.value = u.moving.value
    into(deep.discs[0], deep.soften)
    into(deep.discs[1], deep.spread)
    into(deep.discs[2], deep.even)
  }

  private shafts(r: T.WebGLRenderer, lenses: readonly Eye[], into: (t: T.WebGLRenderTarget, q: Quad) => void) {
    const deep = this.deep!, u = materialOf(this.present).uniforms
    u.shaft.value = 0
    if (this.fresh) deep.shaft.forEach((q, i) => into(deep.rays[i], q))
    if (lenses.length !== 1 || gradeUniforms.shaftPower.value <= 0) return
    const { camera } = lenses[0], sun = this.suns.value[0]
    if (sun.z > -.12) return
    const e = camera.projectionMatrix.elements
    const x = .5 + .5 * (e[0] * sun.x / -sun.z - e[8]), y = .5 + .5 * (e[5] * sun.y / -sun.z - e[9])
    const off = Math.max(Math.abs(x - .5), Math.abs(y - .5))
    const near = 1 - T.MathUtils.smoothstep(off, .55, 1.05)
    if (near <= 0) return
    u.shaft.value = gradeUniforms.shaftPower.value * near
    deep.shaft.forEach((q, i) => {
      materialOf(q).uniforms.sunAt.value.set(x, y)
      into(deep.rays[i], q)
    })
  }

  private aim(lenses: readonly Eye[], divide: Seam) {
    const { rays, depths, seam } = this.eyes, m = this.motion
    seam.value.set(divide.x, divide.y, lenses.length > 1 ? divide.z : -1)
    if (lenses.length < 2) seam.value.set(0, 0, -1)
    const { x, y, z } = aerialUniforms.aerialSun.value
    this.sunny.value = gradeUniforms.sunPower.value
    m.shutter.value.set(0, 0)
    m.bodies.value.set(0, 0)
    lenses.forEach((eye, i) => {
      const { camera, moving } = eye, e = camera.projectionMatrix.elements
      rays.value[i].set(2 / (eye.w * e[0]), 2 / (eye.h * e[5]), (-2 * eye.x / eye.w - 1 + e[8]) / e[0], (-2 * eye.y / eye.h - 1 + e[9]) / e[5])
      depths.value[i].set(1 / camera.near - 1 / camera.far, 1 / camera.far, eye.h * e[5] * .5)
      this.suns.value[i].set(x, y, z).transformDirection(camera.matrixWorldInverse)
      m.boxes.value[i].set(eye.x, eye.y, eye.w, eye.h)
      if (!moving || moving.open <= 0) return
      m.shutter.value.setComponent(i, moving.open)
      m.past.value[i].copy(moving.past)
      m.limit.value = eye.h * .032
      m.bodies.value.setComponent(i, moving.bodies.length)
      moving.bodies.forEach((body, b) => {
        m.inside.value[b + i * maxBodies].copy(body.inside)
        m.gone.value[b + i * maxBodies].copy(body.gone)
        m.extent.value[b + i * maxBodies].copy(body.extent)
      })
    })
  }

  /** Whether the driver takes every one of its targets. Asked once, before the first frame. */
  complete(r: T.WebGLRenderer) {
    const gl = r.getContext() as WebGL2RenderingContext
    try {
      return this.targets.every(t => {
        r.setRenderTarget(t)
        return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
      })
    } finally {
      r.setRenderTarget(null)
    }
  }

  /** Give the memory back at once. The programs stay linked until dispose. */
  free() { for (const t of this.targets.splice(0)) t.dispose() }
  dispose(keepTriangle = false) {
    this.free()
    // Three shares one full-screen triangle across every quad. On a
    // resize the next picture is already drawing with those same buffers.
    if (!keepTriangle) this.quads[0]?.dispose()
    for (const q of this.quads.splice(0)) q.material.dispose()
  }
}
