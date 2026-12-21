// node scripts/profile-frame.mjs [--build] [--scenes=brekka,split] [--modes=free,serial,profile,trace,count,gpu]
//   [--dist=.studio/profile-dist] [--out=.studio/profile-frame] [--label=base] [--frames=600] [--repeat=4]
//   [--against=<reference build>]  Interleave builds scene by scene. The reference uses <label>-base.
//   [--stills] [--compare=<folder a>,<folder b>] [--dev]
// --stills --against=<reference build> captures both versions at the same
// three simulation frames. --compare then checks matching PNGs in the two
// output folders. The JSON files retain the frame and HUD of each capture.
//
// Where one frame of the built game goes, on High, in the headless shell on the
// real GPU with vsync and the frame limit off. Needs no change in src/.
// Every scene runs on a fixed clock (60 steps a second) with fixed seeds and
// scripted keys, so frame N is the same picture in every run and every build.
//
//   free     uncapped frame interval, nothing attached
//   serial   script time, its segments, and whole-frame GPU time. Each frame
//            waits for the GPU, so a full command buffer is not counted as script
//   profile  CPU profiler: script time by part and by function
//   trace    Chrome trace: style, layout, paint, commit, GC, GPU process
//   count    draw calls, triangles, state changes, uploads, sound calls, DOM writes
//   census   every object of the world: matrix work, what moved, who drew it
//   same     draw each frame from the frame list and again with Three's own walk, compare every draw
//   gpu      GPU time by pass and scene group: hold a frame, leave one part out
//
// Hold both machine locks for a timing run. Compare two builds in one session.
// --dev serves src/ without a build, for the modes that measure no time.
import { mkdir, readFile, readdir, realpath, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { SourceMap } from 'node:module'
import { cpus, loadavg, totalmem } from 'node:os'
import { execFileSync } from 'node:child_process'
import { basename, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright-core'
import { build, createServer, preview } from 'vite'
import { instrument } from './profile-frame-page.js'
import { testBrowser } from './test-browser.mjs'

const { values: options } = parseArgs({ options: {
  build: { type: 'boolean' }, dist: { type: 'string', default: '.studio/profile-dist' }, out: { type: 'string', default: '.studio/profile-frame' },
  label: { type: 'string', default: 'base' }, scenes: { type: 'string' }, modes: { type: 'string', default: 'free,serial,profile,trace,count,gpu' },
  frames: { type: 'string', default: '600' }, repeat: { type: 'string', default: '4' }, quality: { type: 'string', default: 'high' },
  stills: { type: 'boolean' }, compare: { type: 'string' }, width: { type: 'string', default: '1512' }, height: { type: 'string', default: '982' },
  blocks: { type: 'string', default: '3' }, report: { type: 'string' }, against: { type: 'string' }, dev: { type: 'boolean' },
} })
const root = resolve(import.meta.dirname, '..')
const dist = resolve(root, options.dist), out = resolve(root, options.out, options.label)
const frames = Number(options.frames), repeat = Number(options.repeat)
const modes = options.stills ? ['stills'] : options.modes.split(',')
// A hair over 1/60 s, so every frame runs its two 120 Hz ticks and rounding never decides it.
const seed = 62420, hz = 60, stepMs = 1000 / hz + .01
// The loop of coreLoop() in milliseconds on a Super core of the M5 Max at full clock.
// Game script touches memory, so it slows down less than the loop does. Over
// eight runs at 1.09 to 2.05 times the loop time, script followed the 0.6th
// power of it, and all eight then agreed within 4 percent.
const coreReference = .078, coreShare = .6
const go = 186 // Three seconds of countdown, then six frames.

const race = (track, light, more = {}) => ({ kind: 'race', from: 250, profile: { track, light, ...more },
  keys: [[go, 'keydown', 'KeyW']] })
const scenes = {
  brekka: { title: '12-car race, Brekka, day', ...race('brekka', 'day') },
  hals: { title: '12-car race, Háls, day', ...race('hals', 'day') },
  night: { title: '12-car race, Brekka, winter night', ...race('brekka', 'aurora', { winter: true }) },
  split: { title: 'Two-player split, Brekka, day', ...race('brekka', 'day'), players: 2,
    keys: [[go, 'keydown', 'KeyW'], [go, 'keydown', 'ArrowUp']] },
  town: { title: 'Karmageddon town, 6 cars, day', kind: 'arena', from: 300, profile: { light: 'day' }, keys: [[30, 'keydown', 'KeyW'], [240, 'keydown', 'KeyA'], [270, 'keyup', 'KeyA'], [520, 'keydown', 'KeyD'], [560, 'keyup', 'KeyD']] },
  roam: { title: 'Free Roam from Brekka, day', kind: 'roam', from: 240, profile: { roamLight: 'day' },
    // The reset key puts the car on road 624, facing along it.
    keys: [10, 300, 600].flatMap(at => [[at, 'keydown', 'KeyR'], [at + 3, 'keyup', 'KeyR']]).concat([[16, 'keydown', 'KeyW']]) },
  story: { title: 'Story, first chapter drive', kind: 'story', from: 120, profile: {}, keys: [[10, 'keydown', 'KeyW']] },
}
const names = options.scenes?.split(',') ?? Object.keys(scenes)
for (const name of names) if (!scenes[name]) throw Error('Scenes are ' + Object.keys(scenes).join(', '))

// Parts of the world a GPU variant leaves out. Matched against "top group / child".
const groups = [
  ['terrain', 'ÍslandsDEM'],
  ['verge, grass and stones', '^Ingjaldssandur / (Shingle|Wild verge|Sedge|Roadside|Brekka \\| home|Fescue|Flugvöllur \\| )'],
  ['water', 'Áin, tributaries|Sauðanes \\|'],
  ['road', '^Route '],
  ['buildings, fields, town', 'farmsteads|Karmageddon|^Heim'],
  ['cars', '^(Grid shadow|Mazda|Subaru|Mitsubishi|Volvo|Eldur|Massey|Land Rover|Toyota|Sandur Lundi|Rival lamp)'],
  ['effects and set pieces', '^(Road spray|Wheel effect|Orbit|Festival|Family race|Race forks|Winter|Speed|Flight|Grass)|Harvest festival'],
  ['sky', '^(Daylight|Aurora|Sunset|Rain)'],
]
const casters = [groups[5], groups[1], ['everything else', '^(?!Grid shadow|Mazda|Subaru|Mitsubishi|Volvo|Eldur|Massey|Land Rover|Toyota|Sandur Lundi|Ingjaldssandur / (Shingle|Wild|Sedge|Roadside|Fescue))']]

if (options.compare) {
  await compareStills(...options.compare.split(',').map(p => resolve(root, p)))
  process.exit()
}
if (options.build) await build({ root, logLevel: 'warn', build: { outDir: dist, emptyOutDir: true, minify: false, sourcemap: true } })
const untimed = ['count', 'census', 'same', 'stills']
if (options.dev && modes.some(m => !untimed.includes(m))) throw Error('Time a build, not the development server')
if (!options.dev && !existsSync(join(dist, 'index.html'))) throw Error('No build in ' + dist + '. Pass --build.')
const against = options.against && resolve(root, options.against)
if (against && (options.dev || !existsSync(join(against, 'index.html')))) throw Error('--against needs two built games')
await mkdir(out, { recursive: true })

// Isolation gives performance.now() 5 microsecond steps instead of 100.
const serve = { host: '127.0.0.1', port: 0, headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' } }
const server = options.dev ? await (await createServer({ root, logLevel: 'warn', server: { ...serve, port: 5199, hmr: false, watch: null, fs: { allow: [root, await realpath(join(root, 'node_modules'))] } } })).listen()
  : await preview({ root, build: { outDir: dist }, preview: serve })
const reference = against && await preview({ root, build: { outDir: against }, preview: serve })
const browser = await chromium.launch(testBrowser(['--mute-audio', '--autoplay-policy=no-user-gesture-required',
  '--disable-frame-rate-limit', '--disable-gpu-vsync']))
const report = { label: options.label, date: new Date().toISOString(), cpu: cpus()[0].model, memoryGB: Math.round(totalmem() / 2 ** 30),
  browser: browser.version(), viewport: [Number(options.width), Number(options.height)], scale: 2, quality: options.quality, hz, frames, seed, scenes: {} }

let opened = []
async function open(scene, url) {
  const context = await browser.newContext({ viewport: { width: report.viewport[0], height: report.viewport[1] }, deviceScaleFactor: 2, serviceWorkers: 'block' })
  const page = await context.newPage()
  page.setDefaultTimeout(90000)
  const errors = opened = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 1000)) })
  await page.addInitScript(profile => {
    sessionStorage.setItem('sandur.driver-ready', '1')
    sessionStorage.setItem('sandur.arrived', '1')
    sessionStorage.setItem('sandur.bench', '1')
    localStorage.setItem('need-for-sandur.v1', JSON.stringify(profile))
  }, { courseVersion: 4, car: 'cx30', quality: options.quality, assist: true, motion: true, camera: 0, ...scene.profile })
  await page.addInitScript(instrument, { seed, stepMs })
  // The story benchmark starts at the drive, after the playable prologue.
  if (scene.kind === 'story') {
    const drive = new URL(url)
    drive.searchParams.set('films', '0')
    url = drive.href
  }
  await page.goto(url)
  const screen = id => page.waitForFunction(id => document.body.dataset.screen === id, id, { polling: 50 })
  const click = async id => {
    await page.waitForFunction(id => document.querySelector('[data-act="' + id + '"]'), id, { polling: 50 })
    await page.evaluate(id => document.querySelector('[data-act="' + id + '"]').click(), id)
  }
  // An older build can still play an arrival that consumes the first click.
  const enter = async (id, next) => {
    await screen('home')
    await page.waitForFunction(([id, next]) => {
      if (document.body.dataset.screen === next) return true
      document.querySelector('[data-act="' + id + '"]')?.click()
      return document.body.dataset.screen === next
    }, [id, next], { polling: 500 })
  }
  await screen('home')
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(keys => { window.sandurProfile.script = keys }, scene.keys)
  const players = scene.players ?? 1
  if (scene.kind === 'race') {
    await page.evaluate(() => { window.sandurProfile.ready = () => document.body.dataset.screen === 'race' })
    await enter('race', 'players')
    await click('players-' + players)
    if (players === 2) {
      await screen('split')
      await click('split-go')
    }
  } else if (scene.kind === 'story') {
    // Confirm the dialogue until the drive begins.
    await page.evaluate(() => {
      const P = window.sandurProfile
      let n = 0
      const phase = () => document.querySelector('.story-hud')?.dataset.phase
      P.ready = () => document.body.dataset.screen === 'field' && phase() === 'drive'
      P.idle = () => {
        if (P.started) { P.idle = null; return }
        if (document.body.dataset.screen !== 'field' || phase() !== 'intro') return
        n++
        if (n % 24 === 0) P.key('keydown', 'Enter')
        if (n % 24 === 3) P.key('keyup', 'Enter')
      }
    })
    await enter('story', 'players')
    await click('players-1')
    await screen('story-setup')
    await click('story-continue')
    await click('atlas-year')
    await click('story-0')
  } else {
    await page.evaluate(() => { window.sandurProfile.ready = () => document.body.dataset.screen === 'field' })
    if (scene.kind === 'arena') {
      await enter('events', 'events')
      await click('arena')
      await screen('players')
      await click('players-1')
      // The debris physics arrives after the menu. A round that starts without it plays differently.
      await page.waitForFunction(() => performance.getEntriesByType('resource').some(r => r.name.includes('rapier') && r.responseEnd), undefined, { polling: 50 })
      await page.evaluate(async () => { for (let i = 0; i < 60; i++) await window.sandurProfile.tick() })
    } else if (await page.locator('[data-act="roam"]').count()) {
      await enter('roam', 'activity')
    } else {
      // In 1.4 Free Roam was inside More modes. Only time the drive.
      await enter('events', 'events')
      await click('roam')
    }
    await screen('activity')
    await click('play-field')
  }
  await page.waitForFunction(() => window.sandurProfile.started && window.sandurProfile.renderer, undefined, { polling: 50 })
  if (scene.kind === 'arena' && await page.evaluate(() => document.body.dataset.debris) !== 'rapier') throw Error('The town started without its debris physics')
  return { page, context, errors }
}

