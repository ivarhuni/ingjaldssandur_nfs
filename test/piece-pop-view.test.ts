// What the chase camera sees of a pop (Fable review of K6, ask 2): at every
// speed and line, Motion on or off, and with a second human-driven car
// bursting the row just ahead, no shard covers a tenth of the player's car
// and none passes through the lens. Pure node: the shards are rasterised
// at a low resolution over the car's box on screen only.
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { popKit } from '../src/piece-pop'
import { makePopArt } from '../src/piece-pop-art'
import type { ArtContext, PieceArt, PieceSpec } from '../src/set-piece'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import type { Track } from '../src/types'

const day: ArtContext = {light: 'day', winter: false, prizes: 'all'}
const width = 192, height = 108
// The chase camera (src/chase.ts at rest): metres behind and above the car.
const back = 6.55, above = 2.68, near = .15
// The car's box: half its width, its height and half its length.
const car = {half: .95, height: 1.45, length: 2.2}
type Driver = {distance: number, lateral: number, speed: number}
const scene = (time: number, racers: Driver[], player = racers[0]) =>
  ({time, racers, player}) as unknown as Parameters<PieceArt['update']>[1]

interface Seen { hidden: number, crossing: number, frames: number }

// Drives the player, and the leader when there is one, through the piece at
// a steady speed, 60 frames a second, and measures every frame with shards.
interface Piece { track: Track, spec: PieceSpec, art: PieceArt & {flying(): number}, loose: number[] }

// One piece's art, and the triangles of the boxes that rest collapsed: the
// shards and the outlines.
function prepare(track: Track, spec: PieceSpec): Piece {
  const art = makePopArt(track, [spec], day), geometry = art.meshes[0].geometry
  const points = geometry.getAttribute('position').array as Float32Array, index = geometry.index!.array
  const loose: number[] = []
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3
    if (points[a] === points[b] && points[a] === points[c] && points[a + 1] === points[b + 1] && points[a + 2] === points[c + 2]) loose.push(t)
  }
  return {track, spec, art, loose}
}

