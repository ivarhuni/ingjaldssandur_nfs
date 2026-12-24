import * as T from 'three'
import { fastNormals } from './fast-normals'
import { CastFigure, type Pose } from './cast-figure'
import { perform, type Act, type Gesture } from './cast-acts'
import { Make } from './bakery-make'
import type { RoomLight } from './bakery-light'

// Gummi í Ástúni behind his table, in an apron. He looks at what the hands do.

export class Baker {
  readonly root=new T.Group()
  readonly figure:CastFigure
  /** Where he stands: x, z and which way he faces. */
  readonly stand={x:.66,z:-1.36,yaw:-.2}
  private readonly now={x:.66,z:-1.36,yaw:-.2}
  private acts:Act[]=[]
  private clock=0
  /** What his eyes follow. */
  readonly look=new T.Vector3(0,1,-.2)
  private readonly apron:T.Mesh
  constructor(light:RoomLight) {
    const material=light.person({value:0})
    this.figure=new CastFigure('gummi',material)
    this.root.add(this.figure.root)
    // The apron hangs from his chest: striped, with a pocket for a spoon.
    const a=new Make()
    const cloth=(x:number,y:number)=>{const w=Math.abs(x);return .172-.80*w*w-.035*Math.max(0,-y)+.006*Math.sin(x*46+y*3)*Math.max(0,-y+.05)}
    const g=new T.PlaneGeometry(1,1,18,24),p=g.getAttribute('position'),place=new Float32Array(p.count*3)
    for(let i=0;i<p.count;i++){const v=.5-p.getY(i),half=v<.30?.095+.10*v:.165,x=p.getX(i)*2*half,y=.16-v*.84;p.setXYZ(i,x,y,cloth(x,y));place.set([x,y,0],3*i)}
    g.setAttribute('place',new T.BufferAttribute(place,3));fastNormals(g)
    a.add(g,[0,0,0],{tone:0xe9e3d4,stuff:'cloth'},x=>Math.abs(((x*11)%1+1)%1-.5)<.09?0x365c86:undefined)
    this.apron=a.mesh(light.paint({side:T.DoubleSide,key:'-both'}),'Gummi · apron')
    this.figure.joint('waist').add(this.apron)
    this.apron.position.set(0,.18,.008)
    // The steam on his glasses.
    const m=new Make();m.add(new T.CircleGeometry(.0425,26),[0,0,0],{tone:0xe9eff0,rough:.55,stuff:'plain'})
    for(const s of [-1,1]){const d=m.mesh(light.paint(),'Gummi · steam on a lens');d.position.set(s*.0519,-.003,.0115);d.rotation.x=-.1;d.visible=false;this.figure.joint('sway').add(d);this.mist.push(d)}
  }
  /** He stands there from now on. Only while the lens looks the other way. */
  put(x:number,z:number,yaw:number) { Object.assign(this.stand,{x,z,yaw});Object.assign(this.now,{x,z,yaw}) }
  act(what:Gesture,seconds=1.2,more:Partial<Act>={}) {
    this.acts=this.acts.filter(a=>a.t+(a.dur??1e9)+.6>this.clock&&a.do!==what)
    this.acts.push({do:what,t:this.clock,dur:seconds,...more})
  }
  private fogged=9
  private readonly mist:T.Mesh[]=[]
  /** Hot steam: both glasses go white and slide down his nose, until he tosses his head. */
  steam() { if(this.fogged>3){this.fogged=0;this.act('gasp',.6)} }
  shade(a:T.Vector4,b:T.Vector4) { a.set(this.now.x,1.64,this.now.z,.13);b.set(this.now.x,1.20,this.now.z,.24) }
  get head() { return spare.set(this.now.x,1.66,this.now.z) }
  update(dt:number) {
    this.clock+=dt
    const {now,stand}=this,far=Math.hypot(stand.x-now.x,stand.z-now.z),go=Math.min(far,dt*1.25)
    if(far>1e-3){now.x+=(stand.x-now.x)/far*go;now.z+=(stand.z-now.z)/far*go}
    now.yaw+=(stand.yaw-now.yaw)*(1-Math.exp(-5*dt))
    const pose:Pose=perform(this.figure,[{do:'look',t:-1,toward:[this.look.x,this.look.y,this.look.z],amount:.9},...this.acts],this.clock)
    pose.x=now.x;pose.z=now.z;pose.yaw=now.yaw
    // White as milk in a moment; then a toss of the head, and he sees again.
    this.fogged+=dt
    const f=this.fogged,on=f<2.1?Math.min(1,f*4.5):Math.max(0,1-(f-2.1)*3.2),toss=f>1.9&&f<2.6?Math.sin((f-1.9)/.7*Math.PI):0
    for(const d of this.mist){d.visible=on>.02;d.scale.setScalar(Math.max(.02,on))}
    if(f<2.6){pose.slide=Math.max(pose.slide,Math.min(1,f*1.6)*(f<2.05?1:Math.max(0,1-(f-2.05)*6)));pose.look.pitch-=.5*toss;pose.look.yaw+=.45*Math.sin(f*7)*(f>.5&&f<1.9?1:0)}
    if(far>.02){const s=Math.sin(this.clock*11);pose.rise+=.02*Math.abs(s);pose.tilt+=.05*s}
    this.figure.plant(pose)
    this.figure.pose(pose)
  }
}
const spare=new T.Vector3()