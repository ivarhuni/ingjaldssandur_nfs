import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { enlarged, farLand, farScale, wallScale } from '../src/ground/far-land'
import { landBed, landLook } from '../src/ground/land-glsl'
import { landRoads } from '../src/ground/land-roads'
import { rillSteps } from '../src/ground/rills'
import { applySeason } from '../src/season'
import { skyDirection } from '../src/sky'
import { surfaceTexture, terrainMaterial } from '../src/terrain-material'
import { airstripFrame } from '../src/airstrip'
import { Course } from '../src/missions/kassabill/course'
import { layPatches, oldSnowMaterial } from '../src/missions/kassabill/art-ground'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'
import { riverMesh, type WaterMaps } from '../src/water/river'
import { piece, shade, smoothstep, type Vec } from './shader-run'
import { active, backwardsLiterals } from './shader-text'

/** One line of a shader worked out as the card would: the text after `name` up to its comma or semicolon, with the given values. */
const worked = (source: string, name: string, values: Record<string, unknown>) => {
  let deep = 0, text = ''
  for (const c of source.split(name)[1] ?? '') {
    if (c === ';' || c === ',' && !deep) break
    deep += +(c === '(') - +(c === ')')
    text += c
  }
  assert.ok(text, name)
  const known = { smoothstep, max: Math.max, min: Math.min, ...values }
  return Function(...Object.keys(known), 'return (' + text + ')')(...Object.values(known)) as number
}
const look = Object.values(landLook).join('\n'), summer = active(look, { DAY: 1 })
const light = (c: Vec) => .3 * c[0] + .6 * c[1] + .1 * c[2], half: Vec = [.5, .5, .5, .5], white: Vec = [1, 1, 1]
/** A pixel of the High ground in the middle of every noise, on level land, with pictures that are plain white. A test changes what it asks about. */
const pixel = (own: Record<string, unknown> = {}) => ({
  slowNoise: 0, swell: 0, groundColourFar: 0, isOrthographic: false, cameraPosition: [0, 2, 0], p: [0, 0, 0], range: 20, base: [0, 0], dx: [.01, 0], dy: [0, .01], pixel: .01, askew: 1, altitude: 40, bed: 40, steep: 0, wide: .01, sharp: 0, crisp: 0, quiet: 0, rest: 0, textureLod: () => half,
  mid: half, fine: half, small: half, plan: [0, .95, 0, 0], cut: half, crag: [0, 0, 0, 0], run: half, up: [0, 1, 0], sunWay: [0, 1, 0], bentUp: [0, 1, 0], shade: 1, slope: [0, 0], ragged: 0,
  vCover: [0, 9, 14, 0], brim: 14, brimWide: .05, home: 0, sand: 0, cutIn: 0, bar: 1, spill: 0, gravel: 1, pool: 0, aloft: 0, wild: 1, blurred: 0, laid: .5, reaches: 0, alongWire: 0, inDitch: 0, passes: [0, 0], bog: 0, spring: 0, tended: 0, hill: 0, mount: 1, stony: 1, wall: 1, ledge: 0,
  strike: [0, 40], bedRise: [0, 0], flow: { id: 0, up: .5, shows: 1, face: 1 },
  GROUND_SHINGLE: 1, GROUND_GRAVEL_LOOSE: 2, GROUND_GRAVEL_HARD: 3, GROUND_MOSS: 4, GROUND_HEATH: 5, GROUND_SCREE: 6, GROUND_CLIFF: 7,
  LAND_GRAVEL: [.25, .23, .19], LAND_SCREE: [.2, .19, .18], LAND_BASALT: [.12, .12, .12], LAND_RED_BED: [.12, .12, .12], LAND_LICHEN: [.12, .12, .12],
  Ground: (colour: Vec, height: number, slope: Vec, rough: number, open: number) => ({ colour, height, slope, rough, open }),
  g: { colour: [.1, .1, .1], height: 0, slope: [0, 0], rough: .9, open: 1 },
  ground: () => ({ colour: white, height: .1, slope: [0, 0], rough: .3, open: 1 }), groundFace: () => ({ colour: white, height: .2, slope: [0, 0], rough: .3, open: 1 }), farWall: () => ({ colour: white, height: .2, slope: [0, 0], rough: .9, open: 1 }),
  landTone: () => white, blownUp: () => white, groundMix: (_: unknown, b: object) => b, groundNormal: (up: Vec) => up, groundHash: () => [.5, .5], textureGrad: () => half,
  thickets: () => [0, 0, 0], armsOf: () => [0, 0], ...own,
})

/** Bank, bars and sand, as the ground works them out in front of its gravel. */
const shore = piece(summer, 'float brim = ', 'float gravel = ') + 'float gravel = max(bar, spill) * (1. - drowned);'

const land = terrainFor(road624), course = new Course((x, z) => land.height(x, z))
const snowOn = (ground: (x: number, z: number) => number) => {
  const root = new T.Group()
  layPatches(course, ground, new T.MeshBasicMaterial(), root)
  return (root.children[0] as T.Mesh).geometry.getAttribute('position').count
}

