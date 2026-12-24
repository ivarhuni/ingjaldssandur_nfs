// Pictures of the material library (public/materials) under a low sun: grazing, from 1 m, from 16 m up and wet.
// Run through the GPU queue: zsh gpu-run.zsh materials node scripts/material-stills.mjs --out <folder> [--only gravel-loose,mud] [--view 0..3] [--quality low] [--size 1600x1000]
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { testBrowser } from './test-browser.mjs'
const root = resolve(import.meta.dirname, '..'), argv = process.argv.slice(2)
const opt = (name, other) => { const i = argv.indexOf('--' + name); return i < 0 ? other : argv[i + 1] }
const out = resolve(opt('out', join(root, '.studio/material-stills'))), [width, height] = opt('size', '1600x1000').split('x').map(Number)
const ids = opt('only', Object.keys(JSON.parse(readFileSync(join(root, 'src/material-book.json'), 'utf8'))).join(',')).split(','), view = opt('view', 'all'), quality = opt('quality', 'high')
mkdirSync(out, { recursive: true })
const cacheDir = join(process.env.TMPDIR ?? '/tmp', 'material-stills-' + process.pid)
const server = await createServer({ root, configFile: false, publicDir: join(root, 'public'), cacheDir, logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] }, server: { host: '127.0.0.1', port: 0, hmr: false, watch: null } })
let browser
try {
  await server.listen()
  const url = server.resolvedUrls.local[0]
  browser = await chromium.launch(testBrowser(['--mute-audio']))
  const page = await browser.newPage({ viewport: { width, height } })
  page.on('pageerror', e => { console.error((e.stack ?? e.message).slice(0, 1500)); process.exitCode = 1 })
  page.on('console', m => { if (m.type() !== 'info' && m.type() !== 'debug') console.error(m.text().slice(0, 1800)) })
  await page.route('**/stills.html', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><style>body{margin:0;background:#000}</style><script type="module" src="/scripts/material-stills/page.ts"></script>' }))
  await page.goto(url + 'stills.html')
  await page.waitForFunction(() => window.ready, undefined, { timeout: 30000 })
  for (const id of ids) {
    try {
      const told = await page.evaluate(([id, quality, view]) => window.show(id, quality, view), [id, quality, view])
      writeFileSync(join(out, id + (view === 'all' ? '' : '-' + view) + (quality === 'high' ? '' : '-' + quality) + '.jpg'), await page.screenshot({ type: 'jpeg', quality: 90 }))
      console.log(id, JSON.stringify(told))
    } catch (e) { console.error(id, String(e).slice(0, 600)); process.exitCode = 1 }
  }
} finally { await browser?.close(); await server.close(); rmSync(cacheDir, { recursive: true, force: true }) }
