import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { aerialUniforms } from '../src/aerial-fog'
import { activateGraphics } from '../src/graphics'
import { applySkyLighting, makeSky } from '../src/sky'
import { afterRain, mixMood, skyMood } from '../src/sky-mood'
import { farLightning, type grandSky } from '../src/sky-show'
import { tracks } from '../src/tracks'

const brekka = tracks.find(t => t.id === 'brekka')!
const open = (light: 'rain' | 'day') => {
  activateGraphics({ quality: 'high' } as never)
  const scene = new T.Scene()
  applySkyLighting(scene, brekka, light)
  const sky = makeSky(brekka, light), show = sky.root.userData.sky as ReturnType<typeof grandSky>
  const fog = scene.fog = new T.FogExp2(sky.fog, sky.density)
  sky.lend(fog)
  scene.add(sky.root)
  return { scene, sky, show, fog, camera: new T.PerspectiveCamera(), sun: scene.children.find(o => o instanceof T.DirectionalLight) as T.DirectionalLight }
}

test('a shower passes and the sun comes out, by numbers alone, and the next race begins in the rain again', () => {
  const { sky, show, fog, camera, sun, scene } = open('rain'), { aerialVeil: air } = aerialUniforms
  const { material } = show, key = material.customProgramCacheKey(), defines = JSON.stringify(material.defines), before = { fog: fog.color.getHex(), density: fog.density, sun: sun.intensity, exposure: scene.environmentIntensity }
  sky.update(.05, camera)
  assert.deepEqual([show.shower, show.sunshine, air.value.y, air.value.z], [1, 0, 1, 0])
  assert.equal(sun.intensity, before.sun)
  show.turnTo(0, 3)
  let last = 1, dimmest = Infinity
  for (let i = 0; i < 70; i++) {
    sky.update(.05, camera)
    assert.ok(show.shower <= last && last - show.shower < .03, 'it never jumps')
    last = show.shower
    dimmest = Math.min(dimmest, sun.intensity)
  }
  assert.deepEqual([show.shower, show.sunshine, air.value.y, air.value.z], [0, 1, 0, 1])
  assert.ok(sun.intensity > 2 * before.sun && dimmest >= before.sun)
  assert.notEqual(fog.color.getHex(), before.fog)
  assert.ok(show.state.turned > 50)
  assert.equal(material.customProgramCacheKey(), key)
  assert.equal(JSON.stringify(material.defines), defines)
  sky.reset()
  sky.update(.05, camera)
  assert.deepEqual([show.shower, air.value.y, air.value.z, sun.intensity, scene.environmentIntensity], [1, 1, 0, before.sun, before.exposure])
  assert.equal(fog.color.getHex(), before.fog)
  assert.ok(Math.abs(fog.density - before.density) < 1e-9)
  // A race may also begin in the sun and drive into the shower.
  show.beginWith(0)
  assert.equal(show.shower, 0)
  show.turnTo(1, 2)
  for (let i = 0; i < 45; i++) sky.update(.05, camera)
  assert.equal(show.shower, 1)
  sky.reset()
  assert.equal(show.shower, 0)
  material.dispose()
  activateGraphics({ quality: 'high' } as never)
})

test('only a rainy sky has weather that turns', () => {
  const { sky, show, camera, sun } = open('day'), light = sun.intensity
  show.turnTo(0, 1)
  for (let i = 0; i < 40; i++) sky.update(.05, camera)
  assert.deepEqual([show.shower, show.sunshine, sun.intensity], [1, 0, light])
  show.material.dispose()
})

test('half a shower lies between the two in every number', () => {
  const wet = skyMood('rain'), dry = afterRain(), half = mixMood(wet, dry, .5)
  for (const key of ['base', 'depth', 'cover', 'thick', 'ragged', 'rain'] as const)
    assert.ok(Math.abs(half.clouds[key] - (wet.clouds[key] + dry.clouds[key]) / 2) < 1e-9, key)
  assert.deepEqual(mixMood(wet, dry, 0).clouds, wet.clouds)
  assert.equal(half.air, wet.air)
})

test('far lightning goes by the clock of the shower, and most of the time it is dark', () => {
  const away = new T.Vector3(.38, .1, .9).normalize(), a = new T.Vector4(), b = new T.Vector4()
  let lit = 0
  for (let t = 0; t < 300; t += .05) {
    farLightning(t, away, a)
    farLightning(t, away, b)
    assert.deepEqual(a.toArray(), b.toArray())
    assert.ok(a.w >= 0 && a.w < 3 && Math.abs(Math.hypot(a.x, a.y, a.z) - 1) < 1e-6)
    if (a.w > .05) { lit++; assert.ok(a.y > 0 && a.y < .4) }
  }
  assert.ok(lit > 40 && lit < 1200, String(lit))
})
