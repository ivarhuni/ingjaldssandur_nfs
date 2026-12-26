import * as T from 'three'
import type { Nail } from '../../joiner-bits'
import { makeTool, type Tool } from '../../hands-tools'
import type { Mate } from '../../joiner-men'
import { Crane, eaves, high, ridge, site, wide, type Wall } from './hut'
import type { HaulStep } from './haul'
import { ease, mix, smooth, type Step, type Yard } from './yard'

// Negla: four walls lie round the place of the hut. The two of them raise one,
// Aron Máni drives three nails, one blow each, and they go on to the next. Then
// the two halves of the roof come over the rail on the rope and lie down.

/** Seconds, with the key held: a wall goes up, one nail, half a roof. */
const raising=3.5, roofing=9.6, stroll=2.3
/** Seconds of each of the three blows: nobody hammers like a clock. */
const blows=[1.02,.84,1.18] as const
const nailsAt=[1.28,.88,.48] as const
/** South, west, north, east: each is nailed to the post of the one before it. */
const order=[3,2,1,0] as const
type Stage='walk'|'raise'|'nail'|'over'|'roof'|'back'|'end'
const v=new T.Vector3(), w=new T.Vector3(), q=new T.Quaternion(), q2=new T.Quaternion(), X=new T.Vector3(1,0,0), Y=new T.Vector3(0,1,0), Z=new T.Vector3(0,0,1)
/** Aron Máni works at the right end of a wall as one looks at it from outside, Jói afi at the left. */
const end=(i:0|1)=>i?-1:1

/** A hammer, the hand that holds it and the nails it drives. */
class Hammer {
  readonly tool:Tool=makeTool('hammer')
  readonly grip=new T.Vector3()
  readonly nails:Nail[]=[]
  /** How many are home, and how far the next blow is. */
  home=0
  at=0
  constructor(private readonly y:Yard,readonly who:Mate) {this.tool.root.scale.setScalar(who.hero.who==='aron'?1.15:1.35);this.tool.root.name='Hammer of '+who.hero.who;y.hut.root.add(this.tool.root)}
  start(places:readonly T.Vector3[],out:T.Vector3) {
    this.nails.length=0;this.home=0;this.at=0
    for(const p of places)this.nails.push(this.y.hut.nails.add(p,out,.10))
  }
  get done() {return this.home>=this.nails.length}
  /** One frame: lifted back, and one blow. */
  update(dt:number,hold:number,out:T.Vector3) {
    const {tool,y}=this, nail=this.nails[Math.min(this.home,this.nails.length-1)]
    if(!nail)return
    const was=this.at
    if(!this.done)this.at+=dt*hold/blows[this.home%3]
    // Back, forward, and a rest on the nail.
    const u=this.at, back=this.done?.35:u<.50?smooth(u,.10,.50):1-Math.min(1,(u-.50)/.12)
    this.point.lerp(nail.at,this.point.lengthSq()?ease(9,dt):1)
    // On the nail the handle hangs down from the head and the face looks into the wall. The hand stays there and turns.
    this.turn(out,0);v.copy(tool.tip).multiplyScalar(tool.root.scale.x).applyQuaternion(q)
    this.grip.copy(this.point).sub(v).addScaledVector(out,.006+back*.10);this.grip.y+=back*.09
    this.turn(out,back);tool.root.quaternion.copy(q);tool.root.position.copy(this.grip)
    if(this.done)return
    if(u>.5&&nail.depth<1) {
      // The head takes the nail along on its last centimetres.
      const far=v.copy(tool.tip).multiplyScalar(tool.root.scale.x).applyQuaternion(q).add(this.grip).sub(nail.at).dot(out)
      nail.depth=u>=.62?1:Math.max(nail.depth,1-far/nail.size);y.hut.nails.show(nail)
    }
    if(was<.62&&u>=.62)y.noise?.nail(y.pan(nail.at))
    if(u>=1){this.at=0;this.home++}
  }
  private turn(out:T.Vector3,back:number) {return q.setFromAxisAngle(Y,Math.atan2(out.x,out.z)).multiply(q2.setFromAxisAngle(X,-1.42+back*1.2)).multiply(q2.setFromAxisAngle(Z,Math.PI))}
  private readonly point=new T.Vector3()
  forget() {this.point.set(0,0,0)}
}

