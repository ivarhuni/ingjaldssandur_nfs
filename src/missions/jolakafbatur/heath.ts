import * as T from 'three'
import type { FieldContext } from '../../field'
import { makeSnowmobile } from '../../story-machinery-snowmobile'
import { dippedBeams } from '../../roam-lights'
import { Shadows } from '../../shadows'
import { road624 } from '../../road-624'
import { rideGuide, type RideGuide } from '../../way-ride'
import type { WayGoal } from '../../way'
import { clamp, ease, mix, smooth } from '../../sub-make'
import type { Hands } from '../../sub-hands'
import type { Sledge } from './sledge'
import { drawbar } from './sledge'
import { toSky, type Part } from './part'
import { houses, ValleyLights } from './valley-lights'

// The second step: from the door at Brekka over the snow and up road 624, with
// the sledge behind. Fifty at most. What they leave behind them stays: the track
// in the snow and the lit windows of the valley.

/** Out of the yard, down over the home field to the road. */
const yard=[[15,3],[30,6],[56,12],[90,48],[115,92],[133,150],[142,200],[153,234]] as const
/** Where it comes to the road, and the top, along road 624. */
const joins=5938, top=4760
export const quickest=13.7, wholeWay=50

/** The line they follow, one place for every metre. */
export const route=(()=>{
  const points=yard.map(([x,z])=>new T.Vector3(x,0,z))
  for(let d=joins;d>=top;d-=24) {const {x,z}=road624.at(d).position;points.push(new T.Vector3(x,0,z))}
  const curve=new T.CatmullRomCurve3(points,false,'centripetal');curve.arcLengthDivisions=1500
  const n=Math.floor(curve.getLength()), line=curve.getSpacedPoints(n), yaw=line.map((_,i)=>{const a=line[Math.max(0,i-2)], b=line[Math.min(n,i+2)];return Math.atan2(b.x-a.x,a.z-b.z)})
  // Slower where it bends, and slow in time.
  const fast=yaw.map((_,i)=>{const a=yaw[Math.max(0,i-5)], b=yaw[Math.min(n,i+5)], bend=Math.abs(Math.atan2(Math.sin(b-a),Math.cos(b-a)))/10;return Math.min(i<240?11.5:quickest,Math.sqrt(3.4/Math.max(.004,bend)))})
  for(let i=n-1;i>=0;i--)fast[i]=Math.min(fast[i],fast[i+1]+.10)
  return {line,yaw,fast,length:n}
})()

