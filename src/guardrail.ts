import { fastNormals } from './fast-normals'
import * as T from 'three'
import { galvanized, type ValleySky } from './galvanized'
import type { Frame } from './road'
import type { RoadLights } from './road-reflections'
import type { SkyLight } from './sky'
import type { terrainFor } from './terrain-height'

// Offset outwards from the barrier centre, height, unrolled texture row,
// brightness of the fold above. The two returns carry light on the rear face.
const folds = [
  [.038,.381,1,.64], [.024,.348,4,.60], [-.078,.388,12,.80],
  [-.103,.403,16,1.03], [-.103,.438,26,1.08], [-.086,.454,30,.94],
  [.019,.504,46,.63], [.026,.526,53,.62], [-.088,.582,70,.78],
  [-.105,.599,74,1.02], [-.105,.635,84,1.13], [-.084,.651,88,1.20],
  [.023,.682,97,.91], [.041,.647,99,.7],
] as const

class Section {
  private positions:number[]=[]
  private uv:number[]=[]
  private tint:number[]=[]
  private reflector:number[]=[]
  private indices:number[]=[]
  private shade=new T.Color()

  face(a:T.Vector3,b:T.Vector3,c:T.Vector3,d:T.Vector3,
        hex:number,gain=1,v0=105,v1=121,span=.1,tag=false,foot=false) {
    const base=this.positions.length/3
    this.shade.setHex(hex).multiplyScalar(gain)
    for(const p of [a,b,c,d]) {
      this.positions.push(p.x,p.y,p.z)
      const weight=foot && (p===a || p===d) ? .27 : 1
      this.tint.push(this.shade.r*weight,this.shade.g*weight,this.shade.b*weight)
      this.reflector.push(tag?1:0)
    }
    if (foot) this.uv.push(.25,v0/128,.56,v0/128,.56,v1/128,.25,v1/128)
    else this.uv.push(0,v0/128,0,v1/128,span,v1/128,span,v0/128)
    this.indices.push(base,base+1,base+2,base,base+2,base+3)
  }

  geometry() {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setAttribute('color',new T.Float32BufferAttribute(this.tint,3))
    g.setAttribute('reflector',new T.Uint8BufferAttribute(this.reflector,1))
    g.setIndex(this.indices)
    fastNormals(g)
    return g
  }
}

type Land=ReturnType<typeof terrainFor>

function buried(f:Frame,x:number,land:Land) {
  const p=f.point(x,0)
  // Keep the open end below both the outer road skirt and the ground,
  // including on the outside of a bend where the ground drops away.
  return Math.min(-.98,land.height(p.x,p.z)-p.y-.82)
}

function post(section:Section,f:Frame,x:number,side:number,land:Land) {
  // Open back, web and two small folded lips. Seat the foot at the lowest
  // corner so the channel cannot hover over a change of grade.
  const profile=[[.141,.044],[.184,.071],[.023,.071],[.023,-.071],[.184,-.071],[.141,-.044]]
  const shades=[0x9daab2,0x728392,0x566472,0x84939f,0xb9c3c7]
  const top=profile.map(([u,z])=>f.point(x+side*u,.65,z))
  let base=top[0].y-1.01
  for(const p of top) base=Math.min(base,land.height(p.x,p.z)-.09)
  const foot=top.map(p=>p.clone().setY(base))
  for(let i=0;i<top.length-1;i++) {
    section.face(foot[i],top[i],top[i+1],foot[i+1],shades[i],1,104,124,.043,false,true)
  }
}

function reflector(section:Section,f:Frame,x:number,side:number) {
  // A two-sided return on the joint tilts the orange face into the turn.
  const p=(u:number,y:number,z:number)=>f.point(x+side*u,y,z)
  const face=(u:number,z:number,v:number,w:number,y:number,h:number,color:number,tag=false)=>{
    section.face(p(u,y,z),p(u,y+h,z),p(v,y+h,w),p(v,y,w),color,1,106,122,.057,tag)
  }
  // A recessed strap sits at the central crease. Keep the wings clear
  // of both lips so no orange film can be seen through the rear face.
  section.face(p(-.125,.507,.063),p(-.125,.527,.063),p(.025,.527,.063),p(.025,.507,.063),0x516272)
  face(-.103,.14,-.176,.058,.464,.112,0x384a57)
  face(-.176,.058,-.176,-.092,.464,.112,0x4b575d)
  face(-.176,-.092,-.103,-.14,.464,.112,0x4e5c65)
  face(-.103,-.14,-.103,.14,.464,.112,0x64727d)
  section.face(p(-.103,.576,.14),p(-.176,.576,.058),p(-.176,.576,-.092),p(-.103,.576,-.14),0xbac3cd)
  face(-.108,.139,-.174,.065,.475,.09,0xff520b,true)
  face(-.179,.046,-.179,-.081,.475,.09,0xff4209,true)
  face(-.171,-.099,-.109,-.14,.475,.09,0xe6ede5,true)
}

export class Guardrails {
  private cells = new Map<number,Section>()
  constructor(private land:Land) {}

  add(row:Frame,next:Frame,x:number,side:number,index:number,
      start:boolean,end:boolean,onBridge:boolean) {
    if (!start&&!end) return
    const origin=row.point(x,0)
    const key=Math.floor(origin.x/560)+65536*Math.floor(origin.z/560)
    let section=this.cells.get(key)
    if (!section) this.cells.set(key,section=new Section())
    const left=start?0:buried(row,x,this.land)
    const right=end?0:buried(next,x,this.land)
    // Share the exact cross section at a join, even on a graded switchback.
    const a=folds.map(([u,y])=>row.point(x+side*u,y+left))
    const b=folds.map(([u,y])=>next.point(x+side*u,y+right))
    const wear=.87+.087*Math.cos(index*1.37+side)
    for(let i=0;i<folds.length-1;i++) {
      section.face(a[i],a[i+1],b[i+1],b[i],0xb1bfcb,folds[i][3]*wear,folds[i][2],folds[i+1][2],1)
    }
    if(start) {
      // The parapet has its own posts anchored in the deck.
      if(!onBridge) post(section,row,x,side,this.land)
      if(index%2===0) reflector(section,row,x,side)
    }
  }

  finish(root:T.Group,light:SkyLight,lights?:RoadLights,sky?:ValleySky) {
    if(!this.cells.size) return
    const metal=galvanized(light,lights,sky)
    for(const section of this.cells.values()) {
      const mesh=new T.Mesh(section.geometry(),metal)
      mesh.name='Corrugated barrier'
      root.add(mesh)
    }
  }
}
