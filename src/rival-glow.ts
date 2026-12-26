import * as T from 'three'
import { localGridSize } from './race'
import type { SkyLight } from './sky'
import type { VehicleModel } from './types'
import { lampPower, lensCentre } from './vehicle-light'

const bank = (size:number) => new T.InstancedBufferAttribute(
  new Float32Array(4 * (localGridSize-1) * size),size).setUsage(T.DynamicDrawUsage)

const turn=new T.Quaternion()

/** By day no halo hangs over a bonnet: from behind it shone past the corners of the roof. One rule for every car. */
export const bonnetHalos=(light:SkyLight)=>light!=='day'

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
  /** How dark it is, 0 by day. A lamp that looks into the lens dazzles then, and one far off stays a point. */
  night=0
  /** Whether the lamps on the bonnets shine as well as those behind (bonnetHalos). */
  fronts=true
  private readonly eye=new T.Vector3()
  private readonly look=new T.Vector3()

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

  /** The batch as it hangs in the light of a race. Stage takes the mesh from here, so no race has it without its light. */
  under(light:SkyLight) {
    this.night=lampPower[light]
    this.fronts=bonnetHalos(light)
    return this.mesh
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
    const p=this.bounds.center,{eye,look,night}=this
    eye.setFromMatrixPosition(camera.matrixWorld)
    // Metres across the picture for each metre away from the lens.
    const wide=camera instanceof T.PerspectiveCamera ? 2*camera.aspect/camera.projectionMatrix.elements[5] : 2
    let n=0
    for(let i=0;i<this.lamps.length;i++) {
      const {car,sprite}=this.lamps[i]
      const {root,lamps}=car
      if(!root.visible || !this.fronts && sprite.name==='Headlight glow') continue
      lensCentre(p,car,sprite.name==='Headlight glow'?lamps.front:lamps.rear,Math.sign(sprite.position.x))
      let {x,y}=sprite.scale,power=1
      if(night>0) {
        const white=sprite.name==='Headlight glow',away=look.subVectors(eye,p).length()
        look.normalize()
        // Into the beam for a moment, or beside it. The halo of the picture is a quarter of its width.
        const into=Math.max(0,look.applyQuaternion(turn.copy(root.quaternion).multiply(lamps.frame.quaternion).invert()).z*(white?-1:1))
        const glare=white ? night*into**14 : 0
        const size=T.MathUtils.clamp(x*(.8+1.5*glare),.010*wide*away,Math.max(.075*wide*away,.4))
        y*=size/x
        x=size
        power=white ? .5+2.2*glare+.3*night : 1+.5*night*into
        power*=T.MathUtils.smoothstep(into,.02,.3)
      }
      this.bounds.radius=.707107*x
      if(power<=.01 || !this.frustum.intersectsSphere(this.bounds)) continue
      const {color,opacity}=sprite.material
      this.centres.setXYZ(n,p.x,p.y,p.z)
      this.sizes.setXY(n,x,y)
      this.colours.setXYZW(n++,color.r*power,color.g*power,color.b*power,opacity)
    }
    this.mesh.geometry.instanceCount=n
    this.mesh.visible=n>0
    if(n) this.centres.needsUpdate=this.sizes.needsUpdate=this.colours.needsUpdate=true
  }
}
