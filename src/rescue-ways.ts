import * as T from 'three'
import type { RescueWay } from './rescue-call'
import type { RescueCraft } from './rescue-craft'
import { Parts, pivot, tau, type Point } from './story-machinery-parts'

// Four ways to pick a car up out of a river, none of them in the handbook.
// The show (src/rescue-show.ts) flies the machine and hangs the car under it;
// a way draws what is between the two and says how she hangs. Only the car
// hangs there. Metres, everything in the world's own frame. Nothing is
// allocated once a way is built.

const {smoothstep,clamp,lerp}=T.MathUtils
const ease=(u:number,a=0,b=1)=>smoothstep(u,a,b)
const up=new T.Vector3(0,1,0)

/** What hangs, and where one can take hold of it. All but at and q are in the car's own frame. */
export interface Load {
  readonly at:T.Vector3
  readonly q:T.Quaternion
  /** Its box: wide, high, long. */
  readonly size:T.Vector3
  readonly middle:T.Vector3
  /** Where somebody can stand on top. */
  readonly roof:T.Vector3
  /** The front glass, or the bonnet of what has none, and which way it faces. */
  readonly screen:T.Vector3
  readonly face:T.Vector3
}
export type Phase='arrive'|'catch'|'carry'|'drop'|'bye'
export interface Beat {
  phase:Phase
  /** 0 to 1 through the phase, and its seconds. */
  u:number
  t:number
  dt:number
  /** Seconds since she was held, below 0 before. */
  held:number
  craft:RescueCraft
  load:Load
  /** Where the big hook under the belly is. */
  hook:T.Vector3
  /** The surface under the car: water or ground. */
  floor:number
  /** She came out of the water. */
  wet:boolean
  clock:number
}
const a=new T.Vector3(), b=new T.Vector3(), d=new T.Vector3(), q=new T.Quaternion(), e=new T.Euler()
/** A place on the car, in the world. */
export const onCar=(load:Load,local:T.Vector3,out:T.Vector3)=>out.copy(local).applyQuaternion(load.q).add(load.at)

export class Rope {
  readonly mesh:T.Mesh
  constructor(parent:T.Object3D,name:string,material:T.Material,private readonly r:number,sides=7) {
    this.mesh=new T.Mesh(new T.CylinderGeometry(1,1,1,sides,1,true),material)
    this.mesh.name=name
    this.mesh.frustumCulled=false
    parent.add(this.mesh)
  }
  between(from:T.Vector3,to:T.Vector3) {
    const {mesh,r}=this, long=d.copy(to).sub(from).length()
    mesh.visible=long>.02
    if(!mesh.visible)return
    mesh.position.copy(from).addScaledVector(d,.5)
    mesh.quaternion.setFromUnitVectors(up,d.multiplyScalar(1/long))
    mesh.scale.set(r,long,r)
  }
}

/** What all the gear is painted with. */
export class GearPaint {
  readonly paint=new T.MeshStandardMaterial({name:'Rescue gear',vertexColors:true,roughness:.5,metalness:.12})
  readonly steel=new T.MeshStandardMaterial({name:'Rescue steel',vertexColors:true,roughness:.32,metalness:.8})
  readonly vinyl=new T.MeshPhysicalMaterial({name:'Rescue vinyl',vertexColors:true,roughness:.34,metalness:0,clearcoat:.9,clearcoatRoughness:.12,side:T.DoubleSide})
  readonly wire=new T.MeshStandardMaterial({name:'Rescue wire',color:0x3a4148,roughness:.4,metalness:.7})
  readonly strap=new T.MeshStandardMaterial({name:'Rescue strap',color:0xffc21a,roughness:.7})
  readonly cord=new T.MeshStandardMaterial({name:'Rescue cord',color:0xff7a1f,roughness:.8})
  readonly glow=new T.MeshBasicMaterial({name:'Rescue glow',vertexColors:true,toneMapped:false})
}

