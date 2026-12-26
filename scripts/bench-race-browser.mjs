// node scripts/bench-race-browser.mjs --builds before=<dist>,after=<dist> [--rounds 5] [--json out.json] [--profile <folder>] [--cold]
// How long the game freezes between the click and the race, in a production
// build under Playwright's headless shell. Every sample is a new browser with
// an empty profile, so the first race is the first after a launch. Builds
// alternate within one sitting. Hold the CPU and GPU locks around it.
// macOS keeps compiled Metal shaders from one browser to the next. --cold gives
// every sample shaders of its own, so that the driver compiles them all, as on
// the first evening after an update.
import { createServer } from 'node:http'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { extname, join, normalize, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { testBrowser } from './test-browser.mjs'
import { rowOf } from './menu-rows.mjs'

const option = (name, fallback) => {
  const i = process.argv.indexOf('--' + name)
  return i < 0 ? fallback : process.argv[i + 1]
}
const builds = option('builds', 'dist=dist').split(',').map(pair => {
  const [name, dir] = pair.split('=')
  return { name, dir: resolve(dir) }
})
const rounds = Number(option('rounds', '5'))
const profileDir = option('profile')
const waits = option('waits', '0,6').split(',').map(Number), cold = process.argv.includes('--cold')
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2', '.wasm': 'application/wasm' }

async function serve(dir) {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html'
    const file = join(dir, path)
    if (!file.startsWith(dir)) { res.writeHead(403).end(); return }
    try {
      const body = await readFile(file)
      res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body)
    } catch { res.writeHead(404).end() }
  })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  return { url: 'http://127.0.0.1:' + server.address().port + '/', close: () => server.close() }
}

// Installed before the game. Long tasks carry the freeze; the frame gap is
// what a player sees of it.
function probe() {
  // A press during the car's entrance only finishes the animation. The
  // timer starts at a real race request, as in check-renderer.
  sessionStorage.setItem('sandur.arrived', '1')
  sessionStorage.setItem('sandur.driver-ready', '1')
  sessionStorage.setItem('sandur.plate-seed', '624')
  localStorage.setItem('sandur.language', 'en')
  if (!localStorage.getItem('need-for-sandur.v1')) localStorage.setItem('need-for-sandur.v1', JSON.stringify({
    courseVersion: 4, paintVersion: 1, car: 'cx30', track: 'brekka', level: 'rookie', light: 'aurora', quality: 'high', motion: true,
  }))
  const tasks = window.longTasks = []
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) tasks.push([e.startTime, e.duration])
  }).observe({ type: 'longtask', buffered: true })
  const frames = window.frameTimes = []
  const tick = () => { frames.push(performance.now()); requestAnimationFrame(tick) }
  requestAnimationFrame(tick)
}

// A test that never comes true, with a number no other sample has.
function saltShaders(salt) {
  const send = WebGL2RenderingContext.prototype.shaderSource
  WebGL2RenderingContext.prototype.shaderSource = function(shader, source) {
    const end = source.lastIndexOf('}'), pixel = this.getShaderParameter(shader, this.SHADER_TYPE) === this.FRAGMENT_SHADER
    send.call(this, shader, source.slice(0, end) + (pixel ? 'if(gl_FragCoord.x<-' + salt + '.)discard;' : 'if(gl_Position.x==-' + salt + '.)gl_Position.y=0.;') + source.slice(end))
  }
}

async function startRace(page, act) {
  await page.evaluate(() => {
    window.raceAt = undefined
    const watcher = new MutationObserver(() => {
      if (document.body.dataset.screen !== 'race') return
      watcher.disconnect()
      window.raceAt = performance.now()
    })
    watcher.observe(document.body, { attributes: true, attributeFilter: ['data-screen'] })
  })
  await page.evaluate(act => {
    window.clickAt = performance.now()
    document.querySelector('[data-act="' + act + '"]').click()
    const one = document.querySelector('[data-act="players-1"]')
    if (document.body.dataset.screen === 'players' && one) one.click()
  }, act)
  await page.waitForFunction(() => window.raceAt !== undefined, undefined, { timeout: 180000, polling: 'raf' })
  // Long task entries arrive after the task. Let a few race frames pass.
  return page.evaluate(async () => {
    for (let i = 0; i < 20; i++) await new Promise(requestAnimationFrame)
    const end = window.raceAt
    const tasks = window.longTasks.filter(([t, d]) => t + d > window.clickAt && t < end).map(([, d]) => d)
    const frames = window.frameTimes.filter(t => t > window.clickAt - 40 && t < end + 400)
    let gap = 0
    for (let i = 1; i < frames.length; i++) gap = Math.max(gap, frames[i] - frames[i - 1])
    return { total: end - window.clickAt, longest: Math.max(0, ...tasks), blocked: tasks.reduce((a, b) => a + b, 0), gap,
      tasks: tasks.map(d => Math.round(d)) }
  })
}

