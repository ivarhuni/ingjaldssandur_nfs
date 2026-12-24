// The output stage shared by music, effects and the engine bed. Loudness is
// managed as logic (song trims and event ducks), not by squeezing the sum:
// one peak limiter guards the ceiling and every compressor's automatic makeup
// gain is given back, so quiet material passes at unity.

export const ceilingDb = -1
export const clipMarginDb = .6
export const db = (decibels:number) => 10 ** (decibels / 20)

export type CompressorShape = Readonly<{threshold:number, knee:number, ratio:number, attack:number, release:number}>

// Fast, hard-knee peak limiter ahead of the ceiling clipper.
export const limiterShape:CompressorShape = {threshold:-2.5, knee:0, ratio:20, attack:.001, release:.09}
// Gentle glue for clusters of impacts. Catch the second axle early so the master
// keeps its headroom, leaving the first tyre hit audible.
export const glueShape:CompressorShape = {threshold:-18, knee:6, ratio:2.5, attack:.008, release:.2}
// Level of the impact bus over the other effects, after the glue makeup is
// returned. A large boom lands well above a loudness-normalised song.
export const impactReferenceDb = 11.5
// The blow is pressed thick here, on its own bus, where it can only colour
// itself. The peaks used to reach the master limiter instead, and the engine
// and the song were pulled down with them. Straight up to -8 dB, then round.
export const pressKneeDb = -8, pressTopDb = -1.6
// The shaper reads -1 to 1. Blows arrive far above that, so they come in 12 dB
// lower and the curve takes the rest.
const pressRange = 4
export function pressCurve(size = 4097) {
  const curve = new Float32Array(size), knee = db(pressKneeDb), top = db(pressTopDb)
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1) * 2 - 1) * pressRange, a = Math.abs(x)
    curve[i] = Math.sign(x) * (a < knee ? a : knee + (top - knee) * Math.tanh((a - knee) / (top - knee)))
  }
  return curve
}
// An incoming-item warning outranks every impact, one already sounding
// included. The impact bus dips by depthDb with the duck's short attack
// (8 ms time constant), holds while the bell's two strokes ring (the second
// ends about 0.55 s in) and is back within 2 % of unity after release. The
// depth keeps the bell 5 dB clear of a 5 m boom in rain, where the rest of
// the mix already sits only about 6 dB under the bell. With no warning,
// impacts keep their full level.
export const warningDuck = {depthDb:24, hold:.55, release:.2} as const

// The music fader up to its default (the slider's resting place) is linear
// gain. Above it the slider adds at most musicHeadroomDb, so impacts keep
// their margin over the music at the slider's top.
export const defaultMusicFader = .65
export const musicHeadroomDb = 1.2
export function musicFaderGain(slider:number) {
  const x = Number.isFinite(slider) ? Math.max(0, Math.min(1, slider)) : 0
  if (x <= defaultMusicFader) return x
  return defaultMusicFader * db(musicHeadroomDb * (x - defaultMusicFader) / (1 - defaultMusicFader))
}
// The music above its default level, in dB. Impact ducks deepen by this much.
export const musicLiftDb = (slider:number) => Math.max(0, toDb(musicFaderGain(slider) / defaultMusicFader))

const toDb = (x:number) => 20 * Math.log10(x)

// The DynamicsCompressorNode applies automatic makeup gain that the node does
// not expose: (1 / gain at full scale) ^ 0.6, from the static curve below
// (Chromium and WebKit DynamicsCompressorKernel). Returns that gain in dB.
export function compressorMakeupDb({threshold, knee, ratio}:Pick<CompressorShape,'threshold'|'knee'|'ratio'>) {
  const linearThreshold = db(threshold)
  const kneeCurve = (x:number, k:number) =>
    x < linearThreshold ? x : linearThreshold + (1 - Math.exp(-k * (x - linearThreshold))) / k
  const slopeAt = (x:number, k:number) => {
    if (x < linearThreshold) return 1
    const x2 = x * 1.001
    return (toDb(kneeCurve(x2, k)) - toDb(kneeCurve(x, k))) / (toDb(x2) - toDb(x))
  }
  const kneeDb = threshold + knee, kneeLinear = db(kneeDb)
  let low = .1, high = 10000, k = 5
  for (let i = 0; i < 15; i++) {
    if (slopeAt(kneeLinear, k) < 1 / ratio) high = k
    else low = k
    k = Math.sqrt(low * high)
  }
  const fullScaleDb = kneeLinear >= 1 ? toDb(kneeCurve(1, k))
    : toDb(kneeCurve(kneeLinear, k)) + (0 - kneeDb) / ratio
  return -.6 * fullScaleDb
}

