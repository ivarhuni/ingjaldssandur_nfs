import * as T from 'three'
import { cars, makeTune } from '../../cars'
import { makeVehicle } from '../../vehicle'
import { emptySeat } from '../../cutscene-cast'
import { Cord } from '../../joiner-rope'
import type { Plank } from '../../joiner-wood'
import { speedo, type Speedo } from '../../speedo'
import type { VehicleModel } from '../../types'
import { empty, Make } from '../kassabill/kit'
import { Boards, Crane, site } from './hut'
import { clamp, ease, mix, smooth, type Step, type Yard } from './yard'

// Hífa: everything has to go up fifteen metres. The Massey drives away from the
// silo on the grass, the rope runs over the crane, and the load goes up exactly
// as far as he drives. First the floor and its rail, then the four walls.

const lane=site.z, start=71.6, fast=2.7
/** Aron Máni goes along beside the tractor, so many metres before its middle and well away from its wheels: on the side of the lens. */
const beside={x:.6,z:3.6} as const
/** How high the load has to be before the arm swings in over the rail, metres above the floor. */
const over=1.35
type Stage='pull'|'land'|'done'
const v=new T.Vector3(), w=new T.Vector3(), q=new T.Quaternion(), Y=new T.Vector3(0,1,0), X=new T.Vector3(1,0,0)
/** From a load's underside to the hook. */
const slings=[1.75,2.0] as const
/** In the stack of walls from the bottom up, and how each lies there against how it lies when it has fallen outwards. */
const stack=[[0,-1],[2,1],[3,0],[1,2]] as const, gap=.17

