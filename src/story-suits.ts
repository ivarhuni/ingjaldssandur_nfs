import { fastNormals } from './fast-normals'
import * as T from 'three'
import type { StoryId } from './story-book'
import { blue, cream, Figure, gold, ink, red, type Ring, sky } from './story-figure'
import { palette } from './story-aron-head'

export type SuitId = StoryId | 'kubb'
// sleeve colours the collar lining and the raglan seam, leg the trousers,
// stripe the knitted yoke and trim its diamonds.
type Colours = {body:number, sleeve:number, stripe:number, trim:number, badge:number, leg:number}

// Recognisable at a distance by colour blocking, then by the embroidered
// picture in the two-shot. Every panel joins its existing moving surface.
export const suits:Record<SuitId,Colours>={
  sheep:     {body:0x077776,sleeve:cream,   stripe:0x66e7cf,trim:gold,    badge:0xb2203a,leg:0x114854},
  mow:       {body:0x209750,sleeve:0x12594b,stripe:0xccf35b,trim:cream,   badge:0x113e37,leg:0x12594b},
  rake:      {body:blue,    sleeve:blue,    stripe:sky,     trim:gold,    badge:ink,leg:0x11396e},
  bale:      {body:0xffb41f,sleeve:0xa04924,stripe:cream,   trim:0xff662a,badge:0x803324,leg:0xa04924},
  wrap:      {body:0x7b4ed4,sleeve:0x453479,stripe:0xfca2de,trim:0x8bf7ed,badge:0x48296e,leg:0x453479},
  rubbish:   {body:0x0289ad,sleeve:ink,     stripe:cream,   trim:0xff7522,badge:0x143867,leg:0x192239},
  feed:      {body:0x94264a,sleeve:0x581d45,stripe:0xff8976,trim:gold,    badge:cream,leg:0x581d45},
  bonfire:   {body:0x342c87,sleeve:0x643cc7,stripe:0x4ff6ce,trim:gold,    badge:0x171948,leg:0x25275c},
  snowmobile:{body:0x6ec9ee,sleeve:0x16469b,stripe:cream,   trim:0x125ca8,badge:0x143c8c,leg:0x16469b},
  rally:     {body:0xff631f,sleeve:ink,     stripe:cream,   trim:gold,    badge:ink,leg:0x192239},
  kubb:      {body:0x193f73,sleeve:0xf59b1c,stripe:gold,    trim:0x4becd7,badge:0x10384e,leg:0x192f53},
}

