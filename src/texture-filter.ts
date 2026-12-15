import * as T from 'three'

// Only filter colour/detail images with mipmaps. Engine lookup tables,
// environment probes, normalised DEM data and render targets retain their
// sampling contracts. Called when content is built or settings change.
export function filterSurfaces(root: T.Object3D, strength: number) {
  const seen = new Set<T.Material>()
  function apply(texture: unknown) {
    if (!(texture instanceof T.Texture) || texture.isRenderTargetTexture ||
        texture instanceof T.CubeTexture || !texture.generateMipmaps ||
        texture.magFilter !== T.LinearFilter || texture.minFilter !== T.LinearMipmapLinearFilter ||
        texture.anisotropy === strength) return
    texture.anisotropy = strength
    texture.needsUpdate = true
  }
  function filter(m: T.Material) {
    if (seen.has(m)) return
    seen.add(m)
    if ('map' in m) apply(m.map)
    if ('normalMap' in m) apply(m.normalMap)
    if ('roughnessMap' in m) apply(m.roughnessMap)
    if (m instanceof T.ShaderMaterial) {
      for (const uniform of Object.values(m.uniforms)) apply(uniform.value)
    }
  }
  root.traverse(node=>{
    if (node instanceof T.Mesh || node instanceof T.Points || node instanceof T.Sprite) {
      const materials = node.material
      if (Array.isArray(materials)) materials.forEach(filter)
      else filter(materials)
    }
  })
}
