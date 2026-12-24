// The other cars. The nearest three each have an engine of their own, placed and
// bent by the pack processor in engine-core-worklet.js. The rest are not heard:
// one's own engine leads, and nothing drones under it.
import { isDescent } from './descent'
import { packVoices } from './engine-core-worklet.js'
import { engineSpecs, engineVoices, voiceOf, type EngineSpec, type EngineVoice } from './engine-specs'
import { LoopVoice, nearness } from './engine-loops'
import { gears, redline, type Race } from './race'
import { packRpm, waitingRpm } from './show/pack-revs'
import { clamp, smooth, type Studio } from './sound-studio'
import type { Cover } from './hearing'
import type { Car, Racer } from './types'

const earshot = 140
// A voice stays with its car until another is this much nearer.
const loyalty = 12
// Each voice hears from the game this often. The processor smooths the rest.
const writeEvery = 1 / 30
const fields = ['car', 'rpm', 'pedal', 'gap', 'side', 'hidden'] as const
type Field = typeof fields[number]

/** A car in the world, for modes that are not a race along a track. */
export interface PackSource {
  car: Pick<Car, 'id' | 'topSpeed' | 'voice'>
  x: number; z: number; speed: number  // metres, m/s
  rpm?: number                         // 900 to 7200, when the game knows it
  brake?: boolean; boost?: boolean; gone?: boolean
  hidden?: number                      // 0 in the open, 1 behind a hill
}
/** Where the listener is. heading 0 looks along -Z, and grows to the right. */
export interface Ear { x: number; z: number; heading: number }

class Rival {
  gap = 0; side = 0; away = 0; hidden = 0
  speed = 0; pull = 0; gear = 1; cutUntil = 0; known = false
  rpm = 900; pedal = 0; boost = false
  // Its revs while it waits for the lamps.
  revs = 900
  // Another person drives it, and its revs come over the network.
  live = false
  seen = 0; score = 0; chosen = false
  slot?: Slot
  readonly voice: EngineVoice
  readonly top: number
  // place: which car of the race it is. Its lot on the grid hangs on that.
  constructor(car: PackSource['car'], readonly place = 0) {
    this.voice = voiceOf(car)
    this.top = car.topSpeed / 3.6
  }
}
class Slot {
  rival?: Rival
  serial = 0; next = 0; hidden = 0; fresh = true
  params?: Record<Field, AudioParam>
  loop?: LoopVoice
  constructor(readonly index: number) {}
}

export class RivalPack {
  /** 0 in the open, 1 in the pocket of still air behind another car. */
  wake = 0
  private readonly slots: Slot[] = []
  private readonly known = new WeakMap<object, Rival>()
  private readonly heard: Rival[] = []
  private count = 0
  private frame = 0
  private last = -1
  private node?: AudioWorkletNode
  private stopped = false
  private running = true
  // All voices go through this. A cluster of cars is not five times as loud as one.
  private readonly level?: GainNode
  private nextLevel = 0

  // count: how many other cars there can be.
  constructor(private readonly s: Pick<Studio, 'ctx' | 'bus' | 'combustion'>, out: AudioNode, count: number) {
    if (count < 1) return
    this.level = s.bus(out)
    for (let i = 0; i < Math.min(count, packVoices); i++) this.slots.push(new Slot(i))
    void s.combustion.then(ready => {
      if (this.stopped) return
      if (ready) this.startNode()
      else this.startLoops()
    })
  }

  private startNode() {
    const {ctx} = this.s
    try {
      const node = this.node = new AudioWorkletNode(ctx, 'sandur-engine-pack', {
        numberOfInputs: 0, numberOfOutputs: 2, outputChannelCount: [2, 1],
        processorOptions: engineVoices.map((voice): EngineSpec => engineSpecs[voice]),
        parameterData: {on: Number(this.running)},
      })
      node.connect(this.level!, 0)
      node.onprocessorerror = () => {
        node.disconnect()
        this.node = undefined
        if (!this.stopped) this.startLoops()
      }
      for (const slot of this.slots) {
        slot.params = Object.fromEntries(fields.map(f => [f, node.parameters.get(f + slot.index)!])) as Record<Field, AudioParam>
        slot.fresh = true
      }
    } catch { this.startLoops() }
  }
  private startLoops() {
    for (const slot of this.slots) {
      slot.params = undefined
      slot.loop = new LoopVoice(this.s.ctx, this.level!)
      slot.fresh = true
    }
  }
  /** The voices in mono, for the sound of a room. Nothing without the audio thread. */
  connectSend(to: AudioNode) { this.node?.connect(to, 1) }

