// Split screen layouts (t3/split-layout, design section 8.4). Run from the
// project root after a build; npm run check:split builds first.
//
//   node scripts/check-split-layouts.mjs                behaviour checks: side, stack, dynamic
//   node scripts/check-split-layouts.mjs --stills DIR   race and Karmageddon stills of every layout
//   node scripts/check-split-layouts.mjs --timing [DIR] frame intervals and CPU ms per layout
//
// Headless shell only (scripts/test-browser.mjs), a disposable profile per
// run. Stills and timing use the GPU: take the studio's GPU lock first.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { testBrowser } from './test-browser.mjs'

const option=name=>{
  const i=process.argv.indexOf(name)
  return i>0 && process.argv[i+1] && !process.argv[i+1].startsWith('--') ? process.argv[i+1] : undefined
}
const stillsDir=option('--stills'), timing=process.argv.includes('--timing')
const timingDir=option('--timing')
const layouts=(option('--layouts') ?? 'side,stack,dynamic').split(',')
const mode=stillsDir ? 'stills' : timing ? 'timing' : 'check'
const language=option('--language') ?? 'is'

const server=await preview({preview:{host:'127.0.0.1',port:0}})
const url=server.resolvedUrls.local[0]
// Checks and stills run the display clock fast (as scripts/check-renderer.mjs
// does); timing keeps the real clock and an uncapped frame rate.
const browser=await chromium.launch(testBrowser(['--mute-audio','--disable-frame-rate-limit']))
const sleep=ms=>new Promise(r=>setTimeout(r,ms))

async function open({layout,size,fast,scale=1,quality='high'}) {
  const context=await browser.newContext({viewport:size,deviceScaleFactor:scale})
  const page=await context.newPage()
  page.setDefaultTimeout(30000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,400))})
  await page.addInitScript(({layout,language,fast,quality})=>{
    sessionStorage.setItem('sandur.driver-ready','1')
    // The title car has arrived, so the first press acts instead of landing it.
    sessionStorage.setItem('sandur.arrived','1')
    sessionStorage.setItem('sandur.bench','1')
    if(localStorage.getItem('sandur.language')===null) localStorage.setItem('sandur.language',language)
    if(localStorage.getItem('need-for-sandur.v1')===null)
      localStorage.setItem('need-for-sandur.v1',JSON.stringify({split:layout,assist:true,quality}))
    const raf=requestAnimationFrame.bind(window)
    if(fast) {
      let simulated=performance.now(), last=0
      window.requestAnimationFrame=fn=>raf(t=>{
        if(t!==last) {simulated=Math.max(t,simulated+125); last=t}
        fn(simulated)
      })
    } else {
      // Timing: each frame's interval and the CPU time its callbacks take.
      const log=window.splitFrames=[]
      let frameStart=0, cpu=0, lastFrame=0
      window.requestAnimationFrame=fn=>raf(t=>{
        if(t!==frameStart) {
          if(frameStart && window.splitSample) log.push({interval:t-lastFrame,cpu,...window.splitSample()})
          lastFrame=frameStart=t; cpu=0
        }
        const begin=performance.now()
        try { fn(t) } finally { cpu+=performance.now()-begin }
      })
    }
  },{layout,language,fast,quality})
  await page.goto(url)
  await page.waitForSelector('body[data-screen="home"]')
  await page.evaluate(()=>document.fonts.ready)
  // #ui only: the leaving screen's copy fades out beside it for a moment.
  const act=id=>page.locator('#ui [data-act="'+id+'"]').first().click()
  const screen=id=>page.waitForSelector('body[data-screen="'+id+'"]')
  const bench=()=>page.evaluate(()=>({...window.sandurBench.split(),programs:window.sandurBench.programs()}))
  const frames=n=>page.evaluate(async n=>{for(let i=0;i<n;i++) await new Promise(requestAnimationFrame)},n)
  return {context,page,errors,act,screen,bench,frames}
}

async function startRace(s) {
  await s.act('race')
  await s.page.waitForFunction(()=>['players','split'].includes(document.body.dataset.screen))
  if(await s.page.evaluate(()=>document.body.dataset.screen==='players')) await s.act('players-2')
  await s.screen('split')
  await s.act('split-go')
  // The first race of a page also builds the valley: ninety seconds, as in the other checks.
  await s.page.waitForSelector('body[data-screen="race"]',{timeout:90000})
}

