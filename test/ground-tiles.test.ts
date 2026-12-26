import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { DataTexture, Uniform, Vector2 } from 'three'
import { airstripFrame } from '../src/airstrip'
import { activateGraphics, activeGraphics, type Tier } from '../src/graphics'
import { skyDirection } from '../src/sky'
import { terrainNoise } from '../src/surface-noise'
import { surfaceTexture, terrainMaterial } from '../src/terrain-material'
import { tracks } from '../src/tracks'

const saved = activeGraphics()
after(() => activateGraphics({ quality: 'low', graphics: saved }))
function groundOf(tier: Tier) {
  activateGraphics({ quality: tier })
  const material = terrainMaterial(surfaceTexture(), skyDirection(tracks[0], 'day'), new Vector2(), new Uniform(0), airstripFrame(tracks[0]), 'day')
  for (const { value } of Object.values(material.uniforms)) if (value instanceof DataTexture) value.dispose()
  material.dispose()
  return material.fragmentShader
}

// The one noise picture, seen from so far that a pixel covers a few metres.
const data = terrainNoise(), size = Math.sqrt(data.length / 4)
type Tile = { side: number, of: Float32Array }
const levels: Tile[] = [{ side: size, of: Float32Array.from(data, v => v / 255) }]
while (levels.at(-1)!.side > 2) {
  const { side, of } = levels.at(-1)!, half = side / 2, next = new Float32Array(half * half * 4)
  for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) for (let c = 0; c < 4; c++) {
    const at = (i: number, j: number) => of[4 * (2 * x + i + (2 * y + j) * side) + c]
    next[4 * (x + y * half) + c] = (at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4
  }
  levels.push({ side: half, of: next })
}
const pixel = 5
function look(u: number, v: number, metres: number) {
  const { side, of } = levels[Math.max(0, Math.min(levels.length - 1, Math.round(Math.log2(pixel / metres * size))))]
  const x = u * side - .5, y = v * side - .5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, wrap = (n: number) => ((n % side) + side) % side
  const read = (di: number, dj: number, c: number) => of[4 * (wrap(i + di) + wrap(j + dj) * side) + c]
  return [0, 1, 2, 3].map(c => (1 - b) * ((1 - a) * read(0, 0, c) + a * read(1, 0, c)) + b * ((1 - a) * read(0, 1, c) + a * read(1, 1, c)))
}

type Look = (x: number, z: number) => number[]
/** The spots of a heath from far away, looked up as this shader looks them up, and one step along each side of the first tile. */
function spots(shader: string): { of: Look, steps: number[][] } {
  const find = (what: RegExp) => { const found = shader.match(what); assert.ok(found, String(what)); return found.slice(1).map(Number) }
  const drift = find(/\(base \+ (?:([\d.]+) \* )?driftField\) \/ 726\./)[0] || 1
  const [bend] = find(/\(base \/ 118\.\) \+ broad\.rg \* ([\d.]+)\)/)
  const [a, b, c, d, side] = find(/widerUV = mat2\(([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)\) \* base \/ ([\d.]+) \+ broad\.gr;/)
  const [share] = find(/mottle = mix\(mottle,average \+ \(([\d.]+) - [\d.]+ \* lying\) \* \(mottle \+ wider - 2\. \* average\),aloft\);/)
  const mean = [.5, .423, .5, .5]
  return { steps: [[90.9, -75.3], [75.3, 90.9]], of: (x, z) => {
    const f = look(x / 1820, z / 1820, 1820), bx = x + (f[0] - .5) * 112 * drift, bz = z + (f[1] - .5) * 112 * drift
    const broad = look((.947 * bx + .322 * bz) / 726, (-.322 * bx + .947 * bz) / 726, 726)
    const near = look((.77 * x - .638 * z) / 118 + broad[0] * bend, (.638 * x + .77 * z) / 118 + broad[1] * bend, 118)
    const wider = look((a * x + c * z) / side + broad[1], (b * x + d * z) / side + broad[0], side)
    return near.map((v, i) => mean[i] + share * (v + wider[i] - 2 * mean[i]))
  } }
}
/** How alike the ground is to itself one tile further on: 1 is a wallpaper. */
function alike({ of, steps }: { of: Look, steps: number[][] }) {
  let most = 0
  for (const [dx, dz] of steps) for (const c of [0, 1]) {
    const a: number[] = [], b: number[] = []
    for (let i = 0; i < 1500; i++) {
      const x = (i * 1361.7) % 9000 - 4500, z = (i * 733.3) % 9100 - 4550
      a.push(of(x, z)[c]); b.push(of(x + dx, z + dz)[c])
    }
    const mean = (v: number[]) => v.reduce((s, n) => s + n) / v.length, ma = mean(a), mb = mean(b)
    const both = (p: number[], q: number[], mp: number, mq: number) => p.reduce((s, n, i) => s + (n - mp) * (q[i] - mq), 0)
    most = Math.max(most, both(a, b, ma, mb) / Math.sqrt(both(a, a, ma, ma) * both(b, b, mb, mb)))
  }
  return most
}

test('seen from the air no tile of the painted ground lies like the next one', () => {
  for (const tier of ['medium', 'low'] as const) {
    // It was .77: dozens of the same tile side by side from the hills over Brekka to the pass.
    const now = alike(spots(groundOf(tier)))
    assert.ok(now < .4, tier + ': ' + now)
  }
})

test('that costs two more looks at the picture, and only far away; High has a ground of its own', () => {
  const low = groundOf('low'), high = groundOf('high'), far = low.match(/if \(aloft > 0\.\) \{([^}]*)\}/)
  assert.ok(far)
  const looks = (text: string) => text.match(/texture\w*\(/g)!.length, part = (shader: string) => shader.slice(shader.indexOf('vec2 driftField'), shader.indexOf('float sideLight'))
  assert.equal(looks(far[1]), 2)
  assert.equal(looks(part(low)), looks(part(high)) + 2)
  assert.match(low, /float aloft = smoothstep\(90\.,380\.,range\), lying = /)
  // On level ground the stripes of the cliffs lie down.
  assert.match(low, /gully = mix\(gully,average,lying\); scarp = mix\(scarp,average,lying\);/)
  assert.doesNotMatch(high, /aloft|gully,average,lying/)
})
