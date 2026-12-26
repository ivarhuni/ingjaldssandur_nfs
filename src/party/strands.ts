import * as T from 'three'
import { dice } from '../missions/kassabill/kit'

// Loose stuff, straw by straw: what lies on a heap, sticks out of it, flies when
// somebody falls into it, and hangs on a head afterwards.

export type HeapKind='hay'|'wool'|'foam'|'snow'|'sawdust'|'lummur'|'sea'|'mud'|'windman'|'dung'
/** Colours of one strand from its root to its tip, and how it is made. */
export interface Stuff {readonly root:number,readonly tip:number,readonly long:readonly [number,number],readonly wide:number,/** Turns that a strand curls. */ readonly curl:number,/** 0 it lies flat, 1 it stands. */ readonly stands:number,/** How far it goes from side to side on its way, in its own widths. */ readonly crimp?:number}
export const stuffs:Readonly<Record<'hay'|'wool'|'locks'|'sawdust'|'weed'|'nylon',Stuff>>={
  hay:{root:0xa9843c,tip:0xe8c972,long:[.24,.62],wide:.012,curl:.10,stands:.22},
  wool:{root:0xc9bda4,tip:0xfffaf0,long:[.20,.36],wide:.010,curl:1.35,stands:.42},
  // As the fleece comes off the ewe: broad soft locks, one over the other, dark only where they grow out.
  locks:{root:0xb7a286,tip:0xfff4dd,long:[.17,.34],wide:.026,curl:.24,stands:.10,crimp:.55},
  sawdust:{root:0xd9a862,tip:0xf9e0b0,long:[.38,.72],wide:.030,curl:1.25,stands:.55},
  nylon:{root:0xd5301c,tip:0xffb01e,long:[.34,.70],wide:.052,curl:.24,stands:.85},
  weed:{root:0x33451c,tip:0x7a7a2a,long:[.30,.62],wide:.034,curl:.22,stands:.05},
}

/** Ribbons, all in one mesh. */
export class Strands {
  private readonly at:number[]=[]
  private readonly way:number[]=[]
  private readonly dye:number[]=[]
  private readonly index:number[]=[]
  /** One from a place along a way; up is the side the light comes from. */
  add(from:T.Vector3,along:T.Vector3,up:T.Vector3,long:number,{root,tip,wide,curl,crimp}:Stuff,lot:()=>number,size=1) {
    const steps=curl>.5?9:crimp?8:curl>.15?5:3, n=this.at.length/3, turn=curl*2*Math.PI*(.75+.5*lot()), tone=.72+.5*lot()
    side.crossVectors(along,up)
    if(side.lengthSq()<1e-6)side.set(1,0,0)
    side.normalize()
    lift.crossVectors(side,along).normalize()
    a.set(root);b.set(tip)
    for(let i=0;i<=steps;i++) {
      const u=i/steps, w=wide*size*(1-(crimp?.86*u*u:.55*u*(curl<.5?1:.3)))
      // A curl goes round as it goes on.
      const r=curl>.01?long/Math.max(1.2,turn):0, ang=turn*u
      if(curl>.3)p.copy(from).addScaledVector(along,r*Math.sin(ang)+long*.28*u).addScaledVector(lift,r*(1-Math.cos(ang)))
      else p.copy(from).addScaledVector(along,long*u).addScaledVector(lift,-long*(.16+curl)*u*u)
      if(crimp)p.addScaledVector(side,crimp*wide*size*Math.sin(u*11+turn*40)*(.3+.7*u))
      c.copy(a).lerp(b,crimp?Math.sqrt(u):u).multiplyScalar(tone)
      for(const s of [-1,1]) {
        this.at.push(p.x+side.x*w*s,p.y+side.y*w*s,p.z+side.z*w*s)
        // Lit like the thing it lies on, with a little of its own.
        q.copy(up).addScaledVector(side,s*.35).addScaledVector(along,.25*(u-.5)).normalize()
        this.way.push(q.x,q.y,q.z)
        this.dye.push(c.r,c.g,c.b)
      }
      if(i<steps) {const k=n+2*i;this.index.push(k,k+1,k+2,k+1,k+3,k+2)}
    }
  }
  geometry() {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.at,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(this.way,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.dye,3))
    // Each is seen from both sides and lit the same from both: a second face the other way round, for a material that shows only fronts.
    const both=this.index.slice()
    for(let i=0;i<this.index.length;i+=3)both.push(this.index[i],this.index[i+2],this.index[i+1])
    g.setIndex(both)
    return g
  }
}
const side=new T.Vector3(), lift=new T.Vector3(), p=new T.Vector3(), q=new T.Vector3(), a=new T.Color(), b=new T.Color(), c=new T.Color()

