import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Spitfire } from '../src/spitfire-craft'
import type { Cue, FlightState } from '../src/spitfire-rig'
import { spitfireSpec as S, airframeScale as k, levelLift, deg } from '../src/spitfire-spec'
import { activateGraphics } from '../src/graphics'

type State = {-readonly [K in keyof FlightState]: FlightState[K]} & {goal: {action: string}}
const state = (s: Partial<State> = {}): State => ({phase: 'drive', goal: {action: 'ring'}, progress: 0, height: 40, rotor: .7, boost: 0,
  speed: 32, pitch: 0, bank: 0, yaw: 0, landed: false, x: 0, z: 0, ...s})
const smoothstep = (x: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
function craft() {
  const root = new T.Group()
  return {root, sp: new Spitfire(root, 'X')}
}
/** What flight.ts does each frame. */
function frame(c: ReturnType<typeof craft>, time: number, s: State) {
  c.root.position.set(s.x, s.height, s.z)
  c.root.rotation.set(s.pitch, -s.yaw, -s.bank, 'YXZ')
  const cues = c.sp.pose(time, s.speed, smoothstep(s.height, 0, 2), 'aron', s)
  c.root.updateMatrixWorld(true)
  return cues
}
const angle = (q: T.Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(q.w)))
/** Hinged control surfaces exist from Medium up. */
function hinged<R>(run: () => R): R {
  activateGraphics({quality: 'medium'})
  try { return run() } finally { activateGraphics({quality: 'low'}) }
}
const lowest = (o: T.Object3D) => new T.Box3().setFromObject(o, true).min.y
const meshes = (c: ReturnType<typeof craft>, name: string) => c.root.getObjectsByProperty('name', name)

test('in the air the aeroplane turns about its thrust line: the point holds within 1 mm', () => {
  const c = craft()
  frame(c, 0, state())
  let t = 0
  for (const bank of [-.6, -.3, 0, .3, .6]) for (const pitch of [-.3, 0, .3]) {
    const s = state({bank, pitch, yaw: 1.1})
    for (let i = 0; i < 3; i++) frame(c, t += 1 / 60, s)
    const p = c.sp.parts.airframe.localToWorld(new T.Vector3(0, levelLift, 0))
    assert.ok(p.distanceTo(new T.Vector3(0, s.height + levelLift * k, 0)) < .001, bank + ' ' + pitch + ': ' + p.toArray())
  }
})

test('ground sweep: wheels on the runway, nothing below it and the propeller tips .25 above, from rest to 46 m/s and sim pitch 0 to .18', () => {
  const c = craft()
  frame(c, 0, state({phase: 'intro', height: 0, speed: 0, rotor: 0}))
  let t = 0
  frame(c, t += .1, state({phase: 'drive', height: 0, speed: 0, rotor: 0}))
  for (let speed = 0; speed <= 46; speed += 2) for (const pitch of [0, .06, .12, .18]) {
    const s = state({height: 0, speed, pitch, rotor: .9})
    frame(c, t += 1 / 60, s)
    const mains = meshes(c, 'Main wheel'), tail = meshes(c, 'Tailwheel')[0], pod = c.root.getObjectByName('Airframe skin')!
    for (const m of mains) assert.ok(lowest(m) > -.005 && lowest(m) < .02, 'main at ' + speed + ', ' + pitch + ': ' + lowest(m))
    assert.ok(lowest(tail) > -.005, 'tailwheel ' + lowest(tail))
    assert.ok(lowest(pod) > -.005, 'skin and pod ' + lowest(pod))
    // The tips at the rest X and at any angle the propeller turns through.
    const tip = S.prop.diameter / 2 * k, hub = c.sp.parts.propeller.getWorldPosition(new T.Vector3())
    const axis = new T.Vector3(0, 0, 1).transformDirection(c.sp.parts.propeller.matrixWorld)
    const lowestTip = hub.y - tip * Math.sqrt(1 - axis.y * axis.y)
    assert.ok(lowestTip >= .25, 'propeller tip ' + lowestTip.toFixed(3) + ' at ' + speed + ', ' + pitch)
  }
  // With no pitch and no speed, all three wheels stand on the runway.
  frame(c, t += 1 / 60, state({height: 0, speed: 0, pitch: 0}))
  for (const m of [...meshes(c, 'Main wheel'), ...meshes(c, 'Tailwheel')]) assert.ok(Math.abs(lowest(m)) < .01, 'three-point ' + lowest(m))
})

