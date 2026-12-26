import * as T from 'three'
import { type RoomLight } from './bakery-light'
import { Make } from './bakery-make'
import { carve } from './bakery-skin'

// Lummur: small thick cakes of porridge batter, as wide as a hand. Each has two
// faces that brown by themselves, a pale rim between them, and freckles of its
// own, so that the one somebody threw and dressed is known again when it is eaten.

/** Half of what one is across, and half of how thick it is, in metres. */
export const cake={r:.092,half:.0125} as const
export const cakes=6
/** What goes on top, in the order it stands on the table. */
export const toppings=['sugar','jam','berries'] as const
export type Topping=typeof toppings[number]
/** As brown as a face gets: gold with darker freckles. */
export const golden=.60

const {abs,atan2,cos,hypot,max,min,sin}=Math
const smooth=(a:number,b:number,x:number)=>T.MathUtils.smoothstep(x,a,b)
/** Three outlines: nobody ladles a circle. */
const round=(x:number,z:number,kind:number)=>{const a=atan2(z,x);return hypot(x,z)*(1+.030*sin(2*a+kind*2.1)+.022*sin(3*a+kind*4.3)+.012*sin(5*a+kind))}
const shape=(kind:number)=>(x:number,y:number,z:number)=>{
  const e=.0105,p=round(x,z,kind)-cake.r+e,q=abs(y)-cake.half+e
  return hypot(max(p,0),max(q,0))+min(max(p,q),0)-e
}
/** The bite, in the cake's own place: at its edge away from z, three teeth wide. */
const teeth=(x:number,z:number)=>min(...[-.030,0,.030].map(a=>hypot(x-a,z+cake.r+.004-abs(a)*.25)-.026))
/** Where the pan was hotter: soft brown clouds, other ones on every face. */
const freckle=(x:number,z:number,k:number)=>smooth(.1,.9,.5+.5*sin(x*74+k*2.3+1.3*sin(z*51+k))*sin(z*68+k*1.7+1.2*sin(x*43-k)))
const box:[number,number,number]=[.108,.020,.108],cell=.0052
const low=box.map(v=>-v) as [number,number,number]

const spots=(i:number)=>Array.from({length:7},(_,j)=>{const a=j*2.4+i*1.3,r=j?.020+.040*((j*.618+i*.37)%1):0;return [cos(a)*r,sin(a)*r] as const})

