import * as T from 'three'
import type { Arms } from './arms'
import { Bench } from './bench'
import type { Windscreen } from './glass'
import type { Holder } from './holder'
import { opened } from './house'
import type { Instruments } from './dials'
import type { CentreScreen } from './instruments'
import type { RearView } from './mirror'
import type { Alive } from './motion'
import type { Seat } from './road'
import type { Reading } from './signals'
import { sheepBody, sheepHead } from './road'

// What every machine hands over so that one driver's view can serve them all:
// a road car, a tractor and a motorcycle each build their own.

export interface Interior {
  bench:Bench
  seat:Seat
  /** The rake of the steering: its Z axis is what the wheel or the bars turn about. */
  column:T.Matrix4
  /** Turns with the steering. */
  wheel:T.Object3D
  /** Full lock as the driver sees it, crawling and flat out, in radians. */
  lock:readonly [slow:number, fast:number]
  arms:Arms
  /** Where the right hand goes to change up. */
  lever:T.Matrix4
  cluster:Instruments
  screen?:CentreScreen
  /** Turns the map into the camera behind while something comes from there. */
  /** anew: the driver has just sat down, nothing is left of an earlier warning. */
  warn?(dt:number, r:Reading, anew:boolean):void
  /** What the driver holds stands here. */
  holder?:Holder
  windscreen?:Windscreen
  rear?:RearView
  /** What swings, nods and is pulled. */
  alive:readonly Alive[]
  /** How far down the driver looks, and how wide. */
  pitch:number
  fov:number
  body:Body
}

/** Parts of the painted machine that make room while the driver looks out. */
export class Body {
  private readonly hidden:{part:T.Object3D, was:boolean}[]=[]
  private readonly swaps:{mesh:T.Mesh, whole:T.BufferGeometry, open:T.BufferGeometry}[]=[]

  constructor(readonly shell:T.Object3D) {}

  hide(part:T.Object3D|undefined) { if (part) this.hidden.push({part,was:part.visible}) }

  /** Take out the triangles in a zone, given in the shell's own frame. */
  clear(zone:(name:string)=>((x:number,y:number,z:number)=>boolean)|undefined, any:boolean) {
    const {shell}=this, inside=new T.Matrix4(), local=new T.Matrix4()
    shell.updateMatrixWorld(true)
    inside.copy(shell.matrixWorld).invert()
    shell.traverse(o=>{
      if (!(o instanceof T.Mesh) || o instanceof T.InstancedMesh || this.hidden.some(h=>h.part===o)) return
      const gone=zone((o.material as T.Material).name)
      if (!gone) return
      const open=opened(o,local.multiplyMatrices(inside,o.matrixWorld),gone,any)
      if (open===null) this.hide(o)
      else if (open) this.swaps.push({mesh:o,whole:o.geometry,open})
    })
  }

  /** Lower whatever stands in a zone until the driver looks over it at the given slope. */
  sink(names:RegExp, zone:(x:number,y:number,z:number)=>boolean, eye:T.Vector3, slope:number) {
    const {shell}=this, inside=new T.Matrix4(), local=new T.Matrix4(), p=new T.Vector3(), found:{mesh:T.Mesh, frame:T.Matrix4, ids:number[]}[]=[]
    let drop=0
    shell.updateMatrixWorld(true)
    inside.copy(shell.matrixWorld).invert()
    shell.traverse(o=>{
      if (!(o instanceof T.Mesh) || o instanceof T.InstancedMesh || !names.test((o.material as T.Material).name)) return
      const frame=local.multiplyMatrices(inside,o.matrixWorld).clone(), at=o.geometry.attributes.position, ids:number[]=[]
      for (let i=0;i<at.count;i++) {
        p.fromBufferAttribute(at,i).applyMatrix4(frame)
        if (!zone(p.x,p.y,p.z)) continue
        ids.push(i)
        drop=Math.max(drop,p.y-eye.y+slope*(eye.z-p.z))
      }
      if (ids.length) found.push({mesh:o,frame,ids})
    })
    if (drop<=0) return
    for (const {mesh,frame,ids} of found) {
      const swap=this.swaps.find(s=>s.mesh===mesh), from=swap?.open ?? mesh.geometry, at=from.attributes.position.clone(), back=frame.clone().invert()
      for (const i of ids) {
        p.fromBufferAttribute(at,i).applyMatrix4(frame)
        p.y-=drop
        p.applyMatrix4(back)
        at.setXYZ(i,p.x,p.y,p.z)
      }
      const open=swap ? swap.open : new T.BufferGeometry()
      if (!swap) {
        open.setIndex(from.index)
        for (const [name,value] of Object.entries(from.attributes)) open.setAttribute(name,value)
        open.boundingSphere=from.boundingSphere; open.boundingBox=from.boundingBox
        for (const g of from.groups) open.addGroup(g.start,g.count,g.materialIndex)
        this.swaps.push({mesh,whole:mesh.geometry,open})
      }
      open.setAttribute('position',at)
    }
  }

  make(room:boolean) {
    for (const h of this.hidden) {
      if (room) h.was=h.part.visible
      h.part.visible=!room && h.was
    }
    for (const {mesh,whole,open} of this.swaps) mesh.geometry=room ? open : whole
  }

  dispose() { for (const {open} of this.swaps) open.dispose() }
}

/** The toy sheep keeps watch by the windscreen. Returns its head, which nods. */
export function toySheep(bench:Bench, at:readonly [number,number,number]) {
  const sheep=new T.Group(), head=new T.Group()
  sheep.position.set(at[0],at[1]-.001,at[2])
  sheep.rotation.y=Math.PI+.55
  sheep.scale.setScalar(1.25)
  bench.root.add(sheep)
  bench.add('Toy sheep',sheepBody,sheep)
  head.position.set(0,.036,.030)
  head.rotation.y=Math.PI
  sheep.add(head)
  bench.add('Toy sheep head',sheepHead,head,'moving')
  return head
}