test('old snow lies in the hollows of the heath and never on flat ground', () => {
  assert.equal(snowOn(() => 300), 0)
  assert.equal(snowOn((x, z) => 300 + .2 * x + .1 * z), 0)
  assert.ok(snowOn((x, z) => 300 + 6 * Math.sin(x / 9) * Math.sin(z / 9)) > 0)
})

test('old snow thins out over metres at its edge and lies above the coarser hill that is drawn', () => {
  const root = new T.Group(), hill = (x: number, z: number) => 300 + 6 * Math.sin(x / 9) * Math.sin(z / 9), material = oldSnowMaterial()
  layPatches(course, hill, material, root)
  const { position, thin } = (root.children[0] as T.Mesh).geometry.attributes, rings = 6, around = 18, patch = rings * around
  const at = (i: number) => new T.Vector3().fromBufferAttribute(position, i)
  for (let from = 0; from < position.count; from += patch) for (let i = 0; i < around; i++) {
    assert.equal(thin.getX(from + i), 0)
    assert.equal(thin.getX(from + patch - around + i), 1)
    // From where it begins to thin to where it is gone.
    let j = rings - 1
    while (j > 0 && thin.getX(from + j * around + i) > 0) j--
    const whole = at(from + j * around + i), gone = at(from + patch - around + i)
    assert.ok(Math.hypot(whole.x - gone.x, whole.z - gone.z) > 2)
    for (let k = 0; k < rings; k++) { const p = at(from + k * around + i); assert.ok(p.y - hill(p.x, p.z) > .2) }
  }
  assert.ok(material.transparent && !material.depthWrite)
  // How much of it one sees, over a few hundred places, from the whole snow to the edge.
  const shader = { vertexShader: T.ShaderLib.standard.vertexShader, fragmentShader: T.ShaderLib.standard.fragmentShader, uniforms: {} }
  material.onBeforeCompile(shader as never, {} as never)
  const text = piece(shader.fragmentShader, 'float meltDice', '#') + piece(shader.fragmentShader, 'float left', '#')
  const seen = [0, .25, .5, .75, 1].map(thin => {
    let sum = 0
    for (let i = 0; i < 300; i++) sum += shade(text, { vThin: [i * 1.37, i * .73, thin], diffuseColor: [1, 1, 1, 1] }).diffuseColor[3] / 300
    return sum
  })
  assert.ok(seen[0] > .95 && seen[4] === 0, seen.join(' '))
  for (let i = 1; i < 5; i++) assert.ok(seen[i] < seen[i - 1] - .02 || i === 1 && seen[1] <= seen[0], seen.join(' '))
  assert.ok(seen[2] > .3 && seen[2] < .97 && seen[3] > .05 && seen[3] < .8, seen.join(' '))
  material.dispose()
})

test('a side arm lies on broad level gravel and never on the bank or out by the grass', () => {
  const arm = (slope: number, plan: number, off: number) => worked(look, 'float broad = ', {
    ragged: 0, home: 0, sand: 0, plan: { g: plan }, up: { y: 1 - slope }, vCover: { y: 6, z: off } })
  assert.ok(arm(.004, .95, 14) > .9)
  assert.equal(arm(.05, .95, 14), 0)
  assert.equal(arm(.004, .55, 14), 0)
  assert.equal(arm(.004, .95, 4), 0)
})

test('gravel goes out into the grass in tongues along the stream and over metres, not along a torn line', () => {
  const bar = (plan: number, own: object = {}) => shade(shore, pixel({ lump: 0, mount: 0, p: [0, 9, 0], altitude: 9, base: [900, 0], vCover: [0, 9, 14, 0], plan: [0, plan, 0, 0], ...own })).bar as number
  assert.ok(bar(0) === 0 && bar(.3) < .05 && bar(.5) > .4 && bar(.5) < .6 && bar(.75) > .95)
  // The same place on the plan: one tongue is gravel, the next is grass, and how far off the stream is decides which.
  const read: Vec[] = [], tongue = (g: number, off = 14) => bar(.45, { vCover: [0, 9, off, 0], textureLod: (_: unknown, at: Vec) => { read.push(at); return [.5, g, .5, .5] } })
  assert.ok(tongue(.8) > .7 && tongue(.2) < .1)
  tongue(.5, 14); tongue(.5, 44)
  assert.ok(Math.abs(read.at(-1)![0] - read.at(-2)![0] - .5) < 1e-9)
  // From afar stones and grass run into each other, near by they take turns.
  const soft = (range: number) => { let last = 0; shade(piece(summer, 'if (gravel > .01) {'), pixel({ range, groundMix: (_: unknown, b: object, __: number, s: number) => { last = s; return b } })); return last }
  assert.ok(soft(10) < .1 && soft(150) > .5)
})

