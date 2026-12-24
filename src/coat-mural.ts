import * as T from 'three'
import { Coat, dirts } from './coat'

// What was under the moss on the barn: a picture that grandfather painted on the wall
// when he was seven. Thick brush, bright paint, everything as large as it matters.
// Once it is clean, the things in it begin to move.

const px = 186 // to the metre
export const muralWide = 10.6, muralHigh = 3.2
type Pen = CanvasRenderingContext2D
let state = 11
const random = () => (state = Math.imul(state, 1664525) + 1013904223 >>> 0) / 4294967296
const wob = (k: number) => (random() - .5) * 2 * k

/** A child's brush: a line that shakes, thick and thin, with hairs in it. */
function line(c: Pen, points: readonly (readonly [number, number])[], wide: number, colour: string, closed = false) {
  const list = closed ? [...points, points[0]] : points
  for (const [k, alpha] of [[1, .95], [.72, .5]] as const) {
    c.strokeStyle = colour; c.globalAlpha = alpha; c.lineCap = c.lineJoin = 'round'
    for (let i = 1; i < list.length; i++) {
      const [ax, ay] = list[i - 1], [bx, by] = list[i], n = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) / 14))
      for (let s = 0; s < n; s++) {
        c.lineWidth = wide * k * (.82 + .36 * random())
        c.beginPath()
        c.moveTo(ax + (bx - ax) * s / n + wob(1.4), ay + (by - ay) * s / n + wob(1.4))
        c.lineTo(ax + (bx - ax) * (s + 1) / n + wob(1.4), ay + (by - ay) * (s + 1) / n + wob(1.4))
        c.stroke()
      }
    }
  }
  c.globalAlpha = 1
}
/** Filled the way a child fills: strokes to and fro that do not quite reach the edge. */
function fill(c: Pen, points: readonly (readonly [number, number])[], colour: string, wide = 15, slant = .16) {
  c.save()
  c.beginPath()
  points.forEach(([x, y], i) => i ? c.lineTo(x + wob(3), y + wob(3)) : c.moveTo(x, y))
  c.closePath()
  c.fillStyle = colour; c.globalAlpha = .82; c.fill()
  c.clip()
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  c.lineCap = 'round'
  for (let y = y0; y < y1 + wide; y += wide * .74) {
    c.globalAlpha = .30 + .35 * random(); c.strokeStyle = random() < .5 ? colour : random() < .6 ? '#ffffff22' : '#00000018'; c.lineWidth = wide * (.7 + .5 * random())
    c.beginPath(); c.moveTo(x0 + wob(8), y + wob(3)); c.lineTo(x1 + wob(8), y + wob(3) - (x1 - x0) * slant * .2); c.stroke()
  }
  c.restore(); c.globalAlpha = 1
}
const ring = (x: number, y: number, rx: number, ry = rx, n = 22): [number, number][] => Array.from({ length: n }, (_, i) => [x + rx * Math.cos(i / n * Math.PI * 2) * (1 + wob(.03)), y + ry * Math.sin(i / n * Math.PI * 2) * (1 + wob(.03))])
const box = (x: number, y: number, w: number, h: number): [number, number][] => [[x + wob(3), y + wob(3)], [x + w + wob(3), y + wob(3)], [x + w + wob(3), y + h + wob(3)], [x + wob(3), y + h + wob(3)]]
const ink = '#22262b'

