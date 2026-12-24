import * as T from 'three'
import type { FieldContext } from './field'
import { RoomLight } from './bakery-light'
import { Make, type P3 } from './bakery-make'
import { parcels } from './farm-parcels'

// Two rooms of one size under one roof, and only one of them at a time: the sheep
// house at Brekka, and the kitchen with the spinning wheel. Outside there is the
// front of the sheep house with its door, square to the evening sun. The lens
// looks towards the wall with the window. Metres: x to the right, z to the lens.

export const half = { x: 3.3, z: 2.7 } as const, high = 2.5
const pane = { x0: -2.2, x1: -.5, y0: .98, y1: 2.12 } as const
export const door = { x0: .82, x1: 1.78, high: 1.98 } as const
const wall = .16
type Hole = readonly [x0: number, x1: number, y0: number, y1: number]
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }
const pick = (tones: readonly number[], n: number) => tones[Math.floor(hash(n) * tones.length)]

/** Upright boards along x or z with holes in them. u runs along the wall. */
function boards(m: Make, place: (u: number, y: number) => P3, size: (w: number, h: number) => P3, from: number, to: number, y0: number, y1: number, wide: number, look: (i: number) => Parameters<Make['box']>[2], holes: readonly Hole[] = [], round = .006, gap = .004) {
  const cuts = [...new Set([from, to, ...holes.flatMap(h => [h[0], h[1]])])].filter(u => u >= from && u <= to).sort((a, b) => a - b)
  let n = 0
  for (let k = 0; k + 1 < cuts.length; k++) {
    const count = Math.max(1, Math.round((cuts[k + 1] - cuts[k]) / wide)), w = (cuts[k + 1] - cuts[k]) / count
    for (let i = 0; i < count; i++, n++) {
      const u = cuts[k] + (i + .5) * w, over = holes.filter(h => u > h[0] && u < h[1]).sort((a, b) => a[2] - b[2])
      let low = y0
      const piece = (a: number, b: number) => { if (b - a > .02) m.box(place(u, (a + b) / 2), size(w - gap, b - a), look(n), round) }
      for (const h of over) { piece(low, h[2]); low = h[3] }
      piece(low, y1)
    }
  }
}

export class Rooms {
  readonly house = new T.Group()
  readonly barn = new T.Group()
  readonly kitchen = new T.Group()
  readonly front = new T.Group()
  readonly leaf = new T.Group()
  /** The wall the lens stands in while they work: there again for whoever looks in at the door. */
  private readonly fourth = new T.Group()
  /** A foot of ground round the house where no tall grass leans in through the boards. It is never drawn. */
  readonly plot = new T.Mesh(new T.BoxGeometry(2 * half.x + 2.9, .3, 2 * half.z + .82), new T.MeshBasicMaterial())
  readonly light = new RoomLight(new T.Vector4(90, 90, .1, .1), -5)
  readonly paint = this.light.paint()
  readonly open = this.light.paint({ inside: 0, key: '-open' })
  private readonly lamp = new T.Group()
  private time = 0
  constructor(readonly ctx: FieldContext) {
    const { house, barn, kitchen, front } = this
    house.name = 'Fjárhús'
    this.paint.envMapIntensity = 1.1
    this.place()
    this.shell(); this.sheepHouse(); this.kitchenRoom()
    this.plot.name = 'Fjárhús · plot'; this.plot.visible = false; this.plot.position.y = -.15
    house.add(barn, kitchen, front, this.lamp, this.plot)
    house.traverse(o => { if (o instanceof T.Mesh) { o.receiveShadow = true; o.castShadow = o.userData.shade !== false } })
    ctx.root.add(house)
    this.light.stand(house)
    ;(this.light.uniforms.beam.value as T.Vector3).set(-.61, .162, -.776).applyAxisAngle(new T.Vector3(0, 1, 0), -house.rotation.y).normalize()
    this.show('barn')
  }
  // On the level meadow north of the long sheds at Brekka, clear of them and of the yard. The window looks into the evening, a little to one side of the sun.
  private place() {
    const { ctx, house } = this, [, lat, lon] = parcels.find(([model]) => model === 'brekka')!
    const x = (lon - ctx.track.lon) * 45400 + 32, z = (ctx.track.lat - lat) * 111500 - 62
    let top = -1e9
    for (const a of [-4.6, 0, 4.6]) for (const b of [-3, 0, 3]) top = Math.max(top, ctx.ground(x + a, z + b))
    house.position.set(x, top + .10, z)
    // The sun stands 38 degrees west of north; the window turns to within 20 of it.
    house.rotation.y = .32
    house.updateMatrixWorld(true)
  }
  world(x: number, y: number, z: number, out = new T.Vector3()) { return out.set(x, y, z).applyMatrix4(this.light.to) }
  /** The meadow under a place of the room, in the room's own metres. */
  meadow(x: number, z: number) { const p = this.world(x, 0, z, spare); return this.ctx.ground(p.x, p.z) - this.house.position.y }

