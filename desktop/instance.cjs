'use strict'

// Two games on one profile would both write its saves and caches. On macOS
// and Windows a second launch hands over to the running game. Electron keeps
// the lock in userData, so call this after configureIdentity(app): each
// --user-data-dir profile, such as a benchmark's scratch profile, keeps its own.
function claimInstance(app, platform, focus) {
  if (platform !== 'win32' && platform !== 'darwin') return true
  const primary = app.requestSingleInstanceLock()
  if (primary) app.on('second-instance', () => focus())
  return primary
}

// Restore and focus the running game for a second launch. A window that is
// still loading stays hidden until its own ready-to-show.
function focusWindow(win) {
  if (!win || win.isDestroyed()) return
  if (win.isMinimized()) win.restore()
  else if (!win.isVisible()) return
  win.focus()
}

module.exports = { claimInstance, focusWindow }
