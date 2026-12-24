import * as T from 'three'
import type { Play, Theatre } from './crash-acts'
import { perform, type Act } from './cast-acts'
import { CastFigure } from './cast-figure'
import { castMaterial } from './cast-kit'
import type { CastId } from './cast-people'
import type { Stunt } from './crash-house'

// Whoever lives in the house looks out of the window to see who that was, and
// waves; Gauja at Hraun shakes her rolling pin. They are safe in their houses,
// and when a car comes too near they are gone in a wink.

const { sin, cos, min, max, hypot, PI, atan2 } = Math
interface Resident { who: CastId, /** What they do about it. */ way: 'pin' | 'wave', /** The pitch of the voice. */ voice: number }
const residents: Readonly<Record<string, readonly Resident[]>> = {
  brekka: [{ who: 'arelia', way: 'wave', voice: 1.5 }, { who: 'kristjan', way: 'wave', voice: .95 }],
  hraun: [{ who: 'gauja', way: 'pin', voice: 1.45 }],
  saebol: [{ who: 'una', way: 'wave', voice: 1.6 }],
  astun: [{ who: 'gummi', way: 'wave', voice: .85 }],
}
const back = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2, smooth = (k: number) => k * k * (3 - 2 * k)

/** A turned thing with its paint in its corners, for the paint of the people. */
function turned(outline: readonly (readonly [number, number])[], paint: (r: number, y: number, a: number) => number, n = 18) {
  const g = new T.LatheGeometry(outline.map(([r, y]) => new T.Vector2(max(.0005, r), y)), n), p = g.getAttribute('position'), c = new Float32Array(3 * p.count), one = new T.Color()
  for (let i = 0; i < p.count; i++) one.set(paint(hypot(p.getX(i), p.getZ(i)), p.getY(i), atan2(p.getZ(i), p.getX(i)))).toArray(c, 3 * i)
  g.setAttribute('color', new T.BufferAttribute(c, 3))
  return g
}

export class Hosts {
  readonly root = new T.Group()
  private readonly people = new Map<CastId, CastFigure>()
  private readonly pin: T.Mesh
  private readonly turnOf = new Map<string, number>()
  private busy = false
  constructor() {
    const paint = castMaterial(), { root } = this
    root.name = 'Crash · at home'
    for (const list of Object.values(residents)) for (const { who } of list) if (!this.people.has(who)) {
      const f = new CastFigure(who, paint, { legs: false }), frame = new T.Group()
      f.mesh.frustumCulled = false
      frame.add(f.root); root.add(frame)
      this.people.set(who, f)
    }
    const wood = (_r: number, y: number) => y < .1 || y > .5 ? 0x8a5a2e : 0xd9a869
    this.pin = new T.Mesh(turned([[0, 0], [.022, .005], [.026, .04], [.018, .09], [.02, .1], [.05, .105], [.055, .13], [.055, .47], [.05, .495], [.02, .5], [.018, .51], [.026, .56], [.022, .595], [0, .6]], wood), paint)
    this.pin.castShadow = true
    // Too small to see, so that all is linked behind the loading card.
    for (const o of root.children) o.scale.setScalar(1e-4)
  }
  /** Once the picture has been drawn a few times nobody is left standing about. */
  rest() { for (const o of this.root.children) o.visible = false }

  /** Out of the window that is nearest to the car. Ends when they are in again. */
  *lean(s: Theatre, h: Stunt): Play {
    const { house, cut } = h, list = house && residents[house.id]
    if (!list || !cut || this.busy) return
    const i = this.turnOf.get(house.id) ?? 0, { who, way, voice } = list[i % list.length], f = this.people.get(who)!, frame = f.root.parent!
    this.turnOf.set(house.id, i + 1)
    // A window on the ground floor, on the side of the car, and as near as may be.
    const c = cos(house.yaw), n = sin(house.yaw)
    let best = Infinity, at = -1
    cut.panes.forEach((w, k) => {
      if (w.h < .55 || w.w < .5 || w.y < 1 || w.y > 3.8) return
      h.point(w.x, w.y, w.z, p)
      const nx = w.nx * c + w.nz * n, nz = -w.nx * n + w.nz * c, dx = s.car.x - p.x, dz = s.car.z - p.z, d = hypot(dx, dz), facing = (dx * nx + dz * nz) / d, score = d - facing * 5 + 4 * max(0, w.y - 2.4)
      if (facing > .15 && score < best) { best = score; at = k }
    })
    if (at < 0) return
    this.busy = true
    const w = cut.panes[at], nx = w.nx * c + w.nz * n, nz = -w.nx * n + w.nz * c, sill = w.y - w.h / 2, size = max(1.15, min(1.42, w.w * 1.25))
    h.lamp(at, 1)
    h.point(w.x, 0, w.z, p)
    frame.position.copy(p); frame.rotation.y = atan2(nx, nz); frame.scale.setScalar(size); frame.visible = true
    const hand = way === 'pin' ? 'handR' as const : undefined
    if (hand) { f.joint(hand).add(this.pin); this.pin.visible = true; this.pin.scale.setScalar(1); this.pin.position.set(0, -.07, -.18); this.pin.rotation.set(PI / 2, 0, 0) }
    const acts: Act[] = way === 'pin' ? [{ do: 'raise', t: .25, dur: 3.6, arm: 'R' }, { do: 'shake', t: .4, dur: 3 }, { do: 'talk', t: .3, dur: 2.6 }] : [{ do: 'gasp', t: .1, dur: .7 }, { do: 'smile', t: .8, dur: 5 }, { do: 'wave', t: .9, dur: 3.4, arm: 'both' }]
    let t = 0, out = 0, said = .35, words = 0
    s.sound.play('squeak', p.x, p.z, .7, .55); s.sound.play('tok', p.x, p.z, .6, 1.3)
    for (let left = way === 'pin' ? 4 : 4.6; left > 0 || out > 0;) {
      const dt = yield, near = hypot(s.car.x - frame.position.x, s.car.z - frame.position.z) < 4.6
      t += dt; left -= dt
      // Too near for comfort: in again, and out when the coast is clear.
      out = max(0, min(1, out + dt * (near ? -9 : left < 0 ? -4 : 3.6)))
      if (near && left < 1) left = 1
      if (near && t > 14) left = 0
      const pose = perform(f, acts, t), k = left < 0 || near ? smooth(out) : back(out)
      pose.x = 0; pose.yaw = 0; pose.z = -.95 + .78 * k
      f.plant(pose)
      pose.rise = sill / size - f.hip + .06 * k - .5 * (1 - k)
      // Shakes it from the shoulder, not from the wrist.
      pose.lean = .74 * k + (way === 'pin' ? .16 * sin(t * 17) * +(t > .4 && t < 3.4) : .05 * sin(t * 5))
      pose.look.pitch -= .5 * k
      f.pose(pose)
      if (way === 'pin' && t > said && words < 7 && k > .5) { said += .15 + .12 * s.dice() + .28 * +(words === 3); words++; s.sound.play('wah', frame.position.x, frame.position.z, 1.1, voice * (.86 + .34 * s.dice())) }
      if (way === 'wave' && words < 2 && t > .3 + .32 * words) { words++; s.sound.play('wah', frame.position.x, frame.position.z, .8, voice * (words === 1 ? 1 : 1.32)) }
    }
    frame.visible = false
    if (hand) this.pin.removeFromParent()
    h.lamp(at, 0)
    s.sound.play('tok', frame.position.x, frame.position.z, .6, .9)
    this.busy = false
  }
}
const p = new T.Vector3()