test('gravel is warm grey by every daylight, and cobbles lie in beds among the pebbles near the car', () => {
  const block = piece(summer, 'if (gravel > .01) {'), at = (own: object) => { const read: Vec[] = []; const { g } = shade(block, pixel({ ...own, ground: (_: unknown, q: Vec) => { read.push(q); return { colour: white, height: .1, slope: [0, 0], rough: .3, open: 1 } } })); return { colour: g.colour as Vec, read } }
  for (const b of [0, 1]) { const [r, g, blue] = at({ fine: [.5, .5, b, .5] }).colour; assert.ok(r > g && g > blue && r / blue > 1.12 && r / blue < 1.32, [r, g, blue].join(' ')) }
  assert.equal(at({ range: 20, fine: [.5, .9, .5, .5] }).read.length, 2)
  assert.equal(at({ range: 20, fine: [.5, .2, .5, .5] }).read.length, 1)
  assert.equal(at({ range: 120, fine: [.5, .9, .5, .5] }).read.length, 1)
  // The light that comes from the sky is blue; on gravel it arrives as from the ground round about, in the sun of day as of evening.
  // What the eye gets in the shade of a bank, the stone and the blue light of the sky on it together: never blue.
  const stone = at({ fine: [.5, .5, .5, .5] }).colour
  for (const sky of ['DAY', 'SUNSET']) {
    const text = piece(active(look, { [sky]: 1 }), 'if (gravel > 0.) {'), { reflectedLight } = shade(text, { gravel: 1, iced: 0, pool: 0, diffuseColor: [...stone, 1], reflectedLight: { indirectDiffuse: stone.map((c, i) => c * [.50, .70, 1.10][i]) } })
    const [r, , b] = (reflectedLight as { indirectDiffuse: Vec }).indirectDiffuse
    assert.ok(r / b > 1, sky + ' ' + r / b)
  }
})

test('in winter a field is smooth and white between a heath of straws, and tells its wire and its ditch', () => {
  const winter = active(look, { DAY: 1, WINTER: 1 }), block = piece(winter, 'float lay = ', 'frost = iced;')
  const snow = (own: object) => shade('float iced = 0., frost = 0.;' + block, pixel({ range: 300, blurred: 1, leafy: 1, mount: 0, hollowed: .5, stony: 0, tussock: [0, 0, 0], hummock: [0, 0, 0], field: 0, bar: 0, bank: 0, roads: [0, 0, 0], p: [0, 30, 0], mat2: () => 1, texture: () => half, GROUND_SNOW: 9, crusted: 0, bentUp: [0, 1, 0], ...own }))
  const heath = snow({ fine: [.5, .8, .5, .5] }), field = snow({ field: 1, wild: 0, fine: [.5, .8, .5, .5] })
  assert.ok(field.iced > .99 && heath.iced < .8 && heath.iced > .6, field.iced + ' ' + heath.iced)
  assert.ok(snow({ field: 1, wild: 0, alongWire: 1, small: [.5, .8, .5, .5] }).iced < .5)
  assert.ok(snow({ field: 1, wild: 0, alongWire: 1, range: 12, small: [.5, .8, .5, .5] }).iced > .99, 'no stain beside the car')
  // Gravel that the wind has swept bare is grey in winter too; earth is brown.
  const swept = (gravel: number) => { const [r, , b] = snow({ gravel, leafy: 0, wild: 0, brim: 0, bar: 1, g: { colour: [.3, .3, .3], height: 0, slope: [0, 0], rough: .8, open: 1 } }).g.colour as Vec; return r / b }
  assert.ok(swept(1) < 1.05 && swept(0) > 1.1, swept(1) + ' ' + swept(0))
  const plain = light(field.g.colour as Vec), ditch = light(snow({ field: 1, wild: 0, inDitch: 1, fine: [.5, .8, .5, .5] }).g.colour as Vec)
  assert.ok(ditch < .95 * plain && ditch > .8 * plain)
  // A turf bank of forty degrees keeps its snow, and a wall of rock does not. Only the foot of a cut bank by the water stands bare.
  const lean = { bentUp: [.72, .69, 0] }
  assert.ok(snow({ ...lean, wild: 0, field: 1 }).iced > .8 && snow({ ...lean, mount: 1, wild: 0 }).iced < .75)
  assert.ok(snow({ bank: 1, brim: 6, wild: 0 }).iced > .95 && snow({ bank: 1, brim: .8, wild: 0 }).iced < .3)
})

test('under the sea lies sand: no gravel, bank or turf shines up through it', () => {
  const at = (y: number) => { const { bank, gravel, sand } = shade(shore, pixel({ lump: 0, mount: 0, p: [0, y, 0], altitude: y, up: [0, .7, .71], base: [900, 0], vCover: [0, 9, 0, 0] })); return { bank, gravel, sand } }
  assert.deepEqual(at(-1), { bank: 0, gravel: 0, sand: 1 })
  assert.deepEqual(at(2), { bank: 1, gravel: 1, sand: 0 })
})

