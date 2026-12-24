import { ledges, returns, returnsOf, type Return } from './cliffs'
import { Band, bakeNext, finish, rng, type Rng, type Samples, type Work } from './sound-kernel'

// Five places, made from numbers. A response is the reflections off the walls
// for the first moments and then a noise tail in six octave bands, each with its
// own decay. No files: compression would smear the attack.

export type RoomId = 'valley' | 'tunnel' | 'barn' | 'harbour' | 'cab'
export const roomIds: readonly RoomId[] = ['valley', 'tunnel', 'barn', 'harbour', 'cab']

interface Reflection { at: number; gain: number; side: number; hz: number }
export interface Room {
  seconds: number
  // RT60 at 250 Hz, 1 kHz and 4 kHz, as measured over an octave.
  decay: readonly [number, number, number]
  // What the five bands from 250 Hz up are given so that they measure like that:
  // an octave filter always hears a little of its slower neighbour.
  own: readonly [number, number, number, number, number]
  // How loud the room is against the sound that fills it. The plan had -8 dB in
  // the tunnel and -11 in the barn, and then a steady engine hid them: the whole
  // mix rose by 1 dB at the mouth. At -2 the tunnel is as loud as the car.
  sendDb: number
  // The tail's level against the first reflections, and its colour above 1 kHz.
  tailDb: number
  tiltDb: number
  // When the tail has grown out of the reflections, in seconds.
  grown: number
  // The draw that comes out nearest to the table. A short room is few random
  // numbers, so one draw can be a third off.
  seed: number
  early(random: Rng): Reflection[]
  modes?: readonly number[]
}

const amp = (db: number) => 10 ** (db / 20)
const speed = 343

// A rock face answers as a bundle of near returns, never as one click.
function face(random: Rng, at: number, gain: number, side: number, hz: number, spread: number, count: number) {
  return Array.from({length: count}, () => {
    const late = spread * random() ** 1.6
    return {at: at + late, gain: gain * (1 - .7 * late / spread) * (random() < .5 ? -1 : 1) / Math.sqrt(count),
      side: Math.max(-1, Math.min(1, side + .5 * (random() - .5))), hz: hz * (.7 + .6 * random())}
  })
}

// The mirror images of a source in a closed box, up to three bounces.
function box(size: readonly [number, number, number], source: readonly number[], ear: readonly number[], keep: number, hz: number) {
  const found: Reflection[] = []
  const image = (n: number, axis: number) => 2 * Math.ceil(n / 2) * size[axis] + (n % 2 ? -1 : 1) * source[axis]
  for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (let c = -2; c <= 2; c++) {
    const bounces = Math.abs(a) + Math.abs(b) + Math.abs(c)
    if (!bounces || bounces > 3) continue
    const x = image(a, 0) - ear[0], y = image(b, 1) - ear[1], z = image(c, 2) - ear[2]
    const far = Math.hypot(x, y, z)
    if (far / speed > .08) continue
    found.push({at: far / speed, gain: keep ** bounces / Math.max(.5, far) * 4, side: .9 * x / far, hz: hz / bounces})
  }
  return found
}

