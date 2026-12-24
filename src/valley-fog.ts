import * as T from 'three'
import { elevation } from './elevation'
import { placeGLSL } from './air-shells'
import { activeGraphics } from './graphics'
import { drawLate, laidSmoke, lateUniforms, smokeGLSL } from './late-light'
import { terrainFor } from './terrain-height'
import type { SkyLight } from './sky'
import type { grandSky } from './sky-show'
import { surfaceTexture } from './surface-noise'
import type { Track } from './types'
import { valleyLightGLSL } from './valley-light'

// Fog that lies where the land lets it. It creeps along the low ground by the
// river, hangs in the mouth of the valley over the sea and hugs the edges of
// the mountains, where it pours down the slope. The way from the lens to
// whatever it sees is walked once a pixel at half size, over a small map of the
// land. The sun and the shadow of the mountains fall on it as on everything.

/** Each kind of fog, per metre: by the river, in the mouth of the valley, along the edges. */
const amounts: Readonly<Record<SkyLight, readonly [ground: number, mouth: number, edge: number]>> = {
  day: [0, .0008, .0034], sunset: [.0062, .0005, .0040], aurora: [.0060, .0007, .0020], rain: [.0012, .0004, .0080],
}
const winterShare = [.6, .8, .55] as const

const size = 256, cell = 42, reach = size * cell
/** Metres from the origin of a course to the corner of the map. The valley runs south from the sea. */
const corner = [-reach * .5, -reach * .36] as const
const maps = new WeakMap<Track['at'], Uint16Array<ArrayBuffer>>()

/** r: height of the land. g: how low it lies among what is round it. b: mouth of the valley. a: a mountain's edge. */
export function lowLand(track: Track) {
  const known = maps.get(track.at)
  if (known) return known
  const height = new Float32Array(size * size), low = new Float32Array(size * size), pass = new Float32Array(size * size)
  const data = new Uint16Array(size * size * 4), shore = terrainFor(track).shoreline
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = corner[0] + (i + .5) * cell, z = corner[1] + (j + .5) * cell
    height[j * size + i] = Math.max(0, elevation(track.lat - z / 111500, track.lon + x / 45400))
  }
  // The lowest place within some hundred metres, across and then along.
  const near = 8
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    let least = Infinity
    for (let k = Math.max(0, i - near); k <= Math.min(size - 1, i + near); k++) least = Math.min(least, height[j * size + k])
    pass[j * size + i] = least
  }
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    let least = Infinity
    for (let k = Math.max(0, j - near); k <= Math.min(size - 1, j + near); k++) least = Math.min(least, pass[k * size + i])
    low[j * size + i] = least
  }
  const { smoothstep } = T.MathUtils, half = T.DataUtils.toHalfFloat
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const at = j * size + i, h = height[at], rise = h - low[at], x = corner[0] + (i + .5) * cell, z = corner[1] + (j + .5) * cell
    const out = shore(x) - z
    data[at * 4] = half(h)
    data[at * 4 + 1] = half((1 - smoothstep(rise, 5, 24)) * (1 - smoothstep(h, 90, 170)) * smoothstep(-out, -60, 160))
    data[at * 4 + 2] = half(smoothstep(out, -260, 420) * (1 - smoothstep(out, 1900, 3300)))
    data[at * 4 + 3] = half(smoothstep(h, 270, 400) * smoothstep(rise, 50, 150))
  }
  maps.set(track.at, data)
  return data
}