  // ---------- which room ----------
  show(which: 'barn' | 'kitchen' | 'outside' | 'all') {
    this.fourth.visible = which === 'outside'
    this.barn.visible = which !== 'kitchen'; this.kitchen.visible = which === 'kitchen' || which === 'all'; this.front.visible = true
    this.leaf.rotation.y = which === 'outside' ? 2.35 : 0
    const { lampAt, lampTint, uniforms } = this.light, kitchen = which === 'kitchen'
    this.lamp.position.set(kitchen ? -.15 : .1, high - .03, kitchen ? -.9 : -.75)
    // Only the first two throw shadows of who is there, and nobody may stand behind one of those: the lamp itself, and the light that comes back from the room behind the lens.
    lampAt[0].set(this.lamp.position.x, 1.86, this.lamp.position.z, .02); lampTint[0].set(...(kitchen ? [3.1, 2.55, 1.85] : [2.7, 2.05, 1.35]) as [number, number, number])
    lampAt[1].set(.9, 1.9, 2.2, .5); lampTint[1].set(...(kitchen ? [4.5, 4.2, 3.8] : [5.0, 4.4, 3.8]) as [number, number, number])
    // The soft light of the window, and a little from the left.
    lampAt[2].set(-1.35, 1.62, -half.z + .35, .7); lampTint[2].set(1.55, 1.4, 1.45)
    lampAt[3].set(-1.8, 1.2, 1.8, .8); lampTint[3].set(2.0, 1.85, 1.7)
    ;(uniforms.tableAt.value as T.Vector4).set(90, 90, .1, .1)
    // Whoever is in the room sets his own balls every frame. The others are none: a fresh one is a metre wide and stands in the middle of the floor.
    for (const b of this.light.ball) b.set(0, -9, 0, 0)
  }
  update(dt: number) { this.time += dt; this.light.uniforms.roomTime.value = this.time }

