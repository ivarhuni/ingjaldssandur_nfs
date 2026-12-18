import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { Breakables, type BreakEvent, type Mover } from '../src/arena-breakables'
import { ArcDebris, townDebrisBases } from '../src/arena-debris'
import { TownProps, breakableKinds, kindBase, tapeFace } from '../src/arena-props'
import {
  baseTone, deltaE, hexRgb, lintProps, paintTapeFace, pixelClass, snowWhite, tapeBases, tapeInk, tapeYellow, tapeZone,
} from '../src/arena-signal'
import { townPlan, townUnits, unitSize, type BreakableKind, type TownPlan } from '../src/arena-town-plan'

// The Saga's kinds (story decision Y15): the arena knows them, the crate town places none.
const sagaKinds: readonly BreakableKind[] = ['snow', 'hay', 'paper']
const swap: Partial<Record<BreakableKind, BreakableKind>> = { crate: 'snow', fishCrate: 'hay', parcel: 'paper' }
const sagaPlan: TownPlan = { ...townPlan, sites: townPlan.sites.map(s => ({ ...s, kind: swap[s.kind] ?? s.kind })) }
const blank = () => ({ wood: new T.Texture(), cardboard: new T.Texture(), floor: new T.Texture() })
const atlas = () => ({ ...blank(), snow: new T.Texture(), hay: new T.Texture(), paper: new T.Texture() })
const car = (x: number, z: number, vx: number, vz: number): Mover => ({ slot: 0, x, z, vx, vz, radius: 1.03 })

test('the crate town places none of the Saga kinds; each has a size and a base of its own', () => {
  for (const kind of sagaKinds) {
    assert.ok(breakableKinds.includes(kind), kind + ' is a breakable kind')
    assert.equal(kindBase[kind], kind, kind + ' has its own base')
    const { w, h, d } = unitSize[kind]
    assert.ok(w > 0 && h > 0 && d > 0, kind + ' has a size')
    assert.ok(!townPlan.sites.some(s => s.kind === kind), 'the crate town places no ' + kind)
  }
  assert.deepEqual(new Set(Object.keys(kindBase)), new Set(breakableKinds))
  assert.deepEqual(new Set(Object.values(kindBase)), new Set(tapeBases))
})

test('every base keeps clear of the tape yellow, so the tape stays the one yellow on a face', () => {
  for (const base of tapeBases) {
    for (const colour of [baseTone[base].face, baseTone[base].line]) {
      assert.ok(deltaE(colour, tapeYellow) >= tapeZone, base + ' ' + colour + ' is ' + deltaE(colour, tapeYellow).toFixed(1) + ' from the tape')
      const [r, g, b] = hexRgb(colour).map(v => Math.round(v * 255))
      assert.notEqual(pixelClass(r, g, b), 'tape', base + ' ' + colour + ' never reads as tape')
    }
  }
})

test('each Saga kind passes the A5 lint where a plan places it, wearing its own face', () => {
  const town = new Breakables(sagaPlan), textures = atlas()
  const props = new TownProps(town, true, sagaPlan, textures)
  assert.deepEqual(lintProps(props.declarations()), [])
  for (const kind of sagaKinds) {
    const kit = props.breakables.get(kind)
    assert.ok(kit, kind + ' is drawn')
    const material = kit.mesh.material as T.MeshStandardMaterial
    assert.equal(material.map, textures[kind as 'snow' | 'hay' | 'paper'], kind + ' wears its own face')
    assert.ok(material.emissiveMap, kind + ' carries the tape floor')
    const declared = props.declarations().find(d => d.id === kit.mesh.name)!
    assert.ok(declared.tape && declared.glyph && declared.colours.includes(baseTone[kindBase[kind]].face))
  }
  // An atlas of wood and cardboard only still fits: the Saga kinds wear the card face.
  const borrowed = blank(), plain = new TownProps(new Breakables(sagaPlan), true, sagaPlan, borrowed)
  assert.equal((plain.breakables.get('snow')!.mesh.material as T.MeshStandardMaterial).map, borrowed.cardboard)
  assert.equal(tapeFace(borrowed, 'hay'), borrowed.cardboard)
})

