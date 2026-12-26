import * as T from 'three'
import { plainCopies } from './coachwork'
import { plainDepth } from './shadows'

// A near car casts its shadow from two dozen separate meshes: every wheel,
// panel and trim part. The shadow map keeps only their depth, so one batch
// can draw the parts of the whole grid. It holds a copy of their positions
// and takes each part's own world matrix and visibility every picture: what
// steers, spins, leans, flaps, hides or swaps to the distant body casts the
// same shadow as before.
//
// Parts that need their own depth draw keep it: cut-out maps, instanced
// parts and the driver, whose vertices are posed by hand.

interface Part {
  mesh: T.Mesh
  geometry: T.BufferGeometry
  depth: T.Material | undefined
  position: T.BufferAttribute
  revision: number
  material: T.Material
  version: number
  batch: T.BatchedMesh
  slot: number
}
interface Caster { root: T.Object3D, parts: Part[], shown: boolean }

// No vehicle reaches further from its root than this, in metres.
const reach = 4.5
const place = new T.Matrix4(), ball = new T.Sphere(undefined, reach)

function plain(mesh: T.Mesh) {
  const { geometry, material } = mesh
  if (!mesh.castShadow || mesh.layers.mask !== 1 || Array.isArray(material) || (mesh as T.Object3D) instanceof T.InstancedMesh ||
      (mesh as T.Object3D) instanceof T.BatchedMesh || (mesh as T.Object3D) instanceof T.SkinnedMesh) return false
  const m = material as T.MeshStandardMaterial
  if (!plainDepth(mesh) || m.clipShadows) return false
  if (!m.visible || m.alphaTest > 0 || m.alphaToCoverage || m.displacementMap || m.wireframe || m.shadowSide !== null) return false
  const position = geometry.getAttribute('position')
  return position instanceof T.BufferAttribute && position.itemSize === 3 && position.array instanceof Float32Array &&
    position.usage === T.StaticDrawUsage && !Object.keys(geometry.morphAttributes).length &&
    !(geometry instanceof T.InstancedBufferGeometry) && geometry.drawRange.start === 0 && geometry.drawRange.count === Infinity
}

// Positions and winding only. A mirrored wheel turns its faces inside out.
// Three flips them back for a whole mesh, not for one part of a batch.
function shell(source: T.BufferGeometry, mirrored: boolean) {
  const copy = new T.BufferGeometry()
  copy.setAttribute('position', source.getAttribute('position'))
  const index = source.index ? Uint32Array.from(source.index.array)
    : Uint32Array.from({ length: source.getAttribute('position').count }, (_, i) => i)
  if (mirrored) for (let i = 0; i + 2 < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]]
  return copy.setIndex(new T.BufferAttribute(index, 1))
}

export class CarCasters {
  readonly batches: T.BatchedMesh[] = []
  private readonly cars: Caster[] = []
  private readonly origin = new T.Vector3()

