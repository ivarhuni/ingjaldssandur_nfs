import * as T from 'three'
import { retain, skin, type ItemModel, type Part } from './index'

function visible(node:T.Object3D|null) {
  for (;node;node=node.parent) if (!node.visible) return false
  return true
}

/** Construct once with every pose slot before warm-up. Add only the returned
 * group to the world, keep the source models as detached poses. After moving
 * vehicles and calling animate(), sync() copies all visible world transforms.
 * WEBGL_multi_draw submits the entire opaque set in one call. */
export function createItemBatch(models:readonly ItemModel[]) {
  const root=new T.Group()
  const opaque:Part[]=[], glass:Part[]=[]
  const ids=new Map<T.BufferGeometry,number>()
  let vertices=0, corners=0
  for (const model of models) for (const part of model.parts) {
    if (part===model.anchors.bubble) glass.push(part)
    else {
      opaque.push(part)
      if (!ids.has(part.geometry)) {
        ids.set(part.geometry,-1)
        vertices+=part.geometry.attributes.position.count
        corners+=part.geometry.index!.count
      }
    }
  }
  if (!opaque.length) throw Error('Item batch needs at least one model')
  // One paint for the whole set: every model of a scene is built under the same graphics.
  const paint=opaque[0].material
  const releases=[retain(paint)]
  const batch=new T.BatchedMesh(opaque.length,vertices,corners,paint)
  batch.sortObjects=false
  batch.frustumCulled=false
  for (const g of ids.keys()) {
    g.computeBoundingSphere()
    ids.set(g,batch.addGeometry(g))
  }
  const slots=opaque.map(p=>batch.addInstance(ids.get(p.geometry)!))
  root.add(batch)
  let domes:T.InstancedMesh|undefined
  if (glass.length) {
    const { geometry, material }=glass[0]
    releases.push(retain(geometry),retain(material))
    domes=new T.InstancedMesh(geometry,material,glass.length)
    domes.instanceMatrix.setUsage(T.DynamicDrawUsage)
    // Carry each shell's phase without turning the vehicle-shaped ellipsoid.
    domes.instanceColor=new T.InstancedBufferAttribute(new Float32Array(3*glass.length),3)
      .setUsage(T.DynamicDrawUsage)
    domes.frustumCulled=false
    root.add(domes)
  }

  function sync() {
    for (let i=0;i<models.length;i++) {
      const pose=models[i].root
      if (pose.visible) pose.updateWorldMatrix(true,true)
    }
    let live=false
    for (let i=0;i<opaque.length;i++) {
      const part=opaque[i], show=visible(part)
      batch.setVisibleAt(slots[i],show)
      if (show) {
        batch.setMatrixAt(slots[i],part.matrixWorld)
        live=true
      }
    }
    batch.visible=live
    if (domes) {
      domes.count=0
      for (let i=0;i<glass.length;i++) {
        const shell=glass[i]
        if (visible(shell)) {
          domes.instanceColor!.setX(domes.count,shell.userData.shimmer)
          domes.setMatrixAt(domes.count++,shell.matrixWorld)
        }
      }
      domes.visible=domes.count>0
      domes.instanceMatrix.needsUpdate=domes.visible
      domes.instanceColor!.needsUpdate=domes.visible
    }
  }
  sync()
  return { root, batch, domes, sync, dispose() {
    if (!releases.length) return
    root.removeFromParent()
    root.clear()
    batch.dispose()
    domes?.dispose()
    for (const release of releases) release()
    releases.length=0
  } }
}

/** Closer than this a mount shows its rivets. */
const closeUp=13
/** The picture in a car's paint has so many points to a side: no rivet shows there. */
const paintSide=256
const lensAt=new T.Vector3(), at=new T.Vector3()

/**
 * Everything the cars of a race carry, in one draw. The parts stay in the
 * scene as poses and draw nothing themselves. What shows is settled for each
 * lens as it draws, so a stage that hides a car hides its mount too, and far
 * from the lens or in the shadow the light copy stands in.
 */
