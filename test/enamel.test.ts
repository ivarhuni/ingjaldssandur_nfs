import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { Coach, deliver } from '../src/coachwork'
import { activateGraphics } from '../src/graphics'
import { lacquer } from '../src/lacquer'
import { makeVehicle } from '../src/vehicle'

const bytes = (id: string) => {
  const b = readFileSync(new URL('../public/cars/' + id + '.car', import.meta.url))
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
}
const written = (solid: boolean) => {
  const paint = lacquer(new T.MeshPhysicalMaterial(), new T.Color('#f02522'), solid)
  const shader = { ...T.ShaderLib.physical, uniforms: {} } as T.WebGLProgramParametersWithUniforms
  paint.onBeforeCompile(shader, {} as T.WebGLRenderer)
  return { paint, code: shader.fragmentShader, key: paint.customProgramCacheKey() }
}

test('solid enamel carries no metal and no flakes, and is a program of its own', () => {
  const metallic = written(false), enamel = written(true)
  assert.ok(metallic.paint.metalness > .5)
  assert.equal(enamel.paint.metalness, 0)
  assert.notEqual(metallic.key, enamel.key)
  assert.match(enamel.code, /#define LACQUER_SOLID/)
  assert.doesNotMatch(metallic.code, /#define LACQUER_SOLID/)
  // The same mirror image of the road lies in both coats.
  for (const { code } of [metallic, enamel]) assert.match(code, /clearcoatSpecularIndirect = surroundLight/)
})

test('the Corolla wears its year: enamel, warm bulbs and a rear window without a wiper', t => {
  activateGraphics({ quality: 'high' })
  t.after(() => { activateGraphics({ quality: 'low' }); deliver('corolla') })
  deliver('corolla', bytes('corolla'))
  const { measure } = new Coach(bytes('corolla')), car = cars.find(c => c.id === 'corolla')!
  assert.deepEqual([measure.saloon, measure.enamel, measure.halogen], [true, true, true])
  const { root } = makeVehicle(car, makeTune(car))
  assert.equal(root.getObjectByName('Rear wiper'), undefined)
  let warm = 0
  root.traverse(o => {
    if (o instanceof T.Mesh && o.material instanceof T.MeshBasicMaterial && o.material.color.getHexString() === 'ffdca6') warm++
  })
  assert.ok(warm > 0, 'warm headlamps')
})

test('the number on the tail stands on one side only and reads from behind', () => {
  // Its corner of the livery sheet: the rows behind the rear screen (src/body-stripes.ts).
  const coach = new Coach(bytes('corolla'))
  for (const level of [0, 1] as const) {
    const wrap = coach.sheet(level, 'wrap')!, found: number[] = []
    for (let i = 0; i < wrap.uv.length / 2; i++) {
      const px = wrap.uv[2 * i] * 2048, py = (1 - wrap.uv[2 * i + 1]) * 1024
      if (wrap.position[3 * i + 2] > 1.9 && px > 1536 + 270 && px < 1536 + 430 && py > 733 && py < 843) found.push(i)
    }
    assert.ok(found.length > 20, 'copy ' + level)
    assert.ok(found.every(i => wrap.position[3 * i] > .3), 'on the right half')
    const [a, b] = [found.reduce((m, i) => wrap.position[3 * i] < wrap.position[3 * m] ? i : m), found.reduce((m, i) => wrap.position[3 * i] > wrap.position[3 * m] ? i : m)]
    assert.ok(wrap.uv[2 * a] < wrap.uv[2 * b], 'left to right for whoever follows')
  }
})
