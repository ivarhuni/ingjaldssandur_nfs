// Drive the packaged desktop game through the same menu as the player.
// Use display time and a scratch user directory, with no screen recording.
import { _electron } from 'playwright-core'
import { resolve,join } from 'node:path'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { dialReads } from './dial.mjs'
import { rowOf } from './menu-rows.mjs'

const folder=await mkdtemp(join(tmpdir(),'sandur-events-'))
const file=resolve(process.platform==='darwin'
  ? 'release/need-for-sandur-darwin-arm64/need-for-sandur.app/Contents/MacOS/need-for-sandur'
  : 'release/need-for-sandur-win32-x64/need-for-sandur.exe')
const label=(process.argv[2]||'events').replace(/[^a-z0-9-]/gi,'')
const duration=Number(process.env.SECONDS_PER_TRACK||12)
assert.ok(Number.isFinite(duration)&&duration>=3&&duration<=60)
const tests=[
  ['roam','day','cx30',false],
  ['roam','sunset','massey',true],
  ['drift','sunset','rover',false],
  ['drift','day','cx30',false],
  ['arena','aurora','massey-max',true]
]
if (process.argv.includes('--rain')) for(const test of tests) test[1]='rain'
const runs=[], errors=[]
const args=['--user-data-dir='+folder,'--mute-audio']
const dev=process.argv.includes('--local')
const app=await _electron.launch({...(dev?{args:['.',...args]}:{executablePath:file,args}),
  // Windows throttles a window that was never shown to 1 Hz, so time it visibly there.
  env:{...process.env,SANDUR_BACKGROUND_TEST:process.platform==='win32'?'0':'1'}})
try {
  const page=await app.firstWindow()
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,240))})
  const click=async id=>{
    await page.locator(rowOf(id)).first().click()
    // Karmageddon asks for the player count first; timing runs take one.
    if(id==='arena' && await page.evaluate(()=>document.body.dataset.screen==='players'))
      await page.locator('[data-act="players-1"]').click()
  }
  const screen=name=>page.waitForSelector('body[data-screen="'+name+'"]')
  await screen('home')
  const only=process.argv.find(a=>a.startsWith('--mode='))?.slice(7)
  assert.ok(!only || tests.some(([mode])=>mode===only))
  for(const [mode,light,car,winter] of tests) {
    if(only && mode!==only)continue
    const beach=mode==='drift' && car==='cx30'
    await page.evaluate(cfg=>{
      sessionStorage.setItem('sandur.driver-ready','1')
      sessionStorage.setItem('sandur.arrived','1')
      localStorage.setItem('need-for-sandur.v1',JSON.stringify(cfg))
    },{light,roamLight:light,car,winter,quality:'auto'})
    await page.reload()
    await screen('home')
    await page.evaluate(()=>document.fonts.ready)
    // Free roam is on home; the other field modes sit under More modes.
    if(mode!=='roam') await click('events')
    await click(mode)
    if(beach)await click('venue')
    const start=performance.now()
    await click('play-field')
    await screen('field')
    const menuMs=Math.round(performance.now()-start)
    if(mode==='roam')
      assert.equal((await page.evaluate(dialReads))?.kind,car==='massey'?'tractor':'car')
    await page.keyboard.down('w')
    await page.keyboard.down('Shift')
    const leadMs=2000
    await page.waitForTimeout(leadMs)
    const stats=await page.evaluate(async ({duration,mode})=>{
      const gl=document.querySelector('#scene canvas').getContext('webgl2')
      const debug=gl.getExtension('WEBGL_debug_renderer_info')
      const renderer=debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'Unknown'
      const sizes=new Set(),intervals=[]
      let first, last, maxSpeed=0, sweep=-1
      await new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(new Error('No frames')),duration*1000+6500)
        const sample=t=>{
          if(first===undefined) first=t
          if(last!==undefined)intervals.push(t-last)
          last=t
          if(intervals.length%12===0) {
            // The dial is built anew when the machine changes, so look it up each time.
            const figures=[...document.querySelectorAll('#telemetry .speedo .speedo-digits b')].map(b=>b.textContent).join('')
            maxSpeed=Math.max(maxSpeed,Number(figures))
            sizes.add(gl.drawingBufferWidth+'×'+gl.drawingBufferHeight)
          }
          const elapsed=t-first
          const change=Math.floor(elapsed/1650)
          if(mode==='drift' && sweep!==change) {
            if(sweep>=0)window.dispatchEvent(new KeyboardEvent('keyup',{code:sweep%2?'KeyD':'KeyA'}))
            sweep=change
            window.dispatchEvent(new KeyboardEvent('keydown',{code:sweep%2?'KeyD':'KeyA'}))
          }
          if(elapsed>=duration*1000 || document.body.dataset.screen!=='field') {
            if(sweep>=0)window.dispatchEvent(new KeyboardEvent('keyup',{code:sweep%2?'KeyD':'KeyA'}))
            clearTimeout(timeout)
            resolve()
          } else requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
      })
      const values=[...intervals].sort((a,b)=>a-b)
      const p=n=>Number(values[Math.floor(values.length*n)].toFixed(2))
      return {renderer,sizes:[...sizes],fps:Number((1000*intervals.length/(last-first)).toFixed(2)),
        frames:intervals.length,p50:p(.5),p95:p(.95),p99:p(.99),max:Number(values.at(-1).toFixed(2)),
        over20:values.filter(n=>n>20).length,maxSpeed,intervals}
    },{duration,mode})
    await page.keyboard.up('Shift')
    await page.keyboard.up('w')
    const {intervals,...summary}=stats
    const result={mode,beach,light,winter,car,menuMs,leadMs,...summary}
    console.log(JSON.stringify(result))
    runs.push({...result,intervals})
    assert.ok(stats.maxSpeed>10 && stats.frames>100)
    assert.deepEqual(errors,[])
  }
} finally {
  await app.close()
  await rm(folder,{recursive:true,force:true})
  await mkdir('.studio',{recursive:true})
  await writeFile('.studio/'+label+'.json',JSON.stringify({runs,errors}))
}
