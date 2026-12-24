import * as T from 'three'
import { fastNormals } from '../../fast-normals'
import { clamp, smooth } from './course'
import { redPaint, sun, type Shelf } from './kit'

// The ram wears a cape. It lies over his back while he chews and stands out
// behind him when he runs, and it is all the proof he needs that he will win.

const across=6, along=9
export class Cape {
  readonly mesh:T.Mesh
  private readonly place:T.BufferAttribute
  private age=0
  constructor(shelf:Shelf) {
    const g=new T.BufferGeometry(), n=(across+1)*(along+1), colour=new Float32Array(3*n), index:number[]=[], c=new T.Color()
    this.place=new T.BufferAttribute(new Float32Array(3*n),3).setUsage(T.DynamicDrawUsage)
    for(let j=0;j<=along;j++)for(let i=0;i<=across;i++)c.set(j===along||i===0||i===across||j===0?sun:redPaint).toArray(colour,3*(j*(across+1)+i))
    for(let j=0;j<along;j++)for(let i=0;i<across;i++) {const a=j*(across+1)+i;index.push(a,a+across+1,a+1,a+1,a+across+1,a+across+2)}
    g.setAttribute('position',this.place);g.setAttribute('color',new T.BufferAttribute(colour,3));g.setIndex(index)
    this.mesh=new T.Mesh(g,shelf.get('cloth'))
    this.mesh.name='Cape of the ram';this.mesh.castShadow=true;this.mesh.receiveShadow=true;this.mesh.frustumCulled=false;this.mesh.matrixAutoUpdate=false
    this.update(0,0)
  }
  /** run: metres a second. The numbers are the ram's own, a metre long from chest to tail. */
  update(dt:number,run:number) {
    const fly=smooth(run,3,13), p=this.place
    this.age+=dt*(1+run*.09)
    const t=this.age
    for(let j=0;j<=along;j++)for(let i=0;i<=across;i++) {
      const v=j/along, u=i/across*2-1, loose=v*v, over=clamp((v-.72)/.28,0,1)
      const x=u*(.13+.17*v)+fly*loose*.07*Math.sin(t*9-v*6)
      let y=.815-.02*v-u*u*(.05+.15*v)*(1-.75*fly*v)
      y+=fly*loose*(.17+.085*Math.sin(t*13-v*8+u*1.4)+.05*Math.sin(t*21-v*13-u*2))-(1-fly)*over*.16
      p.setXYZ(j*(across+1)+i,x,y,.33-v*(.80+.34*fly))
    }
    p.needsUpdate=true
    fastNormals(this.mesh.geometry)
  }
  dispose() {this.mesh.geometry.dispose()}
}
