import { stripRate } from '../../strip-bank'
import { dice } from './layout'
import { clipNames, drawClip, drawEngine, gaits, machines, takesOf, type Clip, type Gait, type Machine } from './sound-strips'

// Everything the mucking out is heard by (direction.md, part S): plump, close, short,
// with silence round it. The sounds are drawn in sound-strips.ts and played here as
// samples: a blow is one buffer, and what goes on (tyres, rain, engines) stands on one
// bus that silence() takes away in a blink. Never a held or gliding tone.

const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x
type Side = 0 | 1
type Bed = 'scrape0' | 'scrape1' | 'wheel0' | 'wheel1' | 'gust' | 'roof'
const beds: Readonly<Record<Bed, { clip: Clip, pan: number, rate: number, level: number, lag: number }>> = {
  scrape0: { clip: 'scrape', pan: -.3, rate: 1.05, level: 1, lag: .05 }, scrape1: { clip: 'scrape', pan: .3, rate: .92, level: 1, lag: .05 },
  wheel0: { clip: 'wheel', pan: -.3, rate: 1.04, level: 1, lag: .12 }, wheel1: { clip: 'wheel', pan: .3, rate: .94, level: 1, lag: .12 },
  gust: { clip: 'gust', pan: 0, rate: 1, level: 1, lag: .03 }, roof: { clip: 'roof', pan: 0, rate: 1, level: 1, lag: .5 },
}
/** Aron Máni stands on the left of every picture, Jói Afi on the right. */
const seat = (who: Side) => who ? .32 : -.32
/** The beaters thud when they feel like it, at least and at most so many seconds apart: three times a second for a minute and a half was a machine gun. And the time a dollop is in the air (direction.md, beat 6). */
export const fan = { every: [.24, .74], flight: 1.1 } as const
/** An engine stands or it pulls. Seconds to go over to pulling and back, and how long nothing has to pull before it stands again. */
export const engine = { stands: .15, pulls: .5, up: 1.1, down: 1.8, waits: 3 } as const
/** The wooden notes where the grass comes up: steps of a scale without a wrong neighbour, in semitones. */
const scale = [-5, -3, 0, 2, 4, 7, 9, 12] as const
/** One note in the first lane, two in the second, three in the third. */
export const tunes: readonly (readonly (readonly number[])[])[] = [[[0], [2], [1], [3], [4]], [[0, 2], [1, 3], [3, 1], [2, 4], [2, 0]], [[2, 1, 3], [0, 1, 3], [1, 2, 4], [2, 0, 1], [0, 2, 4]]]
/** When all the flowers open the notes run across the field: up, and a step back now and then. */
export const across = [0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5, 4, 5, 6, 5, 6, 7] as const
/** The ladder of the day (story review 1): from this strength on it is this sound, and so many seconds nothing else is heard. */
export const ladder: readonly { readonly from: number, readonly clip: Clip, readonly clear: number }[] = [
  { from: 6, clip: 'tip', clear: 1.9 }, { from: 3.8, clip: 'load', clear: 1.5 }, { from: 3, clip: 'wall', clear: 1.2 }, { from: 1.8, clip: 'giant', clear: .95 }, { from: .6, clip: 'splat', clear: .34 },
]
/** Seconds between two tunes, at least and at most: a field is painted for two minutes. */
export const growGap = [1.3, 2.6] as const