export abstract class Way {
  abstract readonly id:RescueWay
  readonly root=new T.Group()
  /** Where in the catch she is held, 0 to 1. */
  readonly grip:number=.70
  /** From the big hook down to the car's wheels while she is carried. */
  hang=8.2
  /** How she hangs, radians, and how much she swings. */
  readonly pitch:number=0
  readonly roll:number=0
  readonly sway:number=1
  /** Metres above the road where she is let go. */
  readonly release:number=1.15
  /** Whether it can be done here: out of water, or anywhere. */
  fits(_wet:boolean) {return true}
  /** How far she comes up to meet the gear in the last moment before she is held, 0 to 1 at held seconds. */
  leap(_held:number) {return 1}
  protected readonly line:Rope
  constructor(protected readonly paint:GearPaint,name:string) {
    this.root.name='Rescue | '+name
    this.root.visible=false
    this.line=new Rope(this.root,'Rescue | line',paint.wire,.022)
  }
  /** Fits itself to this car. */
  fit(_load:Load) {}
  abstract pose(beat:Beat):void
  /** Lowers a tool from the hook to a place over the car, or holds it there: at is where it belongs on the car. */
  protected lower(beat:Beat,tool:T.Object3D,local:T.Vector3,by=.55) {
    const {phase,u,load,hook,held}=beat
    onCar(load,local,a)
    if(phase==='carry'||phase==='drop'||held>=0&&phase!=='bye') {tool.position.copy(a);tool.quaternion.copy(load.q);return}
    const k=phase==='arrive'?0:phase==='bye'?1-ease(u,0,.22):ease(u,0,by)
    const out=phase==='bye'?this.away:a
    if(phase==='bye'&&beat.t<=beat.dt*1.5)this.away.copy(hook).sub(a)
    if(phase==='bye') {tool.position.copy(hook);tool.position.y-=lerp(1.6,Math.max(1.6,this.away.y),k)}
    else {
      // It swings in from behind as the machine flares, and hangs still when it is down.
      const swing=(1-k)*.5
      tool.position.set(lerp(hook.x,out.x,k)+swing*Math.sin(beat.clock*2.3),lerp(hook.y-1.6,out.y,k),lerp(hook.z,out.z,k)+swing*Math.cos(beat.clock*1.9))
    }
    e.setFromQuaternion(load.q,'YXZ')
    e.x=e.z=0
    tool.quaternion.slerp(q.setFromEuler(e),phase==='catch'?ease(u,.1,by):1)
  }
  private readonly away=new T.Vector3()
}

const stripes=(p:Parts,from:Point,to:Point,r:number,n:number)=>{
  for(let i=0;i<n;i++) {
    const at=(k:number):Point=>[lerp(from[0],to[0],k),lerp(from[1],to[1],k),lerp(from[2],to[2],k)]
    p.bar(i%2?0x15181d:0xffb51c,r,at(i/n),at((i+1)/n),10)
  }
}

