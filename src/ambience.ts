import { bakeBed, bedLufs, beds, type BedId } from './ambience-beds'
import { hourOf, moods, nowhere, places, survey, type Around, type Guest, type Hour, type Place } from './ambience-places'
import { call, creatureRate, takesEach, type Creature } from './creature-voices'
import { nextCry, singersHere, sheepNearby, type Ear } from './ear'
import { gustAt } from './gusts'
import { hear, hidden, Placed } from './hearing'
import type { SkyLight } from './sky'
import { Band, bakeNext, rng, type Samples, type Work } from './sound-kernel'
import { landAt } from './terrain-height'
import type { Track } from './types'

// The valley itself: at most four long loops for the place the listener is in,
// and the animals that live there, each at its own spot in the world.

const amp = (db: number) => 10 ** (db / 20)
const clamp = (x: number) => Math.max(0, Math.min(1, x))

export type Listening = 'race' | 'field' | 'scene' | 'finish'
// LUFS with the faders a new family has (master .7, effects .85).
export const levels: Readonly<Record<Listening, number>> = {race: -45, field: -33, scene: -30, finish: -38}
// While the player drives, the valley lies this much lower still: it is the ground under
// his own engine (18 dB under a steady 60 km/h), and it comes back when he stands still.
export const drivingDb = -10
const freshDb = 20 * Math.log10(.7 * .85)
const gainOf = (mode: Listening) => amp(levels[mode] - bedLufs - freshDb)

// ---------------------------------------------------------------------------
// Buffers. Baked once, in small slices, and shared by every drive.

const bedBuffers = new Map<BedId, {buffer?: AudioBuffer; asked: number}>()
let asked = 0
// Sixteen loops would be 40 MB. Six are kept: the four that play and two that
// were just left or are just ahead.
const keep = 6
function bedBuffer(id: BedId) {
  let entry = bedBuffers.get(id)
  if (!entry) {
    const made = entry = {buffer: undefined as AudioBuffer | undefined, asked: 0}
    bedBuffers.set(id, made)
    void bakeNext(() => bakeBed(id)).then(({samples, rate}) => {
      made.buffer = bufferOf([samples], rate)
      // Several places can be requested while the first one is still baking.
      // Enforce the cap as buffers arrive, using their last request order.
      const ready = [...bedBuffers].filter(([, e]) => e.buffer).sort((a, b) => a[1].asked - b[1].asked)
      while (ready.length > keep) bedBuffers.delete(ready.shift()![0])
    }, () => bedBuffers.delete(id))
  }
  entry.asked = ++asked
  return entry.buffer
}
function bufferOf(channels: readonly Samples[], rate: number) {
  const buffer = new AudioBuffer({length: channels[0].length, numberOfChannels: channels.length, sampleRate: rate})
  channels.forEach((x, i) => buffer.copyToChannel(x, i))
  return buffer
}
const callBuffers = new Map<Creature, AudioBuffer[]>()
function* everyCall(who: Creature): Work<AudioBuffer[]> {
  const list: AudioBuffer[] = []
  for (let take = 0; take < takesEach; take++) { list.push(bufferOf([call(who, take)], creatureRate)); yield }
  return list
}
export function callOf(who: Creature) {
  const known = callBuffers.get(who)
  if (known) return known
  callBuffers.set(who, [])
  void bakeNext(() => everyCall(who)).then(list => { callBuffers.set(who, list) }, () => callBuffers.delete(who))
  return []
}
// Megabytes of audio held here, for the budget check.
export const ambienceMegabytes = () => {
  let bytes = 0
  for (const {buffer} of bedBuffers.values()) if (buffer) bytes += buffer.length * 4
  for (const list of callBuffers.values()) for (const b of list) bytes += b.length * 4
  return bytes / 1e6
}
export const ambienceReady = () => [...bedBuffers.values()].every(e => e.buffer) && [...callBuffers.values()].every(l => l.length)