interface Voice { readonly gain: GainNode, readonly from: number, readonly end: number }
interface Shelf { takes(name: Clip): readonly AudioBuffer[], readonly engine: ReadonlyMap<Gait, AudioBuffer> }
// Drawn once for the game's one audio clock: the second visit finds them there.
const shelves = new WeakMap<BaseAudioContext, Shelf>()
interface Drawn { readonly clips: readonly (readonly [Clip, readonly ReturnType<typeof drawClip>[]])[], readonly engine: readonly (readonly [Gait, Float32Array])[] }
let drawn: Drawn | undefined, shelved = false
const draw = (): Drawn => ({ clips: clipNames.map(name => [name, Array.from({ length: takesOf(name) }, (_, take) => drawClip(name, take))] as const), engine: gaits.map(gait => [gait, drawEngine(gait)] as const) })
/** Behind the loading card: works out every sound (half a second), so that none is made while one plays. Again costs nothing. */
export function warmSounds() { if (!shelved) drawn ??= draw() }
function shelfOf(ctx: BaseAudioContext) {
  let shelf = shelves.get(ctx)
  if (!shelf) {
    const work = drawn ?? draw()
    const pair = (left: Float32Array, right: Float32Array) => { const b = ctx.createBuffer(2, left.length, stripRate); b.getChannelData(0).set(left); b.getChannelData(1).set(right); return b }
    const one = (x: Float32Array) => { const b = ctx.createBuffer(1, x.length, stripRate); b.getChannelData(0).set(x); return b }
    // Each sound becomes a buffer the first time it is played, a thousandth of a second at a time, and never all of them in one picture.
    const strips = new Map(work.clips), made = new Map<Clip, readonly AudioBuffer[]>()
    shelf = {
      takes(name) {
        let takes = made.get(name)
        if (!takes) { made.set(name, takes = strips.get(name)!.map(({ left, right }) => pair(left, right))); strips.delete(name) }
        return takes
      },
      engine: new Map(work.engine.map(([gait, x]) => [gait, one(x)])),
    }
    drawn = undefined
    shelved = true
    shelves.set(ctx, shelf)
  }
  return shelf
}

/** What a pause took away in the middle of: the game throws the sounds away then and asks for new ones afterwards. Kept by the valley's breath, which belongs to one visit. */
interface Rest { readonly quiet: number, readonly levels: ReadonlyMap<Bed, number> }
const rests = new WeakMap<(seconds: number) => void, Rest>()

class Motor {
  private readonly parts = new Map<Gait, { source: AudioBufferSourceNode, gain: GainNode }>()
  private level = 0
  /** Since when nothing pulls. */
  private eased = 0
  constructor(private readonly ctx: BaseAudioContext, shelf: Shelf, readonly kind: Machine, who: Side, to: AudioNode) {
    const pan = ctx.createStereoPanner(), whole = ctx.createGain(), { rate, gain: size } = machines[kind]
    pan.pan.value = seat(who)
    whole.gain.value = size
    whole.connect(pan).connect(to)
    for (const gait of gaits) {
      const source = ctx.createBufferSource(), gain = ctx.createGain()
      source.buffer = shelf.engine.get(gait)!
      source.loop = true
      // Two alike never run in step.
      source.playbackRate.value = rate * (who ? .965 : 1.03)
      gain.gain.value = 0
      source.connect(gain).connect(whole)
      source.start(0, (who ? .37 : .11) * source.buffer.duration)
      this.parts.set(gait, { source, gain })
    }
  }
  /** Every frame. wish follows a child's key up and down; an engine that did so too would be a siren. So it only stands or pulls, takes seconds to go over, and does not mind a key that is let go for a moment. */
  run(wish: number) {
    const { stands, pulls, up, down, waits } = engine, now = this.ctx.currentTime, low = wish < (this.level === pulls ? .24 : .34)
    if (!low || this.level !== pulls) this.eased = now
    const level = wish <= 0 ? 0 : !low || this.level === pulls && now - this.eased < waits ? pulls : stands
    if (level === this.level) return
    const lag = !level || !this.level ? .14 : level > this.level ? up : down
    this.level = level
    const t = this.ctx.currentTime, u = clamp((level - .15) / .85) * Math.PI / 2, on = Math.min(1, level / .15)
    this.parts.get('idle')!.gain.gain.setTargetAtTime(on * Math.cos(u), t, lag)
    this.parts.get('work')!.gain.gain.setTargetAtTime(on * Math.sin(u), t, lag)
  }
  stop() {
    const t = this.ctx.currentTime
    this.run(0)
    for (const { source } of this.parts.values()) source.stop(t + .9)
  }
}

export class MokaSound {
  private readonly out: GainNode
  /** What goes on: silence() closes this. */
  private readonly ground: GainNode
  private readonly shelf: Shelf
  private readonly beds = new Map<Bed, GainNode>()
  private readonly levels = new Map<Bed, number>()
  private readonly sources: AudioBufferSourceNode[] = []
  private readonly motors: [Motor | undefined, Motor | undefined] = [undefined, undefined]
  private readonly roll = dice(4711)
  private readonly last = new Map<Clip, number>()
  private live: Voice[] = []
  /** Nothing that goes on is heard before this. */
  private until = -1
  /** The breath before a landing ends here. */
  private held = -1
  private creaked = -9
  private loaded = -9
  private blown = -9
  private hopped = -9
  private flapped = -99
  private flapSize = 1
  private tossed = -9
  private breaths: number[] = []
  private stretch = 0
  private beat = -1
  private growing = -9
  private played: number[] = []

