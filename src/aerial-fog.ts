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
export type AerialLook = Readonly<{ warm: Rgb, far: Rgb }>

const none: AerialLook = { warm: [0, 0, 0], far: [0, 0, 0] }

// Tuned against each sky's horizon band. The warm side stays capped
// (aerialWarmCap) so HUD text keeps its contrast over the horizon.
export const aerialLooks: Readonly<Record<SkyLight, AerialLook>> = {
  day: { warm: [.2, .15, .03], far: [-.05, -.02, .015] },
  sunset: { warm: [.3, .15, -.05], far: [-.08, -.05, .05] },
  aurora: { warm: [.044, .06, .08], far: [-.036, -.04, .008] },
  rain: { warm: [.008, .006, .003], far: [0, 0, 0] },
}
// Snow already brightens the fog. Keep the same hue shifts, a little softer.
export const winterAerialLooks: Readonly<Record<SkyLight, AerialLook>> = {
  day: { warm: [.16, .12, .028], far: [-.045, -.018, .016] },
  sunset: { warm: [.25, .125, -.04], far: [-.067, -.042, .042] },
  aurora: { warm: [.044, .06, .08], far: [-.032, -.036, .008] },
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
export const aerialUniforms = {
  aerialSun: { value: { x: 0, y: 1, z: 0 } as Value },
  aerialWarm: { value: { x: 0, y: 0, z: 0 } as Value },
  aerialFar: { value: { x: 0, y: 0, z: 0 } as Value },
}

export const aerialGLSL = /* glsl */`
  uniform vec3 aerialSun;
  uniform vec3 aerialWarm;
  uniform vec3 aerialFar;
  vec3 aerialColour(vec3 fogColour, vec3 ray, float amount) {
    float lobe = max(0., dot(ray, aerialSun) * inversesqrt(max(dot(ray, ray), 1e-8)));
    return max(fogColour + aerialWarm * (lobe * lobe * lobe) + aerialFar * (amount * amount), 0.);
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
  fog_fragment: replaceOnce(T.ShaderChunk.fog_fragment, 'mix( gl_FragColor.rgb, fogColor, fogFactor )',
    'mix( gl_FragColor.rgb, aerialColour( fogColor, vAerialRay, fogFactor ), fogFactor )'),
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
  return { warm: shift(look.warm), far: shift(look.far) }
}

let owner: object | undefined
// The sky that sets the look owns it until it is disposed or replaced.
// Scenes without a sky (Hlaða) then get the plain fog again. fog is the
// scene's linear fog colour; without it the deltas pass through as given.
export function setAerial(look: AerialLook, sun: Readonly<Value>, by: object, fog?: Rgb) {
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
export function clearAerial(by?: object) {
  if (by && by !== owner) return
  owner = undefined
  setValues(none)
}
/** Remembers the look in force. Call the result to put it back, with its owner. */
export function holdAerial() {
  const by = owner, { aerialSun, aerialWarm, aerialFar } = aerialUniforms
  const sun = { ...aerialSun.value }, warm = { ...aerialWarm.value }, far = { ...aerialFar.value }
  return () => {
    owner = by
    Object.assign(aerialSun.value, sun)
    Object.assign(aerialWarm.value, warm)
    Object.assign(aerialFar.value, far)
  }
}
function setValues(look: AerialLook) {
  const { aerialWarm, aerialFar } = aerialUniforms
  ;[aerialWarm.value.x, aerialWarm.value.y, aerialWarm.value.z] = look.warm
  ;[aerialFar.value.x, aerialFar.value.y, aerialFar.value.z] = look.far
}

// TypeScript mirror of aerialColour, for tests and tuning.
export function aerialColour(fog: Rgb, ray: Readonly<Value>, amount: number, look: AerialLook,
                             sun: Readonly<Value>): [number, number, number] {
  const length = Math.hypot(ray.x, ray.y, ray.z), sunLength = Math.hypot(sun.x, sun.y, sun.z)
  const lobe = Math.max(0, (ray.x * sun.x + ray.y * sun.y + ray.z * sun.z) / Math.max(length * sunLength, 1e-4))
  const warm = lobe ** 3, far = amount * amount
  return [0, 1, 2].map(i => Math.max(0, fog[i] + look.warm[i] * warm + look.far[i] * far)) as [number, number, number]
}
