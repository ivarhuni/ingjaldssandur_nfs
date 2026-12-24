import * as T from 'three'
import { lathe, prism, type Emit } from '../item-models/coat'
import type { Region } from './prints'
import { skins, type Skin } from './skins'

// The inside of a car, drawn in code. Trim gathers panels, tubes and turned
// parts into one mesh. Each point carries its paint, what covers it and where
// it lies on that cover, so a whole interior is one draw call and still has
// grained hide, woven cloth and brushed metal. daylight.ts adds the light.

export type P = readonly [x:number, y:number, z:number]
export interface Stuff {
  paint:number
  rough:number
  metal?:number
  /** Own light, 0..1 and beyond for a lamp. Below zero it only wakes after dark. */
  glow?:number
  /** What covers it, and how deep that is cut: 1 is as it comes from the hide. */
  skin?:Skin
  deep?:number
  /** Printed with this piece of the machine's own sheet (prints.ts). deep is how it glows after dark. */
  print?:Region
  /** It hangs outside the glass, in the full light of the day. */
  outdoors?:boolean
}
/** A window: its outline seen from inside, in order. */
export type Pane = readonly P[]

export const leather = (paint:number, rough=.52):Stuff => ({paint,rough,skin:'hide',deep:1})
/** The fine hide of a wheel, worn smooth by hands. */
export const hide = (paint:number, rough=.44):Stuff => ({paint,rough,skin:'hide',deep:.55})
/** Foam under a grained skin, as on top of a dash. */
export const soft = (paint:number, rough=.70):Stuff => ({paint,rough,skin:'moulded',deep:1})
export const cloth = (paint:number):Stuff => ({paint,rough:.95,skin:'woven',deep:1})
export const velour = (paint:number):Stuff => ({paint,rough:.95,skin:'velour',deep:1})
/** The lining of a roof. */
export const knit = (paint:number):Stuff => ({paint,rough:.96,skin:'knit',deep:.8})
/** Hard plastic. */
export const shell = (paint:number, rough=.5):Stuff => ({paint,rough,skin:'moulded',deep:.42})
/** Smooth and hard, with the traces of hands. */
export const gloss = (paint=0x060708, rough=.07):Stuff => ({paint,rough,skin:'plain',deep:1})
export const alloy = (paint=0xc3c8cf, rough=.3):Stuff => ({paint,rough,metal:1,skin:'brushed',deep:.6})
/** Polished until it mirrors. */
export const chrome = (paint=0xdfe3e8, rough=.08):Stuff => ({paint,rough,metal:1,skin:'plain',deep:.4})
/** Thick paint on iron. */
export const enamel = (paint:number, rough=.24):Stuff => ({paint,rough,skin:'enamel',deep:1})
export const lamp = (paint:number, glow=1.4):Stuff => ({paint,rough:.4,glow,skin:'plain',deep:0})
export const outdoors = (paint:number, rough:number, metal=0):Stuff => ({paint,rough,metal,skin:'plain',deep:0,outdoors:true})

const v3 = (p:P|T.Vector3) => p instanceof T.Vector3 ? p : new T.Vector3(p[0],p[1],p[2])
export const mix = (a:number,b:number,t:number) => a+(b-a)*t
export const ease = (a:number,b:number,t:number) => {
  const u=Math.min(1,Math.max(0,(t-a)/(b-a)))
  return u*u*(3-2*u)
}
/** A smooth line through points, by its share 0..1. */
export function through(points:readonly P[], tension=.5) {
  const curve=new T.CatmullRomCurve3(points.map(v3),false,'catmullrom',tension)
  return (t:number):P => { const p=curve.getPoint(Math.min(1,Math.max(0,t))); return [p.x,p.y,p.z] }
}
/** A smooth profile in two dimensions. */
export function profile(points:readonly (readonly [number,number])[], tension=.5) {
  const at=through(points.map(([a,b])=>[a,b,0] as const),tension)
  return (t:number) => { const p=at(t); return [p[0],p[1]] as const }
}

/** A print on card, metal or glass. ink dims it, glow lights it after dark. */
export const printed = (print:Region, rough=.5, glow=0, ink=0xffffff):Stuff => ({paint:ink,rough,print,deep:glow})
/** A lamp that signals.ts switches: dark glass until it is lit. */
export const sign = (index:number, print:Region|undefined, paint=0xffffff):Stuff => ({paint,rough:.22,glow:10+index,print,deep:0})
/** One point of a row of lights that fills up: at is its share, 0..1. */
export const strip = (row:number, at:number):Stuff => ({paint:0x101215,rough:.2,glow:100*(row+1)+Math.min(1,Math.max(0,at)),deep:0})