// Each chapter's picture, drawn flat around (0, 15) at z 10.32.
function emblem(f:Figure,id:SuitId) {
  const z=10.32
  switch(id) {
    case 'sheep':
      f.oval(gold,0,19,z,1.3,1.5,.35,0,8)
      f.oval(cream,0,11,z,1.45,1.42,.32,0,8)
      f.patch(gold,z+.1,[-5,12],[-3.6,14],[-3,17],[-1.5,18.5],[1.5,18.5],[3,17],[3.6,14],[5,12])
      f.patch(cream,z+.2,[-2.6,14],[-2.1,16.7],[-1,17.2],[-1.5,14])
      break
    case 'mow':
      f.patch(0xc4fa51,z,[-1,9],[-.8,13],[-4.6,15],[-5,18],[-2,17],[-.5,15],[1,18],[4.8,19],[4.3,15],[1,13],[1,9])
      f.patch(cream,z+.1,[0,14],[4,18],[1.5,14.5])
      break
    case 'rake':
      f.patch(gold,z,[-1,20],[5,20],[1,16],[4,16],[-3.5,9.5],[-1.5,14],[-4.5,14])
      break
    case 'bale':
      f.line(gold,.88,[.3,15,z],[1,16,z],[-1.7,16,z],[-2,14,z],[1,12.5,z],
        [3.6,15,z],[1,19,z],[-3.5,18,z],[-5,14,z],[-2,10.7,z],[3,10.7,z])
      break
    case 'wrap':
      f.patch(0xff94d3,z,[-4,11],[4,11],[4,16],[4.7,16],[4.7,17.5],[-4.7,17.5],[-4.7,16],[-4,16])
      f.patch(cream,z+.1,[-1,11],[1,11],[1,17.5],[3.5,19],[1.7,20.3],[0,18.5],[-1.7,20.3],[-3.5,19],[-1,17.5])
      break
    case 'rubbish':
      f.oval(cream,-1,15,z,4,4.65,.38,-.22,12)
      f.oval(ink,-.2,16.8,z+.36,1.1,1.35,.24,0,8)
      f.patch(0xff7729,z+.5,[1,16.5],[3.6,16],[5.8,13.7],[1,13])
      f.patch(gold,z+.6,[1,16.5],[2,16.25],[2.5,13.2],[1,13])
      break
    case 'feed':
      f.patch(0xd82442,z,[0,10],[-5,15],[-5,17.5],[-3,19.3],[-1.5,19],[0,17.5],[1.5,19],[3,19.3],[5,17.5],[5,15])
      break
    case 'bonfire':
      f.patch(gold,z,[-3,12],[-3,18],[4,20],[4,14],[2.6,14],[2.6,17.6],[-1.6,16.3],[-1.6,12])
      for(const s of [-1,1])f.oval(gold,s*2.8-.5,12.8+s,z+.1,2,1.6,.35,.4,10)
      break
    case 'snowmobile':
      for(let i=0;i<6;i++) {
        const a=i*Math.PI/3, c=Math.cos(a),s=Math.sin(a)
        const p=(x:number,y:number):[number,number]=>[x*c+y*s,15+y*c-x*s]
        f.patch(cream,z,...[p(-.7,0),p(-.7,2.5),p(-2,3.5),p(-1.5,4.5),p(-.7,4),p(-.7,6),
          p(.7,6),p(.7,4),p(1.5,4.5),p(2,3.5),p(.7,2.5),p(.7,0)])
      }
      break
    case 'rally':
      for(let i=-2;i<2;i++)for(let j=-2;j<2;j++)if((i+j)%2===0) {
        const x=2.35*i,y=15+2.35*j
        f.patch(cream,z,[x,y],[x+2.35,y],[x+2.35,y+2.35],[x,y+2.35])
      }
      break
    case 'kubb':
      f.patch(gold,z,[-4,11],[-5,18],[-2,16],[0,20.5],[2,16],[5,18],[4,11])
      f.patch(red,z+.1,[-1.4,14],[0,15.8],[1.4,14],[0,12.2])
      break
  }
}

// Brekkugallinn: a zip jacket with a knitted yoke, work trousers and wellies.
// The jacket in torso-local centimetres: full chest, trim waist and shoulders
// that slope only a little from the collar to the sleeves.
export const jacketRings:Ring[]=[[-3.5,12.4,8],[0,12.6,8.1],[8,11.6,7.4],[17,12.6,8],[25,14,8.7],[30.5,14.2,8.2],[33,12.6,7.2],[34.4,10,6.5],[35.2,7.4,6]]
const sides=16

// The segment of a loft that holds a height. Above the last ring it is the
// top segment, below the first the bottom one.
function rowAt(rings:readonly Ring[],y:number) {
  const above=rings.findIndex(r=>r[0]>y)
  return above<0?rings.length-1:Math.max(1,above)
}
// A point on the faceted cloth of a loft at an angle from the front, lifted
// along the smooth cross-section normal.
function clothAt(rings:readonly Ring[],angle:number,y:number,lift:number,sides=16) {
  const row=rowAt(rings,y), [a,w0,d0,z0=0]=rings[row-1], [b,w1,d1,z1=0]=rings[row]
  const k=(y-a)/(b-a), rx=w0+(w1-w0)*k, rz=d0+(d1-d0)*k, z=z0+(z1-z0)*k
  const step=2*Math.PI/sides, i=Math.floor(angle/step), t=angle/step-i
  const xa=rx*Math.sin(i*step), za=rz*Math.cos(i*step), xb=rx*Math.sin((i+1)*step), zb=rz*Math.cos((i+1)*step)
  const x=xa+(xb-xa)*t, d=za+(zb-za)*t
  const normal=new T.Vector3(x/(rx*rx),0,d/(rz*rz)).normalize()
  return new T.Vector3(x,y,z+d).addScaledVector(normal,lift)
}
// The same by x on the front of the jacket. The patch follows the cloth
// instead of standing off it.
export function chestAt(x:number,y:number,lift:number,rings:readonly Ring[]=jacketRings) {
  const row=rowAt(rings,y), [a,w0]=rings[row-1], [b,w1]=rings[row], rx=w0+(w1-w0)*(y-a)/(b-a)
  const step=2*Math.PI/sides, i=Math.floor(Math.asin(T.MathUtils.clamp(x/rx,-1,1))/step)
  const xa=rx*Math.sin(i*step), xb=rx*Math.sin((i+1)*step)
  return clothAt(rings,(i+(x-xa)/(xb-xa))*step,y,lift)
}

