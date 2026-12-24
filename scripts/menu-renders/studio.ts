// Served by scripts/menu-renders.mjs only: a photo studio for the game's own models.
// Every subject is drawn over black and over white. The difference is its
// coverage, so glass, glow and soft edges keep a true transparency.
import * as T from 'three'
import { activateGraphics } from '@game/graphics'
import { sceneToneMapping } from '@game/hdr'
import { build, fit, type ItemModel } from '@game/item-models/index'
import { itemShows } from '@game/item-show'
import { itemKinds, type ItemKind } from '@game/item-core'
import { farmModel, type FarmKind } from '@game/item-farm-models'
import { worldModel, type WorldPart } from '@game/item-farm-world'
import { present } from './present'
import { trophy } from './trophy'

activateGraphics({ quality: 'high' } as never)
const renderer = new T.WebGLRenderer({ antialias: false, alpha: false, preserveDrawingBuffer: true })
renderer.toneMapping = sceneToneMapping
renderer.toneMappingExposure = 1
const pmrem = new T.PMREMGenerator(renderer)

// Softboxes round a dark room: one overhead, a strip on each side, a warm low card.
// Metal shows nothing but its room: in the round one wide panes of light stand at eye height.
export function softboxes(strength = 1, round = false) {
  const room = new T.Scene()
  room.background = new T.Color(0x4a5b6e)
  const card = (w: number, h: number, at: number[], color: number, power: number) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power * strength), side: T.DoubleSide, toneMapped: false }))
    mesh.position.set(at[0], at[1], at[2]); mesh.lookAt(0, 0, 0); room.add(mesh)
  }
  card(8, 6, [0, 6, 1.5], 0xffffff, 7)
  card(3, 8, [-6, 1.6, 3], 0xe4f1ff, 6)
  card(1.4, 8, [6, 1.6, 2], 0xffe9cf, 11)
  card(10, 2, [0, 1.4, -7], 0xbfe2ff, 5)
  card(5, 3, [2.5, 1, 6.5], 0xffffff, 4)
  card(14, 14, [0, -5, 0], 0x6f8295, 1)
  if (round) {
    card(3.2, 7, [-3.6, 1.2, 6], 0xffffff, 5); card(1.1, 7, [1.1, 1, 7], 0xffffff, 9); card(3, 7, [5, .6, 4.6], 0xbfd6ee, 1.7)
    card(16, 2.6, [0, -2.6, 6], 0x31506e, 1.6); card(3, 8, [6, 1, -4], 0xffffff, 4); card(3, 8, [-6, 1, -4], 0xcfe6ff, 4)
  }
  const map = pmrem.fromScene(room, round ? .004 : .015, .1, 50).texture
  return map
}
const environment = softboxes()

interface Look { subject: T.Object3D, eye: [number, number, number], pad?: number, fov?: number, turn?: number, env?: number, key?: number, tick?: (t: number) => void,
  /** Half the height in world units, so that a turning subject stands still. */ fixed?: number, centre?: number
  /** Another room than the usual one. */ around?: T.Texture }

