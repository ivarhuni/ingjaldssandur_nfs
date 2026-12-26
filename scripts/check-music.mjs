// node scripts/check-music.mjs [--portable | --mac]
// With no flag, serve the current source with Vite. Every run has its own
// disposable profile. Verify the bundled opener before overriding it with synthetic imports.
import assert from 'node:assert/strict'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { _electron, chromium } from 'playwright-core'
import { createServer } from 'vite'
import { testBrowser } from './test-browser.mjs'
import { menuRows, pressRow, rowOf } from './menu-rows.mjs'

function tone(name, seconds, hz) {
  const rate = 8000, samples = rate * seconds
  const buffer = Buffer.alloc(44 + samples * 2)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(buffer.length - 8, 4)
  buffer.write('WAVEfmt ', 8)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(rate, 24)
  buffer.writeUInt32LE(rate * 2, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(samples * 2, 40)
  for (let i = 0; i < samples; i++) {
    buffer.writeInt16LE(Math.round(5000 * Math.sin(2 * Math.PI * hz * i / rate)), 44 + 2 * i)
  }
  return { name, mimeType: 'audio/wav', buffer }
}

// Observe real media elements without replacing play(), the clock, or the
// speakers' signal path. Read PCM samples from a parallel Web Audio meter.
function observeAudio() {
  const create = AudioContext.prototype.createMediaElementSource
  window.songMeters = []
  AudioContext.prototype.createMediaElementSource = function (clip) {
    const node = create.call(this, clip)
    const meter = this.createAnalyser()
    node.connect(meter)
    window.songMeters.push({ clip, meter, samples: new Float32Array(meter.fftSize) })
    return node
  }
}

async function check(page) {
  const screen = name => page.waitForSelector('body[data-screen="' + name + '"]')
  const click = async name => {
    await pressRow(page, name)
    // A mode with a second local seat asks for the player count first.
    if (['cup', 'race', 'map', 'story'].includes(name) && await page.evaluate(() => document.body.dataset.screen === 'players'))
      await page.locator('[data-act="players-1"]').click()
  }
  const rows = page.locator('#shore .sl-page:not([inert]) [data-row^="music-place-"]')
  const song = title => rows.filter({ has: page.getByText(title, { exact: true }) })
  const places = { menu: /^(Menu|Valmynd)$/, race: /^(Race|Keppni)$/, both: /^(Both|Bæði)$/, off: /^(Off|Slökkt)$/ }
  const placed = (title, place) => song(title).locator('.sl-value b').filter({ hasText: places[place] }).waitFor()
  /** The line under the first rows: what plays now. */
  const now = () => page.locator('#shore .sl-page:not([inert]) [data-group="add"] .sl-note b').textContent()
  const open = async () => {
    // A click during the title car's drive-in only lands it (the packaged app
    // may have painted home before the seed above).
    await page.waitForSelector('body[data-arrival="done"]')
    await click('settings')
    await click('playlist')
    await screen('playlist')
  }
  const playing = async (scene, duration) => {
    await page.waitForFunction(seconds => {
      const entry = window.songMeters.at(-1)
      if (!entry) return false
      const { clip, meter, samples } = entry
      if ((seconds ? clip.duration !== seconds : Math.abs(clip.duration - 383.4) > 1) || clip.paused || clip.error || !clip.currentSrc.startsWith('blob:')) return false
      meter.getFloatTimeDomainData(samples)
      return meter.context.state === 'running' && samples.some(x => Math.abs(x) > .02)
    }, duration)
    const { index, time } = await page.evaluate(() => ({
      index: window.songMeters.length - 1, time: window.songMeters.at(-1).clip.currentTime,
    }))
    await page.waitForFunction(({ index, time }) => window.songMeters[index].clip.currentTime > time + .2, { index, time })
    const end = await page.evaluate(() => {
      const clips = window.songMeters.map(m => m.clip)
      return {
        time: clips.at(-1).currentTime,
        playing: clips.filter(c => !c.paused).length,
        released: clips.slice(0,-1).every(c => c.paused && !c.hasAttribute('src')),
      }
    })
    assert.equal(end.playing, 1)
    assert.ok(end.released, 'The previous media element kept its source')
    console.log(scene, duration ? duration + ' s WAV' : 'Riders on the Storm', time.toFixed(2), '→', end.time.toFixed(2), 's, decoded PCM')
  }

  await screen('home')
  await open()
  assert.equal(await rows.count(), 0)
  await playing('Fresh profile', 0)
  assert.match(await now(), /Riders on the Storm/)
  await click('music-built-in')
  await page.waitForFunction(() => window.songMeters.every(({clip}) => clip.paused && !clip.hasAttribute('src')))
  await click('music-built-in')
  await playing('Re-enabled', 0)
  const menu = tone('Chingy - I Do.wav', 32, 220)
  const race = tone('Helmet - Crashing Foreign Cars.wav', 36, 330)
  const extra = tone('Studio - Árósar.wav', 40, 440)
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click('music-import')])
  assert.ok(chooser.isMultiple())
  await chooser.setFiles([menu, race, extra, { ...menu, name:'Duplicate.wav' },
    { name:'Unreadable.wav', mimeType:'audio/wav', buffer:Buffer.from('Not an audio container') }])
  await placed('I Do','menu')
  await placed('Crashing Foreign Cars','race')
  await placed('Árósar','both')
  assert.equal(await rows.count(), 3)
  assert.match(await page.locator('#shore .sl-news').innerText(), /3\s*\/\s*5/)
  assert.doesNotMatch(await page.locator('#shore .sl-page:not([inert]) .sl-notes').textContent(), /Storage unavailable|Ekki tókst að vista/)
  await playing('Initial menu', 32)
  await song('Árósar').focus()
  await page.keyboard.press('ArrowRight')
  await placed('Árósar','off')

  // Reload from disk without selecting the files a second time.
  await page.reload()
  await screen('home')
  await open()
  await placed('I Do','menu')
  await placed('Crashing Foreign Cars','race')
  await placed('Árósar','off')
  assert.equal(await rows.count(), 3)
  await playing('Restored menu', 32)
  assert.match(await now(), /I Do$/)
  await click('back')
  await click('back')
  await screen('home')
  await click('race')
  await screen('driver')
  await click('driver-confirm')
  await screen('race')
  await playing('Quick race', 36)
  await page.keyboard.press('Escape')
  await screen('pause')
  await click('home')
  await screen('home')
  await playing('Return to menu', 32)

  // Promote the extra track to menu-only and skip to it. Removing the
  // playing song must switch back to the remaining eligible song.
  await open()
  await menuRows(page).turn(await song('Árósar').getAttribute('data-row'))
  await placed('Árósar','menu')
  await click('music-next')
  await playing('Next song', 40)
  assert.match(await now(), /Árósar$/)
  // The name of a song is the way to take it out; its arrows say where it is played.
  await song('Árósar').click()
  await click('music-confirm')
  await song('Árósar').waitFor({ state:'detached' })
  await playing('After removal', 32)
  await page.reload()
  await screen('home')
  await open()
  await placed('Crashing Foreign Cars','race')
  assert.equal(await rows.count(), 2)
}

