// A language change reloads the page and clears the in-memory time trial
// ghosts. With a ghost recorded, both language controls ask first. Without
// one, check-languages.mjs covers the immediate single-press switch.
import assert from 'node:assert/strict'
import { driveDescent } from './drive-descent.mjs'
import { checkRenderer } from './check-renderer.mjs'
import { inHand } from './menu-rows.mjs'

await checkRenderer('language-ghost', async ({page, action, click, screen, shot, key}) => {
  const lang = () => page.locator('html').getAttribute('lang')
  const focused = () => page.evaluate(inHand)
  const clipped = () => page.evaluate(() => [...document.querySelectorAll('#ui button[data-act]')].filter(el => {
    const r = el.getBoundingClientRect()
    return r.height && (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight ||
      !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
  }).map(el => el.dataset.act))

  await click('trial')
  await screen('trial')
  assert.equal(await action('shadow').count(), 0)
  await click('race')
  await screen('race')
  await driveDescent(page)
  await page.waitForSelector('body[data-screen="finish"]', {timeout:200000})
  // Let the driver release boost before the finish-screen guard takes input.
  await page.waitForTimeout(300)
  await click('home')
  await screen('home')

  for (const [width, height] of [[900,560],[720,390]]) {
    await page.setViewportSize({width, height})
    await click('language')
    await screen('language')
    assert.equal(await lang(), 'en')
    assert.equal(await page.locator('.abandon h2').textContent(), 'Switch to Icelandic?')
    assert.match(await page.locator('.abandon p').textContent(), /ghosts/)
    assert.equal(await focused(), 'back')
    assert.deepEqual(await clipped(), [])
    await shot('confirm-' + width)
    await key('Escape')
    await screen('home')
    assert.equal(await focused(), 'language')
  }
  await page.setViewportSize({width:1280, height:800})
  await click('trial')
  await screen('trial')
  assert.equal(await action('shadow').count(), 1)
  await key('Escape')
  await screen('home')

  await click('settings')
  await screen('settings')
  await click('language')
  await screen('language')
  await key('Escape')
  await screen('settings')
  assert.equal(await focused(), 'language')
  await click('language')
  await screen('language')
  await Promise.all([page.waitForEvent('load'), click('switch-language')])
  await screen('home')
  assert.equal(await lang(), 'is')
  await click('trial')
  await screen('trial')
  assert.equal(await action('shadow').count(), 0)
  console.log('Language switch asks before clearing session ghosts from home and settings, Back keeps them')
})
