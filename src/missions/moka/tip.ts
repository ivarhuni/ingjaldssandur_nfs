import * as T from 'three'
import type { Fleet } from './fleet'
import { heapHas, whole, type Balance } from './litres'
import { Heap, Lump } from './mousse'
import { both, type Beat, type Hands, type View, type Visit, type Who } from './stage'

// Beat 5: tail to tail over the great empty spreader. The beds go up. Nothing happens. Nothing happens. Then everything.

const V = () => new T.Vector3()
const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
const soft = (u: number) => { const v = clamp(u); return v * v * (3 - 2 * v) }
const backing = 2.3, start = 6.5, strain = .55, hush = .7, falls = .35, glance = 1.0
/** So long the mountain is looked at before the good heap jumps off it, and so long that is in the air. */
const awe = 1.05, leap = 1.15
/** What it does now, and since when. */
interface One { does: 'backs' | 'waits' | 'strains' | 'holds' | 'falls' | 'empty', t: number, tilt: number, held: boolean }

export class Tip implements Beat {
  private visit!: Visit
  private fleet!: Fleet
  private last!: Lump
  /** What stands on the wagon when both have fallen into it: far over its rim. */
  private pile!: Heap
  private piled = -1
  private much = 0
  /** Whole pieces that the great blow throws up out of the wagon. */
  private chunks: { lump: Lump, v: T.Vector3, live: boolean }[] = []
  private readonly one: [One, One] = [fresh(), fresh()]
  private time = 0
  private touched = 0
  /** The good heap flies: seconds since then, or -1. */
  private heap = -1
  private done = 0
  private shake = 0
  private struck = -1
  private look = 0
  /** How near the lens has crept, and how far the blow has thrown it back. */
  private near = 0
  private thrown = 0
  private kick = 0
  private readonly mid = V()
  private readonly side = V()
  private readonly a = V()
  private readonly b = V()
  private readonly eye = V()