/** The big hook, a striped frame wider than she is, a strap to every wheel. Garpur rides the roof. */
class HookWay extends Way {
  readonly id='hook'
  private readonly tool=new T.Group()
  private readonly frame=new T.Group()
  private readonly straps:Rope[]
  private readonly wheel=[0,1,2,3].map(()=>new T.Vector3())
  private readonly end=[0,1,2,3].map(()=>new T.Vector3())
  private readonly over=new T.Vector3()
  constructor(paint:GearPaint) {
    super(paint,'hook')
    this.root.add(this.tool)
    this.tool.add(this.frame)
    const p=new Parts(), steel=new Parts()
    // Block, swivel, a hook a child could draw.
    p.box(0xffb51c,[.62,.66,.34],[0,2.30,0],.08);p.box(0x15181d,[.64,.12,.36],[0,2.42,0],.02);p.box(0x15181d,[.64,.12,.36],[0,2.18,0],.02)
    steel.bar(0xc9d0d5,.07,[0,2.62,0],[0,2.86,0],12);steel.add(0xc9d0d5,new T.TorusGeometry(.13,.045,10,24).translate(0,2.94,0))
    steel.bar(0xc9d0d5,.075,[0,1.98,0],[0,1.72,0],12)
    p.add(0xd3182b,new T.TorusGeometry(.27,.085,12,30,tau*.72).rotateZ(-Math.PI*.62).translate(0,1.42,0));p.oval(0xd3182b,[.085,.085,.085],[-.10,1.67,0])
    p.finish(this.tool,'Rescue | hook block',paint.paint);steel.finish(this.tool,'Rescue | hook steel',paint.steel)
    const f=new Parts()
    for(const x of [-1,1])stripes(f,[x*.5,0,-.5],[x*.5,0,.5],.055,8)
    for(const z of [-1,1])stripes(f,[-.5,0,z*.5],[.5,0,z*.5],.055,6)
    f.finish(this.frame,'Rescue | striped frame',paint.paint)
    const s=new Parts()
    for(const x of [-1,1])for(const z of [-1,1])s.bar(0xffc21a,.026,[0,1,0],[x*.5,0,z*.5],6)
    s.finish(this.frame,'Rescue | upper straps',paint.paint)
    this.straps=[0,1,2,3].map(()=>new Rope(this.root,'Rescue | strap',paint.strap,.034,5))
  }
  fit(load:Load) {
    const {size,middle,roof}=load, wide=size.x+.34, long=size.z*.62
    this.frame.scale.set(wide,1.18,long)
    this.over.set(middle.x,roof.y+.62,middle.z)
    for(let i=0;i<4;i++) {
      const x=i%2?1:-1, z=i<2?-1:1
      this.wheel[i].set(middle.x+x*(size.x/2+.03),.34,middle.z+z*long/2)
      this.end[i].set(x*wide/2,0,z*long/2)
    }
    this.hang=roof.y+7.2
  }
  pose(beat:Beat) {
    const {load,phase,u,hook}=beat
    this.lower(beat,this.tool,this.over)
    this.line.between(hook,a.set(0,2.98,0).applyQuaternion(this.tool.quaternion).add(this.tool.position))
    // One strap after the other finds its wheel.
    for(let i=0;i<4;i++) {
      const k=phase==='arrive'?0:phase==='catch'?ease(u,.50+i*.04,.60+i*.04):phase==='carry'?1:1-ease(beat.t,.02,.16)
      const from=a.copy(this.end[i]).applyQuaternion(this.tool.quaternion).add(this.tool.position)
      const to=onCar(load,this.wheel[i],b)
      if(k<1)to.lerp(d.copy(from).setY(from.y-1.25+.12*Math.sin(beat.clock*5+i)),1-k)
      this.straps[i].between(from,to)
    }
  }
}

