// Whose lamps burn, on which ground and for how long: the map of all lamps
// (src/lamp-field.ts) under the real Stage, with a driver that draws nothing.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { after, afterEach, test } from 'node:test'
import * as T from 'three'
import type { FieldContext } from '../src/field'
import type { Homeward } from '../src/missions/jol/route'
import type { VehicleModel } from '../src/types'

registerHooks({
  resolve: (specifier, context, next) => specifier.endsWith('.css') ?
    { url: new URL(specifier, context.parentURL).href, shortCircuit: true } : next(specifier, context),
  load: (url, context, next) => url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context),
})
const stubScript = '../scripts/stub-webgl.mjs'
const { installBrowser } = await import(stubScript)
const { host, restore } = installBrowser()
after(restore)
const { Stage } = await import('../src/stage')
const { Arena } = await import('../src/arena')
const { Race } = await import('../src/race')
const { readProfile } = await import('../src/profile')
const { cars, makeTune } = await import('../src/cars')
const { deliver } = await import('../src/coachwork')
const { racingTracks } = await import('../src/tracks')
const { arenaRadius } = await import('../src/arena-sim')
const { lampField } = await import('../src/lamp-field')
const { hushed } = await import('../src/ridge-fog')
const { lampKinds, lampNumber } = await import('../src/lamp-light')
const light = await import('../src/vehicle-light')
const { Wayside, plough } = await import('../src/missions/jol/wayside')
const { onValley, valleyWay } = await import('../src/missions/jol/route')

type Field = { target?: T.WebGLRenderTarget, brief: number[], count: number, spots: Float32Array, sorts: Float32Array }
const field = lampField as unknown as Field
let drawn = 0
const renderer = { getRenderTarget: () => null, setRenderTarget() {}, render() { drawn++ }, autoClear: true, shadowMap: { autoUpdate: true, needsUpdate: false },
  getClearAlpha: () => 1, getClearColor: (c: T.Color) => c, setClearColor() {} } as unknown as T.WebGLRenderer
const lens = new T.PerspectiveCamera()
const car = (x = 0, z = 0) => {
  const root = new T.Group()
  root.position.set(x, 0, z)
  return { root, lamps: { frame: new T.Group(), front: [.6, .7, -2], rear: [.6, .8, 2], exhaust: [.4, .3, 2], halfWidth: .9, emission: new T.Vector4() } } as unknown as VehicleModel
}
afterEach(() => { lampField.everybody = false; lampField.seats([], new T.Vector3()); lampField.clear(); field.target = undefined; light.headlightsOff() })

test('a race on Low after a round on the deck is the race it was before: no map of lamps', async () => {
  const stage = new Stage(host, { ...readProfile(null), quality: 'low' }), inside = stage as unknown as { beams: T.SpotLight[], valley: { scene: T.Scene } }
  const tune = makeTune(cars[0])
  // However the deck was left.
  lampField.everybody = true
  assert.ok(lampField.map(true), 'the deck has it on Low too')
  assert.equal(lampField.texture, null, 'and no valley that is made ready meanwhile')
  await stage.start(new Race(racingTracks[0], cars[0], tune, false, 'rookie'), tune, undefined, 'aurora')
  assert.equal(inside.beams[0].map, null)
  assert.equal(lampField.everybody, false)
  stage.stop()
})

test('the deck gives its lamps back when it is left', () => {
  lampField.everybody = true
  Arena.prototype.dispose.call({ floor: new T.Vector3(), huds: [], drivers: [] } as never)
  assert.equal(lampField.everybody, false)
})

test('a stage that stops lets go of the car and of the lights of its last frame', async () => {
  const stage = new Stage(host, { ...readProfile(null), quality: 'high' }), tune = makeTune(cars[0])
  await stage.start(new Race(racingTracks[0], cars[0], tune, false, 'rookie'), tune, undefined, 'aurora')
  light.aimLamps(car(), { power: 1 })
  lampField.add(0, 0, 0, 5, 0xffffff, 1)
  assert.ok(light.lampOwner && field.brief.length)
  stage.stop()
  assert.equal(light.lampOwner, undefined)
  assert.equal(field.brief.length, 0)
  assert.equal(lampNumber(2, 3) + lampNumber(7, 3), 0)
})