async function leave(page) {
  await page.keyboard.press('Escape')
  await page.waitForSelector('body[data-screen="pause"]')
  await page.locator(rowOf('home')).first().click()
  await page.waitForFunction(abandon => document.body.dataset.screen === 'home' || document.querySelector(abandon), rowOf('abandon'))
  if (await page.locator(rowOf('abandon')).count()) await page.locator(rowOf('abandon')).first().click()
  await page.waitForSelector('body[data-screen="home"]')
}

async function session(url, wait, label) {
  const browser = await chromium.launch(testBrowser(['--mute-audio']))
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 825 }, deviceScaleFactor: 2 })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.addInitScript(probe)
    if (cold) await page.addInitScript(saltShaders, 10000 + Math.floor(Math.random() * 1e6))
    await page.goto(url)
    await page.waitForSelector('body[data-screen="home"]')
    await page.evaluate(() => document.fonts.ready)
    if (wait) await page.waitForTimeout(wait * 1000)
    const client = label && await page.context().newCDPSession(page)
    const result = {}
    const measure = async (name, act) => {
      if (client) {
        await client.send('Profiler.enable')
        await client.send('Profiler.setSamplingInterval', { interval: 250 })
        await client.send('Profiler.start')
      }
      result[name] = await startRace(page, act)
      if (client) {
        const { profile } = await client.send('Profiler.stop')
        await writeFile(join(profileDir, label + '-' + name + '.cpuprofile'), JSON.stringify(profile))
      }
    }
    await measure('first', 'race')
    await leave(page)
    if (wait) await page.waitForTimeout(wait * 1000)
    await measure('again', 'race')
    await leave(page)
    // Another circuit from the map, as the next Cup round loads one.
    await page.evaluate(() => {
      // The new home has a track button. Older builds offer Map directly.
      document.querySelector('[data-act="track-change"], [data-act="map"]').click()
      if (document.body.dataset.screen === 'players') document.querySelector('[data-act="players-1"]').click()
    })
    await page.waitForSelector('body[data-screen="map"]')
    const moved = await page.evaluate(() => {
      const name = () => document.querySelector('[data-act="track"] span')?.textContent
      const before = name()
      document.querySelector('[data-act="track"] [data-delta="1"]').click()
      return before !== name()
    })
    if (!moved) throw Error('The map still shows the same track')
    if (wait) await page.waitForTimeout(wait * 1000)
    await measure('next', 'race')
    if (errors.length) throw Error(errors.join('\n'))
    // Paint entries can be delivered after the fonts resolve, especially on an immediate click.
    const launch = await page.evaluate(() => performance.getEntriesByType('paint').map(e => [e.name, e.startTime]))
    return { ...result, launch }
  } finally {
    await browser.close()
  }
}

const median = values => {
  const a = [...values].sort((x, y) => x - y)
  return (a[Math.floor(a.length / 2)] + a[Math.floor((a.length - 1) / 2)]) / 2
}
const servers = []
for (const build of builds) {
  const server = await serve(build.dir)
  servers.push(server)
  build.url = server.url
}
const samples = []
try {
  if (profileDir) {
    await mkdir(profileDir, { recursive: true })
    for (const build of builds) for (const wait of waits) await session(build.url, wait, build.name + '-' + wait)
  } else for (let round = 0; round < rounds; round++) {
    for (const wait of waits) for (const build of round % 2 ? [...builds].reverse() : builds) {
      samples.push({ build: build.name, wait, ...await session(build.url, wait) })
    }
  }
} finally {
  servers.forEach(server => server.close())
}
const table = []
for (const wait of waits) for (const start of ['first', 'again', 'next']) for (const field of ['total', 'longest', 'blocked', 'gap']) {
  const row = { wait, start, field }
  for (const { name } of builds) {
    const values = samples.filter(s => s.build === name && s.wait === wait).map(s => s[start][field])
    if (values.length) row[name] = +median(values).toFixed(1)
  }
  if (builds.length === 2 && row[builds[1].name]) row.factor = +(row[builds[0].name] / row[builds[1].name]).toFixed(2)
  table.push(row)
}
if (samples.length) console.table(table)
const out = option('json')
if (out) await writeFile(out, JSON.stringify({ rounds, table, samples }, null, 1))
