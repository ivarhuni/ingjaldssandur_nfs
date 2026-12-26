import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Group, Page, Row } from '../src/shore/page'
import { firstOf, walk } from '../src/shore/walk'

const row = (id:string, more:Partial<Row> = {}):Row => ({id, kind:'action', name:id, ...more})
const page = (...groups:Group[]):Page => ({id:'p', title:'p', groups})
const path = (p:Page, from:string, ways:string) => {
  let at:string|undefined = from
  return [...ways].map(w => at = walk(p, at, w === 'd' ? 1 : -1)).join(' ')
}

test('up and down go through every row and round, also the locked ones, and past what has nothing to press', () => {
  const p = page({id:'a', rows:[row('one'), row('two', {locked:'In race'})]}, {id:'none', rows:[]}, {id:'b', rows:[row('off', {idle:true}), row('three')]})
  assert.equal(path(p, 'one', 'dddd'), 'two three one two')
  assert.equal(path(p, 'one', 'uuu'), 'three two one')
  assert.equal(firstOf(p), 'one')
  assert.equal(firstOf(p, 'three'), 'three')
  assert.equal(firstOf(p, 'gone'), 'one')
  assert.equal(walk(p, 'gone', 1), 'one')
  assert.equal(walk(page(), 'one', 1), undefined)
})
