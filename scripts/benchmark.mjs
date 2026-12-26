import { driveDescent } from './drive-descent.mjs'
import { countProgramLinks, ledgerVerdict, readProgramLinks } from './program-ledger.mjs'
import { tsImport } from 'tsx/esm/api'
import { _electron } from 'playwright-core'
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises'
import { resolve,join } from 'node:path'
import { tmpdir } from 'node:os'

const assist=process.argv.includes('--assist')
const winter=process.argv.includes('--winter')
const grid=process.argv.includes('--grid')
const tractors=process.argv.includes('--tractors')
const roadcars=process.argv.includes('--roadcars')
const fullLap=process.argv.includes('--lap')
const course=process.argv.find(a=>a.startsWith('--track='))?.slice(8)
// GPU measurement (bench mode, src/gpu-timer.ts): --pixels=<n> forces the
// drawing-buffer size, --ledger fails when a race compiles a shader program
// after its HUD appears, --uncapped lifts the frame-rate limit and vsync.
// QUALITY=high also runs in bench mode so the tier, MSAA and drawing size
// can be asserted. Only --gpu turns on the pass timers: on ANGLE Metal each
// span flushes a command buffer, which perturbs frame times, and its spans
// are overlapping wall intervals, not exclusive pass costs. On macOS take
// pass costs from A/B rows instead (sandurBench.freezeShadows, repeat(k)
// and --uncapped frame times).
const uncapped=process.argv.includes('--uncapped')
const gpu=process.argv.includes('--gpu')
const ledger=process.argv.includes('--ledger')
const pixelArg=process.argv.find(a=>a.startsWith('--pixels='))
const pixels=pixelArg===undefined ? undefined : Number(pixelArg.slice(9))
if(pixels!==undefined && !(Number.isFinite(pixels) && pixels>0)) throw Error('--pixels needs a positive pixel count')
// Time the last 100 m of the approach and the first 100 m beyond Áin
// from the same HUD progress as the ten course splits.
let crossing
if(fullLap && course==='road-624') {
  const {bridge,descentLength}=await tsImport('../src/descent.ts',import.meta.url)
  crossing=[(bridge-100)/descentLength,(bridge+100)/descentLength]
}
const defaults=[['brekka','aurora','cx30'],['airport','sunset','massey-max'],['saebol','day','volvo']]
// Exercise every 135, including the roof light in rain, wet gravel,
// the open driver's rig and the active wing. Use the normal player HUD.
const fleet=[
  ['brekka','day','massey','135 Heritage'],['astun','rain','massey-rally','135 Fjall'],
  ['hraun','sunset','massey-rod','135 Lowboy'],['vonarland','day','massey-super','135 Superstock'],
  ['airport','sunset','massey-max','135 Redline'],
]
// Compare wet gravel and wet pavement, then the runway, coast and valley
// circuits in the remaining skies. Check the precise garage label because
// Legacy and CX-3 are also prefixes of other cars in this set.
const roadFleet=[
  ['brekka','rain','cx30','Mazda CX-30'],
  ['vonarland','rain','volvo','Volvo 240 Estate'],
  ['airport','sunset','lancer','Mitsubishi Lancer'],
  ['saebol','day','legacy01','Subaru Legacy Wagon'],
  ['hraun','aurora','legacy03','Subaru Legacy'],
  ['astun','sunset','corolla','Toyota Corolla'],
  ['villingadalur','day','cx3','Mazda CX-3'],
]
if(roadcars && (tractors || grid || course!==undefined))
  throw Error('--roadcars runs seven fixed courses and cannot be combined with --tractors, --grid or --track')
if(tractors && (grid || course)) throw Error('--tractors runs five fixed courses')
// Keep the historical sample comparable, but also exercise the paved-road shader.
const courses=[...defaults,['road-624','sunset','cx30'],['vonarland','aurora','cx30'],['saebol-1','sunset','massey-max'],['villingadalur','sunset','massey'],['alfadalur','sunset','cx30'],
  ['hals','aurora','volvo'],['astun','day','cx30'],['hraun','sunset','massey-max']]