test('snow lies in patches on the gravel bars, not all over them and not nowhere', () => {
  const swept = (noise: number, brim: number) => worked(look, 'float windswept = ', { fine: { b: noise }, mid: { g: .5 }, small: { a: .5 }, brim })
  assert.equal(swept(.35, 9), 0)
  assert.equal(swept(.7, 9), 1)
  assert.equal(swept(.35, .5), 1)
  assert.match(look, /iced = [^;]*\(1\. - \.9 \* bar \* windswept\)/)
})

test('no snow lies under the sea, and a bare edge above it that is nowhere a straight line', () => {
  const lies = (y: number, noise: number) => worked(look, 'iced *= ', { p: { y }, mid: { g: noise }, small: { a: noise } })
  for (const noise of [0, .5, 1]) assert.equal(lies(-.1, noise), 0)
  for (const noise of [0, .5, 1]) assert.equal(lies(2, noise), 1)
  assert.ok(lies(.4, .3) > .9 && lies(.4, .8) < .1)
})

test('the stream ends where it has dipped under the sea, and nowhere above it', () => {
  const maps: WaterMaps = { waves: new T.Texture(), lace: new T.Texture(), skyline: new T.Data3DTexture(), skylineAt: new T.Vector2(), sky: new T.CubeTexture() }
  const mesh = riverMesh(land, 'day', false, { value: 0 }, new T.Vector2(), maps)
  const shader = { vertexShader: T.ShaderLib.standard.vertexShader, fragmentShader: T.ShaderLib.standard.fragmentShader, uniforms: {} }
  const material = (Array.isArray(mesh) ? mesh[0] : mesh).material as T.Material
  material.onBeforeCompile(shader as never, {} as never)
  const text = shader.fragmentShader.includes('vPlace.y <') ? shader.fragmentShader : (material as T.ShaderMaterial).fragmentShader
  const line = text.match(/if \((vPlace\.y < [^;]*)\) discard;/)![1]
  const gone = (y: number, r: number, g: number) => Function('vPlace', 'small', 'broad', 'return ' + line)({ y }, { r }, { g }) as boolean
  for (const r of [0, .5, 1]) for (const g of [0, .5, 1]) {
    assert.equal(gone(.05, r, g), false)
    assert.equal(gone(-.3, r, g), true)
  }
})

test('no stream is drawn across the gentle foot of a hill', () => {
  const steps = rillSteps(land, 'day', false)
  let step = steps.next()
  while (!step.done) step = steps.next()
  const { flow, position } = step.value!.geometry.attributes
  let drawn = 0
  for (let i = 0; i < flow.count; i += 2) {
    if (flow.getZ(i) < .2) continue
    drawn++
    // Twenty metres up and down the hill round the middle of it.
    const x = position.getX(i), z = position.getZ(i)
    const gx = land.height(x + 20, z) - land.height(x - 20, z), gz = land.height(x, z + 20) - land.height(x, z - 20)
    assert.ok(Math.hypot(gx, gz) / 40 > .15, 'a stream on flat ground at ' + x + ' ' + z)
  }
  assert.ok(drawn > 100, String(drawn))
})

test('the damp gravel beside the side arms is as dark from every distance and height, and only the water waits for distance or height', () => {
  const block = piece(summer, 'if (gravel > .01) {')
  const colour = (range: number, aloft: number, arms: Vec) => shade(block, pixel({ range, aloft, armsOf: () => arms })).g.colour as Vec
  const dry: Vec = [0, 0], damp: Vec = [0, 1], arm: Vec = [1, 1]
  // The two edges where the water begins: 45 m away, and just above the lens' height of 10 m.
  for (const [a, b] of [[[44.9, 0], [45.1, 0]], [[20, 0], [20, 1e-4]]]) for (const what of [dry, damp, arm]) {
    const one = colour(a[0], a[1], what), two = colour(b[0], b[1], what)
    one.forEach((v, i) => assert.ok(Math.abs(two[i] / v - 1) < .01, a + ' ' + b + ': ' + one + ' and ' + two))
  }
  for (const [range, aloft] of [[5, 0], [44, 0], [46, 0], [200, 0], [20, .5], [20, 1]]) {
    const share = light(colour(range, aloft, damp)) / light(colour(range, aloft, dry))
    assert.ok(Math.abs(share - .8) < 1e-6, range + ' m, ' + aloft + ': ' + share)
  }
  // On foot an arm is damp gravel, from the air and from afar it is water.
  assert.deepEqual(colour(20, 0, arm), colour(20, 0, damp))
  for (const water of [colour(20, 1, arm), colour(200, 0, arm)]) assert.ok(water[2] > 1.5 * water[0], String(water))
})

