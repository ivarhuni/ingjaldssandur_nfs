import * as T from 'three'
import type { FieldContext } from './field'
import { FarmKit, Frame } from './farm-kit'
import { repairBeds } from './roadworks-site-gravel'
import { roadSignals } from './roadworks-site-signals'

// A fictional washout on the existing open-stage centreline. Keep the
// damaged surface local to this activity. The wheel terrain stays drivable.
export const workStations=[6356,6368,6380] as const
export const workLanes=[.65,-.65,0] as const
export type SiteContext=Pick<FieldContext,'root'|'ground'|'track'|'motion'>
export type SiteRig={x:number,z:number,yaw:number,speed:number}

function shoulders(ctx:SiteContext) {
  const kit=new FarmKit(ctx.ground,'day')
  const charcoal=0x232836, stripe=0xff5310, white=0xfff6db
  // Leave the excavator's swing and the spoil piles on the right clear.
  for(const side of [-1,1])for(let i=0;i<=8;i++) {
    const {position,right,forward}=ctx.track.at(workStations[0]-6+6*i)
    const foot=position.addScaledVector(right,side*3.27)
    foot.y=ctx.ground(foot.x,foot.z)
    const p=new Frame(kit,foot,Math.atan2(-forward.x,-forward.z))
    p.shade(.82,.91,.58)
    p.box(charcoal,0,.042,0,.54,.094,.55)
    p.box(charcoal,0,.096,0,.37,.041,.39)
    if(i%2===0) {
      p.box(charcoal,0,.63,0,.083,1.1,.082)
      p.box(white,0,.69,0,.32,.94,.078)
      for(let j=0;j<3;j++)p.box(stripe,0,.39+j*.3,0,.322,.145,.092,side*.31)
      p.shape('drum',charcoal,0,1.205,0,.21,.08,.21)
      p.shape('drum',0xffbf1b,0,1.31,0,.156,.15,.156)
    } else {
      for(let j=0;j<5;j++)p.shape('drum',j%2?white:stripe,0,.174+.126*j,0,.35-j*.059,.137,.35-j*.059)
    }
  }
  const fixtures=kit.finish()
  fixtures.name='624 · work lights and cones'
  ctx.root.add(fixtures)
}

export class RoadworksSite {
  private readonly root=new T.Group()
  private readonly repair
  private readonly signal
  constructor(ctx:SiteContext) {
    this.root.name='624 · repairs'
    ctx.root.add(this.root)
    const site={...ctx,root:this.root}
    shoulders(site)
    this.repair=repairBeds(site,workStations,workLanes)
    this.signal=roadSignals(site,workStations,workLanes)
  }

  update(dt:number,step:number,target:number,work:number,rig:SiteRig) {
    this.repair(step,target,work)
    this.signal(dt,step,target,work,rig)
  }

  dispose() {
    // Stage releases the geometries, instanced buffers and maps together.
    this.root.visible=false
  }
}
