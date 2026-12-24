import * as T from 'three'
import { fastNormals } from './fast-normals'
import { dressGround } from './material-library'
import { stone } from './fishing-line'
import { wet, wetEnd, wetGLSL, wetted } from './fishing-wet'
import type { Place } from './fishing-river'

// What is under the surface. Every place has its own bed, boulders and weed;
// the light, the surface seen from below, the shafts and the motes are one set
// that goes with the lens from place to place.

export interface Bed {
  readonly seed:number
  /** Metres in the deepest of the pool. */
  readonly depth:number
  /** Metres left of midstream, z, size, and how much of it stands out of the water. Fish like to stand behind them. */
  readonly stones:readonly (readonly [x:number,z:number,size:number,dry?:number])[]
  readonly weed:number
  readonly sand?:boolean
}
const hash=(x:number,y:number)=>{const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s)}
const noise=(x:number,y:number)=>{
  const i=Math.floor(x), j=Math.floor(y), f=x-i, g=y-j, u=f*f*(3-2*f), v=g*g*(3-2*g)
  return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v
}

/** The materials, made once for all places. */
export class Matter {
  readonly bed=this.ground('shingle',0xe9e2cf,'bed')
  readonly sand=this.ground('sand',0xd8cfb4,'sand')
  private readonly rock=(['top','foot'] as const).map(stone=>wetted(dressGround(new T.MeshStandardMaterial({color:0xcfd2cc,roughness:.92,metalness:0}),'cliff'),{key:'rock '+stone,gloss:'.5',stone}))
  readonly weed=new T.ShaderMaterial({name:'River weed',side:T.DoubleSide,uniforms:{...wet},vertexShader:`
    attribute vec4 root_, own;
    varying vec3 vWet, vN; varying float vT; varying vec3 vC;
    ${wetGLSL}
    void main() {
      float t=position.y, h=root_.w, lot=own.x;
      vec3 p=root_.xyz;
      // Streams with the current, and the wave runs along it.
      float lean=t*t*(.55+.35*lot), sway=sin(wetTime*(1.5+lot)+lot*20.-t*3.4)*.13*t+sin(wetTime*.63+root_.x*.8)*.10*t;
      vec3 way=normalize(vec3(sway*.9,1.-.55*t,sign(wetFlow)*(.25+1.25*lean)));
      p+=way*t*h;
      p.x+=sway*h*.6;
      float turn=lot*6.283+sway*2.;
      vec3 side=vec3(cos(turn),0.,sin(turn));
      p+=side*position.x*own.y*(1.-.8*t*t)*(1.+.3*sin(t*14.+lot*9.));
      vN=normalize(cross(side,way)); vWet=p; vT=t; vC=mix(vec3(.05,.115,.02),vec3(.20,.19,.035),own.z);
      gl_Position=projectionMatrix*viewMatrix*wetPlace*vec4(p,1.);
    }`,fragmentShader:`
    varying vec3 vWet, vN; varying float vT; varying vec3 vC;
    ${wetGLSL}
    void main() {
      vec3 eye=(wetBack*vec4(cameraPosition,1.)).xyz, way=vWet-eye; float far=length(way); vec3 ray=way/far;
      vec3 n=normalize(vN); if(dot(n,ray)>0.) n=-n;
      vec3 c=wetLit(vC*(.55+.9*vT),vWet,n,ray,.35,0.);
      // Light through the leaf.
      c+=vC*wetLight*wetFall(-vWet.y)*(.3+.9*wetNet(vWet.xz))*max(0.,dot(ray,wetSun))*1.1*vT;
      gl_FragColor=vec4(mix(wetMurk(ray),c,exp(-pow(far*wetFog,1.35))),1.);
      ${wetEnd}
    }`})
  /** Stones that stand in the river: what is dry of them, and their foot. */
  stand(name:string,shape:T.BufferGeometry) {
    const stones=new T.Group()
    stones.name=name
    stones.add(...this.rock.map(material=>{
      const mesh=new T.Mesh(shape,material)
      mesh.name=name
      mesh.receiveShadow=true
      mesh.renderOrder=2
      return mesh
    }))
    return stones
  }
  private ground(id:'shingle'|'sand',color:number,key:string) {
    return wetted(dressGround(new T.MeshStandardMaterial({color,roughness:1,metalness:0}),id),{key,gloss:'.12'})
  }
}

