import type { MenuStudio } from './audio'

// What the workshop sounds like: the jack lets go, the gun hisses, a spanner
// knocks on the bench. Nothing rings on and nothing climbs. Everything is struck at the moment garage-show.ts shows
// it. The numbers follow that film: a drop lands after fifteen hundredths of a
// second, an engine coughs twice and then runs.
type Voice = '' | '-tractor' | '-bike'
export type GarageCue = `${'garage-roll' | 'garage-cough'}${Voice}` | 'garage-drop' | 'garage-land' | 'garage-spray' | 'garage-clank' | 'garage-wrench' | 'garage-strips' | 'garage-lamps'
export const garageCues: readonly GarageCue[] = ['garage-roll', 'garage-roll-tractor', 'garage-roll-bike', 'garage-cough', 'garage-cough-tractor', 'garage-cough-bike', 'garage-drop', 'garage-land', 'garage-spray', 'garage-clank', 'garage-wrench', 'garage-strips', 'garage-lamps']
export const isGarageCue = (name: string): name is GarageCue => (garageCues as readonly string[]).includes(name)

type Point = readonly [time: number, pitch: number, gain: number]

export function playGarageCue(s: MenuStudio, out: AudioNode, exhaust: PeriodicWave, t: number, name: GarageCue, a: number) {
  const { ctx } = s
  // A tractor fires slowly, a motorbike fast.
  const pace = name.endsWith('-tractor') ? .58 : name.endsWith('-bike') ? 1.6 : 1
  /** An engine through its own silencer, along points of time, pitch and gain. */
  const motor = (points: readonly Point[], from = 0, to = 0) => {
    const osc = s.osc(exhaust, points[0][1] * pace), tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 500, Q: .8 }), env = new GainNode(ctx, { gain: 0 }), side = new StereoPannerNode(ctx, { pan: from })
    env.gain.setValueAtTime(0, t)
    osc.frequency.setValueAtTime(points[0][1] * pace, t)
    side.pan.setValueAtTime(from, t)
    for (const [at, pitch, gain] of points) {
      osc.frequency.linearRampToValueAtTime(pitch * pace, t + at)
      tone.frequency.linearRampToValueAtTime(280 + pitch * 9 * Math.sqrt(pace), t + at)
      env.gain.linearRampToValueAtTime(gain * a, t + at)
    }
    const end = points[points.length - 1][0]
    side.pan.linearRampToValueAtTime(to, t + end)
    osc.connect(tone).connect(env).connect(side).connect(out)
    osc.start(t)
    osc.stop(t + end + .02)
  }
  /** Air: a tyre on concrete, a jack, a spray gun. Rises, stays and dies away. */
  const air = (at: number, from: number, to: number, q: number, long: number, gain: number, rise = .02, pan = 0) => {
    const src = new AudioBufferSourceNode(ctx, { buffer: s.noise, loop: true }), filter = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: from, Q: q }), env = new GainNode(ctx, { gain: 0 })
    filter.frequency.setValueAtTime(from, t + at)
    filter.frequency.exponentialRampToValueAtTime(to, t + at + long)
    env.gain.setValueAtTime(0, t + at)
    env.gain.linearRampToValueAtTime(gain * a, t + at + rise)
    env.gain.setValueAtTime(gain * a, t + at + long * .55)
    env.gain.linearRampToValueAtTime(0, t + at + long)
    src.connect(filter).connect(env).connect(new StereoPannerNode(ctx, { pan })).connect(out)
    src.start(t + at, Math.random())
    src.stop(t + at + long + .02)
  }
  /** Steel in a hand: it knocks and is damped at once. */
  const ring = (at: number, pitch: number, gain: number, pan = 0) => {
    for (const [i, k] of [1, 1.62].entries()) s.note(out, t + at, 'sine', pitch * k, .1 / (1 + i), gain * a / (1 + i), pan, .002)
  }
  const thump = (at: number, gain: number) => {
    s.note(out, t + at, 'sine', 92, .26, gain * a, 0, .003, 41)
    s.burst(out, t + at, 210, .8, .13, gain * .5 * a)
  }
  switch (name) {
    // One pulls away past the lens while the next comes in from the yard and brakes.
    case 'garage-roll':
    case 'garage-roll-tractor':
    case 'garage-roll-bike':
      motor([[.03, 52, .12], [.28, 138, .15], [.95, 104, .10], [1.25, 90, 0]], -.1, .7)
      motor([[.20, 74, 0], [.55, 112, .085], [1.05, 78, .075], [1.5, 46, .06], [1.9, 43, 0]], -.35, 0)
      air(0, 620, 380, .6, 1.5, .055, .25, -.2)
      s.burst(out, t + 1.34, 900, .8, .15, .04 * a, -.1, .03)
      thump(1.53, .13)
      break
    // The starter, two coughs, and then it runs for a while.
    case 'garage-cough':
    case 'garage-cough-tractor':
    case 'garage-cough-bike':
      for (let i = 0; i < 5; i++) s.burst(out, t + i * .055 - .0, 640, 3, .05, .03 * a, .1)
      motor([[.02, 34, .16], [.12, 52, .10], [.26, 30, 0]])
      motor([[.33, 32, 0], [.36, 40, .15], [.44, 60, .09], [.57, 34, 0]])
      motor([[.60, 40, 0], [.66, 78, .19], [.95, 118, .13], [1.4, 52, .085], [3.0, 47, .055], [4.6, 46, 0]])
      for (const at of [.02, .36, .64]) s.burst(out, t + at, 150, .7, .16, .15 * a)
      break
    // The jack lets go. The floor answers when the car gets there.
    case 'garage-drop':
      air(0, 1500, 800, .8, .17, .07, .01, -.1)
      s.hits.play(out, t, 'lever', .16 * a, -.1, .9)
      break
    case 'garage-land':
      thump(0, .40)
      s.hits.play(out, t + .012, 'cog', .15 * a, 0, .55)
      // The springs, and whatever stood on the bench.
      s.note(out, t + .05, 'triangle', 148, .20, .035 * a, 0, .02)
      for (const at of [.09, .22]) ring(at, 420, .012, .55)
      break
    case 'garage-spray':
      s.hits.play(out, t, 'lever', .09 * a, -.2, 1)
      air(.03, 1900, 2300, .6, .66, .06, .08, -.25)
      air(.05, 900, 1100, .7, .58, .035, .1, .2)
      break
    // Two blows and the ratchet.
    case 'garage-clank':
      s.hits.play(out, t, 'lever', .30 * a, .1, .85)
      ring(0, 330, .060, .1)
      s.hits.play(out, t + .14, 'lever', .20 * a, -.1, 1.05)
      ring(.14, 390, .045, -.1)
      for (let i = 0; i < 3; i++) s.burst(out, t + .34 + i * .06, 1200, .9, .024, .05 * a, .15)
      break
    // An air wrench, twice.
    case 'garage-wrench':
      for (const from of [0, .24]) {
        for (let i = 0; i < 6; i++) {
          s.burst(out, t + from + i * .028, 950, .8, .024, .07 * a, from ? .3 : -.3)
          s.note(out, t + from + i * .028, 'sine', 120, .024, .050 * a, from ? .3 : -.3, .002)
        }
        ring(from + .17, 360, .022, from ? .3 : -.3)
      }
      break
    // The strips flicker before they burn: garage-show.ts lamps().
    case 'garage-strips':
      for (const [at, long] of [[0, .05], [.13, .05], [.26, .34]] as const) {
        s.hold(out, t + at, 'sawtooth', 100, long, .022 * a, .004, .10)
        s.hits.play(out, t + at, 'lever', .06 * a, 0, 1.1)
      }
      break
    // The switch by the door, then the tubes behind the cloths.
    case 'garage-lamps':
      s.hits.play(out, t + .09, 'lever', .24 * a, -.3, 1.1)
      for (const at of [.42, .55, .66]) {
        s.hits.play(out, t + at, 'lever', .08 * a, at === .55 ? .3 : -.2, 1.1)
        s.hold(out, t + at, 'sawtooth', 100, at === .66 ? .9 : .045, .012 * a, .004, at === .66 ? .7 : .04)
      }
      break
  }
}
