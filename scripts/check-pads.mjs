// Browser-level gamepad integration. The same standard layout is supplied
// for each identity. This cannot verify hardware, pairing or platform drivers.
import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'
import { homeShown } from './home-first.mjs'
import { inHand, rowOf } from './menu-rows.mjs'

const kart = { confirm:1, back:0, throttle:1, brake:0 }
const pads = [
  ['DualSense Wireless Controller', { confirm:0, back:1, throttle:7, brake:6 }],
  ['Wireless Controller (054c-09cc)', kart],
  ['Switch Pro Controller', kart],
]
await checkRenderer('pads', async ({ page, screen, profile }) => {
  const frame = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => done())))
  async function button(index, value) {
    await page.evaluate(([i, v]) => {
      const button = window.pad.buttons[i]
      button.pressed = button.touched = v > .5
      button.value = v
    }, [index, value])
    await frame()
  }
  async function press(index) {
    // Schedule both edges in the browser. A tour transition can block the
    // testing connection longer than the 390 ms d-pad repeat delay.
    await page.evaluate(async i => {
      const b = window.pad.buttons[i]
      b.pressed = b.touched = true
      b.value = 1
      await new Promise(requestAnimationFrame)
      b.pressed = b.touched = false
      b.value = 0
      await new Promise(requestAnimationFrame)
    }, index)
  }
  const focus = () => page.evaluate(inHand)
  const speed = () => page.evaluate(() => Number(document.querySelector('[data-speed]')?.textContent))
  await page.setViewportSize({ width: 900, height: 540 })
  for (const [index, [id, {confirm,back,throttle,brake}]] of pads.entries()) {
    await page.evaluate(() => {
      localStorage.setItem('need-for-sandur.v1', JSON.stringify({ motion: false }))
      sessionStorage.removeItem('sandur.driver-ready')
    })
    await page.reload()
    await screen('home')
    await page.evaluate(id => {
      window.pad = {
        id, index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false, touched: false })),
      }
      Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad] })
    }, id)
    await frame()
    const { firstCard, homeDoors } = await homeShown(page)
    assert.equal(await focus(), firstCard)
    for (const target of homeDoors.slice(1, -1)) {
      await press(13)
      assert.equal(await focus(), target)
    }
    // Valley tour and Road 624 sit under More modes (decision 4.1).
    await press(confirm)
    await screen('events')
    assert.equal(await focus(), 'arena')
    for (const target of ['drift','training','tour']) {
      await press(13)
      assert.equal(await focus(), target)
    }
    await press(confirm)
    await screen('tour')
    await press(15)
    assert.equal(await page.locator('h2').textContent(), 'Þorsteinshornið')
    await press(8)
    assert.equal(await page.locator('h2').isVisible(), false)
    await press(8)
    assert.equal(await page.locator('h2').isVisible(), true)
    await press(back)
    await screen('events')
    assert.equal(await focus(), 'tour')
    // Enter Road 624 without a mouse. Prove a full return path from a
    // moving car to the previous menu, including independent sky settings.
    for (const target of ['map','pass','trial']) {
      await press(13)
      assert.equal(await focus(), target)
    }
    await press(confirm)
    await screen('trial')
    assert.equal(await focus(), 'race')
    await press(12)
    assert.equal(await focus(), 'season')
    await press(12)
    assert.equal(await focus(), 'light')
    await press(15)
    assert.equal((await profile()).trialLight, 'day')
    await press(15)
    assert.equal((await profile()).trialLight, 'rain')
    assert.equal((await profile()).light, 'aurora')
    await press(13)
    assert.equal(await focus(), 'season')
    await press(13)
    assert.equal(await focus(), 'race')
    await press(confirm)
    // Each simulated pad must be sufficient for choosing a plate and
    // continuing into the intended event without a keyboard or pointer.
    await screen('driver')
    assert.equal(await focus(), 'driver-confirm')
    // Up from the button are the stars on the driver, then the driver who is chosen. Down again
    // through the portraits come the plate, the name and the button.
    await press(12)
    assert.equal(await focus(), 'driver-wind')
    await press(13)
    assert.equal(await focus(), 'driver-confirm')
    await press(12)
    await press(12)
    const chosen = () => page.evaluate(() => document.activeElement.matches('[data-portrait][aria-pressed=true]'))
    assert.ok(await chosen(), 'Up from the stars is the chosen driver, not '+await focus())
    const rows = await page.locator('.driver-row').count()
    for (let i = 0; i < rows && await focus() !== 'driver-plate'; ++i) await press(13)
    assert.equal(await focus(), 'driver-plate')
    const plate = page.locator('[data-act="driver-plate"]')
    const original = await plate.getAttribute('data-lettering')
    await press(15)
    const selected = await plate.getAttribute('data-lettering')
    assert.ok(selected && selected !== original)
    await press(13)
    assert.equal(await focus(), 'driver-write')
    await press(13)
    assert.equal(await focus(), 'driver-confirm')
    await press(confirm)
    await screen('race')
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('sandur.driver.v1')).plate), selected)
    await button(throttle, 1)
    await page.waitForFunction(() => Number(document.querySelector('[data-speed]')?.textContent) > 60)
    await button(throttle, 0)
    await press(9)
    await screen('pause')
    for (const target of ['master','camera','photo','restart','trial']) {
      await press(13)
      assert.equal(await focus(), target)
    }
    await press(confirm)
    await screen('trial')
    await press(back)
    await screen('events')
    assert.equal(await focus(), 'trial')
    for (const target of ['pass','map','tour']) {
      await press(12)
      assert.equal(await focus(), target)
    }
    console.log(id, 'Road 624, change sky, drive, pause, return passed')
    await press(confirm)
    await screen('tour')
    // Leave via the race button with a different circuit for each pad.
    for (let i = 0; i < index; ++i) await press(15)
    await press(13)
    await press(13)
    assert.equal(await focus(), 'tour-race')
    await press(confirm)
    await screen('race')
    assert.equal((await profile()).track, ['brekka', 'hals', 'villingadalur'][index])
    await button(throttle, 1)
    await page.waitForFunction(() => Number(document.querySelector('[data-speed]')?.textContent) > 64)
    await press(8)
    assert.equal((await profile()).camera, 1)
    await button(throttle, 0)
    const fast = await speed()
    await button(brake, 1)
    await frame()
    await button(brake, 0)
    const slow = await speed()
    assert.ok(slow < fast, 'Braking must reduce speed')
    await press(9)
    await screen('pause')
    assert.equal(await focus(), 'resume')
    await press(confirm)
    await screen('race')
    console.log(id, 'tour, launch, camera, braking, pause and resume', fast, slow)
  }
}, {confirmDriver:true})

