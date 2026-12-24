import * as T from 'three'
import { Make } from '../../bakery-make'
import { Company, seats } from '../../cutscene-cast'
import type { Quiet, Reach } from '../../wool-people'
import { Knitting, neckFrom, Samples, total, Worn, yokeFrom } from '../../wool-knit'
import type { Rooms } from '../../wool-rooms'
import { Ball, Basket, Thread, Wheel, yarnPaint } from '../../wool-yarn'
import type { Work } from './work'

// The kitchen: Adda Langamma spins, Aron winds the white ball and afi the brown
// one; then Aron knits the sweater and afi its sleeves; and then it goes over
// Aron's head. Metres of the room.

const smooth = (v: number, a = 0, b = 1) => { const u = Math.max(0, Math.min(1, (v - a) / (b - a))); return u * u * (3 - 2 * u) }
const mix = (a: number, b: number, u: number) => a + (b - a) * u
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const reach = (flat = false): Reach => ({ at: V(), way: V(0, 0, 1), palm: V(0, -1, 0), flat })
const wheelAt = V(-.22, 0, -.85), adda = { x: -1.02, z: -1.36, yaw: .42 }, bench = { x: 1.10, z: -.98, high: .40 }
const aronSits = { x: .72, z: -.96, yaw: -.32 }, afiSits = { x: 1.46, z: -.98, yaw: -.34 }, wall = V(.16, 1.50, -2.655)
/** Where Aron stands when it goes over his head, and afi behind him. */
const aronStands = { x: .62, z: -.12, yaw: -.12 }, afiStands = { x: .66, z: -.50, yaw: -.12 }
/** Rows of the body while afi knits the first sleeve, the second, and brings both. */
const sleeves = [[0, 15.2, 16.4], [16.6, 31.4, 32]] as const, brought = [[32, 33.6], [33.4, 35]] as const

export class Kitchen {
  readonly root = new T.Group()
  readonly company: Company
  readonly worn: Worn
  readonly body: Knitting
  readonly sleeve: Knitting
  readonly baskets: readonly [Basket, Basket]
  private readonly wheel: Wheel
  private readonly balls: readonly [Ball, Ball]
  private readonly threads: readonly (readonly [Thread, Thread])[]
  private readonly samples: Samples
  private readonly hands = [reach(true), reach(), reach(true), reach(), reach(), reach(), reach(), reach()]
  private readonly path
  private turned = 0
  private wound = 0
  private clock = 0
  private beat = 0
  private row = 0
  private sits: 'spin' | 'knit' | 'dress' | '' = ''
  /** Turns of the wheel in a second now, and whether two needles have just touched. */
  readonly noise = { wheel: 0, clicks: 0 }

