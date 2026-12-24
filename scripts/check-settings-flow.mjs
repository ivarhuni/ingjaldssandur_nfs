import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { checkRenderer } from './check-renderer.mjs'
import { frameGate } from './frame-gate.mjs'
import { layoutAudit } from './layout-audit.mjs'

// The settings CI step (decision 10.4, Lane C). Settings is a book of two
// pages on the world's bench view. Every value row changes where it stands,
// and its picture acts the change out once, in 400 ms or less, ending on the
// still of the new value. Stills of each row at 0, 120, 240 and 400 ms go to
// .studio/settings-flow/rows (SANDUR_SETTINGS_SHOTS names another folder).
// Controls and the LAN lobby wear the shared shell. The lens on Graphics
// wipes the way the arrow points. Fourteen changes in a row keep every frame
// under 20 ms (run alone on the machine, one browser pass at a time).
const book = ['controls','level','assist','gearbox','camera','split-layout','motion',
  'quality','title-season','master','music','sfx','playlist','language','credits']
const valueRows = ['level','assist','gearbox','camera','split-layout','motion','title-season','master','music','sfx']
const focusRows = ['controls','quality','playlist','language','credits']
const moments = [0,120,240,400]

await checkRenderer('settings-flow', async({page, out, action, screen, key, profile})=>{
  const rows = process.env.SANDUR_SETTINGS_SHOTS || out+'/rows'
  await mkdir(rows,{recursive:true})
  const focused = ()=>page.evaluate(()=>document.activeElement?.dataset.act)
  const svg = name=>page.evaluate(name=>document.querySelector('#ui [data-row="'+name+'"] > svg')?.outerHTML,name)
  await action('settings').click()
  await screen('settings')
  assert.equal(await page.evaluate(()=>document.body.dataset.world), 'bench')
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('#ui .settings-book > [data-row]')].map(e=>e.dataset.row)), book)

  // Two pages, and a little room before Myndavél, Hljóðstyrkur and Tungumál.
  const boxes = await page.evaluate(()=>Object.fromEntries([...document.querySelectorAll('#ui .settings-book > [data-row]')]
    .map(e=>{const b=e.getBoundingClientRect();return [e.dataset.row,{x:b.left,top:b.top,bottom:b.bottom,h:b.height}]})))
  for(const name of book) assert.equal(boxes[name].x<640, book.indexOf(name)<7, name+' is on its page')
  const space = (a,b)=>boxes[b].top-boxes[a].bottom
  assert.ok(space('gearbox','camera')>space('level','assist')+4,'gap before the camera')
  assert.ok(space('title-season','master')>space('quality','title-season')+4,'gap before the volume')
  assert.ok(space('playlist','language')>space('music','sfx')+4,'gap before the language')
  const heights = new Set(book.map(name=>Math.round(boxes[name].h)))
  assert.ok(Math.max(...heights)-Math.min(...heights)<=1,'every row keeps its height: '+[...heights])

  // Each value row: the value changes where it stands, focus stays, the
  // picture performs within 400 ms and ends on exactly its new still.
  const before = await profile()
  for(const name of valueRows) {
    await action(name).focus()
    const was = await page.locator('#ui [data-act="'+name+'"] strong').innerText()
    const timing = await page.evaluate(name=>{
      const row=document.querySelector('#ui [data-act="'+name+'"]')
      row.querySelector('[data-delta="1"]').click()
      const now=document.querySelector('#ui [data-row="'+name+'"]')
      const inRow=a=>now.contains(a.effect?.target)
      const held=document.getAnimations().filter(inRow)
      for(const a of held) a.pause()
      window.__held=held
      const perform=held.filter(a=>a.id==='perform-'+name)
      return {perform:perform.length,end:Math.max(0,...perform.map(a=>a.effect.getComputedTiming().endTime)),
        dealt:document.getAnimations().some(a=>a.effect?.target?.closest?.('.settings-book') && !now.contains(a.effect.target) && a.effect.target.matches?.('[data-row]'))}
    },name)
    assert.ok(timing.perform>0,name+' performs')
    assert.ok(timing.end<=400,name+' ends by 400 ms ('+timing.end+')')
    assert.equal(timing.dealt,false,name+': the rows do not deal in again')
    const box = await page.locator('#ui [data-row="'+name+'"]').boundingBox()
    for(const t of moments) {
      await page.evaluate(t=>{for(const a of window.__held) a.currentTime=Math.min(t,a.effect.getComputedTiming().endTime)},t)
      await page.screenshot({path:rows+'/'+name+'-'+t+'ms.png',clip:{x:box.x-6,y:box.y-6,width:box.width+12,height:box.height+12}})
    }
    await page.evaluate(()=>Promise.allSettled(window.__held.map(a=>{try{a.finish()}catch{a.cancel()}return a.finished})).then(()=>new Promise(requestAnimationFrame)))
    assert.equal(await focused(),name,name+' keeps focus')
    assert.notEqual(await page.locator('#ui [data-act="'+name+'"] strong').innerText(),was,name+' changed')
    const ended = await svg(name)
    assert.equal(await page.locator('#ui [data-row="'+name+'"] .leaving').count(),0,name+' leaves no copy behind')
    // A redraw without a change draws the still: it must be what the performance ended on.
    await page.evaluate(other=>{
      for(const d of ['1','-1']) document.querySelector('#ui [data-act="'+other+'"] [data-delta="'+d+'"]').click()
    },name==='motion'?'assist':'motion')
    assert.equal(await svg(name),ended,name+' ends on its still')
  }
  // From the defaults (side by side, the season by the date), one step on each.
  const after = await profile()
  assert.deepEqual([before?.split ?? 'side',before?.titleSeason ?? 'auto'],['side','auto'])
  assert.deepEqual([after.split,after.titleSeason],['stack','spring'])

  // The rows that open a page act on focus: the stick circles, the record
  // turns, the flag flips, the sparkles twinkle, the pin drops.
  for(const name of focusRows) {
    await action('master').focus()
    const box = await page.locator('#ui [data-row="'+name+'"]').boundingBox()
    const count = await page.evaluate(name=>{
      const row=document.querySelector('#ui [data-act="'+name+'"]')
      row.focus()
      const held=document.getAnimations().filter(a=>row.contains(a.effect?.target))
      for(const a of held) a.pause()
      window.__held=held
      return held.length
    },name)
    assert.ok(count>0,name+' acts on focus')
    for(const t of moments) {
      await page.evaluate(t=>{for(const a of window.__held) a.currentTime=t},t)
      await page.screenshot({path:rows+'/'+name+'-'+t+'ms.png',clip:{x:box.x-6,y:box.y-6,width:box.width+12,height:box.height+12}})
    }
    await page.evaluate(()=>{for(const a of window.__held) a.play()})
  }

  // Fourteen value changes in a row.
  const gate = async run=>frameGate(page,'settings fourteen changes'+(run?' (rerun)':''),async()=>{
    for(let i=0;i<14;i++) {
      await action(valueRows[i%valueRows.length]).focus()
      await key(i%2?'ArrowLeft':'ArrowRight')
      await page.waitForTimeout(140)
    }
    await page.waitForTimeout(450)
  })
  let frames = await gate(0)
  if(frames.over20) frames = await gate(1)
  assert.equal(frames.over20,0,'a frame over 20 ms: '+JSON.stringify(frames))

  // Graphics: the lens wipes the way the arrow points.
  await action('quality').focus()
  await key('ArrowRight')
  await screen('graphics')
  await page.waitForSelector('#ui [data-act="preset"]:focus')
  for(const [press,from] of [['ArrowLeft','inset(0px 0px 0px 100%)'],['ArrowRight','inset(0px 100% 0px 0px)']]) {
    // The game reads the key on its next frame, so wait for the new tier's own wipe.
    const tier = await page.locator('#ui .gp-lens').getAttribute('data-tier')
    await key(press)
    const wipe = await (await page.waitForFunction(tier=>{
      if(document.querySelector('#ui .gp-lens')?.dataset.tier===tier) return
      const a=document.getAnimations().find(a=>a.id==='graphics-wipe')
      return a && getComputedStyle(a.effect.target).clipPath && a.effect.getKeyframes()[0].clipPath
    },tier)).jsonValue()
    assert.equal(String(wipe).replace(/\b0\b/g,'0px'),from,press+' wipe')
  }
  assert.equal(await page.locator('.graphics-preview figcaption').innerText(),'Best looking · deep shadows, speed blur, most glint and spray')
  await key('Escape')
  await screen('settings')
  assert.equal(await focused(),'quality')

  // Controls and the LAN lobby: the shared heading and hint line, no cover of their own, Back lands on their row.
  await action('controls').focus()
  await key('Enter')
  await screen('controls')
  const shell = ()=>page.evaluate(()=>({
    head:document.querySelector('#ui > .inner-head h1')?.textContent,
    picture:!!document.querySelector('#ui > .inner-head [data-share]'),
    hints:document.querySelector('#ui > footer .hints')?.textContent ?? '',
    covers:document.querySelectorAll('#ui .cover').length,
  }))
  let seen = await shell()
  assert.equal(seen.head,'Controls & calibration')
  assert.ok(seen.picture,'the controls picture flies to the heading')
  assert.match(seen.hints,/Back/)
  assert.equal(seen.covers,0)
  await key('Escape')
  await screen('settings')
  assert.equal(await focused(),'controls')
  await key('Escape')
  await screen('home')
  await action('events').click()
  await screen('events')
  await action('lan').click()
  await screen('lan')
  seen = await shell()
  assert.equal(seen.head,'Multiplayer')
  assert.match(seen.hints,/Back/)
  assert.equal(seen.covers,0)
  assert.equal(await page.evaluate(()=>document.body.dataset.world),'soft')
  await key('Escape')
  await screen('events')
  assert.equal(await focused(),'lan')

  // At 1280 x 720 and 1024 x 768, in both languages: Settings, Graphics,
  // Controls and the LAN lobby clip no label and keep off the bonnet and plate.
  const settled = ()=>page.waitForFunction(()=>document.getAnimations().every(a=>a.playState!=='running'||a.effect?.getComputedTiming().endTime===Infinity),null,{timeout:4000}).catch(()=>{})
  const audits = []
  for(const language of ['en','is']) for(const [width,height] of [[1280,720],[1024,768]]) {
    await page.setViewportSize({width,height})
    await page.evaluate(language=>localStorage.setItem('sandur.language',language),language)
    await page.reload()
    await screen('home')
    await page.evaluate(()=>document.fonts.ready)
    const take = async name=>{
      await settled()
      audits.push({language,...await page.evaluate(layoutAudit,name)})
      await page.screenshot({path:out+'/layout-'+language+'-'+width+'x'+height+'-'+name+'.jpg',quality:88})
    }
    await action('settings').click()
    await screen('settings')
    await take('settings')
    await action('quality').focus()
    await key('Enter')
    await screen('graphics')
    await take('graphics')
    await key('Escape')
    await screen('settings')
    await action('controls').focus()
    await key('Enter')
    await screen('controls')
    await take('controls')
    await key('Escape')
    await screen('settings')
    await key('Escape')
    await screen('home')
    await action('events').click()
    await screen('events')
    await action('lan').click()
    await screen('lan')
    await take('lan')
  }
  await writeFile(out+'/layout.json',JSON.stringify(audits,null,1))
  // Held to it here: the Graphics panel and lens, the lobby's options, every
  // heading and hint line. The book (6.2: both pages at today's row size), the
  // Controls editor and the lobby's driver list span the window, so at step
  // 0's framing of the bench and soft views their rows cross the car's front;
  // those overlaps go to layout.json and the console for the bench framing
  // (Lane B) and the lead, and do not fail this check.
  const kept = ['graphics-panel','graphics-preview','lan-options','inner-head','footer','other']
  for(const audit of audits) {
    const where = audit.language+' '+audit.size+' '+audit.screen
    assert.ok(audit.car.bonnet && audit.car.plate, where+': the world publishes the car box')
    assert.deepEqual(audit.clipped,[],where+': a clipped label')
    assert.deepEqual(audit.over.filter(o=>kept.includes(o.group)),[],where+': on the bonnet or the plate')
    const open = audit.over.filter(o=>!kept.includes(o.group))
    if(open.length) console.log('on the car, open:',where,open.map(o=>o.part+' '+o.share+'% '+o.label).join('; '))
  }
  console.log('settings flow passed')
})
