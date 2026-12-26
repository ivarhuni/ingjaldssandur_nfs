import * as T from 'three'
import { groundForPaint, paintsFor, replaced } from './paint-ground'
import { plenty, shorten, shortOf, triangles } from './paint-short'

// What the paint of a car can show. Its picture is 256 points to a side, of
// which a player sees a curved and tinted remnant on a door. The whole valley
// went into it: 140 draws and a million and a half triangles a frame, of which
// the river, every stone in it, the rocks on the hills, the sheep and the
// fences changed twenty points between them (lanes/speed-page/p1-worth).
//
// The list holds what can be seen there: the sky and the lamps, the ground,
// the river and the road in one short draw each, and then whatever stands
// largest from where the car is, until the side has what it may cost. The
// nearest cars come before all of that, each in one piece, with the start that
// hangs over them, and the shadow under a car never comes without it.
// Three draws them with the same programs, so nothing links for it.

/** What one side may cost: a grid of cars and the start over it have room. */
export const most = { draws: 25, triangles: 120000 }
/** Anything narrower than this many points of a side stays out. */
const least = 5
/** Points a thing of radius 1 has across at distance 1, half on each side of its middle. */
const points = 256
/** So many cars have their place before any scenery. */
const first = 6
/** A thing smaller than this in metres never reaches `least` where the car can be. */
const crumb = .22
/** More of them in one draw are looked at as one thing among many: grass, stones, a herd. */
const crowd = 400

// Laid out over the whole valley in one draw each: fine as sand from the road.
const scattered = /^(Áin \||Worn rock|Hill streams|Shingle and talus|Fossar|Roadside \||Loose stones|Road markers|Turn panels|span$|direction$|Farm contact shadows|Farms · fence|Farms · poles|Farms · wires|Farms · netting|Creatures ·|Rival lamp glow|Rival signs|Paper in the air|Grains$|Wheel effect)/

/** rest: so many pictures it need not be asked about, for the car cannot have come near enough. wide: points across in the last one. levels: it hangs in a level of detail. car: what it is a part of. taken: it is in this picture. */
interface Thing { node: T.Mesh, centre: T.Vector3, radius: number, rest: number, wide: number, levels: boolean, car?: T.Object3D, taken: boolean }
interface Root { things: Thing[], lights: T.Light[], whole: boolean, stood: boolean, nodes: number, stale: boolean }
const wider = (a: Thing, b: Thing) => b.wide - a.wide
const nearer = (a: Thing, b: Thing) => a.radius / a.wide - b.radius / b.wide
/** The shadow that lies under a car, beside its body (body-ground.ts). */
const under = (node: T.Object3D) => node.name === 'Tyre shadows and sill light'

/** The gantry over the grid and the lamps that hang in it: neither without the other, so both come right after the cars. */
const start = /^Start (steel|drums)$/

const solid = (node: T.Mesh) => !scattered.test(node.name) && !(node.geometry instanceof T.InstancedBufferGeometry)

/** Has the short shapes of all of it made while a menu rests (`shorten`), so that nothing waits for them in a race. */
export function shortenAhead(roots: readonly T.Object3D[]) {
  for (const root of roots) root.traverse(node => {
    if (node instanceof T.Mesh && !(node instanceof T.BatchedMesh) && solid(node) && !(node instanceof T.InstancedMesh && node.count > crowd) && !replaced(root).includes(node) && !node.name.startsWith('ÍslandsDEM') && triangles(node.geometry) >= plenty) shortOf(node.geometry, true)
  })
}

/** A bare group with more children than this is looked through child by child. The race's pickups are 4,500 objects in one. */
const large = 24
/** So many objects are looked through again for one picture: the whole race about twice in a second. */
const again = 200
/** A car gets this many metres on from one picture to the next, at 430 km/h and 30 pictures a second. */
const stride = 4
/** What moves by itself is asked about again after so many pictures, however far off it was. */
const longest = 12