export class MountBatch extends T.BatchedMesh {
  private readonly slots:{part:Part, id:number, near:number, far:number, shown:boolean, using:number, last:Float32Array}[][]=[]
  private readonly release:()=>void

  constructor(private readonly models:readonly ItemModel[]) {
    const shapes=new Set<T.BufferGeometry>(), coat=skin(), own=(m:ItemModel)=>m.parts.filter(p=>p.material===coat)
    let count=0, vertices=0, corners=0
    for(const model of models)for(const part of own(model)){
      count++
      shapes.add(part.geometry)
      const light=part.geometry.userData.light as T.BufferGeometry|undefined
      if(light)shapes.add(light)
    }
    for(const g of shapes){vertices+=g.attributes.position.count;corners+=g.index!.count}
    super(count,vertices,corners,coat)
    this.name='Everything on the racks'
    this.release=retain(coat)
    this.sortObjects=false
    this.frustumCulled=false
    // It hangs right above the bonnet that mirrors it (paint-list.ts).
    this.userData.wide=paintSide
    const ids=new Map<T.BufferGeometry,number>()
    for(const g of shapes){
      g.computeBoundingSphere()
      ids.set(g,this.addGeometry(g))
    }
    for(const model of models)this.slots.push(own(model).map(part=>{
      const near=ids.get(part.geometry)!, light=part.geometry.userData.light as T.BufferGeometry|undefined
      const id=this.addInstance(near)
      this.setVisibleAt(id,false)
      part.layers.mask=0
      return {part,id,near,far:light ? ids.get(light)! : near,shown:false,using:near,last:new Float32Array(16)}
    }))
  }

  /** live: nobody has walked the scene for this picture, and the cars have driven on since the last (drawOnly in frame-list.ts). */
  private pose(camera:T.Camera, light:boolean, live=false) {
    if(live)for(const {root} of this.models)if(visible(root))root.updateWorldMatrix(true,true)
    lensAt.setFromMatrixPosition(camera.matrixWorld)
    this.models.forEach((model,i)=>{
      const shows=visible(model.root)
      const close=shows && !light && at.setFromMatrixPosition(model.root.matrixWorld).distanceToSquared(lensAt)<closeUp*closeUp
      for(const slot of this.slots[i]){
        const show=shows && within(slot.part,model.root)
        if(show!==slot.shown)this.setVisibleAt(slot.id,slot.shown=show)
        if(!show)continue
        const want=close ? slot.near : slot.far
        if(want!==slot.using)this.setGeometryIdAt(slot.id,slot.using=want)
        const e=slot.part.matrixWorld.elements, {last}=slot
        for(let j=0;j<16;j++)if(last[j]!==Math.fround(e[j])){
          this.setMatrixAt(slot.id,slot.part.matrixWorld)
          last.set(e)
          break
        }
      }
    })
  }
  override onBeforeRender(renderer:T.WebGLRenderer, scene:T.Scene, camera:T.Camera, geometry:T.BufferGeometry, material:T.Material, group:T.Group) {
    this.pose(camera,(renderer.getRenderTarget()?.width ?? Infinity)<=paintSide,!scene.matrixWorldAutoUpdate)
    super.onBeforeRender(renderer,scene,camera,geometry,material,group)
  }
  override onBeforeShadow(renderer:T.WebGLRenderer, _object:T.Object3D, _camera:T.Camera, shadowCamera:T.Camera, geometry:T.BufferGeometry, depthMaterial:T.Material) {
    this.pose(shadowCamera,true)
    super.onBeforeRender(renderer,null as never,shadowCamera,geometry,depthMaterial,undefined as never)
  }
  leave() {
    this.removeFromParent()
    this.dispose()
    this.release()
  }
}
function within(node:T.Object3D, root:T.Object3D) {
  for(let o:T.Object3D|null=node;o && o!==root;o=o.parent)if(!o.visible)return false
  return true
}