  /** hush: takes the wind, the rain and the music of the valley away for so many seconds too. */
  constructor(private readonly ctx: BaseAudioContext, to: AudioNode, private readonly hushed?: (seconds: number) => void) {
    this.out = ctx.createGain()
    this.out.connect(to)
    this.ground = ctx.createGain()
    this.ground.connect(this.out)
    this.shelf = shelfOf(ctx)
    for (const [name, { clip, pan, rate }] of Object.entries(beds) as [Bed, typeof beds[Bed]][]) {
      const source = ctx.createBufferSource(), gain = ctx.createGain(), place = ctx.createStereoPanner()
      source.buffer = this.shelf.takes(clip)[0]
      source.loop = true
      source.playbackRate.value = rate
      gain.gain.value = 0
      place.pan.value = pan
      source.connect(gain).connect(place).connect(this.ground)
      source.start(0, this.roll() * source.buffer.duration)
      this.beds.set(name, gain)
      this.sources.push(source)
    }
    const rest = hushed && rests.get(hushed)
    if (!rest) return
    rests.delete(hushed)
    for (const [name, level] of rest.levels) this.bed(name, level / beds[name].level)
    // The breath that was held when the game stood still is held to its end.
    if (rest.quiet > .02) this.silence(rest.quiet)
  }

  // ---- how it is played

  private hit(name: Clip, gain = 1, pan = 0, rate = 1, late = 0, to: AudioNode = this.out) {
    const { ctx, last, shelf } = this, takes = shelf.takes(name), t = ctx.currentTime + late
    let take = Math.floor(this.roll() * takes.length) % takes.length
    if (takes.length > 1 && take === last.get(name)) take = (take + 1) % takes.length
    last.set(name, take)
    const source = ctx.createBufferSource(), level = ctx.createGain(), place = ctx.createStereoPanner(), buffer = takes[take]
    source.buffer = buffer
    // Never twice the same, and never so far off that it is another thing.
    source.playbackRate.value = rate * (.97 + .06 * this.roll())
    level.gain.value = gain
    place.pan.value = clamp(pan, -1, 1)
    source.connect(level).connect(place).connect(to)
    source.start(t)
    this.live = this.live.filter(v => v.end > ctx.currentTime)
    this.live.push({ gain: level, from: t, end: t + buffer.duration / source.playbackRate.value })
  }
  private bed(name: Bed, level: number, lag = beds[name].lag) {
    const goal = beds[name].level * clamp(level)
    if (Math.abs(goal - (this.levels.get(name) ?? 0)) < .01 && (goal || !this.levels.get(name))) return
    this.levels.set(name, goal)
    this.beds.get(name)!.gain.setTargetAtTime(goal, this.ctx.currentTime, lag)
  }
  /** Shuts what goes on until so many seconds from now, and lets it come back like breath. */
  private shut(seconds: number, lag: number) {
    const t = this.ctx.currentTime, { gain } = this.ground
    this.until = Math.max(this.until, t + seconds)
    gain.cancelScheduledValues(t)
    gain.setTargetAtTime(0, t, lag)
    gain.setTargetAtTime(1, this.until, .16)
  }

  // ---- silence and splat

