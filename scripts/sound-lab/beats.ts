// Finds the beat of every song in public/soundtrack and writes
// src/soundtrack-beats.ts, so the race's drum fill meets the song. Only numbers
// leave this script; the songs stay as they are.
//
//   npx tsx scripts/sound-lab/beats.ts            needs ffmpeg
//   npx tsx scripts/sound-lab/beats.ts --listen rush-hour,mind-killer
//
// --listen plays a song in the headless shell the way the game does and measures
// how far what sounds is from what the element says, in milliseconds.
//
// One steady tempo is fitted to the whole song. A song that wanders from it, as
// a band without a click does, gets no line and the fill keeps its own tempo.
import { execFile } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { soundtrack } from '../../src/soundtrack-list'
import { Filter } from '../../src/strip'

const frames = 200   // onset readings a second
const shortest = .3, longest = .6

/** How much starts at each moment: the rises of four bands, the drums' ones weighted up. */
export function onsets(x: Float32Array, rate: number) {
  const n = Math.floor(x.length / rate * frames), out = new Float32Array(n), hop = rate / frames
  for (const [hz, q, weight] of [[70, .8, 2], [240, .8, 1.2], [1700, .7, 1], [.36 * rate, .7, .6]]) {
    const f = new Filter(hz, q, rate)
    let level = 0, before = -12, at = 0
    for (let k = 0; k < n; k++) {
      const end = Math.round((k + 1) * hop)
      let top = 0
      for (; at < end; at++) top = Math.max(top, Math.abs(f.tick(x[at]).band))
      level = Math.max(top, level * .87)
      const now = Math.log(level + 3e-3)
      if (k) out[k] += weight * Math.max(0, now - before)
      before = now
    }
  }
  return out
}

/** The steady beat that fits best: its length, one beat's time and how far the song strays from it. */
export function findBeat(x: Float32Array, rate: number) {
  const o = onsets(x, rate), n = o.length, mean = o.reduce((a, b) => a + b, 0) / n
  // A steady pulse adds up at its own frequency over the whole song.
  const pull = (hz: number, from = 0, to = n) => {
    const w = 2 * Math.PI * hz / frames, c = Math.cos(w), s = Math.sin(w)
    let re = 0, im = 0, a = Math.cos(w * from), b = Math.sin(w * from)
    for (let i = from; i < to; i++) { const v = o[i] - mean; re += v * a; im += v * b; const t = a * c - b * s; b = b * c + a * s; a = t }
    return Math.hypot(re, im)
  }
  const seconds = n / frames, step = .2 / seconds
  let best = 0, hz = 0
  // The beat, its double and its quarter notes speak together.
  const speak = (f: number) => pull(f) + .8 * pull(2 * f) + .4 * pull(4 * f)
  for (let f = 1 / longest; f <= 1 / shortest; f += step) { const v = speak(f); if (v > best) { best = v; hz = f } }
  for (let d = step / 2; d > 1e-7; d /= 2) for (const f of [hz - d, hz + d]) { const v = speak(f); if (v > best) { best = v; hz = f } }
  const beat = 1 / hz, read = (t: number) => {
    const p = t * frames, i = p | 0
    return i + 1 < n && p >= 0 ? o[i] + (o[i + 1] - o[i]) * (p - i) : 0
  }
  // Everything laid over one beat; the tallest place is the beat itself.
  const fold = (from: number, to: number) => {
    const bins = 120, sum = new Float64Array(bins)
    for (let k = Math.ceil(from / beat); (k + 1) * beat < to; k++) for (let b = 0; b < bins; b++) sum[b] += read((k + b / bins) * beat)
    const soft = sum.map((_, b) => [-2, -1, 0, 1, 2].reduce((v, d) => v + sum[(b + d + bins) % bins] * (3 - Math.abs(d)), 0))
    const b = soft.indexOf(Math.max(...soft)), left = soft[(b + bins - 1) % bins], right = soft[(b + 1) % bins]
    const at = (b + .5 * (left - right) / (left - 2 * soft[b] + right + 1e-9)) / bins
    return {at, contrast: soft[b] / (soft.reduce((a, v) => a + v, 0) / bins)}
  }
  const whole = fold(0, seconds), strays: number[] = []
  for (let from = 0; from + 24 <= seconds; from += 12) {
    const part = fold(from, from + 24)
    if (part.contrast < 1.25) continue // Nothing to hold on to here.
    // Half a beat off is still on the song's grid.
    let off = part.at - whole.at
    off -= Math.round(off * 2) / 2
    strays.push(Math.abs(off) * beat)
  }
  strays.sort((a, b) => a - b)
  return {beat, first: whole.at * beat, contrast: whole.contrast, parts: strays.length, stray: strays[Math.floor(strays.length * .85)] ?? Infinity}
}

