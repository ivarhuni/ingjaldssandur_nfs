import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import test from 'node:test'

const require = createRequire(import.meta.url)
const { sdlLibrary, forkHost, startInput, afterFirstPaint, rumbleRequest } = require('../desktop/native-input.cjs')
const { moved, padWatcher, displayKeeper } = require('../desktop/display-awake.cjs')
const { unavailableExit } = require('../desktop/pad-host.cjs')

type Frame = { id?: string, index: number, axes: number[], buttons: number[] }
type Message = { type: string, [key: string]: unknown }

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


// A virtual clock for the supervisor, which keeps several timers at once.
function fakeClock() {
  let t = 0, next = 1
  const pending = new Map<number, { at: number, run: () => void }>()
  return {
    now: () => t,
    later: (run: () => void, ms: number) => { pending.set(next, { at: t + ms, run }); return next++ },
    cancel: (id: number) => { pending.delete(id) },
    advance(ms: number) {
      const end = t + ms
      for (;;) {
        const due = [...pending].filter(([, p]) => p.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
        if (!due) break
        pending.delete(due[0])
        t = Math.max(t, due[1].at)
        due[1].run()
      }
      t = end
    },
    // The whole game stops, as in sleep: time passes and timers run late.
    stall(ms: number) {
      t += ms
      this.advance(0)
    },
  }
}

// Stands in for the forked desktop/pad-host.cjs process.
class FakeHost extends EventEmitter {
  received: Message[] = []
  connected = true
  killed = false
  exitCode: number | null = null
  signalCode: string | null = null
  send(message: Message) { this.received.push(message) }
  kill(signal = 'SIGTERM') { this.killed = true; this.signalCode = signal; return true }
  say(message: Message) { this.emit('message', message) }
  frames(frames: Frame[]) { this.say({ type: 'frames', frames }) }
  exit(code: number | null, signal: string | null = null) {
    this.connected = false
    this.exitCode = code
    this.signalCode = signal
    this.emit('exit', code, signal)
  }
}

function supervised(options: Record<string, unknown> = {}, clock = fakeClock()) {
  const win = fakeWindow(), hosts: FakeHost[] = [], warnings: string[] = []
  const libraries: string[] = []
  const input = startInput(win, {
    library: 'SDL3.dll', later: clock.later, cancel: clock.cancel, now: clock.now,
    warn: (...parts: unknown[]) => { warnings.push(parts.join(' ')) },
    spawn: (library: string) => { libraries.push(library); const host = new FakeHost(); hosts.push(host); return host },
    ...options,
  })
  return { win, clock, hosts, warnings, libraries, input, host: () => hosts.at(-1)! }
}

const wheel = (steer = 0, button = 0): Frame => ({ id: 'Wheel', index: 100, axes: [steer, -1], buttons: [button, 0] })

test('the SDL library comes from the packaged resources or the development cache', () => {
  const app = (isPackaged: boolean) => ({ isPackaged, getAppPath: () => join('C:', 'game') })
  assert.equal(sdlLibrary(app(true), 'win32', join('C:', 'res')), join('C:', 'res', 'native', 'SDL3.dll'))
  assert.equal(sdlLibrary(app(false), 'darwin', 'unused'),
    join('C:', 'game', 'node_modules', '.cache', 'sandur', 'darwin', 'libSDL3.dylib'))
})

test('the game forwards host snapshots only while focused, resends after a reload and clears on blur', () => {
  const { win, host, libraries } = supervised()
  assert.deepEqual(libraries, ['SDL3.dll'])
  assert.deepEqual(host().received, [{ type: 'focus', focused: true }])
  host().say({ type: 'ready' })
  host().frames([wheel()])
  host().frames([wheel()])
  assert.deepEqual(win.sent, [[wheel()]])

  win.webContents.emit('dom-ready')
  assert.deepEqual(win.sent, [[wheel()], [wheel()]])
  host().frames([wheel(0.5)])
  assert.deepEqual(win.sent.at(-1), [wheel(0.5)])

  win.state.focused = false
  win.emit('blur')
  assert.deepEqual(host().received.at(-1), { type: 'focus', focused: false })
  assert.deepEqual(win.sent.at(-1), [])
  const count = win.sent.length
  host().frames([wheel(0.7)]) // Already in flight when the window lost focus.
  assert.equal(win.sent.length, count)

  win.state.focused = true
  win.emit('focus')
  assert.deepEqual(host().received.at(-1), { type: 'focus', focused: true })
  host().frames([wheel(0.7)])
  assert.deepEqual(win.sent.at(-1), [wheel(0.7)])
})

test('a check that opens the game without focus still has the host scan, and the game hears nothing', () => {
  const { win, host, clock, hosts } = supervised({ scanAtStart: true })
  win.state.focused = false
  host().frames([wheel(0.5, 1)])
  assert.deepEqual(host().received, [{ type: 'focus', focused: true }])
  assert.deepEqual(win.sent, [])
  host().exit(null, 'SIGSEGV')
  clock.advance(500)
  assert.equal(hosts.length, 2)
  assert.deepEqual(host().received, [{ type: 'focus', focused: true }])
  win.emit('blur')
  assert.deepEqual(host().received.at(-1), { type: 'focus', focused: false })
})

test('a host that exits or crashes falls back to browser gamepads and restarts with backoff, then gives up', () => {
  const { win, clock, hosts, host, warnings } = supervised()
  host().frames([wheel(1, 1)])
  host().exit(null, 'SIGSEGV')
  // Nothing held stays held while the host is away.
  assert.deepEqual(win.sent.at(-1), [])
  assert.match(warnings[0], /SIGSEGV.*500 ms/)
  clock.advance(499)
  assert.equal(hosts.length, 1)
  clock.advance(1)
  assert.equal(hosts.length, 2)
  assert.deepEqual(host().received, [{ type: 'focus', focused: true }])
  host().frames([wheel(1, 1)])
  assert.deepEqual(win.sent.at(-1), [wheel(1, 1)])

  // Late messages from a replaced host are ignored.
  hosts[0].frames([wheel(-1)])
  assert.deepEqual(win.sent.at(-1), [wheel(1, 1)])

  host().exit(1)
  clock.advance(2000)
  assert.equal(hosts.length, 3)
  host().exit(1)
  clock.advance(8000)
  assert.equal(hosts.length, 4)
  host().exit(1)
  clock.advance(60000)
  assert.equal(hosts.length, 4)
  assert.match(warnings.at(-1)!, /repeated failures/)
  assert.equal(win.listenerCount('focus'), 1)
  win.emit('focus') // An abandoned host is never restarted by focus.
  assert.equal(hosts.length, 4)
})

test('a host that ran for a minute before failing starts the backoff again', () => {
  const { clock, hosts, host } = supervised()
  for (let i = 0; i < 6; i++) {
    clock.advance(60000)
    host().exit(null, 'SIGBUS')
    clock.advance(500)
    assert.equal(hosts.length, i + 2)
  }
})

test('SDL that cannot open leaves native input off without restarts', () => {
  const { win, clock, hosts, host, warnings } = supervised()
  host().say({ type: 'unavailable', message: 'missing libSDL3.dylib' })
  host().exit(unavailableExit)
  clock.advance(60000)
  assert.equal(hosts.length, 1)
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /unavailable.*missing libSDL3/)
  assert.deepEqual(win.sent.at(-1), [])

  // The exit code alone is enough when the message is lost on exit.
  const lost = supervised()
  lost.host().exit(unavailableExit)
  lost.clock.advance(60000)
  assert.equal(lost.hosts.length, 1)
  assert.match(lost.warnings[0], /unavailable/)
})

