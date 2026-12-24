import { raceStunts } from './race-stunts'
import type { Track } from './types'

// Metres from the first wet gravel to the deepest part. The two banks run
// at a slight diagonal, so an inside tyre can reach the ford before its pair.
export const fordLip = 2.5
// Shared by the water mesh and the wake's vertex shader.
const lean = .14, swell = .52, frequency = .69, ripple = .23, fine = 1.71
export const fordShore = (x: number) => lean*x + swell*Math.sin(frequency*x) + ripple*Math.sin(fine*x)
export const shoreShader = /* glsl */ `
  float shore(float x) {
    return ${lean.toFixed(2)}*x + ${swell.toFixed(2)}*sin(${frequency.toFixed(2)}*x)
           + ${ripple.toFixed(2)}*sin(${fine.toFixed(2)}*x);
  }
`
export const shoreReach = (half: number) => lean*half + swell + ripple

function rise(t: number) {
  const u = Math.max(0,Math.min(1,t))
  return u*u*(3-2*u)
}

/** Normalised immersion for tyre sound and dry gravel suppression. */
export function fordDepth(track: Track, distance: number, lateral = 0) {
  const d = distance % track.length
  const station = d < 0 ? d + track.length : d
  const bank = track.width / 2 + 1.8 - Math.abs(lateral)
  if (bank <= 0) return 0
  const {fords, jumps} = raceStunts(track)
  for (const {start, end} of fords) {
    if (station < start - 3 || station > end + 3) continue
    // Whoever leaps over a ford stays dry.
    if (jumps.some(jump => jump.start < start && jump.end > end)) continue
    const at = station - fordShore(lateral)
    return rise(Math.min(at - start, end - at) / fordLip) * rise(bank / .74)
  }
  return 0
}