  constructor(private readonly rooms: Rooms, private readonly aron: Quiet, private readonly afi: Quiet) {
    const { light, paint } = rooms, { root } = this, white = 0xe8dfcb, brown = 0x5b4230
    root.name = 'Wool work'
    this.wheel = new Wheel(paint); this.wheel.root.position.copy(wheelAt)
    this.baskets = [new Basket(light, paint, 0xf0e6d0, 'Basket white'), new Basket(light, paint, 0x7d644a, 'Basket brown')]
    this.baskets[0].root.position.set(-1.56, 0, -.80); this.baskets[1].root.position.set(-1.86, 0, -1.38)
    this.balls = [new Ball(light, white, 'Ball white'), new Ball(light, brown, 'Ball brown')]
    this.threads = [white, brown].map(tone => { const m = yarnPaint(light, tone, false); return [new Thread(m, .0030, 60), new Thread(m, .0034, 60)] as const })
    this.samples = new Samples(light, paint); this.samples.root.position.copy(wall)
    this.body = new Knitting(light, paint, 'body'); this.sleeve = new Knitting(light, paint, 'sleeve')
    root.add(this.wheel.root, ...this.baskets.map(b => b.root), ...this.balls.map(b => b.mesh), ...this.threads.flat().map(t => t.mesh), this.samples.root, this.body.root, this.sleeve.root, this.seats())
    root.traverse(o => { if (o instanceof T.Mesh && o.userData.shade !== false) o.castShadow = o.receiveShadow = true })
    rooms.kitchen.add(root)
    this.worn = new Worn(light, aron.hero.rig)
    // Adda Langamma belongs to the valley's people, so she stands in the valley's metres.
    const floor = rooms.house.position.y, company = this.company = new Company(['arelia'], () => floor)
    light.indoors(company.material)
    rooms.ctx.root.add(company.root)
    const p = rooms.world(adda.x, 0, adda.z)
    this.path = company.path('arelia', { x: p.x, z: p.z, yaw: adda.yaw + rooms.house.rotation.y })
  }
  /** Her chair, and the bench for the two. */
  private seats() {
    const m = new Make(), oak = (seed: number, grain: 0 | 1 | 2 = 0) => ({ tone: 0xa06a38, stuff: 'wood' as const, grain, seed, rough: .5 })
    m.box([bench.x, bench.high - .022, bench.z], [1.46, .044, .32], oak(.31), .014)
    for (const s of [-1, 1]) { m.box([bench.x + s * .56, (bench.high - .044) / 2, bench.z], [.045, bench.high - .044, .28], oak(.4 + s * .1, 1), .01) }
    m.box([bench.x, .13, bench.z], [1.10, .07, .028], oak(.58), .008)
    const all = new T.Group(), c = new Make()
    c.box([0, .435, 0], [.44, .035, .42], oak(.12), .014)
    for (const sx of [-1, 1]) { c.bar([sx * .19, 0, .18], [sx * .175, .42, .16], .014, oak(.2 + sx * .05, 1), .018); c.bar([sx * .20, 0, -.20], [sx * .175, .42, -.17], .014, oak(.24 + sx * .05, 1), .018); c.bar([sx * .175, .44, -.18], [sx * .185, .95, -.26], .016, oak(.28 + sx * .05, 1), .013) }
    for (const y of [.66, .80, .93]) c.box([0, y, -.18 - (y - .44) * .157], [.36, .06, .018], oak(.3 + y), .007)
    const seat = c.mesh(this.rooms.paint, 'Chair'); seat.position.set(adda.x - Math.sin(adda.yaw) * .02, 0, adda.z - Math.cos(adda.yaw) * .02); seat.rotation.y = adda.yaw
    all.add(m.mesh(this.rooms.paint, 'Bench'), seat)
    return all
  }
  show(on: boolean) { this.company.root.visible = on }
  jump() { this.sits = '' }
  /** A place before somebody who sits or stands, in the room: to his left, up, ahead. */
  private before({ x, z, yaw }: { x: number; z: number; yaw: number }, left: number, up: number, ahead: number, out: T.Vector3) { const s = Math.sin(yaw), c = Math.cos(yaw); return out.set(x + left * c + ahead * s, up, z - left * s + ahead * c) }

  update(dt: number, time: number, work: Work, step: number, second: boolean) {
    const id = work.act.id, dress = work.at >= 15 && (id !== 'dressing' || work.t > swapAt.dressing), knits = work.at >= 13 || id === 'samples' && work.u > .9 || id === 'pick'
    this.clock += dt
    const sits = dress ? 'dress' : knits ? 'knit' : 'spin'
    if (sits !== this.sits) {
      this.sits = sits
      const a = sits === 'dress' ? aronStands : aronSits, b = sits === 'dress' ? afiStands : afiSits
      this.aron.place(a.x, a.z, a.yaw, sits === 'dress' ? 0 : bench.high * 100); this.afi.place(b.x, b.z, b.yaw, sits === 'dress' ? 0 : bench.high * 100)
    }
    // The needles are there while somebody has them.
    this.body.root.visible = this.sleeve.root.visible = sits === 'knit'
    this.spin(dt, time, work, sits)
    if (sits === 'spin') this.wind(dt, time, work)
    else if (sits === 'knit') this.knit(dt, time, work, step, second)
    else this.dress(dt, time, work)
    // ---- what stands in the light of the lamp
    const { ball } = this.rooms.light, { aron, afi } = this
    aron.balls(this.rooms.light.from, ball[1], ball[0]); afi.balls(this.rooms.light.from, ball[3], ball[2])
    ball[4].set(adda.x, .76, adda.z, .22); ball[5].set(adda.x + .03, 1.18, adda.z + .06, .14)
  }

