import * as T from 'three'
import { builds, heroPose, type Curl, type HandShape, type HeroPose, type V3 } from './story-acting'
import type { Hero } from './story-acting-rig'

// Aron and afi at quiet work: they stand or sit still, their hands are where the
// work is, and the body bends as far as the hands need. Metres of the room.

const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
const wrap = (v: number) => v - 2 * Math.PI * Math.round(v / (2 * Math.PI))
const fist: Curl = [.75, .9, .95, .95, .95], soft: Curl = [.12, .22, .28, .32, .38]
/** What a hand is to do. fist: closed round something that points along `way`. flat: laid on something, the palm that way, the fingers along `way`. */
export interface Reach { at: T.Vector3; way: T.Vector3; palm: T.Vector3; flat?: boolean; curl?: Curl }
interface Doing {
  /** His right hand, then his left. Without one the arm hangs, or rests on the knee. */
  hands?: readonly [Reach | undefined, Reach | undefined]
  /** What he looks at. */
  look?: T.Vector3
  /** Arms straight up, 0 to 1; and out in front of him to look at his sleeves. */
  up?: number
  show?: number
  smile?: number
}
const euler = new T.Euler(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), d = new T.Vector3()
interface Held { at: T.Vector3; off: T.Vector3; way: T.Vector3; palm: T.Vector3; flat: boolean; curl: Curl; w: number }
const held = (): Held => ({ at: new T.Vector3(), off: new T.Vector3(), way: new T.Vector3(0, 0, 1), palm: new T.Vector3(0, -1, 0), flat: false, curl: soft, w: 0 })

function part(root: T.Object3D, name: string) {
  let found: T.Object3D | undefined
  root.traverse(o => { if (!found && o.name === name) found = o })
  if (!found) throw Error('Nobody has a ' + name)
  if (found instanceof T.Mesh && !found.geometry.boundingBox) found.geometry.computeBoundingBox()
  return found
}

export class Quiet {
  readonly root = new T.Group()
  /** Where he is and which way he faces, in the room; and the height of what he sits on in centimetres. */
  readonly stand = { x: 0, y: 0, z: 0, yaw: 0, seat: 0 }
  private lean = 0
  private drop = 0
  private twist = 0
  private fore = 0
  private yaw = 0
  private pitch = 0
  private smile = .5
  private fresh = true
  /** What each hand had last, and how much it still has it: a hand comes and goes softly. */
  private readonly held: [Held, Held] = [held(), held()]
  private raised = 0
  private shown = 0
  constructor(readonly hero: Hero) { hero.rig.position.set(0, 0, 0); hero.rig.rotation.set(0, 0, 0); this.root.add(hero.rig); this.root.name = 'At work · ' + hero.who; this.skull = part(hero.rig, 'Head · surface'); this.chest = part(hero.rig, 'Body') }
  private readonly skull: T.Object3D
  private readonly chest: T.Object3D
  /** His head and his chest as two balls for the light of the room, where they are in this picture. from: the valley's metres into the room's. */
  balls(from: T.Matrix4, head: T.Vector4, chest: T.Vector4) {
    const { skull, chest: body } = this, child = this.hero.who === 'aron', box = (skull as T.Mesh).geometry.boundingBox!
    skull.updateWorldMatrix(true, false); box.getCenter(a).applyMatrix4(skull.matrixWorld).applyMatrix4(from); head.set(a.x, a.y, a.z, .15)
    body.updateWorldMatrix(true, false); a.set(0, child ? 17 : 27, 0).applyMatrix4(body.matrixWorld).applyMatrix4(from); chest.set(a.x, a.y, a.z, child ? .165 : .22)
  }
  place(x: number, z: number, yaw: number, seat = 0, y = 0) { Object.assign(this.stand, { x, y, z, yaw, seat }); this.fresh = true }

  /** From the room to the centimetres between his soles. */
  own(p: T.Vector3, out: T.Vector3) { const { x, y, z, yaw } = this.stand, dx = p.x - x, dz = p.z - z, s = Math.sin(yaw), k = Math.cos(yaw); return out.set((dx * k - dz * s) * 100, (p.y - y) * 100, (dx * s + dz * k) * 100) }
  private turned(p: T.Vector3, out: T.Vector3) { const { yaw } = this.stand, s = Math.sin(yaw), k = Math.cos(yaw); return out.set(p.x * k - p.z * s, p.y, p.x * s + p.z * k) }

