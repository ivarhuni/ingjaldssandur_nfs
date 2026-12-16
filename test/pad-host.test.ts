import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const { hostInput, mainQueuePump, unavailableExit } = require('../desktop/pad-host.cjs')

type Message = { type: string, [key: string]: unknown }
type Frame = { id: string, index: number, axes: number[], buttons: number[] }

function fakeTimers() {
  const pending = new Map<number, { run: () => void, ms: number }>()
  const repeating = new Map<number, () => void>()
  let next = 1
  return {
    pending, repeating,
    later: (run: () => void, ms: number) => { pending.set(next, { run, ms }); return next++ },
    cancel: (id: number) => { pending.delete(id) },
    every: (run: () => void) => { repeating.set(next, run); return next++ },
    stopEvery: (id: number) => { repeating.delete(id) },
    tick() {
      assert.equal(pending.size, 1)
      const [[id, timer]] = pending
      pending.delete(id)
      timer.run()
      return timer.ms
    },
  }
}

function host(frames: Frame[] = [], open?: () => unknown) {
  const sent: Message[] = [], polls: boolean[] = [], exits: number[] = [], events: string[] = []
  const timers = fakeTimers()
  let handler: (message: Message) => void = () => assert.fail('no handler')
  const motors: unknown[][] = []
  const pads = {
    frames, fail: false, stopped: 0, motors, motorFault: false, quiets: 0,
    rumble(index: number, request: unknown) {
      if (pads.motorFault) throw new Error('motor fault')
      motors.push([index, request])
      return true
    },
    quiet() {
      if (pads.motorFault) throw new Error('motor fault')
      pads.quiets++
    },
    poll(_now: unknown, rescan: boolean) {
      events.push('poll')
      polls.push(rescan)
      if (pads.fail) throw new Error('unplugged')
      return structuredClone(pads.frames)
    },
    stop() { pads.stopped++ },
  }
  hostInput({
    send: (message: Message) => sent.push(message),
    receive: (next: typeof handler) => { handler = next },
    open: open ?? ((library: string) => { assert.equal(library, 'SDL3.dll'); return pads }),
    library: 'SDL3.dll', pump: () => events.push('pump'),
    ...timers, exit: (code: number) => exits.push(code),
  })
  return { sent, polls, exits, events, timers, pads, tell: (message: Message) => handler(message),
    frames: () => sent.filter(m => m.type === 'frames').map(m => m.frames) }
}

const wheel = (steer = 0): Frame => ({ id: 'Wheel', index: 100, axes: [steer], buttons: [0] })

test('the host polls only while the game has focus and sends each changed snapshot', () => {
  const h = host([wheel()])
  assert.deepEqual(h.sent, [{ type: 'ready' }])
  assert.deepEqual(h.polls, [])
  h.tell({ type: 'focus', focused: true })
  // Focus scans for pads at once, and the main-queue pump runs before each poll.
  assert.deepEqual(h.polls, [true])
  assert.deepEqual(h.events, ['pump', 'poll'])
  assert.deepEqual(h.frames(), [[wheel()]])
  assert.equal(h.timers.tick(), 8)
  assert.equal(h.frames().length, 1)
  h.pads.frames = [wheel(0.5)]
  h.timers.tick()
  assert.deepEqual(h.frames().at(-1), [wheel(0.5)])
  h.tell({ type: 'focus', focused: true }) // A repeated focus is not a resume.
  assert.equal(h.timers.pending.size, 1)

  h.tell({ type: 'focus', focused: false })
  assert.equal(h.timers.pending.size, 0)
  h.tell({ type: 'focus', focused: true })
  // The parent cleared its snapshot on blur. Send the unchanged one again.
  assert.deepEqual(h.frames().at(-1), [wheel(0.5)])
  assert.equal(h.frames().length, 3)
  assert.deepEqual(h.polls.slice(-1), [true])

  h.pads.frames = []
  h.timers.tick()
  assert.deepEqual(h.frames().at(-1), [])
  assert.equal(h.timers.tick(), 250)
})

test('the host beats once a second, and stop releases SDL before it leaves', () => {
  const h = host([wheel()])
  assert.equal(h.timers.repeating.size, 1)
  const [beat] = h.timers.repeating.values()
  beat()
  assert.deepEqual(h.sent.at(-1), { type: 'alive' })
  h.tell({ type: 'focus', focused: true })
  h.tell({ type: 'stop' })
  assert.equal(h.pads.stopped, 1)
  assert.deepEqual(h.exits, [0])
  assert.equal(h.timers.pending.size, 0)
  assert.equal(h.timers.repeating.size, 0)
  h.tell({ type: 'focus', focused: true })
  h.tell({ type: 'stop' })
  assert.equal(h.pads.stopped, 1)
  assert.deepEqual(h.exits, [0])
})

