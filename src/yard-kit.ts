import * as T from 'three'
import { fastNormals } from './fast-normals'
import { skinNames, skinSize, type Skin } from './yard-skins'

// The yard: what a farm, a harbour and a road crew have lying about, as real
// geometry. Beams with flanges, plates with bolts, planks with gaps, tubes,
// tyres, stones and cloth, all cut into one indexed mesh per construction.
// Every corner carries which surface it wears, its paint and how much of the
// sky it sees, so one material (src/yard-material.ts) draws the lot at once.
//
// A construction holds two copies of itself: parts for close by, parts for
// the distance, and in between the parts both share. The draw picks a run of
// the index for the lens that is looking (yardMesh), so the copy costs no
// extra draw, node or switch, in any number of views.

export type P3 = readonly [number, number, number]
export type P2 = readonly [number, number]

/** Where a construction stands: x to the right, y up, s along the lap. */
export interface Space {
  point(x:number, y:number, s:number, out:T.Vector3): T.Vector3
  turn(x:number, y:number, z:number, s:number, out:T.Vector3): T.Vector3
}
/** Plain world metres, for feet that stand in the meadow. s runs against z, so left and right stay as they are on the road. */
export const world:Space = {
  point:(x,y,s,out)=>out.set(x,y,-s),
  turn:(x,y,z,_s,out)=>out.set(x,y,-z),
}
/** A place in the meadow with its own right: straight up, whatever the road does. */
export function standing(origin:T.Vector3, right:T.Vector3):Space {
  const size = Math.hypot(right.x,right.z), rx = right.x/size, rz = right.z/size
  return {
    point:(x,y,s,out)=>out.set(origin.x+rx*x+rz*s,origin.y+y,origin.z+rz*x-rx*s),
    turn:(x,y,z,_s,out)=>out.set(rx*x+rz*z,y,rz*x-rx*z),
  }
}
export interface Row { position:T.Vector3, right:T.Vector3, up:T.Vector3, forward:T.Vector3 }
/** Rows of a deck or a road at even steps from s0, read along straight lines between them. */
export function rowSpace(rows:readonly Row[], s0:number, step:number):Space {
  const at = (s:number) => {
    const t = Math.min(rows.length-1.000001,Math.max(0,(s-s0)/step)), i = Math.floor(t)
    return [rows[i],rows[i+1],t-i,s-(s0+t*step)] as const
  }
  return {
    point(x,y,s,out) {
      const [a,b,f,past] = at(s), g = 1-f
      const px = a.position.x*g+b.position.x*f, py = a.position.y*g+b.position.y*f, pz = a.position.z*g+b.position.z*f
      const rx = a.right.x*g+b.right.x*f, ry = a.right.y*g+b.right.y*f, rz = a.right.z*g+b.right.z*f
      const ux = a.up.x*g+b.up.x*f, uy = a.up.y*g+b.up.y*f, uz = a.up.z*g+b.up.z*f
      const w = f<.5 ? a.forward : b.forward
      return out.set(px+rx*x+ux*y+w.x*past,py+ry*x+uy*y+w.y*past,pz+rz*x+uz*y+w.z*past)
    },
    turn(x,y,z,s,out) {
      const [a,b,f] = at(s), r = f<.5 ? a : b
      return out.set(r.right.x*x+r.up.x*y+r.forward.x*z,r.right.y*x+r.up.y*y+r.forward.y*z,r.right.z*x+r.up.z*y+r.forward.z*z).normalize()
    },
  }
}

export interface Look {
  /** Paint over the surface (sRGB). Cloth, rope, stone, net and plastic are dyed right through instead. */
  paint?:number
  /** How much of the paint has let go: 0 fresh, 1 all of it. */
  wear?:number
  /** Tone of this piece, 0 to 1. Random when left out. */
  tone?:number
  /** Metres to shift the picture, so no two pieces look alike. Random when left out. */
  shift?:P2
}
const layerOf = Object.fromEntries(skinNames.map((name,i)=>[name,i])) as Record<Skin,number>
/** Lamps glow in their paint's colour, times this. LED boards draw their own picture. */
export const lampLayer = 30, ledLayer = 31, filmLayer = 32