/** Objects walked over since somebody set it to 0. */
let walked = 0
const whole = new T.Sphere(), part = new T.Sphere(), back = new T.Matrix4()
/** The ball round a mesh and all its children, in its own space. */
function reach(node: T.Mesh) {
  if (!node.geometry.boundingSphere) node.geometry.computeBoundingSphere()
  whole.copy(node.geometry.boundingSphere!)
  if (!node.children.length) return whole
  back.copy(node.matrixWorld).invert()
  for (const child of node.children) child.traverse(takeIn)
  return whole
}
function takeIn(o: T.Object3D) {
  walked++
  if (!(o instanceof T.Mesh)) return
  const { geometry } = o as T.Mesh
  if (!geometry.boundingSphere) geometry.computeBoundingSphere()
  whole.union(part.copy(geometry.boundingSphere!).applyMatrix4(o.matrixWorld).applyMatrix4(back))
}

const none = new T.Vector3(), spot = new T.Vector3(), scale = new T.Vector3(), clip = new T.Matrix4(), lens = new T.Frustum(), ball = new T.Sphere()

export class PaintList {
  private roots = new WeakMap<T.Object3D, Root>()
  private cars = new WeakMap<T.Object3D, boolean>()
  private readonly branches: T.Object3D[] = []
  private readonly stood = new T.Vector3(Infinity)
  private readonly units: T.Object3D[] = []
  private readonly near: Thing[] = []
  // Of every car in sight the piece with the most in it: a rival is one piece, and of a player's car it is the painted body.
  private readonly bodies: Thing[] = []
  // What the side may still cost.
  private draws = 0
  private left = 0
  // In a grid no car wears its whole shape: the others and what stands over them need the room.
  private crowded = false
  // What wears a short shape for this picture and its own shapes, and the levels that only this picture shows.
  private readonly worn: T.Mesh[] = []
  private readonly own: T.BufferGeometry[] = []
  private readonly raised: T.Mesh[] = []
  private next = 0
  private scene?: T.Scene

  /** What stands below this child of the scene, looked up again now and then: a race adds and removes things all the time. */
  private look(root: T.Object3D, found: Root) {
    const instead = replaced(root)
    found.whole = !!root.userData.sky
    found.stood = instead.length > 0
    found.stale = false
    found.nodes = 1
    found.lights.length = 0
    let filled = 0
    if (!found.whole) {
      walked = 0
      filled = this.visit(root, found, instead, 0, false, this.owner(root.parent))
      found.nodes = walked
    }
    found.things.length = filled
  }
  /** The parts of a large car are looked through one by one: whose they are is asked once. */
  private owner(parent: T.Object3D | null) {
    if (!parent) return
    let car = this.cars.get(parent)
    if (car === undefined) this.cars.set(parent, car = parent.children.some(under))
    return car ? parent : undefined
  }
  /** Writes over what was found there the last time, and says how many there are now. */
  private visit(node: T.Object3D, found: Root, instead: readonly T.Object3D[], filled: number, levels: boolean, car?: T.Object3D): number {
    walked++
    if (node instanceof T.Light) {
      found.lights.push(node)
      return filled
    }
    if (node instanceof T.BatchedMesh) return solid(node) ? this.note(found, filled, node, none, 1, levels, car) : filled
    if (node instanceof T.Mesh && !instead.includes(node) && !(found.stood && node.name.startsWith('ÍslandsDEM')) && solid(node)) {
      // It comes with everything that hangs in it, so its measure takes them in.
      const { center, radius } = reach(node)
      if (radius * scale.setFromMatrixScale(node.matrixWorld).length() > crumb) return this.note(found, filled, node, center, radius, levels, car)
    }
    levels ||= (node as Partial<T.LOD>).isLOD === true
    const { children } = node
    if (children.some(under)) car = node
    for (const child of children) filled = this.visit(child, found, instead, filled, levels, car)
    return filled
  }
  private note({ things }: Root, at: number, node: T.Mesh, centre: T.Vector3, radius: number, levels: boolean, car?: T.Object3D) {
    const thing = things[at] ??= { node, centre: new T.Vector3(), radius, rest: 0, wide: 0, levels, car, taken: false }
    thing.node = node
    thing.centre.copy(centre)
    thing.radius = radius
    thing.rest = 0
    thing.levels = levels
    thing.car = car
    return at + 1
  }

