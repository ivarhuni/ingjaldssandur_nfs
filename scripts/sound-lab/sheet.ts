// Spectrogram sheets as PNG files: one row for each sound, one column for each
// take, so today and the new version stand side by side.
import { writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import { momentarySeries } from './metrics'
import { db, fft, mono, tau, type Stereo } from './signal'

export interface Panel { sound: Stereo; title: string; note?: string; marks?: readonly (readonly [at: number, name: string])[] }

type Ink = readonly [number, number, number]
const surface: Ink = [11, 15, 20], bright: Ink = [226, 232, 238], muted: Ink = [132, 144, 156], rule: Ink = [52, 62, 72], line: Ink = [102, 168, 232]
// One hue, dark to light: more energy is lighter.
const ramp: readonly Ink[] = [surface, [14, 44, 82], [28, 92, 164], [98, 166, 232], [228, 241, 255]]
const shade = (x: number): Ink => {
  const p = Math.max(0, Math.min(.9999, x)) * (ramp.length - 1), i = Math.floor(p), f = p - i
  return [0, 1, 2].map(c => ramp[i][c] * (1 - f) + ramp[i + 1][c] * f) as unknown as Ink
}

class Canvas {
  readonly pixels: Uint8Array
  constructor(readonly width: number, readonly height: number) {
    this.pixels = new Uint8Array(width * height * 3)
    for (let i = 0; i < width * height; i++) this.pixels.set(surface, i * 3)
  }
  set(x: number, y: number, ink: Ink, alpha = 1) {
    x = Math.round(x); y = Math.round(y)
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return
    const i = (y * this.width + x) * 3
    for (let c = 0; c < 3; c++) this.pixels[i + c] = this.pixels[i + c] * (1 - alpha) + ink[c] * alpha
  }
  text(x: number, y: number, text: string, ink: Ink, size = 2) {
    for (const letter of text.toUpperCase()) {
      const code = letter.charCodeAt(0) - 32, glyph = code >= 0 && code < glyphs.length / 10 ? code : 31
      for (let c = 0; c < 5; c++) {
        const bits = parseInt(glyphs.slice(glyph * 10 + c * 2, glyph * 10 + c * 2 + 2), 16)
        for (let r = 0; r < 7; r++) if (bits >> r & 1)
          for (let a = 0; a < size; a++) for (let b = 0; b < size; b++) this.set(x + c * size + a, y + r * size + b, ink)
      }
      x += 6 * size
    }
  }
  png() {
    const raw = Buffer.alloc((this.width * 3 + 1) * this.height)
    for (let y = 0; y < this.height; y++)
      raw.set(this.pixels.subarray(y * this.width * 3, (y + 1) * this.width * 3), y * (this.width * 3 + 1) + 1)
    const chunk = (type: string, data: Buffer) => {
      const out = Buffer.alloc(12 + data.length)
      out.writeUInt32BE(data.length, 0); out.write(type, 4, 'latin1'); data.copy(out, 8)
      out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length)
      return out
    }
    const head = Buffer.alloc(13)
    head.writeUInt32BE(this.width, 0); head.writeUInt32BE(this.height, 4); head.set([8, 2, 0, 0, 0], 8)
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
  }
}
// Five columns a letter, space to Z, the top row in the lowest bit.
const glyphs = '000000000000005F00000007000700147F147F14242A7F2A12231308646236495522500005030000001C2241000041221C0014083E081408083E080800503000000808080808006060000020100804023E5149453E00427F400042615149462141454B311814127F1027454545393C4A49493001710905033649494936064949291E003636000000563600000814224100141414141400412214080201510906324979413E7E1111117E7F494949363E414141227F4141221C7F494949417F090909013E4149497A7F0808087F00417F41002040413F017F081422417F404040407F020C027F7F0408107F3E4141413E7F090909063E4151215E7F09192946464949493101017F01013F4040403F1F2040201F3F4038403F631408146307087008076151494543'

const low = 40, high = 16000, plot = {width: 640, height: 240, level: 52}, gutter = {left: 52, top: 50, right: 16, bottom: 34}
const cell = {width: gutter.left + plot.width + gutter.right, height: gutter.top + plot.height + 14 + plot.level + gutter.bottom}

