import * as T from 'three'
import { grimeTile } from './grime-tile'

// Water on a moving car, for High. Drops sit on the panels, swell, shiver in the
// wind and are gone. Some grow too heavy and run: back over roof and bonnet, down
// and back on the flank, stopping and starting, and each one leaves a wet track
// that has taken the small drops and the dirt with it. On upright panels a thin
// sheet slides down between them. All of it follows from the time and the metres
// of the race, so nothing jumps in a replay and every view shows the same water.

/** Seconds and metres of the car the water sits on. */
export type RainRun = T.IUniform<T.Vector2>
const runs = new WeakMap<T.Object3D, RainRun>()
/** The clock of all water on this vehicle. */
export function rainRun(root: T.Object3D): RainRun {
  let run = runs.get(root)
  if (!run) runs.set(root, run = { value: new T.Vector2() })
  return run
}
export const rainUniforms = (run: RainRun) => ({ rainRun: run, rainTile: { value: grimeTile() } })

export const rainHeader = /* glsl */`
  uniform vec2 rainRun;
  uniform sampler2D rainTile;
  // How much of a pixel is under a drop, its shaded rim, its glint and what a track has washed.
  float rainDrop = 0., rainRim = 0., rainGlint = 0., rainTrack = 0., rainWet = 0., rainDeep = 1.;
  vec3 rainChance(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973));
    q += dot(q,q.yxz + 33.33);
    return fract((q.xxy + q.yzz) * q.zyx);
  }
  // One drop: d is the way from its middle in radii, x across the flow and y down it.
  void rainBulge(vec2 d, float seen, inout vec2 slope) {
    float q = dot(d,d);
    if (q >= 1.) return;
    float body = smoothstep(1.,.72,q) * seen;
    slope = mix(slope,d * (.55 + .85 * q),body);
    rainRim = max(rainRim,body * q * (1. - .75 * smoothstep(-.2,.9,d.y)));
    vec2 g = d - vec2(-.26,-.42);
    rainGlint = max(rainGlint,body * smoothstep(.10,.01,dot(g,g)) + .28 * body * smoothstep(.45,.95,d.y));
    rainDrop = max(rainDrop,body);
  }
  void rainBeads(vec2 at, float size, float crowd, float shiver, float seen, inout vec2 slope) {
    vec2 cell = floor(at / size), f = at / size - cell - .5;
    vec3 k = rainChance(cell);
    if (k.z > crowd || seen <= 0.) return;
    float age = fract(rainRun.x * (.03 + .05 * k.x) + 7.3 * k.y);
    float r = (.15 + .27 * k.x * k.x) * smoothstep(0.,.35,age) * smoothstep(1.,.97,age);
    if (r < .03) return;
    vec2 d = f - (k.xy - .5) * (.94 - 2. * r);
    d += r * .16 * shiver * sin(rainRun.x * (31. + 12. * k.y) + 40. * k.xy);
    rainBulge(d * vec2(1. + .3 * (k.y - .5),1.) / r,seen,slope);
  }
  void rainRuns(vec2 at, float wide, float gone, float crowd, float seen, inout vec2 slope) {
    const float pitch = .42;
    float lane = floor(at.x / wide);
    vec3 own = rainChance(vec2(lane,17.3));
    float way = gone * (.65 + .7 * own.x) + own.y * 9.;
    // They stick and slip.
    way += .033 * sin(way * 30.);
    float s = (at.y - way) / pitch, turn = floor(s);
    vec3 k = rainChance(vec2(lane,turn));
    if (k.z > crowd || seen <= 0.) return;
    float y = (s - turn - .86) * pitch, r = .0040 + .0032 * k.y;
    float x = (at.x / wide - lane - .5) * wide - (k.x - .5) * .3 * wide - .011 * own.z * sin(at.y * (11. + 13. * own.x) + 6. * own.z) - .0030 * k.x * sin(at.y * (39. + 31. * own.y) + 9. * k.x);
    if (y < 0.) {
      float age = 1. + y / ((.35 + .50 * k.x) * pitch), w = r * (.34 + .46 * max(age,0.)), t = (1. - smoothstep(.55,1.15,abs(x) / w)) * smoothstep(0.,.30,age) * seen;
      slope = mix(slope,vec2(clamp(x / w,-1.,1.) * .62,.12 * sin(at.y * 420. + 5. * k.x)),t);
      rainTrack = max(rainTrack,(1. - smoothstep(1.,2.6,abs(x) / w)) * smoothstep(0.,.25,age) * seen);
      rainRim = mix(rainRim,.42 * abs(x) / w,t);
      rainDrop = mix(rainDrop,.55,t);
      rainGlint = mix(rainGlint,.42 * smoothstep(.35,.0,abs(x / w + .45)),t);
    }
    rainBulge(vec2(x,y * (y > 0. ? 1. : .62)) / r,seen,slope);
  }
`