  constructor(roots: readonly T.Object3D[]) {
    const found = new Map<T.Side, { mesh: T.Mesh, parts: Part[], mirrored: boolean }[]>()
    for (const root of roots) {
      root.updateMatrixWorld(true)
      const parts: Part[] = []
      root.traverse(node => {
        if (!(node instanceof T.Mesh) || !plain(node)) return
        const { side } = node.material as T.Material
        if (!found.has(side)) found.set(side, [])
        found.get(side)!.push({ mesh: node, parts, mirrored: node.matrixWorld.determinant() < 0 })
      })
      this.cars.push({ root, parts, shown: false })
    }
    for (const [side, meshes] of found) {
      // Rivals of one model share their geometry, and so do their shadows.
      const shapes = new Map<string, T.BufferGeometry>()
      const key = (o: typeof meshes[number]) => o.mesh.geometry.uuid + o.mirrored
      // A modelled body has a plain copy, a tenth of its size, with the same outline.
      for (const o of meshes) if (!shapes.has(key(o))) shapes.set(key(o), shell(plainCopies.get(o.mesh.geometry)?.shade ?? o.mesh.geometry, o.mirrored))
      let vertices = 0, indices = 0
      for (const shape of shapes.values()) {
        vertices += shape.getAttribute('position').count
        indices += shape.index!.count
      }
      const batch = new T.BatchedMesh(meshes.length, vertices, indices, new T.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false }))
      batch.name = 'Grid shadow'
      batch.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
      batch.castShadow = true
      batch.frustumCulled = batch.perObjectFrustumCulled = batch.sortObjects = false
      batch.matrixAutoUpdate = false
      const ids = new Map([...shapes].map(([id, shape]) => [id, batch.addGeometry(shape)]))
      for (const o of meshes) {
        const slot = batch.addInstance(ids.get(key(o))!)
        batch.setVisibleAt(slot, false)
        const material = o.mesh.material as T.Material
        const position = o.mesh.geometry.getAttribute('position') as T.BufferAttribute
        o.parts.push({ mesh: o.mesh, geometry: o.mesh.geometry, depth: o.mesh.customDepthMaterial, position,
          revision: position.version, material, version: material.version, batch, slot })
        o.mesh.castShadow = false
      }
      this.batches.push(batch)
    }
  }

  /** Take the parts' places for one shadow pass. Call it once their world
   *  matrices are up to date. sun is the light's volume, when there is one. */
  follow(sun?: T.Frustum) {
    // Positions stay small, and so stay exact in 32 bits, about the first car.
    const { origin } = this
    for (const batch of this.batches) batch.visible = false
    if (!this.cars.length) return
    origin.setFromMatrixPosition(this.cars[0].root.matrixWorld)
    for (const car of this.cars) {
      const { root, parts } = car
      ball.center.setFromMatrixPosition(root.matrixWorld)
      const shown = root.visible && root.parent !== null && (!sun || sun.intersectsSphere(ball))
      if (!shown && !car.shown) continue
      car.shown = shown
      for (const part of parts) {
        const { mesh, material, batch, slot } = part
        if (mesh === retired) continue
        // Beside the lens a rival has rounder wheels on the same corners (GridDetail.fade). His shadow stays.
        if ((mesh.geometry !== part.geometry && mesh.geometry !== mesh.userData.beside) || mesh.geometry.attributes.position !== part.position || part.position.version !== part.revision ||
            mesh.material !== material || material.version !== part.version || mesh.layers.mask !== 1 || mesh.customDepthMaterial !== part.depth ||
            !plainDepth(mesh)) {
          // A new shape, layer or material may need a different depth draw.
          mesh.castShadow = true
          batch.setVisibleAt(slot, false)
          part.mesh = retired
          continue
        }
        const on = shown && material.visible && reaches(mesh, root)
        batch.setVisibleAt(slot, on)
        if (!on) continue
        batch.visible = true
        place.copy(mesh.matrixWorld)
        const e = place.elements
        e[12] -= origin.x
        e[13] -= origin.y
        e[14] -= origin.z
        batch.setMatrixAt(slot, place)
      }
    }
    for (const batch of this.batches) batch.matrixWorld.makeTranslation(origin)
  }

  dispose() {
    // A stock rival can return in another grid with the same mesh objects.
    for (const car of this.cars) for (const part of car.parts) {
      if (part.mesh !== retired) part.mesh.castShadow = true
    }
    for (const batch of this.batches) {
      batch.dispose()
      ;(batch.material as T.Material).dispose()
      batch.customDepthMaterial!.dispose()
    }
  }
}

const retired = new T.Mesh()
retired.visible = false

// Every step up to the car shows, and the part is still on it.
function reaches(node: T.Object3D | null, root: T.Object3D) {
  for (; node; node = node.parent) {
    if (!node.visible) return false
    if (node === root) return true
  }
  return false
}
