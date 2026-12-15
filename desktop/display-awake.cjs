'use strict'

// Controller input does not reset the Windows idle timer, so the display can
// sleep in controller-only play. Ask for display power while native pads are
// in use, and let it go after ten idle minutes, on blur and on close.

// True when a device seen in both snapshots moved a button or an axis by more
// than the threshold. Digital buttons count on any change. A device that only
// appeared or disappeared does not count.
function moved(before, frames, threshold = 0.1) {
  const known = new Map(before.map(frame => [frame.index, frame]))
  const far = (values, old) => values.some((value, i) => Math.abs(value - (old[i] ?? 0)) > threshold)
  return frames.some(frame => {
    const old = known.get(frame.index)
    return !!old && (far(frame.buttons, old.buttons) || far(frame.axes, old.axes))
  })
}

// Compare against the last snapshot that counted, so slow steering adds up
// while axis noise below the threshold never does. New devices join quietly.
function padWatcher(threshold = 0.1) {
  let anchor = []
  return frames => {
    const active = moved(anchor, frames, threshold)
    const known = new Map(anchor.map(frame => [frame.index, frame]))
    anchor = active ? frames : frames.map(frame => known.get(frame.index) ?? frame)
    return active
  }
}

function displayKeeper({ blocker, now = Date.now, idleMs = 600000 }) {
  let id
  let last = 0
  const release = () => {
    if (id === undefined) return
    if (blocker.isStarted(id)) blocker.stop(id)
    id = undefined
  }
  return {
    activity() {
      last = now()
      if (id === undefined) id = blocker.start('prevent-display-sleep')
    },
    tick() {
      if (id !== undefined && now() - last >= idleMs) release()
    },
    release,
  }
}

module.exports = { moved, padWatcher, displayKeeper }
