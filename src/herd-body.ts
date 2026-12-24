import * as T from 'three'
import { coatRow, sheepCoats } from './creatures/coats'
import { Herd } from './creatures/herd'
import { packOf } from './creatures/pack'
import { Beast, near, Rig, sheepWay } from './creatures/rig'
import { cryOut, ring, singing } from './ear'
import { HerdAir } from './herd-air'
import type { Flock, News, Sheep } from './herd-mind'
import type { SkyLight } from './sky'

// The bodies and voices of a flock (herd-mind.ts). Each sheep gets the modelled
// animal of the valley with its own coat, horns and size; what the mind says it
// does, the body does in its own time: ears, jaw, knees, wool and breath.

export interface FlockSetting {
  ground(x: number, z: number): number
  light: SkyLight
  winter?: boolean
  /** The height of the water where there is some, for those that swim. */
  water?(x: number, z: number): number | undefined
  /** Whether the leader's bell is heard. */
  bell?: boolean
  /** Metres a grown ewe is larger than life, so that a child sees her from a seat. */
  scale?: number
  /** Said for everything that happens to one of them, after the body has answered it. */
  heard?(news: News, sheep: Sheep): void
}
const at = new T.Vector3(), m = new T.Matrix4()
/** How deep a swimming sheep lies: the head and the ridge of the back stay dry. */
const draught = .50

export class FlockBody {
  readonly root = new T.Group()
  readonly air: HerdAir
  readonly beasts: Beast[] = []
  private readonly herd?: Herd
  private readonly plain?: T.InstancedMesh
  private readonly places: number[] = []
  private readonly puffs: number[] = []
  private readonly mouth: number
  private clock = 0
  private quiet = 0
  /** 0 to 1: how much there is to hear of them. A film turns it down. */
  voice = 1

  constructor(readonly flock: Flock, private readonly set: FlockSetting) {
    const pack = packOf('sheep'), { sheep } = flock, scale = set.scale ?? 1.16
    this.root.name = 'Hjörðin'
    this.air = new HerdAir(set.light, set.winter ? 0xe8eef2 : undefined)
    this.root.add(this.air.mesh)
    singing(['ewe', 'lamb', 'dog'])
    this.mouth = pack?.bone('head') ?? 0
    for (const s of sheep) {
      const b = new Beast(s.x, s.z, s.yaw, s.size * scale, s.seed), horn = s.kind === 'ram' || s.kind === 'leader' ? 2 : s.kind === 'ewe' && s.seed < .62 ? 1 : 0
      b.coat = [...coatRow(sheepCoats[s.coat] ?? sheepCoats.white), horn]
      // A lamb is all head and legs, the ram all neck, the leader long in the leg. And no two ewes are alike.
      const q = s.seed * 7.31 % 1
      if (s.kind === 'lamb') { b.big = 1.24 + .08 * q; b.broad = .80 + .06 * s.seed; b.deep = .84; b.neck = .88 }
      else if (s.kind === 'ram') { b.big = 1.12; b.broad = 1.08; b.deep = 1.06; b.neck = 1.30 }
      else if (s.kind === 'leader') { b.big = 1.0; b.broad = .90; b.deep = .90; b.neck = .96 }
      else { b.big = .97 + .09 * q; b.broad = .94 + .15 * s.seed; b.deep = .95 + .10 * q }
      if (set.winter) b.snow = .12 + .2 * s.seed
      this.beasts.push(b)
      this.puffs.push(1 + 2 * s.seed)
      this.places.push(s.x, s.z)
    }
    if (pack) {
      this.herd = new Herd(pack, new Rig(pack, sheepWay), sheep.length, 'flock of the round-up', pack.measure.tall, undefined, set.light === 'aurora')
      this.herd.beasts.push(...this.beasts)
      this.root.add(this.herd.root)
    } else {
      // Without the models (a test, an old copy) they are white barrels that move.
      this.plain = new T.InstancedMesh(new T.CapsuleGeometry(.3, .5, 3, 8).rotateX(Math.PI / 2).translate(0, .55, 0), new T.MeshLambertMaterial(), sheep.length)
      this.plain.frustumCulled = false
      this.root.add(this.plain)
    }
  }
  /** Where the mouth of one is, in the world. */
  muzzle(i: number, into: T.Vector3) {
    const b = this.beasts[i]
    if (!this.herd) return into.set(b.x, b.y + .8 * b.size, b.z)
    this.herd.bone(i, this.mouth, m)
    const [x, y, z] = packOf('sheep')!.measure.muzzle
    return into.set(x, y, z).applyMatrix4(m)
  }
  /** The bone of its head: turns a point of the model as it was drawn into the world. */
  headOf(i: number, into: T.Matrix4) { if (this.herd) this.herd.bone(i, this.mouth, into); else { const b = this.beasts[i]; into.makeRotationY(b.yaw).setPosition(b.x, b.y, b.z) } }
  private readonly stand = (x: number, z: number) => {
    const y = this.set.ground(x, z), w = this.set.water?.(x, z)
    return w === undefined ? y : Math.max(y, w - draught)
  }
  /** How many are drawn near, middle and far. */
  get drawn() { return this.herd?.drawn }

