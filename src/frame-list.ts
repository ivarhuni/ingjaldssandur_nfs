import * as T from 'three'

// Three walks every object of a scene four times a picture: to rebuild its
// matrices, to cull it, and again for the shadow map, and twice over with
// two players. Two thirds of a race's objects are landscape that never
// moves, and most of the rest are weapons and wheels nobody can see yet.
//
// A FrameList keeps the still landscape as one flat table of world bounds.
// It hands Three a short list of what the lens and the sun can reach, and
// leaves hidden objects' matrices alone until they are shown. Three still
// sorts, lights and draws, so the picture is the same.
//
// The rules a scene has to follow:
// - Below a still root, an object with matrixAutoUpdate off does not move.
//   Code that does move one calls moved(node) afterwards.
// - Objects may be shown, hidden, added and removed freely anywhere.
// - A hidden object's matrixWorld is old. Read it through getWorldPosition,
//   localToWorld or updateWorldMatrix(true, ...), which refresh it first.

/** Objects only the shadow map draws. They never enter the scene. */
export interface ShadowBatches {
  readonly batches: readonly T.Object3D[]
  follow(sun?: T.Frustum): void
  dispose(): void
}

const lists = new WeakMap<T.Object3D, FrameList>()
const sharing = new WeakSet<T.WebGLRenderer>()
const ownUpdate = T.Object3D.prototype.updateMatrixWorld
const ball = new T.Sphere(), part = new T.Sphere()

type Drawable = T.Object3D & { geometry: T.BufferGeometry, boundingSphere?: T.Sphere | null }
const draws = (o: T.Object3D) => o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Points || o instanceof T.Sprite

// How an object stood when its matrix was last built from its place, turn and
// size, and under whom. The last number says whether that is still its matrix:
// whoever else rebuilds one, a pose for a picture or a measurement, clears it.
type Posed = T.Object3D & { posed?: Float64Array, under?: T.Object3D | null }
const built = T.Object3D.prototype.updateMatrix
T.Object3D.prototype.updateMatrix = function (this: Posed) {
  if (this.posed) this.posed[10] = 0
  built.call(this)
}
/** Rebuilds its matrix if it stands differently from the last time, and says so. */
function turned(node: Posed) {
  const { position: p, quaternion: q, scale: s } = node, at = node.posed ??= new Float64Array(11)
  if (at[10] && at[0] === p.x && at[1] === p.y && at[2] === p.z && at[3] === q.x && at[4] === q.y && at[5] === q.z && at[6] === q.w &&
      at[7] === s.x && at[8] === s.y && at[9] === s.z && node.under === node.parent) return false
  node.updateMatrix()
  at[0] = p.x; at[1] = p.y; at[2] = p.z; at[3] = q.x; at[4] = q.y; at[5] = q.z; at[6] = q.w
  at[7] = s.x; at[8] = s.y; at[9] = s.z; at[10] = 1
  node.under = node.parent
  return true
}
const world = new T.Matrix4()

/** The world matrices of everything that shows. A hidden branch is marked
 *  instead of rebuilt, so it catches up as a whole when it is shown. What
 *  stands as it stood is not rebuilt either. live: something above it moves by
 *  itself, so Three would rebuild it every time. Code that writes into a matrix
 *  down there need not say so. */
export function updateShown(node: T.Object3D, force = false, live = force) {
  // Cameras and skinned meshes add work of their own.
  if (node.updateMatrixWorld !== ownUpdate) return node.updateMatrixWorld(force || live)
  if (node.matrixAutoUpdate) {
    live = true
    if (turned(node)) force = true
  }
  if (node.matrixWorldNeedsUpdate) force = live = true
  if (force || live && !(node.matrixAutoUpdate && node.matrixWorldAutoUpdate)) {
    if (!node.matrixWorldAutoUpdate) force = true
    else {
      const own = force ? node.matrixWorld : world
      if (node.parent) own.multiplyMatrices(node.parent.matrixWorld, node.matrix)
      else own.copy(node.matrix)
      if (!force && !world.equals(node.matrixWorld)) {
        node.matrixWorld.copy(world)
        force = true
      }
    }
    node.matrixWorldNeedsUpdate = false
  }
  // Three picks a level of detail after the matrices are done.
  const all = (node as Partial<T.LOD>).isLOD === true
  const { children } = node
  for (let i = 0; i < children.length; i++) {
    const child = children[i]
    if (child.visible || all) updateShown(child, force, live)
    else child.matrixWorldNeedsUpdate = true
  }
}

