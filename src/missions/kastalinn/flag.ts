import * as T from 'three'
import { Company, type Act, type Blocking } from '../../cutscene-cast'
import { icelandicFlag } from '../../farm-flag'
import { Cord } from '../../joiner-rope'
import { empty } from '../kassabill/kit'
import { door, poleFoot, poleOut, poleTop } from './hut'
import { clamp, ease, mix, site, smooth, type Step, type Yard } from './yard'

// Fáninn: Aron Máni pulls the flag up the pole on the gable, 0.6 m of cloth on
// 2.2 m of pole. And then the two of them sit down in the door, a lantern burns
// in the window, the lens goes once round the tower and down to Adda Langamma.

const hoist=5, size=.264, low=2.62, high=poleTop-.03
const v=new T.Vector3()

export class FlagStep implements Step {
  private readonly flag:T.Group
  private readonly time={value:0}
  private readonly line=new Cord(.007,64)
  private readonly path=[0,1,2,3,4].map(()=>new T.Vector3())
  private readonly right=new T.Vector3()
  private readonly left=new T.Vector3()
  private up=0
  private at=0
  private end=0
  constructor(private readonly y:Yard) {
    const {hut,ctx}=y
    this.flag=empty('Flag on the gable',hut.top,0,low,poleOut);this.flag.scale.setScalar(size);this.flag.rotation.y=-2.793
    icelandicFlag({origin:new T.Vector3(.10,0,0),yaw:0,kit:{time:this.time,light:ctx.light,add:(o:T.Object3D)=>{o.castShadow=true;this.flag.add(o)}},box() {}} as unknown as Parameters<typeof icelandicFlag>[0])
    hut.top.add(this.line.mesh);this.show(false)
  }
  private show(on:boolean) {this.flag.visible=on;this.line.mesh.visible=on}
  enter(jumped:boolean) {
    const {y}=this
    this.up=this.at=this.end=0;this.show(true)
    if(jumped){const a=y.hut.at(.34,0,2.6,v);y.aron.place(a.x,a.y,a.z,Math.PI);const b=y.hut.at(-1.72,0,2.72,v);y.joi.place(b.x,b.y,b.z,Math.PI-.5)}
    this.asked=false
  }
  private asked=false
  update(dt:number) {
    const {y}=this, {aron,joi,hut}=y, a=hut.at(.34,0,2.6,this.right), near=y.walk(aron,a.x,a.z,Math.PI,dt), b=hut.at(-1.72,0,2.72,this.left)
    y.walk(joi,b.x,b.z,Math.PI-.5,dt);this.at+=dt
    // The sign comes when the lens is on the gable and the pole.
    if(!this.asked&&this.at>.9){this.asked=true;y.ask('flagg')}
    if((near||this.at>4)&&!this.end)this.up=Math.min(1,this.up+dt*y.hold/hoist)
    // Hand over hand.
    const pull=this.up*9, one=pull%1, two=(pull+.5)%1
    hut.at(.38,mix(1.12,.66,one),2.32,this.right);hut.at(.28,mix(1.12,.66,two),2.32,this.left)
    const look=hut.at(0,this.height-.3,poleOut,this.look)
    aron.step(dt,{hands:near?[{at:this.right,along:v.set(0,1,0)},{at:this.left,along:v}]:[undefined,undefined],look,effort:this.end?0:.3*y.hold})
    joi.step(dt,{hands:[undefined,undefined],look})
    if(this.up>=1&&!this.end){this.end=.001;y.rest();y.noise?.done()}
    if(this.end)this.end+=dt
    this.rig(near&&!this.end)
    y.orbit(200,9.6,3.6,0,2.35,.5,42,dt,1.6)
    return this.end>.5
  }
  private readonly look=new T.Vector3()
  private get height() {return mix(low,high,smooth(this.up,0,1)*.4+this.up*.6)}
  /** The line runs over the top of the pole: in his hands, or tied to its foot. */
  private rig(held:boolean) {
    const {path}=this, foot=poleFoot+.06
    this.flag.position.y=this.height
    if(held){path[0].copy(this.right).sub(this.y.hut.top.position);path[4].copy(this.left).sub(this.y.hut.top.position)} else {path[0].set(.042,foot,poleOut);path[4].set(.05,foot,poleOut)}
    path[1].set(.042,foot+.01,poleOut);path[2].set(.045,high+.01,poleOut);path[3].set(.05,foot+.01,poleOut)
    this.line.through(path,0)
  }
  /** Every frame from now on: it flies. */
  tick(dt:number) {this.time.value+=dt}
  whole() {this.up=1;this.end=9;this.show(true);this.rig(false)}
  dispose() {this.line.dispose();this.flag.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();const m=o.material as T.MeshLambertMaterial;m.map?.dispose();m.dispose()}})}
}

