import assert from 'node:assert/strict'
import { createReadStream, createWriteStream, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { build } from 'vite'
import brand from '../desktop/brand.cjs'
import { buildInfoPlugin } from './build-info.mjs'

const root = resolve(import.meta.dirname, '..')
const read = file => readFileSync(join(root, file), 'utf8')
const data = (file, mime) => `data:${mime};base64,${readFileSync(join(root, file)).toString('base64')}`
const soundtrack = join(root, 'public/soundtrack')
const tracks = readdirSync(soundtrack).filter(file => /\.mp3$/i.test(file)).sort()
assert.equal(tracks.length, 24, 'Expected the complete portable soundtrack')
for (const track of tracks) {
  assert.match(track, /^[a-z0-9-]+\.mp3$/)
  assert(statSync(join(soundtrack, track)).size > 0, 'Empty track: ' + track)
}

// What the game reads from public/ travels inside the page as blocks of text. A new kind of file is one row:
// its folder, its ending, and the name under which its loader (src/stores.ts) asks for the block.
const stores = [
  ['cars', '.car', id => 'car-' + id],
  ['animals', '.beast', id => 'beast-' + id],
  ['farms', '.farm', id => 'farm-' + id + '.farm'],
  ['farms', '.webp', id => 'farm-' + id + '.webp'],
  ['land', '.webp', id => 'land-' + id],
  ['materials', '.webp', id => 'material-' + id],
  ['toys', '.toys', id => 'toy-' + id + '.toys'],
  ['toys', '.webp', id => 'toy-' + id + '.webp'],
  ['trackside', '.skins', id => id + '-skins'],
].flatMap(([folder, ending, block]) => {
  const files = readdirSync(join(root, 'public', folder)).filter(file => file.endsWith(ending)).sort()
  assert(files.length > 0, 'Expected files in public/' + folder)
  return files.map(file => [block(file.slice(0, -ending.length)), join(root, 'public', folder, file)])
})

// Ignore the desktop build's manual chunks. file:// must never import sibling
// modules, and this build must leave the normal dist directory untouched.
const { output } = await build({
  root, configFile: false, base: './', logLevel: 'error', plugins: [buildInfoPlugin({ emit: false })],
  build: {
    write: false, target: 'es2022', modulePreload: false, cssCodeSplit: false,
    assetsInlineLimit: () => true,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
const entry = output.find(item => item.type === 'chunk' && item.isEntry)
const styles = output.find(item => item.fileName.endsWith('.css'))
const page = output.find(item => item.fileName === 'index.html')
assert(entry && styles && page && output.length === 3, 'Unexpected standalone build assets')
assert(!entry.imports.length && !entry.dynamicImports.length, 'External module in standalone build')

// Vite inlines imported fonts, but public/ files keep their relative URLs.
// Drop the preload so the cover art is embedded only once.
const css = styles.source.replace('../art/blue-hour.png', data('public/art/blue-hour.png', 'image/png'))
// Inline SVGs with spaces (including the queued-item tick) keep their
// quotes after minification. Both forms must still be self-contained. A
// filter of the page itself is named by its hash.
assert.doesNotMatch(css, /url\((?!\s*["']?(?:data:|#))/i, 'External stylesheet resource')
const shell = page.source
  .replace(/<link rel="preload"[^>]*>/, '')
  .replace('./sandur.svg', data('public/sandur.svg', 'image/svg+xml'))
  .replace(/<link rel="stylesheet"[^>]*>/, '<style></style>')
  .replace(/<script type="module"[^>]*><\/script>/, '<script type="module"></script>')
assert.doesNotMatch(shell, /(?:src|href)="(?!data:)/i, 'External HTML resource')
assert(shell.includes('<style></style>') && shell.includes('<script type="module"></script>'))
assert(shell.includes(`<title>${brand.title}</title>`), 'Standalone title differs from the desktop game')

const { name, dependencies } = JSON.parse(read('package.json'))
const notices = [
  ...Object.keys(dependencies).map(id => `# ${id}\n\n${read(`node_modules/${id}/LICENSE`)}`),
  read('docs/elevation.md'), read('docs/geography.md'), read('docs/geography.json'),
].join('\n\n')
const escapeScript = text => text.replace(/<\/script/gi, '<\\/script')
const html = shell
  .replace('<style></style>', () => `<style>${css}</style>`)
  .replace('<script type="module"></script>', () => `<script type="module">${escapeScript(entry.code)}</script>`)
  .replace('</body>', () => `<script type="text/plain" id="notices">\n${escapeScript(notices)}\n</script>\n</body>`)

// Write inert data blocks after the module so Vite never parses the soundtrack.
// Node's base64 decoder carries incomplete triples across stream boundaries.
async function* documentParts() {
  const end = html.lastIndexOf('</body>')
  assert(end > html.indexOf('<script type="module">'), 'Missing closing body')
  yield html.slice(0, end)
  for (const track of tracks) {
    yield `<script type="application/octet-stream" id="song-${track.slice(0, -4)}">`
    yield* createReadStream(join(soundtrack, track), { encoding: 'base64' })
    yield '</script>\n'
  }
  for (const [id, path] of stores) {
    yield `<script type="application/octet-stream" id="${id}">`
    yield* createReadStream(path, { encoding: 'base64' })
    yield '</script>\n'
  }
  yield html.slice(end)
}

mkdirSync(join(root, 'release'), { recursive: true })
const file = join(root, 'release', name + '.html')
const temporary = file + '.' + process.pid + '.tmp'
try {
  await pipeline(documentParts(), createWriteStream(temporary))
  renameSync(temporary, file)
} finally {
  rmSync(temporary, { force: true })
}
console.log(`${file} (${(statSync(file).size / 1048576).toFixed(2)} MiB)`)
