import * as T from 'three'
import type { House } from './house'
import { clamp, floor, hatch, into, lump, mix, settle, skylight, soft } from './layout'
import type { Balance } from './litres'
import type { Lump } from './mousse'
import type { Bearing, Grip } from './man'
import { atLump, corner, reach, Rider } from './riders'
import { both, type Beat, type Hands, type View, type Visit, type Who } from './stage'
import { Glide, V, up, view, type Work } from './work'

// Beat 3. The last of it sits in the corner and will not go. Three heaves: hold leans both loaders into it and it
// grows; a tap is a ram that makes it jump, and two of them are a heave; it springs back and rocks them. The third goes
// to the rafters, then nothing at all, then PLOPP. There they sit on pale boards and are told that a seat is nice. Then
// what flew comes back in two pieces: Jói Afi gets his first and the boy laughs a whole second, then his own comes. The water waits for his key. And a clean floor to dance on: every tap is a hop
// and a slide, and with every third of his the two jump together.

const seated = view(-.95, 1.34, 4.75, -2.92, .74, 8.95, 45), hall = view(-.85, 1.62, 4.25, -2.42, .74, 8.8, 50)
/** How high it stands, in its own height: at rest, and at the end of each heave. */
const { size, rest } = lump, heights = [1.68, 1.91, 2.15] as const
const time = { look: .9, heave: 1.2, back: .75, still: .7, fly: .5, throw: .42, wait: .4, flap: .42, apart: 1.0, ask: 1.2, patience: 2.5, rinse: .8, rise: .55, dance: 8 } as const
/** Where the two bottoms land, and the floor they dance on. */
const seats = [{ x: -1.72, z: 8.35 }, { x: -2.98, z: 8.15 }] as const
const hall_ = { x0: -3.35, x1: -.35, z0: 7.7, z1: 9.5 } as const

type Phase = 'look' | 'heave' | 'back' | 'still' | 'fly' | 'sit' | 'hush' | 'flap' | 'coat' | 'rinse' | 'rise' | 'dance'
/** One gust of water off the roof: drops that fall round each of them, and spring up once from the boards. */
class Gust {
  readonly mesh: T.InstancedMesh
  t = 9
  private readonly lot: { a: number, r: number, late: number, who: Who, long: number }[] = []
  private readonly m = new T.Matrix4()
  private readonly q = new T.Quaternion()
  private readonly p = V()
  private readonly s = V()
  constructor(many: number) {
    this.mesh = new T.InstancedMesh(new T.IcosahedronGeometry(.5, 1), new T.MeshBasicMaterial({ color: '#a8d8ff', transparent: true, opacity: .65, depthWrite: false, name: 'Moka · water' }), many)
    this.mesh.name = 'Moka · one gust of water'; this.mesh.frustumCulled = false; this.mesh.visible = false
    let s = 17
    const roll = () => ((s = Math.imul(s, 1664525) + 1013904223 | 0) >>> 0) / 4294967296
    for (let k = 0; k < many; k++) this.lot.push({ a: 2 * Math.PI * roll(), r: .10 + .38 * Math.sqrt(roll()), late: roll(), who: (k % 2) as Who, long: .6 + .8 * roll() })
  }
  start() { this.t = 0; this.mesh.visible = true }
  update(dt: number, at: (who: Who) => { x: number, z: number }) {
    if (!this.mesh.visible) return
    this.t += dt
    const { lot, m, q, p, s } = this, long = time.rinse
    let n = 0
    for (const d of lot) {
      const t = this.t - d.late * long * .72, fall = .30, { x, z } = at(d.who), high = 2.35
      if (t < 0) continue
      if (t < fall) { const u = t / fall; p.set(x + Math.cos(d.a) * d.r + (skylight.x - x) * .25 * (1 - u), mix(high, floor, u * (.45 + .55 * u)), z + Math.sin(d.a) * d.r + (skylight.z - z) * .25 * (1 - u)); s.set(.016 * d.long, .09 * d.long * (.4 + u), .016 * d.long) }
      else if (t < fall + .34) { const u = (t - fall) / .34, out = d.r + .75 * u * d.long; p.set(x + Math.cos(d.a) * out, floor + .02 + .30 * d.long * 4 * u * (1 - u) * .8, z + Math.sin(d.a) * out); s.setScalar(.036 * d.long * (1 - .7 * u)) }
      else continue
      this.mesh.setMatrixAt(n++, m.compose(p, q, s))
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true
    if (this.t > 1.8) this.mesh.visible = false
  }
}

/** One of the two on the clean floor, in his socks. */
class Dancer {
  x = 0
  z = 0
  yaw = 0
  /** Seconds since he last left the boards, how high that was, and which of his steps it is. */
  t = 9
  high = 0
  turn = 0
  step = 0
  since = 9
  private fx = 0
  private fz = 0
  private tx = 0
  private tz = 0
  private y0 = 0
  constructor(readonly who: Who) {}
  put(x: number, z: number, yaw: number) { this.x = this.tx = x; this.z = this.tz = z; this.yaw = this.y0 = yaw; this.t = 9; this.step = this.who * 2; this.turn = 0; this.since = 9 }
  /** Off he goes: a hop, and then he slides on. */
  tap(other: Dancer, face: number, together: boolean) {
    this.fx = this.x; this.fz = this.z; this.y0 = this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw))
    this.t = 0; this.step++; this.high = together ? this.who ? .52 : .60 : .24 + .05 * (this.step % 3)
    const side = this.who ? -1 : 1, n = this.step
    // Round one another over the whole floor, never into the other.
    let x = -1.85 + side * (.75 + .42 * Math.sin(n * 1.9 + this.who)), z = 8.15 + 1.05 * Math.sin(n * 1.25 + this.who * 2.2)
    if (together) { x = -1.85 + side * .62; z = 8.0 }
    if (Math.hypot(x - other.tx, z - other.tz) < 1.0) { const d = Math.hypot(x - other.tx, z - other.tz) || 1; x = other.tx + (x - other.tx) / d * 1.05; z = other.tz + (z - other.tz) / d * 1.05 }
    this.tx = clamp(x, hall_.x0, hall_.x1); this.tz = clamp(z, hall_.z0, hall_.z1)
    const whole = together ? 0 : n % 3 === 0 ? side * 2 * Math.PI : 0
    this.turn = Math.atan2(Math.sin(face - this.y0), Math.cos(face - this.y0)) + whole + (n % 4 === 1 ? .5 * side : 0)
  }
  /** Seconds in the air for so high a hop. */
  get flight() { return .30 + .32 * this.high }
  update(dt: number) {
    this.t += dt; this.since += dt
    // The hop takes him half of the way, his socks the rest.
    const u = clamp(this.t / (this.flight + .42)), k = 1 - (1 - u) ** 2.4
    this.x = mix(this.fx || this.tx, this.tx, k); this.z = mix(this.fz || this.tz, this.tz, k)
    if (this.t < 2) this.yaw = this.y0 + this.turn * soft(this.t / (this.flight + .22))
    return this.t < this.flight ? this.high * 4 * (this.t / this.flight) * (1 - this.t / this.flight) : 0
  }
}

