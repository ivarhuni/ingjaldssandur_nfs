// What makes a sound a siren: one narrow line that stands alone above the noise
// round it, between 250 Hz and 6 kHz, and is held or slides. direction: a tone
// held over .6 s, or one that bends by more than two semitones, never sounds.
export interface Line { at: number; long: number; from: number; to: number; low: number; high: number; semitones: number; over: number; share: number }

const size = 2048
const window = Float64Array.from({length: size}, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / size))
const turn = Array.from({length: size / 2}, (_, i) => [Math.cos(2 * Math.PI * i / size), -Math.sin(2 * Math.PI * i / size)] as const)
const swap = Uint16Array.from({length: size}, (_, i) => { let r = 0; for (let b = 1, k = i; b < size; b <<= 1, k >>= 1) r = r << 1 | k & 1; return r })
const re = new Float64Array(size), im = new Float64Array(size)
function power(x: ArrayLike<number>, from: number, out: Float64Array) {
  for (let i = 0; i < size; i++) { re[swap[i]] = (x[from + i] ?? 0) * window[i]; im[i] = 0 }
  for (let half = 1; half < size; half <<= 1) for (let i = 0; i < size; i += 2 * half) for (let k = 0; k < half; k++) {
    const [c, s] = turn[k * size / (2 * half)], a = i + k, b = a + half
    const r = re[b] * c - im[b] * s, j = re[b] * s + im[b] * c
    re[b] = re[a] - r; im[b] = im[a] - j; re[a] += r; im[a] += j
  }
  for (let k = 0; k <= size / 2; k++) out[k] = re[k] ** 2 + im[k] ** 2
}
// As an ear weighs it.
const weigh = (f: number) => { const q = f * f || 1e-9; return (12194 ** 2 * q * q / ((q + 20.6 ** 2) * Math.sqrt((q + 107.7 ** 2) * (q + 737.9 ** 2)) * (q + 12194 ** 2))) ** 2 }

/** Every narrow line in a sound: a peak 12 dB over its neighbourhood that holds at least a fiftieth of what is heard then. */
export function lines(x: ArrayLike<number>, rate: number, {over = 12, share = -17, low = 250, high = 6000, hop = Math.round(rate / 125)} = {}): Line[] {
  const step = rate / size, frame = new Float64Array(size / 2 + 1), logs = new Float64Array(size / 2 + 2)
  const weights = Float64Array.from({length: size / 2 + 1}, (_, k) => weigh(k * step))
  interface Track { f: number[]; over: number[]; share: number[]; first: number; last: number }
  let live: Track[] = [], count = 0
  const done: Track[] = [], all: {total: number; peaks: [f: number, over: number, share: number][]}[] = []
  let loudest = 0
  for (let from = -size / 2; from < x.length - size / 4; from += hop) {
    power(x, from, frame)
    let total = 0
    logs[0] = 0
    for (let k = 0; k <= size / 2; k++) { total += frame[k] * weights[k]; logs[k + 1] = logs[k] + Math.log(frame[k] + 1e-14) }
    loudest = Math.max(loudest, total)
    const peaks: [number, number, number][] = []
    for (let k = Math.ceil(low / step); k <= Math.min(size / 2 - 3, high / step); k++) {
      if (frame[k] < frame[k - 1] || frame[k] < frame[k + 1]) continue
      const half = Math.max(7, Math.round(k * .14)), a = Math.max(0, k - half), b = Math.min(size / 2, k + half)
      const around = (logs[b + 1] - logs[a] - (logs[k + 3] - logs[k - 2])) / (b - a + 1 - 5)
      const above = 4.342945 * (Math.log(frame[k] + 1e-14) - around)
      const part = 10 * Math.log10((frame[k - 1] + frame[k] + frame[k + 1]) * weights[k] / (total + 1e-14) + 1e-9)
      if (above < over || part < share) continue
      const p = Math.log(frame[k - 1] + 1e-14), q = Math.log(frame[k] + 1e-14), r = Math.log(frame[k + 1] + 1e-14)
      peaks.push([(k + .5 * (p - r) / (p - 2 * q + r || 1)) * step, above, part])
    }
    all.push({total, peaks})
  }
  for (const {total, peaks} of all) {
    if (total < loudest * 1e-4) peaks.length = 0
    const free = new Set(peaks)
    for (const line of live) {
      const f = line.f.at(-1)!, was = line.f.at(-4), guess = was ? f * (f / was) ** (1 / 3) : f
      let best: [number, number, number] | undefined
      for (const p of free) if (Math.abs(p[0] - guess) < Math.max(1.5 * step, guess * .05) && (!best || Math.abs(p[0] - guess) < Math.abs(best[0] - guess))) best = p
      if (!best) continue
      free.delete(best)
      line.f.push(best[0]); line.over.push(best[1]); line.share.push(best[2]); line.last = count
    }
    for (const p of free) live.push({f: [p[0]], over: [p[1]], share: [p[2]], first: count, last: count})
    done.push(...live.filter(l => count - l.last > 5))
    live = live.filter(l => count - l.last <= 5)
    count++
  }
  const mid = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1]
  return [...done, ...live].map(l => {
    // Three frames in a row are one reading, so a single stray one bends nothing.
    const f = l.f.length < 5 ? l.f : l.f.slice(1, -1).map((_, i) => mid(l.f.slice(i, i + 3)))
    const lowest = Math.min(...f), highest = Math.max(...f)
    return {at: Math.max(0, l.first * hop / rate - size / rate / 2), long: (l.last - l.first + 1) * hop / rate, from: f[0], to: f.at(-1)!, low: lowest, high: highest,
      semitones: 12 * Math.log2(highest / lowest), over: mid(l.over), share: mid(l.share)}
  }).filter(l => l.long >= .08)
}

// The analysis itself smears a click over its own window.
const smear = size / 2
/** The lines that make a siren of it: held over .6 s, or bent by more than two semitones for longer than a blow lasts. */
export const sirenLines = (x: ArrayLike<number>, rate: number, held = .6, o?: Parameters<typeof lines>[2]) =>
  lines(x, rate, o).filter(l => l.long - smear / rate > held || l.semitones > 2.2 && l.long - smear / rate > .12)
export const tell = (l: Line) => `${l.at.toFixed(2)} s: ${l.from.toFixed(0)} to ${l.to.toFixed(0)} Hz for ${l.long.toFixed(2)} s, ${l.semitones.toFixed(1)} semitones, ${l.over.toFixed(0)} dB over its neighbours, ${l.share.toFixed(0)} dB of the whole`
