import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import test from 'node:test'

const require = createRequire(import.meta.url)
const { sdlLibrary, startInput, afterFirstPaint } = require('../desktop/native-input.cjs')
const { moved, padWatcher, displayKeeper } = require('../desktop/display-awake.cjs')

type Frame = { id?: string, index: number, axes: number[], buttons: number[] }

function fakeWindow() {
  const sent: Frame[][] = []
  const webContents = Object.assign(new EventEmitter(), {
    send(channel: string, frames: Frame[]) {
      assert.equal(channel, 'sandur:joysticks')
      sent.push(frames)
    },
  })
  const state = { focused: true, destroyed: false }
  const win = Object.assign(new EventEmitter(), {
    webContents, sent, state,
    isDestroyed: () => state.destroyed,
    isFocused: () => state.focused,
  })
  return win
}

function fakeTimers() {
  const pending = new Map<number, { run: () => void, ms: number }>()
  let next = 1
  return {
    pending,
    later: (run: () => void, ms: number) => { pending.set(next, { run, ms }); return next++ },
    cancel: (id: number) => { pending.delete(id) },
    // Runs the single pending poll, as the real timer would.
    tick() {
      assert.equal(pending.size, 1)
      const [[id, timer]] = pending
      pending.delete(id)
      timer.run()
      return timer.ms
    },
  }
}

function fakeJoysticks(frames: Frame[]) {
  const pads = { frames, stopped: 0, fail: false,
    poll() { if (pads.fail) throw new Error('unplugged'); return structuredClone(pads.frames) },
    stop() { pads.stopped++ } }
  return pads
}

const wheel = (steer = 0, button = 0): Frame => ({ id: 'Wheel', index: 100, axes: [steer, -1], buttons: [button, 0] })

test('the SDL library comes from the packaged resources or the development cache', () => {
  const app = (isPackaged: boolean) => ({ isPackaged, getAppPath: () => join('C:', 'game') })
  assert.equal(sdlLibrary(app(true), 'win32', join('C:', 'res')), join('C:', 'res', 'native', 'SDL3.dll'))
  assert.equal(sdlLibrary(app(false), 'darwin', 'unused'),
    join('C:', 'game', 'node_modules', '.cache', 'sandur', 'darwin', 'libSDL3.dylib'))
})

test('a reloaded document gets the unchanged pad snapshot once, and blur still clears it', () => {
  const win = fakeWindow(), timers = fakeTimers(), pads = fakeJoysticks([wheel()])
  let library = ''
  startInput(win, { open: (path: string) => { library = path; return pads }, library: 'SDL3.dll',
    later: timers.later, cancel: timers.cancel })
  assert.equal(library, 'SDL3.dll')
  assert.deepEqual(win.sent, [[wheel()]])
  assert.equal(timers.tick(), 8)
  assert.equal(timers.tick(), 8)
  assert.equal(win.sent.length, 1)

  win.webContents.emit('dom-ready')
  timers.tick()
  assert.deepEqual(win.sent, [[wheel()], [wheel()]])
  timers.tick()
  assert.equal(win.sent.length, 2)

  pads.frames = [wheel(0.5)]
  timers.tick()
  assert.deepEqual(win.sent.at(-1), [wheel(0.5)])

  win.state.focused = false
  win.emit('blur')
  assert.deepEqual(win.sent.at(-1), [])
  assert.equal(timers.pending.size, 0)
  win.state.focused = true
  win.emit('focus')
  assert.deepEqual(win.sent.at(-1), [wheel(0.5)])

  pads.frames = []
  timers.tick()
  assert.deepEqual(win.sent.at(-1), [])
  assert.equal(timers.tick(), 250)
  win.emit('closed')
  assert.equal(timers.pending.size, 0)
  assert.equal(pads.stopped, 1)
})

test('native input stays off when SDL cannot open and stops after a polling failure', () => {
  const warnings: string[] = []
  const warn = (message: string) => { warnings.push(message) }
  const closed = fakeWindow()
  startInput(closed, { open: () => { throw new Error('missing') }, library: 'SDL3.dll', warn })
  assert.match(warnings[0], /unavailable/)
  assert.equal(closed.listenerCount('focus'), 0)
  assert.equal(closed.webContents.listenerCount('dom-ready'), 0)

  const win = fakeWindow(), timers = fakeTimers(), pads = fakeJoysticks([wheel()])
  const released: string[] = []
  const awake = { activity() {}, tick() {}, release() { released.push('release') } }
  startInput(win, { open: () => pads, library: 'SDL3.dll', awake, later: timers.later, cancel: timers.cancel, warn })
  pads.fail = true
  timers.tick()
  assert.match(warnings[1], /polling failed/)
  assert.deepEqual(win.sent.at(-1), [])
  assert.equal(pads.stopped, 1)
  assert.deepEqual(released, ['release'])
  assert.equal(win.listenerCount('focus'), 0)
  assert.equal(timers.pending.size, 0)
})

