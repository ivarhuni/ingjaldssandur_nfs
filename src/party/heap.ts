import * as T from 'three'
import { haystack } from '../flight-crash-set'
import { Make, Shelf, Wobble, dice } from '../missions/kassabill/kit'
import { fastNormals } from '../fast-normals'
import { lumps } from './lumps'
import { Mound, wavy } from './mound'
import { activeGraphics } from '../graphics'
import { strewn, stuffs, wigged, type HeapKind } from './strands'

// What they fall into. Every kind of mission has its own heap, and whoever goes
// into it comes out with some of it on his head.

export type { HeapKind }
interface Look {
  /** Metres from its middle to its foot, and how high it is before and after. */
  readonly wide:number
  readonly high:number
  /** They lie in it on their faces, each in a hole of his own shape: else head first, boots up. */
  readonly flat?:boolean
  /** Its colour for the breath of dust that comes out of it, and the bits that fly. */
  readonly dust:number
  readonly bits:number
  /** How thick the breath of it hangs in the air. */
  breath:number
}
export const heaps:Readonly<Record<HeapKind,Look>>={
  hay:{wide:1.75,high:1.30,dust:0xc9a860,breath:0.18,bits:0xe2c069},
  wool:{wide:1.75,high:1.22,dust:0xf3ecdd,breath:0.1,bits:0xf6efe0},
  foam:{wide:1.75,high:1.20,dust:0xffffff,breath:0.1,bits:0xffffff},
  mud:{wide:2.05,high:.08,flat:true,dust:0x6b4a2c,breath:0.05,bits:0x4a3522},
  dung:{wide:1.6,high:1.2,dust:0x9a7a50,breath:0.05,bits:0x5e3d1f},
  windman:{wide:1.7,high:.70,dust:0xf4e2c8,breath:0.05,bits:0xf0641e},
  snow:{wide:2.95,high:.72,flat:true,dust:0xeef4fb,breath:0.22,bits:0xf4f8ff},
  sawdust:{wide:1.75,high:1.16,dust:0xe9c48c,breath:0.18,bits:0xf0cf98},
  lummur:{wide:1.55,high:1.08,dust:0xf4e6cc,breath:0.1,bits:0xd99a4a},
  sea:{wide:1.55,high:.98,dust:0xdfeef4,breath:0.08,bits:0xbfe2ee},
}
/** What they fall into, for the party: Heap below, or one that a mission has made itself and hands over with its win. Its root has its origin in the middle of its foot. */
export interface Landing {
  readonly root:T.Object3D
  /** wide: metres from its middle to its foot. flat: they lie in it on their faces, each in a hole of his own shape (holeOf), else head first with their boots up. */
  readonly look:{readonly wide:number,readonly high:number,readonly flat?:boolean}
  /** How high its top is over the ground now: that is where they lie. */
  readonly top:number
  /** The ground it lies on, from its own middle. Once for a throw. */
  lay(ground:(x:number,z:number)=>number):void
  /** One of them goes in: 0 the boy, 1 afi. */
  hit(k:0|1):void
  update(dt:number,seconds:number):void
  /** As it was before anybody fell into it. */
  reset():void
}
/** A mission's own one, where it lies in the valley. The blanket is held beside it, and it is seen all the time. */
export interface OwnHeap extends Landing {readonly at:{readonly x:number,readonly z:number}}
const {smoothstep,clamp}=T.MathUtils, at=new T.Matrix4()
/** Metres between the two of them in it. */
export const beside=.56

/** How far a place is from a man who lies there with his arms and legs out, in metres. x to his side, z towards his feet. */
function gap(x:number,z:number,size:number) {
  const line=(ax:number,az:number,bx:number,bz:number,r:number)=>{
    const dx=bx-ax, dz=bz-az, u=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1)
    return Math.hypot(x-ax-dx*u,z-az-dz*u)-r
  }
  const s=size
  return Math.min(Math.hypot(x,(z+.62*s)*.92)-.19*s,line(0,-.36*s,0,.05*s,.20*s),line(.14*s,-.36*s,.52*s,-.72*s,.075*s),line(-.14*s,-.36*s,-.52*s,-.72*s,.075*s),line(.09*s,.10*s,.30*s,.78*s,.095*s),line(-.09*s,.10*s,-.30*s,.78*s,.095*s))
}

/** Metres from the edge of the hole that one of them has made, in the metres of the heap: below 0 is inside. On his face, head away from the lens a little, arms and legs out. */
export const holeOf=(k:0|1,x:number,z:number)=>gap(x-(k?beside+.10:-beside-.14),-(z-.05),k?1.02:.74)

/** Lummur in the stack, and how wide each of them is. */
const layers=7, radius=(wide:number,i:number)=>wide*(1-.022*i)*(1+.028*Math.sin(i*5))

