// Útvarp Sandur in Free Roam, headless: the card slides in for the first
// drive's opening, stays inside the screen at three sizes, waits through a
// pause, leaves with the field and hisses once in the storm.
import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'

const places=['brekka','astun','bales','saebol','hall','airstrip','alfadalur','hraun','gudnabud','bridge']

await checkRenderer('valley-radio',async({page,click,key,screen,shot})=>{
  const card=page.locator('.valley-radio')
  const seed=async(lit,seen=[])=>{
    await page.evaluate(({lit,seen})=>{
      localStorage.setItem('sandur.language','is')
      localStorage.setItem('sandur.neon.v1',JSON.stringify({lit,repaired:[]}))
      localStorage.setItem('sandur.cutscene.seen.v1',JSON.stringify(seen))
    },{lit,seen})
    await page.reload()
    await screen('home')
  }
  const roam=async()=>{
    await click('roam')
    await screen('activity')
    await click('play-field')
    await screen('field')
    await page.locator('.roam-hud').waitFor()
  }
  const showing=()=>card.evaluate(el=>({mode:el.dataset.mode,kind:el.dataset.kind,
    words:el.querySelector('.vr-caption span').textContent}))
  const kind=k=>page.waitForFunction(k=>{
    const el=document.querySelector('.valley-radio.on')
    return el?.dataset.mode==='talk'&&el.dataset.kind===k
  },k,{timeout:40000})
  // Layout faults are collected, so one run shows them all.
  const faults=[]
  // The card has stopped sliding (it overshoots a little on the way in).
  const settled=()=>page.waitForFunction(()=>{
    const el=document.querySelector('.valley-radio.on')
    return el&&!el.getAnimations().length&&getComputedStyle(el).transform==='none'
  })
  // Inside the screen and clear of the Free Roam panels.
  const placed=()=>page.evaluate(()=>{
    const box=el=>el.getBoundingClientRect()
    const parts=[...document.querySelectorAll('.valley-radio .vr-set,.valley-radio .vr-caption')]
      .filter(el=>!el.hidden).map(box)
    const out=parts.filter(r=>r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight).length
    const hud=[...document.querySelectorAll('.roam-hud > *')].filter(el=>{
      const r=box(el); return r.width&&r.height&&getComputedStyle(el).visibility!=='hidden'
    })
    const over=hud.filter(el=>{
      const h=box(el)
      return parts.some(r=>r.left<h.right&&h.left<r.right&&r.top<h.bottom&&h.top<r.bottom)
    }).map(el=>el.className)
    return {out,over,right:Math.max(...parts.map(r=>r.right))/innerWidth}
  })

  // The first drive once Brekka glows: tuning in, the ident, then the forecast and the farm advert.
  await seed(['brekka'])
  await roam()
  await page.waitForFunction(()=>document.querySelector('.valley-radio.on')?.dataset.mode==='tune',undefined,{timeout:20000})
  await shot('tune')
  await kind('ident')
  const ident=await showing()
  assert.match(ident.words,/Útvarp Sandur/)
  for (const [width,height] of [[1280,800],[760,440],[390,844]]) {
    await page.setViewportSize({width,height})
    await settled()
    await shot('ident-'+width)
    const where=await placed()
    if(where.out)faults.push('the card leaves the screen at '+width)
    if(width>height&&where.right>=.48)faults.push('the caption covers the road ahead at '+width+': '+where.right.toFixed(3))
    if(where.over.length)faults.push('the card covers '+where.over+' at '+width)
  }
  await page.setViewportSize({width:1280,height:800})
  await kind('weather')
  const weather=await showing()
  assert.ok(weather.words.length>10)
  await shot('weather')

  // A pause holds the item where it is.
  await key('Escape')
  await screen('field-pause')
  await shot('paused')
  await click('field-resume')
  await screen('field')
  assert.equal((await showing()).kind,'weather')

  await kind('ad')
  assert.match((await showing()).words,/Brekk/)
  await shot('ad')
  await page.waitForSelector('.valley-radio:not(.on)',{timeout:40000})
  const log=await page.evaluate(()=>JSON.parse(localStorage.getItem('sandur.radio.v1')))
  assert.equal(log.idents,1)
  for(const id of ['radio-weather-1','radio-ad-1'])assert.ok(log.heard.includes(id),id+' heard')

  // Leaving the field takes the card with it.
  await key('Escape')
  await screen('field-pause')
  await click('field-exit')
  await screen('activity')
  assert.equal(await card.count(),0)

  // The storm: eight places glow and the storm film has played. Only hiss, once.
  await seed(places.slice(0,8),['s09-open'])
  await roam()
  // This page's clock runs fast, so the hiss is over before the card has slid in: show it at once.
  await card.evaluate(el=>{el.style.transition='none'})
  await page.waitForFunction(()=>document.querySelector('.valley-radio.on')?.dataset.mode==='storm',undefined,{timeout:20000})
  await shot('storm')
  assert.match((await showing()).words,/óveðr/)
  await page.waitForSelector('.valley-radio:not(.on)',{timeout:20000})
  assert.deepEqual(faults,[])
})
