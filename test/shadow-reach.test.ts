import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics, tiers } from '../src/graphics'
import { readProfile } from '../src/profile'
import { Shadows } from '../src/shadows'

test.afterEach(() => activateGraphics({ quality: 'low' }))

function rig(quality: 'low' | 'medium' | 'high') {
  const settings = readProfile(null)
  settings.quality = quality
  activateGraphics(settings)
  const scene = new T.Scene()
  const light = new T.DirectionalLight()
  light.position.set(-40, 60, 25)
  scene.add(light)
  const shadows = new Shadows({ shadowMap: {} } as T.WebGLRenderer, scene, settings)
  return { light, shadows }
}

test('High reaches further ahead with a wider window; Medium and Low keep the close window', () => {
  const reach = Shadows.raceWindow('high'), close = Shadows.raceWindow('low')
  assert.ok(reach.ahead > close.ahead && reach.radius > close.radius)
  // The wider window's coarser texels need at least the close window's bias.
  assert.ok(reach.normalBias >= close.normalBias)
  for (const tier of tiers.filter(tier => tier !== 'high'))
    assert.deepEqual(Shadows.raceWindow(tier), close)
})

test('the race window sets its extents and bias, and a default follow restores both', () => {
  const { light, shadows } = rig('high')
  const { camera } = light.shadow
  const reach = Shadows.raceWindow('high'), close = Shadows.raceWindow('low')
  assert.notEqual(reach.normalBias, close.normalBias)
  shadows.follow(new T.Vector3(3, 1, -7), reach.radius, reach.normalBias)
  assert.deepEqual([camera.left, camera.right, camera.top, camera.bottom], [-reach.radius, reach.radius, reach.radius, -reach.radius])
  assert.equal(light.shadow.normalBias, reach.normalBias)
  // The landscape view and Photo call follow without a bias. They must
  // never inherit the race window's bias, even at an equal radius.
  shadows.follow(new T.Vector3(), reach.radius)
  assert.equal(light.shadow.normalBias, close.normalBias)
  shadows.follow(new T.Vector3())
  assert.deepEqual([camera.left, camera.right, camera.top, camera.bottom], [-close.radius, close.radius, close.radius, -close.radius])
  assert.equal(light.shadow.normalBias, close.normalBias)
})

test('the wider window still snaps its centre to whole texels of the 4096 map', () => {
  const { light, shadows } = rig('high')
  assert.equal(light.shadow.mapSize.x, 4096)
  const { radius, normalBias } = Shadows.raceWindow('high')
  const grid = radius * 2 / 4096
  const direction = light.position.clone().normalize()
  const across = direction.clone().cross(new T.Vector3(0, 1, 0)).normalize()
  const rise = across.clone().cross(direction).normalize()
  for (const point of [new T.Vector3(12.3, 4.1, -88.7), new T.Vector3(-301.07, 22.9, 417.33)]) {
    shadows.follow(point, radius, normalBias)
    const aim = light.target.position
    for (const axis of [across, rise]) {
      const texels = aim.dot(axis) / grid
      assert.ok(Math.abs(texels - Math.round(texels)) < 1e-6, 'texel offset ' + texels)
    }
    assert.ok(aim.distanceTo(point) <= grid, 'moved ' + aim.distanceTo(point))
    assert.ok(light.position.clone().sub(aim).normalize().distanceTo(direction) < 1e-9)
  }
})