/** A small random stream with a fixed start, so a course is built the same every time. */
export function stream(seed:number) {
  let state = seed*7919+104729 | 0
  return () => {
    state = Math.imul(state^state>>>15,0x2c1b3c6d)+0x6d2b79f5 | 0
    let t = Math.imul(state^state>>>13,0x297a2d39)
    t ^= t>>>16
    return (t>>>0)/4294967296
  }
}

const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), d = new T.Vector3(), n = new T.Vector3(), e1 = new T.Vector3(), e2 = new T.Vector3()
const colour = new T.Color()

class Grow {
  data
  constructor(private readonly kind:Float32ArrayConstructor|Uint8ArrayConstructor|Uint32ArrayConstructor, room = 4096) { this.data = new kind(room) }
  length = 0
  need(more:number) {
    if(this.length+more<=this.data.length) return
    const next = new this.kind(Math.max(this.data.length*2,this.length+more))
    next.set(this.data)
    this.data = next
  }
}

export class Yard {
  space:Space = world
  readonly random:()=>number
  /** Share of the sky a place sees, in the construction's own metres. */
  shade:(x:number,y:number,s:number,up:number)=>number = ()=>1
  /** How much harder the weather has been on a place than on the rest: multiplies the wear of flat faces. Rust starts low, at edges and joints. */
  age:(x:number,y:number,s:number)=>number = ()=>1
  private readonly position = new Grow(Float32Array)
  private readonly normal = new Grow(Float32Array)
  private readonly map = new Grow(Float32Array)
  private readonly skins = new Grow(Uint8Array)
  private readonly tints = new Grow(Uint8Array)
  /** The deck's own coordinates (u across, v along) and the light of lamps; w marks the deck. */
  private readonly decks = new Grow(Float32Array)
  private readonly silks = new Grow(Float32Array)
  private readonly parts = {far:new Grow(Uint32Array),both:new Grow(Uint32Array),near:new Grow(Uint32Array)}
  private side:'far'|'both'|'near' = 'both'
  private layer = 0
  private su = 1
  private sv = 1
  private du = 0
  private dv = 0
  private r = 255
  private g = 255
  private b = 255
  private paint = 0
  private wear = 0
  private tone = 128
  private readonly glow = [0,0,0]
  private mark = 0
  count = 0

  /** detail false leaves out what only shows close by. */
  constructor(seed:number, readonly detail = true) { this.random = stream(seed) }

  /** Builds something with its own idea of where the weather gets in. */
  weathered(age:(x:number,y:number,s:number)=>number, make:()=>void) {
    const before = this.age
    this.age = age
    try { make() } finally { this.age = before }
  }
  /** Parts for close by only, for the distance only, or for both. */
  near(make:()=>void) { if(this.detail) this.as('near',make) }
  far(make:()=>void) { this.as('far',make) }
  private as(side:'far'|'near',make:()=>void) {
    const before = this.side
    this.side = side
    try { make() } finally { this.side = before }
  }

  skin(name:Skin, {paint,wear=0,tone,shift}:Look = {}) {
    const {random} = this
    this.layer = layerOf[name]
    ;[this.su,this.sv] = skinSize[name]
    this.du = shift ? shift[0]/this.su : random()
    this.dv = shift ? shift[1]/this.sv : random()
    this.paint = paint===undefined ? 0 : 255
    if(paint!==undefined) { this.r = paint>>16 & 255; this.g = paint>>8 & 255; this.b = paint & 255 }
    else this.r = this.g = this.b = 255
    this.wear = Math.round(255*wear)
    this.tone = Math.round(255*(tone ?? random()))
    this.glow.fill(0)
    return this
  }
  /** A lamp: hot in its own colour, above display white. Phase sets it off in a chase, 0 burns steadily. */
  lamp(hex:number, strength:number, phase = 0) {
    this.layer = lampLayer
    this.su = this.sv = 1
    this.du = this.dv = 0
    this.r = hex>>16 & 255; this.g = hex>>8 & 255; this.b = hex & 255
    this.paint = 255
    this.wear = 0
    this.tone = Math.round(255*phase)
    colour.setHex(hex).multiplyScalar(strength).toArray(this.glow)
    return this
  }
  /** A board of LEDs. Its picture is drawn in the shader in metres from the board's own corner; kind picks which. */
  led(hex:number, kind:number) {
    this.lamp(hex,0)
    this.layer = ledLayer
    this.tone = kind
    return this
  }
  /** Reflecting film: throws headlights back, and a little of the sky at night. Picture 1 is a car that slides, drawn over -1 to 1. */
  film(hex:number, picture = 128) {
    this.lamp(hex,0)
    this.layer = filmLayer
    this.tone = picture
    return this
  }