test('birch stands under a plane and far away, gives way to the plants on foot, and asks bare mountains for nothing', () => {
  const block = piece(summer, 'float aloft = ', 'float close = '), grass: Vec = [.15, .15, .08]
  let asked = 0
  const colour = (high: number, range: number, own = {}) => shade(block, pixel({ grass, range, cameraPosition: [0, high, 0], mid: [.5, .5, 1, .5], stony: 0, wall: 0, thickets: () => { asked++; return [1, 0, 0] }, ...own })).grass as Vec
  assert.deepEqual(colour(2, 20), grass)
  assert.ok(light(colour(60, 60)) < .75 * light(grass) && light(colour(2, 300)) < .75 * light(grass))
  asked = 0
  assert.deepEqual(colour(200, 300, { altitude: 500 }), grass)
  assert.equal(asked, 0, 'a bare mountain asked for birch')
  assert.ok(light(colour(200, 300, { altitude: 60 })) < .75 * light(grass))
  assert.ok(asked > 0)
})

test('far away the pictures of the ground are read larger, in two sizes that never repeat together, and colour what one sees', () => {
  const heath = piece(summer, 'float aloft = ', 'float close = '), scree = piece(summer, 'if (stony > .01 && wall < 1.) {'), shingle = piece(summer, 'if (gravel > .01) {')
  const plain = { grass: [.15, .15, .08], landTone: () => white }
  for (const [text, picture, of] of [[heath, enlarged('heath', 'plants'), 'grass'], [scree, enlarged('scree', 'scree'), 'g'], [shingle, enlarged('shingle', 'shingle'), 'g']] as const) {
    const read: unknown[] = []
    const seen = (range: number, tone: number) => {
      const out = shade(text, pixel({ ...plain, range, wall: 0, stony: +(of === 'g'), blownUp: (...a: unknown[]) => { read.push(a[0]); return [tone, tone, tone] } }))[of]
      return light((of === 'g' ? out.colour : out) as Vec)
    }
    assert.ok(seen(400, 1.5) > 1.3 * seen(400, .7), 'far away ' + of)
    assert.ok(Math.abs(seen(20, 1.5) / seen(20, .7) - 1) < 1e-9, 'near by ' + of)
    assert.deepEqual(read[0], shade('vec3 sheet = ' + picture.sheet + ';').sheet)
  }
  // Fine near by, coarse where a pixel is wide: the picture comes round again after its own size times that.
  for (const [wide, size] of [[.01, 6], [2, 15]]) {
    const at: Vec[] = []
    const read = (x: number) => shade(farLand + 'vec3 tone = blownUp(vec3(5., 1. / 6., 1. / 15.), vec3(1.), q, vec2(.5), wide, 8.);', { q: [x, 0], wide, askew: 1, groundColourFar: 0, textureLod: (_: unknown, q: Vec) => { at.push(q); return half } })
    read(0); read(size)
    assert.equal(at.length, 2)
    assert.ok(Math.abs(at[1][0] - at[0][0] - 1) < 1e-9)
    // And the picture itself comes back, its light and dark: no plain white.
    const tone = (v: number) => light(shade(farLand + 'vec3 tone = blownUp(vec3(5., 1. / 6., 1. / 15.), vec3(2.), vec2(0.), vec2(.5), wide, 8.);', { wide, askew: 1, groundColourFar: 0, textureLod: () => [v, v, v, .5] }).tone as Vec)
    assert.ok(Math.abs(tone(.4) - .8) < 1e-9 && Math.abs(tone(.6) - 1.2) < 1e-9, tone(.4) + ' ' + tone(.6))
  }
  for (const [near, far] of Object.values(farScale)) assert.ok(near >= 4 && far / near > 2 && far / near < 4)
  assert.ok(wallScale > 2)
})

test('scree and cliff go over into the far picture without a jump, also in how they shine', () => {
  for (const [from, end] of [['if (stony > .01 && wall < 1.) {', 210], ['if (wall > .01) {', 260]] as const) {
    const at = (range: number) => shade(piece(summer, from), pixel({ range, wall: +(end > 250), texture: () => half })).g as { rough: number, open: number, colour: Vec }
    const one = at(end - .01), two = at(end + .01)
    assert.ok(Math.abs(at(10).rough - two.rough) > .3, 'the two pictures differ')
    assert.ok(Math.abs(one.rough - two.rough) < .001 && Math.abs(one.open - two.open) < .001, from + ' ' + one.rough + ' ' + two.rough)
    assert.ok(Math.abs(light(one.colour) - light(two.colour)) < .001)
  }
})

