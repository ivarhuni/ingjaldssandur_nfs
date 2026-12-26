// Plays the real game and listens to the valley in every mode: that the ear is
// the camera, that each place has its beds, that the fell and the rooms are
// where they should be, that Kolla's bell stays out (it was a siren over a whole
// mission), and that the menu is silent afterwards.
// Runs the development server with the long courses, since only they have
// tunnels. Nothing reaches a speaker. Writes .studio/world-sound/result.json.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { testBrowser } from './test-browser.mjs'

const out = '.studio/world-sound'
await mkdir(out, {recursive: true})
const server = await createServer({cacheDir: out + '/vite', logLevel: 'error', server: {host: '127.0.0.1', port: 0, hmr: false}})
const result = {}
let browser
try {
  await server.listen()
  browser = await chromium.launch(testBrowser(['--enable-unsafe-swiftshader', '--mute-audio', '--autoplay-policy=no-user-gesture-required']))
  const page = await browser.newPage({viewport: {width: 960, height: 540}})
  page.setDefaultTimeout(60000)
  const errors = []
  page.on('pageerror', e => { console.error(e); errors.push(e.message) })
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)) })
  await page.addInitScript(() => {
    sessionStorage.setItem('sandur.driver-ready', '1')
    sessionStorage.setItem('sandur.arrived', '1')
    if (localStorage.getItem('sandur.language') === null) localStorage.setItem('sandur.language', 'is')
  })
  const url = server.resolvedUrls.local[0] + '?courses=5'
  await page.goto(url)
  const screen = id => page.waitForSelector('body[data-screen="' + id + '"]')
  const at = () => page.evaluate(() => document.body.dataset.screen)
  const click = id => page.locator('[data-act="' + id + '"]').first().click()
  await screen('home')
  // The same modules the game runs, so nothing is added to the shipping code.
  const watch = () => page.evaluate(async () => {
    const [{Soundtrack}, ears, {zonesOf}, {ambienceMegabytes}] = await Promise.all([import('/src/audio.ts'), import('/src/ear.ts'), import('/src/space-zones.ts'), import('/src/ambience.ts')])
    const probe = window.probe = {ears, zonesOf, game: undefined, race: undefined}
    const cost = probe.cost = {ms: 0, worst: 0}
    for (const name of ['mode', 'update', 'outdoors', 'tour']) {
      const run = Soundtrack.prototype[name]
      Soundtrack.prototype[name] = function (...args) {
        probe.game = this
        if (name === 'update') probe.race = args[1]
        const from = performance.now()
        try { return run.apply(this, args) } finally { const ms = performance.now() - from; cost.ms += ms; cost.worst = Math.max(cost.worst, ms) }
      }
    }
    let heard
    probe.read = async seconds => {
      const {game} = probe, {world} = game, {ctx} = game.studio
      if (heard?.ctx !== ctx) {
        heard = {ctx, meters: {}}
        for (const [name, node] of [['ambience', world.ambience.bus], ['room', world.space.out], ['fell', world.fell.out]]) {
          const meter = heard.meters[name] = new AnalyserNode(ctx, {fftSize: 2048})
          node.connect(meter)
        }
      }
      const block = new Float32Array(2048), loud = {ambience: 0, room: 0, fell: 0}, seen = new Set(), guests = new Set()
      const from = ctx.currentTime, start = performance.now()
      let least = Infinity, loops = 0, rooms = 0, frames = 0
      const before = ears.ear.frame
      probe.cost.ms = probe.cost.worst = 0
      while (ctx.currentTime < from + seconds && performance.now() < start + 1000 * seconds + 20000) {
        await new Promise(requestAnimationFrame)
        frames++
        for (const [name, meter] of Object.entries(heard.meters)) {
          meter.getFloatTimeDomainData(block)
          loud[name] = Math.max(loud[name], Math.sqrt(block.reduce((a, b) => a + b * b, 0) / block.length))
        }
        for (const id of world.ambience.playing) seen.add(id)
        for (const v of world.ambience.visitors) guests.add(v.who)
        loops = Math.max(loops, world.ambience.size.loops)
        rooms = Math.max(rooms, world.space.live)
        least = Math.min(least, world.ambience.size.nodes)
      }
      const {x, y, z} = ears.ear, db = v => v > 0 ? Math.round(200 * Math.log10(v)) / 10 : -120
      return {seconds: ctx.currentTime - from, frames, msAFrame: Math.round(100 * probe.cost.ms / frames) / 100, worstMs: Math.round(10 * probe.cost.worst) / 10, megabytes: Math.round(10 * ambienceMegabytes()) / 10, nodes: world.ambience.size.nodes, earWrites: ears.ear.frame - before, ear: [x, y, z].map(Math.round), room: world.space.room, rooms, listening: world.ambience.listening,
        beds: [...seen], loops, guests: [...guests], places: Object.fromEntries(Object.entries(world.ambience.around.weight).filter(([, w]) => w > .05).map(([k, w]) => [k, Math.round(w * 100) / 100])),
        level: Object.fromEntries(Object.entries(loud).map(([k, v]) => [k, db(v)])), shelter: world.shelter,
        bell: ears.bells.kolla.frame ? Math.round(Math.hypot(ears.bells.kolla.x - x, ears.bells.kolla.z - z)) : undefined, flock: ears.sheepNearby().length / 2}
    }
  })
  await watch()
  // The sound is made in real time. On a Mac that does other work the pictures come a few in a second, and
  // then the car has hardly moved and the echo is not there yet: wait for a quieter moment, or say so.
  const brisk = async () => {
    let rate = 0
    for (let i = 0; i < 120; i++) {
      rate = await page.evaluate(() => new Promise(done => {
        const from = performance.now()
        let n = 0
        const tick = () => { n++; performance.now() - from < 1000 ? requestAnimationFrame(tick) : done(1000 * n / (performance.now() - from)) }
        requestAnimationFrame(tick)
      }))
      if (rate >= 30) return
    }
    throw new Error('too slow to listen: ' + rate.toFixed(1) + ' frames a second. Run it again when the machine is free')
  }
  const note = async (name, seconds = 4, wait = true) => {
    if (wait) await brisk()
    const r = result[name] = await page.evaluate(s => window.probe.read(s), seconds)
    console.log(name, JSON.stringify(r))
    await page.screenshot({path: out + '/' + name + '.jpg', quality: 80})
    return r
  }
  const audible = (r, name, drawn = true) => {
    assert.ok(r.beds.length >= 1, name + ' has no bed')
    assert.ok(r.loops <= 5 && r.rooms <= 2, name)
    assert.ok(r.level.ambience > -75, name + ' is silent: ' + r.level.ambience)
    assert.ok(!drawn || r.earWrites >= r.frames - 2, name + ' does not move the ear')
    assert.ok(r.megabytes < 26, name + ' holds ' + r.megabytes + ' MB')
    // Building the land again on each frame cost 240 ms here, and no unit test saw it.
    assert.ok(r.msAFrame < 4, name + ': ' + r.msAFrame + ' ms of sound code in a frame')
  }
  const home = async () => {
    // Straight back to the menu, whatever was open.
    for (let i = 0; i < 8 && await at() !== 'home'; i++) {
      const now = await at()
      if (now === 'field' || now === 'race') await page.keyboard.press('Escape')
      else {
        const way = page.locator('#ui [data-act="field-exit"], #ui [data-act="story-menu"], #ui [data-act="abandon"], #ui [data-act="home"], #ui [data-act="back"]').first()
        if (await way.count()) await way.click()
        else await page.keyboard.press('Escape')
      }
      await page.waitForFunction(s => document.body.dataset.screen !== s, now, {timeout: 8000}).catch(() => {})
    }
    assert.equal(await at(), 'home')
    await page.waitForTimeout(700)
    const left = await page.evaluate(() => ({loops: window.probe.game.world?.ambience.size.loops, live: window.probe.game.world?.space.live, ear: window.probe.ears.ear.frame}))
    assert.equal(left.loops, 0, 'the valley still plays in the menu')
    assert.equal(left.live, 0, 'a room is still processing in the menu')
    assert.equal(left.ear, 0)
  }
  const pastPlayers = async () => { if (await at() === 'players') await click('players-1') }

  // 1. Free Roam: standing still, then a honk is not bound here, so drive.
  await click('roam')
  await screen('activity')
  await click('play-field')
  await screen('field')
  const roam = await note('roam', 8)
  audible(roam, 'roam')
  assert.equal(roam.listening, 'field')
  assert.ok(roam.flock > 0, 'no sheep are known')
  await page.keyboard.down('w')
  const driven = await note('roam-driving', 6, false)
  await page.keyboard.up('w')
  audible(driven, 'roam-driving')
  assert.ok(Math.hypot(driven.ear[0] - roam.ear[0], driven.ear[2] - roam.ear[2]) > 20, 'the ear stayed behind')
  await home()

  // 2. Drift and Karmageddon.
  for (const mode of ['drift', 'arena']) {
    await click('events')
    await screen('events')
    await click(mode)
    await page.waitForFunction(() => document.body.dataset.screen !== 'events')
    await pastPlayers()
    await screen('activity')
    await click('play-field')
    await screen('field')
    const r = await note(mode, 6)
    audible(r, mode)
    if (mode === 'arena') { assert.equal(r.room, 'harbour'); assert.ok(r.beds.some(b => ['flags', 'bulbs', 'neon', 'radio', 'gutters'].includes(b))) }
    await home()
  }

  // 3. The Saga: the sheep round-up, without the bell, and a honk.
  const shelf = async act => {
    await click('story')
    await page.waitForFunction(() => document.body.dataset.screen !== 'home')
    await pastPlayers()
    await screen('story-setup')
    await click('story-continue')
    await screen('shelf')
    await click(act)
  }
  await shelf('story-0')
  await screen('field')
  const sheep = await note('story-sheep', 8)
  audible(sheep, 'story-sheep')
  assert.equal(sheep.bell, undefined, 'Kolla rings again')
  await brisk()
  result.honk = await page.evaluate(async () => {
    const {game} = window.probe
    const quiet = await window.probe.read(1.2)
    game.horn('tractor')
    const honk = await window.probe.read(1.2), answer = await window.probe.read(1.4)
    return {before: quiet.level.fell, during: honk.level.fell, answer: answer.level.fell}
  })
  console.log('honk', JSON.stringify(result.honk))
  assert.ok(result.honk.answer > result.honk.during + 20, 'the mountain did not answer')
  await home()

  // 4. In the air.
  await shelf('atlas-plane')
  await screen('field')
  audible(await note('plane', 6), 'plane')
  await home()

  // 5. The valley tour flies its own camera and says where it is.
  await click('events')
  await screen('events')
  await click('tour')
  await screen('tour')
  // The first picture builds the whole landscape in one go, behind a dark veil. Listen when the camera flies.
  const opened = Date.now()
  await page.waitForFunction(() => window.probe.ears.ear.frame > 20)
  console.log('tour flies after', Date.now() - opened, 'ms')
  const tour = await note('tour', 6)
  audible(tour, 'tour', false)
  assert.equal(tour.listening, 'scene')
  await home()

  // 6. A race on a long course, into its tunnel and out again.
  await click('race')
  await page.waitForFunction(() => document.body.dataset.screen !== 'home')
  await pastPlayers()
  for (let i = 0; i < 6 && await at() !== 'race'; i++) {
    const now = await at()
    if (now !== 'loading') await click(now === 'map' ? 'race' : 'race').catch(() => {})
    await page.waitForFunction(s => document.body.dataset.screen !== s, now, {timeout: 60000}).catch(() => {})
  }
  await screen('race')
  audible(await note('race-grid', 3), 'race-grid')
  const zone = await page.evaluate(() => {
    const {race, zonesOf} = window.probe, zones = zonesOf(race.track), z = zones.find(z => z.room && z.end - z.start > 100)
    race.countdown = 0
    return z && {id: z.id, room: z.room, start: z.start, end: z.end}
  })
  console.log('zone', JSON.stringify(zone))
  assert.ok(zone, 'this course has no tunnel')
  const put = d => page.evaluate(to => { const {player} = window.probe.race; player.distance = to; player.speed = 20 }, d)
  await put(zone.start - 160)
  const outside = await note('race-before', 1.5, false)
  assert.equal(outside.room, 'valley')
  await put(zone.start + 30)
  const inside = await note('race-inside', 2, false)
  assert.equal(inside.room, zone.room)
  assert.equal(inside.shelter, 1)
  assert.ok(inside.level.room > outside.level.room + 6, 'the room is not louder inside: ' + outside.level.room + ' to ' + inside.level.room)
  await put(zone.end + 60)
  assert.equal((await note('race-after', 2, false)).room, 'valley')
  await home()
  assert.deepEqual(errors, [])
  result.ok = true
} catch (e) {
  result.failed = String(e?.message ?? e)
  throw e
} finally {
  await writeFile(out + '/result.json', JSON.stringify(result, null, 2) + '\n')
  await browser?.close()
  await server.close()
}
