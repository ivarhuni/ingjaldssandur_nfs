// Windows playtest timing for the packaged desktop game (issues #5 and #6).
//
//   node scripts/benchmark-windows.mjs <label> [--local] [--windowed [--size=1920x1080]]
//        [--launches=3] [--warm] [--routes=brekka,rain,road624,drift,roam,arena,garage]
//        [--quality=auto] [--gpu] [--gpu-raster] [--seconds=12] [--chromium=--use-angle=gl,--other-switch]
//        [--cpu-throttle=4] [--cpu-profile] [--presentmon=C:\path\to\PresentMon.exe] [--recovery]
//
// Windows throttles requestAnimationFrame to 1 Hz in a window that was never
// shown, so unlike benchmark.mjs this keeps the game window visible and
// focused. Leave the machine alone while it runs. Each launch uses a scratch
// profile, so the first launch also measures a cold shader cache unless
// --warm reuses one profile across launches (the first launch then primes it).
// Fullscreen runs at the display's current mode; --size applies only with
// --windowed. Each launch records the measured window and display pixels.
// --gpu-raster sets SANDUR_GPU_RASTER=1 so the game keeps Chromium's GPU
// raster (A/B for desktop/main.cjs); each launch records the effective status.
//
// Per route it records the delay from the click that starts the route to its
// first driving frame, display intervals
// (FPS, p50/p95/p99, max, >20 ms and >33 ms counts), main-thread time spent in
// animation-frame callbacks (CPU), and optionally GPU utilisation from
// nvidia-smi (--gpu). Brekka also records five retries and process memory
// before and after them. Results go to .studio/<label>.json. A failed launch or
// route still closes the game, stops nvidia-smi, removes the scratch profile,
// writes the report with the error and exits nonzero, as do any recorded errors.
//
// Each launch also records the GPU feature status (raster, 2D canvas, WebGL 2),
// the active GPU's driver version, the game's startup marks and, after it
// quits, the GPUCache entry count and bytes and the V8 Code Cache size.
// Measurement tools, each for runs kept apart from timing runs:
// --cpu-throttle=<rate> slows the renderer main thread through DevTools
// (rate >= 1). --cpu-profile writes a 5 s CPU profile from the moment each
// race route starts to .studio/<label>-<route>-L<n>.cpuprofile; its timings
// are not comparable. --presentmon=<path> runs that PresentMon 2.x over each
// sampling window and summarises displayed-frame intervals; it needs an
// elevated prompt or the Performance Log Users group. Nothing is downloaded.
//
// Resolution logging. The game exposes no stage state, so this measures from
// outside. Every route records buffer.series, the WebGL drawing-buffer size as
// { t, w, h } entries added only when the size changes, read after each
// animation-frame callback; t is ms from just before the click that starts the
// route. Brekka's series runs on through its retries, and buffer.retries says
// whether each Retry kept the size. buffer.requested holds the quality saved in
// the profile, the window's CSS size, devicePixelRatio, their product in
// pixels, and the GPU's MAX_SAMPLES as msaaCap. Achieved MSAA, the game's own
// adaptive ratio and its shutter state are not observable from outside: the
// buffer against the requested pixels is the outside view of preset budget
// times ratio. menuHz is the menu refresh measured once per launch, before
// any throttling.
//
// --recovery runs after the routes on the last launch. (a) It starts a Brekka
// race, loses the WebGL context through WEBGL_lose_context, waits for the
// game's recovery screen and restores the context. (b) On Windows it starts
// another Brekka race and ends only this game's GPU process: the child with
// --type=gpu-process whose parent chain leads to the game's main PID (from the
// main process itself, because Playwright starts Electron through cmd.exe),
// re-checked by PID, parent and start time just before Stop-Process. No other
// process is touched. Each case expects the recovery screen, exactly one
// main-frame load and the home menu, (b) within 15 s of the loss; (b) then
// starts a race and checks that it draws. Counts, timings and screens go to
// launches[].recovery, and one verdict line is printed. Console errors during
// the deliberate losses are kept there instead of failing the run; a failed
// verdict fails it.
//
// Slowdown needs no extra mechanism. A GPU-bound adaptation run uses WARP
// software raster in a small window:
//   --chromium=--use-angle=d3d11-warp --windowed --size=960x540 --quality=low
// Add --cpu-throttle=4 for CPU-bound slowdowns.
import { _electron } from 'playwright-core'
import { execFile, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { cacheSizes } from './benchmark-cache.mjs'
import { acrossRetries, cpuThrottle, gameGpuProcesses, presentMonArgs, processQuery, recordBuffer, recoveryResult,
  recoveryVerdict, stopScript, presentMonResult } from './benchmark-capture.mjs'
import { driveDescent } from './drive-descent.mjs'
import { rowOf } from './menu-rows.mjs'

const arg = (name, fallback) => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback
const flag = name => process.argv.includes(`--${name}`)
const label = (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'windows').replace(/[^a-z0-9-]/gi, '')
const windowed = flag('windowed')
if (arg('size') && !windowed) throw Error('--size needs --windowed. Fullscreen uses the display mode; set that in Windows first.')
const [width, height] = arg('size', '1920x1080').split('x').map(Number)
const launches = Number(arg('launches', 1))
const seconds = Number(arg('seconds', 12))
const quality = arg('quality', 'auto')
if (!['auto','performance','low','medium','high'].includes(quality)) throw Error('Unknown quality ' + quality)
if (!Number.isInteger(launches) || launches < 1 || !(seconds > 0 && Number.isFinite(seconds))) throw Error('Use positive launch counts and seconds')
if (![width,height].every(n => Number.isInteger(n) && n > 0)) throw Error('Invalid window dimensions')
const routeIds = arg('routes', 'brekka,rain,road624,drift,roam,arena,garage').split(',')
const local = flag('local')
const executablePath = resolve(process.platform === 'darwin'
  ? 'release/need-for-sandur-darwin-arm64/need-for-sandur.app/Contents/MacOS/need-for-sandur'
  : 'release/need-for-sandur-win32-x64/need-for-sandur.exe')
const throttle = cpuThrottle(arg('cpu-throttle'))
const profiling = flag('cpu-profile')
const recovery = flag('recovery')
const presentMon = arg('presentmon')
if (presentMon !== undefined && !existsSync(presentMon)) throw Error(`No PresentMon at ${presentMon}. Pass the path of a PresentMon you installed.`)
if (profiling) console.log('CPU profiling is on: the timings in this report are not comparable with timing runs.')
if (presentMon) console.log('PresentMon is running: keep this report apart from timing runs.')

const routes = {
  brekka: { kind: 'race', profile: { track: 'brekka', light: 'day', car: 'cx30', assist: false }, retries: 5 },
  rain: { kind: 'race', profile: { track: 'brekka', light: 'rain', car: 'cx30', assist: true } },
  road624: { kind: 'trial', profile: { track: 'brekka', trialLight: 'sunset', light: 'sunset', car: 'cx30', assist: false } },
  drift: { kind: 'field', mode: 'drift', profile: { light: 'rain', roamLight: 'rain', car: 'rover', winter: false } },
  roam: { kind: 'field', mode: 'roam', profile: { light: 'sunset', roamLight: 'sunset', car: 'cx30', winter: true } },
  arena: { kind: 'field', mode: 'arena', profile: { light: 'aurora', roamLight: 'aurora', car: 'massey-max', winter: true } },
  garage: { kind: 'garage', profile: { track: 'brekka', light: 'day', car: 'cx30' } },
}
for (const id of routeIds) if (!routes[id]) throw Error(`Unknown route ${id}. Choose ${Object.keys(routes).join(',')}`)

function summarise(ms) {
  const sorted = [...ms].sort((a, b) => a - b)
  const q = n => +sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * n))].toFixed(2)
  const total = ms.reduce((n, t) => n + t, 0)
  return { frames: ms.length, fps: +(ms.length * 1000 / total).toFixed(1), p50: q(.5), p95: q(.95), p99: q(.99),
    max: +sorted.at(-1).toFixed(2), over20: ms.filter(t => t > 20).length, over33: ms.filter(t => t > 33.4).length }
}

