// Browser-level gamepad integration. The same standard layout is supplied
// for each identity. This cannot verify hardware, pairing or platform drivers.
import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'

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
  const focus = () => page.evaluate(() => document.activeElement.dataset.act)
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
    assert.equal(await focus(), 'cup')
    for (const target of ['race','map','story','garage','pass','events','tour']) {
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
    await screen('home')
    assert.equal(await focus(), 'tour')
    // Enter Road 624 without a mouse. Prove a full return path from a
    // moving car to the previous menu, including independent sky settings.
    await press(13)
    assert.equal(await focus(), 'trial')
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
    await press(12)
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
    for (let i = 0; i < 3; ++i) await press(13)
    assert.equal(await focus(), 'trial')
    await press(confirm)
    await screen('trial')
    await press(back)
    await screen('home')
    assert.equal(await focus(), 'trial')
    await press(12)
    assert.equal(await focus(), 'tour')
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
