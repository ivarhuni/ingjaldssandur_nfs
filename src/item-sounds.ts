import { priority as rank, voiceCap, type VoicePool } from './voice-pool'
export { voiceCap } from './voice-pool'
import { ItemBank, clipLoudness, clipSeconds, loops, type ClipName } from './item-sound-bank'
import { itemKinds, tierOf, type ItemKind } from './item-core'
import { gatlingTime, streamShot } from './item-gatling'
import { reflectShot, reflectTime } from './item-guard'
import { rocketShots, rocketTime } from './item-rocket'
import { fireworkAge, fireworkFlight, fireworkShot, fireworkWindow } from './item-firework'
import { baleShot } from './item-balebomb'
import { armed, mineShot } from './item-mine'
import { rideIgnition, rideTime } from './item-ride'
import { showsWeapon } from './item-behaviours'
import { revealTime } from './item-reveal'
import type { Race } from './race'
import type { ItemEvent, ItemKind as PrizeKind, ItemShot, ItemState } from './race-items'

// The sound of the item game: what each of the twelve weapons says when it is
// ready, fired, flying and landing, the warning, the pockets, and the family
// for heat, twins, draft, tail and catch. The strips come from
// item-sound-bank.ts; this file decides which, when, where and how loud.
//
// ItemVoices plays a cue and knows nothing of a race, so Karmageddon uses it
// too. ItemSounds reads a circuit race and calls it.

export type ItemPhase = 'ready' | 'fire' | 'hit' | 'end' | 'struck' | 'block' | 'perfect' | 'landed' | 'refused'
  | 'pickup' | 'stamp' | 'ball' | 'warning' | 'full' | 'fuse' | 'tail' | 'reel-in' | 'snap' | 'catch' | 'fumble' | 'air' | 'sog' | 'past' | 'handicap'

export interface ItemCue {
  phase: ItemPhase
  kind?: ItemKind
  // Flames 0 to 3. They raise the bright layers and only ever push the thump.
  heat?: number
  // 2 for a Tvenna, 3 for a Þrenna.
  level?: number
  // The pocket a stamp lands in, 0 in front. -1 rings the whole rack.
  pocket?: number
  // Which of a burst's balls.
  count?: number
  // Seconds from now.
  after?: number
  // -1 left to 1 right, and metres away. Own sounds leave both out.
  pan?: number
  distance?: number
  // Behind the listener: nothing above 2.5 kHz.
  behind?: boolean
  // The player's own. Others give way first when the voices run out.
  own?: boolean
  // dB on every layer, and a pitch factor for a struck body or a step.
  trim?: number
  rate?: number
}

interface Layer {
  readonly clip: ClipName
  // LUFS at the fresh profile's faders, beside the listener, in the middle.
  readonly lufs: number
  readonly at: number
  // bright rises with heat, low only gets louder, tail gives way first.
  readonly part?: 'bright' | 'low' | 'tail'
  readonly rate?: number
  readonly pan?: number
  readonly to?: number
}
const layer = (clip: ClipName, lufs: number, at = 0, more: Omit<Layer, 'clip' | 'lufs' | 'at'> = {}): Layer => ({clip, lufs, at, ...more})
const bright = {part: 'bright'} as const, low = {part: 'low'} as const, tail = {part: 'tail'} as const

// The silence between the mechanism and the crack.
export const hole = .06
const fifth = 2 ** (7 / 12)
const semitones = (n: number) => 2 ** (n / 12)

export const weaponCues: Readonly<Record<ItemKind, {
  ready: readonly Layer[]; fire: readonly Layer[]; hit: readonly Layer[]; end?: readonly Layer[]
  // Seconds of silence asked for at the press, when not the usual hole.
  hush?: number
}>> = {
  bazooka: {
    ready: [layer('bazookaReady', -23)],
    fire: [layer('latch', -29), layer('bazookaCrack', -18, hole, bright), layer('punch', -15, hole, low),
      layer('backblast', -23, hole + .015, {part: 'tail', pan: -.45})],
    hit: [layer('shrapnel', -21, .03, tail)],
  },
  homing: {
    ready: [layer('homingReady', -22)],
    fire: [layer('latch', -31), layer('homingPop', -21, hole, bright), layer('punch', -21, hole, low),
      layer('ignite', -18, rocketTime.homingLaunch, bright)],
    hit: [layer('shrapnel', -24, .03, {part: 'tail', rate: 1.16})],
  },
  gatling: {
    ready: [layer('spinUp', -23)],
    fire: [layer('spinUp', -19, 0, {part: 'bright', rate: 1.12})],
    hit: [],
    end: [layer('spinDown', -24)],
    hush: 0,
  },
  mine: {
    ready: [layer('mineReady', -22)],
    fire: [layer('latch', -31), layer('boink', -18, .03, bright), layer('boinkLow', -20, .03, low)],
    hit: [layer('trigger', -22, 0, bright), layer('shrapnel', -23, .11, tail)],
    hush: .03,
  },
  shockwave: {
    ready: [layer('inhale', -26, 0, {rate: .9})],
    fire: [layer('inhale', -17, 0, bright)],
    hit: [layer('shockLow', -12, 0, low), layer('shockRingA', -19, .004, {part: 'bright', to: -1}),
      layer('shockRingB', -19, .004, {part: 'bright', to: 1})],
    hush: .25,
  },
  shield: {
    ready: [layer('shieldReady', -22)],
    fire: [layer('dome', -18)],
    hit: [],
    end: [layer('domeDown', -25)],
    hush: 0,
  },
  turbo: {
    ready: [layer('turboReady', -23)],
    fire: [layer('dump', -18, 0, bright), layer('kick', -17, hole, low)],
    hit: [],
    end: [layer('sigh', -26)],
  },
  ride: {
    ready: [layer('match', -26)],
    fire: [layer('fuse', -15.5, 0, bright), layer('roar', -16, rideIgnition, bright), layer('roarLow', -15, rideIgnition, low)],
    hit: [layer('snap', -25)],
    end: [layer('coughs', -20)],
    hush: 0,
  },
  firework: {
    ready: [layer('match', -22)],
    fire: [layer('latch', -30), layer('homingPop', -22, hole, {part: 'bright', rate: .8}), layer('punch', -19, hole, low)],
    hit: [layer('crackles', -20, .1, {part: 'tail', pan: -.5}), layer('crackles', -20, .13, {part: 'tail', pan: .5, rate: .93})],
  },
  balebomb: {
    ready: [layer('twine', -24)],
    fire: [layer('grunt', -19, .03, bright), layer('gruntLow', -16, .03, low)],
    hit: [layer('straw', -19, .02, tail)],
    hush: .03,
  },
  wave: {
    ready: [layer('gull', -27)],
    fire: [layer('heave', -17, 0, bright)],
    hit: [layer('foam', -23, 0, {part: 'tail', rate: 1.35})],
    end: [layer('foam', -21)],
    hush: 0,
  },
  jet: {
    ready: [layer('jetReady', -24)],
    fire: [layer('latch', -31), layer('jetLight', -17, hole, bright), layer('kick', -16, hole, low)],
    hit: [layer('past', -24)],
    end: [layer('jetDown', -23)],
  },
}

