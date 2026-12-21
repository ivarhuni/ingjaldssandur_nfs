// Exercise the shipped menu, controls, vehicles and weather renderer. Only the
// browser WebGL API is observed. --before records the historical dry bug in a
// separate folder and requires zero field drops. Normal runs require real rain.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { checkRenderer } from './check-renderer.mjs'

const before = process.argv.includes('--before')
const variant = (process.argv.includes('--portable') ? 'portable' : 'web') + (before ? '-before' : '')
const folder = 'squall-field-rain/' + variant
const checks = {}
await mkdir('.studio/'+folder+'/shots',{recursive:true})
const save = (state,detail) => writeFile('.studio/'+folder+'/checks.json',
  JSON.stringify({variant,state,detail,checks},null,2)+'\n')

async function run({page,click,screen,action,key,shot,profile}) {
  await page.addInitScript(() => {
    const proto = WebGL2RenderingContext.prototype
    for (const method of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']) {
      const draw = proto[method]
      proto[method] = function(...args) {
        const probe = window.rainProbe
        if (probe?.gl === this) {
          ++probe.draws
          // Observe all three particle tiers and the reduced-motion and
          // legacy Performance counts, including unexpected tiers on dry runs.
          if (method === 'drawElementsInstanced' && args[1] === 6 && [7168,5376,3584,1792,1280,640].includes(args[4]))
            probe.drops.push(args[4])
        }
        return draw.apply(this,args)
      }
    }
  })
  await page.reload()
  await screen('home')
  await page.evaluate(()=>document.fonts.ready)
  assert.equal(page.viewportSize().width,1280)

  async function check(name,population,{paused=false,photo=true}={}) {
    const expected = before ? 0 : population
    const result = checks[name] = await page.evaluate(async () => {
      const frame = () => new Promise(requestAnimationFrame)
      const gl = document.querySelector('#scene canvas').getContext('webgl2')
      const frames = []
      await frame()
      await frame()
      for (let i=0; i<6; ++i) {
        const probe = window.rainProbe = {gl,draws:0,drops:[]}
        await frame()
        frames.push({draws:probe.draws,drops:probe.drops})
      }
      window.rainProbe = null
      return {frames,error:gl.getError(),screen:document.body.dataset.screen,
        rig:document.querySelector('[data-rig]')?.textContent,
        speed:document.querySelector('[data-speed],[data-ring=speed]')?.textContent}
    })
    if (photo) await shot('shots/'+name)
    await save('checking',name)
    assert.equal(result.error,0,name+' WebGL error')
    assert.equal(result.screen,paused?'field-pause':'field')
    for (const frame of result.frames) {
      if (!paused) assert.ok(frame.draws>0,name+' missing scene draw')
      assert.deepEqual(frame.drops,expected?[expected]:[],name+' drops per frame')
    }
    console.log(name,expected,'drops per frame',result.rig??'',result.speed??'')
  }

  async function enter(mode,sky,beach=false) {
    // Free roam is on home; the other field modes sit under More modes.
    if (mode!=='roam') {
      await click('events')
      await screen('events')
    }
    await click(mode)
    await screen('activity')
    if (beach) {
      if (!(await action('venue').textContent()).includes('Fjaran')) await click('venue')
      assert.match(await action('venue').textContent(),/Fjaran/)
    }
    const light = action('light')
    for (let i=0; i<4 && !(await light.evaluate((el,s)=>el.classList.contains('sky-'+s),sky)); ++i)
      await light.locator('[data-delta="-1"]').click()
    assert.ok(await light.evaluate((el,s)=>el.classList.contains('sky-'+s),sky),mode+' '+sky)
    await click('play-field')
    await screen('field')
  }
  const pause = async () => { await key('Escape'); await screen('field-pause') }
  async function leave() {
    await pause()
    await click('home')
    await screen('home')
  }
  async function swap(delta,car) {
    await leave()
    await click('garage')
    await screen('garage')
    const step = () => action('car').locator('[data-delta="'+delta+'"]').click()
    if(before) {
      // Older builds may have the motorcycle between the Mazda and Redline.
      await step()
      if((await profile()).car==='motorbike') await step()
    } else {
      const between = ['toggi','lundi','motorbike']
      if(delta>0) between.reverse()
      for(const id of between) {
        await step()
        assert.equal((await profile()).car,id)
      }
      await step()
    }
    assert.equal((await profile()).car,car)
    await click('back')
    await screen('home')
    await enter('roam','rain')
  }
  async function drive(name,n) {
    await page.keyboard.down('w')
    try {
      await page.waitForFunction(()=>Number(document.querySelector('[data-speed],[data-ring=speed]')?.textContent)>24)
      await check(name,n)
    } finally { await page.keyboard.up('w') }
  }

  async function wetEvents(drops,suffix='') {
    await enter('roam','rain')
    await page.waitForFunction(()=>document.querySelector('[data-rig]')?.textContent==='CX-30')
    await check('roam-mazda'+suffix,drops)
    await swap(-1,'massey-max')
    await check('roam-tractor'+suffix,drops)
    await pause()
    await check('roam-pause'+suffix,0,{paused:true,photo:false})
    await click('field-resume')
    await screen('field')
    assert.equal(await page.locator('[data-rig]').textContent(),'135 Redline')
    await check('roam-resume'+suffix,drops,{photo:false})
    await swap(1,'cx30')
    await drive('roam-drive'+suffix,drops)
    await leave()

    await enter('drift','rain',true)
    await drive('drift-fjaran'+suffix,drops)
    await leave()

    await enter('arena','rain')
    await drive('arena'+suffix,drops)
    await leave()
  }

  // A fresh profile starts on High. The historical dry build used by
  // --before predates the Graphics page, so keep its original single pass.
  await wetEvents(7168)
  if (!before) for (const [current,next,drops] of [['high','medium',5376],['medium','low',3584]]) {
    await click('settings')
    await click('quality')
    await screen('graphics')
    assert.equal(await page.locator('[data-tier].chosen').getAttribute('data-tier'),current)
    await page.locator('[data-tier="'+next+'"]').click()
    assert.equal((await profile()).quality,next)
    await click('back')
    await click('back')
    await screen('home')
    await wetEvents(drops,'-'+next)
  }

  await click('settings')
  await screen('settings')
  await click('motion')
  assert.equal((await profile()).motion,false)
  await click('back')
  await screen('home')
  await enter('arena','rain')
  await drive('arena-reduced',1280)
  await leave()

  await enter('arena','day')
  await drive('arena-clear',0)
  await leave()
  await enter('roam','day')
  await check('roam-clear',0)
  await leave()
}

await save('starting')
try {
  await checkRenderer(folder,run)
  await save(before?'baseline':'passed')
} catch (error) {
  await save('failed',String(error))
  throw error
}
