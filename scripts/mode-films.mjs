// Short films of the other modes for the menus, taken from the game as it is played (src/course-films.ts).
// Usage: node scripts/mode-films.mjs [--only arena,drift] [--out folder] [--strip folder]
// Needs a headless Chromium (SANDUR_SHELL_PATH) and ffmpeg. The films are committed under public/films, their stills under src/art/courses.
import { spawn } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { testBrowser } from './test-browser.mjs'
const root = resolve(import.meta.dirname, '..'), argv = process.argv.slice(2)
const opt = (name, fallback) => { const i = argv.indexOf('--' + name); return i < 0 ? fallback : argv[i + 1] }
const only = opt('only', '').split(',').filter(Boolean), out = resolve(opt('out', join(root, 'src/art/courses')))
// The films go where the game fetches them, their stills into the program.
const reels = opt('out') ? out : join(root, 'public/films')
for (const folder of [out, reels]) mkdirSync(folder, { recursive: true })
// Which screen it starts from, what is driven until the film begins, and what is held from frame to frame.
const modes = {
  arena: { path: ['events', 'arena', 'players-1', 'play-field'], store: { light: 'day' }, run: 5.2, keys: i => ['ArrowUp', i % 40 < 9 ? 'ArrowLeft' : i % 40 < 16 ? 'ArrowRight' : ''], poster: 40 },
  drift: { path: ['events', 'drift', 'play-field'], store: { light: 'sunset' }, run: 5, keys: (i, warm) => ['ArrowUp', ...warm && i < 40 ? [] : [Math.floor((i + (warm ? 0 : 12)) / 27) % 2 ? 'ArrowLeft' : 'ArrowRight', 'Space']], poster: 46 },
  trial: { path: ['events', 'trial', 'race'], screen: 'race', store: { trialLight: 'day', assist: true }, run: 17, keys: () => ['ArrowUp'], poster: 30 },
  // Down road 624 towards the fjord in the evening, and off it in among the sheep.
  roam: { path: ['roam', 'play-field'], store: { roamLight: 'sunset' }, run: 5, keys: (i, warm) => ['ArrowUp', warm && i > 18 && i < 36 ? 'ArrowLeft' : ''], poster: 26 },
}
const cache = join(process.env.TMPDIR ?? '/tmp', 'mode-films-' + process.pid)
const server = await createServer({ root, configFile: false, publicDir: join(root, 'public'), cacheDir: cache, logLevel: 'error',
  resolve: { alias: [{ find: /^three$/, replacement: join(root, 'node_modules/three/build/three.module.js') }], dedupe: ['three'] },
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } })
let browser
try {
  await server.listen()
  for (const [name, mode] of Object.entries(modes)) {
    if (only.length && !only.includes(name)) continue
    browser = await chromium.launch(testBrowser(['--mute-audio']))
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    page.setDefaultTimeout(60000)
    page.on('pageerror', e => console.error(name, e.message))
    // The clock of the page stands still between two pictures.
    await page.addInitScript(store => {
      sessionStorage.setItem('sandur.driver-ready', '1'); sessionStorage.setItem('sandur.arrived', '1')
      localStorage.setItem('sandur.language', 'is')
      localStorage.setItem('need-for-sandur.v1', JSON.stringify({ level: 'club', assist: true, quality: 'high', ...store }))
      const raf = requestAnimationFrame.bind(window)
      let now = performance.now(), queue = []
      window.requestAnimationFrame = fn => window.held ? queue.push(fn) : raf(t => { now = Math.max(t, now); fn(now) })
      window.tick = ms => { const due = queue; queue = []; now += ms; for (const fn of due) fn(now) }
    }, mode.store)
    await page.goto(server.resolvedUrls.local[0])
    await page.waitForSelector('body[data-screen="home"]')
    for (const act of mode.path) { await page.locator('#ui [data-act="' + act + '"]').first().click(); await page.waitForTimeout(700) }
    await page.waitForSelector('body[data-screen="' + (mode.screen ?? 'field') + '"]')
    await page.addStyleTag({ content: '#telemetry,#ui,.show-ghost,#notice{visibility:hidden!important}' })
    await page.evaluate(() => { window.held = true })
    await page.waitForTimeout(300)
    let down = []
    const hold = async keys => { keys = keys.filter(Boolean); for (const k of down) if (!keys.includes(k)) await page.keyboard.up(k); for (const k of keys) if (!down.includes(k)) await page.keyboard.down(k); down = keys }
    const rate = 24, warm = Math.round(mode.run * rate), frames = 80
    for (let i = 0; i < warm; i++) { await hold(mode.keys(i, true)); await page.evaluate(ms => window.tick(ms), 1000 / rate) }
    const film = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(rate), '-i', '-', '-vf', 'scale=1280:-2:flags=lanczos', '-c:v', 'libvpx-vp9', '-crf', '42', '-b:v', '0', '-row-mt', '1', '-cpu-used', '2', '-g', '240', '-pix_fmt', 'yuv420p', '-an', join(reels, 'mode-' + name + '.webm')], { stdio: ['pipe', 'inherit', 'inherit'] })
    const done = new Promise((ok, no) => film.on('exit', code => code ? no(Error('ffmpeg ' + code)) : ok()))
    let poster
    for (let i = 0; i < frames; i++) {
      await hold(mode.keys(i, false)); await page.evaluate(ms => window.tick(ms), 1000 / rate)
      const picture = await page.screenshot({ type: 'jpeg', quality: 95 })
      if (i === mode.poster) poster = picture
      film.stdin.write(picture)
    }
    film.stdin.end(); await done
    const data = await page.evaluate(async data => {
      const image = new Image(); image.src = data; await image.decode()
      const canvas = document.createElement('canvas'); canvas.width = 1280; canvas.height = 720
      const c = canvas.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(image, 0, 0, 1280, 720)
      return canvas.toDataURL('image/webp', .84)
    }, 'data:image/jpeg;base64,' + poster.toString('base64'))
    writeFileSync(join(out, 'mode-' + name + '.webp'), Buffer.from(data.split(',')[1], 'base64'))
    console.log('mode-' + name, frames)
    await browser.close()
  }
} finally { await browser?.close(); await server.close(); rmSync(cache, { recursive: true, force: true }) }
