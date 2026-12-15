import { strict as assert } from 'node:assert'
import test from 'node:test'
import * as T from 'three'
import { saebolChurch as church } from '../src/saebol-church'
import { dwelling } from '../src/farm-buildings'
import { icelandicFlag } from '../src/farm-flag'
import { FarmKit } from '../src/farm-kit'
import type { SkyLight } from '../src/sky'

function rig(light: SkyLight) {
  const time = new T.Uniform(0)
  const kit = new FarmKit(() => 0, light, time)
  const pole = kit.world.at(8, 9, 10, .43)
  icelandicFlag(pole)
  const flag = kit.finish().getObjectByName('Vorblóm · Icelandic flag')
  assert.ok(flag instanceof T.Mesh && flag.material instanceof T.MeshLambertMaterial)
  return { time, pole, flag }
}

test('the 25 × 18 cloth carries a four-unit white cross with a two-unit red inset', () => {
  const { flag } = rig('day')
  const map = flag.material.map
  assert.ok(map instanceof T.DataTexture && map.generateMipmaps)
  assert.equal(map.colorSpace, T.SRGBColorSpace)
  const { width, height, data } = map.image
  const unit = width / 25
  assert.equal(height, unit * 18)
  for (let y = 0; y < 18; ++y) for (let x = 0; x < 25; ++x) {
    const index = 4 * (Math.floor((y+.5)*unit)*width + Math.floor((x+.5)*unit))
    const red = x === 8 || x === 9 || y === 8 || y === 9
    const white = x === 7 || x === 10 || y === 7 || y === 10
    const rgb = red ? 0xdc1e35 : white ? 0xffffff : 0x02529c
    assert.equal((data[index] << 16) | (data[index+1] << 8) | data[index+2], rgb)
  }
})

test('Vorblóm keeps its single flag on the gable, with no flag on the church', () => {
  const hall = new FarmKit(() => 0, 'day')
  const frame = hall.world.at(17, 22, -8, 1.56)
  dwelling(frame, 'vonarland', 6.5, 12.6)
  const flags = hall.finish().children.filter(o => o.name === 'Vorblóm · Icelandic flag')
  assert.equal(flags.length, 1)
  assert.ok(flags[0].position.distanceTo(frame.point(0, 8.66, 6.48)) < 1e-6)
  assert.equal(flags[0].rotation.y, frame.yaw + Math.PI)
  const site = new FarmKit(() => 0, 'day')
  church(site.world)
  assert.equal(site.finish().getObjectByName(flags[0].name), undefined)
})

test('the flag and its depth pass follow the same pausable clock in every sky', () => {
  for (const light of ['aurora','day','rain','sunset'] as const) {
    const { time, pole, flag } = rig(light)
    assert.ok(flag.position.equals(pole.origin))
    assert.equal(flag.rotation.y, pole.yaw)
    const plane = flag.geometry
    assert.ok(plane instanceof T.PlaneGeometry)
    assert.equal(plane.parameters.width, 25 * .091)
    assert.equal(plane.parameters.height, 18 * .091)
    assert.ok(plane.getAttribute('position').count <= 300)
    const depth = flag.customDepthMaterial
    assert.ok(depth instanceof T.MeshDepthMaterial)
    for (const material of [flag.material, depth]) {
      const lib = material === depth ? T.ShaderLib.depth : T.ShaderLib.lambert
      const shader = { ...lib, uniforms:{} } as Parameters<T.Material['onBeforeCompile']>[0]
      material.onBeforeCompile(shader, {} as T.WebGLRenderer)
      assert.equal(shader.uniforms.airTime, time)
      assert.equal(shader.uniforms.wet.value, Number(light === 'rain'))
      assert.match(shader.vertexShader, /flagPosition\(uv\)/)
    }
    let disposed = false
    depth.addEventListener('dispose', () => disposed = true)
    flag.material.dispose()
    assert.ok(disposed)
  }
})