/** What skis, belt and runners press into the snow. It stays as long as the mission. */
class Track {
  readonly mesh:T.Mesh
  private readonly at:T.BufferAttribute
  private readonly mark:T.BufferAttribute
  private rows=0
  private run=0
  private last?:{x:number,z:number}
  private readonly across=[-.74,-.45,-.16,.16,.45,.74]
  constructor(private readonly ground:(x:number,z:number)=>number,private readonly room=2400) {
    const {across}=this, n=across.length, index:number[]=[], g=new T.BufferGeometry()
    for(let i=0;i<room-1;i++)for(let j=0;j<n-1;j++) {const p=i*n+j;index.push(p,p+1,p+n,p+1,p+n+1,p+n)}
    g.setAttribute('position',this.at=new T.BufferAttribute(new Float32Array(room*n*3),3).setUsage(T.DynamicDrawUsage) as T.BufferAttribute)
    g.setAttribute('mark',this.mark=new T.BufferAttribute(new Float32Array(room*n*2),2).setUsage(T.DynamicDrawUsage) as T.BufferAttribute)
    g.setIndex(index)
    this.mesh=new T.Mesh(g,new T.ShaderMaterial({name:'Track in the snow',transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
      vertexShader:`attribute vec2 mark; varying vec2 m; varying float far;
        void main() { m = mark; vec4 v = modelViewMatrix*vec4(position,1.); far = -v.z; gl_Position = projectionMatrix*v; }`,
      fragmentShader:`varying vec2 m; varying float far;
        float groove(float a, float at, float half_, float soft) { return 1. - smoothstep(half_ - soft,half_ + soft,abs(a - at)); }
        void main() {
          float a = abs(m.x), soft = .02 + fwidth(m.x)*.6, sharp = 1. - smoothstep(.03,.14,fwidth(m.y));
          float belt = groove(a,0.,.225,soft), ski = groove(a,.565,.075,soft), runner = groove(a,.33,.030,soft);
          float tread = .5 + .5*sin(m.y*31. + a*2.);
          float dark = max(max(ski*.40,belt*(.30 + .16*tread*sharp)),runner*.42);
          float lip = max(groove(a,.675,.020,soft),max(groove(a,.265,.014,soft),groove(a,.455,.016,soft)))*(1. - smoothstep(.05,.2,fwidth(m.x)));
          float alpha = max(dark,lip*.22)*(1. - smoothstep(70.,190.,far));
          gl_FragColor = vec4(mix(vec3(.065,.165,.26),vec3(.80,.90,1.),step(dark,lip*.22)),alpha);
          #include <colorspace_fragment>
        }`}))
    this.mesh.name='Track in the snow';this.mesh.frustumCulled=false;this.mesh.renderOrder=1;this.reset()
  }
  get length() {return this.run}
  reset() {this.rows=0;this.run=0;this.last=undefined;this.mesh.geometry.setDrawRange(0,0)}
  add(x:number,z:number,yaw:number) {
    const {last,across,at,mark}=this, step=last?Math.hypot(x-last.x,z-last.z):0, n=across.length
    if(last&&step<.45||this.rows>=this.room)return
    this.run+=step;this.last={x,z}
    const c=Math.cos(yaw), s=Math.sin(yaw), first=this.rows*n
    for(let j=0;j<n;j++) {const px=x+across[j]*c, pz=z+across[j]*s;at.setXYZ(first+j,px,this.ground(px,pz)+.035,pz);mark.setXY(first+j,across[j],this.run)}
    at.addUpdateRange(first*3,n*3);mark.addUpdateRange(first*2,n*2);at.needsUpdate=mark.needsUpdate=true
    this.rows++
    this.mesh.geometry.setDrawRange(0,Math.max(0,this.rows-1)*(n-1)*6)
  }
}