const target = (w: number, h: number) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: 8, depthBuffer: true })
/** A straight photograph of one subject, cut out. Size in pixels, returned as PNG data. */
export function shoot({ subject, eye, pad = 1.04, fov = 22, env = 1, key = 2.6, fixed, centre = 0, around }: Look, width: number, height: number) {
  const scene = new T.Scene()
  scene.environment = around ?? environment
  scene.environmentIntensity = env
  const main = new T.DirectionalLight(0xfff3e2, key); main.position.set(-3, 6, 5); scene.add(main)
  const rim = new T.DirectionalLight(0xa9d8ff, key * .9); rim.position.set(4, 3, -5); scene.add(rim)
  scene.add(subject)
  subject.updateMatrixWorld(true)
  // Frame the silhouette, not the box: every vertex, seen from the lens.
  const camera = new T.PerspectiveCamera(fov, width / height, .05, 200)
  const box = new T.Box3().setFromObject(subject), middle = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3()).length()
  camera.position.copy(middle).add(new T.Vector3(...eye).normalize().multiplyScalar(size * 3.2)); camera.lookAt(middle); camera.updateMatrixWorld(true)
  camera.updateProjectionMatrix()
  const seen = new T.Box2(), v = new T.Vector3()
  subject.traverseVisible(o => {
    const mesh = o as T.Mesh, p = mesh.geometry?.attributes?.position
    if (!mesh.isMesh || !p) return
    for (let i = 0; i < p.count; i += Math.max(1, Math.floor(p.count / 6000))) { v.fromBufferAttribute(p as T.BufferAttribute, i).applyMatrix4(mesh.matrixWorld).project(camera); seen.expandByPoint(new T.Vector2(v.x, v.y)) }
  })
  const c = seen.getCenter(new T.Vector2()), s = seen.getSize(new T.Vector2()), half = Math.max(s.x, s.y) * pad / 2
  // Crop the lens onto it.
  if (fixed) { camera.position.set(0, centre, 0).add(new T.Vector3(...eye).normalize().multiplyScalar(9)); camera.lookAt(0, centre, 0); camera.fov = 2 * Math.atan(fixed / 9) * 180 / Math.PI }
  else camera.setViewOffset(1, 1, .5 + c.x / 2 - half / 2, .5 - c.y / 2 - half / 2, half, half)
  camera.updateProjectionMatrix()
  const rt = target(width, height), black = new Uint16Array(width * height * 4), white = new Uint16Array(width * height * 4)
  const read = (into: Uint16Array, color: number) => {
    scene.background = new T.Color(color)
    renderer.setRenderTarget(rt); renderer.render(scene, camera)
    renderer.readRenderTargetPixels(rt, 0, 0, width, height, into)
    renderer.setRenderTarget(null)
  }
  // The background colour is written through the same curve as the picture.
  read(black, 0x000000); read(white, 0xffffff)
  scene.remove(subject)
  rt.dispose()
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height
  const c2 = canvas.getContext('2d')!, image = c2.createImageData(width, height), half2 = T.DataUtils.fromHalfFloat
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = ((height - 1 - y) * width + x) * 4, o = (y * width + x) * 4
    const b = [0, 1, 2].map(k => half2(black[i + k])), w = [0, 1, 2].map(k => half2(white[i + k]))
    const cover = Math.max(0, Math.min(1, 1 - ((w[0] - b[0]) + (w[1] - b[1]) + (w[2] - b[2])) / 3 / ground))
    // Light that adds without covering (flames, glass) brings its own brightness as coverage.
    const spill = Math.max(cover, Math.min(1, Math.max(b[0], b[1], b[2])))
    for (let k = 0; k < 3; k++) image.data[o + k] = 255 * shoulder(b[k] / Math.max(spill, 1e-3))
    image.data[o + 3] = 255 * spill
  }
  c2.putImageData(image, 0, 0)
  return canvas
}
/** Halve down to the size it is used at, then pack. Chromium writes the WebP. */
export function pack(canvas: HTMLCanvasElement, width: number, quality: number | 'png' = .9) {
  let from = canvas
  while (from.width > width) {
    const w = Math.max(width, from.width / 2), next = document.createElement('canvas')
    next.width = w; next.height = Math.round(from.height * w / from.width)
    const c = next.getContext('2d')!; c.imageSmoothingQuality = 'high'; c.drawImage(from, 0, 0, next.width, next.height)
    from = next
  }
  return quality === 'png' ? from.toDataURL('image/png') : from.toDataURL('image/webp', quality)
}
// White passes the scene's own toe before it lands in the picture.
const ground = Math.pow(1 - .04, .41666) * 1.055 - .055
// Highlights roll off instead of clipping, saturated paint keeps its colour.
const shoulder = (v: number) => { const x = v * 1.04; return x < .78 ? x : .78 + .22 * (1 - Math.exp(-(x - .78) / .3)) }

