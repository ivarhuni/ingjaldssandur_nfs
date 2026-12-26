// Run after npm run build, or add --portable for the offline single-file game.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { checkRenderer } from './check-renderer.mjs'

const stops = [
  ['Brekka', 'brekka', 'Brekka'],
  ['Þorsteinshornið', 'hals', 'Háls'],
  ['Áin', 'villingadalur', 'Villingadalur'],
  ['Sæbólsvík', 'saebol', 'Sæból'],
]
const initial = { track: 'airport', car: 'massey-max', light: 'aurora' }

await checkRenderer('tour', async ({ page, action, click, screen, shot, key, profile, out }) => {
  const setup = async (motion, systemReduced = false) => {
    await page.emulateMedia({ reducedMotion: systemReduced ? 'reduce' : 'no-preference' })
    await page.evaluate(save => localStorage.setItem('need-for-sandur.v1', JSON.stringify(save)), { ...initial, motion })
    await page.reload()
    await screen('home')
    await page.evaluate(() => document.fonts.ready)
    await shot(systemReduced ? 'home-wide' : motion ? 'home-small' : 'home')
    await click('tour')
    await screen('tour')
    assert.equal(await action('tour-play').getAttribute('aria-label'), motion && !systemReduced ? 'Pause tour' : 'Play tour')
  }
  async function selected(track, motion) {
    const save = await profile()
    assert.equal(save.track, track)
    assert.equal(save.car, initial.car)
    assert.equal(save.light, initial.light)
    assert.equal(save.motion, motion)
  }
  async function at(index) {
    const [name, , course] = stops[index]
    await page.waitForFunction(title => document.querySelector('#ui h2')?.textContent.trim() === title, name)
    assert.equal((await action('tour-race').textContent()).trim(), 'Race ' + course)
  }
  async function controlsFit() {
    const failures = await page.evaluate(() => {
      const clipped = []
      const canvases = document.querySelectorAll('#scene canvas')
      const gl = canvases[0]?.getContext('webgl2')
      if (canvases.length !== 1 || !gl || gl.isContextLost() || gl.getError() !== gl.NO_ERROR)
        throw Error('The tour needs one working WebGL canvas')
      const checks = ['#ui h2', '#scene canvas', ...['back', 'prev-stop', 'next-stop', 'tour-play', 'tour-race', 'tour-save']
        .map(id => '[data-act="' + id + '"]')]
      for (const selector of checks) {
        const el = document.querySelector(selector)
        const r = el?.getBoundingClientRect()
        if (!r || !r.width || !r.height || r.left < -1 || r.top < -1 ||
            r.right > innerWidth + 1 || r.bottom > innerHeight + 1 ||
            (el.matches('button') && !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))) {
          clipped.push(selector)
        }
      }
      return clipped
    })
    assert.deepEqual(failures, [], 'Clipped or obscured tour content on ' + failures.join(', '))
  }

  // The shared harness advances the game clock by 125 ms per display frame.
  // Count frames to exercise a full stop, independent of wall time and GPU speed.
  async function hold(index) {
    assert.equal(await action('tour-play').getAttribute('aria-label'), 'Play tour')
    const changed = await page.evaluate(name => new Promise(resolve => {
      let frames = 0
      function check() {
        const title = document.querySelector('#ui h2')?.textContent.trim()
        if (title !== name) return resolve(title ?? 'no title')
        if (++frames >= 128) return resolve(null)
        requestAnimationFrame(check)
      }
      requestAnimationFrame(check)
    }), stops[index][0])
    assert.equal(changed, null, 'The selected stop moved without Play')
  }

  await page.setViewportSize({ width: 900, height: 540 })
  await setup(false)
  await at(0)
  await hold(0)
  await key('h')
  await page.locator('#ui h2').waitFor({ state: 'hidden' })
  await shot('clean')
  await key('h')
  await page.locator('#ui h2').waitFor({ state: 'visible' })
  // A valid JPEG can be entirely black when the WebGL backbuffer has been cleared.
  // Exercise Save after a long pause and check the pixels of the downloaded file.
  const [file] = await Promise.all([page.waitForEvent('download'), click('tour-save')])
  assert.match(file.suggestedFilename(), /^sandur-brekka-.*\.jpg$/)
  const saved = out + '/brekka.jpg'
  await file.saveAs(saved)
  const range = await page.evaluate(async encoded => {
    const image = new Image()
    image.src = 'data:image/jpeg;base64,' + encoded
    await image.decode()
    const ctx = document.createElement('canvas').getContext('2d')
    ctx.drawImage(image, 0, 0, 64, 36)
    const bytes = ctx.getImageData(0, 0, 64, 36).data
    const green = bytes.filter((_, i) => i % 4 === 1)
    return Math.max(...green) - Math.min(...green)
  }, (await readFile(saved)).toString('base64'))
  assert.ok(range > 40, 'The saved landscape has no visible detail')
  for (let i = 0; i < stops.length; i++) {
    if (i) await click('next-stop')
    await at(i)
    await controlsFit()
    await shot('stop-' + (i + 1))
  }
  await click('next-stop')
  await at(0)
  await click('prev-stop')
  await at(3)
  // The tour and the track map are doors of More modes.
  await key('Escape')
  await screen('events')
  await selected(initial.track, false)
  assert.ok(await page.locator('#scene canvas').isHidden())
  await click('map')
  await screen('map')
  assert.match(await action('track').textContent(), /Flugvöllur/)
  // The map asked for the number of players first.
  await click('back')
  await screen('players')
  await click('back')
  await screen('events')
  console.log('Reduced motion, four stops, minimum layout, wrapping and original course passed')

  // Windows can reserve part of the 900 × 560 outer window for its frame.
  await page.setViewportSize({ width: 884, height: 520 })
  await setup(true)
  await at(0)
  await key('ArrowRight')
  await at(1)
  await controlsFit()
  await hold(1)
  await action('tour-play').focus()
  await key('ArrowDown')
  await page.waitForFunction(() => document.activeElement.dataset.act && document.activeElement.dataset.act !== 'tour-play')
  await key('ArrowUp')
  await page.waitForFunction(() => document.activeElement.dataset.act === 'tour-play')
  await at(1)
  await key('ArrowLeft')
  await at(0)
  await click('tour-play')
  for (const index of [1, 2, 3, 0]) await at(index)
  await click('tour-play')
  await hold(0)
  await click('back')
  await screen('events')
  await selected(initial.track, true)
  assert.ok(await page.locator('#scene canvas').isHidden())
  console.log('Manual hold, automatic loop, pause and return passed')

  // Launch a linked race from the coast with the saved vehicle and sky.
  await page.setViewportSize({ width: 1280, height: 800 })
  await setup(true, true)
  await at(0)
  await click('prev-stop')
  await at(3)
  await controlsFit()
  await shot('coast')
  await click('tour-race')
  await screen('race')
  await selected(stops[3][1], true)
  assert.equal(await page.locator('[data-farm]').textContent(), stops[3][2])
  assert.equal(await page.locator('.hud-rival').count(), 11)
  assert.match(await page.locator('[data-position]').evaluate(el => el.closest('.hud-place').textContent.trim()), /\/12$/)
  await page.keyboard.down('w')
  await page.waitForFunction(() => Number(document.querySelector('[data-speed]')?.textContent) > 35)
  await page.keyboard.up('w')
  await shot('race')
  await key('Escape')
  await screen('pause')
  await click('photo')
  await screen('photo')
  assert.equal(await page.locator('[data-view]').textContent(), 'Massey Ferguson 135 Redline')
  await key('Escape')
  await screen('pause')
  await click('home')
  await screen('home')
  await selected(stops[3][1], true)
  console.log('Linked Sæból race, original vehicle, sky, driving and return passed')
})
