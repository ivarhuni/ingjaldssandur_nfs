import { MixDirector } from './mix-director'
import { VoicePool } from './voice-pool'
import { gravelStrip } from './descent-audio'
import { ImpactKit, impactVoice, setPieceVoice, type ImpactKind, type ImpactMix, type ImpactPosition, type ImpactSurface,
  type SetPieceKind } from './impact-kit'
import { DriveBank } from './drive-bank'
import { StripBank } from './strip-bank'
import { toyStrips, type ToyClip } from './toy-strips'
import { valleyStrips, type ValleyClip } from './valley-strips'
import { ItemBank } from './item-sound-bank'
import { Impacts } from './material-audio'
import { impactBus, masterOutput, MusicDuck, warningDuck } from './mix-bus'
import { exhaust, type Motor } from './motors'

export type Scene = 'menu' | 'tour' | 'race' | 'pause' | 'photo' | 'finish' | 'silent'
type Voice = OscillatorType | PeriodicWave

export const clamp = (x: number) => Math.max(0, Math.min(1, x))
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
export const smooth = (param: AudioParam, target: number, t: number, lag = .03) =>
  param.setTargetAtTime(target, t, lag)

/** Seconds of quiet between a big blast that is seen close by and its sound. */
export const breathBefore = .06
// Seconds from the flash to the bang. The first few metres count as here.
export const arrival = (distance = 0) => Math.min(.9, Math.max(0, distance - 12) / 343)

