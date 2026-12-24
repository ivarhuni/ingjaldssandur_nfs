import * as T from 'three'
import { carve, egg, melt, rod } from './bakery-skin'
import type { Dough } from './bakery-dough'
import type { RoomLight } from './bakery-light'
import type { Skin } from './bakery-skin'

// What a bread may be. A shape is written once, as a distance, and serves three
// times: it is the copper mould, the place every grain of the dough goes to under
// it, and the bread that is baked.

export const kinds=['car','sheep','hat','tractor','heart'] as const
export type Kind=typeof kinds[number]
type Sdf=(x:number,y:number,z:number)=>number
const {max,min,abs,hypot,sin,cos,atan2}=Math
const box=(x:number,y:number,z:number,cx:number,cy:number,cz:number,hx:number,hy:number,hz:number,r:number)=>{
  const a=abs(x-cx)-hx+r,b=abs(y-cy)-hy+r,c=abs(z-cz)-hz+r
  return hypot(max(a,0),max(b,0),max(c,0))+min(max(a,b,c),0)-r
}
const roll=(x:number,y:number,z:number,cx:number,cy:number,r:number,half:number,cz=0)=>{const a=hypot(x-cx,y-cy)-r+.008,b=abs(z-cz)-half+.008;return hypot(max(a,0),max(b,0))+min(max(a,b),0)-.008}
/** All of them stand on y = 0 and look to the left, thirty centimetres long. */
export const shapes:Record<Kind,Sdf>={
  car:(x,y,z)=>{
    const body=melt(box(x,y,z,0,.066,0,.152,.032,.064,.026),box(x,y,z,.020,.112,0,.084,.036,.052,.028),.045)
    return min(melt(body,roll(x,y,z,-.094,.036,.037,.078),.010),melt(body,roll(x,y,z,.094,.036,.037,.078),.010))
  },
  sheep:(x,y,z)=>{
    const wool=egg(x,y,z,.024,.118,0,.112,.070,.074)-.006*sin(x*62)*sin(y*58)*sin(z*60+1)
    let d=melt(wool,egg(x,y,z,-.112,.150,0,.044,.036,.033),.022)
    d=melt(d,rod(x,y,abs(z),[-.098,.166,.026],[-.082,.150,.066],.0125,.010),.012)
    d=melt(d,rod(abs(x-.022),y,abs(z),[.060,.075,.036],[.064,.014,.040],.020,.018),.016)
    return melt(d,egg(x,y,z,.140,.128,0,.022,.018,.018),.016)
  },
  hat:(x,y,z)=>{
    const a=atan2(z,x),brim=max(hypot(x,z)-.148-.006*sin(a*4),abs(y-.017-.012*(hypot(x,z)/.15)**2)-.013)
    const crown=egg(x,y,z,.004,.050,0,.086,.082,.080),band=max(abs(y-.040)-.010,hypot(x,z)-.090)
    let d=melt(melt(brim,crown,.020),band,.006)
    // A rose on the side, as on hers.
    for(let i=0;i<5;i++)d=melt(d,egg(x,y,z,-.034+.024*cos(i*1.257),.066+.024*sin(i*1.257),.082,.015,.015,.013),.006)
    return melt(d,egg(x,y,z,-.034,.066,.090,.011,.011,.011),.004)
  },
  tractor:(x,y,z)=>{
    let d=melt(box(x,y,z,-.052,.098,0,.082,.032,.036,.018),box(x,y,z,.062,.098,0,.050,.034,.040,.014),.020)
    d=melt(d,box(x,y,z,.062,.168,0,.044,.040,.040,.012),.016)
    d=min(melt(d,roll(x,y,abs(z),.070,.064,.065,.020,.060),.008),melt(d,roll(x,y,abs(z),-.092,.036,.037,.015,.054),.008))
    return melt(d,rod(x,y,z,[-.070,.12,0],[-.070,.178,0],.011),.008)
  },
  heart:(x,y,z)=>{
    const u=abs(x)/.135,v=-(z-.018)/.135,f=(u*u+v*v-.62)**3-u*u*v*v*v*1.15,flat=Math.sign(f)*Math.cbrt(abs(f))*.085
    return melt(max(flat,abs(y-.036)-.036),max(flat+.030,abs(y-.046)-.046),.03)
  },
}
export const size=(k:Kind)=>k==='heart'||k==='hat'?.155:.16

