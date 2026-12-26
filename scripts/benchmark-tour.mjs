// node scripts/benchmark-tour.mjs [label] [loops] [--auto] [--reverse] [--programs]
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron } from 'playwright-core'
import { rowOf } from './menu-rows.mjs'

const [label='latest', count='4'] = process.argv.slice(2)
const loops = Number(count)
const reverse = process.argv.includes('--reverse')
const programs = process.argv.includes('--programs')
assert.match(label, /^[a-z0-9-]+$/i)
assert.ok(Number.isInteger(loops) && loops >= 2, 'Use at least two loops')
const out = resolve('.studio/tour-bench', label)
const executablePath = process.platform === 'darwin'
  ? resolve('release/need-for-sandur-darwin-arm64/need-for-sandur.app/Contents/MacOS/need-for-sandur')
  : resolve('release/need-for-sandur-win32-x64/need-for-sandur.exe')
const stops = ['Brekka', 'Þorsteinshornið', 'Áin', 'Sæbólsvík']
const errors = [], samples = [], memory = []
const report = { platform:process.platform, loops, reverse, programs, samples, memory, errors }
await mkdir(out, {recursive:true})
const scratch = await mkdtemp(join(tmpdir(), 'sandur-tour-'))
let app
try {
  app = await _electron.launch({executablePath, args:['--user-data-dir='+scratch, '--mute-audio'],
    // Windows throttles a window that was never shown to 1 Hz, so time it visibly there.
    env:{...process.env, SANDUR_BACKGROUND_TEST:process.platform==='win32'?'0':'1'}})
  const page = await app.firstWindow()
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if(m.type()==='error') errors.push(m.text().slice(0,300)) })
  const click = async id => {
    // Valley tour sits under More modes (decision 4.1).
    if (id === 'tour' && await page.evaluate(() => document.body.dataset.screen === 'home')) await page.locator('[data-act="events"]').first().click()
    await page.locator(rowOf(id)).first().click()
  }
  const screen = id => page.waitForSelector('body[data-screen="'+id+'"]')
  const press = key => page.keyboard.press(key)
  const at = i => page.waitForFunction(name => document.querySelector('.tour-frame h2')?.textContent === name &&
    document.querySelector('.tour-veil')?.style.opacity === '0', stops[i])
  const snapshot = async phase => memory.push({phase, ...await app.evaluate(({app}) => {
    const processes = app.getAppMetrics()
    const mib = kind => Math.round(processes.filter(m=>m.type===kind).reduce((s,m)=>s+m.memory.workingSetSize,0)/1024)
    return { rendererMiB:mib('Tab'), gpuProcessMiB:mib('GPU') }
  })})

  await screen('home')
  // The linked drive measures the transition into the race, not first-run setup.
  await page.evaluate(()=>{sessionStorage.setItem('sandur.driver-ready','1');sessionStorage.setItem('sandur.arrived','1')})
  await page.reload()
  await screen('home')
  await page.emulateMedia({reducedMotion:'reduce'}) // Hold the initial view just like subsequent manual stops.
  await page.evaluate(() => document.fonts.ready)
  await click('tour')
  await at(0)
  report.display = await page.evaluate(() => {
    const gl = document.querySelector('#scene canvas').getContext('webgl2')
    const debug = gl.getExtension('WEBGL_debug_renderer_info')
    return {renderer:debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL), width:gl.drawingBufferWidth, height:gl.drawingBufferHeight}
  })
  await snapshot('initial')

  // Instrument only the manual switches and linked race in this page. Count
  // existing diagnostic reads without introducing a new synchronisation point.
  if (programs) await page.evaluate(() => {
    const gl = document.querySelector('#scene canvas').getContext('webgl2')
    const link = gl.linkProgram.bind(gl)
    const info = gl.getProgramInfoLog.bind(gl)
    const counts = {links:0, reads:0, readMs:0}
    gl.linkProgram = program => {
      counts.links++
      return link(program)
    }
    gl.getProgramInfoLog = program => {
      const started = performance.now()
      const result = info(program)
      counts.readMs += performance.now()-started
      counts.reads++
      return result
    }
    window.takeProgramCounts = () => {
      const snapshot = {...counts, readMs:+counts.readMs.toFixed(1)}
      counts.readMs = counts.links = counts.reads = 0
      return snapshot
    }
  })

  // Start on the browser input event. Once the new view is drawn and uncovered,
  // poll its GPU fence on later frames. No readback or synchronous wait.
  async function measure(key, stop) {
    await page.evaluate(({key,stop}) => {
      const gl = document.querySelector('#scene canvas').getContext('webgl2')
      const ready = () => key ? document.querySelector('.tour-frame h2')?.textContent === stop &&
        document.querySelector('.tour-veil')?.style.opacity === '0' : document.body.dataset.screen === 'race'
      let start, previous, fence, submitMs, frameMs, largestGapMs=0, tail=2
      const round = n => Math.round(n*10)/10
      window.takeProgramCounts?.()
      window.tourSample = null
      window.addEventListener(key?'keydown':'click', () => { start=performance.now() }, {capture:true, once:true})
      function sample(t) {
        if(start !== undefined) {
          if(previous !== undefined) largestGapMs=Math.max(largestGapMs,t-previous)
          if(frameMs !== undefined) {
            if(!--tail) {
              window.tourSample={submitMs,frameMs,largestGapMs:round(largestGapMs),error:gl.getError()}
              if (window.takeProgramCounts) window.tourSample.programs = window.takeProgramCounts()
              return
            }
          } else if(fence) {
            const state = gl.clientWaitSync(fence,0,0)
            if(state===gl.WAIT_FAILED) throw Error('GPU fence failed')
            if(state!==gl.TIMEOUT_EXPIRED) {
              frameMs=round(performance.now()-start)
              gl.deleteSync(fence)
            }
          } else if(ready()) {
            submitMs=round(performance.now()-start)
            fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
            gl.flush()
          }
        }
        previous=t
        requestAnimationFrame(sample)
      }
      return new Promise(resolve => requestAnimationFrame(t => { sample(t); resolve() }))
    }, {key,stop})
    if(key) await press(key)
    else await click('tour-race')
    await page.waitForFunction(() => window.tourSample)
    const result = await page.evaluate(() => window.tourSample)
    assert.equal(result.error,0)
    return result
  }
  for(let loop=1; loop<=loops; loop++) {
    const forward = (loop%2 === 1) !== reverse
    const key = forward ? 'ArrowRight' : 'ArrowLeft'
    for(const i of forward ? [1,2,3,0] : [3,2,1,0]) {
      const sample = {loop,key,stop:stops[i], ...await measure(key,stops[i])}
      samples.push(sample)
      console.log(loop,key,sample.stop,sample.frameMs,'ms, largest gap',sample.largestGapMs)
      if(programs) console.log('Program diagnostics',sample.programs)
    }
    await snapshot('loop-'+loop)
  }
  function stats(rows) {
    const values = rows.map(s=>s.frameMs).sort((a,b)=>a-b)
    const mid = Math.floor(values.length/2)
    const median = (values[mid]+values[values.length-1-mid])/2
    return {medianMs:+median.toFixed(1), worstMs:values.at(-1), largestGapMs:Math.max(...rows.map(s=>s.largestGapMs))}
  }
  report.summary = {all:stats(samples), ...Object.fromEntries(stops.map(name=>[name,stats(samples.filter(s=>s.stop===name))]))}
  console.table(report.summary)

  // Isolate screenshot readbacks and the linked race from the manual stop loop.
  for(let i=0; i<stops.length; i++) {
    if(i) await press('ArrowRight')
    await at(i)
    await page.screenshot({path:join(out,'stop-'+(i+1)+'.jpg'),quality:95})
  }
  report.race = await measure(null)
  assert.equal(await page.locator('[data-farm]').textContent(),'Sæból')
  await press('Escape')
  await screen('pause')
  await click('home')
  await screen('home')
  await snapshot('home')
  if(process.argv.includes('--auto')) {
    // Reload, then sample through the first loop, including both sides
    // of every fade. A stall can land one callback after the title change.
    await page.emulateMedia({reducedMotion:'no-preference'})
    await page.reload()
    await screen('home')
    await click('tour')
    await page.waitForFunction(() => document.querySelector('.tour-frame h2')?.textContent==='Brekka')
    assert.equal(await page.locator('[data-act=tour-play]').getAttribute('aria-label'),'Pause tour')
    report.automatic = await page.evaluate(() => new Promise((resolve,reject) => {
      const timer=setTimeout(()=>reject(Error('Tour did not wrap')),65000)
      const title=document.querySelector('.tour-frame h2'), veil=document.querySelector('.tour-veil')
      const times=[], cuts=[]
      let previous, current=title.textContent, tail=0
      function frame(t) {
        if(current!==title.textContent) {
          current=title.textContent
          cuts.push({stop:current, index:times.length})
        }
        if(previous !== undefined) times.push({ms:+(t-previous).toFixed(2), clear:veil.style.opacity==='0'})
        previous=t
        if(cuts.length<4 || ++tail<10) return requestAnimationFrame(frame)
        clearTimeout(timer)
        const transition = cuts.map(({stop,index})=>({stop,
          maxMs:Math.max(...times.slice(index-4,index+6).map(s=>s.ms))}))
        const clear=times.filter(s=>s.clear).map(s=>s.ms).sort((a,b)=>a-b)
        resolve({transition, clearFrames:clear.length, clearP99:clear[Math.floor(clear.length*.99)],
          maxClear:clear.at(-1), maxAll:Math.max(...times.map(s=>s.ms))})
      }
      requestAnimationFrame(frame)
    }))
    assert.deepEqual(report.automatic.transition.map(t=>t.stop), [...stops.slice(1),stops[0]])
    console.log('Automatic loop',report.automatic)
  }
  assert.deepEqual(errors,[])
  console.log('Linked Sæból race and return passed', report.race, out)
} catch(error) {
  errors.push(error.message)
  throw error
} finally {
  await app?.close()
  await rm(scratch,{recursive:true,force:true})
  await writeFile(join(out,'results.json'),JSON.stringify(report,null,2)+'\n')
}