// How long the boom of a launch or a blast waits, so the mechanism is heard
// alone before it. track-powers.ts hands it to the impact bus.
export function boomDelay(item: string | null | undefined, phase: 'fire' | 'hit') {
  if (!item || !isWeapon(item)) return 0
  if (phase === 'hit') return item === 'mine' ? .08 : 0
  return item === 'ride' ? rideIgnition : weaponCues[item].hush ?? hole
}

// C5 in front, E5 second, G5 third.
export const pocketRates = [1, semitones(4), semitones(7)] as const
// What the flames add: semitones on the bright layers, dB on the thump.
export const heatBright = [0, 2, 4, 6] as const
export const heatLow = [0, 2, 3.5, 5] as const
const flames: readonly (readonly Layer[])[] = [[], [layer('heat1', -22)], [layer('heat2', -20), layer('embers', -25, .12, {part: 'tail', rate: 1.5})],
  [layer('heat3', -18), layer('embers', -23, .14, tail)]]

const family: Readonly<Partial<Record<ItemPhase, readonly Layer[]>>> = {
  struck: [layer('rattle', -17)],
  block: [layer('guardBreak', -18)],
  // Iron, and then the same rocket leaves again.
  perfect: [layer('anvil', -15), layer('kick', -21, 0, low), layer('homingPop', -22, .14), layer('ignite', -21, .2)],
  landed: [layer('landed', -20)],
  refused: [layer('refused', -22)],
  pickup: [layer('smash', -19.5)],
  stamp: [layer('stamp', -20)],
  full: [layer('tok', -23)],
  tail: [layer('ratchet', -21)],
  'reel-in': [layer('ratchet', -26, 0, {rate: 1.3})],
  snap: [layer('snap', -15)],
  catch: [layer('smack', -18, hole, low), layer('tame', -20, hole + .04), layer('clunk', -20, .55)],
  fumble: [layer('droop', -22)],
  air: [layer('airDive', -22)],
  sog: [layer('cork', -19)],
  past: [layer('past', -17)],
  handicap: [layer('notch', -23)],
}

// ---------------------------------------------------------------------------
// Voices

type Studio = {
  ctx?: BaseAudioContext
  // The strips. Missing in a test rig: then nothing here plays.
  items?: ItemBank
  voices?: VoicePool
}

// The fresh profile's master and effects faders (.7 and .85) take 4.5 dB.
const faderDb = 4.5
const gainFor = (clip: ClipName, lufs: number) => 10 ** ((lufs + faderDb - clipLoudness[clip]) / 20)
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))
const near = (distance: number) => 1 / (1 + Math.max(0, distance) / 25)
// Air takes the top first; a sound from behind never has any.
const openness = (distance: number, behind: boolean) => Math.min(behind ? 2500 : 20000, 1200 + 18800 * near(distance))
// A film's doppler: the sound is 1.3 times as late as the distance makes it.
const flightDelay = 1.3 / 343
const longest = 1

export interface Voice {readonly source: AudioBufferSourceNode; readonly gain: GainNode; readonly rank: number; end: number}
interface Loop {
  key: number; source: AudioBufferSourceNode; gain: GainNode; filter?: BiquadFilterNode; pan?: StereoPannerNode; delay?: DelayNode
  level: number; seen: number; rate: number
}

export class ItemVoices {
  private readonly shots: Voice[] = []
  private readonly loops: Loop[] = []
  private frame = 0
  constructor(private readonly studio: Studio) {}

  get ready() { return !!this.studio.ctx && !!this.studio.items?.ready }
  get live() { return {shots: this.shots.length, loops: this.loops.length} }

  // One strip. Returns nothing when every voice is busy with something that
  // matters more.
  strike(out: AudioNode, t: number, clip: ClipName, gain: number, place: {rate?: number; pan?: number; to?: number; cutoff?: number; rank?: number} = {}) {
    const ctx = this.studio.ctx, buffer = this.studio.items?.get(clip), mine = place.rank ?? rank.own
    if (!ctx || !buffer || !(gain > 1e-4)) return
    const shots = this.shots, now = ctx.currentTime
    for (let i = shots.length; i--;) if (shots[i].end <= now) { shots[i] = shots[shots.length - 1]; shots.pop() }
    if (!this.studio.voices && shots.length >= voiceCap.shots) {
      let give = 0
      for (let i = 1; i < shots.length; i++) {
        const a = shots[i], b = shots[give]
        if (a.rank > b.rank || a.rank === b.rank && a.end < b.end) give = i
      }
      if (shots[give].rank < mine) return
      this.cut(shots[give], now)
      shots.splice(give, 1)
    }
    const rate = place.rate ?? 1
    const source = new AudioBufferSourceNode(ctx, {buffer, playbackRate: rate})
    const level = new GainNode(ctx, {gain}), side = new StereoPannerNode(ctx, {pan: clamp(place.pan ?? 0, -1, 1)})
    if (place.to !== undefined) {
      side.pan.setValueAtTime(place.pan ?? 0, t)
      side.pan.linearRampToValueAtTime(place.to, t + .7)
    }
    source.connect(level)
    if (place.cutoff && place.cutoff < 16000)
      level.connect(new BiquadFilterNode(ctx, {type: 'lowpass', frequency: place.cutoff, Q: .6})).connect(side)
    else level.connect(side)
    side.connect(out)
    const voice: Voice = {source, gain: level, rank: mine, end: t + clipSeconds(clip) / rate + .02}
    if (this.studio.voices && !this.studio.voices.take(now, voice.end, mine, gain, at => this.cut(voice, at))) return
    source.start(t)
    shots.push(voice)
    return voice
  }

