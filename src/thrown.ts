// How something thrown moves, as one answer to one question: where is it after
// so many seconds? It falls through air that holds it back, meets the real
// ground (ground-map.ts), hops up to three times with the slope of each place it
// comes down on, slides a little and lies still. Nothing is stepped, so nothing
// has to be kept: two lenses get the same answer, a pause holds it, a rewound
// clock takes it back.
//
// The card asks for thousands of grains and hundreds of pieces (flightGLSL). The
// processor asks once, when something heavy leaves, where and when it will first
// touch down, for its sound and its dust (firstTouch).

export const gravity = 9.81

/** Needs uniforms ground, middle (of the ground's square, and metres across) and wind. */
export const flightGLSL = (cell: number) => /* glsl */`
  uniform highp sampler2D ground;
  uniform vec3 middle;
  uniform vec2 wind;
  float toss(float n) { return fract(sin(n)*43758.5453); }
  float under(vec2 at, float otherwise) {
    vec2 r = abs(at - middle.xy);
    if (max(r.x,r.y) > middle.z*.49) return otherwise;
    float h = textureLod(ground,at/middle.z,0.).r;
    return h < -5e3 ? otherwise : h;
  }
  vec3 slopeAt(vec2 at, float otherwise) {
    const float d = ${cell.toFixed(2)};
    return normalize(vec3(under(at - vec2(d,0.),otherwise) - under(at + vec2(d,0.),otherwise),2.*d,under(at - vec2(0.,d),otherwise) - under(at + vec2(0.,d),otherwise)));
  }
  // Seconds until something so high over the ground comes down, in air that holds it.
  float fall(float h, float up, float k) {
    const float G = ${gravity.toFixed(2)};
    float vt = G/k, t = (up + sqrt(up*up + 2.*G*h))/G;
    t = max(0.,min(t*(1. + .5*k*t),(h + (up + vt)/k)/vt));
    for (int i=0;i<3;i++) {
      float e = exp(-k*t);
      t -= (h + (up + vt)*(1. - e)/k - vt*t)/min((up + vt)*e - vt,-.05);
    }
    return max(t,0.);
  }
  // p and v at the start are what it left with, t the seconds since. ways: how it
  // bounces, how the ground holds it, how the air holds it. rest: how high its
  // middle lies over the ground. Out comes where it is, the slope under it once it
  // has touched down, how far it has turned and for how long it has been still.
  void fly(inout vec3 p, inout vec3 v, inout vec3 n, out float turned, out float still, float t, vec3 ways, float lot, float home, float rest, float light) {
    const float G = ${gravity.toFixed(2)};
    float k = ways.z, vt = G/k;
    turned = still = 0.;
    for (int i=0;i<4;i++) {
      // The ground on the way counts as a slope: it rises towards what flies, or falls away from it.
      float low = under(p.xz,home), h = max(0.,p.y - rest - low), hit = fall(h,v.y,k);
      for (int j=0;j<2;j++) {
        float s = max(1e-3,(1. - exp(-k*hit))/k);
        hit = fall(h,v.y - (under(p.xz + v.xz*s,home) - low)/s,k);
      }
      float go = min(t,hit), e = exp(-k*go), s = (1. - e)/k;
      p += vec3(v.x*s,(v.y + vt)*s - vt*go,v.z*s);
      // What is light goes with the wind and turns this way and that.
      p.xz += (wind*(go - s) + vec2(sin(go*9. + lot*40.),cos(go*7.3 + lot*61.))*.10*min(1.,(hit - go)*5.))*light;
      v = vec3(v.x*e,(v.y + vt)*e - vt,v.z*e);
      turned += go;
      if (t < hit) break;
      t -= go;
      p.y = under(p.xz,home) + rest;
      n = slopeAt(p.xz,home);
      float into = max(0.,-dot(v,n)), a = toss(lot*71.3 + float(i)*3.1), b = toss(lot*37.7 + float(i)*7.3), up = into*ways.x*(.45 + 1.1*a);
      // No two stones of the road lie alike: each hop goes its own way.
      vec3 along = (v + n*into)*(1. - ways.y*(.55 + .6*b)) + vec3(a - .5,0.,b - .5)*into*ways.x*1.6;
      v = along + n*up;
      if (up < .42 || i == 3) {
        float hold = 3. + 15.*ways.y, slide = (1. - exp(-hold*t))/hold;
        p.xz += along.xz*slide;
        p.y = under(p.xz,home) + rest;
        turned += slide*2.;
        still = t;
        break;
      }
    }
  }
`

/** When, where and how hard something thrown meets the ground for the first time. */
export function firstTouch(x: number, y: number, z: number, vx: number, vy: number, vz: number, drag: number, height: (x: number, z: number) => number, rest = 0) {
  const vt = gravity / drag, low = height(x, z), h = Math.max(0, y - rest - low)
  const fall = (up: number) => {
    let t = (up + Math.sqrt(up * up + 2 * gravity * h)) / gravity
    t = Math.max(0, Math.min(t * (1 + .5 * drag * t), (h + (up + vt) / drag) / vt))
    for (let i = 0; i < 4; i++) {
      const e = Math.exp(-drag * t)
      t -= (h + (up + vt) * (1 - e) / drag - vt * t) / Math.min((up + vt) * e - vt, -.05)
    }
    return Math.max(0, t)
  }
  let at = fall(vy)
  for (let i = 0; i < 3; i++) {
    const s = Math.max(1e-3, -Math.expm1(-drag * at) / drag)
    at = fall(vy - (height(x + vx * s, z + vz * s) - low) / s)
  }
  const e = Math.exp(-drag * at), s = (1 - e) / drag
  return { at, x: x + vx * s, z: z + vz * s, speed: Math.hypot(vx * e, (vy + vt) * e - vt, vz * e) }
}