// Short-lived voices use absolute audio time, including envelopes and source stops.
// This keeps the beat independent of render frame duration.
export class Studio {
  readonly master: GainNode
  readonly limiter: Promise<boolean>
  readonly music: GainNode
  readonly voices = new VoicePool()
  readonly mix: MixDirector
  readonly vehicles: GainNode
  readonly ambience: GainNode
  readonly speech: GainNode
  readonly cues: GainNode
  readonly prizes: GainNode
  readonly sfx: GainNode
  readonly roadLevel: GainNode
  readonly booms: GainNode
  readonly impacts: ImpactKit
  // The music fader's lift above its default, in dB. Impacts duck that much deeper.
  musicLift = 0
  answer?: (level:number, at:number) => void
  private readonly scoreLevel: GainNode
  readonly hits: Impacts
  // The item game's strips (item-sounds.ts plays them).
  readonly items: ItemBank
  // The machine's own strips (racing-foley.ts plays them).
  readonly drive: DriveBank
  // What stands on the heath (toy-sound.ts plays it).
  readonly toys: StripBank<ToyClip>
  // What goes by, the start, the laps and the horns.
  readonly valley: StripBank<ValleyClip>
  readonly noise: AudioBuffer
  readonly combustion: Promise<boolean>
  // Whether src/ground-worklet.js is loaded: tyres, wind and scrapes.
  readonly ground: Promise<boolean>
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
    this.hits=new Impacts(ctx,this.voices)
    this.items=new ItemBank(ctx)
    this.drive=new DriveBank(ctx,this.voices)
    this.toys=new StripBank(ctx,toyStrips,this.voices)
    this.valley=new StripBank(ctx,valleyStrips,this.voices)
    // Unity gain below the limiter threshold. Overlapping start, contact and
    // shift transients meet the limiter and the -1 dBTP ceiling, not a squeeze.
    const output = masterOutput(ctx, ctx.destination)
    this.master = this.bus(output.input, 0)
    this.limiter = output.ready
    this.scoreLevel = this.bus(this.master)
    this.backing = this.bus(this.scoreLevel)
    // Impacts duck the music on their own node. The warning dip and the
    // user's fader each keep their own gain, so neither can undo the other.
    const hush = this.bus(this.backing)
    // The breath before a landing: the song thins out while the wheels hang.
    const breath = this.bus(hush)
    const impactLevel = this.bus(breath)
    this.impactDuck = new MusicDuck(impactLevel.gain)
    this.music = this.bus(impactLevel, 0)
    this.sfx = this.bus(this.master, 0)
    this.speech = this.bus(this.sfx)
    this.cues = this.bus(this.sfx)
    this.roadLevel = this.bus(this.sfx)
    const world = this.bus(this.roadLevel)
    this.vehicles = this.bus(world)
    this.ambience = this.bus(world)
    this.prizes = this.bus(world)
    this.mix = new MixDirector(this.vehicles.gain, this.ambience.gain, world.gain, hush.gain, breath.gain)
    // Crashes, booms and landings: glued, above the other effects, under the
    // story-voice dip and the user's effects fader.
    const impacts = impactBus(ctx, world)
    this.booms = impacts.input
    this.impactWarning = new MusicDuck(impacts.warning.gain, warningDuck.depthDb)
    this.impacts = new ImpactKit(ctx, undefined, undefined, this.voices)
    // Worklet bytes are local in both the desktop bundle and standalone HTML.
    // Menus, music and the oscillator bank stay usable on older WebViews.
    this.combustion = ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined' && import.meta.url
      ? ctx.audioWorklet.addModule(new URL('./engine-core-worklet.js', import.meta.url).href)
          .then(()=>true,()=>false)
      : Promise.resolve(false)
    this.ground = ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined' && import.meta.url
      ? ctx.audioWorklet.addModule(new URL('./ground-worklet.js', import.meta.url).href).then(()=>true,()=>false)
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
    this.mix.warning(t)
    smooth(gain,.43,t,.008)
    smooth(gain,1,t+.55,.05)
    // The warning outranks impacts until the bell has rung out, a boom
    // that is already sounding included.
    this.impactWarning.duck(t, warningDuck.depthDb, warningDuck.hold, warningDuck.release)
  }

  // One layered impact, scaled by intensity (0-1), with its music duck.
  // Plays nothing until the kit has finished baking.
  impact(out:AudioNode, t:number, kind:ImpactKind, intensity:number, position:ImpactPosition = {},
         surface:ImpactSurface = 'gravel', mix?:ImpactMix) {
    if (!(intensity > 0)) return false
    // Sound is slow: a blast half a kilometre round the bend is seen first.
    let late = (mix?.delay ?? 0) + arrival(position.distance)
    const v = impactVoice(kind, intensity, position, surface)
    // A big one close by has the air to itself before it has the weight.
    const alone = kind === 'boom' && intensity >= .5 && (position.distance ?? 0) <= 45 && mix?.duck !== false
    if (alone) late = Math.max(late, breathBefore)
    if (!this.impacts.play(out, t + late, v.bake, v.gain, v.pan, v.cutoff, 1, v.level)) return false
    if (alone) this.mix.gap(t, late - .004)
    t += late
    if (kind === 'boom') this.answer?.(intensity / (1 + (position.distance ?? 0) / 90), t)
    if (mix?.duck === false) return true
    const near = 1 / (1 + (position.distance ?? 0) / 60)
    if (kind === 'boom' && intensity >= .5 && (position.distance ?? 0) <= 90) {
      this.mix.boom(t, Math.min(1, intensity * near * 1.15))
      if ((position.distance ?? 0) <= 25) this.voices.boom(this.ctx.currentTime, intensity)
    } else if (kind !== 'boom') this.mix.blow(t, intensity * near)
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

  /** The ear goes under water: engine, weather and every sound of a scene come through a wall of it. The filter is there from the first dive on. */
  private drowned?: BiquadFilterNode
  submerge(on: boolean) {
    if (!this.drowned) {
      if (!on) return
      this.drowned = new BiquadFilterNode(this.ctx, {type: 'lowpass', frequency: 20000, Q: .5})
      this.roadLevel.disconnect()
      this.roadLevel.connect(this.drowned).connect(this.sfx)
    }
    const t = this.ctx.currentTime, hz = this.drowned.frequency
    hz.cancelScheduledValues(t)
    hz.setTargetAtTime(on ? 380 : 20000, t, on ? .05 : .12)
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
export type MenuStudio = Pick<Studio,'ctx'|'noise'|'hits'|'note'|'hold'|'burst'|'glass'|'reed'|'osc'|'valley'>
