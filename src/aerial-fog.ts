import * as T from 'three'
import type { SkyLight } from './sky'

// Aerial perspective, colour only. The single fog colour becomes a
// direction-aware colour: air toward a low sun or moon scatters its light
// forward, and the deepest haze turns a little bluer than the near haze.
// Density, the fog curve and every material's own fog depth stay as they
// were. With both deltas at zero the result is the old fog exactly.

type Rgb = readonly [number, number, number]
// Linear-light deltas to the fog colour. warm scales with the cube of the
// cosine toward the light; far with the square of the fog amount, so the
// near haze keeps the old colour. Three fills fogColor in the output space
// and mixes fog after colorspace_fragment, which on screen and in the
// multisample DisplayTarget is display sRGB, so setAerial hands the shaders
// the same look re-expressed as display-space deltas for the scene's fog
// colour (displayLook), and the sky adds them in that space too.
export type AerialLook = Readonly<{ warm: Rgb, far: Rgb
  /** How much of warm reaches thin air: a ridge toward the sun is not as bright as the skyline behind it. All of it when left out. */
  near?: Rgb
  /** Clear air between here and there, per metre, on top of the scene's fog: each ridge one step paler than the one before it. */
  veil?: number }>

const none: AerialLook = { warm: [0, 0, 0], far: [0, 0, 0] }

// Tuned against each sky's horizon band. The warm side stays capped
// (aerialWarmCap) so HUD text keeps its contrast over the horizon.
export const aerialLooks: Readonly<Record<SkyLight, AerialLook>> = {
  day: { warm: [.2, .15, .03], far: [-.05, -.02, .015] },
  sunset: { warm: [.3, .15, -.05], far: [-.08, -.05, .05] },
  // The moon behind thin haze. The land is nearly black, so this is too.
  aurora: { warm: [.012, .018, .028], far: [-.002, -.003, .004] },
  rain: { warm: [.008, .006, .003], far: [0, 0, 0] },
}
// Snow already brightens the fog. Keep the same hue shifts, a little softer.
export const winterAerialLooks: Readonly<Record<SkyLight, AerialLook>> = {
  day: { warm: [.16, .12, .028], far: [-.045, -.018, .016] },
  sunset: { warm: [.25, .125, -.04], far: [-.067, -.042, .042] },
  aurora: { warm: [.012, .018, .028], far: [-.003, -.004, .004] },
  rain: { warm: [.008, .006, .003], far: [0, 0, 0] },
}
export const aerialWarmCap = .34

export function aerialLook(light: SkyLight, winter = false): AerialLook {
  return (winter ? winterAerialLooks : aerialLooks)[light] ?? none
}

// Plain {x,y,z} values on purpose: UniformsUtils.clone deep-copies Vector3
// and Color values but keeps any other object by reference. Every material
// that clones Three's fog uniforms (built-in materials through ShaderLib,
// the landscape's ShaderMaterials through UniformsLib.fog) therefore reads
// these three live values. A material without them reads zero: the old fog.
type Value = { x: number, y: number, z: number }
// aerialVeil: x the clear air per metre, y how hard it rains (1 in a shower,
// also where there is none to show it), z how far the sun has come out of it.
export const aerialUniforms = {
  aerialSun: { value: { x: 0, y: 1, z: 0 } as Value },
  aerialWarm: { value: { x: 0, y: 0, z: 0 } as Value },
  aerialFar: { value: { x: 0, y: 0, z: 0 } as Value },
  aerialNear: { value: { x: 1, y: 1, z: 1 } as Value },
  aerialVeil: { value: { x: 0, y: 1, z: 0 } as Value },
  // A shower that goes over the valley from the sea (valley-weather.ts), in metres inland of the lens: x where it begins, y where it ends,
  // z how strong it is. w: how dry the road still is, or is again. In a race it rains everywhere, as hard as it rains here. All of them 0 under every other sky.
  aerialFront: { value: { x: 0, y: 0, z: 0, w: 0 } as Value & { w: number } },
  // The sea (sea-water.ts): its height, its clock, how much sun plays on its bed, and 1 where a valley shows it. And the colour of deep water, as the display keeps it.
  aerialSea: { value: { x: 0, y: 0, z: 0, w: 0 } as Value & { w: number } },
  aerialDeep: { value: { x: 0, y: 0, z: 0 } as Value },
}

