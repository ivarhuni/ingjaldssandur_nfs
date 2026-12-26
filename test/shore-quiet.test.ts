import test from 'node:test'
import assert from 'node:assert/strict'
import { MiniElement, miniDocument } from './mini-dom'
import { NextRaces } from '../src/next-race'

test('a mouse that moves within one row of the open land is no reason to wait, and one that goes to another row is', t => {
  const body = miniDocument(t), races = new NextRaces(), one = new MiniElement('div'), two = new MiniElement('div'), real = performance.now
  let now = 5000
  performance.now = () => now
  t.after(() => { performance.now = real })
  one.dataset.row = 'level';two.dataset.row = 'camera';body.append(one, two)
  const name = new MiniElement('span')
  one.append(name)
  races.watch(body as unknown as Window)
  body.dataset.shore = 'open'
  one.send('pointermove')
  assert.equal(races.quiet(now), false)
  for (let n = 0; n < 20; n++) { now += 100;(n % 2 ? one : name).send('pointermove') }
  assert.equal(races.quiet(now), true)
  two.send('pointermove')
  assert.equal(races.quiet(now), false)
  now += 800;two.send('keydown')
  assert.equal(races.quiet(now), false)
  // On the other screens the mouse counts as before.
  delete body.dataset.shore
  now += 800;two.send('pointermove')
  assert.equal(races.quiet(now), false)
})
