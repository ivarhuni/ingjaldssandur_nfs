import * as T from 'three'
import type { Actor } from './crash-cast'
import type { Solid } from './crash-shapes'
import type { CrashSound, Stuff } from './crash-sound'
import { colours, type Mess } from './crash-mess'
import { Shape, State, type ToyBodies } from './toy-bodies'
import { Fleck } from './toy-flecks'
import type { Ensemble } from './crash-sets'

// What a thing does when a car hits it: it bends, tips over, rolls off or comes to
// pieces, once, ahead of the car and never high. There it lies until nobody is
// near, and then it stands where it stood.
// A play is a generator that waits for the next picture at every yield.

export type Play = Generator<undefined, void, number>

/** Something that stands in the valley and can be hit. */
export interface Stand {
  id: number
  /** The model it is, and what the player would call it. */ name: string
  matrix: T.Matrix4
  x: number, y: number, z: number, yaw: number
  /** Metres to its top and out to its side. */ high: number, wide: number
  tone: number, stuff: Stuff, weight: number
  acts: readonly ActName[]
  solid: Solid
  /** Shapes of the cast that show it whole. */ shapes: readonly string[]
  /** Shows or hides the one that is part of the scenery. */ scenery(shown: boolean): void
  busy: boolean, hits: number
  /** Which act it did last. */ last?: ActName
  /** The company it belongs to. */ set?: Ensemble
}
export interface Blow {
  x: number, y: number, z: number
  /** The way the car went, and how fast. */ dx: number, dz: number, speed: number
  /** 0 a nudge, 1 at two hundred. */ hard: number
  /** Which side of the car it was: -1 left, 1 right. */ side: number
}
export interface Piece { actor: Actor, half: readonly [number, number, number], home: T.Vector3, turn: T.Quaternion }
export interface Theatre {
  mess: Mess, sound: CrashSound, bodies: ToyBodies
  ground(x: number, z: number): number
  free(x: number, z: number, r: number): boolean
  /** The car now: its middle on the ground, its speed, its roof. */
  car: { x: number, y: number, z: number, vx: number, vz: number, yaw: number, roof: number, long: number, wide: number }
  whole(stand: Stand): Actor | undefined
  parts(stand: Stand): Piece[]
  drop(actor: Actor): void
  /** Something heavy went through here: what stands there is hit as well. */
  knock(x: number, y: number, z: number, r: number, vx: number, vz: number, by: Stand): void
  dice(): number
  /** One more thing hit. */ count(): void
  /** Tells a company that one of them was hit. */ rouse(o: Stand, b: Blow): boolean
  /** The car goes over something: up a little, metres a second. */ bump?(up: number): void
}

const axis = new T.Vector3(), q = new T.Quaternion(), m = new T.Matrix4()
const { PI, sin, cos, min, max, abs, hypot, exp } = Math
/** Upwards, m/s: with the gravity of the toys that is 4 m at the most, and down again within a second and a half. */
export const lift = (s: { dice(): number }, hard: number) => 3 + 2.5 * s.dice() + 3.5 * hard

