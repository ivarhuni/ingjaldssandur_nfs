'use strict'

const path = require('node:path')
const { padWatcher } = require('./display-awake.cjs')

function sdlLibrary(app, platform, resourcesPath) {
  const native = app.isPackaged
    ? path.join(resourcesPath, 'native')
    : path.join(app.getAppPath(), 'node_modules', '.cache', 'sandur', platform)
  return path.join(native, platform === 'win32' ? 'SDL3.dll' : 'libSDL3.dylib')
}

// Start desktop/pad-host.cjs with the game's own executable in Node mode.
// SDL never loads into the game's main process. The host takes no Node
// options or flags from the game, such as an inspector a test harness added.
function forkHost(library, { fork = require('node:child_process').fork, execPath = process.execPath, env = process.env } = {}) {
  const { NODE_OPTIONS, ...inherited } = env
  return fork(path.join(__dirname, 'pad-host.cjs'), [library], {
    execPath,
    execArgv: [],
    env: { ...inherited, ELECTRON_RUN_AS_NODE: '1', SANDUR_PAD_HOST: '1' },
    // The host reports its own errors over IPC. Leave no pipe to fill up.
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    windowsHide: true,
  })
}

const unavailable = 'Native joystick input unavailable. Keyboard and browser gamepads remain active.'
// The host's exit code when SDL cannot open. It must match unavailableExit
// in desktop/pad-host.cjs, which this process never loads.
const unavailableExit = 78

// A request that only stops motors.
const silent = request => !request.low && !request.high && !request.left && !request.right

// Accept only finite strengths from 0 to 1, a pad index and at most 5 s.
function rumbleRequest(index, effect) {
  const level = value => typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0
  if (!Number.isInteger(index) || index < 0 || typeof effect !== 'object' || effect === null) return undefined
  const ms = typeof effect.ms === 'number' && Number.isFinite(effect.ms) ? Math.round(Math.min(5000, Math.max(0, effect.ms))) : 0
  const request = { type: 'rumble', index, low: level(effect.low), high: level(effect.high), ms }
  if ('left' in effect || 'right' in effect) Object.assign(request, { left: level(effect.left), right: level(effect.right) })
  return request
}

