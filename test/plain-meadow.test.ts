import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { DataTexture, Uniform, Vector2 } from 'three'
import { hayGLSL } from '../src/hayfields'
import { tidy, tidyGLSL } from '../src/meadow-tidy'
import { active } from './shader-text'
import { bodyOf, sum } from './glsl-sums'
import { airstripFrame } from '../src/airstrip'
import { activateGraphics, activeGraphics, type Tier } from '../src/graphics'
import { plainMeadowGLSL } from '../src/plain-meadow'
import { skyDirection } from '../src/sky'
import { surfaceTexture, terrainMaterial } from '../src/terrain-material'
import { tracks } from '../src/tracks'

const saved = activeGraphics()
after(() => activateGraphics({ quality: 'low', graphics: saved }))
function groundOf(tier: Tier, origin = new Vector2()) {
  activateGraphics({ quality: tier })
  const material = terrainMaterial(surfaceTexture(), skyDirection(tracks[0], 'day'), origin, new Uniform(0), airstripFrame(tracks[0]), 'day')
  for (const { value } of Object.values(material.uniforms)) if (value instanceof DataTexture) value.dispose()
  material.dispose()
  return material
}
const shaderOf = (tier: Tier) => groundOf(tier).fragmentShader

test('where no blade stands the ground itself draws the meadow, and reads no further picture for it', () => {
  for (const tier of ['medium', 'low'] as const) {
    const shader = shaderOf(tier), call = /meadow = plainMeadow\(meadow,base,range,pasture,hayLie,broad,mottle,turf\);/
    // What the card compiles in summer and in winter.
    const summer = active(shader, { DAY: 1 }), hay = summer.search(/meadow = hayfields\(/)
    assert.ok(hay > 0 && summer.search(call) > hay, tier + ': after the hayfields have said where they lie')
    assert.doesNotMatch(active(shader, { DAY: 1, WINTER: 1 }), call, 'not under the snow')
  }
  assert.doesNotMatch(shaderOf('high'), /plainMeadow/)
  assert.doesNotMatch(plainMeadowGLSL, /texture/)
})

test('the uncut strip along a mown field is told from the field and from the land outside', () => {
  const body = bodyOf(hayGLSL, 'hayfields'), right = (name: string) => {
    const found = [...body.matchAll(new RegExp('\\b' + name + ' = ([^;]*);', 'g'))]
    assert.equal(found.length, 1, name + ' is worked out once')
    return found[0][1]
  }
  const interior = sum(right('interior')), rim = sum(right('rim')), lie = right('hayLie').match(/^area \* vec2\((.*)\)$/)!
  const at = (margin: number) => { const i = interior({ margin }); return sum('vec2(' + lie[1] + ')')({ interior: i, rim: rim({ margin, interior: i }) }) }
  assert.deepEqual(at(-4), [0, 0], 'outside')
  assert.ok(at(-.2)[0] === 0 && at(-.2)[1] > .9, 'on the strip')
  assert.deepEqual(at(3), [1, 0], 'inside')
  // And the drawing darkens it.
  const dark = [...plainMeadowGLSL.matchAll(/green \*= mix\(vec3\(1\.\),vec3\(([^)]*)\),near \* hay\.y\);/g)]
  assert.equal(dark.length, 1)
  assert.ok(dark[0][1].split(',').every(c => Number(c) < .9))
})

test('a kept lawn has no flower and no tuft on Medium and Low, and is there and gone without a meadow of blades', () => {
  const origin = new Vector2(1000, -500)
  for (const tier of ['medium', 'low'] as const) {
    const { uniforms: { lawns, lawnCount } } = groundOf(tier, origin)
    assert.equal(lawnCount.value, 0)
    const leave = tidy.keep(20, -30, 8.6, .045), camp = tidy.keep(0, 0, 6), bare = tidy.keep(5, 5, 6, 0)
    assert.equal(lawnCount.value, 1, 'only what is mown')
    const [x, y, z, w] = lawns.value[0].toArray(), read = tidyGLSL
    assert.deepEqual([x, y, z, w], [1020, -530, 8.6, .045])
    // The mask of the shader: whole in the middle, none beyond the edge, soft between.
    const edge = sum(read.match(/most = max\(most,(1\. - smoothstep\([\s\S]*?)\);\n\s*return most/)![1].replace('lawns[i].xy', 'xy').replace('lawns[i].z', 'radius'), { distance: (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]) })
    const lawn = (off: number) => edge({ base: [x + off, y], xy: [x, y], radius: z, rough: .5 })
    assert.deepEqual([lawn(0), lawn(6), lawn(11)], [1, 1, 0])
    assert.ok(lawn(8.6) > .3 && lawn(8.6) < .7)
    // The shader looks at the height itself: the lawn that was sent is mown for it too, bare ground and the uncut meadow are not.
    const mown = sum(read.match(/for \(int i=0;i<lawnCount;i\+\+\) if \((.*)\)\n\s*most = max/)![1].replaceAll('lawns[i].w', 'tall'))
    assert.deepEqual([w, 0, .08].map(tall => mown({ tall })), [true, false, false])
    leave()
    assert.equal(lawnCount.value, 0, 'the grass grows back')
    camp(); bare()
  }
  const body = bodyOf(plainMeadowGLSL, 'plainMeadow'), right = (name: string) => sum(body.match(new RegExp('\\b' + name + ' = ([^;,]*(?:\\([^;]*?\\))?[^;,]*)[,;]'))![1])
  assert.match(body, /float lawn = lawnAt\(base,turf\.r\), rough = 1\. - lawn;/)
  assert.equal(right('rough')({ lawn: 1 }), 0)
  const blooms = sum(body.match(/if \((lot\.z < .*)\) \{/)![1]), tufts = sum(body.match(/green \*= (1\. - \.26 [^;]*);/)![1])
  for (const drift of [0, 1]) {
    assert.ok(!blooms({ lot: { z: 0 }, drift, field: 0, rough: 0 }))
    assert.ok(blooms({ lot: { z: 0 }, drift, field: 0, rough: 1 }))
  }
  assert.equal(tufts({ near: 1, tuft: 1, field: 0, rough: 0 }), 1)
  assert.ok(tufts({ near: 1, tuft: 1, field: 0, rough: 1 }) < .8)
})

test('from the air a ripe field on Medium and Low is no shout of yellow, and the river shows how far out its stones lie', () => {
  const rights = (text: string, name: RegExp) => { const found = [...text.matchAll(name)]; assert.equal(found.length, 1, String(name)); return sum(found[0][1]) }
  const vista = rights(hayGLSL, /vista \*= (1\. - \.65 [^;]*);/g), seen = (up: number, range: number) => vista({ cameraPosition: { y: up }, point: { y: 0 }, range })
  assert.equal(seen(3, 200), 1, 'from the road as before')
  assert.equal(seen(30, 35), 1, 'near by as before')
  assert.ok(seen(150, 260) < .4)
  for (const tier of ['medium', 'low'] as const) {
    const shader = active(shaderOf(tier), { DAY: 1 }), overhead = rights(shader, /float overhead = ([^;]*);/g), bank = rights(shader, /bank = (max\(bank, overhead [^;]*);/g)
    const at = (up: number, range: number, out: number) => bank({ bank: 0, overhead: overhead({ cameraPosition: { y: up }, point: { y: 0 }, range }), coverage: { y: 10, z: out }, mottle: { r: .5 }, broad: { g: .43 } })
    assert.equal(at(3, 200, 4), 0, tier)
    assert.ok(at(150, 260, 4) > .9 && at(150, 260, 8) === 0, tier)
  }
})