  ready(visit: Visit) {
    const fleet = this.fleet = visit.fleet as Fleet
    fleet.know(visit)
    this.last = new Lump(fleet.paint, 11)
    this.last.size(heapHas)
    this.last.mesh.visible = false; fleet.root.add(this.last.mesh)
    this.pile = new Heap(fleet.paint, { wide: 4.1, high: 2.6, long: 3.5 }, 5)
    this.pile.root.visible = false; this.pile.grow(1, true); this.pile.update(0); fleet.root.add(this.pile.root)
    this.chunks = [260, 150, 210, 120, 180, 135].map((l, i) => { const lump = new Lump(fleet.paint, 40 + i); lump.size(l * 1000); lump.mesh.scale.y *= 1.35; lump.mesh.visible = false; fleet.root.add(lump.mesh); return { lump, v: V(), live: false } })
  }
  enter(visit: Visit, _litresIn: Balance) {
    this.visit = visit
    const fleet = this.fleet = visit.fleet as Fleet, { field } = visit, d0 = field.dock(0), d1 = field.dock(1)
    this.time = this.touched = this.done = this.shake = this.look = this.near = this.thrown = this.kick = this.much = 0; this.heap = this.piled = -1; this.pile.root.visible = false
    field.inlet(this.mid)
    this.side.set(d1.x - d0.x, 0, d1.z - d0.z).normalize()
    for (const w of both) { Object.assign(this.one[w], fresh()); fleet.reset(fleet.trucks[w]); this.stand(w, start) }
  }
  /** So many metres ahead of its dock. */
  private stand(w: Who, off: number) {
    const { x, z, yaw } = this.visit.field.dock(w)
    this.fleet.toDock(w, x - Math.sin(yaw) * off, z - Math.cos(yaw) * off, yaw)
  }
  /** Once both beds are up the rest goes by itself, and no key does anything. */
  sign() { return this.one.every(o => o.does !== 'backs' && o.does !== 'waits') ? 'none' as const : undefined }
  step(dt: number, hands: Hands): 'playing' | 'complete' {
    const { visit: { alone }, one } = this
    this.time += dt
    // One plays: his grandfather raises his bed a second after him, never before him.
    if (one[0].tilt > 0) this.touched += dt
    for (const w of both) one[w].held = w && alone ? this.touched > 1 : hands[w].works
    for (const w of both) this.move(w, dt, one[w].held)
    for (const w of both) this.fleet.trucks[w].sense(dt)
    this.after(dt)
    this.pieces(dt)
    if (this.piled >= 0) this.piled += dt
    return this.done > 2.3 ? 'complete' : 'playing'
  }
  private move(w: Who, dt: number, held: boolean) {
    const { fleet, visit: { sound, field, litres }, one, a, b } = this, me = one[w], other = one[1 - w], t = fleet.trucks[w], before = me.t
    me.t += dt
    if (me.does === 'backs') {
      const u = clamp(me.t / backing), off = start * (1 - u) ** 2
      t.went -= start * ((1 - clamp(before / backing)) ** 2 - (1 - u) ** 2)
      this.stand(w, off)
      if (u >= 1) { me.does = 'waits'; me.t = 0; t.rig.bump(.9); t.load.knock(.7); sound.springs(w, .4); sound.sigh(w); field.impact(.35) }
      return
    }
    if (me.does === 'waits') {
      if (held) { if (!me.tilt) { t.load.knock(.3); sound.springs(w, .2) } me.tilt = Math.min(1, me.tilt + dt / 2) }
      // It leans on the tail gate and creeps a hand's breadth, no more.
      sound.creak(me.tilt * .5)
      if (me.tilt >= 1) { me.does = 'strains'; me.t = 0; t.rig.bump(.5); sound.springs(w, .5) }
    } else if (me.does === 'strains') {
      if (me.t > strain) { me.does = 'holds'; me.t = 0; sound.silence(hush) }
    } else if (me.does === 'holds') {
      // If the other one is nearly there, the two wait for each other and come down as one.
      const nearly = other.does === 'strains' || other.does === 'holds' && other.t <= hush || other.does === 'waits' && other.tilt > .45 && other.held && me.t < hush + 1.5
      if (me.t > hush && !nearly) {
        me.does = 'falls'; me.t = 0; sound.silence(falls)
        if (other.does === 'holds') { other.does = 'falls'; other.t = 0 }
      }
    } else if (me.does === 'falls') {
      const u = clamp(me.t / falls)
      t.load.slide(u * u)
      if (u >= 1) this.whump(w)
    }
    t.rig.tip(soft(me.tilt) * (me.does === 'empty' ? 1 - soft((me.t - 1.5) / 1.6) : 1), me.does === 'falls' || me.does === 'empty')
    if (me.does === 'strains' || me.does === 'holds') t.load.slide(.03 * soft(me.t / strain) + (me.does === 'holds' ? .015 : 0))
  }
  private whump(w: Who) {
    const { fleet, visit: { sound, field, litres }, one, b } = this, me = one[w], t = fleet.trucks[w], first = one[1 - w].does !== 'empty'
    me.does = 'empty'; me.t = 0
    const bed = w ? 'bed1' as const : 'bed0' as const
    litres.all(bed, 'air')
    if (first) litres.all('air', 'wagon')
    else { litres.move('air', 'wagon', whole - heapHas - litres.of('wagon')); this.heap = 0 }
    // Out of sight at once: what is still in it by the count of the load must not be seen running back up.
    t.shown = 0; t.load.slide(1); t.load.fill(0)
    field.inlet(b)
    field.impact(first ? 4 : 5)
    for (const k of [-1.2, 0, 1.2]) { this.a.copy(b); this.a.z += k; fleet.steam.puff(this.a, 5) }
    // Two in one tick are one: the greatest of the whole day.
    if (first && one[1 - w].does === 'falls' && Math.abs(one[1 - w].t - falls) < .05) { sound.splat(7, 0); this.throwUp(b, 6) }
    else if (this.time - this.struck > .05) { sound.splat(5, 0); this.throwUp(b, first ? 3 : 5) }
    this.struck = this.time
    this.piled = 0; this.much = first ? .55 : 1
    sound.springs(w, 1)
    t.rig.bump(-4.4); t.mirrors = 1
    this.shake = 1; this.kick = Math.max(this.kick, first && one[1 - w].does === 'falls' ? 13 : 8)
  }
  /** Up between the beds, turning over, and down round the wagon: each lands with a slap of its own. */
  private throwUp(at: T.Vector3, many: number) {
    for (const [i, c] of this.chunks.entries()) {
      if (i >= many) return
      const a = i * 2.4 + .5, out = 1.1 + .35 * (i % 3)
      c.live = true; c.lump.mesh.visible = true; c.lump.mesh.position.copy(at); c.lump.still(); c.lump.fresh(); c.lump.knock(1.5)
      c.v.set(Math.cos(a) * out, 7.6 + 1.1 * (i * .618 % 1) * 2, Math.sin(a) * out)
    }
  }
  private pieces(dt: number) {
    const { fleet, visit: { sound, ctx }, eye } = this
    for (const c of this.chunks) {
      if (!c.live) continue
      const { mesh } = c.lump, p = mesh.position
      c.v.y -= 9 * dt; p.addScaledVector(c.v, dt)
      mesh.rotation.set(3.1 * this.time + p.x, 0, 4.3 * this.time)
      c.lump.shape(eye.copy(c.v).normalize(), 1.15, 1)
      const floor = ctx.ground(p.x, p.z)
      if (c.v.y < 0 && p.y < floor + .15) {
        c.live = mesh.visible = false; p.y = floor + .1
        fleet.burst(p, 5, 2.4, 1.2, .2); fleet.splats.disc(p, up, 1.3 * mesh.scale.x, 0, 0); sound.pat((p.x - this.mid.x) * -.12)
      }
    }
  }
  /** One dollop has its own mind: it goes over the edge and lies down beside the gate. That is the good heap. */
  private after(dt: number) {
    const { fleet, visit: { field, litres, sound, ctx }, one, a, b, last } = this
    if (this.heap >= 0) {
      const was = this.heap, now = this.heap += dt, u = clamp((now - awe) / leap), { mesh } = last, land = awe + leap
      if (u > 0 && u < 1) {
        field.inlet(a); a.y += 1.7; b.set(field.heap.x, ctx.ground(field.heap.x, field.heap.z) + .4, field.heap.z)
        this.eye.copy(mesh.position)
        mesh.visible = true
        mesh.position.lerpVectors(a, b, u); mesh.position.y += 4 * 2.6 * u * (1 - u)
        last.shape(this.eye.subVectors(mesh.position, this.eye).normalize(), 1.18, 1)
      }
      if (was < awe && now >= awe) this.pile.knock(1.1, .4)
      if (was < land - .2 && now >= land - .2) sound.silence(.2)
      if (u >= 1 && litres.of('air') > 0) {
        litres.all('air', 'heap')
        mesh.visible = false
        fleet.splats.crown(b, 1.4, ctx.ground); fleet.steam.puff(b, 1.2); sound.splat(1.4, .5)
        this.shake = Math.max(this.shake, .25)
      }
    }
    if (one[0].does === 'empty' && one[1].does === 'empty' && this.heap > awe + leap + .05) this.done += dt
  }
  draw(dt: number) {
    const { fleet, visit: { sound, field, ctx }, one, time } = this
    this.last.update(dt); for (const c of this.chunks) if (c.live) c.lump.update(dt)
    this.mountain(dt)
    this.shake *= Math.exp(-dt * 6)
    this.near += (Math.max(one[0].tilt, one[1].tilt) - this.near) * (1 - Math.exp(-dt * 2.2))
    this.kick -= (this.thrown * 60 + this.kick * 9) * dt; this.thrown += this.kick * dt
    const want = this.heap > awe + .2 && this.heap < awe + leap + glance ? 1 : 0
    this.look += (want - this.look) * (1 - Math.exp(-dt * 4))
    for (const w of both) {
      const d = fleet.drivers?.[w], me = one[w]
      sound.motor(w, 'lorry', me.does === 'backs' ? .4 : me.does === 'waits' && me.tilt > 0 ? .55 : .22)
      if (!d) continue
      d.out = 1
      const glad = me.does === 'empty' && me.t > .3
      d.joy = glad && me.t < 2.4 ? 1 : 0
      if (glad && this.heap > awe + .1 && this.heap < awe + leap + .4) d.look.set(field.heap.x, ctx.ground(field.heap.x, field.heap.z) + 1, field.heap.z)
      else if (glad || time < .8) d.look.copy(this.lensAt)
      else field.inlet(d.look)
    }
  }
  /** It stands there in one blow, is pressed flat, comes back too high, and is still. */
  private mountain(dt: number) {
    const { pile, piled, visit: { field } } = this, { root } = pile
    root.visible = piled >= 0
    if (piled < 0) return
    pile.update(dt)
    const tall = piled < .10 ? 1 - .42 * soft(piled / .10) : piled < .30 ? .58 + .56 * soft((piled - .10) / .20) : 1 + .14 * Math.exp(-(piled - .30) * 6) * Math.cos((piled - .30) * 13), size = Math.cbrt(this.much), wide = size / Math.sqrt(tall)
    field.inlet(root.position); root.position.y -= .12; root.rotation.y = field.dock(0).yaw - Math.PI / 2
    root.scale.set(wide, size * tall, wide)
  }
  private readonly lensAt = V()
  lens(out: View) {
    const { mid, side, visit: { ctx, field } } = this, ground = ctx.ground(mid.x, mid.z), k = soft(this.look)
    // It creeps nearer while the beds go up, and the great blow throws it back.
    const far = 11.2
    // Square to the two: the blue one left, the red one right.
    const ex = mid.x + side.z * -far, ez = mid.z + side.x * far
    out.eye.set(ex, Math.max(ground + 1.7, ctx.ground(ex, ez) + .9), ez)
    out.aim.set(mid.x, ground + 3.0 + .35 * soft(this.near), mid.z)
    this.a.set(field.heap.x, ground + 1.3, field.heap.z)
    out.aim.lerp(this.a, .04 * k)
    out.fov = 58.5 - 2.5 * soft(this.near) + 4 * this.thrown - k
    out.eye.y += .04 * this.shake * Math.sin(this.time * 44)
    this.lensAt.copy(out.eye)
  }
  leave() { return this.settle() }
  skip() { return this.settle() }
  private settle() {
    const { fleet, visit: { litres, sound } } = this
    for (const w of both) { litres.all(w ? 'bed1' : 'bed0', 'air'); const t = fleet.trucks[w]; fleet.reset(t); this.stand(w, 0); t.shown = 0; t.load.slide(1); sound.motor(w, 'lorry', 0) }
    litres.move('air', 'wagon', whole - heapHas - litres.of('wagon')); litres.all('air', 'heap')
    this.piled = -1; this.pile.root.visible = false
    this.last.mesh.visible = false; for (const c of this.chunks) c.live = c.lump.mesh.visible = false
    return litres.now()
  }
  dispose() { this.pile.root.removeFromParent(); this.pile.dispose(); for (const l of [this.last, ...this.chunks.map(c => c.lump)]) { l.mesh.removeFromParent(); l.dispose() } }
}
function fresh(): One { return { does: 'backs', t: 0, tilt: 0, held: false } }
const up = new T.Vector3(0, 1, 0)
