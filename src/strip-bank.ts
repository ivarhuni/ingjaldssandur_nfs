import { begun as inSlices, finished } from './ahead'
import { whenIdle } from './idle-work'
import { Pen } from './item-sound-bank'
import { advance, drain, type Steps } from './steps'
import { loudSteps } from './strip'
import type { VoicePool } from './voice-pool'

// Families of short stereo sounds, drawn once from code by the tools of the item
// sounds and then played as samples: a moment costs one buffer source, and has a
// floor you feel, a body in the middle, and air that goes out past both ears.
// drive-bank.ts is the machine's family, toy-strips.ts the heath's and
// valley-strips.ts the valley's.
export const stripRate = 32000

export interface Ears { mid:Pen, left:Pen, right:Pen, both(draw:(p:Pen, side:-1|1) => void):void }
export interface StripRecipe {
  seconds:number
  takes?:number
  loop?:true
  // Loudest 400 ms, LUFS, before the effects faders.
  lufs:number
  // How wide the two ears stand beside the middle.
  wide?:number
  draw(e:Ears, take:number):void
}

// Filtered noise as loud as its number says: a low, narrow band holds less of the
// white it is cut from than a high, wide one, and is lifted by as much.
export const air = (p:Pen, at:number, o:Parameters<Pen['noise']>[1]) =>
  p.noise(at, {...o, peak:o.peak * Math.sqrt(stripRate / 1.6 / Math.sqrt(o.f * (o.to ?? o.f))) * Math.min(1.6, Math.sqrt(o.q ?? .8))})

interface Pair {left:Float32Array<ArrayBuffer>, right:Float32Array<ArrayBuffer>}
/** One strip, two ears, at its own loudness. */
export const drawStrip = (recipe:StripRecipe, seed:number, take = 0) => drain(stripSteps(recipe, seed, take))
function* stripSteps(recipe:StripRecipe, seed:number, take:number):Steps<Pair> {
  const pen = (n:number) => new Pen(recipe.seconds, seed + take * 101 + n * 1009, recipe.loop, stripRate)
  const mid = pen(0), left = pen(1), right = pen(2)
  recipe.draw({mid, left, right, both(draw) { draw(left, -1); draw(right, 1) }}, take)
  for (const p of [mid, left, right]) yield* p.ink()
  const wide = recipe.wide ?? 1, a = left.data, b = right.data, m = mid.data
  for (let i = 0; i < m.length; i++) { a[i] = m[i] + wide * a[i]; b[i] = m[i] + wide * b[i] }
  yield
  yield* loudSteps([a, b], recipe.lufs, .97, stripRate)
  return {left:a, right:b}
}

export interface Held {
  level(value:number, t:number, lag?:number):void
  pitch(rate:number, t:number, lag?:number):void
  stop(t:number):void
}
export type Family<N extends string> = Readonly<Record<N, StripRecipe>>

// The strips as buffers, one set for each audio context: a few milliseconds at a
// time while the menu is open, whatever is left behind the loading screen.
export class StripBank<N extends string> {
  private readonly made = new Map<string, AudioBuffer>()
  private readonly names:readonly N[]
  private readonly list:readonly {name:N, take:number}[]
  private readonly last = new Map<N, number>()
  private drawing?:{key:string, steps:Steps<Pair>}
  private at = 0
  private busy = false

  constructor(private readonly ctx:BaseAudioContext, private readonly family:Family<N>, private readonly voices?:VoicePool) {
    this.names = Object.keys(family) as N[]
    this.list = this.names.flatMap(name => Array.from({length:family[name].takes ?? 1}, (_, take) => ({name, take})))
  }

  // The strip, or nothing yet when the time runs out before it is drawn. What the
  // menu has begun is finished, not started over.
  private make(name:N, take:number):AudioBuffer
  private make(name:N, take:number, budgetMs:number):AudioBuffer | undefined
  private make(name:N, take:number, budgetMs = Infinity) {
    const key = name + take, known = this.made.get(key)
    if (known) return known
    const anew = () => stripSteps(this.family[name], 1 + this.names.indexOf(name) * 6007, take), begun = this.drawing?.key === key ? this.drawing.steps : undefined
    let pair:Pair
    // One that throws is no longer there to be finished.
    if (begun) this.drawing = undefined
    if (budgetMs === Infinity) pair = finished(begun, anew, 'sound ' + key)
    else {
      const steps = begun ?? inSlices('sounds', anew()), step = advance(steps, budgetMs)
      if (!step.done) { this.drawing = {key, steps}; return }
      pair = step.value
    }
    const {left, right} = pair, buffer = this.ctx.createBuffer(2, left.length, stripRate)
    buffer.copyToChannel(left, 0)
    buffer.copyToChannel(right, 1)
    this.made.set(key, buffer)
    return buffer
  }
  // Draws for about so long; false when every strip is there.
  private draw(budgetMs:number) {
    for (const end = performance.now() + budgetMs; this.at < this.list.length; this.at++) {
      const {name, take} = this.list[this.at], left = end - performance.now()
      if (left <= 0 || !this.make(name, take, left)) return true
    }
    return false
  }
  warm() {
    if (this.busy) return
    this.busy = true
    whenIdle(budgetMs => this.draw(budgetMs))
  }
  /** Draws what is left, or only the names a race can need. */
  finish(names?:Iterable<N>) {
    if (!names) { this.draw(Infinity); return }
    for (const name of names) for (let take = 0; take < (this.family[name].takes ?? 1); take++) this.make(name, take)
  }

  // cut: the highest that is left of it, Hz, for something far off or behind a hill.
  play(out:AudioNode, t:number, name:N, gain = 1, pan = 0, rate = 1, cut?:number) {
    const takes = this.family[name].takes ?? 1
    let take = Math.floor(Math.random() * takes)
    if (takes > 1 && take === this.last.get(name)) take = (take + 1) % takes
    this.last.set(name, take)
    const buffer = this.make(name, take), {ctx} = this
    const source = new AudioBufferSourceNode(ctx, {buffer, playbackRate:rate}), level = new GainNode(ctx, {gain})
    const end = t + buffer.duration / rate
    if (this.voices && !this.voices.take(ctx.currentTime, end, 2, gain, at => { level.gain.linearRampToValueAtTime(0, at + .006); source.stop(at + .006) })) return
    if (cut && cut < 13000) source.connect(new BiquadFilterNode(ctx, {type:'lowpass', frequency:cut, Q:.5})).connect(level)
    else source.connect(level)
    if (pan) level.connect(new StereoPannerNode(ctx, {pan})).connect(out)
    else level.connect(out)
    source.start(t)
  }

  /** A loop that is there from now on, silent until it is given a level. */
  hold(out:AudioNode, name:N):Held {
    const {ctx} = this, level = new GainNode(ctx, {gain:0})
    const source = new AudioBufferSourceNode(ctx, {buffer:this.make(name, 0), loop:true})
    source.connect(level).connect(out)
    source.start(ctx.currentTime, Math.random() * 2)
    let now = 0, tuned = 1
    return {
      level(value, t, lag = .05) {
        if (Math.abs(value - now) < .004 && (value || !now)) return
        now = value
        level.gain.setTargetAtTime(value, t, lag)
      },
      pitch(rate, t, lag = .05) {
        if (Math.abs(rate - tuned) < .004) return
        tuned = rate
        source.playbackRate.setTargetAtTime(rate, t, lag)
      },
      stop(t) { source.stop(t) },
    }
  }
}
