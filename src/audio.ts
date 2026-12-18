import { FlightSound } from './flight-sound'
import type { Race } from './race'
import type { Car, Track, TrackFrame } from './types'
import { terrainFor } from './terrain-height'
import { bridge, isDescent } from './descent'
import { onGravel } from './road-kind'
import { DescentTyres, gravelStrip } from './descent-audio'
import { Induction } from './induction'
import { RaceFoley } from './racing-foley'
import { StuntSound } from './stunt-sound'
import { Impacts } from './material-audio'
import { WheelWells, RivalPack, BackupMotor } from './road-acoustics'
import { rainBuffers, RainSound } from './rain-audio'
import { MusicLibrary, type MusicTrack } from './music-library'
import { GameMusic } from './game-music'
import { MusicPlayer, localStream } from './music-player'
import type { StoryPlay } from './story-play'
import type { AtlasId } from './story-atlas'
import { hostCall, storyCall } from './handset'
import { StoryVoice } from './story-voice'
import { defaultMusicFader, impactBus, masterChain, MusicDuck, musicFaderGain, musicLiftDb, warningDuck } from './mix-bus'
import { ImpactKit, impactVoice, setPieceVoice, type ImpactKind, type ImpactMix, type ImpactPosition, type ImpactSurface,
  type SetPieceKind } from './impact-kit'

type Scene = 'menu' | 'tour' | 'race' | 'pause' | 'photo' | 'finish' | 'silent'
const scoreLevel: Record<Scene, number> = {
  menu: 1, tour: .14, race: 1, pause: .32, photo: .08, finish: .74, silent: 0,
}
type UIEvent = 'move' | 'confirm' | 'back' | 'success'
type Voice = OscillatorType | PeriodicWave

const clamp = (x: number) => Math.max(0, Math.min(1, x))
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
const smooth = (param: AudioParam, target: number, t: number, lag = .03) =>
  param.setTargetAtTime(target, t, lag)

// Short-lived voices use absolute audio time, including envelopes and source stops.
// This keeps the beat independent of render frame duration.
class Studio {
  readonly master: GainNode
  readonly music: GainNode
  readonly sfx: GainNode
  readonly roadLevel: GainNode
  readonly booms: GainNode
  readonly impacts: ImpactKit
  // The music fader's lift above its default, in dB. Impacts duck that much deeper.
  musicLift = 0
  private readonly scoreLevel: GainNode
  readonly hits: Impacts
  readonly noise: AudioBuffer
  readonly combustion: Promise<boolean>
  audibleFX = true
  private readonly backing: GainNode
  private readonly impactDuck: MusicDuck
  // Dips every impact, already sounding or not, under an item warning.
  private readonly impactWarning: MusicDuck
  private gravel?: AudioBuffer
  readonly glass: PeriodicWave
  readonly reed: PeriodicWave
  private readonly waves = new Map<Motor, PeriodicWave>()

  constructor(readonly ctx: AudioContext) {
    this.hits=new Impacts(ctx)
    // Unity gain below the limiter threshold. Overlapping start, contact and
    // shift transients meet the limiter and the -1 dBTP ceiling, not a squeeze.
    this.master = this.bus(masterChain(ctx, ctx.destination), 0)
    this.scoreLevel = this.bus(this.master)
    this.backing = this.bus(this.scoreLevel)
    // Impacts duck the music on their own node. The warning dip and the
    // user's fader each keep their own gain, so neither can undo the other.
    const impactLevel = this.bus(this.backing)
    this.impactDuck = new MusicDuck(impactLevel.gain)
    this.music = this.bus(impactLevel, 0)
    this.sfx = this.bus(this.master, 0)
    this.roadLevel = this.bus(this.sfx)
    // Crashes, booms and landings: glued, above the other effects, under the
    // story-voice dip and the user's effects fader.
    const impacts = impactBus(ctx, this.roadLevel)
    this.booms = impacts.input
    this.impactWarning = new MusicDuck(impacts.warning.gain, warningDuck.depthDb)
    this.impacts = new ImpactKit(ctx)
    // Worklet bytes are local in both the desktop bundle and standalone HTML.
    // Menus, music and the oscillator bank stay usable on older WebViews.
    this.combustion = ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined' && import.meta.url
      ? ctx.audioWorklet.addModule(new URL('./engine-worklet.js', import.meta.url).href)
          .then(()=>true,()=>false)
      : Promise.resolve(false)
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    this.glass = this.wave([0, 1, .28, .12, .02, .09, 0, .03, .02])
    this.reed = this.wave([0, 1, .36, .31, .18, .2, .13, .09, .06, .06, .04, .04, .03])
  }

  // Independent of the warning dip and the user's faders. The voice itself
  // goes straight to the effects bus along with the chapter chimes.
  dialogue(speaking: boolean) {
    const t = this.ctx.currentTime, lag = speaking ? .021 : .16
    smooth(this.scoreLevel.gain, speaking ? .23 : 1, t, lag)
    smooth(this.roadLevel.gain, speaking ? .32 : 1, t, lag)
  }

  duck(t:number) {
    if (!this.audibleFX) return
    // A short dip for incoming hazards only. Never write to the music fader
    // itself, so changing the setting during a warning cannot undo a mute.
    const gain=this.backing.gain
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(t)
    else gain.cancelScheduledValues(t)
    smooth(gain,.43,t,.016)
    smooth(gain,1,t+.43,.13)
    // The warning outranks impacts until the bell has rung out, a boom
    // that is already sounding included.
    this.impactWarning.duck(t, warningDuck.depthDb, warningDuck.hold, warningDuck.release)
  }

  // One layered impact, scaled by intensity (0-1), with its music duck.
  // Plays nothing until the kit has finished baking.
  impact(out:AudioNode, t:number, kind:ImpactKind, intensity:number, position:ImpactPosition = {},
         surface:ImpactSurface = 'gravel', mix?:ImpactMix) {
    if (!(intensity > 0)) return false
    const v = impactVoice(kind, intensity, position, surface)
    if (!this.impacts.play(out, t, v.bake, v.gain, v.pan, v.cutoff)) return false
    if (mix?.duck === false) return true
    this.duckMusic(t, v.duckDb, v.hold, Math.min(v.release, mix?.releaseMax ?? Infinity), mix?.ceilingDb)
    return true
  }

  // The rush of air through a loop or off a jump lip, lasting about seconds.
  setPiece(out:AudioNode, t:number, kind:SetPieceKind, seconds:number, strength:number) {
    const v = setPieceVoice(kind, seconds, strength)
    if (!this.impacts.play(out, t, v.bake, v.gain, 0, undefined, v.rate)) return false
    this.duckMusic(t, v.duckDb, v.hold, v.release)
    return true
  }

  // Event ducking: depth in dB by the event's size. Muted effects leave the
  // music alone, as for the warning dip.
  duckMusic(t:number, depthDb:number, hold:number, release:number, ceilingDb = Infinity) {
    if (this.audibleFX && depthDb > 0) this.impactDuck.duck(t, Math.min(ceilingDb, depthDb + this.musicLift), hold, release)
  }

