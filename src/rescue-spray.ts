import * as T from 'three'
import type { SkyLight } from './sky'
import { FordSplash } from './ford-splash'
import { activeGraphics } from './graphics'

// Everything loose that a rescue stirs up: the wave when she goes in, the ring
// of spray under the rotor, water that pours out of her doors, dust where she
// lands, the lamp's beam and the pool it makes. High throws the river's own
// water (src/ford-splash.ts); the other tiers throw soft balls of it.

const tau=2*Math.PI, clamp=T.MathUtils.clamp
interface Thrower {
  readonly root:T.Object3D
  toss(x:number,y:number,z:number,vx:number,vy:number,vz:number,life:number,size:number,cover:number,fine:number):void
  drop(x:number,y:number,z:number,vx:number,vy:number,vz:number,size:number,life?:number):void
  flush(warm?:boolean):void
  reset():void
}

/** Soft balls that fly and fade, for Medium and Low. One draw, one upload when something is thrown. */
class Puffs implements Thrower {
  readonly root:T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
  private readonly size=360
  private readonly birth=new T.InstancedBufferAttribute(new Float32Array(4*this.size),4)
  private readonly motion=new T.InstancedBufferAttribute(new Float32Array(4*this.size),4)
  private readonly shape=new T.InstancedBufferAttribute(new Float32Array(3*this.size),3)
  private next=0
  private until=-1
  constructor(private readonly seconds:{value:number},colour:T.Color,name:string) {
    const g=new T.InstancedBufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
    g.setIndex([0,1,2,1,3,2])
    for(const [n,a] of [['birth',this.birth],['motion',this.motion],['shape',this.shape]] as const)g.setAttribute(n,a.setUsage(T.DynamicDrawUsage))
    this.root=new T.Mesh(g,new T.ShaderMaterial({name:'Rescue puffs',transparent:true,depthWrite:false,uniforms:{seconds,colour:{value:colour}},
      vertexShader:`uniform float seconds; attribute vec4 birth,motion; attribute vec3 shape; varying vec2 at; varying float cover,lot;
      void main(){
        float age=seconds-birth.w,f=age/max(.001,motion.w);
        if(age<0.||f>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
        float fine=shape.z,drag=mix(.7,3.2,fine),run=(1.-exp(-drag*age))/drag;
        vec3 p=birth.xyz+motion.xyz*run; p.y-=.5*mix(9.8,1.6,fine)*age*age;
        float r=shape.x*(.5+1.5*(1.-exp(-3.*age))+.4*age);
        p.y=max(p.y,birth.y+r*.2);
        vec4 v=viewMatrix*vec4(p,1.);
        lot=fract(birth.x*7.3+birth.z*3.1);
        float c=cos(lot*6.28),s=sin(lot*6.28);
        v.xy+=mat2(c,s,-s,c)*position.xy*r;
        at=position.xy; cover=shape.y*(1.-f)*smoothstep(1.2,3.5,-v.z);
        gl_Position=projectionMatrix*v;
      }`,
      fragmentShader:`uniform vec3 colour; varying vec2 at; varying float cover,lot;
      void main(){
        float r=length(at), a=atan(at.y,at.x), edge=.78+.10*sin(a*3.+lot*20.)+.07*sin(a*7.+lot*50.);
        float o=cover*(1.-smoothstep(edge*.35,edge,r));
        if(o<.01)discard;
        gl_FragColor=vec4(colour*(.82+.30*at.y*.5),o);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}))
    this.root.name=name
    this.root.frustumCulled=false
    this.root.visible=false
    this.root.renderOrder=3
    g.instanceCount=this.size
  }
  toss(x:number,y:number,z:number,vx:number,vy:number,vz:number,life:number,size:number,cover:number,fine:number) {
    const i=this.next, now=this.seconds.value
    this.next=(i+1)%this.size
    this.birth.setXYZW(i,x,y,z,now);this.motion.setXYZW(i,vx,vy,vz,life);this.shape.setXYZ(i,size*1.5,cover*.8,fine)
    this.birth.needsUpdate=this.motion.needsUpdate=this.shape.needsUpdate=true
    this.until=Math.max(this.until,now+life)
  }
  private skip=0
  drop(x:number,y:number,z:number,vx:number,vy:number,vz:number,size:number) {
    // One in five is enough here.
    if(this.skip=(this.skip+1)%5)return
    this.toss(x,y,z,vx,vy,vz,Math.max(.25,vy/5),.03+size*5,1.1,0)
  }
  flush(warm=false) {this.root.visible=warm||this.seconds.value<this.until}
  reset() {this.until=-1;this.motion.array.fill(0);this.motion.needsUpdate=true;this.root.visible=false}
}

const washVertex=`varying vec2 at; void main(){at=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
// Pressed flat in the middle, then rings that run outwards, torn into streaks.
const washFragment=`uniform float seconds,strength; uniform vec3 foam; varying vec2 at;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  void main(){
    float r=length(at); if(r>1.)discard;
    float a=atan(at.y,at.x), wave=r*15.-seconds*10.;
    // Around the circle without a seam: the noise reads the direction, not the angle.
    vec2 d=at/max(r,.001);
    float torn=n(d*7.+vec2(r*3.-seconds*2.4,seconds*.7)), fine=n(d*26.+vec2(seconds*3.,r*9.-seconds*7.));
    float crest=pow(.5+.5*sin(wave+3.*torn+1.4*sin(a*5.+seconds)),3.);
    float ring=smoothstep(.16,.42,r)*(1.-smoothstep(.62,1.,r));
    float o=ring*(crest*(.30+.7*torn)+.55*smoothstep(.55,.95,fine)*torn)*strength;
    if(o<.01)discard;
    gl_FragColor=vec4(foam,min(.86,o));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`
const beamVertex=`varying float along; varying vec3 n,v; void main(){along=uv.y;vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}`
const beamFragment=`uniform float level; uniform vec3 tint; varying float along; varying vec3 n,v;
  void main(){
    float face=abs(dot(normalize(n),normalize(v)));
    float o=pow(face,2.2)*(.10+.90*along*along)*level*smoothstep(1.5,6.,length(v));
    gl_FragColor=vec4(tint*o,1.);
    #include <colorspace_fragment>
  }`
const poolFragment=`uniform float level; uniform vec3 tint; varying vec2 at;
  void main(){float r=length(at); if(r>1.)discard; float o=(1.-smoothstep(.55,1.,r))*(.72+.28*smoothstep(.2,.7,r))*level; gl_FragColor=vec4(tint*o,1.);
  #include <colorspace_fragment>
  }`

export class RescueSpray {
  readonly root=new T.Group()
  private readonly clock={value:0}
  readonly water:Thrower
  readonly dust:Thrower
  private readonly wash:T.Mesh<T.BufferGeometry,T.ShaderMaterial>
  private readonly beam:T.Mesh<T.BufferGeometry,T.ShaderMaterial>
  private readonly pool:T.Mesh<T.BufferGeometry,T.ShaderMaterial>
  private readonly normal=new T.Vector3()
  private readonly way=new T.Vector3()
  private readonly rich:boolean
  private readonly glow:number
  private seed=7
  private owed=0
  private poured=0
  private blow=0

  constructor(light:SkyLight,winter:boolean,private readonly surface:(x:number,z:number)=>number) {
    const {root,clock}=this
    root.name='Rescue | spray'
    this.rich=activeGraphics().shader==='high'
    const shine=light==='day'?1:light==='sunset'?.9:light==='rain'?.6:.22
    const clear=new T.Color(light==='day'?0xe3f3f4:light==='sunset'?0xffe5ce:light==='rain'?0xc3dfe8:0x93c9ed)
    const earth=winter?new T.Color(.80,.86,.92):new T.Color(.30,.225,.15)
    if(this.rich) {
      this.water=new FordSplash(clock,clear,shine,'Wave')
      const dust=this.dust=new FordSplash(clock,earth,shine,'Wave')
      ;((dust.root.children[0] as T.Mesh).material as T.ShaderMaterial).uniforms.froth.value.copy(earth).multiplyScalar(1.15)
    } else {
      this.water=new Puffs(clock,clear.clone().multiplyScalar(shine),'Rescue | water')
      this.dust=new Puffs(clock,earth.clone().multiplyScalar(1.4*shine),'Rescue | dust')
    }
    this.wash=new T.Mesh(new T.CircleGeometry(1,48).rotateX(-Math.PI/2),new T.ShaderMaterial({name:'Rescue wash',vertexShader:washVertex,fragmentShader:washFragment,transparent:true,depthWrite:false,
      uniforms:{seconds:clock,strength:{value:0},foam:{value:clear.clone().multiplyScalar(.72*shine)}}}))
    this.wash.name='Rescue | rings on the water'
    const added={transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide} as const
    // By day the lamp is a hint; at night it is the whole picture.
    this.glow=light==='aurora'?1:light==='rain'?.6:light==='sunset'?.45:.22
    const tint={value:new T.Color(1,.95,.82)}
    this.beam=new T.Mesh(new T.CylinderGeometry(.028,1,1,40,1,true).translate(0,-.5,0),new T.ShaderMaterial({name:'Rescue beam',vertexShader:beamVertex,fragmentShader:beamFragment,...added,uniforms:{level:{value:0},tint}}))
    this.beam.name='Rescue | beam of the lamp'
    this.pool=new T.Mesh(new T.CircleGeometry(1,40).rotateX(-Math.PI/2),new T.ShaderMaterial({name:'Rescue pool of light',vertexShader:washVertex,fragmentShader:poolFragment,...added,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4,uniforms:{level:{value:0},tint}}))
    this.pool.name='Rescue | pool of light'
    for(const m of [this.wash,this.beam,this.pool]) {m.frustumCulled=false;m.renderOrder=2;m.visible=false}
    root.add(this.water.root,this.dust.root,this.wash,this.beam,this.pool)
  }
  private r() {return ((this.seed=Math.imul(this.seed,1664525)+1013904223|0)>>>0)/4294967296}

  /** Something the size of a car falls in at vx, vz. */
  plunge(x:number,y:number,z:number,vx:number,vz:number,power:number) {
    const {water}=this, n=this.rich?1:.45
    // A crown all round her, highest ahead, then a column in the middle.
    // Torn into tongues of unequal height, thin enough to see the sky through.
    for(let i=0;i<58*n;i++) {
      const a=tau*this.r(), c=Math.cos(a), s=Math.sin(a), tongue=.45+.55*Math.abs(Math.sin(a*3.5+1)), out=(2+4.6*this.r())*power, up=(2.6+6.6*this.r()*tongue)*power
      water.toss(x+c*1.3,y,z+s*1.9,c*out+.45*vx,up,s*out+.45*vz,.7+.8*this.r(),.24+.34*this.r(),.62,.05+.2*this.r())
    }
    for(let i=0;i<11*n;i++)water.toss(x+(this.r()-.5)*2.4,y,z+(this.r()-.5)*2.4,(this.r()-.5)*3+.2*vx,(5+5.5*this.r())*power,(this.r()-.5)*3+.2*vz,1.0+.7*this.r(),.26+.34*this.r(),.6,.14)
    for(let i=0;i<14*n;i++) {const a=tau*this.r();water.toss(x,y+.3,z,Math.cos(a)*5*power,2.2*power,Math.sin(a)*5*power,1.5+this.r(),.7+.6*this.r(),.20,.95)}
    for(let i=0;i<760*n;i++) {const a=tau*this.r(), out=(1.5+9*this.r())*power;water.drop(x,y,z,Math.cos(a)*out+.4*vx,(3+10*this.r())*power,Math.sin(a)*out+.4*vz,.006+.012*this.r()*this.r())}
  }
  /** What runs out of a car that has just left the river. amount 0 to 1. */
  pour(at:T.Vector3,floor:number,vx:number,vz:number,amount:number,dt:number) {
    this.poured+=dt*amount*(this.rich?70:22)
    for(;this.poured>=1;this.poured--) {
      const a=tau*this.r(), x=at.x+Math.cos(a)*.10, z=at.z+Math.sin(a)*.10, life=clamp(Math.sqrt(2*Math.max(.2,at.y-floor)/9.8),.2,1.1)
      this.water.toss(x,at.y,z,vx+(this.r()-.5)*.7,-.4,vz+(this.r()-.5)*.7,life,.09+.10*this.r(),.85*amount,.10)
      this.water.drop(x,at.y,z,vx+(this.r()-.5)*1.6,.3,vz+(this.r()-.5)*1.6,.005+.006*this.r(),life)
      this.water.drop(x,at.y,z,vx+(this.r()-.5)*1.6,0,vz+(this.r()-.5)*1.6,.004+.006*this.r(),life)
    }
  }
  /** The wind under the rotor. wet: over water at height y. strength 0 to 1. */
  under(x:number,y:number,z:number,strength:number,wet:boolean,dt:number) {
    this.blow=wet?strength:0
    this.wash.position.set(x,y+.05,z)
    this.wash.scale.setScalar(13)
    if(strength<.05)return
    this.owed+=dt*strength*(this.rich?74:24)
    for(;this.owed>=1;this.owed--) {
      const a=tau*this.r(), c=Math.cos(a), s=Math.sin(a), far=4.4+3.6*this.r(), px=x+c*far, pz=z+s*far, ground=this.surface(px,pz), fast=(5+7*this.r())*strength
      // Water only where there is water: the banks give dust and straw.
      const over=wet&&ground<=y+.06
      if(over) {
        this.water.toss(px,y+.05,pz,c*fast,1.6+2.4*this.r(),s*fast,.9+.6*this.r(),.40+.5*this.r(),.40,.75)
        if(this.r()<.5)this.water.toss(px,y+.05,pz,c*fast*.8,1+2*this.r(),s*fast*.8,.5+.4*this.r(),.16+.16*this.r(),.8,.2)
        for(let i=0;i<3;i++)this.water.drop(px,y+.05,pz,c*fast*(.6+.6*this.r()),1+3*this.r(),s*fast*(.6+.6*this.r()),.004+.007*this.r())
      } else if(this.r()<.5) {
        this.dust.toss(px,ground+.05,pz,c*fast,.7+1.3*this.r(),s*fast,.9+.8*this.r(),.40+.6*this.r(),.20,.9)
        this.dust.drop(px,ground+.05,pz,c*fast*.7,1+2.6*this.r(),s*fast*.7,.004+.005*this.r())
      }
    }
  }
  /** Four wheels meet the road. */
  touch(x:number,y:number,z:number,power:number) {
    const n=this.rich?1:.4
    for(let i=0;i<46*n;i++) {
      const a=tau*this.r(), c=Math.cos(a), s=Math.sin(a), fast=(2.2+4.8*this.r())*power
      this.dust.toss(x+c*.9,y+.08,z+s*1.4,c*fast,.8+1.6*this.r()*power,s*fast,.8+.9*this.r(),.34+.5*this.r(),.5,.80)
    }
    for(let i=0;i<90*n;i++) {const a=tau*this.r(), fast=(1+5*this.r())*power;this.dust.drop(x+Math.cos(a),y+.05,z+Math.sin(a)*1.5,Math.cos(a)*fast,1.4+3.4*this.r()*power,Math.sin(a)*fast,.005+.008*this.r()*this.r())}
  }
  /** The lamp shines from one place at another. level 0 to 1. */
  shine(from:T.Vector3,to:T.Vector3,level:number) {
    const {beam,pool,way,normal,surface}=this, on=level*this.glow
    beam.visible=pool.visible=on>.004
    if(!beam.visible)return
    const long=way.copy(to).sub(from).length(), wide=Math.min(5.5,1.2+long*.11)
    beam.position.copy(from)
    beam.quaternion.setFromUnitVectors(down,way.multiplyScalar(1/Math.max(.01,long)))
    beam.scale.set(wide,long,wide)
    beam.material.uniforms.level.value=on*.42
    const y=surface(to.x,to.z)
    // Water lies flat, a bank beside it does not count.
    if(this.blow>0)normal.set(0,1,0)
    else normal.set(surface(to.x-1,to.z)-surface(to.x+1,to.z),2,surface(to.x,to.z-1)-surface(to.x,to.z+1)).normalize()
    pool.position.set(to.x,y+.07,to.z)
    pool.quaternion.setFromUnitVectors(upward,normal)
    pool.scale.setScalar(wide*1.15)
    // From far away it is only a star in the hill.
    const near=clamp(1.35-long/70,0,1)
    pool.visible=near>0
    beam.material.uniforms.level.value*=near
    pool.material.uniforms.level.value=on*.55*near
  }
  /** After everything has been thrown for this picture. */
  update(dt:number,warm=false) {
    this.clock.value+=dt
    const {strength}=this.wash.material.uniforms
    strength.value+=(this.blow-strength.value)*(1-Math.exp(-dt*4))
    this.wash.visible=warm||strength.value>.02
    this.blow=0
    this.water.flush(warm)
    this.dust.flush(warm)
  }
  reset() {
    this.water.reset();this.dust.reset()
    this.wash.material.uniforms.strength.value=this.owed=this.poured=this.blow=0
    this.wash.visible=this.beam.visible=this.pool.visible=false
  }
}
const down=new T.Vector3(0,-1,0), upward=new T.Vector3(0,1,0)