  vertex(p:T.Vector3, nx:number,ny:number,nz:number, u:number,v:number, bake:number, tone = this.tone, aged = 1) {
    for(const g of [this.position,this.normal]) g.need(3)
    for(const g of [this.map,this.decks]) g.need(2)
    for(const g of [this.skins,this.tints,this.silks]) g.need(4)
    const i = this.count++
    const at = this.position.data, no = this.normal.data
    at[3*i] = p.x; at[3*i+1] = p.y; at[3*i+2] = p.z; this.position.length += 3
    no[3*i] = nx; no[3*i+1] = ny; no[3*i+2] = nz; this.normal.length += 3
    this.map.data[2*i] = u/this.su+this.du; this.map.data[2*i+1] = v/this.sv+this.dv; this.map.length += 2
    const s = this.skins.data, t = this.tints.data, l = this.silks.data
    s[4*i] = this.layer; s[4*i+1] = Math.min(255,this.wear*aged); s[4*i+2] = Math.max(0,Math.min(255,Math.round(255*bake))); s[4*i+3] = tone; this.skins.length += 4
    t[4*i] = this.r; t[4*i+1] = this.g; t[4*i+2] = this.b; t[4*i+3] = this.paint; this.tints.length += 4
    l[4*i] = this.glow[0]; l[4*i+1] = this.glow[1]; l[4*i+2] = this.glow[2]; l[4*i+3] = this.mark; this.silks.length += 4
    this.decks.data[2*i] = this.decks.data[2*i+1] = 0; this.decks.length += 2
    return i
  }
  triangle(i:number,j:number,k:number) {
    const list = this.parts[this.side]
    list.need(3)
    list.data[list.length++] = i; list.data[list.length++] = j; list.data[list.length++] = k
  }
  /** The next corners belong to a deck: how it is marked, and each corner's place on it. */
  deck(mark:number) { this.mark = mark }
  deckAt(i:number,u:number,v:number) { this.decks.data[2*i] = u; this.decks.data[2*i+1] = v }

  /** A flat face through four corners in order round it, counterclockwise as seen from its front. Its picture runs along the first side. */
  quad(p:P3,q:P3,r:P3,s:P3, uv?:readonly [P2,P2,P2,P2], tones?:readonly [number,number,number,number]) {
    const {space} = this
    space.point(p[0],p[1],p[2],a); space.point(q[0],q[1],q[2],b); space.point(r[0],r[1],r[2],c); space.point(s[0],s[1],s[2],d)
    e1.subVectors(c,a); e2.subVectors(d,b)
    n.crossVectors(e1,e2)
    const size = n.length()
    if(size<1e-9) return
    n.multiplyScalar(1/size)
    const w = a.distanceTo(b), h = b.distanceTo(c), up = n.y
    const [ua,ub,uc,ud] = uv ?? [[0,0],[w,0],[w,h],[0,h]]
    const {x,y,z} = n, sh = this.shade, old = this.age
    const i = this.vertex(a,x,y,z,ua[0],ua[1],sh(p[0],p[1],p[2],up),tones?.[0],old(p[0],p[1],p[2]))
    this.vertex(b,x,y,z,ub[0],ub[1],sh(q[0],q[1],q[2],up),tones?.[1],old(q[0],q[1],q[2]))
    this.vertex(c,x,y,z,uc[0],uc[1],sh(r[0],r[1],r[2],up),tones?.[2],old(r[0],r[1],r[2]))
    this.vertex(d,x,y,z,ud[0],ud[1],sh(s[0],s[1],s[2],up),tones?.[3],old(s[0],s[1],s[2]))
    this.triangle(i,i+1,i+2)
    this.triangle(i,i+2,i+3)
    return i
  }

