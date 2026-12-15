'use strict'

const clamp = (value, low, high) => Math.min(high, Math.max(low, value))

// The first window fits the primary work area (1366 x 728 on a 1366 x 768
// screen, about 1280 x 672 at 1920 x 1080 and 150 %), up to 1440 x 900. It
// never goes below the 900 x 560 minimum, so no untested layout appears.
function fitWindow(workArea, preferred = { width: 1440, height: 900 }, minimum = { width: 900, height: 560 }) {
  return {
    width: clamp(workArea.width, minimum.width, preferred.width),
    height: clamp(workArea.height, minimum.height, preferred.height),
    minWidth: minimum.width,
    minHeight: minimum.height,
  }
}

module.exports = { fitWindow }