  /** After flock.update. eyes: where the lenses stand. */
  update(dt: number, eyes: readonly T.Vector3[]) {
    const { flock, beasts, air, set, places } = this, clock = this.clock += dt, eye = eyes[0], cold = set.light !== 'day'
    this.quiet -= dt
    flock.sheep.forEach((s, i) => {
      const b = beasts[i], still = s.pace < .25, d = Math.hypot(eye.x - s.x, eye.z - s.z)
      if (Math.hypot(b.x - s.x, b.z - s.z) > Math.max(3, 60 * dt)) b.fresh = true
      b.x = places[2 * i] = s.x
      b.z = places[2 * i + 1] = s.z
      b.yaw = s.yaw
      b.vx = s.vx; b.vz = s.vz
      // Up on somebody's back: as high as she is, lying down.
      const host = s.up > 0 && s.host >= 0 ? flock.sheep[s.host] : undefined
      b.air = s.up > 0 ? Math.max(s.air, s.up * (.50 * (host?.size ?? 1) * (set.scale ?? 1.16)) + .55 * Math.sin(Math.PI * s.up) * .6) : s.air
      b.tuck = s.stiff ? 0 : Math.min(1, s.air * 2.6)
      const swim = s.act === 'wade' && s.air <= 0 && s.wet > 0
      b.lie = s.act === 'lie' && still ? 1 : 0
      b.graze = still && (s.act === 'graze' || s.act === 'stand' && s.seed > .8 && s.kept >= 0) && s.heed < .35 && s.fear < .15 ? 1 : 0
      b.chew = still && !b.graze && s.fear < .2 ? 1 : 0
      b.look = s.heed > .2 || s.act === 'balk' ? 1 : d < 9 && !b.graze ? .8 : 0
      if (s.heed > .2 || s.act === 'balk') { b.lookX = s.seenX; b.lookZ = s.seenZ; b.lookY = b.y + .9 }
      else { b.lookX = eye.x; b.lookZ = eye.z; b.lookY = eye.y }
      b.perk = near(b.perk, Math.max(s.heed, s.act === 'balk' ? .9 : 0, swim ? 1 : 0), 7, dt)
      b.alarm = near(b.alarm, s.fear > .3 ? Math.min(1, s.fear * 1.3) : 0, 8, dt)
      b.shake = s.shake > 0 ? 1 : 0
      b.wet = near(b.wet, s.wet, 5, dt)
      b.mud = s.mud
      b.paw = s.paw
      const t = (clock + s.seed * 11) % (2.6 + 3 * s.seed)
      b.blink = t < .16 ? Math.sin(Math.PI * t / .16) : 0
      if (d > 34) return
      // Breath: one cloud out of the nose for each time the ribs go in.
      if (cold && (this.puffs[i] -= dt * (1 + 2.2 * Math.min(1, s.pace / 5 + s.fear))) < 0) {
        this.puffs[i] = 1.7 + .9 * s.seed
        if (d < 22) {
          this.muzzle(i, at)
          const sx = Math.sin(s.yaw), sz = Math.cos(s.yaw)
          air.add('breath', at.x, at.y, at.z, s.vx * .7 + sx * .8, .05, s.vz * .7 + sz * .8, 1.3 + .5 * s.seed, .05, .24)
          if (s.wet > .3) air.add('steam', s.x, b.y + .75 * b.size, s.z, s.vx * .4, .3, s.vz * .4, 2.2, .20, .5)
        }
      }
      if (s.shake > .15) {
        // Out to both sides, as the back turns to and fro: a wheel of drops with a mist in it.
        for (let n = Math.floor(dt * (d < 14 ? 110 : 45) + Math.random()); n > 0; n--) {
          const side = Math.random() < .5 ? -1 : 1, lift = Math.random() * 1.9, out = 1.6 + 2.2 * Math.random(), along = (Math.random() - .5) * .9, cx = Math.cos(s.yaw) * side, cz = -Math.sin(s.yaw) * side
          air.add('drop', s.x + .28 * cx + along * Math.sin(s.yaw), b.y + (.55 + .35 * Math.random()) * b.size, s.z + .28 * cz + along * Math.cos(s.yaw), out * cx + (Math.random() - .5), .9 + 1.8 * lift, out * cz + (Math.random() - .5), .5 + .4 * Math.random(), .012 + .018 * Math.random())
        }
        if (Math.random() < dt * 5) air.add('steam', s.x, b.y + .8 * b.size, s.z, Math.random() - .5, .5, Math.random() - .5, 1.1, .3, .6)
      }
      if (swim && Math.random() < dt * 9) air.add('drop', s.x + .4 * Math.sin(s.yaw), (set.water?.(s.x, s.z) ?? b.y) + .06, s.z + .4 * Math.cos(s.yaw), s.vx * .4 + Math.random() - .5, .9 + Math.random(), s.vz * .4 + Math.random() - .5, .45, .02 + .025 * Math.random())
      if (s.pace > 3 && s.air <= 0 && Math.random() < dt * s.pace * .55) {
        const back = .4 * b.size
        air.add(Math.random() < .5 ? 'turf' : 'dust', s.x - Math.sin(s.yaw) * back, b.y + .05, s.z - Math.cos(s.yaw) * back, -s.vx * .12 + Math.random() - .5, .7 + 1.2 * Math.random(), -s.vz * .12 + Math.random() - .5, .6 + .5 * Math.random(), .02 + .03 * Math.random(), .18)
      }
    })
    for (const n of flock.news) {
      const s = flock.sheep[n.id], b = beasts[n.id], d = Math.hypot(eye.x - s.x, eye.z - s.z)
      if (n.what === 'land') { b.bounce = 1.1 + n.force; if (d < 40) for (let k = 0; k < 3; k++) air.add('turf', s.x, b.y + .05, s.z, Math.random() * 2 - 1, .8 + Math.random(), Math.random() * 2 - 1, .6, .03) }
      if (n.what === 'splash') { air.splash(s.x, set.water?.(s.x, s.z) ?? b.y, s.z, s.vx, s.vz, 1 + .3 * s.size, d < 45 ? 16 : 5); b.bounce = 1.6 }
      if (n.what === 'leap' || n.what === 'startle') b.bounce = -1
      if ((n.what === 'bleat' || n.what === 'bolt' || n.what === 'back') && this.quiet <= 0 && this.voice > 0 && d < 160) {
        cryOut(s.kind === 'lamb' ? 'lamb' : 'ewe', s.x, b.y + .8, s.z, (n.what === 'bleat' ? 3 : 7) + 4 * n.force - 12 * (1 - this.voice))
        this.quiet = .16 + .5 * Math.random()
      }
      set.heard?.(n, s)
    }
    flock.news.length = 0
    this.herd?.update(dt, eyes, this.stand)
    if (this.plain) {
      flock.sheep.forEach((s, i) => { m.makeRotationY(s.yaw).setPosition(s.x, (beasts[i].y = this.stand(s.x, s.z)) + s.air, s.z); this.plain!.setMatrixAt(i, m) })
      this.plain.instanceMatrix.needsUpdate = true
    }
    const l = flock.leader
    if (set.bell !== false) ring('kolla', l.x, beasts[0].y, l.z, Math.max(.05, l.pace))
    air.update(dt)
  }
  dispose() { this.herd?.dispose() }
}