const kept=new Map<Kind,Float32Array>()
/** Metres between two grains of a bread. */
export const grain=.0208
/** Where every grain of a bread goes. At most so many. */
export function grains(kind:Kind,most=900) {
  const known=kept.get(kind)
  if(known)return known
  const shape=shapes[kind],out:number[]=[],d=grain
  for(let b=0;b<20;b++)for(let a=-12;a<=12;a++)for(let c=-12;c<=12;c++) {
    const x=(a+(b&1)*.5+(c&1)*.5)*d*.98,y=.30*d+b*d*.82,z=(c+(b&1)*.33)*d*.87
    if(shape(x,y,z)<-.28*d)out.push(x,y,z)
  }
  // Too many: every so-manieth stays away.
  const n=out.length/3,keep=min(n,most),list=new Float32Array(keep*3)
  for(let i=0;i<keep;i++)for(let k=0;k<3;k++)list[3*i+k]=out[3*Math.floor(i*n/keep)+k]
  kept.set(kind,list)
  return list
}
/** The mould: the shape a finger wider, with a rim to press on. */
export const mould=(kind:Kind)=>carve((x,y,z)=>min(max(shapes[kind](x,max(.022,y),z)-.0125,-y),max(shapes[kind](x,.034,z)-.027,abs(y-.004)-.004)),[-.20,-.012,-.135-(kind==='hat'||kind==='heart'?.05:0)],[.20,.235,.135+(kind==='hat'||kind==='heart'?.05:0)],.0072)

/** A bread as somebody made it: its skin, and every grain of it, for the biting. */
export class Loaf {
  readonly root=new T.Group()
  readonly mesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  readonly x:Float32Array
  /** Where every grain lay when the mould came down: the cocoa on it, and the pattern of its crust, ride along. */
  home?:Float32Array
  bake=0
  constructor(geometry:T.BufferGeometry,light:RoomLight,readonly kind:Kind,x?:Float32Array,readonly d=grain,readonly eyes:readonly (readonly [number,number,number])[]=[],raisin?:T.BufferGeometry,paint?:T.Material) {
    this.x=x??new Float32Array()
    this.mesh=new T.Mesh(geometry,light.dough())
    this.mesh.name='Bread · '+kind
    this.root.add(this.mesh)
    if(raisin&&paint)for(const [a,b,c] of eyes){const m=new T.Mesh(raisin,paint);m.position.set(a,b,c);this.root.add(m)}
  }
  /** 0 raw, .55 golden, 1 chestnut, 1.4 coal. */
  brown(k:number) { this.bake=k;this.mesh.material.userData.dough.crumb.value=k }
  inside(k:number) { this.mesh.material.userData.dough.inside.value=k;this.mesh.material.envMapIntensity=.38+.62*k }
}
/** Takes the bread off the table as it lies there: its middle goes to nought. */
export function keep(skin:Skin,d:Dough,light:RoomLight,kind:Kind,top:number,eyes:readonly (readonly [number,number,number])[],raisin:T.BufferGeometry,paint:T.Material) {
  const g=skin.still(),[cx,,cz]=d.centre
  g.translate(-cx,-top,-cz)
  const x=new Float32Array(d.n*3)
  for(let i=0;i<d.n;i++){x[3*i]=d.x[3*i]-cx;x[3*i+1]=d.x[3*i+1]-top;x[3*i+2]=d.x[3*i+2]-cz}
  const loaf=new Loaf(g,light,kind,x,d.d,eyes.map(([a,b,c])=>[a-cx,b-top,c-cz] as const),raisin,paint)
  loaf.home=d.home.slice(0,3*d.n)
  return loaf
}
/** Cocoa through the stencil of its mould: which one, and where that stood. */
export function dust(m:T.Material,kind:Kind|undefined,x=0,y=0,z=0) { const u=m.userData.dough;u.print.value=kind?kinds.indexOf(kind)+1:0;(u.printAt.value as T.Vector3).set(x,y,z) }
/** The live dough looks like that bread. */
export function wear(m:T.Material,from:T.Material) { const a=m.userData.dough,b=from.userData.dough;a.print.value=b.print.value;(a.printAt.value as T.Vector3).copy(b.printAt.value) }
/** The bread becomes grains again, so that it can be bitten and spread: whoever has few neighbours on one side is crust, the rest is white. */
export function pour(d:Dough,l:Loaf) {
  d.clear();d.d=l.d
  const n=min(d.cap,l.x.length/3),far=(2.1*l.d)**2,{x}=d
  for(let i=0;i<n;i++)d.add(l.x[3*i],l.x[3*i+1],l.x[3*i+2])
  if(l.home)d.home.set(l.home.subarray(0,3*n))
  for(let i=0;i<n;i++) {
    let sx=0,sy=0,sz=0,m=0
    for(let j=0;j<n;j++){const dx=x[3*j]-x[3*i],dy=x[3*j+1]-x[3*i+1],dz=x[3*j+2]-x[3*i+2];if(dx*dx+dy*dy+dz*dz<far){sx+=dx;sy+=dy;sz+=dz;m++}}
    const lop=hypot(sx,sy,sz)/max(1,m)/l.d
    d.brown[i]=lop<.34?-1.6:lop<.55?-.35:0
  }
}
