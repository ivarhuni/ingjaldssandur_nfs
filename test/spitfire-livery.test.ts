import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { spitfireSpec as S } from '../src/spitfire-spec'
import {
  cacheKey, colours, iceland, lightness, paintAt, paintAtlas, paintCache, paintedAtlas, type Livery, type RGB, type Texel,
} from '../src/spitfire-livery'
import { airframePatches } from '../src/spitfire-airframe'
import { packAtlas } from '../src/spitfire-loft'
import { FlightCraft } from '../src/flight-craft'
import { activateGraphics } from '../src/graphics'

const M = S.markings
const at = (part: Texel['part'], x: number, y: number, z: number, n: [number, number, number], livery: Livery = 'dday', mask?: (u: number, v: number) => number) =>
  paintAt(livery, {part, x, y, z, nx: n[0], ny: n[1], nz: n[2]}, mask, [0, 0, 0]).map(Math.round) as RGB
const same = (a: RGB, b: RGB, what: string) => assert.deepEqual(a, b, what + ': ' + a + ' vs ' + b)
const up: [number, number, number] = [0, 1, 0], down: [number, number, number] = [0, -1, 0]
const starboard: [number, number, number] = [1, 0, 0], port: [number, number, number] = [-1, 0, 0]

test('lightness: no top colour below L* 30 and no large area above L* 85', () => {
  for (const c of [colours.dark_green, colours.ocean_grey, [0x1f, 0x4a, 0x80] as RGB]) assert.ok(lightness(c) >= 30, String(c))
  for (const c of [colours.medium_sea_grey, colours.sky, colours.stripe_white, [0xd5, 0xd3, 0xca] as RGB]) assert.ok(lightness(c) <= 85, String(c))
  assert.ok(Math.abs(lightness(colours.dark_green) - 34.0) < .6)
})

test('five stripes in order and width on both wings, upper and lower, and round the fuselage', () => {
  const order = ['white', 'black', 'white', 'black', 'white'] as const
  const colour = (name: string) => name === 'white' ? colours.stripe_white : colours.stripe_black
  const w = M.wing_stripes.width_m
  for (const side of [-1, 1]) for (const n of [up, down]) for (let i = 0; i < 5; i++) for (const f of [.05, .5, .95]) {
    const x = side * (M.wing_stripes.abs_x[0] + (i + f) * w)
    same(at('wing', x, -.3, .9, n), colour(order[i]), 'wing stripe ' + i + ' at ' + x)
  }
  // Outside the band the wing is camouflage or underside grey.
  for (const x of [M.wing_stripes.abs_x[0] - .03, M.wing_stripes.abs_x[1] + .03]) {
    assert.notDeepEqual(at('wing', x, -.3, .9, up), colours.stripe_white)
    assert.notDeepEqual(at('wing', x, -.3, .9, up), colours.stripe_black)
  }
  const fw = M.fuselage_stripes.width_m
  for (let i = 0; i < 5; i++) for (const f of [.05, .95]) for (const [y, n] of [[.3, up], [-.4, down], [0, starboard], [0, port]] as const) {
    const z = M.fuselage_stripes.z[0] + (i + f) * fw
    // The roundel sits over the stripes on the sides: probe above and below it.
    const yy = Math.abs(n[0]) > 0 ? .42 : y
    same(at('fuselage', n[0] * .3, yy, z, n), colour(order[i]), 'fuselage stripe ' + i)
  }
  same(at('fuselage', 0, .3, (M.sky_band.z[0] + M.sky_band.z[1]) / 2, up), colours.sky, 'Sky band')
})

