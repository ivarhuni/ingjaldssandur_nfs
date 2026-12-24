import assert from 'node:assert/strict'
import test from 'node:test'
import { AnswerSign, answerTo, type Answer } from '../src/hud-answer'

test('one sign: an arrow the way to steer, or a shield with the button on it, written only when it changes', () => {
  const key = { textContent: '' }, writes: string[] = []
  const root = { className: '', hidden: false, innerHTML: '', dataset: {} as Record<string, string>, setAttribute() {}, querySelector: () => key }
  const before = globalThis.document
  globalThis.document = { createElement: () => root } as never
  try {
    const sign = new AnswerSign(true, (_, name) => { writes.push(name) })
    assert.equal(root.hidden, true)
    const show = (answer: Answer, name?: string) => { sign.show(answer, name); return root.hidden ? '' : root.dataset.way }
    assert.equal(show(-1), 'left')
    assert.equal(show(1), 'right')
    assert.equal(show('block', 'LB'), 'block')
    show('block', 'LB')
    assert.equal(show('block', 'V'), 'block')
    assert.equal(show('alert'), 'alert')
    assert.equal(show(0), '')
    assert.deepEqual(writes, ['LB', 'V'])
  } finally { globalThis.document = before }
})

test('whatever comes at a beginner, one sign stands on the glass', () => {
  for (const evade of [-1, 0, 1]) for (const block of [false, true]) {
    assert.equal(answerTo(false, block, evade, true), 0, 'nothing comes')
    assert.notEqual(answerTo(true, block, evade, true), 0, 'he is told')
  }
  assert.equal(answerTo(true, false, 0, true), 'alert')
  assert.equal(answerTo(true, false, 0, false), 0, 'there the picture of the thing itself says it')
  assert.equal(answerTo(true, false, -1, true), -1)
  assert.equal(answerTo(true, true, 1, true), 'block')
})
