import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { aerialColour, aerialLook, aerialLooks, aerialUniforms, aerialWarmCap, clearAerial, displayLook, setAerial, setFront, setShower,
  winterAerialLooks, type AerialLook } from '../src/aerial-fog'
import { activateGraphics } from '../src/graphics'
import type { HourLight } from '../src/sky-mood'
import { makeSky, settingSun, skyDirection, type SkyLight } from '../src/sky'
import { tracks } from '../src/tracks'

const lights: SkyLight[] = ['day', 'sunset', 'aurora', 'rain']
const brekka = tracks.find(t => t.id === 'brekka')!
const toSrgb = (c: number) => c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055
const toLinear = (c: number) => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4
function lab(srgb: readonly number[]) {
  const [r, g, b] = srgb.map(toLinear)
  const x = (.4124 * r + .3576 * g + .1805 * b) / .95047
  const y = .2126 * r + .7152 * g + .0722 * b
  const z = (.0193 * r + .1192 * g + .9505 * b) / 1.08883
  const f = (t: number) => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]
}
const deltaE = (a: readonly number[], b: readonly number[]) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]))
const luminance = (linear: readonly number[]) => .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2]
// A horizontal sight line at the given angle from the light's bearing.
function around(sun: T.Vector3, degrees: number) {
  const bearing = Math.atan2(sun.z, sun.x) + degrees * Math.PI / 180
  return { x: Math.cos(bearing), y: 0, z: Math.sin(bearing) }
}

test('zero deltas reproduce the plain fog colour at every angle and amount', () => {
  const none: AerialLook = { warm: [0, 0, 0], far: [0, 0, 0] }
  const fog = [.445, .624, .737] as const
  for (const amount of [0, .3, 1]) for (const degrees of [0, 45, 90, 180]) {
    assert.deepEqual(aerialColour(fog, around(new T.Vector3(1, .2, 0), degrees), amount, none, { x: 1, y: .2, z: 0 }), [...fog])
  }
})

test('every fog chunk program reads the shared aerial values without a new variant', () => {
  assert.match(T.ShaderChunk.fog_fragment, /mix\( gl_FragColor\.rgb, aerialColour\( fogColor, vAerialRay, fogFactor \), fogFactor \)/)
  assert.match(T.ShaderChunk.fog_vertex, /vAerialRay = mvPosition\.xyz \* mat3\(viewMatrix\)/)
  assert.match(T.ShaderChunk.fog_pars_fragment, /vec3 aerialColour/)
  assert.match(T.ShaderChunk.fog_pars_vertex, /varying vec3 vAerialRay/)
  // Built-in materials clone ShaderLib; landscape shaders clone UniformsLib.fog.
  for (const source of [T.ShaderLib.standard.uniforms, T.ShaderLib.lambert.uniforms, T.ShaderLib.basic.uniforms, T.UniformsLib.fog]) {
    const copy = T.UniformsUtils.clone(source) as Record<string, T.IUniform>
    for (const name of ['aerialSun', 'aerialWarm', 'aerialFar'] as const) {
      assert.equal(copy[name].value, aerialUniforms[name].value, name + ' is shared by reference')
    }
  }
  // No define or cache key changes: a material keeps its program key.
  const material = new T.MeshStandardMaterial()
  assert.equal(material.customProgramCacheKey(), new T.MeshStandardMaterial().customProgramCacheKey())
})

