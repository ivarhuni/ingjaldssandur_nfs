import { fleckTint, townEffects } from '../src/arena-fleck'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { Breakables, type Mover } from '../src/arena-breakables'
import { TownProps, breakableKinds, signalMaterial, solidPaint } from '../src/arena-props'
import {
  deltaE, highlightCount, highlighted, lintProps, nearTape, pixelClass, tapeCoverage, tapeYellow, tapeZone,
} from '../src/arena-signal'
import { townPlan } from '../src/arena-town-plan'

const blank = () => ({ wood: new T.Texture(), cardboard: new T.Texture(), floor: new T.Texture() })
const kit = (motion = true) => {
  const town = new Breakables()
  return { town, props: new TownProps(town, motion, townPlan, blank()) }
}
const car = (x: number, z: number, vx: number, vz: number): Mover => ({ slot: 0, x, z, vx, vz, radius: 1.03 })

test('the reserved zone matches the decision: today\'s arena effects sit inside it', () => {
  assert.equal(deltaE(tapeYellow, tapeYellow), 0)
  assert.equal(deltaE(0xffc035, tapeYellow).toFixed(1), '8.9')
  assert.equal(deltaE(0xffb228, tapeYellow).toFixed(1), '13.6')
  assert.equal(deltaE('#ffca44', tapeYellow).toFixed(1), '11.0')
  assert.ok(nearTape(0xffc035) && !nearTape(0xd7263d) && !nearTape('#ac0922'))
  const problems = lintProps([
    { id: 'bale', class: 'prize', colours: [0xffc035] },
    { id: 'tedder', class: 'solid', colours: [0xffb228] },
    { id: 'mystery', colours: [0x2f80ed] },
    { id: 'taped wall', class: 'solid', colours: [0xd7263d], tape: true },
    { id: 'bare crate', class: 'breakable', colours: [tapeYellow], tape: true },
    { id: 'car', class: 'car', colours: ['#ac0922', 0x1d1f22] },
  ])
  assert.deepEqual(problems.map(p => p.split(':')[0]), ['bale', 'tedder', 'mystery', 'taped wall', 'bare crate'])
})

test('the kit passes the A5 lint, checked on the colours each mesh actually draws', () => {
  const { props } = kit()
  assert.deepEqual(lintProps(props.declarations()), [])
  let meshes = 0
  props.root.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    meshes++
    const cls = o.userData.propClass
    assert.ok(['breakable', 'solid', 'car', 'prize'].includes(cls), o.name + ' declares a class')
    if (cls === 'breakable') {
      assert.ok(o.material.map && o.material.emissiveMap, o.name + ' wears the tape')
      return
    }
    const drawn = [o.material.color.getHex()]
    if (o instanceof T.InstancedMesh && o.instanceColor) {
      const c = new T.Color()
      for (let i = 0; i < o.count; i++) { o.getColorAt(i, c); drawn.push(c.getHex()) }
    }
    for (const hex of drawn) assert.ok(deltaE(hex, tapeYellow) >= tapeZone, o.name + ' draws ' + hex.toString(16))
    assert.equal(o.material.map ?? null, null, o.name + ' has no tape texture')
  })
  const placed = breakableKinds.filter(kind => townPlan.sites.some(s => s.kind === kind))
  assert.ok(meshes >= placed.length + Object.keys(solidPaint).length)
})

test('tape covers at least 60% of every face at 3:1 yellow to black (A1)', () => {
  const c = tapeCoverage()
  assert.ok(c.tape >= .6)
  assert.ok(Math.abs(c.yellow / c.ink - 3) < 1e-9)
  assert.ok(c.yellow > c.wood, 'more tape yellow than wood on every face')
  assert.equal(pixelClass(255, 198, 26), 'tape')
  assert.equal(pixelClass(217, 189, 140), 'wood')
  assert.equal(pixelClass(27, 27, 27), 'ink')
  assert.equal(pixelClass(215, 38, 61), 'other')
})

test('one InstancedMesh per prop kind; breaks hide units and restocks bring them back', () => {
  const { town, props } = kit()
  const names = new Map<string, number>()
  props.root.traverse(o => { if (o instanceof T.InstancedMesh) names.set(o.userData.kind, (names.get(o.userData.kind) ?? 0) + 1) })
  for (const kind of new Set(townPlan.sites.map(s => s.kind))) assert.equal(names.get(kind), 1, kind)
  for (const kind of Object.keys(solidPaint)) assert.equal(names.get(kind), 1, kind)
  const instances = [...props.breakables.values()].reduce((n, k) => n + k.mesh.count, 0)
  assert.equal(instances, town.units.length)
  const site = townPlan.sites.findIndex(s => s.id === 'north-5'), [unit] = town.members[site]
  const u = town.units[unit], { mesh } = props.breakables.get('crate')!
  const index = townPlan.sites.slice(0, site).filter(s => s.kind === 'crate')
    .reduce((n, s) => n + s.across * s.deep * s.levels, 0)
  const at = (m: T.InstancedMesh, i: number) => { const p = new T.Matrix4(); m.getMatrixAt(i, p); return new T.Vector3().setFromMatrixScale(p).x }
  const scale = () => at(mesh, index)
  assert.equal(scale(), u.w)
  town.touch(10, car(u.x, u.z - 1.4, 0, 5))
  props.update(1 / 60)
  assert.equal(scale(), 0)
  const frame = () => at(props.outlines, site * 4)
  let t = 11, outlined = false
  for (; !town.standing(unit); t++) {
    town.step(t, [])
    props.update(1 / 120)
    if (town.siteState(site) === 'outline') { outlined = true; assert.ok(frame() > 0, 'outline shows first') }
  }
  assert.ok(outlined)
  assert.equal(frame(), 0)
  assert.equal(scale(), u.w)
  assert.ok(deltaE((props.outlines.material as T.MeshBasicMaterial).color.getHex(), tapeYellow) > 60, 'the outline is never yellow')
})

