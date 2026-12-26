// Two players start outside the car, whatever camera a save was left on, and
// can change it from the pause menu without touching the one a driver alone uses.
import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'
import { menuRows } from './menu-rows.mjs'

await checkRenderer('pair-camera',async({page,action,screen,shot,profile})=>{
  await page.evaluate(()=>localStorage.setItem('need-for-sandur.v1',JSON.stringify({camera:3,split:'side',assist:true,quality:'high'})))
  await page.reload()
  await screen('home')
  await action('race').click()
  await page.waitForFunction(()=>['players','split'].includes(document.body.dataset.screen))
  if(await page.evaluate(()=>document.body.dataset.screen==='players')) await page.locator('#ui [data-act="players-2"]').first().click()
  await screen('split')
  await page.locator('#ui [data-act="split-go"]').first().click()
  await screen('race')
  await page.waitForTimeout(2500)
  await shot('race')
  await page.keyboard.press('Escape')
  await screen('pause')
  const menu=menuRows(page)
  await menu.on('pause')
  // The camera is in the pause itself, and the same one is in Settings.
  assert.match(await menu.value('camera'),/^(Chase|Elta)$/)
  await menu.turn('camera')
  await page.waitForFunction(()=>/Wide chase|Víð sýn/.test(document.querySelector('#shore [data-row="camera"] .sl-value')?.textContent ?? ''))
  await shot('pause')
  await action('settings').click()
  await screen('settings')
  assert.match(await menu.value('camera'),/^(Wide chase|Víð sýn)$/)
  assert.match(await menu.says('gearbox'),/Automatic · Split screen|Sjálfskipt · Skiptur skjár/)
  await shot('settings')
  await page.waitForTimeout(600)
  const saved=await profile()
  assert.deepEqual([saved.camera,saved.pairCamera,saved.cameraVersion],[0,1,1])
})
console.log('Two players start outside the car')