export class LastLump implements Beat {
  private visit!: Visit
  private house!: House
  private work!: Work
  private riders!: readonly [Rider, Rider]
  private readonly dancers = [new Dancer(0), new Dancer(1)] as const
  private gust!: Gust
  private readonly lens_ = new Glide()
  private readonly want: View = view(0, 0, 0, 0, 0, 0, 50)
  phase: Phase = 'look'
  private t = 0
  private n = 0
  /** How far this heave has come, how much each leans, and how tall the lump is drawn. */
  private g = 0
  /** Seconds until it sinks again: a tap holds it that long. And what it never sinks under: every shove leaves something behind, however short and however seldom. */
  private grace = 0
  private kept = 0
  /** The taps of whoever dances with one the game plays. */
  private solo = 0
  private readonly lean = [0, 0]
  /** Seconds since his loader rammed it, and since anybody did anything at all. */
  private readonly ram = [9, 9]
  private idle = 0
  private tall: number = rest
  private from: number = rest
  private pushing = false
  private landed = false
  private readonly sat = [false, false]
  private readonly coated = [false, false]
  /** When somebody was last hit. */
  private since_ = -9
  private readonly flaps: { t: number, who: Who, lump: Lump, from: T.Vector3 }[] = []
  private readonly taps = [-9, -9]
  private clock = 0
  private ended = false
  private lastPair = -9
  private readonly a = V()
  private readonly b = V()
  private readonly grips: readonly [Grip, Grip][] = both.map(() => [{ at: V(), palm: [-1, 0, 0], fingers: [0, 1, 0] }, { at: V(), palm: [1, 0, 0], fingers: [0, 1, 0] }])