  /** All beds fall away for so many seconds: the breath before a landing. What still rang of the last blow is gone too; one that has only just struck gets its first tenth of a second. meets: only two dollops that meet in the air. */
  silence(seconds: number, meets = false) {
    const t = this.ctx.currentTime
    // Dollops that meet in the air one after the other: a breath before each would be a stutter. The third one goes on over the engines. The breath before a load comes down is always held.
    if (meets) {
      this.breaths = [...this.breaths.filter(at => t - at < 2.5), t]
      if (t - this.tossed < 1.5 && this.breaths.length > 2) return
    }
    this.shut(seconds, .014)
    this.held = Math.max(this.held, t + seconds)
    for (const { gain, from, end } of this.live) if (end > t) gain.gain.setTargetAtTime(0, from <= t && t - from < .1 ? from + .1 : t, .022)
    this.live = []
    this.hushed?.(seconds)
  }
  /** One ladder up to the tip, each step deeper and longer: 1 a shovelful, 2.5 the giant, 3.2 the wall of two waves, 4 the last lump, 5 a whole load, 7 both at once.
      Under .6 it is a dollop. pan -1 left to 1 right. What goes on waits until it has rung out. */
  splat(strength: number, pan = 0) {
    if (strength < .6) { this.hit('dollop', .5 + .8 * strength, pan, 1.15 - .25 * strength); return }
    const { clip, clear } = ladder.find(step => strength >= step.from)!, load = clip === 'load'
    // A thrown dollop does not stop the engines: they throw them all the way.
    if (strength >= .9) this.shut(clear, .012)
    const t = this.ctx.currentTime, second = load && t - this.loaded < .15
    if (load) this.loaded = t
    if (strength >= 1.8) { this.blown = t; this.joke(1.6) }
    // Two lorries land in one breath: one great blow, and the other close behind it.
    if (second) this.hit('giant', .5, pan, .98, .085)
    else if (clip === 'tip') this.hit(clip, 1, 0)
    // 5 stays under the top: the tip is still to come.
    else if (load) this.hit(clip, clamp(.5 + .07 * strength, 0, .88), pan * .5, 1.2 - .04 * strength)
    else if (clip === 'wall') this.hit(clip, 1, pan * .5)
    else if (clip === 'giant') this.hit(clip, clamp(.62 + .13 * strength, 0, 1), pan * .7, 1.06 - .024 * strength)
    // A heaped shovelful is deeper, not louder: the giant is still to come.
    else this.hit(clip, clamp(1.2 * strength - .2, .45, 1), pan, 1.12 - .12 * strength)
  }
  /** A dollop is thrown over to the other lorry. Where it comes down is a splat of .4 to .8. */
  toss(who: Side) { this.tossed = this.ctx.currentTime; this.hit('toss', 1, seat(who), who ? .94 : 1.05) }
  /** The blade goes under and it lets go: a short low suck, and the pop .12 s after this call. size 0 to 1. */
  schlupp(who: Side, size: number) { this.hit(size > .55 ? 'schluppBig' : 'schlupp', .72 + .28 * clamp(size), seat(who), size > .55 ? 1.12 - .18 * size : 1.1 - .2 * size) }
  plopp() { this.shut(.9, .01); this.hit('plopp') }
  /** A dollop on glass, tin or a face. */
  flap(pan = 0) {
    const t = this.ctx.currentTime, since = t - this.flapped
    // One after the other in a game of throwing: only the first is a shout. Two in one breath are both of them.
    if (since > .6) this.flapSize = clamp(.5 + since / 10, .5)
    this.flapped = t
    if (this.flapSize > .75) this.shut(.3, .012)
    this.joke(1.6); this.hit('flap', this.flapSize, pan)
  }
  /** Springs, mirrors and tin of a lorry that was hit or lands. strength 0 to 1: a nudge, .4 a shovelful, from .75 down to the stops. */
  springs(who: Side, strength: number) {
    // Under a great blow the springs answer after it and below it: together they only push each other into the ceiling.
    const under = this.ctx.currentTime - this.blown < .15, a = clamp(strength)
    if (under) { this.hit('squat', .3 + .15 * a, seat(who), 1.12 - .16 * a, .13); return }
    if (a < .75) this.hit('bonk', .35 + .75 * a, seat(who), 1.1 - .2 * a, .03)
    else this.hit('squat', .4 + .6 * a, seat(who), 1.12 - .16 * a, .04)
  }
  /** Every frame. The last lump, a ram that strains: it creaks while the amount grows (0 to 1), and holds its breath while nothing moves. */
  creak(amount: number) {
    const t = this.ctx.currentTime, a = clamp(amount)
    if (a < this.stretch) this.stretch = a
    // The tighter, the oftener. A creak is a slip: without way there is none.
    if (a - this.stretch < .075 - .045 * a || t - this.creaked < .085 || t < this.until) return
    this.stretch = a
    this.creaked = t
    this.hit('creak', .55 + .45 * a, .3 * (this.roll() - .5))
  }
  /** A thread of it snaps. */
  snap(pan = 0) { this.hit('snap', .6 + .4 * this.roll(), pan) }
  /** One small lump comes down: on the road, on an umbrella, off the wall into the bed. */
  pat(pan = 0, level = 1) { this.hit('pat', level, pan, .88 + .28 * this.roll()) }