// Far thunder: a long soft roll with no crack in it, ever. A four-year-old is
// listening.
export function* bakeThunder(rate = 8000): Work<Samples> {
  const seconds = 8.5, out: Samples = new Float32Array(seconds * rate), random = rng(8807)
  const low = [new Band(rate, 130), new Band(rate, 130), new Band(rate, 34)]
  const lumps = Array.from({length: 9}, (_, i) => ({at: 1.3 + 5 * (i / 9) + .5 * random(), wide: .5 + .8 * random(), size: (.5 + .5 * random()) * (1 - i / 14)}))
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    let level = 0
    for (const l of lumps) level += l.size * Math.exp(-(((t - l.at) / l.wide) ** 2))
    low[2].step(low[1].step(low[0].step(random() * 2 - 1)))
    out[i] = low[2].high * level * clamp(t / 1.2) * clamp((seconds - t) / 2)
    if (i % 4096 === 4095) yield
  }
  let sum = 0, most = 0
  const window = Math.round(rate * .4)
  for (let i = 0; i < out.length; i++) {
    sum += out[i] ** 2 - (i >= window ? out[i - window] ** 2 : 0)
    most = Math.max(most, sum)
  }
  const gain = amp(-20) / Math.sqrt(most / window)
  for (let i = 0; i < out.length; i++) out[i] *= gain
  return out
}
let thunder: AudioBuffer | undefined, thunderAsked = false

// ---------------------------------------------------------------------------

// How a loop stands between the speakers. spread 0 is one point in the world.
const stands: Readonly<Record<BedId, {spread: number; lag: number; gust?: readonly [calmDb: number, gustDb: number]}>> = {
  // The same wave reaches the far end of the beach a moment later.
  surf: {spread: .62, lag: .42}, swell: {spread: .62, lag: .55},
  stream: {spread: .6, lag: 9.7}, trickle: {spread: .5, lag: 11.3},
  grass: {spread: .85, lag: 13.1, gust: [-6, 6]}, wind: {spread: .8, lag: 15.7, gust: [-4, 5]},
  gutters: {spread: .6, lag: 8.9},
  snow: {spread: .85, lag: 10.2, gust: [-7, 4]}, ice: {spread: .7, lag: 14.6},
  mast: {spread: 0, lag: 0, gust: [-2, 4]}, flags: {spread: .65, lag: 7.3, gust: [-7, 3]},
  bulbs: {spread: .5, lag: 3.005}, neon: {spread: 0, lag: 0}, tractor: {spread: 0, lag: 0},
}
interface Loop { id: BedId; sources: AudioBufferSourceNode[]; sides: StereoPannerNode[]; level: GainNode; gone: number }
interface Visitor { placed: Placed; source: AudioBufferSourceNode; until: number; hushed?: boolean; indoors: boolean; who: Creature; startled?: boolean }

const mostLoops = 4
export const quietMetres = 20
export type Cars = readonly {readonly x: number; readonly z: number}[]

import { fadeVoice, priority, type VoicePool } from './voice-pool'

export class Ambience {
  // Everything here passes through one filter, which a tunnel closes.
  readonly bus: GainNode
  private readonly tone: BiquadFilterNode
  private readonly breath: GainNode
  private readonly under: GainNode
  private moving = 0
  private readonly loops = new Map<BedId, Loop>()
  private readonly visitors: Visitor[] = []
  private readonly next = new Map<string, number>()
  readonly around: Around = nowhere()
  private hour: Hour = 'day'
  private town = false
  private mode: Listening = 'race'
  private nextSurvey = 0
  private nextThunder = 0
  private rolls: AudioBufferSourceNode[] = []
  // Until then no animal calls.
  private peace = 0
  private readonly random = rng(Math.floor(Math.random() * 2 ** 31))
  private readonly recent = new Map<Creature, number>()

  // send: the room, so a bird rings off the same hill as the car.
  constructor(private readonly ctx: BaseAudioContext, out: AudioNode, private readonly send?: AudioNode, private readonly pool?: VoicePool) {
    this.bus = new GainNode(ctx, {gain: 0})
    this.tone = new BiquadFilterNode(ctx, {type: 'lowpass', frequency: 19000, Q: .5})
    this.breath = new GainNode(ctx)
    this.under = new GainNode(ctx)
    this.tone.connect(this.breath).connect(this.under).connect(this.bus).connect(out)
  }