  cut(voice: Voice, t: number) {
    const gain = voice.gain.gain
    gain.cancelScheduledValues(t)
    gain.setTargetAtTime(0, t, .002)
    voice.source.stop(t + .006)
    voice.end = t
  }

  // A cue's layers in order. Heat and level change them as the design says.
  play(out: AudioNode, t: number, cue: ItemCue) {
    if (!this.ready) return false
    t += cue.after ?? 0
    const {kind, phase} = cue
    const layers = kind && (phase === 'ready' || phase === 'fire' || phase === 'hit' || phase === 'end')
      ? weaponCues[kind][phase] : family[phase]
    const heat = phase === 'fire' || phase === 'hit' ? clamp(Math.round(cue.heat ?? 0), 0, 3) : 0
    const level = clamp(Math.round(cue.level ?? 1), 1, 3)
    if (phase === 'fuse') this.fuse(out, t, cue, level)
    if (phase === 'stamp') this.stamp(out, t, cue)
    if (phase === 'ball') this.ball(out, t, cue.count ?? 0, 1, {pan: cue.pan})
    if (phase === 'warning') for (const i of [0, 1]) this.bell(out, t + .184 * i, i, cue.pan ?? 0, !!cue.behind)
    if (layers) this.lay(out, t, layers, cue, heat)
    if (phase === 'fire') {
      this.lay(out, t + hole, flames[heat], cue, 0)
      // Two or three abreast: the crack comes again, a hair later and off pitch.
      for (let i = 1; i < level; i++) for (const l of weaponCues[kind!].fire) if (l.part === 'bright')
        this.one(out, t + .034 * i, l, cue, (l.rate ?? 1) * semitones(heatBright[heat]) * (i === 1 ? .965 : 1.04), -5)
    }
    return true
  }

  private lay(out: AudioNode, t: number, layers: readonly Layer[], cue: ItemCue, heat: number) {
    for (const l of layers) this.one(out, t, l, cue, (l.rate ?? 1) * (l.part === 'bright' ? semitones(heatBright[heat]) : 1),
      l.part === 'low' ? heatLow[heat] : 0)
  }

  private one(out: AudioNode, t: number, l: Layer, cue: ItemCue, rate: number, push: number) {
    const distance = cue.distance ?? 0, pan = cue.pan ?? 0
    return this.strike(out, t + l.at, l.clip, gainFor(l.clip, l.lufs + push + (cue.trim ?? 0)) * near(distance), {
      rate: rate * (cue.rate ?? 1), pan: l.to === undefined ? pan + (l.pan ?? 0) * (1 - Math.abs(pan)) : pan, to: l.to,
      cutoff: openness(distance, !!cue.behind), rank: l.part === 'tail' ? rank.debris : cue.own ? rank.own : rank.other,
    })
  }

  private stamp(out: AudioNode, t: number, cue: ItemCue) {
    const pocket = cue.pocket ?? -1, trim = cue.trim ?? 0
    if (pocket < 0) this.strike(out, t + .02, 'chord', gainFor('chord', -19 + trim))
    else this.strike(out, t + .02, 'note', gainFor('note', -19.5 + trim), {rate: pocketRates[Math.min(2, pocket)], pan: (Math.min(2, pocket) - 1) * .2})
    if (cue.kind && tierOf(cue.kind) !== 'common') this.strike(out, t + .1, 'sparkle', gainFor('sparkle', -25 + trim), {pan: .1})
  }

  // Tins that clink together, then the weapon's own latch once for each.
  private fuse(out: AudioNode, t: number, cue: ItemCue, level: number) {
    const rates = level > 2 ? [1, semitones(4), fifth] : [1, fifth]
    rates.forEach((rate, i) => this.strike(out, t + .07 * i, 'clink', gainFor('clink', -21), {rate, pan: (i - .5) * .3}))
    if (cue.kind) rates.forEach((_, i) => this.play(out, t + .07 * rates.length + .07 + .13 * i, {phase: 'ready', kind: cue.kind, own: true, trim: -1}))
    if (level > 2) this.strike(out, t + .34, 'sting', gainFor('sting', -19))
  }

  // One ball of the gatling: three takes in turn, each a hair higher.
  ball(out: AudioNode, t: number, k: number, level: number, place: {rate?: number; pan?: number; cutoff?: number; rank?: number}) {
    return this.strike(out, t, (['tonk1', 'tonk2', 'tonk3'] as const)[k % 3], gainFor('tonk1', -21) * level, {...place, rate: (place.rate ?? 1) * 1.015 ** (k % 12)})
  }

  // The bell of an incoming threat. Two pitches take turns.
  bell(out: AudioNode, t: number, stroke: number, pan: number, behind: boolean, lufs = -18, pitch = 1) {
    return this.strike(out, t, 'bell', gainFor('bell', lufs), {rate: pitch * (stroke % 2 ? 739.99 / 987.77 : 1), pan, cutoff: behind ? 2500 : undefined, rank: rank.warning})
  }

  // Loops are asked for every frame. One that nobody asked for fades out.
  begin() { this.frame++ }

