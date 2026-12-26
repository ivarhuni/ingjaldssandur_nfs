import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { shoreAudit } from './shore-audit.mjs'
import { land } from './shore-land.mjs'

// The shoreline menu: Settings and the pause on the land beside the race.
//   node scripts/check-shore.mjs --pages   every page by itself, without the game and without the GPU (--only=controls, --size=900x560)
//   node scripts/shore-stills.mjs          pictures with the real game behind the menu
//   node scripts/check-shore.mjs           the way through the game: settings and all that is under it, a race and its pause
const out = '.studio/check-shore', only = process.argv.find(a => a.startsWith('--only='))?.slice(7)

const sized = process.argv.find(a => a.startsWith('--size='))?.slice(7)
const sizes = [[1920,1080],[900,560],[1280,800],[1024,768],[2560,1080],[390,844],[720,390],[320,568]].filter(([w, h]) => !sized || sized.split(',').includes(w + 'x' + h))
async function pages() {
  const { createServer } = await import('vite')
  const { chromium } = await import('playwright-core')
  const { testBrowser } = await import('./test-browser.mjs')
  await mkdir(out + '/pages', {recursive:true})
  const html = '<!doctype html><html lang="is"><meta charset="utf-8"><body style="margin:0;background:#4c6f82"><div id="scene"></div><div id="telemetry"></div><main id="ui"></main><script type="module" src="/scripts/shore-lab.ts"></script>'
  const server = await createServer({configFile:false, logLevel:'warn', cacheDir:resolve(out, 'vite'), server:{host:'127.0.0.1', port:0, hmr:false, watch:null}, plugins:[{name:'shore-lab', configureServer(s) {
    s.middlewares.use('/shore-lab.html', (_, res) => { res.setHeader('content-type', 'text/html');res.end(html) })
  }}]})
  let browser
  try {
    await server.listen()
    browser = await chromium.launch(testBrowser(['--disable-gpu']))
    const page = await browser.newPage(), errors = []
    page.on('pageerror', e => { console.error(e);errors.push(e.message) })
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)) })
    const told = {}
    let walked = 0
    for (const [width, height] of sizes) {
      await page.setViewportSize({width, height})
      await page.goto(server.resolvedUrls.local[0] + 'shore-lab.html')
      await page.waitForFunction(() => window.lab, null, {timeout:120000})
      await page.evaluate(() => document.fonts.ready)
      for (const language of ['is','en']) for (const name of await page.evaluate(() => window.lab.names)) if (!only || name.startsWith(only)) {
        const where = width + 'x' + height + ' ' + language + ' ' + name, ids = await page.evaluate(([n, l]) => window.lab.show(n, l), [name, language])
        await page.evaluate(() => document.fonts.ready)
        await page.screenshot({path:out + '/pages/' + where.replaceAll(' ', '-') + '.png'})
        // Every row once in hand: it is larger then, and may run into its neighbours.
        for (const id of [undefined, ...ids]) {
          const focus = id && await page.evaluate(id => window.lab.focus(id), id)
          const seen = await page.evaluate(shoreAudit)
          walked++
          if (focus && seen.focus !== focus) seen.wrong.push('the marker is on ' + focus + ' and the focus on ' + seen.focus)
          if (seen.coast > (width === 900 ? .52 : width > 900 && width / height > 1.7 ? .4 : .56)) seen.wrong.push('the land takes ' + Math.round(seen.coast * 100) + ' % of the picture')
          if (seen.long && height > 568 && !['credits','playlist-many'].includes(name)) seen.wrong.push('the page is longer than its place')
          for (const w of seen.wrong) (told[w] ??= []).push(where + (id ? ' / ' + id : ''))
        }
        // A page that is longer than its place is read to its last line: with the keys, with the wheel, and nothing on it changes.
        const look = () => page.evaluate(shoreAudit), bad = what => { (told[what] ??= []).push(where) }
        if ((await look()).long) {
          if (!ids.length) for (let n = 0; n < 40 && !(await look()).end; n++) await page.evaluate(() => window.lab.read(1))
          if (!(await look()).end) bad('the last line cannot be reached with the keys')
          await page.mouse.move(width * .1, height * (width < height ? .75 : .5))
          const says = () => page.evaluate(() => { window.lab.settle();return document.querySelector('#shore .sl-page:not([inert]) .sl-list').innerText + window.lab.did })
          const before = await says(), wheel = async (by, there) => {
            await page.mouse.wheel(0, by)
            await page.waitForFunction(() => { window.lab.settle();return true })
            for (let n = 0; n < 20 && !await page.evaluate(there); n++) { await page.waitForTimeout(50);await says() }
            return page.evaluate(there)
          }
          if (!await wheel(-9000, () => window.lab.up === 0) || !await wheel(9000, () => window.lab.up === window.lab.over) || !(await look()).end) bad('the wheel does not reach both ends')
          for (const w of (await look()).wrong) bad(w)
          if (await says() !== before) bad('the wheel changed something')
        }
      }
    }
    await writeFile(out + '/pages.json', JSON.stringify(told, null, 1))
    for (const [w, where] of Object.entries(told)) console.log(w + '  (' + where.length + ' times, first ' + where[0] + ')')
    console.log(walked + ' states looked at, ' + Object.keys(told).length + ' things wrong')
    assert.deepEqual(errors, [])
    assert.equal(Object.keys(told).length, 0, 'see ' + out + '/pages.json')
  } finally {
    await browser?.close()
    await server.close()
  }
}