/** Finds the water at this pixel and bends the light of the panel round it. wet is 0 where the wiper has just been. */
export const rainFlow = (clearing: string) => /* glsl */`
  #include <clearcoat_normal_fragment_maps>
  {
    float wet = 1.;
    ${clearing}
    vec3 face = normalize(rainNormal), a = abs(face);
    float under = smoothstep(-.15,-.55,face.y), up = smoothstep(.45,.80,face.y);
    wet *= 1. - under;
    if (wet > .01) {
      vec3 across, down;
      bool top = a.y > max(a.x,a.z);
      if (top) { across = vec3(1.,0.,0.); down = vec3(0.,0.,1.); }
      // The wind of the drive bends the way down.
      else if (a.x > a.z) { across = vec3(0.,.53,.848); down = vec3(0.,-.848,.53); }
      else { across = vec3(1.,0.,0.); down = vec3(0.,-1.,0.); }
      vec2 at = vec2(dot(rainPosition,across),dot(rainPosition,down)) + (top ? 3.1 : 0.);
      vec2 ex = dFdx(at), ey = dFdy(at);
      float pixel = sqrt(max(dot(ex,ex),dot(ey,ey))), moving = rainRun.y;
      float small = wet * (1. - smoothstep(.0011,.0030,pixel)), large = wet * (1. - smoothstep(.0028,.0080,pixel));
      vec2 slope = vec2(0.);
      if (large > 0.) {
        // The sheet: broad and slow, only just enough to make a mirror swim.
        vec2 film = vec2(at.x * .9,(at.y - .05 * rainRun.x - .0040 * moving) * .32);
        float l = textureGrad(rainTile,film,ex * .9,ey * .32).g, m = textureGrad(rainTile,film + vec2(.012,0.),ex * .9,ey * .32).g;
        slope.x += (l - m) * large * (top ? .22 : .50);
        rainBeads(at,.0105,top ? .74 : .40,1.,small,slope);
        rainBeads(at + 5.7,.0230,top ? .60 : .26,.7,large,slope);
        #ifdef RAIN_SEAMS
        if (!top) {
          // Water keeps to the lip of a shut line and the foot of a pillar, and runs along it in pulses.
          float bank = smoothstep(12.,34.,length(vec2(dFdx(openSky),dFdy(openSky))) / pixel) * smoothstep(.15,.40,openSky) * large;
          if (bank > 0.) {
            vec2 run = vec2(at.y * 1.1 - .46 * rainRun.x - .0033 * moving,at.x * 5.), gx = vec2(ex.y * 1.1,ex.x * 5.), gy = vec2(ey.y * 1.1,ey.x * 5.);
            float wave = textureGrad(rainTile,run,gx,gy).g, beside = textureGrad(rainTile,run + vec2(0.,.008),gx,gy).g, stream = bank * smoothstep(.50,.66,wave);
            slope = mix(slope,vec2((wave - beside) * 5.,.16 * sin(at.y * 260. - 9. * rainRun.x)),stream);
            rainTrack = max(rainTrack,bank);
            rainDrop = max(rainDrop,.55 * stream);
            rainGlint = max(rainGlint,.34 * stream * smoothstep(.02,.10,wave - beside));
          }
        }
        #endif
        rainRuns(at,.046,.022 * rainRun.x + (top ? .0052 : .0021) * moving,top ? .42 : .52,large,slope);
      }
      // From object space to the eye: the same step along the surface, measured in both.
      vec3 lean = across * slope.x + down * slope.y, px = dFdx(rainPosition), py = dFdy(rainPosition);
      float xx = dot(px,px), xy = dot(px,py), yy = dot(py,py), whole = xx * yy - xy * xy;
      if (whole > 0. && dot(slope,slope) > 0.) {
        float u = dot(lean,px), v = dot(lean,py);
        vec3 bent = (dFdx(-vViewPosition) * (u * yy - v * xy) + dFdy(-vViewPosition) * (v * xx - u * xy)) / whole;
        normal = normalize(normal + bent * .8);
        #ifdef USE_CLEARCOAT
          clearcoatNormal = normalize(clearcoatNormal + bent);
        #endif
      }
      // Far off, the drops are a fine dullness on the shine and no more.
      rainWet = wet * (1. - .5 * (1. - large) * (top ? .5 : .3));
      rainDeep = 1. + rainDrop * (.55 * max(slope.y,0.) - .30 * rainRim);
      #ifdef GRIME_LAYER
        // A track takes the dirt with it, and a drop lifts it.
        grimeCover *= 1. - max(.82 * rainTrack,.35 * rainDrop);
      #endif
    }
  }
`
/** Wet things are darker and smoother. Comes after the paint has mixed its own colour. */
export const rainSoak = /* glsl */`
  roughnessFactor = mix(roughnessFactor,max(.05,.35 * roughnessFactor),.75 * rainWet);
  diffuseColor.rgb *= (1. - .06 * rainWet) * rainDeep;
  #include <emissivemap_fragment>
`
/** The glint of the sky on each drop, once the panel itself is lit. rainTint is the colour of that sky. */
export const rainShine = /* glsl */`
  outgoingLight *= 1. - .50 * rainRim;
  outgoingLight += rainTint * (.62 * rainGlint + .030 * rainDrop);
`