// Sample GPU load without touching the game process. Each line is
// "utilization %, graphics clock MHz, power W".
function gpuSampler() {
  if (!flag('gpu')) return { stop: () => undefined }
  const rows = []
  const child = spawn('nvidia-smi', ['--query-gpu=utilization.gpu,clocks.gr,power.draw', '--format=csv,noheader,nounits', '-lms', '250'])
  child.stdout.on('data', chunk => {
    for (const line of String(chunk).trim().split(/\r?\n/)) {
      const [util, clock, power] = line.split(',').map(Number)
      if (Number.isFinite(util)) rows.push([util, clock, power])
    }
  })
  child.on('error', () => undefined)
  return {
    stop() {
      child.kill()
      if (!rows.length) return undefined
      const avg = i => +(rows.reduce((n, r) => n + r[i], 0) / rows.length).toFixed(1)
      return { util: avg(0), clockMHz: avg(1), watts: avg(2), samples: rows.length }
    },
  }
}

// Run the user's PresentMon over one sampling window, filtered to the game's
// executable, then summarise its CSV. Presents come from the GPU process,
// which shares the executable's name.
const gameExe = local ? (process.platform === 'win32' ? 'electron.exe' : 'Electron') : basename(executablePath)
function presentMonCapture(output) {
  if (!presentMon) return undefined
  const child = spawn(presentMon, presentMonArgs({ processName: gameExe, seconds, output }),
    { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
  let said = ''
  const hear = chunk => { said = (said + chunk).slice(-1000) }
  child.stdout.on('data', hear)
  child.stderr.on('data', hear)
  const exited = new Promise(done => {
    child.once('close', code => done(code))
    child.once('error', error => done(error.message))
  })
  return {
    async finish(refreshMs) {
      let timer
      const exit = await Promise.race([exited, new Promise(done => { timer = setTimeout(() => done('timeout'), 15000) })])
      clearTimeout(timer)
      if (exit === 'timeout') child.kill()
      const csv = await readFile(output, 'utf8').catch(() => '')
      const result = presentMonResult(exit, csv, refreshMs)
      return { csv: output, exit, ...result, ...(result.error && { said: said.trim() }) }
    },
  }
}

async function memory(app, page) {
  const metrics = await app.evaluate(({ app }) => app.getAppMetrics())
  const sum = (key, type) => Math.round(metrics.filter(m => !type || m.type === type)
    .reduce((n, m) => n + (m.memory[key] ?? 0), 0) / 1024)
  const heap = await page.evaluate(() => Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576))
  return { workingSetMB: sum('workingSetSize'), privateMB: sum('privateBytes'), gpuProcessMB: sum('workingSetSize', 'GPU'),
    rendererMB: sum('workingSetSize', 'Tab'), jsHeapMB: heap }
}

// Wraps requestAnimationFrame for one route, from just before its click until
// finishFrames(): every callback is timed for the CPU figures, and after each
// one the WebGL drawing-buffer size goes into a series through recordBuffer
// (from benchmark-capture.mjs, injected as source), on change only. The game's
// loop resolves the global on each frame, so this takes effect on the next
// frame. The canvas is looked up again only when it is not in the page.
function installFrames(record) {
  const raf = window.requestAnimationFrame
  const frames = window.__sandurFrames = { raf, start: performance.now(), busy: 0, buffer: [] }
  let canvas, gl
  window.requestAnimationFrame = callback => raf.call(window, t => {
    const begin = performance.now()
    try { callback(t) } finally {
      const end = performance.now()
      frames.busy += end - begin
      if (!canvas?.isConnected) {
        canvas = document.querySelector('#scene canvas')
        gl = canvas?.getContext('webgl2') ?? null
      }
      if (gl) record(frames.buffer, end - frames.start, gl.drawingBufferWidth, gl.drawingBufferHeight)
    }
  })
}
const watchFrames = page => page.evaluate(`(${installFrames})(${recordBuffer})`)
// Puts the game's requestAnimationFrame back and returns the buffer series.
const finishFrames = page => page.evaluate(() => {
  const frames = window.__sandurFrames
  if (!frames) return []
  window.requestAnimationFrame = frames.raf
  window.__sandurFrames = undefined
  return frames.buffer
})

// The requested side of the drawing buffer once a route has its canvas.
const requestedBuffer = page => page.evaluate(() => {
  const gl = document.querySelector('#scene canvas')?.getContext('webgl2')
  let quality = null
  try { quality = JSON.parse(localStorage.getItem('need-for-sandur.v1') || '{}').quality ?? null } catch { /* unreadable profile */ }
  return { quality, css: innerWidth + 'x' + innerHeight, dpr: devicePixelRatio,
    pixels: Math.round(innerWidth * devicePixelRatio) + 'x' + Math.round(innerHeight * devicePixelRatio),
    msaaCap: gl ? gl.getParameter(gl.MAX_SAMPLES) : null }
})
const seriesText = series => series.length
  ? series.slice(0, 6).map(s => `${s.w}x${s.h}@${(s.t / 1000).toFixed(1)}s`).join(' → ') + (series.length > 6 ? ` … ${series.length - 6} more` : '')
  : 'none'

// Animation-frame intervals on the menu, and the refresh rate they imply.
const menuIntervals = (page, count = 240) => page.evaluate(count => new Promise(done => {
  const ms = []; let last
  const tick = t => { if (last !== undefined) ms.push(t - last); last = t; if (ms.length < count) requestAnimationFrame(tick); else done(ms) }
  requestAnimationFrame(tick)
}), count)
const refreshHz = ms => +(1000 / summarise(ms).p50).toFixed(1)

// Display intervals and per-frame CPU over one sampling window, through the
// wrapper from installFrames().
async function sample(page, duration, route) {
  return page.evaluate(async ({ duration, drift }) => {
    const frames = window.__sandurFrames
    const raf = frames.raf
    const gl = document.querySelector('#scene canvas').getContext('webgl2')
    const ms = [], cpu = [], sizes = new Set()
    const speedEl = document.querySelector('[data-speed],[data-ring="speed"]')
    let first, last, sweep = -1, maxSpeed = 0
    const screen = document.body.dataset.screen
    await new Promise((done, fail) => {
      const guard = setTimeout(() => fail(Error('Frame clock stalled')), duration * 1000 + 8000)
      const tick = t => {
        if (document.body.dataset.screen !== screen) { clearTimeout(guard); return fail(Error('Left ' + screen + ' for ' + document.body.dataset.screen + '. Keep the window focused.')) }
        if (first === undefined) first = t
        else { ms.push(t - last); cpu.push(frames.busy) }
        frames.busy = 0
        last = t
        if (ms.length % 30 === 0) {
          sizes.add(gl.drawingBufferWidth + 'x' + gl.drawingBufferHeight)
          maxSpeed = Math.max(maxSpeed, Number(speedEl?.textContent) || 0)
        }
        if (drift) {
          const change = Math.floor((t - first) / 1650)
          if (change !== sweep) {
            if (sweep >= 0) window.dispatchEvent(new KeyboardEvent('keyup', { code: sweep % 2 ? 'KeyD' : 'KeyA' }))
            sweep = change
            window.dispatchEvent(new KeyboardEvent('keydown', { code: sweep % 2 ? 'KeyD' : 'KeyA' }))
          }
        }
        if (t - first >= duration * 1000) {
          clearTimeout(guard)
          if (sweep >= 0) window.dispatchEvent(new KeyboardEvent('keyup', { code: sweep % 2 ? 'KeyD' : 'KeyA' }))
          return done()
        }
        raf.call(window, tick)
      }
      raf.call(window, tick)
    })
    return { ms, cpu, sizes: [...sizes], maxSpeed }
  }, { duration, drift: route.mode === 'drift' })
}

async function enter(page, route) {
  const click = async id => {
    await page.locator(rowOf(id)).first().click()
    // A mode with a second local seat asks for the player count first.
    if (['cup', 'race', 'map', 'story', 'arena'].includes(id) && await page.evaluate(() => document.body.dataset.screen === 'players'))
      await page.locator('[data-act="players-1"]').click()
  }
  await page.evaluate(() => {
    window.__entered = undefined
    // Time from the click event itself, before the game's own click handler,
    // so Playwright's round-trips and earlier menu clicks are excluded. The
    // last click before the driving screen is the one that loads it.
    let start
    const mark = () => { start = performance.now() }
    document.addEventListener('click', mark, true)
    const watch = () => {
      const s = document.body.dataset.screen
      if (s === 'race' || s === 'field' || s === 'garage') {
        document.removeEventListener('click', mark, true)
        // The first frame drawn on the driving screen.
        requestAnimationFrame(() => { window.__entered = performance.now() - start })
      } else requestAnimationFrame(watch)
    }
    requestAnimationFrame(watch)
  })
  if (route.kind === 'race') await click('race')
  else if (route.kind === 'trial') { await click('events'); await click('trial'); await page.locator('[data-act="race"]').first().click() }
  else if (route.kind === 'garage') await click('garage')
  else { if (route.mode !== 'roam') await click('events'); await click(route.mode); await click('play-field') }
  await page.waitForFunction(() => window.__entered !== undefined, null, { timeout: 60000 })
  return Math.round(await page.evaluate(() => window.__entered))
}

// Close the game and kill it if it has not exited after 15 s, so a failed run
// never leaves a GPU-holding process behind.
async function quit(app) {
  const child = app.process()
  const exited = new Promise(r => child.exitCode !== null || child.signalCode !== null ? r() : child.once('exit', r))
  let timer
  await Promise.race([Promise.all([app.close().catch(() => undefined), exited]), new Promise(r => { timer = setTimeout(r, 15000) })])
  clearTimeout(timer)
  if (child.exitCode === null && child.signalCode === null) child.kill()
}

async function launch(profileDir) {
  const args = ['--user-data-dir=' + profileDir, '--mute-audio', ...arg('chromium', '').split(',').filter(Boolean)]
  const env = { ...process.env, SANDUR_BACKGROUND_TEST: '0', SANDUR_GPU_RASTER: flag('gpu-raster') ? '1' : '0' }
  const start = performance.now()
  const app = await _electron.launch(local ? { args: ['.', ...args], env } : { executablePath, args, env })
  try {
    const page = await app.firstWindow()
    page.setDefaultTimeout(60000)
    await page.waitForSelector('nav')
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))
    const coldLaunchMs = Math.round(performance.now() - start)
    const gpu = await app.evaluate(async ({ BrowserWindow, app }, { width, height, windowed }) => {
      const win = BrowserWindow.getAllWindows()[0]
      if (windowed) { win.setContentSize(width, height); win.setPosition(0, 0) }
      else win.setFullScreen(true)
      win.focus()
      const status = app.getGPUFeatureStatus()
      // The active GPU's driver, from the basic info when it has one.
      const driver = info => {
        const devices = info?.gpuDevice ?? []
        return (devices.find(d => d.active) ?? devices[0])?.driverVersion
      }
      const driverVersion = driver(await app.getGPUInfo('basic').catch(() => undefined)) ??
        driver(await app.getGPUInfo('complete').catch(() => undefined)) ?? null
      return { raster: status.rasterization, canvas2d: status['2d_canvas'], webgl2: status.webgl2, driverVersion }
    }, { width, height, windowed })
    await page.waitForTimeout(1200)
    // Startup marks from desktop/main.cjs, in ms since the main process began.
    const startup = await app.evaluate(() => globalThis.sandurStartup ?? null)
    return { app, page, coldLaunchMs, ...gpu, startup }
  } catch (error) {
    await quit(app)
    throw error
  }
}

