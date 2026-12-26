// Exercise the real finish screens through the browser's standard Gamepad API.
// checkRenderer accelerates simulation time. The input guard uses real time.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { checkRenderer } from './check-renderer.mjs'
import { inHand, rowOf } from './menu-rows.mjs'

const variant = process.argv.includes('--portable') ? 'portable' : 'web'
const scratch = fileURLToPath(new URL('../.studio/valley/results/',import.meta.url))
await mkdir(scratch,{recursive:true})
const samples = {}
async function status(state,detail) {
  await writeFile(scratch+variant+'.json',JSON.stringify({state,detail,at:new Date(),samples},null,2)+'\n')
}

async function checkFinishMenu(page) {
  const failures = await page.locator('.overlay .menu button').evaluateAll(async buttons => {
    await document.fonts.ready
    if(!buttons.length) return ['missing menu']
    return buttons.filter(button => {
      const box = button.getBoundingClientRect()
      const label = button.querySelector('span').getBoundingClientRect()
      return box.top<0 || box.bottom>innerHeight || box.right>innerWidth ||
        label.top<box.top || label.bottom>box.bottom || label.right>box.right ||
        !button.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))
    }).map(b=>b.dataset.act)
  })
  assert.deepEqual(failures,[],`Finish menu at ${page.viewportSize().width}px`)
}