const strand=new T.PlaneGeometry(1,1,1,9).translate(0,.5,0)
export class Deep {
  /** Under the surface only: bed and weed. */
  readonly low=new T.Group()
  /** Seen from above as well. */
  readonly stones:T.Object3D
  readonly rocks:readonly {x:number,z:number,r:number,top:number}[]
  constructor(readonly place:Place,readonly bed:Bed,matter:Matter) {
    this.low.name='Bed of '+place.spot.id
    const nx=52, nz=84, g=new T.PlaneGeometry(26,46,nx,nz), p=g.attributes.position as T.BufferAttribute
    for(let i=0;i<p.count;i++) {
      const z=p.getY(i)+16, x=p.getX(i)+place.mid(z)
      p.setXYZ(i,x,this.floor(x,z),z)
    }
    // The plane was laid with y as z, so its faces look down: turn them.
    const index=g.index!.array
    for(let i=0;i<index.length;i+=3)[index[i+1],index[i+2]]=[index[i+2],index[i+1]]
    fastNormals(g)
    const floor=new T.Mesh(g,bed.sand?matter.sand:matter.bed)
    floor.name='River bed'
    floor.renderOrder=1
    this.low.add(floor)
    // Boulders, and round them the smaller ones that came with the same flood.
    const parts:T.BufferGeometry[]=[], m=new T.Matrix4(), q=new T.Quaternion(), e=new T.Euler(), forms=[1,2,3,4,5].map(i=>stone(bed.seed*3+i,.78,4)), small=[1,2,3].map(i=>stone(bed.seed*5+i,.7,2))
    const rocks:{x:number,z:number,r:number,top:number}[]=[]
    const put=(form:T.BufferGeometry,x:number,y:number,z:number,s:number,k:number)=>parts[parts.push(form.clone().applyMatrix4(m.compose(new T.Vector3(x,y,z),q.setFromEuler(e.set(.3*Math.sin(k*3.1),k*2.4,.25*Math.cos(k*1.7))),new T.Vector3(s*(1+.25*Math.sin(k*5)),s,s*(1+.25*Math.cos(k*4))))))-1]
    for(const [i,[off,z,size,wish=-1]] of bed.stones.entries()) {
      const x=off+place.mid(z), dry=wish>=0&&this.level(x,z)?wish:-1
      const y=dry>=0?dry-size*.36:this.floor(x,z)+size*.24
      const big=put(forms[i%5],x,y,z,size,i+bed.seed)
      if(dry>=0)rooted(big,x,z,-.10,this.floor(x,z)-.15)
      rocks.push({x,z,r:size*.55,top:y+size*.36})
      for(let j=0;j<5;j++) {
        const a=hash(i*7+j,bed.seed)*6.28, r=size*(.55+.5*hash(j,i+bed.seed)), s=.16+.34*hash(i+j*3,bed.seed+5), px=x+Math.cos(a)*r, pz=z+Math.sin(a)*r
        put(small[(i+j)%3],px,this.floor(px,pz)+s*.18,pz,s,i*9+j)
      }
    }
    for(let i=0;i<60;i++) {
      const z=-4+30*hash(i,bed.seed+1), x=place.mid(z)+13*(hash(i,bed.seed+2)-.5), s=.09+.26*hash(i,bed.seed+3)**2
      put(small[i%3],x,this.floor(x,z)+s*.12,z,s,i)
    }
    this.rocks=rocks
    this.stones=matter.stand('Stones of '+place.spot.id,joined(parts))
    if(bed.weed) {
      const w=new T.InstancedBufferGeometry(), at:number[]=[], own:number[]=[]
      w.index=strand.index
      w.setAttribute('position',strand.attributes.position)
      let n=0
      for(let i=0;n<bed.weed&&i<bed.weed*4;i++) {
        // It grows in tufts.
        const tuft=Math.floor(i/14), tz=-3+25*hash(tuft,bed.seed+11), tx=place.mid(tz)+11*(hash(tuft,bed.seed+12)-.5)
        const x=tx+.42*(hash(i,1)-.5), z=tz+.42*(hash(i,2)-.5), y=this.floor(x,z)
        if(y>-.55)continue
        at.push(x,y-.03,z,Math.min(-y*.86,.35+.95*hash(i,3)))
        own.push(hash(i,4),.020+.022*hash(i,5),hash(tuft,6),0)
        n++
      }
      w.setAttribute('root_',new T.InstancedBufferAttribute(new Float32Array(at),4))
      w.setAttribute('own',new T.InstancedBufferAttribute(new Float32Array(own),4))
      w.instanceCount=n
      const weeds=new T.Mesh(w,matter.weed)
      weeds.name='River weed'
      weeds.frustumCulled=false
      weeds.renderOrder=2
      this.low.add(weeds)
    }
    this.low.visible=false
  }
  /** The water that is drawn lies where this place has it: a stone can stand in it without a gap at the waterline. */
  private level(x:number,z:number) {
    const {place,place:{spot:{s}}}=this, p=new T.Vector3()
    let high=0
    place.river.water(s-40,s+40,p,()=>{
      place.local(p)
      if(Math.hypot(p.x-x,p.z-z)<1.9)high=Math.max(high,Math.abs(p.y))
    })
    return high<.06
  }
  /** Height of the bed: a trough with a deep hole, banks that come up on both sides. */
  floor(x:number,z:number) {
    const {bed,place}=this, c=x-place.mid(z), a=Math.abs(c)
    const pool=.62+.38*Math.exp(-(((z-9)/8.5)**2)), trough=1-T.MathUtils.smoothstep(a,2.6,7.4)
    const lumps=.24*(noise(x*.7+bed.seed*9,z*.7)-.5)+.10*(noise(x*2.3,z*2.3+bed.seed)-.5)
    return -.12-bed.depth*pool*trough+lumps*(.4+trough)+Math.max(0,a-7.2)*.32
  }
}
/** A stone that stands out of the water goes all the way down to the bed, and is wider there. */
export function rooted(g:T.BufferGeometry,x:number,z:number,from:number,to:number) {
  g.computeBoundingBox()
  const p=g.attributes.position, low=g.boundingBox!.min.y
  if(low<=to||low>=from)return g
  for(let i=0;i<p.count;i++) {
    const y=p.getY(i)
    if(y>=from)continue
    const u=(from-y)/(from-low), wide=1+.34*Math.sqrt(u)*Math.min(1,(low-to)/1.2)
    p.setXYZ(i,x+(p.getX(i)-x)*wide,T.MathUtils.lerp(from,to,u),z+(p.getZ(i)-z)*wide)
  }
  return fastNormals(g)
}
function joined(parts:readonly T.BufferGeometry[]) {
  let n=0, k=0
  for(const p of parts) {n+=p.attributes.position.count;k+=p.index!.count}
  const position=new Float32Array(3*n), normal=new Float32Array(3*n), index=new Uint32Array(k)
  n=k=0
  for(const p of parts) {
    position.set(p.attributes.position.array,3*n)
    normal.set(p.attributes.normal.array,3*n)
    const from=p.index!.array
    for(let i=0;i<from.length;i++)index[k+i]=from[i]+n
    n+=p.attributes.position.count
    k+=from.length
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(position,3))
  g.setAttribute('normal',new T.BufferAttribute(normal,3))
  g.setIndex(new T.BufferAttribute(index,1))
  return g
}

