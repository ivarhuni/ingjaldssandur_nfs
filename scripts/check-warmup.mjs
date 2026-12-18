// node scripts/check-warmup.mjs
// Sample the actual High race renderer on both laps. Counting links alone
// misses a program Three linked but the driver never used in the prime draw.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { countProgramLinks, ledgerVerdict, readProgramLinks } from './program-ledger.mjs'
import { testBrowser } from './test-browser.mjs'

// This probe needs the long layouts even when launched from a production
// build script. The game deliberately ignores ?courses in a release.
process.env.NODE_ENV = 'development'
const server = await createServer({
  configFile: false, logLevel: 'error',
  server: {host: '127.0.0.1', port: 0, hmr: false, watch: null},
})
let browser
try {
  await server.listen()
  browser = await chromium.launch(testBrowser(['--mute-audio']))
  const page = await browser.newPage({viewport: {width: 960, height: 540}})
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.route('**/warmup?*', route => route.fulfill({contentType: 'text/html', body: '<!doctype html><body>'}))
  await page.goto(server.resolvedUrls.local[0] + 'warmup?courses=5')
  await page.evaluate(countProgramLinks)
  const {tracks, kinds} = await page.evaluate(async () => {
    const {Stage} = await import('/src/stage.ts')
    const {Race} = await import('/src/race.ts')
    const {readProfile} = await import('/src/profile.ts')
    const {cars, makeTune} = await import('/src/cars.ts')
    const {racingTracks} = await import('/src/tracks.ts')
    const {pieceKinds} = await import('/src/set-piece.ts')
    const {coursePieces} = await import('/src/set-piece-director.ts')
    const {courseGeneration} = await import('/src/family-circuits.ts')
    if (courseGeneration !== 5) throw Error('Expected long courses, got v' + courseGeneration)
    const stage = new Stage(document.body, {...readProfile(null), quality: 'high'})
    const gl = stage.canvas.getContext()
    const use = gl.useProgram.bind(gl)
    const used = new Set()
    const roots = new Map()
    const drawn = new Map()
    // A card entry by itself doesn't prove its builder ran, or that the
    // result was attached in time for the loading draw.
    for (const kind of Object.values(pieceKinds)) {
      const build = kind.build
      kind.build = function (...args) {
        const art = build.apply(this, args)
        if (args[1].length) roots.set(kind.id, art.root)
        return art
      }
    }
    const submit = stage.canvas.renderBufferDirect.bind(stage.canvas)
    stage.canvas.renderBufferDirect = function (...args) {
      const [, , , material, node] = args
      if (!drawn.has(node)) drawn.set(node, new Set())
      drawn.get(node).add(material)
      return submit(...args)
    }
    gl.useProgram = program => {
      if (program) used.add(program)
      use(program)
    }
    let race, idleRoots = []
    window.lineUp = async id => {
      const track = racingTracks.find(t => t.id === id)
      const tune = makeTune(cars[0])
      race = new Race(track, cars[0], tune, false, 'rookie')
      used.clear()
      roots.clear()
      drawn.clear()
      await stage.start(race, tune, undefined, 'aurora', true)
      const idle = []
      for (const kind of new Set(coursePieces(track).map(p => p.kind))) {
        if (pieceKinds[kind].stub) continue
        const root = roots.get(kind)
        if (!root) throw Error(id + ': ' + kind + ' was not built for the line-up')
        // A kind can build a root with nothing to draw on a course whose
        // pieces of that kind all have a profile the kind does not build
        // yet. Nothing there can hitch; every kind that draws stays strict.
        let renderable = false
        root.traverse(node => { if (node.material) renderable = true })
        if (!renderable) { idle.push(kind); continue }
        let primed = false
        root.traverse(node => {
          if (!node.material) return
          // A shadow pass alone is insufficient. Check the colour materials,
          // including hidden variants even if the drive never triggers them.
          for (const material of [node.material].flat()) {
            if (!drawn.get(node)?.has(material))
              throw Error(id + ': missing ' + kind + ' warm-up for ' + (node.name || material.type))
            primed = true
          }
        })
        if (!primed) throw Error(id + ': no warm-up draw for ' + kind)
      }
      race.countdown = 0
      idleRoots = idle.map(kind => [kind, roots.get(kind)])
      return {used: used.size, idle}
    }
    window.drive = () => {
      const pieces = coursePieces(race.track)
      const warm = used.size
      for (const lap of [0, 1]) for (const spec of pieces) {
        for (const u of [-.05, .05, .5, .95, 1.05]) {
          race.player.distance = lap * race.track.length + spec.start + spec.span * u
          race.player.speed = 43
          race.time += 1 / 60
          stage.drawRace(race, 1 / 60)
          if (used.size !== warm) throw Error(`${spec.id}, lap ${lap + 1}, u=${u}: first program use after line-up`)
        }
      }
      if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL error on ' + race.track.id)
      // A root empty at the line-up must not fill in later on the drive.
      for (const [kind, root] of idleRoots) root.traverse(node => {
        if (node.material) throw Error(race.track.id + ': ' + kind + ' drew ' + (node.name || node.type) + ' only after line-up')
      })
      stage.stop()
      return pieces.map(p => p.kind)
    }
    return {
      tracks: racingTracks.map(t => t.id),
      kinds: Object.values(pieceKinds).filter(k => !k.stub).map(k => k.id),
    }
  })
  const checked = new Set()
  for (const id of tracks) {
    const {used, idle} = await page.evaluate(id => window.lineUp(id), id)
    assert.ok(used > 0, id + ' did not draw a grid')
    const start = await page.evaluate(readProgramLinks)
    const pieces = await page.evaluate(() => window.drive())
    assert.equal(ledgerVerdict(start, await page.evaluate(readProgramLinks)), undefined, id + ' linked after line-up')
    assert.deepEqual(errors, [])
    // Coverage counts only a kind that drew something on some course.
    for (const kind of pieces) if (!idle.includes(kind)) checked.add(kind)
    console.log(id, used, 'programs used before countdown,', pieces.length, 'pieces' +
      (idle.length ? ', nothing to draw for ' + idle.join(', ') : ''))
  }
  for (const id of kinds) assert.ok(checked.has(id), 'No warm-up coverage for ' + id)
} finally {
  await browser?.close()
  await server.close()
}
