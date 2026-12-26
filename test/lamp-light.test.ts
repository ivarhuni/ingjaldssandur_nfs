import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { lampBlockers, lampNumber, lampUniforms, underLamps } from '../src/lamp-light'
import { dressForLamps } from '../src/night-surfaces'
import { pristine } from '../src/pristine'
import { tracks } from '../src/tracks'
import type { Racer } from '../src/types'
import { makeVehicle } from '../src/vehicle'
import { aimHeadlights, headlightsOff, lampKind, lampPower, MainBeam, setNight } from '../src/vehicle-light'

const pair = () => [new T.SpotLight(0xffffff, 1), new T.SpotLight(0xffffff, 1)] as const

test('every lit material reads the lamps from the same numbers, and none keeps a loop over spot lights', () => {
  for (const id of ['standard', 'physical', 'lambert', 'phong'] as const) {
    const copy = T.UniformsUtils.clone(T.ShaderLib[id].uniforms) as Record<string, T.IUniform>
    assert.equal(copy.lampData.value, lampUniforms.lampData.value, id)
  }
  assert.equal((T.UniformsUtils.clone(T.UniformsLib.lights) as Record<string, T.IUniform>).lampData.value, lampUniforms.lampData.value)
  assert.doesNotMatch(T.ShaderChunk.lights_fragment_begin, /spotLights\[/)
  // Moon and sky first, lamps last: only the first two lose their colour at night.
  assert.match(T.ShaderChunk.lights_fragment_end, /RE_IndirectDiffuse[^]*reflectedLight\.directDiffuse = mix[^]*ownLight\([^]*otherLamps\(/)
  // No place on a vertex for the map: it is read by the ground it lies on.
  assert.match(T.ShaderChunk.shadowmap_pars_vertex, /NUM_SPOT_LIGHT_COORDS > 9/)
})

test('a vehicle ahead stands in the light where it is, and only while it is there', () => {
  const [cx, massey] = ['cx30', 'massey'].map(id => cars.find(c => c.id === id)!)
  const own = makeVehicle(cx, makeTune(cx)), tractor = makeVehicle(massey, makeTune(massey))
  const beams = pair()
  tractor.root.position.set(1.5, 0, -14)
  aimHeadlights(beams, own, 0, [own, tractor])
  const at = (slot: number) => [0, 1, 2, 3].map(i => lampNumber(slot, i))
  const [x, , z, half] = at(8), [run, top, bottom, there] = at(9)
  assert.ok(Math.abs(x - 1.5) < .05 && z > 9 && z < 14 && half > 1.1 && half < 1.5)
  assert.ok(run > 1 && run < 3 && top > .5 && bottom < -.3 && there > .9)
  // Turned across the road it covers its length.
  tractor.root.rotation.y = Math.PI / 2
  aimHeadlights(beams, own, 0, [own, tractor])
  assert.ok(lampNumber(8, 3) > half + .4)
  tractor.root.rotation.y = 0
  tractor.root.position.z = 12
  aimHeadlights(beams, own, 0, [own, tractor])
  for (let i = 0; i < lampBlockers; i++) assert.equal(lampNumber(9 + 2 * i, 3), 0)
  headlightsOff()
  assert.equal(lampNumber(2, 3) + lampNumber(3, 3) + lampNumber(4, 3) + lampNumber(5, 1), 0)
  setNight('aurora')
  assert.ok(lampNumber(5, 1) > 0)
  headlightsOff()
})

test('lamps have the glass of their year', () => {
  assert.equal(lampKind('cx30'), 'led')
  assert.equal(lampKind('volvo'), 'halogen')
  assert.equal(lampKind('motorbike'), 'bike')
  for (const car of cars) {
    const vehicle = makeVehicle(car, makeTune(car))
    assert.equal(vehicle.lamps.kind, lampKind(car.id))
    assert.equal(vehicle.lamps.kind === 'work', car.id.startsWith('massey'))
  }
  assert.ok(lampPower.day === 0 && lampPower.sunset < lampPower.rain && lampPower.rain < lampPower.aurora)
})

test('the main beam needs speed, a straight road and nobody ahead, at 60 and 120 Hz alike', () => {
  const track = tracks.find(t => t.id === 'airport')!
  let straight = 0, best = Infinity
  for (let d = 0; d < track.length; d += 20) {
    const bend = Math.max(...[35, 75, 115].map(run => Math.abs(track.at(d + run).curvature)))
    if (bend < best) [best, straight] = [bend, d]
  }
  assert.ok(best < .003)
  const racer = (distance: number, speed = 40) => ({ distance, speed } as Racer)
  const level = (hz: number, own: Racer, others: Racer[]) => {
    const beam = new MainBeam()
    for (let i = 0; i < 2 * hz; i++) beam.update(1 / hz, track, own, [own, ...others])
    return beam.level
  }
  const own = racer(straight)
  assert.ok(level(60, own, []) > .9)
  assert.ok(Math.abs(level(60, own, []) - level(120, own, [])) < 1e-6)
  assert.ok(level(60, own, [racer(straight + 60)]) < .01)
  assert.ok(level(60, own, [racer(straight + 400), racer(straight - 30)]) > .9)
  assert.ok(level(60, racer(straight, 5), []) < .01)
  // Two seconds after a dip nothing is left of it: the far beam costs nothing any more.
  const dipped = new MainBeam()
  for (let i = 0; i < 300; i++) dipped.update(1 / 60, track, own, [own])
  assert.ok(dipped.level > .9)
  for (let i = 0; i < 120; i++) dipped.update(1 / 60, track, racer(straight, 5), [])
  assert.equal(dipped.level, 0)
  // A paused picture changes nothing.
  const beam = new MainBeam()
  assert.equal(beam.update(0, track, own, [own]), 0)
})

test('painted things meet the lamps after dark and keep their program by day', () => {
  const mesh = (name: string, material: T.Material) => Object.assign(new T.Mesh(new T.BufferGeometry(), material), { name })
  const compiled = (material: T.Material, from: { vertexShader: string, fragmentShader: string }) => {
    const shader = { ...from, uniforms: {} } as T.WebGLProgramParametersWithUniforms
    material.onBeforeCompile(shader, {} as T.WebGLRenderer)
    return shader
  }
  const day = new T.MeshBasicMaterial(), key = day.customProgramCacheKey()
  dressForLamps(new T.Group().add(mesh('nameplate', day)), 'day')
  assert.equal(day.customProgramCacheKey(), key)
  const sign = new T.MeshBasicMaterial(), pane = new T.MeshBasicMaterial(), asked = new T.MeshBasicMaterial()
  const night = new T.Group().add(mesh('nameplate', sign), mesh('Farms · pane', pane), Object.assign(mesh('Something new', asked), { userData: { lamps: { share: .3 } } }))
  dressForLamps(night, 'aurora')
  assert.notEqual(sign.customProgramCacheKey(), key)
  assert.notEqual(asked.customProgramCacheKey(), key)
  assert.notEqual(asked.customProgramCacheKey(), sign.customProgramCacheKey())
  assert.equal(pane.customProgramCacheKey(), key, 'a lit window is a lamp itself')
  const film = compiled(sign, T.ShaderLib.basic)
  assert.match(film.fragmentShader, /outgoingLight = underLamps\([^]*lampReturn\([^]*#include <opaque_fragment>/)
  assert.equal(film.uniforms.lampData, lampUniforms.lampData)
  // Twice is once.
  const once = sign.customProgramCacheKey()
  dressForLamps(night, 'aurora')
  assert.equal(sign.customProgramCacheKey(), once)
  // Any shader that says where its corners land.
  const lane = new T.ShaderMaterial({ vertexShader: 'void main() {\n gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);\n}',
    fragmentShader: 'void main() {\n gl_FragColor = vec4(1.);\n #include <colorspace_fragment>\n}' })
  underLamps(lane, 'sunset')
  const shader = compiled(lane, lane)
  assert.match(shader.vertexShader, /vLampSeen = \(modelViewMatrix \* vec4\(position,1\.\)\)\.xyz;/)
  assert.match(shader.fragmentShader, /gl_FragColor\.rgb = underLamps\(painted,lampPlace,vec3\(0\.\),1\.000,/)
})

test('a rival leaves the lamps of its last race on the shelf and gets those of the next', () => {
  const decal = new T.MeshBasicMaterial({ name: 'Lettering' }), glass = new T.MeshBasicMaterial({ name: 'Projectors', color: 0x808080 })
  const part = (material: T.Material) => Object.assign(new T.Mesh(new T.BufferGeometry(), material), { name: material.name })
  const car = new T.Group().add(part(decal), part(glass)), back = pristine(car)
  const plain = decal.customProgramCacheKey(), cold = glass.color.r
  dressForLamps(car, 'aurora')
  const night = decal.customProgramCacheKey(), hot = glass.color.r
  assert.ok(night !== plain && hot > cold * 2)
  back()
  dressForLamps(car, 'day')
  assert.equal(decal.customProgramCacheKey(), plain)
  assert.equal(glass.color.r, cold)
  back()
  dressForLamps(car, 'aurora')
  assert.equal(decal.customProgramCacheKey(), night)
  assert.equal(glass.color.r, hot)
})
