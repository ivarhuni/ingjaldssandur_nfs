import * as T from 'three'
import { brekkaLane } from '../../descent-drives'
import { Way, smooth } from './route'

// Two soft ruts in the snow of the lane, up to the yard. The lane's own paint
// shows the gravel under the wheels, brown in his lamps. Tonight it has snowed
// since, and the wheels of the day have only pressed the snow.

/** Metres from the middle of the right rut: how much of it covers the ground, and
 *  how its walls lean. Outside it the snow lies on over the lane's own edge, which
 *  the wheels of autumn wore bare a metre and a half from the middle. */
const right = [[-.48, 0, 0], [-.32, .38, .1], [-.21, .64, .3], [-.11, .8, .12], [0, .84, 0], [.11, .82, -.12], [.21, .8, -.3], [.34, .78, -.1], [.6, .74, 0], [.78, .64, 0], [.95, .5, 0], [1.2, .24, 0], [1.5, 0, 0]] as const
const left = right.map(([d, much, lean]) => [-d, much, -lean] as const).reverse()
/** At the edge of the yard the ground breaks sharply, and there the rows lie close. */
const wheel = .79, metres = 1, edge = 30, close = .25, past = 2, lift = .035

export function ruts(ground: (x: number, z: number) => number, material: T.Material) {
  const way = new Way(brekkaLane.points.map(p => [p[0], p[1]] as [number, number]), 2), far = Math.floor((way.length - edge) / metres), rows = far + Math.floor((way.length + past - far * metres) / close), n = right.length
  const position: number[] = [], normal: number[] = [], colour: number[] = [], index: number[] = [], tint = new T.Color(), pressed = new T.Color(0xb4b7c0), loose = new T.Color(0xc4c6cf), spot = { x: 0, z: 0, yaw: 0 }
  const from = way.at(0), root = { x: from.x, y: ground(from.x, from.z), z: from.z }
  for (let r = 0; r <= rows; r++) {
    const s = r < far ? r * metres : far * metres + (r - far) * close, { yaw } = way.at(s, spot), c = Math.cos(yaw), sn = Math.sin(yaw), over = Math.max(0, s - way.length), x = spot.x + sn * over, z = spot.z - c * over
    // It runs out under the trodden snow of the yard.
    const ends = smooth(s, 1, 8) * (1 - smooth(s, way.length, way.length + past))
    for (const side of [-1, 1]) {
      const height = (d: number) => ground(x + c * (side * wheel + d), z + sn * (side * wheel + d)), a = height(-.48), b = height(.48)
      for (const [d, much, lean] of side < 0 ? left : right) {
        const u = side * wheel + d, l = 1 / Math.hypot(lean, 1)
        position.push(x + c * u - root.x, (r >= far || Math.abs(d) > .48 ? height(d) : a + (b - a) * (d + .48) / .96) + lift - root.y, z + sn * u - root.z)
        normal.push(c * lean * l, l, sn * lean * l)
        tint.copy(loose).lerp(pressed, smooth(.34 - Math.abs(d), 0, .2))
        colour.push(tint.r, tint.g, tint.b, much * ends)
      }
    }
    if (r) for (const k of [0, n]) for (let j = 0; j < n - 1; j++) { const q = 2 * n * r + k + j, p = q - 2 * n; index.push(p, p + 1, q, p + 1, q + 1, q) }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colour, 4))
  geometry.setIndex(index)
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'Heim fyrir jól · hjólför'
  mesh.position.set(root.x, root.y, root.z)
  mesh.receiveShadow = true
  mesh.renderOrder = -1
  return mesh
}