export class BuildStep implements Step {
  private stage:Stage='walk'
  private at=0
  /** The wall that is being raised, or the half of the roof. */
  private now=0
  private up=0
  private readonly hammers:readonly [Hammer,Hammer]
  private readonly out=new T.Vector3()
  private readonly rope=new T.Vector3()
  private readonly corners=[0,1,2,3].map(()=>new T.Vector3())
  /** The walls stand, and nobody sees what is before the first one. */
  hidden?:()=>void
  constructor(private readonly y:Yard,private readonly haul:HaulStep) {
    this.hammers=[new Hammer(y,y.aron),new Hammer(y,y.joi)]
    for(const h of this.hammers)h.tool.root.visible=false
    for(const r of y.hut.roof)r.visible=false
  }
  private get wall() {return this.y.hut.walls[order[Math.min(3,this.now)]]}
  enter(jumped:boolean) {
    const {y}=this
    this.now=0;this.up=0;this.go('walk')
    y.hut.nails.clear()
    for(const wall of y.hut.walls)y.hut.stand(wall,1)
    for(const r of y.hut.roof)r.visible=false
    if(jumped)for(const i of [0,1] as const){const p=this.lifting(this.wall,i,0);(i?y.joi:y.aron).place(p.x,p.y,p.z,this.inward(this.wall))}
    y.ask('negla')
  }
  private go(s:Stage) {this.stage=s;this.at=0}
  private inward(wall:Wall) {return wall.yaw+Math.PI}
  /** How high the floor is under somebody's feet: a wall that lies there is a floor too. */
  private readonly feet=(x:number,z:number)=>{
    const {hut}=this.y
    for(let i=this.up>0?this.now+1:this.now;i<4&&this.stage!=='roof'&&this.stage!=='back'&&this.stage!=='end';i++) {
      const wall=hut.walls[order[i]], s=Math.sin(wall.yaw), c=Math.cos(wall.yaw), dx=x-site.x, dz=z-site.z, along=dx*c-dz*s, out=dx*s+dz*c
      if(Math.abs(along)<wall.half+.05&&out>wall.out-.05&&out<wall.out+wall.tall+.05)return hut.floor+.05
    }
    return hut.floor
  }
  /** Where his hands hold on to the wall. up: 0 it lies, 1 it stands. */
  private hold(wall:Wall,i:0|1,up:number,to:T.Vector3) {
    const child=i===0, angle=up*Math.PI/2, far=wall.side%2?1.86:1.82, reach=Math.sin(angle)>.02?Math.min(far,(child?.78:1.15)/Math.sin(angle)):far
    return this.y.hut.on(wall,end(i)*(wall.side%2?1.12:1.02),Math.sin(angle)*reach,Math.cos(angle)*reach+.02,to)
  }
  private lifting(wall:Wall,i:0|1,up:number) {
    this.hold(wall,i,up,v);const s=Math.sin(wall.yaw), c=Math.cos(wall.yaw), back=i?.46:.36
    return new T.Vector3(site.x+v.x+s*back,this.y.hut.floor,site.z+v.z+c*back)
  }
  /** Where he stands to hammer. */
  private hammering(wall:Wall,i:0|1) {
    // The nail is before his right hand.
    const p=this.y.hut.on(wall,i?-this.edge(wall)-.30:this.edge(wall)-.24,0,i?.62:.50,v)
    return new T.Vector3(site.x+p.x,this.y.hut.floor,site.z+p.z)
  }
  private edge(wall:Wall) {return wall.side%2?1.42:1.268}
  update(dt:number) {
    const {y,haul,hammers}=this, {hut,aron,joi}=y, hold=y.hold
    this.at+=dt
    if(this.stage!=='roof'&&this.stage!=='back')haul.park(dt)
    if(this.stage==='walk') {
      const there=this.pair((m,i)=>{const p=this.lifting(this.wall,i,0);return this.walk(m,p.x,p.z,this.inward(this.wall),dt)},dt)
      if(there||this.at>4.5)this.go('raise')
    } else if(this.stage==='raise') {
      const wall=this.wall, two=y.you&&y.me.hold&&y.you.hold?1.35:1
      this.up=Math.min(1,this.up+dt*hold*two/raising)
      // Slowly off the floor, and slowly against the posts.
      const k=smooth(this.up,0,1)*.6+this.up*.4
      hut.stand(wall,1-k)
      this.pair((m,i)=>{
        const p=this.lifting(wall,i,k), low=1-smooth(k,.02,.30);m.root.position.copy(p);m.root.rotation.set(0,this.inward(wall),0)
        const at=this.hold(wall,i,k,new T.Vector3());hut.at(at.x,at.y,at.z,at)
        this.along(wall,w);const a=at.clone().addScaledVector(w,-.17), b=at.addScaledVector(w,.17)
        m.step(dt,{hands:[{at:b,along:Y,shut:.2},{at:a,along:Y,shut:.2}],lean:.10+.95*low+.18*k,crouch:.95*low,look:at,effort:.7*hold});return true
      },dt,true)
      if(this.up>=1) {
        hut.stand(wall,0);y.noise?.board(2.2,1,y.pan(aron.root.position));this.up=0
        this.along(wall,w);this.out.set(Math.sin(wall.yaw),0,Math.cos(wall.yaw))
        hammers.forEach((h,i)=>{h.start(i&&!y.you?[]:nailsAt.map(up=>{const p=hut.on(wall,end(i as 0|1)*this.edge(wall),up,.002,new T.Vector3());return hut.at(p.x,p.y,p.z,p)}),this.out);h.forget()})
        this.now++;this.go('nail')
      }
    } else if(this.stage==='nail') {
      const wall=hut.walls[order[this.now-1]]
      let ready=true
      this.pair((m,i)=>{
        const h=hammers[i], works=h.nails.length>0, p=works?this.hammering(wall,i):this.lifting(wall,i,1), there=this.walk(m,p.x,p.z,this.inward(wall),dt)
        h.tool.root.visible=works&&this.at>.35
        if(works&&(there||this.at>1.4)) {
          h.update(dt,y.half(i),this.out)
          this.along(wall,w)
          // Aron's left hand steadies the wall.
          const left=h.nails[0].at.clone().addScaledVector(w,-.52);left.y=hut.floor+.85
          m.step(dt,{hands:[{at:h.grip,along:Y},i?undefined:{at:left,along:Y,shut:.2}],look:h.nails[Math.min(h.home,2)].at,lean:.10,crouch:.25*smooth(h.home,0,2),effort:.3})
        } else if(!works&&there) {
          const at=this.hold(wall,i,1,new T.Vector3());hut.at(at.x,at.y,at.z,at);this.along(wall,w)
          const a=at.clone().addScaledVector(w,-.2), b=at.addScaledVector(w,.2)
          m.step(dt,{hands:[{at:b,along:Y,shut:.2},{at:a,along:Y,shut:.2}],look:aron.root.position,lean:.16})
        } else m.step(dt,{hands:[undefined,undefined]})
        ready&&=!works||h.done
        return true
      },dt,true)
      if(ready){for(const h of hammers)h.tool.root.visible=false;if(this.now<4)this.go('walk');else{this.go('over');this.hidden?.();y.rest()}}
    } else if(this.stage==='over') {
      // Grandfather goes to the rope, Aron out of the way of the roof.
      const there=this.watch(dt)
      if(there&&this.at>1||this.at>4){this.now=0;this.up=0;this.go('roof');y.ask('thak')}
    } else if(this.stage==='roof') {
      this.up=Math.min(1,this.up+dt*hold/roofing)
      this.lower(this.now,this.up)
      this.watch(dt)
      if(this.up>=1){y.noise?.thud(.6);y.noise?.board(2.4,1);if(this.now){this.go('end');y.rest();y.noise?.done()}else this.go('back')}
    } else if(this.stage==='back') {
      // The empty arm goes out for the other half.
      const u=smooth(this.at,.3,2);hut.crane.set(1-u,-2*u)
      const e=hut.crane.wheel(1,v);haul.carry(e.setY(e.y-.9-.4*Math.sin(Math.PI*u)),undefined,this.belay());this.watch(dt)
      if(this.at>2){this.now=1;this.up=0;this.go('roof')}
    } else this.watch(dt)
    this.lens(dt)
    return this.stage==='end'&&this.at>1.8
  }
  private pair(f:(m:Mate,i:0|1)=>boolean,dt:number,own=false) {
    let all=true
    for(const i of [0,1] as const){const m=i?this.y.joi:this.y.aron;all=f(m,i)&&all;if(!own)m.step(dt,{hands:[undefined,undefined]})}
    return all
  }
  private walk(m:Mate,x:number,z:number,yaw:number,dt:number) {return this.y.walk(m,x,z,yaw,dt,this.feet,stroll)}
  private along(wall:Wall,to:T.Vector3) {return to.set(Math.cos(wall.yaw),0,-Math.sin(wall.yaw))}
  /** Jói at the foot of the mast with the rope, Aron on the other side before the hut. */
  private watching(i:0|1) {return i?{x:site.x+Crane.mast-.72,z:site.z+.10,yaw:Math.PI/2}:{x:site.x-2.75,z:site.z+2.1,yaw:Math.PI*.70}}
  private belay() {return this.rope.set(site.x+Crane.mast-.17,this.y.hut.floor+1.2,site.z+.10)}
  /** Both on their way there, or there. True when Jói has the rope. */
  private watch(dt:number) {
    const {aron,joi,hut}=this.y, r=this.belay(), go=this.stage==='roof'?this.up*9:0, me=this.watching(0), his=this.watching(1)
    this.walk(aron,me.x,me.z,me.yaw,dt)
    aron.step(dt,{hands:[undefined,undefined],look:this.haul.hook.position})
    if(!this.walk(joi,his.x,his.z,his.yaw,dt)){joi.step(dt,{hands:[undefined,undefined]});return false}
    const a=(go*.5)%1, b=(go*.5+.5)%1
    joi.step(dt,{hands:[{at:r.clone().setY(hut.floor+1.45-.35*a),along:Y},{at:r.clone().setY(hut.floor+1.45-.35*b),along:Y}],look:this.haul.hook.position,lean:.04,effort:.3})
    return true
  }
  /** Half a roof on the rope: up from the yard, in over the walls, down into its place. */
  private lower(i:number,u:number) {
    const {hut}=this.y, {crane}=hut, half=hut.roof[i], s=i?-1:1, middle=s*(wide+eaves)/2, mid=high+.45
    half.visible=true
    const rise=smooth(u,0,.34), swing=smooth(u,.26,.72), down=smooth(u,.68,1), lift=mix(mix(-6.5,1.15,rise),0,down)
    crane.set(swing,rise*7-down*1.1)
    const end=crane.wheel(1,v), k=smooth(u,.45,.9)
    // It hangs under the wheel, and is guided over its own side of the hut.
    const x=end.x-site.x+middle*k, z=(end.z-site.z)*(1-smooth(u,.72,.9)), turn=-Math.PI/4*(1-smooth(u,.30,.72))
    q.setFromAxisAngle(Y,turn);half.quaternion.copy(q)
    w.set(middle,0,0).applyQuaternion(q)
    const px=mix(x,middle,smooth(u,.72,.94)), sway=.05*Math.sin(u*21)*(1-down)
    half.position.set(px-w.x+sway,lift,z-w.z)
    half.updateMatrixWorld(true)
    this.corners.forEach((c,n)=>half.localToWorld(c.set(s*(n%2?.30:1.45),(n%2?ridge-.10:high+.18),(n<2?1:-1)*1.15)))
    const hook=w.set(px,mid+lift+2.05,z);hut.at(hook.x+sway,Math.min(hook.y,Crane.arm-.55),hook.z,hook)
    this.haul.carry(hook,u<1?this.corners:undefined,this.belay())
  }
  private lens(dt:number) {
    const {y}=this, wall=y.hut.walls[order[Math.min(3,this.stage==='nail'?this.now-1:this.now)]]
    if(this.stage==='roof'||this.stage==='back'||this.stage==='over'||this.stage==='end') {
      // From the side away from the crane, so that the whole lift goes on behind the hut's own corner and nothing hangs before the lens.
      y.orbit(198,12.6,4.9,.9,2.1,0,48,dt,1.65)
    }
    else {
      // One view for a wall, from the floor to the last nail. It goes on to the next one while they walk there.
      const side=90-90*wall.side, s=Math.sin(wall.yaw), c=Math.cos(wall.yaw)
      y.orbit(side-(wall.side?27:36),wall.side?8.2:7.2,2.5,s*1.4+c*.2,1.15,c*1.4-s*.2,42,dt,1.1)
    }
  }
  whole() {
    const {hut}=this.y
    for(const wall of hut.walls)hut.stand(wall,0)
    for(const r of hut.roof){r.visible=true;r.position.set(0,0,0);r.quaternion.identity()}
    hut.nails.clear()
    for(const wall of hut.walls) {
      this.out.set(Math.sin(wall.yaw),0,Math.cos(wall.yaw))
      for(const up of nailsAt){const p=hut.on(wall,this.edge(wall),up,.002,v), n=hut.nails.add(hut.at(p.x,p.y,p.z,p),this.out,.10);n.depth=1;hut.nails.show(n)}
    }
    for(const h of this.hammers)h.tool.root.visible=false
  }
}
