import { readFileSync, writeFileSync } from 'node:fs'
import type { Stereo } from './signal'

// 32-bit float, so a file holds exactly the samples that were measured.
export function writeWav(path: string, {left, right, rate}: Stereo) {
  const n = left.length, out = Buffer.alloc(44 + n * 8)
  out.write('RIFF', 0); out.writeUInt32LE(36 + n * 8, 4); out.write('WAVEfmt ', 8)
  out.writeUInt32LE(16, 16); out.writeUInt16LE(3, 20); out.writeUInt16LE(2, 22)
  out.writeUInt32LE(rate, 24); out.writeUInt32LE(rate * 8, 28); out.writeUInt16LE(8, 32); out.writeUInt16LE(32, 34)
  out.write('data', 36); out.writeUInt32LE(n * 8, 40)
  const body = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) { body[2 * i] = left[i]; body[2 * i + 1] = right[i] }
  Buffer.from(body.buffer).copy(out, 44)
  writeFileSync(path, out)
}

// Reads what writeWav wrote, and 16-bit PCM files.
export function readWav(path: string): Stereo {
  const b = readFileSync(path)
  if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WAVE') throw new Error(path + ' is not a WAV file')
  let format = 0, channels = 0, rate = 0, bits = 0
  for (let at = 12; at + 8 <= b.length;) {
    const id = b.toString('latin1', at, at + 4), size = b.readUInt32LE(at + 4), from = at + 8
    if (id === 'fmt ') { format = b.readUInt16LE(from); channels = b.readUInt16LE(from + 2); rate = b.readUInt32LE(from + 4); bits = b.readUInt16LE(from + 14) }
    if (id === 'data') {
      const read = format === 3 && bits === 32 ? (o: number) => b.readFloatLE(o) : format === 1 && bits === 16 ? (o: number) => b.readInt16LE(o) / 32768 : null
      if (!read) throw new Error(path + ': only 32-bit float and 16-bit PCM')
      const frame = channels * bits / 8, n = Math.floor(Math.min(size, b.length - from) / frame)
      const left = new Float32Array(n), right = new Float32Array(n)
      for (let i = 0; i < n; i++) { left[i] = read(from + i * frame); right[i] = channels > 1 ? read(from + i * frame + bits / 8) : left[i] }
      return {left, right, rate}
    }
    at = from + size + (size & 1)
  }
  throw new Error(path + ' has no samples')
}