  /** A box about a centre. The picture runs along its longest side. */
  box(at:P3, size:P3, skip = '') {
    const [x,y,s] = at, [w,h,l] = [size[0]/2,size[1]/2,size[2]/2]
    const long = w>=l && w>=h ? 0 : l>=h ? 2 : 1
    const face = (name:string,p:P3,q:P3,r:P3,t:P3,u:number) => {
      if(skip.includes(name)) return
      // Corner pairs p-q run along axis u. Turn the picture so it follows the long side.
      const across = u!==long && Math.abs(r[long]-q[long])>1e-6
      const pw = Math.abs(q[u]-p[u]), v = [0,1,2].find(k=>k!==u && Math.abs(r[k]-q[k])>1e-9) ?? 0, ph = Math.abs(r[v]-q[v])
      this.quad(p,q,r,t,across ? [[0,0],[0,pw],[ph,pw],[ph,0]] : undefined)
    }
    const o = (i:number,j:number,k:number):P3 => [x+i*w,y+j*h,s+k*l]
    face('t',o(-1,1,-1),o(1,1,-1),o(1,1,1),o(-1,1,1),0)
    face('b',o(-1,-1,1),o(1,-1,1),o(1,-1,-1),o(-1,-1,-1),0)
    face('r',o(1,-1,-1),o(1,-1,1),o(1,1,1),o(1,1,-1),2)
    face('l',o(-1,-1,1),o(-1,-1,-1),o(-1,1,-1),o(-1,1,1),2)
    face('f',o(1,-1,1),o(-1,-1,1),o(-1,1,1),o(1,1,1),0)
    face('n',o(-1,-1,-1),o(1,-1,-1),o(1,1,-1),o(-1,1,-1),0)
  }

  /** Sweeps an outline (side, up; counterclockwise from the end) along stations, each with its own place and axes. */
  sweep(outline:readonly P2[], path:readonly { o:P3, side:P3, up:P3, k?:number }[], caps = true, round = false) {
    const m = outline.length, at = (i:number,j:number):P3 => {
      const {o,side,up,k=1} = path[i], [u,v] = outline[j]
      return [o[0]+k*(side[0]*u+up[0]*v),o[1]+k*(side[1]*u+up[1]*v),o[2]+k*(side[2]*u+up[2]*v)]
    }
    const run = [0]
    for(let i=1;i<path.length;i++) run.push(run[i-1]+Math.hypot(path[i].o[0]-path[i-1].o[0],path[i].o[1]-path[i-1].o[1],path[i].o[2]-path[i-1].o[2]))
    const rim = [0]
    for(let j=0;j<m;j++) rim.push(rim[j]+Math.hypot(outline[(j+1)%m][0]-outline[j][0],outline[(j+1)%m][1]-outline[j][1]))
    if(round) {
      // One smooth skin, the normal straight out from the middle.
      const {space,shade} = this, first = this.count
      for(let i=0;i<path.length;i++) for(let j=0;j<=m;j++) {
        const p = at(i,j%m), {side,up} = path[i], [u,v] = outline[j%m], l = Math.hypot(u,v)
        space.point(p[0],p[1],p[2],a)
        space.turn((side[0]*u+up[0]*v)/l,(side[1]*u+up[1]*v)/l,(side[2]*u+up[2]*v)/l,p[2],n)
        this.vertex(a,n.x,n.y,n.z,run[i],rim[j],shade(p[0],p[1],p[2],n.y))
      }
      for(let i=0;i<path.length-1;i++) for(let j=0;j<m;j++) {
        const p = first+i*(m+1)+j, q = p+m+1
        this.triangle(p,p+1,q+1)
        this.triangle(p,q+1,q)
      }
    } else for(let i=0;i<path.length-1;i++) for(let j=0;j<m;j++) {
      const k = (j+1)%m
      this.quad(at(i+1,j),at(i,j),at(i,k),at(i+1,k),[[run[i+1],rim[j]],[run[i],rim[j]],[run[i],rim[j+1]],[run[i+1],rim[j+1]]])
    }
    if(!caps) return
    // An I closes with its two flanges and its web, anything round about its first corner.
    const faces = m===12 ? [[0,1,2,11],[10,3,4,9],[8,5,6,7]] :
      Array.from({length:Math.floor(m/2)-1},(_,k)=>[0,2*k+1,2*k+2,Math.min(2*k+3,m-1)])
    for(const [i,flip] of [[0,true],[path.length-1,false]] as const) for(const [p,q,r,t] of faces) {
      const [f,g,h,k] = flip ? [p,t,r,q] : [p,q,r,t]
      this.quad(at(i,f),at(i,g),at(i,h),at(i,k),[outline[f],outline[g],outline[h],outline[k]])
    }
  }

