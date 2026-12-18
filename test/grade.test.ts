import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { bakeGrade, gradeColour, gradeLook, gradeShader, gradeSize, gradeUniforms, sampleGrade, setGrade } from '../src/grade'
import type { SkyLight } from '../src/sky'

type RGB = [number, number, number]
const lights: SkyLight[] = ['day', 'sunset', 'aurora', 'rain']
const looks = lights.flatMap(light => [false, true].map(winter => ({ light, winter, data: bakeGrade(gradeLook(light, winter)) })))
const hex = (h: string): RGB => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255) as RGB
const luma = ([r, g, b]: readonly number[]) => .2126 * r + .7152 * g + .0722 * b
function hsv([r, g, b]: readonly number[]) {
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b)
  const h = !d ? 0 : max === r ? 60 * (((g - b) / d + 6) % 6) : max === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4)
  return [h, max ? d / max : 0, max]
}
function fromHsv(h: number, s: number, v: number): RGB {
  const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return [r + m, g + m, b + m]
}
const hueGap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180)
// CIE76 in Lab (D65), from display-encoded sRGB.
function lab(c: readonly number[]) {
  const [r, g, b] = c.map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
  const f = (t: number) => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116
  const x = f((.4124 * r + .3576 * g + .1805 * b) / .95047), y = f(.2126 * r + .7152 * g + .0722 * b)
  const z = f((.0193 * r + .1192 * g + .9505 * b) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}
const deltaE = (a: readonly number[], b: readonly number[]) => {
  const p = lab(a), q = lab(b)
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
}

test('a zero mix and the identity lattice both return the input', () => {
  const identity = bakeGrade(undefined)
  for (const { data } of looks) for (const c of [[0, 0, 0], [.1234, .5678, .9], [1, 1, 1], [.3, .02, .07]] as RGB[]) {
    const same = sampleGrade(data, c, 0)
    assert.deepEqual(same, c)
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(sampleGrade(identity, c)[i] - c[i]) <= .5 / 255 + 1e-9)
  }
  setGrade('sunset')
  assert.equal(gradeUniforms.gradeMix.value, 1)
  setGrade()
  assert.equal(gradeUniforms.gradeMix.value, 0)
})

test('no baked look steps more than 1.35 times its input between neighbouring cells', () => {
  const n = gradeSize
  for (const { light, winter, data } of looks) {
    let steepest = 0
    for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const at = ((z * n + y) * n + x) * 4
      for (const next of [x + 1 < n ? at + 4 : -1, y + 1 < n ? at + 4 * n : -1, z + 1 < n ? at + 4 * n * n : -1]) {
        if (next < 0) continue
        for (let c = 0; c < 3; c++) steepest = Math.max(steepest, Math.abs(data[next + c] - data[at + c]) / 255 * (n - 1))
      }
    }
    assert.ok(steepest <= 1.35, light + (winter ? ' winter' : '') + ' slope ' + steepest)
  }
})

test('the hero and Massey reds keep their hue and saturation', () => {
  for (const { light, winter, data } of looks) for (const paint of ['#ac0922', '#dc122b']) {
    const hue = hsv(hex(paint))[0]
    for (let dh = -12; dh <= 12; dh += 2) for (let s = .45; s <= 1.0001; s += .05) for (let v = .08; v <= 1.0001; v += .04) {
      const c = fromHsv((hue + dh + 360) % 360, s, v), before = hsv(c), after = hsv(sampleGrade(data, c))
      const at = light + (winter ? ' winter ' : ' ') + c.map(n => n.toFixed(3))
      assert.ok(hueGap(before[0], after[0]) <= 3, at + ' hue ' + hueGap(before[0], after[0]))
      assert.ok(Math.abs(after[1] - before[1]) <= .06 * before[1], at + ' saturation ' + after[1])
    }
  }
})

