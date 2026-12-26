import * as T from 'three'
import type { SkyLight } from './sky'
import { pictureLook } from './tone-curve'

// The finishing grade, applied to display-referred sRGB as the very last
// step of the frame. Every look is restrained: it cools or warms the
// near-neutral shadows and highlights (gravel, rock, cloud, shaded walls)
// and leaves saturated paint alone. The hero and Massey reds and the
// Karmageddon tape yellow are shielded by hue, and lit whites by luma.

export type GradeLook = Readonly<{
  contrast: number                        // S-curve strength about mid grey
  shadow: readonly [number, number, number]    // added at the shadow bump
  highlight: readonly [number, number, number] // added at the highlight bump
  saturation: number                      // chroma scale for unshielded colour
}>

const looks: Record<SkyLight, GradeLook> = {
  // Crisp, with slightly cool shadows.
  day: { contrast: .09, shadow: [-.008, -.001, .016], highlight: [.004, .003, -.006], saturation: 1.04 },
  // Cool violet shadows under amber highlights.
  sunset: { contrast: .06, shadow: [-.004, -.005, .020], highlight: [.018, .008, -.020], saturation: 1.02 },
  // Deep navy shadows. No highlight tint: at night the highlight band is
  // moonlit wall and LED headlight, which stay cold. Lamps keep their own warmth.
  aurora: { contrast: .08, shadow: [-.01, -.004, .02], highlight: [0, 0, 0], saturation: 1 },
  // Slightly cool and desaturated.
  rain: { contrast: .03, shadow: [-.005, 0, .011], highlight: [-.003, 0, .005], saturation: .94 },
}

// Snow fills the upper half of a winter frame. Keep it neutral: no
// highlight tint and a lighter touch in the shadows.
export function gradeLook(light: SkyLight, winter = false): GradeLook {
  const look = looks[light]
  if (!winter) return look
  const s = look.shadow
  return { ...look, shadow: [s[0] * .6, s[1] * .6, s[2] * .6], highlight: [0, 0, 0] }
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const hueGap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180)

// Paint the grade must not move: weight 1 keeps the source hue and chroma.
function shield(r: number, g: number, b: number) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), chroma = max - min
  if (chroma <= 0) return 0
  const saturation = chroma / max
  const hue = max === r ? 60 * (((g - b) / chroma + 6) % 6)
    : max === g ? 60 * ((b - r) / chroma + 2) : 60 * ((r - g) / chroma + 4)
  // Each shield opens only at its paint's saturation, so the greys and
  // browns that share a hue still take the grade. Strong colour gets no
  // tint anyway; the shields also hold back the saturation scale. Contrast
  // scales every pixel before the shield is read, so shielded paint keeps
  // its hue and saturation but takes the same small value change.
  // Soul Red Crystal #ac0922 (351°) and Massey/Crimson #dc122b (353°).
  const red = (1 - smoothstep(17, 30, hueGap(hue, 352))) * smoothstep(.25, .42, saturation)
  // Karmageddon tape #FFC61A (45°, saturation 0.9).
  const tape = (1 - smoothstep(9, 20, hueGap(hue, 45))) * smoothstep(.55, .75, saturation)
  // Brekka's green hipped roof #6dad68 (116°, saturation 0.4).
  const roof = (1 - smoothstep(10, 24, hueGap(hue, 116))) * smoothstep(.2, .36, saturation)
  return Math.max(red, tape, roof)
}

// Pure. Inputs and outputs are display-encoded sRGB in 0..1.
export function gradeColour(look: GradeLook, rgb: readonly [number, number, number],
  out: [number, number, number] = [0, 0, 0]): [number, number, number] {
  let [r, g, b] = rgb
  const y = .2126 * r + .7152 * g + .0722 * b
  // Contrast scales the pixel, so hue and saturation hold exactly. The
  // curve flattens at both ends: blacks stay black and lit whites stay put.
  const k = 1 + look.contrast * 4 * y * (1 - y) * (2 * y - 1) * (1 - smoothstep(.7, .9, y))
  r *= k; g *= k; b *= k
  const keep = shield(rgb[0], rgb[1], rgb[2])
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  // Tint the near-neutrals and leave strong colour, however dark, alone.
  const neutral = (1 - keep) * (1 - smoothstep(.05, .6, max > 0 ? (max - min) / max : 0))
  // Lit whites (walls, snow, cloud) keep their colour.
  const lit = 1 - smoothstep(.75, .85, y)
  // Shadow bump peaks near 0.22 and is gone by 0.55; highlights live
  // between 0.45 and 0.84, so the whites above that keep their colour.
  const shade = neutral * smoothstep(.04, .22, y) * (1 - smoothstep(.22, .55, y))
  const light = neutral * smoothstep(.42, .62, y) * (1 - smoothstep(.68, .82, y))
  r += look.shadow[0] * shade + look.highlight[0] * light
  g += look.shadow[1] * shade + look.highlight[1] * light
  b += look.shadow[2] * shade + look.highlight[2] * light
  const s = 1 + (look.saturation - 1) * (1 - keep) * lit
  const y2 = .2126 * r + .7152 * g + .0722 * b
  out[0] = Math.min(1, Math.max(0, y2 + (r - y2) * s))
  out[1] = Math.min(1, Math.max(0, y2 + (g - y2) * s))
  out[2] = Math.min(1, Math.max(0, y2 + (b - y2) * s))
  return out
}

