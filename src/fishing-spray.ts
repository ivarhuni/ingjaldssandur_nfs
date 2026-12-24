import * as T from 'three'
import { wet, wetClipGLSL, wetEnd, wetGLSL } from './fishing-wet'
import { FordSplash } from './ford-splash'
import { activeGraphics } from './graphics'

// Everything the river throws when something goes in or out of it: drops that
// fly and fall, crowns of water, rings that run out, bubbles that find their
// way up. A thrown thing is written once and the graphics card does the rest.

/** The place the thrown things are measured in. */
const thrown={sprayPlace:{value:new T.Matrix4()}}
/** A ring of instances. Each is eight numbers: where and when, how and how big. */
class Thrown {
  readonly mesh:T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
  private readonly buffer:T.InstancedInterleavedBuffer
  private next=0
  private from=0
  private until=0
  constructor(shape:T.BufferGeometry,private readonly room:number,name:string,material:T.ShaderMaterialParameters,order:number) {
    const g=new T.InstancedBufferGeometry()
    g.index=shape.index
    for(const [n,a] of Object.entries(shape.attributes))g.setAttribute(n,a)
    this.buffer=new T.InstancedInterleavedBuffer(new Float32Array(room*8).fill(-1e3),8)
    this.buffer.setUsage(T.DynamicDrawUsage)
    g.setAttribute('birth',new T.InterleavedBufferAttribute(this.buffer,4,0))
    g.setAttribute('motion',new T.InterleavedBufferAttribute(this.buffer,4,4))
    g.instanceCount=room
    this.mesh=new T.Mesh(g,new T.ShaderMaterial({name,transparent:true,depthWrite:false,side:T.DoubleSide,...material,uniforms:{...wet,...thrown}}))
    this.mesh.name=name
    this.mesh.frustumCulled=false
    this.mesh.renderOrder=order
    this.mesh.visible=false
  }
  add(x:number,y:number,z:number,vx:number,vy:number,vz:number,size:number,life:number) {
    const o=this.next*8, d=this.buffer.array as Float32Array, now=wet.wetTime.value
    d[o]=x;d[o+1]=y;d[o+2]=z;d[o+3]=now
    d[o+4]=vx;d[o+5]=vy;d[o+6]=vz;d[o+7]=size
    this.next=(this.next+1)%this.room
    this.until=Math.max(this.until,now+life)
    this.buffer.needsUpdate=true
    this.from=now
  }
  flush() { this.mesh.visible=wet.wetTime.value<this.until }
  clear() {
    (this.buffer.array as Float32Array).fill(-1e3)
    this.buffer.needsUpdate=true
    this.until=this.from=0
  }
}
const quad=()=>new T.PlaneGeometry(2,2)
const head='attribute vec4 birth, motion;\nuniform mat4 sprayPlace;\n'+wetGLSL+wetClipGLSL+`
  float lotOf(float k) { return fract(sin(dot(birth.xyz,vec3(12.98,78.2,37.7))+k)*4375.85); }
  const vec4 nowhere=vec4(2.,2.,2.,1.);
`

