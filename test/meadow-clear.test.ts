import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { clearGround, printClearings } from '../src/meadow-clear'

test('the program that takes the grass away is linked with the first map, before anybody has cleared a place', () => {
  const did: string[] = [], renderer = { autoClear: true, compile: () => did.push('link'), render: () => did.push('draw') } as unknown as T.WebGLRenderer, camera = new T.OrthographicCamera()
  printClearings(renderer, camera)
  assert.deepEqual(did, ['link'])
  printClearings(renderer, camera)
  assert.deepEqual(did, ['link'], 'and only once')
  const undo = clearGround({ x: 0, z: 0, long: 4, wide: 4 })
  printClearings(renderer, camera)
  assert.deepEqual(did, ['link', 'draw'])
  undo()
  printClearings(renderer, camera)
  assert.deepEqual(did, ['link', 'draw'])
})