test('a host that cannot be started counts as a failure', () => {
  let attempts = 0
  const { clock, warnings } = supervised({ spawn: () => { attempts++; throw new Error('spawn EACCES') } })
  clock.advance(20000)
  assert.equal(attempts, 4)
  assert.match(warnings.at(-1)!, /repeated failures/)
})

test('a silent host is killed, its input released and a new host started', () => {
  const { win, clock, hosts, host, warnings } = supervised()
  host().frames([wheel(1, 1)])
  for (let i = 0; i < 10; i++) { clock.advance(1000); host().say({ type: 'alive' }) }
  assert.equal(hosts[0].killed, false)
  clock.advance(6000)
  assert.equal(hosts[0].killed, true)
  assert.equal(hosts[0].signalCode, 'SIGKILL')
  assert.match(warnings[0], /stopped responding/)
  assert.deepEqual(win.sent.at(-1), [])
  hosts[0].frames([wheel(-1)]) // A stuck host's last words are ignored.
  assert.deepEqual(win.sent.at(-1), [])
  hosts[0].exit(null, 'SIGKILL')
  clock.advance(500)
  assert.equal(hosts.length, 2)
})

test('a new host has thirty seconds for its first message before it counts as hung', () => {
  const { clock, hosts, host, warnings } = supervised()
  clock.advance(30000)
  assert.equal(hosts[0].killed, false)
  clock.advance(1000)
  assert.equal(hosts[0].killed, true)
  assert.match(warnings[0], /did not start/)
  hosts[0].exit(null, 'SIGKILL')
  clock.advance(500)
  host().say({ type: 'ready' })
  clock.advance(5000)
  assert.equal(host().killed, false)
  clock.advance(1000)
  assert.equal(host().killed, true)
})

