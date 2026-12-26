import * as THREE from 'three'
import { activeGraphics } from '../graphics'
import { fetched, hasMaterial } from '../material-library'

// The mountains cut into stacked lava flows, and what grows where on the valley floor. Both are worked out beforehand
// (art/ground: mountains.py, valley-plan.py, then pack.py) and lie in public/land as three pictures.
// Without them, and below High, the valley stays as it was surveyed.
const columns = 2561, rows = 3121, west = -6356, north = -7805, dx = 12712 / (columns - 1), dz = 15610 / (rows - 1)
const planColumns = 1281, planRows = 1561, step = .15
// How much sky a place sees, every fourth sample.
const openColumns = 641, openRows = 781, least = .45
let shape: Uint8Array | undefined, lift: Uint8Array | undefined, plan: Uint8Array | undefined, sky: Uint8Array | undefined

async function pixels(from: string, name: string, width: number, height: number) {
  const picture = await createImageBitmap(await fetched(from, name, 'land-'), {premultiplyAlpha: 'none', colorSpaceConversion: 'none'})
  if (picture.width !== width || picture.height !== height) throw Error(name + '.webp is ' + picture.width + ' x ' + picture.height)
  const pen = new OffscreenCanvas(width, height).getContext('2d', {willReadFrequently: true})!
  pen.drawImage(picture, 0, 0)
  picture.close()
  return pen.getImageData(0, 0, width, height).data
}
/** Reads the three pictures. Never throws. */
export async function loadLand(from: string) {
  if (lift) return
  try {
    const [hills, levels, floor] = await Promise.all([pixels(from, 'hills', columns, rows), pixels(from, 'lift', columns, rows), pixels(from, 'plan', planColumns, 2 * planRows)])
    const relief = new Uint8Array(columns * rows * 4), up = new Uint8Array(columns * rows), cover = new Uint8Array(planColumns * planRows * 4), open = new Uint8Array(openColumns * openRows)
    for (let i = 0, k = 0; i < up.length; i++, k += 4) {
      relief[k] = hills[k]; relief[k + 1] = hills[k + 1]; relief[k + 2] = hills[k + 2]; relief[k + 3] = levels[k + 1]
      up[i] = levels[k]
    }
    // The springs lie below the other three.
    for (let k = 0; k < cover.length; k += 4) { cover[k] = floor[k]; cover[k + 1] = floor[k + 1]; cover[k + 2] = floor[k + 2]; cover[k + 3] = floor[k + cover.length] }
    // It lies in the corner of the blue. Pictures from before it was worked out have nothing there: open sky.
    for (let j = 0, i = 0; j < openRows; j++) for (let k = 4 * j * columns + 2; i < (j + 1) * openColumns; i++, k += 4) open[i] = levels[k] || 255
    shape = relief; plan = cover; lift = up; sky = open
  } catch (reason) { console.warn('The hills stay as surveyed', reason) }
}
/** Whether a land built now gets the carved hills. */
export const carved = () => !!lift && activeGraphics().shader === 'high'
const materials = ['turf', 'heath', 'stubble', 'moss', 'scree', 'cliff', 'shingle', 'sand', 'snow', 'gravel-loose', 'gravel-hard'] as const
/** Whether the pictures the new ground needs are here. */
export const landReady = () => carved() && materials.every(hasMaterial)

/** Metres the carved hill stands above the survey. x and z from the valley's own origin (terrain-material's origin). */
export function carvedBy(x: number, z: number) {
  if (!lift) return 0
  const u = Math.max(0, Math.min(columns - 1.001, (x - west) / dx)), v = Math.max(0, Math.min(rows - 1.001, (z - north) / dz))
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = i + j * columns
  return ((lift[k] * (1 - a) + lift[k + 1] * a) * (1 - b) + (lift[k + columns] * (1 - a) + lift[k + columns + 1] * a) * b - 128) * step
}
function picture(data: Uint8Array | undefined, width: number, height: number, bare: number[], anisotropy: number) {
  const map = new THREE.DataTexture(data ?? new Uint8Array(bare), data ? width : 1, data ? height : 1)
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = anisotropy
  map.needsUpdate = true
  return map
}
let hills: THREE.DataTexture | undefined, cover: THREE.DataTexture | undefined
/** 5 m a texel: rg the way the slope faces (x, z), b turf 0, loose stone .5, standing rock 1, a hollows above .5, ribs below. */
export const carvedMap = () => hills ??= picture(shape, columns, rows, [128, 128, 0, 128], 8)
/** What lies where, 10 m a texel: r bog, g river gravel, b tended ground against heath, a springs. */
export const coverMap = () => cover ??= picture(plan, planColumns, planRows, [0, 0, 128, 0], 4)
let open: THREE.DataTexture | undefined
/** The share of the sky each place sees over the hills round it, 20 m a texel. One reading a corner of the land is enough. */
export function openMap() {
  if (open) return open
  open = new THREE.DataTexture(sky ?? new Uint8Array([255]), sky ? openColumns : 1, sky ? openRows : 1, THREE.RedFormat)
  open.name = 'Ingjaldssandur · open sky'
  open.magFilter = open.minFilter = THREE.LinearFilter
  open.needsUpdate = true
  return open
}
export const openGLSL = /* glsl */ `
  uniform sampler2D valleyOpen;
  float openAt(vec2 base) {
    float seen = textureLod(valleyOpen, ((base - vec2(${west}., ${north}.)) / vec2(${(dx * 4).toFixed(6)}, ${(dz * 4).toFixed(6)}) + .5) / vec2(${openColumns}., ${openRows}.), 0.).r;
    return ${least} + ${(1 - least).toFixed(2)} * max(0., (seen * 255. - 1.) / 254.);
  }
`
/** The same plan for the processor, at a place from the valley's own origin. */
export function coverOf(x: number, z: number): [bog: number, gravel: number, tended: number, springs: number] {
  if (!plan) return [0, 0, .5, 0]
  const i = Math.max(0, Math.min(planColumns - 1, Math.round((x - west) / dx / 2))), j = Math.max(0, Math.min(planRows - 1, Math.round((z - north) / dz / 2))), k = 4 * (i + j * planColumns)
  return [plan[k] / 255, plan[k + 1] / 255, plan[k + 2] / 255, plan[k + 3] / 255]
}
export const carvedGLSL = /* glsl */ `
  uniform sampler2D valleyRelief, valleyCover;
  vec4 coverAt(vec2 base) { return texture(valleyCover, ((base - vec2(${west}., ${north}.)) / vec2(${(dx * 2).toFixed(6)}, ${(dz * 2).toFixed(6)}) + .5) / vec2(${planColumns}., ${planRows}.)); }
  vec4 carvedAt(vec2 base) {
    return texture(valleyRelief, ((base - vec2(${west}., ${north}.)) / vec2(${dx.toFixed(6)}, ${dz.toFixed(6)}) + .5) / vec2(${columns}., ${rows}.));
  }
`
