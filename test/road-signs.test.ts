import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { SRGBColorSpace } from 'three'
import { brakingFaces, chevronFace } from '../src/road-signs'
import { brakingDistances } from '../src/descent-props'

// Record the sign shapes in texture coordinates, including the stretch
// that maps a square stage panel onto the existing wide texture slot.
function print(t: TestContext, painter: () => ReturnType<typeof chevronFace>) {
  const shapes: { color: string, points: number[][] }[] = []
  const text: { label: string, y: number }[] = []
  let points: number[][] = [], sx = 1, dy = 0
  function point(x: number, y: number) { points.push([sx*x, y+dy]) }
  const ctx = {
    fillStyle: '',
    scale(x: number) { sx *= x },
    translate(_x: number, y: number) { dy += y },
    createRadialGradient() { return { addColorStop() {} } },
    beginPath() { points = [] },
    moveTo: point, lineTo: point,
    closePath() {}, fillRect() {}, strokeRect() {}, arc() {},
    fill() { if (points.length) shapes.push({ color: this.fillStyle, points }) },
    fillText(label: string, _x: number, y: number) { text.push({ label, y: y + dy }) },
  }
  Object.assign(globalThis, { document: { createElement: () => ({ getContext: () => ctx }) } })
  t.after(() => { Reflect.deleteProperty(globalThis, 'document') })
  const map = painter()
  assert.equal(map.image.width, 512)
  assert.equal(map.colorSpace, SRGBColorSpace)
  assert.equal(map.anisotropy, 4)
  return { shapes, text, height: map.image.height }
}

test('circuit triples and the square stage arrow face right before the turn rotation', t => {
  for (const stage of [false,true]) {
    const { shapes, height } = print(t, stage ? () => chevronFace(true) : chevronFace)
    assert.equal(height, 256)
    const arrows = shapes.filter(s => s.color === (stage ? '#ffbf19' : '#ff5317'))
    assert.equal(arrows.length, stage ? 1 : 3)
    for (const { points } of arrows) {
      const tip = points.reduce((a,b) => a[0] > b[0] ? a : b)
      assert.equal(tip[1], 128)
      assert.ok(tip[0] <= 512 && (!stage || tip[0] > 450))
    }
  }
})

test('braking atlas matches the distance order and tally marks used by the road', t => {
  const { shapes, text, height } = print(t, brakingFaces)
  assert.equal(height, 256 * brakingDistances.length)
  assert.deepEqual(text.map(entry => Number(entry.label)), brakingDistances)
  for (const [row, { y }] of text.entries()) {
    assert.equal(Math.floor(y / 256), row)
    const ticks = shapes.filter(s => s.color === '#07121f' && Math.floor(s.points[0][1] / 256) === row)
    assert.equal(ticks.length, brakingDistances[row] / 50)
  }
})