test('at full fog the haze matches the sky horizon on every side of the light', () => {
  for (const shader of ['medium', 'low'] as const) {
    activateGraphics({ quality: shader } as never)
    for (const winter of [false, true]) for (const light of lights) {
      const sky = makeSky(brekka, light, winter)
      const material = (sky.root.children[0] as T.Mesh<T.BoxGeometry, T.ShaderMaterial>).material
      const look = aerialLook(light, false)
      const sun = skyDirection(brekka, light)
      const fog = new T.Color(sky.fog)
      const linear = [fog.r, fog.g, fog.b] as const
      // Three fills fogColor in the output space and mixes fog after
      // colorspace_fragment: display sRGB on screen and in the multisample
      // target. The shaders get the look as display-space deltas.
      const shown = displayLook(look, linear)
      assert.deepEqual([aerialUniforms.aerialWarm.value.x, aerialUniforms.aerialWarm.value.y, aerialUniforms.aerialWarm.value.z], [...shown.warm])
      assert.deepEqual([aerialUniforms.aerialFar.value.x, aerialUniforms.aerialFar.value.y, aerialUniforms.aerialFar.value.z], [...shown.far])
      assert.equal(material.uniforms.aerialSun.value, aerialUniforms.aerialSun.value)
      const display = linear.map(toSrgb) as unknown as readonly [number, number, number]
      const horizon = material.uniforms.horizon.value as T.Color
      for (const degrees of [0, 45, 90, 180]) {
        const ray = around(sun, degrees)
        // What the look means: the deltas added to the fog in linear light.
        const meant = aerialColour(linear, ray, 1, look, sun).map(toSrgb)
        for (const amount of [.5, 1]) {
          const meantAt = aerialColour(linear, ray, amount, look, sun).map(toSrgb)
          const hazeAt = aerialColour(display, ray, amount, shown, sun)
          assert.ok(deltaE(hazeAt, meantAt) < 3, light + ' ' + degrees + ' at ' + amount + ': ' + deltaE(hazeAt, meantAt))
        }
        // Terrain, water and the far coast: the display fog plus the deltas.
        const haze = aerialColour(display, ray, 1, shown, sun)
        // The sky (aerialHorizon, display output): its sRGB horizon plus the
        // same deltas; its decode and the output encode cancel.
        const band = aerialColour([horizon.r, horizon.g, horizon.b], ray, 1, shown, sun).map(c => toSrgb(toLinear(c)))
        assert.ok(deltaE(haze, band) < 1, light + ' ' + degrees + ' seam: ' + deltaE(haze, band))
        assert.ok(deltaE(haze, meant) < 3, light + ' ' + degrees + ': ' + deltaE(haze, meant))
      }
      material.dispose()
      sky.root.children[0].removeFromParent()
    }
  }
  activateGraphics({ quality: 'high' } as never)
})

test('on High the haze is the light of the air by the skyline, towards the sun and away from it', () => {
  activateGraphics({ quality: 'high' } as never)
  for (const winter of [false, true]) for (const light of lights) {
    const sky = makeSky(brekka, light, winter) as ReturnType<typeof makeSky> & { show: { hour: HourLight } }
    const { material } = sky.root.children[0] as T.Mesh<T.BoxGeometry, T.ShaderMaterial>
    const scene = new T.FogExp2(sky.fog), horizon = material.uniforms.horizon.value as T.Color, { hour } = sky.show
    // The scene's own fog gets the colour as it is, also where it is brighter than a hex code can say.
    sky.lend(scene)
    assert.ok(deltaE(horizon.toArray(), scene.color.toArray().map(toSrgb)) < 1, light)
    const { aerialWarm: warm, aerialFar: far, aerialSun: sun } = aerialUniforms
    const look: AerialLook = { warm: [warm.value.x, warm.value.y, warm.value.z], far: [far.value.x, far.value.y, far.value.z] }
    const haze = (degrees: number) => aerialColour([horizon.r, horizon.g, horizon.b], around(new T.Vector3().copy(sun.value as T.Vector3), degrees), 1, look, sun.value).map(toLinear)
    // To the side it is the air itself. Towards the sun it takes the glare along.
    const air = hour.radiance(.014, 1.9), side = haze(1.9 * 180 / Math.PI), front = haze(0)
    assert.ok(Math.abs(luminance(side) / luminance(air) - 1) < .35, light + ' beside the sun ' + luminance(side) / luminance(air))
    assert.ok(luminance(front) > luminance(side), light + ' towards it')
    assert.ok([...front, ...side].every(c => Number.isFinite(c) && c >= 0 && c < 4), light)
    material.dispose()
  }
})

