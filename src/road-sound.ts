import type { Race } from './race'
import { isDescent } from './descent'
import { onGravel } from './road-kind'
import { DescentTyres } from './descent-audio'
import { Induction } from './induction'
import { RaceFoley } from './racing-foley'
import { StuntSound } from './stunt-sound'
import { EngineDriver } from './engine-driver'
import { BackupMotor } from './engine-loops'
import { RivalPack } from './engine-pack'
import { engineSpecs, voiceOf, type EngineVoice } from './engine-specs'
import { Tings, ting } from './ting'
import { BodySound } from './body-knocks'
import { GroundSound, type Footing } from './ground-sound'
import type { ImpactKind, ImpactMaterial, ImpactSurface } from './impact-kit'
import type { Cover } from './hearing'
import { motors } from './motors'
import { clamp, smooth, type Scene, type Studio } from './sound-studio'
import type { Racer } from './types'

const controls = ['rpm', 'pedal', 'cut', 'boost', 'view', 'stall', 'on'] as const
type Control = typeof controls[number]

// At arcade speeds the rush of air, tyre roar and sustained redline would
// bury both the tune and the car's next acceleration. Ease back the bed
// above 150 km/h. Leave the initial pull alone and let boost open it again.
export function cruiseLevel(speed: number, boost: boolean, ground = false) {
  const high = clamp((Math.abs(speed) - 42) / 24)
  // Wind and tyres rise fastest. Let those give way first and keep the
  // player's cylinders and the passing field above the song at redline.
  return 10 ** (-(ground ? 10 : boost ? 1 : 4) * high / 20)
}

export class Road {
  // Set by WorldSound: the gust and the lee of a tunnel on the car's wind, and
  // how each rival is hidden from here.
  cover?: (racer: Racer) => Cover
  // The room's return, which steps back for an alert as the engine does.
  set room(gain: AudioParam) { this.cues.room = gain }
  readonly bus: GainNode
  readonly motors: GainNode
  readonly prizes: GainNode
  readonly seat: number
  private readonly pitch: number
  // Impacts in this race. Faded with the race bus on pause, photo and exit.
  readonly booms: GainNode
  private readonly voice: EngineVoice
  private readonly driver: EngineDriver
  private readonly induction?: Induction
  private readonly pack: RivalPack
  // Tyres, stones, snow, water, wind and the body on a rail.
  readonly ground: GroundSound
  private readonly body: BodySound
  private readonly tings?: Tings
  private readonly cues: RaceFoley
  private readonly stunts?: StuntSound
  private playStunts = false
  private readonly cruise: GainNode
  private cruising = 1
  private exterior = 1
  private readonly physical: GainNode
  // Tyres and wind, closer on the bumper.
  private readonly outside: GainNode
  private view = -1
  private readonly told: Partial<Record<Control, number>> = {}
  private dsp?: {node: AudioWorkletNode} & Record<Control, AudioParam>
  private backup?: BackupMotor
  private stopped=false
  private driving=false
  private readonly rivalLevel: GainNode
  private readonly joints?: DescentTyres
  private load = 0
  private readonly listener = {x:0,z:0,heading:0}