let gpuPid
async function gpuInfo() {
  const session = await browser.newBrowserCDPSession()
  const { gpu } = await session.send('SystemInfo.getInfo')
  const page = await browser.newPage()
  const gl = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    return { vendor: gl.getParameter(info.UNMASKED_VENDOR_WEBGL), renderer: gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
      timerQuery: !!gl.getExtension('EXT_disjoint_timer_query_webgl2'), samples: [...gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA8, gl.SAMPLES)] }
  })
  await page.close()
  const features = gpu.featureStatus ?? {}
  const { processInfo } = await session.send('SystemInfo.getProcessInfo')
  return { ...gl, pid: processInfo.find(p => p.type === 'GPU')?.id, devices: gpu.devices.map(d => [d.vendorString, d.deviceString].join(' ')), gpuCompositing: features.gpu_compositing, webgl: features.webgl, rasterization: features.rasterization }
}

// Profiler samples by part. The innermost marker on the stack decides.
let maps
async function loadMaps(dist) {
  maps = new Map()
  for (const name of await readdir(join(dist, 'assets'))) if (name.endsWith('.js.map'))
    maps.set(name.slice(0, -4), new SourceMap(JSON.parse(await readFile(join(dist, 'assets', name), 'utf8'))))
}
function locate(frame) {
  const map = maps.get(basename(frame.url ?? ''))
  if (!map) return { file: frame.url ? basename(frame.url) : '', line: frame.lineNumber + 1, name: frame.functionName }
  const entry = map.findEntry(frame.lineNumber, frame.columnNumber)
  const source = entry.originalSource ?? ''
  const file = source.includes('node_modules/') ? source.split('node_modules/').at(-1) : source.replace(/^.*?src\//, 'src/')
  return { file, line: (entry.originalLine ?? -1) + 1, name: frame.functionName }
}
const hudFile = /^src\/(hud|.*-hud|hud-.*|seat-.*|minimap|story-page|story-voice|story-pen|item-reel|impact-hud)/
const soundFile = /^src\/(audio|.*-audio|.*-sound|.*-foley|impact-kit|synth|engine|.*-music|music|sound|story-radio|voice)/
const simFile = /^src\/(race|race-items|arena-sim|split-race|split-session|deck-items|arena-items|arena-debris|roam|roam-.*|circuit-.*|story-play|valley-drive|field-drive|replay|course-rules|.*-drive|bots?|.*-rules|breakables)\.ts/
function partOf(stack) {
  let inner = ''
  for (const f of stack) { // from the leaf to the root
    if (f.name === 'harnessSync') return 'harness'
    const three = f.file.startsWith('three/')
    if (three) {
      if (/WebGLShadowMap/.test(f.name) || (f.file.includes('three.module') && f.name === 'render' && f.shadow)) return 'draw: shadow pass'
      if (/updateMatrixWorld|updateWorldMatrix/.test(f.name)) inner ||= 'matrices'
      if (/^projectObject$|WebGLRenderList|sort|painterSort|intersectsObject|intersectsSphere/i.test(f.name)) inner ||= 'cull and sort'
      if (/^renderObjects?$|^renderScene$|renderBufferDirect/.test(f.name)) inner ||= 'draw'
      if (/WebGLRenderer\.render$|^render$/.test(f.name)) {
        const above = stack.slice(stack.indexOf(f) + 1)
        if (above.some(g => /ContactShade|OpticalGlow|FullScreenQuad|Shutter/.test(g.name) || /optical-glow|depth-shade|Pass\.js|shutter/.test(g.file))) return 'draw: post passes'
        if (inner === 'matrices' || inner === 'cull and sort') return inner
        return inner === 'draw' ? 'draw: world pass' : 'draw: set-up and resolve'
      }
      continue
    }
    if (f.file === 'src/car-casters.ts' || (f.file === 'src/frame-list.ts' && f.name.endsWith('shadows'))) return 'draw: shadow pass'
    if (f.file === 'src/frame-list.ts' || f.file === 'src/draw-order.ts') {
      inner ||= /update|refresh|measure|moved/i.test(f.name) ? 'matrices' : 'cull and sort'
      continue
    }
    if (hudFile.test(f.file)) return 'HUD script'
    if (soundFile.test(f.file)) return 'sound calls'
    if (simFile.test(f.file)) return inner === 'matrices' ? 'scene update' : 'game step'
    if (/^src\/(stage|vehicle|track-powers|grid-detail|spray|world|.*-art|piece-.*|stunt-.*|chase|.*-pose)/.test(f.file)) return 'scene update'
    if (/^src\/input/.test(f.file)) return 'input'
  }
  return stack.some(f => f.name === 'pump') ? 'other script' : 'outside script'
}
function readProfile(profile, count) {
  const nodes = new Map(profile.nodes.map(n => [n.id, n]))
  for (const n of profile.nodes) for (const child of n.children ?? []) nodes.get(child).parent = n
  for (const n of profile.nodes) n.at = locate(n.callFrame)
  const self = new Map()
  profile.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + profile.timeDeltas[i] / 1000))
  const parts = {}, gl = {}, functions = new Map(), inclusive = new Map(), inPart = new Map()
  for (const [id, ms] of self) {
    const leaf = nodes.get(id), stack = []
    for (let n = leaf; n; n = n.parent) stack.push(n.at)
    const name = leaf.callFrame.functionName
    const part = name === '(idle)' ? 'idle' : name === '(garbage collector)' ? 'GC' : name === '(program)' ? 'outside script' : partOf(stack)
    parts[part] = (parts[part] ?? 0) + ms
    if (part === 'harness' || part === 'idle' || part === 'outside script') continue
    if (!leaf.callFrame.url && name && !name.startsWith('(')) gl[part + ' | ' + name] = (gl[part + ' | ' + name] ?? 0) + ms
    const key = f => (f.name || '(anonymous)') + ' ' + f.file + ':' + f.line
    functions.set(key(leaf.at), (functions.get(key(leaf.at)) ?? 0) + ms)
    inPart.set(part + ' | ' + key(leaf.at), (inPart.get(part + ' | ' + key(leaf.at)) ?? 0) + ms)
    for (const k of new Set(stack.map(key))) inclusive.set(k, (inclusive.get(k) ?? 0) + ms)
  }
  const per = v => Math.round(v / count * 1000) / 1000
  const top = (map, n) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [k, per(v)])
  return { parts: Object.fromEntries(Object.entries(parts).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, per(v)])),
    native: top(new Map(Object.entries(gl)), 25), self: top(functions, 45), inPart: top(inPart, 120), inclusive: top(inclusive, 90) }
}

