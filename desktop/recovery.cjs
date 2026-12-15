'use strict'

// Draft wording, pending native review: Icelandic first, then English.
const lossText = 'Skjákortið hætti ítrekað að svara. Endurræstu leikinn.\n\n' +
  'The graphics driver stopped responding several times. Please restart the game.'

// A lost renderer leaves an empty window that cannot recover by itself, so
// reload the game to its menu. A lost GPU process is left to the game: its
// webglcontextlost and webglcontextrestored handlers (src/main.ts) show the
// recovery screen and reload to the menu exactly once, and a second reload
// from here would interrupt that. Both kinds of loss count towards one loop
// guard: more than `limit` losses within `windowMs` call giveUp() once, and
// nothing reloads after that.
function watchForLoss({ app, win, load, giveUp, now = Date.now, later = setTimeout,
  limit = 2, windowMs = 120000, delayMs = 500, warn = console.warn }) {
  const contents = win.webContents
  const losses = []
  let quitting = false
  let stopped = false

  // Counts one loss. False once nothing more should happen: the game is
  // quitting, the window is gone or giveUp() has run.
  function count() {
    if (quitting || stopped || win.isDestroyed()) return false
    const at = now()
    while (losses.length && at - losses[0] >= windowMs) losses.shift()
    losses.push(at)
    if (losses.length <= limit) return true
    stopped = true
    giveUp()
    return false
  }

  function rendererLost() {
    if (!count()) return
    later(() => {
      if (quitting || stopped || win.isDestroyed()) return
      const failed = error => warn('Reload after a lost renderer failed.', error)
      try { Promise.resolve(load()).catch(failed) } catch (error) { failed(error) }
    }, delayMs)
  }

  const renderer = (_event, details) => { if (details?.reason !== 'clean-exit') rendererLost() }
  // Counted only: the game returns to its menu by itself.
  const child = (_event, details) => { if (details?.type === 'GPU' && details.reason !== 'clean-exit') count() }
  const quit = () => { quitting = true }
  contents.on('render-process-gone', renderer)
  app.on('child-process-gone', child)
  app.on('before-quit', quit)
  return () => {
    contents.off('render-process-gone', renderer)
    app.off('child-process-gone', child)
    app.off('before-quit', quit)
  }
}

module.exports = { watchForLoss, lossText }
