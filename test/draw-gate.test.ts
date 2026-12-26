import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { DrawGate, drawInSlices } from '../src/draw-gate'
import { warmScene } from '../src/warm-scene'

// A driver that needs a while for the first draw of every program, and tells
// the time only when it is asked something.
class Driver {
  readonly CURRENT_PROGRAM = 1
  readonly DRAW_FRAMEBUFFER_BINDING = 2
  readonly READ_FRAMEBUFFER = 3
  readonly DRAW_FRAMEBUFFER = 4
  readonly FRAMEBUFFER = 5
  clock = 0
  owed = 0
  asked = 0
  program: string | null = null
  target: string | null = null
  readonly built = new Set<string>()
  readonly made: string[] = []
  readonly batches = new class { constructor(readonly gl: Driver) {} multiDrawElementsWEBGL() { this.gl.draw() } }(this)
  constructor(readonly cost: (program: string) => number) {}
  getParameter(name: number) { return name === this.CURRENT_PROGRAM ? this.program : this.target }
  getExtension(name: string) { return name === 'WEBGL_multi_draw' ? this.batches : null }
  getError() { this.asked++; this.clock += this.owed; this.owed = 0; return 0 }
  useProgram(p: string | null) { this.program = p }
  bindFramebuffer(kind: number, t: string | null) { if (kind !== this.READ_FRAMEBUFFER) this.target = t }
  drawElements() { this.draw() }
  drawArrays() { this.draw() }
  drawArraysInstanced() { this.draw() }
  drawElementsInstanced() { this.draw() }
  draw() {
    this.made.push(this.target + ':' + this.program)
    if (!this.built.has(this.program!)) this.owed += this.cost(this.program!)
    this.built.add(this.program!)
  }
}
const programs = Array.from({ length: 40 }, (_, i) => 'p' + i)

/** One render: a shadow map, a map that is painted once, and the scene in its picture. */
function world(gl: Driver, gate?: DrawGate, painted = { once: false }) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, 'picture')
  gate?.enter()
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, 'shadow')
  gl.useProgram('depth')
  gl.drawElements()
  if (!painted.once) {
    painted.once = true
    gl.bindFramebuffer(gl.FRAMEBUFFER, 'map')
    gl.useProgram('paint')
    gl.drawArrays()
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, 'picture')
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, 'other')
  for (const [i, p] of programs.entries()) {
    gl.useProgram(p)
    if (i % 3) gl.drawElements()
    else gl.batches.multiDrawElementsWEBGL()
  }
  gate?.leave()
  gl.bindFramebuffer(gl.FRAMEBUFFER, 'glow')
  gl.useProgram('glow')
  gl.drawArrays()
}
const cast = (gl: Driver) => gl as unknown as WebGL2RenderingContext

test('the first evening is drawn in slices, and every program is drawn once', async () => {
  const gl = new Driver(p => p.startsWith('p') ? 100 : 5), gate = new DrawGate(cast(gl), 250, () => gl.clock), painted = { once: false }
  let breaths = 0, longest = 0, from = 0
  await drawInSlices(gate, () => world(gl, gate, painted), () => true, async () => {
    breaths++
    longest = Math.max(longest, gl.clock - from)
    from = gl.clock
  })
  const picture = gl.made.filter(m => m.startsWith('picture:'))
  assert.deepEqual([...picture].sort(), programs.map(p => 'picture:' + p).sort(), 'each program once, in the picture it is warmed for')
  assert.ok(breaths >= 12 && breaths <= 16, breaths + ' breaths')
  assert.ok(longest <= 400, 'the longest slice took ' + longest)
  // What the frame needs besides is never left out.
  assert.equal(gl.made.filter(m => m === 'map:paint').length, 1)
  assert.equal(gl.made.filter(m => m === 'shadow:depth').length, breaths + 1)
  assert.equal(gl.made.filter(m => m === 'glow:glow').length, breaths + 1)
  // The context is as it was.
  for (const name of ['useProgram', 'bindFramebuffer', 'drawArrays', 'drawElements']) assert.ok(!Object.hasOwn(gl, name), name)
  assert.ok(!Object.hasOwn(gl.batches, 'multiDrawElementsWEBGL'))
  const before = gl.made.length
  world(gl, undefined, painted)
  assert.equal(gl.made.length - before, 42)
})

test('every other evening it is one slice, and the driver is hardly asked', async () => {
  const gl = new Driver(() => .2), gate = new DrawGate(cast(gl), 250, () => gl.clock)
  let breaths = 0
  await drawInSlices(gate, () => world(gl, gate), () => true, async () => { breaths++ })
  assert.equal(breaths, 0)
  assert.ok(gl.asked <= 13, gl.asked + ' questions for 40 draws')
})

test('slow draws after a run of quick ones do not hide in one long wait', async () => {
  // Another course on the same evening: cars and effects are known, the valley is not.
  const gl = new Driver(p => p.startsWith('p') && +p.slice(1) >= 20 ? 90 : .2), gate = new DrawGate(cast(gl), 250, () => gl.clock)
  let longest = 0, from = 0
  await drawInSlices(gate, () => world(gl, gate), () => true, async () => { longest = Math.max(longest, gl.clock - from); from = gl.clock })
  assert.ok(longest > 250 && longest <= 250 + 8 * 90 + 10, 'the longest slice takes ' + longest.toFixed(0) + ' ms')
})

test('what finishes a picture is drawn once, with the first world that has nothing left out', async () => {
  const slow = new Driver(() => 90), gate = new DrawGate(cast(slow), 250, () => slow.clock), told: boolean[] = []
  await drawInSlices(gate, () => { world(slow, gate); told.push(gate.whole()) }, () => true, async () => {})
  assert.ok(told.length > 3, told.length + ' slices')
  assert.deepEqual(told, told.map((_, i) => i === told.length - 1))
  // Whatever else needs a slice after it does not bring it back.
  assert.equal(gate.whole(), false)
})

test('a slice always brings something new, and whoever leaves is not held', async () => {
  const slow = new Driver(() => 9000), gate = new DrawGate(cast(slow), 250, () => slow.clock)
  let left = 5
  await drawInSlices(gate, () => world(slow, gate), () => left > 0, async () => { left-- })
  assert.equal(slow.made.filter(m => m.startsWith('picture:')).length, 5)
  // A draw that fails leaves no trace on the context either.
  const broken = new Driver(() => 0), other = new DrawGate(cast(broken))
  await assert.rejects(drawInSlices(other, () => { throw Error('lost context') }, () => true), /lost context/)
  assert.ok(!Object.hasOwn(broken, 'drawElements'))
})

test('the gate stands only round the scene as it draws itself', () => {
  const scene = new T.Scene(), calls: string[] = []
  const gate = { enter() { calls.push('enter') }, leave() { calls.push('leave') } } as unknown as DrawGate
  type Hook = () => void
  warmScene(scene, () => {
    calls.push('road')
    ;(scene.onBeforeRender as unknown as Hook)()
    calls.push('scene')
    ;(scene.onAfterRender as unknown as Hook)()
    calls.push('glow')
  }, gate)
  assert.deepEqual(calls, ['road', 'enter', 'scene', 'leave', 'glow'])
})