test('lit whites, the Brekka roof and the tape yellow hold their colour', () => {
  for (const { light, winter, data } of looks) {
    const at = light + (winter ? ' winter' : '')
    for (let r = 0; r <= 1.0001; r += 1 / 24) for (let g = 0; g <= 1.0001; g += 1 / 24) for (let b = 0; b <= 1.0001; b += 1 / 24) {
      const c: RGB = [r, g, b].map(n => Math.min(1, n)) as RGB
      if (luma(c) >= .85) assert.ok(deltaE(c, sampleGrade(data, c)) <= 2.5, at + ' white ' + c)
    }
    // Brekka roof green, in shade and in sun.
    for (const k of [.35, .5, .7, .85, 1, 1.2]) {
      const roof = hex('#6dad68').map(n => Math.min(1, n * k)) as RGB
      assert.ok(hueGap(hsv(roof)[0], hsv(sampleGrade(data, roof))[0]) <= 4, at + ' roof ' + k)
    }
    const tape = hex('#FFC61A')
    assert.ok(deltaE(tape, sampleGrade(data, tape)) <= 3, at + ' tape')
  }
})

test('each light has its own restrained look and winter snow stays neutral', () => {
  const move = (light: SkyLight, c: RGB, winter = false) => {
    const out = gradeColour(gradeLook(light, winter), c)
    return out.map((n, i) => n - c[i])
  }
  const shadow: RGB = [.25, .25, .25], highlight: RGB = [.68, .68, .68]
  assert.ok(move('day', shadow)[2] > 0, 'cool day shadows')
  const [sr, sg, sb] = move('sunset', shadow)
  assert.ok(sb > 0 && sg < 0 && sr > sg, 'violet sunset shadows')
  const [hr, , hb] = move('sunset', highlight)
  assert.ok(hr > 0 && hb < 0, 'amber sunset highlights')
  const [ar, , ab] = move('aurora', shadow)
  assert.ok(ab > 0 && ar < 0, 'navy aurora shadows')
  // Moonlit walls and LED headlight pools stay cold; lamps and lit windows
  // are saturated or above the highlight band and keep their own warmth.
  const moon = gradeColour(gradeLook('aurora'), highlight)
  assert.ok(Math.max(...moon) - Math.min(...moon) < 1 / 255, 'neutral aurora highlights')
  const moss: RGB = [.42, .5, .3]
  assert.ok(hsv(gradeColour(gradeLook('rain'), moss))[1] < hsv(moss)[1], 'rain desaturates')
  for (const light of lights) {
    const snow = gradeColour(gradeLook(light, true), highlight)
    assert.ok(Math.max(...snow) - Math.min(...snow) < 1 / 255, light + ' snow neutral')
    for (const c of [shadow, highlight, moss]) assert.ok(deltaE(c, gradeColour(gradeLook(light), c)) <= 8, light + ' restrained')
  }
})

test('a look is baked once and switches without relinking', () => {
  setGrade('aurora', true)
  const map = gradeUniforms.gradeMap.value!
  assert.ok(map instanceof T.Data3DTexture)
  assert.deepEqual([map.image.width, map.image.height, map.image.depth], [gradeSize, gradeSize, gradeSize])
  assert.equal(map.magFilter, T.LinearFilter)
  setGrade('day')
  assert.notEqual(gradeUniforms.gradeMap.value, map)
  setGrade('aurora', true)
  assert.equal(gradeUniforms.gradeMap.value, map)
  setGrade()
  assert.equal(gradeUniforms.gradeMap.value, map, 'the workshop keeps the bound map at zero mix')
  assert.match(gradeShader, /mix\(c, graded \+ dither \/ 255\., gradeMix\)/)
})

test('the dither is one zero-mean step of triangular noise', () => {
  const noise = (x: number, y: number) => {
    const fract = (n: number) => n - Math.floor(n)
    return fract(52.982 * fract(x * .06711 + y * .00584))
  }
  let sum = 0, low = 0, high = 0
  for (let y = .5; y < 256; y++) for (let x = .5; x < 256; x++) {
    const d = noise(x, y) - noise(y + 17, x + 43)
    sum += d; low = Math.min(low, d); high = Math.max(high, d)
  }
  assert.ok(Math.abs(sum / 65536) < .01)
  assert.ok(low >= -1 && high <= 1 && high - low > 1.8)
})
