// Where the world is heard from. The camera that draws the picture writes it on
// every frame, whatever the mode, so the sea is where the sea is. It is apart
// from impacts.listen (src/impact-events.ts): that one decides how loud a boom
// is, and only some modes ask for it.

export interface Ear {
  x: number; y: number; z: number
  // Unit vector out of the right ear, along the ground.
  rightX: number; rightZ: number
  // Counts up on every write. 0: nobody has drawn a world yet.
  frame: number
}
export const ear: Ear = {x: 0, y: 0, z: 0, rightX: 1, rightZ: 0, frame: 0}

// matrix: the first eleven numbers of a camera's world matrix, or any three
// unit axes followed by a place.
export function placeEar(x: number, y: number, z: number, rightX: number, rightZ: number) {
  const flat = Math.hypot(rightX, rightZ)
  if (!(flat > 1e-4) || !Number.isFinite(x + y + z)) return
  ear.x = x
  ear.y = y
  ear.z = z
  ear.rightX = rightX / flat
  ear.rightZ = rightZ / flat
  ear.frame++
}
interface Lens { position: {x: number; y: number; z: number}; quaternion: {x: number; y: number; z: number; w: number} }
export function earAt({position: p, quaternion: {x, y, z, w}}: Lens) {
  placeEar(p.x, p.y, p.z, 1 - 2 * (y * y + z * z), 2 * (x * z - y * w))
}
export function leaveWorld() {
  ear.frame = 0
  for (const bell of Object.values(bells)) bell.frame = 0
}

// Sounds that belong to one animal or thing in the world, such as the bell on
// Kolla's collar. Whoever draws it says where it is on each frame, and it falls
// silent by itself when nobody does.
export const bells = {kolla: {x: 0, y: 0, z: 0, pace: 0, frame: 0}}
export function ring(name: keyof typeof bells, x: number, y: number, z: number, pace = 0) {
  const bell = bells[name]
  bell.x = x
  bell.y = y
  bell.z = z
  bell.pace = pace
  bell.frame = ear.frame + 1
}

// The flock that stands in the scene, x and z of one sheep after the other.
let flock: readonly number[] = []
export const sheepNearby = () => flock
export function grazing(places: readonly number[]) { flock = places }