/** Wet earth: clods in it, and water stands only here and there. */
function clods(m:T.MeshStandardMaterial) {
  m.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 vClod;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvClod=position;')
    s.fragmentShader='varying vec3 vClod;\nuniform mat3 normalMatrix;\n'+lumps+`float earth(vec3 p) {return lumps(p*5.)*.6+lumps(p*13.)*.28+lumps(p*31.)*.12;}
`+s.fragmentShader
      .replace('#include <color_fragment>','#include <color_fragment>\nvec3 clodAt=vec3(vClod.x,vClod.y*.3,vClod.z);float clod=earth(clodAt);\ndiffuseColor.rgb*=.62+.75*clod;')
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(.30,.92,smoothstep(.34,.52,clod));')
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nvec2 slant=vec2(earth(clodAt+vec3(.02,0.,0.)),earth(clodAt+vec3(0.,0.,.02)))-clod;\nnormal=normalize(normal-normalMatrix*vec3(slant.x,0.,slant.y)*3.4*smoothstep(.30,.50,clod));')
  }
  m.customProgramCacheKey=()=>'party-clods'
  return m
}

/** Raw wool under the locks: small soft rolls, dark where it goes in. */
function fleece(m:T.MeshStandardMaterial) {
  m.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 vWool;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvWool=position;')
    s.fragmentShader='varying vec3 vWool;\nuniform mat3 normalMatrix;\n'+lumps+`float rolls(vec3 p) {return lumps(p*7.)*.45+lumps(p*19.)*.35+lumps(p*47.)*.20;}
`+s.fragmentShader
      .replace('#include <color_fragment>','#include <color_fragment>\nfloat roll=rolls(vWool);\ndiffuseColor.rgb*=.52+.95*smoothstep(.30,.66,roll);')
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nvec3 dip=vec3(rolls(vWool+vec3(.012,0.,0.)),rolls(vWool+vec3(0.,.012,0.)),rolls(vWool+vec3(0.,0.,.012)))-roll;\nnormal=normalize(normal-normalMatrix*dip*7.);')
  }
  m.customProgramCacheKey=()=>'party-fleece'
  return m
}

