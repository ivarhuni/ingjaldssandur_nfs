import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import type { BufferGeometry, WebGLRenderer } from 'three'
import { asGeometry, clearFarms, deliverFarms, farmFiles, farmSheet, hasFarmModel } from '../src/farm-models'
import { flatFromFirstCorner } from '../src/first-corner'
import { clearToys, deliverToys, toyModel } from '../src/toy-models'
import { raceStunts } from '../src/race-stunts'
import { racingTracks } from '../src/tracks'
import { buildRamp, rampStyles } from '../src/yard-ramp'

const bytesOf = (file: string) => { const b = readFileSync('public/' + file); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }
const names = (bytes: ArrayBuffer) => Object.keys((JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 8, new DataView(bytes).getUint32(4, true)))) as { models: object }).models)
/** The renderer takes flat values from a triangle's first corner: the other two have to say the same. */
function flat(g: BufferGeometry, attribute: string, what: string) {
  const a = g.getAttribute(attribute), i = g.index!
  let odd = 0
  for (let k = 0; k < i.count; k += 3) if (a.getX(i.getX(k)) !== a.getX(i.getX(k + 1)) || a.getX(i.getX(k)) !== a.getX(i.getX(k + 2))) odd++
  assert.equal(odd, 0, what + ': triangles with more than one ' + attribute)
}

test('every triangle of the farms, the toys in the heath and the ramps is of one make', t => {
  t.after(() => { clearFarms(); clearToys() })
  let seen = 0
  for (const file of farmFiles.filter(n => n.endsWith('.farm'))) {
    const bytes = bytesOf('farms/' + file)
    deliverFarms(bytes)
    for (const id of names(bytes)) if (hasFarmModel(id)) for (const level of [0, 1, 2] as const) { const s = farmSheet(id, level); if (s) { flat(asGeometry(s), 'make', id + ' ' + level); seen++ } }
  }
  const toys = bytesOf('toys/heath.toys')
  deliverToys(toys)
  for (const name of names(toys)) for (const g of toyModel(name)!.copies) { flat(g, 'make', name); seen++ }
  assert.ok(seen > 60, 'models looked at: ' + seen)
  const track = racingTracks[0], jump = raceStunts(track)?.jumps?.[0]
  if (jump) for (const style of rampStyles) flat(buildRamp({ track, start: jump.start, length: 12, size: 1, half: 4, mark: 1, gilded: () => false, seed: 3, style }, 'high' as never).geometry(), 'skin', 'ramp ' + String(style))
})

test('the graphics card is told once that the first corner will do, and a card that cannot is left alone', () => {
  const told: number[] = []
  const renderer = (ext: object | null) => ({ getContext: () => ({ getExtension: (name: string) => name === 'WEBGL_provoking_vertex' ? ext : null }) }) as unknown as WebGLRenderer
  assert.equal(flatFromFirstCorner(renderer({ FIRST_VERTEX_CONVENTION_WEBGL: 0x8E4D, provokingVertexWEBGL: (mode: number) => told.push(mode) })), true)
  assert.deepEqual(told, [0x8E4D])
  assert.equal(flatFromFirstCorner(renderer(null)), false)
})
