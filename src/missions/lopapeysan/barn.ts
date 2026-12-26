import * as T from 'three'
import { makeTool } from '../../hands-tools'
import { Ewes, type Place } from '../../wool-ewe'
import type { Quiet, Reach } from '../../wool-people'
import type { Rooms } from '../../wool-rooms'
import { facing, sit } from '../../wool-seat'
import { leaves, type Work } from './work'

// The sheep house: afi has the ewe between his knees and turns her, Aron has the
// clipper, and the fleece comes off in one soft sheet. Metres of the room.

const smooth = (v: number, a = 0, b = 1) => { const u = Math.max(0, Math.min(1, (v - a) / (b - a))); return u * u * (3 - 2 * u) }
const mix = (a: number, b: number, u: number) => a + (b - a) * u
/** Where the white one is shorn, and then the brown one. */
const spots = [{ x: .35, z: -.75 }, { x: -1.75, z: -.75 }] as const
/** Which way each fleece is drawn out on the floor: towards the lens, and to the left of it. */
export const lays = [-.55, -.15] as const
const boots = [.64, .34] as const, aronYaw = -2.06
const places = spots.map(({ x, z }, i): Place => ({ x, z, lay: lays[i], posts: [{ x: x + boots[0], z: z + boots[1], r: .15, high: .42 }] })) as unknown as readonly [Place, Place]
/** Where the brown one waits, and where both go when they are done. */
const waits = { x: -1.72, z: -1.60, yaw: 1.05 }, goes = [{ x: 2.02, z: -1.02 }, { x: .05, z: -1.30 }] as const
/** From the rack the white one comes back, in her short wool, and stands and watches the brown one. */
const watch = { x: 1.25, z: -1.72, yaw: -1.25 }, comes = [1.0, 6.2] as const
/** Seconds into the walk away: she stands up, shakes once, goes; and everybody has gone to the brown one while the lens looks at the rack. */
const stand = [.45, 2.3] as const, shake = [2.35, 3.15] as const, walk = [3.0, 5.5] as const, over = 5.75

export class Barn {
  readonly ewes?: Ewes
  private readonly clipper: T.Group
  private readonly tool = makeTool('shears')
  private readonly at = new T.Vector3()
  private readonly out = new T.Vector3()
  private readonly along = new T.Vector3()
  private readonly eyes = [new T.Vector3(), new T.Vector3()] as const
  private readonly palms: [Reach, Reach] = [{ at: new T.Vector3(), way: new T.Vector3(), palm: new T.Vector3(), flat: true }, { at: new T.Vector3(), way: new T.Vector3(), palm: new T.Vector3(), flat: true }]
  private readonly fist: Reach = { at: new T.Vector3(), way: new T.Vector3(), palm: new T.Vector3() }
  private readonly calm: Reach = { at: new T.Vector3(), way: new T.Vector3(), palm: new T.Vector3(), flat: true }
  private swing = 0
  private turnBy = .75
  private spot: 0 | 1 = 0
  private fresh = true
  /** What the clipper sounds like now. */
  readonly hum = { clip: 0, wool: 0 }

  constructor(private readonly rooms: Rooms, private readonly aron: Quiet, private readonly afi: Quiet) {
    const { light } = rooms, ewes = this.ewes = Ewes.of(light, places)
    if (ewes) { rooms.ctx.root.add(ewes.herd.root); for (const { mesh } of ewes.insides) rooms.barn.add(mesh) }
    // The clipper lies in his left fist, the one the lens sees, and points out past his thumb.
    const { root } = this.tool
    const paints = new Map<T.Material, T.Material>()
    root.traverse(o => { if (o instanceof T.Mesh) { let m = paints.get(o.material); if (!m) { m = (o.material as T.Material).clone(); light.indoors(m); paints.set(o.material, m) } o.material = m; o.castShadow = true } })
    const holder = this.clipper = new T.Group()
    holder.add(root); holder.rotation.x = -Math.PI / 2; holder.scale.setScalar(118); holder.position.set(0, 1, 0)
    aron.hero.hand(1).add(holder)
  }
  /** The clipper stays in the house when they stand before the door. */
  show(on: boolean, clipper = on) { this.clipper.visible = clipper; if (this.ewes) this.ewes.herd.root.visible = on }
  /** Both in their wool, or both as they are when the clipper has been all the way round. */
  wool(on: boolean) { if (on) this.ewes?.reset(); else for (const i of [0, 1]) this.ewes?.shear(i) }
  /** Everybody is there at once, nobody walked. */
  jump() { this.fresh = true }