test('restock outlines are never frustum-culled, so the warning shows with the deck centre off screen', () => {
  const { props } = kit()
  assert.equal(props.outlines.frustumCulled, false)
})

test('steel caps close the short ends of every painted box and flash with it', () => {
  const { props } = kit()
  for (const s of townPlan.solids) {
    if (s.shape.kind !== 'box' || !props.solids.has(s.kind)) continue
    const { mesh, signal } = props.solids.get(s.kind)!
    const list = (mesh.userData.solids as string[]), i = list.indexOf(s.id)
    const long = Math.max(s.shape.hx, s.shape.hz)
    for (const j of [list.length + i * 2, list.length + i * 2 + 1]) {
      const m = new T.Matrix4(); mesh.getMatrixAt(j, m)
      const p = new T.Vector3().setFromMatrixPosition(m)
      assert.ok(Math.abs(Math.hypot(p.x - s.shape.x, p.z - s.shape.z) - long) < 1e-6, s.id + ' cap at a short end')
    }
    props.hit(s.id)
    props.update(0)
    for (const j of [i, list.length + i * 2, list.length + i * 2 + 1]) assert.equal(signal.getX(j), 1, s.id + ' flashes whole')
  }
})

test('a missed stretch of events redraws the props from the town', () => {
  const town = new Breakables(undefined, 120, 16), props = new TownProps(town, true, townPlan, blank())
  town.blast(1, 0, 0, 60, 0)
  props.update(0)
  const shown = [...props.breakables.values()].reduce((n, k) => {
    for (let i = 0; i < k.mesh.count; i++) {
      const m = new T.Matrix4(); k.mesh.getMatrixAt(i, m)
      if (new T.Vector3().setFromMatrixScale(m).x > 0) n++
    }
    return n
  }, 0)
  assert.equal(shown, town.standingCount)
})

test('a solid hit flashes white and fades; the patch adds white emissive', () => {
  const { props } = kit()
  props.hit('dairy-wall')
  props.hit('wall-3')
  props.update(0)
  assert.equal(props.flashLevel('dairy-wall'), 1)
  props.update(.1)
  assert.ok(Math.abs(props.flashLevel('dairy-wall') - .6) < 1e-6)
  props.update(.2)
  assert.equal(props.flashLevel('dairy-wall'), 0)
  const material = signalMaterial(new T.MeshStandardMaterial())
  const shader = { vertexShader: T.ShaderLib.standard.vertexShader, fragmentShader: T.ShaderLib.standard.fragmentShader, uniforms: {} }
  material.onBeforeCompile(shader as unknown as T.WebGLProgramParametersWithUniforms, {} as T.WebGLRenderer)
  assert.match(shader.fragmentShader, /totalEmissiveRadiance \+= vSignal\.x \* vec3\(1\.0\)/)
  assert.match(shader.vertexShader, /attribute vec3 signal/)
})

test('reduced motion removes the wobble: a slow touch wobbles in one run and not the other', () => {
  const runs = [true, false].map(motion => {
    const { town, props } = kit(motion)
    const site = townPlan.sites.findIndex(s => s.id === 'north-4'), [unit] = town.members[site], u = town.units[unit]
    for (let t = 0; t < 120; t++) {
      town.touch(t, car(u.x - u.w / 2 - .95, u.z, .6, 0))
      props.update(1 / 120)
    }
    assert.ok(town.standing(unit), 'a slow touch never breaks')
    return props.wobbles
  })
  assert.ok(runs[0] > 0)
  assert.equal(runs[1], 0)
  assert.notEqual(runs[0], runs[1])
})

test('the highlight is a steady rim on at most six breakables ahead (A4)', () => {
  const { town, props } = kit()
  const start = townPlan.starts[0]
  const lit = highlighted(town.units, i => town.standing(i), start.x, start.z, start.yaw)
  assert.ok(lit.length > 0 && lit.length <= highlightCount)
  const behind = highlighted(town.units, i => town.standing(i), start.x, start.z, start.yaw + Math.PI)
  for (const i of behind) assert.ok(!lit.includes(i))
  props.highlight(start.x, start.z, start.yaw)
  const values = () => [...props.breakables.values()].flatMap(k => Array.from({ length: k.mesh.count }, (_, i) => k.signal.getY(i)))
  const first = values()
  assert.equal(first.filter(v => v === 1).length, lit.length)
  assert.ok(first.every(v => v === 0 || v === 1))
  for (let i = 0; i < 30; i++) props.update(1 / 60)
  assert.deepEqual(values(), first, 'no pulse')
})

test('A5: car-bump flecks in the town stay out of the tape zone for their whole life', () => {
  assert.deepEqual(lintProps(townEffects()), [])
  // The ring's hot flecks pass through the zone; the lint sees that.
  const ring: number[] = []
  for (let age = 0; age <= .53; age += .01) ring.push(fleckTint(age, false).getHex())
  assert.ok(lintProps([{ id: 'ring flecks', class: 'car', colours: ring }]).length > 0)
})