const vector = (x: number, y: number, z: number) => [x, y, z] as [number, number, number]
function item(kind: ItemKind): ItemModel {
  const mount = itemShows.get(kind)?.mount
  return typeof mount === 'function' ? mount(undefined as never) : build(mount as never)
}
// The surf has no solid model of its own in the race (it is real water there): a breaking curl, cast in glass and foam.
function curl() {
  const root = new T.Group(), shape = new T.Shape()
  shape.moveTo(-1.5, -.62)
  shape.bezierCurveTo(-.95, -.5, -.75, .1, -.45, .55)
  shape.bezierCurveTo(-.15, 1.02, .45, 1.2, .95, .95)
  shape.bezierCurveTo(1.32, .76, 1.44, .36, 1.2, .1)
  shape.bezierCurveTo(1.22, .4, .98, .58, .7, .5)
  shape.bezierCurveTo(.3, .4, .22, -.06, .5, -.3)
  shape.bezierCurveTo(.72, -.48, 1.1, -.56, 1.5, -.62)
  shape.lineTo(-1.5, -.62)
  const g = new T.ExtrudeGeometry(shape, { depth: .8, bevelEnabled: true, bevelSize: .09, bevelThickness: .12, bevelSegments: 6, curveSegments: 40 })
  g.translate(0, 0, -.4)
  const p = g.attributes.position, colours = new Float32Array(p.count * 3), c = new T.Color(), deep = new T.Color(0x0a49bd), mid = new T.Color(0x14a9e0), top = new T.Color(0x7cf3ff)
  for (let i = 0; i < p.count; i++) {
    const h = T.MathUtils.clamp((p.getY(i) + .6) / 1.7, 0, 1), across = T.MathUtils.clamp((p.getX(i) + .4) / 2, 0, 1), k = T.MathUtils.clamp(h * .8 + across * .25, 0, 1)
    if (k < .5) c.copy(deep).lerp(mid, k * 2); else c.copy(mid).lerp(top, k * 2 - 1)
    c.toArray(colours, i * 3)
  }
  g.setAttribute('color', new T.BufferAttribute(colours, 3))
  root.add(new T.Mesh(g, new T.MeshPhysicalMaterial({ vertexColors: true, roughness: .16, clearcoat: 1, clearcoatRoughness: .06 })))
  const foam = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .5 }), ball = new T.IcosahedronGeometry(1, 4)
  const blob = (x: number, y: number, z: number, r: number) => { const m = new T.Mesh(ball, foam); m.position.set(x, y, z); m.scale.setScalar(r); root.add(m) }
  // Along the lip, down its tongue and where it lands.
  const lip = [[.0, 1.02, .15], [.3, 1.13, .17], [.62, 1.12, .19], [.94, .98, .2], [1.18, .74, .2], [1.31, .44, .17], [1.27, .16, .13]]
  for (const [x, y, r] of lip) for (const z of [-.42, -.14, .14, .42]) blob(x + z * .06, y + Math.sin(x * 9 + z * 7) * .03, z, r * (1 + .16 * Math.sin(x * 13 + z * 11)))
  for (let i = 0; i < 9; i++) blob(.62 + i * .13, -.52 + .06 * Math.sin(i * 2.1), -.45 + (i * 7 % 9) * .115, .12 + .05 * (i * 5 % 3))
  for (const [x, y, z, r] of [[1.62, .62, .1, .07], [1.5, .95, -.1, .06], [1.72, .3, .2, .05]]) blob(x, y, z, r)
  return root
}
const win = window as any
win.wave = (_: string, size: number, o: any) => ({ data: pack(shoot({ subject: curl(), eye: o.eye, env: o.env, key: o.key }, size, size), o.final ?? 320), names: [] })
win.kinds = itemKinds
win.item = (kind: ItemKind, size: number, o: any = {}) => {
  // `solo`: the round itself, off its rack.
  const model = o.solo ? build(o.solo) : item(o.kind ?? kind)
  if (o.fit !== false) fit(model, { height: 0, z: 0, halfSpan: o.span ?? .5, tail: [0, 0, .8] } as never)
  // More of the same kit: a round leaving its tube.
  for (const extra of o.with ?? []) {
    const more = build(extra.kind); more.animate(.4, extra.fire ?? 0)
    more.root.position.set(...(extra.at as [number, number, number])); if (extra.scale) more.root.scale.setScalar(extra.scale)
    model.root.add(more.root)
  }
  // A blow has nothing to show at rest: rings run out over the ground under it.
  for (const [r, w, colour] of o.rings ?? []) {
    const ring = new T.Mesh(new T.TorusGeometry(r, w, 20, 96), new T.MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: .45, roughness: .35 }))
    ring.rotation.x = Math.PI / 2; ring.position.y = o.ground ?? -.2; (model.root.getObjectByName('bridge') ?? model.root).add(ring)
  }
  if (o.right) model.anchors.right?.position.set(...(o.right as [number, number, number]))
  if (o.left) model.anchors.left?.position.set(...(o.left as [number, number, number]))
  model.animate(o.t ?? .4, o.fire ?? 0, o.charges ?? 3)
  // Upright shows stand up here, whatever fires them in a race.
  if (o.show) model.root.traverse(n => { if (o.show.some((h: string) => n.name.includes(h))) n.visible = true })
  if (o.hide) model.root.traverse(n => { if (o.hide.some((h: string) => n.name.includes(h))) n.visible = false })
  const holder = new T.Group(); holder.add(model.root)
  if (o.roll) holder.rotation.set(o.roll[0], o.roll[1], o.roll[2])
  const data = pack(shoot({ subject: holder, eye: vector(...(o.eye ?? [-1.1, .75, -1.5]) as [number, number, number]), env: o.env, key: o.key }, size, size), o.final ?? 320)
  const names: string[] = []; model.root.traverse(n => names.push(n.name + (n.visible ? '' : ' (off)')))
  return { data, names }
}
// What the farm's jokes are out on the road, which is how one knows them.
win.farm = (_: string, size: number, o: any) => {
  const holder = new T.Group()
  for (const of of o.of as { part?: WorldPart, kind?: FarmKind, at?: number[], scale?: number | number[], turn?: number[] }[]) {
    const { root } = of.kind ? farmModel(of.kind) : worldModel(of.part!), s = of.scale ?? 1
    root.position.set(...(of.at ?? [0, 0, 0]) as [number, number, number])
    if (typeof s === 'number') root.scale.setScalar(s); else root.scale.set(s[0], s[1], s[2])
    if (of.turn) root.rotation.set(of.turn[0], of.turn[1], of.turn[2])
    holder.add(root)
  }
  if (o.roll) holder.rotation.set(o.roll[0], o.roll[1], o.roll[2])
  return { data: pack(shoot({ subject: holder, eye: vector(...(o.eye ?? [-1.1, .75, -1.5]) as [number, number, number]), env: o.env, key: o.key }, size, size), o.final ?? 320), names: [] }
}
let showcase: T.Texture | undefined
// The cup itself, one still or one step of a turn.
win.cup = (metal: string, size: number, o: any = {}) => {
  const root = trophy(o.metal ?? metal)
  root.rotation.y = o.turn ?? .3
  const canvas = shoot({ subject: root, eye: [0, .34, 1], fov: 20, env: 1.25, key: 2.2, fixed: 1.5, centre: 1.13, around: showcase ??= softboxes(1, true) } as never, size, size)
  return o.raw ? { data: pack(canvas, o.final ?? 480, 'png'), names: [] } : { data: pack(canvas, o.final ?? 560), names: [] }
}
// A present in three layers that lie exactly on each other.
win.present = (part: string, size: number, o: any = {}) =>
  ({ data: pack(shoot({ subject: present(part.replace('present-', '') as never), eye: [0, .5, 1], fov: 20, env: .5, key: 2.6, fixed: .98, centre: .66 } as never, size, size), o.final ?? 480), names: [] })
win.ready = true
