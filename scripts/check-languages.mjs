import {testBrowser} from './test-browser.mjs'
// Exercise the actual first launch with no language fixture in an offline profile.
import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const out='.studio/languages'
await mkdir(out,{recursive:true})
const browser=await chromium.launch(testBrowser(['--enable-unsafe-swiftshader','--mute-audio']))
try {
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  await page.context().setOffline(true)
  const url=pathToFileURL('release/need-for-sandur.html').href
  const failures=[]
  page.on('pageerror',e=>failures.push(e.message))
  page.on('console',m=>{if(m.type()==='error') failures.push(m.text().slice(0,200))})
  page.setDefaultTimeout(12000)
  const act=name=>page.locator('[data-act="'+name+'"]').first()
  const click=async name=>{
    await act(name).click()
    // A mode with a second local seat asks for the player count first.
    if(['cup','race','map','story'].includes(name) && await page.evaluate(()=>document.body.dataset.screen==='players'))
      await act('players-1').click()
  }
  const screen=id=>page.waitForSelector('body[data-screen="'+id+'"]')
  const back=async()=>{
    await page.keyboard.press('Escape');await page.waitForTimeout(100)
    // Back from a mode's settings returns to its player-count step first.
    await page.waitForFunction(()=>document.body.dataset.screen!=='players' || document.activeElement?.dataset.act?.startsWith('players-'),null,{timeout:2000}).catch(()=>{})
    if(await page.evaluate(()=>document.body.dataset.screen==='players')){await page.keyboard.press('Escape');await page.waitForTimeout(100)}
  }
  await page.goto(url)
  await screen('home')
  for(const locale of ['is','en']) {
    const is=locale==='is'
    await page.waitForSelector('html[lang="'+locale+'"] body[data-screen="home"]')
    await page.evaluate(()=>document.fonts.ready)
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.act),'cup')
    assert.equal(await act('settings').textContent(),is?'Stillingar':'Settings')
    const examine=async name=>{
      await page.evaluate(async()=>{await document.fonts.ready;await Promise.allSettled(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished))})
      const viewport=page.viewportSize()
      const id=locale+'-'+viewport.width+'-'+name
      const problems=await page.evaluate(()=>{
        const issues=[]
        const body=document.body.innerText
        if(/undefined|NaN|\$\{/.test(body)) issues.push('invalid text')
        const buttons=[...document.querySelectorAll('#ui button[data-act]')].filter(b=>b.offsetWidth)
        for(const el of buttons) {
          const r=el.getBoundingClientRect()
          if(r.x<-.6||r.right>innerWidth+.6||r.y<-.6||r.bottom>innerHeight+.6||
            !el.contains(document.elementFromPoint(r.x+r.width*.5,r.y+r.height*.5))) issues.push('occluded '+el.dataset.act)
          // Ignore the decorative skewed action background. Measure actual text.
          for(const child of el.querySelectorAll('span,strong')) {
            // Compact layouts deliberately collapse text beside the driver portrait.
            if(!child.getClientRects().length)continue
            const box=child.getBoundingClientRect()
            if(box.x<r.x-2||box.right>r.right+2||box.height>r.height+2)
              issues.push('overflow '+el.dataset.act+' '+child.innerText)
          }
          if(!el.matches('.action') && el.scrollWidth>el.clientWidth+3) issues.push('wide '+el.dataset.act)
        }
        for(const row of document.querySelectorAll('.side-panel .adjust,.side-panel .record')) {
          const r=row.getBoundingClientRect()
          for (const child of row.children) {
            const b=child.getBoundingClientRect()
            if(b.height>r.height+2) issues.push('short row '+row.textContent.trim())
          }
        }
        return issues
      })
      if(problems.length) failures.push([id,problems])
      if(is||problems.length||viewport.width===1280)
        await page.screenshot({path:out+'/'+id+'.jpg',quality:90})
    }
    for(const [width,height] of [[1280,800],[900,560],[720,390],[390,844]]) {
      await page.setViewportSize({width,height})
      await examine('home')
      for(const id of ['cup','map','trial','pass','settings','garage','driver']) {
        await click(id)
        await screen(id==='pass'?'map':id)
        await examine(id)
        if(width===1280 && (id==='map'||id==='trial')) {
          const assist=act('assist')
          await assist.focus()
          await page.locator('.map-space canvas').click({position:{x:12,y:12}})
          assert.ok(await assist.evaluate(el=>el===document.activeElement),id+' canvas stole focus')
          await page.locator('.side-panel .specs').click()
          assert.ok(await assist.evaluate(el=>el===document.activeElement),id+' panel stole focus')
          await page.keyboard.press('Enter')
          await screen(id)
          await page.keyboard.press('Enter')
        }
        if(id==='driver') {
          assert.equal(await page.locator('#driver-heading').textContent(),is?'Veldu ökumann':'Choose driver')
          assert.equal(await act('driver-write').locator('span').textContent(),is?'Breyta númeri':'Edit plate')
          assert.equal(await page.locator('[data-portrait]').count(),15)
        }
        if(id==='garage'){
          await act('rim').focus()
          assert.equal(await page.locator('[data-fit="rim"][aria-pressed="true"]').count(),1)
          await examine('parts')
        }
        await back()
        await screen('home')
      }
      await click('events')
      await examine('events')
      for(const id of ['drift','roam','arena']) {
        await click(id)
        await examine(id)
        if(id==='drift') {
          assert.ok((await act('venue').textContent()).includes('Flugstöðin Ingjaldssandi'))
          await click('venue')
          assert.ok((await act('venue').textContent()).includes('Fjaran'))
          await click('venue')
        }
        await back()
        await screen('events')
      }
      await back()
      await screen('home')
    }
    await page.setViewportSize({width:1280,height:800})
    // Unsaved cup round choices survive the reload that changes language.
    const roundOne=async()=>(await act('round-1').locator('strong').innerText()).trim()
    await click('cup')
    await screen('cup')
    const before=await roundOne()
    await act('round-1').locator('[data-delta="1"]').click()
    const custom=await roundOne()
    assert.notEqual(custom,before)
    await back()
    await screen('home')
    await click('mute')
    await page.waitForFunction(()=>document.activeElement?.dataset.act==='mute')
    if(is) {
      await page.keyboard.press('ArrowLeft')
      await page.waitForFunction(()=>document.activeElement?.dataset.act==='language')
      await Promise.all([page.waitForEvent('load'), page.keyboard.press('Enter')])
    } else {
      await click('settings')
      await Promise.all([page.waitForEvent('load'), click('language')])
    }
    await screen('home')
    assert.equal(await page.locator('html').getAttribute('lang'),is?'en':'is')
    assert.equal(await act('mute').getAttribute('aria-label'),is?'Enable sound':'Kveikja á hljóði')
    await click('cup')
    await screen('cup')
    assert.equal(await roundOne(),custom,'Round 1 should keep '+custom+' after the language switch')
    await back()
    await screen('home')
    await page.reload()
    await screen('home')
    assert.equal(await act('mute').getAttribute('aria-label'),is?'Mute sound':'Slökkva á hljóði')
  }
  assert.equal(await act('settings').textContent(),'Stillingar')
  console.log(JSON.stringify(failures))
  assert.equal(failures.length,0)
  console.log('Offline language default, both switches with kept cup rounds, reload, menus and hit targets passed')
} finally {
  await browser.close()
}
