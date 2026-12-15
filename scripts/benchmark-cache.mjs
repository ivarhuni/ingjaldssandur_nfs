// Profile cache sizes for scripts/benchmark-windows.mjs, read after the game
// has quit and before its profile is removed.
import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'

// Chromium's blockfile disk cache (GPUCache) starts with an IndexHeader:
// magic uint32 at 0, version uint32 at 4, num_entries int32 at 8 and, from
// version 3.0, num_bytes int64 at 48, all little-endian.
const blockfileMagic = 0xC103CAC3

export function parseCacheIndex(buffer) {
  if (!buffer || buffer.length < 56 || buffer.readUInt32LE(0) !== blockfileMagic) return null
  return { version: buffer.readUInt32LE(4), entries: buffer.readInt32LE(8), bytes: Number(buffer.readBigInt64LE(48)) }
}

// The V8 code cache is a simple-cache folder. Its index files exist even
// when nothing is cached, so only the entry files count.
export async function codeCacheSize(folder) {
  let names
  try {
    names = await readdir(folder, { withFileTypes: true })
  } catch {
    return { bytes: null, files: null }
  }
  let bytes = 0, files = 0
  for (const entry of names) {
    if (!entry.isFile() || entry.name === 'index') continue
    bytes += (await stat(join(folder, entry.name))).size
    files++
  }
  return { bytes, files }
}

export async function cacheSizes(profile) {
  const index = parseCacheIndex(await readFile(join(profile, 'GPUCache', 'index')).catch(() => null))
  const code = await codeCacheSize(join(profile, 'Code Cache', 'js'))
  return { entries: index?.entries ?? null, bytes: index?.bytes ?? null,
    codeCacheBytes: code.bytes, codeCacheFiles: code.files }
}
