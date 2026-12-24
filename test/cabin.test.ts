import assert from 'node:assert/strict'
import test from 'node:test'
import { Cabin } from '../src/cabin'
import { cars } from '../src/cars'
import { asNode, fakeAudio, type FakeNode } from './fake-audio'

const car = (id:string) => cars.find(c => c.id === id)!

test('the seat muffles the world and booms, and outside the cabin is not there at all', t => {
  const {ctx, audio, node} = fakeAudio(t), out = node()
  const cabin = new Cabin({ctx:audio}, asNode(out), car('cx30'))
  const chain:FakeNode[] = []
  for (let n = cabin.input as unknown as FakeNode; n !== out; n = [...n.to][0]) chain.push(n)
  assert.ok(chain.length > 1)
  const gains = () => chain.map(n => n.gain.value)
  assert.ok(gains().every(db => db === 0), 'a shelf at 0 dB changes nothing')
  cabin.update(1, 0)
  assert.ok(Math.min(...gains()) < -8 && Math.max(...gains()) > 4, gains().join())
  const events = chain[0].gain.events
  cabin.update(1, 1)
  assert.equal(chain[0].gain.events, events, 'nothing is written while the camera stays')
  cabin.update(0, 2)
  assert.ok(gains().every(db => db === 0))
  assert.equal(ctx.nodes.length, chain.length + 1)
})

test('a helmet and a tractor cab let more through than a closed car', t => {
  const {audio, node} = fakeAudio(t)
  const loss = (id:string) => {
    const cabin = new Cabin({ctx:audio}, asNode(node()), car(id))
    cabin.update(1, 0)
    let sum = 0
    for (let n:FakeNode | undefined = cabin.input as unknown as FakeNode; n; n = [...n.to][0]) if (n.gain.value < 0) sum += n.gain.value
    return sum
  }
  assert.ok(loss('cx30') < loss('motorbike') && loss('motorbike') < loss('massey'))
})
