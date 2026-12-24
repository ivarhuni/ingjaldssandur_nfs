import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { activateGraphics, type Tier } from '../src/graphics'
import { withOpenSides } from '../src/open-track'
import { fitRoadDust } from '../src/road-dust'
import { racingTracks } from '../src/tracks'
import { makeVehicle } from '../src/vehicle'

test.afterEach(() => activateGraphics({ quality: 'low' }))

function compile(material: T.Material) {
  const base = material instanceof T.MeshPhysicalMaterial ? T.ShaderLib.physical : T.ShaderLib.standard
  const shader = { ...base, uniforms: {} } as Parameters<T.Material['onBeforeCompile']>[0]
  material.onBeforeCompile(shader, {} as T.WebGLRenderer)
  return shader
}

test('only High with open sides lets the tyres pick up earth, in the colour of the weather', () => {
  const tyre = (shader: Tier, open: boolean, wet = false, snow = false) => {
    activateGraphics({ quality: 'low', graphics: { shader, particles: 'high' } })
    const spec = cars.find(c => c.id === 'cx30')!
    const car = makeVehicle(spec,makeTune(spec))
    fitRoadDust(car,withOpenSides(racingTracks.find(t => t.id === 'brekka')!,open),wet,snow,wet ? 'rain' : 'day')
    return compile((car.root.getObjectByName('Tire') as T.Mesh<T.BufferGeometry,T.Material>).material)
  }
  for (const plain of [tyre('high',false),tyre('low',true),tyre('medium',true)]) {
    assert.doesNotMatch(plain.fragmentShader,/treadPickup|treadEarth|vRubber/)
    assert.equal(plain.uniforms.treadPickup,undefined)
  }
  const [dry,wet,snow] = [tyre('high',true),tyre('high',true,true),tyre('high',true,false,true)]
  assert.match(dry.fragmentShader,/treadDust > 0\. \|\| treadPickup > 0\./)
  assert.equal(dry.fragmentShader,wet.fragmentShader)
  const [dust,loam,salt] = [dry,wet,snow].map(c => c.uniforms.treadEarth.value as T.Vector4)
  assert.ok(dust.x > dust.z && dust.x > loam.x && dust.w > loam.w)
  assert.ok(salt.z > salt.x && salt.x > dust.x && salt.w > dust.w)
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
    const load = fitRoadDust(car,runway,false,false,'day')
    const readings = tyres.map(({node,side,material,geometry,clean}) => {
      assert.equal(node.material,material)
      assert.equal(node.geometry,geometry)
      const shader = compile(material)
      const { uniforms, fragmentShader } = shader
      assert.equal(uniforms.treadPickup.value,0)
      assert.equal(uniforms.treadDust,load.film)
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