  ready(visit: Visit) {
    if (this.work) return
    this.house = visit.house as House; this.work = this.house.work
    this.riders = [new Rider(0, this.work), new Rider(1, this.work)]
    this.gust = new Gust(visit.rich ? 300 : 140); this.house.root.add(this.gust.mesh)
  }
  enter(visit: Visit, _litresIn: Balance) {
    this.visit = visit; this.ready(visit)
    const { house, work } = this
    house.inside(true); house.open(1); house.faces(0); house.strewn = 0; house.dim = 1; house.layer.reset('none')
    work.away(); work.corner(true); work.heard(visit.sound)
    for (const r of this.riders) { const p = atLump[r.who]; r.put(p.x, p.z, p.yaw); r.bearing = {} }
    work.boots()
    this.phase = 'look'; this.t = this.n = this.g = this.grace = this.kept = this.solo = this.clock = 0; house.pool = 0; this.tall = rest; this.pushing = this.landed = this.ended = false; this.lastPair = -9
    for (const w of both) { this.lean[w] = 0; this.ram[w] = 9; this.sat[w] = this.coated[w] = false; this.taps[w] = -9 }
    this.idle = 0; this.flaps.length = 0; this.gust.t = 9; this.gust.mesh.visible = false
    this.lens_.set(corner)
  }
  /** On the clean floor: now a tap is a step. */
  get dancing() { return this.phase === 'dance' }
  /** They sit there brown to the ears and wait for his key. */
  get asks() { return this.phase === 'coat' && this.t > time.ask }
  sign() { const { phase } = this; return this.dancing ? 'dance' as const : this.asks ? 'water' as const : phase === 'look' || phase === 'heave' || phase === 'back' ? undefined : 'none' as const }
  private go(phase: Phase) { this.phase = phase; this.t = 0 }