/** Strewn over a round heap: down its slope more or less, and some that never lay down. */
export function strewn(wide:number,high:number,many:number,stuff:Stuff,seed=7,/** How far out the ground under them stands there, from the round of the heap. */ out:(x:number,y:number,z:number)=>number=()=>1) {
  const s=new Strands(), lot=dice(seed), from=new T.Vector3(), up=new T.Vector3(), along=new T.Vector3()
  for(let i=0;i<many;i++) {
    const turn=lot()*2*Math.PI, foot=i<many*.12, r=foot?1+.32*lot()**2:Math.sqrt(lot()), y=foot?0:Math.sqrt(Math.max(0,1-r*r*.94))
    const b=foot?1:out(Math.cos(turn)*r,y,Math.sin(turn)*r)
    from.set(Math.cos(turn)*r*wide*b,Math.max(.02,y*high*b),Math.sin(turn)*r*wide*b)
    up.set(foot?0:Math.cos(turn)*r/wide,foot?1:y/high+.12,foot?0:Math.sin(turn)*r/wide).normalize()
    if(stuff.crimp)along.set(1.3*Math.cos(turn)*r+.9*(lot()-.5),-.9*r,1.3*Math.sin(turn)*r+.9*(lot()-.5))
    else along.set(lot()-.5+.7*Math.cos(turn)*r,-.35*r*lot(),lot()-.5+.7*Math.sin(turn)*r)
    along.addScaledVector(up,-along.dot(up)).normalize().addScaledVector(up,lot()<stuff.stands?.4+.8*lot():.05+.16*lot()).normalize()
    s.add(from,along,up,stuff.long[0]+(stuff.long[1]-stuff.long[0])*lot(),stuff,lot)
  }
  return s.geometry()
}
/** On a head, egg shaped, in centimetres: it hangs over the ears and leaves the face free. */
export function wigged(egg:{cy:number,cz:number,rx:number,ry:number,rz:number},many:number,stuff:Stuff,seed=3) {
  const s=new Strands(), lot=dice(seed), from=new T.Vector3(), up=new T.Vector3(), along=new T.Vector3()
  for(let i=0;i<many;i++) {
    const turn=lot()*2*Math.PI, down=lot()**.8*1.75, x=Math.sin(down)*Math.sin(turn), y=Math.cos(down), z=Math.sin(down)*Math.cos(turn)
    // Nothing over the eyes.
    if(z>.35&&y<.62)continue
    from.set(x*egg.rx*1.12,egg.cy+y*egg.ry*1.10+.8,egg.cz+z*egg.rz*1.12)
    up.set(x,y,z)
    along.set(x*.9+(lot()-.5)*.9,-.55+(lot()-.5)*.8,z*.9+(lot()-.5)*.9)
    along.addScaledVector(up,-along.dot(up)).normalize().addScaledVector(up,.12+stuff.stands*.6*lot()).normalize()
    s.add(from,along,up,(stuff.long[0]+(stuff.long[1]-stuff.long[0])*lot())*38,stuff,lot,46)
  }
  return s.geometry()
}
