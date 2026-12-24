import * as T from 'three'
import { AirField } from './air-field'
import { aloft } from './aloft'
import type { FieldContext } from './field'
import { GlowLights } from './glow-lights'
import { activeGraphics } from './graphics'
import { BaleSet, balesReady } from './toy-bale'
import { FordSplash } from './ford-splash'
import { Fleck, ToyFlecks } from './toy-flecks'
import { ToyClouds } from './toy-clouds'

// Everything that hangs, burns, flies and splashes while a machine crashes. On
// High the dust, the fire and the smoke are the volumes of the races; below
// that the clouds and the flecks of the heath do the same job. It sleeps, and
// costs nothing, until a film wakes it.

const roll=Math.random
const spread=()=>roll()*2-1
export const straw=[.62,.46,.22] as const, earth=[.23,.17,.11] as const, turf=[.20,.27,.07] as const, white=[.86,.88,.92] as const
export type Rgb=readonly [number,number,number]
export const bales=26

export class CrashAir {
  readonly root=new T.Group()
  readonly clock={value:0}
  readonly set?:BaleSet
  private readonly flecks:ToyFlecks
  private readonly clouds:ToyClouds
  readonly field?:AirField
  private readonly glow?:GlowLights
  private readonly water?:FordSplash
  private readonly low:boolean
  private awake=false
  constructor(private readonly ctx:FieldContext) {
    const {shader,particles}=activeGraphics(), rich=shader==='high'
    this.low=particles==='low'
    this.root.name='Crash | air'
    if(balesReady()) {
      this.set=new BaleSet(bales,ctx.light,ctx.winter,ctx.ground,this.low)
      this.root.add(this.set.root)
      this.flecks=this.set.flecks
      this.clouds=this.set.clouds
    } else {
      this.flecks=new ToyFlecks(this.low?400:2000,this.clock)
      this.clouds=new ToyClouds(this.low?30:140,this.clock)
      this.root.add(this.flecks.mesh,this.clouds.mesh)
    }
    if(rich) {
      const had=aloft.air
      this.field=new AirField(ctx.track,ctx.winter?'snow':'dust',ctx.winter?0xf2f7ff:0xbfae8c)
      if(had)aloft.air=had
      this.glow=new GlowLights()
      this.glow.night=ctx.light==='aurora'
      this.water=new FordSplash(this.clock,new T.Color(.55,.72,.78),ctx.light==='aurora'?.25:ctx.light==='sunset'?.8:1,'Wave')
      this.root.add(this.field.root,this.glow.mesh,this.water.root)
    }
  }
  /** A film begins: the air of the races is this one's for as long as it lasts. */
  wake() {
    if(this.awake)return
    this.awake=true
    this.root.visible=true
    if(this.field)aloft.air=this.field
    if(this.glow)aloft.glow=this.glow
  }
  sleep() {
    this.awake=false
    this.root.visible=false
    this.water?.reset()
    this.set?.reset()
    this.field?.reset()
    this.clock.value=0
    this.drop()
  }
  private drop() {
    if(this.field&&aloft.air===this.field)aloft.air=undefined
    if(this.glow&&aloft.glow===this.glow)aloft.glow=undefined
  }
  dispose(){this.drop()}

  /** Before anything is thrown in this frame. dt is the film's own time. */
  begin(dt:number) {
    this.clock.value+=dt
    this.field?.begin(this.clock.value)
    this.glow?.begin(0)
  }
  end(dt:number,eye:T.Vector3) {
    this.glow?.end()
    this.water?.flush()
    this.field?.grains.flush()
    if(this.set)this.set.update(dt,eye)
    else {this.flecks.flush();this.clouds.flush()}
  }