  setting(light: SkyLight, raining: boolean, winter: boolean, town: boolean) {
    this.hour = hourOf(light, raining, winter)
    this.wet = this.hour === 'rain'
    this.storm = false
    if (this.town !== town) this.next.clear()
    this.town = town
    this.nextSurvey = 0
  }

  // wet: this is a day of showers. storm: the sky has lightning of its own.
  private wet = false
  private storm = false
  // The shower has gone over: the gutters run on for a while, and then the birds
  // are back, all at once, as they are after rain.
  shower(level: number, storm: boolean) {
    if (!this.wet) return
    this.storm = storm
    const hour = level < (this.hour === 'rain' ? .3 : .55) ? 'day' : 'rain'
    if (hour === this.hour) return
    this.hour = hour
    this.next.clear()
    this.nextSurvey = 0
  }
  // A cloud lit up. Its thunder walks for four to nine seconds.
  struck(t: number, pan: number) { if (this.roll()) this.rumble(t + 4 + 5 * this.random(), pan) }

  // Bakes what the first minute at this spot will need. x, z: where it starts.
  prepare(track: Track, x: number, z: number) {
    const land = landAt(track), here = survey(land, x, z, 2, this.town)
    for (const id of this.wanted(here).keys()) bedBuffer(id)
    for (const place of places) if (here.weight[place] > .1) for (const g of moods[place][this.hour].guests) callOf(g.who)
    if (sheepNearby().length) { callOf('ewe'); callOf('lamb') }
    for (const who of singersHere()) callOf(who)
    if (this.hour === 'rain') void this.roll()
  }

  private roll() {
    if (!thunderAsked) {
      thunderAsked = true
      void bakeNext(() => bakeThunder()).then(x => { thunder = bufferOf([x], 8000) }, () => { thunderAsked = false })
    }
    return thunder
  }

  // The loops this spot asks for, loudest first, with their gain.
  private wanted(here: Around) {
    const sum = new Map<BedId, number>()
    for (const place of places) {
      const weight = here.weight[place]
      if (weight < .03) continue
      for (const [id, db] of Object.entries(moods[place][this.hour].beds) as [BedId, number][])
        sum.set(id, (sum.get(id) ?? 0) + weight * amp(db))
    }
    // One that already plays holds its seat against a newcomer of about its size.
    const size = ([id, gain]: [BedId, number]) => gain * (this.loops.has(id) ? 1.35 : 1)
    return new Map([...sum].filter(([, gain]) => gain > .025).sort((a, b) => size(b) - size(a)).slice(0, mostLoops))
  }

  listen(mode: Listening, t: number, lag = .4) {
    this.mode = mode
    this.bus.gain.setTargetAtTime(this.silent ? 0 : gainOf(mode), t, lag)
  }
  // The end of an adventure is still: no wind, and whoever calls is let go.
  private silent = false
  silence(on: boolean, t: number) {
    if (on === this.silent) return
    this.silent = on
    this.listen(this.mode, t, on ? .5 : .4)
    if (on) for (const v of this.visitors) if (!v.hushed) { v.hushed = true; v.source.stop(t + .4); v.placed.hush(t); v.until = t + .6 }
  }

  // The other way round: while a car hangs over a jump the engines give way, and
  // for that long one hears where one is. quiet 0 to 1, up to 10 dB.
  private opened = 0
  private held = 0
  open(quiet: number, t: number) {
    if (t < this.held || quiet === this.opened || Math.abs(quiet - this.opened) < .04 && quiet) return
    this.breath.gain.setTargetAtTime(amp(10 * quiet), t, quiet > this.opened ? .07 : .3)
    this.opened = quiet
  }

  // Work inside a house: until then no animal is heard.
  indoors(until: number) { this.peace = Math.max(this.peace, until) }

  // Wind and birds sink by 10 dB for three seconds, so that one can hear far.
  holdBreath(t: number) {
    const {gain} = this.breath
    this.held = t + 5
    this.opened = 0
    gain.cancelScheduledValues(t)
    gain.setTargetAtTime(.32, t + .3, .2)
    gain.setTargetAtTime(1, t + 3.4, .7)
  }

