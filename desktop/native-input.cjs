'use strict'

const path = require('node:path')
const { padWatcher } = require('./display-awake.cjs')

function sdlLibrary(app, platform, resourcesPath) {
  const native = app.isPackaged
    ? path.join(resourcesPath, 'native')
    : path.join(app.getAppPath(), 'node_modules', '.cache', 'sandur', platform)
  return path.join(native, platform === 'win32' ? 'SDL3.dll' : 'libSDL3.dylib')
}

// Send SDL wheels, pedals and controllers to the focused game. `open` is
// openJoysticks from joysticks.cjs. `awake`, a displayKeeper, is optional.
function startInput(win, { open, library, awake, later = setTimeout, cancel = clearTimeout, warn = console.warn }) {
  let joysticks
  try {
    joysticks = open(library)
  } catch (error) {
    warn('Native joystick input unavailable. Keyboard and browser gamepads remain active.', error)
    return
  }

  let timer
  let previous = ''
  const active = awake && padWatcher()
  const send = frames => win.webContents.send('sandur:joysticks', frames)
  // A pad may have changed while the game was in the background. Scan now
  // instead of sending an empty snapshot until the next discovery interval.
  const onFocus = () => poll(true)
  function poll(rescan = false) {
    cancel(timer)
    if (win.isDestroyed() || !win.isFocused()) return
    try {
      const frames = joysticks.poll(undefined, rescan)
      const state = JSON.stringify(frames)
      if (state !== previous) send(frames)
      previous = state
      if (awake) {
        if (active(frames)) awake.activity()
        awake.tick()
      }
      timer = later(poll, frames.length ? 8 : 250)
    } catch (error) {
      warn('Native joystick polling failed.', error)
      send([])
      joysticks.stop()
      awake?.release()
      win.off('focus', onFocus)
    }
  }

  // A reload (a language change or a recovery) starts a new preload with no
  // devices. Send the unchanged snapshot to the new document on the next poll.
  win.webContents.on('dom-ready', () => { previous = '' })
  win.on('focus', onFocus)
  win.on('blur', () => {
    cancel(timer)
    previous = ''
    awake?.release()
    send([])
  })
  win.once('closed', () => {
    cancel(timer)
    awake?.release()
    joysticks.stop()
  })
  poll()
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

module.exports = { sdlLibrary, startInput, afterFirstPaint }
