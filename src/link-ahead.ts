import * as T from 'three'
import { aheadNow } from './ahead'

// A material is linked with others while nobody waits (compile). What a frame
// draws besides was linked by its first draw, one after the other, with the
// whole start waiting: the casters of the sun's map, and the same surface on a
// mesh of another kind. Three makes a program for each of those.

/** The one way to hand programs to the driver (test/ahead.test.ts). Whatever cannot be linked here is linked by its first draw. Says whether it went. */
export const linkAhead = (canvas: T.WebGLRenderer, root: T.Object3D, view: T.Camera, scene?: T.Object3D, what = 'programs of ' + (root.name || root.children[0]?.name || 'what is drawn')) =>
  aheadNow('programs', () => { canvas.compile(root, view, scene as T.Scene | undefined) }, what)

/** What of an object is part of its program. */
export function kindOf(node: T.Object3D) {
  const { geometry } = node as T.Mesh, colour = geometry?.attributes.color
  return [node instanceof T.InstancedMesh && (node.instanceColor ? 2 : 1), node instanceof T.BatchedMesh && ((node as unknown as { _colorsTexture?: object | null })._colorsTexture ? 2 : 1),
    node instanceof T.SkinnedMesh, colour?.itemSize === 4, !!geometry?.attributes.tangent, geometry?.morphAttributes.position?.length ?? 0].join()
}

const faces = { [T.FrontSide]: T.BackSide, [T.BackSide]: T.FrontSide, [T.DoubleSide]: T.DoubleSide } as const
let small: T.WebGLRenderTarget | undefined

/** Draws into a map are linked for that map, not for the screen. */
export const forMap = (canvas: T.WebGLRenderer, link: () => void) => aheadNow('programs', () => intoMap(canvas, link), 'programs of a map')
function intoMap(canvas: T.WebGLRenderer, link: () => void) {
  const before = canvas.getRenderTarget(), side = canvas.getActiveCubeFace(), level = canvas.getActiveMipmapLevel()
  try {
    canvas.setRenderTarget(small ??= new T.WebGLRenderTarget(1, 1, { depthBuffer: false }))
    link()
  } finally { canvas.setRenderTarget(before, side, level) }
}

/** Starts linking what these throw their shadow with, as Three's shadow map draws them: under the lamps of the scene, without its mist. If it cannot, the shadow map itself does. */
export const linkCasters = (canvas: T.WebGLRenderer, roots: readonly T.Object3D[], view: T.Camera, scene: T.Scene) =>
  !canvas.shadowMap.enabled || aheadNow('shadow programs', () => casters(canvas, roots, view, scene))
function casters(canvas: T.WebGLRenderer, roots: readonly T.Object3D[], view: T.Camera, scene: T.Scene) {
  const seen = new Set<string>(), batch = new T.Group(), was: [T.Mesh, T.Material | T.Material[], T.Object3D[]][] = []
  const { fog, environment } = scene
  // Whatever goes wrong on the way, everything has its own paint and its children again.
  try {
    for (const root of roots) root.traverse(node => {
      if (!(node instanceof T.Mesh) || !node.castShadow || Array.isArray(node.material)) return
      const depth = node.customDepthMaterial as T.MeshDepthMaterial | undefined, { material } = node as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
      if (!depth) return
      // A shader of its own is one program; Three's own depth is the same for all that wear the same.
      const key = (depth instanceof T.ShaderMaterial || depth.onBeforeCompile !== T.Material.prototype.onBeforeCompile ? depth.uuid : 'plain' + material.alphaTest + !!(material.alphaTest && material.map)) + material.side + material.shadowSide + kindOf(node)
      if (seen.has(key)) return
      seen.add(key)
      depth.side = material.shadowSide ?? faces[material.side]
      depth.alphaMap = material.alphaMap
      depth.alphaTest = material.alphaToCoverage ? .5 : material.alphaTest
      depth.map = depth.alphaTest || node.onBeforeShadow === T.Object3D.prototype.onBeforeShadow ? material.map : null
      was.push([node, material, node.children])
    })
    for (const [node] of was) {
      node.material = node.customDepthMaterial!
      node.children = []
      batch.children.push(node)
    }
    scene.fog = scene.environment = null
    intoMap(canvas, () => canvas.compile(batch, view, scene))
  } finally {
    Object.assign(scene, { fog, environment })
    for (const [node, material, children] of was) { node.material = material; node.children = children }
  }
}

/** Hands a race to the driver, each thing as it will be drawn: world is what links the world and what is laid over it. */
export function linkRace<A>(canvas: T.WebGLRenderer, guests: T.Object3D, view: T.Camera, scene: T.Scene, world: () => A): A {
  const answer = world()
  linkCasters(canvas, [guests], view, scene)
  return answer
}

/** Asks whether everything that was handed to the driver has been linked. */
export function linked(canvas: T.WebGLRenderer, patience = 6000) {
  const until = performance.now() + patience
  let left = [...(canvas.info.programs ?? []) as unknown as { isReady(): boolean }[]]
  return () => {
    // A driver that never answers must not lock the door.
    if (performance.now() > until) left = []
    left = left.filter(program => !program.isReady())
    return !left.length
  }
}