// A reduced-motion finish is a still frame. A resize clears its WebGL
// buffer, so expect one rendered frame, then no further draws until input.
async function checkFinishResize(page,size) {
  await page.evaluate(async()=>{
    const gl=document.querySelector('#scene canvas').getContext('webgl2')
    const frame=()=>new Promise(requestAnimationFrame)
    await frame()
    await frame()
    const probe=window.finishDraws={draws:0,frames:0,last:-1,painted:0}
    for(const method of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']) {
      const draw=gl[method]
      gl[method]=function(...args) {
        probe.draws++
        if(probe.last!==probe.frames) {probe.painted++;probe.last=probe.frames}
        return draw.apply(this,args)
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
    window.finishDraws.done=true
    return window.finishDraws
  })
  assert.equal(result.painted,1,'Expected one still repaint after resize: '+JSON.stringify(result))
  assert.ok(result.frames-result.last>=8,'Reduced motion should stay still after the repaint')
  console.log('Finish resize',size.width,result)
}

async function run({page,screen,click,action}) {
  await page.setViewportSize({width:800,height:480})
  await page.evaluate(() => localStorage.setItem('need-for-sandur.v1',
    JSON.stringify({motion:false,quality:'performance',assist:true})))
  await page.reload()
  await screen('home')
  await page.evaluate(() => {
    const pad = { id:'DualSense Wireless Controller', index:0, connected:true, mapping:'standard',
      axes:[0,0,0,0], buttons:Array.from({length:18},()=>({value:0,pressed:false,touched:false})) }
    function set(...indices) {
      pad.buttons.forEach((b,i) => {
        b.pressed = b.touched = indices.includes(i)
        b.value = Number(b.pressed)
      })
    }
    let probe
    const screen = () => document.body.dataset.screen
    const focus = () => document.activeElement?.dataset.act
    const fail = message => { probe.failure=message; probe.done=true; set() }
    // Press boost and throttle until the actual transition, including a held
    // sample on the scoreboard. Poll-based injection cannot miss a short tap
    // if Playwright is delayed while the scene is being rendered.
    const pattern = [[0,7],[],[0],[1],[9],[0]]
    const observer = new MutationObserver(() => {
      if (!probe || probe.done) return
      if (screen() !== probe.target) return fail('Unexpected screen '+screen())
      if (probe.start === undefined) {
        probe.start = performance.now()
        probe.heldAtFinish = pad.buttons[0].pressed && pad.buttons[7].pressed
      }
    })
    observer.observe(document.body,{attributes:true,attributeFilter:['data-screen']})
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:() => {
      if (probe && !probe.done) {
        if (probe.start === undefined) ++probe.drivingPolls
        else if (focus() !== probe.expected) fail('Unexpected focus '+focus()+' on '+screen())
        else {
          const elapsed = performance.now()-probe.start
          const buttons = pattern[probe.changes.length]
          if (buttons) {
            set(...buttons)
            probe.changes.push({buttons,ms:elapsed})
          } else if (elapsed >= 900) {
            // Keep the last early confirm held across the deadline. It must
            // never be replayed when the guard expires.
            set()
            probe.releasedAt=elapsed
            probe.done=true
          }
        }
      }
      return [pad]
    }})
    window.resultPad = {
      start(target,expected) {
        probe={target,expected,drivingPolls:0,changes:[],done:false}
        set(0,7)
      },
      get result() { return probe },
      async tap(index) {
        set(index)
        await new Promise(requestAnimationFrame)
        set()
        await new Promise(requestAnimationFrame)
      }
    }
  })
  const tap = index => page.evaluate(i=>window.resultPad.tap(i),index)
  const focus = () => page.evaluate(inHand)
  const shot = name => page.screenshot({path:scratch+variant+'-'+name+'.jpg',quality:90})
  const protectedResult = async (name,target,expected) => {
    await status('driving',name)
    await page.evaluate(([target,expected])=>window.resultPad.start(target,expected),[target,expected])
    // Each cup event now covers three full laps. The arena, drift and
    // one-lap handoff keep their original real-time guard.
    const timeout = name==='cup'?3*220000:220000
    await page.waitForFunction(()=>window.resultPad.result.done,null,{polling:100,timeout})
    const p = samples[name] = await page.evaluate(()=>window.resultPad.result)
    await shot(name)
    assert.ok(!p.failure,p.failure)
    assert.ok(p.drivingPolls>5 && p.heldAtFinish,name+' did not finish under sustained throttle and boost')
    assert.deepEqual(p.changes.map(x=>x.buttons),[[0,7],[],[0],[1],[9],[0]])
    assert.ok(p.changes.at(-1).ms<700,'Quick presses arrived too late to exercise the guard: '+JSON.stringify(p.changes))
    assert.ok(p.releasedAt>=900)
    await screen(target)
    assert.equal(await focus(),expected)
    assert.ok(await action(expected).isVisible())
    console.log(name,'held and rapid taps guarded, ms',p.changes.map(x=>Math.round(x.ms)))
  }

  await click('cup')
  await screen('cup')
  await click('cup-start')
  await screen('race')
  await protectedResult('cup','finish','cup-next')
  await checkFinishMenu(page)
  assert.equal(await page.locator('.cup-results h2').textContent(),'Round 1 of 3')
  assert.equal(await page.locator('.cup-results .standings strong').count(),12)
  const progress = await page.evaluate(()=>JSON.parse(localStorage.getItem('need-for-sandur.cup.v1')))
  assert.equal(progress.results.length,1)
  assert.equal(progress.retries,0)
  await tap(0)
  await screen('race')
  assert.equal(await page.locator('[data-farm]').textContent(),'Sæból')
  await tap(9)
  await screen('pause')
  await click('home')
  await screen('home')

  for (const [name,heading,summary] of [['arena','Karmageddon',/crates? smashed$/i],['drift','Drift',/\/10 gates/i]]) {
    await click('events')
    await screen('events')
    await click(name)
    await screen('activity')
    await click('play-field')
    await screen('field')
    await protectedResult(name,'field-finish','play-field')
    assert.equal(await page.locator('h2').textContent(),heading)
    assert.match(await page.locator('.field-summary').innerText(),summary)
    await tap(0)
    await screen('field')
    await tap(9)
    await screen('field-pause')
    await click('home')
    await screen('home')
  }

  await click('pass')
  await screen('map')
  await click('race')
  await screen('race')
  await protectedResult('handoff','finish','handoff')
  await checkFinishMenu(page)
  const time = await page.locator('.duel-results .standings strong').innerText()
  assert.match(time,/^\d+:\d{2}\.\d{3}$/)
  await tap(1)
  await page.locator('.abandon [data-act=keep]').waitFor()
  assert.equal(await focus(),'keep')
  assert.ok(await action('abandon').isVisible())
  await shot('leave-match')
  await tap(0)
  await page.locator('.duel-results [data-act=handoff]').waitFor()
  assert.equal(await page.locator('.duel-results .standings strong').innerText(),time)
  assert.equal(await focus(),'handoff')
  await tap(0)
  await screen('driver')
  assert.equal(await focus(),'driver-confirm')
  await tap(0)
  await screen('race')
  assert.equal(await page.locator('[data-position]').innerText(),'2')
  assert.ok((await page.locator('.duel-target').innerText()).includes(time))
  await tap(9)
  await screen('pause')
  await click('home')
  await page.locator(rowOf('keep')).first().waitFor()
  await tap(1)
  await action('resume').waitFor()
  await tap(0)
  await screen('race')
  assert.ok((await page.locator('.duel-target').innerText()).includes(time))
  console.log('Fresh confirms advanced cup, restarted Arena and Drift and handed off Player 1 time',time)

  // Quick races have four controls, including two labels that used to wrap
  // into one another in Icelandic on short, wide screens.
  for (const lang of ['is','en']) {
    await page.setViewportSize({width:720,height:390})
    await page.evaluate(lang=>{
      localStorage.setItem('sandur.language',lang)
      localStorage.setItem('need-for-sandur.v1',JSON.stringify({
        track:'hraun',light:'aurora',winter:true,assist:true,motion:false,quality:'low',
      }))
    },lang)
    await page.reload()
    await screen('home')
    await click('race')
    await screen('race')
    await page.keyboard.down('w')
    try {
      await page.waitForSelector('body[data-screen="finish"]',{timeout:220000})
    } finally {
      await page.keyboard.up('w')
    }
    assert.ok((await action('next').textContent()).startsWith(lang==='is'?'Næsta braut':'Next circuit'))
    assert.equal(await action('restart').textContent(),lang==='is'?'Reyna aftur':'Retry')
    for(const [width,height] of [[720,390],[640,360]]) {
      if(width!==page.viewportSize().width) await checkFinishResize(page,{width,height})
      await checkFinishMenu(page)
      await shot('quick-'+lang+'-'+width)
    }
  }
  console.log('Hraun finish controls fit at 720×390 and 640×360 in Icelandic and English')
}

await status('starting')
try {
  await checkRenderer('results',run,{uncapped:true})
  await status('passed')
} catch (error) {
  await status('failed',String(error))
  throw error
}
