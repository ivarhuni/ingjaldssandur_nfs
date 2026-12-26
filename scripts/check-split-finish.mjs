// Run from the project root after a build. Covers what the screens without
// their own draw loop must do: repaint a paused or split-screen finish after a
// resize, award the shared plate stamp for a split-screen finish, and leave
// the split standings free of any present.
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

// A new plate waits in the workshop: no present lies over the board of a race.
// All twelve drivers can be read, and every button is on the screen.
async function boardClear(page) {
  const layout=await page.evaluate(()=>{
    const outside=el=>{const r=el.getBoundingClientRect();return r.top<0 || r.left<0 || r.bottom>innerHeight || r.right>innerWidth}
    const rows=[...document.querySelectorAll('.split-results .award-board>div')]
    return {
      presents:window.presents,
      rows:rows.length,
      outside:rows.filter(outside).length,
      buttons:[...document.querySelectorAll('.split-results .menu button')].filter(outside).length,
    }
  })
  assert.deepEqual(layout,{presents:0,rows:12,outside:0,buttons:0},
    'The board at '+page.viewportSize().width+'px')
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
  // A present comes some seconds after the board, so count every one that is put up.
  await page.evaluate(()=>{
    window.presents=0
    new MutationObserver(changes=>{
      for(const {addedNodes} of changes) for(const node of addedNodes) if(node.matches?.('.plate-award')) window.presents++
    }).observe(document.body,{childList:true,subtree:true})
  })
  for(const key of ['w','ArrowUp']) await page.keyboard.down(key)
  await page.waitForSelector('body[data-screen="finish"]',{timeout:420000})
  for(const key of ['w','ArrowUp']) await page.keyboard.up(key)
  await page.waitForTimeout(4000)
  const plates=await page.evaluate(()=>JSON.parse(localStorage.getItem('sandur.plates.v1')))
  assert.equal(plates.finishes.length,1,'A split-screen finish earns the shared stamp')
  console.log('Split-screen finish stamped',plates.finishes[0])
  await boardClear(page)
  await resizeRepaint(page,{width:1440,height:900},'Split-screen result')
  await boardClear(page)
},{uncapped:true})