export class Heap implements Landing {
  readonly root=new T.Group()
  readonly look:Look
  private readonly body=new T.Group()
  private readonly give=new Wobble(210,9)
  private readonly fall=new Wobble(60,16)
  private sunk=0
  private readonly own:{dispose():void}[]=[]
  private readonly holes:[number,number]=[0,0]
  private drift?:Mound
  private pool?:Mound
  private froth?:Froth
  /** Seconds since each of them went in. */
  private readonly since:[number,number]=[99,99]
  private readonly blubs?:T.InstancedMesh
  private water?:T.Mesh
  private readonly cakes:T.Object3D[]=[]
  private wave=0
  constructor(readonly kind:HeapKind,private readonly shelf:Shelf) {
    const look=this.look=heaps[kind], {body,root}=this, own=<X extends {dispose():void}>(x:X)=>{this.own.push(x);return x}
    root.name='Heap, '+kind
    root.add(body)
    const shown=<M extends T.Mesh>(m:M)=>{m.castShadow=m.receiveShadow=true;body.add(m);return m}
    if(kind==='hay') {
      const stack=haystack(look.wide,look.high)
      stack.traverse(o=>{if(o instanceof T.Mesh)own(o.geometry as T.BufferGeometry)})
      body.add(stack)
    } else if(kind==='wool'||kind==='sawdust') {
      const wool=kind==='wool', roll=(x:number,y:number,z:number)=>{const a=Math.atan2(z,x);return 1+(wool?.055:.05)*(Math.sin(a*8+y*11)+Math.sin(a*13-y*15)*.8)}, dome=own(new T.SphereGeometry(1,52,26,0,Math.PI*2,0,Math.PI*.56)), p=dome.attributes.position
      for(let i=0;i<p.count;i++) {
        const x=p.getX(i), y=p.getY(i), z=p.getZ(i), bump=roll(x,y,z)
        // Fleeces lie in rolls; shavings lie as steep as they can.
        p.setXYZ(i,x*look.wide*bump*(wool?1:1-.10*y),Math.max(-.1,wool||y<0?y:y**1.25)*look.high*bump,z*look.wide*bump*(wool?1:1-.10*y))
      }
      fastNormals(dome)
      shown(new T.Mesh(dome,own(wool?fleece(new T.MeshStandardMaterial({color:0xd8ccb2,roughness:1})):new T.MeshStandardMaterial({color:0xc99755,roughness:1})))).name='Heap · '+kind
      const loose=shown(new T.Mesh(own(wool?strewn(look.wide,look.high,6200,stuffs.locks,7,roll):strewn(look.wide,look.high,2600,stuffs.sawdust,7,roll)),own(new T.MeshStandardMaterial({vertexColors:true,roughness:.92}))))
      loose.name='Heap · loose '+kind
      loose.castShadow=false
    } else if(kind==='foam') {
      this.froth=new Froth(look.wide,look.high)
      this.own.push(this.froth)
      body.add(this.froth.root)
    } else if(kind==='snow') {
      // It grows out of the snow that lies there: no edge anybody could find.
      this.drift=own(new Mound(look.wide,64,190,new T.MeshStandardMaterial({color:0xf3f7ff,roughness:.94})))
      body.add(this.drift.mesh)
      this.drift.mesh.name='Heap · snow'
      this.mould()
    } else if(kind==='mud') {
      const pool=this.pool=own(new Mound(look.wide,46,120,clods(own(new T.MeshStandardMaterial({vertexColors:true,roughness:.78})))))
      pool.level=.085
      pool.dye(d=>d<.8?0x47331f:0x5e4a35)
      pool.mesh.name='Heap · mud'
      const blubs=this.blubs=own(new T.InstancedMesh(own(new T.SphereGeometry(1,14,8)),own(new T.MeshPhysicalMaterial({color:0x4a3522,roughness:.35,clearcoat:.8})),12))
      blubs.frustumCulled=false
      body.add(pool.mesh,blubs)
      this.slap(0)
    } else if(kind==='dung') {
      // The mission's own heap comes in here (wear). Until then, and wherever it brings none, one like it.
      const dome=own(new T.SphereGeometry(1,48,24,0,Math.PI*2,0,Math.PI*.56)), p=dome.attributes.position
      for(let i=0;i<p.count;i++) {
        const x=p.getX(i), y=p.getY(i), z=p.getZ(i), a=Math.atan2(z,x), low=1-y, b=1+.06*Math.sin(a*5+y*5)*low+.05*Math.sin(a*9+y*9+1)*low+.04*Math.sin(y*16+a*2)
        p.setXYZ(i,x*look.wide*b,Math.max(-.1,y)*look.high,z*look.wide*b)
      }
      fastNormals(dome)
      shown(new T.Mesh(dome,own(new T.MeshStandardMaterial({color:0x5e3d1f,roughness:.42})))).name='Heap · dung'
      const loose=shown(new T.Mesh(own(strewn(look.wide,look.high,260,stuffs.hay)),own(new T.MeshStandardMaterial({vertexColors:true,roughness:.92}))))
      loose.name='Heap · straw'
      loose.castShadow=false
    } else if(kind==='windman') {/* He lies there himself: src/party/wind-men.ts. */}
    else if(kind==='lummur')this.pancakes()
    else this.tub()
  }
  /** A stack as nobody has ever fried one, butter on the top, and syrup that runs. */
  private pancakes() {
    const {wide,high}=this.look, n=layers, thick=high/n
    for(let i=0;i<n;i++) {
      const m=new Make(this.shelf), r=radius(wide,i), g=new T.Group(), e=thick*.46
      const edge:[number,number][]=[[0,-e],[r*.90,-e],[r*.975,-e*.72],[r,-e*.1],[r*.985,e*.55],[r*.93,e*.98],[r*.60,e*1.10],[0,e*1.02]]
      const cake=new T.LatheGeometry(edge.flatMap(([x,y],k)=>k?[new T.Vector2((x+edge[k-1][0])/2,(y+edge[k-1][1])/2),new T.Vector2(x,y)]:[new T.Vector2(x,y)]),64), p=cake.attributes.position
      for(let k=0;k<p.count;k++) {
        const x=p.getX(k), z=p.getZ(k), a=Math.atan2(z,x), b=1+.022*Math.sin(2*a+i*2.1)+.016*Math.sin(3*a+i*4.3)+.010*Math.sin(5*a+i)
        p.setX(k,x*b);p.setZ(k,z*b)
      }
      fastNormals(cake)
      m.add('cloth',cake,{tint:0xffffff,shade:0})
      const lumma=m.done('Lumma '+i,g).children[0] as T.Mesh<T.BufferGeometry>, at=lumma.geometry.attributes.position, dye=lumma.geometry.attributes.color as T.BufferAttribute
      const pale=new T.Color(0xf3d59c), gold=new T.Color(0xcf8230), dark=new T.Color(0x8a4715), c=new T.Color()
      for(let k=0;k<at.count;k++) {
        const x=at.getX(k), y=at.getY(k), z=at.getZ(k), d=Math.hypot(x,z)/r, spot=.5+.5*Math.sin(x*7.3+i+1.4*Math.sin(z*5.1+i*2))*Math.sin(z*6.4+1.2*Math.sin(x*4.7-i))
        // Two brown faces, and a pale rim between them.
        const face=smoothstep(Math.abs(y+e*.12)/e,.30,.72)
        c.copy(pale).lerp(gold,face).lerp(dark,face*smoothstep(spot,.62,1)*.55)
        dye.setXYZ(k,c.r,c.g,c.b)
      }
      g.position.set(.045*Math.sin(i*2.3),thick*(i+.5),.045*Math.cos(i*3.1))
      g.rotation.y=i*1.1
      this.body.add(g)
      this.cakes.push(g)
    }
    const m=new Make(this.shelf), top=new T.Group()
    top.position.y=high+.02
    m.box('coat',[.52,.17,.46],[-.02,.085,.02],0xffe07a,[0,.35,0],.045)
    m.ball('coat',[.62,.022,.52],[0,.004,.02],0xffd65c)
    m.done('Butter',top)
    this.body.add(top)
    this.cakes.push(top)
    const s=new Make(this.shelf), syrup=new T.Group(), lot=dice(12)
    s.ball('metal',[1.05,.020,.95],[.05,0,0],0x8f3f0c)
    for(let i=0;i<13;i++) {
      // It creeps over the edge and down from one lumma to the next, and stops where it has had enough.
      const a=i*.4833+.22*lot(), r=radius(wide,layers-1), down=1+Math.floor(3.6*lot()**1.3), thin=.026+.020*lot(), way:[number,number,number][]=[]
      const put=(q:number,y:number)=>way.push([Math.cos(a)*q,y,Math.sin(a)*q])
      put(r*.72,.002);put(r*.90,.0);put(r*.985,-thick*.18)
      for(let k=0;k<down;k++) {const q=radius(wide,layers-1-k);put(q*1.012,-thick*(k+.5));if(k<down-1)put(q*.985,-thick*(k+1))}
      s.pipe('metal',thin,way,0x8f3f0c,26)
      const [x,y,z]=way[way.length-1]
      s.ball('metal',[thin*1.7,thin*2.3,thin*1.7],[x,y-thin*.8,z],0x8f3f0c)
    }
    s.done('Syrup',syrup)
    syrup.position.y=high+.01
    this.body.add(syrup)
    this.cakes.push(syrup)
  }
  /** A fish tub from the quay, full of the sea. */
  private tub() {
    const {wide,high}=this.look, m=new Make(this.shelf), blue=0x1f6fb5
    m.turned('paint',[[0,.03],[wide*.90,.03],[wide*.94,.10],[wide,high*.92],[wide*1.05,high*.95],[wide*1.05,high],[wide*.95,high],[wide*.94,high*.93],[wide*.90,.16],[0,.14]],{tint:blue},56)
    for(const y of [.30,.58])m.ring('paint',wide*(.955+y*.05),.030,[0,high*y,0],0x2f86c9,[Math.PI/2,0,0],56)
    for(let i=0;i<4;i++) {const a=i*Math.PI/2+.4;m.pipe('cloth',.028,[[Math.cos(a-.14)*wide*1.05,high*.86,Math.sin(a-.14)*wide*1.05],[Math.cos(a-.10)*wide*1.15,high*.70,Math.sin(a-.10)*wide*1.15],[Math.cos(a+.10)*wide*1.15,high*.70,Math.sin(a+.10)*wide*1.15],[Math.cos(a+.14)*wide*1.05,high*.86,Math.sin(a+.14)*wide*1.05]],0xffc21f,16)}
    m.done('Tub',this.body)
    const rings=new T.RingGeometry(.02,wide*.945,56,18)
    rings.rotateX(-Math.PI/2)
    this.own.push(rings)
    const sea=new T.MeshPhysicalMaterial({color:0x1b5f78,roughness:.10,metalness:0,clearcoat:1,clearcoatRoughness:.05,envMapIntensity:1.2})
    this.own.push(sea)
    this.water=new T.Mesh(rings,sea)
    this.water.name='Heap · sea'
    this.water.position.y=high*.86
    this.water.receiveShadow=true
    this.body.add(this.water)
  }
  /** The drift, with a hole for each of them who has gone in. */
  private mould() {
    const {drift,holes,look:{high}}=this
    drift?.shape((x,z,d,floor)=>{
      let y=high*(1-smoothstep(d,.10,1))*(1+.12*wavy(x*1.7,z*1.9))+.012*wavy(x*7,z*6)*(1-d*.7)
      for(const k of [0,1] as const) {
        if(!holes[k])continue
        // The edge stands up where the snow had to go.
        const m=holeOf(k,x,z)
        y+=-(y-.05)*(1-smoothstep(m,-.03,.045))+.06*Math.exp(-((m-.11)**2)*260)
      }
      return floor+y-.004-.05*smoothstep(d,.90,1.3)
    })
  }
  /** How high its top is over the ground at the place of one of them, now. */
  get top() {return this.look.high*(this.kind==='sea'?.86:1)*this.body.scale.y}
  /** The ground it lies on, from its own middle. Once for a throw. */
  lay(ground:(x:number,z:number)=>number) {this.drift?.lay(ground);this.pool?.lay(ground);this.reset()}
  /** One of them goes in: 0 the boy, 1 afi. */
  hit(k:0|1) {
    this.give.kick(k?-5.2:-3.4)
    this.sunk+=k?.6:.4
    this.holes[k]=1
    this.wave=1
    this.since[k]=0
    if(this.kind==='snow')this.mould()
  }
  update(dt:number,seconds:number) {
    this.froth?.update(dt)
    const g=clamp(this.give.step(dt,0),-.45,.35), low=this.fall.step(dt,0,this.sunk*(this.kind==='sea'||this.kind==='snow'?0:.22)), {body,kind}=this
    if(kind==='lummur') {
      // Soft: the stack goes together from the top and swings back.
      const {high}=this.look, thick=high/layers
      this.cakes.forEach((cake,i)=>{
        const at=Math.min(i,layers), share=at/layers
        cake.position.y=(i<layers?thick*(i+.5):high+.02)*(1+g*.8*(.4+.6*share)-low*.6)
        cake.scale.set(1-g*.22*(.5+share),1+g*.5,1-g*.22*(.5+share))
      })
    } else if(kind==='sea') {
      this.wave*=Math.exp(-dt*.9)
      const p=(this.water!.geometry as T.BufferGeometry).attributes.position as T.BufferAttribute
      for(let i=0;i<p.count;i++) {
        const x=p.getX(i), z=p.getZ(i), r=Math.hypot(x,z)
        p.setY(i,.012*Math.sin(seconds*1.9+x*3)+.010*Math.sin(seconds*2.6-z*4)+this.wave*.11*Math.sin(r*9-seconds*11)*(1-.3*r))
      }
      p.needsUpdate=true
      fastNormals(this.water!.geometry)
    } else if(kind==='mud')this.slap(dt)
    else if(kind!=='snow')body.scale.set(1-g*.35+low*.14,Math.max(.4,1+g-low),1-g*.35+low*.14)
  }
  /** Mud: it slaps, a crown of it stands up, rings run to the edge and back, and then it says blub where they are. */
  private slap(dt:number) {
    const {pool,since,blubs}=this
    if(!pool||!blubs)return
    since[0]+=dt;since[1]+=dt
    for(let i=0;i<blubs.count;i++) {
      const k=i&1, t=since[k]-.42-i*.13, u=t<0?0:(t*1.15+i*.37)%1, r=t>0&&since[k]<14?(.035+.022*(i*.618%1))*smoothstep(u,0,.75)*(u<.94?1:0):0, a=i*2.4+Math.floor(Math.max(0,t)*1.15+i*.37)*1.7
      at.makeScale(Math.max(1e-4,r),Math.max(1e-4,r*.8),Math.max(1e-4,r)).setPosition((k?beside+.10:-beside-.14)+.34*Math.cos(a),pool.level-.004,.05+.5*Math.sin(a))
      blubs.setMatrixAt(i,at)
    }
    blubs.instanceMatrix.needsUpdate=true
    if(Math.min(...since)>5&&dt)return
    pool.shape((x,z,d,floor)=>{
      const brim=.13*(1-smoothstep(d,.84,1.10))*(1+.5*wavy(x*3.3,z*3.1)+.25*wavy(x*8,z*7))-.02-.10*smoothstep(d,1.0,1.3)
      let y=floor+pool.level+.006*wavy(x*3,z*3)
      for(const k of [0,1]) {
        const t=since[k]
        if(t>5)continue
        const r=Math.hypot(x-(k?beside+.10:-beside-.14),(z-.05)*.8), big=k?1:.7
        y+=big*(.62*Math.exp(-((r-.45-t*2.4)**2)*22)*Math.exp(-t*5.2)*(1+.6*Math.sin(Math.atan2(z,x)*11+k))+.07*Math.sin(r*8.5-t*11)*Math.exp(-r*.7-t*1.1)*smoothstep(t,.05,.3))
      }
      return T.MathUtils.lerp(y,floor+brim,smoothstep(d,.72,.88))
    })
  }
  /** As it was before anybody fell into it. */
  reset() {
    this.sunk=this.wave=0
    this.holes[0]=this.holes[1]=0
    this.since.fill(99)
    this.give.still()
    this.fall.still()
    this.mould()
    this.update(0,0)
  }
  dispose() {for(const x of this.own)x.dispose();this.root.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()})}
}