  // ---------- what both share: walls, roof, the front ----------
  private shell() {
    const white = (i: number) => ({ tone: pick([0xe9e6dc, 0xe4e1d6, 0xedeae1], i), stuff: 'plain' as const, seed: hash(i * 3.1), rough: .7 }), m = new Make(), roof = new Make()
    const back: Hole[] = [[pane.x0, pane.x1, pane.y0, pane.y1], [door.x0, door.x1, -.2, door.high]], x = half.x + 1.2
    // The front, seen from the meadow: white boards, a red roof, a grey sill of stone.
    boards(m, (u, y) => [u, y, -half.z - wall - .02], (w, h) => [w, h, .035], -x, x, -.12, 2.52, .19, white, back)
    for (const s of [-1, 1]) boards(m, (u, y) => [s * x, y, u], (w, h) => [.035, h, w], -half.z - wall, half.z + wall, -.12, 2.52, .19, i => white(i + 70))
    boards(m, (u, y) => [u, y, half.z + wall + .02], (w, h) => [w, h, .035], -x, x, -.12, 2.52, .19, i => white(i + 130))
    m.box([0, -.33, 0], [2 * x + .10, .56, 2 * (half.z + wall) + .12], { tone: 0x77756f, stuff: 'stone' }, .03)
    // Frames of the window and the door, painted red like the roof.
    const red = 0xa52a22, z = -half.z - wall - .05
    const frame = (x0: number, x1: number, y0: number, y1: number, sill: boolean) => {
      for (const u of [x0 - .045, x1 + .045]) m.box([u, (y0 + y1) / 2, z], [.09, y1 - y0 + .18, .035], { tone: red, stuff: 'plain' }, .006)
      m.box([(x0 + x1) / 2, y1 + .05, z - .004], [x1 - x0 + .24, .10, .045], { tone: red, stuff: 'plain' }, .006)
      if (sill) m.box([(x0 + x1) / 2, y0 - .04, z - .03], [x1 - x0 + .24, .07, .12], { tone: red, stuff: 'plain' }, .01)
    }
    frame(pane.x0, pane.x1, pane.y0, pane.y1, true); frame(door.x0, door.x1, 0, door.high, false)
    m.box([(door.x0 + door.x1) / 2, -.08, z - .28], [1.25, .16, .55], { tone: 0x8b8982, stuff: 'stone' }, .035)
    // A gable roof of red iron. Its waves run from the ridge to the eaves.
    const eaves = half.z + wall + .32, ridge = 3.62, low = 2.40
    for (const s of [-1, 1]) {
      const g = new T.PlaneGeometry(1, 1, 260, 1), p = g.getAttribute('position') as T.BufferAttribute, n = g.getAttribute('normal') as T.BufferAttribute, w = 2 * x + .5, run = Math.hypot(eaves, ridge - low), ny = eaves / run, nz = (ridge - low) / run
      for (let i = 0; i < p.count; i++) {
        const u = (p.getX(i) + .5) * w - w / 2, v = p.getY(i) + .5, k = u / .076 * 2 * Math.PI, up = .012 * Math.sin(k), slope = .012 * 2 * Math.PI / .076 * Math.cos(k), l = Math.hypot(1, slope)
        p.setXYZ(i, s > 0 ? u : -u, ridge + (low - ridge) * (1 - v) + up * ny, s * (eaves * (1 - v) + up * nz))
        n.setXYZ(i, (s > 0 ? -1 : 1) * slope / l, ny / l, s * nz / l)
      }
      roof.add(g, [0, 0, 0], { tone: 0xa32b23, stuff: 'plain', rough: .5 })
      roof.box([0, low - .03, s * (eaves - .02)], [w, .13, .03], { tone: 0xe6e3da, stuff: 'plain' }, .006)
    }
    roof.bar([-x - .25, ridge + .01, 0], [x + .25, ridge + .01, 0], .055, { tone: 0x8f241d, stuff: 'plain' })
    const gable = new T.BufferGeometry()
    gable.setAttribute('position', new T.Float32BufferAttribute([-1, 1].flatMap(s => [s * x, 2.45, -half.z - wall, s * x, 2.45, half.z + wall, s * x, ridge - .06, 0]), 3))
    gable.setAttribute('normal', new T.Float32BufferAttribute([-1, 1].flatMap(s => [s, 0, 0, s, 0, 0, s, 0, 0]), 3))
    gable.setIndex([0, 1, 2, 3, 5, 4])
    roof.add(gable, [0, 0, 0], { tone: 0xe4e1d6, stuff: 'plain' })
    // The meadow asks for the names of what stands on it: whatever is called sheep, wool or leaves lets the grass through (meadow-plan.ts).
    this.front.add(m.mesh(this.open, 'Fjárhús · front'), roof.mesh(this.open, 'Fjárhús · roof'))
    // The glass and its bars, seen from both sides.
    const bars = new Make(), cx = (pane.x0 + pane.x1) / 2, cy = (pane.y0 + pane.y1) / 2
    for (const u of [pane.x0 + .02, cx, pane.x1 - .02]) bars.box([u, cy, -half.z - .10], [.045, pane.y1 - pane.y0, .05], { tone: 0xece8dd, stuff: 'plain' }, .008)
    for (const v of [pane.y0 + .02, cy + .12, pane.y1 - .02]) bars.box([cx, v, -half.z - .10], [pane.x1 - pane.x0, .045, .045], { tone: 0xece8dd, stuff: 'plain' }, .008)
    this.house.add(bars.mesh(this.paint, 'Window · bars'))
    // The door: planks on two ledges, hung on its right side as one sees it from the room.
    const d = new Make(), w = door.x1 - door.x0
    for (let i = 0; i < 6; i++) d.box([-(i + .5) * w / 6, door.high / 2, 0], [w / 6 - .004, door.high - .02, .04], { tone: pick([0x9c3a2a, 0x943627, 0xa33f2e], i), stuff: 'plain', seed: i * .31 }, .006)
    for (const y of [.35, 1.62]) d.box([-w / 2, y, .03], [w - .08, .11, .025], { tone: 0x8a3325, stuff: 'plain' }, .007)
    d.bar([-w + .10, .92, .03], [-w + .10, 1.12, .03], .012, { tone: 0x2a2826, stuff: 'iron' })
    this.leaf.position.set(door.x1, 0, -half.z - .11)
    this.leaf.add(d.mesh(this.paint, 'Door'))
    this.house.add(this.leaf)
    // The lamp under the ceiling.
    const l = new Make()
    l.bar([0, 0, 0], [0, -.42, 0], .005, { tone: 0x2a2624 })
    l.turned([0, -.60, 0], [[.030, .175], [.034, .15], [.052, .135], [.120, .085], [.170, .020], [.176, .004], [.170, .008], [.112, .076], [.048, .122], [.028, .135]], { tone: 0x35604a, stuff: 'enamel' }, 40)
    l.turned([0, -.575, 0], [[0, 0], [.018, .006], [.030, .024], [.032, .040], [.024, .062], [.014, .078], [0, .080]], { tone: 0xffd9a0, stuff: 'glow', rough: 5.5 }, 22)
    const lamp = l.mesh(this.paint, 'Lamp'); lamp.userData.shade = false
    this.lamp.add(lamp)
  }