// Send SDL wheels, pedals and controllers to the focused game. SDL runs in a
// supervised child process (desktop/pad-host.cjs). Whenever it is not
// delivering, the game receives an empty snapshot and keeps using the
// keyboard and browser gamepads. A host that exits or stops answering is
// restarted after each delay in `backoff`, then abandoned for the session.
// A host has `startMs` for its first message, then `silenceMs` between
// messages. A host that ran for `stableMs` starts the count again.
// `awake`, a displayKeeper, is optional. Returns rumble(index, effect) for
// the game's motor requests, which reach SDL only while the window has
// focus. A request that stops the motors always passes. With `scanAtStart`
// a new host scans for devices before the window has had focus, so a check
// that opens the game without focus still exercises SDL. Nothing it finds
// reaches the game until the window has focus.
function startInput(win, {
  library, spawn = forkHost, awake,
  later = setTimeout, cancel = clearTimeout, now = Date.now, warn = console.warn,
  backoff = [500, 2000, 8000], stableMs = 60000, silenceMs = 5000, startMs = 30000, lateMs = 3000,
  scanAtStart = false,
}) {
  let host
  let closed = false
  let abandoned = false
  let failures = 0
  let started = 0
  let heard = 0
  let answered = false
  let ticked = now()
  let restart
  let watchdog
  let previous = ''
  let latest = []
  const active = awake && padWatcher()
  const focused = () => !win.isDestroyed() && win.isFocused()
  const send = frames => {
    if (!win.isDestroyed()) win.webContents.send('sandur:joysticks', frames)
  }
  function forward(frames) {
    const state = JSON.stringify(frames)
    if (state !== previous) send(frames)
    previous = state
    if (awake) {
      if (active(frames)) awake.activity()
      awake.tick()
    }
  }
  // Stop native input at once. Browser gamepads cover the same pads.
  function clear() {
    latest = []
    previous = ''
    awake?.release()
    send([])
  }
  function tell(message) {
    if (!host?.connected || host.killed) return
    try { host.send(message) } catch { /* Its exit restarts it. */ }
  }

  function launch() {
    restart = undefined
    if (closed || abandoned) return
    let child
    try {
      child = spawn(library)
    } catch (error) {
      host = undefined
      return failed(error)
    }
    host = child
    answered = false
    started = heard = now()
    child.on('message', message => receive(child, message))
    child.on('error', error => ended(child, error))
    child.once('exit', (code, signal) => ended(child, signal ?? code))
    tell({ type: 'focus', focused: scanAtStart || focused() })
  }

  function receive(child, message) {
    if (child !== host || child.killed) return
    heard = now()
    answered = true
    if (message?.type === 'frames' && Array.isArray(message.frames)) {
      latest = message.frames
      if (focused()) forward(latest)
    } else if (message?.type === 'unavailable') {
      abandoned = true
      warn(unavailable, message.message)
    } else if (message?.type === 'failed') {
      warn('Native joystick polling failed.', message.message)
    }
  }

  function ended(child, reason) {
    if (child !== host) return
    host = undefined
    clear()
    // The exit code stands in for an 'unavailable' message lost on exit.
    if (reason === unavailableExit && !abandoned) {
      abandoned = true
      warn(unavailable)
    }
    if (closed || abandoned) return
    failed(reason)
  }

  function failed(reason) {
    if (now() - started >= stableMs) failures = 0
    const delay = backoff[failures++]
    if (delay === undefined) {
      abandoned = true
      warn('Native joystick input stopped after repeated failures. Keyboard and browser gamepads remain active.', reason)
      return
    }
    warn(`Native joystick input stopped (${reason?.message ?? reason}). Restarting in ${delay} ms.`)
    restart = later(launch, delay)
  }

  // A host stuck inside a native call would leave its last input held. The
  // same tick lets the display sleep once pads have rested, even when the
  // host sends no new snapshot.
  function watch() {
    watchdog = later(watch, 1000)
    const time = now()
    awake?.tick()
    // A tick this late means the game was stopped as well: sleep, a debugger
    // or a clock change. Give the host a fresh allowance instead of a kill.
    const late = time - ticked > 1000 + lateMs
    ticked = time
    if (late) {
      heard = time
      return
    }
    if (!host || host.killed || time - heard <= (answered ? silenceMs : startMs)) return
    warn(answered ? 'Native joystick input stopped responding.' : 'Native joystick input did not start in time.')
    const stuck = host
    clear()
    try { stuck.kill('SIGKILL') } catch { /* Already gone. */ }
  }

  const onFocus = () => {
    previous = ''
    tell({ type: 'focus', focused: true })
  }
  const onBlur = () => {
    tell({ type: 'focus', focused: false })
    clear()
  }
  // A reload (a language change or a recovery) starts a new preload with no
  // devices. Send the unchanged snapshot to the new document.
  win.webContents.on('dom-ready', () => {
    previous = ''
    if (focused() && host) forward(latest)
  })
  win.on('focus', onFocus)
  win.on('blur', onBlur)
  win.once('closed', () => {
    closed = true
    cancel(restart)
    cancel(watchdog)
    awake?.release()
    win.off('focus', onFocus)
    win.off('blur', onBlur)
    const child = host
    tell({ type: 'stop' })
    // The host also leaves when the game exits and its IPC channel closes.
    if (child) later(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL') }, 2000)
  })
  launch()
  watch()
  return {
    rumble(index, effect) {
      const request = rumbleRequest(index, effect)
      if (request && !closed && (focused() || silent(request))) tell(request)
    },
  }
}

// Resolves once the window has painted, or after timeoutMs, because a window
// that is never shown (SANDUR_BACKGROUND_TEST=1) may never report it. Create
// it before loadURL so the event cannot be missed. Off Windows it resolves at
// once, which keeps the existing order there.
function afterFirstPaint(win, { platform, timeoutMs = 3000, later = setTimeout, cancel = clearTimeout }) {
  if (platform !== 'win32') return Promise.resolve('skipped')
  return new Promise(resolve => {
    let timer
    const painted = () => {
      cancel(timer)
      resolve('painted')
    }
    win.once('ready-to-show', painted)
    timer = later(() => {
      win.off('ready-to-show', painted)
      resolve('timeout')
    }, timeoutMs)
  })
}

module.exports = { sdlLibrary, forkHost, startInput, afterFirstPaint, rumbleRequest }
