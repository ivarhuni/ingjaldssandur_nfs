import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { checkRenderer } from './check-renderer.mjs'
import { inHand } from './menu-rows.mjs'

// Meðbyr / Tailwind from the first star to the results: keyboard reach, the
// growing card, storage, no records, and stills of both setup screens.
// SANDUR_HANDICAP_STILLS names the directory for the stills.
const stills = process.env.SANDUR_HANDICAP_STILLS || '.studio/check-handicap/stills'
await mkdir(stills, { recursive: true })

await checkRenderer('check-handicap', async ({ page, action, click, key, screen, profile }) => {
  const focus = () => page.evaluate(inHand)
  const focused = act => page.waitForFunction(id => document.activeElement.dataset.act === id, act)
  const wind = act => action(act).getAttribute('data-wind')
  const steps = () => page.evaluate(() => JSON.parse(localStorage.getItem('sandur.handicap.v1')))
  const settle = () => page.evaluate(() => Promise.allSettled(document.getAnimations()
    .filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished)))
  const still = async name => { await settle(); await page.screenshot({ path: stills + '/' + name + '.png' }) }
  const press = async (act, want) => {
    await key('ArrowRight')
    await page.waitForFunction(([id, step]) => document.querySelector('[data-act="' + id + '"]').dataset.wind === String(step), [act, want])
  }
  const bar = part => page.locator(part + ' .stat-card li[data-stat=speed] .pip-gust').evaluate(el => {
    const { width, height } = getComputedStyle(el)
    return parseFloat(width) * parseFloat(height)
  })
  // Nothing in the list may touch, and everything stays on the screen.
  const apart = async (label, parts) => {
    const clashes = await page.evaluate(parts => {
      const boxes = parts.map(p => [p, document.querySelector(p)]).filter(([, el]) => el?.getClientRects().length).map(([p, el]) => [p, el.getBoundingClientRect()])
      // In the 240-unit portrait the ears, eyes and smile fit inside this
      // box. The shoulders can sit behind Tailwind, but the face must stay
      // clear when the label stacks and the stat card is fully extended.
      if (parts.includes('.driver-feature .stat-card')) {
        const portrait = document.querySelector('#ui .driver-bust[data-face=aron] svg')
        const { left, top, width } = portrait.getBoundingClientRect()
        const scale = width / portrait.viewBox.baseVal.width
        boxes.push(["Aron's face", new DOMRect(left + 53 * scale, top + 104 * scale, 134 * scale, 72 * scale)])
      }
      const out = boxes.filter(([, b]) => b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1).map(([p]) => p + ' off screen')
      for (const [i, [p, a]] of boxes.entries()) for (const [q, b] of boxes.slice(i + 1))
        if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push(p + ' / ' + q)
      const body = document.querySelector(parts[0] + ' .wind-body')
      if (body && body.scrollWidth > body.clientWidth + 1) out.push('the stars are cut')
      return out
    }, parts)
    assert.deepEqual(clashes, [], label)
  }
  const driverParts = ['.driver-room .wind-control', '.driver-feature .stat-card', '.driver-bio h2', '.driver-bio p', '.driver-machine', '.driver-roster', '.driver-dock']

  const driverSizes = [[1920, 1080], [1280, 800], [1024, 768], [900, 560], [800, 600], [812, 375], [720, 390], [640, 400], [390, 844]]
  for (const language of ['is', 'en']) {
    await page.evaluate(code => { localStorage.setItem('sandur.language', code); localStorage.removeItem('sandur.handicap.v1'); sessionStorage.removeItem('sandur.driver-ready') }, language)
    await page.reload()
    await screen('home')
    await page.evaluate(() => document.fonts.ready)
    await page.setViewportSize({ width: 1280, height: 800 })

    // One player: the race's own driver gate. Up from Start reaches the stars.
    await click('race')
    await screen('driver')
    await focused('driver-confirm')
    await key('ArrowUp')
    await focused('driver-wind')
    assert.equal(await wind('driver-wind'), '0')
    assert.equal(await bar('.driver-feature'), 0)
    assert.match(await action('driver-wind').getAttribute('aria-label'), language === 'is' ? /^Meðbyr · 0% · 0 \/ 5$/ : /^Tailwind · 0% · 0 \/ 5$/)
    for (const [width, height] of driverSizes) {
      await page.setViewportSize({ width, height })
      await apart(language + ' ' + width + ' at 0', driverParts)
      await still('one-player-' + language + '-' + width + 'x' + height + '-0')
    }
    let grown = 0
    for (const step of [10, 20, 30, 40, 50]) {
      await press('driver-wind', step)
      await settle()
      assert.equal(await page.locator('.driver-room .wind-star.on').count(), step / 10)
      const size = await bar('.driver-feature')
      assert.ok(size > grown, step + ' shows a longer bar: ' + size)
      grown = size
      if (step !== 10 && step !== 50) continue
      for (const [width, height] of driverSizes) {
        await page.setViewportSize({ width, height })
        await settle()
        await apart(language + ' ' + width + ' at ' + step, driverParts)
        await still('one-player-' + language + '-' + width + 'x' + height + '-' + step)
      }
    }
    await page.setViewportSize({ width: 1280, height: 800 })
    // Past the last star comes the plain car, left stops there.
    await press('driver-wind', 0)
    await key('ArrowLeft')
    assert.equal(await wind('driver-wind'), '0')
    assert.equal(await focus(), 'driver-wind')
    // Right from the last face reaches the stars too, and Back forgets them.
    await key('ArrowUp')
    await focused('pick-aron')
    await action('pick-joi').focus()
    await key('ArrowRight')
    await focused('driver-wind')
    await press('driver-wind', 10)
    await key('Escape')
    await page.waitForFunction(() => document.body.dataset.screen !== 'driver')
    assert.equal(await steps(), null)
    if (await page.evaluate(() => document.body.dataset.screen === 'players')) await key('Escape')
    await screen('home')

    // Two players: a row of stars in each half.
    await click('race', 2)
    await page.waitForFunction(() => ['driver', 'split'].includes(document.body.dataset.screen))
    if (await page.evaluate(() => document.body.dataset.screen === 'driver')) await click('driver-confirm')
    await screen('split')
    const seats = [1, 2].map(n => '.split-seat[data-player="' + n + '"]')
    for (const step of [0, 10, 50]) {
      for (const act of ['split-wind1', 'split-wind2']) {
        await action(act).focus()
        while (Number(await wind(act)) < step) await press(act, Number(await wind(act)) + 10)
      }
      for (const [width, height] of [[1280, 800], [900, 560], [812, 375]]) {
        await page.setViewportSize({ width, height })
        await settle()
        for (const seat of seats) await apart(language + ' split ' + width + ' at ' + step,
          [seat + ' .wind-control', seat + ' .stat-card', seat + ' .split-name', seat + ' .split-car', seat + ' .split-half', seat + ' .split-portrait b'])
        await apart(language + ' split launch ' + width, ['.split-devices', '.split-layout-row .adjust', '.split-launch .action'])
        // Every layout's name fits beside Start, and Start stays on one line.
        for (let i = 0; step === 0 && i < 3; i++) {
          const was = await page.locator('#ui .split-layout-row .adjust').innerText()
          const cut = await page.evaluate(() => {
            const at = p => document.querySelector('#ui ' + p).getBoundingClientRect()
            const name = document.createRange()
            name.selectNodeContents(document.querySelector('#ui .split-launch .action > span:not(.menu-picture)'))
            return [at('.split-layout-row strong').right > at('.split-layout-row .adjust').right + 1 && 'layout name',
              new Set([...name.getClientRects()].map(r => Math.round(r.top))).size > 1 && 'Start on two lines'].filter(Boolean)
          })
          assert.deepEqual(cut, [], language + ' split launch cut at ' + width + ' with ' + was)
          await page.locator('#ui [data-act="split-layout"] [data-delta="1"]').click()
          await page.waitForFunction(was => document.querySelector('#ui .split-layout-row .adjust').innerText !== was, was)
          await settle()
        }
        await still('two-player-' + language + '-' + width + 'x' + height + '-' + step)
      }
      await page.setViewportSize({ width: 1280, height: 800 })
    }
    assert.deepEqual(await steps(), { aron: 50, joi: 50 })
    await key('Escape')
    await page.waitForFunction(() => document.body.dataset.screen !== 'split')
    if (await page.evaluate(() => document.body.dataset.screen === 'players')) await key('Escape')
    await screen('home')
    assert.equal(await page.locator('.pilot .wind-badge').count(), 1)
    await still('home-' + language)
    console.log(language + ': stars, bars, reach and layout passed in ' + driverSizes.length + ' window shapes')
  }

  // A boosted race to the flag: the badge, the note and no record.
  await page.evaluate(() => {
    localStorage.setItem('sandur.language', 'is')
    localStorage.setItem('sandur.handicap.v1', JSON.stringify({ aron: 50 }))
    const saved = JSON.parse(localStorage.getItem('need-for-sandur.v1') ?? '{}')
    localStorage.setItem('need-for-sandur.v1', JSON.stringify({ ...saved, assist: true, quality: 'performance', track: 'brekka', motion: false }))
  })
  const start = async () => {
    await page.reload()
    await screen('home')
    await click('race')
    await page.waitForFunction(() => ['driver', 'race'].includes(document.body.dataset.screen))
    if (await page.evaluate(() => document.body.dataset.screen === 'driver')) await click('driver-confirm')
    await screen('race')
    await page.keyboard.down('w')
    await page.waitForSelector('body[data-screen="finish"]', { timeout: 400000 })
    await page.keyboard.up('w')
  }
  const kept = p => [p.results ?? {}, p.assistedResults ?? {}]
  await start()
  assert.equal(await page.locator('.standings .me .wind-badge').count(), 1)
  assert.equal(await page.locator('.standings .wind-badge').count(), 1)
  assert.equal(await page.locator('.time b').count(), 0)
  assert.match(await page.locator('.wind-note').innerText(), /hvorki met né draugar/)
  assert.deepEqual(kept(await profile()), [{}, {}])
  await still('results-is')
  console.log('A race at +50 finished with its badge and saved no record')
  await page.evaluate(() => localStorage.removeItem('sandur.handicap.v1'))
  await start()
  assert.equal(await page.locator('.wind-badge,.wind-note').count(), 0)
  assert.ok((await profile()).assistedResults.brekka.time > 0)
  console.log('The same race without a tailwind saved its record')

  // 624: no stage best, no session ghost.
  await page.evaluate(() => localStorage.setItem('sandur.handicap.v1', JSON.stringify({ aron: 30 })))
  await page.reload()
  await screen('home')
  await click('trial')
  await screen('trial')
  await click('race')
  await screen('race')
  await page.keyboard.down('w')
  await page.waitForSelector('body[data-screen="finish"]', { timeout: 400000 })
  await page.keyboard.up('w')
  assert.equal(await page.locator('.trial-results .wind-badge').count(), 1)
  assert.equal(await page.locator('.trial-results .wind-note').count(), 1)
  const after = await profile()
  assert.deepEqual([after.stageBests ?? {}, after.assistedStageBests ?? {}], [{}, {}])
  await still('trial-results-is')
  console.log('A boosted 624 run saved no stage best')
}, { confirmDriver: true, uncapped: true })
