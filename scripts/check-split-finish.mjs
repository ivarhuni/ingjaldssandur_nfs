// Run from the project root after a build. Covers what the screens without
// their own draw loop must do: repaint a paused or split-screen finish after a
// resize, award the shared plate stamp for a split-screen finish, and keep
// that award clear of the split standings.
import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'

// A resize clears the WebGL buffer. Expect exactly one repainted frame, then
// no further draws while the screen waits for input.
async function resizeRepaint(page,size,label) {
  await page.evaluate(async()=>{
    const gl=document.querySelector('#scene canvas').getContext('webgl2')
    const frame=()=>new Promise(requestAnimationFrame)
    await frame()
    await frame()
    const probe=window.stillDraws={frames:0,last:-1,painted:0}
    if(!window.stillProbe) {
      window.stillProbe=true
      for(const method of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']) {
        const draw=gl[method]
        gl[method]=function(...args) {
          const p=window.stillDraws
          if(p.last!==p.frames) {p.painted++;p.last=p.frames}
          return draw.apply(this,args)
        }
      }
    }
    function tick() {
      probe.frames++
      if(!probe.done) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  await page.setViewportSize(size)
  const result=await page.evaluate(async()=>{
    for(let i=0;i<12;i++) await new Promise(requestAnimationFrame)
    window.stillDraws.done=true
    return window.stillDraws
  })
  assert.equal(result.painted,1,label+': expected one repaint after resize '+JSON.stringify(result))
  assert.ok(result.frames-result.last>=8,label+': expected a still screen after the repaint')
  console.log(label,'repainted once at',size.width+'×'+size.height)
}

// The award sits in the menu column: on screen, clear of every standings row
// and of the driver cards.
async function awardClear(page) {
  const layout=await page.evaluate(()=>{
    const box=el=>el.getBoundingClientRect()
    const hit=(a,b)=>a.bottom>b.top && a.top<b.bottom && a.right>b.left && a.left<b.right
    const award=document.querySelector('.plate-award')
    if(!award) return {missing:true}
    const a=box(award)
    return {
      inMenu:!!award.closest('.split-results .menu'),
      onScreen:a.top>=0 && a.left>=0 && a.bottom<=innerHeight && a.right<=innerWidth,
      rows:[...document.querySelectorAll('.split-field tbody tr')].filter(r=>hit(a,box(r))).length,
      cards:[...document.querySelectorAll('.split-result-player')].filter(c=>hit(a,box(c))).length,
      buttons:[...document.querySelectorAll('.split-results .menu button')].filter(b=>{
        const r=box(b)
        return r.bottom>innerHeight || r.top<0
      }).length,
    }
  })
  assert.deepEqual(layout,{inMenu:true,onScreen:true,rows:0,cards:0,buttons:0},
    'Plate award at '+page.viewportSize().width+'px')
}

await checkRenderer('split-finish',async({page,screen,click})=>{
  await page.evaluate(()=>{
    localStorage.setItem('sandur.language','is')
    localStorage.setItem('need-for-sandur.v1',JSON.stringify({quality:'low',motion:false,assist:true}))
  })
  await page.reload()
  await screen('home')

  await click('race',1)
  await screen('race')
  await page.waitForTimeout(1500)
  await page.keyboard.press('Escape')
  await screen('pause')
  await resizeRepaint(page,{width:1000,height:700},'Paused race')
  await click('home')
  await screen('home')

  assert.equal(await page.evaluate(()=>localStorage.getItem('sandur.plates.v1')),null)
  await page.setViewportSize({width:900,height:560})
  await click('race',2)
  await screen('split')
  await click('split-go')
  await screen('race')
  for(const key of ['w','ArrowUp']) await page.keyboard.down(key)
  await page.waitForSelector('body[data-screen="finish"]',{timeout:420000})
  for(const key of ['w','ArrowUp']) await page.keyboard.up(key)
  await page.waitForSelector('.plate-award')
  const plates=await page.evaluate(()=>JSON.parse(localStorage.getItem('sandur.plates.v1')))
  assert.equal(plates.finishes.length,1,'A split-screen finish earns the shared stamp')
  console.log('Split-screen finish stamped',plates.finishes[0])
  await awardClear(page)
  await resizeRepaint(page,{width:1440,height:900},'Split-screen result')
  await awardClear(page)
},{uncapped:true})
