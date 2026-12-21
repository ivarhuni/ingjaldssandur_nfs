import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findBeat } from '../scripts/sound-lab/beats'
import { renderSong } from '../src/scene-score'
import { stripRate } from '../src/strip'

test('the beat finder knows a song whose beat is known', () => {
  // "Neonnóttin": 120 a minute, and the band comes in after one second.
  const {left} = renderSong('neon', 60), found = findBeat(left, stripRate)
  assert.ok(Math.abs(found.beat - .5) < .0003, 'a beat of ' + found.beat)
  const off = found.first / .5 % 1, late = Math.min(off, 1 - off) * .5
  assert.ok(late < .015, 'beats are ' + late + ' s late')
  assert.ok(found.stray < .015)
})
test('a song that speeds up has no steady beat', () => {
  const {left} = renderSong('neon', 60), bent = new Float32Array(left.length)
  for (let i = 0; i < bent.length; i++) { const t = i / left.length, from = i - left.length * .02 * t * (1 - t); bent[i] = left[Math.max(0, Math.round(from))] }
  assert.ok(findBeat(bent, stripRate).stray > .022)
})