  step(dt: number, time: number, { hands = [undefined, undefined], look, up = 0, show = 0, smile = .5 }: Doing) {
    const { hero, stand } = this, child = hero.who === 'aron', build = builds[hero.who], base = heroPose(hero.who, [], time), sits = stand.seat > 0
    const s = build.shoulder[0], high = build.shoulder[1], arm = (build.upper + build.lower) * .985, rest = sits ? build.hip - stand.seat - (child ? 9.6 : 17.6) : 0
    // ---- how far he has to bend for both hands to get there
    const goals = hands.map((h, i) => { if (!h) return; const p = this.own(h.at, new T.Vector3()), w = this.turned(h.palm, b); return p.addScaledVector(w, -(h.flat ? 3 : 3.4) * build.hand).addScaledVector(this.turned(h.way, c), h.flat ? -4.6 * build.hand : 0) && p })
    const middle = goals.reduce((n, g) => g ? n + g.x : n, 0) / Math.max(1, goals.filter(Boolean).length), ahead = goals.reduce((n, g) => g ? n + g.z : n, 0) / Math.max(1, goals.filter(Boolean).length)
    const one = !!goals[0] !== !!goals[1], turn = goals.some(Boolean) ? clamp(Math.atan2(middle, Math.max(12, ahead)) * .55 + (one ? (goals[0] ? .30 : -.30) : 0), -.7, .7) : 0
    let best = Infinity, L = 0, D = 0
    if (goals.some(Boolean)) for (let i = 0; i <= 14; i++) for (let j = 0; j <= (sits ? 0 : 10); j++) {
      const lean = i / 14 * .95, drop = j / 10 * (child ? 17 : 24), fore = 9 * lean
      let cost = lean * 1.0 + drop / 40
      euler.set(lean, turn, 0)
      for (const [k, g] of goals.entries()) if (g) {
        a.set(k ? s : -s, high, 0).applyEuler(euler); a.y += build.hip - rest - drop; a.z += fore
        const far = a.distanceTo(g); cost += 30 * Math.max(0, far - arm * .97) / arm + .5 * Math.max(0, arm * .45 - far) / arm
      }
      if (cost < best) { best = cost; L = lean; D = drop }
    }
    const k = this.fresh ? 1 : 1 - Math.exp(-dt * 5.5)
    this.lean += (L - this.lean) * k; this.drop += (D - this.drop) * k; this.twist += (turn - this.twist) * k; this.fore += (9 * L - this.fore) * k
    // ---- the eyes
    let yaw = 0, pitch = .05
    if (look) { this.own(look, a); const eye = build.eyes - rest - this.drop, z = a.z - this.fore - 10 * this.lean; yaw = wrap(Math.atan2(a.x, Math.max(-8, z))); pitch = Math.atan2(eye - 22 * this.lean - a.y, Math.max(8, Math.hypot(a.x, z))) }
    this.yaw += (clamp(yaw - this.twist, -.85, .85) - this.yaw) * k * .8; this.pitch += (clamp(pitch - this.lean * .9, -.55, .50) - this.pitch) * k * .8
    this.smile += (smile - this.smile) * k
    this.raised += (up - this.raised) * (this.fresh ? 1 : 1 - Math.exp(-dt * 4)); this.shown += (show - this.shown) * (this.fresh ? 1 : 1 - Math.exp(-dt * 4))
    const pose: HeroPose = { ...base, lean: base.lean + this.lean, twist: this.twist, drop: rest + this.drop, fore: this.fore, yaw: this.yaw + base.yaw, pitch: this.pitch + base.pitch, eyePitch: clamp((pitch - this.lean) * .35, -.2, .3), eyeYaw: clamp((yaw - this.twist) * .2, -.2, .2),
      seat: sits ? stand.seat : undefined, seatWeight: sits ? 1 : 0, boots: [0, 0], face: this.smile > .75 ? 'grin' : 'smile', hands: [{ layers: [], curl: soft }, { layers: [], curl: soft }] }
    // ---- the hands
    for (const i of [0, 1] as const) {
      const h = hands[i], side = i ? 1 : -1
      const free: HandShape = sits ? { of: 'floor', at: [side * 11.5, stand.seat + (child ? 13.0 : 17.5), child ? 15 : 25], by: 'palm', fingers: [-side * .25, -.25, 1], palm: [0, -1, -.2], elbow: [side, -.25, -.6], curl: soft }
        : { of: 'arm', at: [side * .16, -.955, .10], fingers: [-side * .06, -1, .16], palm: [-side, 0, .3], elbow: [side * .38, -.1, -1], curl: soft }
      const layers: HeroPose['hands'][0]['layers'] = [{ shape: free, w: 1 }]
      const last = this.held[i]
      if (h) {
        // From one thing to the next in a third of a second, and with it while it moves.
        if (last.w < .02 || this.fresh) { last.off.set(0, 0, 0); last.at.copy(h.at) } else last.off.multiplyScalar(Math.exp(-dt * 7)).add(a.subVectors(last.at, h.at).multiplyScalar(last.at.distanceTo(h.at) > .10 ? 1 : 0))
        last.at.copy(h.at); last.way.copy(h.way); last.palm.copy(h.palm); last.flat = !!h.flat; last.curl = h.curl ?? (h.flat ? soft : fist)
      } else last.off.multiplyScalar(Math.exp(-dt * 7))
      last.w += ((h ? 1 : 0) - last.w) * (this.fresh ? 1 : 1 - Math.exp(-dt * 6.5))
      if (last.w > .01) {
        const p = this.own(d.copy(last.at).add(last.off), a), way = this.turned(last.way, b).normalize(), palm = this.turned(last.palm, c)
        palm.addScaledVector(way, -palm.dot(way)).normalize()
        // A fist round a stick: his thumb lies along it. A flat hand: the fingers do.
        const f = last.flat ? way : new T.Vector3().crossVectors(palm, way).multiplyScalar(i ? -1 : 1)
        layers.push({ shape: { of: 'floor', at: p.toArray() as V3, by: last.flat ? 'palm' : 'fist', fingers: f.toArray() as V3, palm: palm.toArray() as V3, elbow: [side * .9, -.75, -.35], curl: last.curl }, w: last.w })
        pose.hands[i].curl = soft.map((v, n) => v + (last.curl[n] - v) * last.w) as unknown as Curl
      }
      if (this.raised > .005) layers.push({ shape: { of: 'arm', by: 'wrist', at: [side * .10, .985, .02], fingers: [0, 1, 0], palm: [0, 0, 1], elbow: [side, 0, -.4], curl: [.1, .1, .1, .1, .1], level: true }, w: this.raised, arc: [side * 9, 0, 9] })
      if (this.shown > .005) layers.push({ shape: { of: 'arm', at: [side * .22, -.16 + .05 * Math.sin(time * 1.3 + i), .92], fingers: [-side * .1, .05, 1], palm: [0, -1, 0], elbow: [side, -.4, -.2], curl: [.1, .08, .06, .08, .12], level: true }, w: this.shown })
      pose.hands[i].layers = layers
    }
    this.fresh = false
    this.root.position.set(stand.x, stand.y, stand.z); this.root.rotation.y = stand.yaw
    hero.apply(pose)
    return pose
  }
}

/** Takes the pattern, the badge and the piping off a jacket: whoever is to get a sweater with a yoke has none before it. */
export function plain(rig: T.Object3D, tone: number, off: readonly number[], lines: number) {
  const cloth = new T.Color(tone), c = new T.Color(), out = new Set(off)
  rig.traverse(o => {
    if (!(o instanceof T.Mesh) || o.name !== 'Body · surface' && o.name !== 'Shoulder · surface') return
    const colour = o.geometry.getAttribute('color') as T.BufferAttribute, at = o.geometry.getAttribute('position')
    for (let i = 0; i < colour.count; i++) {
      const hex = c.setRGB(colour.getX(i), colour.getY(i), colour.getZ(i)).getHex(), band = hex === lines && (o.name !== 'Body · surface' || at.getY(i) > 17 && at.getY(i) < 32 && Math.abs(at.getX(i)) > 1)
      if (out.has(hex) || band) colour.setXYZ(i, cloth.r, cloth.g, cloth.b)
    }
    colour.needsUpdate = true
  })
}