export class HaulStep implements Step {
  readonly tractor:VehicleModel
  /** The hook, in the world. */
  readonly hook:T.Group
  private readonly pile:Boards
  private readonly rope=new Cord(.024,72)
  private readonly sling=new Cord(.013,96)
  private readonly dial?:Speedo
  private stage:Stage='pull'
  private lift=0
  private at=0
  private x=start
  private speed=0
  private h=0
  private laid=false
  private railed=false
  private placed=false
  private spread=-1
  private readonly swing=new T.Vector2()
  private readonly swingV=new T.Vector2()
  private readonly seat=new T.Group()
  private readonly load=new T.Vector3()
  private readonly corners=[0,1,2,3].map(()=>new T.Vector3())
  private readonly line:T.Vector3[]
  private readonly held=[0,1,2,3,4,5,6,7,8,9].map(()=>new T.Vector3())
  constructor(private readonly y:Yard) {
    const {hut,ctx}=y, car=cars.find(c=>c.id==='massey')!
    this.tractor=makeVehicle(car,makeTune(car));this.tractor.root.name='The Massey at the silo'
    ctx.root.add(this.tractor.root)
    ctx.prepareVehicle?.(this.tractor)
    this.dial=typeof document==='undefined'||!ctx.hud?undefined:speedo(ctx,'tractor');this.dial?.show(false)
    this.hook=empty('Hook',hut.root)
    const k=new Make(y.shelf);k.pipe('metal',.022,[[0,.24,0],[0,.10,0],[.06,.03,0],[.04,-.05,0],[-.035,-.05,0],[-.055,.0,0]],0x59636a,22);k.ball('metal',[.05,.07,.05],[0,.25,0],0x59636a);k.done('Hook of iron',this.hook)
    // Two bearers, and the boards of the floor on them.
    this.pile=new Boards(hut.timber,()=>{},[...[-1,1].map((s):Plank=>({size:[.8,.10,.08],at:[s*.9,.05,0],turn:[0,Math.PI/2,0],kind:'larch'})),
      ...Array.from({length:18},(_,i):Plank=>({size:[2.9-.12*((i*7)%4),.21,.06],at:[.05*((i*5)%3-1),.135+.075*Math.floor(i/3),((i%3)-1)*.23],turn:[Math.PI/2,0,0],kind:i%4===1?'larch':'pine'}))],new T.Vector3())
    this.pile.lie()
    hut.root.add(this.rope.mesh,this.sling.mesh)
    this.line=[0,1,2,3].map(()=>new T.Vector3())
    this.sit()
    this.drive(0,0);this.hang(0);this.ropes()
  }
  /** Where the driver of the model sat, grandfather sits now. */
  private sit() {
    emptySeat(this.tractor.root)
    const stock=this.tractor.root.getObjectByName('Driver and steering wheel') as T.Mesh|undefined
    if(!stock?.parent)return
    stock.geometry.computeBoundingBox()
    const box=stock.geometry.boundingBox!, eyes=box.max.y-.2
    this.seat.position.copy(stock.position).add(v.set((box.min.x+box.max.x)/2,eyes-1.33,box.max.z-.30));this.seat.rotation.y=Math.PI;this.seat.name='Seat for grandfather'
    const m=new Make(this.y.shelf);m.ring('paint',.19,.018,[0,0,0],0x161922,[0,0,0],26);for(let i=0;i<3;i++){const a=i/3*Math.PI*2;m.bar('metal',.010,[0,0,0],[Math.cos(a)*.18,Math.sin(a)*.18,0],0x9aa6ad)}
    const wheel=empty('Steering wheel',this.seat,0,.98,.42);wheel.rotation.x=-.5;m.done('Steering wheel',wheel)
    stock.parent.add(this.seat)
  }
  enter(jumped:boolean) {
    const {y}=this
    if(jumped){this.aboard=1;this.x=start;this.follow()}
    // The flight from the saw to the tractor hides the first steps: nobody walks right before the lens.
    else {this.aboard=0;this.round=true;y.aron.place(69.1,y.ground(69.1,-22.7),-22.7,Math.PI*.95);y.joi.place(71.2,y.ground(71.2,-25.6),-25.6,Math.PI*.9)}
    this.stage='pull';this.at=0;this.lift=0;this.x=start;this.speed=0;this.h=0;this.out=0;this.placed=false;this.spread=-1;this.laid=this.decked=this.railed=this.told=false
    y.hut.floored(false);this.pile.lie();y.hut.crane.set(0,0)
    this.lie(62,-21.9,0);this.drive(0,0)
    y.ask('hifa0');this.dial?.show(true)
  }
  /** The walls wait beside the silo until the floor is there. */
  private lie(x:number,z:number,turn:number) {
    const {hut}=this.y, g=this.y.ground(x,z)-hut.floor
    stack.forEach(([side,t],i)=>hut.flat(hut.walls[side],x-site.x,g+.05+i*gap,z-site.z,t*Math.PI/2+turn))
  }
  private crew(dt:number) {
    const {y,seat}=this, {joi,aron,hut}=y
    if(this.placed) {
      // Up on the floor both wait for the walls.
      for(const m of [joi,aron])if(m.root.parent!==y.ctx.root)y.ctx.root.add(m.root)
      hut.at(-3.0,0,2.9,v);aron.place(v.x,v.y,v.z,Math.PI*.72);hut.at(-3.1,0,-2.7,v);joi.place(v.x,v.y,v.z,Math.PI*.30)
      for(const m of [joi,aron])m.step(dt,{hands:[undefined,undefined],look:this.hook.position})
      return
    }
    this.gather(dt)
    if(this.aboard<1)return
    if(joi.root.parent!==seat)seat.add(joi.root)
    joi.root.position.set(0,0,0);joi.root.rotation.set(0,0,0)
    seat.updateWorldMatrix(true,false)
    const wheel=seat.getObjectByName('Steering wheel')
    joi.step(dt,{hands:wheel?[{at:wheel.localToWorld(this.corner2.set(-.18,0,0))},{at:wheel.localToWorld(this.corner3.set(.18,0,0))}]:[undefined,undefined],seat:44,lean:.06,effort:.3*y.hold})
  }
  /** 0 on the ground, 1 in the seat of the tractor. */
  private aboard=0
  private round=false
  private readonly mounting=new T.Vector3()
  /** He stands beside the tractor at once. */
  private follow() {const x=this.x+beside.x, z=lane+beside.z*this.side;this.y.aron.place(x,this.y.ground(x,z),z,Math.PI/2)}
  /** From the saw each to his place: grandfather to the tractor and up into its seat, Aron Máni to where he sees the load. */
  gather(dt:number) {
    const {y,seat,load}=this, {joi,aron}=y, floor=(x:number,z:number)=>y.ground(x,z), pace=2.7
    if(aron.root.parent!==y.ctx.root)y.ctx.root.add(aron.root)
    // He walks as the tractor goes, and when it stands he looks up after the load.
    const x=this.x+beside.x, z=lane+beside.z*this.side, goes=this.speed>.3
    aron.walk(dt,x,z,goes?Math.PI/2:Math.atan2(load.x-x,load.z-z),goes?3.4:pace,floor)
    aron.step(dt,{hands:[undefined,undefined],look:goes?seat.getWorldPosition(v).setY(v.y+1.3):load})
    if(this.aboard>=1)return
    if(joi.root.parent!==y.ctx.root)y.ctx.root.add(joi.root)
    if(!this.round){this.round=joi.walk(dt,69.6,-18.8,Math.PI*.8,pace,floor)||joi.root.position.x>69.3;joi.step(dt,{hands:[undefined,undefined]});return}
    const side=this.x+.35
    if(this.aboard>0||joi.walk(dt,side,lane+1.45,Math.PI,pace,floor)) {
      if(!this.aboard)this.mounting.copy(joi.root.position)
      this.aboard=Math.min(1,this.aboard+dt/.8)
      const u=this.aboard, to=seat.getWorldPosition(v)
      joi.root.position.lerpVectors(this.mounting,to,smooth(u,.1,1));joi.root.position.y+=.35*Math.sin(Math.PI*smooth(u,0,.9));joi.root.rotation.set(0,mix(Math.PI,Math.PI/2,smooth(u,.3,1)),0)
      joi.step(dt,{hands:[undefined,undefined],seat:44,sat:smooth(u,.4,1)})
    } else joi.step(dt,{hands:[undefined,undefined]})
  }
  private readonly corner2=new T.Vector3()
  private readonly corner3=new T.Vector3()
  /** The tractor on the grass, its nose to the east. */
  private drive(dt:number,hold:number) {
    const {tractor,y,x}=this, g=y.ground(x,lane), slant=Math.atan2(y.ground(x+1.2,lane)-y.ground(x-1.2,lane),2.4)
    tractor.root.position.set(x,g,lane)
    tractor.root.quaternion.setFromAxisAngle(Y,-Math.PI/2).multiply(q.setFromAxisAngle(X,slant))
    tractor.root.updateMatrixWorld(true)
    tractor.update(dt,this.speed,0,false,false)
    if(!this.placed)y.ctx.motor?.(dt,this.speed,hold,false,0,false)
  }
  private hitch(out:T.Vector3) {return this.tractor.root.localToWorld(out.set(0,.62,this.tractor.axles.rear+.62))}
  /** Metres of rope between the tractor and the mast. */
  private get drawn() {return this.hitch(v).distanceTo(this.y.hut.crane.wheel(0,w))}
  private zero=0
  /** The load on its rope: like any weight it swings a little, and comes to rest. */
  private hang(dt:number) {
    const {y,lift,swing,swingV}=this, {hut}=y, {crane}=hut, end=crane.wheel(1,w), high=this.y.floor+this.h, arm=Math.max(1,end.y-high)
    for(let i=0;i<2;i++) {const s=dt/2;swingV.x+=(-9.81/arm*swing.x-swingV.x*.9)*s;swingV.y+=(-9.81/arm*swing.y-swingV.y*.9)*s;swing.addScaledVector(swingV,s)}
    const load=this.load.set(end.x+swing.x,high,end.z+swing.y), turn=-Math.PI/4*(1-crane.swing)
    this.hook.position.set(load.x,high+slings[Math.min(1,lift)],load.z)
    q.setFromAxisAngle(Y,turn)
    if(lift===0) {
      this.pile.carry(load,q)
      this.corners.forEach((c,i)=>c.set(i%2?1.0:-1.0,i<2?.55:.10,i<2?.33:-.33).applyQuaternion(q).add(load))
    } else if(this.spread<0) {
      stack.forEach(([side,t],i)=>{v.copy(load).sub(hut.top.position);hut.flat(hut.walls[side],v.x,v.y+.05+i*gap,v.z,t*Math.PI/2+turn)})
      this.corners.forEach((c,i)=>c.set(i%2?1.25:-1.25,.10+3*gap,(i<2?1:-1)*1.15).applyQuaternion(q).add(load))
    }
  }
  private ropes() {
    const {y,line,hook}=this, {crane}=y.hut
    if(this.placed)line[0].set(site.x+Crane.mast-.09,y.hut.floor+1.0,site.z);else this.hitch(line[0])
    crane.wheel(0,line[1]);crane.wheel(1,line[2]);line[3].copy(hook.position);line[3].y+=.27
    this.rope.through(line,0)
    const c=this.corners, h=v.copy(hook.position);h.y-=.04
    this.sling.mesh.visible=this.loaded
    if(this.loaded)this.sling.through([h,c[0],h,c[1],h,c[2],h,c[3]],0)
  }
  private get loaded() {return this.lift===0?!this.decked||this.y.hut.deck.gone<1:this.lift===1&&this.spread<0}
  private go(s:Stage) {this.stage=s;this.at=0}
  update(dt:number) {
    const {y}=this, {hut}=y, {crane}=hut, hold=this.stage==='pull'&&this.aboard>=1?y.hold:0, top=site.high+.22+over
    this.at+=dt
    if(this.stage==='pull') {
      this.speed+=(hold*fast-this.speed)*ease(hold?1.8:3.5,dt)
      if(this.speed<.01)this.speed=0
      if(this.x===start&&!this.h)this.zero=this.drawn
      this.x+=this.speed*dt
      this.drive(dt,hold)
      this.h=clamp(this.drawn-this.zero,0,top)
      crane.set(0,this.h)
      this.dial?.update(dt,{speed:this.speed})
      if(this.h>=top-.01){this.go('land');y.rest();this.dial?.show(false)}
    } else {
      this.speed*=Math.exp(-dt*4);if(this.speed<.02)this.speed=0
      this.x+=this.speed*dt
      if(this.lift===0)this.floors(dt);else this.walls(dt)
      this.drive(dt,0)
    }
    if(this.lift<2)this.hang(dt)
    this.crew(dt);this.ropes();this.lens(dt)
    return this.stage==='done'
  }
  /** The load hangs over the silo, and its boards go to their places: struts, floor, rail. */
  private floors(dt:number) {
    const {y,at}=this, {hut}=y, {crane}=hut, in1=smooth(at,.1,2.3)
    if(at>1.9&&!this.laid){this.laid=true;hut.braces.go(this.load)}
    if(at>2.6&&hut.deck.home&&!this.railed&&!this.decked){this.decked=true;hut.deck.go(this.load)}
    if(this.decked) {
      this.pile.hide(Math.ceil(this.pile.many*(1-hut.deck.gone)))
      if(hut.deck.gone>.75&&!this.railed){this.railed=true;hut.rail.go(v.copy(this.load))}
    }
    // The tractor comes back while the boards are laid, and the empty hook goes out and down again.
    if(at>3&&this.x>start+1&&this.speed===0){this.x=start;this.follow()}
    const empty=this.decked&&hut.deck.gone>=1&&hut.deck.home
    // The walls are under the hook before anybody looks down again.
    if(empty){if(!this.out)this.lie(site.x+Crane.mast,site.z+Crane.reach+.125,-Math.PI/4);this.out+=dt}
    crane.set(in1*(1-smooth(this.out,.2,1.9)),this.h)
    const down=smooth(this.out,1.4,3.9)
    if(empty)this.h=mix(site.high+.22+over,0,down)
    if(down>=1&&hut.rail.home){this.lift=1;this.h=0;this.out=0;this.x=start;this.swing.set(0,0);this.swingV.set(0,0);this.go('pull');y.ask('hifa1');this.dial?.show(true)}
  }
  private decked=false
  private out=0
  /** The walls come in over the rail, are set down, and each is laid out before its own side. */
  private walls(dt:number) {
    const {y,at}=this, {hut}=y, {crane}=hut
    if(!this.placed&&(y.eye.y>hut.floor-1.2||at>2)){this.placed=true;this.x=start;this.speed=0;y.ctx.parkMotor?.()}
    crane.set(smooth(at,.2,2.5)*(1-smooth(this.spread,2.9,4.9)),this.h)
    if(this.spread<0) {
      this.h=site.high+.22+over*(1-smooth(at,2.3,3.5))
      if(at>=3.5){this.spread=0;y.noise?.thud(.8)}
      return
    }
    this.spread+=dt
    this.h=site.high+.22+over*1.4*smooth(this.spread,.2,1.4)
    stack.forEach(([side,turn],i)=>{
      const u=clamp((this.spread-.25-(3-i)*.5)/1.05,0,1), wall=hut.walls[side], k=smooth(u,.08,.8)
      if(u>=1){hut.stand(wall,1);return}
      hut.on(wall,0,0,wall.tall/2*k,v).multiplyScalar(k)
      hut.flat(wall,v.x,(.05+i*gap)*(1-smooth(u,.5,1))+(side===3?.0325*u:0)+Math.sin(Math.PI*u)*.5,v.z,turn*Math.PI/2*(1-smooth(u,.1,.75)))
    })
    if(this.spread>3.1&&!this.told){this.told=true;this.lift=2;y.noise?.done()}
    if(this.spread>3.4)this.stage='done'
  }
  private told=false
  private lens(dt:number) {
    const {y,held,load}=this
    if(this.stage==='pull') {
      // A little ahead of the tractor, because the lens comes after it.
      const ahead=this.speed*.45
      this.near(ahead)
      this.hanging(load.y-.3,this.hook.position.y+.6+ahead*.5)
      y.frame(held,this.side>0?305:200,4,56,dt,2.6,this.side>0?.54:1)
    } else if(this.lift===0&&this.out<1.4)y.orbit(152,13.2,6.6,.2,.6,0,46,dt,.8)
    else if(this.lift===0) {
      this.near(0)
      this.hanging(this.y.floor-.3,this.y.floor+2.4)
      y.frame(held,this.side>0?305:200,4,56,dt,1.5+smooth(this.out,1.5,3.6)*1.1,this.side>0?.54:1)
    } else y.orbit(140,11.6,5.6,.1,.5,0,46,dt,.8)
  }
  side=1
  /** The tractor from its nose to its roof, and the boy beside it, are big in the picture; the load goes up behind them. */
  private near(ahead:number) {
    const {held}=this, r=this.tractor.root.position, x=r.x+beside.x, z=r.z+beside.z*this.side
    held[0].set(x+.35+ahead,this.y.ground(x,z)-.15,z);held[1].set(x-.35,this.y.ground(x,z)+1.3,z)
    // The side of the tractor that is nearest to the lens: nose, wheel, and the two corners of its roof.
    ;[[3,-.2],[-2.3,-.2],[.4,2.9],[-2.2,2.9]].forEach(([along,up],i)=>held[2+i].set(r.x+along+ahead,r.y+up,r.z+1.05*this.side))
  }
  /** What hangs on the hook, from below to above it. */
  private hanging(low:number,high:number) {const {held,load}=this;for(let i=0;i<4;i++)held[6+i].set(load.x+(i%2?1.2:-1.2),i<2?low:high,load.z+(i%2?1:-1))}
  private parked=0
  /** The empty arm goes back over the yard, a little every frame, and stays there. */
  park(dt:number) {
    if(this.parked>7)return
    this.parked+=dt
    const {crane}=this.y.hut, to=crane.wheel(1,this.load)
    crane.set(crane.swing*(1-ease(1.6,dt)),this.h)
    to.y=Math.min(to.y-1,this.hook.position.y+dt*1.5);this.hook.position.y+=(to.y-this.hook.position.y)*ease(3,dt);this.hook.position.x=to.x;this.hook.position.z=to.z
    this.ropes()
  }
  /** The empty hook over the yard, and the tractor where it stands for the rest of the day. */
  private stay() {
    const {y}=this
    this.lift=2;this.placed=true;this.stage='done';this.x=start;this.speed=0;this.h=site.high+2
    y.hut.crane.set(0,0);this.drive(0,0);this.hang(0);this.hook.position.y=y.hut.floor+Crane.arm-1;this.ropes();this.dial?.show(false)
  }
  whole() {
    const {y}=this, {hut}=y
    this.laid=this.railed=this.decked=true;this.spread=9
    this.pile.hide();hut.floored(true)
    for(const wall of hut.walls)hut.stand(wall,1)
    for(const m of [y.joi,y.aron])y.ctx.root.add(m.root)
    this.stay();y.ctx.parkMotor?.()
  }
  /** The rope and its hook while the crane sets down the roof: something hangs there, or nothing. from: who holds the other end. */
  carry(at:T.Vector3,corners:readonly T.Vector3[]|undefined,from:T.Vector3) {
    const {y,line,sling,hook}=this
    this.parked=0
    hook.position.copy(at);line[0].copy(from);y.hut.crane.wheel(0,line[1]);y.hut.crane.wheel(1,line[2]);line[3].copy(at);line[3].y+=.27
    this.rope.through(line,0)
    sling.mesh.visible=!!corners
    if(corners){const h=v.copy(at);h.y-=.04;sling.through([h,corners[0],h,corners[1],h,corners[2],h,corners[3]],0)}
  }
  dispose() {this.dial?.dispose();this.rope.dispose();this.sling.dispose()}
}
