import * as T from 'three'
import { plot, type Field } from './field'
import { seen } from './growth'
import type { Balance } from './litres'
import { drawnByTheGame, lorries, Way } from './spread'
import { many } from './sheep'
import { both, type Beat, type Hands, type View, type Visit } from './stage'

// Beat 7. The lens rises until the whole green field lies there. Nothing, for half a second. Then the flowers open in one wave
// from the two in their tractor to the far edge: violet where the blue key was held, a round red bed where every lump fell.
// It is the picture the two have drawn. Only then does the door of the clean house open, far away, and eight sheep come out onto it.

const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
const soft = (u: number) => { const v = clamp(u); return v * v * v * (v * (6 * v - 15) + 10) }
/** Seconds: the lens is up, the flowers open (here the clock stands until he has pressed, or so long), it goes down to the door, the door. */
const up = 3.6, opens = 4.0, waits = 1.5, down = 8.2, door = 9.6, out = door + .5
/** Metres a second of the wave: two and a half seconds to the far corner. */
const wave = 34, runs = 2.5

export class LastPicture implements Beat {
  private visit!: Visit
  private field!: Field
  private readonly way = new Way()
  private t = 0
  /** He has pressed for the flowers, and how long they have waited for it. */
  private asks = false
  private waited = 0
  private open = false
  /** Seconds the wave of flowers has run. Its notes go by this clock: whoever pauses in the middle hears the rest afterwards. */
  private blown = -1
  private said = -1
  /** Second at which the picture jumps from the yard to the meadow, or -1. */
  private cut = -1
  private readonly door = new T.Vector3()
  private readonly out = new T.Vector3()
  private readonly over = new T.Vector3()
  private readonly run = new T.Vector3()
  private readonly near = new T.Vector3()
  private readonly look = new T.Vector3()
  private readonly keys: { eye: T.Vector3, aim: T.Vector3, fov: number }[] = Array.from({ length: 4 }, () => ({ eye: new T.Vector3(), aim: new T.Vector3(), fov: 50 }))
  ready(visit: Visit) {
    const { house, ctx } = visit, f = visit.field as Field, g = (x: number, z: number) => ctx.ground(x, z), k = this.keys
    house.door(this.door); house.at(0, .1, 16, this.out).sub(this.door).setY(0).normalize()
    f.flock.prepare(this.door, this.out.x, this.out.z)
    // 0: before the one with the flower on his nose, on the side where one has just looked at him: his umbrella is not between. 1: the whole field with the house above it. 2: the last sheep.
    // 3: among them in the flowers, the sun behind the lens.
    const n = f.targets.neighbour
    k[0].eye.set(n.x - .9, n.y + 2.3, n.z - 5.4); k[0].aim.set(n.x - .2, n.y + 1.55, n.z); k[0].fov = 34
    const cx = (plot.x0 + plot.x1) / 2 - 10, cz = (plot.z0 + plot.z1) / 2 - 10, dx = cx - this.door.x, dz = cz - this.door.z, d = Math.hypot(dx, dz)
    k[1].eye.set(cx + dx / d * 50 + 11, g(cx, cz) + 60, cz + dz / d * 50 + 8); k[1].aim.set(cx + 11, g(cx, cz), cz + 11); k[1].fov = 52
    // North of their way, with the sun behind it: they turn off to the south, and none runs into it.
    k[2].eye.set(this.door.x + this.out.x * 6.6 + 1.0, this.door.y + 1.15, this.door.z + this.out.z * 6.6 - 4.4); k[2].aim.set(this.door.x, this.door.y + 1.05, this.door.z - .3); k[2].fov = 38
    k[3].eye.set(seen.x, g(seen.x, seen.z) + 2.35, seen.z); k[3].aim.set(78.5, g(78.5, 9) + 1.15, 9); k[3].fov = 42
    // From high over the field down to the door: in a bend west of the old silo.
    this.over.set(56, g(56, -2) + 62, -2)
  }
  enter(visit: Visit, _litresIn: Balance) {
    this.visit = visit; const f = this.field = visit.field as Field
    this.t = this.waited = 0; this.asks = this.open = false; this.blown = this.said = this.cut = -1
    f.whirl = 0; f.pull = 0
    if (f.growth.share < 1 || f.targets.neighbour.nosed < 0) f.grown(true)
    if (!f.growth.marked) drawnByTheGame(f.growth, this.way)
    f.know(visit.litres); f.board(true); lorries(visit)
    Object.assign(f.ride, { bounce: 0, up: false, aronLooks: undefined, joiLooks: undefined })
    // The machines stand where the last way ended, and do not move again.
    const p = { x: 0, z: 0 }, q = { x: 0, z: 0 }
    this.way.at(this.way.long, p); this.way.at(this.way.long - 5.22, q)
    f.park(p.x, p.z, -1, 0, q.x, q.z)
    visit.house.open(0); visit.house.tidy()
    f.flock.hide(); f.flock.behind()
  }
  step(dt: number, hands: Hands): 'playing' | 'complete' {
    const { visit: { house, sound, kit }, field: { flock, growth, tractor } } = this, t0 = this.t, was = t0
    this.asks ||= t0 < down && both.some(w => hands[w].pressed && !hands[w].assisted)
    // Up there it is quite still, until his press opens the flowers.
    if (!this.open && t0 >= opens) { this.waited += dt; if (this.asks || this.waited > waits) { this.open = true; growth.bloom(tractor.root.position.x, tractor.root.position.z, wave) } }
    else this.t += dt
    if (this.open && this.blown < runs) { const before = this.blown; this.blown = before < 0 ? 0 : before + dt; sound.blooming(before, this.blown, runs, -1) }
    const t = this.t, at = (s: number) => was < s && t >= s
    if (at(up)) sound.silence(opens - up)
    house.open(soft((t - door) / .8))
    if (at(door)) sound.door()
    if (at(out)) flock.go()
    // They are his now: a press, and one of them leaps out of the flowers.
    for (const w of both) if (hands[w].pressed && !hands[w].assisted && flock.hop(w)) sound.hop(w)
    // The last one leaps at the lens, and is in the flowers with the others: nobody looks at an empty road.
    if (this.cut < 0 && t >= out + flock.starts(many - 1) + 1.75) { this.cut = t; flock.arrive(9); kit.cuts.here() }
    if (this.said < 0 && this.cut >= 0 && t > this.cut + 1.7) { this.said = 0; kit.say('mk-7') }
    if (this.said >= 0) this.said += dt
    // Eight heads come up at once and look at whoever said that. Then they go on eating.
    flock.stare = this.said > 1.5 && this.said < 3.6
    return this.said > 5 && flock.grazing ? 'complete' : 'playing'
  }
  sign() { return this.open ? this.cut >= 0 ? 'leap' as const : 'none' as const : this.t > up - .6 ? 'bloom' as const : 'none' as const }
  draw(_dt: number) {
    const { ride } = this.field
    // Both look up after the lens, and to the house when its door opens.
    ride.aronLooks = ride.joiLooks = this.look.copy(this.t < door ? this.field.eye : this.door)
  }
  lens(out_: View) {
    const { t, keys, field: { flock } } = this, off = out + flock.starts(many - 1) + .35
    const mix = (a: number, b: number, u: number, high = 0) => { out_.eye.lerpVectors(keys[a].eye, keys[b].eye, u); out_.aim.lerpVectors(keys[a].aim, keys[b].aim, u); out_.fov = keys[a].fov + (keys[b].fov - keys[a].fov) * u; out_.eye.y += high * 4 * u * (1 - u) }
    if (t < down) mix(0, 1, soft((t - .4) / (up - .4)), 7)
    else if (t < off) {
      const u = soft((t - down) / 1.8), [, k, m] = keys, n = Math.max(0, flock.t - flock.last)
      out_.eye.set(0, 0, 0).addScaledVector(k.eye, (1 - u) * (1 - u)).addScaledVector(this.over, 2 * u * (1 - u)).addScaledVector(m.eye, u * u)
      out_.aim.lerpVectors(k.aim, m.aim, soft(u * 1.25)); out_.fov = k.fov + (m.fov - k.fov) * u
      // Nearer for the one that wipes its feet.
      const near = soft((n + .2) / 1.0); out_.eye.lerp(this.run.set(this.door.x + this.out.x * 5.8, this.door.y + .80, this.door.z + this.out.z * 5.8 - .5), near); out_.fov -= 6 * near; out_.aim.y -= .45 * near; out_.aim.addScaledVector(this.out, 1.0 * near)
    } else if (this.cut < 0) {
      // It backs away before the last one, which leaps at it.
      const g = this.visit.ctx.ground, u = t - off, from = soft(u / 1.1), one = flock.beasts[many - 1], [, , k] = keys
      flock.ahead(4.8, this.run); this.run.y = g(this.run.x, this.run.z) + 1.7; this.run.z -= .9
      this.near.set(this.door.x + this.out.x * 5.8, this.door.y + .80, this.door.z + this.out.z * 5.8 - .5); out_.eye.lerpVectors(this.near, this.run, from)
      out_.aim.copy(k.aim).setY(k.aim.y - .45).addScaledVector(this.out, 1.0).lerp(this.look.set(one.x, g(one.x, one.z) + .85 + one.air * .5, one.z), from)
      out_.fov = k.fov - 6 + (6 + 4) * from
    } else {
      // Among them in the flowers. It comes a step nearer, slowly.
      const n = keys[3], far = 1 - soft((t - this.cut) / 6)
      out_.eye.copy(n.eye); out_.eye.y += .45 * far; out_.eye.z -= 1.5 * far
      out_.aim.copy(n.aim); out_.fov = n.fov
    }
    out_.eye.y = Math.max(out_.eye.y, this.visit.ctx.ground(out_.eye.x, out_.eye.z) + .8)
    this.field.eye.copy(out_.eye)
  }
  leave(): Balance { return this.visit.litres.now() }
  skip(): Balance { this.t = this.cut = this.blown = 60; this.open = true; const { field, visit: { house, litres } } = this; field.growth.bloomed(); house.open(1); field.flock.go(); field.flock.t = 60; return litres.now() }
}
