import * as T from 'three'
import type { Glow } from './lamp-field'
import { followsHome, homeBeats, homesGLSL, homesLit, inTurn, isByHand, roomAt, turnAt, yardByHand, type Room } from './lit-homes'

// Low has no models of the farms: their houses are built by hand (farm-kit.ts). They
// follow the sign of their place as the models do: dark with a candle in one window
// while it is out, and lit from the door outwards when it burns.

type Pose = { matrix: T.Matrix4 }
/** What was built for one dwelling. */
export interface HandHouse { id: string, x: number, z: number, yaw: number, panes: Pose[], halos: Pose[], details: T.Object3D[] }

const at = new T.Vector3(), out = new T.Vector3(), size = new T.Vector3()
type Spot = { x: number, y: number, z: number, nx: number, nz: number, wide: number, high: number }
/** Where a pane sits, seen from its house. */
function spotOf(house: HandHouse, place: T.Vector3, normal: T.Vector3) {
  const c = Math.cos(house.yaw), s = Math.sin(house.yaw), dx = place.x - house.x, dz = place.z - house.z
  return { x: c * dx - s * dz, y: place.y, z: s * dx + c * dz, nx: c * normal.x - s * normal.z, nz: s * normal.x + c * normal.z }
}
function paneSpot(house: HandHouse, { matrix }: Pose): Spot {
  size.setFromMatrixScale(matrix)
  return { ...spotOf(house, at.setFromMatrixPosition(matrix), out.setFromMatrixColumn(matrix, 2).normalize()), wide: size.x, high: size.y }
}
const nearest = (rooms: readonly Room[], p: Omit<Spot, 'wide' | 'high'>) => rooms.reduce<{ room?: Room, d: number }>((best, room) => {
  const d = Math.hypot(room.x - p.x, room.y - p.y, room.z - p.z) + (room.nx * p.nx + room.nz * p.nz > .7 ? 0 : 20)
  return d < best.d ? { room, d } : best
}, { d: Infinity })

/** The glass of the near skin: four corners a pane, kind 2, and whether it is lit. */
function* glassOf(house: HandHouse) {
  const found: T.Mesh[] = []
  for (const detail of house.details) detail.traverse(o => { if ((o as T.Mesh).geometry?.getAttribute('finish')) found.push(o as T.Mesh) })
  for (const mesh of found) {
    const { position, finish, normal } = mesh.geometry.attributes
    for (let i = 0; i < finish.count; i += 4) if (finish.getX(i) === 2 && finish.getY(i) > .5) {
      at.fromBufferAttribute(position, i).lerp(out.fromBufferAttribute(position, i + 2), .5)
      yield { mesh, i, spot: spotOf(house, at, out.fromBufferAttribute(normal, i)) }
    }
  }
}

/** Every window of a house that was built by hand, in the order they come on. */
export function handRooms(house: HandHouse): Room[] {
  const panes = house.panes.map(pose => paneSpot(house, pose))
  // The lamps over the doors are panes too, but thin.
  const doors = panes.filter(p => Math.min(p.wide, p.high) <= .2).map(p => [p.x, p.z]), rooms: Room[] = []
  for (const { x, y, z, nx, nz, wide, high } of panes) if (Math.min(wide, high) > .2) rooms.push(roomAt(x, y, z, nx, nz, true, doors))
  // Doors and the sea room have their glass on the near skin alone.
  for (const { spot } of glassOf(house)) if (nearest(rooms, spot).d > .5) rooms.push(roomAt(spot.x, spot.y, spot.z, spot.nx, spot.nz, true, doors))
  inTurn(rooms)
  return rooms
}

const power = (place: string, wall: string) => /* glsl */`
  float homeOn = 1.;
  if (homeTurn.x > 0.) {
    vec3 home = farmWay((modelMatrix * ${place}).xz);
    homeOn = farmOn(homeTurn.x, home.z);
    if (homeTurn.y > 0.) homeOn = max(homeOn, farmCandle(homeTurn, normalize((mat3(modelMatrix) * ${wall}).xz), home.xy));
  }`
function follow(material: T.Material, change: (vertex: string) => string, name: string) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey === T.Material.prototype.customProgramCacheKey ? '' : material.customProgramCacheKey()
  material.customProgramCacheKey = () => key + ' home ' + name
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer)
    shader.uniforms.farmHomes = homesLit
    shader.vertexShader = 'attribute vec4 homeTurn;\n' + homesGLSL + change(shader.vertexShader)
  }
}
const turnOf = (room?: Room) => room ? [room.turn, room.candle, ...room.past] : [turnAt(homeBeats.porch), 0, 0, 0]

/** The panes and the glow round them of one yard, as they were drawn into it. */
export function panesFollow(scenery: object, mesh: T.InstancedMesh, poses: readonly Pose[], houses: readonly HandHouse[]) {
  // A sector may hold sheds and no house (scenery.ts): they follow the house nearest to them all the same.
  if (!isByHand(scenery)) return
  const turns = new Float32Array(4 * poses.length), halo = mesh.name === 'Farms · halo'
  // What stands in no house, the lamp of the yard, the string over the barn and the windows of the sheds, burns with the lamp of the yard.
  poses.forEach((_, i) => turns[4 * i] = turnAt(homeBeats.yard))
  for (const house of houses) {
    const rooms = handRooms(house), own = new Set(halo ? house.halos : house.panes)
    poses.forEach((pose, i) => {
      if (!own.has(pose)) return
      const { room, d } = nearest(rooms, paneSpot(house, pose))
      turns.set(turnOf(d < .6 ? room : undefined), 4 * i)
    })
  }
  mesh.geometry.setAttribute('homeTurn', new T.InstancedBufferAttribute(turns, 4))
  follow(mesh.material as T.Material, vertex => vertex.replace('#include <color_vertex>', () => `#include <color_vertex>
    ${power('instanceMatrix * vec4(0.,0.,0.,1.)', 'mat3(instanceMatrix) * vec3(0.,0.,1.)')}
    vColor.rgb = ${halo ? 'vColor.rgb * homeOn' : 'mix(vec3(.008,.017,.027),vColor.rgb,homeOn)'};`), halo ? 'halo' : 'pane')
  followsHome(scenery, mesh)
}

/** The near skins of the houses, and the light on the ground. */
export function yardFollows(scenery: object, root: T.Object3D, glows: readonly Glow[], houses: readonly HandHouse[]) {
  for (const house of houses) {
    const rooms = handRooms(house), skins = new Map<T.Mesh, Float32Array>()
    for (const { mesh, i, spot } of glassOf(house)) {
      let turns = skins.get(mesh)
      if (!turns) skins.set(mesh, turns = new Float32Array(4 * mesh.geometry.getAttribute('finish').count))
      const turn = turnOf(nearest(rooms, spot).room)
      for (let k = i; k < i + 4; k++) turns.set(turn, 4 * k)
    }
    for (const [mesh, turns] of skins) {
      mesh.geometry.setAttribute('homeTurn', new T.BufferAttribute(turns, 4))
      follow(mesh.material as T.Material, vertex => vertex.replace('vFinish = finish;', () => `vFinish = finish;
        ${power('vec4(position,1.)', 'normal')}
        vFinish.y *= homeOn;`), 'skin')
      followsHome(scenery, mesh)
    }
  }
  yardByHand(scenery, root, glows)
}
