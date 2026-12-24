import type { Race } from './race'
import { Cabin } from './cabin'
import { isDescent } from './descent'
import { onGravel } from './road-kind'
import { roadHeave } from './ground-feel'
import { DescentTyres } from './descent-audio'
import { Induction } from './induction'
import { RaceFoley } from './racing-foley'
import { StuntSound } from './stunt-sound'
import { ToySound, toysOf } from './toy-sound'
import { Passing } from './passing'
import { EngineDriver } from './engine-driver'
import { BackupMotor } from './engine-loops'
import { RivalPack } from './engine-pack'
import { engineSpecs, voiceOf, type EngineVoice } from './engine-specs'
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
  return 10 ** (-(ground ? 8 : boost ? 0 : 3) * high / 20)
}

// Engines, tyres and the field under everything that happens: a blow, a burst or
// a bell has this much room to be bigger than the road.
const bedLevel = .88

export class Road {
  // Set by WorldSound: the gust and the lee of a tunnel on the car's wind, and
  // how each rival is hidden from here.
  cover?: (racer: Racer) => Cover
  // The room's return, which steps back for an alert as the engine does.
  set room(gain: AudioParam) { this.cues.room = gain }
  readonly bus: GainNode
  readonly motors: GainNode
  private readonly cabin: Cabin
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
  private readonly cues: RaceFoley
  private readonly stunts?: StuntSound
  private playStunts = false
  // The toys of the heath, and how long all four wheels have been off the ground.
  private readonly toys?: ToySound
  // Posts, rails, houses and other cars as they go by. What the others blow comes from src/rival-calls.ts, in time with their faces.
  private readonly passing?: Passing
  private hang = 0
  // Engines step back while the car hangs in the air (MixDirector.lull).
  private readonly thin: GainNode
  private thinned = 0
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
  // The rider got off: no engine and no wheels until somebody drives again.
  private parked=false
  private readonly rivalLevel: GainNode
  private readonly joints?: DescentTyres
  private load = 0
  private readonly listener = {x:0,z:0,heading:0}
  private readonly heave = {lift:0,tip:0}
  private readonly sides:[number,number] = [0,0]

  constructor(private readonly studio: Studio, readonly race: Race, private readonly onCourse = true,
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
    this.cabin = new Cabin(s, channel(s.vehicles), race.player.car)
    this.motors = s.bus(s.bus(this.cabin.input, bedLevel), 0)
    this.prizes = s.bus(s.prizes, 0)
    if (onCourse && toysOf(race.track, winter).length) this.toys = new ToySound(s, channel(this.prizes), race, winter, seat > 0 ? 1 : 0, seat <= 0)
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
    this.cues=new RaceFoley(s,this.bus,race,onGravel(race.track),wet,winter,bed.gain,motors[race.player.car.id],impact,seat>0,onCourse)
    this.cues.items = this.prizes
    if (onCourse) this.stunts = StuntSound.for(s,bed,race.track,{
      impact:(t,kind,intensity)=>s.impact(this.booms,t,kind,intensity,{},this.surface),
      splash:(t,intensity,pan)=>s.impact(this.booms,t,'crash',intensity,{pan,material:'water'}),
      setPiece:(t,kind,seconds,strength)=>s.setPiece(this.booms,t,kind,seconds,strength),
    })
    this.ground=new GroundSound(s,this.outside,race,{onCourse,wet,winter})
    if (onCourse) this.passing = new Passing(s,bed,race.track,winter)
    this.body=new BodySound(s,bed,race.player.car)
    this.induction = Induction.for(race)
    // The diesel's first boost schedules a casing knock. Synthesize it
    // once during engine setup, before the driver opens the bottle.
    if(this.induction) s.hits.prepare('panel')
    this.thin=s.bus(bed)
    this.physical=s.bus(this.thin,0)

    // A car at full load is 9 dB under the player's own beside it, 21 dB at 30 m.
    this.rivalLevel = s.bus(this.thin, .56)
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
    return under === 'asphalt' ? 'runway' : under === 'deck' || under === 'steel' ? 'deck' : under === 'ford' || under === 'mud' ? 'water'
      : under === 'grass' || under === 'meadow' ? 'grass' : under === 'snow' || under === 'packed-snow' || under === 'ice' ? 'snow' : 'gravel'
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
      smooth(this.physical.gain,.86,ctx.currentTime,.014)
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
    this.stunts?.stop(t)
    this.toys?.stop(t)
    this.breathe(0, t)
    this.backup?.stop(t+.25)
    if(this.dsp) {
      this.dsp.node.onprocessorerror=null
      this.dsp.on.cancelScheduledValues(t).setValueAtTime(-1,t+.22)
    }
  }