if(grid && (course || fullLap)) throw Error('--grid runs a fixed launch sequence without laps')
if(grid && ledger) throw Error('--ledger needs a driven run, not --grid')
const launches=[defaults[0],['airport','aurora','massey-max'],['hals','aurora','volvo'],['road-624','sunset','cx30']]
const runs=grid ? [...launches,...launches,...launches] : tractors ? fleet : roadcars ? roadFleet :
  course===undefined ? defaults : courses.filter(([id])=>id===course)
if(!runs.length) throw new Error('Choose '+courses.map(([id])=>'--track='+id).join(', '))
const circuits=fullLap && runs.some(([id])=>id!=='road-624')
  ? (await tsImport('../src/tracks.ts',import.meta.url)).racingTracks : []

// Collect actual consecutive display timestamps. A fresh user directory prevents
// round trips through persistent saves or disruption of existing records.
const scratch=await mkdtemp(join(tmpdir(),'sandur-profile-'))
const executablePath = process.platform==='darwin'
  ? resolve('release/need-for-sandur-darwin-arm64/need-for-sandur.app/Contents/MacOS/need-for-sandur')
  : resolve('release/need-for-sandur-win32-x64/need-for-sandur.exe')
const args=['--user-data-dir='+scratch,'--mute-audio']
if(uncapped) args.push('--disable-frame-rate-limit','--disable-gpu-vsync')
const dev=process.argv.includes('--local')
// Windows throttles a window that was never shown to 1 Hz, so time it visibly there.
const visible=process.platform==='win32'||process.argv.includes('--visible')||process.argv.includes('--full')
const env={...process.env,SANDUR_BACKGROUND_TEST:visible?'0':'1'}
const app=await _electron.launch(dev?{args:['.',...args],env}:{executablePath,args,env})
const test=process.argv[2]?.replace(/[^a-z0-9-]/gi,'')||'latest'
const quality=process.env.QUALITY || 'auto'
const bench=gpu || ledger || pixels!==undefined || quality==='high'
const errors=[]
const ledgerFailures=[]
const results=[]
try {
  const page=await app.firstWindow()
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,200))})
  page.setDefaultTimeout(30000)
  await page.waitForSelector('nav')
  await app.evaluate(({BrowserWindow},full)=>{
    const win=BrowserWindow.getAllWindows()[0]
    if(full) win.setFullScreen(true)
  },process.argv.includes('--full'))
  await page.waitForTimeout(900)
  for(const [track,sky,car,model] of runs){
    const light=process.argv.includes('--rain')?'rain':sky
    const trial=track==='road-624'
    const circuit=circuits.find(t=>t.id===track)
    // Háls goes straight to results at the first line crossing.
    const endsRace=fullLap && (trial || circuit.laps===1)
    // A throttle-only lap spends considerable time in the grass. Allow
    // a 9 m/s average plus a minute for launch on these longer circuits.
    const lapTimeout=!fullLap ? 0 : trial ? 460000 :
      60000+Math.ceil(circuit.length*1000/9)
    await page.evaluate(({data,bench,gpu,pixels})=>{
      sessionStorage.setItem('sandur.driver-ready','1')
      sessionStorage.setItem('sandur.arrived','1')
      if(bench) sessionStorage.setItem('sandur.bench','1')
      else sessionStorage.removeItem('sandur.bench')
      if(gpu) sessionStorage.setItem('sandur.bench.gpu','1')
      else sessionStorage.removeItem('sandur.bench.gpu')
      if(pixels) sessionStorage.setItem('sandur.bench.pixels',String(pixels))
      else sessionStorage.removeItem('sandur.bench.pixels')
      localStorage.setItem('need-for-sandur.v1',JSON.stringify(data))
    },{data:{track:trial?'brekka':track,trialLight:light,light,car,quality,winter,assist},bench,gpu,pixels})
    await page.reload()
    await page.waitForSelector('nav')
    await page.evaluate(()=>document.fonts.ready)
    if(tractors && !(await page.locator('.loadout').textContent()).includes(model)) {
      throw new Error('Garage did not load '+model)
    }
    if(roadcars) {
      const selected=(await page.locator('.loadout [data-act="garage"]').textContent()).trim()
      if(selected!==model) throw new Error('Expected '+model+' in the garage, got '+selected)
    }
    if(trial) {
      // Time trial sits under More modes (decision 4.1).
      await page.locator('[data-act="events"]').first().click()
      await page.locator('#ui [data-act="trial"]').click()
    }
    if(grid) {
      // Give the selected course the same time in the menu on each visit.
      // Both endpoints are in the page so driver transport time is excluded.
      const sample=await page.evaluate(async()=>{
        const frame=()=>new Promise(requestAnimationFrame)
        const start=performance.now()
        let previous, frames=0, max=0
        for(;;) {
          const t=await frame()
          if(previous!==undefined) {
            frames++
            max=Math.max(max,t-previous)
          }
          previous=t
          if(t-start>=1400) break
        }
        const launch=performance.now()
        document.querySelector('[data-act=race]').click()
        // A mode with a second local seat asks for the player count first.
        document.querySelector('body[data-screen=players] [data-act=players-1]')?.click()
        while(document.body.dataset.screen!=='race') {
          if(performance.now()-launch>15000) throw Error('No HUD after launch')
          await frame()
        }
        const clickToHud=Math.round(performance.now()-launch)
        const gl=document.querySelector('#scene canvas').getContext('webgl2')
        if(gl.getError()!==gl.NO_ERROR) throw Error('WebGL failed at launch')
        return {clickToHud,menuFrames:frames,maxMenuMs:+max.toFixed(1),size:[gl.drawingBufferWidth,gl.drawingBufferHeight]}
      })
      results.push({track,light,car,quality,winter,assist,...sample})
      console.log(track,sample.clickToHud,'ms to HUD, longest menu frame',sample.maxMenuMs,'ms')
      await page.keyboard.press('Escape')
      await page.waitForSelector('body[data-screen=pause]')
      await page.click('[data-act=home]')
      continue
    }
    if(process.env.DRAWS) await page.evaluate(()=>{
      globalThis.draws=[0,0]
      const gl=WebGL2RenderingContext.prototype
      for(const method of ['drawElements','drawElementsInstanced','drawArrays','drawArraysInstanced']) {
        const orig=gl[method]
        gl[method]=function(...args) {
          globalThis.draws[0]++
          globalThis.draws[1]+=(method.includes('Elements')?args[1]:args[2])*(method.endsWith('Instanced')?args.at(-1):1)/3
          return orig.apply(this,args)
        }
      }
    })
    if(ledger) await page.evaluate(countProgramLinks)
    await page.evaluate(()=>{
      document.addEventListener('click',()=>performance.mark('click'),{once:true})
      const watcher=new MutationObserver(()=>{
        if(document.body.dataset.screen==='race') {
          performance.mark('loaded')
          watcher.disconnect()
        }
      })
      watcher.observe(document.body,{attributes:true,attributeFilter:['data-screen']})
    })
    console.log('Loading',track)
    const start=performance.now()
    await page.locator('[data-act="race"]').click()
    if(await page.evaluate(()=>document.body.dataset.screen==='players'))await page.locator('[data-act="players-1"]').click()
    await page.waitForSelector('.race-hud')
    // --ledger also counts every program link in the page from the HUD on.
    const linksAtHud=ledger ? await page.evaluate(readProgramLinks) : undefined
    const boot=await page.evaluate(()=>{
      const entry=name=>performance.getEntriesByName(name).at(-1)?.startTime
      return {clickToHud:Math.round(entry('loaded')-entry('click')),stages:performance.getEntriesByType('measure').filter(x=>x.name.startsWith('sandur')).map(x=>[x.name, Math.round(x.duration)])}
    })
    console.log('Loaded',{automationMs:Math.round(performance.now()-start),boot})
    if((await page.locator('[data-assist]').count())!==Number(assist))throw Error('Assist mode mismatch')
    if(bench) {
      const info=await page.evaluate(()=>globalThis.sandurBench?.info())
      if(!info) throw Error('Bench mode is on but the game published no sandurBench hook')
      if(quality==='high') {
        if(info.shader!=='high') throw Error('QUALITY=high ran shader detail '+info.shader)
        if(info.samples!==8) throw Error('QUALITY=high ran '+info.samples+'x MSAA, not 8x')
      }
      if(pixels && Math.abs(info.width*info.height/pixels-1)>.02)
        throw Error('Drawing buffer '+info.width+'×'+info.height+' is not within 2 % of '+pixels+' pixels')
      if(gpu && !info.timer) console.log('EXT_disjoint_timer_query_webgl2 is unavailable; GPU spans will be empty')
    }
    if(trial) await driveDescent(page)
    else {
      await page.keyboard.down('w')
      await page.keyboard.down('Shift')
    }
    const result=await page.evaluate(async ({seconds,fullLap,endsRace,crossing,lapTimeout,gpu})=>{
      // The ledger counts programs from the moment the race HUD is up.
      const bench=globalThis.sandurBench
      const programsAtGo=bench?.programs()
      bench?.reset()
      const gl=document.querySelector('#scene canvas').getContext('webgl2')
      const debug=gl.getExtension('WEBGL_debug_renderer_info')
      const renderer=debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'Unknown'
      // Only count full-size exposure copies during the timed section.
      // Dashboard and calibration screens never use this API.
      const copy=gl.copyTexSubImage2D
      let exposures=0
      gl.copyTexSubImage2D=function(target,level,tx,ty,x,y,w,h){
        if(w===gl.drawingBufferWidth && h===gl.drawingBufferHeight)exposures++
        return copy.call(gl,target,level,tx,ty,x,y,w,h)
      }
      const ms=[],resolutions=[],counts=[]
      const trail=document.querySelector('[data-trail]')
      const lap=document.querySelector('[data-lap]')
      const splits=[],bounds=[]
      let first,prev
      // A single observer and watchdog avoid retaining a promise per frame
      // over a whole lap. Record the HUD's course progress without a readback.
      await new Promise((resolve,reject)=>{
        const guard=setTimeout(()=>reject(new Error(fullLap?'First lap did not complete':'Frame clock stalled')),
          fullLap?lapTimeout:seconds*1000+12000)
        function sample(t){
          if(endsRace && document.body.dataset.screen==='finish') {
            clearTimeout(guard)
            return resolve()
          }
          if(document.body.dataset.screen!=='race') {
            clearTimeout(guard)
            return reject(new Error('Paused. Keep the game window in focus during benchmarking.'))
          }
          first??=t
          if(prev!==undefined) ms.push(Math.round((t-prev)*100)/100)
          prev=t
          const size=gl.drawingBufferWidth+'×'+gl.drawingBufferHeight
          if(size!==resolutions.at(-1)) resolutions.push(size)
          if(globalThis.draws){
            counts.push(globalThis.draws)
            globalThis.draws=[0,0]
          }
          if(fullLap && splits.length<9) {
            const progress=parseFloat(trail.getAttribute('stroke-dasharray'))
            if(progress>=(splits.length+1)/10) splits.push(ms.length)
            if(crossing && bounds.length<2 && progress>=crossing[bounds.length]) bounds.push(ms.length)
          }
          if(fullLap ? !endsRace && Number(lap.textContent)>1 : t-first>=seconds*1000) {
            clearTimeout(guard)
            return resolve()
          }
          requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
      })
      gl.copyTexSubImage2D=copy
      if(fullLap && splits.length!==9) throw new Error('Missing distance splits in lap sample')
      let bridgeTiming
      if(crossing) {
        if(bounds.length!==2 || bounds[0]>=bounds[1]) throw Error('Missing 624 crossing')
        const frames=ms.slice(...bounds).sort((a,b)=>a-b)
        bridgeTiming={bounds,frames:frames.length,p99:frames[Math.floor(frames.length*.99)],max:frames.at(-1)}
      }
      const byTime=[...ms].sort((a,b)=>a-b)
      const p=q=>byTime[Math.floor(byTime.length*q)]
      const avg=arr=>Math.round(arr.reduce((n,t)=>n+t,0)/arr.length)
      return {renderer,resolutions,bridgeTiming,frames:ms.length,exposures,fps:+(ms.length*1000/(prev-first)).toFixed(1),
        p50:p(.5),p95:p(.95),p99:p(.99),max:byTime.at(-1),over20:ms.filter(t=>t>20).length,
        over34:ms.filter(t=>t>34).length,over50:ms.filter(t=>t>50).length,
        draws:avg(counts.map(r=>r[0])),triangles:avg(counts.map(r=>r[1])),
        speed:document.querySelector('[data-speed]')?.textContent,screen:document.body.dataset.screen,
        lapSplits:fullLap?splits:undefined,stageTime:document.querySelector('.overlay .time')?.firstChild?.textContent,
        ...(bench && {programs:{go:programsAtGo,end:bench.programs()},info:bench.info()}),
        ...(bench && gpu && {gpu:bench.gpu()}),ms}
    },{seconds:Number(process.env.SECONDS_PER_TRACK||14),fullLap,endsRace,crossing,lapTimeout,gpu})
    await page.keyboard.up('Shift')
    await page.keyboard.up('w')
    if(ledger) result.links={hud:linksAtHud,end:await page.evaluate(readProgramLinks)}
    const {ms,...summary}=result
    console.log(JSON.stringify({track,light,quality,winter,assist,boot,...summary}))
    results.push({track,light,car,quality,winter,assist,boot,...(uncapped && {uncapped}),...(pixels && {pixels}),...result})
    if(ledger && result.programs.go!==result.programs.end)
      ledgerFailures.push(track+' '+light+': '+result.programs.go+' programs at GO, '+result.programs.end+' at the end')
    const late=ledger && ledgerVerdict(result.links.hud,result.links.end)
    if(late) ledgerFailures.push(track+' '+light+': '+late)
    await mkdir('.studio',{recursive:true})
    await writeFile('.studio/'+test+'.json',JSON.stringify({results,errors},null,2))
    if(endsRace) {
      if(!result.stageTime)throw new Error('Missing race result')
      await page.screenshot({path:'.studio/'+test+'-finish.jpg',quality:95})
    } else if(result.screen!=='race') throw new Error('Run interrupted')
    const retry=await page.evaluate(async()=>{
      const speed=document.querySelector('[data-speed]')
      if(document.body.dataset.screen==='race') document.querySelector('[data-act="pause"]').click()
      const start=performance.now()
      document.querySelector('[data-act="restart"], #shore [data-row="restart"]').click()
      while (speed.isConnected && performance.now()-start<3000) await new Promise(r=>requestAnimationFrame(r))
      if(speed.isConnected) throw new Error('No restart')
      await new Promise(r=>requestAnimationFrame(r))
      return Math.round(performance.now()-start)
    })
    results.at(-1).retryMs=retry
    console.log('Retry ms',retry)
  }
}finally{
  await app.close()
  await rm(scratch,{recursive:true,force:true})
  await mkdir('.studio',{recursive:true})
  await writeFile('.studio/'+test+'.json',JSON.stringify({results,errors},null,2))
  if(errors.length)throw new Error(errors.join('\n'))
}
if(ledgerFailures.length) {
  console.error('Shader programs compiled during the race:\n'+ledgerFailures.join('\n'))
  process.exitCode=1
}