test('roundel ring ratios: C1 on the fuselage and upper wing, C under the wing', () => {
  const ringColours = [colours.roundel_red, colours.roundel_white, colours.roundel_blue, colours.id_yellow]
  const R = M.fuselage_roundel
  assert.deepEqual(R.radii_red_white_blue_yellow.map(r => +(r / R.radii_red_white_blue_yellow[3] * 9).toFixed(2)), [3, 4, 8, 9])
  R.radii_red_white_blue_yellow.forEach((r, i) => {
    for (const side of [-1, 1]) same(at('fuselage', side * .4, R.centre_y, R.centre_z + r - .01, [side, 0, 0]), ringColours[i], 'fuselage ring ' + i)
  })
  const U = M.upper_wing_roundel
  U.radii_red_white_blue_yellow.forEach((r, i) => same(at('wing', U.abs_x, -.2, U.z + r - .01, up), ringColours[i], 'upper ring ' + i))
  const L = M.lower_wing_roundel
  assert.deepEqual(L.radii_red_white_blue.map(r => +(r / L.radii_red_white_blue[2] * 8).toFixed(2)), [3, 4, 8])
  L.radii_red_white_blue.forEach((r, i) => same(at('wing', -L.abs_x, -.3, L.z - r + .01, down), ringColours[i], 'lower ring ' + i))
})

test('the flag of Iceland: 18 by 25, white cross 2/9 and red cross 1/9 of the height, hoist forward on both sides', () => {
  const F = M.fin_flag
  assert.ok(Math.abs(F.size_m[1] / F.size_m[0] - 18 / 25) < 1e-9)
  // Along the middle row: blue, white, red, white, blue with the cross 7/25 from the hoist.
  const row = Array.from({length: 25}, (_, i) => iceland((i + .5) / 25, 2 / 18))
  assert.deepEqual(row, [0, 0, 0, 0, 0, 0, 0, 1, 2, 2, 1, ...Array(14).fill(0)])
  const column = Array.from({length: 18}, (_, j) => iceland(3 / 25, (j + .5) / 18))
  assert.deepEqual(column, [0, 0, 0, 0, 0, 0, 0, 1, 2, 2, 1, 0, 0, 0, 0, 0, 0, 0])
  for (const side of [-1, 1]) {
    const hoist = at('fin', side * .05, F.centre_y + .1, F.centre_z - F.size_m[0] / 2 + .02, [side, 0, 0])
    const red = at('fin', side * .05, F.centre_y, F.centre_z - F.size_m[0] / 2 + 8 / 25 * F.size_m[0] + .005, [side, 0, 0])
    same(hoist, colours.roundel_blue, 'hoist corner')
    same(red, colours.roundel_red, 'cross')
  }
})

test('the lettering reads left to right on both sides', () => {
  // A mask lettered only on its left half: on each side the left is what a viewer sees on the left.
  const left = (u: number) => u < .5 ? 1 : 0
  const {centre_z: z, centre_y: y} = M.lettering
  same(at('fuselage', .4, y, z + .5, starboard, 'dday', left), colours.sky, 'starboard: the left is aft')
  assert.notDeepEqual(at('fuselage', .4, y, z - .5, starboard, 'dday', left), colours.sky)
  same(at('fuselage', -.4, y, z - .5, port, 'dday', left), colours.sky, 'port: the left is forward')
  assert.notDeepEqual(at('fuselage', -.4, y, z + .5, port, 'dday', left), colours.sky)
})

test('the painter is deterministic and its cache is keyed by livery, plate text and tier', () => {
  const parts = airframePatches('medium')
  const patches = [parts.fuselage, ...parts.wing.skin, parts.fillet, ...parts.tail.fixed, ...parts.tail.finFixed, parts.spinner, parts.pod]
  packAtlas(patches, 256)
  const a = paintAtlas(patches, 256, 'dday'), b = paintAtlas(patches, 256, 'dday')
  assert.deepEqual(a.albedo, b.albedo)
  assert.deepEqual(a.normal, b.normal)
  assert.notDeepEqual(paintAtlas(patches, 256, 'puffin').albedo, a.albedo)
  paintCache.clear()
  const first = paintedAtlas(patches, 256, 'dday', 'Aron Máni', 'medium')
  assert.equal(paintedAtlas(patches, 256, 'dday', 'Aron Máni', 'medium'), first)
  assert.notEqual(paintedAtlas(patches, 256, 'dday', 'Jói Afi', 'medium'), first)
  assert.notEqual(paintedAtlas(patches, 256, 'puffin', 'Aron Máni', 'medium'), first)
  assert.notEqual(paintedAtlas(patches, 256, 'dday', 'Aron Máni', 'high'), first)
  assert.equal(paintCache.size, 4)
  assert.ok(paintCache.has(cacheKey('dday', 'Jói Afi', 'medium')))
  paintCache.clear()
})