  // Along a track: metres of road, and metres across it.
  update(race: Race, t: number, cover?: (racer: Racer) => Cover, second?: Racer) {
    if (!this.slots.length) return
    const p = race.player, lap = isDescent(race.track) ? 0 : race.track.length
    this.begin(t)
    for (const other of race.racers) {
      if (other === p || other === second || other.finished != null) continue
      let gap = other.distance - p.distance
      if (lap) gap -= Math.round(gap / lap) * lap
      let side = other.lateral - p.lateral
      if (second) {
        let otherGap = other.distance - second.distance
        if (lap) otherGap -= Math.round(otherGap / lap) * lap
        const otherSide = other.lateral - second.lateral
        if (Math.hypot(otherGap, otherSide) < Math.hypot(gap, side)) {gap = otherGap; side = otherSide}
      }
      const hidden = cover?.(other)
      if (!this.known.has(other)) this.known.set(other, new Rival(other.car, race.racers.indexOf(other)))
      this.hear(other, other.car, gap, side, other.speed, other.rpm, other.brake, other.boost, hidden === 'room' ? 1 : hidden === 'hill' ? .9 : 0, t)
    }
    if (race.countdown > 0) this.grid(race.countdown, t)
    this.place(t)
  }

  // Anywhere in the world.
  updateAt(sources: readonly PackSource[], ear: Ear, t: number) {
    if (!this.slots.length) return
    const sin = Math.sin(ear.heading), cos = Math.cos(ear.heading)
    this.begin(t)
    for (const s of sources) {
      if (s.gone) continue
      const dx = s.x - ear.x, dz = s.z - ear.z
      this.hear(s, s.car, dx * sin - dz * cos, dx * cos + dz * sin, s.speed, s.rpm, !!s.brake, !!s.boost, s.hidden ?? 0, t)
    }
    this.place(t)
  }

  private dt = 0
  private begin(t: number) {
    this.dt = this.last < 0 ? 0 : clamp((t - this.last) * 4) / 4
    this.last = t
    this.count = 0
    this.frame++
  }

  private hear(key: object, car: PackSource['car'], gap: number, side: number, speed: number,
      rpm: number | undefined, brake: boolean, boost: boolean, hidden: number, t: number) {
    let r = this.known.get(key)
    if (!r) this.known.set(key, r = new Rival(car))
    const {dt} = this, v = Math.abs(speed)
    r.gap = gap; r.side = side; r.hidden = hidden
    r.away = Math.hypot(gap, side)
    if (r.known && dt > 0) r.pull += (Math.max(-40, Math.min(40, (v - r.speed) / dt)) - r.pull) * (1 - Math.exp(-dt / .15))
    r.speed = v
    // Nobody sends a rival's pedal, but its speed gives it away.
    // The air takes most of the power of a fast car.
    const ratio = v / r.top, was = r.gear
    r.pedal = brake ? 0 : clamp(.35 + .5 * ratio * ratio + r.pull / 6)
    r.boost = boost
    while (r.gear < gears.length && ratio > gears[r.gear - 1] * .94) r.gear++
    while (r.gear > 1 && ratio < gears[r.gear - 2] * .9) r.gear--
    if (r.gear !== was && r.known) r.cutUntil = t + .11
    r.live = rpm !== undefined
    const target = rpm ?? Math.min(r.gear === gears.length ? redline * .988 : redline,
      Math.max(900 + r.pedal * 1400, redline * ratio / gears[r.gear - 1]))
    r.rpm = r.known ? r.rpm + (target - r.rpm) * (1 - Math.exp(-dt / (r.live ? .09 : 1 / 15))) : target
    r.known = true
    r.seen = this.frame
    r.chosen = false
    this.heard[this.count++] = r
  }