/** A magnet from a scrap yard. It never catches only what it was meant to. */
class MagnetWay extends Way {
  readonly id='magnet'
  readonly grip=.66
  readonly sway=1.25
  private readonly tool=new T.Group()
  private readonly face:T.MeshBasicMaterial
  private readonly over=new T.Vector3()
  constructor(paint:GearPaint) {
    super(paint,'magnet')
    this.root.add(this.tool)
    const p=new Parts(), steel=new Parts(), lit=new Parts()
    for(let i=0;i<16;i++)p.add(i%2?0x15181d:0xffb51c,new T.CylinderGeometry(1.30,1.36,.44,4,1,true,i*tau/16,tau/16).translate(0,.30,0))
    p.add(0xd3182b,new T.CylinderGeometry(1.02,1.30,.16,40).translate(0,.60,0));p.add(0xd3182b,new T.CylinderGeometry(.34,.52,.34,28).translate(0,.82,0))
    p.box(0xf3f4f1,[.62,.02,.62],[0,.69,0]);p.add(0x23282f,new T.CylinderGeometry(1.36,1.36,.08,40).translate(0,.05,0))
    for(let i=0;i<12;i++)p.oval(0xffb51c,[.06,.05,.06],[1.12*Math.cos(i*tau/12),.68,1.12*Math.sin(i*tau/12)])
    for(let i=0;i<4;i++) {const c=Math.cos(i*tau/4+.785), s=Math.sin(i*tau/4+.785);steel.bar(0x9aa5ad,.035,[.95*c,.66,.95*s],[0,2.02,0],7);steel.add(0xc9d0d5,new T.TorusGeometry(.10,.035,8,16).rotateY(-i*tau/4-.785).translate(.95*c,.72,.95*s))}
    steel.add(0xc9d0d5,new T.TorusGeometry(.17,.055,10,24).translate(0,2.14,0))
    for(let i=0;i<4;i++)lit.add(0xffffff,new T.RingGeometry(.22+.28*i,.36+.28*i,48).rotateX(Math.PI/2).translate(0,.004,0))
    p.finish(this.tool,'Rescue | magnet',paint.paint);steel.finish(this.tool,'Rescue | magnet chains',paint.steel)
    this.face=paint.glow.clone()
    this.face.name='Rescue | magnet face'
    lit.finish(this.tool,'Rescue | magnet rings',this.face)
  }
  fit({roof,middle}:Load) {
    this.over.set(middle.x,roof.y+.02,middle.z)
    this.hang=roof.y+7.1
  }
  // She waits under it, trembles, and jumps.
  leap(held:number) {return held<0?0:Math.min(1,(held/.16)**2)}
  pose(beat:Beat) {
    const {load,phase,u,hook,held,clock}=beat, {tool}=this
    if(held>=.16||phase==='bye') {this.lower(beat,tool,this.over);tool.visible=true}
    else {
      // Three metres above her, humming.
      onCar(load,this.over,a)
      const k=phase==='arrive'?0:ease(u,0,.5), y=held>0?hook.y-this.hang+this.over.y:lerp(hook.y-2.2,Math.max(a.y+2.9,hook.y-this.hang+this.over.y),k)
      tool.position.set(lerp(hook.x,a.x,k),y,lerp(hook.z,a.z,k))
      tool.quaternion.identity()
      e.setFromQuaternion(load.q,'YXZ')
      tool.rotation.set(0,e.y,.05*Math.sin(clock*2.1)*(1-k))
    }
    this.line.between(hook,a.set(0,2.3,0).applyQuaternion(tool.quaternion).add(tool.position))
    const on=phase==='catch'?ease(u,.44,.52):phase==='carry'?1:0, pulse=.75+.25*Math.sin(clock*34)
    this.face.color.setRGB(.05+1.1*on*pulse,.08+2.6*on*pulse,.12+4.2*on*pulse)
  }
}