  constructor(private readonly studio: Studio, readonly race: Race, onCourse = true,
              private wet = false, private winter = false, seat = 0, twin = false, fieldCount = 0) {
    const s = studio, {ctx} = s
    this.seat = seat
    this.pitch = twin ? .98 : 1
    const channel = (out:AudioNode) => {
      if (!seat) return out
      const pan = new StereoPannerNode(ctx, {pan:seat * .35})
      pan.connect(out)
      return pan
    }
    this.bus = s.bus(channel(s.cues), 0)
    this.motors = s.bus(channel(s.vehicles), 0)
    this.prizes = s.bus(s.prizes, 0)
    this.booms = s.bus(s.booms, 0)
    const impact = (t:number, kind:ImpactKind, intensity:number, pan:number, material?:ImpactMaterial) =>
      s.impact(this.booms, t, kind, intensity, {pan, material: material ?? race.impactKind}, this.surface)
    // Keep rapid high-priority cues in front of engines, rivals and gravel,
    // even at full load. Bearings and tails stay on the main race bus.
    this.cruise = s.bus(this.motors)
    const bed=s.bus(this.cruise)
    this.voice = voiceOf(race.player.car)
    this.driver = new EngineDriver(race)
    this.outside = s.bus(bed)
    this.cues=new RaceFoley(s,this.bus,race,onGravel(race.track),wet,winter,bed.gain,motors[race.player.car.id],impact,seat>0)
    this.cues.items = this.prizes
    if (onCourse) this.stunts = StuntSound.for(s,bed,race.track,{
      impact:(t,kind,intensity)=>s.impact(this.booms,t,kind,intensity,{},this.surface),
      splash:(t,intensity,pan)=>s.impact(this.booms,t,'crash',intensity,{pan,material:'water'}),
      setPiece:(t,kind,seconds,strength)=>s.setPiece(this.booms,t,kind,seconds,strength),
    })
    this.ground=new GroundSound(s,this.outside,race,{onCourse,wet,winter})
    this.body=new BodySound(s,bed,race.player.car)
    if (onCourse) this.tings=new Tings(race.track)
    this.induction = Induction.for(race)
    // The diesel's first boost schedules a casing knock. Synthesize it
    // once during engine setup, before the driver opens the bottle.
    if(this.induction) s.hits.prepare('panel')
    this.physical=s.bus(bed,0)

    // A car at full load is 5 dB under the player's own at 8 m, 15 dB at 30 m.
    this.rivalLevel = s.bus(bed, 1.19)
    this.pack=new RivalPack(s,this.rivalLevel,seat>0 ? 0 : fieldCount || race.racers.length - (seat ? 2 : 1))
    void studio.combustion.then(ready=>{
      if(!this.stopped) this.startEngine(ready)
    })
    if (onCourse && isDescent(race.track)) {
      this.joints = new DescentTyres(race.player.car, (when, force, rear) => {
        // Each tyre pair strikes twice. A sharp edge over a low body
        // resonance makes both seams audible even on small speakers.
        const side=rear?.12:-.12
        s.burst(this.bus, when, rear ? 445 : 570, .78, .09, .8 * force, side)
        s.burst(this.bus, when+.003, rear ? 1380 : 1660, 1.8, .105, .94 * force, side)
        s.note(this.bus, when, 'sine', rear ? 107 : 129, .164, .796 * force, 0, .003, 58)
        s.note(this.bus, when+.005, 'triangle', rear ? 364 : 417, .125, .471 * force, side, .003, 202)
      })
    }
  }

  // What the car lands on and crashes over right now.
  get surface(): ImpactSurface {
    const {left, right} = this.ground.surface, p = this.race.player
    const under = p.lateral < 0 ? left : right
    return under === 'asphalt' ? 'runway' : under === 'deck' ? 'deck' : under === 'ford' ? 'water'
      : under === 'grass' ? 'grass' : under === 'snow' || under === 'packed-snow' || under === 'ice' ? 'snow' : 'gravel'
  }