/** The water itself, seen from inside. In the metres of the place: hang it on nothing, it finds its place by wet. */
export class Inside {
  readonly root=new T.Group()
  constructor() {
    this.root.name='Inside the river'
    const add=(g:T.BufferGeometry,order:number,m:T.ShaderMaterialParameters)=>{
      const mesh=new T.Mesh(g,new T.ShaderMaterial({depthWrite:false,side:T.DoubleSide,...m,uniforms:{...wet}}))
      mesh.name=m.name!
      mesh.frustumCulled=false
      mesh.renderOrder=order
      this.root.add(mesh)
      return mesh
    }
    add(new T.SphereGeometry(1,32,20),-9,{name:'River murk',depthTest:false,vertexShader:`
      varying vec3 way; ${wetGLSL}
      void main() { way=position; vec3 w=mat3(wetPlace)*position*30.+cameraPosition; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader:`varying vec3 way; ${wetGLSL} void main() { gl_FragColor=vec4(wetMurk(normalize(way)),1.); ${wetEnd} }`})
    add(new T.PlaneGeometry(90,90).rotateX(-Math.PI/2),-8,{name:'Surface from below',vertexShader:`
      varying vec3 vWet; ${wetGLSL}
      void main() { vec3 eye=(wetBack*vec4(cameraPosition,1.)).xyz; vWet=vec3(position.x+eye.x,0.,position.z+eye.z); gl_Position=projectionMatrix*viewMatrix*wetPlace*vec4(vWet,1.); }`,
      fragmentShader:`
      varying vec3 vWet; ${wetGLSL}
      float swell(vec2 p) { vec2 q=p-vec2(0.,wetFlow*wetTime); return .60*wetNoise(q*vec2(1.5,1.1)+wetTime*.35)+.26*wetNoise(q*vec2(3.7,2.9)-wetTime*.6)+.10*wetNoise(q*9.+wetTime); }
      void main() {
        vec3 eye=(wetBack*vec4(cameraPosition,1.)).xyz, way=vWet-eye; float far=length(way); vec3 ray=way/far;
        float e=.02+far*.004, h=swell(vWet.xz), k=.17/(1.+far*.05);
        vec3 n=normalize(vec3(-(swell(vWet.xz+vec2(e,0.))-h)/e*k,1.,-(swell(vWet.xz+vec2(0.,e))-h)/e*k));
        vec3 out_=refract(ray,-n,1.333), back=reflect(ray,-n);
        vec3 mirror=wetMurk(back)*(.75+1.1*wetNet(vWet.xz-back.xz/min(-.12,back.y)*1.6)*max(0.,-back.y));
        vec3 c=mirror;
        if(dot(out_,out_)>.01) {
          float up=max(0.,out_.y);
          vec3 sky=mix(vec3(.92,1.08,1.10),vec3(.30,.58,.92),pow(up,.6))*1.18;
          // Hills and banks stand round the rim of the window.
          sky=mix(vec3(.10,.19,.07),sky,smoothstep(.10,.26,up+.10*wetNoise(vec2(atan(out_.x,out_.z)*4.,1.))));
          vec3 sun=normalize(vec3(wetSun.x*1.333,sqrt(max(.01,1.-1.777*(1.-wetSun.y*wetSun.y))),wetSun.z*1.333));
          float to=max(0.,dot(out_,sun));
          sky+=wetLight*(1.2*pow(to,24.)+16.*pow(to,900.));
          float f=pow(1.-up,4.);
          c=mix(sky*vec3(.86,1.,.97),mirror,f);
        }
        float see=exp(-pow(far*wetFog*.8,1.3));
        gl_FragColor=vec4(mix(wetMurk(ray),c,see),1.);
        ${wetEnd}
      }`})
    // Shafts of sun: slats that turn to the lens about the way of the light, and wander in a box round it.
    const slats=new T.InstancedBufferGeometry(), slat=new T.PlaneGeometry(1,1,1,1).translate(0,.5,0), n=44
    slats.index=slat.index
    slats.setAttribute('position',slat.attributes.position)
    slats.setAttribute('own',new T.InstancedBufferAttribute(Float32Array.from({length:n*4},(_,i)=>hash(i,3)),4))
    slats.instanceCount=n
    add(slats,8,{name:'Shafts of light',transparent:true,blending:T.AdditiveBlending,vertexShader:`
      attribute vec4 own; varying vec2 at; varying float a; ${wetGLSL}
      void main() {
        vec3 eye=(wetBack*vec4(cameraPosition,1.)).xyz;
        vec2 room=vec2(15.,15.), g=own.xy*room+vec2(wetTime*.05,wetFlow*.12*wetTime), near=mod(g-eye.xz+room*.5,room)-room*.5;
        float along=position.y*4.6;
        vec3 top=vec3(eye.x+near.x,-.02,eye.z+near.y), p=top-wetSun*along, side=normalize(cross(wetSun,top-wetSun*1.5-eye));
        float w=(.30+1.15*own.z*own.z)*(1.+along*.16);
        p+=side*position.x*w;
        at=vec2(position.x*2.,position.y);
        float far=length(p-eye);
        a=(.35+.65*wetNoise(vec2(own.w*50.,wetTime*(.35+.4*own.z))))*(.022+.034*own.w)*smoothstep(1.2,4.2,far)*exp(-pow(far*wetFog*.9,1.4))*smoothstep(7.5,5.,max(abs(near.x),abs(near.y)));
        gl_Position=projectionMatrix*viewMatrix*wetPlace*vec4(p,1.);
      }`,fragmentShader:`varying vec2 at; varying float a; ${wetGLSL}
      void main() { float streak=.55+.45*wetNoise(vec2(at.x*5.+a*90.,wetTime*.5)), s=max(0.,1.-at.x*at.x); s=s*s*streak*smoothstep(1.,.15,at.y)*smoothstep(0.,.16,at.y); gl_FragColor=vec4(wetLight*vec3(.95,.98,.72)*s*a,1.); ${wetEnd} }`})
    // Whatever drifts in a river: specks that shine when they cross the light.
    const specks=new T.BufferGeometry(), m=520
    specks.setAttribute('position',new T.Float32BufferAttribute(Array.from({length:m*3},(_,i)=>hash(i,9)),3))
    const cloud=new T.Points(specks,new T.ShaderMaterial({name:'Specks',transparent:true,depthWrite:false,uniforms:{...wet},vertexShader:`
      varying float a; ${wetGLSL}
      void main() {
        vec3 eye=(wetBack*vec4(cameraPosition,1.)).xyz, room=vec3(6.,3.4,6.), g=position*room;
        g+=vec3(sin(wetTime*.5+position.y*40.)*.1,sin(wetTime*.37+position.x*50.)*.08,wetFlow*.55*wetTime);
        vec3 p=eye+mod(g-eye+room*.5,room)-room*.5;
        vec4 v=viewMatrix*wetPlace*vec4(p,1.);
        float far=-v.z;
        a=smoothstep(.12,.5,far)*smoothstep(3.1,1.9,length(p-eye))*step(p.y,-.02)*(.10+.55*wetNet(p.xz-wetSun.xz/wetSun.y*p.y));
        gl_Position=projectionMatrix*v; gl_PointSize=clamp((.0035+.006*position.x*position.x)*projectionMatrix[1][1]*900./max(.1,far),1.5,16.);
      }`,fragmentShader:`varying float a; ${wetGLSL}
      void main() { float d=length(gl_PointCoord-.5)*2.; if(d>1.) discard; gl_FragColor=vec4(wetHigh*1.1+wetLight*.25,a*(1.-d*d)); ${wetEnd} }`}))
    cloud.name='Specks'
    cloud.frustumCulled=false
    cloud.renderOrder=7
    this.root.add(cloud)
    this.root.visible=false
  }
}