// K13: Karmageddon for two on one screen, driven only by two virtual pads
// (a DualSense and a Switch Pro pad). The first pad picks two players on the
// Players step; both hold their pedal from the countdown, pause and resume
// in the middle, and the round finishes with both seats on the result line.
// Then the split view is chosen as the setting and entered. PADS_SHOTS names
// a folder for stills of both views.
const stills = process.env.PADS_SHOTS
await checkRenderer('pads', async ({ page, screen }) => {
  const frame = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => done())))
  const focus = () => page.evaluate(inHand)
  const hold = (seat, index, value) => page.evaluate(([s, i, v]) => {
    const b = window.pads[s].buttons[i]
    b.pressed = b.touched = v > .5
    b.value = v
  }, [seat, index, value])
  async function press(index) {
    await page.evaluate(async i => {
      const b = window.pads[0].buttons[i]
      b.pressed = b.touched = true
      b.value = 1
      await new Promise(requestAnimationFrame)
      b.pressed = b.touched = false
      b.value = 0
      await new Promise(requestAnimationFrame)
    }, index)
  }
  const still = async name => { if (stills) await page.screenshot({ path: stills + '/' + name + '.jpg', quality: 91 }) }
  const confirm = 0, right = 15, down = 13
  const throttle = [7, 1]
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.evaluate(() => {
    const pad = (index, id) => ({ id, index, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false, touched: false })) })
    window.pads = [pad(0, 'DualSense Wireless Controller'), pad(1, 'Switch Pro Controller')]
    Object.defineProperty(navigator, 'getGamepads', { value: () => window.pads })
  })
  await frame()
  const { firstCard, homeDoors } = await homeShown(page)
  assert.equal(await focus(), firstCard)
  for (const door of homeDoors.slice(1, -1)) { await press(down); assert.equal(await focus(), door) }
  await press(confirm)
  await screen('events')
  assert.equal(await focus(), 'arena')
  await press(confirm)
  await screen('players')
  assert.equal(await focus(), 'players-1', 'one player stays the default')
  await press(right)
  assert.equal(await focus(), 'players-2')
  await press(confirm)
  await screen('activity')
  assert.match(await page.locator('[data-act="arena-view"]').textContent(), /One screen/)
  assert.equal(await focus(), 'play-field')
  await press(confirm)
  await screen('field')
  assert.equal(await page.locator('.arena-hud.pair.shared').count(), 2)
  // Both pedals held from the countdown: each car leaves at GO.
  await hold(0, throttle[0], 1)
  await hold(1, throttle[1], 1)
  await page.waitForFunction(() => /^[0-9]+:[0-9]+$/.test(document.querySelector('.seat-1 [data-ring="clock"]')?.textContent ?? '')
    && document.querySelector('.seat-1 [data-ring="clock"]').textContent < '1:25')
  const speeds = await page.locator('[data-ring="speed"]').allTextContents()
  assert.ok(speeds.every(s => Number(s) > 5), 'both seats drive: ' + speeds)
  await still('k13-shared')
  await page.setViewportSize({ width: 900, height: 540 })
  await press(9)
  await screen('field-pause')
  assert.equal(await page.locator('#shore .sl-guide b').count(), 2)
  assert.match(await page.locator('#shore .sl-guide').innerText(), /P1 · DualSense[\s\S]*P2 · /)
  // The Switch Pro pad drives on its confirm button, and held menu actions
  // merge across pads, so seat two lets go for seat one's Resume. Seat one
  // keeps its pedal down through the pause and is away at once.
  await hold(1, throttle[1], 0)
  // Let a poll see the release before the press, or the merged confirm
  // never falls and the press is no new edge.
  await frame()
  await frame()
  await press(confirm)
  await screen('field')
  await hold(1, throttle[1], 1)
  await page.waitForSelector('body[data-screen="field-finish"]', { timeout: 900000 })
  await hold(0, throttle[0], 0)
  await hold(1, throttle[1], 0)
  // One row per seat, the better placed first with the trophy.
  const rows = await page.locator('.arena-results li').allInnerTexts()
  assert.equal(rows.length, 2, rows.join(' | '))
  assert.equal(await page.locator('.arena-results li:first-child.best .arena-result-cup svg').count(), 1)
  const summary = await page.locator('.field-summary').textContent()
  assert.match(summary, /^[12] · .+ ·\s+[12] · .+/, summary)
  console.log('Karmageddon, two pads, one screen:', rows.map(r => r.replace(/\s+/g, ' ')).join(' | '))
  // The split view is the mode's setting: Event menu, View, Start.
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.waitForTimeout(1100)
  await page.locator('[data-act="field-exit"]').click()
  await screen('activity')
  await page.locator('[data-act="arena-view"]').click()
  assert.match(await page.locator('[data-act="arena-view"]').textContent(), /Split screen/)
  await page.locator('[data-act="play-field"]').click()
  await screen('field')
  // Split screen draws the profile's layout (t3/split-layout): side by side by default.
  assert.equal(await page.locator('.arena-hud.pair.side').count(), 2)
  assert.equal(await page.locator('.arena-divider[data-layout="side"]').count(), 1)
  await hold(0, throttle[0], 1)
  await hold(1, throttle[1], 1)
  await page.waitForFunction(() => document.querySelector('.seat-1 [data-ring="clock"]')?.textContent < '1:25')
  await still('k13-split')
  await hold(0, throttle[0], 0)
  await hold(1, throttle[1], 0)
  await press(9)
  await screen('field-pause')
  await page.locator(rowOf('home')).first().click()
  await screen('home')
  console.log('Karmageddon split view entered and left')
})