/** The things that come alive: where they are (metres from the lower left corner), how large, and how each is drawn. */
interface Thing { name: string, x: number, y: number, w: number, h: number, draw(c: Pen, w: number, h: number): void }
const things: readonly Thing[] = [
  { name: 'sun', x: 1.15, y: 2.42, w: 1.5, h: 1.5, draw(c, w, h) {
    const x = w / 2, y = h / 2
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; line(c, [[x + Math.cos(a) * w * .30, y + Math.sin(a) * w * .30], [x + Math.cos(a) * w * (i % 2 ? .47 : .42), y + Math.sin(a) * w * (i % 2 ? .47 : .42)]], 13, '#f2a51c') }
    fill(c, ring(x, y, w * .235), '#ffcf2e'); line(c, ring(x, y, w * .235), 8, '#e58a12', true)
    for (const s of [-1, 1]) fill(c, ring(x + s * w * .085, y - h * .045, 9, 12, 10), ink, 6)
    line(c, Array.from({ length: 9 }, (_, i): [number, number] => { const a = .25 + i / 8 * (Math.PI - .5); return [x + Math.cos(a) * w * .13, y + h * .02 + Math.sin(a) * w * .11] }), 8, '#c43b1f')
  } },
  { name: 'tractor', x: 6.45, y: .92, w: 2.5, h: 1.72, draw(c, w, h) {
    const red = '#d52a2a'
    fill(c, box(w * .08, h * .40, w * .46, h * .25), red); line(c, box(w * .08, h * .40, w * .46, h * .25), 9, '#8e1717', true)
    line(c, [[w * .17, h * .40], [w * .17, h * .12]], 13, ink)
    for (let i = 0; i < 3; i++) line(c, ring(w * (.15 - .03 * i), h * (.10 - .02 * i), 10 + 5 * i, 8 + 4 * i, 10), 5, '#7a8288', true)
    fill(c, box(w * .53, h * .50, w * .30, h * .16), red)
    line(c, [[w * .54, h * .34], [w * .60, h * .52]], 9, ink); line(c, ring(w * .545, h * .33, 20, 26, 12), 7, ink, true)
    // The wheels: large as a child sees them.
    fill(c, ring(w * .24, h * .78, w * .098), '#2b2f36'); fill(c, ring(w * .24, h * .78, w * .045), '#ffd23c', 9)
    fill(c, ring(w * .76, h * .67, w * .185), '#2b2f36'); fill(c, ring(w * .76, h * .67, w * .088), '#ffd23c', 9)
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; line(c, [[w * .76 + Math.cos(a) * w * .165, h * .67 + Math.sin(a) * w * .165], [w * .76 + Math.cos(a) * w * .20, h * .67 + Math.sin(a) * w * .20]], 9, '#2b2f36') }
    // Himself at the wheel, in a red jumper of course.
    fill(c, box(w * .645, h * .23, w * .11, h * .22), '#e2452f'); fill(c, ring(w * .70, h * .125, w * .052), '#f3c9a2', 9); line(c, ring(w * .70, h * .125, w * .052), 5, '#a9764c', true)
    line(c, [[w * .65, h * .10], [w * .67, h * .035], [w * .70, h * .015], [w * .735, h * .035], [w * .752, h * .10]], 13, '#e9b93a')
    line(c, [[w * .66, h * .28], [w * .56, h * .34]], 13, '#e2452f')
    c.fillStyle = ink; for (const s of [.683, .714]) { c.beginPath(); c.arc(w * s, h * .12, 4.5, 0, 7); c.fill() }
    line(c, [[w * .682, h * .155], [w * .70, h * .168], [w * .72, h * .152]], 4, '#b8321f')
  } },
  { name: 'ewe', x: 9.05, y: .72, w: 1.5, h: 1.16, draw(c, w, h) {
    for (const x of [.27, .38, .62, .73]) line(c, [[w * x, h * .64], [w * x + wob(3), h * .95]], 12, '#151515')
    fill(c, ring(w * .50, h * .46, w * .31, h * .27, 18), '#26262a', 18)
    for (let i = 0; i < 26; i++) { const a = random() * 7, r = Math.sqrt(random()); line(c, ring(w * .50 + Math.cos(a) * r * w * .25, h * .46 + Math.sin(a) * r * h * .20, 10, 9, 8), 5, i % 3 ? '#3f3f46' : '#0f0f12', true) }
    fill(c, ring(w * .15, h * .34, w * .095, h * .13, 14), '#17171a', 9)
    line(c, [[w * .10, h * .22], [w * .04, h * .16]], 10, '#17171a'); line(c, [[w * .20, h * .22], [w * .25, h * .14]], 10, '#17171a')
    c.fillStyle = '#fff'; for (const x of [.115, .175]) { c.beginPath(); c.arc(w * x, h * .31, 7, 0, 7); c.fill() }
    c.fillStyle = '#000'; for (const x of [.11, .17]) { c.beginPath(); c.arc(w * x, h * .315, 3, 0, 7); c.fill() }
  } },
  { name: 'lamb', x: 10.0, y: .46, w: .66, h: .60, draw(c, w, h) {
    for (const x of [.30, .42, .66, .76]) line(c, [[w * x, h * .62], [w * x, h * .93]], 7, '#4b463f')
    fill(c, ring(w * .54, h * .48, w * .28, h * .22, 14), '#fffdf2', 11); line(c, ring(w * .54, h * .48, w * .28, h * .22, 14), 5, '#b9b19c', true)
    fill(c, ring(w * .19, h * .36, w * .12, h * .14, 12), '#fffdf2', 8); line(c, ring(w * .19, h * .36, w * .12, h * .14, 12), 4, '#b9b19c', true)
    c.fillStyle = ink; c.beginPath(); c.arc(w * .16, h * .34, 3.5, 0, 7); c.fill()
  } },
  { name: 'birds', x: 7.6, y: 2.72, w: 1.8, h: .6, draw(c, w, h) { for (const [x, y, s] of [[.18, .5, 1], [.48, .25, .8], [.80, .55, 1.1]]) line(c, [[w * x - 34 * s, h * y - 18 * s], [w * x - 14 * s, h * y - 26 * s], [w * x, h * y], [w * x + 14 * s, h * y - 26 * s], [w * x + 34 * s, h * y - 18 * s]], 8, ink) } },
]