/** Where a point lies on its cover, in metres. */
type Lie = readonly [number,number]

export class Trim {
  private readonly at:number[]=[]
  private readonly facing:number[]=[]
  private readonly paint:number[]=[]
  private readonly surface:number[]=[]
  private readonly cover:number[]=[]
  private readonly hush:number[]=[]
  private readonly index:number[]=[]
  /** Multiplies the light that reaches what is drawn next: a footwell, a recess. */
  shade=1

  private point(p:T.Vector3, n:T.Vector3, s:Stuff, lie:Lie, shade=this.shade) {
    tint.setHex(s.paint)
    this.at.push(p.x,p.y,p.z)
    this.facing.push(n.x,n.y,n.z)
    this.paint.push(tint.r,tint.g,tint.b)
    this.surface.push(s.rough,s.metal ?? 0,s.glow ?? 0,s.outdoors ? 1 : 0)
    // A print is laid on by its own corners, everything else by the metre.
    if (s.print) this.cover.push(mix(s.print.u0,s.print.u1,lie[0]),mix(s.print.v0,s.print.v1,lie[1]),s.print.reel===undefined ? 8 : 9+s.print.reel,s.deep ?? 0)
    else this.cover.push(lie[0],lie[1],skins.indexOf(s.skin ?? 'plain'),s.deep ?? 0)
    this.hush.push(shade)
    return this.at.length/3-1
  }

  /** A curved panel over (0..1, 0..1). A closed skin faces out. An open one faces to. Its cover runs along u unless told to run down. */
  sheet(stuff:Stuff|((u:number,v:number)=>Stuff), nu:number, nv:number, at:(u:number,v:number)=>P, {to,shade,cover}:{to?:P,shade?:(u:number,v:number)=>number,cover?:'along'|'down'}={}) {
    const grid:T.Vector3[]=[], cols=nu+1
    for (let j=0;j<=nv;j++) for (let i=0;i<=nu;i++) grid.push(v3(at(i/nu,j/nv)).clone())
    const first=this.at.length/3, a=new T.Vector3(), b=new T.Vector3()
    const same=(p:T.Vector3,q:T.Vector3)=>p.distanceToSquared(q)<1e-10
    // A closed panel shares the direction of its seam.
    let loop=true, tall=true
    for (let j=0;j<=nv;j++) loop&&=same(grid[j*cols],grid[j*cols+nu])
    for (let i=0;i<=nu;i++) tall&&=same(grid[i],grid[nv*cols+i])
    if (!to && !loop && !tall) throw Error('An open panel has to know which side it faces')
    const normals:T.Vector3[]=[]
    for (let j=0;j<=nv;j++) for (let i=0;i<=nu;i++) {
      const pick=(x:number,y:number)=>{
        const u=loop ? (x+nu)%nu : Math.min(nu,Math.max(0,x)), v=tall ? (y+nv)%nv : Math.min(nv,Math.max(0,y))
        return grid[v*cols+u]
      }
      a.subVectors(pick(i+1,j),pick(i-1,j))
      b.subVectors(pick(i,j+1),pick(i,j-1))
      // A pinched row borrows the direction of the row beside it.
      if (a.lengthSq()<1e-12) a.subVectors(pick(i+1,j ? j-1 : 1),pick(i-1,j ? j-1 : 1))
      if (b.lengthSq()<1e-12) b.subVectors(pick(i ? i-1 : 1,j+1),pick(i ? i-1 : 1,j-1))
      normals.push(a.clone().cross(b).normalize())
    }
    // Out is away from the middle of the ring a point lies on.
    let side=0
    const middle=new T.Vector3()
    if (to) { a.set(...to); for (const n of normals) side+=n.dot(a) }
    else if (tall) for (let i=0;i<nu;i++) {
      middle.set(0,0,0)
      for (let j=0;j<nv;j++) middle.add(grid[j*cols+i])
      middle.divideScalar(nv)
      for (let j=0;j<nv;j++) side+=normals[j*cols+i].dot(a.subVectors(grid[j*cols+i],middle))
    } else for (let j=0;j<=nv;j++) {
      middle.set(0,0,0)
      for (let i=0;i<nu;i++) middle.add(grid[j*cols+i])
      middle.divideScalar(nu)
      for (let i=0;i<nu;i++) side+=normals[j*cols+i].dot(a.subVectors(grid[j*cols+i],middle))
    }
    const flip=side<0
    // The cover is laid on from the middle, so it stretches least where one looks.
    const run=new Float32Array(cols*(nv+1)), rise=new Float32Array(cols*(nv+1)), mu=nu>>1, mv=nv>>1
    for (let j=0;j<=nv;j++) {
      for (let i=mu+1;i<=nu;i++) run[j*cols+i]=run[j*cols+i-1]+grid[j*cols+i].distanceTo(grid[j*cols+i-1])
      for (let i=mu-1;i>=0;i--) run[j*cols+i]=run[j*cols+i+1]-grid[j*cols+i].distanceTo(grid[j*cols+i+1])
    }
    for (let i=0;i<=nu;i++) {
      for (let j=mv+1;j<=nv;j++) rise[j*cols+i]=rise[(j-1)*cols+i]+grid[j*cols+i].distanceTo(grid[(j-1)*cols+i])
      for (let j=mv-1;j>=0;j--) rise[j*cols+i]=rise[(j+1)*cols+i]-grid[j*cols+i].distanceTo(grid[(j+1)*cols+i])
    }
    for (let j=0;j<=nv;j++) for (let i=0;i<=nu;i++) {
      const o=j*cols+i, n=normals[o]
      if (flip) n.negate()
      const one=typeof stuff==='function' ? stuff(i/nu,j/nv) : stuff
      this.point(grid[o],n,one,one.print ? [i/nu,j/nv] : cover==='down' ? [rise[o],run[o]] : [run[o],rise[o]],this.shade*(shade?.(i/nu,j/nv) ?? 1))
    }
    for (let j=0;j<nv;j++) for (let i=0;i<nu;i++) {
      const p=first+j*cols+i, q=p+1, r=p+cols, s=r+1
      if (flip) this.index.push(p,r,q,q,r,s)
      else this.index.push(p,q,r,q,s,r)
    }
  }

