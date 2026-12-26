import * as T from 'three'
import { Coat, dirts, type Dirt } from './coat'
import { farmShape } from './farm-models'
import { farmSurface, farmSurfaces } from './farm-surface'
import type { Told } from './farm-things'
import type { SkyLight } from './sky'

// Brekka after a hard winter: the house of the valley in a coat of storm dirt, green at
// the foot, moss on the roof and salt on the panes. It stands exactly where the valley's
// own house stands, which steps aside for the visit and comes back afterwards.

/** The parts of the house that are washed one by one. */
export const south = 0, yard = 1, roof = 2, panes = 3, rest = 4
const glassMake = farmSurfaces.indexOf('glass'), walls = farmSurfaces.indexOf('render'), calm = ['render', 'smooth', 'iron', 'paint', 'metal', 'wood'].map(n => farmSurfaces.indexOf(n))

/** Salt and flies on a window: thin and grey, only a wiper takes it. */
const smear: Dirt = { a: 0x8d8c80, b: 0xb9b6a6, cover: .88, rough: .9, relief: .0006, scale: .55, soft: .5, torn: [.35, .05, .55, .05] }
const lichen: Dirt = { ...dirts.moss, a: 0x2b3b12, b: 0x8aa03c, relief: .036, scale: .62 }

/** The panes the wiper cleans: the lower row to the yard. */
const low = (x: number, y: number, nx: number) => nx > .5 && x > 3.2 && y < 2.4
/** Three of a model: everything but its glass, its glass, and the panes one can look through. Its own old stains go, or it could never come clean. */
export function split(source: T.BufferGeometry, wash = true) {
  const make = source.attributes.make, index = source.index!, at = source.attributes.position, up = source.attributes.normal, kinds: [number[], number[], number[]] = [[], [], []]
  for (let i = 0; i < index.count; i += 3) {
    const glass = Math.round(make.getX(index.getX(i)) * 255) === glassMake
    const a = index.getX(i), clear = glass && low(at.getX(a), at.getY(a), up.getX(a))
    kinds[clear ? 2 : glass ? 1 : 0].push(a, index.getX(i + 1), index.getX(i + 2))
  }
  return kinds.map((list, k) => {
    const g = new T.BufferGeometry()
    for (const [name, a] of Object.entries(source.attributes) as [string, T.BufferAttribute][]) g.setAttribute(name, a)
    if (!k && wash) {
      const old = make as T.BufferAttribute, own = new T.BufferAttribute((old.array as Uint8Array).slice(), old.itemSize, old.normalized), data = own.array as Uint8Array
      for (let i = 0; i < own.count; i++) if (calm.includes(data[4 * i])) { data[4 * i + 1] *= .16; data[4 * i + 3] *= .30 }
      g.setAttribute('make', own)
      // And its lime is as white as on the day it was made.
      const paint = source.attributes.tint as T.BufferAttribute, white = new T.BufferAttribute((paint.array as Uint8Array).slice(), paint.itemSize, paint.normalized), c = white.array as Uint8Array
      for (let i = 0; i < own.count; i++) if (data[4 * i] === walls && c[4 * i] > 190 && c[4 * i + 2] > 170) { c[4 * i] = 253; c[4 * i + 1] = 252; c[4 * i + 2] = 248 }
      g.setAttribute('tint', white)
    }
    g.setIndex(list)
    g.boundingSphere = source.boundingSphere!.clone()
    return g
  })
}

