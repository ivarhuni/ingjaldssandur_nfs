import * as T from 'three'
import { closing } from '../../closing'
import { icelandicFlag } from '../../farm-flag'
import { Cord } from '../../joiner-rope'
import { empty } from '../kassabill/kit'
import { poleFoot, poleOut, poleTop } from './hut'
import { mix, smooth, type Step, type Yard } from './yard'

// Fáninn: Aron Máni pulls the flag up the pole on the gable, 0.6 m of cloth on
// 2.2 m of pole. While it runs out in the wind the light goes low, a lantern is lit
// in the window, and the lens draws back until the whole tower is in the picture.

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
    return this.end>0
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

/** Where the lens draws back to while the flag flies: the whole hut on its tower, the pole and the sunny side towards it. */
const last={bearing:205,far:14.2,up:4.6,look:1.6,fov:42} as const

/** The end: the flag is up, the light goes low and the lantern in the window is lit. It is all in one picture, and Langamma says her word over the leap. */
export class Evening {
  t=0
  private readonly lantern:T.Group
  private readonly flame:T.MeshStandardMaterial
  private readonly warmth:T.MeshBasicMaterial
  private readonly glow:T.Mesh
  private lamps?:{lamp:T.Light,colour:T.Color,strength:number,to:T.Color,much:number}[]
  private scene?:T.Scene
  private plain=1
  constructor(private readonly y:Yard) {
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
  /** dt: what the hut moves by. real: what has gone by; the words and the music go by that. */
  update(dt:number,real=dt) {
    const {y}=this, top=y.hut.at(0,poleTop-.2,poleOut,v)
    this.t+=real
    this.lit(smooth(this.t,.2,1.7))
    // They stand where they are, their heads back, and look at what they did.
    for(const m of [y.aron,y.joi])m.step(dt,{hands:[undefined,undefined],look:top})
    y.orbit(last.bearing,last.far,last.up,0,last.look,.3,last.fov,dt,1.5)
    return this.t>=closing
  }
  /** The next picture has its own people. */
  leave() {this.y.aron.root.visible=this.y.joi.root.visible=false}
  dispose() {
    for(const {lamp,colour,strength} of this.lamps??[]){lamp.color.copy(colour);lamp.intensity=strength}
    if(this.scene)this.scene.environmentIntensity=this.plain
    for(const o of [...this.lantern.children,this.glow]){const m=o as T.Mesh;m.geometry.dispose();(m.material as T.Material).dispose()}
  }
}
const white=new T.Color(1,1,1)
