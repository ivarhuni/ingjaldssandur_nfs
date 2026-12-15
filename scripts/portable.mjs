import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { build } from 'vite'
import brand from '../desktop/brand.cjs'
import { buildInfoPlugin } from './build-info.mjs'

const root = resolve(import.meta.dirname, '..')
const read = file => readFileSync(join(root, file), 'utf8')
const data = (file, mime) => `data:${mime};base64,${readFileSync(join(root, file)).toString('base64')}`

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
// quotes after minification. Both forms must still be self-contained.
assert.doesNotMatch(css, /url\((?!\s*["']?data:)/i, 'External stylesheet resource')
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

mkdirSync(join(root, 'release'), { recursive: true })
const file = join(root, 'release', name + '.html')
writeFileSync(file, html)
console.log(`${file} (${(Buffer.byteLength(html) / 1048576).toFixed(2)} MiB)`)