/** Where they stand in a valley of plain boxes (Low), which has no house by that name: place, turn, and half of its width and depth. */
const plain: Readonly<Record<string, readonly [number, number, number, number, number, number]>> = {
  'Farms · brekka': [-7.43, 41.52, -18.35, .129, 4.6, 7.9], 'Farms · brekka-garage': [17.73, 39.42, -27.73, .230, 0, 0],
  'Farms · brekka-sheepFront': [32.003, 39.416, -34.546, 1.8012, 4.9, 12.4],
}
/** Every box, pane and gutter of a plain house that stands there goes, and comes back with the call it returns. */
function aside(world: T.Object3D, place: T.Matrix4, wide: number, deep: number, clad: boolean) {
  const back: { mesh: T.InstancedMesh, was: Float32Array }[] = [], skins: T.Object3D[] = [], inside = place.clone().invert(), at = new T.Vector3(), m = new T.Matrix4(), none = new T.Matrix4().makeScale(0, 0, 0)
  if (wide) world.traverse(o => {
    // Its cladding is one mesh of its own (brekka-detail.ts), which comes and goes with the distance.
    if (clad && o.name.startsWith('Brekka · white cladding')) skins.push(o.parent instanceof T.LOD ? o.parent : o)
    if (!(o instanceof T.InstancedMesh) || !o.name.startsWith('Farms · ')) return
    let was: Float32Array | undefined
    o.updateWorldMatrix(true, false)
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m)
      at.setFromMatrixPosition(m).applyMatrix4(o.matrixWorld).applyMatrix4(inside)
      if (Math.abs(at.x) > wide || Math.abs(at.z) > deep || at.y < -.6 || at.y > 9) continue
      was ??= (o.instanceMatrix.array as Float32Array).slice()
      o.setMatrixAt(i, none)
    }
    if (was) { back.push({ mesh: o, was }); o.instanceMatrix.needsUpdate = true }
  })
  for (const o of skins) o.visible = false
  return () => { for (const o of skins) o.visible = true; for (const { mesh, was } of back) { (mesh.instanceMatrix.array as Float32Array).set(was); mesh.instanceMatrix.needsUpdate = true } }
}

/** What stands in the valley under this name, taken away for a while. */
export class Borrowed {
  readonly lod?: T.Object3D
  private readonly home: T.Object3D | null = null
  readonly place = new T.Matrix4()
  private readonly undo?: () => void
  constructor(root: T.Object3D, name: string) {
    let top = root
    while (top.parent) top = top.parent
    this.lod = top.getObjectByName(name)
    if (!this.lod) {
      const p = plain[name]
      if (p) { this.place.makeRotationY(p[3]).setPosition(p[0], p[1], p[2]); this.undo = aside(top, this.place, p[4], p[5], name === 'Farms · brekka') }
      return
    }
    this.lod.updateWorldMatrix(true, false)
    this.place.copy(this.lod.matrixWorld)
    this.home = this.lod.parent
    this.lod.removeFromParent()
  }
  get material() { let found: T.Material | undefined; this.lod?.traverse(o => { if (!found && o instanceof T.Mesh) found = o.material as T.Material }); return found }
  back() { if (this.lod && this.home) this.home.add(this.lod); this.undo?.() }
}

/** Things a yard has lying about, put away for a while (farm-things.ts says where each lies in the one mesh). Call the result to put them back. */
export function tidied(root: T.Object3D, yard: string, ids: readonly string[]) {
  let top = root
  while (top.parent) top = top.parent
  const lod = top.getObjectByName(yard), back: (() => void)[] = []
  if (lod instanceof T.LOD) for (const { id, spans } of (lod.userData.things ?? []) as Told[]) if (ids.includes(id)) for (const [level, first, count] of spans) {
    const mesh = lod.levels[level]?.object
    if (!(mesh instanceof T.Mesh) || !mesh.geometry.index) continue
    const { index } = mesh.geometry as T.BufferGeometry, list = index!.array, was = list.slice(first, first + count)
    list.fill(0, first, first + count); index!.needsUpdate = true
    back.push(() => { list.set(was, first); index!.needsUpdate = true })
  }
  return () => { for (const f of back) f() }
}

/** A finish of its own that lives by the valley's clock and lamps. */
export function ownSurface(light: SkyLight, winter: boolean, like?: T.Material) {
  const paint = farmSurface(light, winter)
  if (like?.userData.farm) Object.assign(paint.userData.farm as object, like.userData.farm)
  return paint
}

