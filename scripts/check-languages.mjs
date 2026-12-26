import {testBrowser} from './test-browser.mjs'
// Exercise the actual first launch with no language fixture in an offline profile.
import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import {homeShown,watchHome} from './home-first.mjs'
import { inHand, menuRows, pressRow, rowOf } from './menu-rows.mjs'
import { shoreAudit } from './shore-audit.mjs'

const out='.studio/languages'
// One finished round of a one-player Flugtak cup, as smoke.mjs seeds it.
const soloCup="{\"version\":3,\"route\":[\"brekka\",\"saebol\",\"airport\"],\"field\":[\"cx30\",\"volvo\",\"legacy03\",\"massey\",\"legacy01\",\"cx3\",\"massey-max\",\"motorbike\",\"massey-rally\",\"toggi\",\"lancer\",\"rover\"],\"results\":[[0,1,2,3,4,5,6,7,8,9,10,11]],\"retries\":0,\"level\":\"rookie\",\"times\":[{\"time\":300,\"margin\":0,\"unit\":\"m\"}],\"courseVersions\":[4]}"
await mkdir(out,{recursive:true})
const browser=await chromium.launch(testBrowser(['--enable-unsafe-swiftshader','--mute-audio']))
try {
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  await page.context().setOffline(true)
  const url=pathToFileURL('release/need-for-sandur.html').href
  const failures=[]
  page.on('pageerror',e=>failures.push(e.message))
  page.on('console',m=>{if(m.type()==='error') failures.push(m.text().slice(0,200))})
  // Name the file a failed load wanted: the console line alone does not.
  page.on('requestfailed',r=>{if(!r.url().startsWith('blob:')) failures.push('request failed: '+r.url().slice(0,160))})
  page.setDefaultTimeout(60000) // the first click on Bændahringur builds its cards: three seconds alone, twelve on a full Mac
  // The title car's drive-in has been seen: a first click acts at once.
  await page.addInitScript(()=>sessionStorage.setItem('sandur.arrived','1'))
  const act=name=>page.locator(rowOf(name)).first()
  const click=async name=>{
    await pressRow(page,name)
    // A mode with a second local seat asks for the player count first.
    if(['cup','race','map','story','arena'].includes(name) && await page.evaluate(()=>document.body.dataset.screen==='players'))
      await act('players-1').click()
  }
  const screen=id=>page.waitForSelector('body[data-screen="'+id+'"]')
  const back=async()=>{
    await page.keyboard.press('Escape');await page.waitForTimeout(100)
    // Back from a mode's settings returns to its player-count step first.
    await page.waitForFunction(()=>document.body.dataset.screen!=='players' || document.activeElement?.dataset.act?.startsWith('players-'),null,{timeout:2000}).catch(()=>{})
    if(await page.evaluate(()=>document.body.dataset.screen==='players')){await page.keyboard.press('Escape');await page.waitForTimeout(100)}
  }
  await watchHome(page)
  await page.goto(url)
  await screen('home')
  for(const locale of ['is','en']) {
    const is=locale==='is'
    await page.waitForSelector('html[lang="'+locale+'"] body[data-screen="home"]')
    await page.evaluate(()=>document.fonts.ready)
    assert.equal(await page.evaluate(inHand),(await homeShown(page)).firstCard)
    assert.equal(await act('settings').textContent(),is?'Stillingar':'Settings')
    const examine=async name=>{
      await page.evaluate(async()=>{await document.fonts.ready;await Promise.allSettled(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished))})
      const viewport=page.viewportSize()
      const id=locale+'-'+viewport.width+'-'+name
      const problems=await page.evaluate(()=>{
        const issues=[]
        const body=document.body.innerText
        if(/undefined|NaN|\$\{/.test(body)) issues.push('invalid text')
        // The cards carry their progress in their accessible names (decision 4.1).
        for(const el of document.querySelectorAll('#ui [aria-label],#ui [title]'))
          for(const name of [el.getAttribute('aria-label'),el.getAttribute('title')])
            if(name && /undefined|NaN|\$\{/.test(name)) issues.push('invalid name '+name)
        // The car's honk target is an invisible hit area over the world's car.
        const buttons=[...document.querySelectorAll('#ui button[data-act]')].filter(b=>b.offsetWidth && !b.matches('.car-honk'))
        for(const el of buttons) {
          const r=el.getBoundingClientRect()
          // The rounds of a cup lie on each other like cards: the name and both arrows of each must be free.
          const targets=el.dataset.act.startsWith('round-') ? el.querySelectorAll('strong,[data-delta]') : [el]
          for(const target of targets) {
            const t=target.getBoundingClientRect()
            if(t.x<-.6||t.right>innerWidth+.6||t.y<-.6||t.bottom>innerHeight+.6||
              !el.contains(document.elementFromPoint(t.x+t.width*.5,t.y+t.height*.5))) {issues.push('occluded '+el.dataset.act);break}
          }
          // Ignore the decorative skewed action background, and the films behind a card's slanted edge. Measure actual text.
          for(const child of el.querySelectorAll('span,strong')) {
            // Compact layouts deliberately collapse text beside the driver portrait.
            if(!child.getClientRects().length || !child.innerText.trim())continue
            const box=child.getBoundingClientRect()
            if(box.x<r.x-2||box.right>r.right+2||box.height>r.height+2)
              issues.push('overflow '+el.dataset.act+' '+child.innerText)
          }
          // The workshop hangs the two arrows of its car beside the stage, far outside the button with the name.
          const apart=el.dataset.act==='car' && el.querySelector('i[data-delta]')
          if(!el.matches('.action') && !apart && el.scrollWidth>el.clientWidth+3) issues.push('wide '+el.dataset.act)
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
      // The pages on the land beside the sea are looked at with their own eyes: every word there, and not only the buttons.
      if(await page.evaluate(()=>document.body.dataset.shore==='open')) {
        await menuRows(page).still()
        problems.push(...(await page.evaluate(shoreAudit)).wrong)
      }
      if(problems.length) failures.push([id,problems])
      if(is||problems.length||viewport.width===1280)
        await page.screenshot({path:out+'/'+id+'.jpg',quality:90})
    }
    const text=selector=>page.locator(selector).first().evaluate(el=>el.textContent.trim())
    // Home's five rows; Track map, Pass and play, Time trial, Valley tour and
    // the LAN lobby sit one press in, under More modes (decision 4.1).
    const moreModes=['map','pass','trial','tour','lan']
    const screens={roam:'activity',pass:'map'}
    for(const [width,height] of [[1280,800],[900,560],[720,390],[390,844]]) {
      await page.setViewportSize({width,height})
      await examine('home')
      assert.equal(await text('#ui .home-menu [data-act="garage"] > span:not(.menu-picture)'),is?'Hlaða':'Garage')
      // The hint is the honk key's cap, then the word.
      assert.equal(await page.locator('#ui .honk-hint').first().evaluate(el=>el.lastChild.textContent.trim()),is?'Flauta':'Honk')
      if(width===1280 || width===390) {
        // A saved cup shows its Continue chip; corner assist names its wins.
        await page.evaluate(save=>{
          localStorage.setItem('need-for-sandur.cup.v1',save)
          const profile=JSON.parse(localStorage.getItem('need-for-sandur.v1')??'{}')
          localStorage.setItem('need-for-sandur.v1',JSON.stringify({...profile,assist:true}))
        },soloCup)
        await page.reload()
        await screen('home')
        assert.match(await text('#ui .hero-cup .hero-chip'),is?/Halda áfram/:/Continue/)
        assert.match(await page.locator('#ui [data-act="cup"]').getAttribute('aria-label'),is?/aðstoð/i:/assist/i)
        await examine('home-saved-assist')
        await page.evaluate(()=>{
          localStorage.removeItem('need-for-sandur.cup.v1')
          const profile=JSON.parse(localStorage.getItem('need-for-sandur.v1'))
          localStorage.setItem('need-for-sandur.v1',JSON.stringify({...profile,assist:false}))
        })
        await page.reload()
        await screen('home')
      }
      for(const id of ['cup','roam',...moreModes,'settings','garage','driver']) {
        const more=moreModes.includes(id)
        if(more) {
          await click('events')
          await screen('events')
        }
        await click(id)
        if(id==='lan') {
          // The lobby asks for a driver first until one is confirmed this session.
          await page.waitForFunction(()=>['driver','lan'].includes(document.body.dataset.screen))
          if(await page.evaluate(()=>document.body.dataset.screen==='driver')) await page.keyboard.press('Enter')
        }
        await screen(screens[id]??id)
        await examine(id)
        if(id==='garage') assert.equal(await text('#ui .inner-head h1'),is?'Hlaða':'Garage')
        if(id==='settings') {
          for(const [row,inner] of [['controls','controls'],['quality','graphics']]) {
            await click(row)
            await screen(inner)
            await examine(inner)
            await back()
            await screen('settings')
          }
        }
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
        if(more) {
          await screen('events')
          await back()
        }
        await screen('home')
      }
      await click('events')
      await screen('events')
      assert.equal(await text('#ui .inner-head h1'),is?'Fleiri leikir':'More modes')
      await examine('events')
      for(const id of ['drift','arena']) {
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
      if(width===1280) {
        // Training starts at once; with no driver chosen yet it asks for one first.
        await click('training')
        await page.waitForFunction(()=>['driver','race'].includes(document.body.dataset.screen))
        await examine('training')
        if(await page.evaluate(()=>document.body.dataset.screen==='driver')) await back()
        else {
          await page.keyboard.press('Escape')
          await screen('pause')
          await click('home')
          if(await act('abandon').count()) await click('abandon')
          await screen('home')
          await click('events')
        }
        await screen('events')
      }
      await back()
      await screen('home')
    }
    // After fonts load, the arena heading ends before the map and above the
    // side panel, stacking a two-word name, and the start label keeps one line.
    for(const [width,height] of [[640,360],[900,700],[1280,800]]) {
      await page.setViewportSize({width,height})
      await click('events')
      await screen('events')
      await click('arena')
      await screen('activity')
      const fit=await page.evaluate(async()=>{
        await document.fonts.ready
        const box=el=>el.getBoundingClientRect()
        const h1=document.querySelector('.inner-head h1')
        const head=box(h1), map=box(document.querySelector('.map-space canvas'))
        const lines=[...h1.querySelectorAll('.name-stack>span')].map(box)
        const start=document.querySelector('[data-act="play-field"]')
        const label=[...start.querySelectorAll('span')].filter(s=>s.getClientRects().length).at(-1)
        const ink=document.createRange()
        ink.selectNodeContents(label)
        const text=box(ink), button=box(start)
        return {text:h1.textContent,right:head.right-map.left,
          below:head.bottom-box(document.querySelector('.side-panel')).top,
          stacked:lines.length===2 && lines[1].top>=lines[0].bottom-1,
          start:label.textContent,startLines:ink.getClientRects().length,
          startInside:text.top>=button.top-1 && text.bottom<=button.bottom+1 && text.right<=button.right}
      })
      const id=locale+'-'+width+'x'+height+' arena heading '+JSON.stringify(fit)
      assert.equal(fit.text,is?'Kassabíla Karmageddon':'Karmageddon',id)
      assert.ok(fit.right<=0 && fit.below<=0,id)
      assert.equal(fit.stacked,is,id)
      assert.equal(fit.startLines,1,id)
      assert.ok(fit.startInside,id)
      if(width===1280) assert.equal(fit.start,is?'Hefja Kassabíla Karmageddon':'Start Karmageddon',id)
      await page.screenshot({path:out+'/'+locale+'-'+width+'x'+height+'-arena-name.png'})
      await back()
      await screen('events')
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
  // The host's room on a mocked desktop bridge: the arena start label and
  // the mode row keep one line inside their boxes in both languages.
  for(const locale of ['is','en']) {
    const context=await browser.newContext({viewport:{width:1280,height:800}})
    await context.setOffline(true)
    const room=await context.newPage()
    room.on('pageerror',e=>failures.push(e.message))
    await room.addInitScript(locale=>{
      localStorage.setItem('sandur.language',locale)
      sessionStorage.setItem('sandur.driver-ready','1')
      sessionStorage.setItem('sandur.arrived','1')
      const receivers=[]
      window.emitLan=packet=>receivers.forEach(r=>r(packet))
      window.sandurLan={addresses:async()=>['192.168.1.6'],command(){},listen:r=>{receivers.push(r);return()=>{}}}
    },locale)
    await room.goto(url)
    await room.waitForSelector('body[data-screen="home"]')
    await room.locator('[data-act="events"]').first().click()
    await room.waitForSelector('body[data-screen="events"]')
    await room.locator('[data-act="lan"]').first().click()
    await room.waitForSelector('body[data-screen="lan"]')
    await room.locator('[data-lan="host"]').click()
    await room.evaluate(()=>window.emitLan({type:'room',slot:0,round:1,mode:'arena',trackId:'x',invite:'192.168.1.6 / 607381',
      players:[{slot:0,name:'Host',car:'cx30'},{slot:1,name:'Gestur',car:'volvo'}]}))
    for(const [width,height] of [[640,360],[900,700],[1280,800]]) {
      await room.setViewportSize({width,height})
      const fit=await room.evaluate(async()=>{
        await document.fonts.ready
        await new Promise(requestAnimationFrame)
        const measure=(selector,boxSelector)=>{
          const el=[...document.querySelectorAll(selector)].filter(e=>e.getClientRects().length).at(-1)
          const ink=document.createRange()
          ink.selectNodeContents(el)
          const text=ink.getBoundingClientRect(), box=document.querySelector(boxSelector).getBoundingClientRect()
          return {text:el.textContent,lines:ink.getClientRects().length,
            inside:text.top>=box.top-1 && text.bottom<=box.bottom+1 && text.left>=box.left-1 && text.right<=box.right+1}
        }
        return {start:measure('[data-lan="start"]>span>span','[data-lan="start"]'),mode:measure('[data-lan="mode"] .name-fit, [data-lan="mode"] strong','[data-lan="mode"]')}
      })
      const id=locale+'-'+width+'x'+height+' LAN room '+JSON.stringify(fit)
      assert.equal(fit.start.lines,1,id)
      assert.ok(fit.start.inside && fit.mode.inside,id)
      assert.ok(fit.mode.text.includes(locale==='is'?'Kassabíla Karmageddon':'Karmageddon'),id)
      await room.screenshot({path:out+'/'+locale+'-'+width+'x'+height+'-lan-host.png'})
    }
    await context.close()
  }
  assert.equal(await act('settings').textContent(),'Stillingar')
  console.log(JSON.stringify(failures))
  assert.equal(failures.length,0)
  console.log('Offline language default, both switches with kept cup rounds, reload, menus and hit targets passed')
} finally {
  await browser.close()
}
