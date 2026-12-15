// Exercise the real keyboard and HUD together, including the first frames
// of a draw. No race state hooks. checkRenderer accelerates the display clock.
import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'

for (const language of ['is','en']) await checkRenderer('circuit-play', async ({page,click,screen,key,profile}) => {
  await page.setViewportSize({width:720, height:390})
  await page.evaluate(lang => {
    localStorage.setItem('sandur.language',lang)
    localStorage.setItem('need-for-sandur.v1', JSON.stringify({
      track:'brekka', level:'rookie', assist:true, motion:false, quality:'low', winter:true,
    }))
  },language)
  await page.reload()
  await screen('home')
  await click('race')
  await screen('race')
  const hud=page.locator('.hud-assisted-rookie')
  assert.equal(await hud.locator('[data-gear]').isVisible(), false)
  assert.equal(await hud.locator('[role=timer] b:visible').count(), 5)

  // Request boost from rest, then accelerate without releasing it.
  await page.keyboard.down('Shift')
  await page.waitForSelector('.hud-boost-pending .hud-hold')
  assert.equal(await hud.locator('.hud-boost').textContent(),language==='is'?'BÍÐUR':'WAIT')
  await page.keyboard.down('w')
  await page.waitForSelector('.hud-boosting:not(.hud-boost-pending)')
  await page.keyboard.up('Shift')

  // Press and release inside the page to avoid Playwright round trips
  // taking longer than the reel on a fast display.
  const result=await page.evaluate(async () => {
    const slot=document.querySelector('.hud-power-slot')
    const cues='.hud-turn,.hud-drift,.hud-power-slot,.hud-threat,.hud-target,.hud-effects .hud-effect'
    const event=type=>window.dispatchEvent(new KeyboardEvent(type,{code:'KeyV',key:'v',bubbles:true}))
    let tapped=false, held=false, queued=false, peak=0
    for(let frame=0;frame<480;frame++){
      await new Promise(requestAnimationFrame)
      const visible=[...document.querySelectorAll(cues)].filter(el=>el.getClientRects().length)
      peak=Math.max(peak,visible.length)
      if(!tapped && slot.dataset.item==='rolling' && !slot.hidden){
        event('keydown')
        tapped=held=true
      } else if(tapped) {
        if(held){ event('keyup'); held=false }
        queued ||= slot.classList.contains('is-queued')
        if(slot.dataset.item!=='rolling')return {queued,peak,remaining:slot.dataset.item}
      }
    }
    throw new Error('No completed pickup during the opening drive')
  })
  assert.ok(result.queued,'The first tap should be acknowledged during the draw')
  assert.equal(result.remaining,'','The tap should spend the prize at reveal')
  assert.ok(result.peak<=2,'Too many simultaneous assisted Rookie cues')
  await page.keyboard.up('w')
  await key('Escape')
  await screen('pause')
  const wrapped=await page.locator('.overlay .menu button span').evaluateAll(labels=>
    labels.filter(label=>label.getBoundingClientRect().height>label.closest('button').getBoundingClientRect().height)
      .map(label=>label.textContent))
  assert.deepEqual(wrapped,[],language+' pause actions must fit inside their buttons')
  await click('restart')
  await screen('race')
  assert.equal(await page.locator('.hud-power-slot.is-queued,.hud-threat:visible,.hud-boost-pending').count(),0)
  assert.equal(await hud.locator('[data-speed]').textContent(),'0')
  await key('Escape')
  await screen('pause')
  await click('home')
  await screen('home')
  assert.equal((await profile()).assist,true)
  console.log(language,'Assisted Rookie at 720 × 390, boost wait and delivery, early item tap and restart passed',result)
})