test('a game stopped with its host, as in sleep, keeps the host when both resume', () => {
  const { win, clock, hosts, host } = supervised()
  host().frames([wheel(1, 1)])
  clock.advance(3000)
  host().say({ type: 'alive' })
  clock.stall(7000)
  assert.equal(hosts[0].killed, false)
  // The heartbeat queued during the stall arrives once the game runs again.
  host().say({ type: 'alive' })
  for (let i = 0; i < 10; i++) { clock.advance(1000); host().say({ type: 'alive' }) }
  assert.equal(hosts[0].killed, false)
  assert.deepEqual(win.sent.at(-1), [wheel(1, 1)])
  // A host that really hangs afterwards is still caught.
  clock.advance(6000)
  assert.equal(hosts[0].killed, true)
  assert.equal(hosts.length, 1)
})

test('closing the game stops the host and kills it if it lingers', () => {
  const { win, clock, hosts, host } = supervised()
  win.emit('closed')
  assert.deepEqual(host().received.at(-1), { type: 'stop' })
  clock.advance(1999)
  assert.equal(host().killed, false)
  clock.advance(1)
  assert.equal(host().killed, true)
  host().exit(null, 'SIGKILL')
  clock.advance(60000)
  assert.equal(hosts.length, 1)

  const quiet = supervised()
  quiet.win.emit('closed')
  quiet.host().exit(0)
  quiet.clock.advance(5000)
  assert.equal(quiet.host().killed, false)
})

test('game rumble requests are checked and reach the host only while the game has focus', () => {
  assert.deepEqual(rumbleRequest(100, { low: .5, high: 2, ms: 94.6 }), { type: 'rumble', index: 100, low: .5, high: 1, ms: 95 })
  assert.deepEqual(rumbleRequest(101, { low: -1, high: '1', ms: Infinity, right: .5 }),
    { type: 'rumble', index: 101, low: 0, high: 0, ms: 0, left: 0, right: .5 })
  assert.deepEqual(rumbleRequest(102, { ms: 1e9 }), { type: 'rumble', index: 102, low: 0, high: 0, ms: 5000 })
  for (const [index, effect] of [[-1, {}], [1.5, {}], ['100', {}], [100, null], [100, 'buzz']]) {
    assert.equal(rumbleRequest(index, effect), undefined)
  }

  const { win, input, host } = supervised()
  input.rumble(100, { low: 1, high: 0, ms: 40 })
  assert.deepEqual(host().received.at(-1), { type: 'rumble', index: 100, low: 1, high: 0, ms: 40 })
  win.state.focused = false
  input.rumble(100, { low: 1, high: 0, ms: 40 })
  input.rumble(-5, { low: 1, high: 0, ms: 40 })
  assert.equal(host().received.filter(m => m.type === 'rumble').length, 1)
  // Stopping the motors is always allowed.
  input.rumble(100, { low: 0, high: 0, ms: 0 })
  assert.deepEqual(host().received.at(-1), { type: 'rumble', index: 100, low: 0, high: 0, ms: 0 })
  input.rumble(100, { low: 0, high: 0, ms: 0, right: .5 })
  assert.equal(host().received.filter(m => m.type === 'rumble').length, 2)
  win.state.focused = true
  host().exit(null, 'SIGSEGV')
  input.rumble(100, { low: 1, high: 0, ms: 40 }) // No host, nothing to send.
  assert.equal(host().received.filter(m => m.type === 'rumble').length, 2)
})

test('the host is the game executable in Node mode with an IPC channel only', () => {
  const calls: unknown[][] = []
  forkHost('/game/libSDL3.dylib', { fork: (...args: unknown[]) => { calls.push(args); return {} },
    execPath: '/game/need-for-sandur', env: { HOME: '/home', NODE_OPTIONS: '--inspect' } })
  const [[script, args, options]] = calls as [[string, string[], Record<string, any>]]
  assert.equal(script, join(import.meta.dirname, '..', 'desktop', 'pad-host.cjs'))
  assert.deepEqual(args, ['/game/libSDL3.dylib'])
  assert.equal(options.execPath, '/game/need-for-sandur')
  // No Node options or flags from the game, such as a test's inspector.
  assert.deepEqual(options.env, { HOME: '/home', ELECTRON_RUN_AS_NODE: '1', SANDUR_PAD_HOST: '1' })
  assert.deepEqual(options.execArgv, [])
  assert.deepEqual(options.stdio, ['ignore', 'ignore', 'ignore', 'ipc'])
})