  // distance undefined: the player's own car. from: seconds into a strip that
  // does not repeat, for a sound first noticed late.
  hold(out: AudioNode, t: number, key: number, clip: ClipName, lufs: number, rate = 1, distance?: number, pan = 0, behind = false, from = 0) {
    const ctx = this.studio.ctx, buffer = this.studio.items?.get(clip)
    if (!ctx || !buffer) return false
    const level = gainFor(clip, lufs) * (distance === undefined ? Math.SQRT1_2 : near(distance))
    let loop: Loop | undefined
    for (const l of this.loops) if (l.key === key) loop = l
    if (!loop) {
      if (!(level > 1e-3)) return false
      if (this.loops.length >= voiceCap.loops) {
        let give = this.loops[0]
        for (const l of this.loops) if (l.level < give.level) give = l
        if (give.level >= level) return false
        this.end(give, t)
      }
      const source = new AudioBufferSourceNode(ctx, {buffer, playbackRate: rate, loop: loops(clip)})
      const gain = new GainNode(ctx, {gain: 0})
      loop = {key, source, gain, level, seen: this.frame, rate}
      if (distance === undefined) source.connect(gain).connect(out)
      else {
        loop.filter = new BiquadFilterNode(ctx, {type: 'lowpass', frequency: openness(distance, behind), Q: .6})
        loop.delay = new DelayNode(ctx, {maxDelayTime: longest, delayTime: Math.min(longest, distance * flightDelay)})
        loop.pan = new StereoPannerNode(ctx, {pan: clamp(pan, -1, 1)})
        source.connect(gain).connect(loop.filter).connect(loop.delay).connect(loop.pan).connect(out)
        loop.delay.delayTime.setValueAtTime(Math.min(longest, distance * flightDelay), t)
      }
      source.start(t, from)
      this.loops.push(loop)
    }
    loop.seen = this.frame
    loop.level = level
    loop.gain.gain.setTargetAtTime(level, t, .025)
    if (loop.rate !== rate) loop.source.playbackRate.setTargetAtTime(loop.rate = rate, t, .03)
    if (loop.filter && distance !== undefined) {
      loop.filter.frequency.setTargetAtTime(openness(distance, behind), t, .03)
      loop.pan!.pan.setTargetAtTime(clamp(pan, -1, 1), t, .03)
      // Straight lines from frame to frame, so the pitch bends smoothly.
      loop.delay!.delayTime.linearRampToValueAtTime(Math.min(longest, distance * flightDelay), t + .03)
    }
    return true
  }

  private end(loop: Loop, t: number, fade = .02) {
    loop.gain.gain.cancelScheduledValues(t)
    loop.gain.gain.setTargetAtTime(0, t, fade)
    loop.source.stop(t + fade * 8)
    this.loops.splice(this.loops.indexOf(loop), 1)
  }

  sweep(t: number) {
    for (let i = this.loops.length; i--;) if (this.loops[i].seen !== this.frame) this.end(this.loops[i], t)
  }

  stop(t: number) {
    while (this.loops.length) this.end(this.loops[0], t)
    for (const voice of this.shots) if (voice.end > t) this.cut(voice, t)
    this.shots.length = 0
  }
}

// ---------------------------------------------------------------------------
// The circuits

// What heat, twins, tail, catch and draft add to an event and a seat
// (docs: the tags are items.md's). All optional: a race without them simply
// never sounds them.
export const styleTag = {slide: 1, release: 2, air: 4, sog: 8, caught: 16, tail: 32, catch: 64, fuse: 128, fumble: 256} as const
type Styled = Omit<ItemEvent, 'kind'> & {kind: ItemEvent['kind'] | 'full' | 'switch' | 'style'; heat?: number; level?: number; tags?: number}
type Seat = ItemState & {
  rack?: readonly {kind: PrizeKind; level?: number; rolling: number; event?: number}[]
  actives?: readonly {kind: PrizeKind; left: number}[]
  sog?: number; sogReady?: number; trail?: boolean
}
// heatOf tells the flames a shot would leave with if it left now.
type Field = {pockets?: number; heatOf?: (seat: number) => number}

// What RaceFoley lends: the engine's bed and the weight of a boom.
export interface ItemStage {
  // Holds the engine bed at level (0 to 1) for length seconds.
  dip(t: number, level: number, length: number): void
  // Everything but warnings falls 10 dB in 2 ms and is back 90 ms after hold.
  hush(t: number, hold: number): void
  boom?(t: number, intensity: number, pan: number): void
}
type RaceStudio = Studio & {duck(t: number): void; duckMusic(t: number, depthDb: number, hold: number, release: number): void}

// How the shots that fly past sound. life is the life they are launched with.
const flights: Readonly<Record<string, {clip: ClipName; lufs: number; rate: number; life: number; from: number}>> = {
  [rocketShots.bazooka]: {clip: 'rocketLoop', lufs: -19, rate: 1, life: rocketTime.life, from: 0},
  [rocketShots.homing]: {clip: 'rocketLoop', lufs: -20, rate: fifth, life: rocketTime.homingLife, from: rocketTime.homingLaunch},
  [reflectShot]: {clip: 'rocketLoop', lufs: -20, rate: fifth, life: reflectTime.life, from: .05},
  [baleShot]: {clip: 'rollLoop', lufs: -18, rate: 1, life: Infinity, from: 0},
}
const running = ['shield', 'turbo', 'ride', 'jet', 'wave'] as const
const runs: Readonly<Record<typeof running[number], {clip: ClipName; lufs: number; reach: number}>> = {
  shield: {clip: 'shieldHum', lufs: -34, reach: 0},
  turbo: {clip: 'turboLoop', lufs: -25, reach: 45},
  ride: {clip: 'rideLoop', lufs: -17, reach: 120},
  jet: {clip: 'jetLoop', lufs: -19, reach: 120},
  wave: {clip: 'surfLoop', lufs: -20, reach: 80},
}
const isWeapon = (kind: string): kind is ItemKind => (itemKinds as readonly string[]).includes(kind)
// Every kind that attacks takes flames.
const heatable = (kind: string | null) => !!kind && isWeapon(kind) && kind !== 'shield' && kind !== 'turbo' && kind !== 'ride'

interface Track {
  seen: number; gap: number; closing: number; life: number
  // The next tick, peep or bell stroke on the audio clock, and how many so far.
  next: number; count: number; hushed: boolean; mark: boolean
}

