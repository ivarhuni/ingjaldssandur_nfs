import { fastNormals } from './fast-normals'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { FieldContext } from './field'
import { parcels } from './farm-parcels'
import { Figure, cream, gold, ink, red } from './story-figure'
import { makeStoryActors } from './story-actors'
import { baseline, batonRadius, blockWidth, hand, king, lanes, rising, theirHand, type KubbMatch, type Throw } from './kubb-match'
import { Captains, holds, swing } from './kubb-captains'
import { gusts } from './meadow-gusts'
import { tidy } from './meadow-tidy'
import { SoftAnswer } from './visit-clock'

const wood=0xffc17e, grain=0xb77340, blue=0x009bd4
const quarter=Math.PI/2
const cut=(w:number,h:number,d:number)=>new RoundedBoxGeometry(w,h,d,1,.016)
type Ground=(x:number,z:number)=>number

// The summer fête and its chalk lines are fictional. Anchor them on the
// lawn south of the same Samkomuhúsið parcel used by the country renderer.
export function kubbSite(track:FieldContext['track']) {
  const [,lat,lon]=parcels.find(([id])=>id==='vonarland')!
  return {x:(lon-track.lon)*45400+2,z:(track.lat-lat)*111500+18}
}

function decorate(f:Figure,y:Ground) {
  const edge=2.8
  for(const s of [-1,1]) {
    for(let i=0;i<28;i++) {
      const z=(i+.5)/28*2*baseline-baseline
      f.add(cream,new T.BoxGeometry(.044,.017,.226).translate(s*edge,y(s*edge,z)+.01,z))
    }
    for(let i=0;i<22;i++) {
      const x=(i+.5)/22*2*edge-edge
      f.add(cream,new T.BoxGeometry(.26,.019,.05).translate(x,y(x,s*baseline)+.01,s*baseline))
    }
    for(const z of [0,-baseline,baseline]) {
      const x=s*edge,h=y(x,z)
      f.add(wood,cut(.104,.41,.104).translate(x,h+.18,z))
      f.add(z===0?gold:z<0?red:blue,cut(.112,.11,.112).translate(x,h+.35,z))
    }
    // The rope stays outside both baselines. Hang alternating pennants
    // along the sides and leave the sight line between teams open.
    const a=s*3.9,b=s*5.7
    const h=y(a,-5.7)+2.67, high=y(b,2.7)+2.23
    for(const [x,z,top] of [[a,-5.7,h],[b,2.7,high]]) {
      const base=y(x,z)-.1
      f.add(wood,new T.CylinderGeometry(.041,.052,top-base,10).translate(x,(top+base)/2,z))
      f.oval(gold,x,top+.034,z,.082,.082,.082)
    }
    const side=(t:number)=>[a+(b-a)*t,h+(high-h)*t-.55*Math.sin(t*Math.PI),-5.7+8.4*t] as const
    for(let i=0;i<14;i++) {
      const [x1,y1,z1]=side(i/14),[x,y0,z]=side((i+.5)/14),[x2,y2,z2]=side((i+1)/14)
      f.line(ink,.012,[x1,y1,z1],[x,y0,z],[x2,y2,z2])
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute([
        x1,y1,z1+.055,x+s*.13,y0-.48,z,x2,y2,z2-.055,
      ],3))
      fastNormals(g)
      f.add([red,gold,cream,blue][i%4],g)
    }
  }
  const h=(x:number)=>y(x,-5.7)+2.67-.44*Math.cos(x/3.9*quarter)
  for(let i=0;i<15;i++) {
    const x=(i-7)*.52
    f.line(ink,.012,[x-.26,h(x-.26),-5.7],[x,h(x),-5.7],[x+.26,h(x+.26),-5.7])
    f.patch([red,gold,blue,cream][i%4],-5.7,[x-.216,h(x-.216)],[x,h(x)-.39],[x+.216,h(x+.216)])
  }
}

