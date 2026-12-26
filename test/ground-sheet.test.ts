import assert from 'node:assert/strict'
import test from 'node:test'
import { corners, laySquare } from '../src/ground-sheet'

/** Lays four squares over a ground and gives the greatest distance between the two. */
function lay(height: (x: number, z: number) => number) {
  const points: [number, number][] = [], index: number[] = [], corner = corners((x, z) => points.push([x, z]))
  for (const z of [-2, 0]) for (const x of [-2, 0]) laySquare(height, x, z, corner, index)
  let off = 0, area = 0
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = index.slice(i, i + 3).map(k => points[k])
    area += ((b[0] - c[0]) * (a[1] - c[1]) - (a[0] - c[0]) * (b[1] - c[1])) / 2
    for (const [u, v] of [[1 / 3, 1 / 3], [.1, .8], [.8, .1], [.1, .1]]) {
      const w = 1 - u - v, at = (f: (p: [number, number]) => number) => w * f(a) + u * f(b) + v * f(c)
      off = Math.max(off, Math.abs(at(([x, z]) => height(x, z)) - height(at(p => p[0]), at(p => p[1]))))
    }
  }
  assert.equal(new Set(points.map(String)).size, points.length, 'a corner is made once')
  return { off, triangles: index.length / 3, corners: points.length, area }
}

/** The ground as the card draws it: flat triangles over squares of this size. */
const ground = (step: number, y: (x: number, z: number) => number) => (x: number, z: number) => {
  const i = Math.floor(x / step), j = Math.floor(z / step), u = x / step - i, v = z / step - j, at = (a: number, b: number) => y((i + a) * step, (j + b) * step)
  return u + v <= 1 ? (1 - u - v) * at(0, 0) + v * at(0, 1) + u * at(1, 0) : (u + v - 1) * at(1, 1) + (1 - u) * at(0, 1) + (1 - v) * at(1, 0)
}
const mound = (x: number, z: number) => .8 * Math.exp(-((x - .7) ** 2 + (z - .4) ** 2)) + .1 * x

test('a sheet lies on the very triangles of the ground, in small parts only where the ground bends', () => {
  for (const step of [.5, 1, 2, 4]) {
    const { off, triangles, corners, area } = lay(ground(step, mound))
    assert.ok(off < 1e-9, step + ' m: ' + off)
    // Whole and the right way up, whatever its parts.
    assert.ok(Math.abs(area - 16) < 1e-9, 'area ' + area)
    if (step >= 2) assert.deepEqual([triangles, corners], [8, 9])
    else assert.ok(triangles > 8 && triangles <= 128)
  }
})