function shown(node: T.Object3D | null) {
  for (; node; node = node.parent) if (!node.visible) return false
  return true
}

// One still root. A unit is the topmost object that Three can draw or light
// with: it goes to Three whole, children included.
class Still {
  readonly units: T.Object3D[] = []
  readonly movers: T.Object3D[] = []
  readonly levels: T.LOD[] = []
  private bounds = new Float64Array()
  private readonly unitOf = new Map<T.Object3D, number>()
  private readonly watched: T.Object3D[] = []

  constructor(readonly root: T.Object3D, private readonly changed: () => void) {
    root.updateMatrixWorld(true)
    this.visit(root)
    this.bounds = new Float64Array(this.units.length * 4)
    for (let i = 0; i < this.units.length; i++) this.measure(i)
  }

  // A cached valley outlives a race. A removed child can also be borrowed by
  // the next one, so unhook the original nodes, not just today's subtree.
  private watch(node: T.Object3D) {
    node.addEventListener('childadded', this.changed)
    node.addEventListener('childremoved', this.changed)
    this.watched.push(node)
  }

  dispose() {
    for (const node of this.watched) {
      node.removeEventListener('childadded', this.changed)
      node.removeEventListener('childremoved', this.changed)
    }
    this.watched.length = 0
  }

  private visit(node: T.Object3D) {
    // An object that moves by itself keeps its whole branch live.
    if (node.matrixAutoUpdate) {
      this.movers.push(node)
      this.units.push(node)
      return
    }
    this.watch(node)
    if (draws(node) || node instanceof T.Light || (node instanceof T.Group && node.renderOrder !== 0)) {
      const index = this.units.push(node) - 1
      const keep = (o: T.Object3D) => {
        this.unitOf.set(o, index)
        for (const child of o.children) {
          if (child.matrixAutoUpdate) this.movers.push(child)
          else {
            this.watch(child)
            keep(child)
          }
        }
      }
      keep(node)
      return
    }
    if (node instanceof T.LOD) this.levels.push(node)
    for (const child of node.children) this.visit(child)
  }

  // The same spheres Three tests. A unit it would not cull, or that holds
  // something which can move or change level, always goes through.
  private measure(i: number) {
    const unit = this.units[i]
    let open = false
    ball.makeEmpty()
    const add = (o: T.Object3D) => {
      if (open) return
      if (o.matrixAutoUpdate || o instanceof T.Light || o instanceof T.LOD || o instanceof T.Sprite ||
          o instanceof T.SkinnedMesh || (draws(o) && !o.frustumCulled)) {
        open = true
        return
      }
      if (draws(o)) {
        const d = o as Drawable
        if (d.boundingSphere === null) (d as unknown as T.InstancedMesh).computeBoundingSphere()
        if (d.boundingSphere === undefined && !d.geometry.boundingSphere) d.geometry.computeBoundingSphere()
        part.copy(d.boundingSphere ?? d.geometry.boundingSphere!).applyMatrix4(d.matrixWorld)
        if (o === unit) ball.copy(part)
        else ball.union(part)
      }
      for (const child of o.children) add(child)
    }
    add(unit)
    const { center } = ball
    this.bounds.set([center.x, center.y, center.z, open ? Infinity : ball.radius], i * 4)
  }

  moved(node: T.Object3D) {
    node.updateMatrixWorld(true)
    const again = new Set<number>()
    for (let o: T.Object3D | null = node; o; o = o.parent) if (this.unitOf.has(o)) again.add(this.unitOf.get(o)!)
    node.traverse(o => { if (this.unitOf.has(o)) again.add(this.unitOf.get(o)!) })
    for (const i of again) this.measure(i)
  }

  refresh() {
    for (const mover of this.movers) {
      if (shown(mover)) updateShown(mover)
      else mover.matrixWorldNeedsUpdate = true
    }
  }

  // Three moves each level of detail that shows, near the lens or not.
  settle(camera: T.Camera) {
    for (const lod of this.levels) if (lod.autoUpdate && shown(lod)) lod.update(camera)
  }