// Linear below the knee, then a smooth bend into the ceiling. Input beyond
// full scale clamps to the ceiling. The node runs it 4x oversampled, which
// holds real game content near -2 dBTP; a wideband overload far above full
// scale can still overshoot the ceiling between samples. A lookahead
// true-peak limiter would close that gap.
export function softClipCurve(ceiling = ceilingDb, kneeDb = ceiling - 2, size = 4097) {
  const curve = new Float32Array(size), top = db(ceiling), knee = db(kneeDb)
  for (let i = 0; i < size; i++) {
    const x = i / (size - 1) * 2 - 1, a = Math.abs(x)
    curve[i] = Math.sign(x) * (a < knee ? a : knee + (top - knee) * Math.tanh((a - knee) / (top - knee)))
  }
  return curve
}

// 20 Hz guard, peak limiter with its makeup returned, then the ceiling.
// Returns the input of the chain.
export function masterChain(ctx:BaseAudioContext, out:AudioNode) {
  const guard = new BiquadFilterNode(ctx, {type:'highpass', frequency:20, Q:Math.SQRT1_2})
  const limiter = new DynamicsCompressorNode(ctx, limiterShape)
  const unity = new GainNode(ctx, {gain:db(-compressorMakeupDb(limiterShape))})
  // The curve tops out under the ceiling, to leave room for the overshoot the
  // oversampling filters add between samples on dense hits.
  const ceiling = new WaveShaperNode(ctx, {curve:softClipCurve(ceilingDb - clipMarginDb), oversample:'4x'})
  guard.connect(limiter).connect(unity).connect(ceiling).connect(out)
  return guard
}

type DuckParam = Pick<AudioParam,'setTargetAtTime'|'cancelScheduledValues'> &
  {cancelAndHoldAtTime?:AudioParam['cancelAndHoldAtTime']}

// Web Audio has no sidechain input, so each event that matters ducks the music
// by its own size; an item warning ducks the impact bus the same way. A
// smaller event during a deeper duck, in its hold or its release, never lifts
// the music: it keeps the depth still applied and can only extend the hold.
// Audio-rate smoothing, so no zipper noise.
export class MusicDuck {
  private until = -Infinity
  private depth = 0
  private release = 0
  constructor(private readonly gain:DuckParam, private readonly deepest = 12) {}

  // The duck still applied at t, in dB, following the scheduled curve.
  applied(t:number) {
    if (t < this.until) return this.depth
    if (!(this.release > 0)) return 0
    const left = 1 - (1 - db(-this.depth)) * Math.exp(-(t - this.until) / (this.release / 4))
    return Math.max(0, -toDb(left))
  }

  duck(t:number, depthDb:number, hold:number, release:number, attack=.008) {
    if (!(depthDb > 0) || !Number.isFinite(t)) return
    let depth = Math.min(this.deepest, depthDb), end = t + Math.max(0, hold)
    release = Math.max(.02, release)
    if (t < this.until && depth <= this.depth && end <= this.until) return
    if (t < this.until + this.release) {
      depth = Math.max(depth, this.applied(t))
      end = Math.max(end, this.until)
      release = Math.max(release, this.release)
    }
    const gain = this.gain
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(t)
    else gain.cancelScheduledValues(t)
    gain.setTargetAtTime(db(-depth), t, attack)
    // Four time constants: back within 2 % of unity after the release.
    gain.setTargetAtTime(1, end, release / 4)
    this.until = end
    this.depth = depth
    this.release = release
  }
}

// Impacts sum here, through the glue, at the reference level above the other
// effects. The warning gain dips the whole bus under an item warning. It sits
// after the glue, so the glue's gain reduction cannot fill the dip back in.
export function impactBus(ctx:BaseAudioContext, out:AudioNode) {
  const input = new GainNode(ctx)
  const glue = new DynamicsCompressorNode(ctx, glueShape)
  const level = new GainNode(ctx, {gain:db(impactReferenceDb - compressorMakeupDb(glueShape)) / pressRange})
  const press = new WaveShaperNode(ctx, {curve:pressCurve(), oversample:'2x'})
  const warning = new GainNode(ctx)
  input.connect(glue).connect(level).connect(press).connect(warning).connect(out)
  return {input, warning}
}

// The fallback is live from the first menu click. Keep it if the worklet is
// unavailable, or reconnect it if the audio thread drops the processor.
export function masterOutput(ctx: BaseAudioContext, out: AudioNode) {
  const input = new GainNode(ctx)
  const backup = masterChain(ctx, out)
  input.connect(backup)
  async function load() {
    if (!ctx.audioWorklet || typeof AudioWorkletNode === 'undefined' || !import.meta.url) return false
    try {
      await ctx.audioWorklet.addModule(new URL('./master-worklet.js', import.meta.url).href)
      const guard = new BiquadFilterNode(ctx, {type:'highpass', frequency:20, Q:Math.SQRT1_2})
      const limiter = new AudioWorkletNode(ctx, 'sandur-master', {
        channelCount: 2, channelCountMode: 'explicit', outputChannelCount: [2],
      })
      guard.connect(limiter).connect(out)
      limiter.onprocessorerror = () => {
        input.disconnect(guard)
        limiter.disconnect()
        input.connect(backup)
      }
      input.disconnect(backup)
      input.connect(guard)
      return true
    } catch {
      return false
    }
  }
  return {input, ready:load()}
}