  // ---------- the wheel ----------
  private spin(dt: number, time: number, work: Work, sits: string) {
    const { wheel, baskets, balls, threads, noise, hands } = this, id = work.act.id, spins = id === 'spin-1' || id === 'spin-2'
    const speed = spins ? work.pace * .46 : 0
    noise.wheel = speed
    if (speed > .01) wheel.turn(dt * speed)
    this.turned += dt * speed; this.wound += dt * speed * 7
    const much = [work.share('spin-1'), work.share('spin-2')]
    baskets.forEach((b, i) => b.set(1 - much[i]))
    balls.forEach((b, i) => { b.set(Math.max(.012, much[i])); if (sits === 'spin' && much[i] < 1) b.wind(this.wound) })
    // ---- Adda Langamma draws the wool out: one hand by the basket, the other by the wheel
    const draw = .055 * Math.sin(this.turned * 5.2), near = hands[6].at.set(-.86, .815, -1.00), far = hands[7].at.set(-1.20 - draw, .80 + .35 * draw, -.95)
    const { rooms } = this, p = rooms.world(near.x, near.y, near.z, w0), q = rooms.world(far.x, far.y, far.z, w1), see = rooms.world(sits === 'spin' ? -.9 : aronSits.x, .78, -.9, w2)
    this.company.play('arelia', time, [{ do: 'hold', t: -10, at: { L: [p.x, p.y, p.z], R: [q.x, q.y, q.z] } }, { do: 'look', t: -10, toward: [see.x, see.y, see.z], amount: .9 }, { do: 'smile', t: -10 }], { blocking: this.path, seat: seats.chair })
    // ---- the thread: out of the basket, through her hands and the wheel, to the ball. Its end runs through when the wool is spun.
    const now = much[0] < 1 ? 0 : 1, all = sits === 'spin' && work.at >= 8
    threads.forEach((pair, i) => {
      const [a, b] = pair, u = i ? work.share('spin-2') * 15 : work.share('spin-1') * 15, on = all && i === now && much[i] < 1
      a.mesh.visible = on; b.mesh.visible = on || sits === 'knit'
      if (!on) return
      const start = baskets[i].root.position, mouth = l0.copy(wheel.mouth).add(wheel.root.position), leave = l1.copy(wheel.leave).add(wheel.root.position), end = this.finger(i, l2)
      const whole = [l3.set(start.x, .03 + .36 * Math.max(.12, 1 - much[i]), start.z), far, near, mouth], rest = smooth(u, 13.2, 14.3), first = i ? smooth(u, 0, .9) : 1
      a.lay(cutLine(whole, rest, first), .05); b.lay([leave.lerp(end, smooth(u, 14.2, 15) * .97), l4.lerpVectors(leave, end, i ? smooth(u, .8, 1.6) : 1)], .12)
      b.mesh.visible = i === 0 || u > .85
    })
  }
  /** The place on a ball where the thread comes to it. */
  private finger(i: number, out: T.Vector3) { const { mesh, radius } = this.balls[i], a = this.wound; return out.set(mesh.position.x + radius * 1.02 * Math.cos(a), mesh.position.y + radius * .75 * Math.sin(a), mesh.position.z + radius * .8) }
  private wind(dt: number, time: number, work: Work) {
    const { hands, balls, aron, afi } = this, now = work.share('spin-1') < 1 ? 0 : 1
    for (const i of [0, 1] as const) {
      const who = i ? afi : aron, at = i ? afiSits : aronSits, [palm, turn] = [hands[2 * i], hands[2 * i + 1]], { mesh, radius } = balls[i], up = i ? .80 : .635, ahead = i ? .34 : .235
      this.before(at, i ? .03 : .02, up, ahead, mesh.position)
      // His left hand carries it, his right one leads the thread round.
      this.before(at, i ? .05 : .04, up - radius, ahead - .01, palm.at); palm.palm.set(0, 1, 0); this.way(at, -.75, 0, .65, palm.way)
      const a = this.wound + .5, far = radius + .035
      if (i === now) { this.before(at, -.02 + far * Math.cos(a) * -.8, up + .03 + far * .7 * Math.sin(a), ahead + .02, turn.at) } else this.before(at, -.07, up + .02, ahead - .02, turn.at)
      this.way(at, .55, .35, .75, turn.way); this.way(at, .75, -.55, .1, turn.palm)
      who.step(dt, time + i * 1.7, { hands: [turn, palm], look: i === now ? mesh.position : balls[now].mesh.position, smile: .6 })
    }
  }
  private way({ yaw }: { yaw: number }, left: number, up: number, ahead: number, out: T.Vector3) { const s = Math.sin(yaw), c = Math.cos(yaw); return out.set(left * c + ahead * s, up, -left * s + ahead * c).normalize() }