// The HUD's equip ends 350 ms after the stamp. The latch comes inside that.
const readyAfter = .27

export class ItemSounds {
  readonly voices: ItemVoices
  private readonly tracks = new Map<number, Track>()
  private readonly seats: readonly number[]
  private readonly length: number
  private readonly was: Uint8Array
  private readonly spoken = new Float64Array(10).fill(-1)
  private at = -1
  private turn = 0
  private reels: {voice?: Voice; start: number; event: number}[] = []
  // Cues begun in the last half second, so a pile-up stays readable.
  private readonly recent = [-1, -1, -1]
  private lastHeat = 0
  private lastFire = -1
  private trailing = false
  private readonly broken: Float64Array
  private sogReady = false
  // The place last measured by from().
  private gap = 0
  private distance = 0
  private pan = 0

  constructor(private readonly studio: RaceStudio, private readonly race: Race, private readonly stage: ItemStage) {
    this.voices = new ItemVoices(studio)
    this.seats = race.splitHost ? [0, 1] : [race.items?.playerIndex ?? 0]
    this.length = race.track?.length ?? Infinity
    this.was = new Uint8Array(race.racers?.length ?? 0)
    this.broken = new Float64Array(this.was.length).fill(-1)
  }

  // Metres ahead (plus) or behind of the nearest local car, and its side.
  private from(distance: number, lateral: number) {
    this.distance = Infinity
    for (const seat of this.seats) {
      const car = this.race.racers[seat]
      if (!car) continue
      let gap = distance - car.distance
      if (this.length < Infinity) gap -= Math.round(gap / this.length) * this.length
      const side = lateral - car.lateral, away = Math.hypot(gap, side)
      if (away >= this.distance) continue
      this.distance = away
      this.gap = gap
      this.pan = this.seats.length > 1 ? 0 : clamp(side / (3 + .25 * Math.abs(gap)), -1, 1)
    }
  }

  private mine(index: number | undefined) { return index !== undefined && this.seats.includes(index) }

  // A fourth sound in half a second from somebody else is not played.
  private crowded(t: number) {
    if (this.recent[0] > t - .5) return true
    this.note(t)
    return false
  }
  private note(t: number) { this.recent.shift(); this.recent.push(t) }

  private once(tag: number, t: number) {
    const i = Math.log2(tag)
    if (this.spoken[i] > t - .4) return false
    this.spoken[i] = t
    return true
  }

  // One race event. True: it has been heard here, and RaceFoley's older cue
  // for it stays silent. False when the strips are not there yet, and for the
  // Training Ground's prizes, which keep their own sounds.
  event(t: number, given: ItemEvent, out: AudioNode): boolean {
    const {voices, race, stage} = this, e = given as Styled
    if (!voices.ready) return false
    const mine = this.mine(e.racer), item = e.item
    const weapon = !!item && isWeapon(item) && showsWeapon(item, race.items.legacyDeck) ? item : undefined
    this.from(e.distance, e.lateral)
    const place = {distance: mine ? 0 : this.distance, pan: mine ? 0 : this.pan, behind: !mine && this.gap < -2, own: mine}
    if (e.tags) this.style(t, e, mine, weapon, out)
    switch (e.kind) {
      case 'style': return true
      case 'full':
        if (mine) voices.play(out, t, {phase: 'full', own: true})
        return true
      case 'pickup': return mine && this.pickup(t, e, out)
      case 'reveal': return mine && this.reveal(t, e, weapon, out)
      case 'warning': return mine && !race.splitHost && this.warning(t, e, out)
      case 'use': {
        if (!weapon) return false
        const cue = weaponCues[weapon], quiet = cue.hush ?? hole
        if (!mine) {
          if (this.distance > 90 || this.crowded(t)) return true
          voices.play(out, t, {phase: 'fire', kind: weapon, heat: e.heat, level: e.level, ...place, trim: -3})
          return true
        }
        this.note(t)
        if (quiet) stage.hush(t, quiet)
        // The fuse of the rocket ride burns alone for as long as it burns.
        stage.dip(t + quiet, .43, weapon === 'ride' ? rideIgnition : .33 - Math.min(.3, quiet))
        voices.play(out, t, {phase: 'fire', kind: weapon, heat: e.heat, level: e.level, ...place})
        this.lastHeat = e.heat ?? 0
        this.lastFire = t
        return true
      }
      case 'blast': {
        if (!weapon) return false
        // The boom itself is the impact bus's (track-powers.ts itemBlasts).
        // This is what the weapon adds to it. A blast a local driver caused
        // stays within earshot, as its boom does.
        const caused = this.mine(e.owner)
        const distance = weapon === 'shockwave' && mine ? 0 : caused ? Math.min(40, this.distance) : this.distance
        if (distance > 140) return true
        if (weapon === 'shockwave' && mine) this.note(t)
        else if (!caused && this.crowded(t)) return true
        voices.play(out, t, {phase: 'hit', kind: weapon, heat: e.heat, own: caused, distance, pan: this.pan, behind: this.gap < -2 && distance > 4})
        // The pink blast: a second boom 90 ms after the first.
        if ((e.heat ?? 0) > 2) stage.boom?.(t + .09, near(distance), this.pan)
        return true
      }
      case 'hit': {
        if (!weapon) return false
        const caused = this.mine(e.owner) && !mine
        if (caused) this.landed(t, 'landed', out)
        if (weapon === 'gatling') {
          if (!mine && !caused && this.distance > 40) return true
          for (let i = 0; i < Math.min(3, e.count ?? 1); i++) voices.strike(out, t + .055 * i, 'pok',
            gainFor('pok', mine ? -19 : -20) * near(mine ? 0 : Math.min(30, this.distance)), {rate: 1 - .05 * i, pan: place.pan, rank: mine ? rank.own : rank.other})
          if (mine) stage.dip(t, .6, .16)
          return true
        }
        if (mine) {
          this.note(t)
          stage.dip(t, .43, .33)
        } else if (this.distance > 45 || !caused && this.crowded(t)) return true
        voices.play(out, t, {phase: 'struck', ...place, rate: this.body(e.racer), trim: mine ? 0 : -2})
        return true
      }
      case 'block': {
        // An assisted save keeps its own rising pair.
        if (!weapon && item !== 'shield' || e.deflected) return false
        this.broken[e.racer] = t
        const tailed = !!(e.tags && e.tags & styleTag.tail)
        if (this.mine(e.owner) && !mine) this.landed(t, 'refused', out)
        if (!mine && this.distance > 45) return true
        const perfect = !tailed && race.items.shots.some(s => s.kind === reflectShot && s.owner === e.racer && s.life > reflectTime.life - .2)
        if (mine) {
          this.note(t)
          stage.dip(t, perfect ? .3 : .43, perfect ? .5 : .33)
          if (perfect) this.studio.duckMusic(t, 5, .25, .5)
        }
        if (!tailed) voices.play(out, t, {phase: perfect ? 'perfect' : 'block', ...place, trim: weapon === 'gatling' ? -7 : 0})
        return true
      }
      default: return false
    }
  }

