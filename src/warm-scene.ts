import { drawWhole } from './frame-list'
import { warmLate } from './late-light'
import type { DrawGate } from './draw-gate'
import * as T from 'three'

// Some Metal drivers compile a pipeline on its first draw, not when Three
// links the program. Anything that can appear during a race is attached
// before the line-up, so one clipped draw of the whole scene moves every
// first use behind the loading screen: hidden and culled nodes, every LOD
// level, and effects with no instances yet. The reveal applies only inside
// the scene's own renders. Frame updates between renders, such as the
// second seat of a split screen, see the state the game set.
// Mark a node with userData.warm=false to leave its subtree out.
// With a gate the scene draws only a slice of itself (draw-gate.ts).
export function warmScene(scene:T.Scene, draw:()=>void, gate?:DrawGate) {
  return drawWhole(scene, () => warmLate(() => warm(scene, draw, gate)))
}

function warm(scene:T.Scene, draw:()=>void, gate?:DrawGate) {
  const own = Object.hasOwn(scene, 'onBeforeRender'), ownAfter = Object.hasOwn(scene, 'onAfterRender')
  const before = scene.onBeforeRender, after = scene.onAfterRender
  let restore:(()=>void)|undefined
  const release = () => {
    const pending = restore
    restore = undefined
    pending?.()
  }
  scene.onBeforeRender = function(...args) {
    before.apply(this, args)
    release()
    restore = reveal(scene)
    gate?.enter()
  }
  scene.onAfterRender = function(...args) {
    gate?.leave()
    release()
    after.apply(this, args)
  }
  try {
    draw()
  } finally {
    release()
    if (own) scene.onBeforeRender = before
    else Reflect.deleteProperty(scene, 'onBeforeRender')
    if (ownAfter) scene.onAfterRender = after
    else Reflect.deleteProperty(scene, 'onAfterRender')
  }
}

function reveal(scene:T.Scene) {
  const shown:T.Object3D[] = [], darkened:T.Light[] = [], culled:T.Object3D[] = [], manual:T.LOD[] = []
  const empty:T.InstancedMesh[] = [], particles:T.InstancedBufferGeometry[] = []
  // The light count and shadow count are part of every program key. Never
  // switch a light on or off as seen by the renderer, nor move its target.
  const targets = new Set<T.Object3D>()
  scene.traverse(node => {
    if (node instanceof T.DirectionalLight || node instanceof T.SpotLight) targets.add(node.target)
  })
  const visit = (node:T.Object3D, revealed:boolean) => {
    if (node.userData.warm === false) return
    if (node instanceof T.Light) {
      // A light inside a hidden subtree is off. Keep it off when the
      // subtree is revealed. A hidden light keeps its children hidden.
      if (!node.visible) return
      if (revealed) {
        node.visible = false
        darkened.push(node)
        return
      }
    } else if (!node.visible && !targets.has(node)) {
      node.visible = true
      shown.push(node)
      revealed = true
    }
    if (node instanceof T.LOD && node.autoUpdate) {
      node.autoUpdate = false
      manual.push(node)
    }
    if (node.frustumCulled && (node instanceof T.Mesh || node instanceof T.Points || node instanceof T.Line ||
        node instanceof T.Sprite)) {
      node.frustumCulled = false
      culled.push(node)
    }
    if (node instanceof T.InstancedMesh && node.count === 0 && node.instanceMatrix.count > 0) {
      node.count = 1
      empty.push(node)
    }
    const geometry = (node as Partial<T.Mesh>).geometry
    if (geometry instanceof T.InstancedBufferGeometry && geometry.instanceCount === 0) {
      geometry.instanceCount = 1
      particles.push(geometry)
    }
    for (const child of node.children) visit(child, revealed)
  }
  visit(scene, false)
  return () => {
    for (const node of shown) node.visible = false
    for (const light of darkened) light.visible = true
    for (const node of culled) node.frustumCulled = true
    for (const lod of manual) lod.autoUpdate = true
    for (const mesh of empty) mesh.count = 0
    for (const geometry of particles) geometry.instanceCount = 0
  }
}