  /** A straight member between two points. */
  member(from:P3, to:P3, outline:readonly P2[], {up=[0,1,0] as P3, caps=true, round=false, cuts=1, taper=1} = {}) {
    const dir:[number,number,number] = [to[0]-from[0],to[1]-from[1],to[2]-from[2]], l = Math.hypot(...dir)
    if(l<1e-6) return
    for(let i=0;i<3;i++) dir[i] /= l
    let ref = up
    if(Math.abs(dir[0]*ref[0]+dir[1]*ref[1]+dir[2]*ref[2])>.985) ref = Math.abs(dir[2])<.9 ? [0,0,1] : [1,0,0]
    // (x, y, s) is left-handed: right x forward is up. So the axes are taken the other way round.
    const [dx,dy,dz] = dir, [ux,uy,uz] = ref
    let sx = -(uy*dz-uz*dy), sy = -(uz*dx-ux*dz), sz = -(ux*dy-uy*dx)
    const sl = Math.hypot(sx,sy,sz)
    sx /= sl; sy /= sl; sz /= sl
    const vx = sy*dz-sz*dy, vy = sz*dx-sx*dz, vz = sx*dy-sy*dx
    const side:P3 = [sx,sy,sz], rise:P3 = [vx,vy,vz]
    this.sweep(outline,Array.from({length:cuts+1},(_,i)=>{
      const t = i/cuts
      return {o:[from[0]+dir[0]*l*t,from[1]+dir[1]*l*t,from[2]+dir[2]*l*t] as P3,side,up:rise,k:1+(taper-1)*t}
    }),caps,round)
  }
  tube(from:P3, to:P3, radius:number, sides = 7, taper = 1, cuts = 1) {
    this.member(from,to,ring(radius,sides),{caps:false,round:true,taper,cuts})
  }
  /** A rope, wire or bent pipe through points. */
  pipe(points:readonly P3[], radius:number, sides = 5) {
    const path = points.map((o,i)=>{
      const p = points[Math.max(0,i-1)], q = points[Math.min(points.length-1,i+1)]
      const t:[number,number,number] = [q[0]-p[0],q[1]-p[1],q[2]-p[2]], l = Math.hypot(...t) || 1
      for(let k=0;k<3;k++) t[k] /= l
      const ref:P3 = Math.abs(t[1])<.9 ? [0,1,0] : [1,0,0]
      let side:P3 = [ref[1]*t[2]-ref[2]*t[1],ref[2]*t[0]-ref[0]*t[2],ref[0]*t[1]-ref[1]*t[0]]
      const sl = Math.hypot(...side) || 1
      side = [side[0]/sl,side[1]/sl,side[2]/sl]
      return {o,side:[-side[0],-side[1],-side[2]] as P3,up:[t[1]*side[2]-t[2]*side[1],t[2]*side[0]-t[0]*side[2],t[0]*side[1]-t[1]*side[0]] as P3}
    })
    this.sweep(ring(radius,sides),path,false,true)
  }
  /** Head of a bolt on a face: axis is the way it points. */
  bolt(at:P3, axis:'x'|'y'|'s', way:number, radius = .022, high = .018) {
    const pts:P3[] = [], base:P3[] = []
    for(let i=0;i<6;i++) {
      const t = way*i*Math.PI/3*(axis==='y' ? -1 : 1), u = radius*Math.cos(t), v = radius*Math.sin(t)
      const p = (h:number):P3 => axis==='x' ? [at[0]+way*h,at[1]+u,at[2]+v] : axis==='y' ? [at[0]+u,at[1]+way*h,at[2]+v] : [at[0]+u,at[1]+v,at[2]+way*h]
      pts.push(p(high)); base.push(p(0))
    }
    // Heads read by the light on their rim, so the sides are drawn and the top is one fan.
    this.quad(pts[3],pts[2],pts[1],pts[0]); this.quad(pts[5],pts[4],pts[3],pts[0])
    for(let i=0;i<6;i++) { const j = (i+1)%6; this.quad(base[j],base[i],pts[i],pts[j]) }
  }