test('every base gets its own face under the same tape band, stripes and crack mark', () => {
  const paint = (base: (typeof tapeBases)[number]) => {
    const calls: string[] = []
    const g = new Proxy({}, {
      get: (_, k) => (...a: unknown[]) => { calls.push(String(k) + JSON.stringify(a)) },
      set: (_, k, v) => { calls.push(String(k) + '=' + JSON.stringify(v)); return true },
    }) as unknown as CanvasRenderingContext2D
    paintTapeFace(g, 256, base)
    return calls
  }
  const band = (calls: string[]) => calls.slice(calls.indexOf('fillStyle=' + JSON.stringify(tapeYellow)))
  const wood = paint('wood')
  for (const base of tapeBases) {
    const calls = paint(base)
    assert.equal(calls[0], 'fillStyle=' + JSON.stringify(baseTone[base].face), base + ' face first')
    assert.ok(calls.includes('strokeStyle=' + JSON.stringify(baseTone[base].line)), base + ' margin lines')
    assert.deepEqual(band(calls), band(wood), base + ' wears the same band')
    assert.ok(band(calls).includes('fillStyle=' + JSON.stringify(tapeInk)))
  }
})

test('debris draws only the bases it is given; Saga pieces fly, then settle to their own tone', () => {
  const town = new Breakables(sagaPlan)
  const meshes = (d: ArcDebris) => { const out: string[] = []; d.root.traverse(o => { if (o instanceof T.InstancedMesh) out.push(o.name) }); return out }
  const crateTown = new ArcDebris(blank())
  assert.deepEqual(crateTown.bases, townDebrisBases)
  assert.equal(meshes(crateTown).length, 4, 'the crate town keeps its four debris meshes')
  const saga = new ArcDebris(atlas(), 64, 64, 20, ['snow', 'hay', 'paper'])
  assert.equal(meshes(saga).length, 6)
  for (const base of ['snow', 'hay', 'paper']) assert.ok(meshes(saga).some(n => n.endsWith(' ' + base + ' pieces')), base)
  // Break one unit of each Saga kind with a fast square hit.
  let tick = 1
  for (const kind of sagaKinds) {
    const site = sagaPlan.sites.findIndex(s => s.kind === kind && !s.base)
    const u = town.units[town.members[site][0]]
    town.touch(tick++, car(u.x - u.w / 2 - .9, u.z, 12, 0))
  }
  const breaks = [...town.events.since(1)].filter((e): e is BreakEvent => e.kind === 'break')
  const kinds = new Set(breaks.map(e => sagaPlan.sites[e.site].kind))
  for (const kind of sagaKinds) assert.ok(kinds.has(kind), kind + ' broke')
  for (const e of breaks) saga.burst(e, town.units[e.unit], kindBase[sagaPlan.sites[e.site].kind])
  assert.ok(saga.active > 0)
  for (let i = 0; i < 360; i++) saga.update(1 / 120)
  assert.equal(saga.active, 0)
  assert.ok(saga.settled > 0 && saga.tapes().every(p => !p.flying && p.tape === 0))
  // Settled snow fades to snow white, not to raw wood.
  let rubble: T.InstancedMesh | undefined
  saga.root.traverse(o => { if (o instanceof T.InstancedMesh && o.name === 'Kassaborgin · settled snow pieces') rubble = o })
  assert.ok(rubble && rubble.count > 0)
  const shader = { vertexShader: T.ShaderLib.standard.vertexShader, fragmentShader: T.ShaderLib.standard.fragmentShader, uniforms: {} as Record<string, { value: T.Color }> }
  ;(rubble.material as T.Material).onBeforeCompile(shader as unknown as T.WebGLProgramParametersWithUniforms, {} as T.WebGLRenderer)
  assert.equal(shader.uniforms.rawTone.value.getHexString(), new T.Color(snowWhite).getHexString())
  // A base this debris does not draw falls back to its first base rather than failing.
  crateTown.burst(breaks[0], town.units[breaks[0].unit], 'snow')
  crateTown.update(1 / 120)
  assert.ok(crateTown.active > 0)
  saga.dispose(); crateTown.dispose()
})

test('the crate town plan and its units are unchanged by the Saga kinds', () => {
  assert.equal(townUnits(townPlan).length, townUnits({ ...townPlan }).length)
  const kinds = new Set(townPlan.sites.map(s => s.kind))
  assert.deepEqual([...kinds].sort(), ['crate', 'fishCrate', 'hoop', 'milkCarton', 'pallet', 'parcel'])
})
