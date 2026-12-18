import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as T from 'three'
import { Breakables, outlineSeconds, type Mover } from '../src/arena-breakables'
import { deltaE, flyingTapeSeconds, lintProps, rubbleFadeSeconds, settledCap, tapeYellow, tapeZone } from '../src/arena-signal'
import { TownSet, planeCircle } from '../src/arena-town'
import { townPlan } from '../src/arena-town-plan'

const blank = () => ({ wood: new T.Texture(), cardboard: new T.Texture(), floor: new T.Texture() })
const build = (pieces = 192) => {
  const town = new Breakables()
  return { town, set: new TownSet(town, { textures: blank(), pieces }) }
}
const meshes = (root: T.Object3D) => {
  const out: T.Mesh[] = []
  root.traverse(o => { if (o instanceof T.Mesh) out.push(o) })
  return out
}
const car = (x: number, z: number, vx: number, vz: number): Mover => ({ slot: 1, x, z, vx, vz, radius: 1.03 })

test('every mesh maps to a plan entry and a declared class, and every plan prop is drawn', () => {
  const { set } = build()
  const sites = new Set(townPlan.sites.map(s => s.id)), solids = new Set(townPlan.solids.map(s => s.id))
  const extras = new Set([townPlan.conveyor.id, townPlan.plane.id, townPlan.loop.id, ...townPlan.surfaces.map(s => s.id), ...townPlan.pads.map(p => p.id)])
  const drawnSites = new Set<string>(), drawnSolids = new Set<string>()
  for (const m of meshes(set.root)) {
    const d = m.userData
    assert.ok(['breakable', 'solid', 'car', 'prize'].includes(d.propClass), m.name + ' declares a class')
    const ids: string[] = [...d.sites ?? [], ...d.solids ?? [], ...[d.plan ?? []].flat()]
    assert.ok(ids.length > 0, m.name + ' maps to the plan')
    for (const id of ids) assert.ok(sites.has(id) || solids.has(id) || extras.has(id), m.name + ' -> ' + id)
    if (d.propClass === 'breakable' && d.kind !== 'debris') for (const id of d.sites) drawnSites.add(id)
    for (const id of d.solids ?? []) drawnSolids.add(id)
    if (d.propClass !== 'breakable') {
      const colours = [(m.material as T.MeshStandardMaterial).color.getHex()]
      if (m instanceof T.InstancedMesh && m.instanceColor) {
        const c = new T.Color()
        for (let i = 0; i < m.count; i++) { m.getColorAt(i, c); colours.push(c.getHex()) }
      }
      for (const hex of colours) assert.ok(deltaE(hex, tapeYellow) >= tapeZone, m.name + ' draws ' + hex.toString(16))
    }
  }
  assert.deepEqual([...sites].filter(id => !drawnSites.has(id)), [])
  assert.deepEqual([...solids].filter(id => !drawnSolids.has(id)), [])
  // Every raised surface and boost pad is drawn, and none of them breaks.
  const drawnPlan = new Set(meshes(set.root).flatMap(m => [m.userData.plan ?? []].flat() as string[]))
  for (const id of [...townPlan.surfaces.map(s => s.id), ...townPlan.pads.map(p => p.id)]) assert.ok(drawnPlan.has(id), id + ' is drawn')
  for (const m of meshes(set.root)) if ([m.userData.plan ?? []].flat().some((id: string) => extras.has(id))) assert.notEqual(m.userData.propClass, 'breakable', m.name)
  assert.deepEqual(lintProps(set.declarations()), [])
})

