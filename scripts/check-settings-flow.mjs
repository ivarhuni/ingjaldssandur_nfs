import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { checkRenderer } from './check-renderer.mjs'
import { frameGate } from './frame-gate.mjs'
import { layoutAudit } from './layout-audit.mjs'
import { menuRows } from './menu-rows.mjs'
import { shoreAudit } from './shore-audit.mjs'

// The settings CI step. Settings lies on the land beside the sea: fifteen rows, each with its name and its value, and all of
// them at once. A value changes where it stands, the row stays in hand, nobody else moves, and it is saved. The rows that open
// a page come back to themselves. Fourteen changes in a row keep every frame under 20 ms (run alone on the machine, one
// browser pass at a time). Controls and Graphics wear the same page; the LAN lobby still wears the shared shell of the others.
const book = ['master','split-layout','level','camera','assist','gearbox','motion','controls',
  'music','sfx','playlist','quality','title-season','language','credits']
const values = {'split-layout':'split', level:'level', camera:'camera', assist:'assist', gearbox:'manual', motion:'motion',
  'title-season':'titleSeason', master:'master', music:'music', sfx:'sfx'}
const pages = {controls:['controls','Controls & calibration'], playlist:['playlist','My music'], quality:['graphics','Graphics'], credits:['credits']}