export class DirtyHouse {
  readonly root = new T.Group()
  readonly coat: Coat
  private readonly borrowed: Borrowed
  constructor(world: T.Object3D, light: SkyLight, winter: boolean, place?: T.Matrix4) {
    const borrowed = this.borrowed = new Borrowed(world, 'Farms · brekka'), { root } = this
    root.name = 'Brekka after the winter'
    root.applyMatrix4(borrowed.lod ? borrowed.place : place ?? borrowed.place)
    world.add(root)
    const shape = farmShape('brekka', 0)
    if (!shape) throw Error('The house of Brekka has no model')
    const [shell, glass, clear] = split(shape).map((g, i) => {
      const mesh = new T.Mesh(g, i === 2 ? new T.MeshStandardMaterial({ name: 'Clear pane', color: 0xdfeef2, roughness: .04, metalness: 0, transparent: true, opacity: .13, depthWrite: false }) : ownSurface(light, winter, borrowed.material))
      mesh.name = ['Brekka: walls and roof', 'Brekka: panes', 'Brekka: panes one looks through'][i]
      mesh.castShadow = i < 2; mesh.receiveShadow = true
      root.add(mesh)
      return mesh
    })
    this.coat = new Coat([{ mesh: shell }, { mesh: glass }, { mesh: clear }], {
      root, points: 30, silt: 0x5b5341,
      dirt: [{ ...dirts.storm, scale: .34 }, lichen, dirts.droppings, smear],
      part: (_x, y, z, nx, ny, nz, mesh) => {
        if (y < -.5) return -1
        if (mesh) return mesh === 2 ? panes : rest
        if (y > 5.2 && ny > .2) return nx > .05 ? roof : rest
        if (y < .05) return rest
        if (nz > .35 && z > 6.4) return south
        if (nx > .35 && _x > 3.2 && _x < 3.95) return yard
        return rest
      },
      pattern: /* glsl */`
        vec4 a = tile(q*.10), b = tile(q*.31 + .3), c = tile(q*1.3);
        if (part > 2.5 && part < 3.5) d = vec4(0.,0.,0.,.86 + .14*b.r);
        else if (p.y > 5.2 && n.y > .2) {
          // The roof: a grey skin, and moss that began at the eaves and on the north side.
          float low = 1. - smoothstep(5.35,6.6,p.y), m = a.r*.62 + b.g*.50 + low*.22 - .05*n.x;
          d.x = .82 + .18*b.b;
          d.y = smoothstep(.44,.72,m)*(.55 + .45*c.g);
          d.z = step(.86,b.a)*smoothstep(.55,.75,c.r);
        } else {
          float low = 1. - smoothstep(.15,1.7,p.y), eave = smoothstep(3.9,5.3,p.y);
          d.x = clamp(.66 + .30*b.r + .20*eave + .18*low,0.,1.);
          d.y = smoothstep(.50,.92,low*.92 + b.r*.42 - .10)*(.5 + .5*c.g);
          d.z = smoothstep(.90,.97,tile(vec2(q.x*.43,q.y*.09)).b)*smoothstep(.45,.7,b.b)*.8;
        }`,
      need: (_x, y, _z, _nx, ny) => y > 5.2 && ny > .2 ? [.9, .55, 0, 0] : [.9, y < .8 ? .5 : 0, 0, 0],
    })
    // The panes want the wiper and nothing else.
    this.coat.need(panes, [0, 0, 0, 1])
  }
  /** A place of the house in the world. */
  at(x: number, y: number, z: number, out = new T.Vector3()) { return out.set(x, y, z).applyMatrix4(this.root.matrixWorld) }
  way(x: number, y: number, z: number, out = new T.Vector3()) { return out.set(x, y, z).transformDirection(this.root.matrixWorld) }
  dispose() {
    this.borrowed.back()
    this.coat.dispose()
    for (const o of this.root.children) if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() }
    this.root.removeFromParent()
  }
}