  private startEngine(ready:boolean) {
    const {ctx}=this.studio
    if(!ready) return this.startBackup()
    try {
      const node=new AudioWorkletNode(ctx,'sandur-engine-core',{
        numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],
        processorOptions:engineSpecs[this.voice],
        parameterData:{rpm:this.race.rpm,pedal:this.race.throttle,on:Number(this.driving)},
      })
      node.connect(this.physical)
      this.dsp=Object.assign({node},
        Object.fromEntries(controls.map(name=>[name,node.parameters.get(name)!])) as Record<Control,AudioParam>)
      node.onprocessorerror=()=>{
        if(this.stopped)return
        node.disconnect()
        this.dsp=undefined
        this.startBackup()
      }
      smooth(this.physical.gain,1,ctx.currentTime,.014)
    } catch {
      this.startBackup()
    }
  }

  // The first seat reads shared events once. Route each local attack straight
  // through that seat's cue gate, clear of the dip under a passing weapon.
  pairWith(other: Road) { this.cues.partner = other.cues }

  private startBackup() {
    const s=this.studio, t=s.ctx.currentTime
    try {
      this.backup=new BackupMotor(s,this.physical,this.voice)
      this.backup.update(t,clamp((this.race.rpm-900)/6300),this.load,this.cues.cut)
      smooth(this.physical.gain,1,t,.017)
    } catch {
      // The context is shutting down, or cannot make a stereo buffer. Drive on
      // without an engine sound.
    }
  }

  stop() {
    this.stopped=true
    const t = this.studio.ctx.currentTime
    this.cues.stop(t)
    smooth(this.bus.gain, 0, t, .027)
    smooth(this.motors.gain, 0, t, .027)
    smooth(this.prizes.gain, 0, t, .027)
    smooth(this.booms.gain, 0, t, .027)
    this.studio.impacts.silence(t)
    this.pack.stop(t+.25)
    this.ground.stop(t)
    this.body.stop(t+.25)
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
    this.pack.mode(this.driving,this.studio.ctx.currentTime)
    this.ground.mode(this.driving)
    smooth(this.bus.gain, scene === 'race' ? 1 : 0, this.studio.ctx.currentTime, .04)
    smooth(this.motors.gain, scene === 'race' ? this.seat ? Math.SQRT1_2 : 1 : 0, this.studio.ctx.currentTime, .04)
    smooth(this.prizes.gain, scene === 'race' ? 1 : 0, this.studio.ctx.currentTime, .04)
    smooth(this.booms.gain, scene === 'race' ? 1 : 0, this.studio.ctx.currentTime, .04)
    // A paused, photographed or finished race keeps no impact tails to resume into.
    if (scene !== 'race') this.studio.impacts.silence(this.studio.ctx.currentTime)
  }

  // The gearbox, the bottle and the release valve. The engine itself and its
  // turbo are in the worklet.
  private diesel(t: number, dt: number, intake: Induction) {
    const {studio: s, race, bus} = this
    intake.update(race, dt, this.cues.bottleOpen)
    const {voice, pressure, kick, shift, vent} = intake
    const {knock, side, whistle, taps} = voice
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


  // Each control once a frame, and only when it has moved.
  private tell(name: Control, value: number, t: number) {
    if (!this.dsp || this.told[name] === value) return
    this.told[name] = value
    this.dsp[name].setValueAtTime(value, t)
  }

  // view: 0 behind the car, 1 on the bumper.
  update(dt: number, photo: boolean, view = 0, footing?: Footing, location?: import('./field-session').FieldPlace) {
    if (photo) return
    const {race, studio: s} = this
    const t = s.ctx.currentTime, p = race.player
    const stunt = this.playStunts ? this.stunts?.update(p,dt,t) : undefined
    this.cues.update(t,dt,stunt?.airborne)
    this.load += (race.throttle - this.load) * (1 - Math.exp(-dt * 16))
    if (this.induction) this.diesel(t,dt,this.induction)
    const {driver} = this
    driver.update(race, dt, this.induction?.cut ?? this.cues.cut, p.boost || this.cues.flowing)
    driver.rpm *= this.pitch
    const level = cruiseLevel(p.speed, !!driver.boost)
    if (Math.abs(level - this.cruising) > .005 || level === 1 && this.cruising !== 1) {
      this.cruising = level
      smooth(this.cruise.gain, level, t, .2)
    }
    for (const name of ['rpm', 'pedal', 'cut', 'boost', 'stall'] as const) this.tell(name, driver[name], t)
    this.tell('view', view, t)
    this.backup?.update(t, clamp((driver.rpm - 900) / 6300), this.load, driver.cut, driver.boost)
    // This path passes through cruise as well. Divide out that gain to
    // make the total exterior trim independent of boost and camera changes.
    const exterior = (1 + .5 * view) * cruiseLevel(p.speed, false, true) / level
    if (view !== this.view || Math.abs(exterior - this.exterior) > .005) {
      smooth(this.outside.gain, exterior, t, this.view < 0 ? .001 : view !== this.view ? .06 : .2)
      this.view = view
      this.exterior = exterior
    }
    // Stones and spray stop as the wheels clear the ground. Only the air is left.
    const lift=footing?.airborne || stunt?.airborne ? 1 : Math.min(1, (race.hop||0)*3)
    this.joints?.update(p, race.drifting, dt, t)
    if (this.tings?.update(p.distance,p.speed,dt)) ting(s,this.bus,t)
    this.ground.update(t,dt,{contact:1-lift,quiet:t<this.cues.softenTyresUntil,footing})
    this.body.update(t,dt,p.speed,race.rpm,this.ground.surface,1-lift)
    if (location?.pack && location.heading !== undefined) {
      this.listener.x = location.x
      this.listener.z = location.z
      this.listener.heading = location.heading
      this.pack.updateAt(location.pack,this.listener,t)
    } else this.pack.update(race,t,this.cover,this.seat < 0 ? race.racers[1] : undefined)
  }
}
