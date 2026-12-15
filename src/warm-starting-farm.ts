import { Group, LOD, Mesh } from 'three'

// The race grid may face away from the nearest barn and outside the
// shelterbelt's shadow range. Submit both passes in the existing loading
// draw. A distant sector's first LOD is a whole Group, not a local mesh.
export function warmStartingFarm(farm:Group, draw:()=>void) {
  const culled:Mesh[] = [], hidden:Mesh[] = [], automatic:LOD[] = []
  try {
    for (const child of farm.children) {
      const mesh = child instanceof LOD ? child.levels[0]?.object : child
      if (!(mesh instanceof Mesh)) continue
      if (child instanceof LOD) {
        if (child.autoUpdate) {
          automatic.push(child)
          child.autoUpdate=false
        }
        if (!mesh.visible) {
          hidden.push(mesh)
          mesh.visible=true
        }
      }
      if (mesh.frustumCulled) {
        culled.push(mesh)
        mesh.frustumCulled=false
      }
    }
    draw()
  } finally {
    for (const mesh of culled) mesh.frustumCulled=true
    for (const mesh of hidden) mesh.visible=false
    for (const lod of automatic) lod.autoUpdate=true
  }
}