  // ---------- the needles ----------
  private knit(dt: number, time: number, work: Work, step: number, second: boolean) {
    const { aron, afi, body, sleeve, balls, threads, noise, hands, samples } = this, rows = work.share('knit') * total, pace = work.act.id === 'knit' ? work.pace : 0
    samples.update(dt, work.yoke, time)
    // A stitch is one beat: down into it, and out again. Rows come one a second.
    // Nobody knits like a clock.
    this.beat += dt * pace * (second ? 2.3 : 2.1) * (1 + .22 * Math.sin(this.clock * 1.31) + .16 * Math.sin(this.clock * 2.87))
    const beat = .5 - .5 * Math.cos(this.beat * 2 * Math.PI), k = Math.floor(this.beat / 2)
    // They are heard for a while, and then it is quiet for as long.
    noise.clicks = k !== this.row && heard[k % heard.length] ? 1 : 0; this.row = k
    body.show(rows, time, pace > .02 ? beat : .15, work.yoke)
    body.root.rotation.set(-.40, aronSits.yaw, 0, 'YXZ'); this.before(aronSits, 0, .715, .235, body.root.position)
    // ---- the second pair of needles: afi and the sleeves
    const which = rows < sleeves[1][0] ? 0 : 1, [from, to] = sleeves[which], part = smooth0(rows, from, to) * yokeFrom, off = which ? rows >= sleeves[1][2] : rows >= sleeves[0][1] + .15
    sleeve.show(off ? 0 : part, time + 3, pace > .02 && !off && rows < sleeves[1][1] ? .5 - .5 * Math.cos(this.beat * 2 * Math.PI + 2.1) : .15)
    sleeve.root.rotation.set(-.38, afiSits.yaw, 0, 'YXZ'); this.before(afiSits, 0, .84, .34, sleeve.root.position)
    this.root.updateMatrixWorld(true)
    const into = m0.copy(body.root.matrix).invert()
    // The first one waits on the bench beside him.
    const laid = m1.makeRotationFromEuler(e0.set(-1.50, -.25, 0, 'YXZ')).setPosition(afiSits.x + .30, bench.high + .03, afiSits.z - .10)
    const early = rows >= sleeves[0][1] + .15, late = rows >= sleeves[1][2], needles = sleeve.root.matrix
    if (early && rows < brought[0][0]) { between(needles, laid, smooth(rows, sleeves[0][1] + .15, sleeves[0][2] + .4), m2); body.sleeve(0, m2.premultiply(into), 0) } else body.sleeve(0, early ? m2.copy(laid).premultiply(into) : undefined, smooth0(rows, ...brought[0]))
    body.sleeve(1, late ? m2.copy(needles).premultiply(into) : undefined, smooth0(rows, ...brought[1]))
    // ---- four hands
    for (const [n, piece, sit, who] of [[0, body, aronSits, aron], [1, sleeve, afiSits, afi]] as const) {
      for (const h of [0, 1] as const) {
        // His right hand is on the lens's left.
        const r = hands[2 * n + h], g = 1 - h
        r.flat = false
        r.at.copy(piece.grip[g]).applyMatrix4(piece.root.matrix); r.way.copy(piece.run[g]).negate().transformDirection(piece.root.matrix)
        this.way(sit, 0, -.92, -.35, r.palm)
      }
      who.step(dt, time + n * 1.7, { hands: [hands[2 * n], hands[2 * n + 1]], look: rows >= total - .01 && n === 0 ? undefined : (n && rows > 35 ? body : piece).root.getWorldPosition(w0).applyMatrix4(this.rooms.light.from), smile: rows > neckFrom ? .8 : .5 })
    }
    // ---- the balls lie on the bench, one on each side of Aron, and the thread comes up from them
    this.lie(rows)
    if (step > 0) { balls[0].mesh.rotation.x += step * .35; if (rows > yokeFrom && rows < neckFrom) balls[1].mesh.rotation.x += step * .30 }
    const work_ = body.thread(l0).applyMatrix4(body.root.matrix)
    for (const i of [0, 1] as const) {
      const t = threads[i][1], b = balls[i], on = i ? rows > yokeFrom && rows < neckFrom : rows > .05 && rows < total
      t.mesh.visible = on
      if (on) t.lay([l1.set(b.mesh.position.x, b.mesh.position.y + b.radius * .9, b.mesh.position.z), l2.lerpVectors(l1, work_, .5).add(l3.set(0, -.045, .07)), work_], 0)
    }
  }