// Rounded-square rings around the patch centre. Each ring is [size, lift].
// The jacket patch sits on his left chest, under the yoke.
export const patchCentre:readonly [x:number,y:number]=[5.4,19.8]
const patchSegments=24, patchScale=.583
function squircle(rings:[size:number,lift:number][],centre:boolean) {
  const position:number[]=[], index:number[]=[]
  if(centre)position.push(...chestAt(patchCentre[0],patchCentre[1],rings[0][1]).toArray())
  for(const [size,lift] of rings)for(let k=0;k<patchSegments;k++) {
    const f=2*Math.PI*k/patchSegments, c=Math.cos(f), s=Math.sin(f)
    const r=size/Math.pow(c**4+s**4,.25)
    position.push(...chestAt(patchCentre[0]+r*c,patchCentre[1]+r*s,lift).toArray())
  }
  const first=centre?1:0
  if(centre)for(let k=0;k<patchSegments;k++)index.push(0,1+k,1+(k+1)%patchSegments)
  for(let j=0;j+1<rings.length;j++)for(let k=0;k<patchSegments;k++) {
    const a=first+j*patchSegments+k, b=first+j*patchSegments+(k+1)%patchSegments
    index.push(a,b,b+patchSegments,a,b+patchSegments,a+patchSegments)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setIndex(index)
  fastNormals(g)
  return g
}

// Split large flat triangles so the picture can bend with the chest.
function refine(shape:T.BufferGeometry,edge:number) {
  const source=shape.index?shape.toNonIndexed():shape, p=source.attributes.position
  let triangles:T.Vector3[][]=[]
  for(let i=0;i<p.count;i+=3)triangles.push([0,1,2].map(j=>new T.Vector3().fromBufferAttribute(p,i+j)))
  const out:number[]=[]
  while(triangles.length) {
    const next:T.Vector3[][]=[]
    for(const [a,b,c] of triangles) {
      if(Math.max(a.distanceTo(b),b.distanceTo(c),c.distanceTo(a))<=edge) {
        out.push(...a.toArray(),...b.toArray(),...c.toArray())
        continue
      }
      const ab=a.clone().lerp(b,.5), bc=b.clone().lerp(c,.5), ca=c.clone().lerp(a,.5)
      next.push([a,ab,ca],[ab,b,bc],[ca,bc,c],[ab,bc,ca])
    }
    triangles=next
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(out,3))
  return g
}

class Sketch extends Figure {
  readonly drawn:[tint:number,shape:T.BufferGeometry][]=[]
  override add(tint:number,shape:T.BufferGeometry) {
    this.drawn.push([tint,shape])
    return shape
  }
}

// A rounded-square patch: a rim in the trim colour, a plate in the badge
// colour and the chapter's picture, bent to the chest. The rim face stands
// .55 cm proud of the cloth all the way across.
export function chestPatch(id:SuitId) {
  const face=squircle([[3.5,.55],[4.2,.55]],false)
  const skirt=squircle([[4.2,.55],[4.55,-.45]],false)
  const plate=squircle([1.28,2.57,3.5,3.82].map(size=>[size,.62]),true)
  const sketch=new Sketch(new T.MeshBasicMaterial())
  emblem(sketch,id)
  const picture=sketch.drawn.map(([tint,shape]):[number,T.BufferGeometry]=>{
    const bent=refine(shape,2), p=bent.attributes.position
    for(let i=0;i<p.count;i++) {
      const x=patchCentre[0]+.93*patchScale*p.getX(i), y=patchCentre[1]+.93*patchScale*(p.getY(i)-15)
      p.setXYZ(i,...chestAt(x,y,.72+.7*(p.getZ(i)-10.32)).toArray())
    }
    fastNormals(bent)
    return [tint,bent]
  })
  return {face,skirt,plate,picture}
}

// A grid of cloth between two edges, for the open collar and the throat.
function cloth(W:number,H:number,at:(i:number,j:number)=>T.Vector3) {
  const position:number[]=[], index:number[]=[]
  for(let j=0;j<=H;j++)for(let i=0;i<=W;i++)position.push(...at(i,j).toArray())
  for(let j=0;j<H;j++)for(let i=0;i<W;i++) {
    const a=j*(W+1)+i, b=a+W+1
    index.push(a,a+1,b,b,a+1,b+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setIndex(index)
  fastNormals(g)
  return g
}
const mix=(a:number,b:number,t:number)=>new T.Color(a).lerp(new T.Color(b),t).getHex()
const worn=(rings:readonly Ring[],lift:number,...heights:number[]):Ring[]=>heights.map(y=>{
  const row=rowAt(rings,y), [a,w0,d0,z0=0]=rings[row-1], [b,w1,d1,z1=0]=rings[row], k=(y-a)/(b-a)
  return [y,w0+(w1-w0)*k+lift,d0+(d1-d0)*k+lift,z0+(z1-z0)*k]
})

// The yoke is knitted like a lopapeysa: a band round the chest and shoulders
// with a row of diamonds between two dark rounds.
const yoke=[25.4,31] as const
function diamonds(f:Figure,tint:number,count:number,middle:number,tall:number,at:(angle:number,y:number)=>T.Vector3) {
  const position:number[]=[]
  for(let i=0;i<count;i++) {
    const a=2*Math.PI*i/count, half=.42*2*Math.PI/count
    const p=[[0,0],[half,0],[0,tall],[-half,0],[0,-tall]].map(([u,v])=>at(a+u,middle+v))
    for(const [j,k] of [[1,2],[2,3],[3,4],[4,1]])position.push(...p[0].toArray(),...p[j].toArray(),...p[k].toArray())
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  fastNormals(g)
  f.add(tint,g)
}

export function racingJacket(f:Figure,id:SuitId) {
  const {body,sleeve,trim,stripe,badge}=suits[id]
  f.loft(body,jacketRings,0,sides)
  f.loft(ink,[[-4,12.9,8.5,0],[-3.6,13,8.6,0],...worn(jacketRings,.45,-.9)],0,sides)
  // The yoke, its two dark rounds and the diamonds.
  f.loft(stripe,worn(jacketRings,.12,yoke[0],28,30.5,yoke[1]),0,sides)
  for(const y of yoke)f.loft(ink,worn(jacketRings,.2,y-.25,y+.25),0,sides)
  diamonds(f,trim,14,28.2,1.8,(angle,y)=>clothAt(jacketRings,angle,y,.36))
  // The zip runs from the hem to the collar, with a ring pull.
  f.line(ink,.3,...[-3.4,4,12,20,27,31.2].map(y=>clothAt(jacketRings,0,y,.2).toArray()))
  f.add(trim,new T.TorusGeometry(.75,.24,5,12).translate(0,30.6,clothAt(jacketRings,0,30.6,.75).z))
  // A standing collar, open at the throat over a T-shirt, never a white one.
  const shirt=mix(body,ink,.55)
  f.loft(shirt,[[33.4,6.4,6,-.2],[35.6,5.6,5.4,-.5]],0,14)
  f.add(shirt,cloth(4,3,(i,j)=>clothAt(jacketRings,(.04+.11*j)*(i/2-1)+(i<2?2*Math.PI:0),[31.2,33,34.4,35.15][j],.16)))
  const fleece=id==='sheep'||id==='feed', gap=.34
  const stand=(out:number,top:number)=>cloth(20,2,(i,j)=>{
    const a=gap+(2*Math.PI-2*gap)*i/20, back=.5-.5*Math.cos(a), t=j/2
    const y=T.MathUtils.lerp(34.1,top-.9*(1-back)**2,t)
    return new T.Vector3((T.MathUtils.lerp(6.9,6.75,t)+out)*Math.sin(a),y,(T.MathUtils.lerp(5.5,5.85,t)+out)*Math.cos(a)-.3*t)
  })
  f.add(ink,stand(.2,37.5))
  f.add(fleece?cream:sleeve,stand(fleece?-.15:-.1,fleece?38.1:37.65))
  if(fleece)f.add(cream,cloth(20,2,(i,j)=>{
    // Fleece rolls over the edge of the collar.
    const a=gap+(2*Math.PI-2*gap)*i/20, back=.5-.5*Math.cos(a), b=Math.PI*j/2
    return new T.Vector3((6.75+.55*Math.cos(b))*Math.sin(a),37.4-.9*(1-back)**2+.75*Math.sin(b),(6.05+.55*Math.cos(b))*Math.cos(a)-.3)
  }))
  else if(id==='snowmobile'||id==='bonfire')f.loft(stripe,[[34.6,6.1,5.9,-.4],[35.6,6.5,6.2,-.4],[36.5,5.8,5.6,-.5]],0,14)
  // The neck runs up inside the skull, and his jaw throws a shade on the top of it.
  const neck=f.of('skin',()=>f.loft(palette.skin,[[34,5.45,5.1,-.6],[36.4,5.2,4.85,-.6],[38.4,5.1,4.7,-.6],[40.4,5.1,4.65,-.6],[45,4.9,4.5,-.6]],0,16))
  const rise=neck.attributes.position, tone=neck.attributes.color
  for(let i=0;i<rise.count;i++) {
    const c=new T.Color(mix(palette.skin,palette.skinShade,.15+.6*T.MathUtils.smoothstep(rise.getY(i),35.8,39)))
    tone.setXYZ(i,c.r,c.g,c.b)
  }
  const {face,skirt,plate,picture}=chestPatch(id)
  f.add(trim,face)
  f.add(trim,skirt)
  f.add(badge,plate)
  for(const [tint,shape] of picture)f.add(tint,shape)
}

// One sleeve in the jacket's own colour. The yoke runs on over the cap of the
// shoulder, a raglan seam closes it, and the cuff is a dark rib.
export function kidSleeve(f:Figure,id:SuitId,part:'upper'|'lower') {
  const {body,sleeve,stripe,trim}=suits[id]
  if(part==='lower') {
    f.loft(body,[[-15.2,2.65,2.6],[-11,3,3],[-3.8,3.35,3.4],[0,3.1,3.15]],0,12)
    f.loft(ink,[[-15.5,2.8,2.75],[-14.2,3.05,3],[-12.9,2.95,2.95]],0,12)
    return
  }
  const cap:Ring[]=[[-17.2,3.2,3.2],[-12,3.4,3.45],[-7,3.7,3.75],[-4.6,3.95,3.95],[0,4.1,4.1],[1.6,3.8,3.8],[2.9,2.95,2.95],[3.75,1.7,1.7],[4.05,.3,.3]]
  f.loft(body,cap,0,12)
  f.oval(body,0,-17.2,0,3.2,3.3,3.2,0,12)
  f.loft(stripe,worn(cap,.14,-3.6,-1,.9),0,12)
  f.loft(ink,worn(cap,.22,-3.85,-3.35),0,12)
  f.loft(sleeve,worn(cap,.1,.8,1.2),0,12)
  diamonds(f,trim,8,-1.4,1.6,(angle,y)=>clothAt(cap,angle,y,.42,12))
}

// Work trousers tucked into wellies. The legs part from the hips to the stance.
const leg:Ring[]=[[16,4.4,4.6],[21,4.9,5.2],[28,5,5.5,.9],[32,4.8,5.2,.5],[42,5.8,6.1],[47.6,5.2,5.8]]
export const stance=8.6
export function trousersAndWellies(f:Figure,id:SuitId,s:number) {
  const {leg:tint,trim}=suits[id]
  const across=(y:number)=>s*(stance-2.4*T.MathUtils.smoothstep(y,22,50))
  const seat=(g:T.BufferGeometry)=>{
    const p=g.attributes.position
    for(let i=0;i<p.count;i++)p.setX(i,p.getX(i)+across(p.getY(i)))
    fastNormals(g)
  }
  seat(f.loft(tint,leg,0,sides))
  // The cloth blouses over the top of the boot.
  seat(f.loft(tint,[[19.4,4.9,5.3],[20.6,5.7,6],[22.4,5.2,5.5,.2]],0,sides))
  f.line(trim,.4,...[22.4,28,36,43,46.8].map((y):[number,number,number]=>{
    const p=clothAt(leg,s*Math.PI/2,y,-.12)
    return [p.x+across(y),p.y,p.z]
  }))
  // The wellies turn out a little.
  const w=4.4, len=9.8, toe=3.5
  const boot=(tint:number,rings:Ring[])=>f.loft(tint,rings,0,sides)
    .rotateY(s*.122).translate(s*stance,0,0)
  boot(0x101b26,[[0,w*.95,len-.4,toe],[.6,w,len,toe],[2.4,w,len,toe]])
  const rubber=(...a:Parameters<typeof boot>)=>f.of('wet',()=>boot(...a))
  rubber(ink,[[2.2,w,len,toe],[4.4,w,len*.98,toe],[6.4,w*.96,len*.86,toe-1],[8.6,w*.92,w*1.35,.6],[11,w*.93,w*1.12,0],[18.6,5.1,5.4],[19.9,5.25,5.6]])
  boot(trim,[[18.4,5.3,5.6],[20,5.45,5.8]])
  boot(cream,[[1.8,w+.14,len+.12,toe],[2.8,w+.14,len+.12,toe]])
}