  // ---------- one tick ----------
  step(dt: number, hands: Hands): 'playing' | 'complete' {
    const { visit: { sound, kit, litres, fleet }, house, riders } = this
    this.clock += dt; this.t += dt
    const real = hands.filter(h => !h.assisted), who = real.length ? real : hands, held = who.filter(h => h.held).length, pressed = hands.some(h => h.pressed && !h.assisted)
    // Whoever the game plays leans in with the other, a moment later.
    for (const w of both) { const h = hands[w], on = this.phase === 'heave' && (h.assisted && real.length ? held > 0 : h.held); this.lean[w] += (+on - this.lean[w]) * (1 - Math.exp(-dt * (h.assisted ? 4.5 : 8))) }
    this.pushing = this.phase === 'heave' && held > 0
    this.idle = held ? 0 : this.idle + dt
    for (const w of both) this.ram[w] += dt
    switch (this.phase) {
      case 'look': if (this.t > time.look) { this.go('heave'); this.from = rest }; break
      case 'heave': {
        // A tap is a shove: whoever only taps gets there as well.
        // Two are a heave, and each is seen: his loader rams it, the lump jumps, and whoever the game plays comes in a moment later.
        // Two who press in the same moment are two shoves; the pair the game plays is one.
        const shoves = real.length ? real.filter(h => h.pressed).length : +hands.some(h => h.pressed)
        if (shoves) { this.g += .30 * shoves; this.grace = .55; this.kept = Math.min(.9, this.kept + .30 * shoves); this.rams(hands) } else this.grace -= dt
        if (held) this.g += dt / time.heave * (held / who.length > .6 ? 1 : .7) * (this.n === 2 ? .8 : 1)
        // It is drawn after the shove: only when it stands there does it spring back.
        else if (this.g > .58 && this.n < 2 && this.grace < .22) { this.spring(); break }
        // The third goes up by itself once it has come so far.
        else if (this.n === 2 && this.g > .58) this.g += dt / time.heave * .7
        else if (this.grace <= 0) this.g = Math.max(this.kept, this.g - dt * .45)
        const g = clamp(this.g), to = mix(rest, heights[this.n], soft(g) * .35 + g * .65)
        this.tall += (to - this.tall) * (1 - Math.exp(-dt * 16))
        if (g < 1 || to - this.tall > .03) break
        if (this.n < 2) this.spring()
        else { this.go('still'); sound.silence(time.still); for (const r of riders) r.pull = 0 }
        break
      }
      case 'back': {
        this.tall = rest + (this.from - rest) * settle(this.t, 2.1, .72) * (this.t < .12 ? 1 : .8)
        for (const r of riders) { r.rear = (.42 + .16 * this.n) * Math.max(0, settle(this.t - .16, 1.3, .8)) * soft(this.t * 8); r.jolt = -.8 * clamp(1 - this.t * 2.4) }
        if (this.t > time.back) { this.go('heave'); this.g = this.kept = 0 }
        break
      }
      case 'still': if (this.t > time.still) this.plopp(); break
      case 'fly': {
        for (const r of riders) r.rear = soft(this.t / .18) * (1 - soft((this.t - .55) / .3))
        if (!this.landed && this.t > time.fly) {
          this.landed = true
          litres.all('air', 'bed0'); this.work.corner(false)
          sound.splat(4, -.2); sound.springs(0, 1); fleet.impact(0, 5); house.shake(3); this.lens_.hit(3); house.dim = 1
          const bed = into[0].y - house.low
          for (const s of [-.5, .5]) this.work.yard.crown(this.a.set(into[0].x + s, bed, into[0].z), 5, (_x, z) => z > 12.3 ? bed - .1 : floor)
          house.faces(1)
        }
        for (const w of both) if (!this.sat[w] && this.t > .10 + .12 * w + time.throw) { this.sat[w] = true; sound.bump(w); this.lens_.hit(.7) }
        if (this.landed && this.t > 1.1) { this.go('sit'); kit.say('mk-2') }
        break
      }
      case 'sit': if (this.t > 1.4 && (!kit.host.busy || this.t > 6)) { this.go('hush'); sound.silence(time.wait + .1) }; break
      case 'hush': if (this.t > time.wait) { this.go('flap'); for (const w of both) { const l = this.work.lump(); l.size(34_000); this.flaps.push({ t: -(time.flap + time.apart) * (w ? 0 : 1), who: w, lump: l, from: V(hatch.x + (w ? -.3 : .3), 1.75, 12.2) }) } }; break
      case 'flap': this.flap(dt); if (!this.flaps.length) this.go('coat'); break
      // The two outside have seen it all: they look at each other.
      // Then the key is his: he lets the water fall. Whoever does not find it is washed all the same.
      case 'coat': house.sheep.turned = +(this.t > .75); house.sheep.bleat = .6 * +(this.t > 1.15); if (this.asks && pressed || this.t > time.ask + time.patience) { house.sheep.turned = house.sheep.bleat = 0; this.go('rinse'); sound.rinse(time.rinse); this.gust.start(); house.shake(.9) }; break
      case 'rinse': {
        for (const w of both) this.work.stains[w].rinse(clamp(1 - this.t / time.rinse))
        if (this.t > time.rinse) { for (const w of both) this.work.stains[w].cover(0); this.go('rise'); kit.say('mk-3') }
        break
      }
      case 'rise': if (this.t > time.rise) { this.go('dance'); for (const w of both) this.dancers[w].put(seats[w].x, seats[w].z, this.facing(seats[w].x, seats[w].z)) }; break
      case 'dance': {
        for (const w of both) if (hands[w].pressed && !hands[w].assisted) {
          const o = w ? 0 : 1, d = this.dancers[w]
          // Whoever dances with one the game plays: with his every third tap the other jumps too, as high as he can.
          if (hands[o].assisted && d.t >= .16 && ++this.solo % 3 === 0) { this.taps[o] = this.clock; this.lastPair = -9 }
          this.tap(w)
        }
        if (this.t > time.dance) { this.ended = true; return 'complete' }
      }
    }
    // A tap that is not for the lump is still a tap: the loader hops.
    if (pressed && (this.phase === 'look' || this.phase === 'back' || this.phase === 'still')) for (const w of both) if (hands[w].pressed && riders[w].hop()) sound.tick(w)
    return 'playing'
  }
  /** Whoever pressed drives into it with a bump, the other after him if the game plays him. */
  private rams(hands: Hands) {
    const { work, visit: { sound }, riders } = this
    for (const w of both) {
      const h = hands[w], o = hands[w ? 0 : 1], his = h.pressed && !h.assisted
      if (!his && !(h.assisted && o.pressed && !o.assisted)) continue
      this.ram[w] = his ? 0 : -.13; this.lean[w] = Math.max(this.lean[w], his ? .6 : .3)
      if (!his) continue
      riders[w].hop(.07); sound.tick(w); sound.thud(w, .25)
      work.last.knock(1.3, w ? 0 : -1, .5, w ? 1 : 0)
      const p = atLump[w]; work.steam.puff(this.a.set(mix(p.x, lump.x, .55), floor + .35, mix(p.z, lump.z, .55)), .5)
      this.house.shake(.5); this.lens_.hit(.6)
    }
  }
  private spring() {
    const { visit: { sound }, work } = this
    this.from = this.tall; this.n++; this.go('back')
    sound.schlupp(0, .9); sound.thud(1, .8); this.house.shake(.8 + .5 * this.n); this.lens_.hit(1 + this.n * .6)
    work.steam.puff(this.a.set(lump.x, floor + .5, lump.z), .8)
  }
  private plopp() {
    const { visit: { sound, litres }, work } = this
    // It leaves its place on the boards in a ring.
    work.spray(lump.x, floor + .35, lump.z, 16, 2.1, .13); work.steam.puff(this.a.set(lump.x, floor + .35, lump.z), 1.6)
    work.last.fresh()
    this.go('fly'); sound.plopp(); this.house.shake(1.4); this.lens_.hit(1.6)
    litres.all('corner', 'air')
    for (const r of this.riders) { r.off = true; r.man.worker.root.updateMatrixWorld(true) }
  }
  private flap(dt: number) {
    const { flaps, work, visit: { sound } } = this
    for (let i = flaps.length - 1; i >= 0; i--) {
      const f = flaps[i], u = clamp((f.t += dt) / time.flap), s = seats[f.who]
      f.lump.mesh.visible = f.t > 0
      this.b.set(s.x, floor + (f.who ? .72 : .52), s.z + .16)
      f.lump.mesh.position.lerpVectors(f.from, this.b, u); f.lump.mesh.position.y += 1.6 * u * (1 - u)
      f.lump.shape(this.a.copy(this.b).sub(f.from).normalize(), 1 + .4 * Math.sin(Math.PI * u), 1)
      if (u < 1) continue
      flaps.splice(i, 1); work.free(f.lump)
      this.coated[f.who] = true; this.since_ = this.clock
      // A finger of his collar stays yellow, or red: one still sees who is who.
      work.stains[f.who].cover(.90); work.spray(this.b.x, this.b.y, this.b.z, 14, 1.5, .11); this.stars(f.who); sound.flap(f.who ? .35 : -.35); this.lens_.hit(1.2)
    }
  }
  /** Four that lie down round him as stars, none more than a step away, and not where the other sits. */
  private stars(w: Who) {
    const s = seats[w], side = w ? -1 : 1
    for (let k = 0; k < 4; k++) { const a = side * (-1.15 + .85 * k), far = [.80, .62, .92, .70][k]; this.work.fling(s.x, w ? .72 : .52, s.z, Math.sin(a) * far * (Math.sin(a) * side < 0 ? .65 : 1), -Math.cos(a) * far, 1.7 + .35 * k, [.50, .38, .56, .42][k]) }
  }
  /** The way to the lens. */
  private facing(x: number, z: number) { const { eye } = this.lens_.now; return Math.atan2(eye.x - x, eye.z - z) }
  /** by himself: nobody tapped for a while, and the floor is too good to stand on. */
  private tap(w: Who, own = true) {
    const { dancers, visit: { sound }, house } = this, d = dancers[w], o = dancers[w ? 0 : 1], now = this.clock, together = now - this.taps[w ? 0 : 1] < .24 && now - this.lastPair > .6
    if (d.t < .16) return
    if (own) d.since = 0
    this.taps[w] = now
    if (together) {
      this.lastPair = now
      for (const [p, q] of [[d, o], [o, d]] as const) p.tap(q, this.facing(-1.85, 8), true)
      return
    }
    d.tap(o, this.facing(d.x, d.z), false)
    sound.hop(w); void house
  }

