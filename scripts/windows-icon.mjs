// Run on macOS after changing desktop/icon.svg. Check the result in so that
// native Windows builds need neither an SVG renderer nor a separate icon tool.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const scratch = join(root, '.studio')
mkdirSync(scratch, { recursive: true })
const work = mkdtempSync(join(scratch, 'windows-icon-'))
const sips = (...args) => execFileSync('sips', args, { stdio: ['ignore', 'ignore', 'inherit'] })
try {
  const png = join(work, 'icon.png')
  sips('-s', 'format', 'png', join(root, 'desktop/icon.svg'), '--out', png)
  // sips writes a single image. Combine the directory entries, pointing each
  // one at its original payload after the new 6-byte header and directory.
  const sizes = [16, 24, 32, 48, 64, 128, 256]
  const directory = Buffer.alloc(6 + sizes.length * 16)
  directory.writeUInt16LE(1, 2)
  directory.writeUInt16LE(sizes.length, 4)
  let offset = directory.length
  const images = sizes.map((size, index) => {
    const file = join(work, `${size}.ico`)
    sips('-Z', String(size), '-s', 'format', 'ico', png, '--out', file)
    const icon = readFileSync(file)
    if (icon.readUInt16LE(4) !== 1) throw new Error('Expected a single icon from sips')
    const start = icon.readUInt32LE(18)
    const image = icon.subarray(start, start + icon.readUInt32LE(14))
    const entry = 6 + 16 * index
    icon.copy(directory, entry, 6, 18)
    directory.writeUInt32LE(offset, entry + 12)
    offset += image.length
    return image
  })
  writeFileSync(join(root, 'desktop-install/icon.ico'), Buffer.concat([directory, ...images]))
} finally {
  rmSync(work, { recursive: true, force: true })
}