test('what is read of a noise inside a branch says itself how sharp it wants it', () => {
  assert.doesNotMatch(farLand, /\btexture\(|dFd[xy]|fwidth/)
  // How wide a pixel is, along the longer of its two sides, is measured once in front of all branches.
  const first = piece(summer, 'float rest = ', ', brimWide = ') + ';', from = (range: number) => ({ range, isOrthographic: false })
  assert.ok(summer.indexOf('float wide = sqrt(') < summer.search(/\bif \(/))
  const sharp = (dx: Vec, dy: Vec) => shade(farLand + first, { ...from(20), dx, dy }).sharp as number
  // The noise has 256 points across: laid out over one metre, a pixel of a 32nd of that wants the level of eight points.
  assert.ok(Math.abs(sharp([1 / 32, 0], [0, 1 / 64]) - 3) < 1e-9 && Math.abs(sharp([0, 1 / 64], [1 / 32, 0]) - 3) < 1e-9)
  // What must stay crisp may ask for one size sharper on slanted ground, never for more: that would swarm.
  const crisp = (long: number, short: number) => { const all = shade(farLand + first, { ...from(20), dx: [long, 0], dy: [0, short] }); return all.sharp - all.crisp as number }
  assert.ok(crisp(.5, .5) < 1e-9 && Math.abs(crisp(.5, .25) - .5) < 1e-9 && Math.abs(crisp(.5, .001) - 1) < 1e-9)
  // Every reading below takes from it how large its own noise lies. These run without texture() and dFdx: whoever reads that way in here falls.
  const levels: number[] = [], across = (level: number) => Math.round(2 ** (10 - level))
  const textureLod = (_: unknown, __: Vec, l: number) => { levels.push(across(l)); return half }, swell = () => [.5, 0, 0, .5]
  const asked = (text: string, own: Record<string, unknown>) => { levels.length = 0; shade(text, pixel({ sharp: 10, crisp: 10, quiet: 10, textureLod, ...own })); return [...levels] }
  assert.ok(asked(shore, { p: [0, 9, 0], lump: 0 }).includes(60))
  assert.deepEqual(asked(piece(summer, 'if (cut.b > .04) {'), { up: [.7, .7, 0] }), [74])
  assert.deepEqual(asked(farLand + 'vec2 arms = armsOf(vec2(3., 4.), sharp, 12., .1);', { lineAt: () => 0 }), [1300, 210])
  assert.deepEqual(asked(farLand + 'vec3 birch = thickets(vec2(3., 4.), vec2(.5), .5, 1., .1, vec2(1., 0.), sharp);', { textureLod: (_: unknown, __: Vec, l: number) => { levels.push(across(l)); return swell() } }), [150])
  // Over the seam between two flows of lava the noise is another place, but no steeper.
  const flow = (y: number) => shade(farLand + 'Flow f = flowAt(vec2(0., y), sharp, .1, .5);', { y, sharp: 10, slowNoise: 0, groundHash: ([a]: Vec) => [a % 1, .5], textureLod }).f.id as number
  levels.length = 0
  assert.notEqual(flow(13.9), flow(14.1))
  assert.deepEqual(levels, [64, 520, 64, 520])
})

test('a mountain rests while the car goes by: far away nothing is read sharper than its long side, and what is only grain one size softer', () => {
  const first = piece(summer, 'float rest = ', ', brimWide = ') + ';'
  const at = (range: number, flat = false) => shade(farLand + first, { range, isOrthographic: flat, dx: [.5, 0], dy: [0, .05] }) as Record<string, number>
  // Beside the road all is as sharp as it may be: grass that goes soft on a slant is combed grass.
  assert.ok(at(60).crisp === at(60).sharp - 1 && at(60).quiet === at(60).crisp)
  assert.ok(at(400).crisp === at(400).sharp && at(400).quiet === at(400).sharp + 1)
  for (let r = 60; r < 400; r += 10) assert.ok(at(r + 10).crisp >= at(r).crisp && at(r + 10).quiet >= at(r).quiet, r + ' m')
  // The map of the grass is drawn from high above and is no mountain.
  assert.equal(at(400, true).rest, 0)
  // Who listens to it: the streaks of loose rock, the pictures of plants, birch, scree and wall, and the edges of the lava.
  const levels: number[] = []
  shade(piece(summer, 'if (cut.b > .04) {'), pixel({ sharp: 10, rest: 1, up: [.7, .7, 0], textureLod: (_: unknown, __: Vec, l: number) => { levels.push(l); return half } }))
  assert.ok(Math.abs(levels[0] - (11 - Math.log2(74))) < .001)
  const far = { range: 400, sharp: 10, crisp: 10, quiet: 11, rest: 1, pixel: .5 }, near = { ...far, quiet: 10, rest: 0 }
  const heath = (own: object) => { let plants = 0, birch: number[] = []; const out = shade(piece(summer, 'float aloft = ', 'float close = '), pixel({ grass: [.15, .15, .08], mid: [.5, .5, 1, .5], stony: 0, wall: 0, ...own, blownUp: (...a: number[]) => { plants = a[5]; return white }, thickets: (...a: number[]) => { birch = [a[4], a[6]]; return [1, 0, 0] } })); return { plants, birch, grass: out.grass as Vec } }
  assert.deepEqual([heath(far).plants, heath(far).birch], [11, [1, 11]])
  assert.deepEqual([heath(near).plants, heath(near).birch], [10, [.5, 10]])
  assert.ok(light(heath(far).grass) > light(heath(near).grass), 'the stands are paler out there')
  const scree = (own: object) => { let level = 0; shade(piece(summer, 'if (stony > .01 && wall < 1.) {'), pixel({ ...own, wall: 0, blownUp: (...a: number[]) => { level = a[5]; return white } })); return level }
  assert.ok(scree(near) === 10 && scree(far) > 12)
  const wall = (own: object) => { let wide: Vec = []; shade(piece(summer, 'if (wall > .01) {'), pixel({ ...own, dx: [.5, 0], texture: () => half, farWall: (...a: Vec[]) => { wide = a[2]; return { colour: white, height: .2, slope: [0, 0], rough: .9, open: 1 } } })); return Math.hypot(...wide) }
  assert.ok(wall(far) === 2 * wall(near) && wall(near) > 0)
  const lip = (own: object) => { let soft = 0; shade(piece(summer, 'vec4 run = ', 'vec3 grass = '), pixel({ ...own, hollowed: .5, lump: 0, steep: .5, altitude: 300, bedRise: [.1, 0], levelOf: () => 0, Flow: () => ({ face: 0, shows: 0 }), flowAt: (...a: number[]) => { soft = a[2]; return { face: 1, shows: 1 } } })); return soft }
  assert.ok(Math.abs(lip(far) / lip(near) - 5) < 1e-9)
})

test('a birch throws its shade away from the sun', () => {
  // The field rises towards x: a place just outside a stand is dark when the stand is on the sun's side of it, and only then.
  const shaded = (sun: number) => shade(farLand + 'vec3 birch = thickets(vec2(0.), vec2(.5), .5, 1., .1, vec2(sun, 0.), 0.);', { sun, askew: 1, swell: 0, textureLod: () => [-.01, 6, 0, 0] }).birch[2] as number
  assert.ok(shaded(1) > shaded(-1) + .3, shaded(1) + ' ' + shaded(-1))
})

test('what the ground leaves out for a place would have changed nothing there', () => {
  // The same text once with its questions and once with every answer yes, at places on both sides of each question.
  const all = (text: string) => { let n = 0; const open = text.replace(/if \((?:vCover\.z < 8\.2|altitude > 175|altitude \* mount > 260|level > 0\.|steep > \.05)[^{]*\{/g, () => { n++; return 'if (true) {' }); return [n, open] as const }
  let state = 7
  const dice = (a: number, b: number) => a + (b - a) * ((state = state * 48271 % 2147483647) / 2147483647)
  const noise = () => [0, 0, 0, 0].map(() => dice(.12, .88)), pick = (...a: number[]) => a[Math.floor(dice(0, a.length - .001))]
  const rock = farLand + piece(summer, 'vec4 run = ', 'vec3 grass = '), grown = piece(landBed, 'float lineAt(') + piece(summer, 'float wideVerge = ', 'vec2 soft = '), wet = shore
  for (const [text, count, names] of [[rock, 1, ['stony', 'wall']], [grown, 2, ['g', 'shade']], [wet, 2, ['bar', 'spill', 'drowned', 'bank', 'cutIn', 'sand', 'gravel', 'g', 'shade']]] as const) {
    const [n, open] = all(text)
    assert.equal(n, count, 'the questions in ' + text.slice(0, 40))
    for (let i = 0; i < 400; i++) {
      const steep = dice(0, .5), fine = noise(), small = noise(), high = pick(-1, .05, .2, 3, 60, 170, 180, 255, 270, 400), mount = pick(0, .5, 1)
      const own = () => pixel({ mid: noise0, fine, small, cut: cut0, plan: plan0, steep, up: [Math.sqrt(1 - (1 - steep) ** 2), 1 - steep, 0], altitude: high, p: [0, high, 0], bed: high, mount, hollowed: cut0[3], base: [300, 580], plot: [plotX, .3, 0, 1], edge: plotX, level,
        lump: lump0, ragged: .5 * (fine[0] - .5) + .28 * (small[1] - .5), hummock: [0, 0, 0], vCover: cover, wild: 1, stony: 0, wall: 0, fwidth: () => .1, groundHash: () => [.5, .5] })
      const noise0 = noise(), cut0 = noise(), plan0 = [.5, pick(0, 0, .03, .05, .5), .5, .5], plotX = dice(-6, 6), level = pick(0, .5, 1), lump0 = dice(-.6, .6), cover = [pick(0, 0, 0, .05), pick(1, 3.4, 3.6, 9), pick(1, 8, 8.3, 20), 0]
      const one = shade(text, own()), two = shade(open, own())
      for (const name of names) {
        const a = one[name], b = two[name], pairs = typeof a === 'number' ? [[a, b]] : (a.colour as Vec).map((v, k) => [v, b.colour[k]])
        for (const [x, y] of pairs) assert.ok(Math.abs(x - y) < 1e-9, name + ' ' + x + ' ' + y + ' at ' + JSON.stringify({ high, mount, steep, plan0, cover, plotX, level }))
      }
    }
  }
  // Grass, pasture, bog and hay leave out what weighs nothing in the same way.
  const grass = piece(summer, 'vec3 grass = ', 'float aloft = '), land = Object.fromEntries(['SHRUB', 'HEATH', 'STRAW', 'MOSS', 'REGROWTH', 'HAY', 'STUBBLE'].map((name, i) => ['LAND_' + name, [.1 + .02 * i, .2 - .01 * i, .05 + .01 * i]]))
  const opened = grass.replace(/if \((?:tended|spring|bog|settled|field) [<>] [\d.]+\)/g, 'if (true)').replace('if (field < 1. && max(stony, wall) < 1.)', 'if (true)')
  assert.notEqual(grass, opened)
  for (let i = 0; i < 300; i++) {
    const own = pixel({ ...land, mid: noise(), fine: noise(), small: noise(), lump: dice(-.6, .6), hill: dice(0, 1), blurred: dice(0, 1), wide: pick(.1, .6, 3), field: pick(0, .4, 1), tended: pick(0, .4, 1), spring: pick(0, .3), bog: pick(0, .4, 1), plot: [2, dice(0, 1), 0, dice(0, 1)], edge: 2, stony: pick(0, .5), wall: 0 })
    const one = shade(grass, { ...own }).grass as Vec, two = shade(opened, { ...own }).grass as Vec
    one.forEach((v, k) => assert.ok(Math.abs(v - two[k]) < 1e-9, one + ' and ' + two))
  }
})

test('no step of the far land begins above its end', () => {
  assert.deepEqual([...backwardsLiterals(farLand), ...backwardsLiterals(landRoads)], [])
  // Five older ones of the ground are left. No new one may join them.
  assert.ok(backwardsLiterals(look).length <= 5, backwardsLiterals(look).join('  '))
})

const simpleGround = (winter: boolean, more = {}) => {
  const material = terrainMaterial(surfaceTexture(), skyDirection(road624, 'day'), new T.Vector2(249.7, 602.1), new T.Uniform(0), airstripFrame(road624), 'day')
  const mesh = new T.Mesh(new T.BufferGeometry(), material)
  mesh.name = 'ÍslandsDEM | valley floor and basalt plateaus'
  applySeason(mesh, 'day', winter)
  const shader = { vertexShader: material.vertexShader, fragmentShader: material.fragmentShader, uniforms: material.uniforms, defines: material.defines }
  material.onBeforeCompile(shader as never, {} as never)
  return active(shader.fragmentShader, { ...shader.defines, ...more })
}

test('the farm strip shows two pale wheel tracks a car apart, on High and on the simple ground', () => {
  const along = 300, middle = -.8 * Math.sin(along * .011)
  const high = (off: number) => {
    const text = active(landRoads) + 'vec3 roads = valleyRoads(vec2(at, ' + -along + '.), vec2(.01, 0.), vec2(0., .01), 0., .5);' + piece(summer, 'if (roads.x > .01) {')
    return light(shade(text, pixel({ at: middle + off, farms: 0, strip: [0, 0, 1, 0], dimensions: [900, 24], textureGrad: () => [0, 0, 0, 0] })).g.colour)
  }
  const strip = piece(simpleGround(false), 'if (abs(lateral) < 27.')
  const simple = (off: number) => light(shade(strip, { lateral: middle + off, along, dimensions: [900, 24], mottle: [.5, .45, .5, .5], turf: [.5, .44, .5, .5], grit: half, packedStone: [.3, .27, .2], meadow: [.1, .15, .05], light: white, col: [.1, .15, .05] }).col)
  for (const [name, seen] of Object.entries({ high, simple })) for (const side of [-1, 1]) {
    const track = seen(1.25 * side), said = name + ' ' + [0, .6, 1.25, 1.9, 7].map(v => seen(v * side).toFixed(4))
    assert.ok(track > 1.03 * seen(0), said)
    assert.ok(track > seen(.6 * side) && track > seen(1.9 * side) && track > 1.1 * seen(7 * side), said)
  }
})

test('on the simple ground the level heath is bare in summer and snowed under in winter, and the gullies keep their snow', () => {
  for (const [more, first] of [[{}, 'float drift = 292.'], [{ DESCENT: 1 }, 'float drift = 124.']] as const) {
    const snow = (winter: boolean, up: number, altitude: number, deep = .5, east = 1) => shade(piece(simpleGround(winter, more), first, 'vec3 ice = '), {
      n: [east * Math.sqrt(1 - up * up), up, 0], altitude, gully: [deep, .5, .5, .5], mottle: [.5, .45, .5, .5], broad: [.5, .43, .5, .5], scarp: half, coverage: [0, 0, 0, .49], driftField: [0, 0], veins: 0, shelf: 0, frost: 0 }).snow as number
    assert.equal(snow(false, .995, 370), 0)
    assert.ok(snow(true, .995, 370) > .9)
    // As on High (land-glsl.ts): a gully that the sun does not reach keeps its snow in summer, an open or sunny slope does not.
    assert.ok(snow(false, .8, 440, .72, -1) > .9)
    assert.equal(snow(false, .8, 440, .5, -1), 0)
    assert.equal(snow(false, .8, 440, .72, 1), 0)
    assert.ok(snow(true, .8, 440) > .9)
  }
})