async function startArena(s,view) {
  await s.act('events')
  await s.screen('events')
  await s.act('arena')
  await s.screen('players')
  await s.act('players-2')
  await s.screen('activity')
  if(view==='split') await s.act('arena-view')
  await s.act('play-field')
  await s.page.waitForFunction(()=>['field','driver'].includes(document.body.dataset.screen))
  if(await s.page.evaluate(()=>document.body.dataset.screen==='driver')) await s.act('driver-confirm')
  await s.screen('field')
}

const median=list=>[...list].sort((a,b)=>a-b)[Math.floor(list.length/2)]
const quantile=(list,q)=>{const s=[...list].sort((a,b)=>a-b); return s[Math.min(s.length-1,Math.floor(q*s.length))]}
async function gridCalls(s) {
  const calls=[]
  for(let i=0;i<7;i++) { await s.frames(1); calls.push((await s.bench()).calls) }
  return median(calls)
}

// Behaviour: the readouts, the HUD's layout, dynamic's passes and angles,
// draw calls against the stack on the same grid frame, no new programs.
async function check() {
  const grid={}
  for(const layout of layouts) {
    const s=await open({layout,size:{width:1280,height:800},fast:true})
    try {
      await startRace(s)
      const page=s.page
      const seats=page.locator('.split-hud-seat')
      assert.equal(await page.locator('.split-hud-seat [data-speed]').count(),2,layout)
      assert.deepEqual(await seats.evaluateAll(list=>list.map(e=>e.dataset.seat)),['1','2'],layout+': seat order')
      assert.equal(await page.locator('.split-hud').getAttribute('data-layout'),layout)
      await s.frames(3)
      const prime=await s.bench()
      grid[layout]=await gridCalls(s)
      assert.equal(prime.choice,layout)
      const programs=[prime.programs]
      if(layout==='dynamic') {
        assert.equal(prime.passes,1,'dynamic: one pass on the grid '+JSON.stringify(prime))
        assert.equal(prime.state,'merged')
        await page.keyboard.down('w')
        await page.waitForFunction(()=>Number(document.querySelector('.split-hud-seat [data-speed]')?.textContent)>5)
        await sleep(4000)
        const ahead=await s.bench()
        assert.equal(ahead.passes,2,'dynamic: two passes with seat 1 ahead '+JSON.stringify(ahead))
        assert.ok(ahead.angle<0,'seat 1 ahead tilts the divider negative '+ahead.angle)
        grid.split=ahead.calls
        programs.push(ahead.programs)
        await page.keyboard.up('w')
        // Retry from the pause menu: the grid merges again, then seat 2 alone drives.
        await page.keyboard.press('Escape')
        await s.screen('pause')
        await s.act('restart')
        await s.screen('race')
        await s.frames(6)
        const again=await s.bench()
        assert.equal(again.passes,1,'dynamic: one pass on the grid after a retry '+JSON.stringify(again))
        programs.push(again.programs)
        await page.keyboard.down('ArrowUp')
        await page.waitForFunction(()=>Number(document.querySelectorAll('.split-hud-seat [data-speed]')[1]?.textContent)>5)
        await sleep(4000)
        const behind=await s.bench()
        assert.equal(behind.passes,2,'dynamic: two passes with seat 2 ahead '+JSON.stringify(behind))
        assert.ok(behind.angle>0,'seat 2 ahead tilts the divider positive '+behind.angle)
        programs.push(behind.programs)
        await page.keyboard.up('ArrowUp')
      } else {
        assert.equal(prime.passes,2,layout)
        assert.equal(prime.live,false,layout)
        await page.keyboard.down('w')
        await page.keyboard.down('ArrowUp')
        await sleep(3000)
        await page.keyboard.up('w')
        await page.keyboard.up('ArrowUp')
        programs.push((await s.bench()).programs)
      }
      // C turns the view of both, and says which.
      const view=()=>page.evaluate(()=>{const p=JSON.parse(localStorage.getItem('need-for-sandur.v1'));return [p.pairCamera??0,p.camera??0]})
      const before=await view()
      for(const n of [1,2,3,0]) {
        await page.keyboard.press('c')
        await page.waitForFunction(n=>(JSON.parse(localStorage.getItem('need-for-sandur.v1')).pairCamera??0)===n,n)
        await s.frames(3)
      }
      assert.deepEqual(await view(),before,layout+': once round, and the view of one player is as it was')
      // A layout change from the pause menu reaches the frame and compiles nothing.
      await page.keyboard.press('Escape')
      await s.screen('pause')
      await s.act('settings')
      await s.screen('settings')
      await page.locator('#ui [data-act="split-layout"] [data-delta="1"]').click()
      const next=await page.evaluate(()=>JSON.parse(localStorage.getItem('need-for-sandur.v1')).split)
      await page.keyboard.press('Escape')
      await s.screen('pause')
      await s.act('resume')
      await s.screen('race')
      await s.frames(4)
      const after=await s.bench()
      assert.equal(after.choice,next,'the pause menu changed the layout')
      assert.equal(await page.locator('.split-hud').getAttribute('data-layout'),next)
      programs.push(after.programs)
      assert.ok(programs.every(n=>n===programs[0]),layout+': programs after the prime frame '+programs.join(' '))
      assert.deepEqual(s.errors,[],layout)
      console.log(layout,'passed: programs',programs.join(' '),'grid draw calls',grid[layout],'then',next)
    } finally {
      await s.context.close()
    }
  }
  if(grid.stack!==undefined) {
    if(grid.side!==undefined) assert.ok(grid.side<=grid.stack,'side by side draws no more than the stack '+JSON.stringify(grid))
    if(grid.dynamic!==undefined) assert.ok(grid.dynamic<=.55*grid.stack,'merged draws at most 55% of the stack '+JSON.stringify(grid))
  }
  console.log('draw calls',JSON.stringify(grid))
}