/** A sim whose angles only change on 120 Hz steps, shown at hz, with an optional stall. */
function deflections(hz: number, stallAt = -1) {
  const c = craft()
  const s = state({bank: 0})
  frame(c, 0, s)
  const aileron = c.sp.parts.ailerons[0]
  let sim = 0, t = 0
  const out: number[] = []
  for (let n = 0; n < hz * 2; n++) {
    const dt = n === stallAt ? .1 : 1 / hz
    t += dt
    while (sim + 1 / 120 <= t + 1e-9) { sim += 1 / 120; s.bank = .6 * sim }
    frame(c, t, s)
    out.push(angle(aileron.quaternion))
  }
  return out
}

test('no aileron spikes at 30, 60, 120 and 144 Hz or after a 100 ms stall', () => hinged(() => {
  const steady = deg(14) * .6 / 1.2
  for (const hz of [30, 60, 120, 144]) {
    for (const series of [deflections(hz), deflections(hz, hz)]) {
      const tail = series.slice(Math.round(hz * .6))
      assert.ok(Math.max(...series) < steady * 1.15, hz + ' Hz peak ' + Math.max(...series).toFixed(3) + ' vs ' + steady.toFixed(3))
      assert.ok(Math.abs(tail.at(-1)! - steady) < steady * .1, hz + ' Hz settles at ' + tail.at(-1))
    }
  }
}))

test('yaw wraps at pi without a rudder spike', () => hinged(() => {
  const c = craft()
  const s = state({yaw: Math.PI - .05})
  frame(c, 0, s)
  let worst = 0
  for (let i = 1; i < 120; i++) {
    s.yaw = Math.PI - .05 + .4 * i / 60
    if (s.yaw > Math.PI) s.yaw -= 2 * Math.PI
    frame(c, i / 60, s)
    worst = Math.max(worst, angle(c.sp.parts.rudder!.quaternion))
  }
  assert.ok(worst <= deg(10) * .4 / .6 * 1.1, 'rudder ' + worst)
}))

/** A scripted mission: intro, take-off, low mail drop, land, outro. */
function mission() {
  const c = craft()
  const log: {t: number, gear: number[], flap: number, hoods: number[], engine: string, cues: Cue[], action: string, height: number, roll: number, prop: number, heads: number}[] = []
  const s = state({phase: 'intro', goal: {action: 'takeoff'}, height: 0, speed: 0, rotor: 0})
  let t = 0
  const step = (seconds: number, change: (u: number) => void) => {
    const n = Math.round(seconds * 60)
    for (let i = 1; i <= n; i++) {
      change(i / n)
      t += 1 / 60
      const cues = frame(c, t, s)
      const r = c.sp.rig
      log.push({t, gear: [...r.gear], flap: r.flap, hoods: [...r.hoods], engine: r.engine, cues, action: s.goal.action,
        height: s.height, roll: r.inner.roll, prop: c.sp.parts.propeller.rotation.z, heads: c.sp.crew[0].neck.rotation.y - Math.PI})
    }
  }
  frame(c, 0, s)
  step(3, () => {})
  s.phase = 'drive'
  step(2, () => {})
  step(8, u => { s.speed = 40 * u; s.rotor = 1; s.height = Math.max(0, (u - .5) * 30); s.x = 200 * u })
  s.goal = {action: 'ring'}
  step(6, u => { s.height = 15 + 15 * u })
  s.goal = {action: 'mail'}
  step(4, u => { s.height = 30 - 14 * Math.sin(Math.PI * u); s.progress = u })
  s.goal = {action: 'approach'}
  step(4, () => {})
  s.goal = {action: 'land'}
  step(8, u => { s.height = Math.max(0, 30 * (1 - u * 1.25)); s.speed = 40 - 30 * u })
  step(4, u => { s.speed = 10 * (1 - u); s.rotor = .2 })
  s.landed = true
  s.phase = 'outro'
  s.rotor = 0
  step(5, () => {})
  return log
}

