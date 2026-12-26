// Run on the locally packaged game with isolated settings and no user saves.
import { _electron } from 'playwright-core'
import assert from 'node:assert/strict'
import { resolve,join } from 'node:path'
import { mkdtemp,mkdir,realpath,rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import brand from '../desktop/brand.cjs'
import { playTown } from './town-debris.mjs'
import { homeShown, watchHome } from './home-first.mjs'
import { inHand, menuRows, rowOf } from './menu-rows.mjs'

const scratch=await mkdtemp(join(tmpdir(),'sandur-test-'))
const executablePath=resolve('release/need-for-sandur-darwin-arm64/need-for-sandur.app/Contents/MacOS/need-for-sandur')
const app=await _electron.launch({executablePath,env:{...process.env,SANDUR_BACKGROUND_TEST:'1'},args:['--user-data-dir='+scratch,'--mute-audio'],timeout:25000})
const errors=[]
try {
  await mkdir('.studio/mac',{recursive:true})
  const page=await app.firstWindow({timeout:18000})
  page.setDefaultTimeout(20000)
  await watchHome(page)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,360))})
  const click=async(a,players=1)=>{
    // Track map and the other moved modes sit under More modes (decision 4.1).
    if(['map','pass','tour','trial','drift','arena','training','lan'].includes(a) && await page.evaluate(()=>document.body.dataset.screen==='home')) {
      await page.locator('[data-act="events"]').first().click()
      await page.waitForSelector('body[data-screen="events"] #ui [data-act="'+a+'"]')
    }
    await page.locator(rowOf(a)).first().click()
    // A mode with a second local seat asks for the player count first.
    if(['cup','race','map','story'].includes(a) && await page.evaluate(()=>document.body.dataset.screen==='players'))
      await page.locator('[data-act="players-'+players+'"]').click()
  }
  const screen=a=>page.waitForSelector('body[data-screen="'+a+'"]')
  await screen('home')
  // The packaged app cannot be seeded before its first paint: let the title
  // car's drive-in end, or the first click would only land it.
  await page.waitForSelector('body[data-arrival="done"]')
  assert.equal(page.url(),'sandur://game/index.html')
  // Use the actual language action. A Playwright reload bypasses Electron's
  // will-navigate event and can hide a menu that never changes on screen.
  const plateSeed=()=>page.evaluate(()=>sessionStorage.getItem('sandur.plate-seed'))
  const seed=await plateSeed()
  assert.ok(Number(seed)>0)
  const switchLanguage=async (lang,label)=>{
    await Promise.all([page.waitForEvent('load'),click('language')])
    await screen('home')
    assert.equal(await page.locator('html').getAttribute('lang'),lang)
    assert.equal(await page.locator('[data-act="settings"]').first().textContent(),label)
    assert.equal(await plateSeed(),seed)
  }
  assert.equal(await page.locator('[data-act="settings"]').first().textContent(),'Stillingar')
  await switchLanguage('en','Settings')
  await click('settings')
  await screen('settings')
  await switchLanguage('is','Stillingar')
  await switchLanguage('en','Settings')
  assert.equal(await page.evaluate(inHand),(await homeShown(page)).firstCard)
  assert.equal(await page.title(),brand.title)
  const identity=await app.evaluate(({app,BrowserWindow})=>({
    title:BrowserWindow.getAllWindows()[0].getTitle(),name:app.getName(),
    profile:app.getPath('userData'),storage:app.getPath('sessionData'),
  }))
  assert.equal(identity.title,brand.title)
  assert.equal(identity.name,brand.title)
  assert.equal(await realpath(identity.profile),await realpath(scratch))
  assert.equal(await realpath(identity.storage),await realpath(scratch))
  assert.equal(await page.evaluate(()=>typeof window.sandur.getJoysticks),'function')
  assert.equal(await page.evaluate(()=>typeof navigator.getGamepads),'function')
  await page.evaluate(()=>document.fonts.ready)
  await page.screenshot({path:'.studio/mac/title.jpg',quality:93})
  await click('map')
  await page.keyboard.press('ArrowLeft')
  await page.waitForFunction(()=>document.querySelector('.selector').textContent.includes('Flugvöllur'))
  if(process.argv.includes('--rain')) {
    await page.locator('[data-act="light"] [data-delta="-1"]').click()
    await page.waitForSelector('.sky-rain')
    await page.screenshot({path:'.studio/mac/rain-map.jpg',quality:93})
  } else await click('light')
  await click('garage')
  await screen('garage')
  for(const id of ['toggi','lundi','motorbike']) {
    await page.keyboard.press('ArrowLeft')
    await page.waitForFunction(id=>JSON.parse(localStorage.getItem('need-for-sandur.v1')).car===id,id)
  }
  await page.screenshot({path:'.studio/mac/motorbike.jpg',quality:93})
  await page.keyboard.press('ArrowLeft')
  await page.waitForFunction(()=>document.querySelector('.selector').textContent.includes('135 Redline'))
  await click('race')
  await screen('driver')
  assert.equal(await page.evaluate(inHand),'driver-confirm')
  await page.screenshot({path:'.studio/mac/driver.jpg',quality:93})
  // On a Mac that has never drawn this game the first race compiles every Metal
  // pipeline, which took 34 s on 2026-12-24. The time is printed, so that it is seen.
  const asked=Date.now()
  await click('driver-confirm')
  await page.waitForSelector('body[data-screen="race"]',{timeout:90000})
  console.log('First race ready after',((Date.now()-asked)/1000).toFixed(1),'s')
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('need-for-sandur.v1')).car),'massey-max')
  await page.keyboard.down('w')
  await page.waitForFunction(()=>Number(document.querySelector('[data-speed]')?.textContent)>40)
  const metrics=await page.evaluate(async()=>{
    const gl=document.querySelector('#scene canvas').getContext('webgl2')
    const info=gl.getExtension('WEBGL_debug_renderer_info')
    const renderer=info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):''
    const timestamps=[]
    for(let i=0;i<80;i++) timestamps.push(await new Promise(r=>requestAnimationFrame(r)))
    return {renderer,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,meanFps:Math.round(79000/(timestamps.at(-1)-timestamps[0]))}
  })
  console.log('Airstrip straight',metrics)
  await page.screenshot({path:'.studio/mac/airstrip.jpg',quality:93})
  await page.keyboard.up('w')
  await page.keyboard.press('Escape')
  await screen('pause')
  await click('photo')
  await screen('photo')
  await click('next-view')
  await page.waitForTimeout(180)
  await page.screenshot({path:'.studio/mac/photo.jpg',quality:93})
  await page.keyboard.press('Escape')
  await screen('pause')
  await click('settings')
  await click('quality')
  await screen('graphics')
  const menu=menuRows(page)
  assert.equal(await menu.value('preset'),'High')
  for(const next of ['Medium','Low']) {
    await menu.turn('preset',-1)
    await page.waitForFunction(next=>document.querySelector('#shore [data-row="preset"] .sl-value b')?.textContent===next,next)
  }
  await click('back')
  await screen('settings')
  await click('back')
  await click('resume')
  await screen('race')
  await page.waitForTimeout(400)
  await page.keyboard.press('Escape')
  await screen('pause')
  await click('home')
  await screen('home')
  // Kassaborgin on the Rapier debris: the policy lets the WebAssembly start.
  console.log('Town debris',await playTown(page,{click,screen,shot:name=>page.screenshot({path:'.studio/mac/'+name+'.jpg',quality:93})}))
  const blocked=await app.evaluate(({BrowserWindow})=>{
    const wc=BrowserWindow.getAllWindows()[0].webContents
    return new Promise(resolve=>{
      const timer=setTimeout(()=>resolve(false),3000)
      wc.once('will-navigate',e=>{
        clearTimeout(timer)
        resolve(e.defaultPrevented)
      })
      void wc.executeJavaScript("location.assign('sandur://game/other.html')")
    })
  })
  assert.equal(blocked,true)
  console.log('Language changes, session plates and navigation boundary passed')
  assert.deepEqual(await page.evaluate(()=>[location.href,document.title]),['sandur://game/index.html',brand.title])
  assert.deepEqual(errors,[])
  console.log('Packaged game boot, controls, workshop, course selection, live driving, photo mode, performance setting, resume and return passed')
} finally {
  await app.close()
  await rm(scratch,{recursive:true,force:true})
}