  // shelter 0 to 1: how far the listener is under a roof. sea: inside the wave.
  update(track: Track, ear: Ear, t: number, {shelter = 0, sea = false, speed = 0, cars = []}: {shelter?: number; sea?: boolean; speed?: number; cars?: Cars} = {}) {
    const land = landAt(track), gust = gustAt(t, track.seed)
    this.ear = ear
    const moving = this.mode === 'field' ? clamp((Math.abs(speed) - 1) / 4) : 0
    if (moving !== this.moving && (Math.abs(moving - this.moving) > .04 || moving === 0 || moving === 1)) {
      this.moving = moving
      this.under.gain.setTargetAtTime(amp(drivingDb * moving), t, moving ? .5 : 1.2)
    }
    if (t >= this.nextSurvey) {
      this.nextSurvey = t + .2
      survey(land, ear.x, ear.z, ear.y - land.height(ear.x, ear.z), this.town, this.around)
      if (sea) this.around.weight.shore = 1.6
      this.tone.frequency.setTargetAtTime(sea ? 1500 : 19000 * (1 - shelter) + 900 * shelter, t, .12)
      this.seat(t)
    }
    // Everything the wind moves, moves together.
    for (const loop of this.loops.values()) {
      const {gust: range} = stands[loop.id]
      if (range && !loop.gone) loop.level.gain.setTargetAtTime(this.target(loop.id, shelter) * amp(range[0] + (range[1] - range[0]) * gust), t, .22)
    }
    this.visit(land, ear, t, shelter, speed, cars)
    if (this.hour === 'rain' && !this.storm && t > this.nextThunder) {
      if (this.nextThunder && this.roll() && shelter < .5) this.rumble(t)
      this.nextThunder = t + 40 + 65 * this.random()
    }
  }

  private readonly gains = new Map<BedId, number>()
  private target(id: BedId, shelter: number) { return (this.gains.get(id) ?? 0) * (1 - .62 * shelter) }

