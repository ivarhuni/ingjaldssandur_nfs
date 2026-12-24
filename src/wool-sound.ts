// What the wool sounds like: a clipper that hums low and even and only in the
// wool, a wheel that whirrs, two needles of wood. Made here and not recorded.
// Nothing glides, nothing calls, nothing goes on once the hand has let go.

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
interface WoolHum { /** 0 to 1: the clipper runs, and how much wool it has. */ clip: number; wool: number; /** Turns of the wheel in a second. */ wheel: number }

export class WoolSound {
  private readonly out: GainNode
  private readonly noise: AudioBuffer
  private readonly sources: AudioScheduledSourceNode[] = []
  private readonly gains: Record<'body' | 'comb' | 'wheel', GainNode>
  private seed = .41
  constructor(private readonly ctx: BaseAudioContext, to: AudioNode) {
    const out = this.out = ctx.createGain()
    out.gain.value = .55; out.connect(to)
    const n = Math.floor(ctx.sampleRate * 2.7), noise = this.noise = ctx.createBuffer(1, n, ctx.sampleRate), data = noise.getChannelData(0)
    let s = 7741
    for (let i = 0; i < n; i++) { s = Math.imul(s, 1664525) + 1013904223 >>> 0; data[i] = s / 2147483648 - 1 }
    const gain = () => { const g = ctx.createGain(); g.gain.value = 0; g.connect(out); return g }
    this.gains = { body: gain(), comb: gain(), wheel: gain() }
    // The clipper: a small motor far below any voice, felt more than heard, and the comb as a breath over it.
    for (const [hz, loud] of [[58, .55], [116, .30], [174, .08]] as const) {
      const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter()
      o.type = 'triangle'; o.frequency.value = hz; g.gain.value = loud; f.type = 'lowpass'; f.frequency.value = 210
      o.connect(f).connect(g).connect(this.gains.body); o.start(); this.sources.push(o)
    }
    const band = (type: BiquadFilterType, hz: number, q: number, into: AudioNode, rate: number, loud = 1) => {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
      src.buffer = noise; src.loop = true; src.playbackRate.value = rate; f.type = type; f.frequency.value = hz; f.Q.value = q; g.gain.value = loud
      src.connect(f).connect(g).connect(into); src.start(); this.sources.push(src)
    }
    band('bandpass', 1500, .35, this.gains.comb, .8); band('lowpass', 420, .3, this.gains.comb, .5, 1.6)
    band('lowpass', 260, .3, this.gains.wheel, .45, 2.2); band('bandpass', 640, .4, this.gains.wheel, .7, .35)
  }
  private random() { return this.seed = (this.seed * 9301 + .49297) % 1 }
  private turned = 0
  frame(dt: number, { clip, wool, wheel }: WoolHum) {
    const t = this.ctx.currentTime, to = (p: AudioParam, v: number, lag: number) => p.setTargetAtTime(v, t, lag), { gains } = this
    to(gains.body.gain, .30 * clamp(clip), .07); to(gains.comb.gain, .050 * clamp(clip) * clamp(wool), .06)
    to(gains.wheel.gain, .10 * clamp(wheel / .5), .10)
    // Now and then the wood of the wheel speaks, never twice at the same distance.
    this.turned += dt * wheel
    if (this.turned > this.next) { this.turned = 0; this.next = .8 + 1.3 * this.random(); this.tick(.10, 300 + 90 * this.random(), .05) }
  }
  private next = 1.1
  private tick(loud: number, hz: number, long: number, at = 0) {
    const { ctx, out } = this, t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(), src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), k = ctx.createGain()
    o.type = 'sine'; o.frequency.value = hz
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + .003); g.gain.exponentialRampToValueAtTime(.0001, t + long)
    o.connect(g).connect(out); o.start(t); o.stop(t + long + .01)
    src.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = hz * 2.4; f.Q.value = .8
    k.gain.setValueAtTime(0, t); k.gain.linearRampToValueAtTime(loud * .7, t + .002); k.gain.exponentialRampToValueAtTime(.0001, t + long * .5)
    src.connect(f).connect(k).connect(out); src.start(t, this.random() * 2, long)
  }
  /** Two needles of birch touch. Every one a little different. */
  click() { const r = this.random(); this.tick(.055 + .035 * this.random(), 520 + 420 * r, .035 + .02 * this.random(), .02 * this.random()) }
  dispose() { for (const s of this.sources) { try { s.stop() } catch { /* it had stopped */ } s.disconnect() } this.out.disconnect() }
}