  gravelLoop() {
    if (!this.gravel) {
      const {length, sampleRate} = this.noise
      this.gravel = this.ctx.createBuffer(2, length, sampleRate)
      const source = this.noise.getChannelData(0)
      for (let i = 0; i < 2; i++) {
        gravelStrip(this.gravel.getChannelData(i), source, sampleRate, i * sampleRate)
      }
    }
    return this.gravel
  }

  // One exhaust table per motor, shared across drives.
  engineWave(motor: Motor) {
    let wave = this.waves.get(motor)
    if (!wave) this.waves.set(motor, wave = exhaust(this.ctx, motor))
    return wave
  }

  wave(partials: number[]) {
    return this.ctx.createPeriodicWave(new Float32Array(partials.length), new Float32Array(partials))
  }

  bus(out: AudioNode, gain = 1) {
    const node = new GainNode(this.ctx, {gain})
    node.connect(out)
    return node
  }

  osc(voice: Voice, frequency: number) {
    const node = new OscillatorNode(this.ctx, {frequency})
    if (typeof voice === 'string') node.type = voice as OscillatorType
    else node.setPeriodicWave(voice)
    return node
  }

  private strike(source: AudioScheduledSourceNode, out: AudioNode, t: number, length: number,
                 gain: number, attack: number, pan: number) {
    const env = new GainNode(this.ctx, {gain: 0})
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(gain, t + attack)
    env.gain.exponentialRampToValueAtTime(gain * .004, t + length)
    env.gain.linearRampToValueAtTime(0, t + length + .008)
    source.connect(env)
    if (pan) env.connect(new StereoPannerNode(this.ctx, {pan})).connect(out)
    else env.connect(out)
    if (source instanceof AudioBufferSourceNode) source.start(t, Math.random() * .35)
    else source.start(t)
    source.stop(t + length + .012)
  }

  note(out: AudioNode, t: number, voice: Voice, pitch: number, length: number,
       gain: number, pan = 0, attack = .004, endPitch?: number, glide?:number) {
    if (!(gain > 0)) return
    const source = this.osc(voice, pitch)
    if (endPitch) {
      source.frequency.setValueAtTime(pitch, t)
      source.frequency.exponentialRampToValueAtTime(endPitch, t + (glide ?? Math.min(.09, length * .65)))
    }
    this.strike(source, out, t, length, gain, attack, pan)
  }

  // A held tone: a short rise, a level body and a quick fall, like a horn
  // rather than a plucked string. An end pitch glides over the body.
  hold(out: AudioNode, t: number, voice: Voice, pitch: number, length: number,
       gain: number, attack = .015, release = .06, endPitch?: number) {
    if (!(gain > 0)) return
    const source = this.osc(voice, pitch)
    if (endPitch) {
      source.frequency.setValueAtTime(pitch, t)
      source.frequency.exponentialRampToValueAtTime(endPitch, t + length)
    }
    const env = new GainNode(this.ctx, {gain: 0})
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(gain, t + attack)
    env.gain.setValueAtTime(gain, t + length)
    env.gain.linearRampToValueAtTime(0, t + length + release)
    source.connect(env).connect(out)
    source.start(t)
    source.stop(t + length + release + .01)
  }

  burst(out: AudioNode, t: number, pitch: number, q: number, length: number, gain: number,
        pan = 0, attack = .002) {
    if (!(gain > 0)) return
    const filter = new BiquadFilterNode(this.ctx, {type: 'bandpass', frequency: pitch, Q: q})
    filter.connect(out)
    const src = new AudioBufferSourceNode(this.ctx, {
      buffer: this.noise, playbackRate: .9 + Math.random() * .2,
    })
    const side = pan ? new StereoPannerNode(this.ctx, {pan}) : null
    if (side) side.connect(filter)
    this.strike(src, side ?? filter, t, length, gain, attack, 0)
  }
}

export type StuntStudio = Pick<Studio,'ctx'|'noise'|'bus'|'hits'|'note'|'burst'|'duckMusic'>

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

class Score {
  private readonly volume: GainNode
  private readonly keys: GainNode
  private readonly step: number
  private timer: number
  private next: number
  private tick = 0