/** Seconds of the end: once round the tower, down into the yard, and the sticker. */
const round=6.2, down=8, tells=7.2, over=11.7
/** Where the lens comes to rest before it goes down: the door and the sunny side towards it. */
const last={bearing:205,far:13.6,up:5,look:1.5,fov:42} as const
/** Adda Langamma stands in the mown yard, the sun on her face when she looks up at the hut. */
const adda={x:76.5,z:-19.2} as const
const heading=Math.atan2(site.x-adda.x,site.z-adda.z)
/** From rest to rest: a quarter to gather speed, a quarter to lose it. */
export const sweep=(u:number,a=.26)=>{const x=clamp(u,0,1), top=1/(1-a);return x<a?top*x*x/(2*a):x>1-a?1-top*(1-x)**2/(2*a):top*(x-a/2)}

/** The end: they sit down in the door, the light goes low, and somebody in the yard has seen it. */
export class Evening {
  t=0
  private readonly sat=[0,0]
  private readonly lantern:T.Group
  private readonly flame:T.MeshStandardMaterial
  private readonly warmth:T.MeshBasicMaterial
  private readonly glow:T.Mesh
  private lamps?:{lamp:T.Light,colour:T.Color,strength:number,to:T.Color,much:number}[]
  private scene?:T.Scene
  private plain=1
  private readonly yard:Company
  private readonly stands:Blocking
  private readonly acts:readonly Act[]
  private readonly from={bearing:0,far:0,up:0,fov:0,gaze:new T.Vector3()}
  constructor(private readonly y:Yard) {
    this.yard=new Company(['arelia'],(x,z)=>y.ground(x,z));this.yard.only([]);y.ctx.root.add(this.yard.root)
    this.stands=this.yard.path('arelia',{x:adda.x,z:adda.z,yaw:heading+.12})
    const up=y.hut.at(0,1.2,1.5)
    this.acts=[{do:'look',t:-9,toward:[up.x,up.y-y.ground(adda.x,adda.z),up.z]},{do:'smile',t:down-1.4},{do:'raise',t:down-1,dur:2.9,arm:'R',amount:.92},{do:'talk',t:tells,dur:3}]
    // On the sill, from the beginning: a lantern of tin with a glass.
    const {hut}=y
    this.lantern=empty('Lantern in the window',hut.top,.62,.965,1.22)
    const tin=new T.MeshStandardMaterial({color:0x30373c,metalness:.55,roughness:.5}), glass=this.flame=new T.MeshStandardMaterial({color:0x6b5a3a,emissive:0xffa63d,emissiveIntensity:0,roughness:.3})
    const part=(g:T.BufferGeometry,m:T.Material,at:number)=>{const o=new T.Mesh(g,m);o.position.y=at;this.lantern.add(o)}
    part(new T.CylinderGeometry(.07,.08,.035,20),tin,.02);part(new T.CylinderGeometry(.052,.058,.15,20),glass,.11);part(new T.ConeGeometry(.075,.06,20),tin,.215);part(new T.TorusGeometry(.045,.006,8,20),tin,.27)
    // What it lights inside: soft and without an edge.
    const sheet=new T.PlaneGeometry(2.7,1.8,18,12), p=sheet.getAttribute('position'), c=new Float32Array(p.count*3), tone=new T.Color(0xff9a3c)
    for(let i=0;i<p.count;i++){const k=Math.max(0,1-Math.hypot(p.getX(i)-.62,(p.getY(i)-.1)*1.25)/2.0)**1.6*Math.min(1,(1.35-Math.abs(p.getX(i)))/.3)*Math.min(1,(.9-Math.abs(p.getY(i)))/.3);c.set([tone.r*k,tone.g*k,tone.b*k],3*i)}
    sheet.setAttribute('color',new T.BufferAttribute(c,3))
    this.warmth=new T.MeshBasicMaterial({vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:0,side:T.DoubleSide})
    this.glow=new T.Mesh(sheet,this.warmth);this.glow.name='Light in the hut';this.glow.position.set(0,.95,.35);hut.top.add(this.glow)
    this.lit(0)
  }
  /** The lantern stands in the window once there is a window. */
  shown(on:boolean) {this.lantern.visible=on;this.glow.visible=on&&this.warmth.opacity>0}
  /** A low, warm sun, and the lantern burns. */
  private lit(k:number) {
    this.flame.emissiveIntensity=3.2*k;this.warmth.opacity=.85*k;this.glow.visible=k>0&&this.lantern.visible
    if(!k&&!this.lamps)return
    if(!this.lamps) {
      let top:T.Object3D=this.y.ctx.root;while(top.parent)top=top.parent
      const lights=top.children.filter((o):o is T.Light=>(o as T.Light).isLight), sun=lights.find(o=>(o as T.DirectionalLight).isDirectionalLight)
      this.lamps=lights.filter(l=>(l as T.DirectionalLight).isDirectionalLight||(l as T.HemisphereLight).isHemisphereLight).map(lamp=>({lamp,colour:lamp.color.clone(),strength:lamp.intensity,to:new T.Color(lamp===sun?0xffcf9c:0xe0dbea).multiply(lamp===sun?white:lamp.color),much:lamp.intensity*(lamp===sun?.98:.90)}))
      this.scene=top instanceof T.Scene?top:undefined;this.plain=this.scene?.environmentIntensity??1
    }
    for(const {lamp,colour,strength,to,much} of this.lamps){lamp.color.lerpColors(colour,to,k);lamp.intensity=mix(strength,much,k)}
    if(this.scene)this.scene.environmentIntensity=this.plain*mix(1,.88,k)
  }
  update(dt:number) {
    const {y}=this, {hut}=y, before=this.t
    if(!before) {
      const x=y.eye.x-site.x, z=y.eye.z-site.z
      Object.assign(this.from,{bearing:Math.atan2(x,-z),far:Math.hypot(x,z),up:y.eye.y-hut.floor,fov:y.fov});this.from.gaze.copy(y.gaze);y.cut()
    }
    this.t+=dt
    this.lit(smooth(this.t,.3,4.2))
    for(const i of [0,1] as const) {
      const m=i?y.joi:y.aron, x=(door[0]+door[1])/2+(i?-.24:.25), z=1.60, front=hut.at(x,0,z+.42,v)
      if(!this.sat[i]&&y.walk(m,front.x,front.z,0,dt)||this.sat[i]>0||this.t>5) {
        // He sits down on the two boards before the door.
        this.sat[i]=Math.min(1,this.sat[i]+dt/1.1)
        const k=smooth(this.sat[i],0,1);m.root.position.set(front.x,hut.floor,hut.top.position.z+z+.42*(1-k));m.root.rotation.y*=1-ease(9,dt)
        m.step(dt,{hands:[undefined,undefined],seat:22,sat:k,look:hut.at(i?3.5:4.5,1.2,14,this.far)})
      } else m.step(dt,{hands:[undefined,undefined]})
    }
    this.yard.play('arelia',this.t,this.acts,{blocking:this.stands})
    this.lens()
    if(before<tells&&this.t>=tells)y.kit.say('kofi-3')
    return this.t>over
  }
  /** Once round the tower with the hut in the middle of the picture, then down along the way she looks. */
  private lens() {
    const {y,from,t}=this, {hut}=y, u=sweep(t/round), out=smooth(t,0,round*.55), full=Math.PI*2, to=last.bearing*Math.PI/180
    const b=from.bearing+u*(full+((to-from.bearing)%full+full*1.5)%full-Math.PI), far=mix(from.far,last.far,out), up=mix(from.up,last.up,out)+1.1*Math.sin(Math.PI*u)
    hut.at(Math.sin(b)*far,up,-Math.cos(b)*far,y.eye)
    y.gaze.lerpVectors(from.gaze,hut.at(0,last.look,0,v),out);y.fov=mix(from.fov,last.fov,out)
    if(t<round+.1)return
    const k=smooth(t,round+.1,down), g=y.ground(adda.x,adda.z), s=Math.sin(heading+.34), c=Math.cos(heading+.34)
    // The gaze is there a little before the lens.
    y.eye.lerp(v.set(adda.x+s*2.75,g+1.42,adda.z+c*2.75),k*k*(3-2*k)*.35+k*.65);y.gaze.lerp(v.set(adda.x,g+1.36,adda.z),smooth(t,round+.1,down-.45));y.fov=mix(y.fov,36,k)
  }
  /** The next picture has its own people. */
  leave() {this.yard.only([]);this.y.aron.root.visible=this.y.joi.root.visible=false}
  private readonly far=new T.Vector3()
  dispose() {
    for(const {lamp,colour,strength} of this.lamps??[]){lamp.color.copy(colour);lamp.intensity=strength}
    if(this.scene)this.scene.environmentIntensity=this.plain
    for(const o of [...this.lantern.children,this.glow]){const m=o as T.Mesh;m.geometry.dispose();(m.material as T.Material).dispose()}
  }
}
const white=new T.Color(1,1,1)