/** The nearest of many points in space: the way from it, and how far it is. */
const cells=`vec3 cellAt(vec3 i) {return fract(sin(vec3(dot(i,vec3(127.1,311.7,74.7)),dot(i,vec3(269.5,183.3,246.1)),dot(i,vec3(113.5,271.9,124.6))))*43758.5453);}
vec4 cell(vec3 p) {
  vec3 i=floor(p),f=p-i;vec4 best=vec4(0.,0.,0.,9.);
  for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++) {
    vec3 o=vec3(x,y,z),d=f-o-cellAt(i+o);float l=dot(d,d);
    if(l<best.w)best=vec4(d,l);
  }
  best.w=sqrt(best.w);
  return best;
}
`
/** Soap is not round: it stands in heaps on a heap. */
const swell=(x:number,y:number,z:number)=>.93+.10*wavy(x*4.1+y,z*4.3-y*2)+.045*wavy(x*9+y*5,z*8-y*6)
/** Soap: thousands of small bubbles on a white body, some large ones that light goes through, and all of it creeps down, slowly. */
class Froth {
  readonly root=new T.Group()
  private readonly own:{dispose():void}[]=[]
  private readonly small:T.InstancedMesh
  private readonly large:T.InstancedMesh
  private readonly lay:{a:number,r:number,size:number,speed:number}[]=[]
  private readonly many:number
  constructor(private readonly wide:number,private readonly high:number) {
    const own=<X extends {dispose():void}>(x:X)=>{this.own.push(x);return x}, lot=dice(5), tone=new T.Color()
    const dome=own(new T.SphereGeometry(1,60,26,0,Math.PI*2,0,Math.PI*.56)), p=dome.attributes.position
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i), b=swell(x,y,z)
      p.setXYZ(i,x*wide*b,Math.max(-.1,y)*high*b,z*wide*b)
    }
    fastNormals(dome)
    // Between the bubbles are smaller ones: nowhere is it smooth.
    const suds=own(new T.MeshStandardMaterial({color:0xe4eff5,roughness:.42,emissive:0x9fc0d4,emissiveIntensity:.10}))
    suds.onBeforeCompile=s=>{
      s.vertexShader='varying vec3 vSuds;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvSuds=position;')
      s.fragmentShader='varying vec3 vSuds;\nuniform mat3 normalMatrix;\n'+cells+s.fragmentShader
        .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nvec4 one=cell(vSuds*15.);\nnormal=normalize(normal+normalMatrix*one.xyz*1.7);')
        .replace('#include <opaque_fragment>','outgoingLight*=1.04-.42*smoothstep(.30,.80,one.w);\n#include <opaque_fragment>')
    }
    suds.customProgramCacheKey=()=>'party-froth'
    const body=new T.Mesh(dome,suds)
    body.name='Heap · foam'
    body.castShadow=body.receiveShadow=true
    // A bubble is bright at its edge and lets through what is behind its middle.
    const film=(m:T.MeshPhysicalMaterial,key:string,edge:string)=>{
      m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','float rim=pow(1.-clamp(dot(normalize(normal),normalize(vViewPosition)),0.,1.),2.2);\n'+edge+'\n#include <opaque_fragment>')}
      m.customProgramCacheKey=()=>key
      return own(m)
    }
    this.many=activeGraphics().shader==='low'?1000:2200
    this.small=own(new T.InstancedMesh(own(new T.SphereGeometry(1,8,6)),film(new T.MeshPhysicalMaterial({color:0xffffff,roughness:.16,clearcoat:1,clearcoatRoughness:.05}),'party-suds','outgoingLight=outgoingLight*mix(.74,1.06,rim)+vec3(.02,.05,.07)*(1.-rim);'),this.many))
    this.large=own(new T.InstancedMesh(own(new T.SphereGeometry(1,24,16)),film(new T.MeshPhysicalMaterial({color:0xf2fbff,roughness:.04,clearcoat:1,transparent:true,opacity:.30,depthWrite:false}),'party-bubble','diffuseColor.a=mix(.10,.78,rim);outgoingLight+=rim*(.5+.5*cos(6.283*(vec3(0.,.33,.67)+rim*1.4+normal.y*.6)))*.35;'),44))
    this.small.name='Heap · suds';this.large.name='Heap · bubbles'
    this.small.receiveShadow=true
    for(let i=0;i<this.many+44;i++) {
      const big=i>=this.many
      this.lay.push({a:lot()*Math.PI*2,r:lot(),size:big?.09+.11*lot()**2:.034+.078*lot()**1.6,speed:big?.028+.02*lot():.008+.018*lot()})
      if(!big)this.small.setColorAt(i,tone.set(0xffffff).multiplyScalar(.90+.12*lot()))
    }
    this.root.add(body,this.small,this.large)
    this.update(0)
  }
  update(dt:number) {
    const {many,wide,high}=this
    this.lay.forEach((l,i)=>{
      // Down over the round of it, a little to and fro, and at the foot it is gone and another one comes at the top.
      l.r+=l.speed*dt*(.25+l.r)
      if(l.r>1) {l.r-=1;l.a+=2.4}
      // r counts the height it has lost: as many of them everywhere on the round of it.
      const y=1-l.r, r=Math.sqrt(Math.max(0,1-y*y)), a=l.a+.05*Math.sin(r*14+i), s=l.size*smoothstep(l.r,0,.02)*(1-smoothstep(l.r,.96,1)), out=swell(Math.cos(a)*r,y,Math.sin(a)*r)+s*(i<many?.15:.45)/wide
      at.makeScale(s||1e-4,s||1e-4,s||1e-4).setPosition(Math.cos(a)*r*wide*out,y*high*out+s*.1,Math.sin(a)*r*wide*out)
      if(i<many)this.small.setMatrixAt(i,at)
      else this.large.setMatrixAt(i-many,at)
    })
    this.small.instanceMatrix.needsUpdate=this.large.instanceMatrix.needsUpdate=true
  }
  dispose() {for(const x of this.own)x.dispose()}
}

