import type { MenuStudio } from './audio'
import { garageCues, isGarageCue, playGarageCue, type GarageCue } from './garage-sound'

// Every menu cue in one place (decision 5.6): the title car's arrival, the
// screen steps, each door's own earcon and stinger, the car's voice and the
// settings ticks. Flow's recipes and childfirst's earcons, merged. Each cue
// plays into its own small bus on the effects fader, so a cue scheduled for
// later can be dropped before it starts (hush).
export type MenuCue = 'engine' | 'brake' | 'slam' | 'deal' | 'plate' | 'forward' | 'backward' | 'land'
  | 'door-cup' | 'door-story' | 'door-race' | 'door-roam' | 'door-garage' | 'door-events' | 'door-settings'
  | 'go-cup' | 'go-story' | 'go' | 'rev' | 'honk' | 'launch' | 'return' | 'chips' | 'tick' | 'toggle'
  | 'climb' | 'pop' | 'cheer' | 'slide' | 'visor' | 'toss' | 'catch' | GarageCue
export type Cue = (name: MenuCue, value?: number, delaySeconds?: number) => void

export const menuCues: readonly MenuCue[] = ['engine', 'brake', 'slam', 'deal', 'plate', 'forward', 'backward', 'land',
  'door-cup', 'door-story', 'door-race', 'door-roam', 'door-garage', 'door-events', 'door-settings',
  'go-cup', 'go-story', 'go', 'rev', 'honk', 'launch', 'return', 'chips', 'tick', 'toggle',
  'climb', 'pop', 'cheer', 'slide', 'visor', 'toss', 'catch', ...garageCues]

// What the hook in src/audio.ts hands over: the studio's voices, the effects
// fader and the CX-30's own exhaust table.
export type MenuVoices = {studio: MenuStudio, out: AudioNode, exhaust: PeriodicWave}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
const clamp = (x: number) => Math.max(0, Math.min(1, x))

let waiting: {bus: GainNode, at: number, ctx: BaseAudioContext}[] = []

// Drops every scheduled cue that has not started yet. The world calls it when
// it goes hidden, and the arrival when it lands early.
export function hush() {
  for (const cue of waiting) if (cue.at > cue.ctx.currentTime) cue.bus.disconnect()
  waiting = []
}

export function playMenuCue({studio: s, out, exhaust}: MenuVoices, t: number, name: MenuCue, value = 1) {
  const {ctx} = s
  const bus = new GainNode(ctx)
  bus.connect(out)
  waiting = waiting.filter(cue => cue.at > ctx.currentTime)
  if (t > ctx.currentTime + .005) waiting.push({bus, at: t, ctx})
  if (isGarageCue(name)) playGarageCue(s, bus, exhaust, t, name, clamp(value))
  else recipe(s, bus, exhaust, t, name, clamp(value))
}

