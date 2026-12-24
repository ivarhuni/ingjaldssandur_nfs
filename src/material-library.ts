import * as T from 'three'
import book from './material-book.json'
import { fastNormals } from './fast-normals'
import { activeGraphics, type Tier } from './graphics'
import { cardOf, groundGLSL, grounds, layerOf, nearGrounds, type GroundId } from './material-glsl'
import { Uploader, type Kind, type Plate } from './material-upload'
export { groundGLSL, grounds, layerOf, nearGrounds, type GroundId } from './material-glsl'

// Real surfaces, modelled stone by stone and blade by blade in art/materials
// and photographed from straight above. The ground shares two pairs of texture
// arrays (groundUniforms and groundGLSL); everything that is built or driven gets a
// material of its own (libraryMaterial). Both are the picture's mean colour
// until the files are unpacked, a second after the start, and a file that
// cannot be had leaves hasMaterial false, so its user keeps the old look.

/** Surfaces for single things: walls, roofs, decks, the workshop floor. */
export const fittings = ['concrete', 'render', 'corrugated', 'galvanised', 'chequer', 'planks', 'driftwood', 'tarred', 'hay', 'wrap', 'tyres', 'chipped', 'bark', 'workshop'] as const
export type FittingId = typeof fittings[number]
export type MaterialId = GroundId | FittingId

const files = new Map<string, readonly [Blob, Blob]>()
/** Whether the files of a surface are here. Ask when a material is built. */
export const hasMaterial = (id: MaterialId) => files.has(id)
/** Side of the square before it repeats, and height of its relief, in metres. */
export const materialSize = (id: MaterialId) => cardOf(id).size
export const materialDepth = (id: MaterialId) => cardOf(id).depth

export async function fetched(from: string, name: string, block = 'material-'): Promise<Blob> {
  // The offline page carries them inside itself (scripts/portable.mjs).
  const inside = document.getElementById(block + name)?.textContent?.trim()
  if (inside) {
    const native = (Uint8Array as typeof Uint8Array & { fromBase64?(data: string): Uint8Array<ArrayBuffer> }).fromBase64
    return new Blob([native ? native(inside) : Uint8Array.from(atob(inside), c => c.charCodeAt(0))], { type: 'image/webp' })
  }
  const answer = await fetch(from + name + '.webp')
  if (!answer.ok) throw Error(name + '.webp ' + answer.status)
  const blob = await answer.blob()
  // Some servers answer a wrong address with their front page.
  if (await blob.slice(8, 12).text() !== 'WEBP') throw Error(name + '.webp is no picture')
  return blob
}
/** Reads every file, all at once. Never throws. */
export async function loadMaterials(from = (import.meta.env?.BASE_URL ?? './') + 'materials/') {
  await Promise.all([...grounds, ...fittings].map(async id => {
    if (files.has(id) || !(id in book)) return
    try { files.set(id, await Promise.all([fetched(from, id + '-c'), fetched(from, id + '-n')])) }
    catch (reason) { console.warn('No material ' + id, reason) }
  }))
}

type Wall = { renderer: T.WebGLRenderer, tier: Tier, filter: number, upload: Uploader, ground?: { colour: Plate, relief: Plate, from: number }[], fitted: Map<FittingId, Partial<Record<Kind, Plate>>>, done: Promise<void> }
let wall: Wall | undefined

// Three asks a texture for its image; ours live on the card alone. Marked as a render target's they are bound and never touched.
const strange = <X extends T.Texture>(t: X, name: string) => {
  t.name = name; t.isRenderTargetTexture = true; t.generateMipmaps = false
  t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter
  return t
}
const show = (r: T.WebGLRenderer, t: T.Texture, plate: Plate) => { (r.properties.get(t) as { __webglTexture?: WebGLTexture }).__webglTexture = plate.texture }
const array = (layers: number, name: string) => ({ value: strange(new T.DataArrayTexture(null, 1, 1, layers), name) })
const arrays = [
  { from: 0, count: nearGrounds, colour: array(nearGrounds, 'Ground, colour and height'), relief: array(nearGrounds, 'Ground, slope, roughness and sky') },
  { from: nearGrounds, count: grounds.length - nearGrounds, colour: array(grounds.length - nearGrounds, 'Far ground, colour and height'), relief: array(grounds.length - nearGrounds, 'Far ground, slope, roughness and sky') },
] as const
let asked = false
/** The first shader that takes them starts the unpacking: a moment later, for Three may be in the middle of a picture. */
function ask<X>(uniform: X) {
  if (!asked) {
    asked = true
    const on = wall
    if (on) on.done = Promise.all([on.done, Promise.resolve().then(() => { if (wall === on) return lay(on) })]).then(() => {})
  }
  return uniform
}
/**
 * Give these to every shader that contains groundGLSL (Object.assign(shader.uniforms, groundUniforms)). The objects stay
 * the same for the whole visit. The ground is unpacked when somebody first reads them: whoever never does pays nothing.
 */
