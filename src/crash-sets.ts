import * as T from 'three'
import { away, lift, type Blow, type Play, type Stand, type Theatre } from './crash-acts'
import type { Actor } from './crash-cast'
import { colours } from './crash-mess'
import { light, rainbow } from './crash-props'
import { Shape } from './toy-bodies'
import { Fleck } from './toy-flecks'

// Things that belong together: a pile of bales, of barrels, of churns. Hit one,
// and all of it comes down. It is one play for the whole company, set going by
// whichever of them is hit first.

export interface Ensemble {
  readonly stands: readonly Stand[]
  busy: boolean
  /** One of them was hit, first of all or while the play goes on. False when it takes no notice. */
  hit(s: Theatre, o: Stand, b: Blow): boolean
  play(s: Theatre): Play
}
const { min, hypot } = Math
const party = rainbow.map(light)
const up = new T.Vector3(0, 1, 0), m = new T.Matrix4(), q = new T.Quaternion()

/** Scraps of every colour out of a present. */
function confetti(s: Theatre, x: number, y: number, z: number) {
  for (let i = 0; i < 6; i++) s.mess.bits(i % 2 ? Fleck.Petal : Fleck.Flake, 10, x, y, z, 0, 0, .13, party[i], { out: 6, up: 7, stay: 3, wide: 1 })
}

/** A thing that flies as a hard body, with its double on it. */
class Loose {
  readonly body: number
  private readonly still = new T.Quaternion()
  constructor(private readonly s: Theatre, readonly o: Stand, readonly a: Actor, private readonly h: number, shape: typeof Shape[keyof typeof Shape], hx: number, hz: number, bounce = .42, roll = .4) {
    this.body = s.bodies.add({ shape, hx, hy: h, hz, bounce, grip: .5, drag: .12, roll, weight: .9 })
    q.setFromAxisAngle(up, o.yaw)
    s.bodies.place(this.body, o.x, o.y + h, o.z, q.x, q.y, q.z, q.w)
    this.still.copy(q).invert()
    a.about = h
  }
  go(vx: number, vy: number, vz: number, spin: number) { const { s } = this; s.bodies.go(this.body, vx, vy, vz, (s.dice() - .5) * spin - vz * -.7, (s.dice() - .5) * spin, (s.dice() - .5) * spin - vx * .7) }
  /** How hard it was knocked since the last picture. */
  draw() {
    const { s: { bodies }, a, body } = this
    a.turn.setFromRotationMatrix(bodies.matrix(body, m) as T.Matrix4).multiply(this.still)
    a.x = bodies.x(body); a.y = bodies.y(body) - this.h; a.z = bodies.z(body)
    a.draw()
    return bodies.knock(body)
  }
  free() { this.s.bodies.free(this.body) }
}

/** A pile: whatever lies on what was hit comes down with it. */
export class Pile implements Ensemble {
  busy = false
  private blow?: Blow
  private readonly at: Float64Array
  private t = 0
  private going = true
  constructor(readonly stands: readonly Stand[], private readonly look: { noise: 'tok' | 'bell' | 'pop' | 'tin', drum?: boolean, bounce?: number, party?: boolean }) { this.at = new Float64Array(stands.length).fill(Infinity) }
  hit(_s: Theatre, o: Stand, b: Blow) {
    if (!this.going || this.blow && this.at[this.stands.indexOf(o)] <= this.t) return false
    this.blow = b
    // The push runs through the pile like a word through a crowd.
    this.stands.forEach((p, i) => { this.at[i] = min(this.at[i], this.t + hypot(p.x - o.x, (p.y - o.y) * .8, p.z - o.z) / 34) })
    return true
  }
  *play(s: Theatre): Play {
    const { stands, at, look } = this, cast = stands.map(o => s.whole(o)), loose: (Loose | undefined)[] = stands.map(() => undefined)
    for (let heard = 0, calm = 0; ;) {
      const dt = yield, b = this.blow!
      this.t += dt; heard -= dt
      stands.forEach((o, i) => {
        const a = cast[i]
        if (!a) return
        let l = loose[i]
        if (!l) {
          if (this.t < at[i]) return
          o.solid.on = false
          l = loose[i] = new Loose(s, o, a, o.high / 2, look.drum ? Shape.Drum : Shape.Box, look.drum ? o.high / 2 : o.wide * .8, look.drum ? o.high * .47 : o.wide * .8, look.bounce)
          // Out of the way of the car, and up: the highest get the farthest.
          const x = o.x - b.x, z = o.z - b.z, r = hypot(x, z) + .5, go = b.speed * (.35 + .5 * s.dice()), out = 2 + 4 * s.dice()
          let vx = b.dx * go + x / r * out, vz = b.dz * go + z / r * out
          // Never back at the lens behind the car.
          const along = vx * b.dx + vz * b.dz
          if (along < 1.5) { vx += (1.5 - along) * b.dx; vz += (1.5 - along) * b.dz }
          l.go(vx, lift(s, b.hard), vz, 7)
          s.count()
          if (look.party) { confetti(s, o.x, o.y + .5, o.z); s.sound.play('pop', o.x, o.z, .9, .8 + .6 * s.dice()) } else if (o.stuff === 'hay') s.mess.bits(Fleck.Straw, 16, o.x, o.y + .5, o.z, b.dx * 5, b.dz * 5, .14, colours.straw, { up: 6, out: 4, stay: 2.6 })
          if (heard < 0) { heard = .05; s.sound.play(look.noise, o.x, o.z, .8, .7 + .5 * s.dice()) }
        }
        const knock = l.draw()
        if (knock > 2.4 && heard < 0) { heard = .06; s.sound.play(look.noise, a.x, a.z, min(.8, knock / 12), .6 + .7 * s.dice()) }
      })
      if ((calm += dt) > 5) break
    }
    // There they lie until nobody is near, and then the pile stands again.
    this.going = false
    for (const l of loose) l?.free()
    yield* away(s, stands[0].x, stands[0].z)
    for (const a of cast) { a?.still(); a?.draw() }
    this.at.fill(Infinity); this.blow = undefined; this.going = true; this.t = 0
  }
}