  // ---- machines

  /** Low calm engines: loaders in beat 2 and 3, lorries in 4 and 5, the Massey in 6. Every frame. level 0 is off, .15 stands and ticks over, from .34 on it pulls, all the same. */
  motor(who: Side, kind: Machine, level: number) {
    let motor = this.motors[who]
    if (motor && motor.kind !== kind) { motor.stop(); motor = this.motors[who] = undefined }
    if (!motor && level <= 0) return
    motor ??= this.motors[who] = new Motor(this.ctx, this.shelf, kind, who, this.ground)
    if (level <= 0) { motor.stop(); this.motors[who] = undefined } else motor.run(clamp(level))
  }
  /** One stroke there and one back: a second. */
  wiper(who: Side) { this.hit('wiper', 1, seat(who)) }
  /** Air out of the brakes: the lorry sighs and kneels. */
  sigh(who: Side) { this.hit('sigh', 1, seat(who), who ? .95 : 1.03) }
  /** Every frame: 0 off to 1 wide open. The beaters thud, now sooner, now later, far under every splat, and what they threw patters down 1.1 s later. */
  throwing(level: number) {
    const t = this.ctx.currentTime, a = clamp(level)
    if (a <= .01) { this.beat = -1; return }
    if (this.beat < 0) this.beat = t
    if (t < this.beat) return
    // A page that slept does not make up for what it missed.
    this.beat = Math.max(this.beat + fan.every[0] + (fan.every[1] - fan.every[0]) * this.roll(), t + .1)
    if (t < this.until) return
    const wide = .35 + .5 * a, soft = .45 + .55 * this.roll()
    this.hit('fwop', (.16 + .22 * a) * soft, .24 * (this.roll() - .5), 1.12 - .16 * a, 0, this.ground)
    for (let i = 0; i < 2; i++) this.hit('pat', (.24 + .24 * a) * (.5 + .5 * this.roll()), wide * (2 * this.roll() - 1), .84 + .34 * this.roll(), fan.flight + .24 * (i + this.roll()) / 2, this.ground)
  }
  umbrella() { this.joke(2.4); this.hit('umbrella') }
  /** The empty wagon shakes itself. */
  shake() { this.hit('shake') }
  /** It hops, and one whole lump goes straight up out of it: iron, wood, and the pop .07 s after this call. */
  kick() { this.joke(1.4); this.hit('kick', 1, .12) }
  /** Cloth on glass: .8 s. */
  polish(pan = 0) { this.joke(1); this.hit('polish', 1, pan) }

  // ---- what is good

  /** No tune while something is funny. */
  private joke(seconds: number) { this.growing = Math.max(this.growing, this.ctx.currentTime + seconds) }
  /** Wooden notes where the grass comes up: one in the first third of the field, two in the second, three in the last (share 0 to 1), and higher the greener it is, never louder. Ask as often as you like: never two at once, never the same twice close together, none while something is funny. */
  grow(share: number) {
    const t = this.ctx.currentTime
    if (t < this.growing || t < this.until) return
    this.growing = t + growGap[0] + (growGap[1] - growGap[0]) * this.roll()
    const lane = tunes[Math.min(2, Math.floor(clamp(share) * 3))]
    let tune = Math.floor(this.roll() * lane.length) % lane.length
    while (this.played.includes(tune)) tune = (tune + 1) % lane.length
    this.played = [...this.played, tune].slice(-3)
    const lift = Math.round(clamp(share) * 3), gap = .115 + .05 * this.roll(), pan = .5 * (this.roll() - .5)
    for (const [i, step] of lane[tune].entries()) this.note(scale[step + lift], .85 + .1 * i, i * gap, pan)
  }
  /** All the flowers open: the notes run across the field once, in so many seconds, from one side to the other (from -1: from the left), with the wave. Then nothing. */
  bloom(seconds = 2.5, from: -1 | 1 = -1) { this.blooming(-1, seconds, seconds, from) }
  /** The same with a wave that a pause can stop: only the notes after one second of it and up to another. The first time from -1. */
  blooming(after: number, upTo: number, seconds = 2.5, from: -1 | 1 = -1) {
    if (after < 0) {
      this.joke(seconds + 30)
      // High over the field there is wind. It holds its breath as well.
      this.hushed?.(seconds + .4)
    }
    for (const [i, step] of across.entries()) {
      const u = i / (across.length - 1), at = seconds * u
      if (at > after && at <= upTo) this.note(scale[step], .65 + .3 * u, at - Math.max(0, after) + .016 * this.roll(), from * .75 * (1 - 2 * u))
    }
  }
  /** One small flower where nobody expects it: one note. */
  pling(pan = 0) { this.hit('pling', 1, pan) }
  private note(semitones: number, gain: number, late: number, pan = 0) {
    const { ctx } = this, source = ctx.createBufferSource(), level = ctx.createGain(), place = ctx.createStereoPanner()
    source.buffer = this.shelf.takes('mallet')[0]
    source.playbackRate.value = 2 ** (semitones / 12)
    level.gain.value = gain
    place.pan.value = pan
    source.connect(level).connect(place).connect(this.out)
    source.start(ctx.currentTime + late)
    this.live.push({ gain: level, from: ctx.currentTime + late, end: ctx.currentTime + late + source.buffer.duration })
  }
  /** A step is done: two struck notes, a fourth apart. */
  done(which: number) { const low = [0, 2, 4, -1][which % 4]; this.note(low, .9, 0); this.note(low + 5, 1, .17) }

