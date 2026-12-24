import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { CameraMotion, openShare } from '../src/camera-motion'
import { sceneToneMapping } from '../src/hdr'
import { halves, maskPolygon, seam } from '../src/split-layout'
import { pictureLook, toneChannel } from '../src/tone-curve'

const lights = [undefined, 'day', 'sunset', 'aurora', 'rain'] as const

test('the film curve keeps black, the midtones and their order, and reaches white where the look says', () => {
  for (const light of lights) for (const winter of [false, true]) {
    const look = pictureLook(light, winter)
    assert.equal(toneChannel(0, look), 0)
    assert.ok(Math.abs(toneChannel(look.white, look) - 1) < 1e-9)
    assert.equal(toneChannel(look.white * 3, look), 1)
    for (const x of [.18, .3, look.shoulder]) assert.ok(Math.abs(toneChannel(x, look) - x) < 1e-9)
    let last = -1
    for (let x = 0; x <= look.white; x += .004) {
      const y = toneChannel(x, look)
      // Never darker than a step before, and never a jump at the joints.
      assert.ok(y >= last && (last < 0 || y - last < .012), light + ' ' + x)
      last = y
    }
    // Half of what used to clip at white is still told apart.
    assert.ok(toneChannel(2, look) - toneChannel(1, look) > .06)
  }
})

test('the sunset scatters more light than the day, and snow is held back', () => {
  assert.ok(pictureLook('sunset').bloom > pictureLook('day').bloom)
  assert.ok(pictureLook('day', true).exposure < pictureLook('day').exposure)
  assert.equal(pictureLook(undefined, true), pictureLook())
  assert.equal(pictureLook().shafts, 0)
})