  /** A soft cloud of any colour. */
  cloud(x:number,y:number,z:number,vx:number,vy:number,vz:number,size:number,thick:number,stay:number,[r,g,b]:Rgb) {
    this.clouds.add(x,y,z,vx,vy,vz,size,thick,stay,r,g,b)
  }
  /** Dust that lies on the ground and rolls: amount .05 a breath, .5 a wall. */
  dust(x:number,z:number,radius:number,vx:number,vz:number,amount:number,height:number,rgb:Rgb=[.52,.44,.32]) {
    if(this.field)this.field.puff(x,z,radius,vx,vz,1.4*height,.6,amount,height,.04)
    else if(roll()<amount*3)this.cloud(x,this.ctx.ground(x,z)+radius*.4,z,vx*.3,height*.5,vz*.3,radius*1.2,.5,1.5,rgb)
  }
  /** Earth, turf and straw that fly up and lie there afterwards. */
  clods(x:number,y:number,z:number,vx:number,vy:number,vz:number,count:number,rgb:Rgb=earth,kind:number=Fleck.Clod,wide=3,size=.09,stay=3.5) {
    const floor=Math.max(0,this.ctx.ground(x,z))+.02, n=this.low?Math.ceil(count/4):count
    for(let i=0;i<n;i++) {
      const k=.35+.8*roll(), shade=.7+.6*roll()
      this.flecks.add(kind as 0,x+spread()*.5,y+.3*roll(),z+spread()*.5,vx*k+spread()*wide,vy*k+roll()*wide*.4,vz*k+spread()*wide,size*(.4+1.2*roll()*roll()),stay*(.6+.6*roll()),floor,rgb[0]*shade,rgb[1]*shade,rgb[2]*shade)
    }
  }
  sparks(x:number,y:number,z:number,count:number,wide=5) {
    const floor=Math.max(0,this.ctx.ground(x,z))+.03
    for(let i=0;i<(this.low?count/3:count);i++)this.flecks.add(Fleck.Spark,x,y,z,spread()*wide,roll()*wide,spread()*wide,.02+.03*roll(),.35+.6*roll(),floor,1,.62,.16,2.2)
  }
  /** Feathers, petals, paper: light things that rock on their way down. */
  feathers(x:number,y:number,z:number,vx:number,vy:number,vz:number,count:number,rgb:Rgb=white,size=.10) {
    const floor=Math.max(0,this.ctx.ground(x,z))+.03
    for(let i=0;i<(this.low?count/3:count);i++)this.flecks.add(Fleck.Petal,x+spread()*.6,y+spread()*.5,z+spread()*.6,vx*roll()+spread()*3.4,vy*roll()+2*roll(),vz*roll()+spread()*3.4,size*(.5+roll()),2.8+3*roll(),floor,rgb[0],rgb[1],rgb[2])
  }
  light(x:number,y:number,z:number,reach:number,colour:T.ColorRepresentation,power:number){this.glow?.add(x,y,z,reach,colour,power)}
  /** A wall of water: power 1 is a whole aeroplane at full speed. */
  splash(x:number,z:number,vx:number,vz:number,power:number) {
    const speed=Math.hypot(vx,vz)||1, ax=vx/speed, az=vz/speed
    if(this.water) {
      ahead.set(ax,0,az);right.set(-az,0,ax)
      for(let k=0;k<Math.ceil(5*power);k++)for(const s of [-1,1]) {
        this.water.leave(k*2+(s+1)/2)
        at.set(x+right.x*s*k*.5-ax*k*.6,.05,z+right.z*s*k*.5-az*k*.6)
        this.water.wheel(k*2+(s+1)/2,at,ahead,right,s,Math.max(12,speed)*(.7+.5*power),spread()*4,.02,.5+.7*power,true,this.low?.4:1)
      }
    }
    // The crown: a wall that goes up and out all round, and a column that stands in the middle of it.
    const wall=this.water?Math.round((this.low?30:120)*power):0
    for(let i=0;i<wall;i++) {
      const a=6.283*(i+roll())/wall, inner=i%4===0, out=(inner?.4+1.6*roll():3.2+5.2*roll())*Math.sqrt(power), up=(inner?11+9*roll():5.5+7.5*roll())*Math.sqrt(power), fine=roll()<.3?.75:.12+.2*roll()
      this.water!.throwUp(x+Math.cos(a)*(inner?.3:1.6)*power,.05,z+Math.sin(a)*(inner?.3:1.6)*power,vx*.22+Math.cos(a)*out,up,vz*.22+Math.sin(a)*out,1.1+1.3*roll(),(.5+.75*roll())*(.5+.5*power),.95,fine)
    }
    const n=(this.low?8:this.water?9:26)*power
    // Mist only where the whole machine goes in, once; on the way there it is drops alone.
    for(let i=0;power>=1&&i<n;i++) {
      const a=6.283*roll(), out=(1.5+5*roll())*power, up=(4+10*roll())*power
      this.cloud(x+Math.cos(a)*1.2*power,.3+.6*roll(),z+Math.sin(a)*1.2*power,vx*.18+Math.cos(a)*out,up,vz*.18+Math.sin(a)*out,(.9+1.4*roll())*(.6+.6*power),.62,1.1+.8*roll(),[.82,.90,.95])
    }
    for(let i=0;i<n*8;i++) {
      const a=6.283*roll(), out=(1+8*roll())*power
      this.flecks.add(Fleck.Drop,x,.2,z,vx*.25*roll()+Math.cos(a)*out,(3+12*roll())*power,vz*.25*roll()+Math.sin(a)*out,.03+.05*roll(),1.3+1.2*roll(),0,.72,.84,.90)
    }
  }
  /** Snow that a sledge throws up: flakes, no cloud behind it. */
  snow(x:number,y:number,z:number,vx:number,vz:number,power:number) {
    for(let i=0;i<(this.low?2:9)*power;i++)
      this.flecks.add(Fleck.Snow,x+spread()*.7,y+.1,z+spread()*.7,vx*(.2+.3*roll())+spread()*4,2+5*roll()*power,vz*(.2+.3*roll())+spread()*4,.012+.035*roll(),1+roll(),this.ctx.ground(x,z)+.3,.9,.94,1)
  }
}
const at=new T.Vector3(), ahead=new T.Vector3(), right=new T.Vector3()
