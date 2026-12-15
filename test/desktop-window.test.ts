import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const { claimInstance, focusWindow } = require('../desktop/instance.cjs')
const { fitWindow } = require('../desktop/window-size.cjs')

function fakeApp(lock: boolean) {
  const app = Object.assign(new EventEmitter(), {
    requests: 0,
    requestSingleInstanceLock() { app.requests++; return lock },
  })
  return app
}

test('Mac and Windows launches take a profile lock and a second launch focuses the first', () => {
  let focused = 0
  const focus = () => { focused++ }

  for (const platform of ['darwin','win32']) {
    const first = fakeApp(true)
    assert.equal(claimInstance(first, platform, focus), true)
    assert.equal(first.requests, 1)
    assert.equal(first.listenerCount('second-instance'), 1)
    first.emit('second-instance')

    const second = fakeApp(false)
    assert.equal(claimInstance(second, platform, focus), false)
    assert.equal(second.requests, 1)
    assert.equal(second.listenerCount('second-instance'), 0)
  }
  assert.equal(focused, 2)
  const other = fakeApp(false)
  assert.equal(claimInstance(other, 'linux', focus), true)
  assert.equal(other.requests, 0)
})

test('a second launch restores a minimised game and leaves a loading window hidden', () => {
  const window = (state: { visible: boolean, minimized: boolean, destroyed?: boolean }) => {
    const calls: string[] = []
    return {
      calls,
      isDestroyed: () => !!state.destroyed,
      isMinimized: () => state.minimized,
      isVisible: () => state.visible,
      restore() { calls.push('restore') },
      focus() { calls.push('focus') },
    }
  }
  const shown = window({ visible: true, minimized: false })
  focusWindow(shown)
  assert.deepEqual(shown.calls, ['focus'])
  for (const visible of [true, false]) {
    const minimised = window({ visible, minimized: true })
    focusWindow(minimised)
    assert.deepEqual(minimised.calls, ['restore', 'focus'])
  }
  const loading = window({ visible: false, minimized: false })
  focusWindow(loading)
  assert.deepEqual(loading.calls, [])
  const closed = window({ visible: true, minimized: false, destroyed: true })
  focusWindow(closed)
  assert.deepEqual(closed.calls, [])
  focusWindow(undefined)
})

test('the first window fits the work area without going under the existing minimum', () => {
  for (const [area, size] of [
    [[1366, 728], [1366, 728]], // 1366 x 768 at 100 %
    [[1280, 672], [1280, 672]], // 1920 x 1080 at 150 %
    [[1920, 1040], [1440, 900]],
    [[910, 485], [910, 560]],
    [[640, 400], [900, 560]],
  ]) {
    assert.deepEqual(fitWindow({ width: area[0], height: area[1] }),
      { width: size[0], height: size[1], minWidth: 900, minHeight: 560 }, area.join('x'))
  }
})