  private lie(rows: number) {
    const { balls } = this
    balls[0].set(Math.max(.05, 1 - rows / total * .8)); balls[1].set(Math.max(.05, 1 - Math.max(0, rows - yokeFrom) / 18 * .35))
    balls.forEach((b, i) => b.mesh.position.set(i ? 1.07 : .455, bench.high + b.radius, -.90))
  }

  // ---------- over his head ----------
  private dress(dt: number, time: number, work: Work) {
    const { aron, afi, worn, hands } = this, u = work.share('dress'), sleeves_ = work.act.id === 'sleeves' ? work.t : work.share('sleeves') * 3.4, shown = smooth(sleeves_, .5, 1.3)
    for (const [, t] of this.threads) t.mesh.visible = false
    this.lie(total)
    const sleeve = this.before(aronStands, .10, .66, .36, l1)
    aron.step(dt, time, { up: 1 - smooth(sleeves_, .1, .5), show: shown, look: shown > .05 ? sleeve : undefined, smile: sleeves_ > .3 ? 1 : .7 })
    // It goes down along his arms, so they are where they are before it is.
    worn.yoke = work.yoke; worn.show(true); worn.up = 62 * (1 - smooth(u))
    const hold = sleeves_ < .35
    for (const h of [0, 1] as const) {
      const side = h ? 1 : -1, r = hands[2 + h]
      r.flat = false
      worn.hold(side, r.at); this.chest(r.at)
      this.way(afiStands, -side * .75, .35, .5, r.way); this.way(afiStands, 0, -.7, .7, r.palm)
    }
    afi.step(dt, time, { hands: hold ? [hands[2], hands[3]] : undefined, look: l0.set(aron.stand.x, 1.0, aron.stand.z + .1), smile: .8 })
  }
  /** From the centimetres of Aron's chest to the room. */
  private chest(p: T.Vector3) { const body = this.trunk ??= named(this.aron.hero.rig, 'Body')!; body.updateWorldMatrix(true, false); return p.applyMatrix4(body.matrixWorld).applyMatrix4(this.rooms.light.from) }
  private trunk?: T.Object3D