  /** A block with every edge rounded. turn places it. */
  block(stuff:Stuff, at:P, size:P, radius=.004, turn?:T.Matrix4, steps=radius>.008 ? 3 : 2) {
    const half=size.map(s=>s/2), r=Math.min(radius,...half), centre=new T.Vector3(...at)
    const line=(h:number)=>{
      const out:number[]=[]
      for (let i=0;i<=steps;i++) out.push(-h+r-r*Math.tan((1-i/steps)*Math.PI/4))
      return [...out,...out.map(x=>-x).reverse()]
    }
    const n=new T.Vector3(), p=new T.Vector3(), spin=turn ? new T.Matrix3().setFromMatrix4(turn) : undefined
    for (let axis=0;axis<3;axis++) for (const s of [-1,1]) {
      const u=(axis+1)%3, v=(axis+2)%3, U=line(half[u]), V=line(half[v]), first=this.at.length/3
      for (const b of V) for (const a of U) {
        const q=[0,0,0]
        q[axis]=s*half[axis]; q[u]=a; q[v]=b
        const inner=q.map((x,i)=>Math.min(half[i]-r,Math.max(r-half[i],x)))
        n.set(q[0]-inner[0],q[1]-inner[1],q[2]-inner[2])
        if (n.lengthSq()<1e-14) { n.set(0,0,0); n.setComponent(axis,s) }
        n.normalize()
        p.set(inner[0],inner[1],inner[2]).addScaledVector(n,r)
        if (spin) { p.applyMatrix4(turn!); n.applyMatrix3(spin).normalize() }
        this.point(p.add(centre),n,stuff,axis===1 ? [b+at[2]*1.7,a+at[0]] : [a+at[0]*1.3+at[1],b+at[2]])
      }
      const w=U.length
      for (let j=0;j<V.length-1;j++) for (let i=0;i<w-1;i++) {
        const a=first+j*w+i, b=a+1, c=a+w, d=c+1
        if (s>0) this.index.push(a,b,c,b,d,c)
        else this.index.push(a,c,b,b,c,d)
      }
    }
  }