test('the scripted mission drives the undercarriage, flaps, hoods and engine in order, wheels up at the mail drop', () => {
  const log = mission()
  const at = (pred: (e: typeof log[number]) => boolean) => log.find(pred)
  const intro = log.filter(e => e.t < 3)
  assert.ok(intro.every(e => e.gear[0] === 0 && e.hoods[0] === 1 && e.hoods[1] === 1 && e.engine === 'off' && e.prop === 0))
  const cues = log.flatMap(e => e.cues)
  assert.deepEqual(cues.filter((x, i) => cues.indexOf(x) === i), ['start', 'canopy', 'gear', 'flaps', 'touchdown', 'stop', 'finish'])
  assert.equal(cues.filter(c => c === 'start').length, 1)
  // Hoods shut after the start; port leads the retraction above 6 m.
  assert.ok(at(e => e.t > 6 && e.t < 8)!.hoods.every(h => h === 0))
  const retracting = log.filter(e => e.gear[0] > 0 && e.gear[0] < 1 && e.action !== 'land')
  const lowering = log.filter(e => e.gear[1] > 0 && e.gear[1] < 1 && e.action === 'land')
  assert.ok(lowering.length && lowering.every(e => e.gear[0] <= e.gear[1]), 'port leads down too')
  assert.ok(retracting.length && retracting.every(e => e.gear[0] >= e.gear[1]) && retracting[0].height >= 6)
  assert.ok(log.filter(e => e.action === 'mail').every(e => e.gear[0] === 1 && e.gear[1] === 1), 'wheels stay up at the mail drop')
  // Down for the land goal, flaps .8 s into it, both before touchdown; flaps up once slow.
  const land = log.findIndex(e => e.action === 'land'), touch = log.findIndex(e => e.cues.includes('touchdown'))
  // Extension takes 2.0 s, the starboard leg .25 s behind the port.
  assert.ok(log[land + Math.round(2.3 * 60)].gear.every(g => g === 0))
  assert.equal(log[land + 40].flap, 0)
  assert.ok(log[land + 48 + 72].flap > .99 && touch > land + 120)
  assert.ok(log.at(-1)!.flap === 0)
  // Outro: engine stops, hoods open, heads turn, the burst, no roll, propeller at rest.
  const outro = log.findIndex(e => e.engine === 'stopping')
  assert.ok(outro > touch)
  assert.ok(log.slice(outro).every(e => e.roll === 0), 'no roll in the outro')
  const after = (s: number) => log[outro + Math.round(s * 60) - 1]
  assert.ok(after(1).hoods[0] > .4 && after(1).hoods[0] < 1 && after(1.7).hoods.every(h => h === 1))
  assert.ok(Math.abs(after(2.1).heads - S.finisher.head_turn_limit_rad) < .01)
  assert.ok(after(1.85).cues.length === 0 && log.slice(outro, outro + 120).flatMap(e => e.cues).includes('finish'))
  assert.equal(log.at(-1)!.engine, 'off')
  assert.equal(log.at(-1)!.prop, 0)
})

