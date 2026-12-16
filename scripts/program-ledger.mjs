// A program that links after the race begins stalls that frame while the
// driver compiles it. The line-up warms everything the race can draw, so
// the link count when the HUD appears must equal the count after the run.
// This counts links directly, beside Three's program count from the bench
// hook. The first two functions run in the game page; pass them to evaluate.

// Count every program link in the page from now on. Install it after the
// page loads and before the race starts loading. Repeat calls keep counting.
export function countProgramLinks() {
  if (globalThis.sandurProgramLinks !== undefined) return globalThis.sandurProgramLinks
  globalThis.sandurProgramLinks = 0
  for (const context of [globalThis.WebGL2RenderingContext, globalThis.WebGLRenderingContext]) {
    const gl = context?.prototype
    if (!gl) continue
    const link = gl.linkProgram
    gl.linkProgram = function (program) {
      globalThis.sandurProgramLinks++
      return link.call(this, program)
    }
  }
  return 0
}

export function readProgramLinks() {
  return globalThis.sandurProgramLinks ?? null
}

// Undefined when nothing linked during the run, else the failure message.
export function ledgerVerdict(start, end) {
  if (!Number.isInteger(start) || !Number.isInteger(end)) return 'no program link count; install countProgramLinks before the race'
  return end === start ? undefined : (end - start) + ' program links after the HUD appeared (' + start + ' to ' + end + ')'
}