/** What somebody has on his head when he comes out of it, in the centimetres of his head. */
export function wig(kind:HeapKind,who:'aron'|'joi',shelf:Shelf,own:<X extends {dispose():void}>(x:X)=>X) {
  const egg=who==='aron'?{cy:17,cz:-.7,rx:15.9,ry:19.6,rz:16.3}:{cy:15.2,cz:-1,rx:15.8,ry:19.4,rz:16.2}, root=new T.Group(), m=new Make(shelf), lot=dice(who==='aron'?21:34)
  root.name='Wig, '+kind
  const crown=egg.cy+egg.ry
  const loose=(stuff:keyof typeof stuffs,many:number)=>{
    const mesh=new T.Mesh(own(wigged(egg,many,stuffs[stuff],who==='aron'?3:8)),own(new T.MeshStandardMaterial({vertexColors:true,roughness:.9})))
    mesh.castShadow=true
    root.add(mesh)
  }
  if(kind==='hay')loose('hay',who==='aron'?620:480)
  else if(kind==='wool')loose('wool',900)
  else if(kind==='sawdust')loose('sawdust',360)
  else if(kind==='windman')loose('nylon',who==='aron'?120:90)
  else if(kind==='mud') {
    // The mud he has all over. On the top of it grows what grew there before: a marsh marigold.
    for(let i=0;i<17;i++) {const a=lot()*6.28, h=lot(), r=(1-h)**.5*egg.rx*.86, size=3+2.4*lot();m.ball('coat',[size,size*.55,size],[Math.cos(a)*r,crown-4.5+h*5,egg.cz+Math.sin(a)*r*.95],0x54402b)}
    const x=who==='aron'?4:-6
    m.bar('cloth',.45,[x,crown,2],[x+1.5,crown+9,3],0x4d6b22)
    for(let i=0;i<5;i++) {const a=i*Math.PI*.4;m.ball('coat',[2.0,.8,2.4],[x+1.5+Math.sin(a)*2.5,crown+9.6,3+Math.cos(a)*2.5],0xffc61a,[0,a,0])}
    m.ball('coat',[1.2,.9,1.2],[x+1.5,crown+10.1,3],0xd98a08)
  }
  else if(kind==='sea') {
    loose('weed',210)
    // A starfish has moved in.
    const star=who==='aron'?0xf0803c:0xd9503f, x=who==='aron'?-7:8
    for(let i=0;i<5;i++) {const a=i*Math.PI*.4+.3;m.ball('cloth',[2.1,1.1,4.6],[x+Math.sin(a)*3.6,crown+1.6-.12*Math.abs(Math.sin(a)*3),3+Math.cos(a)*3.6],star,[0,a,0])}
    m.ball('cloth',[2.7,1.6,2.7],[x,crown+1.9,3],star)
  } else if(kind==='dung') {
    // One thick cap of it, plump and round, and hay that stands out of it.
    m.ball('coat',[19,11,19],[0,crown-4,egg.cz-1.5],0x5e3d1f)
    for(let i=0;i<9;i++) {const a=i*.698+(who==='aron'?0:.3), s=4.4+2.6*lot();m.ball('coat',[s,s*.86,s],[Math.cos(a)*14.5,crown-7+3*lot(),egg.cz-1.5+Math.sin(a)*13.5],i%3?0x5e3d1f:0x6d4825)}
    m.ball('coat',[7,5,7],[who==='aron'?3:-4,crown+7,egg.cz],0x6d4825)
    loose('hay',110)
  } else if(kind==='foam'||kind==='snow') {
    const foam=kind==='foam', white=foam?0xfbfdff:0xf4f8ff, stuff=foam?'coat':'cloth'
    // A tall soft hat, a little to one side.
    for(let i=0;i<(foam?46:26);i++) {
      const a=lot()*6.28, h=lot(), r=(1-h)**.6*egg.rx*(foam?1.0:.92), size=(foam?3.2+3.6*lot():5.2+2.6*lot())*(1-.35*h)
      m.ball(stuff,[size,size*(foam?.95:.72),size],[Math.cos(a)*r+h*4*(who==='aron'?1:-1),crown-6+h*(foam?17:12)-(1-h)*2,egg.cz-1+Math.sin(a)*r*.92],white)
    }
    // And a beard, from ear to ear.
    if(foam||who==='joi')for(let i=0;i<34;i++) {
      const u=i/33, a=(u-.5)*2.5, drop=Math.cos(a*1.1), size=2.4+2.4*lot()
      m.ball(stuff,[size,size,size],[Math.sin(a)*egg.rx*.96,egg.cy-9.5-6.5*drop+3*Math.abs(Math.sin(a))**3*2.4+(lot()-.5)*2,egg.cz+Math.cos(a)*egg.rz*.93+(lot()-.2)*1.6],white)
    }
  } else {
    // A warm lumma lies over the whole head like a beret, with a pat of butter that slides.
    const r=who==='aron'?20:19.5, cake=new T.SphereGeometry(1,40,18,0,Math.PI*2,0,Math.PI*.42), p=cake.attributes.position
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i), a=Math.atan2(z,x), b=1+.03*Math.sin(3*a)+.02*Math.sin(5*a+1), far=Math.hypot(x,z)
      p.setXYZ(i,x*r*b*1.12,crown+1.4-(far**2.6)*10*(1+.25*Math.sin(2*a+1))+y*.2,z*r*b*1.10+egg.cz)
    }
    fastNormals(cake)
    const inside=cake.clone().scale(.985,1,.985).translate(0,-1.9,0)
    m.add('cloth',cake,{tint:0xd18a35,shade:.05});m.add('cloth',inside,{tint:0xe9c37e,shade:0})
    m.ring('cloth',r*1.03,1.1,[0,crown-7.3,egg.cz],0xf0cf95,[Math.PI/2,0,0],40)
    for(let i=0;i<9;i++) {const a=i*2.4, d=3+11*((i*.618)%1);m.ball('cloth',[2.2,.5,1.8],[Math.cos(a)*d,crown+1.6-(d/r)**2.6*10,egg.cz+Math.sin(a)*d],0xa65f1f)}
    m.box('coat',[8,3.4,7],[1.5,crown+3.2,1],0xffe07a,[.06,.5,-.05],.9)
    m.ball('coat',[7.4,.9,6.6],[1.5,crown+1.7,1.4],0xffd65c)
  }
  m.done('On the head',root)
  // Snow is never as dark as the night round it.
  if(kind==='snow')root.traverse(o=>{if(o instanceof T.Mesh)o.material=own(new T.MeshStandardMaterial({vertexColors:true,roughness:.92,emissive:0xb9c6d8,emissiveIntensity:.16}))})
  root.visible=false
  return root
}

