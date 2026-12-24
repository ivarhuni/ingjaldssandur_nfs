// How a sound looks from far away: ten bands over eight steps of time, each as
// loudness against the sound's own top. Two weapons with prints that lie far
// apart can be told from each other with eyes shut.
import { bankRate, clipLoudness, drawClip, type ClipName } from '../../src/item-sound-bank'
import { band, db, psd } from './signal'

const edges = [30, 80, 160, 320, 640, 1200, 2200, 4000, 7500, 14000], steps = [0, .06, .13, .22, .35, .55, .85, 1.3, 2]
export function print(x: Float32Array, rate: number) {
  const out: number[] = []
  for (let s = 0; s < steps.length - 1; s++) {
    const cut = x.subarray(Math.round(steps[s] * rate), Math.round(steps[s + 1] * rate)), size = 1024, padded = new Float32Array(Math.max(size, cut.length))
    padded.set(cut)
    const power = psd(padded, size)
    for (let b = 0; b < edges.length - 1; b++) out.push(db(band(power, rate, edges[b], edges[b + 1]) + 1e-12))
  }
  const top = Math.max(...out)
  return out.map(v => Math.max(-36, v - top))
}
export const apart = (a: readonly number[], b: readonly number[]) => Math.sqrt(a.reduce((sum, v, i) => sum + (v - b[i]) ** 2, 0) / a.length)

interface Layer { readonly clip: ClipName; readonly lufs: number; readonly at: number; readonly rate?: number }
/** A cue mixed from its strips, as the game lays them. */
export function printOf(layers: readonly Layer[]) {
  const mix = new Float32Array(Math.round(2.1 * bankRate))
  for (const {clip, lufs, at, rate = 1} of layers) {
    const [left, right] = drawClip(clip), gain = 10 ** ((lufs - clipLoudness[clip]) / 20)
    for (let i = Math.round(at * bankRate), p = 0; i < mix.length && p < left.length - 1; i++, p += rate) mix[i] += gain * (left[Math.floor(p)] + right[Math.floor(p)])
  }
  return print(mix, bankRate)
}