test('materials leave their highlights alone, report their fill light and never write a colour below zero', () => {
  assert.equal(sceneToneMapping, T.CustomToneMapping)
  assert.match(T.ShaderChunk.tonemapping_pars_fragment, /vec3 CustomToneMapping\( vec3 color \) \{\s+color \*= toneMappingExposure;/)
  assert.match(T.ShaderChunk.colorspace_fragment, /linearToOutputTexel\( vec4\( clamp\( gl_FragColor\.rgb, 0\., 256\. \)/)
  for (const id of ['lambert', 'phong', 'toon', 'standard', 'physical'] as const) {
    const text = T.ShaderLib[id].fragmentShader
    assert.equal(text.split('vec3 fillPart').length, 2)
    assert.ok(text.indexOf('vec3 fillPart') > text.indexOf('#include <opaque_fragment>'))
    assert.ok(text.indexOf('vec3 fillPart') < text.indexOf('#include <tonemapping_fragment>'))
  }
  assert.ok(!T.ShaderLib.basic.fragmentShader.includes('fillPart'))
})

function drive() {
  const camera = new T.PerspectiveCamera(60, 16 / 9, .3, 3000), car = new T.Group()
  car.add(new T.Mesh(new T.BoxGeometry(1.8, 1.4, 4.4, 3, 3, 3).translate(0, .75, 0)))
  const place = (z: number) => {
    camera.position.set(0, 2.6, z + 6)
    camera.lookAt(0, 1, z - 6)
    car.position.set(0, 0, z)
    camera.updateMatrixWorld()
    car.updateMatrixWorld()
  }
  return { camera, bodies: [{ root: car }], car, place, motion: new CameraMotion() }
}
// Where a world point is on the picture now and was in the last frame, in clip space.
function travel(world: T.Vector3, camera: T.Camera, past: T.Matrix4) {
  const now = world.clone().project(camera), view = world.clone().applyMatrix4(camera.matrixWorldInverse)
  const before = new T.Vector4(view.x, view.y, view.z, 1).applyMatrix4(past)
  return Math.hypot(now.x - before.x / before.w, now.y - before.y / before.w)
}

test('the road moves under the open shutter while the car the lens follows stands still', () => {
  const { camera, bodies, car, place, motion } = drive()
  place(0)
  assert.equal(motion.measure(0, camera, 1 / 60, .008, bodies).open, 0, 'the first frame has no past')
  motion.settle()
  for (let i = 1; i < 4; i++) {
    place(-.8 * i)
    const moving = motion.measure(0, camera, 1 / 60, .008, bodies)
    if (i > 1) {
      assert.ok(Math.abs(moving.open - openShare * .008 * 60) < 1e-9)
      assert.equal(moving.bodies.length, 1)
      const [body] = moving.bodies, roof = new T.Vector3(.4, 1.2, car.position.z + 1)
      const view = roof.clone().applyMatrix4(camera.matrixWorldInverse)
      const local = new T.Vector4(view.x, view.y, view.z, 1).applyMatrix4(body.inside)
      assert.ok(Math.abs(local.x - .4) < 1e-6 && Math.abs(local.z - 1) < 1e-6)
      const was = local.clone().applyMatrix4(body.gone), now = roof.clone().project(camera)
      assert.ok(Math.hypot(was.x / was.w - now.x, was.y / was.w - now.y) < 1e-6)
      assert.ok(travel(new T.Vector3(1.5, 0, car.position.z + 2), camera, moving.past) > .05)
      // Its box holds what is mounted on the roof and leaves the road out.
      const { x, y, z, w } = body.extent
      assert.ok(x > .9 && z > 2.2 && w + y > 2.6 && w - y > 0)
    }
    motion.settle()
  }
})

test('a lens knows where its own car is in the picture, moving or not, and nothing of a car it cannot see', () => {
  const { camera, bodies, car, place, motion } = drive()
  place(0)
  const { own } = motion.measure(0, camera, 0, 0, bodies)
  const middle = new T.Vector3(own.x, own.y, own.z).applyMatrix4(camera.matrixWorld)
  assert.ok(Math.abs(middle.x) < 1e-6 && Math.abs(middle.z) < 1e-6 && middle.y > .6 && middle.y < 1.6)
  assert.ok(own.w > 1 && own.w < 2)
  // The second lens of a split picture belongs to the second car.
  assert.equal(motion.measure(1, camera, 0, 0, bodies).own.w, 0)
  assert.ok(motion.measure(1, camera, 0, 0, [{ root: new T.Group() }, ...bodies]).own.w > 1)
  // From the driver's seat it is round the lens, not in front of it.
  camera.position.copy(car.position).setY(1.1)
  camera.updateMatrixWorld()
  assert.equal(motion.measure(0, camera, 0, 0, bodies).own.w, 0)
  place(0)
  car.visible = false
  assert.equal(motion.measure(0, camera, 0, 0, bodies).own.w, 0)
  assert.equal(motion.measure(0, camera, 0, 0).own.w, 0)
})

test('the length of the blur follows the exposure, not the frame rate', () => {
  const lengths = [30, 60, 120].map(rate => {
    const { camera, bodies, place, motion } = drive()
    for (let i = 0; i < 3; i++) {
      place(-48 / rate * i)
      const moving = motion.measure(0, camera, 1 / rate, .008, bodies)
      if (i === 2) return moving.open / rate
      motion.settle()
    }
  })
  for (const length of lengths) assert.ok(Math.abs(length! - lengths[1]!) < 1e-9)
})

test('a cut, a pause, a hidden lens and a restart leave the picture sharp', () => {
  const { camera, bodies, place, motion } = drive()
  const frame = (z: number, dt = 1 / 60, seconds = .008) => {
    place(z)
    const { open } = motion.measure(0, camera, dt, seconds, bodies)
    motion.settle()
    return open
  }
  frame(0)
  assert.ok(frame(-.8) > 0)
  assert.equal(frame(-1.6, 0), 0, 'paused')
  assert.equal(frame(-2.4, 1 / 60, 0), 0, 'closed shutter')
  assert.ok(frame(-3.2) > 0)
  assert.equal(frame(-60), 0, 'cut')
  assert.ok(frame(-60.8) > 0)
  motion.settle()
  assert.equal(frame(-61.6), 0, 'the lens skipped a frame')
  assert.ok(frame(-62.4) > 0)
  motion.reset()
  assert.equal(frame(-63.2), 0, 'restart')
  // Behind the loading screen every pass runs over a picture at rest.
  const still = motion.still(0, camera, bodies)
  assert.ok(still.open > 0 && !still.bodies.length)
  assert.ok(travel(new T.Vector3(2, 0, -70), camera, still.past) < 1e-9)
})

test('the line between two pictures agrees with the pixels each seat draws', () => {
  const inside = (points: readonly (readonly [number, number])[], x: number, y: number) => {
    let sign = 0
    for (let i = 0; i < points.length; i++) {
      const [ax, ay] = points[i], [bx, by] = points[(i + 1) % points.length]
      const side = Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax))
      if (side && sign && side !== sign) return false
      sign ||= side
    }
    return true
  }
  for (const [w, h] of [[1200, 700], [1201, 721]]) {
    for (const choice of ['side', 'stack'] as const) {
      const line = seam(choice, w, h), [x, y, cols, rows] = halves(choice, w, h, 1)
      for (const px of [.5, w / 2 - 1, Math.ceil(w / 2) - .5, Math.ceil(w / 2) + .5, w - .5]) for (const py of [.5, Math.floor(h / 2) - .5, Math.floor(h / 2) + .5, h - .5]) {
        const second = px > x && px < x + cols && py > y && py < y + rows
        assert.equal(px * line.x + py * line.y + line.z > 0, second, [choice, w, h, px, py].join())
      }
    }
    for (const angle of [-35, -12, 0, 20, 35]) {
      const line = seam('dynamic', w, h, angle), polygon = maskPolygon(w, h, angle)
      for (let i = 0; i < 400; i++) {
        const px = (i * 37 % w) + .5, py = (i * 91 % h) + .5, side = px * line.x + py * line.y + line.z
        if (Math.abs(side) > .01) assert.equal(side > 0, inside(polygon, 2 * px / w - 1, 2 * py / h - 1))
      }
    }
  }
})