  // ---------- the lens ----------
  /** The pattern he chose, on the wall over their heads. */
  sample(work: Work, eye: T.Vector3, aim: T.Vector3) { eye.set(-.50, 1.62, 1.90); aim.set(wall.x + (work.yoke - 1) * this.samples.apart, wall.y, wall.z); return 9 }
  lens(work: Work, eye: T.Vector3, aim: T.Vector3): number {
    const id = work.act.id
    if (id === 'spin-1' || id === 'spin-2' || id === 'kitchen') { const u = smooth((work.share('spin-1') + work.share('spin-2')) / 2); eye.set(mix(-.04, .10, u), 1.28, mix(2.16, 1.96, u)); aim.set(mix(-.06, .04, u), .66, -.9); return 42 }
    if (id === 'samples' || id === 'pick') { eye.set(wall.x, 1.58, -1.34); aim.set(wall.x, 1.50, wall.z); return 34 }
    if (work.at < 15) {
      // Both of them with their needles, and once the sleeves are on, Aron alone with the yoke, from his hair to the hem of it, and nobody cut in two beside him.
      const near = smooth(work.share('knit') * total, 29, 37)
      eye.set(mix(.92, .97, near), mix(1.12, 1.10, near), mix(.58, .46, near)); aim.set(mix(1.05, .41, near), mix(.87, .785, near), mix(-.90, -.95, near))
      return mix(46, 29.5, near)
    }
    // One picture for all of the dressing: both of them from top to toe.
    this.before(aronStands, .30, 1.12, 2.35, eye); aim.set(aronStands.x + .02, .68, aronStands.z)
    return 48
  }
  /** The needles again, for whoever goes back to an earlier part. */
  undress() { this.worn.show(false) }
  dispose() { this.company.root.removeFromParent() }
}
/** Seconds into the act at which one thing becomes another: the lens has nothing but the window and the evening in its picture, or nothing but the sample on the wall. */
export const swapAt = { kitchen: 1.95, dressing: 1.75, outside: 2.15 } as const
/** Which of the touches of the needles are heard. */
export const heard = [1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0] as const
const smooth0 = (v: number, a: number, b: number) => Math.max(0, Math.min(1, (v - a) / (b - a)))
const w0 = V(), w1 = V(), w2 = V(), l0 = V(), l1 = V(), l2 = V(), l3 = V(), l4 = V(), m0 = new T.Matrix4(), m1 = new T.Matrix4(), m2 = new T.Matrix4(), e0 = new T.Euler()
const p0 = V(), p1 = V(), s0 = V(), q0 = new T.Quaternion(), q1 = new T.Quaternion()
function between(from: T.Matrix4, to: T.Matrix4, u: number, out: T.Matrix4) { from.decompose(p0, q0, s0); to.decompose(p1, q1, s0); p0.lerp(p1, u); p0.y += .10 * Math.sin(Math.PI * u); return out.compose(p0, q0.slerp(q1, u), s0.set(1, 1, 1)) }
function named(root: T.Object3D, name: string) { let found: T.Object3D | undefined; root.traverse(o => { if (!found && o.name === name) found = o }); return found }
/** The part of a line of places between two shares of it. */
function cutLine(points: readonly T.Vector3[], from: number, to: number) {
  if (from <= 0 && to >= 1) return points
  const n = points.length - 1, at = (u: number) => { const k = Math.min(n - 1, Math.floor(u * n)); return new T.Vector3().lerpVectors(points[k], points[k + 1], u * n - k) }
  const a = Math.min(from, .98), b = Math.max(to, a + .02), inner = points.filter((_, i) => i / n > a + .02 && i / n < b - .02)
  return [at(a), ...inner, at(b)]
}