// A trace can be longer than the longest string, so read it line by line and
// keep only the events the report uses.
function traceEvents(buffer) {
  const events = []
  let failed = 0
  for (let start = 0; start < buffer.length;) {
    let end = buffer.indexOf(10, start)
    if (end < 0) end = buffer.length
    const line = buffer.toString('utf8', start, end).replace(/^\{"traceEvents":\[/, '').replace(/,\s*$/, '')
    start = end + 1
    if (!line.startsWith('{"')) continue
    let event
    try { event = JSON.parse(line) } catch { failed++; continue }
    if (event.ph === 'X' || event.ph === 'M' || event.cat?.includes('blink.user_timing')) events.push(event)
  }
  if (failed > 2) console.warn('Trace lines not understood: ' + failed)
  return events
}

// Chrome trace events between the two marks of P.record, per frame.
function readTrace(events, count) {
  const mark = name => events.find(e => e.name === name && e.cat?.includes('blink.user_timing'))
  const a = mark('profile-start'), b = mark('profile-end')
  if (!a || !b) return { error: 'no marks in the trace' }
  const threads = new Map()
  for (const e of events) if (e.ph === 'M' && e.name === 'thread_name') threads.set(e.pid + ':' + e.tid, e.args.name)
  const busy = {}, work = {}, counts = {}
  let collected = 0, styled = 0
  const main = a.pid + ':' + a.tid
  const wanted = /^(UpdateLayoutTree|Layout|PrePaint|Paint|Layerize|Commit|FireAnimationFrame|MinorGC|MajorGC|HitTest|EventDispatch|RunMicrotasks|GPUTask)$/
  for (const e of events) {
    if (e.ph !== 'X' || e.ts < a.ts || e.ts > b.ts) continue
    const thread = e.pid + ':' + e.tid, name = threads.get(thread) ?? thread
    if (/RunTask$/.test(e.name) && e.cat.includes('toplevel')) {
      const t = busy[thread === main ? 'page main thread' : name] ??= { wall: 0, cpu: 0 }
      t.wall += e.dur / 1000
      t.cpu += (e.tdur ?? 0) / 1000
    }
    if (!wanted.test(e.name) || (e.pid !== a.pid && e.name !== 'GPUTask')) continue
    work[e.name] = (work[e.name] ?? 0) + e.dur / 1000
    counts[e.name] = (counts[e.name] ?? 0) + 1
    if (e.name === 'UpdateLayoutTree') styled += e.args?.elementCount ?? 0
    if (/GC$/.test(e.name)) collected += Math.max(0, (e.args?.usedHeapSizeBefore ?? 0) - (e.args?.usedHeapSizeAfter ?? 0))
  }
  const per = v => Math.round(v / count * 1000) / 1000
  return { wallPerFrame: per((b.ts - a.ts) / 1000), work: Object.fromEntries(Object.entries(work).map(([k, v]) => [k, per(v)])), counts,
    styledElements: per(styled), collectedKB: per(collected / 1024),
    threads: Object.fromEntries(Object.entries(busy).filter(([, v]) => v.wall / count > .02).map(([k, v]) => [k, { wall: per(v.wall), cpu: per(v.cpu) }])) }
}

const sorted = a => [...a].sort((x, y) => x - y)
const quantile = (a, q) => { const s = sorted(a); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : NaN }
const median = a => quantile(a, .5)
const mean = a => a.reduce((x, y) => x + y, 0) / a.length
const round = v => Math.round(v * 1000) / 1000
const summary = a => ({ mean: round(mean(a)), p50: round(median(a)), p95: round(quantile(a, .95)), p99: round(quantile(a, .99)), max: round(Math.max(...a)) })

// GPU time each process has used so far, in milliseconds, as macOS counts it.
function gpuTimes() {
  const times = new Map()
  if (process.platform !== 'darwin') return times
  const text = execFileSync('ioreg', ['-r', '-w', '0', '-l', '-c', 'AGXDeviceUserClient'], { encoding: 'utf8', maxBuffer: 2 ** 28 })
  for (const block of text.split('+-o ')) {
    const owner = /"IOUserClientCreator" = "pid (\d+), ([^"]*)"/.exec(block)
    if (!owner) continue
    const entry = times.get(Number(owner[1])) ?? { name: owner[2], ms: 0 }
    for (const [, ns] of block.matchAll(/"accumulatedGPUTime"=(\d+)/g)) entry.ms += Number(ns) / 1e6
    times.set(Number(owner[1]), entry)
  }
  return times
}
// Other programs on the GPU over two seconds, in percent. macOS scans photos
// and video on an idle Mac (mediaanalysisd), so no run has the GPU to itself.
async function gpuGuests() {
  const before = gpuTimes(), start = performance.now()
  await new Promise(done => setTimeout(done, 2000))
  const after = gpuTimes(), span = performance.now() - start
  return [...after].map(([pid, { name, ms }]) => [name, Math.round((ms - (before.get(pid)?.ms ?? 0)) / span * 1000) / 10])
    .filter(([, share]) => share > .5).sort((a, b) => b[1] - a[1]).map(([name, share]) => name + ' ' + share)
}