// Runs a PowerShell script from benchmark-capture.mjs and returns its output.
function powershell(script) {
  return new Promise((done, fail) => execFile('powershell.exe',
    ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
    { windowsHide: true, timeout: 30000 },
    (error, stdout, stderr) => error
      ? fail(Error(`PowerShell failed: ${String(stderr || error.message).trim().slice(0, 400)}`))
      : done(String(stdout).trim())))
}
// Every process of the game's executable, for gameGpuProcesses().
const processes = async () => [].concat(JSON.parse(await powershell(processQuery(gameExe)) || '[]'))
const wait = ms => new Promise(done => setTimeout(done, ms))
async function until(test, ms) {
  const end = Date.now() + ms
  while (!test()) {
    if (Date.now() > end) return false
    await wait(50)
  }
  return true
}

// --recovery on the last launch: (a) a lost WebGL context, (b) on Windows this
// game's GPU process ended in a race. See the header.
async function recover(app, page, slow) {
  const events = []
  // Screens come from a MutationObserver through a binding, so a recovery
  // screen that lasts a single frame is still seen; loads come from
  // Playwright. Both are stamped here in arrival order.
  await page.exposeFunction('__sandurScreen', screen => {
    const last = events.at(-1)
    if (last?.type !== 'screen' || last.screen !== screen) events.push({ at: Date.now(), type: 'screen', screen })
  })
  const watch = () => page.evaluate(() => {
    const send = () => window.__sandurScreen(document.body.dataset.screen ?? null)
    new MutationObserver(send).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] })
    send()
  }).catch(() => undefined)
  const loaded = () => { events.push({ at: Date.now(), type: 'load' }); watch() }
  const seen = (screen, from) => events.some(e => e.type === 'screen' && e.screen === screen && e.at >= from)
  const backHome = from => {
    const load = events.find(e => e.type === 'load' && e.at >= from)
    return !!load && seen('home', load.at)
  }
  const race = async () => {
    await page.evaluate(() => document.fonts.ready)
    await enter(page, routes.brekka)
    await page.waitForTimeout(3000)
  }
  // Back on the menu: its refresh rate, then the throttle again.
  const menu = async () => {
    const menuHz = refreshHz(await menuIntervals(page))
    await slow()
    return menuHz
  }

  // A Brekka race after the recovery: frames drawn, whether the context is
  // lost, and the requested and drawn buffer.
  async function nextRace() {
    try {
      await page.evaluate(() => document.fonts.ready)
      await watchFrames(page)
      await enter(page, routes.brekka)
      const requested = await requestedBuffer(page)
      await page.keyboard.down('w')
      await page.keyboard.down('Shift')
      await page.waitForTimeout(2000)
      const s = await sample(page, 3, routes.brekka)
      const contextLost = await page.evaluate(() =>
        document.querySelector('#scene canvas')?.getContext('webgl2')?.isContextLost() ?? true)
      const { fps, p95 } = summarise(s.ms)
      return { frames: s.ms.length, fps, p95, maxSpeed: s.maxSpeed, contextLost, buffer: { requested, series: await finishFrames(page) } }
    } catch (error) {
      return { frames: 0, error: String(error?.message ?? error).split('\n')[0] }
    } finally {
      await page.keyboard.up('Shift').catch(() => undefined)
      await page.keyboard.up('w').catch(() => undefined)
    }
  }

  // (b) Only the GPU process whose parent chain leads to the game's main
  // process, re-checked just before Stop-Process.
  async function endGpuProcess() {
    const name = 'gpu-process'
    await race()
    const mainPid = await app.evaluate(() => process.pid)
    const table = await processes()
    const pids = gameGpuProcesses(table, mainPid)
    if (pids.length !== 1) {
      return { name, ok: false, mainPid, gpuPids: pids, problems: [`${pids.length} GPU processes of the game found instead of 1; nothing was stopped`] }
    }
    const target = table.find(row => row.pid === pids[0])
    const stopped = /^stopped (\d+)$/.exec(await powershell(stopScript(target)))
    if (!stopped) {
      return { name, ok: false, mainPid, gpuPid: target.pid, problems: [`GPU process ${target.pid} changed before it could be ended; nothing was stopped`] }
    }
    const lostAt = Number(stopped[1])
    await until(() => backHome(lostAt), 15000)
    await wait(3000) // a second load would land here
    const timeline = events.slice()
    const home = backHome(lostAt)
    const gpuPidsAfter = gameGpuProcesses(await processes(), mainPid)
    const menuHz = home ? await menu() : undefined
    const next = home ? await nextRace() : undefined
    return { name, mainPid, gpuPid: target.pid, gpuPidsAfter, menuHz, ...recoveryResult(timeline, { lostAt, next }), next }
  }

  // Brekka by day, as in the routes. This reload comes before the count.
  await page.evaluate(cfg => {
    const saved = JSON.parse(localStorage.getItem('need-for-sandur.v1') || '{}')
    localStorage.setItem('need-for-sandur.v1', JSON.stringify({ ...saved, ...cfg }))
  }, { ...routes.brekka.profile, quality })
  await page.reload()
  await slow()
  await page.waitForSelector('nav')
  await watch()
  page.on('load', loaded)
  try {
    // (a) Lose the context in a race and restore it once the recovery screen shows.
    await race()
    const lostAt = Date.now()
    const lost = await page.evaluate(() => {
      const lose = document.querySelector('#scene canvas')?.getContext('webgl2')?.getExtension('WEBGL_lose_context')
      if (!lose) return false
      window.__sandurLose = lose
      lose.loseContext()
      return true
    })
    let context
    if (!lost) context = { name: 'context', ok: false, problems: ['WEBGL_lose_context is unavailable'] }
    else {
      await until(() => seen('recovery', lostAt), 10000)
      const restoredAt = Date.now()
      await page.evaluate(() => window.__sandurLose?.restoreContext()).catch(() => undefined)
      await until(() => backHome(lostAt), 15000)
      await wait(3000) // a second load would land here
      context = { name: 'context', ...recoveryResult(events, { lostAt, restoredAt }) }
      if (backHome(lostAt)) context.menuHz = await menu()
    }

    let gpu
    if (process.platform !== 'win32') gpu = { name: 'gpu-process', skipped: 'Windows only' }
    else if (!lost || !backHome(lostAt)) gpu = { name: 'gpu-process', ok: false, problems: ['not run: the context case did not return to the menu'] }
    else gpu = await endGpuProcess()

    const cases = [context, gpu]
    const { pass, line } = recoveryVerdict(cases)
    console.log('  ' + line)
    return { cases, pass, verdict: line }
  } finally {
    page.off('load', loaded)
  }
}