function backdrop(c: Pen, w: number, h: number) {
  // The lime wash it was painted on.
  c.fillStyle = '#efeadb'; c.fillRect(0, 0, w, h)
  for (let i = 0; i < 260; i++) { c.globalAlpha = .06; c.strokeStyle = random() < .5 ? '#ffffff' : '#b7ae98'; c.lineWidth = 12 + 26 * random(); const x = random() * w, y = random() * h; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 90 + 160 * random(), y + wob(9)); c.stroke() }
  c.globalAlpha = 1
  const m = px, floor = h - .42 * m
  // The sky is a strip at the top, as it is when one is seven.
  fill(c, [[0, 0], [w, 0], [w, .34 * m], [0, .42 * m]], '#5fb4e5', 26)
  fill(c, [[0, floor], [w * .3, floor - 12], [w * .62, floor + 8], [w, floor - 8], [w, h], [0, h]], '#62ab3d', 24)
  for (let i = 0; i < 90; i++) { const x = random() * w; line(c, [[x, floor + 8 + wob(9)], [x + wob(9), floor - 16 - 14 * random()]], 6, random() < .5 ? '#3f8a2d' : '#7cc04a') }
  for (let i = 0; i < 9; i++) { const x = (.35 + i * 1.18 + wob(.2)) * m, y = floor - .20 * m; line(c, [[x, floor], [x, y]], 6, '#3f8a2d'); for (let k = 0; k < 5; k++) { const a = k / 5 * 6.28; fill(c, ring(x + Math.cos(a) * 13, y + Math.sin(a) * 13, 8, 8, 8), ['#f25a7a', '#ffd23c', '#8e5bd0'][i % 3], 7) } }
  // The mountain, and the house of Brekka under a rainbow.
  line(c, [[1.9 * m, floor - .1 * m], [2.9 * m, 1.05 * m], [3.45 * m, 1.35 * m], [4.4 * m, .74 * m], [6.0 * m, floor - .2 * m]], 14, '#7a6a9c')
  const cx = 4.35 * m, cy = floor + .1 * m
  for (const [k, colour] of ['#e23b2e', '#f58b1f', '#ffd52e', '#45ad4a', '#2f7fd3', '#7a45b5'].entries()) line(c, Array.from({ length: 40 }, (_, i): [number, number] => { const a = Math.PI * (1 + i / 39), r = (2.32 - k * .105) * m; return [cx + Math.cos(a) * r * 1.02, cy + Math.sin(a) * r] }), 18, colour)
  const x = 3.35 * m, y = floor - 1.22 * m, s = m
  fill(c, box(x, y, 1.85 * s, 1.24 * s), '#ffffff', 20); line(c, box(x, y, 1.85 * s, 1.24 * s), 9, ink, true)
  fill(c, [[x - .17 * s, y], [x + .42 * s, y - .52 * s], [x + 1.45 * s, y - .52 * s], [x + 2.04 * s, y]], '#3f9b57', 18); line(c, [[x - .17 * s, y], [x + .42 * s, y - .52 * s], [x + 1.45 * s, y - .52 * s], [x + 2.04 * s, y]], 9, '#1f5c34', true)
  for (const [wx, wy] of [[.18, .16], [.76, .16], [1.34, .16], [.18, .70], [1.34, .70]]) { fill(c, box(x + wx * s, y + wy * s, .34 * s, .32 * s), '#8fd0ee', 9); line(c, box(x + wx * s, y + wy * s, .34 * s, .32 * s), 6, ink, true); line(c, [[x + (wx + .17) * s, y + wy * s], [x + (wx + .17) * s, y + (wy + .32) * s]], 5, ink); line(c, [[x + wx * s, y + (wy + .16) * s], [x + (wx + .34) * s, y + (wy + .16) * s]], 5, ink) }
  fill(c, box(x + .76 * s, y + .66 * s, .34 * s, .56 * s), '#4a7ba6', 10); line(c, box(x + .76 * s, y + .66 * s, .34 * s, .56 * s), 6, ink, true)
  // Mother at the door, larger than the door.
  const gx = 5.62 * m, gy = floor
  fill(c, [[gx - .20 * m, gy], [gx - .08 * m, gy - .74 * m], [gx + .08 * m, gy - .74 * m], [gx + .20 * m, gy]], '#3e6fc4', 11); fill(c, ring(gx, gy - .88 * m, .125 * m), '#f3c9a2', 9); line(c, ring(gx, gy - .91 * m, .145 * m, .135 * m).slice(9, 24), 13, '#8a4b25')
  line(c, [[gx - .09 * m, gy - .64 * m], [gx - .33 * m, gy - .92 * m]], 11, '#3e6fc4'); line(c, [[gx + .09 * m, gy - .64 * m], [gx + .33 * m, gy - .92 * m]], 11, '#3e6fc4')
  c.fillStyle = ink; for (const q of [-1, 1]) { c.beginPath(); c.arc(gx + q * 8, gy - .89 * m, 4, 0, 7); c.fill() } line(c, [[gx - 10, gy - .83 * m], [gx, gy - .81 * m], [gx + 10, gy - .83 * m]], 4, '#b8321f')
  // Signed, large.
  const write = (text: string, tx: number, ty: number, size: number) => { c.save(); c.translate(tx, ty); c.rotate(-.05); c.fillStyle = '#c4302b'; let x = 0; for (const [i, letter] of [...text].entries()) { c.save(); c.translate(x, 7 * Math.sin(i * 2.1)); c.rotate(.09 * Math.sin(i * 3.7)); c.font = '900 ' + size * (1 + .10 * Math.sin(i * 5.1)) + 'px "Comic Sans MS", "Chalkboard SE", sans-serif'; c.fillText(letter, 0, 0); x += c.measureText(letter).width; c.restore() } c.restore() }
  write('JÓI 7 ÁRA', 7.95 * m, 1.42 * m, .36 * m)
  // Sixty winters: it has faded in clouds and lost a crumb here and there.
  for (let i = 0; i < 420; i++) { c.globalAlpha = .10 + .5 * random() * random(); c.fillStyle = '#e9e3d2'; c.beginPath(); c.ellipse(random() * w, random() * h, 2 + 9 * random() ** 3, 1 + 6 * random() ** 3, random() * 3, 0, 7); c.fill() }
  c.globalAlpha = 1
}
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c }
const texture = (c?: HTMLCanvasElement) => { const t = c ? new T.CanvasTexture(c) : new T.Texture(); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t }