export const rooms: Readonly<Record<RoomId, Room>> = {
  // The taps at 118, 262 and 431 ms are the ones the booms have always had.
  valley: {seconds: 2.6, decay: [2.4, 1.9, .8], own: [2.46, 2.15, 1.89, .872, .52], seed: 0, sendDb: -20, tailDb: 4, tiltDb: -2, grown: .3, early: random => [
    ...face(random, .118, 1, -.7, 3200, .034, 16), ...face(random, .262, .74, .8, 1150, .05, 20),
    ...face(random, .431, .52, -.35, 480, .07, 24)]},
  // Two hard walls throw the sound to and fro: a flutter on top of the roar.
  tunnel: {seconds: 1.8, decay: [1.7, 1.6, .9], own: [1.67, 1.65, 1.64, 1.1, .835], seed: 3, sendDb: -2, tailDb: 5, tiltDb: -1.5, grown: .06, early: () =>
    Array.from({length: 10}, (_, i) => ({at: .023 * (i + 1), gain: amp(-2.5 * i), side: i % 2 ? .75 : -.75, hz: 6500 / (1 + i * .22)}))},
  // 12 by 24 by 6 metres of timber and hay.
  barn: {seconds: .6, decay: [.55, .40, .22], own: [.515, .463, .417, .295, .235], seed: 3, sendDb: -5, tailDb: 2, tiltDb: -2, grown: .05, modes: [90, 140, 210],
    early: () => box([12, 24, 6], [4.6, 9, 1], [6.8, 13.5, 1.6], .72, 5200)},
  // Plastered walls across a yard or a village street.
  harbour: {seconds: .8, decay: [.70, .60, .35], own: [.743, .701, .661, .49, .401], seed: 9, sendDb: -11, tailDb: 3, tiltDb: -1, grown: .1, early: random => [
    ...face(random, .062, 1, .8, 7000, .006, 5), ...face(random, .087, .82, -.8, 6200, .008, 6), ...face(random, .14, .58, .25, 4800, .014, 8)]},
  // Glass, seats and people: every side answers as a bundle. Six clean returns on
  // the steady roar of the road made a comb of it that whistled at 400 and 960 Hz.
  cab: {seconds: .12, decay: [.08, .05, .03], own: [.0875, .0652, .0486, .0361, .0296], seed: 71, sendDb: -15, tailDb: 3, tiltDb: -1, grown: .006, early: random =>
    [[3, .8, -.8], [3.9, .7, .7], [5.1, .55, -.3], [6.2, .5, .5], [7.6, .4, -.6], [9, .33, .2]]
      .flatMap(([ms, gain, side]) => face(random, ms / 1000, gain, side, 6800 - ms * 420, .005, 24))},
}

const octaves = [125, 250, 500, 1000, 2000, 4000]

// One stereo response. take picks other random numbers for the same room. Both
// ears together carry the energy of a single unit click, so the send level of a
// room is also how loud the room is.
export function* respond(id: RoomId, rate: number, take = 0): Work<[Samples, Samples]> {
  const room = rooms[id], length = Math.round(room.seconds * rate), place = roomIds.indexOf(id)
  const ears: [Samples, Samples] = [new Float32Array(length), new Float32Array(length)]
  const draw = room.seed + take
  const random = rng(7019 + 977 * place + 31 * draw)
  let walls = 0
  for (const {at, gain, side, hz} of room.early(random)) {
    const start = Math.round(at * rate)
    walls += gain * gain / rate
    for (let ear = 0; ear < 2; ear++) {
      const level = gain * Math.sqrt(.5 * (1 + (ear ? side : -side)))
      // A far wall gives back a rounded click; the ear turned away gets less top.
      const a = 1 - Math.exp(-2 * Math.PI * hz * (ear === Number(side > 0) ? 1 : .6) / rate)
      let left = level * a
      for (let i = start; i < length && Math.abs(left) > 1e-5; i++) { ears[ear][i] += left; left *= 1 - a }
    }
  }
  yield
  // The tail. Below 500 Hz both ears hear the same: the wave is longer than a head.
  const band = new Float32Array(length)
  for (let b = 0; b < octaves.length; b++) {
    const hz = octaves[b], fall = Math.exp(-6.908 / ((b ? room.own[b - 1] : room.own[0] * 1.05) * rate))
    const shared = hz < 500
    for (let ear = 0; ear < (shared ? 1 : 2); ear++) {
      const noise = rng(90001 + 131 * b + 1777 * ear + 17 * draw + place)
      const sections = [new Band(rate, hz * .75, .76), new Band(rate, hz * .75, .76), new Band(rate, hz * 1.34, .76), new Band(rate, hz * 1.34, .76)]
      let envelope = 1, energy = 0
      for (let i = 0; i < length; i++) {
        let x = noise() * 2 - 1
        sections[0].step(x); x = sections[0].high
        sections[1].step(x); x = sections[1].high
        x = sections[3].step(sections[2].step(x))
        const grow = i / (room.grown * rate)
        x *= envelope * (grow < 1 ? grow * grow * (3 - 2 * grow) : 1)
        envelope *= fall
        band[i] = x
        energy += x * x
        if (i % 16384 === 16383) yield
      }
      // As loud per hertz as the walls, give or take the room's own colour.
      const level = Math.sqrt(walls * hz * .71 / energy) * amp(room.tailDb + (hz > 1000 ? room.tiltDb * Math.log2(hz / 1000) : 0))
      for (let i = 0; i < length; i++) {
        ears[ear][i] += band[i] * level
        if (shared) ears[1][i] += band[i] * level
      }
      yield
    }
  }
  for (const [i, hz] of (room.modes ?? []).entries()) {
    const fall = 6.908 / (room.decay[0] * rate), turn = 2 * Math.PI * hz / rate
    const level = Math.sqrt(walls * 2 * fall * 60) * amp(-3 * i)
    for (let k = 0; k < length; k++) {
      const x = level * Math.sin(turn * k) * Math.exp(-fall * k)
      ears[0][k] += x
      ears[1][k] += x * (i % 2 ? -1 : 1)
    }
  }
  yield
  // Fade the last tenth, then set the energy.
  let energy = 0
  for (const ear of ears) for (let i = 0; i < length; i++) {
    ear[i] *= Math.min(1, (length - i) / (length * .1))
    energy += ear[i] * ear[i]
  }
  const trim = Math.sqrt(1 / energy)
  for (const ear of ears) for (let i = 0; i < length; i++) ear[i] *= trim
  return ears
}
export const response = (id: RoomId, rate: number, take = 0) => finish(respond(id, rate, take))