test('SDL that cannot open is reported once and the host leaves cleanly', () => {
  const h = host([], () => { throw new Error('dlopen failed') })
  assert.equal(h.sent.length, 1)
  assert.equal(h.sent[0].type, 'unavailable')
  assert.match(String(h.sent[0].message), /dlopen failed/)
  // The exit code alone tells the supervisor not to retry.
  assert.deepEqual(h.exits, [unavailableExit])
  assert.notEqual(unavailableExit, 0)
  assert.notEqual(unavailableExit, 1)
  assert.equal(h.timers.repeating.size, 0)
})

test('a polling failure is reported and the host exits for a restart', () => {
  const h = host([wheel()])
  h.tell({ type: 'focus', focused: true })
  h.pads.fail = true
  h.timers.tick()
  assert.equal(h.sent.at(-1)!.type, 'failed')
  assert.match(String(h.sent.at(-1)!.message), /unplugged/)
  assert.equal(h.pads.stopped, 1)
  assert.deepEqual(h.exits, [1])
  assert.equal(h.timers.pending.size, 0)
})

test('the main-queue pump drains the default run loop mode only on macOS', () => {
  assert.equal(mainQueuePump('win32', () => assert.fail('no koffi on Windows')), undefined)
  assert.equal(mainQueuePump('darwin', () => { throw new Error('no koffi') }), undefined)
  const runs: unknown[][] = []
  let results = [4, 4, 1]
  const koffi = { load: (path: string) => {
    assert.match(path, /CoreFoundation\.framework\/CoreFoundation$/)
    return { func(signature: string) {
      if (signature.includes('CFStringCreateWithCString')) {
        return (allocator: unknown, text: string, encoding: number) => {
          assert.equal(allocator, null)
          assert.equal(encoding, 0x08000100)
          return { mode: text }
        }
      }
      assert.match(signature, /int32_t CFRunLoopRunInMode\(void \*mode, double seconds, bool returnAfterSourceHandled\)/)
      return (...args: unknown[]) => { runs.push(args); return results.shift() ?? 4 }
    } }
  } }
  const pump = mainQueuePump('darwin', () => koffi)
  pump()
  assert.deepEqual(runs, Array(3).fill([{ mode: 'kCFRunLoopDefaultMode' }, 0, true]))
  results = []
  runs.length = 0
  pump() // A busy queue cannot hold the poll for long.
  assert.equal(runs.length, 16)
})

test('rumble reaches SDL only while the game has focus, and a motor fault restarts the host', () => {
  const h = host([wheel()])
  const effect = { type: 'rumble', index: 100, low: .5, high: .25, ms: 60 }
  h.tell(effect)
  assert.deepEqual(h.pads.motors, [])
  h.tell({ type: 'focus', focused: true })
  h.tell(effect)
  assert.deepEqual(h.pads.motors, [[100, effect]])
  h.tell({ type: 'focus', focused: false })
  h.tell(effect)
  assert.equal(h.pads.motors.length, 1)
  h.tell({ type: 'focus', focused: true })
  h.pads.motorFault = true
  h.tell(effect)
  assert.equal(h.sent.at(-1)!.type, 'failed')
  assert.deepEqual(h.exits, [1])
})

test('losing focus stops every motor at once, and a stop request passes without focus', () => {
  const h = host([wheel()])
  h.tell({ type: 'focus', focused: true })
  h.tell({ type: 'rumble', index: 100, low: 1, high: 1, ms: 100 })
  assert.equal(h.pads.quiets, 0)
  // SDL would end the pulse during a poll, but polling stops with focus.
  h.tell({ type: 'focus', focused: false })
  assert.equal(h.pads.quiets, 1)
  const stop = { type: 'rumble', index: 100, low: 0, high: 0, ms: 0 }
  h.tell({ type: 'rumble', index: 100, low: 0, high: .1, ms: 50 })
  h.tell({ type: 'rumble', index: 100, low: 0, high: 0, ms: 50, left: 0, right: .2 })
  h.tell(stop)
  assert.deepEqual(h.pads.motors.slice(1), [[100, stop]])
  h.pads.motorFault = true
  h.tell({ type: 'focus', focused: false })
  assert.equal(h.sent.at(-1)!.type, 'failed')
  assert.deepEqual(h.exits, [1])
})