test('two pictures of one deck share one map, and two of a mission have one each', () => {
  const stage = new Stage(host, { ...readProfile(null), quality: 'low' }), prepare = lampField.prepare
  let maps = 0
  const view = (x: number) => ({ eye: new T.Vector3(x, 20, 30), target: new T.Vector3(x, 0, 0), fov: 55 })
  lampField.prepare = () => { maps++ }
  try {
    for (const [deck, want] of [[true, 1], [false, 2]] as const) {
      lampField.everybody = deck
      lampField.wanted = !deck
      stage.field(racingTracks[0], 'aurora', deck, false, undefined)
      ;(stage as unknown as { beams: T.SpotLight[] }).beams[0].map ??= new T.Texture()
      maps = 0
      stage.drawFieldPair(view(-5), view(5), 1 / 60)
      assert.equal(maps, want)
      stage.stop()
    }
  } finally { lampField.prepare = prepare }
})

test('the light of the deck is whole on every side of it, and a deck without cars draws nothing', () => {
  field.target = new T.WebGLRenderTarget(1, 1)
  lampField.everybody = true
  const origin = new T.Vector3(310.3, 12, -77.7)
  lampField.seats([{ car: car(), lit: 1 }], origin)
  drawn = 0
  lampField.prepare(renderer, lens, [])
  assert.equal(drawn, 1)
  assert.equal(lampNumber(4, 3), 1)
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8, q = [origin.x + Math.sin(a) * arenaRadius, origin.z + Math.cos(a) * arenaRadius].map((at, k) => (at - lampNumber(4, k)) * lampNumber(4, 2))
    const rim = Math.min(...q, ...q.map(v => 1 - v))
    assert.ok(rim >= .07, 'whole at ' + i * 22.5 + ' degrees: ' + rim)
  }
  lampField.seats([], origin)
  lampField.prepare(renderer, lens, [])
  assert.equal(drawn, 1)
  assert.equal(lampNumber(4, 3), 0)
})

test('the plough that stands by the way home has the cone of every other machine, and no bulbs on the snow', () => {
  for (const id of ['massey', 'farm', 'wheels']) {
    const b = readFileSync(new URL('../public/cars/' + id + '.car', import.meta.url))
    deliver(id, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)
  }
  field.target = new T.WebGLRenderTarget(1, 1)
  const s = onValley(plough.station), { x, z, yaw } = valleyWay.at(s), look = yaw + plough.turn
  const at = { x: x + Math.cos(yaw) * plough.right, z: z + Math.sin(yaw) * plough.right }
  const side = new Wayside({ ground: () => 0 } as unknown as FieldContext)
  lampField.clear()
  side.update(1 / 60, { part: 'valley', s } as unknown as Homeward, new T.Vector3(x, 2, z), new T.Vector3(x, 0, z))
  lens.position.set(x, 3, z)
  lampField.prepare(renderer, lens, [])
  const near: number[][] = []
  for (let i = 0; i < field.count; i++) if (Math.hypot(field.spots[4 * i] - at.x, field.spots[4 * i + 2] - at.z) < 12) near.push([...field.spots.subarray(4 * i, 4 * i + 4), ...field.sorts.subarray(4 * i, 4 * i + 4)])
  assert.equal(near.length, 1)
  const [px, , pz, , fx, fz, half, kind] = near[0]
  assert.ok(Math.abs(kind - lampKinds.work) < 1e-6 && half > .5, 'a pair of work lamps')
  assert.ok(fx * Math.sin(look) - fz * Math.cos(look) > .999, 'it looks where she looks')
  assert.ok((px - at.x) * fx + (pz - at.z) * fz > 1.5, 'it begins at her nose')
  for (const id of ['massey', 'farm', 'wheels']) deliver(id)
})

test('in the fog of the duel the cones of the others are next to nothing on the ground, and what is red stays as it is', () => {
  field.target = new T.WebGLRenderTarget(1, 1)
  lens.position.set(0, 2, 6)
  const own = car(), rider = car(3, -8), other = car(-3, -8), { tones } = lampField as unknown as { tones: Float32Array }
  rider.lamps.kind = 'bike'
  const lights = () => {
    lampField.prepare(renderer, lens, [own, rider, other], own)
    const all = Array.from({ length: field.count }, (_, i) => ({ kind: field.sorts[4 * i + 3], x: field.spots[4 * i], light: tones[4 * i + 1] }))
    const cone = (kind: number) => all.find(l => l.kind === kind)!.light
    return { rider: cone(lampKinds.bike), other: cone(lampKinds.led), red: all.filter(l => l.kind === 9).map(l => l.light) }
  }
  const clear = lights()
  other.lamps.white = hushed
  const fog = lights()
  assert.ok(clear.other > 0 && clear.red.length === 3)
  assert.ok(Math.abs(fog.other - clear.other * hushed ** 2) < 1e-6, fog.other + ' of ' + clear.other)
  assert.equal(fog.rider, clear.rider)
  assert.deepEqual(fog.red, clear.red)
})