const baked = new Map<string, Promise<[Samples, Samples]>>()
function bake(id: RoomId, rate: number) {
  const key = id + rate
  let made = baked.get(key)
  if (!made) baked.set(key, made = bakeNext(() => respond(id, rate)))
  return made
}

const crossfade = .35
interface Slot { gate: GainNode; verb: ConvolverNode; wet: GainNode; room: Room; open: boolean; live: boolean; quietAt: number }

// The rooms as they are heard. Every place gets its own convolver while the
// course loads, because giving a running one a new response costs the main
// thread a frame. Only the room in use and the one just left are connected, so
// the audio thread never runs more than two.
export class Space {
  readonly input: GainNode
  private readonly slots = new Map<RoomId, Slot>()
  private readonly waiting = new Map<RoomId, Promise<unknown>>()
  private wanted?: RoomId
  // Every room leaves here.
  readonly out: GainNode

  constructor(private readonly ctx: BaseAudioContext, out: AudioNode) {
    this.input = new GainNode(ctx)
    this.out = new GainNode(ctx)
    this.out.connect(out)
  }

  get room() { return this.wanted }
  // Connected convolvers, for the budget check.
  get live() { return [...this.slots.values()].filter(s => s.live).length }

  prepare(ids: Iterable<RoomId>) {
    return Promise.all([...ids].map(id => {
      let ready = this.waiting.get(id)
      if (!ready) this.waiting.set(id, ready = bake(id, this.ctx.sampleRate).then(([left, right]) => {
        const buffer = this.ctx.createBuffer(2, left.length, this.ctx.sampleRate)
        buffer.copyToChannel(left, 0)
        buffer.copyToChannel(right, 1)
        const gate = new GainNode(this.ctx, {gain: 0})
        const verb = new ConvolverNode(this.ctx, {buffer, disableNormalization: true})
        const wet = new GainNode(this.ctx, {gain: amp(rooms[id].sendDb)})
        gate.connect(verb).connect(wet)
        this.slots.set(id, {gate, verb, wet, room: rooms[id], open: false, live: false, quietAt: 0})
      }).catch(() => {}))
      return ready
    }))
  }