export class Spray {
  readonly root=new T.Group()
  private readonly drops:Thrown
  private readonly crowns:Thrown
  private readonly rings:Thrown
  private readonly bubbles:Thrown
  private seed=7
  /** White water with the light in it, on High. Lives in the valley, not in the place. */
  readonly foam=activeGraphics().shader==='high'?new FordSplash(wet.wetTime,new T.Color(0xe3f3f4),1,'Wave'):undefined
  constructor() {
    this.root.name='Spray of the river'
    // A drop is a lens: a bright rim, a dark side and a spark of sun, drawn out along its flight.
    this.drops=new Thrown(quad(),900,'River drops',{vertexShader:head+`
      varying vec2 at; varying float thin;
      void main() {
        float age=wetTime-birth.w; vec3 v=motion.xyz-vec3(0.,9.81*age,0.), p=birth.xyz+motion.xyz*age-vec3(0.,4.905*age*age,0.);
        if(age<0.||age>4.||p.y<-.02||wetUnder>.5) { gl_Position=nowhere; return; }
        vec4 a=viewMatrix*sprayPlace*vec4(p,1.), b=viewMatrix*sprayPlace*vec4(p+v*.018,1.);
        vec2 way=b.xy-a.xy; float far=length(way); way=far>1e-5?way/far:vec2(0.,1.);
        float r=max(motion.w,-a.z*.0011);
        thin=min(1.,motion.w/r*1.2)*smoothstep(.25,.7,-a.z);
        a.xy+=way*position.y*(r+far*.5)+vec2(-way.y,way.x)*position.x*r;
        at=position.xy; gl_Position=projectionMatrix*a;
      }`,fragmentShader:wetGLSL+`
      varying vec2 at; varying float thin;
      void main() {
        float d=dot(at,at); if(d>1.) discard;
        float top=smoothstep(-.9,.9,at.y), spark=smoothstep(.34,.0,length(at-vec2(-.22,.36)));
        vec3 c=wetFroth*mix(.62,1.14,top)+spark*wetLight*1.7;
        gl_FragColor=vec4(c,(.80+.2*spark)*thin*smoothstep(1.,.55,d));`+wetEnd+'}'},7)
    // A crown: a wall of water that opens like a bell and tears at the rim.
    const bell=new T.PlaneGeometry(1,1,56,9).translate(.5,.5,0)
    this.crowns=new Thrown(bell,12,'River crowns',{vertexShader:head+`
      varying vec2 at; varying float age_, lot; varying vec3 on;
      void main() {
        float life=.42+.36*motion.w, age=(wetTime-birth.w)/life;
        if(age<0.||age>1.||wetUnder>.5) { gl_Position=nowhere; return; }
        float a=position.x*6.2832, v=position.y, s=motion.w;
        lot=lotOf(1.);
        float teeth=.30+.95*wetNoise(vec2(cos(a),sin(a))*3.4+lot*40.)+.45*wetNoise(vec2(cos(a),sin(a))*9.+lot*17.);
        float r=s*(.16+.60*(1.-exp(-3.2*age)))*(1.+.75*v*v+.20*wetNoise(vec2(cos(a),sin(a))*5.+lot*9.)), h=s*1.0*teeth*sin(3.1416*pow(age,.62));
        vec3 p=vec3(birth.x+cos(a)*r,birth.y+h*v,birth.z+sin(a)*r);
        p.xz+=motion.xz*age*life;
        at=vec2(position.x*18.,v); age_=age; on=p;
        gl_Position=projectionMatrix*viewMatrix*sprayPlace*vec4(p,1.);
      }`,fragmentShader:wetGLSL+`
      varying vec2 at; varying float age_, lot; varying vec3 on;
      void main() {
        float strand=wetNoise(vec2(at.x*2.+lot*9.,at.y*2.2-age_*3.)), fine=wetNoise(vec2(at.x*6.3,at.y*7.-age_*7.));
        float hold=strand*.85+fine*.6-at.y*.62-age_*.75+.24;
        float a=smoothstep(.10,.42,hold);
        if(a<.01) discard;
        float edge=1.-smoothstep(.10,.55,hold);
        vec3 c=mix(vec3(.20,.42,.42),wetFroth,.38+.62*edge)*(.72+.5*fine);
        gl_FragColor=vec4(c,a*(.50+.4*edge)*(1.-smoothstep(.6,1.,age_))*smoothstep(-.05,.16,at.y));`+wetEnd+'}'},6)
    // Rings: the slope of a few waves that run out and die, seen as light and dark on the water.
    this.rings=new Thrown(quad().rotateX(-Math.PI/2),26,'River rings',{vertexShader:head+`
      varying vec2 at; varying float age_, size;
      void main() {
        float age=wetTime-birth.w, s=motion.w, life=1.2+2.2*s;
        if(age<0.||age>life||wetUnder>.5) { gl_Position=nowhere; return; }
        float r=s*(.5+1.25*age);
        at=position.xz*r; age_=age/life; size=s;
        vec3 p=vec3(birth.x+position.x*r,.052+birth.y,birth.z+position.z*r);
        p.z+=wetFlow*age; p.x+=motion.x*age;
        gl_Position=projectionMatrix*viewMatrix*sprayPlace*vec4(p,1.);
      }`,fragmentShader:wetGLSL+`
      varying vec2 at; varying float age_, size;
      void main() {
        float r=length(at), life=1.2+2.2*size, age=age_*life, front=size*(.12+1.1*age);
        float k=15./(.35+size), x=r-front;
        float wave=cos(x*k)*exp(-x*x*k*k*.045)*(1.-smoothstep(front*1.,front*1.12+.05,r));
        wave*=pow(1.-age_,1.6);
        // The side that leans to the sky is bright, the other looks down into the water.
        float lean=wave*(.6+.4*dot(at/max(.01,r),normalize(vec2(.4,-.9))));
        float a=abs(lean)*.75;
        if(a<.004) discard;
        gl_FragColor=vec4(lean>0.?wetFroth*1.02:vec3(.02,.09,.10),a);`+wetEnd+'}'},4)
    this.bubbles=new Thrown(quad(),700,'River bubbles',{vertexShader:head+`
      varying vec2 at; varying float far_, deep;
      void main() {
        float age=wetTime-birth.w, lot=lotOf(2.), s=motion.w, rise=.22+2.6*sqrt(s);
        vec3 p=birth.xyz+motion.xyz*(1.-exp(-3.4*age))/3.4;
        p.y+=rise*max(0.,age-.12); p.z+=wetFlow*.6*age;
        p.xz+=vec2(sin(age*(7.+5.*lot)+lot*40.),cos(age*(6.+5.*lot)+lot*30.))*(.012+s*.6)*min(1.,age*2.);
        if(age<0.||age>9.||p.y>-.01||wetUnder<.5) { gl_Position=nowhere; return; }
        vec4 a=viewMatrix*sprayPlace*vec4(p,1.);
        far_=-a.z; deep=-p.y;
        float w=1.+.22*sin(age*21.+lot*9.);
        a.xy+=position.xy*s*vec2(w,1./w)*(1.+.2*age*.3); at=position.xy;
        gl_Position=projectionMatrix*a;
      }`,fragmentShader:wetGLSL+`
      varying vec2 at; varying float far_, deep;
      void main() {
        float d=dot(at,at); if(d>1.) discard;
        vec3 n=vec3(at,sqrt(1.-d));
        float rim=pow(1.-n.z,2.2), top=smoothstep(.2,1.,at.y), spark=smoothstep(.24,.0,length(at-vec2(-.32,.45)));
        vec3 c=wetHigh*(.55+1.3*top)+wetLight*(spark*2.6+.5*rim*top)+wetFar*.5;
        float see=exp(-pow(far_*wetFog,1.35))*smoothstep(.08,.35,far_);
        gl_FragColor=vec4(c*wetFall(deep*.4),(.16+.75*rim+spark)*see);`+wetEnd+'}'},6)
    this.root.add(this.drops.mesh,this.crowns.mesh,this.rings.mesh,this.bubbles.mesh)
    this.all=[this.drops,this.crowns,this.rings,this.bubbles]
  }
  private readonly all:readonly Thrown[]
  private lot() { return (this.seed=(this.seed*16807)%2147483647)/2147483647 }
  ring(x:number,z:number,size:number,vx=0) { this.rings.add(x,0,z,vx,0,0,size,1.2+2.2*size) }
  /** Everything is thrown in the metres of this place from now on. */
  from(place:T.Matrix4) { thrown.sprayPlace.value.copy(place) }
  /** Torn white water: size in metres, up and out in metres a second. */
  heap(x:number,y:number,z:number,vx:number,vy:number,vz:number,life:number,size:number,cover:number,fine:number) {
    const {foam}=this, m=thrown.sprayPlace.value
    if(!foam)return
    p.set(x,y,z).applyMatrix4(m)
    v.set(vx,vy,vz).transformDirection(m).multiplyScalar(Math.hypot(vx,vy,vz))
    foam['heap'](p.x,p.y,p.z,wet.wetTime.value,v.x,v.y,v.z,life,size,cover,fine)
  }
  /** Something of this size, in metres, goes in or comes out. vx and vz carry it along. */
  splash(x:number,z:number,size:number,vx=0,vz=0,y=0) {
    // Torn white water where the picture has it, a crown where it has not.
    if(size>.12&&(!this.foam||size<=.2))this.crowns.add(x,y+.03,z,vx*.3,0,vz*.3,size,1.2)
    this.ring(x,z,size)
    if(this.foam&&size>.2)for(let i=0,n=Math.round(7+13*Math.min(1.6,size));i<n;i++) {
      const a=this.lot()*Math.PI*2, out=(.3+1.1*this.lot())*Math.sqrt(size)*1.15, up=(1.0+2.3*this.lot())*Math.sqrt(size)*1.5, fine=this.lot()<.3?.8:.12+.2*this.lot()
      this.heap(x+Math.cos(a)*size*.22,y+.02,z+Math.sin(a)*size*.22,vx*.6+Math.cos(a)*out,up*(fine>.5?.6:1),vz*.6+Math.sin(a)*out,.45+.42*Math.sqrt(size)*this.lot()+(fine>.5?.5:0),size*(.13+.10*this.lot()),fine>.5?.30:.85,fine)
    }
    const n=Math.round(14+70*Math.min(1.2,size))
    for(let i=0;i<n;i++) {
      const a=this.lot()*Math.PI*2, out=(.35+this.lot())*Math.sqrt(size)*1.35, up=(.8+2.5*this.lot())*Math.sqrt(size)*1.55
      this.drop(x+Math.cos(a)*size*.2,y+.04,z+Math.sin(a)*size*.2,vx*.5+Math.cos(a)*out,up,vz*.5+Math.sin(a)*out,(.003+.011*this.lot()**3)*(1+.6*size))
    }
  }
  drop(x:number,y:number,z:number,vx:number,vy:number,vz:number,size:number) { this.drops.add(x,y,z,vx,vy,vz,size,2.2) }
  puff(x:number,y:number,z:number,n:number,speed=.5,size=1) {
    for(let i=0;i<n;i++) {
      const a=this.lot()*Math.PI*2, b=this.lot()*2-1, r=Math.sqrt(1-b*b), v=speed*(.3+this.lot())
      this.bubbles.add(x,y,z,Math.cos(a)*r*v,b*v,Math.sin(a)*r*v,(.0025+.016*this.lot()**3)*size,9)
    }
  }
  flush() {
    for(const t of this.all)t.flush()
    this.foam?.flush(this.first)
    this.first=false
    if(this.foam&&wet.wetUnder.value>.5)this.foam.root.visible=false
    else if(this.foam)this.foam.root.visible=true
  }
  private first=true
  clear() {
    for(const t of this.all)t.clear()
    this.foam?.reset()
  }
}
const p=new T.Vector3(), v=new T.Vector3()