// Processor use outside this run, in percent of one core. Read between scenes only.
function otherLoad() {
  const rows = execFileSync('ps', ['-Ao', 'pcpu=,comm='], { encoding: 'utf8' }).trim().split('\n').map(line => /^\s*([\d.]+)\s+(.*)$/.exec(line))
    .filter(Boolean).map(([, cpu, name]) => ({ cpu: Number(cpu), name: basename(name) })).filter(p => !/headless-shell|^ps$/.test(p.name))
  return { load: loadavg().map(round), others: Math.round(rows.reduce((n, p) => n + p.cpu, 0)),
    top: rows.sort((a, b) => b.cpu - a.cpu).slice(0, 3).map(p => p.name + ' ' + p.cpu) }
}

// The lock keeps new work out, but the last work before it may still be running.
// Read the current use (the second sample of top) until it is low.
function settle() {
  // In an interleaved comparison keep each pair close together. Log busy
  // neighbours on both sides rather than waiting up to 30s between A and B.
  const retries = against ? 1 : 30
  for (let i = 0; ; i++) {
    const text = execFileSync('top', ['-l', '2', '-s', '1', '-n', '40', '-stats', 'cpu,command'], { encoding: 'utf8' })
    const use = text.slice(text.lastIndexOf('%CPU')).split('\n').slice(1).map(line => /^\s*([\d.]+)\s+(.*)$/.exec(line)).filter(Boolean)
      .filter(([, , name]) => !/^(chrome-headless|top|kernel_task)/.test(name)).map(([, cpu, name]) => [Number(cpu), name.trim()])
    const total = Math.round(use.reduce((n, [cpu]) => n + cpu, 0))
    if (total < 200 || i === retries) return { others: total, waits: i, top: use.sort((a, b) => b[0] - a[0]).slice(0, 3).map(([cpu, name]) => name + ' ' + cpu) }
  }
}

