import * as T from 'three'
import type { FieldContext } from '../field'
import type { Stand } from '../mission-cut'
import { houseGap } from '../mission-ground'
import { terrainFor } from '../terrain-height'

// Which way to look from high up. Everybody has a best side, and so has the
// valley from any place in it: houses, some water, a mountain at the end, and
// the sun on the faces of whoever is in the way.

const turnsRound=16, spread=[-.42,-.14,.14,.42]

const ball=new T.Sphere(), each=new T.Matrix4()

/** Radians that the party is turned round its own middle up there, so that the best of the valley is behind the two of them. without: what does not count: the party itself. */
export function valleyWay({ground,track,root}:Pick<FieldContext,'ground'|'track'|'root'>,{x,z,yaw}:Stand,light:T.Vector3,without:T.Object3D,high:number) {
  const land=terrainFor(track), wall=houseGap(track), here=ground(x,z)
  // What the mission has built, and what they did with it.
  const sights:{way:number,much:number}[]=[]
  const look=(o:T.Object3D)=>{
    if(!o.visible||o===without)return
    if(o instanceof T.Mesh&&!(o instanceof T.SkinnedMesh)) {
      const g=o.geometry as T.BufferGeometry
      if(g.attributes.position) {
        if(!g.boundingSphere)g.computeBoundingSphere()
        const one=(m:T.Matrix4)=>{
          const {center,radius}=ball.copy(g.boundingSphere!).applyMatrix4(m), d=Math.hypot(center.x-x,center.z-z)
          if(radius>.4&&radius<60&&d>14&&d<high*2.6)sights.push({way:Math.atan2(center.x-x,-(center.z-z)),much:Math.min(radius,9)*(d<high*.55?.5:1)})
        }
        if(o instanceof T.InstancedMesh)for(let i=0;i<Math.min(o.count,60);i++) {o.getMatrixAt(i,each);one(each.premultiply(o.matrixWorld))}
        else one(o.matrixWorld)
      }
    }
    for(const c of o.children)look(c)
  }
  look(root)
  const all=sights.reduce((n,s)=>n+s.much,0)
  // A sun that stands low shines straight into the lens, and there is no face left in its light.
  const low=.95+1.1*(1-T.MathUtils.smoothstep(light.y/(light.length()||1),.25,.6))
  let best=0, most=-Infinity
  for(let i=0;i<turnsRound;i++) {
    const turn=(i>turnsRound/2?i-turnsRound:i)/turnsRound*2*Math.PI
    // The lens looks the other way than the party: at their faces.
    const way=yaw+Math.PI-turn, near=[.12,.3,.6,1].map(k=>k*high*1.6), far=[350,600,900,1300]
    let homes=0, wet=0, peak=0
    for(const a of spread) {
      const s=Math.sin(way+a), c=-Math.cos(way+a)
      for(const [n,r] of near.entries())if(wall(x+s*r,z+c*r)<9+r*.10)homes+=[1.6,1.4,1,.7][n]
      for(const r of far) {
        const px=x+s*r, pz=z+c*r, g=ground(px,pz)
        if(land.wet(px,pz,g))wet++
        else peak=Math.max(peak,(g-here)/r)
        if(r<700&&wall(px,pz)<40)homes+=.4
      }
    }
    wet/=spread.length*far.length
    let good=Math.min(3,homes)*.55+(1-Math.abs(wet-.35)*1.6)*.9+Math.min(.4,peak)*.9-Math.abs(turn)*.14
    good-=(light.x*Math.sin(way)-light.z*Math.cos(way))*low
    if(all>12)good+=2.6*sights.reduce((n,s)=>n+(Math.cos(s.way-way)>.80?s.much:0),0)/all
    if(good>most) {most=good;best=turn}
  }
  return best
}