  // My shot reached somebody. It rings however far off they are.
  private landed(t: number, phase: 'landed' | 'refused', out: AudioNode) {
    this.note(t)
    this.stage.dip(t, .45, .28)
    this.voices.play(out, t + .03, {phase, pan: this.pan * .57, own: true})
  }

  // A tractor rattles low, a bike high.
  private body(index: number) {
    const id = this.race.racers[index]?.car?.id ?? ''
    return id.startsWith('massey') ? .72 : id === 'motorbike' ? 1.45 : id === 'rover' ? .86 : 1
  }

  private pickup(t: number, e: Styled, out: AudioNode) {
    const {voices} = this, last = this.reels[this.reels.length - 1]
    // Wet road and a slide both hiss where the smash rings.
    const trim = (this.race.drifting ? 1.5 : 0) + (this.race.player.speed > 35 ? 1 : 0)
    if (last && t - last.start < .05) {
      // The second cog of a pair lands on the same strike.
      voices.strike(out, t + .09, 'clink', gainFor('clink', -22 + trim), {rate: 1.68, pan: .2})
      this.reels.push({start: t, event: e.id})
      return true
    }
    this.note(t)
    this.stage.dip(t, .48, revealTime)
    this.studio.duckMusic(t, 3, revealTime - .2, .35)
    voices.strike(out, t, 'smash', gainFor('smash', -19.5 + trim))
    for (const reel of this.reels) if (reel.voice) voices.cut(reel.voice, t)
    this.reels = [{start: t, event: e.id, voice: voices.strike(out, t, 'reel', gainFor('reel', -27 + trim))}]
    return true
  }

  private reveal(t: number, e: Styled, weapon: ItemKind | undefined, out: AudioNode) {
    const seat = this.race.items.states[e.racer] as Seat, rack = seat?.rack
    const trim = (this.race.drifting ? 1.5 : 0) + (this.race.player.speed > 35 ? 1 : 0)
    if (!rack?.some(p => p.rolling > 0)) this.endReels(t)
    this.note(t)
    this.stage.dip(t, .43, .5)
    // Every pocket taken rings the whole rack, as does a driver's only one.
    const held = rack?.filter(p => !(p.rolling > 0)).length ?? 1, pockets = (this.race.items as Field).pockets ?? 1
    this.voices.play(out, t, {phase: 'stamp', kind: weapon, pocket: held >= pockets ? -1 : held - 1, own: true, trim})
    if (weapon) this.voices.play(out, t + readyAfter, {phase: 'ready', kind: weapon, own: true, trim})
    return true
  }

  private endReels(t: number) {
    for (const reel of this.reels) if (reel.voice && reel.voice.end > t) this.voices.cut(reel.voice, t)
    this.reels.length = 0
  }

  // A slam moves the reel ahead of its sound: what is left of it goes.
  private followReels(t: number) {
    const first = this.reels[0]
    if (!first) return
    const seat = this.race.items.player as Seat, heard = t - first.start
    const pocket = seat.rack?.find(p => p.event === first.event) ?? seat.rack?.[0] ?? seat
    if (heard >= revealTime + .2 || pocket.rolling > 0 && revealTime - pocket.rolling - heard > .05) this.endReels(t)
  }

  // The first two strokes. follow() goes on from there, closer and closer.
  private warning(t: number, e: Styled, out: AudioNode) {
    const {race, voices} = this, me = race.racers[e.racer]
    let pan = this.pan, behind = this.gap < 0
    for (const shot of race.items.shots) if (shot.target === e.racer) {
      pan = .8 * clamp((shot.lateral - me.lateral) / 2.3, -1, 1)
      this.from(shot.distance, shot.lateral)
      behind = this.gap < 0
      break
    }
    this.note(t)
    this.stage.dip(t, .26, .4)
    this.studio.duck(t)
    for (const i of [0, 1]) voices.bell(out, t + .184 * i, i, pan, behind)
    return true
  }

  // The style tags on any event of mine, and a throw of mine that was caught.
  private style(t: number, e: Styled, mine: boolean, weapon: ItemKind | undefined, out: AudioNode) {
    const {voices} = this, tags = e.tags!
    const has = (tag: number) => (tags & tag) !== 0 && this.once(tag, t)
    if (!mine) {
      if (this.mine(e.owner) && has(styleTag.catch)) voices.play(out, t, {phase: 'catch', distance: Math.min(30, this.distance), pan: this.pan, behind: this.gap < 0})
      return
    }
    const own = true
    if (has(styleTag.air)) voices.play(out, t, {phase: 'air', own})
    if (has(styleTag.sog) && this.spoken[9] < t - .5) voices.play(out, t, {phase: 'sog', own})
    if (has(styleTag.tail)) {
      this.stage.hush(t, .04)
      voices.play(out, t, {phase: 'snap', own})
    }
    if (has(styleTag.catch)) {
      this.note(t)
      this.stage.hush(t, hole)
      this.stage.dip(t + hole, .4, .5)
      voices.play(out, t, {phase: 'catch', own})
    }
    if (has(styleTag.fuse)) voices.play(out, t, {phase: 'fuse', kind: weapon, level: e.level ?? 2, own})
    if (has(styleTag.fumble)) voices.play(out, t, {phase: 'fumble', own})
    // A release a moment after the shot: the shot gets its flames late.
    const heat = clamp(Math.round(e.heat ?? 0), 0, 3)
    if (e.kind === 'style' && tags & (styleTag.slide | styleTag.release) && heat > this.lastHeat && t - this.lastFire < .4) {
      this.lastHeat = heat
      for (const l of flames[heat]) voices.strike(out, t + l.at, l.clip, gainFor(l.clip, l.lufs), {rate: l.rate})
    }
  }