function recipe(s: MenuStudio, out: AudioNode, exhaust: PeriodicWave, t: number, name: MenuCue, a: number) {
  const {ctx} = s
  // A filtered noise sweep that rises or falls and pans as it goes (flow).
  const sweep = (from: number, to: number, length: number, gain: number, panFrom = 0, panTo = 0, q = 1.3) => {
    const src = new AudioBufferSourceNode(ctx, {buffer: s.noise, playbackRate: .95 + Math.random() * .1})
    const filter = new BiquadFilterNode(ctx, {type: 'bandpass', frequency: from, Q: q})
    filter.frequency.setValueAtTime(from, t)
    filter.frequency.exponentialRampToValueAtTime(to, t + length)
    const pan = new StereoPannerNode(ctx, {pan: panFrom})
    pan.pan.setValueAtTime(panFrom, t)
    pan.pan.linearRampToValueAtTime(panTo, t + length)
    const env = new GainNode(ctx, {gain: 0})
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(gain, t + length * .45)
    env.gain.exponentialRampToValueAtTime(gain * .01, t + length)
    env.gain.linearRampToValueAtTime(0, t + length + .01)
    src.connect(filter).connect(pan).connect(env).connect(out)
    src.start(t, Math.random() * .5)
    src.stop(t + length + .02)
  }
  // The CX-30's exhaust table, swept like a throttle blip (flow).
  const engine = (from: number, peak: number, end: number, rise: number, length: number, gain: number) => {
    const osc = s.osc(exhaust, from)
    osc.frequency.setValueAtTime(from, t)
    osc.frequency.exponentialRampToValueAtTime(peak, t + rise)
    osc.frequency.exponentialRampToValueAtTime(end, t + length)
    const tone = new BiquadFilterNode(ctx, {type: 'lowpass', frequency: 700, Q: .9})
    tone.frequency.setValueAtTime(700, t)
    tone.frequency.exponentialRampToValueAtTime(2600, t + rise)
    tone.frequency.exponentialRampToValueAtTime(900, t + length)
    const env = new GainNode(ctx, {gain: 0})
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(gain, t + Math.min(.06, rise * .5))
    env.gain.setValueAtTime(gain, t + rise)
    env.gain.exponentialRampToValueAtTime(gain * .02, t + length)
    env.gain.linearRampToValueAtTime(0, t + length + .02)
    osc.connect(tone).connect(env).connect(out)
    osc.start(t)
    osc.stop(t + length + .04)
  }
  // A saw and a sub through a sweeping low-pass, for the car pulling away and
  // coming home (childfirst). points: [time offset, frequency, gain]
  const motor = (points: [number, number, number][], cutoff = 900) => {
    const osc = new OscillatorNode(ctx, {type: 'sawtooth', frequency: points[0][1]})
    const sub = new OscillatorNode(ctx, {type: 'square', frequency: points[0][1] / 2})
    const filter = new BiquadFilterNode(ctx, {type: 'lowpass', frequency: cutoff, Q: 2.2})
    const env = new GainNode(ctx, {gain: 0})
    const subGain = new GainNode(ctx, {gain: .45})
    osc.connect(filter)
    sub.connect(subGain).connect(filter)
    filter.connect(env).connect(out)
    env.gain.setValueAtTime(0, t)
    for (const [at, f, g] of points) {
      osc.frequency.linearRampToValueAtTime(f, t + at)
      sub.frequency.linearRampToValueAtTime(f / 2, t + at)
      filter.frequency.linearRampToValueAtTime(cutoff + f * 5, t + at)
      env.gain.linearRampToValueAtTime(g, t + at)
    }
    const end = t + points[points.length - 1][0] + .02
    osc.start(t); sub.start(t); osc.stop(end); sub.stop(end)
  }
  const bleat = () => {
    const osc = new OscillatorNode(ctx, {type: 'sawtooth', frequency: 430})
    const lfo = new OscillatorNode(ctx, {frequency: 7.5})
    const depth = new GainNode(ctx, {gain: 28})
    lfo.connect(depth).connect(osc.frequency)
    const formant = new BiquadFilterNode(ctx, {type: 'bandpass', frequency: 1150, Q: 3})
    const env = new GainNode(ctx, {gain: 0})
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(.16, t + .04)
    env.gain.setValueAtTime(.16, t + .32)
    env.gain.linearRampToValueAtTime(0, t + .46)
    osc.frequency.setValueAtTime(470, t)
    osc.frequency.linearRampToValueAtTime(400, t + .45)
    osc.connect(formant).connect(env).connect(out)
    osc.start(t); lfo.start(t); osc.stop(t + .5); lfo.stop(t + .5)
  }
  switch (name) {
    // Aron climbs up behind the counter: two hands, a stretch, and pop.
    case 'climb':
      s.hits.play(out, t, 'lever', .1 * a, -.15, .9)
      s.hits.play(out, t + .09, 'lever', .1 * a, .1, .8)
      break
    case 'pop':
      s.burst(out, t, 480, .8, .06, .12 * a, 0, .003)
      s.note(out, t, 'sine', hz(55), .09, .12 * a, 0, .003)
      break
    // A driver is picked: two soft notes, a fourth apart. Everybody has his own key.
    case 'cheer':
      for (const [i, n] of [0, 5].entries())
        s.note(out, t + i * .09, s.glass, hz(62 + Math.round(a * 9) + n), i ? .4 : .22, .075, -.1 + i * .2, .004)
      break
    // Gummi's glasses go down his nose, and up again: cloth and a small knock.
    case 'slide':
      s.burst(out, t, 620, .7, .45, .05 * a, 0, .12)
      s.hits.play(out, t + 1.76, 'lever', .1 * a, 0, .95)
      break
    case 'visor':
      s.hits.play(out, t, 'lever', .16 * a, -.1, 1)
      s.hits.play(out, t + 1.93, 'lever', .2 * a, .1, .8)
      break
    // The steering wheel flies, and lands in two hands.
    case 'toss':
      for (let i = 0; i < 2; i++) s.burst(out, t + i * .24, 560, .8, .14, .14 * a, -.3 + i * .6, .03)
      sweep(380, 800, .56, .15 * a, -.5, .5, .7)
      break
    case 'catch':
      s.note(out, t, 'sine', hz(43), .2, .15 * a)
      s.hits.play(out, t, 'lever', .14 * a, 0, 1.1)
      s.note(out, t + .05, s.glass, hz(69), .35, .06 * a)
      break
    // The arrival (decision 3.1), flow's recipes.
    case 'engine':
      engine(132, 150, 58, .55, 1.25, .13 * a)
      sweep(900, 500, 1.05, .05 * a, .7, -.1, .7)
      break
    case 'brake':
      s.burst(out, t, 900, .8, .16, .05 * a, -.1, .02)
      s.note(out, t + .1, 'sine', hz(31), .3, .28 * a)
      s.hits.play(out, t + .1, 'lever', .12 * a, 0, .7)
      break
    case 'slam':
      s.note(out, t, 'sine', hz(36), .7, .3 * a)
      s.burst(out, t, 800, .8, .2, .08 * a)
      s.hits.play(out, t, 'lever', .24 * a, 0, .6)
      break
    case 'plate':
      s.note(out, t, s.glass, hz(69), .22, .08 * a, .3)
      s.note(out, t + .09, s.glass, hz(74), .4, .08 * a, .35)
      break
    case 'deal':
      for (let i = 0; i < 2; i++) s.burst(out, t + i * .07, 900, .8, .06, .05 * a, -.2 + i * .4, .003)
      break
    // A step into or out of a screen, and the cards landing (flow).
    case 'forward': sweep(420, 1100, .26, .075 + .04 * a, .45, -.35, .8); break
    case 'backward': sweep(1000, 400, .24, .065 + .04 * a, -.4, .4, .8); break
    case 'land':
      s.note(out, t, 'sine', hz(40), .16, .2 * a)
      s.hits.play(out, t, 'lever', .1 * a, 0, .82)
      break
    // Focus settles on a door. He passes several of them on the way to the one
    // he wants, so each is one soft touch and never a run of notes.
    case 'door-cup':
      s.note(out, t, s.glass, hz(67), .4, .07)
      break
    case 'door-story':
      s.note(out, t, s.glass, hz(60), .45, .07, 0, .01)
      break
    case 'door-race':
      for (let i = 0; i < 2; i++) s.burst(out, t + i * .08, 700, .8, .08, .07, i ? .3 : -.3, .006)
      break
    case 'door-roam': bleat(); break
    case 'door-garage':
      s.hits.play(out, t, 'lever', .18, -.1, .85)
      s.hits.play(out, t + .08, 'lever', .13, .1, .95)
      break
    case 'door-events':
      s.note(out, t, s.glass, hz(72), .35, .06)
      break
    case 'door-settings':
      s.hits.play(out, t, 'lever', .14, 0, 1.05)
      break
    // A door is chosen: the two notes of something good, higher for the cup and
    // lower for the story, and a rev that pulls away for the other drive doors.
    case 'go-cup':
      for (const [i, note] of [74, 79].entries()) s.note(out, t + i * .09, s.glass, hz(note), i ? .5 : .25, .12, i ? .2 : -.2)
      break
    case 'go-story':
      s.note(out, t, s.glass, hz(62), .3, .12, -.2, .01)
      s.note(out, t + .12, s.glass, hz(67), .55, .12, .2, .01)
      break
    case 'go':
      engine(62, 146, 66, .19, .7, .12)
      s.hits.play(out, t, 'lever', .2, 0, .72)
      break
    // The car's own voice.
    case 'rev': engine(62, 62 + 120 * a, 66, .12 + .1 * a, .45 + .35 * a, .05 + .1 * a); break
    case 'honk':
      s.valley.play(out, t, 'aron', .55)
      break
    case 'launch':
      motor([[0, 60, .05], [.08, 90, .2], [.55, 250, .22], [.9, 200, 0]], 1000)
      s.burst(out, t + .04, 800, .8, .45, .06, -.2, .02)
      s.burst(out, t + .25, 500, .5, .6, .09, -.5, .08)
      break
    case 'return':
      // Home again: a short pull-up, gravel under the tyres and two soft toots.
      motor([[0, 80, 0], [.12, 118, .15], [.62, 72, .11], [1.05, 46, 0]])
      s.burst(out, t + .78, 800, .8, .14, .05, .15, .02)
      s.valley.play(out, t + 1.12, 'halli', .5)
      break
    case 'chips':
      s.note(out, t, 'sine', hz(65 + Math.round(a * 5)), .1, .07, 0, .003)
      break
    // Settings (flow): a tick pitched to the new value, a switch up or down.
    case 'tick':
      s.note(out, t, s.glass, hz(57 + Math.round(a * 15)), .12, .07, 0, .003)
      s.hits.play(out, t, 'lever', .07, 0, .9 + a * .2)
      break
    case 'toggle':
      s.hits.play(out, t, 'lever', .16, 0, a ? 1 : .78)
      s.note(out, t + .05, s.glass, hz(a ? 72 : 67), .18, .06)
      break
  }
}