test('original procedural art on the deck only: nothing below it or past its rim, no loaded assets', () => {
  const deck = new T.Group(), { set } = build()
  deck.add(set.root)
  deck.updateMatrixWorld(true)
  set.update(3)
  deck.updateMatrixWorld(true)
  for (const m of meshes(set.root)) {
    if (m instanceof T.InstancedMesh && m.count === 0) continue
    const box = new T.Box3().setFromObject(m, true)
    if (box.isEmpty()) continue
    assert.ok(box.min.y >= -.02, m.name + ' stays above the deck surface')
    const reach = Math.max(Math.hypot(box.min.x, box.min.z), Math.hypot(box.max.x, box.max.z), Math.hypot(box.min.x, box.max.z), Math.hypot(box.max.x, box.min.z))
    assert.ok(reach < 74, m.name + ' stays inside the 74 m deck: ' + reach.toFixed(1))
  }
  assert.equal(deck.children.length, 1, 'the town adds one root and touches nothing else')
  const places = /brekka|sæból|saebol|samkomuh|guðnab|gudnab|þorsteins|thorsteins|flugstöð|airstrip/i
  for (const m of meshes(set.root)) assert.doesNotMatch(m.name, places, 'no real building or landmark is a prop')
  for (const name of ['arena-town', 'arena-debris', 'arena-props']) {
    const source = readFileSync(new URL('../src/' + name + '.ts', import.meta.url), 'utf8')
    assert.doesNotMatch(source, /Loader|\.(png|jpe?g|webp|glb|gltf)['"]|https?:/)
  }
})

test('the debris pool never exceeds its cap and settled rubble stays under 400', () => {
  const { town, set } = build(96)
  let tick = 1, worst = 0, rubble = 0
  // Flatten the whole town twice over, restocking in between.
  for (let round = 0; round < 2; round++) {
    town.blast(tick, 0, 0, 60, 0)
    for (let i = 0; i < 120 * 6; i++) {
      tick++
      if (i % 40 === 0) town.blast(tick, ((i * 7) % 60) - 30, ((i * 13) % 60) - 30, 8, 1)
      town.step(tick, [])
      set.update(1 / 120)
      worst = Math.max(worst, set.debris.active)
      rubble = Math.max(rubble, set.debris.settled)
    }
  }
  assert.ok(worst > 0 && worst <= set.debris.pool, 'active ' + worst)
  assert.ok(rubble > 0 && rubble <= settledCap, 'settled ' + rubble)
})

test('arcs obey A3: tape only in flight, at most 2 s, then fade to raw wood in 0.5 s; restock sweeps its site', () => {
  const { town, set } = build()
  const site = townPlan.sites.findIndex(s => s.id === 'castle-keep')
  const [base] = town.members[site], u = town.units[base]
  town.touch(1, { ...car(u.x - u.w / 2 - .9, u.z, 12, 0), y: u.y })
  let longest = 0
  for (let i = 0; i < 360; i++) {
    set.update(1 / 120)
    for (const p of set.debris.tapes()) {
      if (p.flying) longest = Math.max(longest, p.age)
      else if (p.age > flyingTapeSeconds + rubbleFadeSeconds) assert.equal(p.tape, 0)
    }
  }
  assert.ok(longest > 0 && longest <= flyingTapeSeconds + 1e-9, 'longest flight ' + longest)
  assert.equal(set.debris.active, 0)
  const settled = set.debris.tapes()
  assert.ok(settled.length > 0 && settled.every(p => !p.flying && p.tape === 0))
  // The keep's rubble lies on and around its site; a restock clears the footprint.
  const before = set.debris.settled
  for (let t = 2; town.siteState(site) !== 'standing'; t++) { town.step(t, []); set.update(1 / 120) }
  assert.ok(set.debris.settled < before, 'restock swept rubble off its site')
})

test('the conveyor and the plane deliver every restock, landing as the outline ends', () => {
  const { town, set } = build()
  const post = townPlan.sites.findIndex(s => s.source === 'conveyor')
  const drop = townPlan.sites.findIndex(s => s.source === 'plane' && s.levels === 1)
  for (const s of [post, drop]) town.blast(1, townPlan.sites[s].x, townPlan.sites[s].z, 2, 0)
  const deliveries = set.root.getObjectByName('Kassaborgin · deliveries') as T.InstancedMesh
  const starts = new Map<number, T.Vector3>(), m = new T.Matrix4(), p = new T.Vector3()
  let tick = 2
  const outlines = new Map<number, number>()
  for (; tick < 120 * 30 && (town.siteState(post) !== 'standing' || town.siteState(drop) !== 'standing'); tick++) {
    const head = town.events.head
    town.step(tick, [])
    set.update(1 / 120)
    for (const e of town.events.since(head)) if (e.kind === 'outline') {
      outlines.set(e.site, e.tick)
      deliveries.getMatrixAt(deliveries.count - 1, m)
      starts.set(e.site, p.setFromMatrixPosition(m).clone())
    }
  }
  assert.equal(town.siteState(post), 'standing')
  assert.equal(town.siteState(drop), 'standing')
  const belt = starts.get(post)!, sky = starts.get(drop)!
  assert.ok(Math.hypot(belt.x - townPlan.conveyor.from.x, belt.z - townPlan.conveyor.from.z) < 1.5, 'parcels start on the belt')
  assert.ok(sky.y > townPlan.plane.altitude - 2, 'crates fall from the plane')
  assert.ok(Math.abs(Math.hypot(sky.x, sky.z) - planeCircle) < 2)
  assert.equal(deliveries.count, 0, 'every delivery has landed')
  assert.ok(outlines.size === 2 && outlineSeconds > 0)
})

test('the tyre wall rings all eight flats and a hit flashes only its flat', () => {
  const { set } = build()
  const tyres = set.root.getObjectByName('Kassaborgin · tyre wall') as T.InstancedMesh
  const signal = tyres.geometry.getAttribute('signal') as T.InstancedBufferAttribute
  const flats = new Set<number>(), m = new T.Matrix4(), p = new T.Vector3()
  for (let i = 0; i < tyres.count; i++) {
    tyres.getMatrixAt(i, m)
    p.setFromMatrixPosition(m)
    const a = Math.round(Math.atan2(p.z, p.x) / (Math.PI / 4))
    flats.add((a + 8) % 8)
    const apothem = Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map(n => p.x * Math.cos(n * Math.PI / 4) + p.z * Math.sin(n * Math.PI / 4)))
    assert.ok(Math.abs(apothem - townPlan.apothem - townPlan.wallThickness / 2) < .01)
  }
  assert.equal(flats.size, 8)
  set.hit('wall-3')
  set.update(.05)
  let lit = 0
  for (let i = 0; i < tyres.count; i++) if (signal.getX(i) > 0) lit++
  assert.equal(lit, tyres.count / 8)
  set.dispose()
})

test('every plan solid flashes white when a car hits it', () => {
  const { set } = build()
  const ids = [...townPlan.solids.map(s => s.id), townPlan.conveyor.id, ...townPlan.surfaces.map(s => s.id)]
  const dark = ids.filter(id => { set.hit(id); set.update(.02); return !(set.flashLevel(id) > 0) })
  assert.deepEqual(dark, [])
  set.update(2)
  assert.deepEqual(ids.filter(id => set.flashLevel(id) > 0), [], 'every flash fades')
  set.dispose()
})

test('a restock held by a parked car keeps its delivery off the ground', () => {
  const { town, set } = build()
  const drop = townPlan.sites.findIndex(s => s.source === 'plane' && s.levels === 1)
  const s = townPlan.sites[drop]
  town.blast(1, s.x, s.z, 2, 0)
  const parked: Mover = { slot: 1, x: s.x, z: s.z, vx: 0, vz: 0, radius: 1.03 }
  const deliveries = set.root.getObjectByName('Kassaborgin · deliveries') as T.InstancedMesh
  const m = new T.Matrix4(), p = new T.Vector3()
  // The car rolls onto the site once its outline is up.
  let outlined = false
  for (let tick = 2; tick < 120 * 20; tick++) {
    const head = town.events.head
    town.step(tick, outlined ? [parked] : [])
    set.update(1 / 120)
    outlined ||= town.events.since(head).some(e => e.kind === 'outline' && e.site === drop)
  }
  assert.ok(outlined)
  assert.notEqual(town.siteState(drop), 'standing')
  assert.equal(deliveries.count, 1)
  deliveries.getMatrixAt(0, m)
  assert.ok(p.setFromMatrixPosition(m).y > 2.5, 'hovers above the car: ' + p.y.toFixed(2))
  set.dispose()
})

test('a slow-falling piece still loses its tape within 2 s', async () => {
  const { ArcDebris } = await import('../src/arena-debris')
  const debris = new ArcDebris(blank(), 16, settledCap, 2)
  const town = new Breakables()
  const unit = town.units[town.members[0][0]]
  debris.burst({ kind: 'break', tick: 1, site: 0, unit: town.members[0][0], generation: 1, cause: 'car', driver: 1, x: unit.x, z: unit.z } as never, unit, 'wood')
  let longest = 0
  for (let i = 0; i < 120 * 6; i++) {
    debris.update(1 / 120)
    for (const p of debris.tapes()) if (p.flying) longest = Math.max(longest, p.age)
  }
  assert.ok(longest > 0 && longest <= flyingTapeSeconds + 1e-9, 'longest flight ' + longest)
  assert.equal(debris.active, 0)
  debris.dispose()
})

test('dispose frees every geometry and material and detaches the root', () => {
  const parent = new T.Group(), { set } = build()
  parent.add(set.root)
  const freed = new Set<object>(), owned = new Set<object>()
  for (const m of meshes(set.root)) for (const r of [m.geometry, ...[m.material].flat()]) {
    owned.add(r)
    r.addEventListener('dispose', () => freed.add(r))
  }
  set.dispose()
  assert.equal(freed.size, owned.size)
  assert.equal(parent.children.length, 0)
})

test('a set that made its own tape textures frees them; borrowed textures stay with their owner', t => {
  const context = new Proxy({}, { get: () => () => ({ data: new Uint8ClampedArray(4) }) })
  Object.assign(globalThis, { document: { createElement: () => ({ getContext: () => context }) } })
  t.after(() => { Reflect.deleteProperty(globalThis, 'document') })
  const town = new Breakables(), borrowed = blank()
  const own = new TownSet(town), lent = new TownSet(town, { textures: borrowed })
  const made = Object.values((own as unknown as { textures: Record<string, T.Texture> }).textures)
  const freed = new Set<T.Texture>()
  for (const t of [...made, ...Object.values(borrowed)]) t.addEventListener('dispose', () => freed.add(t))
  own.dispose()
  lent.dispose()
  // A face for each of the five bases, and the floor mask.
  assert.ok(made.length === 6 && made.every(t => freed.has(t)))
  assert.ok(Object.values(borrowed).every(t => !freed.has(t)))
})
