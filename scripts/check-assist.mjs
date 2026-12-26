import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'
import { homeShown } from './home-first.mjs'

const preset = {
  // The sign for the assist stands on the dial from the second level up. A beginner's race leaves it out (see the end).
  // Records of an older layout of the circuits go to the archive (src/profile.ts, courseVersion).
  courseVersion: 5, level: 'club',
  assist: false, track: 'brekka', car: 'cx30', motion: false, quality: 'performance',
  results: {
    brekka: { car: 'volvo', place: 1, wins: 2, time: 132.567 },
    hraun: { car: 'lancer', place: 1, wins: 1, time: 137.222 },
  },
  assistedResults: { astun: { car: 'lancer', place: 3, wins: 0, time: 211.371 } },
  stageBests: { cx30: { kit: 'street', splits: [78190, 122450, 188123] } },
  assistedStageBests: { cx30: { kit: 'rally', splits: [74216, 118311, 178765] } },
}

await checkRenderer('assist-ui', async ({ page, screen, profile, action, click, shot, key }) => {
  const version = process.argv.includes('--portable') ? 'portable' : 'web'
  const photo = name => shot(version + '-' + name)
  const focus = () => page.evaluate(() => document.activeElement.dataset.act)
  const record = () => page.locator('.record strong').innerText()
  // The trophies live on the Cup card: its Aðstoð tag, its pips and its accessible name.
  const trophy = async () => {
    const card = await page.locator('#ui .hero-cup').evaluate(el => ({
      text: (el.querySelector('.assist-label')?.textContent ?? '') + el.querySelectorAll('.hero-pips .got').length +
        '/' + el.querySelectorAll('.hero-pips i').length,
      name: el.getAttribute('aria-label')}))
    const [won, total] = card.text.replace(/^\D+/, '').split('/')
    assert.match(card.name, new RegExp((card.text.startsWith('Assist') ? 'Assisted circuits won ' : 'Circuits won ') + won + ' / ' + total))
    return card.text
  }
  const badge = page.locator('[data-assist]')
  const moving = () => page.waitForFunction(() => Number(document.querySelector('[data-speed]')?.textContent) > 65)
  await page.setViewportSize({ width: 884, height: 520 })
  await page.evaluate(p => localStorage.setItem('need-for-sandur.v1', JSON.stringify(p)), preset)
  await page.reload()
  await screen('home')
  await page.evaluate(() => document.fonts.ready)
  assert.equal(await trophy(), '2/11')

  // Feed a standard browser gamepad. Dispatch both edges inside the page
  // so a slow screenshot or map redraw cannot cause a second menu action.
  await page.evaluate(async () => {
    const pad = {
      id: 'DualSense Wireless Controller', index: 0, connected: true, mapping: 'standard',
      axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false, touched: false })),
    }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] })
    await new Promise(requestAnimationFrame)
  })
  const button = (index, hold) => page.evaluate(async ([i, value]) => {
    const b = navigator.getGamepads()[0].buttons[i]
    for (const v of value === undefined ? [1, 0] : [value]) {
      b.value = v
      b.pressed = b.touched = v > .5
      await new Promise(requestAnimationFrame)
    }
  }, [index, hold])

  const { christmas, firstCard } = await homeShown(page)
  assert.equal(await focus(), firstCard)
  if (christmas) await button(13)
  await button(13)
  assert.equal(await focus(), 'cup')
  await button(13)
  assert.equal(await focus(), 'race')
  // The track map is under More modes, the fourth of the five rows.
  for (const row of ['roam', 'garage', 'events']) {
    await button(13)
    assert.equal(await focus(), row)
  }
  await button(0)
  await screen('events')
  for (let i = 0; i < 6 && await focus() !== 'map'; i++) await button(13)
  assert.equal(await focus(), 'map')
  await button(0)
  // The map asks for the player count first, with one player focused.
  await screen('players')
  assert.equal(await focus(), 'players-1')
  await button(0)
  await screen('map')
  const brekkaKm = Number.parseFloat(await page.locator('.specs b').first().textContent())
  assert.equal(await record(), '2:12.567')
  for (let i = 0; i < 6 && await focus() !== 'race'; i++) await button(13)
  assert.equal(await focus(), 'race')
  await button(12)
  assert.equal(await focus(), 'season')
  await button(12)
  assert.equal(await focus(), 'light')
  await button(12)
  assert.equal(await focus(), 'assist')
  await button(15)
  assert.equal((await profile()).assist, true)
  assert.equal(await record(), '—')
  assert.match(await page.locator('.record').textContent(), /Assisted best/)
  await photo('map')
  await button(13)
  assert.equal(await focus(), 'light')
  await button(13)
  assert.equal(await focus(), 'season')
  await button(13)
  assert.equal(await focus(), 'race')
  await button(0)
  await screen('race')
  await button(7, 1)
  await moving()
  assert.ok(await badge.isVisible())
  // A pedal without words: its name is for the screen reader.
  assert.match(await badge.getAttribute('aria-label'), /assist/i)
  await photo('gamepad')
  await button(9)
  await screen('pause')
  await button(7, 0)
  await click('settings')
  await screen('settings')
  assert.equal(await action('assist').count(), 0)
  assert.match(await page.locator('.locked').filter({ hasText: 'Corner assist' }).textContent(), /On · In race/)
  assert.equal((await profile()).assist, true)
  await photo('locked')
  await key('Escape')
  await screen('pause')
  await click('restart')
  await screen('race')
  assert.equal(Number(await page.locator('[data-speed]').textContent()), 0)
  assert.ok(await badge.isVisible())
  console.log('Simulated DualSense navigation, trigger, assist HUD, settings lock and retry passed')

  await page.keyboard.down('w')
  await page.keyboard.down('Shift')
  await moving()
  await page.waitForSelector('[data-assist].is-braking', { timeout: 60000 })
  await photo('keyboard')
  await page.waitForSelector('[data-assist]:not(.is-braking)', { timeout: 60000 })
  console.log('Corner brake indicator lit and released under sustained throttle')
  await page.waitForFunction(() => Number(document.querySelector('[data-lap]')?.textContent)===2, null, {timeout:300000})
  await page.waitForSelector('body[data-screen="finish"]', { timeout: 300000 })
  await page.keyboard.up('Shift')
  await page.keyboard.up('w')
  await photo('finish')
  assert.equal(await page.locator('.time b').textContent(), 'Assisted best')
  const finish = await profile()
  assert.deepEqual(finish.results, preset.results)
  assert.deepEqual(finish.assistedResults.astun, preset.assistedResults.astun)
  const result = finish.assistedResults.brekka
  assert.equal(result.car, 'cx30')
  const meanKmh = brekkaKm*3600/result.time
  assert.ok(meanKmh > 70 && meanKmh < 300, 'Unexpected assisted mean speed: '+meanKmh)
  const time = await page.locator('.standings .me strong').innerText()
  const [minutes, seconds] = time.split(':').map(Number)
  assert.equal(Math.round((minutes * 60 + seconds) * 1000), Math.round(result.time * 1000))
  await click('map')
  await screen('map')
  assert.equal(await record(), time)
  await click('assist')
  assert.equal((await profile()).assist, false)
  assert.equal(await record(), '2:12.567')
  assert.match(await page.locator('.record').textContent(), /Personal best/)
  console.log('Assisted Brekka finish', time, 'and original circuit record preserved')

  await key('Escape')
  await screen('players')
  await key('Escape')
  await screen('events')
  await key('Escape')
  await screen('home')
  await click('trial')
  await screen('trial')
  assert.equal(await record(), '3:08.123')
  await key('ArrowUp')
  await page.waitForFunction(() => document.activeElement.dataset.act === 'season')
  await key('ArrowUp')
  await page.waitForFunction(() => document.activeElement.dataset.act === 'light')
  await key('ArrowUp')
  await page.waitForFunction(() => document.activeElement.dataset.act === 'assist')
  await key('ArrowRight')
  await page.waitForFunction(() => document.querySelector('.record strong')?.textContent === '2:58.765')
  assert.equal((await profile()).assist, true)
  assert.match(await page.locator('.record').textContent(), /Assisted best/)
  await photo('trial')
  await key('Escape')
  await screen('events')
  await key('Escape')
  await screen('home')
  assert.equal(await trophy(), 'Assist' + Number(result.wins > 0) + '/11')
  await photo('home')
  await click('settings')
  await screen('settings')
  await click('assist')
  assert.equal((await profile()).assist, false)
  await page.reload()
  await screen('home')
  assert.equal(await trophy(), '2/11')
  const saved = await profile()
  assert.equal(saved.assist, false)
  for (const field of ['results', 'stageBests', 'assistedStageBests']) assert.deepEqual(saved[field], preset[field])
  assert.deepEqual(saved.assistedResults, finish.assistedResults)
  await click('race')
  await screen('race')
  assert.equal(await badge.count(), 0)
  // A beginner has only the place, the laps, the prize, the map and the speed on the glass (hud-race.css, .hud-calm).
  // The settings and the finish are what tell the parent there.
  await page.evaluate(p => localStorage.setItem('need-for-sandur.v1', JSON.stringify({ ...p, assist: true, level: 'rookie' })), preset)
  await page.reload()
  await screen('home')
  await click('race')
  await screen('race')
  assert.equal(await badge.count(), 1)
  assert.equal(await badge.isVisible(), false)
  await key('Escape')
  await screen('pause')
  await click('settings')
  await screen('settings')
  assert.match(await page.locator('.locked').filter({ hasText: 'Corner assist' }).textContent(), /On · In race/)
  console.log('Separate Road 624 records, keyboard toggle and normal mode after reload passed')
}, {uncapped:true})
