import * as T from 'three'
import { linkAhead } from './link-ahead'

// Places where no grass stands for as long as something is there: a slab of concrete, a
// lawn that has just been cut, a yard full of people. The map the grass grows from
// (meadow-plan.ts) is printed with them, so blades, flowers and hay all keep out at once.
//
//   const undo = clearGround({ x, z, long: 20, wide: 11, left: 0 }, { x, z, long: 40, wide: 24, left: .4, edge: 2 })

export interface Clearing {
  /** The middle in the valley, metres along x and z before it is turned, and how it is turned. */
  x: number, z: number, long: number, wide: number, yaw?: number
  /** How much of the height of the grass is left there, 0 to 1. */
  left?: number
  /** Metres over which the grass comes back. */
  edge?: number
}
const list = new Set<Clearing>()
/** Goes up by one when the list changes: a map that knows another number is out of date. */
export const clearings = { turn: 0 }
export function clearGround(...places: Clearing[]) {
  for (const p of places) list.add(p)
  clearings.turn++
  return () => { let any = false; for (const p of places) any = list.delete(p) || any; if (any) clearings.turn++ }
}

const linked = new WeakSet<T.WebGLRenderer>()
let sheet: { scene: T.Scene, mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>, turn: number } | undefined
function make() {
  const material = new T.ShaderMaterial({ name: 'Cleared ground', depthTest: false, depthWrite: false, toneMapped: false, side: T.DoubleSide, transparent: true,
    blending: T.CustomBlending, blendSrc: T.ZeroFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.SrcAlphaFactor,
    vertexShader: `attribute vec4 lot; attribute vec2 half2, spot; varying vec4 vLot; varying vec2 vHalf, vSpot;
      void main() { vLot = lot; vHalf = half2; vSpot = spot; gl_Position = projectionMatrix * viewMatrix * vec4(position,1.); }`,
    fragmentShader: `layout(location = 1) out highp vec4 herb;
      varying vec4 vLot; varying vec2 vHalf, vSpot;
      void main() {
        vec2 d = abs(vSpot) - vHalf;
        float away = length(max(d,0.)) + min(max(d.x,d.y),0.) + vLot.y*.30*(sin(vSpot.x*1.7 + 2.*sin(vSpot.y*.9)) + sin(vSpot.y*2.3 + 1.7*sin(vSpot.x*1.1)))*.5;
        gl_FragColor = vec4(0.,0.,0.,mix(vLot.x,1.,smoothstep(0.,vLot.y,away)));
        herb = gl_FragColor;
      }` })
  const mesh = new T.Mesh(new T.BufferGeometry(), material), scene = new T.Scene()
  mesh.frustumCulled = false
  scene.add(mesh)
  return { scene, mesh, turn: -1 }
}
/** Into a map of the ground seen from above, over what is drawn there. */
export function printClearings(renderer: T.WebGLRenderer, camera: T.Camera) {
  if (!list.size && linked.has(renderer)) return
  sheet ??= make()
  const { scene, mesh } = sheet
  // The first map of a valley is printed behind the loading screen. Whoever clears a place while people play finds the program there.
  if (!linked.has(renderer)) { linked.add(renderer); linkAhead(renderer, scene, camera) }
  if (!list.size) return
  if (sheet.turn !== clearings.turn) {
    sheet.turn = clearings.turn
    const at: number[] = [], spot: number[] = [], half: number[] = [], lot: number[] = [], index: number[] = []
    for (const { x, z, long, wide, yaw = 0, left = 0, edge = .2 } of list) {
      const c = Math.cos(yaw), s = Math.sin(yaw), first = at.length / 3, e = edge * 1.4
      for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const u = i * (long / 2 + e), v = j * (wide / 2 + e); at.push(x + c * u + s * v, 0, z - s * u + c * v); spot.push(u, v); half.push(long / 2, wide / 2); lot.push(left, edge, 0, 0) }
      index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2)
    }
    mesh.geometry.dispose()
    const g = mesh.geometry = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('spot', new T.Float32BufferAttribute(spot, 2)); g.setAttribute('half2', new T.Float32BufferAttribute(half, 2)); g.setAttribute('lot', new T.Float32BufferAttribute(lot, 4)); g.setIndex(index)
  }
  const clear = renderer.autoClear
  renderer.autoClear = false
  renderer.render(scene, camera)
  renderer.autoClear = clear
}
