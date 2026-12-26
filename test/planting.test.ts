import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { Beds, each, Seats, send } from '../src/planting'

/** What a graphics card holds of a list. */
function card(list: T.InstancedBufferAttribute) {
  const holds = new Float32Array(list.array.length)
  let version = 0
  return {
    holds,
    /** A picture that shows the list. Returns the numbers it had to send. */
    draw() {
      if (version === list.version) return 0
      version = list.version
      let sent = 0
      for (const { start, count } of list.updateRanges) {
        holds.set(list.array.slice(start, start + count) as Float32Array, start)
        sent += count
      }
      list.clearUpdateRanges()
      return sent
    },
  }
}
const square = (first: number, plants: number) => Float32Array.from({ length: plants * each }, (_, i) => first + i)

test('plants that stand where they stood are not sent again', () => {
  const list = new T.InstancedBufferAttribute(new Float32Array(40 * each), each), seats = new Seats(list), gpu = card(list)
  const a = square(0, 3), b = square(100, 2), c = square(200, 4)
  const picture = (...squares: (readonly [Float32Array, number])[]) => { seats.begin(); for (const [s, guests] of squares) seats.add(s, guests); seats.end(); return gpu.draw() }
  assert.equal(picture([a, 0], [b, 0], [c, 0]), 9 * each)
  assert.equal(picture([a, 0], [b, 0], [c, 0]), 0)
  assert.equal(picture([a, 0], [b, 2], [c, 0]), 6 * each, 'a car comes near the second square')
  assert.equal(gpu.holds[3 * each + 2], 104)
  assert.equal(picture([a, 0], [b, 2]), 0, 'the last one leaves the picture')
  assert.equal(seats.count, 5)
  assert.equal(picture([a, 0], [b, 2], [c, 0]), 0, 'and comes back')
  assert.equal(picture([b, 0], [c, 0]), 6 * each)
  assert.deepEqual(gpu.holds.slice(0, 6 * each), Float32Array.from([...b, ...c]))
})

test('the card holds the plants of the picture, whatever came and went and was not drawn', () => {
  const list = new T.InstancedBufferAttribute(new Float32Array(30 * each), each), seats = new Seats(list), gpu = card(list)
  const squares = Array.from({ length: 12 }, (_, i) => square(1000 * (i + 1), 1 + i % 5))
  let seed = 7
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  const guests = squares.map(() => 0)
  let sent = 0, all = 0
  for (let n = 0; n < 4000; n++) {
    if (random() < .2) guests[Math.floor(random() * 12)] = Math.floor(random() * 3)
    const out = random() < .5 ? -1 : Math.floor(random() * 12), want: number[] = []
    seats.begin()
    for (const [i, s] of squares.entries()) if (i !== out) {
      seats.add(s, guests[i])
      for (let k = 0; k < s.length; k++) want.push(s[k] + (k % each === 2 ? guests[i] : 0))
    }
    seats.end()
    want.length = Math.min(want.length, 30 * each)
    assert.equal(seats.count, want.length / each)
    // Now and then a picture leaves them out.
    if (random() < .3) continue
    sent += gpu.draw()
    all += want.length
    assert.deepEqual([...gpu.holds.subarray(0, want.length)], want)
  }
  assert.ok(sent < all * .7, sent + ' of ' + all)
})

test('two changes before a picture are sent as one', () => {
  const list = new T.InstancedBufferAttribute(new Float32Array(40), 1)
  send(list, 20, 24)
  send(list, 4, 8)
  assert.deepEqual(list.updateRanges, [{ start: 4, count: 20 }])
})

test('squares are kept while a lens is near, and only those far from every lens are forgotten', () => {
  const squares = [{ i: 0, j: 0 }, { i: 1, j: 0 }, { i: -1, j: 0 }, { i: 0, j: 1 }, { i: 0, j: -1 }], beds = new Beds(10, squares, 40, () => 99)
  const first = beds.round(5, 5)
  assert.deepEqual(first.map(b => [b.i, b.j]), squares.map(s => [s.i, s.j]))
  assert.equal(beds.at(12, 3), first[1])
  first[1].plants = []
  first[0].plants = [{ kind: 0, seats: square(0, 1) }]
  const own = first[0]
  // Two lenses share the squares, and neither makes the other look again.
  const second = beds.round(505, 5)
  assert.equal(beds.round(5, 5), first)
  assert.equal(beds.round(505, 5), second)
  for (let x = 15; x < 400; x += 10) { beds.round(x, 5); beds.round(505, 5) }
  assert.ok(beds.size < 60)
  assert.equal(beds.round(505, 5), second)
  assert.equal(beds.at(505, 5), second[0], 'the other player still stands there')
  assert.equal(beds.at(5, 5), undefined)
  assert.notEqual(beds.round(5, 5)[0], own)
  beds.clear()
  assert.equal(beds.size, 0)
  assert.equal(beds.round(5, 5).length, 5)
})

test('a square where nothing grows is left out as soon as the lens has moved on', () => {
  const beds = new Beds(10, [{ i: 0, j: 0 }, { i: 1, j: 0 }], 40, () => 99)
  beds.round(5, 5)[1].plants = []
  assert.deepEqual(beds.round(15, 5).map(b => b.i), [2])
})