  reach(into: T.Object3D[], frustum: T.Frustum | undefined, casting: boolean, cutouts: T.Object3D[]) {
    const { units, bounds } = this
    const planes = frustum?.planes
    next: for (let i = 0, j = 0; i < units.length; i++, j += 4) {
      const unit = units[i]
      if (planes) {
        const x = bounds[j], y = bounds[j + 1], z = bounds[j + 2], r = -bounds[j + 3]
        for (let k = 0; k < 6; k++) {
          const { normal, constant } = planes[k]
          if (normal.x * x + normal.y * y + normal.z * z + constant < r) continue next
        }
      }
      if (casting && !unit.castShadow && !unit.children.length) continue
      if (!shown(unit)) continue
      // Draw the opaque landscape and car batches first. Silhouettes
      // that discard can then test against the finished opaque depth.
      const m = casting && unit instanceof T.Mesh ? unit.material : undefined
      if (m && (m.alphaTest || m.alphaToCoverage || m.alphaHash)) cutouts.push(unit)
      else into.push(unit)
    }
  }
}

export class FrameList {
  private stills = new Map<T.Object3D, Still>()
  private stale = true
  private whole = 0
  private readonly waiting = new Set<T.Object3D>()
  private own?: T.Object3D[]
  private extra?: ShadowBatches
  private readonly seen: T.Object3D[] = []
  private readonly casters: T.Object3D[] = []
  private readonly cutouts: T.Object3D[] = []
  private readonly clip = new T.Matrix4()
  private readonly lens = new T.Frustum()

  constructor(private readonly scene: T.Scene, private readonly roots: readonly T.Object3D[]) {
    lists.get(scene)?.detach()
    lists.set(scene, this)
    scene.updateMatrixWorld = force => this.update(force)
    scene.onBeforeRender = (renderer, _scene, camera) => this.gather(renderer, camera)
    scene.onAfterRender = () => this.release()
  }

  detach() {
    this.release()
    for (const still of this.stills.values()) still.dispose()
    this.stills.clear()
    this.waiting.clear()
    this.extra?.dispose()
    this.extra = undefined
    if (lists.get(this.scene) !== this) return
    lists.delete(this.scene)
    for (const hook of ['updateMatrixWorld', 'onBeforeRender', 'onAfterRender']) Reflect.deleteProperty(this.scene, hook)
  }

  /** Give the scene its own children back. */
  release() {
    if (!this.own) return
    this.scene.children = this.own
    this.own = undefined
    this.seen.length = this.casters.length = 0
  }

  mark(node: T.Object3D) { this.waiting.add(node) }

  /** Draw these into every shadow map, and dispose of them with the list. */
  cast(extra: ShadowBatches) {
    this.extra?.dispose()
    this.extra = extra
  }

  /** Draw with Three's own walk, every object up to date, hidden or not. */
  plainly<R>(draw: () => R) {
    this.whole++
    try {
      return draw()
    } finally {
      this.whole--
    }
  }

  private changed = () => { this.stale = true }

  private measure() {
    this.stale = false
    this.waiting.clear()
    for (const still of this.stills.values()) still.dispose()
    this.stills = new Map(this.roots.filter(root => root.parent === this.scene).map(root => [root, new Still(root, this.changed)]))
  }

  private update(force?: boolean) {
    const { scene } = this
    this.release()
    if (force || this.whole || scene.matrixAutoUpdate || scene.matrixWorldNeedsUpdate) {
      // A moved scene carries the landscape and its bounds with it.
      if (force || scene.matrixAutoUpdate || scene.matrixWorldNeedsUpdate) this.stale = true
      ownUpdate.call(scene, force)
      return
    }
    if (this.stale) this.measure()
    for (const node of this.waiting) {
      for (const still of this.stills.values()) if (within(node, still.root)) still.moved(node)
    }
    this.waiting.clear()
    for (const child of scene.children) {
      const still = this.stills.get(child)
      if (still) still.refresh()
      else if (child.visible) updateShown(child)
      else child.matrixWorldNeedsUpdate = true
    }
  }

