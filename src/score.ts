import { hz, smooth, type Studio } from './sound-studio'

// Two eight-bar progressions with close upper voices. The melody changes every
// eight bars, with a stripped-down middle section and a drum fill on the return.
const menuChords = [
  [38,53,57,60,64], [38,53,57,60,64], [34,53,57,60,62], [34,53,57,60,62],
  [41,53,57,60,67], [41,53,57,60,67], [36,52,55,60,62], [36,52,55,58,62],
]
const raceChords = [
  [33,52,55,60,64], [33,52,55,60,64], [29,52,57,60,65], [31,50,55,59,62],
  [33,52,57,60,64], [36,52,55,60,64], [29,53,57,60,64], [28,52,56,59,62],
]
// Pairs of sixteenth offset and MIDI note. Each phrase lasts two bars.
const menuHook = [
  [2,76, 6,77, 11,72, 18,69, 24,67, 27,69],
  [2,72, 6,74, 12,69, 19,65, 26,62],
  [2,76, 6,77, 11,72, 16,79, 22,77, 26,76],
  [0,74, 6,72, 12,67, 22,70, 28,69],
]
const raceHook = [
  [0,76, 3,72, 6,69, 12,67, 14,69, 19,72, 22,76, 27,79],
  [0,81, 6,76, 10,72, 16,71, 19,72, 22,74, 28,79],
  [0,76, 3,72, 6,69, 12,67, 14,69, 20,72, 24,79, 27,76],
  [0,77, 6,76, 12,72, 16,71, 22,68, 26,71, 30,76],
]

export class Score {
  private readonly volume: GainNode
  private readonly keys: GainNode
  private readonly step: number
  private timer: number
  private next: number
  private tick = 0

  constructor(private readonly studio: Studio, readonly driving: boolean, out: AudioNode = studio.music) {
    const {ctx} = studio
    this.step = 15 / (driving ? 148 : 102)
    this.volume = studio.bus(out, 0)
    this.keys = studio.bus(this.volume)
    // Two finite, dark stereo reflections, so old scores never leave a feedback loop.
    for (const tap of [3, 6]) {
      const delay = new DelayNode(ctx, {delayTime: tap * this.step})
      const dark = new BiquadFilterNode(ctx, {frequency: 2450})
      const side = new StereoPannerNode(ctx, {pan: tap === 3 ? -.58 : .6})
      this.keys.connect(delay).connect(dark).connect(side).connect(studio.bus(this.volume, .58 / tap))
    }
    this.next = ctx.currentTime + .025
    this.timer = window.setInterval(() => this.schedule(), 45)
    this.schedule()
  }

  level(value: number) {
    smooth(this.volume.gain, value, this.studio.ctx.currentTime, .12)
  }

  stop(replaced = false) {
    window.clearInterval(this.timer)
    smooth(this.volume.gain, 0, this.studio.ctx.currentTime, replaced ? .018 : .12)
    const output = this.volume
    window.setTimeout(() => output.disconnect(), 1200)
  }

  private schedule() {
    const now = this.studio.ctx.currentTime
    // Skip missed beats after a long tab stall instead of stacking them.
    if (this.next < now) {
      const skip = Math.ceil((now - this.next) / this.step)
      this.next += skip * this.step
      this.tick += skip
    }
    while (this.next < now + .22) {
      this.play(this.tick++, this.next)
      this.next += this.step
    }
  }

  private play(tick: number, time: number) {
    const s = this.studio, out = this.volume, fast = this.driving, d = this.step
    const bar = (tick >> 4) % 32, beat = tick % 16
    const t = time + (beat % 2 ? d * (fast ? .05 : .115) : 0)
    const chord = (fast ? raceChords : menuChords)[bar % 8]
    const root = chord[0], part = bar >> 3, fill = bar % 8 === 7
    const breakdown = part === 2 && bar % 8 < 4

    if (!beat) {
      for (let i = 1; i <= 4; i++) {
        const f = hz(chord[i])
        const amp = fast ? .044 : .065
        const side = i % 2 ? .58 : -.58
        s.note(this.keys, t, s.reed, f * .997, d * 23, amp, side, d * 2.4)
        s.note(this.keys, t, s.glass, f * 1.003, d * 25, amp, -side, d * 2.1)
      }
      if (!(bar % 8)) s.burst(out, t, 8200, .62, 1.8, .095, .35)
      if (fill) s.burst(out, t, 3600, .7, d * 17, .085, -.2, d * 15.5)
    }

    const kicks = fast ? (bar % 2 ? [0,3,7,10,14] : [0,6,8,11]) : [0,7,10]
    if (kicks.includes(beat) && (!breakdown || !beat)) {
      s.note(out, t, 'sine', 152, .4, .42, 0, .002, 44)
      s.burst(out, t, 2400, .7, .052, .16)
    }
    const snare = beat === 4 || beat === 12
    if (snare || (fast && beat === 9) || (fill && beat >= 14)) {
      const v = snare ? 1 : .35
      s.note(out, t, 'triangle', 242, .19, .18 * v, 0, .002, 158)
      s.burst(out, t, 1850, .58, .215, .34 * v)
      s.burst(out, t + .015, 4900, .8, .26, .14 * v, -.22)
    }
    if ((!breakdown && (fast || beat % 2 === 0)) || beat % 4 === 2) {
      const open = beat % 8 === 6
      s.burst(out, t, 9500, 1.2, open ? .23 : .061, beat % 2 ? .048 : .089, open ? -.36 : .28)
    }

    const bass = fast ? [0,2,5,6,8,10,13,15] : [0,6,10,14]
    if (bass.includes(beat) && (!breakdown || !beat)) {
      const f = hz(root + (beat === 6 || beat === 13 ? 12 : 0))
      const length = breakdown ? d * 14 : d * (fast ? 3.9 : 7)
      const attack = kicks.includes(beat) ? .047 : .008
      s.note(out, t, s.reed, f, length, .17, 0, attack)
      s.note(out, t, 'sine', f, length, .12, 0, attack)
    }

    if ((fast || part % 2) && !breakdown && beat % 2 === 0) {
      const index = [1,3,2,4,3,2,4,2][beat / 2]
      s.note(this.keys, t, s.glass, hz(chord[index] + 12), d * 2.65, .067,
        beat % 4 ? -.48 : .48, .008)
    }
    if (part !== 1 && !breakdown) {
      const phrase = (fast ? raceHook : menuHook)[(bar % 8) >> 1]
      for (let i = 0; i < phrase.length; i += 2) {
        if (phrase[i] !== tick % 32) continue
        const f = hz(phrase[i + 1])
        s.note(this.keys, t, s.glass, f, d * 6, .105, -.16, .014)
        s.note(this.keys, t, 'triangle', f * 1.005, d * 5, .058, .2, .021)
      }
    }
  }
}