test('the warm side stays capped so the HUD keeps its contrast over the horizon', () => {
  for (const look of [...Object.values(aerialLooks), ...Object.values(winterAerialLooks)]) {
    assert.ok(Math.max(...look.warm) <= aerialWarmCap)
    // Rain stays essentially the plain fog.
  }
  activateGraphics({ quality: 'medium' } as never)
  for (const light of lights) for (const winter of [false, true]) {
    const sky = makeSky(brekka, light, winter)
    const fog = new T.Color(sky.fog), sun = skyDirection(brekka, light)
    const base = luminance([fog.r, fog.g, fog.b])
    for (const degrees of [0, 45, 90, 180]) {
      const lifted = luminance(aerialColour([fog.r, fog.g, fog.b], around(sun, degrees), 1, aerialLook(light, winter), sun))
      assert.ok(lifted - base <= .12, light + ' ' + degrees + ' lifts the horizon by ' + (lifted - base))
    }
    ;(sky.root.children[0] as T.Mesh<T.BoxGeometry, T.ShaderMaterial>).material.dispose()
  }
  assert.ok(Math.max(...aerialLooks.rain.warm, ...aerialLooks.rain.far.map(Math.abs)) < .01)
})

test('the sky that set the look owns it until it is disposed; the setting sun moves the lobe', () => {
  activateGraphics({ quality: 'high' } as never)
  const first = makeSky(brekka, 'sunset')
  const second = makeSky(brekka, 'day')
  const material = (sky: typeof first) => (sky.root.children[0] as T.Mesh<T.BoxGeometry, T.ShaderMaterial>).material
  // Disposing a replaced sky leaves the current look alone.
  material(first).dispose()
  assert.notDeepEqual({ ...aerialUniforms.aerialWarm.value }, { x: 0, y: 0, z: 0 })
  material(second).dispose()
  assert.deepEqual({ ...aerialUniforms.aerialWarm.value }, { x: 0, y: 0, z: 0 })
  assert.deepEqual({ ...aerialUniforms.aerialFar.value }, { x: 0, y: 0, z: 0 })

  const sunset = makeSky(brekka, 'sunset')
  const camera = new T.PerspectiveCamera()
  const key = skyDirection(brekka, 'sunset')
  const height = () => aerialUniforms.aerialSun.value.y
  assert.ok(Math.abs(height() - settingSun(key, 0).y) < 1e-9)
  for (let i = 0; i < 600; ++i) sunset.update(.1, camera)
  assert.ok(Math.abs(height() - settingSun(key, 60).y) < 1e-9)
  assert.ok(height() < settingSun(key, 0).y)
  sunset.rewindSun()
  assert.ok(Math.abs(height() - settingSun(key, 0).y) < 1e-9)
  material(sunset).dispose()
  setAerial(aerialLooks.day, { x: 0, y: 1, z: 0 }, camera)
  clearAerial()
  assert.deepEqual({ ...aerialUniforms.aerialWarm.value }, { x: 0, y: 0, z: 0 })
})

test('in a race the rain stands everywhere, as hard as it falls here; a shower that travels has its own place',()=>{
  const sky={},front=()=>{const {x,y,z,w}=aerialUniforms.aerialFront.value;return [x,y,z,w]}
  clearAerial()
  setAerial(aerialLooks.day,{x:0,y:1,z:0},sky)
  assert.deepEqual(front(),[0,0,0,0])
  setShower(.7,0,sky)
  assert.deepEqual(front(),[1e5,-1e5,.7,0])
  setFront(-1000,-6000,1,1)
  setShower(.2,.5,sky)
  assert.deepEqual(front(),[-1000,-6000,1,1])
  setFront()
  assert.deepEqual(front(),[1e5,-1e5,.2,0])
  // The next sky knows nothing of that rain.
  setAerial(aerialLooks.day,{x:0,y:1,z:0},{})
  assert.deepEqual(front(),[0,0,0,0])
  clearAerial()
})