/** A sink plunger the size of a garden table, on a harpoon line. */
class CupWay extends Way {
  readonly id='cup'
  readonly grip=.74
  readonly sway=1.5
  private readonly tool=new T.Group()
  private readonly cup:T.Mesh
  private readonly stick:T.Group
  private readonly over=new T.Vector3()
  constructor(paint:GearPaint) {
    super(paint,'suction cup')
    this.root.add(this.tool)
    const p=new Parts()
    p.add(0xd3182b,new T.LatheGeometry([[.80,0],[.90,.0],[.93,.06],[.88,.16],[.74,.40],[.60,.56],[.46,.64],[.36,.74],[.30,.86],[.31,.96],[.27,1.02],[.12,1.04]].map(([x,y])=>new T.Vector2(x,y)),44))
    for(const y of [.10,.70,.95])p.add(0xa80f20,new T.TorusGeometry(y<.2?.915:y<.8?.40:.315,.028,8,44).rotateX(Math.PI/2).translate(0,y,0))
    this.cup=p.finish(this.tool,'Rescue | rubber cup',paint.vinyl)
    this.stick=pivot(this.tool,'Rescue | handle',0,.98,0)
    const s=new Parts()
    s.bar(0xe0a35a,.085,[0,0,0],[0,2.05,0],14,.075);s.oval(0xe0a35a,[.105,.105,.105],[0,2.08,0]);s.bar(0xd3182b,.09,[0,1.50,0],[0,1.80,0],14,.085);s.bar(0x0b3f8f,.092,[0,1.60,0],[0,1.70,0],14,.088)
    s.add(0xc9d0d5,new T.TorusGeometry(.13,.035,8,20).translate(0,2.30,0))
    s.finish(this.stick,'Rescue | wooden handle',paint.paint)
  }
  fit({roof,middle}:Load) {this.over.copy(roof).setX(middle.x);this.hang=roof.y+7.4}
  pose(beat:Beat) {
    const {load,phase,u,t,hook,held,craft,clock}=beat, {tool,cup,stick}=this
    onCar(load,this.over,a)
    tool.visible=phase!=='arrive'
    let squash=0, bend=0
    if(phase==='catch'&&u<.44) {
      // Loaded at the door, then shot.
      const k=ease(u,.36,.44), from=craft.spot(d.set(2.4,2.1,-1.18),b)
      tool.position.lerpVectors(from,a,k*k)
      tool.quaternion.setFromUnitVectors(up,d.copy(from).sub(a).normalize())
      if(u<.36)tool.quaternion.slerp(q.setFromEuler(e.set(.2,clock*.2,.9)),.5*(1-ease(u,.1,.36)))
    } else if(phase==='bye'||phase==='drop'&&t>.10) {
      const k=phase==='bye'?1:ease(t,.10,.5)
      if(phase==='bye'){tool.position.copy(hook);tool.position.y-=lerp(1.6+3.3,6,1-ease(u,0,.2))}
      else tool.position.set(lerp(a.x,hook.x,k),lerp(a.y,hook.y-6.0,k)+.5*Math.sin(Math.PI*k),lerp(a.z,hook.z,k))
      tool.quaternion.setFromEuler(e.set(.18*Math.sin(clock*5),0,.18*Math.cos(clock*4)))
    } else {
      tool.position.copy(a)
      // The stick stands up straight, whatever the roof does.
      tool.quaternion.copy(load.q)
      const since=phase==='catch'?(u-.44)*2.2:9
      squash=.55*Math.exp(-5*since)*Math.cos(26*since)
      bend=.34*Math.exp(-2.6*since)*Math.sin(21*since)
      if(phase==='catch') {
        // Pulled long before she lets go of the river.
        const pull=ease(u,.60,this.grip)
        squash-=.42*pull*(held<0?1:Math.exp(-7*held)*Math.cos(20*held))
      } else if(phase==='drop')squash=-.8*ease(t,0,.10)
      else squash-=.10+.05*Math.sin(clock*5)
    }
    const tall=clamp(1-squash,.45,2)
    cup.scale.set(1/Math.sqrt(tall),tall,1/Math.sqrt(tall))
    stick.position.y=.98*tall
    stick.rotation.set(bend,0,bend*.6)
    if(tool.visible)this.line.between(phase==='catch'&&u<.5?craft.spot(craft.winch,b):hook,a.set(0,.98*tall+2.38,0).applyQuaternion(tool.quaternion).add(tool.position))
    else this.line.mesh.visible=false
  }
}

