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
  const time = () => streaks.mesh.material.uniforms.phase.value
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


// The shader's cycle: each streak's offset plus the running phase at its rate.
const cycleOf = (streak: ArrayLike<number>, phase: number) => {
  const raw = streak[2] + phase * streak[3]
  return raw - Math.floor(raw)
}

test('a boost fade or speed change keeps every streak flowing outward', () => {
  const streaks = new SpeedStreaks()
  const cam = lens()
  const { geometry, material } = streaks.mesh
  assert.match(material.vertexShader, /fract\(streak\.z \+ phase \* streak\.w\)/)
  const data = geometry.getAttribute('streak')
  const all = () => Array.from({ length: data.count }, (_, i) =>
    cycleOf([data.getX(i), data.getY(i), data.getZ(i), data.getW(i)], material.uniforms.phase.value))
  // Twenty seconds at a settled boost, then the boost decays as the chase camera lets it.
  let level = .5
  for (let frame = 0; frame < 20 * 60; frame++) streaks.update(cam, level, 1 / 60, true)
  for (let frame = 0; frame < 60; frame++) {
    const before = all()
    level *= Math.exp(-3.9 / 60)
    streaks.update(cam, level, 1 / 60, true)
    all().forEach((after, i) => {
      const step = (after - before[i] + 1) % 1
      assert.ok(step > 0 && step < .05, 'streak ' + i + ' moved ' + step + ' of a cycle')
    })
  }
})

test('each split-screen lens runs its streaks at its own driver\'s level', () => {
  const streaks = new SpeedStreaks()
  const top = lens(), bottom = lens()
  const phase = () => streaks.mesh.material.uniforms.phase.value
  let first = 0, second = 0
  for (let frame = 0; frame < 120; frame++) {
    streaks.update(top, 1, 1 / 60, true, false, 0)
    first = phase()
    streaks.update(bottom, .1, 1 / 60, true, false, 1)
    second = phase()
  }
  assert.ok(Math.abs(first - 2 * 2.5) < 1e-9, String(first))
  assert.ok(Math.abs(second - 2 * 1.06) < 1e-9, String(second))
  streaks.reset()
  streaks.update(bottom, .1, 0, true, false, 1)
  assert.equal(phase(), 0)
})

// A JavaScript transcription of the vertex shader: clip-space corners of one
// instance's quad, so the test can check what the GPU would rasterise.
function corners(streak: ArrayLike<number>, aspect: number, level: number, phase: number) {
  const pixel = [Math.cos(streak[0]), Math.sin(streak[0])]
  let ndc = [pixel[0] / aspect, pixel[1]]
  const chebyshev = Math.max(Math.abs(ndc[0]), Math.abs(ndc[1]))
  ndc = [ndc[0] / chebyshev, ndc[1] / chebyshev]
  const cycle = cycleOf(streak, phase)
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
  for (const aspect of [9 / 16, 4 / 3, 21 / 9]) for (const level of [.3, 1]) for (const phase of [0, 1.7, 9.4]) {
    for (let i = 0; i < streak.count; i++) {
      const at = corners([streak.getX(i), streak.getY(i), streak.getZ(i), streak.getW(i)], aspect, level, phase)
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

// Test 18: a split region's view offset moves the clip space; the frame
// uniform maps the streaks' design frame back into the drawn box.
test('18: the frame uniform is the identity by default and maps the unit square into the design frame', async () => {
  const { region, clipFrame } = await import('../src/split-layout')
  const streaks = new SpeedStreaks()
  const cam = lens()
  const uniforms = streaks.mesh.material.uniforms
  streaks.update(cam, 1, 1 / 60, true)
  assert.deepEqual(uniforms.frame.value.toArray(), [1, 1, 0, 0])
  const r = region(1920, 1080, 30, 1, 0)
  const frame = clipFrame(r)
  streaks.update(cam, 1, 1 / 60, true, false, 0, frame)
  assert.deepEqual(uniforms.frame.value.toArray(), frame)
  // The design frame's corners, in the box's clip space, land on the frame's pixels.
  const [x, y, w, h] = r.box
  for (const [u, v] of [[-1, -1], [1, 1], [-1, 1]]) {
    const px = x + (u * frame[0] + frame[2] + 1) * w / 2, py = y + (v * frame[1] + frame[3] + 1) * h / 2
    assert.ok(Math.abs(px - (r.anchor[0] + u * r.frame[0] / 2)) < 1e-6)
    assert.ok(Math.abs(py - (r.anchor[1] + v * r.frame[1] / 2)) < 1e-6)
  }
  streaks.update(cam, 1, 1 / 60, true)
  assert.deepEqual(uniforms.frame.value.toArray(), [1, 1, 0, 0])
})
