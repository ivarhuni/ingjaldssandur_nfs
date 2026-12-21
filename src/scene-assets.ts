import * as T from 'three'
import { isKept } from './rival-store'

export type Asset = {dispose():void}

/** Everything under a node that holds GPU memory. Pass a set to gather the materials on their own. */
export function assetsUnder(root:T.Object3D, materials?:Set<T.Material>, held?:ReadonlySet<T.Material>) {
  const resources = new Set<Asset>()
  function collect(asset:unknown) {
    // Render targets own their attachments and release them with their framebuffer.
    if (asset instanceof T.Texture && !asset.isRenderTargetTexture) resources.add(asset)
  }
  root.traverse(obj => {
    if (obj instanceof T.InstancedMesh) resources.add(obj)
    if (obj instanceof T.Light && obj.shadow) resources.add(obj.shadow)
    if (!(obj instanceof T.Mesh || obj instanceof T.Points || obj instanceof T.Line || obj instanceof T.Sprite)) return
    if (!(obj instanceof T.Sprite)) resources.add(obj.geometry)
    for (const material of Array.isArray(obj.material) ? obj.material : [obj.material]) {
      if(materials) materials.add(material)
      else if(!held?.has(material)) resources.add(material)
      Object.values(material).forEach(collect)
      if(material instanceof T.ShaderMaterial) Object.values(material.uniforms).forEach(value=>collect(value.value))
    }
  })
  return resources
}

/** Frees a tree that is never drawn again. Programs, when given, keep the materials for a later scene. */
export function dispose(root:T.Object3D, programs?:Set<T.Material>, held?:ReadonlySet<T.Material>, spare?:ReadonlySet<Asset>) {
  for (const resource of assetsUnder(root,programs,held)) {
    // The stock rivals wait for the next race with their buffers and maps,
    // and so does the valley.
    if (isKept(resource) || spare?.has(resource)) continue
    resource.dispose()
    // Kept materials are never drawn again. Release their canvas and
    // pixel data too, without mutating a source shared with another map.
    if(programs && resource instanceof T.Texture) resource.source = new T.Source(null)
  }
  root.removeFromParent()
}
