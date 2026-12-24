'use strict'

const path = require('node:path')
const { readdirSync } = require('node:fs')
const { readFile } = require('node:fs/promises')

const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.webm': 'video/webm',
}
const policy = [
  "default-src 'none'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'",
  "connect-src 'self' blob: data:", "img-src 'self' blob: data:",
  "font-src 'self' data:", "media-src 'self' blob: data:", "worker-src 'self' blob:",
  "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ')

function gameAssets(root) {
  // Only expose regular files actually present in the build, never paths from
  // the renderer. Exclude symlinks and keep Windows separators out of URLs.
  const files = new Map()
  function index(folder) {
    for (const entry of readdirSync(path.join(root, folder), { withFileTypes: true })) {
      const key = path.posix.join(folder, entry.name)
      if (entry.isDirectory()) index(key)
      if (entry.isFile()) files.set('/' + key, path.join(root, key))
    }
  }
  index('')
  if (!files.has('/index.html')) throw new Error('Missing dist/index.html. Run npm run build first.')
  return async request => {
    const url = new URL(request.url)
    if (request.method !== 'GET' || url.protocol !== 'sandur:' || url.host !== 'game' || url.username || url.password) {
      return new Response(null, { status: 403 })
    }
    let file
    try { file = files.get(decodeURIComponent(url.pathname)) } catch { /* malformed URL */ }
    if (!file) return new Response(null, { status: 404 })
    const headers = {
      'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Security-Policy': policy,
      'X-Content-Type-Options': 'nosniff',
    }
    return new Response(await readFile(file), { headers })
  }
}

module.exports = { gameAssets }
