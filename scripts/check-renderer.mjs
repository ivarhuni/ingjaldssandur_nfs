import {testBrowser} from './test-browser.mjs'
// Speed up only the display clock. Physics still runs at the production 120 Hz.
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { watchHome } from './home-first.mjs'
import { mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { pressRow, rowOf } from './menu-rows.mjs'

// Modes that moved off home into More modes (decision 4.1). Roam stays on home.
export const moreModes = ['arena','drift','training','tour','map','pass','trial','lan']

export async function checkRenderer(name, flow, {confirmDriver=false, uncapped=false, arrival=false, cpu=false, query=''}={}) {
  const out = '.studio/'+name
  await mkdir(out,{recursive:true})
  const portable = process.argv.includes('--portable')
  const server = portable ? undefined : await preview({preview:{host:'127.0.0.1',port:0}})
  const url = portable?pathToFileURL('release/need-for-sandur.html').href:server.resolvedUrls.local[0]
  let browser
  try {
    const args=['--enable-unsafe-swiftshader','--mute-audio']
    // Long race checks still render every frame and simulate all 120 Hz ticks.
    // Timed benchmarks use their own unmodified display clock.
    if(uncapped) args.push('--disable-frame-rate-limit')
    // Slow, and only for a machine whose GPU is somebody else's at the moment.
    if(cpu) args.push('--disable-gpu')
    browser = await chromium.launch(testBrowser(args))
    const page = await browser.newPage({viewport:{width:1280,height:800}})
    // A busy Mac is slow, not wrong: three film renders beside a check took a click past 25 seconds.
    page.setDefaultTimeout(60000)
    if(portable) await page.context().setOffline(true)
    const errors = []
    page.on('pageerror',e=>{console.error(e);errors.push(e.message)})
    page.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,400))})
    await watchHome(page)
    await page.addInitScript(({confirmDriver,arrival})=>{
      // Only isolated checks that don't cover driver selection start with a
      // confirmed driver. Smoke and cup drive through the real first-run gate.
      if(!confirmDriver) sessionStorage.setItem('sandur.driver-ready','1')
      // The title car's drive-in has been seen, so a first press acts at once
      // (a press during the arrival only lands it). The menu check plays it.
      if(!arrival) sessionStorage.setItem('sandur.arrived','1')
      // Existing flows assert English copy. Seed only this disposable context
      // so a test that switches languages can still verify a subsequent reload.
      if(localStorage.getItem('sandur.language')===null) localStorage.setItem('sandur.language','en')
      let simulated=performance.now(), last=0
      const raf = requestAnimationFrame.bind(window)
      window.requestAnimationFrame = fn=>raf(t=>{
        if(t!==last) {
          simulated=Math.max(t,simulated+125)
          last=t
        }
        fn(simulated)
      })
    },{confirmDriver,arrival})
    const action = id=>page.locator(rowOf(id)).first()
    // A mode with a second local seat asks for the player count first.
    // Scripts take one player unless they pass the count; 0 stops at the count.
    const click = async(id,players=1)=>{
      // Home keeps five rows; the other modes sit one press in, under More modes.
      if(moreModes.includes(id) && await page.evaluate(()=>document.body.dataset.screen==='home')) {
        await action('events').click()
        await page.waitForSelector('body[data-screen="events"] #ui [data-act="'+id+'"]')
      }
      await pressRow(page,id)
      if(players && ['cup','race','map','story','arena'].includes(id) && await page.evaluate(()=>document.body.dataset.screen==='players'))
        await action('players-'+players).click()
    }
    const screen = id=>page.waitForSelector('body[data-screen="'+id+'"]')
    const shot = name=>page.screenshot({path:out+'/'+name+'.jpg',quality:91})
    const key = k=>page.keyboard.press(k)
    const profile = ()=>page.evaluate(()=>JSON.parse(localStorage.getItem('need-for-sandur.v1')))
    // #ui only: the leaving screen's copy fades out beside it for a moment.
    const names = async()=>page.locator('#ui .selector span').innerText()
    await page.goto(url+query)
    // The first load builds every shader and the whole valley; on a Mac that does other work it took more than 25 s.
    await page.waitForSelector('body[data-screen="home"]',{timeout:90000})
    await page.evaluate(()=>document.fonts.ready)
    // The picture of whatever stood on the screen when a check gave up.
    await flow({page, out, action, click, screen, shot, key, profile, names}).catch(async e=>{
      console.error('gave up on the screen',await page.evaluate(()=>document.body.dataset.screen).catch(()=>'?'),errors)
      await shot('gave-up').catch(()=>{})
      throw e
    })
    assert.deepEqual(errors,[])
  } finally {
    await browser?.close()
    server?.httpServer.close()
  }
}
