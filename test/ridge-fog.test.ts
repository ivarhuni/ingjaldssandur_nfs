import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { aerialUniforms, bankAir, skyBank } from '../src/aerial-fog'
import { activateGraphics } from '../src/graphics'
import { rungs } from '../src/kappalisti'
import { dimForFog, ridgeFog } from '../src/ridge-fog'
import { RivalRun } from '../src/rival-run'
import { makeSky } from '../src/sky'
import { tracks } from '../src/tracks'
import type { VehicleModel } from '../src/types'

test('only the duel with Kristján is driven in fog, at dusk, and the road reads through it', () => {
  for (const n of rungs) if (n !== 4) assert.equal(new RivalRun(n).fog, undefined, 'rung ' + n)
  const run = new RivalRun(4), density = 2 / run.fog!, left = (metres: number) => Math.exp(-((density * metres) ** 2))
  assert.deepEqual([run.sky.light, run.sky.winter], ['sunset', false])
  assert.ok(left(40) > .7, 'the next bend is clear')
  assert.ok(left(80) > .34, 'both edges of the road eighty metres ahead')
  assert.ok(left(200) < .05, 'and the mountains are gone')
})

test('fog takes the sun from a valley and gives it back', () => {
  const scene = new T.Scene(), sun = new T.DirectionalLight(0xffffff, 3), dome = new T.HemisphereLight(0xffffff, 0, 1.4), lamp = new T.SpotLight(0xffffff, 2)
  scene.add(sun, dome, lamp)
  for (let race = 0; race < 3; race++) {
    dimForFog(scene, true)
    dimForFog(scene, true)
    assert.ok(sun.intensity < 1.2 && dome.intensity > 1.5, 'less sun and more of the whole sky')
    assert.equal(skyBank.value, 1)
    dimForFog(scene, false)
    dimForFog(scene, false)
    assert.ok(Math.abs(sun.intensity - 3) < 1e-9 && Math.abs(dome.intensity - 1.4) < 1e-9, 'as it was')
    assert.equal(skyBank.value, 0)
  }
  assert.equal(lamp.intensity, 2, 'the headlamps are nobody else\'s')
})

test('the fog is cool and grey on every setting, and a kept valley gets its own evening back', () => {
  try {
    for (const quality of ['low', 'medium', 'high'] as const) {
      activateGraphics({ quality })
      const sky = makeSky(tracks.find(t => t.id === 'fjallaskutl') ?? tracks[0], 'sunset'), haze = new T.FogExp2(sky.fog, sky.density)
      sky.lend(haze)
      sky.bank()
      const { horizon } = (sky.root.children[0] as T.Mesh<T.BufferGeometry, T.ShaderMaterial>).material.uniforms
      const air = () => [haze.color.toArray(), horizon.value.toArray(), aerialUniforms].map(all => JSON.stringify(all))
      const evening = air()
      for (let race = 0; race < 2; race++) {
        skyBank.value = 1
        sky.bank()
        haze.color.toArray().forEach((part, i) => assert.ok(Math.abs(part - bankAir.fog[i]) < 1e-6, quality))
        assert.ok(haze.color.b > haze.color.r, 'no storm of dust')
        assert.notDeepEqual(air(), evening)
        skyBank.value = 0
        sky.bank()
        assert.deepEqual(air(), evening, quality + ': as it was')
      }
    }
  } finally { skyBank.value = 0; activateGraphics({ quality: 'high' }) }
})

test('the one lamp stands in the fog on every setting, also while its rider is too far away for his lamps to be drawn', () => {
  try {
    for (const quality of ['low', 'medium', 'high'] as const) {
      activateGraphics({ quality })
      const root = new T.Group(), frame = new T.Group()
      frame.visible = false
      root.add(frame)
      const rider = { root, lamps: { frame, front: [0, .9, -1], kind: 'bike' } } as unknown as VehicleModel
      const lying = ridgeFog(undefined, rider, { value: new T.Color() }, 1)
      assert.equal(!!lying, quality === 'high', 'only High lays banks over the road')
      const lights = root.getObjectsByProperty('name', 'Þokuljós')
      assert.equal(lights.length, 1, quality)
      lights[0].traverseAncestors(up => assert.ok(up.visible, quality))
    }
  } finally { activateGraphics({ quality: 'high' }) }
})

test('the light round the lamp has no edge on the road, is gone when the lens is in it, and no stream on a hill lies across it', () => {
  const root = new T.Group(), frame = new T.Group()
  root.add(frame)
  ridgeFog(undefined, { root, lamps: { frame, front: [0, .9, -1], kind: 'bike' } } as unknown as VehicleModel, undefined, 1)
  const light = root.getObjectByName('Þokuljós') as T.Sprite, { data, width, height } = light.material.map!.image as { data: Uint8Array, width: number, height: number }
  root.updateMatrixWorld(true)
  const bright = (row: number) => Math.max(...Array.from({ length: width }, (_, i) => data[(row * width + i) * 4 + 3]))
  for (let row = 0; row < height; row++) {
    const above = light.position.y + ((row + .5) / height - .5) * light.scale.y
    if (above < .05) assert.ok(bright(row) <= 2, above + ' m over the road')
  }
  assert.ok(bright(height / 2) > 150)
  const camera = new T.PerspectiveCamera(), seen = (metres: number) => {
    camera.position.copy(light.position).setZ(light.position.z + metres)
    camera.updateMatrixWorld(true)
    ;(light.onBeforeRender as (...all: unknown[]) => void)(undefined, undefined, camera)
    return light.material.opacity
  }
  assert.ok(seen(30) > .79 && seen(3) === 0 && seen(7) < .3)
  assert.ok(light.renderOrder > 1, 'the hill streams have 1')
})

test('a lamp that comes up from behind does not bleach the road ahead', () => {
  activateGraphics({ quality: 'high' })
  const root = new T.Group(), frame = new T.Group()
  root.add(frame)
  const rider = { root, lamps: { frame, front: [0, .9, -1], kind: 'bike' } } as unknown as VehicleModel
  const lying = ridgeFog(undefined, rider, { value: new T.Color() }, 1)!, camera = new T.PerspectiveCamera()
  const seen = (z: number) => {
    camera.position.set(0, 2, z)
    camera.updateMatrixWorld(true)
    ;(lying.root.onBeforeRender as (...all: unknown[]) => void)(undefined, undefined, camera)
    return (lying.root.material as T.ShaderMaterial).uniforms.lampAt.value[0].w as number
  }
  const far = seen(30)
  assert.ok(far > 3, 'he is seen ahead from the start line')
  for (const metres of [2, 10, 40]) assert.ok(seen(-1 - metres) < far * .3, metres + ' m in front of his lamp')
  let last = far
  for (let z = 8; z > -6; z -= .25) { const now = seen(z); assert.ok(now <= last + 1e-9 && last - now < far * .08, 'and it never jumps'); last = now }
})