  /** Where everybody stands in this act. */
  private stage(work: Work, dt: number) {
    const { ewes, aron, afi } = this, id = work.act.id, away = id === 'away-1' ? work.t : work.share('away-1') >= 1 ? 99 : 0, leave = id === 'away-2' ? work.t : id === 'kitchen' ? leaves + work.t : 0
    const now = away >= over ? 1 : 0, back = id === 'brown-1' ? work.t : work.share('brown-1') >= 1 ? 99 : 0
    if (now !== this.spot || this.fresh) {
      this.spot = now
      const { x, z } = spots[now]
      aron.place(x + boots[0], z + boots[1], aronYaw); afi.place(x, z - .42, 0)
    }
    if (!ewes) return
    for (const i of [0, 1] as const) {
      const a = ewes.at[i], b = ewes.ewes[i], t = i ? leave : away, was = { x: a.x, z: a.z }, here = i === 0 || now === 1
      // ---- which flank is to the lens, and how far afi has turned her
      const turned = i ? work.share('turn-2') : work.share('turn-1'), side = smooth(turned)
      let x: number = spots[i].x, z: number = spots[i].z, yaw = mix(facing[0], facing[1], side) + (t > 0 ? 0 : this.swing), k = 1 - smooth(t, stand[0], stand[1])
      if (!here) { ({ x, z, yaw } = waits); k = 0 }
      const u = smooth(t, walk[0], i ? walk[1] + 1.2 : walk[1])
      // She comes up with her head a little away from the lens, so that Aron does not hide her face.
      if (here && t > 0) yaw += .42 * smooth(t, stand[0], stand[1])
      if (here && u > 0) {
        const to = goes[i], way = Math.atan2(to.x - x, to.z - z)
        yaw = mix(yaw, way, smooth(t, walk[0] - .3, walk[0] + 1.3)); yaw = mix(yaw, i ? 1.9 : 1.62, smooth(u, .72, 1))
        x = mix(x, to.x, u); z = mix(z, to.z, u)
      }
      if (i === 0 && back > 0) {
        const w = smooth(back, comes[0], comes[1])
        x = mix(x, watch.x, w); z = mix(z, watch.z, w)
        // Round by the lens's side, and in the end her face to the other two.
        yaw = mix(yaw, Math.atan2(watch.x - goes[0].x, watch.z - goes[0].z), smooth(back, comes[0] - .8, comes[0] + 1.6)); yaw = mix(yaw, watch.yaw, smooth(back, comes[1] - 1.8, comes[1]))
      }
      const jump = this.fresh || Math.hypot(x - was.x, z - was.z) > .3
      a.x = x; a.z = z; a.yaw = yaw
      a.vx = jump || dt <= 0 ? 0 : (x - was.x) / dt; a.vz = jump || dt <= 0 ? 0 : (z - was.z) / dt
      if (jump) b.fresh = true
      sit(b, k)
      b.graze = .62 * smooth(k, 0, .6); if (jump) b.neckDown = b.graze
      // One shake of her new short wool.
      b.shake = smooth(t, shake[0], shake[0] + .15) * (1 - smooth(t, shake[1] - .25, shake[1]))
      const look = ewes.looks[i]
      b.look = here && t <= 0 ? 0 : .5
      look[0] = here ? x + 1.5 : spots[0].x; look[1] = .55; look[2] = here ? z + 1 : spots[0].z + .3
    }
  }
  /** Which ewe is at hand, and which flank; undefined between two. */
  private at_(work: Work): readonly [0 | 1, 0 | 1] | undefined { switch (work.act.id) { case 'white-1': return [0, 0]; case 'white-2': return [0, 1]; case 'brown-1': return [1, 0]; case 'brown-2': return [1, 1] } }