const decode = (file: string, rate = 11025) => new Promise<Float32Array>((done, fail) => execFile('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(rate), '-f', 'f32le', '-'],
  {encoding: 'buffer', maxBuffer: 1 << 28}, (error, bytes) => error ? fail(error) : done(new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + (bytes.length & ~3))))))

const root = join(import.meta.dirname, '../..'), songFile = (file: string) => join(root, 'public/soundtrack', file)
async function listen(ids: readonly string[]) {
  const {chromium} = await import('playwright-core')
  // @ts-expect-error a plain script without types
  const {testBrowser} = await import('../test-browser.mjs')
  const browser = await chromium.launch(testBrowser(['--mute-audio', '--disable-gpu', '--autoplay-policy=no-user-gesture-required']))
  try {
    const page = await browser.newPage()
    for (const id of ids) {
      const song = soundtrack.find(s => s.id === id)
      if (!song) throw new Error('no song is called ' + id)
      const shots = await page.evaluate(async data => {
        const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0)), ctx = new AudioContext({latencyHint: 'interactive', sampleRate: 44100})
        const clip = new Audio(URL.createObjectURL(new Blob([bytes]))), tap = new AnalyserNode(ctx, {fftSize: 32768}), mute = new GainNode(ctx, {gain: 0})
        ctx.createMediaElementSource(clip).connect(tap).connect(mute).connect(ctx.destination)
        await ctx.resume()
        clip.currentTime = 30
        await clip.play()
        const out: {says: number, heard: number[]}[] = []
        for (let i = 0; i < 6; i++) {
          await new Promise(done => setTimeout(done, 900))
          const x = new Float32Array(32768), says = clip.currentTime
          tap.getFloatTimeDomainData(x)
          out.push({says, heard: [...x]})
        }
        clip.pause()
        await ctx.close()
        return out
      }, readFileSync(songFile(song.file)).toString('base64'))
      const whole = await decode(songFile(song.file), 44100), lags = shots.map(({says, heard}) => {
        // The last eighth of a second that sounded, looked for around the playhead.
        const n = 5512, end = Math.round(says * 44100), tail = heard.slice(-n)
        let best = 0, at = 0
        for (let d = -8820; d <= 8820; d++) {
          let sum = 0, power = 1e-9
          for (let i = 0; i < n; i += 3) { const v = whole[end + d - n + i] ?? 0; sum += v * tail[i]; power += v * v }
          if (sum / Math.sqrt(power) > best) { best = sum / Math.sqrt(power); at = d }
        }
        return at / 44.1
      })
      console.log(id.padEnd(30) + 'sounds ahead of its playhead by ' + lags.map(l => l.toFixed(0)).join(', ') + ' ms')
    }
  } finally { await browser.close() }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const asked = process.argv.indexOf('--listen')
  if (asked > 0) await listen(process.argv[asked + 1].split(','))
  else await measure()
}
async function measure() {
  const lines: string[] = []
  for (const song of soundtrack) {
    if (song.place !== 'race') continue
    const found = findBeat(await decode(songFile(song.file)), 11025), steady = found.stray < .022 && found.contrast > 1.6 && found.parts > 4
    console.log((steady ? 'steady  ' : 'wanders ') + song.id.padEnd(30) + (60 / found.beat).toFixed(2).padStart(7) + ' a minute, strays ' +
      (found.stray * 1000).toFixed(0).padStart(4) + ' ms, contrast ' + found.contrast.toFixed(2) + ', ' + found.parts + ' parts')
    if (steady) lines.push(`  '${song.id}': [${found.beat.toFixed(5)}, ${found.first.toFixed(3)}],`)
  }
  writeFileSync(join(root, 'src/soundtrack-beats.ts'), `// Written by scripts/sound-lab/beats.ts: seconds of one beat, and the time of a
// beat near the start. Songs that wander from a steady tempo are left out.
export const soundtrackBeats: Readonly<Record<string, readonly [beat: number, first: number]>> = {
${lines.join('\n')}
}
`)
  console.log(lines.length + ' songs written to src/soundtrack-beats.ts')
}