export const groundUniforms = {
  get groundColour() { return ask(arrays[0].colour) }, get groundRelief() { return ask(arrays[0].relief) },
  get groundColourFar() { return ask(arrays[1].colour) }, get groundReliefFar() { return ask(arrays[1].relief) },
}
const views = new Map<string, Set<T.Texture>>()

const sides: Record<Tier, number> = { high: 2048, medium: 1024, low: 512 }
async function unpack(id: string) {
  const options: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }
  return Promise.all(files.get(id)!.map(blob => createImageBitmap(blob, options)))
}
/**
 * Hangs the library on a renderer and starts to unpack what is in use, one surface after the other. Call it whenever a world is
 * built: it returns at once unless the renderer or the graphics settings have changed.
 */
export function hangMaterials(renderer: T.WebGLRenderer): Promise<void> {
  if (!files.size) return Promise.resolve()
  const { shader: tier, filter } = activeGraphics()
  if (wall?.renderer === renderer && wall.tier === tier && wall.filter === filter) return wall.done
  const before = wall, upload = before?.renderer === renderer ? before.upload : new Uploader(renderer)
  const mine: Wall = wall = { renderer, tier, filter, upload, fitted: new Map(), done: Promise.resolve() }
  if (before?.renderer === renderer) {
    for (const { colour, relief } of before.ground ?? []) { upload.retire(colour); upload.retire(relief) }
    for (const plates of before.fitted.values()) for (const plate of Object.values(plates)) upload.retire(plate)
  }
  pave(mine, 1)
  if (asked) mine.done = lay(mine)
  for (const id of new Set([...views.keys()].map(key => key.split(' ')[0]))) fit(mine, id as FittingId)
  return mine.done
}
/** The arrays of the ground, every layer in its mean colour. */
function pave(on: Wall, whole: number) {
  const { upload } = on
  for (const { colour, relief } of on.ground ?? []) { upload.retire(colour); upload.retire(relief) }
  return on.ground = arrays.map(({ from, count, colour, relief }) => {
    // Six is enough for a hill; who needs more along a road makes its gradient shorter.
    const side = Math.max(1, whole >> (from ? 1 : 0)), filter = Math.min(6, on.filter), plates = {
      from,
      colour: upload.plate('ground', side, count, filter, i => { const c = cardOf(grounds[from + i]).colour; return [c[0], c[1], c[2], .5] }),
      relief: upload.plate('relief', side, count, filter, i => [128 / 255, 128 / 255, cardOf(grounds[from + i]).rough, 1]),
    }
    show(on.renderer, colour.value, plates.colour); show(on.renderer, relief.value, plates.relief)
    return plates
  })
}
/** The pictures of the ground, three at a time (one takes 60 MB while it is open). */
async function lay(on: Wall) {
  const queue: string[] = grounds.filter(hasMaterial), { upload } = on
  if (!queue.length) return
  const ground = pave(on, sides[on.tier])
  await Promise.all([0, 1, 2].map(async () => {
    for (let id = queue.shift(); id && wall === on; id = queue.shift()) {
      try {
        const [colour, sheet] = await unpack(id), place = layerOf(id as GroundId), plates = ground[place < nearGrounds ? 0 : 1], layer = place - plates.from
        if (wall === on) upload.lay(colour, sheet, [{ kind: 'ground', plate: plates.colour, layer }, { kind: 'relief', plate: plates.relief, layer }])
        colour.close(); sheet.close()
      } catch (reason) { console.warn('Material ' + id + ' cannot be shown', reason) }
    }
  }))
}
/** Resolves when everything asked for so far is on the card: for pictures and tests. */
export async function materialsReady() { for (let seen; seen !== wall?.done;) { seen = wall?.done; await seen } }

