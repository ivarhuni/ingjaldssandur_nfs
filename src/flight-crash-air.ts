import * as T from 'three'
import { aloft } from './aloft'
import type { FieldContext } from './field'
import { GlowLights } from './glow-lights'
import { activeGraphics } from './graphics'
import { BaleSet, balesReady } from './toy-bale'
import { FordSplash } from './ford-splash'
import { Fleck, ToyFlecks } from './toy-flecks'

// Everything that flies and splashes while a machine crashes: earth, straw,
// feathers and water, each a thing of its own. No smoke, no dust, no sparks
// and no cloud. It sleeps, and costs nothing, until a film wakes it.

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
      // A bale that bursts is straw, not a cloud. (The mesh shows itself again whenever something is thrown.)
      for(const m of [this.set.clouds.mesh.material].flat())m.visible=false
      this.root.add(this.set.root)
      this.flecks=this.set.flecks
    } else {
      this.flecks=new ToyFlecks(this.low?400:2000,this.clock)
      this.root.add(this.flecks.mesh)
    }
    if(rich) {
      this.glow=new GlowLights()
      this.glow.night=ctx.light==='aurora'
      this.water=new FordSplash(this.clock,new T.Color(.55,.72,.78),ctx.light==='aurora'?.25:ctx.light==='sunset'?.8:1,'Wave')
      this.root.add(this.glow.mesh,this.water.root)
    }
  }
  /** A film begins: the light of the races is this one's for as long as it lasts. */
  wake() {
    if(this.awake)return
    this.awake=true
    this.root.visible=true
    if(this.glow)aloft.glow=this.glow
  }
  sleep() {
    this.awake=false
    this.root.visible=false
    this.water?.reset()
    this.set?.reset()
    this.clock.value=0
    this.drop()
  }
  private drop() {
    if(this.glow&&aloft.glow===this.glow)aloft.glow=undefined
  }
  dispose(){this.drop()}

  /** Before anything is thrown in this frame. dt is the film's own time. */
  begin(dt:number) {
    this.clock.value+=dt
    this.glow?.begin(0)
  }
  end(dt:number,eye:T.Vector3) {
    this.glow?.end()
    this.water?.flush()
    if(this.set)this.set.update(dt,eye)
    else this.flecks.flush()
  }

  /** Earth, turf and straw that fly up and lie there afterwards. */
  clods(x:number,y:number,z:number,vx:number,vy:number,vz:number,count:number,rgb:Rgb=earth,kind:number=Fleck.Clod,wide=3,size=.09,stay=3.5) {
    const floor=Math.max(0,this.ctx.ground(x,z))+.02, n=this.low?Math.ceil(count/4):count
    for(let i=0;i<n;i++) {
      const k=.35+.8*roll(), shade=.7+.6*roll()
      this.flecks.add(kind as 0,x+spread()*.5,y+.3*roll(),z+spread()*.5,vx*k+spread()*wide,vy*k+roll()*wide*.4,vz*k+spread()*wide,size*(.4+1.2*roll()*roll()),stay*(.6+.6*roll()),floor,rgb[0]*shade,rgb[1]*shade,rgb[2]*shade)
    }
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
      for(let k=0;k<Math.ceil(2*power);k++)for(const s of [-1,1]) {
        this.water.leave(k*2+(s+1)/2)
        at.set(x+right.x*s*k*.5-ax*k*.6,.05,z+right.z*s*k*.5-az*k*.6)
        this.water.wheel(k*2+(s+1)/2,at,ahead,right,s,Math.max(12,speed)*(.7+.5*power),spread()*4,.02,.5+.7*power,true,this.low?.4:1)
      }
    }
    // The crown: a low wall that goes up and out all round. It never hides the machine.
    const wall=this.water?Math.round((this.low?10:36)*power):0
    for(let i=0;i<wall;i++) {
      const a=6.283*(i+roll())/wall, out=(4+4.5*roll())*Math.sqrt(power), up=(3.5+4*roll())*Math.sqrt(power), fine=roll()<.3?.75:.12+.2*roll()
      this.water!.throwUp(x+Math.cos(a)*2.2*power,.05,z+Math.sin(a)*2.2*power,vx*.22+Math.cos(a)*out,up,vz*.22+Math.sin(a)*out,.8+.6*roll(),(.3+.4*roll())*(.5+.5*power),.8,fine)
    }
    const n=(this.low?64:190)*power
    for(let i=0;i<n;i++) {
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