  /** Floor, ceiling and three walls of a room. */
  private box(m: Make, floor: (i: number) => Parameters<Make['box']>[2], walls: (i: number) => Parameters<Make['box']>[2], top: (i: number) => Parameters<Make['box']>[2], wide: number, holes: readonly Hole[]) {
    const { x, z } = half
    for (let i = 0; i < 27; i++) m.box([0, -.02, -z + (i + .5) * 2 * z / 27], [2 * x, .04, 2 * z / 27 - .004], floor(i), .005)
    // Edge to edge, and shut below, above and in the corners: no daylight between them.
    boards(m, (u, y) => [u, y, -z - .045], (w, h) => [w, h, .045], -x - .05, x + .05, 0, high + .03, wide, walls, holes, .008, 0)
    for (const s of [-1, 1]) boards(m, (u, y) => [s * (x + .02), y, u], (w, h) => [.045, h, w], -z - .05, z, 0, high + .03, wide, i => walls(i + 60 + 40 * s), [], .008, 0)
    m.box([0, -.025, -z - .08], [2 * x + .1, .04, .18], floor(2), .003); m.box([0, high + .025, -z - .05], [2 * x + .1, .04, .14], top(2), .003)
    for (let i = 0; i < 22; i++) m.box([0, high + .02, -z + (i + .5) * 2 * z / 22], [2 * x, .03, 2 * z / 22 - .004], top(i), .005)
    // The depth of the wall round the holes.
    for (const [x0, x1, y0, y1] of holes) {
      for (const u of [x0, x1]) m.box([u, (y0 + y1) / 2, -z - wall / 2 - .02], [.03, y1 - y0, wall + .03], walls(3), .004)
      for (const v of y0 > .1 ? [y0, y1] : [y1]) m.box([(x0 + x1) / 2, v, -z - wall / 2 - .02], [x1 - x0, .03, wall + .03], walls(4), .004)
    }
  }
  private sheepHouse() {
    const m = new Make(), { x, z } = half
    const old = (tones: readonly number[], grain: 0 | 1 | 2) => (i: number) => ({ tone: pick(tones, i * 1.7 + grain), stuff: 'wood' as const, grain, seed: hash(i * 5.3 + grain) })
    this.box(m, old([0x8d7657, 0x84704f, 0x957e5e, 0x7d6a4c], 0), old([0xa8916d, 0x9f8865, 0xb09a76, 0x978260], 1), old([0x7a664a, 0x725f45, 0x826d50], 0), .17, [[pane.x0, pane.x1, pane.y0, pane.y1], [door.x0, door.x1, -.2, door.high]])
    // Beams across, on posts by the walls.
    for (const [i, b] of [-1.75, .1, 1.95].entries()) m.board([0, high - .10, b], [2 * x, .16, .13], 0x6f5a3f, { seed: .2 + i * .23 }, .014)
    for (const s of [-1, 1]) for (const [i, b] of [-1.75, .1].entries()) m.board([s * (x - .09), high / 2 - .08, b], [.13, high - .18, .13], 0x755f43, { seed: .1 + i * .3 + (s + 1) * .11 }, .014)
    m.board([(pane.x0 + pane.x1) / 2, pane.y0 - .015, -z - .01], [pane.x1 - pane.x0 + .16, .035, .24], 0xb79c72, {}, .01)
    // The rack with hay on the right, and a low rail in the corner on the left where a ewe waits.
    const rx = x - .06
    for (const y of [.62, 1.08]) m.bar([rx - (y > 1 ? .42 : .10), y, -1.35], [rx - (y > 1 ? .42 : .10), y, 1.05], .022, { tone: 0x9a7f58, stuff: 'wood', grain: 2 })
    for (let i = 0; i < 13; i++) { const u = -1.30 + i * .19; m.bar([rx - .10, .62, u], [rx - .42, 1.08, u], .012, { tone: 0xa58a62, stuff: 'wood', grain: 1 }) }
    for (const u of [-1.35, 1.05]) { m.board([rx - .24, .85, u], [.42, .05, .04], 0x8b7150); m.board([rx - .24, .30, u], [.05, .62, .05], 0x8b7150) }
    // A bale by the wall, with its two strings, and a pail.
    m.box([-2.72, .24, -1.62], [.50, .46, .90], { tone: 0x9c8449, stuff: 'sack', rough: 1 }, .05)
    for (const u of [-1.86, -1.38]) m.box([-2.72, .486, u], [.54, .008, .010], { tone: 0x3d6a8c, stuff: 'cloth' }, .002)
    m.turned([2.35, 0, -2.25], [[0, .006], [.105, .006], [.112, 0], [.14, .26], [.148, .268], [.142, .272], [.132, .262], [.106, .02], [0, .018]], { tone: 0xb9bfc2, stuff: 'iron', rough: .4, metal: .5 }, 32)
    m.pipe([[2.21, .25, -2.25], [2.24, .40, -2.28], [2.35, .46, -2.30], [2.46, .40, -2.28], [2.49, .25, -2.25]], .005, { tone: 0x8a9094, stuff: 'iron' })
    this.barn.add(m.mesh(this.paint, 'Fjárhús · room'), this.hay(), this.fourth)
    const w = new Make()
    boards(w, (u, y) => [u, y, z + .02], (a, b) => [a, b, .045], -x, x, 0, high, .17, old([0xa8916d, 0x9f8865, 0xb09a76, 0x978260], 1), [], .008, 0)
    this.fourth.add(w.mesh(this.paint, 'Fjárhús · wall behind'))
  }
  /** Hay in the rack, and straws on the floor by the walls: one blade many times. */
  private hay() {
    const m = new Make(), blade = new T.PlaneGeometry(.007, 1, 1, 3), p = blade.getAttribute('position') as T.BufferAttribute
    for (let i = 0; i < p.count; i++) p.setZ(i, .16 * (p.getY(i) ** 2))
    m.add(blade, [0, 0, 0], { tone: 0xffffff, stuff: 'plain', rough: .9 })
    const n = 3100, mesh = new T.InstancedMesh(m.geometry(), this.light.paint({ side: T.DoubleSide, key: '-hay' }), n), o = new T.Object3D(), tone = new T.Color()
    for (let i = 0; i < n; i++) {
      const a = hash(i), b = hash(i + .37), c = hash(i * 1.7 + 9), rack = i < 1150
      if (i >= 1500) {
        // The three faces of the bale that are seen: straws pressed flat, most of them along it.
        const side = i % 3, u = a - .5, v = b - .5, tilt = (c - .5) * 1.5
        o.position.set(-2.72 + (side === 1 ? .252 : .48 * u), side === 0 ? .472 : .235 + .43 * v, -1.62 + (side === 2 ? .452 : .87 * (side ? u : v)))
        o.rotation.set(0, 0, 0)
        if (side === 0) o.rotation.set(Math.PI / 2, 0, tilt)
        else if (side === 1) { o.rotation.order = 'YXZ'; o.rotation.set(0, Math.PI / 2, Math.PI / 2 + tilt * .6) }
        else o.rotation.set(0, 0, Math.PI / 2 + tilt * .6)
        o.scale.set(1, .08 + .16 * hash(i + 8), .25)
      } else if (rack) {
        const u = -1.32 + 2.34 * a, h = .60 + .62 * b ** .8, deep = (h - .60) * .62
        o.position.set(half.x - .10 - (.04 + deep) * c, h, u); o.rotation.set(1.2 * (hash(i + 5) - .5), 6.3 * hash(i + 6), 1.2 + .8 * (hash(i + 7) - .5)); o.scale.set(1, .22 + .24 * hash(i + 8), 1)
      } else {
        // Straws lie along the walls and under the rack, none where people work.
        const edge = Math.floor(a * 3), u = b * 2 - 1
        o.position.set(edge === 0 ? half.x - .1 - .75 * c * c : edge === 1 ? -half.x + .1 + .7 * c * c : 3 * u, .006 + .012 * hash(i + 3), edge === 2 ? -half.z + .08 + .5 * c * c : -2.4 + 3.6 * (u * .5 + .5))
        o.rotation.set(Math.PI / 2, 0, 6.3 * hash(i + 6)); o.scale.set(1, .10 + .16 * hash(i + 8), 1)
      }
      o.updateMatrix(); mesh.setMatrixAt(i, o.matrix)
      mesh.setColorAt(i, tone.setHex(pick([0xcdb671, 0xbfa95f, 0xd8c587, 0xa9a05c, 0xb8a25a], i * 2.3)))
    }
    mesh.name = 'Hay'; mesh.frustumCulled = false
    return mesh
  }