test('the game process never loads SDL or koffi itself', () => {
  const desktop = join(import.meta.dirname, '..', 'desktop')
  for (const name of ['main.cjs', 'native-input.cjs', 'preload.cjs']) {
    const source = readFileSync(join(desktop, name), 'utf8')
    assert.doesNotMatch(source, /require\(['"][^'"]*(joysticks|pad-host)\.cjs['"]\)|require\(['"]koffi['"]\)/, name)
  }
  assert.match(readFileSync(join(desktop, 'main.cjs'), 'utf8'), /SANDUR_PAD_HOST === '1'[^]*?app\.exit\(1\)/)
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

test('pad movement in the focused game keeps the display awake until blur, a host failure or close', () => {
  let clock = 0
  const started = new Set<number>()
  const blocker = {
    start: () => { started.add(started.size + 1); return started.size },
    stop: (id: number) => started.delete(id),
    isStarted: (id: number) => started.has(id),
  }
  const awake = displayKeeper({ blocker, now: () => clock })
  const { win, host } = supervised({ awake })
  host().frames([wheel()])
  assert.equal(started.size, 0) // connected pads alone keep nothing awake
  host().frames([wheel(0, 1)])
  assert.equal(started.size, 1)
  win.state.focused = false
  win.emit('blur')
  assert.equal(started.size, 0)
  win.state.focused = true
  win.emit('focus')
  host().frames([wheel(0.6, 1)])
  assert.equal(started.size, 1)
  clock += 600000
  host().frames([wheel(0.6, 1), { index: 101, axes: [], buttons: [] }])
  assert.equal(started.size, 0)
  host().frames([wheel(0.6, 0)])
  assert.equal(started.size, 1)
  host().exit(null, 'SIGSEGV')
  assert.equal(started.size, 0)
  host().frames([wheel(0.6, 1)])
  win.emit('closed')
  assert.equal(started.size, 0)
})

test('a pad that rests exactly still lets the display sleep after ten minutes of heartbeats', () => {
  const clock = fakeClock()
  const started = new Set<number>()
  const blocker = {
    start: () => { started.add(started.size + 1); return started.size },
    stop: (id: number) => started.delete(id),
    isStarted: (id: number) => started.has(id),
  }
  const awake = displayKeeper({ blocker, now: clock.now })
  const { host } = supervised({ awake }, clock)
  host().frames([wheel()])
  host().frames([wheel(0, 1)])
  assert.equal(started.size, 1)
  // An unchanged pad sends no snapshot, only the heartbeat.
  for (let i = 0; i < 599; i++) { clock.advance(1000); host().say({ type: 'alive' }) }
  assert.equal(started.size, 1)
  clock.advance(1000)
  assert.equal(started.size, 0)
})

// The real host script over a real IPC channel, run by this Node binary.
test('the forked host reports SDL that cannot open and is not restarted', async () => {
  const win = fakeWindow()
  const warnings: string[] = []
  let spawned = 0
  await new Promise<void>(resolve => {
    startInput(win, {
      library: join(import.meta.dirname, 'missing', 'libSDL3.dylib'),
      spawn: (library: string) => {
        spawned++
        const child = forkHost(library, { execPath: process.execPath })
        child.once('exit', () => setTimeout(resolve, 50))
        return child
      },
      warn: (...parts: unknown[]) => { warnings.push(parts.join(' ')) },
    })
  })
  win.emit('closed')
  assert.equal(spawned, 1)
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /unavailable/)
})

const library = join(import.meta.dirname, '../node_modules/.cache/sandur', process.platform,
  process.platform === 'win32' ? 'SDL3.dll' : 'libSDL3.dylib')

test('the forked host opens SDL, streams a snapshot after focus and leaves on stop', {
  skip: existsSync(library) ? false : 'Prepare SDL with node scripts/package-desktop.mjs --prepare',
}, async () => {
  const child = forkHost(library, { execPath: process.execPath })
  const messages: Message[] = []
  const exited = new Promise<number | null>(resolve => child.once('exit', resolve))
  const seen = (type: string) => new Promise<void>(resolve => {
    const check = (message: Message) => { if (message.type === type) { child.off('message', check); resolve() } }
    child.on('message', check)
  })
  child.on('message', (message: Message) => messages.push(message))
  await seen('ready')
  child.send({ type: 'focus', focused: true })
  await seen('frames')
  assert.ok(Array.isArray(messages.find(m => m.type === 'frames')!.frames))
  child.send({ type: 'stop' })
  assert.equal(await exited, 0)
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
