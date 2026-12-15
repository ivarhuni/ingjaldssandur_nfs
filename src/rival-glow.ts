import * as T from 'three'
import { localGridSize } from './race'
import type { VehicleModel } from './types'
import { lensCentre } from './vehicle-light'

const bank = (size:number) => new T.InstancedBufferAttribute(
  new Float32Array(4 * (localGridSize-1) * size),size).setUsage(T.DynamicDrawUsage)

// A single camera-facing pass for the four original lens sprites of each
// High road rival. The hidden originals still own the map and live opacity.
export class RivalGlow {
  private readonly lamps:{car:VehicleModel,sprite:T.Sprite}[]=[]
  private readonly centres=bank(3)
  private readonly sizes=bank(2)
  private readonly colours=bank(4)
  private readonly frustum=new T.Frustum()
  private readonly projection=new T.Matrix4()
  private readonly bounds=new T.Sphere()
  readonly mesh

  constructor() {
    const plane=new T.PlaneGeometry()
    const geometry=new T.InstancedBufferGeometry()
    geometry.setIndex(plane.index)
    geometry.setAttribute('position',plane.attributes.position)
    geometry.setAttribute('uv',plane.attributes.uv)
    geometry.setAttribute('centre',this.centres)
    geometry.setAttribute('extent',this.sizes)
    geometry.setAttribute('color',this.colours)
    geometry.instanceCount=0
    const material=new T.MeshBasicMaterial({transparent:true,blending:T.AdditiveBlending,
      toneMapped:false,depthWrite:false,vertexColors:true})
    material.onBeforeCompile=shader=>{
      shader.vertexShader='attribute vec3 centre; attribute vec2 extent;\n'+shader.vertexShader
        .replace('#include <project_vertex>',`
          vec4 mvPosition=modelViewMatrix*vec4(centre,1.);
          mvPosition.xy += position.xy*extent;
          gl_Position = projectionMatrix*mvPosition;
        `)
    }
    this.mesh=new T.Mesh(geometry,material)
    this.mesh.name='Rival lamp glow'
    this.mesh.frustumCulled=false
  }

  add(car:VehicleModel) {
    for(const sprite of car.lamps.frame.children) {
      if(!(sprite instanceof T.Sprite) || (sprite.name!=='Headlight glow' && sprite.name!=='Taillight glow')) continue
      this.mesh.material.map ??= sprite.material.map
      this.lamps.push({car,sprite})
      sprite.visible=false
    }
  }

  // Run after GridDetail.follow and after the chase or photo camera has
  // hidden obstructing cars. The batch has no single fixed bounding sphere.
  update(camera:T.Camera) {
    camera.updateMatrixWorld()
    this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    const p=this.bounds.center
    let n=0
    for(let i=0;i<this.lamps.length;i++) {
      const {car,sprite}=this.lamps[i]
      const {root,lamps}=car
      if(!root.visible) continue
      lensCentre(p,car,sprite.name==='Headlight glow'?lamps.front:lamps.rear,Math.sign(sprite.position.x))
      this.bounds.radius=.707107*sprite.scale.x
      if(!this.frustum.intersectsSphere(this.bounds)) continue
      const {color,opacity}=sprite.material
      this.centres.setXYZ(n,p.x,p.y,p.z)
      this.sizes.setXY(n,sprite.scale.x,sprite.scale.y)
      this.colours.setXYZW(n++,color.r,color.g,color.b,opacity)
    }
    this.mesh.geometry.instanceCount=n
    this.mesh.visible=n>0
    if(n) this.centres.needsUpdate=this.sizes.needsUpdate=this.colours.needsUpdate=true
  }
}
