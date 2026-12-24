import * as T from 'three'
import type { FieldContext } from './field'

// All seven treasures are found: three notes and one burst of paper over the
// horizon, for a second and a half. Nothing follows it.

const pieces=84, long=1.5
const colours=[0xffc334,0xee582b,0x138a9a,0xfff1ae,0x3aa655]
export class SevenFound {
  readonly mesh:T.InstancedMesh
  private age=Infinity
  private readonly eye=new T.Vector3()
  private readonly ahead=new T.Vector3()
  private readonly at=new T.Matrix4()
  private readonly turn=new T.Euler()
  private readonly size=new T.Vector3()
  constructor(private readonly ctx:Pick<FieldContext,'root'|'chime'|'lens'|'motion'>) {
    const paper=new T.PlaneGeometry(.34,.22),paint=new T.MeshBasicMaterial({side:T.DoubleSide,toneMapped:false})
    this.mesh=new T.InstancedMesh(paper,paint,pieces)
    this.mesh.name='Free Roam · all seven'
    this.mesh.frustumCulled=this.mesh.visible=false
    const tint=new T.Color()
    for(let i=0;i<pieces;i++)this.mesh.setColorAt(i,tint.setHex(colours[i%colours.length]))
    ctx.root.add(this.mesh)
  }
  fire() {
    this.age=this.ctx.motion===false?Infinity:0
    ;[523.25,698.46,880].forEach((note,i)=>setTimeout(()=>this.ctx.chime?.(note),i*170))
  }
  update(dt:number) {
    const {mesh,eye,ahead,at,turn,size}=this,lens=this.ctx.lens?.()
    this.age+=dt
    mesh.visible=this.age<long&&!!lens
    if(!mesh.visible||!lens)return
    eye.setFromMatrixPosition(lens.matrixWorld)
    lens.getWorldDirection(ahead).setY(0).normalize()
    const t=this.age,out=1-Math.exp(-t*7)
    size.setScalar(1-T.MathUtils.smoothstep(t,1,long))
    for(let i=0;i<pieces;i++) {
      // Out of one point like a cracker, then down slowly, and never as low as the horizon.
      const a=i*2.39996,r=Math.sqrt((i+.5)/pieces),x=7.4*r*Math.cos(a)*out,y=4.9+2.9*r*Math.sin(a)*out-.9*t*t*(.5+.5*r)
      at.makeRotationFromEuler(turn.set(t*(5+i%7),i+t*(3+i%5),i))
      at.scale(size)
      mesh.setMatrixAt(i,at.setPosition(eye.x+16*ahead.x-x*ahead.z,eye.y+Math.max(.6,y),eye.z+16*ahead.z+x*ahead.x))
    }
    mesh.instanceMatrix.needsUpdate=true
  }
}