// Faces and striped caps are painted on the wood. The king gets a carved
// moustache, square collar and four pyramids on his red and gold crown.
function piece(f:Figure,parent:T.Group,cap:number,royal=false) {
  const w=royal?blockWidth+.1:blockWidth, h=royal?.93:.72, z=w/2
  f.add(wood,cut(w,h,w).translate(0,h/2,0))
  for(const sign of [-1,1]) {
    const x=w*sign
    f.line(0xd89558,.005,[x*.36,.062,z],[x*.29,h*.19,z],[x*.37,h*.38,z])
    f.line(0xebac62,.009,[x*.16,.03,z],[x*.11,h*.14,z],[x*.14,h*.28,z])
    f.oval(ink,x*.19,h*.57,z,.022,.04,.012)
    f.oval(0xf58451,x*.32,h*.5,z,.033,.014,.009)
    if(royal) {
      f.oval(grain,x*.19,h*.438,z+.014,.106,.046,.038,-sign*.22)
      f.oval(cream,x*.19,h*.66,z,.055,.014,.013,-sign*.09)
      for(const side of [-1,1]) {
        f.add(red,new T.ConeGeometry(.151,.215,4).rotateY(Math.PI/4).translate(x*.25,h+.1,side*.113))
        f.oval(gold,x*.25,h+.212,side*.113,.036,.036,.036)
      }
    }
  }
  f.line(ink,.011,[-.051,h*.445,z],[0,h*.407,z],[.051,h*.445,z])
  f.add(cap,cut(w+.018,h*.282,w+.018).translate(0,h*.869,0))
  f.add(royal?gold:cream,cut(w+.023,.038,w+.023).translate(0,h*.77,0))
  f.add(royal?red:cap,cut(w+.013,.103,w+.013).translate(0,h*.13,0))
  f.add(royal?gold:cream,new T.BoxGeometry(.062,.062,.018).rotateZ(Math.PI/4).translate(0,h*.897,z+.01))
  if(royal) {
    f.add(gold,cut(w+.025,.055,w+.025).translate(0,h,0))
    f.oval(0x008aa4,0,h*.899,z+.024,.037,.046,.021)
  }
  return f.joint(parent,royal?'Kóngur':'Kubbur')
}

function batonModel(f:Figure,parent:T.Group) {
  const r=batonRadius
  f.add(wood,new T.CylinderGeometry(r,r,.74,16))
  for(const s of [-1,1]) {
    f.add(blue,new T.CylinderGeometry(r+.003,r+.003,.106,16).translate(0,s*.293,0))
    f.add(cream,new T.CylinderGeometry(r+.004,r+.004,.034,16).translate(0,s*.225,0))
    f.add(grain,new T.CylinderGeometry(r-.016,r-.016,.01,16).translate(0,s*.369,0))
  }
  return f.joint(parent,'Kastprik')
}

// The prize fits Jói's animated head. Like the rest of the story rig, its
// dimensions are in centimetres. Each carved point has a red wooden bead.
function crown(f:Figure,adult:T.Group) {
  const head=adult.getObjectByName('Head') as T.Group
  f.loft(wood,[[0,15,15],[6,15.8,15.8],[7.5,16.5,16.5]],0,16)
  f.loft(gold,[[0,15.6,15.6],[2.7,15.8,15.8],[3,15.5,15.5]],0,16)
  for(let i=0;i<8;i++) {
    const yaw=i*Math.PI/4,x=Math.sin(yaw),z=Math.cos(yaw)
    f.add(gold,new T.ConeGeometry(7.2,12,4).rotateY(Math.PI/4).scale(1.2,1,.52)
      .translate(0,12.6,15).rotateY(yaw))
    f.oval(red,15*x,18.5,15*z,1.81,1.81,1.81)
    f.oval(i%2?red:blue,15.8*x,5.1,15.8*z,1.78,1.78,1.78)
  }
  const prize=f.joint(head,'Trékórónan')
  prize.position.set(0,25,0)
  prize.rotation.z=-.11
  return prize
}

// Keep one draw per piece, even with painted stripes. Record the team's
// painted vertices once so we can change the colours between matches.
function paint(model:T.Group,initial:number) {
  const mesh=model.children[0] as T.Mesh
  const color=mesh.geometry.getAttribute('color'), original=new T.Color(initial)
  const selection:number[]=[]
  for(let i=0;i<color.count;i++) {
    const difference=Math.abs(color.getX(i)-original.r)+Math.abs(color.getY(i)-original.g)+Math.abs(color.getZ(i)-original.b)
    if(difference<.001)selection.push(i)
  }
  let tint=initial
  return (value:number)=>{
    if(tint===value)return
    tint=value
    const next=new T.Color(tint)
    for(const i of selection)color.setXYZ(i,next.r,next.g,next.b)
    color.needsUpdate=true
  }
}

