import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Coat } from '../src/coat'
import { noDirt } from '../src/coat-look'
import { solid, solidWood } from '../src/joiner-wood'
import { dry, strokes, WetFront } from '../src/paint-wet'

const step = 1 / 60, p = new T.Vector3()
/** Rolls one band up a wall in so many seconds. */
function band(wet: WetFront, x: number, secs = 1.2, who = 0) { for (let t = 0; t <= secs; t += step) { wet.roll(who, p.set(x, .1 + 1.5 * t / secs, 0)); wet.update(step) } }

test('a stroke is wet when it is laid, dry five seconds later from its beginning on, and never wet again', () => {
  const wet = new WetFront(.113), low = new T.Vector3(0, .3, 0), high = new T.Vector3(0, 1.5, 0)
  band(wet, 0)
  assert.ok(wet.at(low) > .99 && wet.at(high) > .99)
  assert.equal(wet.at(new T.Vector3(.2, .8, 0)), 0, 'and only where the roller was')
  const ends: number[] = [0, 0]
  for (let t = 0; t < 30; t += step) {
    wet.update(step);
    [low, high].forEach((o, i) => { const w = wet.at(o); if (w > 0) { assert.ok(!ends[i], 'wet again'); assert.ok(t < dry) } else ends[i] ||= t })
  }
  assert.ok(ends[0] < ends[1] && ends[1] - ends[0] > .5, 'the lower end dries first: ' + ends)
})

test('two rollers that work all the time never lose a stroke that is still wet', () => {
  const wet = new WetFront(.113)
  const laid: { x: number, y: number, t: number }[] = []
  let now = 0
  for (let k = 0; k < 40; k++) for (let t = 0; t <= 1.15; t += step) {
    for (const who of [0, 1]) { const y = who ? 1.8 + t : .1 + t * 1.3, x = k * .22 - who * .22; wet.roll(who, p.set(x, y, 0)); laid.push({ x, y, t: now }) }
    wet.update(step); now += step
  }
  for (const s of laid) { const age = now - s.t; if (age < 3.8) assert.ok(wet.at(p.set(s.x, s.y, 0)) > .9, 'dry after ' + age); if (age > dry + .1) assert.equal(wet.at(p.set(s.x, s.y, 0)), 0) }
  assert.equal(wet.uniforms.wetA.value.length, strokes)
})

test('one program for all walls, and it says so when the finish cannot be wet', () => {
  const material = solidWood(), wall = solid([{ size: [1, .2, .03], at: [0, 0, 0] }], material, 'Wall')
  const coat = new Coat([{ mesh: wall }], { dirt: [noDirt], paint: true, film: false, points: 60, size: 256 }), wet = new WetFront(.113)
  wet.dress(material)
  const key = material.customProgramCacheKey()
  assert.equal(key, material.customProgramCacheKey()); assert.match(key, /\+wet$/)
  const shader = { uniforms: {} as Record<string, unknown>, vertexShader: T.ShaderLib.physical.vertexShader, fragmentShader: T.ShaderLib.physical.fragmentShader }
  material.onBeforeCompile(shader as never, undefined as never)
  assert.ok(shader.uniforms.wetA && shader.uniforms.coatPaint)
  assert.equal(shader.fragmentShader.split('wetHere()').length, 3); assert.match(shader.fragmentShader, /radiance=mix\(.*1\.\+1\.5\*wetOn/)
  const plain = new T.MeshStandardMaterial(); wet.dress(plain)
  assert.throws(() => plain.onBeforeCompile({ uniforms: {}, vertexShader: '', fragmentShader: T.ShaderLib.physical.fragmentShader } as never, undefined as never))
  coat.dispose()
})