  // ---- Every frame ----------------------------------------------------------

  // What flies and what runs, at most 60 times a second.
  follow(t: number, out: AudioNode) {
    const {race, voices} = this, items = race.items
    if (!items?.enabled || !voices.ready || t < this.at + .013) return
    const dt = this.at < 0 ? 0 : Math.min(.1, t - this.at)
    this.at = t
    this.turn++
    voices.begin()
    this.followReels(t)
    this.pockets(t, out)
    for (let i = 0; i < items.states.length && i < this.was.length; i++) this.car(t, i, out)
    for (const shot of items.shots) this.shot(t, dt, shot, out)
    if (this.tracks.size > items.shots.length) for (const [key, track] of this.tracks) if (track.seen !== this.turn) this.tracks.delete(key)
    voices.sweep(t)
  }

  stop(t: number) { this.voices.stop(t) }

  // Flames on the front pocket, the draft's pull and the chain on the hitch.
  private pockets(t: number, out: AudioNode) {
    const {race, voices} = this, seat = race.items.player as Seat
    const heat = seat.held && !(seat.rolling > 0) && heatable(seat.held) ? (race.items as Field).heatOf?.(race.items.playerIndex) ?? 0 : 0
    if (heat > 0) voices.hold(out, t, -1, 'purr', -30)
    if (heat > 1) voices.hold(out, t, -2, 'purr', -34, fifth)
    if (heat > 2) voices.hold(out, t, -3, 'purr', -35, 2)
    const sog = clamp(seat.sog ?? 0, 0, 1), full = (seat.sogReady ?? 0) > 0
    if (sog > .05 && !full) voices.hold(out, t, -4, 'hollow', -38 + 14 * sog, 1 + sog * (420 / 180 - 1))
    if (full && !this.sogReady) {
      this.spoken[9] = t
      voices.play(out, t, {phase: 'sog', own: true})
    }
    this.sogReady = full
    const trail = !!seat.trail
    if (trail) voices.hold(out, t, -5, 'chain', -38 + 6 * Math.min(1, race.player.speed / 45), .85 + .35 * Math.min(1, race.player.speed / 45))
    if (trail !== this.trailing) {
      if (trail) voices.play(out, t, {phase: 'tail', own: true})
      else if (this.spoken[5] < t - .3) voices.play(out, t, {phase: 'reel-in', own: true})
    }
    this.trailing = trail
  }

  private left(state: Seat, kind: ItemKind) {
    if (state.actives) {
      for (const a of state.actives) if (a.kind === kind) return a.left
      return 0
    }
    return state.active === kind ? state.activeLeft : 0
  }

  private car(t: number, index: number, out: AudioNode) {
    const {race, voices} = this, state = race.items.states[index] as Seat, car = race.racers[index]
    const before = this.was[index]
    if (!car || !before && !state.active && !state.shield) return
    const mine = this.mine(index), legacy = race.items.legacyDeck
    this.from(car.distance, car.lateral)
    let now = 0
    running.forEach((kind, bit) => {
      const left = !showsWeapon(kind, legacy) ? 0 : kind === 'shield' ? state.shield : this.left(state, kind)
      const {clip, lufs, reach} = runs[kind], near = mine || this.distance < reach
      if (left > 0) {
        now |= 1 << bit
        const key = -100 - index * 8 - bit
        if (kind === 'ride' && left > rideTime - rideIgnition) return
        // Nothing is left of the car's own engine under the rocket.
        if (kind === 'ride' && mine && !(before & 32)) this.stage.dip(t, .05, left)
        if (kind === 'ride') now |= 32
        // The hum's pulse slows over the last second and a half.
        const ran = 1.5 - Math.min(1.5, left), pulse = kind === 'shield' ? 20 * Math.log10(1 - .42 * (1 - Math.cos(2 * Math.PI * (7 * ran - 5 / 3 * ran * ran)))) : 0
        if (mine) voices.hold(out, t, key, clip, lufs + pulse)
        else if (near) voices.hold(out, t, key, clip, lufs, 1, this.distance, this.pan, this.gap < 0 || kind === 'jet' && this.gap < 40)
      } else if (before & 1 << bit && near && !(kind === 'shield' && this.broken[index] > t - .4)) voices.play(out, t, {phase: 'end', kind, own: mine,
        distance: mine ? 0 : this.distance, pan: mine ? 0 : this.pan, behind: !mine && this.gap < 0})
    })
    this.was[index] = now
  }