async function stills(dir) {
  await mkdir(dir,{recursive:true})
  const sizes=[{width:1920,height:1080},{width:900,height:560}]
  const shoot=async(s,name)=>{
    for(const size of sizes) {
      await s.page.setViewportSize(size)
      await s.frames(4)
      const file=dir+'/'+name.replace('SIZE',size.width+'x'+size.height)+'-'+language+'.jpg'
      await s.page.screenshot({path:file,quality:90})
    }
    const b=await s.bench().catch(()=>({}))
    console.log(name,JSON.stringify({passes:b.passes,state:b.state,w:b.w,angle:b.angle}))
  }
  const keys=async(page,down,up=[])=>{
    for(const k of up) await page.keyboard.up(k)
    for(const k of down) await page.keyboard.down(k)
  }
  const report={}
  const attempt=async(name,size,layout,flow)=>{
    const s=await open({layout,size,fast:true})
    try {
      await flow(s,s.page)
      report[name]=s.errors.length ? s.errors.join(' | ').slice(0,300) : 'ok'
    } catch(e) {
      report[name]=String(e.message).slice(0,300)
      console.error(name,e)
      await s.page.screenshot({path:dir+'/'+name+'-failure.jpg',quality:80}).catch(()=>{})
    } finally {
      await s.context.close()
    }
  }
  // A race in each layout: the grid, both driving, and seat 2 dropping back.
  for(const layout of layouts) await attempt('race-'+layout,sizes[0],layout,async(s,page)=>{
    await startRace(s)
    await s.frames(6)
    await shoot(s,'race-'+layout+'-start-SIZE')
    await keys(page,['w','ArrowUp'])
    await sleep(5000)
    await shoot(s,'race-'+layout+'-mid-SIZE')
    if(layout==='dynamic') {
      const merged=await page.waitForFunction(()=>{const b=window.sandurBench.split(); return b.state==='merged' && b.passes===1},null,{timeout:15000}).then(()=>true,()=>false)
      if(merged) await shoot(s,'race-dynamic-merged-SIZE')
      await keys(page,[],['ArrowUp'])
      const opening=await page.waitForFunction(()=>{const b=window.sandurBench.split(); return b.w>.12 && b.w<.88},null,{timeout:30000,polling:'raf'}).then(()=>true,()=>false)
      if(opening) await shoot(s,'race-dynamic-opening-SIZE')
      await page.waitForFunction(()=>window.sandurBench.split().w===1,null,{timeout:30000}).catch(()=>{})
      await shoot(s,'race-dynamic-split-SIZE')
    } else {
      await keys(page,[],['ArrowUp'])
      await sleep(2500)
      await shoot(s,'race-'+layout+'-pass-SIZE')
    }
    await keys(page,[],['w'])
  })
  // Karmageddon: One screen, then split screen in each layout; the cars drive apart.
  for(const view of ['shared',...layouts]) {
    const name=view==='shared' ? 'onescreen' : view
    await attempt('karma-'+name,sizes[0],view==='shared' ? 'side' : view,async(s,page)=>{
      await startArena(s,view==='shared' ? 'shared' : 'split')
      await s.frames(8)
      await shoot(s,'karma-'+name+'-start-SIZE')
      await keys(page,['w','ArrowDown'])
      await sleep(2500)
      await shoot(s,'karma-'+name+'-drive-SIZE')
      if(view==='dynamic') {
        const apart=await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.arena-divider')).getPropertyValue('--split-open'))>=1,null,{timeout:30000}).then(()=>true,()=>false)
        if(apart) await shoot(s,'karma-dynamic-split-SIZE')
        await keys(page,['ArrowUp','ArrowLeft'],['ArrowDown'])
        await sleep(1500)
        await shoot(s,'karma-dynamic-split2-SIZE')
      }
      await keys(page,[],['w','ArrowDown','ArrowUp','ArrowLeft'])
    })
  }
  // The arrival panel when the first seat finishes: both drive the whole race
  // in the small window (quicker), then both sizes are taken.
  const order=['side','dynamic','stack'].filter(l=>layouts.includes(l))
  for(const layout of order) await attempt('finish-'+layout,sizes[1],layout,async(s,page)=>{
    await startRace(s)
    await keys(page,['w','ArrowUp'])
    await page.waitForSelector('.split-hud-arrival:not([hidden])',{timeout:480000})
    await s.frames(40)
    await shoot(s,'race-'+layout+'-finish-SIZE')
    await keys(page,[],['w','ArrowUp'])
  })
  console.log('stills',JSON.stringify(report))
}