  private gather(renderer: T.WebGLRenderer, camera: T.Camera) {
    // Without the shadow pass below, the sun would see the lens's list.
    if (this.whole || !sharing.has(renderer)) return
    this.release()
    if (this.stale) this.measure()
    this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.lens.setFromProjectionMatrix(this.clip, T.WebGLCoordinateSystem, camera.reversedDepth)
    for (const still of this.stills.values()) if (still.root.visible) still.settle(camera)
    const own = this.scene.children
    this.fill(this.seen, own, this.lens, false)
    this.own = own
    this.scene.children = this.seen
  }

  // The live roots keep their place, so lights reach Three in their order.
  private fill(into: T.Object3D[], own: readonly T.Object3D[], frustum: T.Frustum | undefined, casting: boolean, plain = false) {
    into.length = 0
    for (const child of own) {
      const still = plain ? undefined : this.stills.get(child)
      if (still) still.reach(into, frustum, casting, this.cutouts)
      else into.push(child)
    }
  }

  shadows(lights: readonly T.Light[], draw: () => void) {
    // A plain draw keeps the scene's own children, all of them.
    const listed = this.own
    if ((!listed && !this.extra) || !lights.length) return draw()
    const [light] = lights
    let sun: T.Frustum | undefined
    if (lights.length === 1 && light instanceof T.DirectionalLight) {
      light.shadow.updateMatrices(light)
      sun = light.shadow.getFrustum()
    }
    this.own ??= this.scene.children
    this.cutouts.length = 0
    this.fill(this.casters, this.own, sun, true, !listed)
    if (this.extra) {
      this.extra.follow(sun)
      this.casters.push(...this.extra.batches)
    }
    for (const cutout of this.cutouts) this.casters.push(cutout)
    this.scene.children = this.casters
    // The lens's list is already sorted by now: nothing reads it again.
    try {
      draw()
    } finally {
      this.release()
    }
  }
}

function within(node: T.Object3D, root: T.Object3D) {
  for (let o: T.Object3D | null = node; o; o = o.parent) if (o === root) return true
  return false
}

/** Let this renderer's shadow pass draw from the scene's frame list. */
export function shareFrameLists(renderer: T.WebGLRenderer, prepareSun?: (r: T.WebGLRenderer, light: T.DirectionalLight) => void) {
  const map = renderer.shadowMap
  if (sharing.has(renderer) || typeof map?.render !== 'function') return
  const render = map.render
  map.render = (lights, scene, camera) => {
    // Mirrors and paint reuse the last map. Match Three's early return before
    // gathering the sun's cells or rewriting every car's batch matrices.
    const list = lists.get(scene)
    // The first probe can precede the first sun draw. Three's fallback
    // for a sampler array is a colour texture, illegal for sampler2DShadow.
    // Supply the depth attachment even when this view skips the casters.
    if (map.enabled && prepareSun) for (const light of lights) {
      if (light instanceof T.DirectionalLight && !light.shadow.map)
        prepareSun(renderer, light)
    }
    if (map.enabled === false || (map.autoUpdate === false && map.needsUpdate === false)) {
      list?.release()
      return render.call(map, lights, scene, camera)
    }
    const draw = () => render.call(map, lights, scene, camera)
    if (list) list.shadows(lights, draw)
    else draw()
  }
  sharing.add(renderer)
}

/** Say that a still object moved: its world matrix and bounds are rebuilt
 *  before the next picture. Call it after changing the position, rotation
 *  or scale, or after replacing the geometry. */
export function moved(node: T.Object3D) {
  if (!node.matrixAutoUpdate) node.updateMatrix()
  let top = node
  while (top.parent) top = top.parent
  lists.get(top)?.mark(node)
}

/** Draws inside show these and nothing else, lights included. Their own world
 *  matrices have to be up to date: nobody walks the scene for them. */
export function drawOnly<R>(scene: T.Scene, units: T.Object3D[], draw: () => R) {
  const list = lists.get(scene)
  list?.release()
  const { children, matrixWorldAutoUpdate } = scene
  scene.children = units
  scene.matrixWorldAutoUpdate = false
  try {
    return list ? list.plainly(draw) : draw()
  } finally {
    scene.children = children
    scene.matrixWorldAutoUpdate = matrixWorldAutoUpdate
  }
}

/** Draws inside run through Three's own walk of the whole scene. */
export function drawWhole<R>(scene: T.Object3D, draw: () => R) {
  const list = lists.get(scene)
  return list ? list.plainly(draw) : draw()
}