test('rewind and reset reseed; an airborne restore is clean and sends run, not start', () => {
  const c = craft()
  frame(c, 0, state({phase: 'drive', goal: {action: 'takeoff'}, height: 0, speed: 0}))
  for (let i = 1; i < 90; i++) frame(c, i / 60, state({phase: 'drive', goal: {action: 'takeoff'}, height: 0, speed: 10, rotor: 1}))
  // Airborne restore: the sim jumps to the previous goal at 23 m/s.
  const cues = frame(c, 1.6, state({phase: 'drive', goal: {action: 'mail'}, height: 30, speed: 23, rotor: .85, x: 900, z: -400}))
  const r = c.sp.rig
  assert.deepEqual(cues, ['run'])
  assert.deepEqual([r.gear, r.flap, r.hoods, r.engine], [[1, 1], 0, [0, 0], 'running'])
  // Time running backwards puts the propeller and wheels back to rest.
  frame(c, .5, state({phase: 'intro', height: 0, speed: 0, rotor: 0}))
  assert.equal(c.sp.parts.propeller.rotation.z, 0)
  assert.ok(c.sp.parts.wheels.every(w => w.group.rotation.x === 0))
  assert.deepEqual([r.engine, r.hoods, r.gear], ['off', [1, 1], [0, 0]])
})

test('blade step rule: at 30 Hz a frame that would turn the drawn blades past 36 degrees shows the disc only', () => {
  for (const [hz, shown] of [[30, false], [120, true]] as const) {
    const c = craft()
    frame(c, 0, state({phase: 'drive', height: 0, speed: 0, rotor: 0}))
    let t = 0
    for (let i = 0; i < 3 * hz; i++) frame(c, t += 1 / hz, state({phase: 'drive', height: 0, speed: 0, rotor: 0}))
    assert.equal(c.sp.rig.engine, 'running')
    assert.equal(c.sp.parts.blades.visible, shown, hz + ' Hz')
    assert.ok(c.sp.parts.disc.visible || shown)
  }
})

test('effects stay within three draws: flames on the start coughs, the puff, and the burst at the finish', () => {
  const c = craft()
  const fx = [c.sp.effects.flames, c.sp.effects.puff, c.sp.effects.burst]
  assert.ok(fx.length <= S.budgets.high.effect_draws_max)
  assert.ok(fx.every(o => !o.visible || o === c.sp.effects.flames && !o.visible))
  frame(c, 0, state({phase: 'intro', height: 0, speed: 0, rotor: 0}))
  let t = 0, coughs = 0, puff = false
  for (let i = 0; i < 120; i++) {
    frame(c, t += 1 / 60, state({phase: 'drive', height: 0, speed: 0, rotor: 0}))
    if (c.sp.effects.flames.visible) coughs++
    puff ||= c.sp.effects.puff.visible
  }
  assert.ok(coughs > 0 && puff)
  for (let i = 0; i < 150; i++) frame(c, t += 1 / 60, state({phase: 'outro', height: 0, speed: 0, rotor: 0, landed: true}))
  assert.ok(c.sp.effects.burst.visible, 'the burst shows after the finish cue')
})

