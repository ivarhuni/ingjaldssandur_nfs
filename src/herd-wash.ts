import * as T from 'three'
import type { FieldContext } from './field'
import { fastNormals } from './fast-normals'
import { Timber } from './herd-walls'
import { washing } from './shepherd-land'

// Somebody's washing hangs right across the way home. The quad dives under it, the
// ram runs through it, and from there on he wears a pair of underpants on his head,
// horns out of the legs, until the evening is over.

const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x
const red = '#d3262f', cream = '#fff8ea'
type Kind = 'sheet' | 'shirt' | 'pants' | 'trousers' | 'socks' | 'check'
/** Metres along the rope, then broad and long. */
const hung: readonly { kind: Kind; at: number; wide: number; long: number }[] = [
  { kind: 'sheet', at: -3.45, wide: 1.55, long: 1.3 }, { kind: 'shirt', at: -1.75, wide: 1.15, long: .92 }, { kind: 'pants', at: 0, wide: 1.05, long: .78 },
  { kind: 'trousers', at: 1.35, wide: .74, long: 1.12 }, { kind: 'socks', at: 2.2, wide: .5, long: .56 }, { kind: 'check', at: 3.5, wide: 1.4, long: 1.2 },
]

function heart(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath()
  c.moveTo(x, y + r)
  c.bezierCurveTo(x - r * 1.9, y - r * .3, x - r * .9, y - r * 1.5, x, y - r * .45)
  c.bezierCurveTo(x + r * .9, y - r * 1.5, x + r * 1.9, y - r * .3, x, y + r)
  c.fill()
}
function hearts(c: CanvasRenderingContext2D, w: number, h: number, step: number, r: number) {
  c.fillStyle = red
  for (let j = 0, y = step * .5; y < h + step; y += step * .8, j++) for (let x = j % 2 ? 0 : step * .5; x < w + step; x += step) heart(c, x, y, r)
}
function painted(kind: Kind) {
  const canvas = document.createElement('canvas'), w = canvas.width = 256, h = canvas.height = 256, c = canvas.getContext('2d')!
  c.clearRect(0, 0, w, h)
  const cut = (points: readonly number[]) => { c.beginPath(); for (let i = 0; i < points.length; i += 2) c[i ? 'lineTo' : 'moveTo'](points[i] * w, points[i + 1] * h); c.closePath(); c.clip() }
  const stripes = (a: string, b: string, n: number) => { c.fillStyle = a; c.fillRect(0, 0, w, h); c.fillStyle = b; for (let i = 0; i < n; i += 2) c.fillRect(0, i * h / n, w, h / n) }
  if (kind === 'sheet') { c.fillStyle = cream; c.fillRect(0, 0, w, h); c.fillStyle = '#5aa7d8'; for (let i = 0; i < 9; i += 2) c.fillRect(i * w / 9, 0, w / 9, h) }
  if (kind === 'check') { c.fillStyle = '#ffd45a'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff3c4'; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if (i + j & 1) c.fillRect(i * 32, j * 32, 32, 32) }
  if (kind === 'shirt') { cut([.26, 0, .4, .06, .6, .06, .74, 0, 1, .22, .88, .42, .76, .34, .76, 1, .24, 1, .24, .34, .12, .42, 0, .22]); stripes(cream, red, 11) }
  if (kind === 'trousers') { cut([.14, 0, .86, 0, .98, 1, .58, 1, .5, .42, .42, 1, .02, 1]); c.fillStyle = '#2f5fa8'; c.fillRect(0, 0, w, h); c.fillStyle = '#4a7cc6'; c.fillRect(0, 0, w, 22); c.fillStyle = '#ffd45a'; c.fillRect(40, 60, 46, 5); c.fillRect(170, 60, 46, 5) }
  if (kind === 'socks') { cut([.06, 0, .4, 0, .4, .62, .52, .82, .4, 1, .12, .98, .06, .7, .06, 0, .56, 0, .9, 0, .9, .62, 1, .82, .9, 1, .62, .98, .56, .7, .56, 0]); stripes('#43b05c', '#fff3c4', 13) }
  if (kind === 'pants') { cut([.04, 0, .96, 0, 1, .56, .66, .72, .56, 1, .44, 1, .34, .72, 0, .56]); c.fillStyle = cream; c.fillRect(0, 0, w, h); hearts(c, w, h, 62, 13); c.fillStyle = red; c.fillRect(0, 0, w, 26) }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return new T.MeshStandardMaterial({ name: 'Washing ' + kind, map, alphaTest: .5, side: T.DoubleSide, roughness: .88 })
}

// The ram's head as it was modelled (art/animals/sheep.py): from the poll along the nose, up from the brow, to the side.
const poll = new T.Vector3(0, .868, .482), along = new T.Vector3(0, -.56, .83).normalize(), over = new T.Vector3(0, -along.z, along.y).multiplyScalar(-1), large = 1.22
const head = (x: number, h: number, s: number, into: number[]) => { into.push(poll.x + x * large, poll.y + (over.y * h + along.y * s) * large, poll.z + (over.z * h + along.z * s) * large) }

/** A pair of underpants, worn the way a ram wears them. */
function worn() {
  const root = new T.Group()
  root.name = 'Brækur á hrútshaus'
  root.matrixAutoUpdate = false
  if (typeof document === 'undefined') return root
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const c = canvas.getContext('2d')!
  c.fillStyle = cream; c.fillRect(0, 0, 256, 256)
  hearts(c, 256, 256, 85.33, 18)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 8
  const cotton = new T.MeshStandardMaterial({ name: 'Cotton with hearts', map, side: T.DoubleSide, roughness: .9 }), elastic = new T.MeshStandardMaterial({ name: 'Red elastic', color: 0xc81f2a, side: T.DoubleSide, roughness: .8 })
  const sheet = (n: number, m: number, at: (u: number, v: number, into: number[]) => void, su: number, sv: number, material: T.Material) => {
    const p: number[] = [], uv: number[] = [], index: number[] = []
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      at(i / n, j / m, p); uv.push(j / m * sv, i / n * su)
      if (i && j) { const q = i * (m + 1) + j, o = q - m - 1; index.push(o - 1, q - 1, q, o - 1, q, o) }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(index)
    const mesh = new T.Mesh(fastNormals(g), material)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    root.add(mesh)
  }
  // The seat over the brow and the poll, askew, so that one eye has to look out from under the band.
  const seat = (u: number, v: number, into: number[], out = 0) => {
    const a = (v - .5) * 4.5, wide = (.084 + .030 * Math.sin(Math.PI * Math.min(1, u * 1.15)) - .050 * u ** 4) + out, high = (.074 + .026 * Math.sin(Math.PI * Math.min(1, u * 1.2)) - .040 * u ** 4) + out, fold = .0045 * Math.sin(a * 9 + u * 5) * Math.min(1, u * 5)
    head((wide + fold) * Math.sin(a), -.004 + (high + fold) * Math.cos(a) - .026 * u * u, .060 - .19 * u + .026 * Math.sin(a) + .010 * Math.cos(a), into)
  }
  sheet(12, 30, (u, v, into) => seat(u, v, into), 1.6, 3.4, cotton)
  sheet(2, 30, (u, v, into) => seat(u * .10 - .02, v, into, .004), 1, 1, elastic)
  for (const s of [-1, 1]) {
    // A leg for each horn.
    const axis = new T.Vector3(s * .66, .62, -.42).normalize(), a1 = new T.Vector3(0, .56, .83).cross(axis).normalize(), a2 = axis.clone().cross(a1)
    const tube = (from: number, to: number, r0: number, r1: number, swell: number) => (u: number, v: number, into: number[]) => {
      const a = v * Math.PI * 2, l = from + (to - from) * u, r = r0 + (r1 - r0) * u + swell * Math.sin(a * 6) * u
      head(s * .040 + axis.x * l + (a1.x * Math.cos(a) + a2.x * Math.sin(a)) * r, .046 + axis.y * l + (a1.y * Math.cos(a) + a2.y * Math.sin(a)) * r, -.006 + axis.z * l + (a1.z * Math.cos(a) + a2.z * Math.sin(a)) * r, into)
    }
    sheet(6, 20, tube(.0, .092, .058, .066, .003), .8, 2, cotton)
    sheet(1, 20, tube(.084, .102, .069, .070, .002), 1, 1, elastic)
  }
  root.visible = false
  return root
}

interface Mover { x: number; z: number; vx: number; vz: number }
export function washLine(ctx: FieldContext) {
  const root = new T.Group(), { x, z, dx, dz, half } = washing, high = 2.34, y0 = ctx.ground(x, z), turn = Math.atan2(-dx, -dz)
  root.name = 'Þvottasnúran'
  /** The rope runs across the way. */
  const px = -dz, pz = dx, spot = (s: number) => ({ x: x + px * s, z: z + pz * s }), sag = (s: number) => high - .20 * (1 - (s / half) ** 2)
  const posts = new Timber()
  for (const s of [-half, half]) {
    const p = spot(s), y = ctx.ground(p.x, p.z), a = spot(s + .55), b = spot(s - .55)
    posts.post(p.x, y - .3, p.z, high + .42, .075)
    posts.plank([a.x, y0 + high + .02, a.z], [b.x, y0 + high + .02, b.z], .06, .08)
  }
  root.add(posts.build('Washing posts'))
  const points = Array.from({ length: 17 }, (_, i) => { const s = -half + i / 16 * 2 * half, p = spot(s); return new T.Vector3(p.x, y0 + sag(s), p.z) })
  const rope = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points), 32, .012, 5), new T.MeshStandardMaterial({ name: 'Washing rope', color: 0xe9e2cf, roughness: .9 }))
  rope.name = 'Washing rope'
  root.add(rope)
  const cloth = hung.map(({ kind, at, wide, long }, i) => {
    const g = new T.PlaneGeometry(wide, long, 8, 8).translate(0, -long / 2, 0), p = g.getAttribute('position'), group = new T.Group(), s = spot(at)
    // It hangs in folds from two pegs.
    for (let k = 0; k < p.count; k++) { const u = p.getX(k) / wide, v = -p.getY(k) / long; p.setZ(k, .055 * Math.sin(u * 9 + i * 2) * v + .03 * Math.cos(u * Math.PI * 2)); p.setY(k, p.getY(k) - .05 * Math.cos(u * Math.PI) * (1 - v)) }
    const mesh = new T.Mesh(fastNormals(g), typeof document === 'undefined' ? new T.MeshStandardMaterial() : painted(kind))
    mesh.name = 'Washing ' + kind
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    for (const e of [-1, 1]) { const peg = new T.Mesh(pegShape, pegWood); peg.position.set(e * wide * .42, .01, 0); group.add(peg) }
    group.position.set(s.x, y0 + sag(at), s.z)
    group.rotation.order = 'YXZ'
    group.rotation.y = turn
    root.add(group)
    return { group, kind, at, wide, swing: 0, speed: 0 }
  })
  const cap = worn()
  root.add(cap)
  let clock = 0
  return {
    root, cap,
    /** taken: the ram has them on. headOf: the bone they hang on. */
    update(dt: number, movers: readonly Mover[], taken: boolean, headOf: (into: T.Matrix4) => void) {
      clock += dt
      for (const c of cloth) {
        for (const m of movers) {
          const a = (m.x - x) * dx + (m.z - z) * dz, b = (m.x - x) * px + (m.z - z) * pz, v = m.vx * dx + m.vz * dz
          if (Math.abs(b - c.at) < c.wide / 2 + .75 && Math.abs(a) < 1.1 && Math.abs(v) > .8) c.speed += (v * .95 - c.speed) * Math.min(1, dt * 16)
        }
        c.speed += (-11 * Math.sin(c.swing) - 1.5 * c.speed + .9 * Math.sin(clock * 1.7 + c.at) + .7 * Math.sin(clock * 3.1 + c.at * 2.3)) * dt
        c.swing = clamp(c.swing + c.speed * dt, -1.9, 1.9)
        c.group.rotation.x = c.swing
        c.group.rotation.z = .06 * Math.sin(clock * 2.3 + c.at) + .18 * c.speed * .1
        if (c.kind === 'pants') c.group.visible = !taken
      }
      cap.visible = taken
      if (taken) { headOf(cap.matrix); cap.matrixWorldNeedsUpdate = true }
    },
  }
}
const pegShape = new T.BoxGeometry(.03, .11, .03), pegWood = new T.MeshStandardMaterial({ name: 'Peg', color: 0xc99a5b, roughness: .8 })
