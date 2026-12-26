import * as T from 'three'
import { aheadNow, aheadSteps } from './ahead'
import { materialsOf } from './pristine'
import type { Steps } from './steps'

// The corners of a whole valley are half a gigabyte. The first picture of a
// race sent all of them to the graphics card in one frame, behind the card
// "loading". They go there while the menu rests instead, some at a time.

/** So much goes in one step, unless one list alone is larger. */
const portion = 3e6
/** What it costs to send one at all, counted in the same measure. */
const turn = 6e4
/** Links once in a visit. */
const flat = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false })

const bytes = (a: T.BufferAttribute | T.InterleavedBufferAttribute | null) => a instanceof T.BufferAttribute ? a.array.byteLength : a ? a.data.array.byteLength : 0

/** The pictures these are painted with, some of them known only since their programs were made. */
function picturesOf(canvas: T.WebGLRenderer, roots: readonly T.Object3D[]) {
  const all = new Set<T.Texture>(), add = (value: unknown) => { if (value instanceof T.Texture && !value.isRenderTargetTexture && !(value instanceof T.DepthTexture) && value.version && value.image) all.add(value) }
  for (const root of roots) for (const material of materialsOf(root)) {
    Object.values(material).forEach(add)
    const { uniforms } = canvas.properties.get(material) as { uniforms?: Record<string, T.IUniform> }
    for (const one of Object.values({ ...uniforms, ...(material as Partial<T.ShaderMaterial>).uniforms })) add(one?.value)
  }
  return all
}
/** So many may fail before the rest is left to the first picture of the race. */
const patience = 3
/** Sends those pictures to the card, one in a step. */
export function* pictureSteps(canvas: T.WebGLRenderer, roots: readonly T.Object3D[]): Steps<void> {
  let failed = 0
  for (const picture of picturesOf(canvas, roots)) {
    if (!aheadNow('pictures', () => canvas.initTexture(picture), 'picture ' + picture.name) && ++failed > patience) return
    yield
  }
}

/** Sends the geometry of all that shows below these to the card. Not one triangle is drawn, and nobody's state changes. */
export function* uploadSteps(canvas: T.WebGLRenderer, roots: readonly T.Object3D[]): Steps<void> {
  const all = new Set<T.BufferGeometry>()
  const look = (node: T.Object3D) => {
    if (!node.visible && !(node.parent instanceof T.LOD)) return
    // A shape that changes into another is sent with the weights of its own mesh: the first picture does that.
    if ((node instanceof T.Mesh || node instanceof T.Points || node instanceof T.Line) && !Object.keys(node.geometry.morphAttributes).length) all.add(node.geometry)
    for (const child of node.children) look(child)
  }
  for (const root of roots) look(root)
  const scene = new T.Scene(), lens = new T.Camera(), one = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const mesh = new T.Mesh(new T.BufferGeometry(), flat)
  mesh.frustumCulled = mesh.matrixAutoUpdate = false
  // Nobody measures the shapes for it.
  ;(mesh as { boundingSphere?: T.Sphere }).boundingSphere = new T.Sphere()
  scene.add(mesh)
  /** As if it were drawn, with no corner of it. */
  const send = (geometry: T.BufferGeometry) => {
    const { start, count } = geometry.drawRange, target = canvas.getRenderTarget(), side = canvas.getActiveCubeFace(), level = canvas.getActiveMipmapLevel()
    mesh.geometry = geometry
    geometry.setDrawRange(0, 0)
    try {
      canvas.setRenderTarget(one)
      canvas.render(scene, lens)
    } finally {
      geometry.setDrawRange(start, count)
      canvas.setRenderTarget(target, side, level)
    }
  }
  /** A large one goes list by list. The whole comes last, or at once if somebody calls it off: whoever disposes of it must find its lists. */
  function* inParts(geometry: T.BufferGeometry, lists: [string, T.BufferAttribute | T.InterleavedBufferAttribute][]): Steps<void> {
    const part = new T.BufferGeometry(), there: typeof lists = []
    let gone = false
    const left = () => { gone = true }
    geometry.addEventListener('dispose', left)
    try {
      for (const list of lists) {
        part.setAttribute('position', list[1])
        send(part)
        there.push(list)
        // What the card keeps for the wrapper goes, and the list stays: it is only borrowed.
        part.deleteAttribute('position')
        part.dispose()
        yield
        if (gone) return
      }
    } finally {
      geometry.removeEventListener('dispose', left)
      if (gone) {
        // Its owner could not know of these.
        for (const [name, a] of there) part.setAttribute(name, a)
        if (there.length) send(part)
        part.dispose()
      } else send(geometry)
    }
  }
  let sent = 0, failed = 0
  try {
    for (const geometry of all) {
      const { attributes, index } = geometry, lists = Object.entries(attributes), own = lists.reduce((sum, [, a]) => sum + bytes(a), bytes(index))
      if (sent && sent + own > portion) { yield; sent = 0 }
      const what = 'shape ' + geometry.name
      if (!(own > portion ? yield* aheadSteps('shapes', inParts(geometry, lists), what) : aheadNow('shapes', () => send(geometry), what)) && ++failed > patience) return
      sent += own + turn
    }
  } finally {
    one.dispose()
  }
}
