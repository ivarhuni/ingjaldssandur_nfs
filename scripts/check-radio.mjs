// Útvarp Sandur keeps quiet in Free Roam: engine, ground and wind, no voice and
// no card (since 23 December, src/main.ts). Both saves that used to bring the
// station on the air are driven: Brekka glows, and the storm has taken it.
import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'

const places=['brekka','astun','bales','saebol','hall','airstrip','alfadalur','hraun','gudnabud','bridge']

await checkRenderer('valley-radio',async({page,click,key,screen,shot})=>{
  for(const [name,lit,seen] of [['on-air',places.slice(0,1),[]],['storm',places.slice(0,8),['s09-open']]]) {
    await page.evaluate(({lit,seen})=>{
      localStorage.setItem('sandur.language','is')
      localStorage.setItem('sandur.neon.v1',JSON.stringify({lit,repaired:[]}))
      localStorage.setItem('sandur.cutscene.seen.v1',JSON.stringify(seen))
      localStorage.removeItem('sandur.radio.v1')
    },{lit,seen})
    await page.reload()
    await screen('home')
    await click('roam')
    await screen('activity')
    // A card that comes and goes between two looks counts too.
    await page.evaluate(()=>{
      window.radioCards=0
      new MutationObserver(changes=>{
        for(const {addedNodes} of changes)for(const n of addedNodes)
          if(n instanceof Element&&(n.matches('.valley-radio')||n.querySelector('.valley-radio')))window.radioCards++
      }).observe(document.body,{childList:true,subtree:true})
    })
    await click('play-field')
    await screen('field')
    await page.locator('.roam-hud').waitFor()
    // The station opened one second into the drive. An eighth of a second a frame: half a minute.
    await page.evaluate(async()=>{for(let i=0;i<240;i++)await new Promise(requestAnimationFrame)})
    assert.equal(await page.evaluate(()=>document.body.dataset.screen),'field')
    await shot(name)
    assert.equal(await page.evaluate(()=>window.radioCards),0,name+': the radio put its card on the glass')
    assert.equal(await page.evaluate(()=>localStorage.getItem('sandur.radio.v1')),null,name+': the radio spoke')
    await key('Escape')
    await screen('field-pause')
    await click('field-exit')
    await screen('activity')
  }
  console.log('Free Roam without a radio passed, on the air and in the storm')
})