  // Go to a room, or to none. Safe to call every frame: it only acts on a change
  // and picks the room up later when its response is still being made.
  enter(id: RoomId | undefined, t: number) {
    if (id && !this.slots.has(id)) void this.prepare([id])
    this.wanted = id
    const target = id && this.slots.get(id)
    for (const slot of this.slots.values()) {
      // No more updates will arrive in the menu to retire the tails.
      if (!id && slot.live) {
        slot.open = false
        slot.gate.gain.cancelScheduledValues(t).setValueAtTime(0, t)
        this.cut(slot)
      } else if (slot.open && slot !== target) {
        this.fade(slot, 0, t)
        slot.open = false
        slot.quietAt = t + crossfade + slot.room.seconds
      } else if (slot.live && !slot.open && t > slot.quietAt) this.cut(slot)
    }
    if (!target || target.open) return
    // A third place within one tail: the oldest of the two gives way.
    const ringing = [...this.slots.values()].filter(s => s.live && s !== target).sort((a, b) => a.quietAt - b.quietAt)
    if (ringing.length > 1) this.cut(ringing[0])
    if (!target.live) {
      this.input.connect(target.gate)
      target.wet.connect(this.out)
      target.live = true
    }
    target.open = true
    this.fade(target, 1, t)
  }

  private fade(slot: Slot, to: number, t: number) {
    const {gain} = slot.gate
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(t)
    else gain.cancelScheduledValues(t)
    gain.setValueAtTime(gain.value, t)
    gain.linearRampToValueAtTime(to, t + crossfade)
  }

  private cut(slot: Slot) {
    this.input.disconnect(slot.gate)
    slot.wet.disconnect()
    slot.live = false
  }
}

// The fell answers (src/cliffs.ts finds the walls). Not reverb: one clear return
// from the nearest great face, and the ones behind it rolling in after. db is how
// far under the blow the first of them lies: near enough that a child hears that
// the mountain spoke.
export const answer = {db: -3, longest: 3.6} as const
interface Tap { way: DelayNode; air: BiquadFilterNode; level: GainNode; side: StereoPannerNode }
export class Fell {
  readonly input: GainNode
  readonly out: GainNode
  private readonly taps: Tap[]
  // A return that is under way keeps its wall, or its pitch would slide.
  private busy = -Infinity
  private last: readonly Return[] = []
  constructor(ctx: BaseAudioContext, out: AudioNode, db: number = answer.db) {
    this.input = new GainNode(ctx)
    this.out = new GainNode(ctx, {gain: amp(db)})
    // Nothing under 70 Hz makes the trip: a wall of rock is smaller than that wave.
    const low = new BiquadFilterNode(ctx, {type: 'highpass', frequency: 70, Q: .6})
    this.input.connect(low)
    const spread = ledges(ctx.sampleRate), wide = ctx.createBuffer(2, spread[0].length, ctx.sampleRate)
    wide.copyToChannel(spread[0], 0)
    wide.copyToChannel(spread[1], 1)
    const rock = new ConvolverNode(ctx, {buffer: wide, disableNormalization: true})
    rock.connect(this.out).connect(out)
    this.taps = Array.from({length: returns}, () => {
      const way = new DelayNode(ctx, {maxDelayTime: answer.longest}), air = new BiquadFilterNode(ctx, {type: 'lowpass', Q: .5})
      const level = new GainNode(ctx, {gain: 0}), side = new StereoPannerNode(ctx)
      low.connect(way).connect(air).connect(level).connect(side).connect(rock)
      return {way, air, level, side}
    })
    this.walls(returnsOf([], 1, 0), 0)
  }
  // Something loud goes out now, for so long.
  sent(t: number, seconds = .8) { this.busy = Math.max(this.busy, t + seconds + (this.last.at(-1)?.seconds ?? 2)) }
  // Where the walls are from here. Waits while an answer is still on its way.
  walls(found: readonly Return[], t: number) {
    if (t < this.busy) return
    this.last = found
    this.taps.forEach(({way, air, level, side}, i) => {
      const r = found[i]
      level.gain.setValueAtTime(r?.gain ?? 0, t)
      if (!r) return
      way.delayTime.setValueAtTime(Math.min(answer.longest, r.seconds), t)
      air.frequency.setValueAtTime(r.hz, t)
      side.pan.setValueAtTime(r.pan, t)
    })
  }
}