/** Until the car is so far away that nobody sees it stand again. */
export function* away(s: Theatre, x: number, z: number): Play { for (let t = 0; t < 90 && hypot(s.car.x - x, s.car.z - z) < 60;) t += yield }
export function* over(seconds: number, each: (k: number, dt: number, t: number) => void): Play {
  for (let t = 0; t < seconds;) { const dt = yield; t += dt; each(min(1, t / seconds), dt, t) }
}
/** Knocked away as one hard body. Ends when it lies still, or after some seconds. */
function* thrownAs(s: Theatre, st: Stand, a: Actor, b: Blow, forward: number, rise: number, seconds: number, spin = 8): Play {
  const { bodies } = s, r = max(.12, st.wide), h = max(.1, st.high / 2), round = /barrel|churn|bale|drum|ball|tyres/.test(st.name)
  const i = bodies.add({ shape: st.name === 'ball' ? Shape.Ball : Shape.Box, hx: r * .75, hy: h, hz: r * .75, bounce: round ? .5 : .38, grip: .5, drag: .12, roll: round ? .25 : .5, weight: .8 })
  bodies.place(i, a.x, a.y + h, a.z, a.turn.x, a.turn.y, a.turn.z, a.turn.w)
  const aside = b.side * (2 + 5 * b.hard)
  bodies.go(i, b.dx * forward - b.dz * aside, rise, b.dz * forward + b.dx * aside, -b.dz * -spin + s.dice() * 3, (s.dice() - .5) * spin, -b.dx * spin + s.dice() * 3)
  a.about = h
  let clouds = 0
  for (let t = 0; t < seconds;) {
    const dt = yield
    t += dt
    const o = bodies.x(i), y = bodies.y(i), z = bodies.z(i)
    if (bodies.state[i] === State.Free) break
    bodies.matrix(i, m)
    a.turn.setFromRotationMatrix(m)
    a.x = o; a.y = y - h; a.z = z
    a.draw()
    const hit = bodies.knock(i)
    if (hit > 2.2) {
      s.sound.play(st.stuff === 'steel' || st.stuff === 'tin' ? 'tin' : st.stuff === 'stone' ? 'tok' : 'thud', o, z, min(1, hit / 12), .8 + .5 * s.dice())
      s.mess.bits(Fleck.Clod, 4 + hit, o, y - r * .6, z, 0, 0, .05, colours.earth, { up: 2 + hit * .3, out: 2 + hit * .2, stay: 1.8 })
    }
    if ((clouds -= dt) < 0) { clouds = .05; s.knock(o, y, z, r, bodies.velocity(i, 0), bodies.velocity(i, 2), st) }
    if (bodies.state[i] === State.Asleep && t > .7) break
  }
  bodies.free(i)
}
/** Into its real parts. They fly the way the car goes, and lie there. */
function* burst(s: Theatre, st: Stand, b: Blow): Play {
  const parts = s.parts(st), { bodies } = s
  if (!parts.length) return
  const ids = parts.map(({ actor, half, home, turn }) => {
    const [hx, hy, hz] = half, long = max(hx, hy, hz), flat = min(hx, hy, hz)
    const i = bodies.add({ shape: Shape.Box, hx: max(.04, hx), hy: max(.04, hy), hz: max(.04, hz), bounce: st.stuff === 'stone' ? .2 : .42, grip: .55, drag: .15, weight: flat < .06 ? .7 : 1 })
    bodies.place(i, home.x, home.y, home.z, turn.x, turn.y, turn.z, turn.w)
    const ox = home.x - b.x, oz = home.z - b.z, l = hypot(ox, oz) || 1, go = b.speed * (.35 + .5 * s.dice()), out = 2.5 + 5 * s.dice()
    let vx = b.dx * go + ox / l * out - b.dz * b.side * 2, vz = b.dz * go + oz / l * out + b.dx * b.side * 2
    // Never back at the lens behind the car.
    const along = vx * b.dx + vz * b.dz
    if (along < 1.5) { vx += (1.5 - along) * b.dx; vz += (1.5 - along) * b.dz }
    bodies.go(i, vx, lift(s, b.hard), vz, (s.dice() - .5) * 22 / max(.4, long), (s.dice() - .5) * 14, (s.dice() - .5) * 22 / max(.4, long))
    actor.visible = true
    return i
  })
  const show = (k: number) => {
    const { actor } = parts[k], i = ids[k]
    bodies.matrix(i, m)
    actor.turn.setFromRotationMatrix(m)
    // The actor stood with a turn of its own, so only the difference counts.
    actor.turn.multiply(q.copy(parts[k].turn).invert())
    actor.x = bodies.x(i); actor.y = bodies.y(i); actor.z = bodies.z(i)
    actor.draw()
  }
  for (let t = 0, heard = 0; t < 5;) {
    const dt = yield
    t += dt; heard -= dt
    for (let k = 0; k < ids.length; k++) {
      if (bodies.state[ids[k]] === State.Free) continue
      show(k)
      const hit = bodies.knock(ids[k])
      if (hit > 2.5 && heard < 0) { heard = .05; s.sound.play(st.stuff === 'wood' ? 'tok' : st.stuff === 'stone' ? 'tok' : st.stuff === 'tin' || st.stuff === 'steel' ? 'clonk' : 'thud', bodies.x(ids[k]), bodies.z(ids[k]), min(.6, hit / 16), .8 + .7 * s.dice()) }
    }
  }
  for (const i of ids) bodies.free(i)
  yield* away(s, st.x, st.z)
  for (const { actor } of parts) s.drop(actor)
}