/** A bathing ring for a whole car, with the head of a very pleased duck. */
/** A trawl net round the whole car. */
class NetWay extends Way {
  readonly id='net'
  readonly grip=.72
  readonly sway=1.1
  readonly pitch=.10
  private readonly tool=new T.Group()
  private readonly net:T.Mesh
  private readonly knot:T.Mesh
  private readonly size=new T.Vector3()
  constructor(paint:GearPaint) {
    super(paint,'net')
    this.root.add(this.tool)
    const strands:T.BufferGeometry[]=[]
    // A bag of unit width: round below, drawn together above. Two families of ropes that cross.
    const bag=(k:number)=>{const y=k, r=k<.42?Math.sqrt(1-((.42-k)/.42)**2):lerp(1,.05,((k-.42)/.58)**1.25);return [Math.max(.05,r),y] as const}
    for(const way of [1,-1])for(let i=0;i<15;i++) {
      const points=Array.from({length:27},(_,j)=>{const k=.02+.98*j/26, [r,y]=bag(k), a=i*tau/15+way*k*1.9;return new T.Vector3(r*Math.cos(a),y,r*Math.sin(a))})
      strands.push(new T.TubeGeometry(new T.CatmullRomCurve3(points),40,.013,4))
    }
    const p=new Parts()
    for(const g of strands)p.add(0xff8a2a,g)
    this.net=p.finish(this.tool,'Rescue | net',paint.paint)
    const k=new Parts()
    k.oval(0xff7a1f,[.17,.14,.17],[0,0,0]);k.add(0xc9d0d5,new T.TorusGeometry(.13,.035,8,20).translate(0,.24,0))
    for(let i=0;i<7;i++)k.bar(0xff8a2a,.02,[0,0,0],[.16*Math.cos(i*.9),.42,.16*Math.sin(i*.9)],5)
    // Floats along the rim, as on any net.
    this.knot=k.finish(this.tool,'Rescue | knot',paint.paint)
  }
  fits(wet:boolean) {return wet}
  fit({size,roof}:Load) {
    this.size.set(size.x/2+.62,roof.y+2.6,size.z/2+.46)
    this.hang=roof.y+7.2
  }
  pose(beat:Beat) {
    const {load,phase,u,t,hook,clock}=beat, {tool,size}=this
    // Slides under her flat, then is drawn up round her.
    const close=phase==='arrive'?0:phase==='catch'?ease(u,.34,.68):phase==='bye'?1:1-(phase==='drop'?ease(t,.02,.16):0)
    tool.visible=phase!=='arrive'&&(phase!=='bye'||t<.8)
    tool.position.copy(load.at);tool.quaternion.copy(load.q)
    if(phase==='bye'||phase==='drop'&&t>.02) {
      // Falls open and is whisked away empty.
      const k=phase==='bye'?1:ease(t,.02,.5)
      tool.position.y+=k*(hook.y-load.at.y-3.4)
      e.setFromQuaternion(load.q,'YXZ');e.x=e.z=0
      tool.quaternion.setFromEuler(e)
    }
    const shut=phase==='bye'?.12:phase==='drop'?lerp(1,.2,ease(t,.05,.4)):1, breathe=1+.02*Math.sin(clock*6)
    this.net.scale.set(size.x*lerp(1.9,1,close)*breathe*Math.max(.18,shut),size.y*Math.max(.05,close)*(phase==='bye'?.9:1),size.z*lerp(1.5,1,close)*breathe*Math.max(.14,shut))
    this.net.position.y=lerp(-.85,-.42,close)
    this.knot.position.set(0,size.y*close-.42,0)
    this.knot.visible=close>.6
    a.set(0,size.y*close-.20,0).applyQuaternion(tool.quaternion).add(tool.position)
    if(phase==='arrive')a.copy(hook).setY(hook.y-1)
    if(phase==='catch'&&u<.68)a.lerp(b.copy(hook).setY(Math.max(a.y+.2,hook.y-lerp(1,7,ease(u,0,.34)))),1-ease(u,.5,.68))
    this.line.between(hook,a)
  }
}

export const makeWays=(paint:GearPaint):Record<RescueWay,Way>=>({hook:new HookWay(paint),magnet:new MagnetWay(paint),cup:new CupWay(paint),net:new NetWay(paint)})