  // ---------- what is seen ----------
  draw(dt: number) {
    const { house, work, riders, phase, visit: { sound } } = this, seatedNow = phase === 'fly' || phase === 'sit' || phase === 'hush' || phase === 'flap' || phase === 'coat' || phase === 'rinse'
    if (this.ended) { this.clock += dt; this.t += dt }
    const alone = phase === 'look' || phase === 'heave' || phase === 'back' || phase === 'still'
    house.dim += ((alone ? .70 : 1) - house.dim) * (1 - Math.exp(-dt * 4)); house.pool += (+alone - house.pool) * (1 - Math.exp(-dt * (alone ? 4 : 9)))
    if (phase === 'dance' || phase === 'rise') house.strewn = clamp(house.strewn + dt / 3.4)
    this.lay(dt)
    // As long as nobody touches the key they look round for whoever plays; and Jói Afi shoves with his face to the lens, until it stands high.
    const waits = this.waits
    for (const r of riders) {
      const p = atLump[r.who], l = this.lean[r.who], s = Math.sin(p.yaw), c = Math.cos(p.yaw), out = phase === 'fly' || r.off ? -.35 * soft(phase === 'fly' ? this.t / .3 : 1) : .24 * l + (phase === 'heave' ? .13 * Math.sin(Math.PI * clamp(this.ram[r.who] / .30)) : 0) - (phase === 'back' ? .16 * Math.sin(Math.PI * clamp(this.t / .5)) : 0)
      r.x = p.x + s * out; r.z = p.z + c * out
      // The blue one looks up at it with big eyes (the red one has its back to us); and on the clean floor the two machines dance as well.
      const eyes = phase === 'still' && !r.who ? 1 : 0
      if (phase === 'dance' && Math.sin(this.clock * 3.7 + r.who * Math.PI) > .98) r.hop(.05)
      r.peek += (eyes - r.peek) * (1 - Math.exp(-dt * 9)); r.strain = phase === 'heave' ? l * (.3 + .7 * clamp(this.g)) : 0
      if (this.pushing) { r.roll(dt * 2.4 * l); r.pull = l } else r.pull *= Math.exp(-dt * 6)
      this.a.set(lump.x, floor + .5 * size * this.tall, lump.z); const toUs = phase === 'look' || phase === 'back' && this.t > .10 || phase === 'heave' && (waits && this.ram[r.who] > .45 || !!r.who && this.n < 2 && this.g < .72); r.look = toUs ? this.house.root.localToWorld(this.b.copy(this.lens_.now.eye)) : this.house.root.localToWorld(this.a)
      r.bearing = { twist: toUs ? r.who ? .85 : -.45 : 0, quick: true, face: phase === 'still' ? 'oh' : phase === 'back' || toUs && phase === 'heave' ? 'grin' : l > .5 ? 'set' : 'smile', stare: phase === 'still' }
      r.draw(dt)
      sound.motor(r.who, 'loader', r.off ? 0 : .15 + .85 * r.pull); sound.wheel(r.who, .6 * r.pull); sound.scrape(r.who, 0)
    }
    sound.creak(phase === 'heave' ? clamp((this.tall - rest) / (heights[2] - rest)) : 0)
    if (riders[0].off) for (const w of both) { if (phase === 'dance') this.dance(w, dt); else this.sits(w, dt) }
    this.gust.update(dt, w => seats[w]); work.swept = phase === 'rinse' ? this.t / time.rinse : phase === 'rise' || phase === 'dance' ? 1.5 : 0
    const high = clamp((this.tall - rest) / (heights[2] - rest)) * +(phase === 'heave' || phase === 'back' || phase === 'still')
    this.want.eye.copy(corner.eye); this.want.aim.copy(corner.aim); this.want.aim.y += .30 * high; this.want.fov = corner.fov
    this.lens_.to(phase === 'rise' || phase === 'dance' ? hall : seatedNow ? seated : this.want, dt, phase === 'fly' ? 3.6 : 1.9)
    work.eye.copy(this.lens_.now.eye)
    house.sag(this.visit.litres.share('bed0'), dt)
    work.update(dt); work.shade()
  }
  /** Nobody has touched the key for a while. */
  private get waits() { return this.phase === 'heave' && this.idle > .40 }
  /** The lump itself: in its corner, on its way out, and the threads that hold it. */
  private lay(dt: number) {
    const { work, phase } = this, l = work.last, m = l.mesh
    if (!m.visible) return
    m.scale.setScalar(size); work.tall = this.tall
    if (phase === 'fly') {
      const u = clamp(this.t / time.fly), v = 1 - u, a = this.a.set(lump.x, floor + .85, lump.z), c = this.b.set(-3.0, 2.30, 11.55)
      m.position.set(v * v * a.x + 2 * u * v * c.x + u * u * into[0].x, v * v * a.y + 2 * u * v * c.y + u * u * (into[0].y - this.house.low), v * v * a.z + 2 * u * v * c.z + u * u * into[0].z)
      a.set(into[0].x - lump.x, 0, into[0].z - lump.z).normalize(); m.scale.setScalar(size * mix(1, .86, Math.sin(Math.PI * u))); l.shape(a, 1 + .55 * Math.sin(Math.PI * u), 1)
      return
    }
    // The two squeeze it, and there is only one way out: up. In the great stillness only it breathes.
    const push = (this.lean[0] + this.lean[1]) / 2, tall = this.tall * (phase === 'still' ? 1 + .012 * Math.sin(this.t * 6) : this.waits ? 1 + .015 * Math.sin(this.idle * 4.2) : 1)
    m.position.set(lump.x - .07 * this.lean[0], floor + .31 * size * tall, lump.z + .07 * this.lean[1])
    m.quaternion.setFromAxisAngle(up, .5)
    l.shape(up, tall, 1 - .03 * push)
    if (this.tall > rest + .10) for (let k = 0; k < 7; k++) {
      const s = k * .9 + .3, r = .62, h = floor + size * tall * (.25 + .08 * (k % 3))
      this.a.set(lump.x + Math.cos(s) * r * .62, h, lump.z - Math.abs(Math.sin(s)) * r * .62); this.b.set(lump.x + Math.cos(s) * (r + .16), floor + .01, lump.z - Math.abs(Math.sin(s)) * (r + .16))
      work.threads.pull(k, this.a, this.b)
    }
    void dt
  }
  /** Off the seat in a soft arc, onto his bottom, a little way over the boards; and there he sits. */
  private sits(w: Who, dt: number) {
    const { work, phase, t } = this, man = work.men[w], p = atLump[w], s = seats[w], o = work.men[w ? 0 : 1], face = this.facing(s.x, s.z)
    const u = phase === 'fly' ? clamp((t - .10 - .12 * w) / time.throw) : 1, rise = phase === 'rise' ? soft(t / time.rise) : 0
    const slid = phase === 'fly' ? 1 - (1 - clamp((t - .10 - .12 * w) / (time.throw + .35))) ** 2 : 1
    man.at.set(mix(p.x, s.x, slid), floor + (phase === 'fly' ? .75 * (1 - u) + 1.5 * u * (1 - u) : 0), mix(p.z, s.z, slid))
    man.yaw = p.yaw + Math.atan2(Math.sin(face - p.yaw), Math.cos(face - p.yaw)) * soft(u * 1.1)
    const { look } = this.gaze(w, o), bounce = this.sat[w] && phase === 'fly' ? .05 * Math.max(0, settle(t - .10 - .12 * w - time.throw, 3, .5)) : 0
    man.at.y += bounce
    const hands = this.grips[w], air = phase === 'fly' && u < 1, laughs = this.laughs(w), stare = !laughs && phase === 'flap' || phase === 'hush' || phase === 'coat' && t < .55
    for (const i of both) { reach(work, w, i, air ? .72 : phase === 'coat' && t > 1.1 ? .45 : -.37, air ? .05 : phase === 'coat' && t > 1.1 ? .10 : -.02, hands[i]); if (!air && !(phase === 'coat' && t > 1.1)) { hands[i].palm = [0, -1, 0]; hands[i].fingers = [0, 0, 1] } else { hands[i].palm = [i ? -.4 : .4, .3, 1]; hands[i].fingers = [i ? .3 : -.3, 1, .1] } }
    // Two blinks with two clean eyes, a look at the other, and then it is the funniest thing there is.
    const blink = phase === 'coat' ? Math.max(0, 1 - Math.abs((t % .34) - .10) / .07) * +(t > .5 && t < 1.15) : 0
    man.pose(dt, {
      lean: air ? -.25 : -.06 + .10 * rise, seat: rise < 1 ? mix(2, w ? 60 : 38, rise) : undefined, legs: { swing: mix(1.48, .5, rise), knee: mix(.12, .7, rise), out: .24 }, look, hands, stare, blink, quick: true,
      face: laughs ? 'grin' : air || stare ? 'oh' : phase === 'coat' ? t > 1.15 ? 'grin' : 'closed' : phase === 'sit' ? 'smile' : 'grin', brows: stare ? 1 : phase === 'coat' ? .3 : .5, roll: phase === 'coat' && t > 1.15 || laughs && this.clock - this.since_ > .22 ? .06 * Math.sin(this.clock * 16) : 0,
    } satisfies Bearing)
  }
  /** One is covered to the eyes, the other finds it very funny: his own is on the way. */
  private laughs(w: Who) { return this.phase === 'flap' && this.coated[w ? 0 : 1] && !this.coated[w] }
  private gaze(w: Who, o: { root: T.Object3D, child: boolean }) {
    const { phase, t } = this, look = this.a, each = this.laughs(w) || phase === 'flap' && this.coated[w] && !this.coated[w ? 0 : 1] && this.clock - this.since_ > .50 || phase === 'coat' && t > .7 && t < 1.7 || phase === 'sit' && t > .3 && t < 1.2
    if (each) look.copy(o.root.position).setY(o.root.position.y + (o.child ? .50 : .85))
    else if (phase === 'hush' || phase === 'flap') look.set(hatch.x, 1.6, 12)
    else look.copy(this.lens_.now.eye)
    this.house.root.localToWorld(look)
    return { look }
  }
  private dance(w: Who, dt: number) {
    const { dancers, work, visit: { sound }, house } = this, d = dancers[w], o = dancers[w ? 0 : 1], man = work.men[w], was = d.t
    // Nobody has tapped for a while: he goes by himself, and now and then they go together. While one of them taps the other only sways, so that each jump is worth something.
    if (d.since > 1.5 && o.since > 1.5 && d.t > .82 + .10 * w && this.clock - this.taps[w ? 0 : 1] > .30) this.tap(w, false)
    if (d.since > 1.5 && o.since > 1.5 && d.step % 5 === 4 && this.clock - this.lastPair > 2.6) { this.taps[w ? 0 : 1] = this.clock; this.tap(w, false) }
    const air = d.update(dt), down = was < d.flight && d.t >= d.flight, after = d.t - d.flight
    if (down) { const big = this.clock - this.lastPair < 1 && d.high > .5; sound.hop(w); if (big) { for (const r of this.riders) { r.loader.hiccup(); r.loader.bump(.5) } house.shake(2.6); house.toss(); this.lens_.hit(1.6) } else { house.shake(.35); if (d.step % 2) house.toss(.35) } }
    man.at.set(d.x, floor, d.z); man.yaw = d.yaw
    const flying = d.t < d.flight, u = flying ? d.t / d.flight : 1, kind = d.step % 4, big = d.high > .5, beatIt = this.clock * 7.4 + w * 1.6, sway = Math.sin(beatIt), hands = this.grips[w]
    man.at.y += air
    for (const i of both) {
      const s = i ? 1 : -1, high = flying ? big || kind === 1 ? .98 : kind === 2 ? i ? .95 : .20 : .62 : after < .5 && kind === 3 ? .80 : .42 + .44 * s * sway
      reach(work, w, i, high, .06 + .10 * (1 - high), hands[i]); hands[i].palm = [-s * .4, 0, 1]; hands[i].fingers = [s * .35, .6 + high, .2]
    }
    man.at.y = floor
    man.pose(dt, {
      air: air * 100 + .01, legs: flying ? kind === 2 ? { swing: .75, knee: .9, out: .30 } : big ? { swing: .35, knee: 1.1, out: .42 } : { swing: .55, knee: 1.05, out: .16 } : { swing: 0, knee: 0, out: 0 },
      drop: flying ? 0 : 9 * Math.max(0, settle(after, 2.2, .6)) * (w ? 1.4 : 1) + 1.6 * Math.abs(sway), lean: flying ? -.06 : .06 + .10 * Math.exp(-after * 5), twist: flying ? 0 : .22 * sway * clamp(after * 2), roll: .07 * sway,
      look: house.root.localToWorld(d.step % 5 === 2 ? this.a.copy(o.who ? work.men[1].at : work.men[0].at).setY(1.1) : this.a.copy(this.lens_.now.eye)), hands, face: 'grin', brows: .6, quick: true,
    })
    void u
  }
  lens(out: View) { this.lens_.put(this.house, out) }

