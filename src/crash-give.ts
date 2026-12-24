import * as T from 'three'
import { farmSurface } from './farm-surface'
import { toySurface } from './toy-surface'
import type { SkyLight } from './sky'

// Wood that bends like rubber, a shed that is flattened and peels itself off the
// ground, a house with a dent the shape of a car. The paint of the farms and of
// the toys stays what it is; before a corner is lit it is moved by one of these
// ways of giving, and its normal is asked again from the moved shape. All of it
// is numbers: nothing new is ever drawn or linked when a car hits something.

/** Five texels for each thing. */
export const givingTexels = 5
/** give 0: bend x, bend z (radians a metre up), how high and how wide it is, for the swelling. 1: flat, spread, peel from, peel curl. 2: dent x y z, its reach. 3: push x y z, twist. 4: brightness r g b, swell (the share its middle grows by). */
const giving = /* glsl */`
  vec4 giveBend, giveFlat, giveDent, givePush, giveTone;
  vec3 giveAt(vec3 p, vec3 n) {
    // Blown up like a balloon: most in the middle of every side, and nothing tears.
    if (giveTone.w != 0.) { vec3 c = vec3(0.,giveBend.z * .5,0.), q = (p - c) / max(vec3(.05),vec3(giveBend.w,giveBend.z * .5,giveBend.w)); p = c + (p - c) * (1. + giveTone.w * max(.15,1.2 - .42 * dot(q,q))); }
    if (giveDent.w > 0.) { vec3 d = (p - giveDent.xyz) / giveDent.w; p += givePush.xyz * exp(-dot(d,d)); }
    if (givePush.w != 0.) { float a = givePush.w * p.y, c = cos(a), s = sin(a); p.xz = vec2(c*p.x + s*p.z, c*p.z - s*p.x); }
    p.y *= giveFlat.x; p.xz *= giveFlat.y;
    // Up from the ground along a rolling edge, like a sticker.
    float over = p.x - giveFlat.z;
    if (giveFlat.w > 0. && over > 0.) {
      float a = min(over * giveFlat.w, 2.9), r = 1. / giveFlat.w, more = over - a * r;
      p.x = giveFlat.z + (r - p.y) * sin(a) + more * cos(a);
      p.y = r - (r - p.y) * cos(a) + more * sin(a);
    }
    float k = length(giveBend.xy), up = max(0.,p.y);
    if (k > 1e-4) {
      vec2 way = giveBend.xy / k;
      float a = k * up, out_ = dot(p.xz,way), s = sin(a), c = cos(a);
      vec2 aside = p.xz - way * out_;
      p.xz = aside + way * ((1. - c) / k + out_ * c);
      p.y = min(p.y,0.) + s / k - out_ * s;
    }
    return p;
  }
  vec3 giveNormal(vec3 p, vec3 n, vec3 to) {
    vec3 a = normalize(abs(n.y) < .9 ? cross(n,vec3(0.,1.,0.)) : cross(n,vec3(1.,0.,0.))), b = cross(n,a);
    vec3 m = cross(giveAt(p + a * .01,n) - to,giveAt(p + b * .01,n) - to);
    float l = length(m);
    return l > 1e-9 ? m / l : n;
  }
`
const replaceIn = (source: string, anchor: string, text: string) => {
  const next = source.replace(anchor, () => text)
  if (next === source) throw Error('Three has moved ' + anchor)
  return next
}

export type Family = 'farm' | 'toy' | 'cloth'
export interface GivingPaint { material: T.MeshStandardMaterial, table: T.DataTexture, data: Float32Array, wide: number }

