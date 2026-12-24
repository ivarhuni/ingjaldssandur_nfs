import type * as T from 'three'
import type { FieldContext } from '../../field'
import { parcels } from '../../farm-parcels'
import { Halos } from '../../sub-glow'
import { smooth } from '../../sub-make'

// The windows of the valley on Christmas Eve, seen from far away: a small warm
// light at every house where somebody lives. Near a house its own windows are
// enough, and these are out.

const lived=['brekka','hraun','astun','vonarland','south','west','saebol'], apart=4.6

/** Where the houses stand, and how far their walls are from the middle. Brekka is the first. */
export const houses=(track:{readonly lat:number,readonly lon:number})=>parcels.filter(p=>lived.includes(p[0])).map(([,lat,lon,,w,d])=>({x:(lon-track.lon)*45400,z:(track.lat-lat)*111500,wall:Math.max(w,d)/2+.5}))

export class ValleyLights {
  private readonly at
  private readonly halos:Halos
  constructor(ctx:FieldContext) {
    this.at=houses(ctx.track).map(h=>({...h,y:ctx.ground(h.x,h.z)+2.3}))
    this.halos=new Halos(this.at.length*2);this.points.name='Windows of the valley';ctx.root.add(this.points)
  }
  get points():T.Points {return this.halos.points}
  /** Always on the side of the house the lens sees. */
  look(eye:T.Vector3) {
    this.at.forEach(({x,y,z,wall},i)=>{
      const dx=eye.x-x, dz=eye.z-z, far=Math.hypot(dx,dz)||1, k=smooth(far,70,170)*(1-.5*smooth(far,500,2500))
      for(const s of [0,1]) {const m=(s-.5)*apart;this.halos.set(i*2+s,x+(dx*wall-dz*m)/far,y,z+(dz*wall+dx*m)/far,k?3.2+far*.022:0,2.2*k,1.2*k,.46*k)}
    })
    this.halos.done()
  }
}