/** Things that fly when they go in, and lie about afterwards. */
export class Bits {
  readonly mesh:T.InstancedMesh
  private readonly at:Float32Array
  private readonly v:Float32Array
  private readonly spin:Float32Array
  private readonly size:Float32Array
  private readonly age:Float32Array
  private awake=false
  private readonly lot=dice(99)
  constructor(readonly kind:HeapKind,private readonly many=170) {
    const round=kind==='foam'||kind==='snow'||kind==='sea'||(kind==='mud'||kind==='dung'), g=round?new T.SphereGeometry(1,8,6):kind==='lummur'?new T.IcosahedronGeometry(1,0):new T.PlaneGeometry(.35,2.4,1,3)
    if(!round&&kind!=='lummur') {const p=g.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,.5*Math.sin(p.getY(i)*1.3));fastNormals(g)}
    const m=new T.MeshStandardMaterial({color:0xffffff,roughness:kind==='sea'?.12:(kind==='mud'||kind==='dung')?.3:.85,side:round?T.FrontSide:T.DoubleSide,...kind==='snow'?{emissive:0xb9c6d8,emissiveIntensity:.14}:{}})
    this.mesh=new T.InstancedMesh(g,m,many)
    this.mesh.name='Bits, '+kind
    this.mesh.frustumCulled=false
    this.mesh.castShadow=true
    this.at=new Float32Array(3*many);this.v=new Float32Array(3*many);this.spin=new Float32Array(3*many);this.size=new Float32Array(many);this.age=new Float32Array(many).fill(99)
    const c=new T.Color(), base=new T.Color(heaps[kind].bits)
    for(let i=0;i<many;i++)this.mesh.setColorAt(i,c.copy(base).multiplyScalar(.75+.4*this.lot()))
    this.reset()
  }
  private next=0
  burst(x:number,y:number,z:number,n:number,power=1) {
    const {at,v,spin,size,age,lot,kind,many}=this
    for(let j=0;j<n;j++) {
      const i=this.next=(this.next+1)%many, a=lot()*6.283, out=(.5+2.6*lot())*power, k=3*i
      at[k]=x+Math.cos(a)*.35;at[k+1]=y+.1*lot();at[k+2]=z+Math.sin(a)*.35
      v[k]=Math.cos(a)*out;v[k+1]=(1.8+4.2*lot()**.8)*power;v[k+2]=Math.sin(a)*out
      spin[k]=lot()*6;spin[k+1]=lot()*6;spin[k+2]=(lot()-.5)*9
      size[i]=kind==='foam'?.04+.07*lot():kind==='snow'||(kind==='mud'||kind==='dung')?.02+.06*lot()**2:kind==='sea'?.018+.034*lot():kind==='lummur'?.025+.045*lot():kind==='wool'?.05+.05*lot():.04+.05*lot()
      age[i]=0
    }
    this.awake=true
  }
  update(dt:number,ground:(x:number,z:number)=>number) {
    if(!this.awake||!dt)return
    const {at,v,spin,size,age,kind,many,mesh}=this, drag=kind==='foam'||kind==='wool'||kind==='windman'?2.8:kind==='sea'||kind==='snow'||(kind==='mud'||kind==='dung')?.35:kind==='lummur'?.3:1.7
    let moving=false
    for(let i=0;i<many;i++) {
      if(age[i]>30)continue
      const k=3*i, slow=Math.exp(-drag*dt)
      age[i]+=dt
      v[k]*=slow;v[k+2]*=slow;v[k+1]=v[k+1]*slow-9.8*dt
      at[k]+=v[k]*dt;at[k+1]+=v[k+1]*dt;at[k+2]+=v[k+2]*dt
      const floor=ground(at[k],at[k+2])+size[i]*.3
      let shown=1
      if(at[k+1]<floor) {at[k+1]=floor;v[k]=v[k+1]=v[k+2]=0;spin[k+2]=0;if(kind==='sea')age[i]=99}
      else {moving=true;spin[k]+=spin[k+2]*dt}
      if(kind==='foam')shown=1-smoothstep(age[i],3,7)
      if(age[i]>30)shown=0
      place.compose(spot.set(at[k],at[k+1],at[k+2]),turn.setFromEuler(euler.set(spin[k],spin[k+1],0)),full.setScalar(Math.max(1e-4,size[i]*shown)))
      mesh.setMatrixAt(i,place)
    }
    mesh.instanceMatrix.needsUpdate=true
    this.awake=moving||kind==='foam'
  }
  reset() {
    this.age.fill(99)
    for(let i=0;i<this.many;i++)this.mesh.setMatrixAt(i,place.makeScale(1e-4,1e-4,1e-4))
    this.mesh.instanceMatrix.needsUpdate=true
    this.awake=false
  }
  dispose() {this.mesh.geometry.dispose();(this.mesh.material as T.Material).dispose();this.mesh.dispose()}
}
const place=new T.Matrix4(), spot=new T.Vector3(), turn=new T.Quaternion(), euler=new T.Euler(), full=new T.Vector3()