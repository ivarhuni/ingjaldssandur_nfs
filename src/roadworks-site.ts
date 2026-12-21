import * as T from 'three'
import type { FieldContext } from './field'
import { FarmKit, Frame } from './farm-kit'
import { repairBeds } from './roadworks-site-gravel'
import { ClosureTape, roadSignals } from './roadworks-site-signals'
import { Boulder, GravelStrip, Strays } from './roadworks-site-strip'
import { darkStone, mud, paleStone, RoadworksFx } from './roadworks-fx'
import { bumpStations, holeLanes, holeStations, stripEnd, stripStart, type PlayEvent,
  type RoadworksPlay } from './roadworks-play'

// A fictional washout on the existing open-stage centreline. Work happens
// on the road and to the right; people and parked machines stay left.
export const workStations=holeStations
export const workLanes=holeLanes
export type SiteContext=Pick<FieldContext,'root'|'ground'|'track'>

// Everything the ground shows, read from the play state alone, so a
// resumed mission draws the same site as one played to this point.
export type SiteView={holes:number[],boulder:number,ribbon:number,ribbonLateral:number,spread:number,rolled:number,
  strays:boolean,pushed:number,bumps:boolean,flattened:number,target?:{station:number,lateral:number},
  ticks:boolean[],tape:boolean}
const clamp=(v:number)=>Math.min(1,Math.max(0,v))
export function siteView(play:RoadworksPlay):SiteView {
  const finale=play.mode==='finale'||play.phase==='done'
  const step=finale?6:play.step, spec=play.spec
  const holes=holeStations.map((s,p)=>{
    if(finale)return 6
    if(!spec.pass) {
      const done=p<play.spot||p===play.spot&&play.success
      return step+(done?1:p===play.spot&&play.mode==='tool'?clamp(play.progress):0)
    }
    return step+(play.mode==='pass'||play.mode==='leg'&&play.tool>stripStart?clamp((play.tool-(s-3.4))/6.8):0)
  })
  const passAt=(kind:number)=>step>kind?stripEnd+1:step===kind&&play.mode==='pass'?play.tool:stripStart-1
  const boulder=step>0?5:play.spot>1||play.spot===1&&play.success?5:play.spot===1?play.cracks:0
  const target=play.mode==='leg'||play.mode==='hero'||play.mode==='open'?
    {station:play.stopAt(play.spot)-spec.facing*spec.ahead,lateral:spec.pass?0:holeLanes[play.spot]}:undefined
  return {holes,boulder,
    ribbon:passAt(3),ribbonLateral:step===3?play.lateral:0,spread:passAt(4),rolled:passAt(5),
    strays:step>=4,pushed:step>4?4:step===4?play.pushed:0,bumps:step>=5,flattened:finale?8:step===5?play.flattened:0,
    target,ticks:holeStations.map((_,p)=>holes[p]>=step+1),tape:finale&&!!play.finale?.snapped}
}

