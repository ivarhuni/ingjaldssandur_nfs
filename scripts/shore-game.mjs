import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { land } from './shore-land.mjs'
import { testBrowser } from './test-browser.mjs'

/** The value of --name=value on the command line. */
export const option = name => process.argv.find(a => a.startsWith('--' + name + '='))?.slice(name.length + 3)
/** --size=900x560 and --en: how large the picture is, and in which language. */
export const [width, height] = (option('size') ?? '1920x1080').split('x').map(Number)
export const language = process.argv.includes('--en') ? 'en' : 'is'

/** The game as npx vite build made it last, with the hands of a player. open() gives a page of its own with a profile of its own. */
export async function shoreGame({args = [], init} = {}) {
  const server = await preview({preview:{host:'127.0.0.1', port:0}}), browser = await chromium.launch(testBrowser(['--mute-audio', ...args])), errors = []
  const open = async (profile, query = '?shore=1') => {
    const context = await browser.newContext({viewport:{width, height}}), page = await context.newPage()
    page.setDefaultTimeout(120000)
    page.on('pageerror', e => { console.error(e);errors.push(e.message) })
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); if (m.type() === 'warning') console.log(m.text().slice(0, 300)) })
    await page.addInitScript(([language, profile]) => {
      for (const id of ['sandur.driver-ready','sandur.arrived','sandur.bench']) sessionStorage.setItem(id, '1')
      if (localStorage.getItem('sandur.language') === null) localStorage.setItem('sandur.language', language)
      if (localStorage.getItem('need-for-sandur.v1') === null) localStorage.setItem('need-for-sandur.v1', JSON.stringify(profile))
    }, [language, profile])
    if (init) await page.addInitScript(init)
    await page.goto(server.resolvedUrls.local[0] + query)
    await page.waitForSelector('body[data-screen="home"]')
    await page.evaluate(() => document.fonts.ready)
    const at = () => page.evaluate(land), key = async k => { await page.keyboard.press(k);await page.waitForTimeout(60) }
    const act = id => page.locator('#ui [data-act="' + id + '"]').first().click(), screen = () => page.evaluate(() => document.body.dataset.screen)
    const on = id => page.waitForSelector('body[data-screen="' + id + '"]'), rest = ms => page.waitForTimeout(ms)
    return {page, at, key, act, on, rest, close:() => context.close(),
      /** The marker walks to this row. */
      async to(id) {
        for (let n = 0; n < 40; n++) {
          const {rows, focus} = await at()
          if (focus === id) return
          await key(rows.indexOf(id) > rows.indexOf(focus) ? 'ArrowDown' : 'ArrowUp')
        }
        throw Error('no way to ' + id + ': ' + JSON.stringify(await at()))
      },
      /** From Home into a race, a few seconds down the road, the throttle still held. */
      async race() {
        await act('race')
        await page.waitForFunction(() => document.body.dataset.screen !== 'home')
        for (let n = 0, now; n < 8 && (now = await screen()) !== 'race'; n++) {
          if (now === 'players') await act('players-1')
          else if (now !== 'loading') await key('Enter')
          await page.waitForFunction(now => document.body.dataset.screen !== now, now)
        }
        await rest(7000)
        await page.keyboard.down('ArrowUp')
        await rest(5000)
      },
      /** Two people, the first one a little ahead. */
      async pair() {
        await act('race')
        await page.waitForFunction(() => ['players','split'].includes(document.body.dataset.screen))
        if (await screen() === 'players') await act('players-2')
        await on('split');await act('split-go');await on('race')
        await rest(7000)
        await page.keyboard.down('w');await rest(2500)
        await page.keyboard.down('ArrowUp');await rest(2500)
      },
      async pause() {
        await key('Escape')
        for (const k of ['w','ArrowUp']) await page.keyboard.up(k)
      }}
  }
  return {open, errors, async close() { await browser.close();await server.close() }}
}