export const gradeSize = 32

// Bake a look into the lattice the shader samples. Cell centres hold the
// colour at i/(size-1); RGBA8 keeps the texture small and filterable.
export function bakeGrade(look: GradeLook | undefined, size = gradeSize) {
  const data = new Uint8Array(size * size * size * 4)
  const rgb: [number, number, number] = [0, 0, 0], out: [number, number, number] = [0, 0, 0]
  for (let z = 0, i = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
    rgb[0] = x / (size - 1); rgb[1] = y / (size - 1); rgb[2] = z / (size - 1)
    const c = look ? gradeColour(look, rgb, out) : rgb
    data[i] = Math.round(c[0] * 255); data[i + 1] = Math.round(c[1] * 255); data[i + 2] = Math.round(c[2] * 255)
    data[i + 3] = 255
  }
  return data
}

// The GPU's trilinear lookup and mix, for tests and stills analysis.
export function sampleGrade(data: Uint8Array, rgb: readonly [number, number, number], mix = 1, size = gradeSize) {
  if (mix === 0) return [rgb[0], rgb[1], rgb[2]] as [number, number, number]
  const p = rgb.map(v => Math.min(1, Math.max(0, v)) * (size - 1))
  const i = p.map(v => Math.min(size - 2, Math.floor(v)))
  const f = p.map((v, n) => v - i[n])
  const out: [number, number, number] = [0, 0, 0]
  for (let dz = 0; dz < 2; dz++) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
    const w = (dx ? f[0] : 1 - f[0]) * (dy ? f[1] : 1 - f[1]) * (dz ? f[2] : 1 - f[2])
    const at = (((i[2] + dz) * size + i[1] + dy) * size + i[0] + dx) * 4
    for (let c = 0; c < 3; c++) out[c] += w * data[at + c] / 255
  }
  for (let c = 0; c < 3; c++) out[c] = rgb[c] + (out[c] - rgb[c]) * mix
  return out
}

const baked = new Map<string, T.Data3DTexture>()
function gradeTexture(light: SkyLight, winter: boolean) {
  const key = light + (winter ? ' winter' : '')
  let texture = baked.get(key)
  if (!texture) {
    texture = new T.Data3DTexture(bakeGrade(gradeLook(light, winter)), gradeSize, gradeSize, gradeSize)
    texture.name = 'Grade · ' + key
    texture.format = T.RGBAFormat
    texture.type = T.UnsignedByteType
    texture.minFilter = texture.magFilter = T.LinearFilter
    texture.wrapS = texture.wrapT = texture.wrapR = T.ClampToEdgeWrapping
    texture.unpackAlignment = 1
    texture.needsUpdate = true
    baked.set(key, texture)
  }
  return texture
}

// Shared by reference with every presentation material, so switching a
// look never relinks a program. gradeMix 0 is the exact identity.
export const gradeUniforms = {
  gradeMap: new T.Uniform<T.Data3DTexture | null>(null),
  gradeMix: new T.Uniform(0),
  // The development of the light before the grade (tone-curve.ts).
  curve: new T.Uniform(new T.Vector4()),
  bloom: new T.Uniform(0),
  vividness: new T.Uniform(1),
  shaftPower: new T.Uniform(0),
  /** How hard the key light is: 0 under cloud or indoors, where nothing casts a crisp contact shadow. */
  sunPower: new T.Uniform(0),
}
let developed = 1
function develop(light?: SkyLight, winter = false) {
  const look = pictureLook(light, winter), u = gradeUniforms
  u.curve.value.set(look.exposure, look.toe, look.shoulder, look.white)
  developed = 1
  u.bloom.value = look.bloom
  u.vividness.value = look.vividness
  u.shaftPower.value = look.shafts
  u.sunPower.value = light === 'day' || light === 'sunset' ? 1 : light === 'aurora' ? .6 : 0
}
develop()

/** So many times brighter than the light has it, until the next setGrade: for a mission whose sky turns while it is played. */
export function expose(k: number) {
  gradeUniforms.curve.value.x *= k / developed
  developed = k
}

// No light means no grade (the Hlaða workshop).
export function setGrade(light?: SkyLight, winter = false) {
  develop(light, winter)
  if (!light) {
    gradeUniforms.gradeMix.value = 0
    return
  }
  gradeUniforms.gradeMap.value = gradeTexture(light, winter)
  gradeUniforms.gradeMix.value = 1
}

// The last step of a presentation shader. The dither is triangular, one
// 8-bit step wide, from the interleaved gradient noise the sky uses.
export const gradeShader = /* glsl */`
  uniform sampler3D gradeMap;
  uniform float gradeMix;
  float gradeNoise(vec2 p) {
    return fract(52.982 * fract(dot(p, vec2(.06711, .00584))));
  }
  vec3 gradePixel(vec3 c) {
    vec3 graded = texture(gradeMap, clamp(c, 0., 1.) * ${(gradeSize - 1) / gradeSize} + ${.5 / gradeSize}).rgb;
    float dither = gradeNoise(gl_FragCoord.xy) - gradeNoise(gl_FragCoord.yx + vec2(17., 43.));
    return mix(c, graded + dither / 255., gradeMix);
  }
`