async function game() {
  const { checkRenderer } = await import('./check-renderer.mjs')
  const cpu = process.argv.includes('--cpu')
  await checkRenderer('check-shore', async ({page, action, click, screen, shot, key, profile}) => {
    if (cpu) { await page.setViewportSize({width:900, height:560});page.setDefaultTimeout(240000) }
    const at = () => page.evaluate(land)
    // The game reads its hands once a frame, so a press is waited for and not timed.
    const until = async (what, test, arg) => {
      try { await page.waitForFunction(test, arg) } catch (e) { throw Error(what + ': ' + JSON.stringify(await at()), {cause:e}) }
    }
    const on = id => until('the page ' + id, id => document.querySelector('#shore .sl-page:not([inert])')?.dataset.page === id && document.body.dataset.shore === 'open', id)
    const focus = id => until('the focus on ' + id, id => document.activeElement?.closest('#shore [data-row]')?.dataset.row === id, id)
    const walkTo = async id => {
      const {rows, focus:from} = await at(), way = rows.indexOf(id) - rows.indexOf(from)
      for (let n = 1; n <= Math.abs(way); n++) {
        const next = rows[rows.indexOf(from) + n * Math.sign(way)]
        await key(way > 0 ? 'ArrowDown' : 'ArrowUp')
        await focus(next)
      }
    }
    const saved = async (what, test) => { for (let n = 0; n < 200; n++) { if (test(await profile())) return;await page.waitForTimeout(100) } throw Error(what + ' is not saved: ' + JSON.stringify(await profile())) }
    const whole = async (id, picture) => {
      await on(id)
      assert.equal((await at()).old, '', 'nothing of the old page is left under ' + id)
      await shot(picture ?? id)
    }

    assert.equal((await at()).open, false, 'the land is not open on Home')
    await action('settings').click()
    await whole('settings')
    await focus('master')
    assert.deepEqual((await at()).rows, ['master','split-layout','level','camera','assist','gearbox','motion','controls','music','sfx','playlist','quality','title-season','language','credits'])
    // Every value one step on with the keys, where it stands, and saved.
    const was = await profile() ?? {}
    for (const [id, field] of [['split-layout','split'],['level','level'],['camera','camera'],['assist','assist'],['gearbox','manual'],['motion','motion'],['title-season','titleSeason']]) {
      await walkTo(id)
      const before = (await at()).value
      await key('ArrowRight')
      await until(id + ' says something else', before => document.activeElement?.closest('#shore [data-row]')?.querySelector('.sl-value').innerText !== before, before)
      await focus(id)
      await saved(id, p => p && field in p && p[field] !== was[field])
    }
    // Back where it was: what follows is driven with it.
    await walkTo('motion');await key('ArrowLeft');await saved('motion', p => p.motion === (was.motion ?? true))
    // A held key runs, and the volume rests on a step of 5.
    await walkTo('master')
    const loud = Math.round(((await profile()).master ?? .7) * 100)
    await page.keyboard.down('ArrowLeft')
    await until('the volume runs', loud => parseInt(document.activeElement.querySelector('.sl-value b').textContent) < loud - 12, loud)
    assert.equal(await page.evaluate(() => document.getElementById('shore').classList.contains('sl-ebb')), true, 'the tide is out while the volume runs')
    await shot('settings-ebb')
    await page.keyboard.up('ArrowLeft')
    await until('the tide comes back', () => !document.getElementById('shore').classList.contains('sl-ebb'))
    const quiet = Math.round((await profile()).master * 100)
    assert.ok(quiet % 5 === 0 && quiet < loud, 'the volume rests on ' + quiet)

    for (const [row, id, first] of [['quality','graphics','preset'],['controls','controls','io-tab'],['playlist','playlist','music-import'],['credits','credits']]) {
      await walkTo(row)
      await key('Enter')
      await whole(id)
      if (first) await focus(first)
      await key('Escape')
      await on('settings')
      await focus(row)
    }
    // Controls inside itself: a key is asked for, and Escape goes one step at a time.
    await walkTo('controls');await key('Enter');await on('controls');await walkTo('io-throttle');await key('Enter')
    await on('controls-edit');await focus('io-bind');await key('Enter')
    await on('controls-listen');await key('Escape')
    await on('controls-edit');await key('Escape')
    await on('controls');await focus('io-throttle');await key('Escape')
    await on('settings');await focus('controls')
    // The mouse: a click on a value and on the way back.
    await page.locator('#shore .sl-page:not([inert]) [data-row=assist]').click()
    await focus('assist')
    await page.locator('#shore .sl-page:not([inert]) [data-back]').click()
    await screen('home')
    await until('the land is gone', () => document.getElementById('shore').hidden && document.body.dataset.shore === undefined)
    assert.ok((await at()).old.length > 10, 'Home stands in its place')

    // A race and its pause.
    await click('race')
    for (let n = 0; n < 8 && await page.evaluate(() => document.body.dataset.screen !== 'race'); n++) {
      const now = await page.evaluate(() => document.body.dataset.screen)
      if (now === 'players') await action('players-1').click()
      else if (await action('start').count()) await action('start').click()
      else await key('Enter')
      await page.waitForFunction(now => document.body.dataset.screen !== now, now, {timeout:cpu ? 240000 : 60000}).catch(() => {})
    }
    await screen('race')
    await page.waitForFunction(() => !document.querySelector('#ui .loading, #ui [data-loading]'))
    await page.keyboard.down('ArrowUp')
    await page.waitForTimeout(cpu ? 8000 : 2500)
    await key('Escape')
    await whole('pause')
    await focus('resume')
    // The throttle is still down: it says nothing on the page.
    await page.waitForTimeout(1200)
    assert.equal((await at()).focus, 'resume', 'a held throttle does not walk')
    await page.keyboard.up('ArrowUp')
    await walkTo('camera')
    const stand = (await at()).value
    await key('ArrowRight')
    await until('the camera changes in the pause', stand => document.activeElement?.querySelector('.sl-value')?.innerText !== stand, stand)
    await walkTo('settings');await key('Enter');await whole('settings', 'settings-in-race')
    assert.ok(!(await at()).rows.includes('language'), 'no language in the middle of a race')
    await key('Escape');await on('pause');await focus('settings')
    await key('Escape')
    await screen('race')
    await until('the race has the picture', () => document.getElementById('shore').hidden)
    await key('Escape');await on('pause');await walkTo('home');await key('Enter')
    await screen('home')
    console.log('the way through the game is whole')
  }, {cpu, query:'?shore=1' + (cpu ? '&grid=0' : '')})
  // The old pages stand behind ?shore=0 until they are taken out: they open, a value changes and is saved, and they shut.
  await checkRenderer('check-shore-old', async ({page, action, click, screen, shot, key, profile}) => {
    if (cpu) { await page.setViewportSize({width:900, height:560});page.setDefaultTimeout(240000) }
    const now = () => page.evaluate(() => document.body.dataset.screen)
    assert.equal(await page.locator('#shore').count(), 0)
    await action('settings').click();await screen('settings');await shot('settings')
    for (const [row, id] of [['quality','graphics'],['controls','controls'],['playlist','playlist'],['credits','credits']]) {
      await action(row).click();await screen(id);await key('Escape');await screen('settings')
    }
    await page.locator('#ui [data-act=camera] [data-delta="1"]').click()
    assert.equal((await profile()).camera, 1)
    await key('Escape');await screen('home')
    await click('race')
    for (let n = 0, was; n < 8 && (was = await now()) !== 'race'; n++) {
      if (was !== 'loading') await key('Enter')
      await page.waitForFunction(was => document.body.dataset.screen !== was, was)
    }
    await key('Escape');await screen('pause');await shot('pause')
    await action('settings').click();await screen('settings');await key('Escape');await screen('pause')
    await action('resume').click();await screen('race')
    await key('Escape');await screen('pause');await action('home').click();await screen('home')
    console.log('the old pages still open with ?shore=0')
  }, {cpu, query:'?shore=0'})
}

if (process.argv.includes('--pages')) await pages()
else {
  await game()
  // Two people, a menu that is shut in the middle of a change, and a controller that is lost. It needs the machine's own time.
  if (!process.argv.includes('--cpu')) await (await import('./shore-hands.mjs')).hands()
}