test('only movement on a known pad counts, never small noise or a hotplug', () => {
  assert.equal(moved([wheel()], [wheel(0, 1)]), true)
  assert.equal(moved([wheel()], [wheel(0.2)]), true)
  assert.equal(moved([wheel()], [wheel(0.09)]), false)
  assert.equal(moved([wheel(0.5)], [wheel(0.45)]), false)
  assert.equal(moved([], [wheel(1, 1)]), false) // connected
  assert.equal(moved([wheel()], []), false) // disconnected
  const trigger = (value: number): Frame => ({ index: 101, axes: [], buttons: [0, 0, 0, 0, 0, 0, 0, value] })
  assert.equal(moved([trigger(0)], [trigger(0.05)]), false)
  assert.equal(moved([trigger(0)], [trigger(0.6)]), true)

  const active = padWatcher()
  assert.equal(active([wheel()]), false) // joins quietly
  for (const noise of [0.05, -0.05, 0.04, -0.06, 0]) assert.equal(active([wheel(noise)]), false)
  // Slow steering adds up against the last counted position.
  assert.equal(active([wheel(0.05)]), false)
  assert.equal(active([wheel(0.1)]), false)
  assert.equal(active([wheel(0.15)]), true)
  assert.equal(active([wheel(0.2)]), false)
  assert.equal(active([wheel(0.2), trigger(0)]), false)
  assert.equal(active([wheel(0.2), trigger(1)]), true)
  assert.equal(active([trigger(1)]), false)
})

test('display power is held once while pads move and let go after ten idle minutes or on release', () => {
  let clock = 0, nextId = 1
  const started = new Set<number>(), log: string[] = []
  const blocker = {
    start(type: string) { log.push('start ' + type); started.add(nextId); return nextId++ },
    stop(id: number) { log.push('stop ' + id); return started.delete(id) },
    isStarted: (id: number) => started.has(id),
  }
  const keeper = displayKeeper({ blocker, now: () => clock })
  keeper.tick()
  keeper.release()
  assert.deepEqual(log, [])
  for (let i = 0; i < 50; i++) { clock += 1000; keeper.activity(); keeper.tick() }
  assert.deepEqual(log, ['start prevent-display-sleep'])
  clock += 599999
  keeper.tick()
  assert.equal(started.size, 1)
  clock += 1
  keeper.tick()
  assert.deepEqual(log, ['start prevent-display-sleep', 'stop 1'])
  keeper.tick()
  keeper.activity()
  keeper.release()
  keeper.release()
  assert.deepEqual(log.slice(2), ['start prevent-display-sleep', 'stop 2'])
  assert.equal(started.size, 0)
})

test('pad movement in the focused game keeps the display awake until blur or close', () => {
  const win = fakeWindow(), timers = fakeTimers(), pads = fakeJoysticks([wheel()])
  let clock = 0
  const started = new Set<number>()
  const blocker = {
    start: () => { started.add(started.size + 1); return started.size },
    stop: (id: number) => started.delete(id),
    isStarted: (id: number) => started.has(id),
  }
  const awake = displayKeeper({ blocker, now: () => clock })
  startInput(win, { open: () => pads, library: 'SDL3.dll', awake, later: timers.later, cancel: timers.cancel })
  timers.tick()
  assert.equal(started.size, 0) // connected pads alone keep nothing awake
  pads.frames = [wheel(0, 1)]
  timers.tick()
  assert.equal(started.size, 1)
  win.state.focused = false
  win.emit('blur')
  assert.equal(started.size, 0)
  win.state.focused = true
  win.emit('focus')
  pads.frames = [wheel(0.6, 1)]
  timers.tick()
  assert.equal(started.size, 1)
  clock += 600000
  timers.tick()
  assert.equal(started.size, 0)
  pads.frames = [wheel(0.6, 0)]
  timers.tick()
  assert.equal(started.size, 1)
  win.emit('closed')
  assert.equal(started.size, 0)
})

test('Windows starts SDL after the first paint, or after a cap when the window is never shown', async () => {
  const shown = new EventEmitter(), timers = fakeTimers()
  const painted = afterFirstPaint(shown, { platform: 'win32', timeoutMs: 3000, later: timers.later, cancel: timers.cancel })
  assert.equal(timers.pending.size, 1)
  shown.emit('ready-to-show')
  assert.equal(await painted, 'painted')
  assert.equal(timers.pending.size, 0)

  const hidden = new EventEmitter(), capped = fakeTimers()
  const waited = afterFirstPaint(hidden, { platform: 'win32', timeoutMs: 3000, later: capped.later, cancel: capped.cancel })
  assert.equal(capped.tick(), 3000)
  assert.equal(await waited, 'timeout')
  assert.equal(hidden.listenerCount('ready-to-show'), 0)

  const real = new EventEmitter()
  assert.equal(await afterFirstPaint(real, { platform: 'win32', timeoutMs: 5 }), 'timeout')

  const mac = new EventEmitter()
  assert.equal(await afterFirstPaint(mac, { platform: 'darwin', later: () => assert.fail('no timer') }), 'skipped')
  assert.equal(mac.listenerCount('ready-to-show'), 0)
})