  /** A round body about an upright axis: radii at heights, counterclockwise in (r, y) from the foot. */
  lathe(at:P3, outline:readonly P2[], sides = 14, {axis='y' as 'x'|'y'|'s', smooth=true, wrap=undefined as undefined|number} = {}) {
    const {space,shade} = this, m = outline.length, rim = [0]
    for(let j=1;j<m;j++) rim.push(rim[j-1]+Math.hypot(outline[j][0]-outline[j-1][0],outline[j][1]-outline[j-1][1]))
    const widest = Math.max(...outline.map(([r])=>r)), round = wrap ?? 2*Math.PI*widest
    const put = (r:number,h:number,co:number,si:number):P3 => axis==='y' ? [at[0]+r*co,at[1]+h,at[2]+r*si]
      : axis==='x' ? [at[0]+h,at[1]+r*co,at[2]+r*si] : [at[0]+r*co,at[1]+r*si,at[2]+h]
    const add = (j:number,i:number,nr:number,nh:number) => {
      const t = 2*Math.PI*i/sides, co = Math.cos(t), si = Math.sin(t), [r,h] = outline[j], p = put(r,h,co,si)
      space.point(p[0],p[1],p[2],a)
      const q = axis==='y' ? [nr*co,nh,nr*si] : axis==='x' ? [nh,nr*co,nr*si] : [nr*co,nr*si,nh]
      space.turn(q[0],q[1],q[2],p[2],n)
      return this.vertex(a,n.x,n.y,n.z,i/sides*round,rim[j],shade(p[0],p[1],p[2],n.y))
    }
    for(let j=0;j<m-1;j++) {
      const nr = outline[j+1][1]-outline[j][1], nh = -(outline[j+1][0]-outline[j][0]), l = Math.hypot(nr,nh) || 1
      const soft = (k:number) => {
        if(!smooth) return [nr/l,nh/l]
        const p = outline[Math.max(0,k-1)], q = outline[Math.min(m-1,k+1)], x = q[1]-p[1], y = -(q[0]-p[0]), z = Math.hypot(x,y) || 1
        return [x/z,y/z]
      }
      const [r0,h0] = soft(j), [r1,h1] = soft(j+1), start = this.count
      for(let i=0;i<=sides;i++) { add(j,i,r0,h0); add(j+1,i,r1,h1) }
      for(let i=0;i<sides;i++) {
        const p = start+2*i
        if(axis==='y') { this.triangle(p,p+2,p+3); this.triangle(p,p+3,p+1) }
        else { this.triangle(p,p+3,p+2); this.triangle(p,p+1,p+3) }
      }
    }
  }

