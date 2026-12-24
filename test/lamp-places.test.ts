import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { lampField, type Glow } from '../src/lamp-field'
import { lampNumber } from '../src/lamp-light'
import { lampsIn } from '../src/lamp-places'
import type { Race } from '../src/race'
import { prizeColour, raceGlows } from '../src/race-glows'
import { RivalGlow } from '../src/rival-glow'
import { tracks } from '../src/tracks'
import type { Vehicle, VehicleModel } from '../src/types'
import { makeVehicle } from '../src/vehicle'
import { aimHeadlights, headlightsOff, levelAt } from '../src/vehicle-light'
import { lampLayer } from '../src/yard-kit'

test('lamps that stand in the valley are found where they stand, each bulb once', () => {
  const yard = new T.Group()
  yard.position.set(100, 5, -40)
  yard.rotation.y = Math.PI / 2
  yard.userData.glows = [{ x: 3, y: 2, z: 0, reach: 4, colour: 0xffb45c, power: 2 } satisfies Glow]
  const [door] = lampsIn([yard])
  assert.ok(Math.hypot(door.x - 100, door.y - 7, door.z + 43) < 1e-6)
  assert.equal(yard.userData.glows[0].x, 3, 'the farm keeps its own numbers')

  // Ten corners of one bulb by the road, one bulb high on a loop, and a painted plank.
  const corners = [...Array(10).fill([1, 1, 1, lampLayer]), [1, 20, 1, lampLayer], [1, 0, 9, 3]]
  const bulbs = (() => {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(corners.flatMap(c => c.slice(0, 3)), 3))
    geometry.setAttribute('silk', new T.Float32BufferAttribute(corners.flatMap(() => [2, 1, 0]), 3))
    geometry.setAttribute('skin', new T.Float32BufferAttribute(corners.map(c => c[3]), 1))
    return () => new T.Mesh(geometry)
  })()
  const ramp = new T.LOD().addLevel(bulbs(), 0).addLevel(bulbs(), 80)
  const lit = lampsIn([ramp])
  assert.equal(lit.length, 1)
  assert.deepEqual([lit[0].x, lit[0].y, lit[0].z], [1, 1, 1])
  assert.equal(new T.Color(lit[0].colour).r, 1)
})

test('prizes, pads and shields light the road near the driver and go out when they are taken', () => {
  const track = tracks[0], told: { x: number, z: number, colour: T.ColorRepresentation }[] = [], add = lampField.add
  lampField.add = (x, _y, z, _reach, colour) => { told.push({ x, z, colour }) }
  try {
    const gate = (distance: number, more: object = {}) => ({ kind: 'item', distance, lateral: -3, cooldown: 0, ...more })
    const race = (gates: object[], shield = 0, enabled = true) => ({ track, player: { distance: 5 }, items: { enabled, gates, states: [{ shield }] } }) as unknown as Race
    const car = { root: new T.Group() } as unknown as Vehicle
    raceGlows(race([gate(40)]), [car])
    const p = track.at(40)
    assert.equal(told.length, 1)
    assert.ok(Math.hypot(told[0].x - p.position.x + 3 * p.right.x, told[0].z - p.position.z + 3 * p.right.z) < 1e-6)
    assert.equal(told[0].colour, prizeColour(-3))
    told.length = 0
    // Taken, far off, no lamp at all, or a race without prizes.
    raceGlows(race([gate(40, { cooldown: 2 }), gate(900), gate(30, { kind: 'mud' })]), [car])
    raceGlows(race([gate(40)], 1, false), [car])
    assert.equal(told.length, 0)
    // The last metres of a lap see the first prize of the next, and a shield shines round its car.
    raceGlows(race([gate(track.length - 10)], 3), [car])
    assert.equal(told.length, 2)
    car.root.visible = false
    told.length = 0
    raceGlows(race([], 3), [car])
    assert.equal(told.length, 0)
  } finally { lampField.add = add }
})

test('the edge of the beam lies on the road ahead, uphill, downhill and under a nose that dives', () => {
  const car = cars.find(c => c.id === 'cx30')!, own = makeVehicle(car, makeTune(car))
  const beams = [new T.SpotLight(0xffffff, 1), new T.SpotLight(0xffffff, 1)] as const
  const rise = () => lampNumber(3, 1) / Math.hypot(lampNumber(3, 0), lampNumber(3, 2))
  const road = (y: number) => new T.Vector3(0, y, -levelAt)
  aimHeadlights(beams, own, 0, [], road(0))
  const flat = rise()
  assert.ok(Math.abs(flat) < .01, 'on a flat road they point as the car does')
  aimHeadlights(beams, own, 0, [], road(4))
  assert.ok(rise() > flat + .07)
  aimHeadlights(beams, own, 0, [], road(-4))
  assert.ok(rise() < flat - .07)
  // Braking hard: the body dives by three degrees and the light stays.
  own.root.rotation.x = -.05
  own.root.updateMatrixWorld()
  aimHeadlights(beams, own, 0, [], road(0))
  assert.ok(Math.abs(rise() - flat) < .012)
  // In the air over a big jump they do not look for the road under the wheels.
  own.root.rotation.x = 0
  aimHeadlights(beams, own, 0, [], road(-60))
  assert.ok(rise() > -.17)
  for (const slot of [1, 2, 3]) assert.ok(Math.abs(Math.hypot(...[0, 1, 2].map(i => lampNumber(slot, i))) - 1) < 1e-5)
  headlightsOff()
})

test('a lamp that looks into the lens dazzles at night, stays a small point far off and is gone from behind', () => {
  const glow = new RivalGlow(), frame = new T.Group(), root = new T.Group()
  const sprite = new T.Sprite(new T.SpriteMaterial({ opacity: .5 }))
  sprite.name = 'Headlight glow'
  sprite.scale.set(.6, .4, 1)
  sprite.position.x = .6
  frame.add(sprite)
  glow.add({ root, lamps: { frame, front: [.6, .7, -2], rear: [.6, .8, 2] } } as unknown as VehicleModel)
  const lens = new T.PerspectiveCamera(50, 16 / 9, .1, 2000)
  const { extent, color } = glow.mesh.geometry.attributes
  // The lens stands ahead of the car, away metres off and beside the beam by an angle.
  const seen = (night: number, away: number, beside = 0) => {
    glow.night = night
    lens.position.set(.6 + Math.sin(beside) * away, .7, -2 - Math.cos(beside) * away)
    lens.lookAt(.6, .7, -2)
    lens.updateMatrixWorld()
    glow.update(lens)
    const wide = 2 * away * lens.aspect * Math.tan(25 * Math.PI / 180)
    return glow.mesh.visible ? { size: extent.getX(0), share: extent.getX(0) / wide, power: color.getX(0) } : undefined
  }
  assert.ok(Math.abs(seen(0, 20)!.size - .6) < 1e-6, 'by day it is the sprite it was')
  const into = seen(1, 20)!, beside = seen(1, 20, .6)!
  assert.ok(into.power > beside.power * 2 && into.size > beside.size * 1.5)
  assert.ok(seen(1, 3)!.share <= .0751 || seen(1, 3)!.size <= .4001)
  assert.ok(Math.abs(seen(1, 600)!.share - .010) < .0005)
  assert.equal(seen(1, 20, Math.PI), undefined)
})
