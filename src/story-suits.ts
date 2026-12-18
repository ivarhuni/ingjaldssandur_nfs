import * as T from 'three'
import type { StoryId } from './story-book'
import { blue, cream, Figure, gold, ink, red, type Ring, sky } from './story-figure'
import { palette } from './story-aron-head'

export type SuitId = StoryId | 'kubb'
type Colours = {body:number, sleeve:number, stripe:number, trim:number, badge:number}

// Recognisable at a distance by colour blocking, then by the embroidered
// picture in the two-shot. Every panel joins its existing moving surface.
export const suits:Record<SuitId,Colours>={
  sheep:     {body:0x077776,sleeve:cream,   stripe:0x66e7cf,trim:gold,    badge:0xb2203a},
  mow:       {body:0x209750,sleeve:0x12594b,stripe:0xccf35b,trim:cream,   badge:0x113e37},
  rake:      {body:blue,    sleeve:blue,    stripe:sky,     trim:gold,    badge:ink},
  bale:      {body:0xffb41f,sleeve:0xa04924,stripe:cream,   trim:0xff662a,badge:0x803324},
  wrap:      {body:0x7b4ed4,sleeve:0x453479,stripe:0xfca2de,trim:0x8bf7ed,badge:0x48296e},
  rubbish:   {body:0x0289ad,sleeve:ink,     stripe:cream,   trim:0xff7522,badge:0x143867},
  feed:      {body:0x94264a,sleeve:0x581d45,stripe:0xff8976,trim:gold,    badge:cream},
  bonfire:   {body:0x342c87,sleeve:0x643cc7,stripe:0x4ff6ce,trim:gold,    badge:0x171948},
  snowmobile:{body:0x6ec9ee,sleeve:0x16469b,stripe:cream,   trim:0x125ca8,badge:0x143c8c},
  rally:     {body:0xff631f,sleeve:ink,     stripe:cream,   trim:gold,    badge:ink},
  kubb:      {body:0x193f73,sleeve:0xf59b1c,stripe:gold,    trim:0x4becd7,badge:0x10384e},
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

// The one-piece overall, in torso-local centimetres: a longer, slimmer
// school-age torso with the shoulders 30 cm above the hip joints.
export const overallRings:Ring[]=[[-5,12.6,8],[0,13.2,8.3],[9,12.5,7.9],[19,13.3,8.4],[26,14.2,8.7],[30.5,14.3,8.4],[33.5,12.6,7.6],[35.4,8.6,6]]
const sides=16

// A point on the faceted front of the overall, lifted along the smooth
// cross-section normal. The patch follows the cloth instead of standing off it.
function chestAt(x:number,y:number,lift:number) {
  const row=Math.min(overallRings.length-1,Math.max(1,overallRings.findIndex(r=>r[0]>y)))
  const [a,w0,d0]=overallRings[row-1], [b,w1,d1]=overallRings[row]
  const k=(y-a)/(b-a), rx=w0+(w1-w0)*k, rz=d0+(d1-d0)*k
  const step=2*Math.PI/sides, angle=Math.asin(T.MathUtils.clamp(x/rx,-1,1))
  const i=Math.floor(angle/step)
  const [xa,za]=[rx*Math.sin(i*step),rz*Math.cos(i*step)], [xb,zb]=[rx*Math.sin((i+1)*step),rz*Math.cos((i+1)*step)]
  const z=za+(zb-za)*(x-xa)/(xb-xa)
  const normal=new T.Vector3(x/(rx*rx),0,z/(rz*rz)).normalize()
  return new T.Vector3(x,y,z).addScaledVector(normal,lift)
}

// Rounded-square rings around the patch centre. Each ring is [size, lift].
export const patchCentre=19.5
const patchSegments=40
function squircle(rings:[size:number,lift:number][],centre:boolean) {
  const position:number[]=[], index:number[]=[]
  if(centre)position.push(...chestAt(0,patchCentre,rings[0][1]).toArray())
  for(const [size,lift] of rings)for(let k=0;k<patchSegments;k++) {
    const f=2*Math.PI*k/patchSegments, c=Math.cos(f), s=Math.sin(f)
    const r=size/Math.pow(c**4+s**4,.25)
    position.push(...chestAt(r*c,patchCentre+r*s,lift).toArray())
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
  g.computeVertexNormals()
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
  const face=squircle([[6,.55],[7.2,.55]],false)
  const skirt=squircle([[7.2,.55],[7.75,-.45]],false)
  const plate=squircle([1.1,2.2,3.3,4.4,5.5,6,6.55].map(size=>[size,.62]),true)
  const sketch=new Sketch(new T.MeshBasicMaterial())
  emblem(sketch,id)
  const picture=sketch.drawn.map(([tint,shape]):[number,T.BufferGeometry]=>{
    const bent=refine(shape,1), p=bent.attributes.position
    for(let i=0;i<p.count;i++) {
      const x=.93*p.getX(i), y=patchCentre+.93*(p.getY(i)-15)
      p.setXYZ(i,...chestAt(x,y,.72+p.getZ(i)-10.32).toArray())
    }
    bent.computeVertexNormals()
    return [tint,bent]
  })
  return {face,skirt,plate,picture}
}

export function racingJacket(f:Figure,id:SuitId) {
  const {body,trim,stripe,badge}=suits[id]
  f.loft(body,overallRings,0,sides)
  f.loft(ink,[[.5,13.4,8.5],[4.5,13.1,8.35]])
  f.oval(trim,0,2.5,8.55,2.5,1.7,.52)
  // A low collar that stays clear of the chin, a short neck and a ring pull.
  f.loft(ink,[[31.5,11.2,8.3],[33.6,10.4,7.8],[35.4,9.2,7],[36.8,7.9,6.2]])
  // The neck sits a little in the shade of his chin.
  const neck=new T.Color(palette.skin).lerp(new T.Color(palette.skinShade),.3).getHex()
  f.loft(neck,[[35.4,5.3,4.8,-.3],[37.6,5,4.55,-.3],[40.2,5.1,4.6,-.3]],0,14)
  f.add(trim,new T.TorusGeometry(.8,.26,6,14).translate(0,30.3,9))
  if(id==='sheep'||id==='feed'){
    for(let i=-3;i<=3;i++)f.oval(cream,i*3.1,32+.2*i*i,8.1-.4*i*i,2.4,2,2,0,8)
  }else if(id==='snowmobile'||id==='bonfire'){
    f.loft(stripe,[[31.6,11.5,8.45],[33.3,10.6,8]])
    f.loft(trim,[[5,13.05,8.35],[6.7,12.95,8.25]])
  }
  const {face,skirt,plate,picture}=chestPatch(id)
  f.add(trim,face)
  f.add(trim,skirt)
  f.add(badge,plate)
  for(const [tint,shape] of picture)f.add(tint,shape)
}