  private shot(t: number, dt: number, shot: ItemShot, out: AudioNode) {
    const {voices} = this, key = shot.id ?? shot.owner * 64 + shot.kind.length
    const own = this.mine(shot.owner), kind = shot.kind
    this.from(shot.distance, shot.lateral)
    const {gap, distance, pan} = this, behind = gap < -1.5
    let track = this.tracks.get(key)
    if (!track) this.tracks.set(key, track = {seen: 0, gap, closing: 0, life: shot.life, next: -1, count: 0, hushed: false, mark: false})
    if (dt) track.closing += ((Math.abs(track.gap) - Math.abs(gap)) / dt - track.closing) * .3
    const flight = flights[kind], heat = (shot as {heat?: number}).heat ?? 0
    if (flight && distance < 260) {
      const rate = flight.rate * (1 + .05 * heat) * (kind === baleShot ? clamp(Math.abs(shot.speed) / 34, .75, 1.25) : 1)
      if (flight.life - shot.life >= flight.from) voices.hold(out, t, key, flight.clip, flight.lufs, rate, distance, pan, behind)
      // It went by without touching: the air slaps past the ear.
      if (!own && track.gap < 0 !== gap < 0 && Math.abs(gap) < 12 && distance < 6 && Math.abs(gap - track.gap) < 12)
        voices.play(out, t, {phase: 'past', pan: clamp(pan * 1.4, -1, 1), own: true})
    }
    if (kind === streamShot) this.stream(t, track, shot, own, out)
    else if (kind === mineShot) this.lying(t, track, shot, own, out)
    else if (kind === fireworkShot) this.sky(t, key, shot, own, out)
    else if (kind === rocketShots.homing && own) this.seek(t, track, shot, out)
    if (this.mine(shot.target)) this.alarm(t, track, shot, pan, behind, out)
    track.gap = gap
    track.seen = this.turn
  }

  // Twelve balls, one every .1 s, on the audio clock: each is placed just
  // before it is due, so no frame shows in the rhythm.
  private stream(t: number, track: Track, shot: ItemShot, own: boolean, out: AudioNode) {
    const {voices} = this, gone = Math.max(gatlingTime.life, track.life) - shot.life
    if (!own && this.distance > 60) return
    const balls = Math.round((Math.max(gatlingTime.life, track.life) - (gatlingTime.life - gatlingTime.ticks * gatlingTime.tick)) / gatlingTime.tick)
    const heat = (shot as {heat?: number}).heat ?? 0, level = near(own ? 0 : this.distance) * (own ? 1 : .7)
    for (; track.count < balls; track.count++) {
      const k = track.count, due = t - gone + k * gatlingTime.tick
      if (due > t + .05) break
      if (due < t - .06) continue
      voices.ball(out, Math.max(t, due), k, level, {rate: semitones(heatBright[clamp(heat, 0, 3)]), pan: own ? (k % 2 ? .12 : -.12) : this.pan,
        cutoff: own ? undefined : openness(this.distance, this.gap < 0), rank: own ? rank.own : rank.debris})
    }
    if (gone < balls * gatlingTime.tick) voices.hold(out, t, -50 - shot.owner, 'whirr', -27, 1 + .25 * gone / 1.2, own ? undefined : this.distance, this.pan)
    else if (!track.mark) {
      track.mark = true
      voices.play(out, t, {phase: 'end', kind: 'gatling', own, distance: own ? 0 : this.distance, pan: own ? 0 : this.pan})
    }
  }

  // Two ticks when it is live, then a soft pulse for whoever comes near.
  private lying(t: number, track: Track, shot: ItemShot, own: boolean, out: AudioNode) {
    if (!armed(shot) || this.distance > 25 && !(own && !track.mark)) return
    const place = {pan: this.pan, cutoff: openness(this.distance, this.gap < -1.5), rank: rank.other}
    if (!track.mark) {
      track.mark = true
      track.next = t + .6
      this.voices.strike(out, t, 'armed', gainFor('armed', -23) * near(Math.min(20, this.distance)), place)
    } else if (t >= track.next) {
      track.next = t + 1.2
      this.voices.strike(out, t, 'minePulse', gainFor('minePulse', -24) * near(this.distance), place)
    }
  }

  // The New Year rocket: up, a breath of nothing at the top, then down on
  // the leader. Its own two drivers hear it whole wherever it is.
  private sky(t: number, key: number, shot: ItemShot, own: boolean, out: AudioNode) {
    const age = fireworkAge(shot), top = fireworkFlight - fireworkWindow, target = this.mine(shot.target)
    // Never farther than 30 m to them, and no corner in the curve: the pitch
    // hangs on how fast this changes.
    const distance = own || target ? 30 * (1 - Math.exp(-this.distance / 30)) : this.distance
    if (distance > 300) return
    if (age < top - .12) this.voices.hold(out, t, key, 'rocketRise', -18, 1, distance, this.pan, false, age)
    else if (age >= top && age < fireworkFlight) this.voices.hold(out, t, key + .5, 'rocketFall', target ? -17 : -19, 1, distance, this.pan, false, age - top)
  }

  // My seeker peeps faster the nearer it is to its car.
  private seek(t: number, track: Track, shot: ItemShot, out: AudioNode) {
    const car = this.race.racers[shot.target]
    if (!car || rocketTime.homingLife - shot.life < .6 || t < track.next) return
    let gap = Math.abs(car.distance - shot.distance)
    if (this.length < Infinity) gap = Math.abs(gap - Math.round(gap / this.length) * this.length)
    track.next = t + clamp(gap / 120, .09, .6)
    this.voices.strike(out, t, 'peep', gainFor('peep', -28), {rank: rank.other, pan: this.pan * .5})
  }

  // The bell after its first two strokes: the gap closes with the threat, and
  // the last .12 s before it lands everything holds its breath.
  private alarm(t: number, track: Track, shot: ItemShot, pan: number, behind: boolean, out: AudioNode) {
    const state = this.race.items.states[shot.target], firework = shot.kind === fireworkShot
    const left = firework ? fireworkFlight - fireworkAge(shot) : track.closing > 1 ? Math.max(0, Math.abs(this.gap) - 2.25) / track.closing : Infinity
    if (!(state.warning > 0) && !track.mark) return
    if (!track.mark) {
      track.mark = true
      track.next = t + .42
      return
    }
    if (state.shield > 0 || state.immune > 0 || left > 1.6) return
    if (left <= .12) {
      if (!track.hushed) {
        track.hushed = true
        this.stage.hush(t, Math.max(.05, left))
      }
      return
    }
    if (t < track.next) return
    const split = this.seats.length > 1
    this.voices.bell(out, t, track.count++, split ? shot.target ? .35 : -.35 : clamp(pan, -.8, .8), behind, -19,
      split && shot.target === 1 ? 2 ** (-5 / 12) : 1)
    track.next = t + clamp(left * .34, .1, .45)
  }
}