  constructor(private readonly studio: Studio, readonly driving: boolean) {
    const {ctx, music} = studio
    this.step = 15 / (driving ? 148 : 102)
    this.volume = studio.bus(music, 0)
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

// Each voice models one four-stroke cycle. The phase and strength of each
// exhaust pulse affect the harmonic mix, especially on the uneven headers.
type Motor = {
  pulses: number[], color: number, rate: number
  // Idle rpm, pipe tuning, mechanical presence and repeatable firing jitter.
  idle: number, pipe: number, rasp: number, seed: number
}
const motors: Record<Car['id'], Motor> = {
  // A light, fast rally triple and a low six with a long exhaust.
  lundi:    {pulses: [0,.338,.664], color: 1.32, rate: 1.19, idle: 1090, pipe: 1.21, rasp: 1.17, seed: 613},
  toggi:    {pulses: [0,.161,.331,.504,.669,.836], color: 1.06, rate: .61, idle: 692, pipe: .63, rasp: 1.12, seed: 757},
  motorbike: {pulses: [0,.375,.625,.75], color: 1.63, rate: 1.64, idle: 1370, pipe: 1.39, rasp: 1.59, seed: 887},
  cx30:     {pulses: [0,.25,.502,.748], color: .85, rate: 1, idle: 870, pipe: 0.95, rasp: 0.97, seed: 117},
  volvo:    {pulses: [0,.264,.503,.767], color: .89, rate: .92, idle: 820, pipe: 0.8, rasp: 0.83, seed: 729},
  massey:   {pulses: [0,.326,.679], color: 1.55, rate: .41, idle: 695, pipe: 0.68, rasp: 1.27, seed: 401},
  'massey-rally': {pulses: [0,.343,.665], color: 1.73, rate: .48, idle: 785, pipe: 0.86, rasp: 1.62, seed: 420},
  'massey-rod':   {pulses: [0,.216,.49,.752], color: 1.52, rate: .55, idle: 750, pipe: 0.73, rasp: 1.57, seed: 423},
  'massey-super': {pulses: [0,.253,.51,.748], color: 1.8, rate: .62, idle: 848, pipe: 0.96, rasp: 1.44, seed: 488},
  'massey-max':   {pulses: [0,.174,.334,.502,.663,.825], color: 1.85, rate: .54, idle: 805, pipe: 0.7, rasp: 1.21, seed: 469},
  lancer:   {pulses: [0,.242,.505,.744], color: 1.35, rate: 1.03, idle: 1040, pipe: 1.17, rasp: 1.39, seed: 934},
  legacy01: {pulses: [0,.205,.5,.705], color: 1.18, rate: .96, idle: 890, pipe: 0.79, rasp: 1.33, seed: 503},
  legacy03: {pulses: [0,.216,.5,.716], color: 1.05, rate: .897, idle: 862, pipe: 0.9, rasp: 1.23, seed: 510},
  corolla:  {pulses: [0,.249,.498,.75], color: 1.21, rate: 1.08, idle: 981, pipe: 1.26, rasp: 1.19, seed: 695},
  rover:    {pulses: [0,.255,.504,.759], color: 1.27, rate: .77, idle: 741, pipe: 0.69, rasp: 1.11, seed: 88},
  cx3:      {pulses: [0,.254,.501,.749], color: .94, rate: 1.116, idle: 921, pipe: 1.075, rasp: .94, seed: 611},
}

// Keep the same firing order in the film, Web Audio fallback and nearby cars.
export function engineSpec(id: Car['id']) { return motors[id] }

function exhaust(ctx: AudioContext, motor: Motor) {
  const real = new Float32Array(129), imag = new Float32Array(129)
  for (let h = 1; h < real.length; h++) {
    for (let i = 0; i < motor.pulses.length; i++) {
      const phase = motor.pulses[i] * Math.PI * 2 * h
      const weight = (1 - .085 * i) / (1 + (h / (7 * motor.color)) ** 1.3)
      real[h] += Math.cos(phase) * weight
      imag[h] += Math.sin(phase) * weight
    }
  }
  return ctx.createPeriodicWave(real, imag)
}

// The field recording is synthesized from independent bands of the shared noise
// buffer. Different offsets and playback rates keep the stereo field diffuse.
class Landscape {
  private readonly bus: GainNode
  private readonly sources: AudioBufferSourceNode[] = []
  private readonly grass: GainNode
  private readonly breeze: GainNode
  private readonly breakers: GainNode
  private readonly foam: GainNode
  private readonly water: GainNode
  private readonly spray: GainNode
  private readonly sea: StereoPannerNode
  private readonly current?: StereoPannerNode
  private land: ReturnType<typeof terrainFor>
  private frame?: TrackFrame
  private nextSample = 0
  private nextBird: number
  private nextRustle = 0

  constructor(private readonly s: Studio, track: Track, onCourse = true) {
    // Reuse the terrain already loaded by the scene, including its exact tide line.
    this.land = terrainFor(track)
    this.bus = s.bus(s.sfx, 0)
    this.nextBird = s.ctx.currentTime + 3 + Math.random() * 6
    this.sea = new StereoPannerNode(s.ctx)
    this.sea.connect(this.bus)
    const layer = (pitch: number, q: number, pan: number, out: AudioNode = this.bus) => {
      const src = new AudioBufferSourceNode(s.ctx, {
        buffer: s.noise, loop: true, playbackRate: .78 + Math.random() * .22,
      })
      this.sources.push(src)
      const side = new StereoPannerNode(s.ctx, {pan})
      side.connect(out)
      const gain = s.bus(side, 0)
      const filter = new BiquadFilterNode(s.ctx, {type: 'bandpass', frequency: pitch, Q: q})
      src.connect(filter).connect(gain)
      src.start(s.ctx.currentTime, Math.random() * 2)
      return gain
    }
    this.breeze = layer(255, .84, -.42)
    this.grass = layer(3040, .65, .46)
    this.breakers = layer(154, .63, -.2, this.sea)
    this.foam = layer(1360, .51, .24, this.sea)
    if (onCourse && isDescent(track)) {
      this.current = new StereoPannerNode(s.ctx)
      this.current.connect(this.bus)
    }
    this.water = layer(620, .66, .38, this.current)
    this.spray = layer(3670, .66, -.43, this.current)
  }

  mode(scene: Scene) {
    smooth(this.bus.gain, scene === 'photo' || scene === 'tour' ? 1 : scene === 'race' ? .42 : 0,
      this.s.ctx.currentTime, .13)
  }

  stop() {
    const t = this.s.ctx.currentTime
    smooth(this.bus.gain, 0, t, .04)
    for (const source of this.sources) source.stop(t + .4)
  }

  // A two-part rising whistle with a softer, longer descending response.
  private shorebird(t: number, proximity: number) {
    const pan = Math.random() * 1.3 - .65
    const f = 1430 + Math.random() * 390
    const v = .025 * proximity
    for (let i = 0; i < 2; ++i) {
      const start = t + i * (.28 + Math.random() * .08)
      this.s.note(this.bus, start, this.s.glass, .76 * f, .26, v, pan, .047, f)
      this.s.note(this.bus, start + .068, 'sine', f, .35 + i * .19,
        v * .74, pan, .032, f * (i ? .7 : .9))
    }
  }

  drive(race: Race) {
    const t = this.s.ctx.currentTime
    if (t < this.nextSample) return
    this.frame = race.track.at(race.player.distance, this.frame)
    const {position, right} = this.frame
    const {x, z} = position.addScaledVector(right, race.player.lateral)
    this.sample(t, x, z, right.z, false, race.player.distance)
  }

  tour(track: Track, x: number, z: number, rightZ: number) {
    const t = this.s.ctx.currentTime
    // Reuse all six loops across cuts. Changing terrain only retargets
    // the envelopes, so the surf and stream fade over one another.
    if (this.land.track !== track) this.land = terrainFor(track)
    else if (t < this.nextSample) return
    this.sample(t, x, z, rightZ, true)
  }

  private sample(t: number, x: number, z: number, rightZ: number, tour: boolean, distance = 0) {
    this.nextSample = t + .075
    const coast = clamp(1 - (z - this.land.shoreline(x) - 70) / 485) ** 2
    // A high camera hears a broader section of rapids. Exposed high
    // ground has stronger gusts and less close grass noise.
    const gap = this.land.riverDistance(x, z)
    let river = clamp(1 - (gap - 7) / (tour ? 90 : this.current ? 74 : 59)) ** 2
    let exposed = tour ? clamp((this.land.height(x, z) - 45) / 70) : 0
    if (this.current && this.frame) {
      exposed = clamp((this.frame.position.y - 66) / 260)
      if (river > 0) {
        // Sample the channel on both sides of the car. At the bridge,
        // Áin moves from the left of the car to the right.
        const dx = 4 * this.frame.right.x, dz = 4 * rightZ
        const left = this.land.riverDistance(x - dx, z - dz)
        const right = this.land.riverDistance(x + dx, z + dz)
        smooth(this.current.pan, .68 * (left - right) / 8, t, .10)
        river *= 1 + .85 * clamp(1 - Math.abs(distance - bridge) / 65)
      }
    }
    const phase = t + this.land.track.seed
    const gust = .5 + .25 * Math.sin(.73 * phase) + .25 * Math.sin(1.19 * phase)
    const swell = .5 + .5 * Math.sin(.97 * t + .67 * Math.sin(.041 * x))
    smooth(this.breeze.gain, (.075 + .14 * gust) * (1 + 1.7 * exposed), t, .35)
    smooth(this.grass.gain, (.016 + .045 * gust ** 2) * (1 - .76 * exposed), t, .17)
    smooth(this.sea.pan, -.58 * rightZ, t, .3)
    smooth(this.breakers.gain, coast * (.18 + .29 * swell), t, .16)
    smooth(this.foam.gain, coast * (.044 + .16 * swell ** 3), t, .44)
    smooth(this.water.gain, river * (.22 + .04 * Math.sin(3.2 * phase)), t, .08)
    smooth(this.spray.gain, river * (.084 + .022 * Math.sin(5.7 * phase)), t, .12)
    if (exposed < .6 && t > this.nextRustle) {
      this.nextRustle = t + .45 + Math.random() * 1.9
      this.s.burst(this.bus, t, 4400, 1.1, .62, .04 * gust, Math.random() * 1.5 - .75, .16)
    }
    if (coast > .22 && t > this.nextBird) {
      this.shorebird(t, coast)
      this.nextBird = t + 13 + Math.random() * 18
    }
  }
}

class Road {
  private readonly landscape: Landscape
  private readonly sources: AudioScheduledSourceNode[] = []
  readonly bus: GainNode
  // Impacts in this race. Faded with the race bus on pause, photo and exit.
  readonly booms: GainNode
  readonly surface: ImpactSurface
  private readonly motor: Motor
  private readonly induction?: Induction
  private readonly pipe: BiquadFilterNode
  private readonly power: GainNode
  private readonly engine: OscillatorNode
  private readonly intake: OscillatorNode
  private readonly air: GainNode
  private readonly hiss: GainNode
  private readonly spool: OscillatorNode
  private readonly skid: GainNode
  private readonly squeal: BiquadFilterNode
  private readonly pack: RivalPack
  private readonly wells: WheelWells
  private readonly cues: RaceFoley
  private readonly stunts?: StuntSound
  private playStunts = false
  private readonly waveLevel: GainNode
  private readonly physical: GainNode
  private dsp?: {node:AudioWorkletNode,rpm:AudioParam,pedal:AudioParam,cut:AudioParam,boost:AudioParam,on:AudioParam}
  private backup?: BackupMotor
  private stopped=false
  private driving=false
  private readonly rivalLevel: GainNode
  private readonly wind: GainNode
  private readonly gravel?: { tyres: DescentTyres, gain: AudioParam, rate: AudioParam, pan: AudioParam }
  private load = 0

  constructor(private readonly studio: Studio, readonly race: Race, onCourse = true,
              private wet = false, private winter = false) {
    const s = studio, {ctx} = s
    this.landscape = new Landscape(studio, race.track, onCourse)
    this.bus = s.bus(s.roadLevel, 0)
    this.booms = s.bus(s.booms, 0)
    this.surface = onGravel(race.track) ? 'gravel' : 'runway'
    const impact = (t:number, kind:ImpactKind, intensity:number, pan:number) =>
      s.impact(this.booms, t, kind, intensity, {pan}, this.surface)
    // Keep rapid high-priority cues in front of engines, rivals and gravel,
    // even at full load. Bearings and tails stay on the main race bus.
    const bed=s.bus(this.bus)
    const motor = this.motor = motors[race.player.car.id]
    this.cues=new RaceFoley(s,this.bus,race,onGravel(race.track),wet,winter,bed.gain,motor,impact)
    if (onCourse) this.stunts = StuntSound.for(s,bed,race.track,{
      impact:(t,kind,intensity)=>s.impact(this.booms,t,kind,intensity,{},this.surface),
      setPiece:(t,kind,seconds,strength)=>s.setPiece(this.booms,t,kind,seconds,strength),
    })
    this.wells=new WheelWells(s,bed,winter?'snow':wet?'wet':onGravel(race.track)?'gravel':'runway')
    // Short, dark returns from different slopes. Feed only the effects bus,
    // downstream of the race fader. No feedback, tails end in 100 ms.
    for (const [delay,side,gain] of [[.047,-.71,.116],[.093,.68,.078]]) {
      const echo=new DelayNode(ctx,{delayTime:delay})
      const wall=new BiquadFilterNode(ctx,{frequency:1420})
      const pan=new StereoPannerNode(ctx,{pan:side})
      this.bus.connect(echo).connect(wall).connect(pan).connect(s.bus(s.roadLevel,gain))
    }
    this.induction = Induction.for(race)
    // The diesel's first boost schedules a casing knock. Synthesize it
    // once during engine setup, before the driver opens the bottle.
    if(this.induction) s.hits.prepare('panel')
    const cycle = Math.max(750, race.rpm) * motor.rate / 120
    this.waveLevel=s.bus(bed,1)
    this.physical=s.bus(bed,0)
    this.power = s.bus(this.waveLevel, .16)
    this.pipe = new BiquadFilterNode(ctx, {type: 'lowpass', frequency: 540, Q: 1})
    this.pipe.connect(this.power)
    this.engine = s.osc(s.engineWave(motor), cycle)
    this.engine.connect(this.pipe)
    this.intake = s.osc(s.reed, cycle * motor.pulses.length * 1.007)
    this.intake.connect(s.bus(this.pipe, .32))

    // A shared random stream drives combustion flutter, intake and road noise.
    const noise = new AudioBufferSourceNode(ctx, {buffer: s.noise, loop: true})
    const band = (frequency: number, Q: number) => {
      const filter = new BiquadFilterNode(ctx, {type: 'bandpass', frequency, Q})
      noise.connect(filter)
      return filter
    }
    const flutter = new GainNode(ctx, {gain: 1800})
    band(23, .66).connect(flutter).connect(this.engine.detune)
    flutter.connect(this.intake.detune)
    this.air = s.bus(bed, 0)
    // Gate mechanical noise on each exhaust pulse. Diesel idle should chug
    // through small speakers even when the fundamental is below their range.
    const combustion = s.bus(this.air, .66)
    band(490 * motor.color, .83).connect(combustion)
    const rattle = new GainNode(ctx, {gain: motor.rate < .7 ? 3.5 : 1.25})
    this.engine.connect(rattle).connect(combustion.gain)
    this.wind = s.bus(bed, 0)
    band(1050, .61).connect(this.wind)
    band(150, .85).connect(this.wind)
    this.skid = s.bus(bed, 0)
    this.squeal = band(1070, 9.5)
    this.squeal.connect(this.skid)
    band(2430, 1.4).connect(s.bus(this.skid, .24))
    const voice = this.induction?.voice
    const outlet = voice ? new StereoPannerNode(ctx, {pan: voice.side}) : bed
    if (voice) outlet.connect(bed)
    this.hiss = s.bus(outlet, 0)
    band(voice ? voice.whistle * 2.55 : 3900, .7).connect(this.hiss)
    this.spool = s.osc('sine', 650)
    this.spool.connect(s.bus(this.hiss, .09))

    this.rivalLevel = s.bus(bed)
    this.pack=new RivalPack(s,this.rivalLevel,race.racers.length-1,car=>{
      const profile=motors[car.id]
      return {wave:s.engineWave(profile),rate:profile.rate,idle:profile.idle,pipe:profile.pipe}
    })
    this.sources.push(noise, this.engine, this.intake, this.spool)
    void studio.combustion.then(ready=>{
      if(!this.stopped) this.startEngine(ready)
    })
    if (onGravel(race.track)) {
      const strip = new AudioBufferSourceNode(ctx, {buffer: s.gravelLoop(), loop: true})
      const side = new StereoPannerNode(ctx)
      const level = s.bus(bed, 0)
      strip.connect(side).connect(level)
      this.sources.push(strip)
      const tyres = new DescentTyres(race.player.car, (when, force, rear) => {
        // Each tyre pair strikes twice. A sharp edge over a low body
        // resonance makes both seams audible even on small speakers.
        const side=rear?.12:-.12
        s.burst(this.bus, when, rear ? 445 : 570, .78, .09, .8 * force, side)
        s.burst(this.bus, when+.003, rear ? 1380 : 1660, 1.8, .105, .94 * force, side)
        s.note(this.bus, when, 'sine', rear ? 107 : 129, .164, .796 * force, 0, .003, 58)
        s.note(this.bus, when+.005, 'triangle', rear ? 364 : 417, .125, .471 * force, side, .003, 202)
      }, onCourse && isDescent(race.track))
      this.gravel = {tyres, gain: level.gain, rate: strip.playbackRate, pan: side.pan}
    }
    for (const source of this.sources) source.start()
  }

  private startEngine(ready:boolean) {
    const {ctx}=this.studio
    if(!ready) return this.startBackup()
    try {
      const node=new AudioWorkletNode(ctx,'sandur-engine',{
        numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],
        processorOptions:this.motor,
        parameterData:{rpm:this.race.rpm,pedal:this.race.throttle,on:Number(this.driving)},
      })
      const params=node.parameters
      node.connect(this.physical)
      this.dsp={node,rpm:params.get('rpm')!,pedal:params.get('pedal')!,
        cut:params.get('cut')!,boost:params.get('boost')!,on:params.get('on')!}
      node.onprocessorerror=()=>{
        if(this.stopped)return
        node.disconnect()
        this.dsp=undefined
        this.startBackup()
      }
      smooth(this.waveLevel.gain,0,ctx.currentTime,.014)
      smooth(this.physical.gain,this.trim,ctx.currentTime,.014)
    } catch {
      this.startBackup()
    }
  }

  private get trim() {
    return this.motor.rate<.5 ? 1.06 : this.motor.rate>1.4 ? .68 : .86
  }

  private startBackup() {
    const s=this.studio, t=s.ctx.currentTime
    try {
      this.backup=new BackupMotor(s,this.physical,this.motor)
      this.backup.update(t,clamp((this.race.rpm-900)/6300),this.load,this.cues.cut)
      smooth(this.waveLevel.gain,.039,t,.023)
      smooth(this.physical.gain,this.trim,t,.017)
    } catch {
      // The light oscillator layer remains usable during context shutdown
      // and on older hosts that cannot construct a stereo sample bank.
      smooth(this.waveLevel.gain,1,t,.019)
    }
  }

  stop() {
    this.stopped=true
    this.landscape.stop()
    const t = this.studio.ctx.currentTime
    smooth(this.bus.gain, 0, t, .027)
    smooth(this.booms.gain, 0, t, .027)
    this.studio.impacts.silence(t)
    for (const source of this.sources) source.stop(t + .25)
    this.pack.stop(t+.25)
    this.wells.stop(t+.25)
    this.stunts?.stop(t)
    this.backup?.stop(t+.25)
    if(this.dsp) {
      this.dsp.node.onprocessorerror=null
      this.dsp.on.cancelScheduledValues(t).setValueAtTime(-1,t+.22)
    }
  }

  mode(scene: Scene, audible: boolean) {
    this.driving=scene==='race'
    this.playStunts = this.driving && audible
    if (!this.playStunts) this.stunts?.reset(this.studio.ctx.currentTime)
    if(this.dsp){
      const t=this.studio.ctx.currentTime
      this.dsp.on.cancelScheduledValues(t).setValueAtTime(this.driving?1:0,t+(this.driving?0:.23))
    }
    this.landscape.mode(scene)
    smooth(this.bus.gain, scene === 'race' ? 1 : 0, this.studio.ctx.currentTime, .04)
    smooth(this.booms.gain, scene === 'race' ? 1 : 0, this.studio.ctx.currentTime, .04)
    // A paused, photographed or finished race keeps no impact tails to resume into.
    if (scene !== 'race') this.studio.impacts.silence(this.studio.ctx.currentTime)
  }

  private diesel(t: number, dt: number, intake: Induction, revs: number) {
    const {studio: s, race, bus} = this
    const {speed} = race.player
    const boost = race.player.boost || this.cues.flowing
    intake.update(race, dt, this.cues.bottleOpen)
    const {voice, pressure, cut, kick, shift, vent} = intake
    const {knock, side, whistle, taps} = voice
    // A brief torque interruption lets the next ratio bite. The compressor
    // keeps spinning across that dip instead of tracking the gearbox.
    const load = this.load * (1 - .87 * cut)
    smooth(this.power.gain, (.19 + revs * .075 + load * .15) * (1 - .32 * cut), t, .017)
    smooth(this.pipe.frequency, (430 + 680 * revs + 1110 * load) * this.motor.color, t, .022)
    smooth(this.air.gain, (.022 + load * .060 + revs * .028), t)
    // Match the onset to this build and preserve headroom beyond its top
    // speed so the last burst of boost still changes the rushing air.
    const pace = Math.min(1.22, Math.abs(speed) * 3.6 / race.player.car.topSpeed)
    smooth(this.wind.gain, .091 * pace ** 1.42, t, .12)
    smooth(this.hiss.gain, (.064 * pressure + (boost ? .067 : 0)) * (1 - .54 * cut), t, .047)
    smooth(this.spool.frequency, whistle * (.51 + .69 * pressure + (boost ? .16 : 0)), t, .085)
    // The higher compressor voices overlap the tyre spray. Keep their
    // returning selector and release audible without raising steady hiss.
    const masked=this.wet && whistle>800
    if (shift) {
      this.cues.transmission(t)
      const trim=masked && shift<0 ? 1.28 : 1
      s.hits.play(bus,t,'lever',.542*trim,-side,.71)
      s.burst(bus, t, knock * 6.3, .86, .128, .39*trim, -side)
      s.note(bus, t + .019, 'triangle', shift > 0 ? knock : knock * .6, .155,
        (.237 + .10 * pressure)*trim, side, .003, shift > 0 ? knock * .42 : knock * 1.16)
      s.burst(bus,t+.029,3140,.97,.112,(shift>0?.312:.411)*(this.wet?1.13:1)*trim,side,.004)
      s.note(bus,t+.042,'triangle',knock*9,.109,.184*trim,-side,.003,knock*5,.031)
    }
    if (kick) {
      // The admission valve opens on the bottle detent. Compressor
      // torque arrives afterwards as a lower, double casing knock.
      const catchAt=t+.103+.24*voice.rise
      s.burst(bus, t, whistle * 1.18, .78, .47, .28, side, .023)
      s.note(bus,catchAt,'triangle',knock*2.27,.318,.501,-.5*side,.007,knock*.98,.107)
      s.hits.play(bus,catchAt+.023,'panel',.39,side,1.21)
      s.burst(bus,catchAt+.048,whistle*3.41,.88,.179,.42,side,.013)
    }
    if (!vent) return
    if(vent>.4)this.cues.transmission(t,true)
    const relief=vent*(masked?1.50:this.wet?1.36:1)
    // Let the release valve click through the road bed, then breathe out in
    // short pulses. Pressure controls the whole burst, including the latch.
    s.hits.play(bus,t,'lever',.31*vent,side,1.14)
    s.note(bus,t+.008,'triangle',whistle*.91,.245,.382*relief,side,.009,knock*2.1,.102)
    s.note(bus,t+.056,'sine',whistle*2.67,.281,.275*relief,-side,.021,whistle*1.19,.134)
    // One noise voice, with irregularly spaced, diminishing pressure pulses
    // and a falling resonant band. No repeating timers or feedback paths.
    const ctx = s.ctx, interval = .044 + voice.rise * .10
    const length = interval * (taps + 1)
    const outlet = new StereoPannerNode(ctx, {pan: side})
    const env = s.bus(outlet, 0)
    const filter = new BiquadFilterNode(ctx, {type: 'bandpass', frequency: 1.2 * whistle, Q: .82})
    const noise = new AudioBufferSourceNode(ctx, {buffer: s.noise})
    noise.connect(filter).connect(env)
    outlet.connect(bus)
    filter.frequency.setValueAtTime(whistle * (2 + vent), t)
    filter.frequency.exponentialRampToValueAtTime(whistle * .82, t + length)
    outlet.pan.setValueAtTime(side, t)
    outlet.pan.linearRampToValueAtTime(-side * 1.7, t + length)
    env.gain.setValueAtTime(0, t)
    let hit = t
    for (let i = 0; i < taps; ++i) {
      const level = relief * 1.36 * .67 ** i
      env.gain.linearRampToValueAtTime(level, hit + .008)
      env.gain.exponentialRampToValueAtTime(level * .18, hit + .91 * interval)
      hit += interval * (1 + i * .12)
    }
    env.gain.linearRampToValueAtTime(0, t + length)
    noise.start(t, .2 + .54 * vent)
    noise.stop(t + length + .01)
  }

  update(dt: number, photo: boolean) {
    this.landscape.drive(this.race)
    if (photo) return
    const {race, studio: s, motor, bus} = this
    const t = s.ctx.currentTime, p = race.player
    const speed = clamp(Math.abs(p.speed) / 57)
    const x = clamp((race.rpm - 900) / 6300)
    const cycle = Math.max(750, race.rpm) * motor.rate / 120
    const stunt = this.playStunts ? this.stunts?.update(p,dt,t) : undefined
    this.cues.update(t,dt,stunt?.airborne)
    this.load += (race.throttle - this.load) * (1 - Math.exp(-dt * 16))
    if (this.induction) this.diesel(t,dt,this.induction,x)
    const cut=this.induction?.cut ?? this.cues.cut
    const boost=p.boost || this.cues.flowing
    if(this.dsp) {
      this.dsp.rpm.setValueAtTime(race.rpm,t)
      this.dsp.pedal.setValueAtTime(race.throttle,t)
      this.dsp.cut.setValueAtTime(cut,t)
      this.dsp.boost.setValueAtTime(Number(boost),t)
    }
    this.backup?.update(t,x,this.load,cut,boost)
    smooth(this.engine.frequency, cycle, t)
    smooth(this.intake.frequency, cycle * motor.pulses.length * 1.007, t, .038)
    if (!this.induction) {
      smooth(this.power.gain, (.19 + x * .075 + this.load * .15), t)
      smooth(this.pipe.frequency, (470 + 730 * x + 1080 * this.load) * motor.color, t)
      smooth(this.air.gain, (.031 + this.load * .07 + x * .044), t)
      smooth(this.wind.gain, .108 * speed ** 1.45, t, .12)
      smooth(this.hiss.gain, boost ? .099 : 0, t, .075)
      smooth(this.spool.frequency, 490 + speed * 660, t, .2)
    }
    let skid = race.drifting ? .5 + .42 * speed : p.brake ? speed * .24 : 0
    // Stone spray stops as the wheels clear the track. Keep the loop
    // running so the gravel returns smoothly when both axles touch down.
    const lift=stunt?.airborne ? 1 : Math.min(1, (race.hop||0)*3)
    const contact=(1-lift)*(1-.78*(stunt?.water ?? 0))
    if (this.gravel) {
      const {tyres, gain, rate, pan} = this.gravel
      tyres.update(p, race.drifting, dt, t)
      smooth(gain, contact*tyres.gain*(this.winter?.27:this.wet?.50:.67)*(1-.64*(race.grass||0)), t, .018)
      smooth(rate, tyres.rate, t, .045)
      smooth(pan, tyres.pan, t, .055)
      // On the loose road the tread scrubs and throws stones. A harder
      // tyre squeal only returns as the axles reach the surfaced deck.
      skid *= .14 + .86 * tyres.deck
    }
    this.wells.update(t,speed*contact,skid,race.grass||0)
    const charge=race.driftCharge||0
    const bell=t<this.cues.softenTyresUntil
    const scrub=skid*contact*(this.winter?.28:this.wet?.7:1)*(1+.45*charge)
    // A wider tyre resonance spreads the old narrow whistle. Reduce its
    // drive to compensate for the added bandwidth on sustained slides.
    smooth(this.skid.gain, .64*scrub*(bell?.43:1), t, bell?.014:.048)
    smooth(this.squeal.frequency, 755+410*speed+220*Math.abs(p.steer)+580*charge+58*Math.sin(32*t),t)
    this.pack.update(race,t)
  }
}

// One pitch per open flower, in road order. The right pair plays G–B,
// the left A–D. A seek across multiple wheels never plays a chord.
const gardenNotes:Record<number,number> = {1:783.99, 2:880, 4:987.77, 8:1174.66}

export class Soundtrack {
  readonly library = new MusicLibrary()
  private readonly playlist = new GameMusic(this.library)
  private player?: MusicPlayer
  private songLevel?: GainNode
  private lastSong?: MusicTrack
  private readonly listeners = new Set<() => void>()
  private studio?: Studio
  private aircraft?: FlightSound
  private voice?: StoryVoice
  private guide?: StoryVoice
  private road?: Road
  private openedFlowers = 0
  private scenery?: Landscape
  private raining = false
  private winter = false
  private drops?: ReturnType<typeof rainBuffers>
  private rain?: RainSound
  private score?: Score
  private scene: Scene = 'menu'
  private master = .8
  private music = defaultMusicFader
  private sfx = .85

