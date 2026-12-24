import assert from 'node:assert/strict'
import test from 'node:test'
import { AnswerSign, type Answer } from '../src/hud-answer'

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
    assert.equal(show(0), '')
    assert.deepEqual(writes, ['LB', 'V'])
  } finally { globalThis.document = before }
})
