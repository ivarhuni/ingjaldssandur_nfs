import assert from 'node:assert/strict'
import test from 'node:test'
import { Object3D, PerspectiveCamera, Vector3 } from 'three'
import { Attitude } from '../src/attitude'
import { cars } from '../src/cars'
import { ChaseRig, type RigInput } from '../src/chase-rig'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import type { Car } from '../src/types'

const track = racingTracks.find(t => t.id === 'brekka')!
const sizes:Partial<Record<Car['id'], [half:number, high:number, long:number]>> = {cx30:[.93, 1.56, 2.2], rover:[.93, 2, 2.2], massey:[1.05, 2.65, 1.9], motorbike:[.42, 1.75, 1.05]}
// A straight and level road along -z, so that every number in the picture is the rig's own.
const along = (z:number) => Object.assign(makeTrackFrame(), {position:new Vector3(0, 0, -z), forward:new Vector3(0, 0, -1), right:new Vector3(1, 0, 0), curvature:0})
function shoot(id:Car['id'], {hz = 60, aspect = 16 / 9, seconds = 4, speed = 45, boost = (_:number) => false, lift = (_:number) => 0}, see:(t:number, view:PerspectiveCamera, lift:number) => void) {
  const rig = new ChaseRig(), attitude = new Attitude(), view = new PerspectiveCamera(59, aspect, .1, 3000), target = new Vector3(), out = {fov:0, roll:0}
  const r = {car:cars.find(c => c.id === id)!, distance:0, lateral:0, speed, steer:0, yaw:0, sideSpeed:0} as unknown as RigInput['r']
  for (let i = 0; i <= seconds * hz; i++) {
    const t = i / hz, up = lift(t)
    ;(r as {distance:number}).distance = 300 + speed * t
    attitude.load.air = up > 0
    rig.place(i ? 1 / hz : 0, {r, track, here:along(0), far:along(ChaseRig.reach(speed)), attitude, boost:boost(t), lift:up, impact:0, impactSide:0, carry:0, aspect, wide:false, running:true}, new Vector3(), view.position, target, out)
    view.fov = out.fov
    view.lookAt(target)
    view.updateProjectionMatrix()
    view.updateMatrixWorld()
    see(t, view, up)
  }
}
const fromTop = (view:PerspectiveCamera, x:number, y:number, z:number) => 50 * (1 - new Vector3(x, y, z).project(view).y)

test('behind every machine the wheels stand low in the picture, the horizon high, and the lens near the road', () => {
  for (const id of ['cx30', 'rover', 'massey', 'motorbike'] as const) for (const aspect of [16 / 9, 3.4, .88]) {
    let wheels = 0, horizon = 0, high = 0
    shoot(id, {aspect}, (_, view) => { wheels = fromTop(view, 0, 0, 1.33); horizon = fromTop(view, 0, view.position.y, -1e5); high = view.position.y })
    const portrait = aspect < 1
    assert.ok(wheels > (portrait ? 68 : 75) && wheels < 88, id + ' ' + aspect + ' wheels ' + wheels)
    assert.ok(horizon > 32 && horizon < 43, id + ' ' + aspect + ' horizon ' + horizon)
    assert.ok(high < (id === 'massey' ? 3.6 : id === 'rover' ? 2.85 : 2.3), id + ' ' + high)
  }
})

test('a car that flies rises over the lens, and all of it stays in the picture to the landing', () => {
  const body = new Object3D()
  for (const id of ['cx30', 'rover', 'massey'] as const) for (const top of [1.2, 4, 11.3]) {
    const [half, tall, long] = sizes[id]!, flight = Math.sqrt(top) * .57, rise = (t:number) => { const u = (t - 1) / flight; return u > 0 && u < 1 ? 4 * top * u * (1 - u) : 0 }
    let below = false
    shoot(id, {lift:rise, seconds:1 + flight + 1}, (t, view, up) => {
      below ||= up > view.position.y
      body.position.y = up
      body.updateMatrixWorld()
      for (let n = 0; n < 8; n++) {
        const p = new Vector3(n & 1 ? half : -half, n & 2 ? tall : 0, n & 4 ? long : -long).applyMatrix4(body.matrixWorld).project(view)
        assert.ok(Math.abs(p.x) < 1 && p.y < 1 && p.y > -1.02, id + ' over ' + top + ' m at ' + t.toFixed(2) + ' s: ' + p.x.toFixed(2) + ', ' + p.y.toFixed(2))
      }
    })
    if (top > 5) assert.ok(below, 'the driver sees the belly in a big jump')
  }
})

test('a boost pulls the car away and opens the lens, never past 72 degrees, alike at 30 and 120 frames a second', () => {
  const far = [30, 120].map(hz => {
    let most = 0, rest = 0, wide = 0
    shoot('cx30', {hz, speed:58, seconds:3, boost:t => t > 1}, (t, view) => {
      if (t <= 1) rest = view.position.z
      most = Math.max(most, view.position.z)
      wide = Math.max(wide, view.fov)
    })
    assert.ok(wide > 62 && wide <= 72 + 1e-9, String(wide))
    return most - rest
  })
  assert.ok(far[0] > .5 && Math.abs(far[0] - far[1]) < .06, far.join(' '))
})
