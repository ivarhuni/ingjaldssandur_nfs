import * as T from 'three'
import type { FieldContext } from '../../field'
import { home } from '../../sub-place'
import { SubSea } from '../../sub-sea'
import { SubDrive, SubLens, type SubWay } from '../../sub-drive'
import type { SubBoat } from '../../sub-boat'
import type { SubSound } from '../../sub-sound'
import { briskest, type Hands } from '../../sub-hands'
import { School } from '../../sub-fish'
import { rideGuide, type RideGuide } from '../../way-ride'
import { bulb } from '../../sub-light'
import { Halos } from '../../sub-glow'
import { clamp, Make, mix, paints, smooth, type Stuff } from '../../sub-make'
import { afloat, holeIn, holeOut, type Shore } from './shore'
import type { Sledge } from './sledge'
import { parked } from './snow'
import { toSky, type Part } from './part'

// The third step. The sledge goes aboard, Rauðmaginn sinks through the hole,
// follows six small lamps on the sea bed and comes up through the other hole.
// The sky shines through the ice above. Everything else down here is quiet.

const noise=(x:number,z:number)=>Math.sin(x*.11+z*.07)+Math.sin(x*.047-z*.09+2)*1.2+.5*Math.sin(x*.23+1.3)*Math.sin(z*.19)
const depths:readonly (readonly [z:number,y:number])[]=[[-60,-6.5],[0,-9.4],[45,-10.6],[115,-12.2],[180,-12.8],[231,-11.6],[270,-11.2],[326,-8.5]]
function profile(z:number) {
  for(let i=0;i<depths.length-1;i++) {const [z0,y0]=depths[i], [z1,y1]=depths[i+1];if(z>=z0&&z<=z1)return mix(y0,y1,smooth(z,z0,z1))}
  return z<0?depths[0][1]:depths[depths.length-1][1]
}
/** The line she follows: soft bends, so that nobody swims along a ruler. */
export const middle=(z:number)=>7*Math.sin(z*.021)*smooth(z,16,90)*(1-smooth(z,176,252))
export function bed(x:number,z:number) {
  const side=Math.max(0,Math.abs(x-middle(z))-20)
  return Math.min(-3.6,profile(z)+.42*noise(x,z)*smooth(Math.abs(x-middle(z)),1,9)+8*(side/34)**1.7+.07*Math.sin(x*.9+z*.6)*Math.sin(z*.8))
}
/** The underside of the ice. */
export const ice=(x:number,z:number)=>-.75-.34*Math.sin(x*.09+z*.05)-.28*Math.sin(x*.21-z*.17+1)
const level=(z:number)=>mix(-5.0,-6.9,smooth(z,8,60))+.7*smooth(z,216,258)
export const way:SubWay={middle,level,floor:bed,roof:ice}
/** Six lamps, one every forty metres. */
export const lamps=Array.from({length:6},(_,i)=>{const z=36+i*40;return {x:middle(z),z}})
/** Cod, a long way off. */
export const cod={x:middle(150)+31,y:-7.6,z:150}

/** Seconds of held work until the sledge stands on the stern, and until she is under. */
const aboard=3.4, under=3.5, surfacing=2.6, cruise=6.1
/** Seconds between the thump of the sledge and a word, with a little to spare. */
const apart=.55
/** Low and near: the snowmobile with its track and the submarine fill the picture between them, and the lit house stands at its edge. */
const first={eye:new T.Vector3(-5.4,1.7,-11.2),aim:new T.Vector3(.75,2.28,-3.0),fov:47} as const
export const floating=-.15
/** Where the lens comes out of the water. */
const over={eye:new T.Vector3(-2.1,.45,holeOut.z-2.95),aim:new T.Vector3(-1.6,.75,holeOut.z+3)} as const
const v0=new T.Vector3(), v1=new T.Vector3(), v2=new T.Vector3(), v3=new T.Vector3()

