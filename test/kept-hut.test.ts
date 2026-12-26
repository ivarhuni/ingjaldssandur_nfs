import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { CrashWorld } from '../src/crash-world'
import { brekkaThings } from '../src/farm-brekka'
import { FarmKit } from '../src/farm-kit'
import { clearFarms, farmSheet, type Level, type Sheet } from '../src/farm-models'
import { parcels } from '../src/farm-parcels'
import { farmSurfaces } from '../src/farm-surface'
import type { FieldContext } from '../src/field'
import { clearSilo, farmFile, hutSheet, raiseHut, siloSheet } from '../src/kept-hut'
import { keepHut } from '../src/missions/kastalinn/save'
import { paints, site } from '../src/missions/kastalinn/boards'
import { road624 } from '../src/road-624'
import { makeScenery } from '../src/scenery'
import { tracks } from '../src/tracks'

const box = () => { const kept = new Map<string, string>(); return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) } } as unknown as Storage }
test.beforeEach(() => { globalThis.localStorage = box(); clearFarms() })
const triangles = (s: Sheet) => s.index.length / 3
/** The yard at Brekka on road 624, on level ground. */
function yard(light: 'day' | 'aurora' = 'day') {
  const [, lat, lon, bearing] = parcels[0], kit = new FarmKit(() => 0, light)
  const home = kit.world.at((lon - road624.lon) * 45400, 0, (road624.lat - lat) * 111500, (180 - bearing) * Math.PI / 180)
  brekkaThings(home, () => true)
  const root = kit.finish(), found = (name: RegExp) => { const list: T.LOD[] = []; root.traverse(o => { if (o instanceof T.LOD && name.test(o.name)) list.push(o) }); return list }
  root.updateMatrixWorld(true)
  return { root, silo: found(/^Farms · silo$/), hut: found(/^Farms · kofi/) }
}

test('the silo and the hut keep to their triangles, and each copy is plainer than the one before', () => {
  const silo = ([0, 1, 2] as Level[]).map(siloSheet), hut = ([0, 1, 2] as Level[]).map(l => hutSheet(l, 0))
  console.log('triangles', silo.map(triangles).join(' '), '·', hut.map(triangles).join(' '))
  assert.ok(triangles(silo[0]) <= 1500 && triangles(hut[0]) <= 3000)
  for (const [a, b, c] of [silo, hut]) assert.ok(triangles(b) < triangles(a) * .6 && triangles(c) < triangles(b) * .5)
  for (const s of [...silo, ...hut]) {
    const p = s.position, n = s.normal, a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), way = new T.Vector3()
    for (let i = 0; i < s.index.length; i += 3) {
      const [x, y, z] = [s.index[i], s.index[i + 1], s.index[i + 2]]
      a.fromArray(p, 3 * x); b.fromArray(p, 3 * y).sub(a); c.fromArray(p, 3 * z).sub(a); b.cross(c)
      assert.ok(b.length() > 1e-7, 'a face without a surface')
      assert.ok(b.normalize().dot(way.set(n[4 * x], n[4 * x + 1], n[4 * x + 2]).normalize()) > .8, 'a face that looks the other way')
    }
  }
})

test('a file of a farm gives back what was laid into it', () => {
  const s = hutSheet(1, 2), bytes = farmFile('x', [s]), head = new DataView(bytes)
  assert.equal(head.getUint32(0, false), 0x4e464631); assert.equal((8 + head.getUint32(4, true)) % 4, 0)
  yard()
  const back = farmSheet('silo', 0)!, made = siloSheet(0)
  assert.equal(back.index.length, made.index.length); assert.deepEqual([...back.make], [...made.make])
  for (let i = 0; i < made.position.length; i++) assert.ok(Math.abs(back.position[i] - made.position[i]) < .001)
})

test('from the first start the silo stands bare at its place; when he has built the hut it stands on it in his colour', () => {
  const bare = yard()
  assert.equal(bare.silo.length, 1); assert.equal(bare.hut.length, 0)
  const { x, z } = bare.silo[0].getWorldPosition(new T.Vector3())
  assert.ok(Math.hypot(x - site.x, z - site.z) < .02, 'where the mission builds: ' + x + ' ' + z)
  keepHut({ part: 3, colour: 1, done: false })
  assert.equal(yard().hut.length, 0, 'half a hut is not shown')
  for (const colour of [0, 1, 2]) {
    keepHut({ part: 0, colour, done: true })
    const { hut, silo } = yard()
    assert.equal(silo.length, 1); assert.deepEqual(hut.map(h => h.name), ['Farms · kofi-' + colour])
    const sheet = farmSheet('kofi-' + colour, 0)!, c = new T.Color(paints[colour]).getRGB({ r: 0, g: 0, b: 0 }, T.SRGBColorSpace), wood = farmSurfaces.indexOf('wood')
    let own = 0
    for (let i = 0; i < sheet.make.length; i += 4) if (sheet.make[i] === wood && Math.hypot(sheet.tint[i] / 255 - c.r, sheet.tint[i + 1] / 255 - c.g, sheet.tint[i + 2] / 255 - c.b) < .1) own++
    assert.ok(own > 200, 'walls in his colour: ' + own)
    assert.ok([...sheet.make].filter((m, i) => i % 4 === 0 && m === farmSurfaces.indexOf('glass')).length === 4, 'one pane')
  }
})

