import type { WebGLRenderer } from 'three'

// Pictures that a mission draws for itself before the lens draws the world: where a
// jet of water has been, how a puddle runs, earth that is dug. A job runs once for
// each drawn frame, on every quality, and also behind the loading card, so its
// programs link there. It must not move time: draw what update() has written down.

const jobs = new Set<(renderer: WebGLRenderer) => void>()
/** Call the result to take it away again. */
export function gpuJob(job: (renderer: WebGLRenderer) => void) {
  jobs.add(job)
  return () => { jobs.delete(job) }
}
export function runGpuJobs(renderer: WebGLRenderer) {
  if (!jobs.size) return
  const target = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel(), clear = renderer.autoClear
  renderer.autoClear = false
  try { for (const job of jobs) job(renderer) } finally {
    renderer.autoClear = clear
    renderer.setRenderTarget(target, face, mip)
  }
}