  /** A round or oval bar along a line. radius gives half its width and height by share of the length. */
  tube(stuff:Stuff|((u:number,v:number)=>Stuff), line:(t:number)=>P, radius:number|((t:number,a:number)=>readonly [number,number]), rings=12, sides=10, up:P=[0,1,0], caps=true) {
    const lead=new T.Vector3(...up), along=new T.Vector3(), across=new T.Vector3(), over=new T.Vector3(), c=new T.Vector3()
    const frame=(t:number)=>{
      const e=.002
      along.subVectors(v3(line(Math.min(1,t+e))),v3(line(Math.max(0,t-e)))).normalize()
      across.crossVectors(lead,along)
      if (across.lengthSq()<1e-6) across.set(1,0,0)
      across.normalize()
      over.crossVectors(along,across)
      c.copy(v3(line(t)))
    }
    const lip=caps ? 3 : 0, total=rings+2*lip
    this.sheet(typeof stuff==='function' ? (u,v)=>stuff(u,Math.min(1,Math.max(0,(v*total-lip)/rings))) : stuff,sides,total,(u,v)=>{
      const k=v*total, t=Math.min(1,Math.max(0,(k-lip)/rings)), end=k<lip ? (lip-k)/lip : k>total-lip ? (k-total+lip)/lip : 0
      frame(t)
      const a=u*2*Math.PI, [w,h]=typeof radius==='number' ? [radius,radius] : radius(t,a), close=Math.cos(end*Math.PI/2)
      const bulge=(k<lip ? -1 : 1)*Math.sin(end*Math.PI/2)*Math.min(w,h)*.6
      const x=w*close*Math.cos(a), y=h*close*Math.sin(a)
      return [c.x+across.x*x+over.x*y+along.x*bulge,c.y+across.y*x+over.y*y+along.y*bulge,c.z+across.z*x+over.z*y+along.z*bulge]
    },{cover:'down'})
  }

  private readonly emit=(table:readonly Stuff[], frame:T.Matrix4, round=false):Emit => {
   const back=frame.clone().invert(), q=new T.Vector3()
   return (id,worn,...corners) => {
    let turned:number|undefined
    const lie=(p:T.Vector3):Lie=>{
      q.copy(p).applyMatrix4(back)
      if (!round) return [q.x,q.y]
      // Round a turned part the strokes follow the lathe.
      const r=Math.hypot(q.x,q.y)
      let a=r>1e-6 ? Math.atan2(q.y,q.x) : turned ?? 0
      if (turned===undefined) turned=a
      else a+=2*Math.PI*Math.round((turned-a)/(2*Math.PI))
      return [a*.03,r+q.z]
    }
    const s=table[id], first=corners.map(([p,n])=>this.point(p,n,worn && !s.glow ? {...s,rough:s.rough*.85} : s,lie(p)))
    this.index.push(first[0],first[1],first[2])
    if (corners.length===4) this.index.push(first[0],first[2],first[3])
   }
  }

  /** A turned part about the frame's Z axis: [distance, radius, stuff of the strip before]. */
  turn(frame:T.Matrix4, sides:number, cuts:readonly (readonly [number,number,Stuff?])[]) {
    const table:Stuff[]=[]
    const list=cuts.map(([d,r,s])=>s ? [d,r,table.push(s)-1] as const : [d,r] as const)
    lathe(this.emit(table,frame,true),frame,sides,list)
  }

  /** A convex plate with rolled edges, drawn in the frame's XY plane. */
  plate(stuff:Stuff, frame:T.Matrix4, outline:readonly (readonly [number,number])[], thick:number, roll=.0012) {
    prism(this.emit([stuff],frame),outline.map(([x,y])=>new T.Vector3(x,y,0).applyMatrix4(frame)),new T.Vector3(0,0,1).transformDirection(frame),thick/2,roll,()=>0,0)
  }

  /** A flat card with a print, in the frame's XY plane, facing +Z. round cuts it to a disc. */
  card(stuff:Stuff, frame:T.Matrix4, w:number, h:number, round=false) {
    const n=new T.Vector3(0,0,1).transformDirection(frame), p=new T.Vector3(), first=this.at.length/3
    const put=(x:number,y:number)=>this.point(p.set(x*w/2,y*h/2,0).applyMatrix4(frame),n,stuff,stuff.print ? [.5+x/2,.5+y/2] : [x*w/2,y*h/2])
    if (!round) { put(-1,-1); put(1,-1); put(1,1); put(-1,1); this.index.push(first,first+1,first+2,first,first+2,first+3); return }
    // Rings of points, so that the light of a round face can fall off across it.
    const sides=40, rings=3
    put(0,0)
    for (let r=1;r<=rings;r++) for (let i=0;i<sides;i++) { const a=i/sides*2*Math.PI; put(Math.cos(a)*r/rings,Math.sin(a)*r/rings) }
    for (let i=0;i<sides;i++) {
      const j=(i+1)%sides
      this.index.push(first,first+1+i,first+1+j)
      for (let r=0;r<rings-1;r++) { const a=first+1+r*sides+i, b=first+1+r*sides+j; this.index.push(a,a+sides,b,b,a+sides,b+sides) }
    }
  }

