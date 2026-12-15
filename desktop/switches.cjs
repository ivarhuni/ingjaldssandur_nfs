'use strict'

// Chromium switches for the game, applied before the app is ready.
function chromiumSwitches(platform, env, argv) {
  if (platform !== 'win32') return []
  const switches = []
  // Chromium rasterises the HTML HUD with Skia on the same ANGLE/D3D11 GPU
  // thread as WebGL. New HUD states compile Skia shader variants there at draw
  // time, which the program cache does not keep, so Brekka stalled for 33-37 ms
  // a few seconds into every race, even with a warm profile. Software raster
  // runs on worker threads and removed the stall in one measured Brekka run on
  // one desktop. WebGL stays on the GPU. SANDUR_GPU_RASTER=1 or
  // --sandur-gpu-raster keeps Chromium's GPU raster for players and A/B timing.
  // Chromium's own --enable-gpu-rasterization cannot undo the disable switch.
  // See production/windows.md.
  const gpuRaster = env.SANDUR_GPU_RASTER === '1' || argv.includes('--sandur-gpu-raster')
  if (!gpuRaster) switches.push('disable-gpu-rasterization')
  // Intended to put hybrid laptops on the discrete GPU. Unverified on Windows.
  switches.push('force_high_performance_gpu')
  return switches
}

module.exports = { chromiumSwitches }
