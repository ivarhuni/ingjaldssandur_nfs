import assert from 'node:assert/strict'
import test from 'node:test'
import { itemSteps } from '../src/item-ahead'
import { activateGraphics } from '../src/graphics'
import { enamel, retain } from '../src/item-models'
import { StartDraft } from '../src/start-draft'
import { racingTracks } from '../src/tracks'

// Every part of a weapon holds the paint they all share. Whoever is the last to give it back frees it.
function held() {
  let freed = false
  const free = () => { freed = true }
  enamel.addEventListener('dispose', free)
  retain(enamel)()
  enamel.removeEventListener('dispose', free)
  return !freed
}
const [here, there] = racingTracks

test('a weapon that is put aside while it is made gives back what it holds', () => {
  activateGraphics({ quality: 'low' })
  assert.equal(held(), false)
  // Stopped in the middle of its shade, and again when it is whole.
  for (const wait of [0, 1, 40, 400]) {
    const steps = itemSteps(here.id)
    while (!held()) assert.ok(!steps.next().done)
    for (let k = 0; k < wait; k++) steps.next()
    steps.return()
    assert.equal(held(), false, 'after ' + wait)
  }
})

test('another race in the menu puts the weapons of the last one aside', () => {
  activateGraphics({ quality: 'low' })
  const draft = new StartDraft()
  while (!held()) assert.equal(draft.prepare({ track: here, competitive: true }, true, 0), false)
  draft.prepare({ track: there, competitive: false }, true, 0)
  assert.equal(held(), false)
})