const target = process.argv[2] ?? '--vite'
assert.ok(process.argv.length <= 3 && ['--vite','--mac','--portable'].includes(target),
  'Use node scripts/check-music.mjs [--vite | --portable | --mac]')
const profile = await mkdtemp(join(tmpdir(),'sandur-music-'))
let app, context, server, page
const errors = []
try {
  if (target === '--mac') {
    app = await _electron.launch({
      executablePath: resolve('release/need-for-sandur-darwin-arm64/need-for-sandur.app/Contents/MacOS/need-for-sandur'),
      args: ['--user-data-dir=' + profile,'--mute-audio'],
      env: { ...process.env, SANDUR_BACKGROUND_TEST:'1' },
    })
    page = await app.firstWindow()
    const paths = await app.evaluate(({app}) => [app.getPath('userData'), app.getPath('sessionData')])
    for (const path of paths) assert.equal(await realpath(path), await realpath(profile))
    await page.waitForURL('sandur://game/index.html')
  } else {
    context = await chromium.launchPersistentContext(profile, {
      ...testBrowser(['--enable-unsafe-swiftshader','--mute-audio']), viewport:{width:1280,height:800},
    })
    page = context.pages()[0]
    if (target === '--portable') await context.setOffline(true)
    else {
      server = await createServer({ server:{host:'127.0.0.1',port:0,hmr:false,watch:null} })
      await server.listen()
    }
  }
  page.setDefaultTimeout(25000)
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', message => { if (message.type()==='error') errors.push(message.text().slice(0,400)) })
  await page.addInitScript(observeAudio)
  // The title car's drive-in has been seen: a first click acts at once.
  await page.addInitScript(() => sessionStorage.setItem('sandur.arrived', '1'))
  if (app) await page.reload()
  else await page.goto(server ? server.resolvedUrls.local[0] : pathToFileURL('release/need-for-sandur.html').href)
  await check(page)
  assert.deepEqual(errors, [])
  console.log(target, 'local music import, saved routing, real playback and removal passed')
} catch (error) {
  console.error(target, errors, await page?.getAttribute('body', 'data-screen', {timeout:1500}).catch(() => ''), await page?.locator('body').innerText({timeout:1500}).catch(() => ''))
  throw error
} finally {
  try { await Promise.all([app?.close(), context?.close(), server?.close()]) }
  finally { await rm(profile, { recursive:true, force:true, maxRetries:3 }) }
}