  /** What is looked through as one: a child of the scene, or each child of a large group. */
  private open(node: T.Object3D) {
    if (node.children.length <= large || node.type !== 'Group' && node.type !== 'Object3D' || node.userData.sky || paintsFor(node)) return void this.branches.push(node)
    if (node.visible) for (const child of node.children) this.open(child)
  }

  /** Everything the camera at eye can show of the scene. The list is only good until the next call. spare: milliseconds for shapes that are still to be made. */
  gather(scene: T.Scene, camera: T.PerspectiveCamera, eye: T.Vector3, spare = .4) {
    const { units, near, bodies, branches } = this
    if (this.scene !== scene) {
      this.scene = scene
      this.roots = new WeakMap()
      this.cars = new WeakMap()
    }
    const { roots } = this
    branches.length = 0
    for (const child of scene.children) this.open(child)
    // A few of them are looked through again for each picture. Nothing comes or goes in the valley itself, and it is large.
    for (let k = 0, nodes = 0; k < branches.length && nodes < again; k++) {
      this.next = (this.next + 1) % branches.length
      const root = roots.get(branches[this.next])
      if (!root || root.stood) continue
      nodes += root.nodes
      root.stale = true
    }
    // Put somewhere else, it has everything to ask again.
    const jumped = this.stood.distanceToSquared(eye) > stride * stride
    this.stood.copy(eye)
    lens.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem)
    units.length = near.length = bodies.length = 0
    shorten(spare)
    this.draws = most.draws
    this.left = most.triangles
    for (const child of branches) {
      let root = roots.get(child)
      if (!root) roots.set(child, root = { things: [], lights: [], whole: false, stood: false, nodes: 1, stale: true })
      if (root.stale) this.look(child, root)
      for (const light of root.lights) if (shown(light, scene, eye)) {
        light.updateWorldMatrix(true, false)
        ;(light as T.SpotLight).target?.updateWorldMatrix(true, false)
        units.push(light)
      }
      if (!child.visible) continue
      if (root.whole) {
        child.updateMatrixWorld()
        units.push(child)
        this.draws--
        continue
      }
      if (root.stood) for (const mesh of groundForPaint(child)) {
        units.push(mesh)
        this.draws--
        this.left -= triangles(mesh.geometry)
      }
      for (const thing of root.things) {
        if (thing.rest && !jumped) {
          thing.rest--
          continue
        }
        const { node, centre, radius } = thing
        // Whatever hangs in hidden company costs no more than this.
        if (!thing.levels && (!node.visible || node.parent && !node.parent.visible)) continue
        if (thing.car && !under(node)) {
          const k = bodies.findIndex(({ car }) => car === thing.car)
          if ((k < 0 || triangles(node.geometry) > triangles(bodies[k].node.geometry)) && shown(node, scene, eye)) bodies[k < 0 ? bodies.length : k] = thing
        }
        beyond = Infinity
        const wide = node instanceof T.InstancedMesh ? widest(node, centre, radius, eye) : node instanceof T.BatchedMesh ? node.userData.wide ?? batch : across(node.matrixWorld, centre, radius, eye)
        if (wide >= least) {
          if (shown(node, scene, eye)) {
            thing.wide = wide
            thing.taken = false
            near.push(thing)
          }
        } else thing.rest = Math.max(0, Math.min(longest, Math.floor(beyond / stride)))
      }
    }
    near.sort(wider)
    // A body beside this lens has no place here, and its shadow has none either.
    let cars = 0
    for (const body of bodies) if (near.includes(body)) bodies[cars++] = body
    bodies.length = cars
    bodies.sort(nearer)
    this.crowded = cars > 3
    for (let k = 0; k < cars && k < first; k++) this.take(bodies[k])
    for (const thing of near) if (start.test(thing.node.name)) this.take(thing)
    for (const thing of near) if (!thing.taken && !(thing.car && under(thing.node))) this.take(thing)
    return units
  }

  /** Into the picture with it, if there is room, and with the body of a car its shadow. */
  private take(thing: Thing) {
    const { node, wide, car } = thing, { geometry } = node, many = node instanceof T.InstancedMesh ? node.count : 1, whole = triangles(geometry)
    // The shadow under a car in the distance is not worth its draw.
    if (this.draws < 1 || this.left < 100 || whole <= 2 && wide < batch) return
    let cost = node instanceof T.BatchedMesh ? batched : whole * many
    if (whole >= plenty && !(node instanceof T.BatchedMesh)) {
      const short = shortOf(geometry)
      if (short) {
        const fine = triangles(short.fine) * many, own = wide > close && cost < this.left * .35 && !(car && this.crowded) ? undefined : wide > middling && fine < this.left ? short.fine : short.rough
        if (own) {
          cost = triangles(own) * many
          if (cost <= this.left) {
            this.worn.push(node)
            this.own.push(geometry)
            node.geometry = own
          }
        }
      }
    }
    if (cost > this.left) return
    this.left -= cost
    this.draws--
    this.units.push(node)
    thing.taken = true
    // The lens of the picture itself has another level of it.
    if (!node.visible) {
      this.raised.push(node)
      node.visible = true
    }
    if (car && this.bodies.includes(thing)) for (const other of this.near) if (other.car === car && under(other.node)) this.take(other)
  }

  /** The picture is taken: everything has its own shape again, and the level that the last lens chose. */
  done() {
    const { worn, own, raised } = this
    for (let k = 0; k < worn.length; k++) worn[k].geometry = own[k]
    for (const node of raised) node.visible = false
    worn.length = own.length = raised.length = 0
  }

  clear() {
    this.roots = new WeakMap()
    this.cars = new WeakMap()
    this.units.length = this.near.length = this.bodies.length = this.branches.length = 0
    this.scene = undefined
  }
}