function watch({track, spec, art, loose}: Piece, speed: number, lateral: number, motion: boolean, lead?: {gap: number, lateral: number}): Seen {
  art.reset()
  const geometry = (art as unknown as {meshes: T.Mesh[]}).meshes[0].geometry
  const index = geometry.index!.array, points = geometry.getAttribute('position').array as Float32Array
  const player: Driver = {distance: spec.start - 40, lateral, speed}
  const racers = [player]
  if (lead) racers.unshift({distance: player.distance + lead.gap * speed, lateral: lead.lateral, speed})
  const camera = new T.PerspectiveCamera(59, 16 / 9, .1, 2000), frame = makeTrackFrame()
  const here = new T.Vector3(), aim = new T.Vector3(), v = new T.Vector3()
  const depth = new Float32Array(width * height), screen = [0, 0, 0, 0, 0, 0], view = [0, 0, 0]
  const seen: Seen = {hidden: 0, crossing: 0, frames: 0}
  let time = 5
  while (player.distance < spec.start + spec.span + 60) {
    time += 1 / 60
    for (const r of racers) r.distance += r.speed / 60
    // The leader is the split screen's second seat: its view passes no time.
    if (lead) art.update(0, scene(time, racers, racers[0]), motion)
    art.update(1 / 60, scene(time, racers, player), motion)
    if (!art.flying()) continue
    seen.frames++
    track.at(player.distance, frame)
    here.copy(frame.position).addScaledVector(frame.right, lateral)
    camera.position.copy(here).addScaledVector(frame.forward, -back)
    camera.position.y += above
    camera.lookAt(aim.copy(here).addScaledVector(frame.forward, 12))
    camera.updateMatrixWorld()
    // The car's box on screen.
    let x0 = width, x1 = 0, y0 = height, y1 = 0
    for (const sx of [-car.half, car.half]) for (const sy of [0, car.height]) for (const sz of [-car.length, car.length]) {
      v.copy(here).addScaledVector(frame.right, sx).addScaledVector(frame.forward, sz)
      v.y = here.y + sy
      v.project(camera)
      x0 = Math.min(x0, (v.x * .5 + .5) * width); x1 = Math.max(x1, (v.x * .5 + .5) * width)
      y0 = Math.min(y0, (.5 - v.y * .5) * height); y1 = Math.max(y1, (.5 - v.y * .5) * height)
    }
    const bx0 = Math.max(0, Math.floor(x0)), bx1 = Math.min(width - 1, Math.ceil(x1))
    const by0 = Math.max(0, Math.floor(y0)), by1 = Math.min(height - 1, Math.ceil(y1))
    for (let y = by0; y <= by1; y++) depth.fill(Infinity, y * width + bx0, y * width + bx1 + 1)
    for (const t of loose) {
      let ahead = 0, behind = 0, collapsed = true
      for (let k = 0; k < 3; k++) {
        const p = index[t + k] * 3
        if (k && (points[p] !== screen[0] || points[p + 1] !== screen[1] || points[p + 2] !== screen[2])) collapsed = false
        if (!k) { screen[0] = points[p]; screen[1] = points[p + 1]; screen[2] = points[p + 2] }
      }
      if (collapsed) continue
      const xs = [0, 0, 0], ys = [0, 0, 0]
      for (let k = 0; k < 3; k++) {
        const p = index[t + k] * 3
        v.set(points[p], points[p + 1], points[p + 2]).applyMatrix4(camera.matrixWorldInverse)
        view[k] = -v.z
        if (-v.z > near) ahead++
        else behind++
        v.applyMatrix4(camera.projectionMatrix)
        xs[k] = (v.x * .5 + .5) * width
        ys[k] = (.5 - v.y * .5) * height
      }
      if (ahead && behind) { seen.crossing++; continue }
      if (!ahead) continue
      // The car is hidden where a shard is nearer than a metre past its middle.
      const nearest = Math.min(view[0], view[1], view[2])
      if (nearest > back + 1) continue
      const area = (xs[1] - xs[0]) * (ys[2] - ys[0]) - (ys[1] - ys[0]) * (xs[2] - xs[0])
      if (Math.abs(area) < 1e-9) continue
      const tx0 = Math.max(bx0, Math.floor(Math.min(...xs))), tx1 = Math.min(bx1, Math.ceil(Math.max(...xs)))
      const ty0 = Math.max(by0, Math.floor(Math.min(...ys))), ty1 = Math.min(by1, Math.ceil(Math.max(...ys)))
      for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) {
        const px = x + .5, py = y + .5
        const w0 = ((xs[2] - xs[1]) * (py - ys[1]) - (ys[2] - ys[1]) * (px - xs[1])) / area
        const w1 = ((xs[0] - xs[2]) * (py - ys[2]) - (ys[0] - ys[2]) * (px - xs[2])) / area
        if (w0 < 0 || w1 < 0 || w0 + w1 > 1) continue
        depth[y * width + x] = Math.min(depth[y * width + x], nearest)
      }
    }
    let covered = 0, pixels = 0
    for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) { pixels++; if (depth[y * width + x] < Infinity) covered++ }
    if (pixels) seen.hidden = Math.max(seen.hidden, covered / pixels)
  }
  return seen
}

const circuit = (id: string) => racingTracks.find(t => t.id === id)!
const pieces = popKit.samples.map(({track, spec}) => prepare(circuit(track), spec))

test('no shard hides a tenth of the player\'s car or crosses the lens, at any speed, line or Motion setting', () => {
  const worst: string[] = []
  for (const piece of pieces) for (const speed of [28, 40, 50, 60]) for (const lateral of [0, 1, -1]) for (const motion of [true, false]) {
    const seen = watch(piece, speed, lateral, motion), {spec} = piece
    assert.ok(seen.frames > 0, spec.id + ' bursts at ' + speed + ' m/s')
    if (seen.hidden >= .1 || seen.crossing) worst.push(spec.id + ' ' + speed + ' m/s lateral ' + lateral + ' motion ' + motion + ': ' +
      Math.round(seen.hidden * 100) + '% hidden, ' + seen.crossing + ' crossing')
  }
  assert.deepEqual(worst, [])
})

test('a second human-driven car bursting the row 0.2 to 1.5 s ahead throws nothing over the player\'s car or through the lens', () => {
  const worst: string[] = []
  for (const piece of pieces) for (const speed of [28, 40, 50, 60]) for (const gap of [.2, .8, 1.5])
    for (const lateral of [0, 1, -1]) for (const motion of [true, false]) {
      const seen = watch(piece, speed, lateral, motion, {gap, lateral: 0}), {spec} = piece
      assert.ok(seen.frames > 0, spec.id)
      if (seen.hidden >= .1 || seen.crossing) worst.push(spec.id + ' ' + speed + ' m/s gap ' + gap + ' s lateral ' + lateral + ' motion ' + motion + ': ' +
        Math.round(seen.hidden * 100) + '% hidden, ' + seen.crossing + ' crossing')
    }
  assert.deepEqual(worst, [])
})