/** 1 while the lens stands in a bank of fog (ridge-fog.ts): then the sky is that fog, and only thins out overhead. */
export const skyBank = { value: 0 }
/** The air of such a bank at dusk: cool grey, a breath of the last light where the sun went down, and no blue distance. */
const dusk = new T.Color('#8996a9')
export const bankAir = { fog: [dusk.r, dusk.g, dusk.b] as Rgb, look: { warm: [.05, .028, .004], far: [0, 0, 0] } as AerialLook }
export const skyBankGLSL = /* glsl */`
  uniform float skyBank;
  vec3 inBank(vec3 sky, vec3 fog, float up) { return mix(sky,fog,skyBank*(1. - .42*smoothstep(.16,.95,up))); }
`

export const aerialGLSL = /* glsl */`
  #define AERIAL
  uniform vec3 aerialSun;
  uniform vec3 aerialWarm;
  uniform vec3 aerialFar;
  uniform vec3 aerialNear;
  uniform vec3 aerialVeil;
  uniform vec4 aerialFront;
  vec3 aerialColour(vec3 fogColour, vec3 ray, float amount) {
    float lobe = max(0., dot(ray, aerialSun) * inversesqrt(max(dot(ray, ray), 1e-8))), deep = amount * amount;
    return max(fogColour + aerialWarm * mix(aerialNear, vec3(1.), deep) * (lobe * lobe * lobe) + aerialFar * deep, 0.);
  }
  // How much of the air covers a place: the scene's fog over its own depth, and the clear air of the whole way.
  float aerialAmount(float density, float depth, vec3 ray) {
    float fog = density * depth;
    return 1. - exp(-fog * fog - aerialVeil.x * length(ray));
  }
  // What lies in or behind a shower that comes or has gone on: a soft grey veil, thicker with every metre of rain, and lighter towards the sun.
  // Out over the sea it is three shafts side by side at first, and one front when it is here.
  vec3 showerVeil(vec3 colour, vec3 ray) {
    if (aerialFront.z <= 0.) return colour;
    float whole = length(ray), s = dot(ray.xz, vec2(.24957,.96836));
    // The share of the way that lies between where it begins and where it ends.
    vec2 edge = aerialFront.xy / (abs(s) < 1. ? 1. : s);
    float within = whole * (min(1., max(edge.x,edge.y)) - max(0., min(edge.x,edge.y)));
    if (within <= 0.) return colour;
    float side = atan(dot(ray.xz, vec2(.96836,-.24957)), -s) - .25 * ray.y / whole;
    vec3 off = (vec3(side) - vec3(.13,.37,-.38)) / vec3(.10,.08,.09);
    off = exp(-off * off * off * off);
    float shafts = mix(max(off.x, max(.85 * off.y, .75 * off.z)), 1., smoothstep(-1000., -150., aerialFront.x));
    float west = max(0., dot(ray, aerialSun) / max(1.,whole)); west *= west * west;
    vec3 grey = linearToOutputTexel(sRGBTransferEOTF(vec4(mix(vec3(.265,.335,.405),vec3(.52,.49,.455),west),1.))).rgb;
    return mix(colour, grey, aerialFront.z * shafts * (1. - exp(-within / 1700.)));
  }
  uniform vec4 aerialSea;
  uniform vec3 aerialDeep;
  // The sun drawn together by the waves over the bed: threads of light that wander, meet and part.
  float seaThreads(vec2 p, float t) {
    vec2 q = p + vec2(sin(p.y * .71 + t * .9), cos(p.x * .63 - t * .7)) * .8;
    float a = sin(q.x * 1.31 + 1.6 * sin(q.y * .83 + t * .8)) + sin(q.y * 1.57 + 1.7 * sin(q.x * .91 - t));
    q = q.yx * 1.63 + vec2(t * .23, -t * .31);
    float b = sin(q.x * 1.17 + 1.8 * sin(q.y * .77 - t * 1.1)) + sin(q.y * 1.43 + 1.5 * sin(q.x * 1.03 + t * .9));
    a = max(0., 1. - abs(a) * .70); b = max(0., 1. - abs(b) * .70);
    a *= a * a; b *= b * b;
    return .55 * a * a + .40 * b * b + 1.5 * a * b;
  }
  // Whatever lies in the sea, seen through the water that is in between: red goes first, then the deep's own light comes in.
  vec3 seaVeil(vec3 colour, vec3 ray, float own) {
    if (aerialSea.w < .5) return colour;
    float eye = cameraPosition.y, at = eye + ray.y;
    if (min(eye, at) >= aerialSea.x) return colour;
    float whole = length(ray), depth = max(0., aerialSea.x - at);
    float way = eye < aerialSea.x ? (at < aerialSea.x ? whole : whole * (aerialSea.x - eye) / max(1e-3, at - eye)) : whole * depth / max(1e-3, eye - at);
    way = min(way, eye < aerialSea.x ? 400. : depth * 3.2);
    if (own > .5 && depth > 0.) {
      vec2 p = cameraPosition.xz + ray.xz;
      float seen = (1. - smoothstep(18., 70., whole)) * smoothstep(.05, .8, depth) * exp(-depth * .13) * aerialSea.z;
      if (seen > .01) colour *= 1. - .10 * seen + seen * .42 * seaThreads(p * 2.3, aerialSea.y);
      colour *= mix(vec3(1.), exp(-depth * vec3(.105, .026, .018)), .9);
    }
    // A lens that is down there itself has got used to it: red stays red for a few metres more.
    vec3 left = exp(-way * (eye < aerialSea.x ? vec3(.062, .027, .024) : vec3(.165, .046, .036)));
    return colour * left + aerialDeep * (1. - left) * mix(1., .55, smoothstep(6., 40., depth));
  }
`

