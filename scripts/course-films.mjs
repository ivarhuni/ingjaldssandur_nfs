// The eleven courses as short films for the menus, from the game's own picture (scripts/menu-renders/courses.ts).
// Usage: node scripts/course-films.mjs [--only brekka,hals] [--kinds day,aurora,snow,piece,tip] [--still 40] [--out folder]
// Needs a headless Chromium (SANDUR_SHELL_PATH) and ffmpeg. The films are committed under public/films, their stills under src/art/courses.
// Run it again after the land, the road or the cars have changed.
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { testBrowser } from './test-browser.mjs'
const root = resolve(import.meta.dirname, '..'), argv = process.argv.slice(2)
const opt = (name, fallback) => { const i = argv.indexOf('--' + name); return i < 0 ? fallback : argv[i + 1] }
const list = JSON.parse(readFileSync(join(root, 'scripts/menu-renders/courses.json'), 'utf8'))
const only = opt('only', '').split(',').filter(Boolean), kinds = opt('kinds', 'day,aurora,snow,piece,tip').split(','), still = opt('still')
const out = resolve(opt('out', join(root, 'src/art/courses')))
// The films go where the game fetches them, their stills into the program.
const reels = opt('out') ? out : join(root, 'public/films')
for (const folder of [out, reels]) mkdirSync(folder, { recursive: true })
const cache = join(process.env.TMPDIR ?? '/tmp', 'course-films-' + process.pid)
const server = await createServer({ root, configFile: false, publicDir: join(root, 'public'), cacheDir: cache, logLevel: 'error',
  resolve: { alias: [{ find: '@game', replacement: join(root, 'src') }, { find: /^three$/, replacement: join(root, 'node_modules/three/build/three.module.js') }], dedupe: ['three'] },
  optimizeDeps: { noDiscovery: true, include: [] }, server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } })
const ffmpeg = (args, frames) => new Promise((done, fail) => {
  const run = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', ...args], { stdio: ['pipe', 'inherit', 'inherit'] })
  run.on('exit', code => code ? fail(Error('ffmpeg ' + code)) : done())
  frames(run.stdin)
})
let browser
try {
  await server.listen()
  // Every course from the air by day, by night and under snow, and its set piece in the weather that suits it.
  const films = Object.entries(list).filter(([id]) => !only.length || only.includes(id)).flatMap(([id, look]) => kinds.flatMap(kind =>
    look.tip || kind === 'tip' ? look.tip && kind === 'tip' ? [{ id: look.track, kind, name: id, ...look }] : [] : kind === 'piece' ? look.light ? [{ id, kind, name: id + '-piece', ...look }] : [] : [{ id, kind: 'air', name: id + '-' + kind, light: kind === 'snow' ? 'day' : kind, winter: kind === 'snow' }]))
  for (const { id, kind, name, ...look } of films) {
    const air = kind === 'air', [width, height] = air ? [1600, 900] : [1280, 720], rate = air ? 30 : 24, seconds = air ? 5 : kind === 'tip' ? 3.8 : 3.2
    // A browser of its own for each film: a stage never gives back all of its memory.
    browser = await chromium.launch(testBrowser(['--mute-audio']))
    const page = await browser.newPage({ viewport: { width, height } })
    page.on('pageerror', e => console.error(id, e.stack ?? e.message))
    await page.route('**/film.html', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><style>body{margin:0;background:#000}#scene{position:fixed;inset:0}</style><body><div id="scene"></div><script type="module" src="/scripts/menu-renders/courses.ts"></script></body>' }))
    await page.goto(server.resolvedUrls.local[0] + 'film.html')
    await page.waitForFunction(() => window.ready, undefined, { timeout: 60000 })
    const frames = await page.evaluate(shot => window.film(shot), { id, kind, seconds, rate, light: look.light, winter: look.winter, at: look.at, tip: look.tip, car: look.car })
    const shoot = async i => { await page.evaluate(i => window.paint(i), i); return page.screenshot({ type: 'jpeg', quality: 96 }) }
    const cover = async (picture, name, w) => {
      const data = await page.evaluate(async ([data, w]) => {
        const image = new Image(); image.src = data; await image.decode()
        const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = Math.round(w * image.height / image.width)
        const c = canvas.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(image, 0, 0, canvas.width, canvas.height)
        return canvas.toDataURL('image/webp', .84)
      }, ['data:image/jpeg;base64,' + picture.toString('base64'), w])
      const { writeFileSync } = await import('node:fs')
      writeFileSync(join(out, name + '.webp'), Buffer.from(data.split(',')[1], 'base64'))
    }
    if (still) await cover(await shoot(Math.min(frames - 1, Number(still))), name, width)
    else {
      let poster
      const [w, crf] = air ? [1280, 39] : [640, 39]
      await ffmpeg(['-framerate', String(rate), '-i', '-', '-vf', `scale=${w}:-2:flags=lanczos`, '-c:v', 'libvpx-vp9', '-crf', String(crf), '-b:v', '0', '-row-mt', '1', '-threads', '4', '-deadline', 'good', '-cpu-used', '2', '-g', '240', '-pix_fmt', 'yuv420p', '-an', join(reels, name + '.webm')], async pipe => {
        for (let i = 0; i < frames; i++) { const picture = await shoot(i); if (i === (air ? frames - 1 : look.poster ?? Math.round(frames * .55))) poster = picture; pipe.write(picture) }
        pipe.end()
      })
      await cover(poster, name, air ? 1600 : 800)
    }
    console.log(name, frames)
    await browser.close()
  }
} finally { await browser?.close(); await server.close(); rmSync(cache, { recursive: true, force: true }) }