function wrapped(base: T.MeshStandardMaterial, key: string, uniforms: Record<string, T.IUniform>, read: string, farm: boolean, batched: boolean) {
  const before = base.onBeforeCompile
  base.customProgramCacheKey = () => key
  base.onBeforeCompile = (shader, renderer) => {
    before.call(base, shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    let v = giving + shader.vertexShader
    v = replaceIn(v, '#include <beginnormal_vertex>', /* glsl */`#include <beginnormal_vertex>
      ${read}
      vec3 givenAt = giveAt(position,objectNormal);
      objectNormal = giveNormal(position,objectNormal,givenAt);`)
    v = replaceIn(v, '#include <begin_vertex>', '#include <begin_vertex>\ntransformed = givenAt;')
    // The farm paint was written for things that stand still, one mesh for each.
    v = replaceIn(v, '#include <fog_vertex>', '#include <fog_vertex>\n' + (farm
      ? `farmTint.rgb *= giveTone.rgb;` + (batched ? `farmUp = normalize(mat3(batchingMatrix) * objectNormal); farmPlace = (batchingMatrix * vec4(transformed,1.)).xyz;` : 'farmUp = normalize(mat3(modelMatrix) * objectNormal);')
      : 'toyTint.rgb *= giveTone.rgb; toyUp = normalize(mat3(batchingMatrix) * objectNormal);'))
    shader.vertexShader = v
  }
  return base
}

const rowOf = 64
/** Paint for many things in one draw, each with its own way of giving. */
export function givingPaint(family: Family, light: SkyLight, winter: boolean, clock: T.IUniform<number>, capacity: number): GivingPaint {
  const wide = rowOf * givingTexels, rows = Math.ceil(capacity / rowOf), data = new Float32Array(wide * rows * 4)
  for (let i = 0; i < capacity; i++) rest(data, i * givingTexels * 4)
  const table = new T.DataTexture(data, wide, rows, T.RGBAFormat, T.FloatType)
  table.name = 'Crash · how things give'
  table.needsUpdate = true
  const read = /* glsl */`{
    int id = int(getIndirectIndex(gl_DrawID)), x = (id % ${rowOf}) * ${givingTexels}, y = id / ${rowOf};
    giveBend = texelFetch(giveTable,ivec2(x,y),0); giveFlat = texelFetch(giveTable,ivec2(x + 1,y),0); giveDent = texelFetch(giveTable,ivec2(x + 2,y),0);
    givePush = texelFetch(giveTable,ivec2(x + 3,y),0); giveTone = texelFetch(giveTable,ivec2(x + 4,y),0);
  }`
  let base: T.MeshStandardMaterial
  if (family === 'farm') base = farmSurface(light, winter, clock)
  else {
    const states = new T.DataTexture(new Float32Array(128 * Math.ceil(capacity / 64) * 4).fill(1), 128, Math.ceil(capacity / 64), T.RGBAFormat, T.FloatType)
    const { data: own } = states.image as { data: Float32Array }
    // Its own colour is white, and it does nothing else.
    for (let i = 0; i < capacity; i++) own.fill(0, 8 * i + 4, 8 * i + 8)
    states.needsUpdate = true
    base = toySurface(light, winter, { value: states }, family === 'cloth')
    base.addEventListener('dispose', () => states.dispose())
  }
  const before = base.onBeforeCompile
  base.onBeforeCompile = (shader, renderer) => { before.call(base, shader, renderer); shader.vertexShader = 'uniform highp sampler2D giveTable;\n' + shader.vertexShader }
  const material = wrapped(base, 'crash-give-' + family, { giveTable: { value: table } }, read, family === 'farm', true)
  material.name = 'Crash · ' + family
  if (family === 'farm') { material.side = T.DoubleSide; material.shadowSide = T.FrontSide }
  material.addEventListener('dispose', () => table.dispose())
  return { material, table, data, wide }
}
/** Writes "as it stands" for one thing. */
export function rest(data: Float32Array, at: number) {
  data.fill(0, at, at + givingTexels * 4)
  data[at + 4] = data[at + 5] = 1
  data[at + 16] = data[at + 17] = data[at + 18] = 1
}

export interface HousePaint { material: T.MeshStandardMaterial, give: { bend: T.Vector4, flat: T.Vector4, dent: T.Vector4, push: T.Vector4, tone: T.Vector4 } }
/** Paint for one house, or for its roof, that is told by hand how it gives. */
export function housePaint(light: SkyLight, winter: boolean, clock: T.IUniform<number>): HousePaint {
  const give = { bend: new T.Vector4(), flat: new T.Vector4(1, 1, 0, 0), dent: new T.Vector4(), push: new T.Vector4(), tone: new T.Vector4(1, 1, 1, 0) }
  const base = farmSurface(light, winter, clock), before = base.onBeforeCompile
  base.onBeforeCompile = (shader, renderer) => { before.call(base, shader, renderer); shader.vertexShader = 'uniform vec4 houseBend, houseFlat, houseDent, housePush, houseTone;\n' + shader.vertexShader }
  const material = wrapped(base, 'crash-give-house', { houseBend: { value: give.bend }, houseFlat: { value: give.flat }, houseDent: { value: give.dent }, housePush: { value: give.push }, houseTone: { value: give.tone } },
    'giveBend = houseBend; giveFlat = houseFlat; giveDent = houseDent; givePush = housePush; giveTone = houseTone;', true, false)
  material.name = 'Crash · house'
  material.side = T.DoubleSide
  material.shadowSide = T.FrontSide
  return { material, give }
}
