import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { activateGraphics, type Tier } from '../src/graphics'
import { withOpenSides } from '../src/open-track'
import { applyRainFinish } from '../src/rain-paint'
import { fitRoadDust } from '../src/road-dust'
import { valleyReflections } from '../src/valley-reflections'
import { racingTracks } from '../src/tracks'
import { makeVehicle } from '../src/vehicle'

test.afterEach(() => activateGraphics({ quality: 'low' }))

function compile(material: T.Material) {
  const base = material instanceof T.MeshPhysicalMaterial ? T.ShaderLib.physical : T.ShaderLib.standard
  const shader = { ...base, uniforms: {} } as Parameters<T.Material['onBeforeCompile']>[0]
  material.onBeforeCompile(shader, {} as T.WebGLRenderer)
  return shader
}

function car(shader: Tier = 'high', open = true, wet = false, snow = false, runway = false) {
  activateGraphics({ quality: 'low', graphics: { shader, particles: 'high' } })
  const spec = cars.find(c => c.id === 'cx30')!
  const course = racingTracks.find(t => t.id === (runway ? 'airport' : 'brekka'))!
  const model = makeVehicle(spec, makeTune(spec))
  const frame = model.lamps.frame
  const body = frame.getObjectByName('Bodywork')
  assert.ok(body instanceof T.Mesh && body.material instanceof T.MeshPhysicalMaterial)
  const panels = frame.children.slice()
  const grain = new T.Texture()
  const amount = fitRoadDust(model, withOpenSides(course,open), grain, wet, snow)
  assert.ok(amount)
  assert.equal(frame.children.length,panels.length)
  assert.ok(panels.every((node,i) => node === frame.children[i]))
  const key = body.material.customProgramCacheKey()
  const tyre = model.root.getObjectByName('Tire')
  assert.ok(tyre instanceof T.Mesh)
  return { amount, frame, grain, key, shader: compile(body.material), body, tyre: compile(tyre.material) }
}