async function measure(name, { server, report, out }, paired) {
  const scene = scenes[name], from = scene.from, to = from + frames
  const result = report.scenes[name] = { title: scene.title, from, to, errors: [] }
  const use = async work => {
    const { page, context, errors } = await open(scene, server.resolvedUrls.local[0]).catch(async error => {
      // Say where the menus stopped: a timeout alone explains nothing.
      for (const [i, page] of browser.contexts().flatMap(c => c.pages()).entries()) {
        console.error(name, 'stopped on', await page.evaluate(() => JSON.stringify({ screen: document.body.dataset.screen, frames: window.sandurProfile?.frame,
          actions: [...document.querySelectorAll('[data-act]')].slice(0, 12).map(b => b.dataset.act) })), opened.join('\n'))
        await page.screenshot({ path: join(out, name + '-stopped-' + i + '.png') }).catch(() => {})
      }
      throw error
    })
    try {
      return await work(page)
    } finally {
      result.errors.push(...errors)
      await context.close()
    }
  }
  // One idle GPU sample before each pair. There is no pause between
  // builds, and both still get a process snapshot before and after.
  result.machine = []
  if (modes.some(m => !untimed.includes(m))) {
    result.machine.push(paired ? otherLoad() : { ...settle(), gpuGuests: await gpuGuests() })
  }
  for (const mode of modes) {
    const begun = Date.now()
    if (mode === 'free' || mode === 'serial') {
      const serial = mode === 'serial', runs = []
      for (let k = 0; k < repeat; k++) runs.push(await use(async page => {
        const run = o => page.evaluate(o => window.sandurProfile.record(o), o)
        if (serial) return run({ from, to, sync: true, segments: true, query: true })
        // A second reading of GPU time, from macOS: everything this browser's
        // GPU process drew, the page compositor included.
        const read = async () => ({ ms: gpuTimes().get(gpuPid)?.ms, frame: await page.evaluate(() => window.sandurProfile.frame) })
        await page.evaluate(n => window.sandurProfile.until(n), from - 40)
        const before = await read(), result = await run({ from, to }), after = await read()
        return { ...result, process: (after.ms - before.ms) / (after.frame - before.frame) }
      }))
      result.errors.push(...runs.flatMap(run => run.errors))
      // Script time at the reference core speed.
      for (const run of runs) {
        run.speed = serial ? (median(run.core) / coreReference) ** coreShare : 1
        run.script = run.script.map(v => v / run.speed)
        for (const key in run.parts) run.parts[key] = run.parts[key].map(v => v / run.speed)
      }
      const states = new Set(runs.map(run => JSON.stringify(run.state)))
      if (states.size > 1) result.errors.push('Runs ended in different states: ' + [...states].join(' '))
      // Frame N is the same work in every run, and other programs can only add
      // to it, so take its best time across the runs. Compare only results
      // with the same number of repeats.
      const join = (pick, choose = list => Math.min(...list)) => runs.every(pick) ? pick(runs[0]).map((_, i) => choose(runs.map(run => pick(run)[i]))) : undefined
      const both = (key, pick, choose) => {
        const a = join(pick, choose)
        if (a) result[mode][key] = { ...summary(a), runs: runs.map(run => round(median(pick(run)))) }
      }
      result[mode] = { state: runs[0].state }
      if (!serial) result.free.process = { best: round(Math.min(...runs.map(run => run.process))), runs: runs.map(run => round(run.process)) }
      both('interval', run => run.interval)
      // Script is already at one core speed, so take the middle run of each frame.
      both('script', run => run.script, median)
      if (serial) {
        both('gpu', run => run.gpu)
        result.serial.core = { loop: runs.map(run => round(median(run.core))), slower: runs.map(run => round(run.speed)) }
        const segments = Object.keys(runs[0].parts)
        const stats = rollup => Object.fromEntries(segments.map(key => [key, round(rollup(join(run => run.parts[key], median)))]))
        result.serial.parts = stats(mean)
        result.serial.partsP50 = stats(median)
        result.serial.render = summary(join(run => run.script.map((_, i) => segments.reduce((sum, k) => sum + run.parts[k][i], 0)), median))
      }
    } else if (mode === 'profile') result.profile = await use(async page => {
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Profiler.enable')
      await cdp.send('Profiler.setSamplingInterval', { interval: 100 })
      // The page starts and stops the profile itself, on exact frames.
      const finished = new Promise(done => cdp.once('Profiler.consoleProfileFinished', e => done(e.profile)))
      const run = await page.evaluate(o => window.sandurProfile.record(o), { from, to, sync: true, profile: true })
      return { ...readProfile(await finished, frames), script: summary(run.script) }
    })
    else if (mode === 'trace') result.trace = await use(async page => {
      // A traced frame writes a lot of events, so trace a shorter stretch.
      const span = Math.min(frames, 180)
      await page.evaluate(n => window.sandurProfile.until(n), from - 60)
      await browser.startTracing(page, { categories: ['toplevel', 'devtools.timeline', 'blink.user_timing'] })
      const run = await page.evaluate(o => window.sandurProfile.record(o), { from, to: from + span })
      const trace = await browser.stopTracing()
      return { frames: span, megabytes: Math.round(trace.length / 2 ** 20), ...readTrace(traceEvents(trace), span), interval: summary(run.interval) }
    })
    else if (mode === 'count') result.count = await use(page => page.evaluate(o => window.sandurProfile.count(o), { from, to }))
    else if (mode === 'census') result.census = await use(page => page.evaluate(o => window.sandurProfile.census(o), { from, to }))
    else if (mode === 'same') {
      result.same = await use(page => page.evaluate(o => window.sandurProfile.same(o), { from, to }))
      console.log(name, JSON.stringify({ ...result.same, examples: result.same.examples.slice(0, 2) }))
    }
    else if (mode === 'gpu') result.gpu = await use(async page => {
      const holds = []
      for (const at of [from + 30, from + Math.round(frames / 2), to - 30]) {
        const held = await page.evaluate(o => window.sandurProfile.gpu(o), { at, groups, casters, blocks: Number(options.blocks), settle: 3, keep: 4 })
        holds.push({ at, supported: held.supported, uncapped: Object.fromEntries(Object.entries(held.uncapped).map(([key, a]) => [key, round(median(a))])), full: round(quantile(held.full, .1)), fullMedian: round(median(held.full)),
          uncappedRuns: held.uncapped, lost: Object.fromEntries(Object.entries(held.lost).map(([key, a]) => [key, a.map(round)])) })
      }
      return holds
    })
    else if (mode === 'stills') await use(async page => {
      result.stills = []
      for (const at of [from, from + Math.round(frames / 2), to]) {
        const data = await page.evaluate(n => window.sandurProfile.still(n), at)
        result.stills.push(await page.evaluate(() => window.sandurProfile.state()))
        await writeFile(join(out, name + '-' + at + '.png'), Buffer.from(data.split(',')[1], 'base64'))
      }
    })
    console.log(name, mode, 'done', Math.round((Date.now() - begun) / 1000) + ' s')
    await writeFile(join(out, names.join('-') + '.json'), JSON.stringify(report, null, 1))
  }
  if (result.machine.length) result.machine.push(otherLoad())
  result.errors = [...new Set(result.errors)]
}