test('the finisher: the landing lamps flash once with the burst, both wings, and never more than three effect draws at once', () => {
  const c = craft()
  const fx = c.sp.effects
  frame(c, 0, state({phase: 'intro', height: 0, speed: 0, rotor: 0}))
  let t = 0
  for (let i = 0; i < 240; i++) frame(c, t += 1 / 60, state({phase: 'drive', height: 0, speed: 0, rotor: .3}))
  assert.equal(fx.lamps.visible, false, 'dark before the finisher')
  const lit: number[] = []
  let worst = 0
  for (let i = 0; i < 300; i++) {
    frame(c, t += 1 / 60, state({phase: 'outro', height: 0, speed: 0, rotor: 0, landed: true}))
    if (fx.lamps.visible) lit.push(c.sp.rig.finisher)
    worst = Math.max(worst, [fx.flames, fx.puff, fx.burst, fx.lamps].filter(o => o.visible).length)
  }
  const F = S.finisher.timeline_s
  assert.ok(lit.length > 3, 'the lamps flash')
  assert.ok(lit[0] >= F.burst - 1e-6 && lit[0] < F.burst + .05, 'with the burst at ' + lit[0])
  assert.ok(lit.every((v, i) => i === 0 || v - lit[i - 1] < .05) && lit.at(-1)! - lit[0] < .9, 'once, and short')
  assert.ok(worst <= S.budgets.high.effect_draws_max, worst + ' effect draws')
  // One lamp in each wing's leading edge, mirrored.
  const box = new T.Box3().setFromBufferAttribute(fx.lamps.geometry.getAttribute('position') as T.BufferAttribute)
  assert.ok(box.min.x < -1.8 && box.max.x > 1.8 && Math.abs(box.min.x + box.max.x) < 1e-6)
  assert.equal(fx.lamps.castShadow, false)
})

test('the finisher burst is confetti a child can read: one instanced draw of tumbling diamonds, .15 to .25 m, in the five finisher colours', () => {
  const c = craft()
  const fx = c.sp.effects
  const burst = fx.burst as unknown as T.InstancedMesh
  assert.ok(burst instanceof T.InstancedMesh, 'one instanced draw, not square points')
  assert.equal(burst.geometry.type, 'OctahedronGeometry')
  const particles = c.sp.parts.tier === 'low' ? S.finisher.burst.particles_low : S.finisher.burst.particles_high
  assert.equal(burst.count, particles)
  assert.equal(burst.castShadow, false)
  // The five colours, each on a fair share of the pieces.
  const palette = new Set<string>(), tint = new T.Color()
  for (let i = 0; i < burst.count; i++) { burst.getColorAt(i, tint); palette.add(tint.getHexString()) }
  assert.equal(palette.size, S.finisher.burst.colours.length)
  frame(c, 0, state({phase: 'intro', height: 0, speed: 0, rotor: 0}))
  let t = 0
  for (let i = 0; i < 240; i++) frame(c, t += 1 / 60, state({phase: 'drive', height: 0, speed: 0, rotor: .3}))
  const pose = () => Array.from({length: burst.count}, (_, i) => {
    const m = new T.Matrix4(), p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3()
    burst.getMatrixAt(i, m)
    m.decompose(p, q, s)
    return {p, q, s}
  })
  let seen: ReturnType<typeof pose> | undefined
  for (let i = 0; i < 300 && !seen; i++) {
    frame(c, t += 1 / 60, state({phase: 'outro', height: 0, speed: 0, rotor: 0, landed: true}))
    if (burst.visible) { for (let k = 0; k < 12; k++) frame(c, t += 1 / 60, state({phase: 'outro', height: 0, speed: 0, rotor: 0, landed: true})); seen = pose() }
  }
  assert.ok(seen, 'the burst shows after the finish cue')
  const box = new T.Box3().setFromBufferAttribute(burst.geometry.getAttribute('position') as T.BufferAttribute), unit = box.getSize(new T.Vector3())
  for (const {s} of seen) {
    const across = Math.max(unit.x * s.x, unit.y * s.y, unit.z * s.z)
    assert.ok(across >= .15 - 1e-6 && across <= .25 + 1e-6, 'a piece ' + across.toFixed(3) + ' m across')
  }
  for (let k = 0; k < 6; k++) frame(c, t += 1 / 60, state({phase: 'outro', height: 0, speed: 0, rotor: 0, landed: true}))
  const later = pose()
  const tumbling = later.filter((l, i) => angle(l.q.clone().invert().multiply(seen![i].q)) > .05).length
  assert.ok(tumbling > burst.count * .9, tumbling + ' of ' + burst.count + ' pieces tumble')
  assert.ok(later.every((l, i) => l.p.distanceTo(seen![i].p) > 1e-3), 'every piece flies')
})