  /** A sheet of points, smooth, seen from both sides when thin. */
  net(rows:readonly (readonly P3[])[], uv:(i:number,j:number)=>P2, {both=false, tones=undefined as undefined|((i:number,j:number)=>number)} = {}) {
    const h = rows.length, w = rows[0].length, {space} = this
    const pts = rows.map(row=>row.map(p=>space.point(p[0],p[1],p[2],new T.Vector3())))
    for(const way of both ? [1,-1] : [1]) {
      const start = this.count
      for(let i=0;i<h;i++) for(let j=0;j<w;j++) {
        e1.subVectors(pts[i][Math.min(w-1,j+1)],pts[i][Math.max(0,j-1)])
        e2.subVectors(pts[Math.min(h-1,i+1)][j],pts[Math.max(0,i-1)][j])
        n.crossVectors(e1,e2).normalize().multiplyScalar(way)
        const p = rows[i][j], [u,v] = uv(i,j)
        this.vertex(pts[i][j],n.x,n.y,n.z,u,v,this.shade(p[0],p[1],p[2],n.y),tones && Math.round(255*tones(i,j)))
      }
      for(let i=0;i<h-1;i++) for(let j=0;j<w-1;j++) {
        const p = start+i*w+j, q = p+w
        if(way>0) { this.triangle(p,p+1,q+1); this.triangle(p,q+1,q) }
        else { this.triangle(p,q+1,p+1); this.triangle(p,q,q+1) }
      }
    }
  }

  /** A rough stone fitted into a box. */
  stone(at:P3, size:P3, twist = 0) {
    const shape = boulder(Math.floor(this.random()*boulders)), {space,shade} = this, start = this.count
    const co = Math.cos(twist), si = Math.sin(twist)
    for(let i=0;i<shape.position.length;i+=3) {
      const x = shape.position[i]*size[0], y = shape.position[i+1]*size[1], z = shape.position[i+2]*size[2]
      const p:P3 = [at[0]+co*x-si*z,at[1]+y,at[2]+si*x+co*z]
      space.point(p[0],p[1],p[2],a)
      const nx = shape.normal[i]/size[0], ny = shape.normal[i+1]/size[1], nz = shape.normal[i+2]/size[2], l = Math.hypot(nx,ny,nz)
      space.turn((co*nx-si*nz)/l,ny/l,(si*nx+co*nz)/l,p[2],n)
      const steep = Math.abs(n.y)>.7
      this.vertex(a,n.x,n.y,n.z,steep ? p[0] : p[0]+p[2],steep ? p[2] : p[1],shade(p[0],p[1],p[2],n.y)*(.45+.55*Math.min(1,.5+shape.position[i+1])))
    }
    for(let i=0;i<shape.index.length;i+=3) this.triangle(start+shape.index[i],start+shape.index[i+2],start+shape.index[i+1])
  }

  get triangles() { const {far,both,near} = this.parts; return {far:(far.length+both.length)/3, near:(near.length+both.length)/3} }

  geometry() {
    const g = new T.BufferGeometry(), {far,both,near} = this.parts, k = this.count
    const cut = (grow:Grow) => grow.data.slice(0,grow.length)
    g.setAttribute('position',new T.BufferAttribute(cut(this.position),3))
    g.setAttribute('normal',new T.BufferAttribute(cut(this.normal),3))
    g.setAttribute('uv',new T.BufferAttribute(cut(this.decks),2))
    g.setAttribute('silk',new T.BufferAttribute(cut(this.silks),4))
    g.setAttribute('skinUv',new T.BufferAttribute(cut(this.map),2))
    g.setAttribute('skin',new T.BufferAttribute(cut(this.skins),4))
    g.setAttribute('tint',new T.BufferAttribute(cut(this.tints),4,true))
    const index = k<65536 ? new Uint16Array(far.length+both.length+near.length) : new Uint32Array(far.length+both.length+near.length)
    index.set(far.data.subarray(0,far.length))
    index.set(both.data.subarray(0,both.length),far.length)
    index.set(near.data.subarray(0,near.length),far.length+both.length)
    g.setIndex(new T.BufferAttribute(index,1))
    g.computeBoundingSphere()
    // Without close parts there is only one copy, for any distance.
    g.userData.runs = {far:[0,far.length+both.length],near:this.detail ? [far.length,both.length+near.length] : [0,far.length+both.length]}
    return g
  }
}

export const ring = (radius:number, sides:number):P2[] =>
  Array.from({length:sides},(_,i)=>[radius*Math.cos(2*Math.PI*i/sides),radius*Math.sin(2*Math.PI*i/sides)] as const)