const report = { label, fullscreen: !windowed, requestedSize: windowed ? `${width}x${height}` : undefined, quality,
  gpuRaster: flag('gpu-raster'), cpuThrottle: throttle ?? null, profiled: profiling, presentmon: !!presentMon, recovery,
  notes: ['buffer.requested.msaaCap is the GPU limit gl.MAX_SAMPLES. Achieved MSAA, the adaptive ratio and the shutter state ' +
    'are not observable from outside the game; buffer.series is the drawing buffer the game actually used.'],
  launches: [], errors: [] }
const clean = dir => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
  .catch(error => report.errors.push(`Could not remove ${dir}: ${error.message}`))
const shared = flag('warm') ? await mkdtemp(join(tmpdir(), 'sandur-win-')) : undefined
// The open game and its scratch profile, closed and removed in finally if a
// launch or route throws.
let at = 'start', app, scratch
try {
  if (profiling || presentMon) await mkdir('.studio', { recursive: true })
  for (let n = 0; n < launches; n++) {
    at = `launch ${n + 1}`
    const profileDir = shared ?? (scratch = await mkdtemp(join(tmpdir(), 'sandur-win-')))
    const launched = await launch(profileDir)
    app = launched.app
    const { page, coldLaunchMs, raster, canvas2d, webgl2, driverVersion, startup } = launched
    // Errors fail the run, except those kept with --recovery's deliberate losses.
    let sink = report.errors
    page.on('pageerror', e => sink.push(e.message))
    page.on('console', m => { if (m.type() === 'error') sink.push(m.text().slice(0, 240)) })
    const info = await page.evaluate(() => {
      const gl = document.querySelector('#scene canvas')?.getContext('webgl2')
      const debug = gl?.getExtension('WEBGL_debug_renderer_info')
      const px = (w, h) => Math.round(w * devicePixelRatio) + 'x' + Math.round(h * devicePixelRatio)
      return { renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'unknown',
        viewport: innerWidth + 'x' + innerHeight, dpr: devicePixelRatio,
        // Measured after the resize: the game window and the display mode in device pixels.
        pixels: px(innerWidth, innerHeight), display: px(screen.width, screen.height) }
    })
    const menu = await menuIntervals(page)
    const run = { launch: n + 1, coldLaunchMs, raster, canvas2d, webgl2, driverVersion, startup, ...info,
      displayHz: Math.round(1000 / summarise(menu).p50), menuHz: refreshHz(menu), routes: [] }
    report.launches.push(run)
    console.log(`launch ${n + 1}: ${coldLaunchMs} ms to menu · ${info.pixels} px on ${info.display} @${info.dpr} · menu ${run.menuHz} Hz · raster ${raster} · 2d canvas ${canvas2d} · ${info.renderer} · driver ${driverVersion}`)
    // One DevTools session per launch for --cpu-throttle and --cpu-profile.
    // Throttling starts after the menu sample so displayHz stays the display's.
    const cdp = throttle || profiling ? await page.context().newCDPSession(page) : undefined
    const slow = async () => { if (throttle) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle }) }
    await slow()
    for (const id of routeIds) {
      at = `launch ${n + 1} ${id}`
      const route = routes[id]
      await page.evaluate(cfg => {
        sessionStorage.setItem('sandur.driver-ready', '1')
        sessionStorage.setItem('sandur.arrived', '1')
        const saved = JSON.parse(localStorage.getItem('need-for-sandur.v1') || '{}')
        localStorage.setItem('need-for-sandur.v1', JSON.stringify({ ...saved, ...cfg }))
      }, { ...route.profile, quality })
      await page.reload()
      await slow()
      await page.waitForSelector('nav')
      await page.evaluate(() => document.fonts.ready)
      const profileRoute = profiling && route.kind !== 'garage'
      if (profileRoute) {
        await cdp.send('Profiler.enable')
        await cdp.send('Profiler.setSamplingInterval', { interval: 200 }) // microseconds
      }
      await watchFrames(page)
      const firstFrameMs = await enter(page, route)
      // 5 s from the start of the route: the 2 s lead-in and about 3 s after GO.
      let profiled
      if (profileRoute) {
        await cdp.send('Profiler.start')
        const file = `.studio/${label}-${id}-L${n + 1}.cpuprofile`
        profiled = new Promise(done => setTimeout(done, 5000))
          .then(() => cdp.send('Profiler.stop'))
          .then(({ profile }) => writeFile(file, JSON.stringify(profile)))
          .then(() => file, error => { report.errors.push(`${id} CPU profile: ${error.message}`) })
      }
      if (run.renderer === 'unknown') run.renderer = await page.evaluate(() => {
        const gl = document.querySelector('#scene canvas')?.getContext('webgl2')
        const debug = gl?.getExtension('WEBGL_debug_renderer_info')
        return debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'unknown'
      })
      const requested = await requestedBuffer(page)
      if (route.kind === 'trial') await driveDescent(page)
      else if (route.kind !== 'garage') { await page.keyboard.down('w'); await page.keyboard.down('Shift') }
      await page.waitForTimeout(2000)
      const memBefore = route.retries ? await memory(app, page) : undefined
      const gpu = gpuSampler()
      // Repeating a label must never pick up a previous run's CSV.
      const presented = presentMonCapture(resolve(`.studio/${label}-${id}-L${n + 1}-${randomUUID()}.presentmon.csv`))
      let s, gpuStats
      try { s = await sample(page, seconds, route) } finally { gpuStats = gpu.stop() }
      const presentmon = await presented?.finish(1000 / run.displayHz)
      if (presentmon?.error) report.errors.push(`${id}: ${presentmon.error}`)
      const cpuProfile = await profiled
      if (route.kind !== 'garage' && route.kind !== 'trial') { await page.keyboard.up('Shift'); await page.keyboard.up('w') }
      const cpu = summarise(s.cpu)
      const result = { route: id, firstFrameMs, ...summarise(s.ms), cpuP50: cpu.p50, cpuP95: cpu.p95, cpuMax: cpu.max,
        sizes: s.sizes, maxSpeed: s.maxSpeed, gpu: gpuStats, presentmon, cpuProfile }
      let retries
      if (route.retries) {
        result.retryMs = []
        retries = []
        for (let r = 0; r < route.retries; r++) {
          const retry = await page.evaluate(async () => {
            const speed = document.querySelector('[data-speed]')
            if (document.body.dataset.screen === 'race') document.querySelector('[data-act="pause"]').click()
            const start = performance.now()
            document.querySelector('[data-act="restart"], #shore [data-row="restart"]').click()
            while (speed.isConnected && performance.now() - start < 5000) await new Promise(r => requestAnimationFrame(r))
            if (speed.isConnected) throw Error('No restart')
            await new Promise(r => requestAnimationFrame(r))
            // at is on the buffer series clock.
            return { at: Math.round(start - window.__sandurFrames.start), ms: Math.round(performance.now() - start) }
          })
          retries.push(retry)
          result.retryMs.push(retry.ms)
          await page.waitForTimeout(1500)
        }
        await page.waitForTimeout(1500)
        result.memBefore = memBefore
        result.memAfter = await memory(app, page)
      }
      const series = await finishFrames(page)
      result.buffer = { requested, series, ...(retries && { retries: acrossRetries(series, retries) }) }
      run.routes.push({ ...result, ms: s.ms.map(v => +v.toFixed(2)), cpu: s.cpu.map(v => +v.toFixed(2)) })
      const g = gpuStats ? ` gpu ${gpuStats.util}% @${gpuStats.clockMHz} MHz` : ''
      console.log(`  ${id.padEnd(8)} enter ${String(firstFrameMs).padStart(5)} ms · ${result.fps} fps p50 ${result.p50} p95 ${result.p95} p99 ${result.p99} max ${result.max} · >20 ${result.over20} >33 ${result.over33} · cpu p50 ${cpu.p50} p95 ${cpu.p95} · ${s.sizes.join(',')}${g}` +
        (result.retryMs ? ` · retry ${result.retryMs.join('/')} ms · mem ${memBefore.workingSetMB}→${result.memAfter.workingSetMB} MB` : ''))
      const kept = result.buffer.retries?.filter(r => r.kept).length
      console.log(`           buffer ${seriesText(series)} · asked ${requested.pixels} (${requested.css} @${requested.dpr}) ${requested.quality} · MSAA cap ${requested.msaaCap}` +
        (result.buffer.retries ? ` · size kept on ${kept}/${result.buffer.retries.length} retries` : ''))
      if (presentmon) console.log(`           PresentMon ${presentmon.error ?? `${presentmon.displayed} displayed · p50 ${presentmon.p50} p95 ${presentmon.p95} p99 ${presentmon.p99} · >${presentmon.limitMs} ms ${presentmon.overLimit} · ${presentmon.presentMode}`}`)
      if (route.kind !== 'garage' && s.maxSpeed < 5) report.errors.push(`${id}: car did not move`)
    }
    if (recovery && n === launches - 1) {
      at = `launch ${n + 1} recovery`
      const during = []
      sink = during
      try {
        run.recovery = await recover(app, page, slow)
      } finally {
        sink = report.errors
        if (!run.recovery) report.errors.push(...during)
      }
      run.recovery.errors = during
      if (during.length) console.log(`  ${during.length} console or page errors during the deliberate losses, kept in launches[].recovery.errors`)
      if (!run.recovery.pass) report.errors.push(run.recovery.verdict)
    }
    await quit(app)
    app = undefined
    // GPU program cache and V8 code cache, read before the profile is removed.
    run.cache = await cacheSizes(profileDir)
    console.log(`  cache: GPUCache ${run.cache.entries} entries, ${run.cache.bytes} bytes · Code Cache ${run.cache.codeCacheBytes} bytes`)
    if (scratch) await clean(scratch)
    scratch = undefined
  }
} catch (error) {
  report.errors.push(`${at}: ${error?.stack ?? error}`)
} finally {
  if (app) await quit(app)
  if (scratch) await clean(scratch)
  if (shared) await clean(shared)
  await mkdir('.studio', { recursive: true })
  await writeFile(`.studio/${label}.json`, JSON.stringify(report, null, 1))
  if (report.errors.length) {
    console.log('Errors:\n' + report.errors.join('\n'))
    process.exitCode = 1
  }
}
