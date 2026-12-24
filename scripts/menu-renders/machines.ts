// Served by scripts/menu-renders.mjs cars: every machine on the workshop floor, in the workshop's own light, cut out.
import * as T from 'three'
import { cars, hasTallCab, isTractor, makeTune } from '@game/cars'
import { drivers } from '@game/driver-roster'
import { homeAngle } from '@game/garage-show'
import { DisplayTarget } from '@game/multisample'
import { applyDriverPlate, plateNames, setPlateSeed, type PlateStyle } from '@game/plates'
import { readProfile } from '@game/profile'
import { Stage } from '@game/stage'
import { loadStores } from '@game/stores'

await loadStores('/')
const win = window as any, layer = 30, empty = -64
const host = document.body.appendChild(document.createElement('div'))
host.style.cssText = 'position:fixed;inset:0'
// Without motion a machine stands on the table at once and does not roll in.
const stage: any = new Stage(host, Object.assign(readProfile(null), { quality: 'high', master: 0, motion: false }) as any)
// A machine in its own colours, and once in black and once in white: between those two the menus mix whatever
// paint the driver chose in the workshop (src/car-shots.ts).
win.car = async (id: string, size: number, look: any = {}) => {
  const own = cars.find(c => c.id === id)!
  if (isTractor(own)) return { data: encode(await shoot(id, size, look), .9) }
  const more = { black: encode(await shoot(id, size, look, '#000000'), .82), white: encode(await shoot(id, size, look, '#ffffff'), .82) }
  // The same picture under another enamel: what differs is the plate. Both come late, when all the pictures on the machine have arrived.
  const first = await shoot(id, size, look), data = encode(first, .9), corners = cornersOf(first, await shoot(id, size, look, undefined, 'turbo'), look.final ?? 760)
  // The motorbike carries its plate behind, out of this picture.
  return { data, more, plate: id !== 'motorbike' && corners && [plateOn(id), ...corners] }
}
// The driver whose machine it is; a machine nobody owns has the plate the game gives it.
const plateOn = (id: string) => (id === 'cx30' ? drivers.find(d => d.id === 'aron') : drivers.find(d => d.car === id))?.plate ?? plateNames[id as 'cx30']
function encode(canvas: HTMLCanvasElement, quality: number, final = 760) {
  while (canvas.width > final) { const next = document.createElement('canvas'); next.width = Math.max(final, canvas.width / 2); next.height = Math.round(canvas.height * next.width / canvas.width); const n = next.getContext('2d')!; n.imageSmoothingQuality = 'high'; n.drawImage(canvas, 0, 0, next.width, next.height); canvas = next }
  return canvas.toDataURL('image/webp', quality)
}
/** The corners of the plate in the finished picture: the top edge, then the bottom one. Its sides stand upright. */
function cornersOf(a: HTMLCanvasElement, b: HTMLCanvasElement, final: number) {
  const { width: w, height: h } = a, one = a.getContext('2d')!.getImageData(0, 0, w, h).data, two = b.getContext('2d')!.getImageData(0, 0, w, h).data
  const cols: number[][] = [], rows: number[][] = []
  // The nose is in the left two thirds; a glint or a reflection elsewhere does not count.
  for (let y = h * .45 | 0; y < h; y++) for (let x = 0; x < w * .72; x++) {
    const i = (y * w + x) * 4
    if (Math.abs(one[i] - two[i]) + Math.abs(one[i + 1] - two[i + 1]) + Math.abs(one[i + 2] - two[i + 2]) > 60) { (cols[x] ??= []).push(y); (rows[y] ??= []).push(x) }
  }
  const middle = (v: number[]) => v.sort((p, q) => p - q)[v.length >> 1], tall = middle(cols.filter(Boolean).map(c => c.length))
  const full = cols.flatMap((c, x) => c && c.length > tall * .6 ? [x] : [])
  if (!full.length || full.length < w * .06) return
  const from = full[0], to = full.at(-1)!, line = (pick: (c: number[]) => number) => {
    let n = 0, sx = 0, sy = 0, xx = 0, xy = 0
    for (const x of full) if (x > from + (to - from) * .06 && x < to - (to - from) * .06) { const y = pick(cols[x]); n++; sx += x; sy += y; xx += x * x; xy += x * y }
    const k = (n * xy - sx * sy) / (n * xx - sx * sx)
    return (x: number) => (sy - k * sx) / n + k * x
  }
  const top = line(c => Math.min(...c)), low = line(c => Math.max(...c) + 1), deep = (x: number, share: number) => Math.round(top(x) + (low(x) - top(x)) * share)
  const edge = (x: number, pick: (r: number[]) => number) => { const found: number[] = []; for (let y = deep(x, .25); y < deep(x, .75); y++) if (rows[y]) found.push(pick(rows[y])); return middle(found) }
  const left = edge(from, r => Math.min(...r)), right = edge(to, r => Math.max(...r)) + 1
  // The coloured rim lies 3 px inside the tile of 512 by 128.
  const wide = (right - left) * 3 / 506, l = left - wide, r = right + wide, high = (x: number) => (low(x) - top(x)) * 3 / 122
  return [l, top(l) - high(l), r, top(r) - high(r), l, low(l) + high(l), r, low(r) + high(r)].map(v => +(v * final / w).toFixed(1))
}
async function shoot(id: string, size: number, look: any, paint?: string, style: PlateStyle = 'classic') {
  const car = cars.find(c => c.id === id)!
  setPlateSeed(0)
  applyDriverPlate(car.id, plateOn(id), style)
  // Another plate alone does not build a machine anew.
  stage.garageKey = ''
  stage.showroom(car, paint ? { ...makeTune(car), paint } : makeTune(car))
  // The table turns by itself when nobody touches anything. Not here.
  for (let i = 0; i < 4; i++) { stage.angle = homeAngle; if (stage.roomShow) stage.roomShow.still = 0; stage.drawGarage(1 / 60); await new Promise(done => requestAnimationFrame(done)) }
  const renderer: T.WebGLRenderer = stage.canvas, scene: T.Scene = stage.scene, root: T.Object3D = stage.garage.root
  const width = Math.min(2048, size * 2), height = Math.round(width * .56)
  const target = new DisplayTarget(width, height, { type: T.HalfFloatType, format: T.RGBAFormat, internalFormat: 'RGBA16F', samples: 4, depthBuffer: true, colorSpace: renderer.outputColorSpace as T.ColorSpace })
  scene.traverse(n => { if ((n as T.Light).isLight) n.layers.enable(layer) })
  root.traverse(n => { if (!/shadow|glow|sill light|beam|halo/i.test(n.name)) n.layers.enable(layer) })
  root.updateMatrixWorld(true)
  const camera = new T.PerspectiveCamera(look.fov ?? 17, width / height, .1, 80), tall = hasTallCab(car) || isTractor(car)
  const eye = new T.Vector3(...(look.eye ?? [-6.1, 1.75, -8.8]) as [number, number, number]), aim = new T.Vector3(0, tall ? 1.05 : .68, 0)
  camera.position.copy(aim).add(eye); camera.lookAt(aim); camera.updateMatrixWorld(true); camera.updateProjectionMatrix()
  // Fill the picture with the silhouette.
  const seen = new T.Box2(), v = new T.Vector3()
  root.traverseVisible(o => { const p = (o as T.Mesh).geometry?.attributes?.position; if (!(o as T.Mesh).isMesh || !p || !o.layers.isEnabled(layer)) return
    for (let i = 0; i < p.count; i += Math.max(1, Math.floor(p.count / 3000))) { v.fromBufferAttribute(p as T.BufferAttribute, i).applyMatrix4(o.matrixWorld).project(camera); seen.expandByPoint(new T.Vector2(v.x, v.y)) } })
  const c = seen.getCenter(new T.Vector2()), s = seen.getSize(new T.Vector2()), half = Math.max(s.x, s.y) * 1.02 / 2
  camera.setViewOffset(width, height, (.5 + c.x / 2 - half / 2) * width, (.5 - c.y / 2 - half / 2) * height, half * width, half * height); camera.updateProjectionMatrix()
  camera.layers.set(layer)
  const was = { background: scene.background, fog: scene.fog, auto: renderer.shadowMap.autoUpdate }
  scene.background = null; scene.fog = null; renderer.shadowMap.autoUpdate = false
  renderer.setClearColor(0, empty); renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, camera)
  const data = new Uint16Array(width * height * 4)
  renderer.readRenderTargetPixels(target, 0, 0, width, height, data)
  renderer.setRenderTarget(null); target.dispose()
  scene.background = was.background; scene.fog = was.fog; renderer.shadowMap.autoUpdate = was.auto
  root.traverse(n => n.layers.disable(layer))
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height
  const pen = canvas.getContext('2d')!, image = pen.createImageData(width, height), half2 = T.DataUtils.fromHalfFloat, gain = look.gain ?? 1.12
  const roll = (x: number) => x < .78 ? x : .78 + .22 * (1 - Math.exp(-(x - .78) / .3))
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = ((height - 1 - y) * width + x) * 4, o = (y * width + x) * 4, cover = Math.min(1, Math.max(0, (half2(data[i + 3]) - empty) / (.7 - empty)))
    if (cover < .02) continue
    for (let k = 0; k < 3; k++) image.data[o + k] = 255 * roll(half2(data[i + k]) / cover * gain)
    image.data[o + 3] = 255 * cover
  }
  pen.putImageData(image, 0, 0)
  return canvas
}
win.ready = true