test('at High the paint is clearcoated Coach enamel with panel lines on both normal maps, each aeroplane with its own textures', () => {
  activateGraphics({quality: 'high'} as never)
  try {
    const a = new FlightCraft('plane', 'aron', 'Aron Máni'), b = new FlightCraft('plane', 'aron', 'Aron Máni')
    const paint = (craft: FlightCraft) => (craft.root.getObjectByName('Airframe skin') as T.Mesh).material as T.MeshPhysicalMaterial
    const m = paint(a)
    assert.ok(m instanceof T.MeshPhysicalMaterial)
    assert.equal(m.name, 'Coach enamel')
    // Tuned in the review fix round so the Dark Green reads in the chase view (grazing reflections washed it out at .50/.40).
    assert.equal(m.roughness, .58)
    assert.equal(m.clearcoat, .25)
    assert.equal(m.clearcoatRoughness, .24)
    assert.ok(m.map && m.normalMap && m.clearcoatNormalMap === m.normalMap)
    assert.equal(m.map.image.width, 2048)
    assert.notEqual(paint(b).map, m.map)
    assert.equal(paint(b).map!.image.data, m.map.image.data)
  } finally { activateGraphics({quality: 'low'} as never) }
})

test('the mail pod carries the red and white postal band, red, white, red, between z .35 and .75', () => {
  const B = S.mail_pod.band
  const red = colours.postal_red, white = colours.stripe_white
  const third = (B.z[1] - B.z[0]) / 3
  for (const livery of ['dday', 'puffin'] as Livery[]) {
    same(at('pod', .2, -1.1, B.z[0] + third * .5, down, livery), red, livery + ' front red')
    same(at('pod', .2, -1.1, B.z[0] + third * 1.5, down, livery), white, livery + ' white')
    same(at('pod', -.2, -1.1, B.z[1] - third * .5, down, livery), red, livery + ' rear red')
  }
  same(at('pod', .2, -1.1, B.z[0] - .05, down), colours.medium_sea_grey, 'pod ahead of the band')
  same(at('pod', .2, -1.1, B.z[1] + .05, down), colours.medium_sea_grey, 'pod behind the band')
})

test('the nickname puffin sits on the port cowl only, facing the nose', () => {
  const N = M.nickname, [w, h] = N.size_m, [, cy, cz] = N.centre
  // Box coordinates: dz from the nose end of the box, dy from its bottom.
  const cowl = (side: number, dz: number, dy: number, livery: Livery = 'dday') =>
    at('fuselage', side * .4, cy - h / 2 + dy, cz - w / 2 + dz, side < 0 ? port : starboard, livery)
  const white = colours.roundel_white, black = colours.stripe_black
  for (const livery of ['dday', 'puffin'] as Livery[]) {
    same(cowl(-1, .09, .07, livery), white, livery + ' belly')
    same(cowl(-1, .125, .22, livery), black, livery + ' crown')
    const beak = cowl(-1, .03, .197, livery)
    assert.ok(beak[0] > 200 && beak[1] > 70 && beak[1] < 150 && beak[2] < 80, livery + ' orange beak ' + beak)
  }
  // The starboard cowl keeps its camouflage; the beak points forward, so the nose end of the box is beak, not tail.
  const plain = at('fuselage', .4, cy - h / 2 + .07, cz - w / 2 + .09, starboard)
  assert.notDeepEqual(plain, white)
  assert.notDeepEqual(cowl(1, .125, .22), black)
  assert.notDeepEqual(cowl(-1, .2, .197), cowl(-1, .03, .197))
})