  /** step: seconds of work done in this frame. second: whether afi's own hand is on her, when two play. */
  update(dt: number, time: number, work: Work, step: number, steer: number, second: boolean) {
    const { ewes, aron, afi, at, out, along, palms, fist, calm, eyes, hum } = this, now = this.at_(work)
    // He turns her a little with every stroke, and more when the second seat holds his key.
    this.turnBy += ((second ? 1 : .7) - this.turnBy) * (1 - Math.exp(-dt * 2))
    if (now && ewes) {
      const clip = ewes.clips[now[0]][now[1]]
      if (step > 0) clip.move(step, steer)
      // The place of the comb comes round to Aron, so the end of a stroke is as near to him as its beginning.
      const goal = (clip.col / 24 - .5) * clip.way * .70 * this.turnBy
      this.swing += (goal - this.swing) * (1 - Math.exp(-dt * 3.5))
    } else this.swing *= Math.exp(-dt * 3)
    // What an act before left undone is done.
    if (ewes) for (const [i, side, id] of [[0, 0, 'white-1'], [0, 1, 'white-2'], [1, 0, 'brown-1'], [1, 1, 'brown-2']] as const) if (work.share(id) >= 1 && !ewes.clips[i][side].done) ewes.clips[i][side].finish()
    this.stage(work, dt)
    const { spot } = this, s = spots[spot], id = work.act.id, busy = !!now
    // ---- the clipper
    let hand: Reach | undefined, rest: Reach | undefined
    hum.clip = work.pace * +busy; hum.wool = 0
    if (now && ewes) {
      const clip = ewes.clips[now[0]][now[1]]
      ewes.comb(now[0], now[1], at, out, along)
      const lift = 1 - clip.down
      hum.wool = clip.down
      at.addScaledVector(out, .008 + .07 * lift)
      // Its handle lies along her skin towards him, a hand's breadth out of the wool.
      a.set(aron.stand.x - .10, .78, aron.stand.z + .06).sub(at); a.addScaledVector(out, -a.dot(out)).normalize().addScaledVector(along, -.35).addScaledVector(out, .62).normalize()
      fist.way.copy(a).negate(); fist.palm.copy(out).negate()
      fist.at.copy(at).addScaledVector(a, .185)
      hand = fist
      // His other hand lies on her where the wool is off already.
      const near = clip.way > 0 ? 4.5 : 19.5
      ewes.on(now[0], now[1], Math.max(2.5, Math.min(20, clip.row - 6)), near, b, c, d)
      calm.at.copy(b).addScaledVector(c, .012); calm.palm.copy(c).negate(); calm.way.set(-.5, -.35, -.2).normalize()
      rest = calm
      if (work.pace > .02) this.tool.act(time)
    }
    // ---- afi's hands: flat on her shoulders, one on each side; off when she is to go
    const t = id === 'away-1' ? work.t : id === 'away-2' ? work.t : 0, on = busy || id.startsWith('turn') || t > 0 && t < stand[0] + .15 || id === 'away-1' && work.t > over
    for (const k of [0, 1] as const) {
      const side = k ? 1 : -1, p = palms[k]
      p.at.set(s.x + side * .185, .80, s.z + .02); p.palm.set(-side, -.12, 0).normalize(); p.way.set(-side * .10, -.45, .9).normalize()
    }
    eyes[0].copy(now ? at : at.set(s.x, .55, s.z)); eyes[1].set(s.x + .05, .72, s.z + .12)
    const away = id === 'away-1' && work.t > stand[0] && work.t < over ? eyes[1].set(ewes?.at[0].x ?? 1, .6, ewes?.at[0].z ?? 0) : id === 'away-2' && work.t > stand[0] ? eyes[1].set(ewes?.at[1].x ?? 0, .6, ewes?.at[1].z ?? 0) : undefined
    aron.step(dt, time, { hands: [rest, hand], look: away ?? eyes[0], smile: away ? .9 : .5 })
    afi.step(dt, time, { hands: on ? palms : undefined, look: eyes[1], smile: .6 })
    this.fresh = false
    // ---- what stands in the light of the lamp
    const { ball } = this.rooms.light
    for (const i of [0, 1] as const) { const a = ewes?.at[i]; if (a) ball[i].set(a.x, i === spot && !away ? .42 : .55, a.z, .25) }
    aron.balls(this.rooms.light.from, ball[3], ball[2]); afi.balls(this.rooms.light.from, ball[5], ball[4])
  }
  /** Once the lens is known: the animals, their wool and the sheets. */
  draw(dt: number, lens: T.Vector3) { const y = this.rooms.house.position.y; this.ewes?.update(dt, lens, () => y) }

