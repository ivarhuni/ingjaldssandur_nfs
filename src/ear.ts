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

// An animal in the picture opens its mouth: a sheep that skips aside, a dog at a
// fence. Whoever moves it says so once, and the sound follows on the same frame.
export interface Call { who: 'ewe' | 'lamb' | 'tern' | 'plover' | 'oystercatcher' | 'raven' | 'eider' | 'dog'; x: number; y: number; z: number; db: number }
/** The voices that will be needed on this course, so that none is made while somebody drives. */
let choir: readonly Call['who'][] = []
export const singersHere = () => choir
export function singing(who: readonly Call['who'][]) { choir = who }

const calls: Call[] = []
export function cryOut(who: Call['who'], x: number, y: number, z: number, db: number) {
  // Nobody is listening in a silent game. Keep the latest few.
  if (calls.length > 5) calls.shift()
  calls.push({who, x, y, z, db})
}
export const nextCry = () => calls.shift()

// The golden turnip has been pulled out of the ground (src/toy-turnip.ts).
let plucked = false
export function pluck() { plucked = true }
export function nextPluck() { const was = plucked; plucked = false; return was }