function shoulders(ctx:SiteContext) {
  const kit=new FarmKit(ctx.ground,'day')
  // The cone stacks of each side are their own mesh, so they can hop clear.
  const coneKits=[new FarmKit(ctx.ground,'day'),new FarmKit(ctx.ground,'day')]
  const charcoal=0x232836, stripe=0xff5310, white=0xfff6db
  // The cone corridor from 6346 to 6394.
  for(const side of [-1,1])for(let i=0;i<=8;i++) {
    const {position,right,forward}=ctx.track.at(stripStart+2+6*i)
    const foot=position.addScaledVector(right,side*3.27)
    foot.y=ctx.ground(foot.x,foot.z)
    const p=new Frame(i%2===0?kit:coneKits[side>0?1:0],foot,Math.atan2(-forward.x,-forward.z))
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
  // The road-closed trestle behind the park, with its round sign.
  const {position,forward}=ctx.track.at(6310)
  const foot=position.clone()
  foot.y=ctx.ground(foot.x,foot.z)
  const t=new Frame(kit,foot,Math.atan2(-forward.x,-forward.z))
  t.shade(.82,.91,.58)
  for(const x of [-1.6,1.6]){t.box(charcoal,x,.5,0,.08,1,.5)}
  for(let j=0;j<7;j++)t.box(j%2?white:stripe,-1.6+j*3.2/7+.23,.82,0,3.2/7,.26,.06)
  t.box(charcoal,0,1.4,0,.06,1,.06)
  t.shape('drum',0xd8261c,0,1.85,0,.46,.05,.46)
  t.shape('drum',white,0,1.85,.03,.36,.05,.36)
  const fixtures=kit.finish()
  fixtures.name='624 · work lights and the trestle'
  ctx.root.add(fixtures)
  return coneKits.map((k,i)=>{
    const cones=k.finish()
    cones.name='624 · cones, '+(i?'right':'left')
    ctx.root.add(cones)
    return cones
  })
}

export class RoadworksSite {
  readonly root=new T.Group()
  readonly fx:RoadworksFx
  readonly strip:GravelStrip
  readonly boulder:Boulder
  readonly strays:Strays
  readonly tape:ClosureTape
  private readonly repair
  private readonly signal
  private celebrate=-1
  private readonly cones:T.Object3D[]
  private hop=-1
  private readonly v=new T.Vector3()
  private readonly w=new T.Vector3()
  constructor(ctx:SiteContext,play?:RoadworksPlay) {
    this.root.name='624 · repairs'
    ctx.root.add(this.root)
    const site={...ctx,root:this.root}
    this.cones=shoulders(site)
    this.repair=repairBeds(site,holeStations,holeLanes)
    this.signal=roadSignals(site)
    this.strip=new GravelStrip(site)
    this.boulder=new Boulder(site)
    this.strays=new Strays(site)
    this.tape=new ClosureTape(site)
    this.fx=new RoadworksFx(site)
    this.ctx=ctx
    if(play)this.restore(siteView(play),play)
  }
  private readonly ctx:SiteContext
  // Restore a saved point without replaying bursts.
  private restore(view:SiteView,play?:RoadworksPlay) {
    if(view.boulder>=5)this.boulder.shatter(undefined,true)
    else this.boulder.crack(view.boulder)
    for(let i=0;i<view.pushed;i++)this.strays.push(i,true)
    if(view.tape)this.tape.snap()
    if(play?.mode==='finale')this.hop=9
  }
  private hopCones(dt:number) {
    if(this.hop<0)return
    this.hop+=dt
    // F0: the cones hop clear of the open road, each side outward.
    const u=Math.min(1,this.hop/.6), right=this.ctx.track.at(6370).right
    for(const [i,cones] of this.cones.entries()) {
      const side=i?1:-1
      cones.position.set(right.x*side*1.7*u,.9*Math.sin(Math.PI*u),right.z*side*1.7*u)
    }
  }
  // World point at a station and lateral offset, on the ground.
  point(station:number,lateral:number,out=new T.Vector3(),lift=0) {
    const {position,right}=this.ctx.track.at(station)
    out.copy(position).addScaledVector(right,lateral)
    out.y=this.ctx.ground(out.x,out.z)+lift
    return out
  }
  // Turn a play event into something that flies, cracks or bursts.
  hear(e:PlayEvent,play:RoadworksPlay) {
    const {fx,v,w}=this
    const hole=e.spot??play.spot, s=holeStations[hole], lane=holeLanes[hole]
    switch(e.kind) {
      case 'bite':
        // Dark rocks swing out of the hole and drop on the right verge.
        this.point(s,lane,v,1.6);this.point(s-1.2,4.2,w)
        fx.throw(v,w,6,.13,darkStone,.9,.5)
        fx.puff(this.point(s,lane,v),10,1.1)
        return
      case 'slam':this.boulder.crack(e.value??1);fx.puff(this.point(s,lane,v,.5),12+4*(e.value??1),1.6);return
      case 'shatter':this.boulder.shatter(fx);return
      case 'fling': {
        const value=e.value??1
        this.point(s,lane,v,2.2);this.point(s+.5,4.4+2.2*value,w)
        fx.throw(v,w,Math.round(8+16*value),.1+.06*value,mud,.8+.25*value,.5+.6*value)
        return
      }
      case 'splash':
        this.point(s+.5,4.4+2.2*(e.value??1),v)
        fx.puff(v,Math.round(14+30*(e.value??1)),1.4+1.6*(e.value??1),[.42,.33,.25],1,true)
        return
      case 'plant':case 'bed-slam':case 'blade':
        fx.puff(this.point(play.station,play.lateral,v),16,1.8);return
      case 'lock':fx.puff(this.point(play.tool,play.lateral,v,.4),8,1);return
      case 'boulder':
        this.strays.push(e.value??0)
        fx.puff(this.point(play.tool+1,0,v),14,1.6);return
      case 'bump':
        fx.puff(this.point(bumpStations[e.value??0],0,v),18,2.2,[.66,.6,.52]);return
      case 'spot':if(!play.spec.pass)this.celebrate=hole;return
      case 'finale':if(this.hop<0)this.hop=e.value?9:0;return
      case 'snap': {
        this.tape.snap()
        for(const post of this.tape.posts)fx.burst(post,this.ctx.track.at(6402).forward,180)
        return
      }
      case 'crane': {
        const {position,right,forward}=this.ctx.track.at(6330)
        const at=position.clone().addScaledVector(right,150).addScaledVector(forward,-40)
        at.y=this.ctx.ground(position.x,position.z)-4
        fx.showRainbow(at,Math.atan2(right.x,right.z))
        return
      }
    }
  }
  // Continuous flows: stone off Búkolla's bed, gravel off the truck.
  flow(dt:number,play:RoadworksPlay,tail:T.Vector3|undefined) {
    if(!tail)return
    const k=play.kind
    const pouring=k==='hauler'&&play.mode==='tool'&&play.pouring>=0&&play.pouring<1
    const laying=k==='truck'&&play.mode==='pass'&&play.speed>.2
    if(!pouring&&!laying)return
    const rate=pouring?(play.spot===2?40:24):18*play.speed/3
    const n=Math.floor(rate*dt+Math.random())
    if(!n)return
    const {forward}=this.ctx.track.at(play.station)
    this.w.copy(forward).multiplyScalar(play.spec.facing)
    this.fx.drop(tail,this.w,n,pouring?.11:.05,pouring?paleStone:[0xcbbfa8,0xb9ab95,0xd6cbb6],pouring?1.4:.4)
    if(Math.random()<dt*6)this.fx.puff(this.point(play.tool,play.lateral,this.v),3,1,[.8,.74,.64])
  }
  update(dt:number,play:RoadworksPlay) {
    const view=siteView(play)
    this.repair(view.holes)
    this.strip.update(dt,view)
    this.boulder.update(dt)
    this.strays.show(view.strays)
    this.strays.update(dt)
    this.tape.update(dt)
    this.signal(dt,{target:view.target,ticks:view.ticks,celebrate:this.celebrate})
    this.celebrate=-1
    this.hopCones(dt)
    this.fx.update(dt)
  }
  dispose() {
    // Stage releases the geometries, instanced buffers and maps together.
    this.root.visible=false
  }
}