async function compareStills(a, b) {
  const browser = await chromium.launch(testBrowser([]))
  try {
    const page = await browser.newPage()
    for (const name of (await readdir(a)).filter(f => f.endsWith('.png') && existsSync(join(b, f)))) {
      const [x, y] = await Promise.all([a, b].map(async p => 'data:image/png;base64,' + (await readFile(join(p, name))).toString('base64')))
      console.log(name, JSON.stringify(await page.evaluate(async sources => {
        const [p, q] = await Promise.all(sources.map(async src => {
          const image = await createImageBitmap(await (await fetch(src)).blob())
          const c = new OffscreenCanvas(image.width, image.height).getContext('2d')
          c.drawImage(image, 0, 0)
          return c.getImageData(0, 0, image.width, image.height)
        }))
        if (p.width !== q.width || p.height !== q.height) return { error: 'sizes differ' }
        let sum = 0, max = 0, over2 = 0, over8 = 0
        for (let i = 0; i < p.data.length; i += 4) {
          const d = Math.max(Math.abs(p.data[i] - q.data[i]), Math.abs(p.data[i + 1] - q.data[i + 1]), Math.abs(p.data[i + 2] - q.data[i + 2]))
          sum += d; max = Math.max(max, d); if (d > 2) over2++; if (d > 8) over8++
        }
        const n = p.data.length / 4
        return { meanDiff: +(sum / n).toFixed(4), max, percentOver2: +(100 * over2 / n).toFixed(3), percentOver8: +(100 * over8 / n).toFixed(3) }
      }, [x, y])))
    }
  } finally { await browser.close() }
}

try {
  report.gpu = await gpuInfo()
  gpuPid = report.gpu.pid
  console.log('GPU', JSON.stringify(report.gpu))
  if (/swiftshader|llvmpipe|software/i.test(report.gpu.renderer)) throw Error('Software rendering: ' + report.gpu.renderer)
  const builds = [{ server, report, out, dist }]
  if (reference) {
    await mkdir(out + '-base', { recursive: true })
    builds.unshift({ server: reference, report: { ...report, label: report.label + '-base', scenes: {} }, out: out + '-base', dist: against })
  }
  for (const [i, name] of names.entries()) {
    // Alternate AB/BA to counter a warming GPU or host.
    for (const [index, job] of (i % 2 ? builds.toReversed() : builds).entries()) {
      console.log(name, job.report.label)
      if (modes.includes('profile')) await loadMaps(job.dist)
      await measure(name, job, index > 0)
      await writeFile(join(job.out, names.join('-') + '.json'), JSON.stringify(job.report, null, 1))
    }
  }
  for (const job of builds) console.log(join(job.out, names.join('-') + '.json'))
} finally {
  await browser.close()
  for (const host of [server, reference]) if (host) await new Promise(done => host.httpServer.close(done))
}