  // ---------- its end ----------
  private settle_() {
    const { litres } = this.visit
    litres.all('corner', 'air'); litres.all('air', 'bed0')
    for (const f of this.flaps) this.work.free(f.lump)
    this.flaps.length = 0; this.gust.mesh.visible = false; this.work.pats.clear(); this.work.swept = 0; this.house.pool = 0
    this.work.corner(false); this.house.dim = 1; this.house.strewn = 1; this.house.faces(1); this.house.sheep.turned = 0; this.house.sheep.bleat = 0
    for (const w of both) this.work.stains[w].cover(0)
  }
  leave() {
    this.settle_()
    const { sound } = this.visit
    for (const w of both) { sound.motor(w, 'loader', 0); sound.wheel(w, 0) }
    sound.creak(0)
    return this.visit.litres.now()
  }
  /** The clean floor with the two dancing on it, and both lorries full. */
  skip() {
    this.settle_()
    for (const r of this.riders) r.off = true
    this.phase = 'dance'; this.t = time.dance; this.ended = true; this.landed = true
    for (const w of both) { const s = seats[w]; this.sat[w] = true; this.dancers[w].put(s.x, s.z, this.facing(s.x, s.z)) }
    this.lens_.set(hall)
    return this.visit.litres.now()
  }
  dispose() { if (this.gust) { this.gust.mesh.geometry.dispose(); (this.gust.mesh.material as T.Material).dispose(); this.gust.mesh.dispose() } }
}