export class Fjord implements Part {
  readonly eye=new T.Vector3()
  readonly aim=new T.Vector3()
  fov=first.fov as number
  done=false
  stage:'board'|'sink'|'glide'|'rise'|'up'='board'
  readonly drive:SubDrive
  readonly school:School
  private readonly sea:SubSea
  private readonly lens=new SubLens(way)
  private readonly halos=new Halos(lamps.length+1)
  /** Her own dial, while she glides. The six lamps show the way. */
  private readonly dial:RideGuide
  private wet=false
  /** How strong the light in the ice round the second hole is. */
  private readonly shine={value:1}
  private t=0
  constructor(private readonly ctx:FieldContext,private readonly shore:Shore,private readonly root:T.Group,of:Stuff,private readonly boat:SubBoat,private readonly sledge:Sledge,private readonly machine:{park(into:T.Object3D,x:number,y:number,z:number,yaw:number):void},private readonly sound:SubSound,
    /** Where the last step begins: its own first view, and those who wait there. */
    private readonly next:{readonly view:{readonly eye:T.Vector3,readonly aim:T.Vector3,readonly fov:number},ready():void,wait(dt:number):void},
    /** The line of the water runs over the lens: down 1, up -1. Called while the old place still stands. */
    private readonly surface:(way:1|-1)=>void) {
    this.drive=new SubDrive(boat,way);this.dial=rideGuide(ctx,'sub',false);this.dial.show(false)
    this.sea=SubSea.now({area:[-58,58,-46,320],cell:1.7,bed,ice,roof:'ice',holes:[holeIn,holeOut],seed:5,
      soil:(x,z)=>{const n=noise(x*1.7+3,z*1.4), s=Math.abs(x-middle(z));return [smooth(n,1.3,2.3)*.9*smooth(s,5,12),smooth(n,-1.0,-1.9)*.45*smooth(s,6,14),.25*smooth(z,84,182)]},
      kelp:(x,z)=>{const s=Math.abs(x-middle(z));return smooth(s,13,20)*(1-smooth(s,30,46))*(.35+.35*Math.sin(x*.21+z*.17))},
      stones:(x,z)=>{const s=Math.abs(x-middle(z));return smooth(s,3.5,9)*(.07+.4*smooth(noise(x*1.7+3,z*1.4),.9,2)+.25*smooth(s,16,30))}})
    root.add(this.sea.root)
    // The lanterns: a stone foot, a brass stem and a small round light.
    const m=new Make(of)
    for(const {x,z} of lamps) {
      const y=bed(x,z), at=[x,y,z] as const
      // Three times the size of a lantern in the hand, so that each is seen from the one before it. The stem is short: she glides over them.
      const k=2.8, foot=y+.52, u=(a:number)=>a*k
      m.turned([[0,0],[.46,0],[.40,.12],[.18,.20],[0,.21]],{tint:0x6a6f74,finish:{rough:.85,metal:0},at},20).bar(.055,[x,y+.16,z],[x,foot+.03,z],{tint:paints.brass,finish:'brass'},.045,14)
        .turned([[0,0],[u(.13),u(.01)],[u(.15),u(.05)],[u(.10),u(.07)],[0,u(.07)]],{tint:paints.brass,finish:'brass',at:[x,foot,z]},28).ball([u(.115),u(.135),u(.115)],[x,foot+u(.20),z],{tint:0xffe2a4,finish:'lamp'},28).turned([[0,u(.09)],[u(.03),u(.08)],[u(.13),u(.02)],[u(.15),u(-.01)],[0,u(-.01)]],{tint:paints.brass,finish:'brass',at:[x,foot+u(.33),z]},28).ring(u(.045),u(.010),[x,foot+u(.45),z],{tint:paints.brass,finish:'brass'},24)
      for(let i=0;i<4;i++) {const a=i*Math.PI/2+.4;m.bar(u(.008),[x+Math.cos(a)*u(.135),foot+u(.05),z+Math.sin(a)*u(.135)],[x+Math.cos(a)*u(.135),foot+u(.33),z+Math.sin(a)*u(.135)],{tint:paints.brass,finish:'brass'},u(.008),8)}
    }
    m.done('Six lamps on the sea bed',root,false)
    lamps.forEach(({x,z},i)=>this.halos.set(i,x,bed(x,z)+1.08,z,3.6,1.3,.86,.42));this.halos.off(lamps.length);this.halos.done()
    root.add(this.halos.points)
    this.school=new School(cod,70);root.add(this.school.mesh)
    root.add(this.glow())
    // On the ice at the first hole: two planks up to her stern.
    const p=new Make(of);for(const s of [-1,1])p.box([.24,.05,2.60],[s*.33,.475,-3.42],{tint:0xc99a5e,finish:'wood',turn:[-.315,0,0]},.01);p.done('Planks',shore.root)
  }
  /** The light in the house over there, and the sky, in the ice round the second hole: old cracks shine in it. A finger's breadth under the deepest ice, so that no wave of it cuts the light. */
  private glow() {
    const mesh=new T.Mesh(new T.CircleGeometry(15,72).rotateX(Math.PI/2),new T.ShaderMaterial({name:'Light in the ice',transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,uniforms:{size:{value:15},power:this.shine},
      vertexShader:'varying vec2 at; varying float far; void main() { at = position.xz; vec4 v = modelViewMatrix*vec4(position,1.); far = length(v.xyz); gl_Position = projectionMatrix*v; }',
      fragmentShader:/* glsl */`varying vec2 at; varying float far; uniform float power;
        float h1(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        void main() {
          float r = length(at), a = atan(at.y,at.x), glow = exp(-r*r*.030), edge = 1. - smoothstep(8.,15.,r);
          vec2 p = at*.62 + .35*vec2(sin(at.y*.7),cos(at.x*.6)), cell = floor(p); float d1 = 9., d2 = 9.;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = cell + vec2(float(i),float(j)); vec2 o = g + .15 + .7*vec2(h1(g),h1(g + 7.)); float d = length(p - o); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
          float line = (1. - smoothstep(0.,.055 + .035*sin(a*3. + r),d2 - d1))*smoothstep(3.5,4.6,r);
          vec3 c = mix(vec3(.16,.62,.42),vec3(1.,.72,.34),exp(-r*r*.045))*glow*.85 + vec3(.78,1.,.86)*line*.75*exp(-r*.13);
          gl_FragColor = vec4(c*power*edge*exp(-max(0.,far - 14.)*.045),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.a = 0.;
        }`}))
    mesh.position.set(holeOut.x,-1.62,holeOut.z);mesh.name='Light in the ice';mesh.renderOrder=2
    return mesh
  }
  get place() {return this.wet?'under':'shore'}
  /** Seconds of play since the sledge came down on the stern. */
  private landed=Infinity
  /** Half a second or more from that moment, before it and after: somebody may speak. The way there is counted in work, and
      two who help each other are the quickest. */
  get calm() {return this.landed>=apart&&(this.stage!=='board'||this.t>=aboard||(aboard-this.t)/briskest>=apart)}
  enter() {
    const {drive,boat,sledge}=this
    this.done=false;this.stage='board';this.t=0;this.landed=Infinity;this.dive(false);this.dial.show(false)
    boat.manned=true;boat.seatAron.add(boat.pair.aron.rig);boat.seatAfi.add(boat.pair.joi.rig)
    for(const h of [boat.pair.aron,boat.pair.joi]) {h.rig.visible=true;h.rig.position.set(0,0,0);h.rig.rotation.set(0,Math.PI,0)}
    boat.lamps=0;boat.lampTurn.set(0,0);drive.put(0,floating,0)
    sledge.load();sledge.hitched(false);this.shore.root.add(sledge.root);this.aboard(0)
    // What brought them here stays on the ice. Nobody sits on it now.
    this.machine.park(this.shore.root,parked.x,.095,parked.z,parked.yaw)
    this.eye.copy(first.eye);this.aim.copy(first.aim);this.fov=first.fov
  }
  /** Under water, or on the ice. */
  private dive(on:boolean) {
    this.wet=on;this.ctx.submerge?.(on);(on?this.root:this.shore.root).add(this.boat.root)
  }
  /** The sledge over the ice, up the planks and on to the stern: u from 0 to 1. */
  private aboard(u:number) {
    const {sledge,boat}=this, z=mix(-6.3,-1.62,smooth(u)), foot=-4.64, lip=-2.20, on=1.06+floating
    if(u>=1) {boat.cradle.add(sledge.root);sledge.root.position.set(0,0,0);sledge.root.rotation.set(0,0,0);return}
    const y=(at:number)=>mix(.105,on,clamp((at-foot)/(lip-foot))), front=y(z+.5), back=y(z-.5)
    if(sledge.root.parent!==this.shore.root)this.shore.root.add(sledge.root)
    sledge.root.position.set(0,(front+back)/2,z);sledge.root.rotation.set(Math.atan2(front-back,1),Math.PI,0,'YXZ')
  }
  update(dt:number,hands:Hands) {
    const {drive,lens,sound}=this
    this.sea.update(dt);this.school.update(dt);this.landed+=dt
    if(this.stage==='board') {
      const u0=this.t/aboard;this.t+=dt*hands.pace;const u=this.t/aboard
      this.aboard(clamp(u))
      if(u0<1&&u>=1) {sound.cue('thump',.42,{pitch:.8});this.landed=0}
      drive.sink(dt,0,0,0);drive.show(dt)
      if(this.t>aboard+.5) {this.stage='sink';this.t=0;this.boat.lamps=1}
    } else if(this.stage==='sink') {
      const t=this.t+=dt*(hands.pace?Math.max(.7,hands.pace):.35)
      const y=floating-4.9*smooth(t,0,under+.6), rate=dt?(y-drive.y)/dt:0
      drive.sink(dt,clamp(rate,-3,0),0,1.2*smooth(t,1,under));drive.show(dt,1-.6*smooth(t,.4,2))
      // The lens comes along to the hole and goes down after her, beside the planks and well away from them.
      const k=smooth(t,.15,2.3), fall=smooth(t,1.75,2.75)
      this.eye.lerpVectors(first.eye,v0.set(-2.15,.62,-2.0),k);this.eye.y+=1.1*Math.sin(Math.PI*k)*.5-1.0*fall
      this.aim.lerpVectors(first.aim,v0.set(0,-1.9,1.6),k);this.fov=mix(first.fov,54,k)
      // A hand's breadth over the water the line runs up the glass, and under it lies the sea already.
      if(this.eye.y<.03) {
        this.surface(1);this.dive(true);this.stage='glide';this.t=0;drive.put(0,Math.min(drive.y,-4.4),1.2)
        lens.fresh=true;lens.to(v0.set(-2.5,-2.4,-5.4),v1.set(0,-4.4,3.4),54,dt)
      }
    } else if(this.stage==='glide') {
      this.t+=dt
      const left=holeOut.z+.4-drive.z, soft=smooth(this.t,.2,1.4)
      drive.glide(dt,Math.min(cruise*Math.min(1.15,hands.pace)*soft,Math.max(.55,left*.42)),hands.steer);drive.show(dt)
      this.follow(dt)
      if(left<.25) {this.stage='rise';this.t=0}
    } else if(this.stage==='rise') {
      // Up through the hole, seen from below.
      const go=hands.pace?Math.min(1.2,hands.pace):.45;this.t+=dt*go
      drive.sink(dt,1.55*go*smooth(this.t,0,.9),holeOut.x,holeOut.z+.4);drive.show(dt,.6)
      this.below(dt,smooth(this.t,1.5,3.4))
      // Her glass is out of the water: now the lens comes out too, and the sea runs down off it.
      if(drive.y>=-1.75) {
        this.surface(-1);this.dive(false);this.stage='up';this.t=0;drive.put(holeOut.x,-1.75,holeOut.z+.4);this.next.ready()
        this.eye.copy(over.eye);this.aim.copy(over.aim)
      }
    } else {
      this.t+=dt
      const {t}=this, {view}=this.next, y=mix(-1.75,afloat,smooth(t,0,1.7))+.16*Math.exp(-t*1.4)*Math.sin(t*3.4)
      drive.sink(dt,dt?(y-drive.y)/dt:0,holeOut.x,holeOut.z+.4);drive.climb=0;drive.show(dt,smooth(t,.5,2));this.next.wait(dt)
      const k=smooth(t,.25,surfacing);this.eye.lerpVectors(over.eye,view.eye,k);this.eye.y+=.22*Math.sin(Math.PI*k)
      this.aim.lerpVectors(over.aim,view.aim,smooth(t,.1,surfacing-.15));this.fov=mix(54,view.fov,k)
      if(t>=surfacing)this.done=true
    }
    if(this.wet) {this.eye.copy(lens.eye);this.aim.copy(lens.aim);this.fov=lens.fov}
    this.dial.update(dt,{x:drive.x,z:drive.z,yaw:drive.yaw,speed:drive.speed,steer:drive.turn},undefined,this.stage==='glide'&&this.t>.8)
    const sunk=this.wet?1:0
    sound.run(drive.speed,this.stage==='board'?.45:this.stage==='up'?.5:1,.35+.65*sunk)
  }
  /** Behind her and lower than she is, so that the ice shines over her; now and then a little to one side. */
  private follow(dt:number) {
    const {drive,lens}=this, down=smooth(drive.z,10,64), end=smooth(drive.z,holeOut.z-40,holeOut.z-7)
    const a=drive.yaw-Math.PI+.34*Math.sin(drive.z*.026-.4)*down*(1-end), back=mix(7.6,7.9,down)
    v0.set(drive.x+Math.sin(a)*back,drive.y+mix(1.9,-1.05,down),drive.z-Math.cos(a)*back)
    v1.set(drive.x-Math.sin(drive.yaw-Math.PI)*4.5,drive.y+mix(.4,1.35,down),drive.z+4.5)
    v2.set(drive.x-4.6,Math.max(bed(drive.x-4.6,drive.z-7)+1.0,drive.y-3.1),drive.z-7.2);v3.set(drive.x,drive.y+1.0,drive.z+.6)
    lens.to(v0.lerp(v2,end),v1.lerp(v3,end),mix(56,58,end),dt,mix(1.3,3.2,smooth(this.t,.5,4)))
  }
  private below(dt:number,k:number) {
    const {drive,lens}=this
    v0.set(drive.x-mix(4.6,2.6,k),mix(Math.max(bed(drive.x-4.6,drive.z-7)+1.0,level(holeOut.z)-3.1),-3.0,k),drive.z-mix(7.2,4.4,k));v1.set(drive.x,mix(drive.y+1,-1.1,k),drive.z+mix(.6,0,k))
    lens.to(v0,v1,58,dt,3.2)
  }
  light() {
    const {drive,boat}=this
    // The light that goes with her belongs to the water. Above it there is a breath of it on her yellow, and no round pool on the snow.
    boat.light(this.wet?1:.55,this.wet?1:this.stage==='sink'?.2-.05*smooth(this.t,.2,2.6):.2)
    if(!this.wet) {this.shore.light();if(drive.z<100)this.shore.far(1);return}
    // The two lamps that are nearest, and the light that comes down through the hole.
    const near=lamps.map((l,i)=>({i,d:Math.abs(l.z-drive.z-5)})).sort((a,b)=>a.d-b.d)
    for(const {i} of near.slice(0,2)) {const {x,z}=lamps[i];bulb(home.x+x,home.y+bed(x,z)+1.35,home.z+z,9,0xffcf86,9)}
    // Under the hole the light goes softer, and softer still as she comes up into it, or half the picture and the parcels would turn white.
    const under=smooth(drive.z,holeOut.z-34,holeOut.z-6), up=smooth(drive.y,-6.4,-3.6)*under, soft=(1-.45*under)*(1-.85*up);this.sea.rays.w=.38*soft;this.shine.value=(1-.5*under)*(1-.9*up)
    if(drive.z>holeOut.z-60)bulb(home.x+holeOut.x,home.y-2.2,home.z+holeOut.z,17,0xffd08a,20*smooth(drive.z,holeOut.z-60,holeOut.z-20)*soft)
  }
  arrive(u:number,eye:T.Vector3,aim:T.Vector3) {toSky(1-u,Math.PI,.41,9,eye,aim)}
  /** Another step begins. */
  rest() {this.dial.show(false)}
  dispose() {this.ctx.submerge?.(false);this.dial.dispose()}
}
