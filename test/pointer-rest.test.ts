import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {restPointer} from '../src/pointer-rest.js'

function stand() {
  const on = new Map<string, (e: any) => void>()
  let resting = false, due: {run: () => void, at: number} | undefined, now = 0
  restPointer(
    {addEventListener: (name, run) => {on.set(name, run)}},
    {classList: {toggle: (name, value) => {assert.equal(name, 'pointer-rests'); resting = value}}},
    {set: (run, ms) => due = {run, at: now + ms}, clear: () => {due = undefined}},
  )
  return {
    move: (screenX: number, screenY: number) => on.get('pointermove')!({screenX, screenY}),
    press: () => on.get('pointerdown')!({screenX: 0, screenY: 0}),
    pass: (ms: number) => {
      now += ms
      if(due && due.at <= now) {const run = due.run; due = undefined; run()}
    },
    get resting() {return resting},
  }
}

test('the pointer leaves two seconds after the last move and is back at the next', () => {
  const page = stand()
  page.move(10, 10)
  page.pass(1900)
  page.move(12, 10)
  page.pass(1900)
  assert.equal(page.resting, false)
  page.pass(100)
  assert.equal(page.resting, true)
  page.move(13, 10)
  assert.equal(page.resting, false)
})

test('a pointer nobody has touched since the game opened leaves too', () => {
  const page = stand()
  page.pass(2000)
  assert.equal(page.resting, true)
})

test("the browser's own move under a still pointer does not bring it back", () => {
  const page = stand()
  page.move(10, 10)
  page.pass(2000)
  page.move(10, 10)
  assert.equal(page.resting, true)
  page.press()
  assert.equal(page.resting, false)
})

test('only the screens one drives on lose the pointer', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8')
  const rule = css.match(/body\.pointer-rests:is\(([^{]*)\)\s*\*?[^{]*\{[^}]*cursor:\s*none/)
  assert.ok(rule)
  assert.deepEqual([...rule[1].matchAll(/data-screen="?([a-z-]+)"?/g)].map(m => m[1]).sort(), ['field', 'race'])
})