  // ---- hands, floor and house

  /** A blade over wet boards, 0 to 1. */
  scrape(side: Side, level: number) { this.bed(side ? 'scrape1' : 'scrape0', level) }
  /** Fat tyres, 0 to 1. */
  wheel(side: Side, level: number) { this.bed(side ? 'wheel1' : 'wheel0', level, level > 0 ? .8 : .1) }
  /** Two hoses share one sound. */
  water(level: number) { this.bed('gust', level) }
  /** One gust of water that takes everything with it, and then drops off their sleeves. */
  rinse(seconds: number) {
    const t = this.ctx.currentTime, { gain } = this.beds.get('gust')!
    this.levels.set('gust', 0)
    gain.cancelScheduledValues(t)
    gain.setTargetAtTime(1, t, .035)
    gain.setTargetAtTime(0, t + seconds, .06)
    this.hit('drips', 1, 0, 1, seconds + .12)
  }
  /** Rain on the roof, 0 to 1. */
  roof(level: number) { this.bed('roof', level) }
  thud(side: Side, full: number) { this.hit('splat', .62, seat(side), 1.12 - .14 * clamp(full)) }
  /** A flat star lets go of the wall, slides .8 s and drops off. */
  slide(side: Side) { this.hit('slide', 1, seat(side)) }
  /** Wood on wood: something is put down or taken up. */
  tick(side: Side) { this.hit('tick', .8, seat(side)) }
  /** Somebody sits down on the boards. */
  bump(side: Side) { this.hit('bump', 1, seat(side) * .8, side ? .9 : 1.12) }
  /** Socks on the clean floor. Both within a tenth of a second are one jump. */
  hop(side: Side) {
    const t = this.ctx.currentTime, together = t - this.hopped < .1
    this.hopped = t
    this.hit('hop', 1, seat(side) * .8, side ? .88 : 1.08)
    if (together) this.hit('bump', .7, 0, .92)
  }
  hay(side: Side) { this.hit('hay', 1, seat(side)) }
  /** The latch, and .75 s later both leaves against the wall. */
  door() { this.hit('door') }
  /** Hands, wheels, water and engines stop. Only the rain goes on. */
  hush() {
    for (const name of this.beds.keys()) if (name !== 'roof') this.bed(name, 0, .06)
    for (const who of [0, 1] as const) { this.motors[who]?.stop(); this.motors[who] = undefined }
    this.beat = -1
  }
  dispose() {
    const t = this.ctx.currentTime
    if (this.hushed) rests.set(this.hushed, { quiet: this.held - t, levels: new Map(this.levels) })
    this.out.gain.setTargetAtTime(0, t, .06)
    for (const motor of this.motors) motor?.stop()
    for (const s of this.sources) try { s.stop(t + .4) } catch { /* already still */ }
    setTimeout(() => this.out.disconnect(), 1000)
  }
}
