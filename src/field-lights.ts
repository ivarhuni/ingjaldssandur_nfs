import { Vector3 } from 'three'
import type { VehicleModel } from './types'

// The arena has a translated floor and up to eight cars. Keep the camera car first and select the
// nearest visible neighbours for the four light slots in the rain pass.
export class FieldLights {
  readonly origin = new Vector3()
  readonly world = new Vector3()
  readonly nearby:VehicleModel[]=[]
  private readonly distances=new Float64Array(4)

  follow(driver:VehicleModel, vehicles:readonly VehicleModel[]) {
    const p=driver.root.position
    if(driver.root.parent) driver.root.parent.getWorldPosition(this.origin)
    else this.origin.setScalar(0)
    this.world.addVectors(p,this.origin)
    const near=this.nearby
    near[0]=driver
    let n=1
    for(let i=0;i<vehicles.length;i++) {
      const v=vehicles[i]
      if(v===driver || !v.root.visible) continue
      const d=p.distanceToSquared(v.root.position)
      let j=n
      if(n===4) {
        if(d>=this.distances[3]) continue
        j=3
      } else n++
      while(j>1 && this.distances[j-1]>d) {
        near[j]=near[j-1]
        this.distances[j]=this.distances[j-1]
        j--
      }
      near[j]=v
      this.distances[j]=d
    }
    near.length=n
  }
}