// Solve the launch velocity from the chosen landing time and the actual
// height difference between ends. The guide samples the same trajectory.
export function flight(out:T.Vector3,shot:Throw,t:number,y:Ground) {
  const {fromX,fromZ,x,z,time}=shot
  const a=t/time, start=y(fromX,fromZ)+hand.y, end=y(x,z)+(shot.lane===king?.52:.39)
  out.set(fromX+(x-fromX)*a,start+(end-start)*a+4.905*t*(time-t),fromZ+(z-fromZ)*a)
  return out
}

function shadow() {
  const mesh=new T.Mesh(new T.CircleGeometry(1,24).rotateX(-quarter),
    new T.MeshBasicMaterial({color:0x192427,opacity:.32,transparent:true,depthWrite:false}))
  mesh.scale.set(.31,1,.28)
  return mesh
}

// The names of what a figure moves with. Everything it does is eased, so no
// gesture starts or ends with a jump.
/** How far behind the middle they stand, clear of our blocks when those lie down. */
const line=4.95
const limbs=new Set(['Body','Head','Shoulder','Elbow','Hand','Fingers','Index'])

export class KubbWorld {
  private readonly origin
  private readonly root=new T.Group()
  /** The pitch is mown for the day, as far as the pennants hang. */
  private readonly lawn
  private readonly eye=new T.Vector3()
  private readonly look=new T.Vector3()
  private readonly family=makeStoryActors(undefined,'kubb')
  private readonly prize
  private readonly blocks
  private readonly baton
  private readonly paintBaton
  private readonly spot=shadow()
  private readonly cue=new T.MeshBasicMaterial({toneMapped:false,color:0x4efff6})
  private readonly guide=new T.InstancedMesh(new T.SphereGeometry(.049,10,7),this.cue,14)
  private readonly joints:{limb:T.Object3D,turn:T.Quaternion,at:T.Vector3}[]=[]
  private readonly arm
  private readonly captains
  private readonly answer
  private readonly pose=new T.Object3D()
  private readonly y:Ground
  private last?:Throw
  private cheer=0
  private salute=0
  private follow=0