/** Whole, with the actor given back whatever happens. */
const alone = (act: (s: Theatre, st: Stand, b: Blow, a: Actor) => Play) => function* (s: Theatre, st: Stand, b: Blow): Play {
  const a = s.whole(st)
  if (!a) return
  a.draw()
  yield* act(s, st, b, a)
}

export const acts = {
  burst,

  /** As if it were rubber: flat along the ground under the car, and whips back up. */
  rubber: alone(function* (s, st, b, a) {
    const most = 1.5 / max(.6, st.high), way = Math.atan2(b.dz, b.dx) - b.side * .35, dx = cos(way), dz = sin(way)
    yield* over(.1, k => { a.bend(dx * most * k, dz * most * k); a.draw() })
    const beat = st.high > 4 ? 8.5 : 17, dies = st.high > 4 ? 1.6 : 2.8
    yield* over(1.4, (k, _dt, t) => { const w = most * cos(beat * t) * exp(-dies * t) * (1 - k * k); a.bend(dx * w, dz * w); a.stretch(1 + .08 * exp(-3 * t) * sin(beat * 2 * t)); a.draw() })
    a.still()
    a.draw()
  }),

  /** Head over heels ahead of the car, taking along what is in its way. */
  tumble: alone(function* (s, st, b, a) {
    yield* thrownAs(s, st, a, b, b.speed * .95, lift(s, b.hard), 6, 9)
    yield* away(s, st.x, st.z)
    a.still()
    a.draw()
  }),

  /** Timber! Down like a felled tree. */
  timber: alone(function* (s, st, b, a) {
    const way = Math.atan2(b.dz, b.dx) + b.side * .5
    axis.set(sin(way), 0, -cos(way))
    const over_ = axis.clone()
    yield* over(.75 + .06 * st.high, k => { a.turn.setFromAxisAngle(over_, -(PI / 2 - .03) * k ** 2.4); a.bend(-cos(way) * .25 * k / st.high, -sin(way) * .25 * k / st.high); a.draw() })
    a.bend(0, 0)
    const tx = st.x + cos(way) * st.high * .7, tz = st.z + sin(way) * st.high * .7
    s.sound.play('thud', tx, tz, 1.2, .8)
    for (const k of [.3, .6, .95]) s.mess.dust(6, st.x + cos(way) * st.high * k, st.y + .2, st.z + sin(way) * st.high * k, 0, 0, .7, colours.earth, { out: 3.5 })
    s.knock(tx, st.y + .4, tz, 1.2, cos(way) * 8, sin(way) * 8, st)
    yield* over(.5, (_k, _dt, t) => { a.turn.setFromAxisAngle(over_, -(PI / 2 - .03) + .10 * exp(-7 * t) * abs(sin(17 * t))); a.draw() })
    yield* away(s, st.x, st.z)
    a.still()
    a.draw()
  }),

  /** A bale goes up in a cloud of hay. */
  poof: alone(function* (s, st, b, a) {
    a.visible = false; a.draw()
    for (let i = 0; i < 3; i++) s.mess.bits(Fleck.Straw, 70, st.x, st.y + .4 + .4 * i, st.z, b.dx * b.speed * .7, b.dz * b.speed * .7, .17, colours.straw, { out: 6, up: 6, stay: 3 })
    s.mess.rags(st.x, st.y + .7, st.z, b.dx * b.speed * .6, b.dz * b.speed * .6, colours.white)
    yield* away(s, st.x, st.z)
    a.visible = true
    a.still()
    a.draw()
  }),
} as const satisfies Record<string, (s: Theatre, st: Stand, b: Blow) => Play>
export type ActName = keyof typeof acts