  private get driving() {
    return this.scene === 'race' || this.scene === 'pause' || this.scene === 'photo'
  }
  private get musicChannel() {
    if (this.scene === 'silent' || !this.master || !this.music) return
    return this.driving ? 'race' : 'menu'
  }
  get canSkipSong() {
    const channel = this.musicChannel
    return channel !== undefined && this.playlist.tracks.some(t => t.place === channel || t.place === 'both')
  }
  // Whatever the current scene, so a window hidden at launch still knows.
  get hasMenuSong() {
    return this.playlist.tracks.some(t => t.place === 'menu' || t.place === 'both')
  }
  get gamePlaylist() { return this.playlist.enabled }
  get gamePlaylistSaved() { return this.playlist.saved }
  toggleGamePlaylist() {
    this.playlist.enabled = !this.playlist.enabled
    this.player?.refresh()
  }
  get nowPlaying() { return this.player?.nowPlaying }
  nextSong() { this.player?.next() }
  refreshMusic() { this.player?.refresh() }
  onSongChange(listener: () => void) {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  unlock() {
    if (typeof AudioContext === 'undefined') return
    if (!this.studio) {
      const s = this.studio = new Studio(new AudioContext({latencyHint: 'interactive'}))
      const speech = () => new StoryVoice(s.ctx, s.sfx, speaking => s.dialogue(speaking))
      this.voice = speech()
      this.guide = speech()
      this.songLevel = s.bus(s.music, 0)
      this.player = new MusicPlayer(this.playlist, localStream(s.ctx, this.songLevel), () => this.mixScore())
      this.mix()
    }
    const ctx = this.studio.ctx
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    if (typeof navigator === 'undefined' || !navigator.userActivation || navigator.userActivation.isActive)
      this.player?.unlock()
  }

  settings(master: number, music: number, sfx: number) {
    this.master = clamp(master)
    this.music = clamp(music)
    this.sfx = clamp(sfx)
    this.mix()
  }

  flightMotor(kind:'heli'|'plane'|'haywing') {
    return (dt:number,speed:number,power:number,_slide:boolean,_impact:number,boost:boolean)=>{
      const s=this.studio
      if(!s || this.scene!=='race' || !this.master || !this.sfx)return
      this.aircraft??=new FlightSound(s.ctx,s.roadLevel,kind)
      this.aircraft.update(dt,speed,power,boost)
    }
  }

  storyLine(play?: StoryPlay, onEnd?: () => void) {
    this.voice?.line(play, onEnd, play && storyCall(play))
  }

  storyHost(id?: AtlasId, index = 0, onEnd?: () => void) {
    this.voice?.host(id, index, onEnd, id && hostCall(id,'intro',index))
  }

  storyActivity(id: AtlasId, phase: string, index: number) {
    this.voice?.activity(id, phase, index, hostCall(id,phase,index))
  }

  get transmitting() { return this.voice?.transmitting ?? false }

  storyPin(id?: AtlasId) {
    if (!id || this.scene === 'menu') this.guide?.pin(id)
  }

  chime(frequency:number, voice:'bell'|'flute'='bell') {
    const s=this.studio
    if(!s || !this.master || !this.sfx || this.scene!=='race' || !Number.isFinite(frequency)) return
    const t=s.ctx.currentTime, hz=Math.max(90,Math.min(1800,frequency))
    if (voice==='flute') {
      if (!this.road) return
      // A soft breath into the same three partials. The race fader
      // takes the tail with it on pause, photo mode or a restart.
      const out=this.road.bus
      s.note(out,t,'sine',hz*.986,.39,.17,0,.023,hz,.031)
      s.note(out,t,'sine',hz*2.005,.21,.031,0,.018,hz*2)
      s.note(out,t,'sine',hz*3.01,.17,.044,0,.012,hz*3)
      return
    }
    s.note(s.sfx,t,'sine',hz,.54,.25,0,.008,hz)
    s.note(s.sfx,t,'sine',hz*2.005,.28,.08,.08,.004,hz*2)
    s.note(s.sfx,t,'sine',hz*3.01,.12,.045,-.08,.003,hz*3)
  }

  // The Saga's Kvitta: each vehicle's horn, the radio's double-beep over a
  // call, and a ewe answering. Held notes on the effects bus, each about as
  // loud as the chime (momentary loudness), so a honk is heard over the score.
  horn(voice:import('./story-horn').HornVoice) {
    const s=this.studio
    if(!s || !this.master || !this.sfx || this.scene!=='race') return
    const t=s.ctx.currentTime, out=s.sfx
    if(voice==='radio') {
      for(const at of [0,.15])s.hold(out,t+at,'sine',1175,.09,.122,.005,.02)
      return
    }
    if(voice==='bleat') {
      // Meh-eh-eh: three falling syllables a moment after the horn.
      for(const [i,at] of [.22,.34,.46].entries())
        s.hold(out,t+at,'triangle',520-i*28,.09,.14,.012,.025,470-i*30)
      return
    }
    // Two tones a third apart, like a real horn. Bike and aircraft beep twice.
    const [low,high,length,wave,gain,attack,release,beeps]=({
      car:[392,494,.35,'square',.06,.015,.06,[0]], tractor:[196,247,.42,'sawtooth',.104,.03,.08,[0]],
      rover:[311,392,.38,'square',.06,.015,.06,[0]], bike:[587,740,.16,'square',.06,.01,.04,[0,.23]],
      aircraft:[659,880,.15,'triangle',.097,.01,.04,[0,.22]],
    } as const)[voice]
    for(const at of beeps) {
      s.hold(out,t+at,wave,low,length,gain,attack,release)
      s.hold(out,t+at,wave,high,length,gain*.85,attack,release)
    }
  }

  // Reuse the effects bus and its mute, pause and master controls. A short
  // envelope per hit keeps the voices independent of render frame timing.
  trick(kind:import('./field').Trick | 'out', level:number, pan:number) {
    const s=this.studio
    if (!s || !this.master || !this.sfx || this.scene!=='race') return
    const t=s.ctx.currentTime, out=s.sfx
    if(kind===0) {
      s.hits.play(out,t,'cog',level*.36,pan)
      for(let i=0;i<3;i++) s.note(out,t+i*.052,'sine',245+i*67,.14,.13*level,pan,.007,925-i*95)
      s.burst(out,t+.15,2700,.75,.24,.17*level,pan)
    } else if(kind===1) {
      s.hits.play(out,t,'tyre',level*.58,pan)
      s.hits.play(out,t+.164,'tyre',level*.25,pan,.8)
      s.burst(out,t,840,.6,.31,.36*level,pan)
      for(const delay of [0,.17,.32]) s.note(out,t+delay,'triangle',132-delay*110,.2,.27*level,pan,.005,51)
    } else if(kind===2) {
      s.hits.play(out,t,'lever',level*.37,pan,.7)
      s.hits.play(out,t+.09,'rail',level*.22,pan,.68)
      for(let i=0;i<4;i++) s.burst(out,t+i*.061,620+i*280,1.1,.29,.28*level,pan)
      s.note(out,t,'sine',80,.32,.2*level,pan,.012,290)
    } else {
      s.hits.play(out,t,'panel',level*.65,pan,.72)
      s.hits.play(out,t+.058,'rail',level*.14,pan,.54)
      s.burst(out,t,320,.45,.66,.48*level,pan)
      s.note(out,t,'sine',135,.56,.46*level,pan,.005,38)
      s.burst(out,t+.032,1900,.7,.29,.19*level,pan)
      s.impact(this.road?.booms ?? s.booms,t,'boom',level,{pan})
    }
  }

  // Kassaveisla's material accents beside its shared impacts (arena-audio.ts):
  // dry wood on a break, a falling rattle on a topple, a rubber bonk on the
  // tyre wall and a hollow thud on a painted solid. The weight, booms
  // included, comes from playImpact.
  town(kind:import('./field').TownSound, level:number, pan:number) {
    const s=this.studio
    if (!s || !this.master || !this.sfx || this.scene!=='race' || !(level>0)) return
    const t=s.ctx.currentTime, out=s.sfx
    if(kind==='break') {
      s.hits.play(out,t,'timber',.46*level,pan,1.08)
      s.hits.play(out,t+.016,'lever',.1*level,pan,1.4)
    } else if(kind==='topple') {
      for(let i=0;i<3;i++) s.hits.play(out,t+i*.075,'timber',(.56-i*.13)*level,pan,.92-i*.09)
      s.hits.play(out,t+.04,'panel',.3*level,pan,.82)
    } else if(kind==='tyre') s.hits.play(out,t,'tyre',.5*level,pan,.92)
    else s.hits.play(out,t,'panel',.42*level,pan,1.06)
  }

  // The hook for item and weapon sounds: one layered impact at the player's
  // race, scaled by intensity (0-1) and placed by pan and distance in metres.
  // Returns false when nothing could play (no race, muted, no intensity, or
  // still baking). Split screen has one listener, seat one's race: a caller
  // for the other seat passes the nearer seat's pan and distance itself.
  playImpact(kind:ImpactKind, intensity:number, position:ImpactPosition = {}, mix?:ImpactMix) {
    const s=this.studio
    if (!s || !this.master || !this.sfx || this.scene!=='race') return false
    return s.impact(this.road?.booms ?? s.booms, s.ctx.currentTime, kind, intensity, position,
      this.road?.surface, mix)
  }

  weather(isRaining: boolean, winter=false) {
    this.winter=winter
    if (this.raining === isRaining) return
    this.raining = isRaining
    this.mixRain()
    if (!isRaining) this.drops = undefined
  }

  private mixRain() {
    const {studio: s, scene} = this
    if (s && this.raining && this.master && this.sfx &&
        (scene === 'race' || scene === 'photo' || scene === 'finish')) {
      this.drops ??= rainBuffers(s.ctx)
      this.rain ??= new RainSound(s.ctx, s.sfx, s.noise, this.drops)
      this.rain.mode(scene)
    } else {
      this.rain?.stop()
      this.rain = undefined
    }
  }

  mode(scene: Scene) {
    if (this.scene === scene) return
    this.scene = scene
    this.mix()
  }

  private mix() {
    const s = this.studio
    if (!s) return
    const t = s.ctx.currentTime
    const driving = this.driving
    const silent = this.scene === 'silent'
    const audible = this.master > 0 && this.sfx > 0
    if(this.scene!=='race' || !audible) {
      this.aircraft?.dispose()
      this.aircraft=undefined
    }
    if (!driving && !silent) this.voice?.clear()
    if (this.scene !== 'menu') this.guide?.clear()
    this.voice?.enable(this.scene === 'race' && audible)
    this.guide?.enable(this.scene === 'menu' && audible)
    smooth(s.master.gain, silent ? 0 : this.master, t)
    smooth(s.music.gain, musicFaderGain(this.music), t)
    s.musicLift = musicLiftDb(this.music)
    s.audibleFX=this.sfx>0
    smooth(s.sfx.gain, this.sfx, t)
    if (this.raining) this.mixRain()
    if (this.scene !== 'tour' || !this.master || !this.sfx) {
      this.scenery?.stop()
      this.scenery = undefined
    }
    if (!driving) {
      this.road?.stop()
      this.road = undefined
    } else this.road?.mode(this.scene,audible)
    this.player?.mode(this.musicChannel)
    this.mixScore()
  }

  private mixScore() {
    const s = this.studio
    if (!s) return
    const driving = this.driving
    const level = this.master && this.music ? scoreLevel[this.scene] : 0
    const track = this.nowPlaying
    if (this.songLevel) smooth(this.songLevel.gain, track ? level : 0, s.ctx.currentTime, .09)
    if (this.score && (!level || track || this.score.driving !== driving)) {
      this.score.stop(!!track)
      this.score = undefined
    }
    // Keep an existing score until playback succeeds, without creating a
    // few notes of a new score on every gap between consecutive songs.
    if (level && !track && (this.score || !this.player?.loading)) {
      this.score ??= new Score(s, driving)
      this.score.level(level)
    }
    if (this.lastSong !== track) {
      this.lastSong = track
      for (const listener of this.listeners) listener()
    }
  }

  ui(event: UIEvent) {
    const s = this.studio
    if (!s || this.scene === 'silent' || !this.sfx || !this.master) return
    const t = s.ctx.currentTime, out = s.sfx
    // A detent on navigation, a firmer latch on selection, two lighter
    // releases on back. Avoid a repeating melody when holding a D-pad.
    if(event==='move') {
      s.hits.play(out,t,'lever',.135,-.08,1.15)
    } else if(event==='back') {
      s.hits.play(out,t,'lever',.19,.1,.95)
      s.hits.play(out,t+.046,'lever',.115,-.15,.63)
    } else if(event==='confirm') {
      s.hits.play(out,t,'lever',.28,0,.72)
      s.hits.play(out,t+.029,'cog',.105,0,.84)
      s.burst(out,t+.01,1320,1.18,.143,.11,.13,.016)
    } else {
      s.hits.play(out,t,'cog',.23,-.26)
      s.hits.play(out,t+.348,'cog',.18,.26,1.26)
      for(const [i,note] of [62,69,74,78,81].entries()) {
        const when=t+i*.081
        s.note(out,when,s.glass,hz(note),.72,.132,i%2?.24:-.24)
        s.note(out,when,s.reed,hz(note-12)*1.004,.46,.072,i%2?-.15:.15)
      }
      s.burst(out,t+.126,3700,.6,.86,.14,.08,.22)
      s.note(out,t,'sine',hz(38),.88,.23)
    }
  }

  tour(track: Track, x: number, z: number, rightZ = 0) {
    if (!this.studio || this.scene !== 'tour' || !this.master || !this.sfx) return
    if (!this.scenery) {
      this.scenery = new Landscape(this.studio, track)
      this.scenery.mode('tour')
    }
    this.scenery.tour(track, x, z, rightZ)
  }

  // Build only cached samples here. Starting Road or its sources early
  // would advance the soundscape while the loading screen is visible.
  prepareRace(race: Race) {
    const s=this.studio
    if(!s) return
    const [player,...rivals]=race.racers.map(r=>r.car)
    this.prepareDrive(race.track,player,rivals)
    if(race.items.enabled) {
      for(const kind of ['cog','hay','tyre','rail','lever'] as const) s.hits.prepare(kind)
    }
  }

  // The same cached samples for any drive, before its first audio update.
  prepareDrive(track: Track, driven: Car, rivals: readonly Car[] = []) {
    const s=this.studio
    if(!s) return
    if(onGravel(track)) s.gravelLoop()
    for(const car of [driven,...rivals]) s.engineWave(motors[car.id])
    if(Induction.fits(driven)) s.hits.prepare('panel')
  }

  update(dt: number, race: Race, onCourse = true) {
    if (!this.studio || (this.scene !== 'race' && this.scene !== 'photo')) return
    if (this.road?.race !== race) {
      this.road?.stop()
      this.openedFlowers = race.garden?.opened ?? 0
      this.road = new Road(this.studio, race, onCourse, this.raining, this.winter)
      this.road.mode(this.scene,this.master > 0 && this.sfx > 0)
    }
    const garden=race.garden
    if (garden && garden.opened!==this.openedFlowers) {
      const hz=gardenNotes[garden.opened & ~this.openedFlowers]
      // Consume muted and stale events too. Resuming cannot replay them.
      this.openedFlowers=garden.opened
      if (hz && garden.since<.15 && dt>0 && dt<=.15) this.chime(hz,'flute')
    }
    this.road.update(dt, this.scene === 'photo')
    this.rain?.update(race)
  }
}
