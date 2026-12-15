import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { lens, lensUV, roadLamps } from '../src/road-lamps'
import { Shadows } from '../src/shadows'
import { readProfile } from '../src/profile'
import { makeVehicle } from '../src/vehicle'

test('stop lights cool gradually, and integrated response is stable at 60 and 120 Hz', () => {
  const response = (classic: boolean, hz: number) => {
    const glow = new T.SpriteMaterial()
    const { update, stop } = roadLamps(classic, glow)
    const off = stop.color.clone(), dim = glow.opacity
    const advance = (brake: boolean, seconds: number) => {
      for (let n = 0; n < Math.round(hz * seconds); n++) update(1 / hz, brake, true)
      return glow.opacity
    }
    const attack = advance(true, 1 / 60)
    const hot = advance(true, .25)
    assert.ok(stop.color.g > off.g)
    assert.ok(attack > dim && hot > attack)
    update(0, false, true)
    assert.equal(glow.opacity, hot)
    const release = advance(false, 1 / 60), after = advance(false, .1)
    assert.ok(hot > release && release > after && after > dim)
    update(0, false, false)
    assert.equal(glow.opacity, dim)
    assert.deepEqual(stop.color, off)
    update(0, true, false)
    assert.ok(glow.opacity >= hot)
    return [attack - dim, hot - dim, release - dim, after - dim]
  }
  const classic = response(true, 60), modern = response(false, 60)
  for (const old of [true, false]) {
    const expected = old ? classic : modern
    response(old, 120).forEach((value, i) => assert.ok(Math.abs(expected[i] - value) < 1e-10))
  }
  assert.ok(classic[0] < modern[0] && classic[2] > modern[2])
})

test('one filtered lens sheet per car keeps its plain tile and distinct optical centres', () => {
  const lights = roadLamps(false, new T.SpriteMaterial())
  const map = lights.stop.map!
  for (const mat of [lights.headlight, lights.tail, lights.amber]) assert.equal(mat.map, map)
  const second = roadLamps(true, new T.SpriteMaterial()).tail.map!
  assert.notEqual(second, map)
  assert.equal(second.image.data, map.image.data)
  assert.equal(map.minFilter, T.LinearMipmapLinearFilter)
  assert.equal(map.generateMipmaps, true)
  const pixel = (tile: number, x: number, y: number) => {
    const [u,v] = lensUV(tile, x, y)
    return map.image.data[(Math.floor(v * map.image.height) * map.image.width + Math.floor(u * map.image.width)) * 4]
  }
  assert.equal(pixel(0, 0, 0), 255)
  for (const tile of Object.values(lens)) {
    const profile = Array.from({ length: 50 }, (_, i) => pixel(tile, i / 50, .5))
    assert.ok(Math.max(...profile) - Math.min(...profile) > 25, String(tile))
  }
})

test('the estate lights its bottom lenses, the CX-30 has an open arc, and Retry resets both', () => {
  for (const id of ['volvo', 'cx30'] as const) for (const kit of ['turbo', 'street', 'rally'] as const) {
    const spec = cars.find(c => c.id === id)!
    const car = makeVehicle(spec, { ...makeTune(spec), kit })
    const { frame, rear: [x, y, z] } = car.lamps
    const body = frame.children.filter(o => o instanceof T.Mesh && !o.material.transparent)
    const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, 0, -1), 0, .52)
    const sample = (side: number, dy: number) => {
      ray.ray.origin.set(side * x, y + dy, z + .24)
      return ray.intersectObjects(body, false)[0]?.object.name
    }
    for (const side of [-1, 1]) {
      assert.equal(sample(side, 0), 'Stop lamps')
      if (id === 'volvo') {
        const interval = kit === 'rally' ? .097 : .105
        assert.deepEqual([1, 2, 3].map(k => sample(side, interval * k)),
          ['Turn signals', 'Projectors', 'Red lens'])
      } else {
        assert.equal(sample(side, kit === 'rally' ? -.062 : -.067), 'Running lamps')
        assert.notEqual(sample(side, .064), 'Running lamps')
      }
    }
    const mat = (frame.getObjectByName('Stop lamps') as T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>).material
    const cold = mat.color.clone()
    car.update(.1, 18, 0, true, false)
    assert.ok(mat.color.g > cold.g)
    car.resetMotion!()
    assert.deepEqual(mat.color, cold)
  }
})

test('the opaque shell casts once without separate draws for the lens sheet or wiper', () => {
  const car = makeVehicle(cars[0], makeTune(cars[0]))
  const scene = new T.Scene()
  scene.add(new T.DirectionalLight(), car.root)
  new Shadows({ shadowMap: {} } as T.WebGLRenderer, scene, readProfile(null))
  for (const name of ['Running lamps', 'Stop lamps', 'Turn signals', 'Projectors', 'Rear wiper']) {
    assert.equal(car.root.getObjectByName(name)?.castShadow, false, name)
  }
  assert.equal(car.root.getObjectByName('Bodywork')?.castShadow, true)
  assert.equal(car.root.getObjectByName('Rear wiper')?.receiveShadow, true)
})
