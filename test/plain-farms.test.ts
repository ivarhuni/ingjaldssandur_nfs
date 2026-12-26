import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { brekkaThings } from '../src/farm-brekka'
import { FarmKit } from '../src/farm-kit'
import { clearFarms, deliverFarms, farmFiles, farmSheet } from '../src/farm-models'
import { farmSurface, nightFill, roomAtNight } from '../src/farm-surface'
import { activateGraphics } from '../src/graphics'
import { applySeason } from '../src/season'
import { tracks } from '../src/tracks'
import { makeWorld } from '../src/world'
import { sum } from './glsl-sums'
import { active } from './shader-text'

// What Medium and Low have of the farms that High has.
const back = () => { clearFarms(); activateGraphics({ quality: 'low' }) }

test('the milk table and the post box stand by the road on Low too, as large as the models of them', t => {
  t.after(back)
  for (const name of farmFiles.filter(name => name.endsWith('.farm'))) {
    const b = readFileSync('public/farms/' + name)
    deliverFarms(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
  }
  const box = (id: string) => new T.Box3().setFromArray(farmSheet(id, 0)!.position)
  activateGraphics({ quality: 'low' })
  for (const winter of [false, true]) {
    const kit = new FarmKit(() => 0, 'aurora', undefined, winter)
    brekkaThings(kit.world, () => true)
    const all = kit.finish(), m = new T.Matrix4(), at = new T.Vector3(), size = new T.Vector3(), corner = new T.Vector3()
    for (const [id, x, z] of [['churns', 14.6, 15.6], ['postbox', 12.6, 16.6]] as const) {
      const built = new T.Box3()
      all.traverse(o => {
        const mesh = o as T.InstancedMesh
        if (!mesh.isInstancedMesh) return
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, m)
          if (Math.hypot(at.setFromMatrixPosition(m).x - x, at.z - z) > 1.25) continue
          for (const a of [-.5, .5]) for (const b of [-.5, .5]) for (const c of [-.5, .5]) built.expandByPoint(corner.set(a, b, c).applyMatrix4(m))
        }
      })
      assert.ok(!built.isEmpty(), id + ' stands there')
      const model = box(id)
      built.getSize(size)
      assert.ok(Math.abs(built.max.y - model.max.y) < .2, id + ' is ' + built.max.y + ' high, the model ' + model.max.y)
      assert.ok(Math.abs(size.x - (model.max.x - model.min.x)) < .45, id + ' is ' + size.x + ' wide, the model ' + (model.max.x - model.min.x))
    }
  }
})

test('in winter the yard of Brekka lies under trodden snow below High, and gravel shows only where it is worn', t => {
  t.after(back)
  const brekka = tracks.find(track => track.id === 'brekka')!
  for (const quality of ['medium', 'low'] as const) {
    activateGraphics({ quality })
    const world = makeWorld(brekka, 'aurora')
    applySeason(world, 'aurora', true)
    const { material } = world.getObjectByName('Brekka | yard gravel and footings') as T.Mesh<T.BufferGeometry, T.ShaderMaterial>
    const shader = { vertexShader: material.vertexShader, fragmentShader: material.fragmentShader, uniforms: { ...material.uniforms } } as T.WebGLProgramParametersWithUniforms
    material.onBeforeCompile(shader, {} as T.WebGLRenderer)
    const text = active(shader.fragmentShader, { ...material.defines, ...shader.defines }), told = text.match(/col = mix\(stone \* vec3[^;]*;/)
    assert.ok(told, quality + ' has gravel under the northern lights in the middle of the snow')
    // The gravel as it lies there: a middling stone, darker where nobody has walked.
    const stone = [.335, .337, .324], gravelAt = (worn: number) => .89 * (.66 + .3 * Math.min(1, worn))
    // One colour after the other.
    const yard = (worn: number) => stone.map((of, c) => sum(told[0].replace(/^col = /, '').replace(/vec3\(([^)]*)\)/g, (_, list: string) => '(' + list.split(',')[c] + ')'))(
      { stone: of, col: of * gravelAt(worn), stonework: { g: .44 }, grass: { g: .43 }, worn, rough: 0, glow: 1 }) as number)
    const plain = yard(.5), wheels = yard(1), gravel = stone.map((of, c) => of * gravelAt(.5) * [1.18, 1.39, 1.59][c] * (1.21 - .29 * .5))
    assert.ok(plain[1] > 1.08 * gravel[1], quality + ': ' + plain + ' is no lighter than ' + gravel)
    assert.ok(plain[2] > 1.3 * plain[0], quality + ': snow is blue at night')
    assert.ok(wheels[1] < plain[1] && wheels[1] > .7 * plain[1], quality + ': the wheels have worn it, and it is no hole')
  }
})

test('the walls of the farms are as dark on Medium at night as on High', t => {
  t.after(back)
  const fill = (quality: 'high' | 'medium', light: 'aurora' | 'day' | 'rain' | 'sunset') => {
    activateGraphics({ quality })
    const material = farmSurface(light), shader = { ...T.ShaderLib.standard, uniforms: {} } as unknown as T.WebGLProgramParametersWithUniforms
    material.onBeforeCompile(shader, {} as T.WebGLRenderer)
    assert.match(shader.fragmentShader, /reflectedLight\.indirectDiffuse \*= open \* farmFill;/)
    return (shader.uniforms.farmFill.value as T.Vector3).toArray()
  }
  assert.deepEqual(fill('high', 'aurora'), [nightFill, nightFill, nightFill])
  assert.deepEqual(fill('medium', 'aurora'), roomAtNight.map(c => c * nightFill))
  for (const light of ['day', 'rain', 'sunset'] as const) assert.deepEqual(fill('medium', light), [1, 1, 1], light)
  // Of the light of one bright room the night keeps the blue, and little of that.
  assert.ok(roomAtNight[2] < .8 && roomAtNight[0] < roomAtNight[1] && roomAtNight[1] < roomAtNight[2])
})