/** Wide as this a thing keeps its own shape, and down to this its fine one. */
const close = 150, middling = 62
/** Many things of many shapes in one draw: worth their place when nothing larger wants it, or as much as userData.wide says. */
const batch = 40, batched = 9000

const e = new T.Matrix4()
/** How many metres too far away the nearest was that `across` has measured since this was set to Infinity. */
let beyond = Infinity
/** How many points of the lens's picture it is wide, 0 beside it. */
function across({ elements: m }: T.Matrix4, centre: T.Vector3, radius: number, eye: T.Vector3) {
  const { x, y, z } = centre
  ball.center.set(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14])
  ball.radius = radius * Math.sqrt(Math.max(m[0] * m[0] + m[1] * m[1] + m[2] * m[2], m[4] * m[4] + m[5] * m[5] + m[6] * m[6], m[8] * m[8] + m[9] * m[9] + m[10] * m[10]))
  const far = spot.subVectors(ball.center, eye).length(), wide = points * ball.radius / Math.max(ball.radius, far)
  beyond = Math.min(beyond, far - ball.radius * points / least)
  return wide >= least && lens.intersectsSphere(ball) ? wide : 0
}
/** The widest of them. */
function widest(node: T.InstancedMesh, centre: T.Vector3, radius: number, eye: T.Vector3) {
  let wide = 0
  if (node.count <= crowd) for (let i = 0; i < node.count; i++) {
    e.fromArray(node.instanceMatrix.array, i * 16).premultiply(node.matrixWorld)
    wide = Math.max(wide, across(e, centre, radius, eye))
  }
  return wide
}

/** Is o the level of detail for whoever stands at eye? Undefined when nobody chooses it by distance. */
function chosen(o: T.Object3D, eye: T.Vector3) {
  const lod = o.parent as T.LOD | null
  if (lod?.isLOD !== true || !lod.autoUpdate || lod.levels.length < 2) return
  const { levels } = lod
  let k = levels.length - 1
  while (k >= 0 && levels[k].object !== o) k--
  if (k < 0) return
  const far = spot.setFromMatrixPosition(lod.matrixWorld).distanceTo(eye)
  return (k === 0 || far >= levels[k].distance) && (k === levels.length - 1 || far < levels[k + 1].distance)
}
/** Is it, and everything it hangs in, up to this scene, to be seen from eye? What a lens has made of the levels of detail says nothing about that: there are two in a split screen, and the last one left them. */
function shown(node: T.Object3D, scene: T.Object3D, eye: T.Vector3) {
  for (let o: T.Object3D | null = node; o; o = o.parent) {
    if (o === scene) return true
    if (!(chosen(o, eye) ?? o.visible)) return false
  }
  return false
}