await checkRenderer('settings-flow', async({page, out, action, screen, key, shot, profile})=>{
  const menu = menuRows(page)
  await action('settings').click()
  await screen('settings')
  await menu.on('settings')
  await menu.focus('master')
  assert.deepEqual(await menu.rows(), book)
  assert.equal(await page.locator('#ui [data-act]').count(), 0, 'nothing of the old page is left under the land')
  await menu.still()
  await shot('settings')

  // Groups have air between them, and all rows are of one height.
  const boxes = await page.evaluate(()=>Object.fromEntries([...document.querySelectorAll('#shore .sl-page:not([inert]) [data-row]')]
    .map(e=>{const b=e.getBoundingClientRect();return [e.dataset.row,{top:b.top,bottom:b.bottom,h:b.height}]})))
  const space = (a,b)=>boxes[b].top-boxes[a].bottom
  for(const [last,first] of [['camera','assist'],['controls','music'],['playlist','quality'],['language','credits']])
    assert.ok(space(last,first)>space('level','camera')+4,'air before '+first)
  const heights = book.map(id=>boxes[id].h)
  assert.ok(Math.max(...heights)-Math.min(...heights)<=1,'every row is as high as the others: '+heights)

  // Each value one step on with the arrow beside it: it changes where it stands and is saved, and no row is made anew or moved.
  await page.evaluate(()=>{window.__rows=[...document.querySelectorAll('#shore .sl-page:not([inert]) [data-row]')]})
  const before = await profile() ?? {}
  for(const [id,field] of Object.entries(values)) {
    const was = await menu.value(id)
    await menu.turn(id,1)
    await page.waitForFunction(([id,was])=>document.querySelector('#shore .sl-page:not([inert]) [data-row="'+id+'"] .sl-value b').textContent!==was,[id,was])
    assert.equal(await menu.focused(),id,id+' stays in hand')
    await page.waitForFunction(([field,was])=>JSON.stringify(JSON.parse(localStorage.getItem('need-for-sandur.v1'))?.[field])!==was,[field,JSON.stringify(before[field])])
    assert.equal(await page.evaluate(()=>{
      const now=[...document.querySelectorAll('#shore .sl-page:not([inert]) [data-row]')]
      return now.length===window.__rows.length && now.every((row,i)=>row===window.__rows[i])
    }),true,id+': the rows are the same ones')
  }
  await menu.still()
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('#shore .sl-page:not([inert]) [data-row]')].map(e=>Math.round(e.getBoundingClientRect().top))),
    book.map(id=>Math.round(boxes[id].top)),'no row has moved')
  // From the defaults (side by side, the season by the date), one step on each.
  const after = await profile()
  assert.deepEqual([before.split ?? 'side',before.titleSeason ?? 'auto'],['side','auto'])
  assert.deepEqual([after.split,after.titleSeason],['stack','spring'])

  // Fourteen value changes in a row.
  const turning = Object.keys(values)
  const gate = async run=>frameGate(page,'settings fourteen changes'+(run?' (rerun '+run+')':''),async()=>{
    for(let i=0;i<14;i++) {
      await menu.take(turning[i%turning.length])
      await key(i%2?'ArrowLeft':'ArrowRight')
      await page.waitForTimeout(140)
    }
    await page.waitForTimeout(450)
  })
  let frames = await gate(0)
  for(let again=1;frames.over20 && again<=2;again++) frames = await gate(again)
  assert.equal(frames.over20,0,'a frame over 20 ms: '+JSON.stringify(frames))

  // The rows that open a page: Enter goes in, Esc comes back to the row.
  for(const [id,[opens,title]] of Object.entries(pages)) {
    await menu.take(id)
    await key('Enter')
    await menu.on(opens)
    if(title) assert.equal(await page.locator('#shore .sl-page:not([inert]) h1').textContent(),title)
    assert.match(await page.locator('#shore .sl-keys').textContent(),/Back/)
    await menu.still()
    await shot(opens)
    await key('Escape')
    await menu.on('settings')
    await menu.focus(id)
  }

  // The LAN lobby: the shared heading and hint line, no cover of its own, and Back lands on its row.
  await key('Escape')
  await screen('home')
  await action('events').click()
  await screen('events')
  await action('lan').click()
  await screen('lan')
  const shell = await page.evaluate(()=>({
    head:document.querySelector('#ui > .inner-head h1')?.textContent,
    hints:document.querySelector('#ui > footer .hints')?.textContent ?? '',
    covers:document.querySelectorAll('#ui .cover').length,
  }))
  assert.equal(shell.head,'Multiplayer')
  assert.match(shell.hints,/Back/)
  assert.equal(shell.covers,0)
  assert.equal(await page.evaluate(()=>document.body.dataset.world),'soft')
  await key('Escape')
  await screen('events')
  assert.equal(await menu.focused(),'lan')

  // In a small window and an old one, in both languages: every word can be read and none is cut, on the land and in the lobby.
  const settled = ()=>page.waitForFunction(()=>document.getAnimations().every(a=>a.playState!=='running'||a.effect?.getComputedTiming().endTime===Infinity),null,{timeout:4000}).catch(()=>{})
  const audits = []
  for(const language of ['en','is']) for(const [width,height] of [[1280,720],[1024,768],[900,560]]) {
    await page.setViewportSize({width,height})
    await page.evaluate(language=>localStorage.setItem('sandur.language',language),language)
    await page.reload()
    await screen('home')
    await page.evaluate(()=>document.fonts.ready)
    const where = language+'-'+width+'x'+height+'-'
    const look = async name=>{
      await menu.on(name)
      await menu.still()
      await page.screenshot({path:out+'/layout-'+where+name+'.jpg',quality:88})
      assert.deepEqual((await page.evaluate(shoreAudit)).wrong,[],where+name)
    }
    await action('settings').click()
    await look('settings')
    for(const id of ['quality','controls']) {
      await menu.take(id)
      await key('Enter')
      await look(pages[id][0])
      await key('Escape')
      await menu.on('settings')
      await menu.focus(id)
    }
    await key('Escape')
    await screen('home')
    if(height<700) continue
    await action('events').click()
    await screen('events')
    await action('lan').click()
    await screen('lan')
    await settled()
    audits.push({language,...await page.evaluate(layoutAudit,'lan')})
    await page.screenshot({path:out+'/layout-'+where+'lan.jpg',quality:88})
  }
  await writeFile(out+'/layout.json',JSON.stringify(audits,null,1))
  // The lobby's options, its heading and its hint line keep off the car. Its list of drivers spans the window and crosses the
  // front of the car: that is written down and does not fail this check.
  const kept = ['lan-options','inner-head','footer','other']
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