  private seat(t: number) {
    const want = this.wanted(this.around)
    for (const loop of this.loops.values()) {
      if (want.has(loop.id)) { loop.gone = 0; continue }
      if (!loop.gone) { loop.gone = t + 3; loop.level.gain.setTargetAtTime(0, t, .6) }
      else if (t > loop.gone) this.drop(loop)
    }
    for (const [id, gain] of want) {
      this.gains.set(id, gain)
      let loop = this.loops.get(id)
      if (!loop) {
        const buffer = bedBuffer(id)
        if (!buffer || this.loops.size > mostLoops) continue
        loop = this.start(id, buffer, t)
      }
      if (!stands[id].gust) loop.level.gain.setTargetAtTime(gain, t, .5)
      const pan = this.side(id)
      const {spread} = stands[id]
      loop.sides.forEach((s, i) => s.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan.pan + (spread ? (i ? spread : -spread) * pan.width : 0))), t, .25))
    }
  }

  // Where a loop comes from. Grass and open wind are all around.
  private side(id: BedId) {
    const {ear, around: {from, weight}} = this
    const at: Place | undefined = id === 'surf' || id === 'swell' || id === 'ice' ? 'shore' : id === 'stream' || id === 'trickle' ? 'river'
      : id === 'mast' ? 'strip' : id === 'gutters' || id === 'tractor' ? weight.town ? undefined : 'farm' : undefined
    if (id === 'neon') return {pan: hear(ear, this.window.x, ear.y, this.window.z).pan, width: 1}
    if (!at) return {pan: 0, width: 1}
    const {x, z, metres} = from[at], near = clamp(1 - metres / 160)
    return {pan: hear(ear, x, ear.y, z).pan * clamp(metres / 14), width: .35 + .65 * near}
  }
  private ear: Ear = {x: 0, y: 0, z: 0, rightX: 1, rightZ: 0, frame: 0}
  // The shop with the tube over its door.
  window = {x: 0, z: 0}

  private start(id: BedId, buffer: AudioBuffer, t: number) {
    const {spread, lag} = stands[id], level = new GainNode(this.ctx, {gain: 0})
    level.connect(this.tone)
    const loop: Loop = {id, sources: [], sides: [], level, gone: 0}
    const from = this.random() * buffer.duration
    for (let i = 0; i < (spread ? 2 : 1); i++) {
      const source = new AudioBufferSourceNode(this.ctx, {buffer, loop: true}), side = new StereoPannerNode(this.ctx)
      source.connect(side).connect(level)
      source.start(t, (from + i * lag) % buffer.duration)
      loop.sources.push(source)
      loop.sides.push(side)
    }
    this.loops.set(id, loop)
    return loop
  }
  private drop(loop: Loop) {
    for (const s of loop.sources) s.stop()
    loop.level.disconnect()
    this.loops.delete(loop.id)
  }

  // -------------------------------------------------------------------------
  // The animals

  private visit(land: ReturnType<typeof landAt>, ear: Ear, t: number, shelter: number, speed: number, cars: Cars) {
    const {visitors} = this
    for (let i = visitors.length - 1; i >= 0; i--) {
      const v = visitors[i]
      if (t > v.until) { v.placed.leave(); visitors.splice(i, 1); continue }
      // A car may stay by the bird. Stop the call once, without sliding its
      // retirement time forward on every frame or bringing it back on exit.
      if (v.hushed) continue
      const scared = !v.startled && cars.some(c => Math.hypot(c.x - v.placed.x, c.z - v.placed.z) < quietMetres)
      if (scared) { v.hushed = true; v.source.stop(t + .12); v.placed.hush(t); v.until = t + .3; continue }
      v.placed.aim(ear, this.cover(land, ear, v.placed, v.indoors, shelter), t)
    }
    // One that skips aside for a car says so there and then, however loud the road is.
    // One animal at a time, and then the valley has its peace: a flock that answers
    // sheep by sheep is a siren. The birds of the picture never call.
    for (let cry = nextCry(); cry; cry = nextCry()) {
      if (this.silent || t < this.peace || shelter > .5 || cry.who !== 'ewe' && cry.who !== 'lamb' && cry.who !== 'dog') continue
      if (!this.say(cry.who, cry.x, cry.y, cry.z, cry.db, t, ear, land)) continue
      visitors[visitors.length - 1].startled = true
      this.peace = t + 20
    }
    if (!this.silent) for (const place of places) {
      const weight = this.around.weight[place]
      if (weight < .12) continue
      moods[place][this.hour].guests.forEach((g, i) => {
        const key = place + i, due = this.next.get(key)
        const wait = g.every[0] + (g.every[1] - g.every[0]) * this.random()
        // The first one comes sooner, so that a place speaks when you arrive.
        if (due === undefined) return void this.next.set(key, t + wait * (.15 + .5 * this.random()))
        if (t < due) return
        this.next.set(key, t + wait / Math.min(1, .4 + weight))
        // Nothing lands next to a road that is being raced on.
        if (t < this.peace || speed > 3 || shelter > .5) return void this.next.set(key, t + 2 + 4 * this.random())
        const spot = this.spot(land, ear, g, place)
        if (!spot || cars.some(c => Math.hypot(c.x - spot.x, c.z - spot.z) < quietMetres)) return
        if (this.say(g.who, spot.x, spot.y, spot.z, g.db, t, ear, land, !!g.indoors)) this.peace = t + 20
      })
    }
  }
  private cover(land: ReturnType<typeof landAt>, ear: Ear, at: {x: number; y: number; z: number}, indoors: boolean, shelter: number) {
    if (indoors || shelter > .5) return 'room' as const
    return hidden(land.height, ear.x, ear.y, ear.z, at.x, at.y, at.z) ? 'hill' as const : 'open' as const
  }
  private spot(land: ReturnType<typeof landAt>, ear: Ear, g: Guest, place: Place) {
    const [least, most] = g.from, y = (x: number, z: number) => Math.max(0, land.height(x, z)) + g.up[0] + (g.up[1] - g.up[0]) * this.random()
    if (g.who === 'ewe' || g.who === 'lamb') {
      // A sheep that stands in the picture, when one does.
      const flock = sheepNearby(), close: number[] = []
      for (let i = 0; i < flock.length; i += 2) {
        const d = Math.hypot(flock[i] - ear.x, flock[i + 1] - ear.z)
        if (d > 6 && d < most * 1.6) close.push(i)
      }
      if (close.length) {
        const i = close[Math.floor(this.random() * close.length)]
        return {x: flock[i], y: y(flock[i], flock[i + 1]), z: flock[i + 1]}
      }
    }
    const metres = least + (most - least) * this.random()
    if (g.indoors) {
      const {x, z, metres: far} = this.around.from.farm
      return far < most * 2.4 ? {x, y: y(x, z), z} : undefined
    }
    // Eiders sit on the water and terns hang over it: north is the sea.
    const turn = place === 'shore' ? -Math.PI * (.12 + .76 * this.random()) : 2 * Math.PI * this.random()
    const x = ear.x + metres * Math.cos(turn), z = ear.z + metres * Math.sin(turn)
    return {x, y: y(x, z), z}
  }

  private pick(who: Creature) {
    const list = callOf(who)
    if (!list.length) return
    let take = Math.floor(this.random() * list.length)
    if (take === this.recent.get(who)) take = (take + 1) % list.length
    this.recent.set(who, take)
    return list[take]
  }

  // One call at one spot. Returns false while the voice is still being made.
  private say(who: Creature, x: number, y: number, z: number, db: number, t: number, ear: Ear, land: ReturnType<typeof landAt>, indoors = false) {
    const buffer = this.pick(who)
    if (!buffer) return false
    const placed = new Placed(this.ctx, this.tone, x, y, z, amp(db) * .5)
    if (this.send) placed.also(this.send)
    placed.aim(ear, this.cover(land, ear, placed, indoors, 0), t, 0)
    const source = new AudioBufferSourceNode(this.ctx, {buffer, playbackRate: .97 + .06 * this.random()})
    if (this.pool) {
      const gate = new GainNode(this.ctx)
      if (!this.pool.take(t, t + buffer.duration / source.playbackRate.value, priority.creature, amp(db),
        at => fadeVoice(gate.gain, at, [source]))) return false
      source.connect(gate).connect(placed.input)
    } else source.connect(placed.input)
    source.start(t)
    this.visitors.push({placed, source, who, indoors, until: t + buffer.duration / source.playbackRate.value + .3})
    return true
  }

  // One roll at a time. It is as loud in a race as it is in a scene, for the low
  // end of the valley is all that comes through between two gears.
  private rumble(t: number, pan = .9 * this.random() - .45) {
    if (!thunder || this.rolls.length) return
    const {ctx} = this, loud = amp(levels.scene - levels[this.mode]), level = new GainNode(ctx, {gain: (.42 + .2 * this.random()) * loud})
    level.connect(this.tone)
    // The far end of the cloud is heard later, from the other side.
    for (const [late, side, rate] of [[0, pan, .9 + .2 * this.random()], [.37, -.6 * pan + (pan < 0 ? .3 : -.3), .86 + .1 * this.random()]] as const) {
      const source = new AudioBufferSourceNode(ctx, {buffer: thunder, playbackRate: rate})
      source.connect(new GainNode(ctx, {gain: late ? .55 : .85})).connect(new StereoPannerNode(ctx, {pan: Math.max(-.9, Math.min(.9, side))})).connect(level)
      source.start(t + late)
      this.rolls.push(source)
      source.onended = () => { this.rolls = this.rolls.filter(s => s !== source) }
    }
  }

  stop(t: number) {
    this.silent = false
    this.bus.gain.setTargetAtTime(0, t, .05)
    for (const loop of this.loops.values()) for (const s of loop.sources) s.stop(t + .35)
    for (const v of this.visitors) v.source.stop(t + .35)
    for (const s of this.rolls) s.stop(t + .35)
    this.rolls = []
    this.nextThunder = 0
    this.loops.clear()
    this.visitors.length = 0
  }

  // Live sources and nodes, for the budget check.
  get size() { return {loops: this.loops.size, visitors: this.visitors.length, nodes: 4 + [...this.loops.values()].reduce((n, l) => n + 1 + 2 * l.sources.length, 0) + 5 * this.visitors.length} }
  get playing() { return [...this.loops.keys()] }
  get listening() { return this.mode }
}
