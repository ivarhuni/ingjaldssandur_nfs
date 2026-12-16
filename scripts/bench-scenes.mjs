// node scripts/bench-scenes.mjs [--track=vonarland] [--quality=performance] [--rain] [--pictures]
// Counts submitted geometry at fixed points in a scripted chase. Use the packaged
// benchmark for frame times. Neither triangle counts nor SwiftShader measure GPU speed.
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright-core'
import { testBrowser } from './test-browser.mjs'
import { build, normalizePath } from 'vite'

const { values: options } = parseArgs({ options: {
  track: { type: 'string' }, quality: { type: 'string', default: 'auto' }, pictures: { type: 'boolean' }, rain: { type: 'boolean' },
} })
const courses = [
  ['brekka', 'aurora', 'cx30'], ['vonarland', 'aurora', 'cx30'],
  ['saebol-1', 'sunset', 'massey-max'], ['airport', 'sunset', 'massey-max'],
]
const { quality, pictures } = options
if (!['auto', 'high', 'performance'].includes(quality)) throw Error('Use --quality=auto, high or performance')
const runs = courses.filter(([id]) => options.track === undefined || options.track === id)
if (!runs.length) throw Error('Choose ' + courses.map(([id]) => '--track=' + id).join(', '))

// Build the actual scene modules in memory without starting a server or touching dist.
const root = resolve(import.meta.dirname, '..')
const entry = normalizePath(join(root, 'src/bench-scenes-entry.ts'))
const { output } = await build({
  root, configFile: false, logLevel: 'error',
  plugins: [{
    name: 'bench-scenes',
    resolveId: id => id === entry ? entry : null,
    load: id => id === entry ? `
      import { Stage } from './stage'
      import { Race } from './race'
      import { tracks } from './tracks'
      import { readProfile } from './profile'
      import { cars, makeTune } from './cars'
      window.SandurBench = { Stage, Race, tracks, readProfile, cars, makeTune }
    ` : null,
  }],
  build: {
    write: false, target: 'es2022',
    rollupOptions: { input: entry, output: { format: 'iife' } },
  },
})
const content = output.find(item => item.isEntry).code

function sample({ track, light, car, quality, pictures, chase }) {
  const { Stage, Race, tracks, readProfile, cars, makeTune } = window.SandurBench
  const profile = Object.assign(readProfile(null), { light, quality, camera: 0 })
  const stage = new Stage(document.body, profile)
  const driver = cars.find(c => c.id === car)
  const tune = makeTune(driver)
  const race = new Race(tracks.find(t => t.id === track), driver, tune, false, 'rookie')
  if (race.racers.length !== 4) throw Error('Expected a four-driver grid')
  stage.start(race, tune)
  race.countdown = 0

  // Three resets its counters AFTER shadow rendering. Count the entire frame
  // explicitly and measure the shadow pass inside it, including instanced geometry.
  const { info, shadowMap, domElement } = stage.canvas
  const gl = stage.canvas.getContext()
  info.autoReset = false
  const counters = () => ({ calls: info.render.calls, triangles: info.render.triangles })
  const subtract = (a, b) => ({ calls: a.calls - b.calls, triangles: a.triangles - b.triangles })
  const renderShadow = shadowMap.render.bind(shadowMap)
  let shadow = { calls: 0, triangles: 0 }
  shadowMap.render = (...args) => {
    const before = counters()
    renderShadow(...args)
    // The speed shutter renders a second scene with no shadows. Its
    // empty pass must not overwrite the main camera's shadow counters.
    const pass = subtract(counters(), before)
    shadow.calls += pass.calls
    shadow.triangles += pass.triangles
  }

  const distances = [0, 175, ...[.23, .4, .57, .74, .91].map(f => Math.round(race.track.length * f))]
  const samples = distances.map(metres => {
    stage.restart(race)
    // Seed one second of wheel spray at 43 m/s before the one measured frame.
    for (let step = -60; step <= 0; ++step) {
      race.time = 1 + step / 60
      race.racers.forEach((r, i) => {
        r.speed = chase.metresPerSecond
        r.distance = metres + step * r.speed / 60 + chase.lead[i]
        r.lateral = chase.lateral[i]
        r.brake = i === chase.brakingDriver
      })
      if (step < 0) stage.spray.update(1 / 60, race)
    }
    info.reset()
    shadow = { calls: 0, triangles: 0 }
    stage.drawRace(race, 1 / 60)
    const error = gl.getError()
    if (error !== gl.NO_ERROR) throw Error('WebGL error ' + error + ' at ' + metres + ' m')
    const total = counters()
    const camera = subtract(total, shadow)
    if (!camera.calls || !camera.triangles || !!shadow.calls !== shadowMap.enabled)
      throw Error('Unexpected render passes at ' + metres + ' m')
    const jpeg = pictures ? domElement.toDataURL('image/jpeg', .94).split(',')[1] : undefined
    // The next restart draws two warm-up frames through the same hook.
    // Snapshot the pass so they cannot inflate an earlier sample.
    return { metres, camera, shadow: { ...shadow }, total, jpeg }
  })
  stage.stop()
  for (const frame of samples) {
    for (const key of ['calls','triangles']) {
      if (frame.camera[key]+frame.shadow[key] !== frame.total[key])
        throw Error('Inconsistent '+key+' at '+frame.metres+' m')
    }
  }
  return { racers: race.racers.map(r => r.car.id), samples }
}

function stats(values) {
  const ordered = values.sort((a, b) => a - b)
  const mean = ordered.reduce((a, b) => a + b, 0) / ordered.length
  return { mean: +mean.toFixed(1), median: ordered[Math.floor(ordered.length / 2)], peak: ordered.at(-1) }
}

const folder = join(root, '.studio', 'motionprobe', (options.track ?? 'all') + '-' + quality + (options.rain ? '-rain' : ''))
await mkdir(folder, { recursive: true })
const chase = { metresPerSecond: 43, lead: [0, 10, 17, 30], lateral: [.35, -2.65, 2.55, -1.1], brakingDriver: 2 }
const report = { quality, chase, viewport: { width: 1280, height: 720 }, courses: [], errors: [] }
const browser = await chromium.launch(testBrowser(['--mute-audio', '--enable-unsafe-swiftshader']))
try {
  for (const [track, sky, car] of runs) {
    const light = options.rain ? 'rain' : sky
    const page = await browser.newPage({ viewport: report.viewport })
    const fail = message => report.errors.push({ track, message })
    page.on('pageerror', error => fail(error.message))
    page.on('console', msg => { if (msg.type() === 'error') fail(msg.text()) })
    await page.addScriptTag({ content })
    const { racers, samples } = await page.evaluate(sample, { track, light, car, quality, pictures, chase })
    await page.close()
    if (pictures) for (const frame of samples) {
      await writeFile(join(folder, track + '-' + frame.metres + '.jpg'), Buffer.from(frame.jpeg, 'base64'))
      delete frame.jpeg
    }
    const summary = {}
    for (const pass of ['camera', 'shadow', 'total']) {
      summary[pass] = {
        calls: stats(samples.map(s => s[pass].calls)),
        triangles: stats(samples.map(s => s[pass].triangles)),
      }
    }
    report.courses.push({ track, light, racers, summary, samples })
    console.log(track, summary.total)
  }
  if (report.errors.length) throw Error(report.errors[0].message)
} catch (error) {
  if (!report.errors.length) report.errors.push({ message: error.message })
  throw error
} finally {
  await browser.close()
  const file = join(folder, 'submissions.json')
  await writeFile(file, JSON.stringify(report, null, 2) + '\n')
  console.log(file)
}
