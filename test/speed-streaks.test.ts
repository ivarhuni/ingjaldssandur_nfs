import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { SpeedStreaks, streakColour } from '../src/speed-streaks'

const lens = () => new T.PerspectiveCamera(59, 16 / 9, .11, 6500)

test('level 0, Motion off and replays draw nothing', () => {
  const streaks = new SpeedStreaks()
  const cam = lens()
  streaks.update(cam, 0, 1 / 60, true)
  assert.equal(streaks.drawn, 0)
  assert.equal(streaks.mesh.visible, false)
  streaks.update(cam, 1, 1 / 60, false)
  assert.equal(streaks.drawn, 0)
  streaks.update(cam, .5, 1 / 60, true)
  assert.equal(streaks.drawn, 32)
  streaks.update(cam, 1, 1 / 60, true)
  assert.equal(streaks.drawn, 64)
  streaks.hide()
  assert.equal(streaks.drawn, 0)
})

test('a warm-up draw links the program without showing a streak', () => {
  const streaks = new SpeedStreaks()
  const cam = lens()
  streaks.update(cam, 0, 0, true, true)
  assert.equal(streaks.drawn, 1)
  streaks.mesh.onBeforeRender(undefined as never, undefined as never, cam, undefined as never,
    streaks.mesh.material, undefined as never)
  assert.equal(streaks.mesh.material.uniforms.level.value, 0)
})

test('only the lens the streaks were placed for sees them', () => {
  const streaks = new SpeedStreaks()
  const cam = lens(), mirror = lens()
  streaks.update(cam, .8, 1 / 60, true)
  const level = () => streaks.mesh.material.uniforms.level.value
  streaks.mesh.onBeforeRender(undefined as never, undefined as never, mirror, undefined as never, streaks.mesh.material, undefined as never)
  assert.equal(level(), 0)
  streaks.mesh.onBeforeRender(undefined as never, undefined as never, cam, undefined as never, streaks.mesh.material, undefined as never)
  assert.equal(level(), .8)
})

test('the clock follows render time, so pause freezes the pattern', () => {
  const streaks = new SpeedStreaks()
  const cam = lens()
  const time = () => streaks.mesh.material.uniforms.time.value
  streaks.update(cam, 1, 1 / 60, true)
  const t = time()
  streaks.update(cam, 1, 0, true)
  assert.equal(time(), t)
  streaks.reset()
  assert.equal(time(), 0)
  assert.equal(streaks.drawn, 0)
})

test('the streak colour stays clear of boost cyan and the prize gold', () => {
  const hsl = { h: 0, s: 0, l: 0 }
  streakColour.getHSL(hsl)
  assert.ok(hsl.s > 0 && hsl.l > .9, 'a pale near-white')
  for (const hex of [0x78eaff, 0x80fcff, 0xffc61a]) {
    const other = new T.Color(hex)
    const distance = Math.hypot(streakColour.r - other.r, streakColour.g - other.g, streakColour.b - other.b)
    assert.ok(distance > .45, hex.toString(16) + ' ' + distance)
  }
})

test('every streak stays outside the central third of the frame and out of the lower wedge', () => {
  const streaks = new SpeedStreaks()
  const data = streaks.mesh.geometry.getAttribute('streak')
  for (const aspect of [4 / 3, 16 / 9, 21 / 9, .8]) for (let i = 0; i < data.count; i++) {
    const angle = data.getX(i)
    // The shader's nearest point: the Chebyshev radius at its inner end.
    const x = Math.cos(angle) / aspect, y = Math.sin(angle)
    const scale = .42 / Math.max(Math.abs(x), Math.abs(y))
    assert.ok(Math.max(Math.abs(x * scale), Math.abs(y * scale)) > 1 / 3)
    assert.ok(Math.sin(angle) > -Math.sin(Math.PI * .3), 'clear of the car below the vanishing point')
  }
})


// A JavaScript transcription of the vertex shader: clip-space corners of one
// instance's quad, so the test can check what the GPU would rasterise.
function corners(streak: ArrayLike<number>, aspect: number, level: number, time: number) {
  const pixel = [Math.cos(streak[0]), Math.sin(streak[0])]
  let ndc = [pixel[0] / aspect, pixel[1]]
  const chebyshev = Math.max(Math.abs(ndc[0]), Math.abs(ndc[1]))
  ndc = [ndc[0] / chebyshev, ndc[1] / chebyshev]
  const raw = streak[2] + time * streak[3] * (.9 + 1.6 * level)
  const cycle = raw - Math.floor(raw)
  const near = .42 + .2 * streak[1] + .9 * cycle
  const far = near + (.05 + .2 * level) * (.6 + .8 * cycle)
  const side = [-pixel[1] / aspect, pixel[0]]
  const length = Math.hypot(side[0], side[1])
  const width = .0024 + .0036 * level
  const across = [side[0] / length * width, side[1] / length * width]
  return (x: number, y: number) => {
    const t = y * .5 + .5, radius = near + (far - near) * t
    return [ndc[0] * radius + across[0] * x, ndc[1] * radius + across[1] * x]
  }
}

test('every streak triangle faces the lens, so the culled side never hides one', () => {
  const streaks = new SpeedStreaks()
  const { geometry, material } = streaks.mesh
  const position = geometry.getAttribute('position')
  const streak = geometry.getAttribute('streak')
  const index = geometry.getIndex()!
  let checked = 0
  for (const aspect of [9 / 16, 4 / 3, 21 / 9]) for (const level of [.3, 1]) for (const time of [0, 1.7, 9.4]) {
    for (let i = 0; i < streak.count; i++) {
      const at = corners([streak.getX(i), streak.getY(i), streak.getZ(i), streak.getW(i)], aspect, level, time)
      for (let t = 0; t < index.count; t += 3) {
        const [a, b, c] = [0, 1, 2].map(k => at(position.getX(index.getX(t + k)), position.getY(index.getX(t + k))))
        // Positive signed area is counter-clockwise on screen: three's front face.
        const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        assert.ok(area > 0, `streak ${i} triangle ${t / 3} is culled`)
        checked++
      }
    }
  }
  assert.equal(checked, 3 * 2 * 3 * 64 * 2)
  assert.equal(material.side, T.FrontSide)
})
