'use strict'

// SDL runs in this separate process: the game's own executable started in
// Node mode (ELECTRON_RUN_AS_NODE) by desktop/native-input.cjs, which
// supervises it. Two reasons:
// - On macOS, SDL's HID enumeration spins the calling thread's run loop in
//   its default mode (hidapi mac/hid.c, process_pending_events). On the
//   Electron main thread that delivered AppKit window notifications whose
//   observers run JavaScript while koffi had switched to its own call stack,
//   and V8 stopped the game with SIGTRAP. Nothing on this process's run loop
//   calls JavaScript.
// - Any native fault in SDL or a driver ends this process only. The game then
//   falls back to browser gamepads while the supervisor restarts it.
//
// Messages to the parent: ready, alive, frames {frames}, unavailable {message}
// and failed {message}. Messages from the parent: focus {focused}, stop and
// rumble {index, low, high, ms, left?, right?}, with strengths from 0 to 1.
// The motors stop when focus goes, and a request that only stops them is
// accepted at any time.

const describe = error => String(error?.stack ?? error?.message ?? error)
// The exit code when SDL cannot open, so the supervisor does not retry even
// if the 'unavailable' message is lost as the process leaves. It must match
// unavailableExit in desktop/native-input.cjs.
const unavailableExit = 78
const silent = request => !request.low && !request.high && !request.left && !request.right

// SDL's GameController backend receives connections and input on the main
// dispatch queue. The game's main process drained it through its own run loop.
// A Node process does not, so drain it between polls. Returns undefined when
// it does not apply.
function mainQueuePump(platform, load = () => require('koffi')) {
  if (platform !== 'darwin') return undefined
  try {
    const cf = load().load('/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation')
    const string = cf.func('void *CFStringCreateWithCString(void *allocator, const char *text, uint32_t encoding)')
    const run = cf.func('int32_t CFRunLoopRunInMode(void *mode, double seconds, bool returnAfterSourceHandled)')
    // The value of kCFRunLoopDefaultMode. Run loops look modes up by name.
    const mode = string(null, 'kCFRunLoopDefaultMode', 0x08000100) // kCFStringEncodingUTF8
    if (!mode) return undefined
    const handledSource = 4 // kCFRunLoopRunHandledSource
    return () => {
      for (let i = 0; i < 16 && run(mode, 0, true) === handledSource; i++) { /* drain */ }
    }
  } catch {
    return undefined
  }
}

// `open` is openJoysticks from joysticks.cjs. Timers and `exit` are
// injectable for tests. Polling runs only while the game window has focus.
function hostInput({
  send, receive, open, library, pump,
  later = setTimeout, cancel = clearTimeout, every = setInterval, stopEvery = clearInterval,
  exit = code => process.exit(code), heartbeatMs = 1000,
}) {
  let joysticks
  try {
    joysticks = open(library)
  } catch (error) {
    send({ type: 'unavailable', message: describe(error) })
    exit(unavailableExit)
    return
  }

  let active = false
  let finished = false
  let timer
  let previous = ''
  const beat = every(() => send({ type: 'alive' }), heartbeatMs)

  function finish(code) {
    if (finished) return
    finished = true
    active = false
    cancel(timer)
    stopEvery(beat)
    try { joysticks.stop() } catch { /* The process is leaving anyway. */ }
    exit(code)
  }

  function fault(error) {
    send({ type: 'failed', message: describe(error) })
    finish(1)
  }

  function poll(rescan = false) {
    cancel(timer)
    timer = undefined
    if (!active) return
    let frames
    try {
      pump?.()
      frames = joysticks.poll(undefined, rescan)
    } catch (error) {
      fault(error)
      return
    }
    const state = JSON.stringify(frames)
    if (state !== previous) send({ type: 'frames', frames })
    previous = state
    // Pads poll at 125 Hz. Without one, discovery runs at 4 Hz.
    timer = later(poll, frames.length ? 8 : 250)
  }

  receive(message => {
    if (finished) return
    if (message?.type === 'focus') {
      const resumed = !!message.focused && !active
      active = !!message.focused
      if (!active) {
        cancel(timer)
        timer = undefined
        // SDL ends a timed pulse only while polling, which stops here.
        try {
          joysticks.quiet()
        } catch (error) {
          fault(error)
        }
        return
      }
      // A pad may have changed while the game was in the background. The
      // parent cleared its snapshot on blur, so always send the next one.
      if (resumed) {
        previous = ''
        poll(true)
      }
    } else if (message?.type === 'stop') {
      finish(0)
    } else if (message?.type === 'rumble' && (active || silent(message))) {
      // Unsupported or vanished devices report false. A throw is a fault.
      try {
        joysticks.rumble(message.index, message)
      } catch (error) {
        fault(error)
      }
    }
  })
  send({ type: 'ready' })
}

function main() {
  const { openJoysticks } = require('./joysticks.cjs')
  let handler
  const send = message => {
    if (!process.connected) return
    try { process.send(message) } catch { /* The parent has gone. */ }
  }
  process.on('message', message => handler?.(message))
  // The game quit or crashed. Release the devices and leave.
  process.on('disconnect', () => handler?.({ type: 'stop' }))
  process.on('uncaughtException', error => {
    send({ type: 'failed', message: describe(error) })
    process.exit(1)
  })
  hostInput({
    send, receive: next => { handler = next }, open: openJoysticks,
    library: process.argv[2], pump: mainQueuePump(process.platform),
  })
}

if (require.main === module) main()

module.exports = { hostInput, mainQueuePump, unavailableExit }