function fit(on: Wall, id: FittingId) {
  if (on.fitted.has(id) || !hasMaterial(id)) return
  const card = cardOf(id), side = Math.min(1024, sides[on.tier]), [r, g, b] = card.colour
  const plates = {
    colour: on.upload.plate('colour', side, 0, on.filter, () => [r, g, b, 1]),
    normal: on.upload.plate('normal', side, 0, on.filter, () => [128 / 255, 128 / 255, 1, 1]),
    surface: on.upload.plate('surface', side, 0, on.filter, () => [1, card.rough, 0, .5]),
  }
  on.fitted.set(id, plates)
  for (const kind of ['colour', 'normal', 'surface'] as const) for (const t of views.get(id + ' ' + kind) ?? []) show(on.renderer, t, plates[kind])
  const before = on.done
  on.done = (async () => {
    await before
    if (wall !== on) return
    try {
      const [colour, sheet] = await unpack(id)
      if (wall === on) on.upload.lay(colour, sheet, (['colour', 'normal', 'surface'] as const).map(kind => ({ kind, plate: plates[kind], layer: 0 })))
      colour.close(); sheet.close()
    } catch (reason) { console.warn('Material ' + id + ' cannot be shown', reason) }
  })()
}

/** One of the maps of a surface. scale 2 shows everything twice as large; turn is in radians. uv are metres. */
function view(id: FittingId, kind: 'colour' | 'normal' | 'surface', scale: number, turn: number) {
  const t = strange(new T.Texture(), id + ' ' + kind), key = id + ' ' + kind
  if (kind === 'colour') t.colorSpace = T.SRGBColorSpace
  t.repeat.setScalar(1 / (cardOf(id).size * scale)); t.rotation = turn
  views.set(key, (views.get(key) ?? new Set()).add(t))
  const plate = wall?.fitted.get(id)?.[kind]
  if (plate) show(wall!.renderer, t, plate)
  return t
}
const maps = new Map<string, Pick<T.MeshStandardMaterialParameters, 'map' | 'normalMap' | 'roughnessMap' | 'metalnessMap' | 'aoMap'>>()
/** The five maps of a surface, shared by all who ask for the same. Never dispose of them, never clone them. */
export function libraryMaps(id: FittingId, scale = 1, turn = 0) {
  const key = id + ' ' + scale + ' ' + turn
  let made = maps.get(key)
  if (!made) {
    const surface = view(id, 'surface', scale, turn)
    maps.set(key, made = { map: view(id, 'colour', scale, turn), normalMap: view(id, 'normal', scale, turn), roughnessMap: surface, metalnessMap: surface, aoMap: surface })
  }
  if (wall) fit(wall, id)
  return made
}
/**
 * A material for a mesh whose uv are metres (metreUV makes them). color multiplies the whole picture. paint is the
 * colour of the paint alone, on the surfaces that are painted (render, corrugated, wrap, chipped): rust, primer and
 * bare iron keep their own. Falls back to the plain colour of the surface when its files are missing.
 */
export function libraryMaterial(id: FittingId, { scale = 1, turn = 0, paint, ...own }: T.MeshStandardMaterialParameters & { scale?: number, turn?: number, paint?: T.ColorRepresentation } = {}) {
  const card = cardOf(id)
  if (!hasMaterial(id)) {
    const color = new T.Color(own.color ?? 0xffffff).multiply(paint === undefined ? new T.Color(card.colour[0], card.colour[1], card.colour[2]) : new T.Color(paint))
    return new T.MeshStandardMaterial({ roughness: card.rough, ...own, color })
  }
  return dressFitting(new T.MeshStandardMaterial({ roughness: 1, metalness: 1, ...libraryMaps(id, scale, turn), ...own }), card.paint ? paint : undefined)
}
/**
 * What libraryMaterial adds to a material that wears libraryMaps: the paint takes its colour (the pictures are white
 * where paint is, and the surface map's alpha says where), and gaps and grooves stay dark in the sun. Call it last if
 * you have a shader of your own; it keeps what was there.
 */