  mode(scene: Scene, audible: boolean) {
    this.driving=scene==='race'
    this.playStunts = this.driving && audible
    if (!this.playStunts) {
      this.stunts?.reset(this.studio.ctx.currentTime)
      this.toys?.quiet(this.studio.ctx.currentTime)
      this.breathe(0, this.studio.ctx.currentTime)
    }
    if(this.dsp){
      const t=this.studio.ctx.currentTime
      this.dsp.on.cancelScheduledValues(t).setValueAtTime(this.driving?1:0,t+(this.driving?0:.23))
    }
    this.pack.mode(this.driving,this.studio.ctx.currentTime)
    this.ground.mode(this.driving)
    smooth(this.bus.gain, scene === 'race' ? 1 : 0, this.studio.ctx.currentTime, .04)
    smooth(this.motors.gain, scene === 'race' && !this.parked ? this.seat ? Math.SQRT1_2 : 1 : 0, this.studio.ctx.currentTime, .04)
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
      s.drive.play(bus,t,shift>0?'shiftUp':'shiftDown',1.15*trim,-side,.74+knock/900)
      s.burst(bus,t+.029,3140,.97,.112,(shift>0?.312:.411)*(this.wet?1.13:1)*trim,side,.004)
    }
    if (kick) {
      // The admission valve opens on the bottle detent. Compressor
      // torque arrives afterwards as a lower, double casing knock.
      s.drive.play(bus,t+.05,'spool',.8,side,whistle/860)
      s.hits.play(bus,t+.16+.24*voice.rise,'panel',.39,side,1.21)
    }
    if (!vent) return
    if(vent>.4)this.cues.transmission(t,true)
    const relief=vent*(masked?1.50:this.wet?1.36:1)
    // The latch, then the pressure stutters out in shrinking pulses. The bigger
    // the load that is thrown away, the louder.
    s.hits.play(bus,t,'lever',.31*vent,side,1.14)
    s.drive.play(bus,t+.008,'dump',.62*relief*(.6+.4*vent)+.62,side,whistle/860*(1.06-.05*taps))
  }

  /** 0 to 1: how far this seat hangs in the air, for the wind and the birds that are heard then. */
  get quiet() { return this.thinned }

  // quiet: 0 to 1. The motors give way by 6 dB in the air and over the top of a
  // ring, and are back before the springs have come up again.
  private breathe(quiet: number, t: number) {
    if (quiet === this.thinned || Math.abs(quiet - this.thinned) < .02 && quiet) return
    this.studio.mix.lull(t, quiet, this.seat > 0 ? 1 : 0, this.seat ? 2 : 1)
    smooth(this.thin.gain, 10 ** (-6 * quiet / 20), t, quiet < this.thinned ? .025 : .07)
    this.thinned = quiet
  }

  // Each control once a frame, and only when it has moved.
  private tell(name: Control, value: number, t: number) {
    if (!this.dsp || this.told[name] === value) return
    this.told[name] = value
    this.dsp[name].setValueAtTime(value, t)
  }

  // view: 0 behind the car, 1 on the bumper. inside: 1 behind the wheel.
  update(dt: number, photo: boolean, view = 0, footing?: Footing, location?: import('./field-session').FieldPlace, inside = 0) {
    if (photo) return
    if (!!location?.parked !== this.parked) {
      this.parked = !this.parked
      smooth(this.motors.gain, this.parked ? 0 : this.seat ? Math.SQRT1_2 : 1, this.studio.ctx.currentTime, .35)
    }
    const {race, studio: s} = this
    const t = s.ctx.currentTime, p = race.player
    const stunt = this.playStunts ? this.stunts?.update(p,dt,t) : undefined
    // Over a ramp of the course, or over a bump of the heath.
    this.hang = this.onCourse && (p.air ?? 0) > .04 ? this.hang + dt : 0
    const flying = !!stunt?.airborne || this.hang > .07
    this.cues.update(t,dt,flying)
    if (this.playStunts) {
      this.toys?.update(t)
      this.passing?.update(p,race.racers,dt,t,p.halfWidth)
      this.breathe(Math.max(stunt?.quiet ?? 0, .8 * clamp((this.hang - .16) * 6)), t)
    }
    this.load += (race.throttle - this.load) * (1 - Math.exp(-dt * 16))
    if (this.induction) this.diesel(t,dt,this.induction)
    const {driver} = this
    driver.update(race, dt, this.induction?.cut ?? this.cues.cut, p.boost || this.cues.flowing, flying || !!footing?.airborne)
    driver.rpm *= this.pitch
    const level = cruiseLevel(p.speed, !!driver.boost)
    if (Math.abs(level - this.cruising) > .005 || level === 1 && this.cruising !== 1) {
      this.cruising = level
      smooth(this.cruise.gain, level, t, .2)
    }
    for (const name of ['rpm', 'pedal', 'cut', 'boost', 'stall'] as const) this.tell(name, driver[name], t)
    this.cabin.update(inside, t)
    // From the seat the engine is ahead and the exhaust far behind.
    this.tell('view', Math.max(view, .75 * inside), t)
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
    const lift=footing?.airborne || flying ? 1 : Math.min(1, (race.hop||0)*3)
    this.joints?.update(p, race.drifting, dt, t)
    this.ground.update(t,dt,{contact:1-lift,quiet:t<this.cues.softenTyresUntil,footing})
    // The humps everybody knows after a lap knock at the same place every time.
    if (this.onCourse) {
      const {lift:up,tip} = roadHeave(race.track,p.distance,p.lateral,Math.abs(p.speed),this.heave)
      const bump = .35 * (p.heave ?? 0) * (p.heath ?? 0)
      this.sides[0] = up - tip + bump; this.sides[1] = up + tip + bump
    }
    this.body.update(t,dt,p.speed,this.ground.surface,1-lift,this.onCourse ? this.sides : undefined)
    if (location?.pack && location.heading !== undefined) {
      this.listener.x = location.x
      this.listener.z = location.z
      this.listener.heading = location.heading
      this.pack.updateAt(location.pack,this.listener,t)
    } else this.pack.update(race,t,this.cover,this.seat < 0 ? race.racers[1] : undefined)
  }
}