const vertexShader = /* glsl */`
  varying vec3 way;
  ${placeGLSL}
  void main() {
    way = wayAt(position.xy);
    gl_Position = vec4(position.xy,0.,1.);
  }
`
const fragmentShader = /* glsl */`
  varying vec3 way;
  uniform sampler2D land, noiseMap;
  uniform vec3 amount, sunlight, dome, sunAt;
  uniform vec2 wind;
  uniform float seconds;
  ${smokeGLSL}
  #ifdef VALLEY_LIGHT
    ${valleyLightGLSL}
  #endif
  vec4 landAt(vec2 p) { return textureLod(land,(p - vec2(${corner[0].toFixed(1)},${corner[1].toFixed(1)}))/${reach.toFixed(1)},0.); }
  float mottled(vec2 p, float lod) { return textureLod(noiseMap,p,lod).r; }
  // What there is of each at a place, per metre.
  vec2 lying(vec3 p) {
    vec4 g = landAt(p.xz);
    float h = p.y - g.r;
    vec2 q = p.xz - wind*seconds;
    float wide = mottled(q/vec2(1900.,1300.),2.), small = mottled((q + 40.*wide)/vec2(410.,290.),2.);
    float top = 3.5 + 13.*smoothstep(.36,.66,small);
    float creeping = g.g*smoothstep(.37,.58,wide*.6 + small*.4)*(1. - smoothstep(top*.35,top,h));
    float high = 34. + 120.*smoothstep(.32,.68,wide) + 60.*(small - .5);
    float bank = g.b*smoothstep(.34,.55,wide)*(1. - smoothstep(high*.3,high,p.y));
    return vec2(creeping*amount.x,bank*amount.y);
  }
  float pouring(vec3 p) {
    vec4 g = landAt(p.xz);
    if (g.a <= 0.) return 0.;
    // It runs with the wind and down: lower places have what stood above them a while ago.
    vec2 q = p.xz - wind*2.2*seconds + vec2(.8,.6)*p.y*.8;
    float wide = mottled(q/vec2(1700.,1240.),3.), small = mottled(q/vec2(610.,470.) + wide*.4,3.);
    float body = smoothstep(.40,.66,wide*.66 + small*.34), top = 14. + 90.*body;
    return amount.z*g.a*body*(1. - smoothstep(top*.2,top,p.y - g.r));
  }
  void main() {
    if (apart && (dot(gl_FragCoord.xy*2.,divide.xy) + divide.z)*divide.w < 0.) discard;
    float wall = apart ? texelFetch(distances,ivec2(gl_FragCoord.xy),0).r : 0.;
    if (wall < 40.) discard;
    float stretch = length(way);
    vec3 d = way/stretch;
    float far = min(wall*stretch,4600.);
    bool sky = wall*stretch > 7000.;
    if (sky && d.y > .16) discard;
    float mu = max(0.,dot(d,sunAt)), toward = .05 + .12*mu*mu + .62*pow(mu,9.);
    float left = 1.;
    vec3 light = vec3(0.);
    float last = sky ? far : max(0.,far - 210.), t = 26.;
    // The open way, in ever longer steps.
    for (int i=0;i<13;i++) {
      if (t >= last || left < .03) break;
      float len = min(t*.44,last - t);
      vec3 p = cameraPosition + d*(t + len*.5);
      vec2 thick = lying(p);
      float sum = (thick.x + thick.y)*smoothstep(25.,190.,t);
      if (sum > 1e-6) {
        float pass = exp(-sum*len), sun = 1.;
        #ifdef VALLEY_LIGHT
          sun = valleyTransmission(p,40.);
        #endif
        light += left*(1. - pass)*(dome + sunlight*toward*sun);
        left *= pass;
      }
      t += len;
    }
    // The last of it, close to the land it lies on.
    if (!sky) for (int i=0;i<5;i++) {
      float n = float(i), a = 210.*pow(1. - n/5.,1.7), b = 210.*pow(max(0.,1. - (n + 1.)/5.),1.7);
      if (far - b < 26.) continue;
      float len = min(a - b,far - b), at = far - (a + b)*.5;
      vec3 p = cameraPosition + d*max(at,20.);
      vec2 thick = lying(p);
      float sum = (thick.x + thick.y + pouring(p))*smoothstep(25.,190.,at);
      if (sum <= 1e-6) continue;
      float pass = exp(-sum*len), sun = 1.;
      #ifdef VALLEY_LIGHT
        sun = valleyTransmission(p,30.);
      #endif
      light += left*(1. - pass)*(dome + sunlight*toward*sun);
      left *= pass;
    }
    float cover = 1. - left;
    if (cover < .003) discard;
    // What lies far away has the colour of the air before it as well.
    LAY_SMOKE(light/cover,cover*.94)
  }
`

export function valleyFog(track: Track, light: SkyLight, winter: boolean, sky: ReturnType<typeof grandSky> | undefined) {
  if (!sky || activeGraphics().shader !== 'high') return
  const map = new T.DataTexture(lowLand(track), size, size, T.RGBAFormat, T.HalfFloatType)
  map.name = 'Where fog can lie'
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const noise = surfaceTexture(), { cloud } = sky.hour, plain = amounts[light].map((a, i) => a * (winter ? winterShare[i] : 1))
  const amount = new T.Vector3(...plain), uniforms = {
    ...lateUniforms, pane: { value: new T.Vector4() }, land: { value: map }, noiseMap: { value: noise }, amount: { value: amount },
    sunlight: { value: cloud.sunlight }, dome: { value: new T.Color() }, sunAt: { value: sky.material.uniforms.sunAt.value as T.Vector3 },
    wind: { value: new T.Vector2(sky.mood.wind[0], sky.mood.wind[1]).multiplyScalar(.19) }, seconds: { value: 0 },
    // The light of the valley fits itself in here (valley-light.ts).
    ...((light === 'day' || light === 'sunset') && { valleyCeiling: { value: null } }),
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const root = new T.Mesh(geometry, new T.ShaderMaterial({ name: 'Fog of the valley', vertexShader, fragmentShader, uniforms, ...laidSmoke, depthTest: false }))
  root.name = 'Dalalæða'
  root.frustumCulled = false
  drawLate(root, 'smoke', 'fog')
  // Bright enough to be air with the whole sky above it, dimmer than a cloud.
  const shade = light === 'aurora' ? 1.1 : light === 'rain' ? .60 : .92
  function tone() {
    uniforms.dome.value.copy(cloud.dome).multiplyScalar(shade)
    // After a shower the wet ground steams in the sun.
    if (light === 'rain') amount.x = plain[0] + .0060 * sky!.sunshine
  }
  geometry.addEventListener('dispose', () => { map.dispose(); noise.dispose() })
  tone()
  return {
    root,
    update(dt: number) { uniforms.seconds.value += dt; tone() },
    reset() { uniforms.seconds.value = 0; tone() },
  }
}
