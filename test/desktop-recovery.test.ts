import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const require = createRequire(import.meta.url)
const { watchForLoss, lossText } = require('../desktop/recovery.cjs')

function setup(options: Record<string, unknown> = {}) {
  const app = new EventEmitter()
  const state = { destroyed: false, clock: 0 }
  const win = { webContents: new EventEmitter(), isDestroyed: () => state.destroyed }
  const loads: number[] = [], delays: number[] = [], warnings: unknown[] = []
  let gaveUp = 0
  const stop = watchForLoss({
    app, win,
    load: () => { loads.push(state.clock) },
    giveUp: () => { gaveUp++ },
    now: () => state.clock,
    later: (run: () => void, ms: number) => { delays.push(ms); run() },
    warn: (...args: unknown[]) => { warnings.push(args) },
    ...options,
  })
  const renderer = (reason: string) => win.webContents.emit('render-process-gone', {}, { reason, exitCode: 1 })
  const child = (type: string, reason: string) => app.emit('child-process-gone', {}, { type, reason, exitCode: 1 })
  return { app, win, state, loads, delays, warnings, stop, renderer, child, gaveUp: () => gaveUp }
}

test('a lost renderer reloads the game to its menu after a short delay', () => {
  const t = setup()
  t.renderer('crashed')
  assert.deepEqual(t.loads, [0])
  assert.deepEqual(t.delays, [500])
  t.state.clock = 200000
  t.renderer('oom')
  assert.deepEqual(t.loads, [0, 200000])
  assert.equal(t.gaveUp(), 0)
})

test('a lost GPU process is left to the game, which returns to its menu once by itself', () => {
  const t = setup()
  t.child('GPU', 'crashed')
  t.state.clock = 200000
  t.child('GPU', 'killed')
  assert.deepEqual(t.loads, [])
  assert.deepEqual(t.delays, [])
  assert.equal(t.gaveUp(), 0)
})

test('clean exits and other child processes are left alone and do not count', () => {
  const t = setup()
  t.renderer('clean-exit')
  for (let n = 0; n < 4; n++) t.child('GPU', 'clean-exit')
  for (const type of ['Utility', 'Unknown', 'Sandbox helper']) t.child(type, 'crashed')
  assert.deepEqual(t.loads, [])
  assert.equal(t.gaveUp(), 0)
  // Two real losses stay under the limit after all of those.
  t.child('GPU', 'crashed')
  t.child('GPU', 'crashed')
  assert.equal(t.gaveUp(), 0)
})

test('a third GPU loss within two minutes gives up once, without any reload', () => {
  const t = setup()
  t.child('GPU', 'crashed')
  t.state.clock = 30000
  t.child('GPU', 'killed')
  t.state.clock = 119999
  t.child('GPU', 'crashed')
  assert.equal(t.gaveUp(), 1)
  t.state.clock = 500000
  t.child('GPU', 'crashed')
  t.renderer('crashed')
  assert.deepEqual(t.loads, [])
  assert.equal(t.gaveUp(), 1)
})

test('renderer and GPU losses share the guard, and the loss that gives up does not reload', () => {
  const t = setup()
  t.renderer('crashed')
  t.state.clock = 30000
  t.child('GPU', 'crashed')
  t.state.clock = 60000
  t.renderer('crashed')
  assert.deepEqual(t.loads, [0])
  assert.equal(t.gaveUp(), 1)
})

test('losses older than the window no longer count towards giving up', () => {
  const t = setup()
  t.renderer('crashed')
  t.state.clock = 1000
  t.child('GPU', 'crashed')
  t.state.clock = 121000
  t.child('GPU', 'crashed')
  t.state.clock = 122000
  t.renderer('crashed')
  assert.equal(t.gaveUp(), 0)
  assert.deepEqual(t.loads, [0, 122000])
})

test('nothing reloads or counts while quitting or once the window is gone', () => {
  const quitting = setup()
  quitting.app.emit('before-quit')
  quitting.renderer('killed')
  for (let n = 0; n < 3; n++) quitting.child('GPU', 'killed')
  assert.deepEqual(quitting.loads, [])
  assert.equal(quitting.gaveUp(), 0)

  const closed = setup()
  closed.state.destroyed = true
  closed.renderer('crashed')
  for (let n = 0; n < 3; n++) closed.child('GPU', 'crashed')
  assert.deepEqual(closed.loads, [])
  assert.equal(closed.gaveUp(), 0)

  // The window closes, the app quits or the guard gives up during the delay.
  const pending: (() => void)[] = []
  const late = setup({ later: (run: () => void) => { pending.push(run) } })
  late.renderer('crashed')
  late.state.destroyed = true
  pending[0]()
  late.state.destroyed = false
  late.renderer('crashed')
  late.app.emit('before-quit')
  pending[1]()
  assert.deepEqual(late.loads, [])

  const guarded = setup({ later: (run: () => void) => { pending.push(run) } })
  guarded.renderer('crashed')
  guarded.child('GPU', 'crashed')
  guarded.child('GPU', 'crashed')
  assert.equal(guarded.gaveUp(), 1)
  pending[2]()
  assert.deepEqual(guarded.loads, [])
})

test('a failed reload is reported and the listeners can be removed', async () => {
  const t = setup({ load: () => Promise.reject(new Error('ERR_ABORTED')) })
  t.renderer('crashed')
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(t.warnings.length, 1)
  const thrown = setup({ load: () => { throw new Error('destroyed') } })
  thrown.renderer('crashed')
  assert.equal(thrown.warnings.length, 1)

  const s = setup()
  s.stop()
  assert.equal(s.win.webContents.listenerCount('render-process-gone'), 0)
  assert.equal(s.app.listenerCount('child-process-gone'), 0)
  assert.equal(s.app.listenerCount('before-quit'), 0)
  s.renderer('crashed')
  for (let n = 0; n < 3; n++) s.child('GPU', 'crashed')
  assert.deepEqual(s.loads, [])
  assert.equal(s.gaveUp(), 0)
})

test('the give-up message is Icelandic first, then English', () => {
  const [icelandic, english] = lossText.split('\n\n')
  assert.match(icelandic, /^Skjákortið .* Endurræstu leikinn\.$/)
  assert.match(english, /^The graphics driver .* restart the game\.$/)
})

test('the preload hands the reload notice to the menu once, even before the menu listens', () => {
  let bridge: { onRecovered(listener: unknown): void } | undefined
  const channels = new Map<string, () => void>()
  const ipcRenderer = { on: (channel: string, run: () => void) => { channels.set(channel, run) } }
  const contextBridge = { exposeInMainWorld: (key: string, value: typeof bridge) => { if (key === 'sandur') bridge = value } }
  runInNewContext(readFileSync(new URL('../desktop/preload.cjs', import.meta.url), 'utf8'), {
    require: () => ({ ipcRenderer, contextBridge }), window: {}, navigator: {}, document: {},
  })
  assert.ok(bridge)
  channels.get('sandur:recovered')!()
  let notices = 0
  bridge.onRecovered('not a function')
  bridge.onRecovered(() => { notices++ })
  assert.equal(notices, 1)
  bridge.onRecovered(() => { notices++ })
  assert.equal(notices, 1)
  channels.get('sandur:recovered')!()
  assert.equal(notices, 2)
})
