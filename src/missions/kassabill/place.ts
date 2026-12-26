import * as T from 'three'
import type { landAt } from '../../terrain-height'
import { Carve } from './carve'
import { Course, type Way } from './course'
import type { Shelf } from './kit'
import { grassAndStone, groundMaterial, growVerge, layGround, layPatches, oldSnowMaterial } from './art-ground'
import { build, type Built } from './art-built'

// One way down the mountain, dug into the hill and built up. The race can take
// it down again and lay the other one, while the doors of the shed are shut.

export class Soil {
  readonly ground=groundMaterial()
  readonly oldSnow=oldSnowMaterial()
  readonly verge:readonly [grass:T.Material,stone:T.Material]
  constructor(time:{value:number}) {this.verge=grassAndStone(time)}
  dispose() {this.ground.dispose();this.oldSnow.dispose();for(const m of this.verge)m.dispose()}
}
export class Place {
  readonly carve:Carve
  readonly course:Course
  readonly root=new T.Group()
  readonly built:Built
  constructor(land:ReturnType<typeof landAt>,scene:T.Object3D,way:Way,shelf:Shelf,soil:Soil,time:{value:number}) {
    this.root.name='Kassabill way '+way
    this.carve=new Carve(land)
    this.course=new Course(this.carve.base,way)
    this.carve.dig(this.course,scene)
    const run=layGround(this.course,this.carve,soil.ground)
    layPatches(this.course,this.carve.base,soil.oldSnow,run)
    growVerge(this.course,run,soil.verge)
    this.built=build(this.course,this.carve,shelf,time)
    this.root.add(run,this.built.root)
  }
  /** The hill lies as it always lay. What was drawn is still there for one more picture. */
  leave() {this.carve.dispose();this.root.removeFromParent()}
  free() {
    this.root.traverse(o=>{(o as T.Mesh).geometry?.dispose();(o as T.InstancedMesh).isInstancedMesh&&(o as T.InstancedMesh).dispose()})
  }
}
