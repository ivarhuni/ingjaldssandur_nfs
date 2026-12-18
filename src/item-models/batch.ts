import * as T from 'three'
import { enamel, retain, type ItemModel, type Part } from './index'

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
  let vertices=0
  for (const model of models) for (const part of model.parts) {
    if (part===model.anchors.bubble) glass.push(part)
    else {
      opaque.push(part)
      if (!ids.has(part.geometry)) {
        ids.set(part.geometry,-1)
        vertices+=part.geometry.attributes.position.count
      }
    }
  }
  if (!opaque.length) throw Error('Item batch needs at least one model')
  const releases=[retain(enamel)]
  const batch=new T.BatchedMesh(opaque.length,vertices,0,enamel)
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