export function dressFitting<M extends T.MeshStandardMaterial>(material: M, paint?: T.ColorRepresentation): M {
  const c = new T.Color(paint ?? 0xffffff), coat = { value: paint === undefined ? new T.Color(1, 1, 1) : new T.Color(c.r / .85, c.g / .83, c.b / .77) }
  const before = material.onBeforeCompile, key = material.customProgramCacheKey.bind(material)
  material.userData.paint = coat.value
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer)
    if (!this.map || !this.aoMap) return
    shader.uniforms.libraryPaint = coat
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 libraryPaint;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nvec4 librarySurface = texture2D(aoMap, vAoMapUv);\ndiffuseColor.rgb *= mix(vec3(1.), libraryPaint, librarySurface.a);')
      .replace('#include <lights_fragment_begin>', () => T.ShaderChunk.lights_fragment_begin.replace(/get(Directional|Point|Spot)LightInfo\([^;]*\);/g, s => s + ' directLight.color *= mix(librarySurface.r * sqrt(librarySurface.r), 1., smoothstep(.25, 1., dot(nonPerturbedNormal, directLight.direction)));'))
  }
  material.customProgramCacheKey = () => key() + '|fitting'
  return material
}
/** uv in metres from the shape itself: every face is laid flat along the axis it looks to. up is v on all walls. */
export function metreUV(geometry: T.BufferGeometry, offset: readonly [number, number] = [0, 0]) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry
  if (!g.getAttribute('normal')) fastNormals(g)
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i += 3) {
    let x = 0, y = 0, z = 0
    for (let k = i; k < i + 3; k++) { x += n.getX(k); y += n.getY(k); z += n.getZ(k) }
    const a = Math.abs(x), b = Math.abs(y), c = Math.abs(z)
    for (let k = i; k < i + 3; k++) {
      const u = b >= a && b >= c ? p.getX(k) : a >= c ? -Math.sign(x) * p.getZ(k) : Math.sign(z) * p.getX(k), v = b >= a && b >= c ? -Math.sign(y || 1) * p.getZ(k) : p.getY(k)
      uv[2 * k] = u + offset[0]; uv[2 * k + 1] = v + offset[1]
    }
  }
  return g.setAttribute('uv', new T.BufferAttribute(uv, 2))
}

type Dress = {
  /** GLSL that fills "Ground g". It sees vec3 at (world metres), dx, dy, up (the bent world normal, to be written) and lit. */
  code?: string
  /** Stones with depth and shadows for a level surface near the lens; steps along the view, 0 for none. */
  deep?: number
  uniforms?: Record<string, T.IUniform>
}
/** Lays ground on any lit Three material by its place in the world, whatever its uv. The material's own colour multiplies it. */
export function dressGround<M extends T.MeshStandardMaterial>(material: M, id: GroundId, { code, deep = 0, uniforms = {} }: Dress = {}): M {
  if (!hasMaterial(id)) return material
  void groundUniforms.groundColour
  const layer = layerOf(id), level = deep && activeGraphics().shader === 'high'
  const fill = code ?? (level ? `
    vec3 eye = normalize(cameraPosition - at), sun = vec3(0., 1., 0.);
    #if NUM_DIR_LIGHTS > 0
      sun = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
    #endif
    g = groundDeep(${layer}, at.xz, dx.xz, dy.xz, eye.xzy, sun.xzy, ${deep}, lit);
    up = groundNormal(up, vec3(1., 0., 0.), vec3(0., 0., 1.), g.slope);` : `g = groundFace(${layer}, at, up, dx, dy, up);`)
  const before = material.onBeforeCompile, key = material.customProgramCacheKey.bind(material)
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer)
    Object.assign(shader.uniforms, groundUniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 groundAt; varying vec3 groundUp;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      {
        mat4 toWorld = modelMatrix;
        #ifdef USE_INSTANCING
          toWorld = toWorld * instanceMatrix;
        #endif
        groundAt = (toWorld * vec4(transformed, 1.)).xyz; groundUp = mat3(toWorld) * objectNormal;
      }`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', () => '#include <common>\nvarying vec3 groundAt; varying vec3 groundUp;' + groundGLSL)
      .replace('#include <map_fragment>', () => `#include <map_fragment>
      vec3 at = groundAt, dx = dFdx(at), dy = dFdy(at), up = normalize(groundUp) * (gl_FrontFacing ? 1. : -1.);
      float lit = 1.;
      Ground g;
      {${fill}}
      diffuseColor.rgb *= g.colour;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * g.rough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(up, 0.)).xyz);')
      .replace('#include <lights_fragment_begin>', () => T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', s => s + ' directLight.color *= lit * groundShade(g, dot(normalize((viewMatrix * vec4(groundUp, 0.)).xyz) * (gl_FrontFacing ? 1. : -1.), directLight.direction));'))
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= g.open; reflectedLight.indirectSpecular *= g.open;')
  }
  material.customProgramCacheKey = () => key() + '|ground ' + fill
  return material
}