// Energy per fraction of an octave, so a steady hiss rises to the right of the
// scale as the ear hears it. 60 dB from the panel's own loudest point down.
function drawPanel(canvas: Canvas, left: number, top: number, {sound, title, note, marks = []}: Panel) {
  const x = mono(sound), {rate} = sound, seconds = x.length / rate, size = 4096
  const x0 = left + gutter.left, y0 = top + gutter.top
  canvas.text(x0, top + 8, title, bright)
  if (note) canvas.text(x0, top + 30, note, muted, 1)
  const values = new Float64Array(plot.width * plot.height)
  let loudest = -Infinity
  const re = new Float64Array(size), im = new Float64Array(size), power = new Float64Array(size / 2 + 1)
  for (let c = 0; c < plot.width; c++) {
    const start = Math.round((c + .5) / plot.width * x.length - size / 2)
    for (let i = 0; i < size; i++) re[i] = (x[start + i] ?? 0) * (.5 - .5 * Math.cos(tau * i / size))
    im.fill(0); fft(re, im)
    power[0] = 0
    for (let k = 1; k <= size / 2; k++) power[k] = power[k - 1] + re[k] * re[k] + im[k] * im[k]
    const below = (f: number) => {
      const p = Math.min(size / 2, f * size / rate), i = Math.floor(p)
      return power[i] + ((power[i + 1] ?? power[i]) - power[i]) * (p - i)
    }
    for (let r = 0; r < plot.height; r++) {
      const f = high * (low / high) ** ((r + 1) / plot.height), g = high * (low / high) ** (r / plot.height)
      const v = db(below(g) - below(f))
      values[r * plot.width + c] = v
      loudest = Math.max(loudest, v)
    }
  }
  for (let r = 0; r < plot.height; r++) for (let c = 0; c < plot.width; c++)
    canvas.set(x0 + c, y0 + r, shade(1 + (values[r * plot.width + c] - loudest) / 60))
  for (const [f, name] of [[100, '100'], [1000, '1K'], [10000, '10K']] as const) {
    const y = y0 + plot.height * Math.log(high / f) / Math.log(high / low)
    for (let c = 0; c < plot.width; c += 4) canvas.set(x0 + c, y, muted, .45)
    canvas.text(x0 - 8 - name.length * 6, y - 3, name, muted, 1)
  }
  // Momentary loudness under it, -60 to 0 LUFS.
  const ly = y0 + plot.height + 14, level = (v: number) => ly + plot.level * Math.min(1, Math.max(0, -v / 60))
  for (const v of [0, -20, -40, -60]) {
    for (let c = 0; c < plot.width; c++) canvas.set(x0 + c, level(v), rule)
    if (v === -20 || v === -40) canvas.text(x0 - 8 - 18, level(v) - 3, String(v), muted, 1)
  }
  const series = momentarySeries([sound.left, sound.right], rate)
  for (let c = 0; c < plot.width; c++) {
    const p = (c / plot.width * seconds) * 10 - 2, i = Math.floor(p)
    if (i < 0 || i + 1 >= series.length) continue
    const v = level(series[i] + (series[i + 1] - series[i]) * (p - i))
    canvas.set(x0 + c, v, line); canvas.set(x0 + c, v + 1, line)
  }
  const every = seconds > 20 ? 5 : seconds > 3 ? 1 : .2
  for (let t = 0; t <= seconds + 1e-6; t += every) {
    const px = x0 + plot.width * t / seconds
    for (let r = 0; r < 4; r++) canvas.set(px, ly + plot.level + r, muted)
    const name = String(Number(t.toFixed(1)))
    canvas.text(px - name.length * 3, ly + plot.level + 8, name, muted, 1)
  }
  canvas.text(x0 + plot.width - 78, ly + plot.level + 20, 'SECONDS, LUFS', muted, 1)
  for (const [t, name] of marks) {
    const px = x0 + plot.width * t / seconds
    for (let r = 0; r < plot.height; r += 3) canvas.set(px, y0 + r, bright, .6)
    canvas.text(px + 3, y0 + 4, name, bright, 1)
  }
}

export function writeSheet(path: string, rows: readonly (readonly (Panel | undefined)[])[]) {
  const columns = Math.max(...rows.map(r => r.length))
  const canvas = new Canvas(columns * cell.width, rows.length * cell.height)
  rows.forEach((row, r) => row.forEach((panel, c) => { if (panel) drawPanel(canvas, c * cell.width, r * cell.height, panel) }))
  writeFileSync(path, canvas.png())
  return {width: canvas.width, height: canvas.height}
}
