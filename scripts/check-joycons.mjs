// Simulate Chromium's hardware samples while the real menus and race run.
// This exercises the input pipeline without requiring a Bluetooth controller.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { testBrowser } from './test-browser.mjs'
import { homeShown, watchHome } from './home-first.mjs'
import { createServer } from 'vite'
import { menuRows } from './menu-rows.mjs'

const out = '.studio/valley/joycon'
await mkdir(out,{recursive:true})
const server = await createServer({server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
let browser
try {
  await server.listen()
  browser = await chromium.launch(testBrowser(['--mute-audio','--enable-unsafe-swiftshader']))
  const page = await browser.newPage({viewport:{width:900,height:540}})
  const errors = []
  page.on('pageerror',e => {errors.push(e.message); console.error(e)})
  await page.addInitScript(() => {
    localStorage.setItem('sandur.language','en')
    // The title car's drive-in has been seen: a first press acts at once.
    sessionStorage.setItem('sandur.arrived','1')
    localStorage.setItem('need-for-sandur.v1',JSON.stringify({motion:false}))
    const make = (id,index) => ({id,index,connected:true,mapping:'standard',axes:[0,0],
      buttons:Array.from({length:17}, () => ({value:0,pressed:false}))})
    window.leftPad = make('Joy-Con (L)',0)
    window.rightPad = make('Joy-Con (R)',1)
    Object.defineProperty(navigator,'getGamepads',{value:() => [window.leftPad,window.rightPad].filter(p => p.connected)})
  })
  const screen = name => page.waitForSelector('body[data-screen="'+name+'"]')
  const menu = menuRows(page), focus = menu.focused, io = key => menu.action('io-'+key)
  /** How far down a pedal is on the picture beside the keys. */
  const pedal = (name, down) => page.waitForFunction(([n, down]) => {
    const el = document.querySelector('#shore .sl-page:not([inert]) .sl-pedals i:nth-child(' + n + ') b')
    return el && Math.abs(new DOMMatrix(getComputedStyle(el).transform).d - (down ? 1 : .08)) < .02
  }, [['clutch','brake','throttle'].indexOf(name) + 1, down])
  const next = () => page.evaluate(() => new Promise(requestAnimationFrame))
  const send = async (side, button, value = 1) => {
    await page.evaluate(async ([side,index,value]) => {
      const b = window[side+'Pad'].buttons[index]
      b.value = value
      b.pressed = value > .5
      await new Promise(requestAnimationFrame)
    },[side,button,value])
  }
  const tap = async (side,index) => {await send(side,index); await send(side,index,0)}
  const shot = name => page.screenshot({path:out+'/'+name+'.jpg',quality:88})
  await watchHome(page)
  await page.goto(server.resolvedUrls.local[0])
  await screen('home')
  assert.equal(await focus(),(await homeShown(page)).firstCard)
  await tap('left',2) // Up wraps through the language and the driver shortcut in the footer.
  assert.equal(await focus(),'language')
  await tap('left',2)
  assert.equal(await focus(),'driver')
  await tap('left',2)
  assert.equal(await focus(),'settings')
  await tap('right',0) // A, right face of the upright grip
  await screen('settings')
  await menu.focus('master')
  for (let n = 0; n < 9 && await focus() !== 'controls'; n++) await tap('left',1)
  assert.equal(await focus(),'controls')
  await tap('right',0)
  await screen('controls')
  await menu.on('controls')
  await page.locator('#shore .sl-page:not([inert]) .sl-over').getByText('Joy-Con Grip').waitFor()
  const binding = key => menu.value('io-'+key)
  assert.equal(await binding('throttle'),'A / Y')
  assert.equal(await binding('confirm'),'A')
  assert.equal(await binding('back'),'B')
  for (const [side,previous,confirm,accelerator,brake] of [
    ['left','right',0,'Right','Bottom'], ['right','left',1,'X','A'],
  ]) {
    await menu.take('io-joycon')
    await tap(previous,confirm)
    assert.equal(await binding('joycon'),side==='left'?'Left':'Right')
    assert.equal(await binding('confirm'),accelerator)
    assert.equal(await binding('back'),brake)
    assert.equal(await binding('throttle'),accelerator)
    assert.equal(await binding('brake'),brake)
    assert.equal(await binding('item'),'SL')
    assert.equal(await binding('handbrake'),'SR')
    // The two face buttons open and close the editor while the live
    // gauges show the same inputs as throttle and brake.
    await menu.take('io-throttle')
    await send(side,1)
    await io('bind').waitFor()
    await next()
    await pedal('throttle',true)
    await send(side,1,0)
    await send(side,0)
    await io('throttle').waitFor()
    await next()
    await pedal('brake',true)
    await send(side,0,0)
    if (side==='left') await shot('left')
  }
  await menu.take('io-joycon')
  await tap('right',1)
  assert.equal(await binding('joycon'),'Auto')
  await shot('grip')
  await page.evaluate(() => { window.leftPad.connected = false })
  await next()
  await next()
  assert.equal(await io('joycon').count(),0)
  await tap('right',0) // A, bottom face when held sideways
  await screen('settings')
  await tap('right',0)
  await screen('home')
  assert.equal(await focus(),'settings')
  const stick = value => page.evaluate(async value => {
    window.rightPad.axes[1] = value
    await new Promise(requestAnimationFrame)
    window.rightPad.axes[1] = 0
    await new Promise(requestAnimationFrame)
  }, value)
  await stick(-1)
  assert.equal(await focus(),'events')
  await tap('right',1) // X, right face when held sideways
  await screen('events')
  // Time trial sits under More modes (decision 4.1).
  for (let n = 0; n < 8 && await focus() !== 'trial'; n++) await stick(1)
  assert.equal(await focus(),'trial')
  await tap('right',1)
  await screen('trial')
  await tap('right',1)
  await screen('driver')
  assert.equal(await focus(),'driver-confirm')
  await tap('right',1)
  await screen('race')
  await send('right',1)
  await page.waitForFunction(() => Number(document.querySelector('[data-speed]')?.textContent) > 25)
  await send('right',1,0)
  await tap('right',9)
  await screen('pause')
  await shot('pause')
  assert.deepEqual(errors,[])
  console.log('Grip → left → right → auto, face button gauges, SL/SR labels, single Joy-Con drive and pause passed.')
} catch (error) {
  const [page] = browser?.contexts()[0]?.pages() ?? []
  if (page) {
    await page.screenshot({path:out+'/failure.jpg'})
    console.error(await page.locator('body').innerText())
  }
  throw error
} finally {
  await browser?.close()
  await server.close()
}
