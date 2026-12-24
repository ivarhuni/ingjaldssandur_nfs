import * as T from 'three'
import { CastFigure, neutral } from './cast-figure'
import { castMaterial } from './cast-kit'
import { Parts } from './story-machinery-parts'

// The room behind the panes that are wiped, and who is in it: great-grandmother, who comes to
// every window as soon as she can see out of it, waves, presses her nose against it and
// points at the spot that was missed. Metres of the house: x towards the yard, y up.
const plaster = 0xf0d9ab, stripe = 0xe6c68c, wood = 0x8a5a34, board = 0xb07b48, cloth = 0xc8413f, cream = 0xfff4dc, leaf = 0x3c8a44

export class Parlour {
  readonly root = new T.Group()
  readonly granny: CastFigure
  /** The panes from the south to the north: where their middle is, and half their width. */
  readonly panes: readonly { z: number, half: number }[] = [{ z: 1.77, half: .44 }, { z: -.14, half: .46 }, { z: -2.72, half: .31 }, { z: -4.62, half: .47 }]
  /** Which pane she is at. */
  at = 1
  private z = -.14
  private t = 0
  private since = 0
  mood: 'wave' | 'nose' | 'point' | 'dance' = 'wave'
  private readonly material = castMaterial()
  private readonly paint = new T.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: T.DoubleSide })
  private readonly glow = new T.MeshBasicMaterial({ color: new T.Color(2.2, 1.5, .8) })
  private readonly bulbs: T.Mesh
  private readonly from = 2.95
  private readonly pose = neutral()
  constructor() {
    const { root } = this, p = new Parts(), back = .35, far = 3.36, z0 = -5.95, z1 = 2.85, y0 = .33, y1 = 2.50
    root.name = 'Great-grandmother at the window'
    const wall = (a: T.Vector3Tuple, b: T.Vector3Tuple, hex: number) => p.box(hex, [Math.max(.02, b[0] - a[0]), Math.max(.02, b[1] - a[1]), Math.max(.02, b[2] - a[2])], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])
    wall([back - .02, y0, z0], [back, y1, z1], plaster)
    for (let z = z0 + .15; z < z1; z += .30) p.box(stripe, [.01, y1 - y0, .10], [back + .006, (y0 + y1) / 2, z])
    p.box(cream, [.03, .10, z1 - z0], [back + .02, y0 + .05, (z0 + z1) / 2]); p.box(wood, [.03, .05, z1 - z0], [back + .02, 1.18, (z0 + z1) / 2])
    wall([back, y0, z0], [far, y1, z0 + .02], plaster); wall([back, y0, z1 - .02], [far, y1, z1], plaster)
    for (let i = 0; i < 12; i++) p.box(i % 2 ? board : 0xa26f3f, [(far - back) / 12 - .004, .02, z1 - z0], [back + (i + .5) * (far - back) / 12, y0, (z0 + z1) / 2])
    wall([back, y1, z0], [far, y1 + .02, z1], cream)
    // What hangs and stands there: two pictures, a clock, a table with a cloth and a cake, two chairs, a cupboard.
    for (const [z, y, w, h, hex] of [[1.6, 1.72, .62, .44, 0x6fa7c9], [-.3, 1.75, .46, .58, 0x9a7bb5], [-4.5, 1.72, .70, .46, 0x7fb069]] as const) { p.box(wood, [.03, h + .10, w + .10], [back + .03, y, z]); p.box(hex, [.03, h, w], [back + .04, y, z]); p.box(cream, [.03, h * .30, w * .6], [back + .045, y - h * .18, z]) }
    p.add(wood, new T.CylinderGeometry(.17, .17, .05, 24).rotateZ(Math.PI / 2).translate(back + .04, 1.95, -2.4)); p.add(cream, new T.CylinderGeometry(.14, .14, .06, 24).rotateZ(Math.PI / 2).translate(back + .045, 1.95, -2.4))
    p.box(0x1b222a, [.01, .10, .012], [back + .08, 1.99, -2.4]); p.box(0x1b222a, [.01, .012, .08], [back + .08, 1.95, -2.44])
    p.add(cream, new T.CylinderGeometry(.62, .66, .03, 28).translate(1.45, 1.06, .7)); p.add(cloth, new T.CylinderGeometry(.63, .72, .22, 28, 1, true).translate(1.45, .95, .7)); p.bar(wood, .06, [1.45, .33, .7], [1.45, 1.0, .7], 12)
    p.add(0x7a4a2a, new T.CylinderGeometry(.17, .17, .12, 24).translate(1.35, 1.14, .65)); p.add(cream, new T.CylinderGeometry(.175, .17, .03, 24).translate(1.35, 1.21, .65)); for (let i = 0; i < 6; i++) p.oval(cloth, [.022, .022, .022], [1.35 + .12 * Math.cos(i * 1.05), 1.24, .65 + .12 * Math.sin(i * 1.05)])
    p.box(0x5e7f9b, [.42, 1.25, 1.1], [back + .23, .95, -3.6], .02); for (const z of [-3.87, -3.33]) p.box(0x7597b3, [.02, 1.1, .48], [back + .45, .95, z], .01)
    for (const { z, half } of this.panes) {
      // Curtains to both sides, drawn back, and a geranium on every other sill.
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) p.bar(i % 2 ? cloth : 0xd9615c, .034, [far - .12 + .02 * (i % 2), 2.16, z + s * (half + .16 - i * .055)], [far - .12 + .02 * (i % 2), .86, z + s * (half + .16 - i * .022)], 8, .040)
      p.bar(wood, .014, [far - .10, 2.17, z - half - .25], [far - .10, 2.17, z + half + .25], 8)
      p.box(cream, [.16, .03, 2 * half + .2], [far - .06, .885, z])
    }
    for (const [z, s] of [[2.03, 1], [-4.92, 1]] as const) {
      p.add(0xb5582f, new T.CylinderGeometry(.07, .052, .12, 14).translate(far - .09, .96, z))
      for (let i = 0; i < 9; i++) { const a = i * 2.4, r = .03 + .012 * i * .5; p.oval(leaf, [.045, .022, .045], [far - .09 + r * Math.cos(a), 1.05 + i * .018, z + r * Math.sin(a)], .4) ; if (i > 4) p.oval(0xe8443c, [.03, .026, .03], [far - .09 + r * 1.1 * Math.cos(a + 1), 1.10 + i * .018, z + s * r * 1.1 * Math.sin(a + 1)]) }
    }
    p.finish(root, 'Parlour', this.paint)
    p.add(0xffffff, new T.SphereGeometry(.09, 16, 12).translate(1.45, 2.10, .7)); p.add(0xffffff, new T.SphereGeometry(.09, 16, 12).translate(1.45, 2.10, -3.2))
    this.bulbs = p.finish(root, 'Lamps', this.glow)
    this.granny = new CastFigure('arelia', this.material)
    root.add(this.granny.root)
    root.traverse(o => { if (o instanceof T.Mesh) { o.castShadow = false; o.receiveShadow = false } })
  }
  /** She goes to the pane nearest to this place of the wall. */
  look(z: number, seen: (i: number) => boolean) {
    let best = Infinity, at = this.at
    this.panes.forEach((p, i) => { const d = Math.abs(p.z - z) + (seen(i) ? 0 : 3); if (d < best) { best = d; at = i } })
    if (at !== this.at) { this.at = at; this.since = 0; this.mood = (['nose', 'wave', 'point'] as const)[at % 3] }
  }
  /** She stands at the pane nearest to this place of the wall and waves. now: she is there already. */
  stand(z: number, seen: (i: number) => boolean, now = false) {
    this.look(z, seen)
    this.mood = 'wave'
    if (now) this.z = this.panes[this.at].z
  }
  /** She stands at her pane. */
  get there() { return Math.abs(this.panes[this.at].z - this.z) < .1 }
  update(dt: number) {
    this.t += dt; this.since += dt
    const { pose, t } = this, goal = this.panes[this.at].z, d = goal - this.z, walking = Math.abs(d) > .04
    this.z += Math.sign(d) * Math.min(Math.abs(d), 2.6 * dt)
    // She faces the yard; on her way she turns to where she goes.
    const yaw = walking ? (d > 0 ? .5 : Math.PI - .5) : Math.PI / 2
    pose.x = this.from; pose.z = this.z
    pose.yaw += (yaw - pose.yaw) * (1 - Math.exp(-dt * 9))
    this.granny.plant(pose)
    pose.rise = walking ? .05 * Math.abs(Math.sin(t * 11)) : this.mood === 'dance' ? .06 * Math.abs(Math.sin(t * 7)) : 0
    const nose = !walking && this.mood === 'nose' && this.since > .8, wave = Math.sin(t * 9)
    pose.lean = nose ? .30 + .02 * Math.sin(t * 3) : .04
    pose.sway = Math.sin(t * 2)
    pose.mouth = this.since % 2.6 < 1.3 ? 'open' : 'smile'; pose.voice = .5 + .5 * Math.sin(t * 13)
    pose.blink = t % 3.1 < .13 ? 1 : 0
    pose.brow.rise = nose ? 1 : .5
    pose.look.yaw = .25 * Math.sin(t * 1.3); pose.look.roll = this.mood === 'dance' ? .15 * wave : .08 * Math.sin(t * 1.9)
    const { L, R } = pose.arms, rest = (a: typeof L) => { a.hand.set(.17, -.96, .07); a.elbow.set(.25, -.1, -1); a.curl = .35; a.index = .3 }
    if (walking) { rest(L); rest(R) }
    else if (nose) for (const a of [L, R]) { a.hand.set(.28, .22, .72); a.elbow.set(1, -.6, 0); a.curl = 0; a.index = 0 }
    else if (this.mood === 'point') { rest(L); R.hand.set(.10, -.10 + .12 * wave, .85); R.elbow.set(.8, -.6, -.2); R.curl = 1; R.index = 0 }
    else if (this.mood === 'dance') for (const [a, s] of [[L, 1], [R, -1]] as const) { a.hand.set(.42, .55 + .22 * wave * s, .28); a.elbow.set(1, -.3, 0); a.curl = .1; a.index = .1 }
    else { rest(L); R.hand.set(.50 + .20 * wave, .58, .30); R.elbow.set(1, -.5, -.1); R.curl = 0; R.index = 0 }
    this.granny.pose(pose, () => .34)
  }
  dispose() {
    this.root.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose() })
    this.material.dispose(); this.paint.dispose(); this.glow.dispose(); void this.bulbs
  }
}
