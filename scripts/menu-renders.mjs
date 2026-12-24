// Pictures of the game's own models for its menus and its race picture, cut out with a true alpha.
// Usage: node scripts/menu-renders.mjs items|cars|cup [--out folder] [--size 1024] [--only bazooka,mine]
// Needs a headless Chromium (SANDUR_SHELL_PATH). The results are committed under src/art.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { testBrowser } from './test-browser.mjs'
const root = resolve(import.meta.dirname, '..'), argv = process.argv.slice(2)
const opt = (name, fallback) => { const i = argv.indexOf('--' + name); return i < 0 ? fallback : argv[i + 1] }
const what = argv[0] ?? 'items', size = Number(opt('size', '1024')), out = resolve(opt('out', join(root, 'src/art', what)))
const only = opt('only', '')?.split(',').filter(Boolean)
mkdirSync(out, { recursive: true })
const cache = join(process.env.TMPDIR ?? '/tmp', 'menu-renders-' + process.pid)
const server = await createServer({ root, configFile: false, publicDir: join(root, 'public'), cacheDir: cache, logLevel: 'error',
  resolve: { alias: [{ find: '@game', replacement: join(root, 'src') }, { find: /^three$/, replacement: join(root, 'node_modules/three/build/three.module.js') }], dedupe: ['three'] },
  optimizeDeps: { noDiscovery: true, include: [] }, server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } })
let browser
try {
  await server.listen()
  browser = await chromium.launch(testBrowser(['--mute-audio']))
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
  page.on('pageerror', e => console.error(e.stack ?? e.message))
  page.on('console', m => { if (m.type() === 'error' && !/WebSocket/i.test(m.text())) console.error(m.text().slice(0, 900)) })
  await page.route('**/studio.html', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><body><script type="module" src="/scripts/menu-renders/' + (what === 'cars' ? 'machines' : 'studio') + '.ts"></script></body>' }))
  await page.goto(server.resolvedUrls.local[0] + 'studio.html')
  await page.waitForFunction(() => window.ready, undefined, { timeout: 60000 })
  const looks = JSON.parse(readFileSync(join(root, 'scripts/menu-renders/' + what + '.json'), 'utf8'))
  const plateFile = opt('out') ? join(out, 'plates.json') : join(root, 'src/data/car-plates.json'), plates = what === 'cars' && existsSync(plateFile) ? JSON.parse(readFileSync(plateFile, 'utf8')) : {}
  let fresh = true
  for (const [name, look] of Object.entries(looks)) {
    if (only?.length && !only.includes(name)) continue
    // The workshop lives on while it is open. Every machine gets the same first second of it.
    if (what === 'cars' && !fresh) { await page.reload(); await page.waitForFunction(() => window.ready, undefined, { timeout: 60000 }) }
    fresh = false
    // A subject that turns: every frame with its own coverage, packed as a film with a clear ground.
    if (look.frames) {
      const dir = join(cache, name); mkdirSync(dir, { recursive: true })
      for (let i = 0; i < look.frames; i++) {
        const { data } = await page.evaluate(([make, name, look, size]) => window[make](name, size, look), [look.make, name, { ...look, raw: true, turn: .3 + i / look.frames * Math.PI * 2 }, size])
        writeFileSync(join(dir, String(i).padStart(3, '0') + '.png'), Buffer.from(data.split(',')[1], 'base64'))
      }
      const run = spawnSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '24', '-i', join(dir, '%03d.png'), '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-crf', '34', '-b:v', '0', '-row-mt', '1', '-auto-alt-ref', '0', '-g', String(look.frames), '-an', join(opt('out') ? out : join(root, 'public/films'), look.film + '.webm')], { stdio: 'inherit' })
      if (run.status) throw Error('ffmpeg ' + run.status)
      console.log(name, look.frames)
      continue
    }
    const { data, names, more = {}, plate } = await page.evaluate(([what, name, look, size]) => window[look.make ?? what.replace(/s$/, '')](name, size, look), [what, name, look, size])
    writeFileSync(join(out, name + '.webp'), Buffer.from(data.split(',')[1], 'base64'))
    for (const [kind, also] of Object.entries(more)) writeFileSync(join(out, name + '-' + kind + '.webp'), Buffer.from(also.split(',')[1], 'base64'))
    // Where the driver's own plate goes on the photograph (src/car-shots.ts).
    if (plate) plates[name] = plate
    console.log(name, plate?.join(' ') ?? '', opt('names', '') ? names.join(' | ') : '')
  }
  if (what === 'cars') writeFileSync(plateFile, '{\n' + Object.entries(plates).map(([id, spot]) => JSON.stringify(id) + ': ' + JSON.stringify(spot)).join(',\n') + '\n}\n')
} finally { await browser?.close(); await server.close(); rmSync(cache, { recursive: true, force: true }) }