// Real clock, owner-Mac-like window (1512 x 982 at DPR 2, High): 20 s with
// both seats driving, then seat 1 alone; frame interval and CPU per state.
async function timings(dir) {
  const out={}
  // Dynamic also runs apart: seat 1 alone, so the frames are split ones.
  const runs=[...layouts.map(layout=>({layout,name:layout,apart:false})),
    ...layouts.includes('dynamic') ? [{layout:'dynamic',name:'dynamic-apart',apart:true}] : []]
  for(const {layout,name,apart} of runs) {
    const s=await open({layout,size:{width:1512,height:982},scale:2,fast:false,quality:'high'})
    const page=s.page
    try {
      await startRace(s)
      await page.evaluate(()=>{window.splitSample=()=>{const b=window.sandurBench.split(); return {state:b.live ? b.state : 'split',passes:b.passes,calls:b.calls}}})
      await page.keyboard.down('w')
      if(!apart) await page.keyboard.down('ArrowUp')
      await sleep(4000)
      await page.evaluate(()=>{window.splitFrames.length=0})
      await sleep(12000)
      await page.keyboard.up('ArrowUp')
      await sleep(8000)
      await page.keyboard.up('w')
      const log=await page.evaluate(()=>window.splitFrames)
      const groups={}
      for(const f of log) (groups[f.state+'/'+f.passes] ??= []).push(f)
      out[name]=Object.fromEntries(Object.entries(groups).map(([k,list])=>[k,{
        frames:list.length,
        intervalP50:+quantile(list.map(f=>f.interval),.5).toFixed(2),intervalP99:+quantile(list.map(f=>f.interval),.99).toFixed(2),
        cpuP50:+quantile(list.map(f=>f.cpu),.5).toFixed(2),cpuP99:+quantile(list.map(f=>f.cpu),.99).toFixed(2),
        calls:median(list.map(f=>f.calls)),
      }]))
      out[name].info=await page.evaluate(()=>window.sandurBench.info())
      console.log(name,JSON.stringify(out[name]))
    } finally {
      await s.context.close()
    }
  }
  if(dir) {
    await mkdir(dir,{recursive:true})
    await writeFile(dir+'/split-timing.json',JSON.stringify(out,null,1))
  }
}

try {
  if(mode==='stills') await stills(stillsDir)
  else if(mode==='timing') await timings(timingDir)
  else await check()
} finally {
  await browser.close()
  server.httpServer.close()
}