  private kitchenRoom() {
    const m = new Make(), { x, z } = half
    const green = (i: number) => ({ tone: pick([0xc9d5c4, 0xc4d1bf, 0xcdd8c9], i), stuff: 'plain' as const, seed: hash(i * 2.9), rough: .5 })
    this.box(m, i => ({ tone: pick([0xb98c58, 0xb08350, 0xc19561], i), stuff: 'wood', grain: 0, seed: hash(i * 4.7) }), green, i => ({ tone: 0xe9e4d6, stuff: 'plain', seed: hash(i) }), .135, [[pane.x0, pane.x1, pane.y0, pane.y1]])
    // Rails, skirting, the frame and the sill of the window.
    for (const y of [.05, .92]) { m.box([0, y, -z + .0], [2 * x, y > .5 ? .06 : .11, .035], { tone: 0xe9e6da, stuff: 'plain' }, .008); for (const s of [-1, 1]) m.box([s * (x - .02), y, 0], [.035, y > .5 ? .06 : .11, 2 * z], { tone: 0xe9e6da, stuff: 'plain' }, .008) }
    const cx = (pane.x0 + pane.x1) / 2, w = pane.x1 - pane.x0
    for (const u of [pane.x0 - .05, pane.x1 + .05]) m.box([u, (pane.y0 + pane.y1) / 2, -z + .005], [.10, pane.y1 - pane.y0 + .20, .045], { tone: 0xf0ede2, stuff: 'plain' }, .01)
    m.box([cx, pane.y1 + .06, -z + .010], [w + .26, .12, .055], { tone: 0xf0ede2, stuff: 'plain' }, .01)
    m.box([cx, pane.y0 - .02, -z + .06], [w + .30, .045, .26], { tone: 0xf0ede2, stuff: 'plain' }, .012)
    // Curtains on a rod: soft folds, tied back.
    m.bar([pane.x0 - .22, pane.y1 + .10, -z + .10], [pane.x1 + .22, pane.y1 + .10, -z + .10], .011, { tone: 0x8a6a40, stuff: 'wood', grain: 0 })
    for (const s of [-1, 1]) {
      const g = new T.PlaneGeometry(1, 1, 56, 26), p = g.getAttribute('position') as T.BufferAttribute
      const out = s < 0 ? pane.x0 - .16 : pane.x1 + .16
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) + .5, v = .5 - p.getY(i), tie = Math.exp(-(((v - .62) / .16) ** 2)), wide = .40 - .22 * tie + .04 * v
        p.setXYZ(i, out - s * u * wide, pane.y1 + .09 - v * 1.36, -z + .10 + .026 * Math.sin(u * 40) * (1 - .5 * tie) + .02 * v)
      }
      g.computeBoundingBox()
      const n = g.getAttribute('normal') as T.BufferAttribute
      for (let i = 0; i < p.count; i++) { const u = p.getX(i), slope = .026 * 40 / .36 * Math.cos((out - u) / (s * .36) * 40) * s; const l = Math.hypot(slope, 1); n.setXYZ(i, slope / l, 0, 1 / l) }
      m.add(g, [0, 0, 0], { tone: 0xc4473a, stuff: 'check', rough: .95 })
    }
    // Two pots on the sill, a shelf with cups, a braided rug.
    for (const [u, tone] of [[-1.85, 0xb5613c], [-.86, 0xa9583a]] as const) m.turned([u, pane.y0 + .002, -z + .07], [[0, 0], [.045, 0], [.062, .085], [.068, .088], [.068, .105], [.058, .106], [.054, .092], [0, .09]], { tone, stuff: 'stone', rough: .85 }, 30)
    this.leaves(m)
    m.board([1.55, 1.62, -z + .12], [1.35, .035, .20], 0xb98f5c, {}, .008)
    for (const u of [1.02, 2.08]) m.board([u, 1.52, -z + .09], [.035, .18, .13], 0xa67f4f, {}, .008)
    for (let i = 0; i < 5; i++) {
      const u = 1.02 + i * .24, tone = [0xf2efe6, 0x7fa3b5, 0xf2efe6, 0xd9a14a, 0xb4574a][i]
      m.turned([u, 1.638, -z + .12], [[0, 0], [.026, 0], [.030, .006], [.040, .040], [.042, .074], [.039, .076], [.036, .044], [.026, .012], [0, .010]], { tone, stuff: 'enamel' }, 30)
      m.pipe([[u + .038, 1.700, -z + .12], [u + .064, 1.694, -z + .12], [u + .064, 1.664, -z + .12], [u + .036, 1.658, -z + .12]], .005, { tone, stuff: 'enamel' }, false, 14, 8)
    }
    const rug = new Make()
    for (let i = 0; i < 13; i++) {
      const r = .10 + i * .078, tone = [0xb4574a, 0xe3d8bf, 0x5d7f8c, 0xe3d8bf, 0xc99b4c][i % 5]
      rug.pipe(Array.from({ length: 28 }, (_, k): P3 => { const a = k / 28 * 2 * Math.PI; return [1.35 * r * Math.cos(a), 0, r * Math.sin(a)] }), .028, { tone, stuff: 'cloth', rough: .95 }, true, 90, 8)
    }
    const mat = rug.mesh(this.paint, 'Kitchen · rug'); mat.scale.y = .35; mat.position.set(.15, .008, .15); mat.userData.shade = false
    const both = this.light.paint({ side: T.DoubleSide, key: '-two' }); both.envMapIntensity = 1.1
    this.kitchen.add(m.mesh(both, 'Kitchen · room'), mat)
  }
  private leaves(m: Make) {
    for (const [k, u] of [-1.85, -.86].entries()) for (let i = 0; i < 26; i++) {
      const a = i * 2.4, r = .02 + .085 * hash(i + k * 40), y = pane.y0 + .12 + .20 * hash(i * 1.3 + k * 9) * (1.2 - r * 6), g = new T.CircleGeometry(.030 + .010 * hash(i * 7), 9)
      m.add(g, [u + r * Math.cos(a), y, -half.z + .07 + r * Math.sin(a) * .8], { tone: k && i % 7 === 0 ? 0xe0523f : pick([0x5f8a45, 0x6d9a4e, 0x4e7a3b], i), stuff: 'plain', rough: .7, turn: [-.7 + 1.0 * hash(i * 3), a, .3] })
      if (i % 3 === 0) m.bar([u, pane.y0 + .09, -half.z + .07], [u + r * Math.cos(a), y, -half.z + .07 + r * Math.sin(a) * .8], .0025, { tone: 0x55753c, stuff: 'plain' })
    }
  }
  dispose() { this.light.dispose(); this.plot.geometry.dispose(); this.plot.material.dispose(); this.house.removeFromParent() }
}
const spare = new T.Vector3()
