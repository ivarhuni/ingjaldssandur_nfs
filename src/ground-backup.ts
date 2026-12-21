import { DescentTyres } from './descent-audio'
import { onGravel } from './road-kind'
import type { Race } from './race'
import { smooth, type Studio } from './sound-studio'

const clamp = (x:number) => Math.max(0, Math.min(1, x))

// Tyres and wind on hosts without an audio worklet: filtered noise, one loop of
// stones and a narrow band for the skid. It knows the road but no surfaces.
export class GroundBackup {
  private readonly wells:WheelWells
  private readonly wind:GainNode
  private readonly skid:GainNode
  private readonly squeal:BiquadFilterNode
  private readonly sources:AudioBufferSourceNode[] = []
  private readonly gravel?:{tyres:DescentTyres, gain:AudioParam, rate:AudioParam, pan:AudioParam}

  constructor(s:Studio, out:AudioNode, private readonly race:Race, private readonly o:{wet:boolean, winter:boolean}) {
    const {ctx} = s, loose = onGravel(race.track)
    this.wells = new WheelWells(s, out, o.winter ? 'snow' : o.wet ? 'wet' : loose ? 'gravel' : 'runway')
    const noise = new AudioBufferSourceNode(ctx, {buffer:s.noise, loop:true})
    this.sources.push(noise)
    const band = (frequency:number, Q:number, to:AudioNode) => {
      const filter = new BiquadFilterNode(ctx, {type:'bandpass', frequency, Q})
      noise.connect(filter).connect(to)
      return filter
    }
    this.wind = s.bus(out, 0)
    band(1050, .61, this.wind)
    band(150, .85, this.wind)
    this.skid = s.bus(out, 0)
    this.squeal = band(1070, 9.5, this.skid)
    band(2430, 1.4, s.bus(this.skid, .24))
    if (loose) {
      const strip = new AudioBufferSourceNode(ctx, {buffer:s.gravelLoop(), loop:true})
      const side = new StereoPannerNode(ctx), level = s.bus(out, 0)
      strip.connect(side).connect(level)
      this.sources.push(strip)
      this.gravel = {tyres:new DescentTyres(race.player.car, () => {}, false), gain:level.gain, rate:strip.playbackRate, pan:side.pan}
    }
    for (const source of this.sources) source.start()
  }

  update(t:number, dt:number, contact:number, slip:{front:number, rear:number}) {
    const {race, gravel, o} = this, p = race.player, speed = clamp(Math.abs(p.speed) / 57), grass = race.grass || 0
    let scrub = clamp(Math.max(slip.front, slip.rear) / 6)
    smooth(this.wind.gain, .108 * speed ** 1.45, t, .12)
    if (gravel) {
      gravel.tyres.update(p, race.drifting, dt, t)
      smooth(gravel.gain, contact * gravel.tyres.gain * (o.winter ? .27 : o.wet ? .5 : .67) * (1 - .64 * grass), t, .018)
      smooth(gravel.rate, gravel.tyres.rate, t, .045)
      smooth(gravel.pan, gravel.tyres.pan, t, .055)
      scrub *= .14
    }
    this.wells.update(t, speed * contact, scrub, grass)
    smooth(this.skid.gain, .5 * scrub * contact * (o.winter ? .28 : o.wet ? .7 : 1), t, .048)
    smooth(this.squeal.frequency, 755 + 410 * speed + 220 * Math.abs(p.steer), t)
  }

  stop(at:number) {
    this.wells.stop(at)
    for (const source of this.sources) source.stop(at)
  }
}
type Surface = 'snow'|'gravel'|'wet'|'runway'

const roadTone = {
  // Carcass, tread blocks, spray and high-frequency drag.
  snow: [385, 1040, .35, .042],
  gravel: [235, 1380, .41, .026],
  wet: [502, 3650, .32, .086],
  runway: [143, 825, .26, .016],
}

// Distinct random offsets on each side. Grass progressively muffles the
// harder edge in the tread; the actual stalks and mud are separate hits.
class WheelWells {
  private readonly roll:GainNode
  private readonly rub:GainNode
  private readonly grit:BiquadFilterNode
  private readonly texture: AudioBufferSourceNode
  private readonly other: AudioBufferSourceNode
  private readonly tone: number[]

  constructor(s:Studio, out:AudioNode, surface:Surface) {
    const {ctx}=s
    const tone=this.tone=roadTone[surface]
    this.roll=s.bus(out,0)
    this.rub=s.bus(out,0)
    this.grit=new BiquadFilterNode(ctx,{type:'lowpass',frequency:2600})
    this.grit.connect(this.roll)
    const tyre=(side:number)=>{
      const source=new AudioBufferSourceNode(ctx,{buffer:s.noise,loop:true})
      const ear=new StereoPannerNode(ctx,{pan:side})
      source.connect(ear)
      ear.connect(new BiquadFilterNode(ctx,{type:'bandpass',frequency:tone[0],Q:1.17})).connect(this.grit)
      ear.connect(new BiquadFilterNode(ctx,{type:'bandpass',frequency:tone[1],Q:.78})).connect(this.rub)
      source.start(0,side<0?.133:1.33)
      return source
    }
    this.texture=tyre(-.69)
    this.other=tyre(.71)
  }
  update(t:number, speed:number, scrub:number, grass:number) {
    const k=Math.sqrt(speed)
    this.roll.gain.setTargetAtTime(k*(.85+.35*scrub)*this.tone[2],t,.048)
    this.rub.gain.setTargetAtTime(k*(1+2.7*scrub)*this.tone[3],t,.05)
    this.grit.frequency.setTargetAtTime(530+1500*speed*(1-.76*grass),t,.08)
    this.texture.playbackRate.setTargetAtTime(.416+speed*.859,t,.066)
    this.other.playbackRate.setTargetAtTime(.383+speed*.899,t,.069)
  }
  stop(at:number) {
    this.texture.stop(at)
    this.other.stop(at)
  }
}