  // The field on the grid is awake and cannot wait. src/show/pack-revs.ts says
  // when each driver stabs at the pedal, for the exhaust one sees shake and spit
  // and for the engine one hears: a stab for every lamp, then all of them at once.
  private grid(left: number, t: number) {
    const {heard, count} = this
    for (let i = 0; i < count; i++) {
      const r = heard[i]
      if (r.live) continue
      const revs = left < 3 ? packRpm(left, t, r.place) : waitingRpm(t, r.place), push = clamp((revs - 900) / 5450)
      r.cutUntil = 0
      r.pedal = push > .06 ? .3 + .7 * push : 0
      // On its own scale: hear() pulls r.rpm towards idle in every frame.
      r.rpm = r.revs += (revs - r.revs) * (1 - Math.exp(-this.dt * 34))
    }
  }

  private place(t: number) {
    const {heard, count, slots} = this
    for (let i = 0; i < count; i++) heard[i].score = heard[i].away - (heard[i].slot ? loyalty : 0)
    for (let n = 0; n < slots.length; n++) {
      let best: Rival | undefined
      for (let i = 0; i < count; i++) {
        const r = heard[i]
        if (!r.chosen && r.score < earshot && (!best || r.score < best.score)) best = r
      }
      if (!best) break
      best.chosen = true
    }
    for (const slot of slots) {
      const r = slot.rival
      if (r && (r.seen !== this.frame || !r.chosen)) { r.slot = undefined; slot.rival = undefined; slot.fresh = true }
    }
    let wake = 0, close = 0
    for (let i = 0; i < count; i++) {
      const r = heard[i]
      if (r.chosen && !r.slot) {
        r.slot = slots.find(slot => !slot.rival)!
        r.slot.rival = r
        r.slot.fresh = true
      }
      if (r.gap > 6 && r.gap < 24 && Math.abs(r.side) < 1.6) wake = Math.max(wake, clamp((r.gap - 6) / 2) * clamp((24 - r.gap) / 6))
      if (r.chosen) close += nearness(r.away) ** 2
    }
    this.wake += (wake - this.wake) * (1 - Math.exp(-this.dt / .2))
    for (const slot of slots) if (slot.fresh || t >= slot.next) this.write(slot, t)
    if (t < this.nextLevel) return
    this.nextLevel = t + .1
    smooth(this.level!.gain, Math.min(1, 1.35 / Math.sqrt(close || 1)), t, .12)
  }

  private write(slot: Slot, t: number) {
    const r = slot.rival, {params, loop, fresh} = slot
    if (!params && !loop) return
    slot.next = Math.max(slot.next + writeEvery, t + writeEvery * .5)
    slot.fresh = false
    if (!r) {
      if (!fresh) return
      if (params) params.car.setValueAtTime(-1, t)
      loop?.rest(t)
      return
    }
    const cut = t < r.cutUntil, pedal = cut ? -1 : r.boost ? 2 : r.pedal
    if (loop) {
      if (fresh) loop.play(r.voice, t)
      loop.move(t, r.rpm, cut ? 0 : r.pedal, r.gap, r.side, r.hidden)
    }
    if (!params) return
    const set = (field: Field, value: number) => {
      if (fresh) params[field].cancelScheduledValues(t).setValueAtTime(value, t)
      else params[field].linearRampToValueAtTime(value, t + writeEvery)
    }
    if (fresh) {
      slot.serial = (slot.serial + 1) % 30000
      set('car', engineVoices.indexOf(r.voice) + 32 * slot.serial)
    }
    set('rpm', r.rpm)
    set('pedal', pedal)
    set('gap', r.gap)
    set('side', r.side)
    if (fresh || r.hidden !== slot.hidden) params.hidden.setValueAtTime(slot.hidden = r.hidden, t)
  }

  mode(driving: boolean, t: number) {
    this.running = driving
    // Held, not stopped: a pause comes back to the same cars.
    this.node?.parameters.get('on')!.cancelScheduledValues(t).setValueAtTime(Number(driving), t + (driving ? 0 : .23))
  }

  stop(at: number) {
    this.stopped = true
    if (this.node) {
      this.node.onprocessorerror = null
      this.node.parameters.get('on')!.cancelScheduledValues(0).setValueAtTime(-1, at)
    }
    for (const slot of this.slots) slot.loop?.stop(at)
  }
}