export const bar = (w:number,h:number):P2[] => [[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]]
/** Rolled sections as they come from the mill, width by height, centred. */
export function iBeam(w:number,h:number,flange = .055*h+.006,web = .035*h+.005):P2[] {
  const x = w/2, y = h/2, t = web/2
  return [[-x,-y],[x,-y],[x,-y+flange],[t,-y+flange],[t,y-flange],[x,y-flange],[x,y],[-x,y],[-x,y-flange],[-t,y-flange],[-t,-y+flange],[-x,-y+flange]]
}
export function channel(w:number,h:number,t = .016):P2[] {
  const y = h/2
  return [[0,-y],[w,-y],[w,-y+t],[t,-y+t],[t,y-t],[w,y-t],[w,y],[0,y]]
}
export function angle(w:number,h = w,t = .012):P2[] { return [[0,0],[w,0],[w,t],[t,t],[t,h],[0,h]] }

const boulders = 7
const shapes:{ position:Float32Array, normal:Float32Array, index:number[] }[] = []
function boulder(i:number) {
  if(shapes[i]) return shapes[i]
  const random = stream(900+i), g = new T.BoxGeometry(1,1,1,2,2,2), p = g.attributes.position
  // Weld by place, push every corner about, then round the box a little.
  const push = new Map<string,P3>()
  const position = new Float32Array(p.count*3)
  for(let k=0;k<p.count;k++) {
    const x = p.getX(k), y = p.getY(k), z = p.getZ(k), key = [x,y,z].map(v=>v.toFixed(3)).join()
    let q = push.get(key)
    if(!q) {
      const l = Math.hypot(x,y,z), soft = .13, r = .56
      const j = () => (random()-.5)*.20
      q = [x*(1-soft)+soft*r*x/l+j(),y*(1-soft)+soft*r*y/l+j()*.8,z*(1-soft)+soft*r*z/l+j()]
      push.set(key,q)
    }
    position.set(q,3*k)
  }
  g.setAttribute('position',new T.BufferAttribute(position,3))
  const flat = g.toNonIndexed()
  fastNormals(flat)
  // Half way between broken faces and a worn round.
  const fp = flat.attributes.position, fn = flat.attributes.normal, sum = new Map<string,T.Vector3>()
  const name = (k:number) => [fp.getX(k),fp.getY(k),fp.getZ(k)].map(v=>v.toFixed(4)).join()
  for(let k=0;k<fp.count;k++) {
    const key = name(k), v = sum.get(key) ?? new T.Vector3()
    sum.set(key,v.add(n.fromBufferAttribute(fn,k)))
  }
  const normal = new Float32Array(fp.count*3)
  for(let k=0;k<fp.count;k++) n.fromBufferAttribute(fn,k).lerp(e1.copy(sum.get(name(k))!).normalize(),.30).normalize().toArray(normal,3*k)
  return shapes[i] = {position:fp.array as Float32Array,normal,index:Array.from({length:fp.count},(_,k)=>k)}
}

const eye = new T.Vector3()
/** Draws the copy that suits the lens: the close one within reach metres of the construction's nearest corner. */
export function yardMesh(geometry:T.BufferGeometry, material:T.Material, reach = 75) {
  const mesh = new T.Mesh(geometry,material), runs = geometry.userData.runs as { far:[number,number], near:[number,number] }
  const box = new T.Box3().setFromBufferAttribute(geometry.attributes.position as T.BufferAttribute)
  const whole = () => geometry.setDrawRange(0,Infinity)
  mesh.onBeforeRender = (renderer,_scene,camera) => {
    // Mirrors and the paint's cube are small: the plain copy will do there.
    const target = renderer.getRenderTarget()
    const close = !(target && target.width<=640) && box.distanceToPoint(eye.setFromMatrixPosition(camera.matrixWorld))<reach
    geometry.setDrawRange(...(close ? runs.near : runs.far))
  }
  mesh.onAfterRender = whole
  mesh.onBeforeShadow = () => { geometry.setDrawRange(...runs.far) }
  mesh.onAfterShadow = whole
  return mesh
}