  /** A seam: single stitches along a line, standing on a surface that faces up. */
  stitch(stuff:Stuff, line:(t:number)=>P, up:(t:number)=>P, length:number, pitch=.0066, width=.00062) {
    const count=Math.max(1,Math.round(length/pitch)), a=new T.Vector3(), b=new T.Vector3(), n=new T.Vector3(), side=new T.Vector3(), q=new T.Vector3()
    for (let i=0;i<count;i++) {
      const t=(i+.5)/count, h=.32/count
      a.copy(v3(line(t-h))); b.copy(v3(line(t+h))); n.copy(v3(up(t))).normalize()
      side.subVectors(b,a).normalize().cross(n).multiplyScalar(width)
      const ids:number[]=[]
      for (const [end,lift] of [[a,.1],[b,.1]] as const) for (const [s,k] of [[-1,0],[0,1],[1,0]] as const) {
        q.copy(end).addScaledVector(side,s).addScaledVector(n,(k ? 1 : lift)*width)
        ids.push(this.point(q,s ? side.clone().normalize().multiplyScalar(s*.7).addScaledVector(n,.7).normalize() : n,stuff,[0,0]))
      }
      this.index.push(ids[0],ids[1],ids[3],ids[1],ids[4],ids[3],ids[1],ids[2],ids[4],ids[2],ids[5],ids[4])
    }
  }

  get triangles() { return this.index.length/3 }

  geometry() {
    const g=new T.BufferGeometry(), count=this.hush.length, place=new Float32Array(2*count)
    g.setAttribute('position',new T.Float32BufferAttribute(this.at,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(this.facing,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.paint,3))
    g.setAttribute('trim',new T.Float32BufferAttribute(this.surface,4))
    g.setAttribute('skin',new T.Float32BufferAttribute(this.cover,4))
    // Its line in the book of light (none yet, daylight.ts), and its shade.
    for (let i=0;i<count;i++) { place[2*i]=-1; place[2*i+1]=this.hush[i] }
    g.setAttribute('place',new T.BufferAttribute(place,2))
    g.setIndex(this.index)
    g.computeBoundingSphere()
    return g
  }
}

const tint=new T.Color()

/** How much of its sky a surface sees through each window: Lambert's form factor of every pane. */
export function openness(p:T.Vector3, n:T.Vector3, panes:readonly Pane[], out:number[]) {
  for (const [k,pane] of panes.entries()) {
    clipped.length=0
    for (let i=0;i<pane.length;i++) {
      const a=pane[i], b=pane[(i+1)%pane.length]
      const ax=a[0]-p.x, ay=a[1]-p.y, az=a[2]-p.z, bx=b[0]-p.x, by=b[1]-p.y, bz=b[2]-p.z
      const da=ax*n.x+ay*n.y+az*n.z, db=bx*n.x+by*n.y+bz*n.z
      if (da>0) clipped.push(ax,ay,az)
      if ((da>0)!==(db>0)) { const t=da/(da-db); clipped.push(ax+(bx-ax)*t,ay+(by-ay)*t,az+(bz-az)*t) }
    }
    let part=0
    const count=clipped.length/3
    for (let i=0;i<count;i++) {
      const j=(i+1)%count
      const ax=clipped[3*i], ay=clipped[3*i+1], az=clipped[3*i+2], bx=clipped[3*j], by=clipped[3*j+1], bz=clipped[3*j+2]
      const cx=ay*bz-az*by, cy=az*bx-ax*bz, cz=ax*by-ay*bx, c=Math.hypot(cx,cy,cz)
      if (c<1e-9) continue
      part+=Math.atan2(c,ax*bx+ay*by+az*bz)*(cx*n.x+cy*n.y+cz*n.z)/c
    }
    out[k]=Math.min(1,Math.abs(part)/(2*Math.PI))
  }
  return out
}
const clipped:number[]=[]