test('only High with open sides installs the fresh layer, keeping the same two grain lookups', () => {
  const standard = car('high',false)
  for (const sample of [standard,car('low'),car('medium')]) {
    assert.doesNotMatch(sample.shader.fragmentShader, /#define ROAD_FILM|dustVerge|roadPile/)
    assert.doesNotMatch(sample.tyre.fragmentShader, /treadPickup|treadEarth|vRubber/)
    assert.equal(sample.tyre.uniforms.treadPickup,undefined)
    assert.match(sample.shader.fragmentShader, /if \(dustAmount > 0\.\)/)
  }
  const open = car()
  assert.notEqual(open.key,standard.key)
  const source = open.shader.fragmentShader
  assert.match(source, /#define ROAD_FILM/)
  assert.match(source, /dustAmount > 0\. \|\| offRoad/)
  assert.match(source, /mix\(dustVerge\.x,dustVerge\.y,smoothstep\([^)]*point\.x\)\)/)
  assert.equal(source.match(/texture2D\(dustGrain/g)?.length,2)
  assert.equal(open.shader.uniforms.dustGrain.value,open.grain)
  assert.match(open.tyre.fragmentShader, /treadDust > 0\. \|\| treadPickup > 0\./)
  // The entire odometer-based pass must remain identical on either course.
  const mineral = (s:string) => s.slice(s.indexOf('vec3 point = dustPosition'),s.indexOf('totalEmissiveRadiance *= 1.-coverage;'))
  assert.ok(mineral(source).length > 100)
  assert.equal(mineral(source),mineral(standard.shader.fragmentShader))
})

test('a single racer owns both flank inputs and can splash a clean car on the runway', () => {
  const runway = car('high',true,false,false,true)
  const other = car()
  assert.equal(runway.key,other.key)
  assert.equal(runway.amount.value,0)
  assert.deepEqual(runway.amount.verge.toArray(),[0,0])
  runway.amount.verge.set(.72,.13)
  const seen = new Set<string>()
  for (const mesh of runway.frame.children) {
    if (!(mesh instanceof T.Mesh)) continue
    const { uniforms, fragmentShader } = compile(mesh.material)
    const name = mesh.material.name
    if (['Bodywork','Motorsport wrap','Clear-coated carbon','Lower trim'].includes(name)) {
      assert.equal(uniforms.dustVerge.value,runway.amount.verge)
      assert.equal(uniforms.dustAmount,runway.amount)
      assert.equal(uniforms.dustGrain.value,runway.grain)
      assert.match(fragmentShader, /#define ROAD_FILM/)
      seen.add(name)
    } else {
      assert.equal(uniforms.dustVerge,undefined,name)
      assert.doesNotMatch(fragmentShader, /#define ROAD_FILM/,name)
    }
  }
  for (const name of ['Bodywork','Motorsport wrap','Lower trim']) assert.ok(seen.has(name),name)
  assert.deepEqual(other.amount.verge.toArray(),[0,0])
  assert.equal(runway.body.material.customProgramCacheKey(),runway.key)
  assert.equal(runway.amount.value,0)
})

test('wet loam, dry gravel and salt use the same shader and perturb the physical finish before lighting', () => {
  const dry = car(), wet = car('high',true,true), snow = car('high',true,false,true)
  assert.deepEqual([dry,wet,snow].map(c => c.shader.uniforms.dustWeather.value),[0,1,-1])
  const [dust,loam,salt] = [dry,wet,snow].map(c => c.tyre.uniforms.treadEarth.value as T.Vector4)
  assert.ok(dust.x > dust.z && dust.x > loam.x && dust.w > loam.w)
  assert.ok(salt.z > salt.x && salt.x > dust.x && salt.w > dust.w)
  assert.equal(dry.tyre.fragmentShader,wet.tyre.fragmentShader)
  for (const mode of [wet,snow]) {
    assert.equal(mode.key,dry.key)
    assert.equal(mode.shader.fragmentShader,dry.shader.fragmentShader)
  }
  const fs = dry.shader.fragmentShader
  const anchors = ['#include <metalnessmap_fragment>', 'float roadFilm = 0.', 'if (offRoad)',
    'roadPile = roadFilm', '#include <normal_fragment_maps>', 'dFdx(roadPile)',
    '#include <lights_physical_fragment>', 'material.clearcoat *=', '#include <lights_fragment_begin>']
  let last = -1
  for (const anchor of anchors) {
    const at = fs.indexOf(anchor)
    assert.ok(at > last,anchor)
    last = at
  }
})

test('each tyre follows the contacted flank through roll, steering and a rinse, on an otherwise clean runway', () => {
  activateGraphics({ quality: 'low', graphics: { shader: 'high' } })
  const runway = withOpenSides(racingTracks.find(t => t.id === 'airport')!,true)
  for (const id of ['cx30','massey','massey-super','motorbike']) {
    const spec = cars.find(c => c.id === id)!
    const car = makeVehicle(spec,makeTune(spec))
    car.root.position.set(190,5,-222)
    car.root.rotation.set(.7,1,3)
    const tyres = car.root.getObjectsByProperty('name','Tire').map(node => {
      assert.ok(node instanceof T.Mesh && node.material instanceof T.MeshStandardMaterial)
      const side = Math.sign(node.parent!.parent!.position.x)
      return { node, side, material: node.material, geometry: node.geometry, clean: compile(node.material) }
    })
    const bike = id === 'motorbike'
    assert.equal(tyres.length,bike ? 2 : 4)
    if (!bike) assert.deepEqual(tyres.map(t => t.side).sort(),[-1,-1,1,1])
    const load = fitRoadDust(car,runway,new T.Texture(),false)!
    const readings = tyres.map(({node,side,material,geometry,clean}) => {
      assert.equal(node.material,material)
      assert.equal(node.geometry,geometry)
      const shader = compile(material)
      const { uniforms, fragmentShader } = shader
      assert.equal(uniforms.treadPickup.value,0)
      assert.equal(uniforms.treadDust,load)
      assert.equal(uniforms.wheelSpin,clean.uniforms.wheelSpin)
      assert.equal(uniforms.treadPhase,clean.uniforms.treadPhase)
      assert.equal(fragmentShader.split('texture2D(').length,clean.fragmentShader.split('texture2D(').length)
      if (bike) assert.doesNotMatch(fragmentShader,/wheelSpin|vRubber/)
      else assert.match(shader.vertexShader,/vRubber = position.yz/)
      return { side, uniforms, material, version: material.version }
    })
    for (const [left,right] of [[.84,0],[.16,.9],[0,0]]) {
      load.verge.set(left,right)
      car.update(1/60,29,-.63,false,false)
      for (const { side, uniforms, material, version } of readings) {
        assert.equal(uniforms.treadPickup.value,bike ? Math.max(left,right) : side < 0 ? left : right,id)
        assert.equal(material.version,version)
        assert.equal(uniforms.treadDust.value,0)
        if (!bike) assert.ok(uniforms.wheelSpin.value > 0)
      }
    }
  }
})

test('the rain and valley layers see the same film value while the wet glass stays untouched', () => {
  activateGraphics({ quality: 'high' })
  const renderer = {
    coordinateSystem: T.WebGLCoordinateSystem, xr: { enabled: false },
    getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
    setRenderTarget() {}, render() {}
  } as unknown as T.WebGLRenderer
  const course = withOpenSides(racingTracks.find(t => t.id === 'brekka')!,true)
  const spec = cars.find(c => c.id === 'cx30')!
  const model = makeVehicle(spec,makeTune(spec))
  const probe = valleyReflections(renderer,new T.Group(),course,'rain')
  try {
    probe.apply(model.root)
    applyRainFinish(model.root)
    const pane = model.lamps.frame.getObjectByName('Privacy glass')
    const paint = model.lamps.frame.getObjectByName('Bodywork')
    assert.ok(pane instanceof T.Mesh && paint instanceof T.Mesh)
    const window = compile(pane.material).fragmentShader
    const amount = fitRoadDust(model,course,new T.Texture(),true)!
    amount.verge.set(.5,0)
    assert.equal(compile(pane.material).fragmentShader,window)
    assert.doesNotMatch(window, /#define ROAD_FILM/)
    const { fragmentShader, uniforms } = compile(paint.material)
    assert.equal(uniforms.dustVerge.value,amount.verge)
    assert.ok(uniforms.paintedSky && uniforms.beadMap)
    const write = fragmentShader.indexOf('roadFilm = min(')
    assert.ok(write > fragmentShader.indexOf('#define ROAD_FILM'))
    assert.ok(fragmentShader.indexOf('gloss *= 1. - roadFilm') > write)
    assert.ok(fragmentShader.indexOf('wet *= 1. - .78 * roadFilm') > write)
  } finally {
    probe.dispose()
  }
})
