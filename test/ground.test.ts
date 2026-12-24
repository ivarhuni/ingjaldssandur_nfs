import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { RoadMemory, memoryHalf } from '../src/ground/memory'
import { roadSpine } from '../src/ground/spine'
import { looseStones } from '../src/ground/stones'
import { carved, carvedBy } from '../src/ground/valley-relief'
import { landReady } from '../src/ground/land'
import { tracks, makeTrackFrame } from '../src/tracks'
import type { Racer } from '../src/types'

const track = tracks.find(t => t.id === 'brekka')!
const car = (distance: number, lateral = 0, more: Partial<Racer> = {}) => ({distance, lateral, yaw: 0, brake: 0, car: {id: 'cx30'}, ...more}) as unknown as Racer

/** Notes every draw: how many wheel quads, and whether the picture was wiped or faded. */
function plotter() {
  const draws: {quads: number, faded: boolean}[] = []
  let wiped = 0
  const renderer = {
    autoClear: true, getRenderTarget: () => null, setRenderTarget() {}, clear() { wiped++ },
    getClearColor: (c: T.Color) => c, getClearAlpha: () => 0, setClearColor() {},
    render(scene: T.Scene) { const [fade, tracks] = scene.children as T.Mesh[]; draws.push({quads: tracks.visible ? tracks.geometry.drawRange.count / 6 : 0, faded: fade.visible}) },
  } as unknown as T.WebGLRenderer
  return {renderer, draws, wipes: () => wiped, quads: () => draws.reduce((n, d) => n + d.quads, 0)}
}

test('a stationary grid warms tyre prints and fading once, before the initial wipe', () => {
  const memory = new RoadMemory(track), {renderer, draws, wipes} = plotter()
  const mine = car(20)
  memory.mark(renderer, [mine], 0)
  assert.deepEqual(draws, [{quads: 1, faded: true}])
  assert.equal(memory.target.scissorTest, false)
  assert.deepEqual(memory.target.scissor.toArray(), [0, 0, memory.target.width, memory.target.height])
  assert.equal(wipes(), 1)
  assert.equal(renderer.autoClear, true)
  memory.reset()
  memory.mark(renderer, [mine], 0)
  assert.equal(draws.length, 1)
  assert.equal(wipes(), 2)
  mine.distance++
  memory.mark(renderer, [mine], 1 / 60)
  assert.equal(draws.at(-1)?.quads, 4)
  memory.dispose()
})

test('a car leaves four tracks, and only where it drove', () => {
  const memory = new RoadMemory(track), {renderer, quads} = plotter()
  const mine = car(100)
  memory.mark(renderer, [mine], 1 / 60)
  assert.equal(quads(), 0, 'nothing before it has moved')
  mine.distance = 101
  memory.mark(renderer, [mine], 1 / 60)
  assert.equal(quads(), 4)
  memory.mark(renderer, [mine], 1 / 60)
  assert.equal(quads(), 4, 'a standing car presses no second print')
  mine.distance = 160
  memory.mark(renderer, [mine], 1 / 60)
  assert.equal(quads(), 4, 'a car that was put somewhere else draws no line there')
  mine.distance = 161; mine.lateral = memoryHalf + 3
  memory.mark(renderer, [mine], 1 / 60)
  assert.equal(quads(), 4, 'off the picture')
})

test('a restart wipes the road, and marks fade in about a minute', () => {
  const memory = new RoadMemory(track), {renderer, draws, wipes} = plotter()
  memory.mark(renderer, [car(10)], 1 / 60)
  assert.equal(wipes(), 1)
  memory.mark(renderer, [car(11)], 1 / 60)
  assert.equal(wipes(), 1)
  memory.reset()
  memory.mark(renderer, [car(10)], 1 / 60)
  assert.equal(wipes(), 2)
  draws.length = 0
  for (let i = 0; i < 60 * 75; i++) memory.mark(renderer, [], 1 / 60)
  // 32 bands of the lap, one grey level at a time: about 255 sweeps.
  const sweeps = draws.filter(d => d.faded).length
  assert.ok(sweeps > 2500 && sweeps < 9000, 'fading draws ' + sweeps)
})

test('the spine finds the road again', () => {
  const spine = roadSpine(track), frame = makeTrackFrame(), data = spine.map.image.data as Float32Array
  for (const d of [0, 333, 1700, track.length - 5]) {
    const {position} = track.at(d, frame), found = spine.nearest(position.x, position.z)
    assert.ok(Math.abs(found.distance - d) < 2.1 || Math.abs(Math.abs(found.distance - d) - track.length) < 2.1, d + ' found at ' + found.distance)
    assert.ok(found.away < 1.2)
  }
  const i = Math.round(700 / track.length * spine.count), {position, right} = track.at(track.length * i / spine.count, frame)
  assert.ok(Math.hypot(data[4 * i] - position.x, data[4 * i + 2] - position.z) < .01)
  const a = data[4 * i + 3]
  assert.ok(Math.hypot(Math.cos(a) - right.x, -Math.sin(a) - right.z) < .01, 'the heading turns back into the side vector')
})

test('stones keep to the road of the lens and stay out of small pictures', () => {
  const stones = looseStones(track), geometry = stones.geometry as T.InstancedBufferGeometry, lens = new T.PerspectiveCamera(), all = geometry.instanceCount
  assert.ok(all > 10000)
  const draw = (width: number) => stones.onBeforeRender({getRenderTarget: () => ({width})} as unknown as T.WebGLRenderer, new T.Scene(), lens, geometry, stones.material as T.Material, new T.Group())
  draw(256)
  assert.equal(geometry.instanceCount, 0)
  draw(3024)
  assert.equal(geometry.instanceCount, all)
})

test('without its files the valley is the surveyed one', () => {
  assert.equal(carved(), false)
  assert.equal(carvedBy(300, 900), 0)
  assert.equal(landReady(), false)
})
