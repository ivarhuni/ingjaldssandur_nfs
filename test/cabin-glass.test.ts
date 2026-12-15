import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { applyRainFinish } from '../src/rain-paint'
import { panelGrids } from '../src/body-mesh'
import { makeVehicle } from '../src/vehicle'

test.afterEach(() => activateGraphics({ quality: 'low' }))

function compile(mat: T.MeshStandardMaterial) {
  const shader = { ...T.ShaderLib.standard, uniforms: {} } as Parameters<T.Material['onBeforeCompile']>[0]
  mat.onBeforeCompile(shader, {} as T.WebGLRenderer)
  return shader
}

test('all ten road shells keep one High interior with distinct pane grids', () => {
  activateGraphics({ quality: 'high' })
  const fitted: string[] = []
  for (const car of cars) {
    const model = makeVehicle(car, makeTune(car))
    model.lamps.frame.traverse(part => {
      if (!(part instanceof T.Mesh) || !(part.material instanceof T.MeshStandardMaterial)) return
      const shader = compile(part.material)
      const { cabinBox, cabinSeats } = shader.uniforms
      if (!cabinBox) return
      assert.equal(shader.uniforms.backlitHatch.value, Number(car.id === 'cx30'), car.id)
      fitted.push(car.id)
      assert.equal(part.material.name, 'Privacy glass')
      assert.equal(part.material.transparent, false)
      const { x: width, y: height, z: cowl, w: tail } = cabinBox.value
      const { x: belt, z: front, w: rear } = cabinSeats.value
      assert.ok(width > .7 && height > .4)
      assert.ok(cowl < front && front < rear && rear < tail)
      assert.ok(rear - front > .6)
      const { uv, position, normal } = part.geometry.attributes
      // Rounded quarter lights do not start at the corner of the UV tile.
      const starts = new Set(panelGrids.get(part.geometry)!.map(grid => grid.start))
      const grids: Set<string>[] = []
      for (let i = 0; i < uv.count; i++) {
        if (uv.getX(i) < 1) continue
        if (starts.has(i)) grids.push(new Set())
        // Leave a margin either side of the vertex shader's .45 cutoff.
        const x = Math.abs(normal.getX(i))
        assert.ok(x < .4 || x > .5)
        grids.at(-1)!.add(x > .45 ? 'side' : position.getZ(i) > 0 ? 'tail' : 'front')
        assert.ok(position.getY(i) > belt)
        assert.ok(position.getY(i) < belt + height)
      }
      const expected = car.id === 'rover'
        ? ['front', 'front', ...Array(6).fill('side'), 'tail', 'tail', 'tail']
        : car.id === 'lundi' ? ['front', ...Array(4).fill('side'), 'tail']
        : car.id === 'toggi' ? ['front', 'front', 'side', 'side', 'tail']
        : ['front', 'side', 'side', 'tail']
      assert.equal(grids.length, expected.length)
      assert.deepEqual(grids.flatMap(grid => [...grid]).sort(), expected)
    })
  }
  assert.deepEqual(fitted.sort(), ['corolla', 'cx3', 'cx30', 'lancer', 'legacy01', 'legacy03', 'lundi', 'rover', 'toggi', 'volvo'])
})

test('opaque panes retain weather, blade and wiper on High, with the same geometry as Medium shaders', () => {
  const car = cars.find(car => car.id === 'cx30')!
  function build(shader: 'medium' | 'high') {
    activateGraphics({ quality: 'high', graphics: { shader } })
    const model = makeVehicle(car, { ...makeTune(car), wing: true, spoiler: 'gt' })
    applyRainFinish(model.root)
    const pane = model.lamps.frame.getObjectByName('Privacy glass')
    assert.ok(pane instanceof T.Mesh && pane.material instanceof T.MeshStandardMaterial)
    const coat = model.lamps.frame.getObjectByName('Bodywork')
    assert.ok(coat instanceof T.Mesh && coat.material instanceof T.MeshStandardMaterial)
    assert.equal(coat.material.color.getHexString(), car.paint.slice(1))
    return { pane, glass: compile(pane.material), paint: compile(coat.material) }
  }
  const medium = build('medium'), high = build('high')
  assert.deepEqual(high.pane.geometry.attributes.position.array, medium.pane.geometry.attributes.position.array)
  assert.deepEqual(high.pane.geometry.index!.array, medium.pane.geometry.index!.array)
  assert.doesNotMatch(medium.glass.fragmentShader, /cabinLight/)
  assert.doesNotMatch(medium.paint.fragmentShader, /ROAD_LACQUER/)
  assert.match(high.paint.fragmentShader, /ROAD_LACQUER/)
  const { uniforms, fragmentShader } = high.glass
  assert.ok(uniforms.cabinBox && uniforms.wing && uniforms.beadMap && uniforms.wipeTime)
  assert.equal(fragmentShader.match(/#include <opaque_fragment>/g)?.length, 1)
  assert.equal(fragmentShader.match(/#include <tonemapping_fragment>/g)?.length, 1)
})
