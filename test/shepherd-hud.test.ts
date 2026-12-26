import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import type { FieldContext } from '../src/field'
import { setLanguage } from '../src/i18n'
import { road624 } from '../src/road-624'
import { shepherdPanel } from '../src/shepherd-panel'
import { partCount, ShepherdPlay } from '../src/shepherd-play'
import { terrainFor } from '../src/terrain-height'
import type { Drive } from '../src/types'
import { miniDocument, shownText } from './mini-dom'
import { digitsIn } from './visible-text'

const gas: Drive = { steer: 0, throttle: 1, brake: 0, handbrake: false, reset: false, clutch: 0, boost: false, shiftUp: false, shiftDown: false }

test('the strip of the round-up shows the way home without a digit', t => {
  for (const lang of ['is', 'en'] as const) {
    setLanguage(lang)
    const body = miniDocument(t), ctx = { hud: body, hint: (key: string) => key === 'item' ? 'V' : 'W' } as unknown as FieldContext
    const play = new ShepherdPlay(false, terrainFor(road624), cars[0], makeTune(cars[0]), { getItem: () => null, setItem: () => {} }), panel = shepherdPanel(ctx, play)
    const seen = new Set<string>(), past = new Set<number>()
    const look = () => { panel.update(.1); for (const text of shownText(body)) seen.add(text); past.add(body.querySelectorAll('.glass-mark[data-done]').length) }
    look()
    for (let part = 1; part <= partCount; part++) { play.skipTo(part); for (let i = 0; i < 160; i++) { play.update(.1, gas); if (i % 8 === 0) look() } }
    assert.ok(past.has(partCount - 1), 'the marks light one after the other')
    assert.ok(seen.has(lang === 'is' ? 'Finndu kindurnar' : 'Find the sheep'))
    assert.ok(seen.has(lang === 'is' ? 'Heim í réttina' : 'To the fold'))
    assert.deepEqual(digitsIn([...seen]), [], lang)
    panel.dispose()
  }
})

test('the dog shows the key of whoever sits in its seat, also after the two have changed seats', t => {
  let turned = false
  const table = { wasd: { steer: 'A / D', throttle: 'W' }, arrows: { steer: '← / →', throttle: '↑' }, pad: { steer: 'Left stick X', throttle: 'RT' } } as const
  let own: keyof typeof table = 'arrows'
  const body = miniDocument(t), ctx = { hud: body, hint: (key: 'steer' | 'throttle', seat?: string) => table[(seat === 'helper') !== turned ? own : 'wasd'][key] } as unknown as FieldContext
  const play = new ShepherdPlay(false, terrainFor(road624), cars[0], makeTune(cars[0]), { getItem: () => null, setItem: () => {} }), panel = shepherdPanel(ctx, play), keys = body.querySelector('.glass-key kbd')!
  play.skipTo(2)
  play.film = undefined
  play.pair = true
  panel.update(.1)
  assert.equal(keys.textContent, '↑')
  turned = true
  panel.update(.1)
  assert.equal(keys.textContent, 'W')
  turned = false
  own = 'pad'
  panel.update(.1)
  assert.equal(keys.textContent, 'RT')
  panel.dispose()
})

test('a film hides the strip at once, and the dog has its sign only when two play', t => {
  const body = miniDocument(t), ctx = { hud: body } as unknown as FieldContext
  const play = new ShepherdPlay(false, terrainFor(road624), cars[0], makeTune(cars[0]), { getItem: () => null, setItem: () => {} }), panel = shepherdPanel(ctx, play)
  const board = body.querySelector('.shepherd-hud')!, sign = body.querySelector('.glass-key')!, strip = body.querySelector('.glass-strip')!
  panel.update(.1)
  assert.equal(board.dataset.mood, 'film')
  assert.equal(strip.hidden, true)
  play.skipTo(2)
  play.film = undefined
  panel.update(.1)
  assert.equal(board.dataset.mood, 'drive')
  assert.equal(strip.hidden, false)
  assert.equal(sign.hidden, true)
  play.pair = true
  panel.update(.1)
  assert.equal(sign.hidden, false)
  play.dog.mood = 'led'
  panel.update(.1)
  assert.equal(sign.hidden, true)
  play.dog.mood = 'heel'
  for (let i = 0; i < 50; i++) panel.update(.1)
  assert.equal(sign.hidden, true)
  for (let i = 0; i < 12; i++) panel.update(.1)
  assert.equal(sign.hidden, false)
  play.film = { name: 'bus', t: 0, long: 4.6 }
  panel.update(.1)
  assert.equal(board.dataset.mood, 'film')
  panel.dispose()
})