  // ---------- the lens ----------
  /** From above, so that the whole fleece is in the picture as it comes down, and afi with his cap. */
  lens(work: Work, eye: T.Vector3, aim: T.Vector3): number {
    const { ewes } = this, id = work.act.id, wide = 43
    // The brown one from the other side: the post by the wall is out of the picture, and the white one stands in it.
    const at = (i: 0 | 1, near: number) => { const { x, z } = spots[i], side = i ? .50 : -.35; eye.set(x + side + .12 * near, 1.60 - .06 * near, z + 3.37 - .25 * near); aim.set(x + (i ? .42 : -.04), .52, z) }
    const first = (work.share('white-1') + work.share('white-2')) / 2, next = (work.share('brown-1') + work.share('brown-2')) / 2
    if (id === 'away-1') {
      at(0, 1)
      // With her to the rack, and from there back over the white fleece to the brown one.
      const x = ewes?.at[0].x ?? spots[0].x, go = smooth(work.t, 2.7, 5.2), back = smooth(work.t, 6.0, 9.2)
      eye.lerp(a.set(1.02, 1.20, 1.22), go); aim.lerp(b.set(Math.max(spots[0].x + .06, x + .45 * go), .56, mix(spots[0].z, goes[0].z, go)), smooth(work.t, 2.2, 3.4))
      c.copy(eye); d.copy(aim); at(1, 0)
      eye.lerpVectors(c, e.copy(eye), back); aim.lerpVectors(d, e.copy(aim), back)
      return mix(mix(wide, 33, go), wide, back)
    }
    if (work.share('away-1') < 1) at(0, first)
    else at(1, next)
    return wide
  }
  /** 1 in the room, 0 under the sky. */
  set inside(v: number) { for (const u of this.ewes?.inside ?? []) u.value = v }

  /** On the meadow before the door in the evening: both stand still, one on each side of him. */
  pasture(dt: number, lens: T.Vector3, where: readonly (readonly [x: number, z: number, yaw: number])[]) {
    const { ewes, rooms } = this
    if (!ewes) return
    where.forEach(([x, z, yaw], i) => {
      const at_ = ewes.at[i], b = ewes.ewes[i]
      if (Math.hypot(at_.x - x, at_.z - z) > .05) b.fresh = true
      Object.assign(at_, { x, z, yaw, vx: 0, vz: 0 }); sit(b, 0); b.graze = 0; b.look = .55; b.shake = 0
      const l = ewes.looks[i]; l[0] = i ? -.4 : 3.0; l[1] = .5; l[2] = -9
    })
    ewes.update(dt, lens, rooms.ctx.ground)
  }
  dispose() { this.ewes?.dispose() }
}
const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), d = new T.Vector3(), e = new T.Vector3()