export class Mural {
  readonly root = new T.Group()
  readonly coat: Coat
  private readonly wall: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>
  private readonly with: T.Texture
  private readonly without: T.Texture
  private readonly figures: { thing: Thing, mesh: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>, x: number, y: number }[] = []
  private t = 0
  alive = false
  /** at: the middle of the lower edge on the wall; yaw: the way it looks. */
  constructor(at: T.Vector3, yaw: number) {
    const { root } = this, w = muralWide * px, h = muralHigh * px
    root.name = 'The picture on the barn'
    root.position.copy(at); root.rotation.y = yaw
    state = 11
    // A test has no canvas to draw on: then the wall is bare.
    const draws = typeof document !== 'undefined', plain = draws ? canvas(w, h) : undefined, full = draws ? canvas(w, h) : undefined, f = full?.getContext('2d')
    if (plain) { backdrop(plain.getContext('2d')!, w, h); f!.drawImage(plain, 0, 0) }
    for (const thing of things) {
      const own = draws ? canvas(thing.w * px, thing.h * px) : undefined
      if (own) { thing.draw(own.getContext('2d')!, own.width, own.height); f!.drawImage(own, (thing.x - thing.w / 2) * px, h - (thing.y + thing.h / 2) * px) }
      const mesh = new T.Mesh(new T.PlaneGeometry(thing.w, thing.h), new T.MeshStandardMaterial({ map: texture(own), roughness: .93, transparent: true, alphaTest: .02, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
      const x = thing.x - muralWide / 2, y = thing.y
      mesh.name = 'Painted ' + thing.name
      mesh.position.set(x, y, .012)
      mesh.visible = false
      mesh.receiveShadow = true
      root.add(mesh)
      this.figures.push({ thing, mesh, x, y })
    }
    this.with = texture(full); this.without = texture(plain)
    this.wall = new T.Mesh(new T.PlaneGeometry(muralWide, muralHigh, 26, 8).translate(0, muralHigh / 2, 0), new T.MeshStandardMaterial({ map: this.with, roughness: .94 }))
    this.wall.name = 'Painted wall'
    this.wall.receiveShadow = true
    root.add(this.wall)
    this.coat = new Coat([{ mesh: this.wall }], {
      root, points: 44, silt: 0x4a4a2a, size: 1024,
      dirt: [{ ...dirts.storm, scale: .5 }, { ...dirts.moss, scale: .55, relief: .045 }, dirts.algae],
      pattern: 'vec4 a = tile(q*.17), b = tile(q*.5); d.x = 1.; d.y = .72 + .28*a.g; d.z = smoothstep(.35,.7,a.r); float e = min(min(p.x + 5.3,5.3 - p.x),min(p.y,3.2 - p.y)); d *= smoothstep(-.02,.35 + .3*b.r,e + .12*b.g);',
      need: () => [1, .8, 0, 0],
    })
  }
  /** The other picture is on the card as well, behind the loading card. */
  get textures() { return [this.with, this.without] }
  wake() { if (this.alive) return; this.alive = true; this.wall.material.map = this.without; for (const f of this.figures) f.mesh.visible = true; this.t = 0 }
  update(dt: number) {
    this.coat.update(dt)
    if (!this.alive) return
    this.t += dt
    const { t } = this, up = Math.min(1, t / 1.6), soft = up * up * (3 - 2 * up)
    for (const { thing, mesh, x, y } of this.figures) {
      const p = mesh.position
      if (thing.name === 'sun') { mesh.rotation.z = -t * .5 * soft; mesh.scale.setScalar(1 + .06 * soft * Math.sin(t * 5)) }
      else if (thing.name === 'tractor') { const run = Math.sin(t * .55) * .8 * soft; p.set(x - run, y + .035 * Math.abs(Math.sin(t * 9)) * soft, .013); mesh.scale.x = Math.cos(t * .55) >= 0 ? 1 : -1; mesh.rotation.z = .03 * Math.sin(t * 9) * soft }
      else if (thing.name === 'ewe') { p.y = y + .10 * Math.max(0, Math.sin(t * 4)) * soft; mesh.rotation.z = .07 * Math.sin(t * 4 + 1) * soft }
      else if (thing.name === 'lamb') { p.y = y + .34 * Math.abs(Math.sin(t * 5.2)) * soft; p.x = x - .16 * Math.sin(t * 1.3) * soft; mesh.rotation.z = .2 * Math.sin(t * 5.2) * soft }
      else { p.x = x - (t * .5 % 9) * soft; if (p.x < -muralWide / 2 + .9) p.x += 9; p.y = y + .08 * Math.sin(t * 3); mesh.scale.y = 1 + .35 * Math.sin(t * 11) * soft }
    }
  }
  dispose() {
    this.coat.dispose()
    this.with.dispose(); this.without.dispose()
    for (const { mesh } of this.figures) { mesh.geometry.dispose(); mesh.material.map?.dispose(); mesh.material.dispose() }
    this.wall.geometry.dispose(); this.wall.material.dispose()
    this.root.removeFromParent()
  }
}