export class Heath implements Part {
  readonly place=undefined
  readonly eye=new T.Vector3()
  readonly aim=new T.Vector3()
  fov=54
  done=false
  readonly model
  readonly driver
  speed=0
  x=0;z=0;yaw=0
  /** Metres along the line, and seconds the machine has been moving. */
  way=0
  driven=0
  steer=0
  /** Metres to the right of the line, where they want to be. */
  private beside=0
  /** The sledge, behind its hitch. */
  readonly tow={x:0,z:0,yaw:0}
  readonly track:Track
  private alone=9
  private bearing=0
  private round=0
  private high=0
  private readonly beams:(run:{x:number,z:number,yaw:number})=>void
  private readonly pool?:T.Object3D
  private readonly guide:RideGuide
  private readonly windows:ValleyLights
  private readonly home:{readonly x:number,readonly z:number}
  private readonly goal:WayGoal
  private readonly tune
  private readonly ride
  constructor(private readonly ctx:FieldContext,private readonly sledge:Sledge) {
    // The low voice of a twin that hardly works: nothing in it whistles for seventy seconds.
    this.tune=ctx.tune(ctx.car);this.ride={...ctx.car,voice:'six' as const,topSpeed:ctx.car.topSpeed*1.5}
    const model=this.model=this.driver=makeSnowmobile(this.tune,undefined,ctx.driverHero)
    ctx.prepareVehicle?.(model);Shadows.prepare(model.root);ctx.root.add(model.root)
    this.beams=dippedBeams(ctx);this.pool=ctx.root.getObjectByName('Free Roam · dipped beams')
    this.track=new Track((x,z)=>ctx.ground(x,z));ctx.root.add(this.track.mesh)
    this.guide=rideGuide(ctx,'sled');this.windows=new ValleyLights(ctx);this.home=houses(ctx.track)[0]
    const end=route.line[route.length];this.goal={x:end.x,z:end.z,radius:4,ring:false,beacon:false,along:route.line.filter((_,i)=>i%5===0).map(({x,z})=>({x,z}))}
    this.show(false)
  }
  /** The machine, its light and its track. */
  show(on:boolean) {this.model.root.visible=on;this.track.mesh.visible=this.windows.points.visible=on;if(this.pool)this.pool.visible=on;if(!on)this.guide.show(false)}
  enter() {
    const {line,yaw}=route
    this.x=line[4].x;this.z=line[4].z;this.yaw=yaw[4];this.way=4;this.speed=this.steer=this.beside=this.driven=this.round=0;this.alone=9;this.done=false
    this.track.reset();this.riders(true);this.ctx.root.add(this.model.root)
    this.tow.yaw=this.yaw;this.hitch(this.tow);this.tow.x-=Math.sin(this.yaw)*drawbar;this.tow.z+=Math.cos(this.yaw)*drawbar
    this.ctx.root.add(this.sledge.root);this.sledge.load();this.show(true)
    this.bearing=this.yaw;this.high=this.ctx.ground(this.x,this.z)
    this.stand(0);this.lens(1,0)
  }
  /** Left standing somewhere, with nobody on it. */
  park(into:T.Object3D,x:number,y:number,z:number,yaw:number) {
    this.riders(false);into.add(this.model.root);this.model.root.visible=true;this.model.root.position.set(x,y,z);this.model.root.rotation.set(0,-yaw,0)
  }
  private riders(on:boolean) {this.model.resetMotion?.();for(const name of ['Aron Máni','Jói']) {const who=this.model.root.getObjectByName(name);if(who)who.visible=on}}
  private hitch(out:{x:number,z:number}) {out.x=this.x-Math.sin(this.yaw)*1.42;out.z=this.z+Math.cos(this.yaw)*1.42}
  update(dt:number,hands:Hands) {
    const {line,yaw,fast,length}=route
    // Where on the line: it only ever goes forward.
    const off=(i:number)=>{const p=line[i];return (this.x-p.x)**2+(this.z-p.z)**2}
    while(this.way<length&&off(this.way+1)<off(this.way))this.way++
    // The lens leaves them: they go on by themselves, slower and slower.
    const pace=this.done?.35:hands.playing?hands.pace>=1?1:hands.pace*1.2:0, wish=pace*fast[this.way]*(this.way>length-30?0:1)
    this.speed+=clamp(wish-this.speed,-2.4*dt,3*dt)
    // Whoever steers has it go beside the line, as far as the way is wide. Two seconds without a hand on it and it is back.
    const held=Math.abs(hands.steer)>.12, wide=this.way<240?4.2:2.3;this.alone=held?0:this.alone+dt
    this.beside=ease(this.beside,held?hands.steer*wide:0,held?1.4:1.8*smooth(this.alone,.3,1.1),dt)
    // It drives in one round bend to the place that lies so far ahead.
    const {speed}=this, i=Math.min(length,this.way+Math.round(5+speed*.55)), b=yaw[i], dx=line[i].x+Math.cos(b)*this.beside-this.x, dz=line[i].z+Math.sin(b)*this.beside-this.z, turn=Math.atan2(dx,-dz)-this.yaw
    const most=speed<1?1/6.5:Math.min(1/6.5,4.6/speed**2)
    this.steer=ease(this.steer,clamp(2*Math.sin(turn)/Math.max(3,Math.hypot(dx,dz))/most,-1,1),8,dt)
    this.yaw+=this.steer*speed*most*dt
    this.x+=Math.sin(this.yaw)*speed*dt;this.z-=Math.cos(this.yaw)*speed*dt
    if(speed>.4&&!this.done)this.driven+=dt
    if(!this.done&&(this.driven>=wholeWay||this.way>=length-40))this.done=true
    this.stand(dt);this.lens(dt,hands.steer)
    const throttle=wish>speed+.2?1:wish>.5?.45:0
    this.ctx.motor?.(dt,speed,throttle,false,0,false,this.ride,this.tune,{x:this.x,z:this.z})
    this.guide.update(dt,{x:this.x,z:this.z,yaw:this.yaw,speed,steer:this.steer},this.goal,hands.playing&&!this.done)
    // While they look back nothing points the other way.
    if(this.round>.15)this.guide.way?.show(false)
  }
  private stand(dt:number) {
    const {model,x,z,yaw,tow,sledge,ctx:{ground}}=this
    const put=(root:T.Object3D,px:number,pz:number,heading:number,a:number,b:number,lift:number)=>{
      const dx=Math.sin(heading), dz=-Math.cos(heading), f=ground(px+a*dx,pz+a*dz), r=ground(px-b*dx,pz-b*dz), bank=ground(px-dz*.5,pz+dx*.5)-ground(px+dz*.5,pz-dx*.5)
      root.position.set(px,(f*b+r*a)/(a+b)+lift,pz);root.rotation.set(Math.atan2(f-r,a+b),-heading,Math.atan2(bank,1),'YXZ')
    }
    put(model.root,x,z,yaw,-model.axles.front,model.axles.rear,.025)
    model.update(dt,this.speed,this.steer,false,false,this.ctx.motion!==false)
    // The sledge goes where its drawbar pulls it.
    const p={x:0,z:0};this.hitch(p);const dx=p.x-tow.x, dz=p.z-tow.z, d=Math.hypot(dx,dz)||1
    tow.yaw=Math.atan2(dx,-dz);tow.x=p.x-dx/d*drawbar;tow.z=p.z-dz/d*drawbar
    put(sledge.root,tow.x,tow.z,tow.yaw,.55,.55,.012)
    if(dt)this.track.add(x-Math.sin(yaw)*.7,z+Math.cos(yaw)*.7,yaw)
    this.beams(this)
  }
  /** Behind them; and once on the way, for as long as nobody steers, slowly round to see what they leave behind: Brekka with light in its windows. */
  private lens(dt:number,steer:number) {
    const {x,z,ctx}=this, start=!this.driven&&dt===1, back=smooth(this.driven,23,25.6)-smooth(this.driven,26.6,29.2)
    this.bearing+=Math.atan2(Math.sin(this.yaw-this.bearing),Math.cos(this.yaw-this.bearing))*(1-Math.exp(-dt*1.8))
    this.round=start?0:ease(this.round,Math.abs(steer)>.12||this.done?0:back,Math.abs(steer)>.12?2.2:3,dt)
    this.high=start?ctx.ground(x,z):ease(this.high,ctx.ground(x,z),4,dt)
    // Brekka stands a little to the left of them in that picture.
    const homeward=Math.atan2(this.home.x-x,z-this.home.z)+.2-this.bearing, o=this.round*(homeward-Math.floor(homeward/(Math.PI*2))*Math.PI*2), b=this.bearing+o, boom=mix(10.2,9.6,this.round), lead=mix(5.2,-3.6,this.round), ex=x-boom*Math.sin(b), ez=z+boom*Math.cos(b)
    this.eye.set(ex,Math.max(ctx.ground(ex,ez)+1.5,this.high+mix(3.5,2.5,this.round)),ez)
    this.aim.set(x+lead*Math.sin(this.bearing),this.high+mix(.75,1.0,this.round),z-lead*Math.cos(this.bearing))
    this.fov=mix(54,50,this.round)+3*smooth(this.speed,3,quickest);this.windows.look(this.eye)
  }
  light() {}
  leave(u:number,eye:T.Vector3,aim:T.Vector3) {toSky(u,Math.PI,9,eye,aim)}
  arrive(u:number,eye:T.Vector3,aim:T.Vector3) {toSky(1-u,Math.PI/2,7,eye,aim)}
  dispose() {this.guide.dispose()}
}