test('while the mission runs there is one silo there, and afterwards the valley has its own again', () => {
  keepHut({ part: 0, colour: 0, done: true })
  const { root, silo, hut } = yard(), back = clearSilo(root)
  assert.ok(!silo[0].visible && !hut[0].visible)
  back()
  assert.ok(silo[0].visible && hut[0].visible)
})

test('a valley that waits in memory gets the hut when it is built, and one hut only', () => {
  const { root, silo } = yard(), huts = () => { const list: T.LOD[] = []; root.traverse(o => { if (o instanceof T.LOD && /^Farms · kofi/.test(o.name)) list.push(o) }); return list }
  raiseHut(root)
  assert.equal(huts().length, 0, 'nothing is built yet')
  for (const colour of [0, 2, 2]) {
    keepHut({ part: 0, colour, done: true })
    raiseHut(root)
    const [hut, ...more] = huts()
    assert.equal(more.length, 0); assert.equal(hut.name, 'Farms · kofi-' + colour)
    assert.ok(hut.getWorldPosition(new T.Vector3()).distanceTo(silo[0].getWorldPosition(new T.Vector3())) < 1e-6)
    assert.equal(hut.levels.length, silo[0].levels.length)
    assert.equal((hut.levels[0].object as T.Mesh).material, (silo[0].levels[0].object as T.Mesh).material, 'nothing new to link')
  }
  assert.deepEqual(huts().map(h => h.levels.map(l => l.object instanceof T.Mesh && l.object.geometry.getAttribute('position').count > 0)), [yard().hut[0].levels.map(l => l.object instanceof T.Mesh)])
})

test('from the top of the pass nothing of the silo or the hut is drawn', () => {
  keepHut({ part: 0, colour: 1, done: true })
  const { silo, hut } = yard(), late = yard(), lens = new T.PerspectiveCamera(), up = [...silo, ...hut]
  late.hut[0].removeFromParent(); raiseHut(late.root)
  late.root.traverse(o => { if (o instanceof T.LOD && /^Farms · kofi/.test(o.name)) up.push(o) })
  assert.equal(up.length, 3)
  for (const lod of up) for (const [far, seen] of [[60, 1], [2200, 1], [2600, 0]]) {
    lod.getWorldPosition(lens.position).z += far; lens.updateMatrixWorld(true); lod.update(lens)
    let drawn = 0
    lod.traverseVisible(o => { if (o instanceof T.Mesh) drawn++ })
    assert.equal(drawn, seen, lod.name + ' from ' + far + ' m')
  }
})

test('no race goes within fifteen metres of the silo', () => {
  const lat = road624.lat - site.z / 111500, lon = road624.lon + site.x / 45400, near: string[] = []
  for (const track of tracks) {
    const x = (lon - track.lon) * 45400, z = (track.lat - lat) * 111500
    let least = Infinity
    const at = track.at(0)
    for (let d = 0; d < track.length; d += 2) { const { position } = track.at(d, at); least = Math.min(least, Math.hypot(position.x - x, position.z - z)) }
    if (least < 60) near.push(track.id + ' ' + least.toFixed(1))
    assert.ok(least - site.radius > 15, track.id + ' passes at ' + least.toFixed(1))
  }
  console.log('races near the silo:', near.join(', ') || 'none within 60 m')
})

test('the race at Brekka has the silo beside it, bare or with his hut', () => {
  const brekka = tracks.find(t => t.id === 'brekka')!
  keepHut({ part: 0, colour: 2, done: true })
  const names: string[] = []
  makeScenery(brekka, 'day').traverse(o => { if (o instanceof T.LOD && /^Farms · (silo|kofi)/.test(o.name)) names.push(o.name) })
  assert.deepEqual(names, ['Farms · silo', 'Farms · kofi-2'])
})

test('a car that drives at it with 60 km/h is turned away on its wheels, from all eight sides', () => {
  const { root } = yard(), scene = new T.Scene(), field = new T.Group()
  scene.add(root, field)
  const world = new CrashWorld({ root: field, track: road624, ground: () => 0, light: 'day', winter: false, draw() {} } as unknown as FieldContext, scene, () => undefined, false)
  try {
    for (let k = 0; k < 8; k++) {
      // It comes from a side, a little off the middle, as a child drives.
      const yaw = k * Math.PI / 4, ref = {}, off = (k % 3 - 1) * 1.1, speed = 60 / 3.6, dt = 1 / 120
      const s = { x: site.x - Math.sin(yaw) * 14 + Math.cos(yaw) * off, z: site.z + Math.cos(yaw) * 14 + Math.sin(yaw) * off, yaw, vx: Math.sin(yaw) * speed, vz: -Math.cos(yaw) * speed, hit: 0, air: false }
      let met = false, least = Infinity
      for (let t = 0; t < 2.2; t += dt) {
        if (!s.air) { s.x += s.vx * dt; s.z += s.vz * dt }
        world.step(ref, s as never, dt)
        met ||= s.hit > 0
        least = Math.min(least, Math.hypot(s.x - site.x, s.z - site.z))
      }
      assert.ok(met, 'side ' + k + ' was not felt'); assert.ok(least > site.radius + .5, 'side ' + k + ' came to ' + least.toFixed(2) + ' m of its middle')
      assert.ok(Math.hypot(s.x - site.x, s.z - site.z) > site.radius + 1.5 && !s.air, 'side ' + k + ' stands beside it again')
      const body = (world as unknown as { machines: Map<object, { pose: { pitch: number, roll: number } }> }).machines.get(ref)!
      assert.deepEqual([body.pose.pitch, body.pose.roll], [0, 0], 'on its wheels')
    }
  } finally { world.dispose() }
})