  constructor(private readonly ctx:FieldContext,game:KubbMatch) {
    const {x,z}=kubbSite(ctx.track)
    this.origin=this.root.position.set(x,ctx.ground(x,z),z)
    this.y=(dx,dz)=>ctx.ground(x+dx,z+dz)-this.origin.y+.035
    this.root.name='Kubb · Samkomuhúsið'
    this.lawn=tidy.keep(x,z+.6,8.6,.045)
    ctx.root.add(this.root)
    const f=new Figure(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
    decorate(f,this.y)
    f.joint(this.root,'Vorblóm')
    this.blocks=[...lanes,...lanes,0].map((x,i)=>{
      const royal=i===king*2,home=i<king,z=royal?0:home?baseline:-baseline
      const model=piece(f,this.root,royal?red:home?blue:0xf34624,royal)
      const spot=shadow()
      this.root.add(spot)
      return {x,z,model,spot,home,royal,fallen:0,paint:royal||home?undefined:paint(model,0xf34624)}
    })
    this.baton=batonModel(f,this.root)
    this.paintBaton=paint(this.baton,blue)
    this.root.add(this.spot,this.guide)
    this.guide.frustumCulled=false
    this.root.add(this.family.root)
    this.prize=crown(f,this.family.joi)
    this.family.root.visible=true
    // Behind the near line, both facing the king. The pair is mirrored, so
    // that Aron, who throws, stands on the inside with the stick.
    this.family.root.position.set(-1.4,0,line)
    this.family.root.rotation.y=Math.PI
    this.family.root.scale.x=-1
    for(const actor of [this.family.joi,this.family.aron]) {
      actor.position.y=this.y(-1.4+actor.position.x,line-actor.position.z)
      actor.traverse(limb=>{if(limbs.has(limb.name))this.joints.push({limb,turn:limb.quaternion.clone(),at:limb.position.clone()})})
    }
    const inner=(name:string)=>this.family.aron.getObjectsByProperty('name',name)[1]
    this.arm={shoulder:inner('Shoulder'),elbow:inner('Elbow'),hand:inner('Hand')}
    this.captains=new Captains(this.root,game.round,(dx,dz)=>this.y(dx,dz)-.035)
    this.answer=new SoftAnswer(hz=>ctx.chime?.(hz))
  }

  private tumble(game:KubbMatch,dt:number) {
    const {shot}=game
    for(const [i,block] of this.blocks.entries()) {
      const {x,z,home,royal,model,spot}=block
      const lane=i%king
      const falling=shot?.hit && (royal?shot.lane===king:shot.lane===lane && home!==shot.home)
      const down=!royal && !(home?game.brekka:game.rivals)[lane]
      const lies=falling?Math.max(0,shot.age-shot.time):down?1:0
      // For the next match it stands up again the way it fell.
      const t=block.fallen=Math.max(Math.min(1,lies),block.fallen-dt/rising)
      const sign=royal||!home?-1:1
      const a=Math.min(1,t/.32)
      const slide=Math.min(1,t/.56)
      // A block pivots over the far bottom edge, skips once, then lies
      // flat. Raising the centre by half its depth keeps it off the grass.
      const angle=quarter*a*(1.28-.28*a)+.13*Math.sin(Math.PI*T.MathUtils.clamp((t-.32)/.18,0,1))
      const depth=blockWidth*.5+(royal?.05:0)
      // They slide no farther than to the feet of those who stand behind them.
      const dz=z+sign*(depth*(1-Math.cos(angle))+(royal?.27:.1)*slide*(2-slide))
      model.rotation.set(sign*angle,Math.sign(x)*.14*a,0,'YXZ')
      model.position.set(x,this.y(x,dz)+depth*Math.sin(angle)+.065*Math.sin(Math.PI*a),dz)
      const sz=dz+sign*.31*a
      spot.scale.z=.28+.25*a
      spot.position.set(x,this.y(x,sz)+.01,sz)
    }
  }
  private trajectory(game:KubbMatch) {
    const {shot,ready,targetX,targetZ}=game
    this.guide.visible=ready
    this.baton.visible=this.spot.visible=!!shot || game.phase!=='outro' && game.armed
    if(!this.baton.visible)return
    const path=shot??{x:targetX+game.offset,z:targetZ,lane:game.lane,age:0,
      fromX:(game.home?hand:theirHand).x,fromZ:(game.home?hand:theirHand).z,time:game.lane===king?.62:.82,home:game.home,hit:false,look:0}
    const {age,time,home}=path
    const direction=home?-1:1
    if(ready) {
      for(let i=0;i<this.guide.count;i++) {
        flight(this.pose.position,path,time*(i+1)/this.guide.count,this.y)
        this.pose.rotation.set(0,0,0)
        this.pose.scale.setScalar(.65+.044*i)
        this.pose.updateMatrix()
        this.guide.setMatrixAt(i,this.pose.matrix)
      }
      this.guide.instanceMatrix.needsUpdate=true
    }
    const tail=Math.max(0,age-time)
    const p=flight(this.baton.position,path,Math.min(time,age),this.y)
    const turn=Math.min(1,age/time)
    const tip=quarter-1.15*(1-turn)+turn*2*Math.PI
    const settle=Math.min(1,tail/.58)
    this.baton.rotation.set(direction*tip,(1-turn)*.56+settle*(path.hit?-.66:.81),.52*(1-turn),'YXZ')
    if(tail>0) {
      // A stick stops short of the feet behind the line.
      p.z+=direction*settle*(2-settle)*(path.lane===king?.87:.6)
      p.x+=(path.x<0?1:-1)*settle*(path.hit?.45:.12)
      const floor=this.y(p.x,p.z)+batonRadius
      const first=Math.min(1,tail/.22)
      const bounce=T.MathUtils.clamp((tail-.22)/.31,0,1)
      p.y=floor+(p.y-floor)*(1-first*first)+.14*4*bounce*(1-bounce)
    }
    this.spot.position.set(p.x,this.y(p.x,p.z)+.01,p.z)
    this.spot.scale.set(.12,1,.36)
  }

  // Aron's inside arm holds the stick out in front of him, swings up after it
  // when it flies, and sinks.
  private hold(game:KubbMatch) {
    const {shot}=game, after=!!shot?.home && shot.age<swing
    if(!after && !holds(game,true))return
    const {shoulder,elbow,hand:palm}=this.arm
    // Along the stick, a little below its middle.
    grip.set(0,-.2,0).applyEuler(rest).add(place.set(hand.x,this.y(hand.x,hand.z)+hand.y,hand.z)).add(this.root.position)
    if(after)grip.add(follow)
    const torso=shoulder.parent!
    torso.updateWorldMatrix(true,false)
    torso.worldToLocal(grip).sub(shoulder.position).normalize()
    shoulder.quaternion.setFromUnitVectors(down,grip)
    elbow.rotation.set(-.06,0,0)
    palm.rotation.set(0,0,0)
  }

  private people(game:KubbMatch,dt:number) {
    const {family,cheer}=this, {motion}=this.ctx
    const celebrating=game.complete||cheer>0
    family.pose(game.complete?4.17+this.salute:cheer>0?5.4-cheer:0,true,motion!==false)
    // The cup is won: they turn round to whoever looks on.
    const turn=2.59*T.MathUtils.smoothstep(this.salute,.1,.9)
    for(const actor of [family.joi,family.aron]) {
      const body=actor.getObjectByName('Body')!, head=actor.getObjectByName('Head')!
      actor.rotation.y=turn
      if(game.complete) {
        // Turned round they have changed sides: they still look at each other.
        for(const part of [body,head]) {part.rotation.y*=-1;part.rotation.z*=-1}
      } else if(!celebrating) {
        // Both watch the field, not each other.
        body.rotation.y=body.rotation.z=0
        head.rotation.set(actor===family.joi?.14:0,0,0)
      }
    }
    this.hold(game)
    const k=dt>0?-Math.expm1(-dt*11):1
    for(const {limb,turn,at} of this.joints) {
      limb.quaternion.copy(turn.slerp(limb.quaternion,k))
      limb.position.copy(at.lerp(limb.position,k))
    }
  }

  /** The celebration has people of its own, and needs the lawn: all blocks stand in one row along the far line. */
  leave() {
    const {root,aron,joi}=this.family
    for(const [i,{home,royal,model,spot}] of this.blocks.entries()) {
      const x=((royal?4:home?i:i+1)-4)*.62
      model.rotation.set(0,0,0)
      model.position.set(x,this.y(x,-baseline),-baseline)
      spot.scale.z=.28
      spot.position.set(x,this.y(x,-baseline)+.01,-baseline)
    }
    this.baton.visible=this.spot.visible=false
    root.updateWorldMatrix(true,true)
    root.visible=false
    this.captains.leave()
    return {aron:aron.getWorldPosition(new T.Vector3()),joi:joi.getWorldPosition(new T.Vector3())}
  }

  /** The grass grows back. */
  dispose() {this.lawn()}

  update(game:KubbMatch,dt:number) {
    // The lens stands still here: the grass keeps one tone while the wind goes through it.
    gusts.uniforms.silvering.value=0
    const {shot}=game
    const {motion}=this.ctx
    for(const block of this.blocks)block.paint?.(game.team.color)
    this.paintBaton(game.home?blue:game.team.color)
    this.tumble(game,dt)
    this.trajectory(game)
    if(shot?.hit && shot.age>=shot.time && this.last!==shot) {
      this.last=shot
      if(shot.home)this.cheer=1.29
      const royal=shot.lane===king
      this.ctx.townSound?.('topple',royal?.9:.6,royal?0:shot.x/4)
      if(royal)this.answer.play(.3)
    }
    this.answer.frame(dt)
    this.cheer=Math.max(0,this.cheer-dt)
    this.prize.visible=game.complete
    if(game.complete)this.salute+=dt
    this.people(game,dt)
    // The same grip as ours, seen from the other end.
    grip.set(0,-.2,0).applyEuler(theirs)
    this.captains.update(game,dt,grip.add(place.set(theirHand.x,this.y(theirHand.x,theirHand.z)+theirHand.y,theirHand.z)))
    const emphasis=motion!==false && shot?.home && game.phase==='drive'?Math.sin(Math.PI*Math.min(1,shot.age/(shot.time+.63))):0
    this.follow+=(emphasis-this.follow)*-Math.expm1(-dt*10)
    const lead=this.follow
    if(game.complete) {
      // The same view of the pair as always, moved with them.
      this.eye.set(.97,1.42,8.82).add(this.origin)
      this.look.set(-1.17,1.215,line).add(this.origin)
    } else {
      this.eye.set(0,3.45-.1*lead,10.2-.6*lead).add(this.origin)
      this.look.set(game.targetX*.32*lead,.38,-.35-lead).add(this.origin)
    }
    this.ctx.draw(this.eye,this.look,42,dt)
  }
}
// How the stick lies in the hand, as trajectory() draws it before a throw.
const rest=new T.Euler(-(quarter-1.15),.56,.52,'YXZ')
const theirs=new T.Euler(quarter-1.15,.56,.52,'YXZ')
/** Where an arm swings to when the stick is gone. */
const follow=new T.Vector3(.05,.5,-.42)
const grip=new T.Vector3(), place=new T.Vector3(), down=new T.Vector3(0,-1,0)