const chunks = {
  // A world-space sight line from the lens. mvPosition exists wherever
  // Three's fog_vertex does, since that chunk reads it for the fog depth.
  fog_pars_vertex: T.ShaderChunk.fog_pars_vertex + /* glsl */`
#ifdef USE_FOG
  varying vec3 vAerialRay;
#endif
`,
  fog_vertex: T.ShaderChunk.fog_vertex + /* glsl */`
#ifdef USE_FOG
  vAerialRay = mvPosition.xyz * mat3(viewMatrix);
#endif
`,
  fog_pars_fragment: T.ShaderChunk.fog_pars_fragment + /* glsl */`
#ifdef USE_FOG
  varying vec3 vAerialRay;
  ${aerialGLSL}
#endif
`,
  fog_fragment: `#if defined(USE_FOG) && !defined(SEA_SKIN)
  gl_FragColor.rgb = seaVeil( gl_FragColor.rgb, vAerialRay, 1. );
#endif
` + replaceOnce(replaceOnce(T.ShaderChunk.fog_fragment, 'mix( gl_FragColor.rgb, fogColor, fogFactor )',
    'mix( gl_FragColor.rgb, aerialColour( fogColor, vAerialRay, fogFactor ), fogFactor )'),
    '1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth )', 'aerialAmount( fogDensity, vFogDepth, vAerialRay )') + `
#if defined(USE_FOG) && !defined(SHOWER_SEEN)
  gl_FragColor.rgb = showerVeil( gl_FragColor.rgb, vAerialRay );
#endif
`,
}

function replaceOnce(source: string, from: string, to: string) {
  if (source.split(from).length !== 2) throw Error('Unexpected Three fog chunk: ' + from)
  return source.replace(from, to)
}

// Install once on import. The chunk text changes for every program alike,
// so no material gains a variant and the program count stays the same.
if (!T.ShaderChunk.fog_fragment.includes('aerialColour')) {
  Object.assign(T.ShaderChunk, chunks)
  for (const shader of Object.values(T.ShaderLib)) {
    if ('fogColor' in shader.uniforms) Object.assign(shader.uniforms, aerialUniforms)
  }
  Object.assign(T.UniformsLib.fog, aerialUniforms)
}