export class Cake {
  /** Where it is. */
  readonly root=new T.Group()
  /** How it is turned: half a turn about x once its first face is done. */
  readonly body=new T.Group()
  private readonly mesh:T.Mesh<T.BufferGeometry,T.Material>
  private readonly whole:T.BufferGeometry
  private readonly eaten?:T.BufferGeometry
  private readonly facts:Float32Array
  private readonly eatenFacts?:Float32Array
  readonly berries:T.Mesh[]=[]
  topping?:Topping
  private first=-1
  private second=-1
  private wet=-1
  private much=0
  constructor(readonly index:number,material:T.Material,shapes:readonly T.BufferGeometry[],berry:T.BufferGeometry,paint:T.Material,eaten?:T.BufferGeometry) {
    const own=(g:T.BufferGeometry)=>{
      const o=new T.BufferGeometry(),p=g.getAttribute('position'),home=new Float32Array(p.count*3)
      for(let i=0;i<p.count;i++)home.set([p.getX(i)+index*.37,p.getY(i)+index*.21,p.getZ(i)-index*.29],3*i)
      o.setAttribute('position',p);o.setAttribute('normal',g.getAttribute('normal'));o.setIndex(g.index)
      o.setAttribute('home',new T.BufferAttribute(home,3));o.setAttribute('state',new T.BufferAttribute(new Float32Array(p.count*4),4).setUsage(T.DynamicDrawUsage))
      o.computeBoundingSphere();o.computeBoundingBox()
      return o
    }
    this.whole=own(shapes[index%shapes.length]);this.facts=factsOf(this.whole,index,false)
    if(eaten){this.eaten=own(eaten);this.eatenFacts=factsOf(this.eaten,index,true)}
    this.mesh=new T.Mesh(this.whole,material);this.mesh.name='Lumma '+index
    this.body.add(this.mesh);this.root.add(this.body)
    // Bilberries, on the face that is up in the end.
    for(const [x,z] of spots(index)){const b=new T.Mesh(berry,paint);b.name='Lumma · berry';b.position.set(x,-cake.half-.0065,z);b.rotation.set(2.6+x*9,z*40,0);b.visible=false;this.body.add(b);this.berries.push(b)}
    this.reset()
  }
  reset() {
    this.mesh.geometry=this.whole;this.topping=undefined;this.much=0;for(const b of this.berries)b.visible=false
    this.root.rotation.set(0,0,0);this.root.scale.setScalar(1);this.body.rotation.set(0,0,0);this.root.visible=false
    this.cook(0,0,1)
  }
  /** How brown the face is that went into the pan first, how brown the other one, and how wet that one still is. */
  cook(first:number,second:number,wet:number) {
    if(abs(first-this.first)+abs(second-this.second)+abs(wet-this.wet)<.006)return
    this.first=first;this.second=second;this.wet=wet;this.stain()
  }
  /** What is put on it, 0 to 1. */
  dress(topping:Topping|undefined,much:number) {
    if(topping===this.topping&&abs(much-this.much)<.01)return
    // Berries lie on it, and it stays as it is under them.
    const coated=coats(this.topping)||coats(topping)
    this.topping=topping;this.much=much
    this.berries.forEach((b,i)=>{const s=topping==='berries'?smooth(i/9,i/9+.25,much):0;b.visible=s>.01;b.scale.setScalar(max(.01,s))})
    if(coated)this.stain()
  }
  bite() { if(this.eaten){this.mesh.geometry=this.eaten;this.stain();for(const b of this.berries)if(teeth(b.position.x,b.position.z)<.008)b.visible=false} }
  /** The shape it does not have now is nowhere in the scene: whoever clears that away never finds it. */
  dispose() { (this.bitten?this.whole:this.eaten)?.dispose() }
  get bitten() { return this.mesh.geometry===this.eaten }
  private stain() {
    const g=this.mesh.geometry,f=g===this.eaten?this.eatenFacts!:this.facts,s=g.getAttribute('state') as T.BufferAttribute,to=s.array as Float32Array
    const sugar=this.topping==='sugar'?this.much:0,jam=this.topping==='jam'?this.much:0
    for(let i=0,k=0,q=0;i<s.count;i++,k+=4,q+=each) {
      const inside=f[q+5]>0
      to[k]=sugar*f[q];to[k+1]=inside?-1.4:this.first*f[q+1]+this.second*f[q+2];to[k+2]=this.wet*f[q+3];to[k+3]=inside?0:jam*f[q+4]
    }
    s.needsUpdate=true
  }
}
const coats=(t?:Topping)=>t==='sugar'||t==='jam'
/** What every point of a cake is once and for all: how much sugar it takes, how each face browns there, how wet it can be, how much jam lies there, and whether it is inside the bite. */
const each=6
function factsOf(g:T.BufferGeometry,index:number,eaten:boolean) {
  const p=g.getAttribute('position'),n=g.getAttribute('normal'),out=new Float32Array(p.count*each)
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),z=p.getZ(i),up=n.getY(i),over=smooth(-.35,.35,up),rim=1-smooth(.25,.80,abs(up)),r=hypot(x,z)/cake.r
    // The butter runs out to the edge: a darker ring, and the rim stays pale.
    const brown=(1-.62*rim)*(.80+.24*smooth(.35,.85,r)+.30*freckle(x,z,index+(up>0?3:0)))
    const a=atan2(z,x),pool=1-smooth(.60+.10*sin(3*a+index)+.06*sin(5*a),.88,r)
    // Strewn, not poured: thinner here and there and out to the edge.
    out.set([.92*(1-over)*(1-.7*rim)*(1-.55*smooth(.55,1,r+.08*sin(4*a+index)))*(.66+.34*freckle(x*1.7+.03,z*1.7,index+9)),brown*(1-over),brown*over,(.25+.75*over)*.8,(1-over)*pool,eaten&&rim>.35&&teeth(x,z)<.0045?1:0],i*each)
  }
  return out
}

/** The six of them, and the paint they share. */
export class Batch {
  readonly list:readonly Cake[]
  private readonly paint:T.MeshStandardMaterial
  private readonly fruit:T.MeshStandardMaterial
  constructor(light:RoomLight) {
    this.paint=light.dough({bitten:true});const paint=this.fruit=light.paint()
    const shapes=[0,1,2].map(kind=>carve(shape(kind),low,box,cell))
    const eaten=carve((x,y,z)=>max(shape(0)(x,y,z),-teeth(x,z)),low,box,cell*.8)
    const b=new Make()
    b.add(new T.SphereGeometry(.0088,14,10).scale(1,.90,1),[0,0,0],{tone:0x3142b4,rough:.36,stuff:'plain'},(_x,y)=>y>.0066?0x1a2468:y<-.003?0x4a5ccc:undefined)
    b.turned([0,.0068,0],[[0,0],[.0026,.0002],[.0040,.0016],[.0032,.0012],[0,.0006]],{tone:0x1a2260,rough:.6,stuff:'plain'},10)
    const berry=b.geometry()
    this.list=Array.from({length:cakes},(_,i)=>new Cake(i,this.paint,shapes,berry,paint,i===3?eaten:undefined))
  }
  /** 1 under the roof, 0 under the sky. */
  indoors(k:number) { this.paint.userData.inside.value=k;this.paint.envMapIntensity=.38+.62*k;this.fruit.userData.inside.value=k;this.fruit.envMapIntensity=.38+.62*k }
}