const encode = (c: number) => c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055
// The linear-light look as deltas on the display-encoded fog colour. Exact
// at the full lobe and at full fog; the encoding's curve keeps the steps
// between within a few delta-E of adding in linear light.
export function displayLook(look: AerialLook, fog: Rgb): AerialLook {
  const shift = (delta: Rgb) => fog.map((f, i) => encode(Math.max(0, f + delta[i])) - encode(f)) as unknown as Rgb
  return { ...look, warm: shift(look.warm), far: shift(look.far) }
}

let owner: object | undefined
// The sky that sets the look owns it until it is disposed or replaced.
// Scenes without a sky (Hlaða) then get the plain fog again. fog is the
// scene's linear fog colour; without it the deltas pass through as given.
export function setAerial(look: AerialLook, sun: Readonly<Value>, by: object, fog?: Rgb) {
  if (by !== owner) {
    pouring = 0
    if (!travelling) everywhere()
  }
  owner = by
  setValues(fog ? displayLook(look, fog) : look)
  aimAerial(sun, by)
}
export function aimAerial(sun: Readonly<Value>, by: object) {
  if (by !== owner) return
  const length = Math.hypot(sun.x, sun.y, sun.z) || 1
  const value = aerialUniforms.aerialSun.value
  value.x = sun.x / length
  value.y = sun.y / length
  value.z = sun.z / length
}
/** How hard it rains and how far the sun is out, for every surface that asks. */
export function setShower(shower: number, sunshine: number, by: object) {
  if (by !== owner) return
  aerialUniforms.aerialVeil.value.y = shower
  aerialUniforms.aerialVeil.value.z = sunshine
  pouring = shower
  if (!travelling) everywhere()
}
/** How hard it rains under a sky that knows of rain, and whether the shower is one that travels. */
let pouring = 0, travelling = false
function layFront(from: number, to: number, strong: number, dry: number) {
  const { value } = aerialUniforms.aerialFront
  value.x = from
  value.y = to
  value.z = strong
  value.w = dry
}
const everywhere = () => pouring ? layFront(1e5, -1e5, pouring, 0) : layFront(0, 0, 0, 0)
/** Where the shower stands that comes from the sea. Without numbers: there is none, only the rain that is everywhere. */
export function setFront(from?: number, to = 0, strong = 0, dry = 0) {
  travelling = from !== undefined
  if (travelling) layFront(from!, to, strong, dry)
  else everywhere()
}
export function clearAerial(by?: object) {
  if (by && by !== owner) return
  owner = undefined
  pouring = 0
  setFront()
  setValues(none)
}
/** Remembers the look in force. Call the result to put it back, with its owner. */
export function holdAerial() {
  const by = owner, rain = pouring, front = travelling, all = Object.values(aerialUniforms).map(({ value }) => [value, { ...value }] as const)
  return () => {
    owner = by
    pouring = rain
    travelling = front
    for (const [value, held] of all) Object.assign(value, held)
  }
}
function setValues(look: AerialLook) {
  const { aerialWarm, aerialFar, aerialNear, aerialVeil } = aerialUniforms, near = look.near ?? [1, 1, 1]
  ;[aerialNear.value.x, aerialNear.value.y, aerialNear.value.z] = near
  aerialVeil.value.x = look.veil ?? 0
  aerialVeil.value.y = 1
  aerialVeil.value.z = 0
  ;[aerialWarm.value.x, aerialWarm.value.y, aerialWarm.value.z] = look.warm
  ;[aerialFar.value.x, aerialFar.value.y, aerialFar.value.z] = look.far
}

// TypeScript mirror of aerialColour, for tests and tuning.
export function aerialColour(fog: Rgb, ray: Readonly<Value>, amount: number, look: AerialLook,
                             sun: Readonly<Value>): [number, number, number] {
  const length = Math.hypot(ray.x, ray.y, ray.z), sunLength = Math.hypot(sun.x, sun.y, sun.z)
  const lobe = Math.max(0, (ray.x * sun.x + ray.y * sun.y + ray.z * sun.z) / Math.max(length * sunLength, 1e-4))
  const warm = lobe ** 3, far = amount * amount
  return [0, 1, 2].map(i => Math.max(0, fog[i] + look.warm[i] * warm * (1 + ((look.near?.[i] ?? 1) - 1) * (1 - far)) + look.far[i] * far)) as [number, number, number]
}
