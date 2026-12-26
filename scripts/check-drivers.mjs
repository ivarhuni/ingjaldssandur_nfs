import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { checkRenderer } from './check-renderer.mjs'
import { homeShown } from './home-first.mjs'
import { inHand } from './menu-rows.mjs'

// Licence card tiers (src/driver-stats.ts) and the vehicle pips of the Barn.
const tiers={aron:'S',joi:'S',mundi:'A',eyrun:'A',logi:'A',brodir:'A',gummi:'B',oskar:'B',halla:'B',betty:'B',gudni:'B',
  sigurvins:'C',siggi:'C',kristjan:'C',halli:'C'}
// SANDUR_STATS_STILLS names a directory for the card and Barn stills.
const stills=process.env.SANDUR_STATS_STILLS||'.studio/check-drivers/stats'
await mkdir(stills,{recursive:true})

// All storage here belongs to a fresh, disposable browser context.
await checkRenderer('check-drivers', async({page,action,click,key,screen,profile,shot})=>{
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sandur.driver.v1')))
  const selected=()=>action('driver-plate').getAttribute('data-lettering')
  const poster=()=>page.evaluate(()=>document.querySelector('[style*="--title-plate"]').style.getPropertyValue('--title-plate'))
  const still=name=>page.screenshot({path:stills+'/'+name+'.jpg',quality:91})
  // The licence card sits in the portrait area, clear of the name, tag,
  // vehicle, cue and Preview badge, with readable rows and the sheet's pips.
  const licence=async(id,label,language='en')=>{
    await page.waitForFunction(t=>document.querySelector('.driver-feature .stat-card')?.dataset.tier===t,tiers[id])
    await page.evaluate(()=>Promise.allSettled(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished)))
    const g=await page.evaluate(()=>{
      const box=el=>el.getBoundingClientRect()
      const card=document.querySelector('.driver-feature .stat-card')
      const c=box(card), f=box(document.querySelector('.driver-feature'))
      const overlap=(a,b)=>a.left<b.right-.5&&b.left<a.right-.5&&a.top<b.bottom-.5&&b.top<a.bottom-.5
      const others=[...document.querySelectorAll('.driver-bio :is(h2,p,.driver-machine,small,strong)')].filter(el=>el.getClientRects().length)
      const rows=[...card.querySelectorAll('li')]
      return {
        hidden:card.getAttribute('aria-hidden'), head:card.querySelector('.stat-card-head strong').textContent,
        phrase:document.querySelector('.driver-bio .stat-tier-phrase')?.textContent,
        inside:c.left>=f.left-1&&c.right<=f.right+1&&c.top>=f.top-1&&c.bottom<=f.bottom+1,
        onScreen:c.left>=0&&c.top>=0&&c.right<=innerWidth&&c.bottom<=innerHeight,
        clashes:others.filter(el=>overlap(c,box(el))).map(el=>el.tagName+' '+el.textContent.trim()),
        rows:rows.map(li=>box(li).height),
        // Icon, word and bar sit apart and inside the card; no word is cut.
        crowded:rows.filter(li=>{
          const list=box(li.parentElement), label=li.querySelector('.stat-name')
          const parts=[li.querySelector(':scope>svg'),label,li.querySelector('.pips')].filter(el=>el.getClientRects().length).map(box)
          const clash=parts.some((a,i)=>parts.some((b,j)=>i<j&&overlap(a,b)))
          const out=parts.some(b=>b.left<list.left-.5||b.right>list.right+.5)
          return clash||out||label.getClientRects().length>0&&box(label).width<label.scrollWidth-1
        }).map(li=>li.dataset.stat),
        lit:rows.map(li=>li.querySelectorAll('.pip.on').length), stars:card.querySelectorAll('.pip-star').length,
      }
    })
    const why=label+' '+JSON.stringify(g)
    const tier=(language==='is'?'Flokkur ':'Tier ')+tiers[id]
    assert.equal(g.hidden,'true',why)
    assert.equal(g.head,tier,why)
    assert.equal(g.phrase,tier,why)
    assert.ok(g.inside&&g.onScreen,why)
    assert.deepEqual(g.clashes,[],why)
    assert.ok(g.rows.length===5&&g.rows.every(h=>h>=12),why)
    assert.deepEqual(g.crowded,[],why)
    assert.equal(g.stars,id==='aron'?5:0,why)
    if(id==='aron') assert.deepEqual(g.lit,[5,5,5,5,5],why)
    else assert.ok(g.lit.every(n=>n>=2&&n<=5),why)
  }
  // Every portrait tile wears its tier medallion without changing its name.
  const badges=async()=>{
    const tiles=await page.locator('[data-portrait]').evaluateAll(els=>els.map(el=>[el.dataset.portrait,
      el.querySelector('.tier-badge')?.dataset.tier,el.querySelector('.tier-badge')?.getAttribute('aria-hidden')]))
    assert.equal(tiles.length,15)
    for(const [id,tier,hidden] of tiles) assert.deepEqual([tier,hidden],[tiers[id],'true'],id)
  }
  await page.setViewportSize({width:900,height:560})
  assert.match(await action('driver').getAttribute('aria-label'),/Aron Máni/)
  assert.match(await page.locator('.loadout [data-act="garage"]').textContent(),/CX-30/)
  await click('story',2)
  await screen('story-setup')
  assert.equal(await action('story-aron').getAttribute('aria-pressed'),'true')
  assert.match(await action('story-aron').getAttribute('aria-label'),/Aron Máni · P1 · Drives/)
  assert.match(await action('story-joi').getAttribute('aria-label'),/Jói Afi · P2 · Helps/)
  await key('Escape')
  await screen('players')
  assert.equal(await page.evaluate(inHand),'players-2')
  await key('Escape')
  await screen('home')
  await action('cup').focus()
  // Up from the Cup reaches the drive home until Christmas is over, the adventures, the language, then wraps to the driver (decision 8.1).
  if((await homeShown(page)).christmas) {
    await key('ArrowUp')
    await page.waitForFunction(()=>document.activeElement.dataset.act==='mission-jol')
  }
  await key('ArrowUp')
  await page.waitForFunction(()=>document.activeElement.dataset.act==='story')
  await key('ArrowUp')
  await page.waitForFunction(()=>document.activeElement.dataset.act==='language')
  await key('ArrowUp')
  await page.waitForFunction(()=>document.activeElement.dataset.act==='driver')
  await key('Enter')
  await screen('driver')
  assert.equal(await action('pick-aron').getAttribute('aria-pressed'),'true')
  assert.equal(await selected(),'Aron Máni')
  assert.deepEqual(await page.locator('.driver-row').evaluateAll(rows=>
    rows.map(row=>Array.from(row.querySelectorAll('[data-portrait]'),el=>el.dataset.portrait))),[
    ['aron','logi','eyrun','brodir','joi'],
    ['oskar','kristjan','gummi','halli','sigurvins'],
    ['halla','gudni','siggi','betty','mundi']
  ])
  await action('pick-aron').focus()
  await badges()
  for(const [arrow,id,position] of [
    ['Right','logi','02'],['Down','kristjan','07'],['Down','gudni','12'],
    ['Up','kristjan','07'],['Up','logi','02'],['Left','aron','01']
  ]) {
    await key('Arrow'+arrow)
    // Directional inputs are consumed on the next game frame.
    await page.waitForFunction(id=>document.activeElement.dataset.portrait===id,id)
    assert.equal(await page.locator('.driver-head b').textContent(),position)
    assert.equal(await selected(),'Aron Máni')
    // The card follows controller focus.
    await licence(id,'focus '+id)
  }
  for(const [width,height] of [[900,560],[390,844]]) {
    await page.setViewportSize({width,height})
    for(const id of ['aron','joi','logi','gudni','kristjan','halli']) {
      await action('pick-'+id).focus()
      await licence(id,width+'x'+height+' '+id)
      await still('en-'+width+'x'+height+'-'+id)
    }
  }
  await page.setViewportSize({width:900,height:560})
  await action('pick-aron').focus()
  await licence('aron','back to aron')
  await shot('aron')
  for(const [id,name,model] of [
    ['brodir','Mummi','Legacy'],['sigurvins','Mummi Sigurvins','Lancer'],
    ['eyrun','Eyrún Mamma','CX-30'],['logi','Logi Bróðir','Lancer'],['aron','Aron Máni','CX-30']
  ]) {
    const pick=action('pick-'+id)
    assert.equal(await pick.getAttribute('aria-label'),name)
    await pick.click()
    assert.equal(await selected(),name)
    assert.ok((await page.locator('.driver-machine').textContent()).includes(model))
  }
  await click('driver-style')
  await key('ArrowRight')
  await key('Enter')
  assert.equal(await action('driver-style').getAttribute('data-style'),'rally')
  await key('Escape')
  await screen('home')
  assert.equal(await saved(),null)
  for(const [route,go] of [['cup','cup-start'],['map','race'],['trial','race']]) {
    await click(route)
    await screen(route)
    await click(go)
    await screen('driver')
    await key('Escape')
    await screen(route)
    assert.equal(await saved(),null)
    await key('Escape')
    // Back from a mode's settings returns to its player-count step first.
    await page.waitForFunction(()=>['players','home','events'].includes(document.body.dataset.screen),null,{timeout:5000}).catch(async()=>{throw new Error(route+': Back landed on '+await page.evaluate(()=>document.body.dataset.screen))})
    if(await page.evaluate(()=>document.body.dataset.screen==='players')) await key('Escape')
    // Track map and Time trial live in More modes, so Back passes through it.
    if(route!=='cup') {
      await screen('events')
      await key('Escape')
    }
    await screen('home')
  }
  await click('events')
  await click('drift')
  await click('play-field')
  await screen('driver')
  await key('Escape')
  await screen('activity')
  await key('Escape')
  await screen('events')
  await key('Escape')
  await screen('home')
  const original=await poster()
  const artwork=await page.evaluate(async()=>{
    const images=selector=>getComputedStyle(document.querySelector(selector)).backgroundImage
    const layer=async (selector)=>{
      const src=images(selector).match(/url\("([^"]+)"\)/)?.[1]
      if(!src)return null
      const image=new Image()
      image.src=src
      await image.decode()
      return [image.naturalWidth,image.naturalHeight]
    }
    // The title painting and its plate now live in the menu world (src/menu-world.ts).
    return Promise.all([layer('#world .world-poster'),layer('#world .rig-plate')])
  })
  assert.deepEqual(artwork,[[1672,941],[1672,941]])
  await click('driver')
  assert.equal(await action('driver-style').getAttribute('data-style'),'classic')
  await click('driver-style')
  const gallery=page.locator('.driver-styles[open]')
  const designs=gallery.locator('button[data-design]')
  assert.equal(await designs.count(),7)
  assert.equal(await gallery.locator('[aria-disabled=false]').count(),3)
  assert.equal(await gallery.locator('[aria-disabled=true]').count(),4)
  const samples=await designs.locator('canvas').evaluateAll(canvases=>canvases.map(canvas=>canvas.toDataURL()))
  assert.equal(new Set(samples).size,7)
  await shot('designs')
  await key('ArrowDown')
  await key('Enter')
  assert.equal(await gallery.isVisible(),true)
  assert.equal(await gallery.locator(':focus').getAttribute('data-design'),'glacier')
  await key('ArrowUp')
  await key('ArrowRight')
  await key('ArrowRight')
  await key('Enter')
  assert.equal(await action('driver-style').getAttribute('data-style'),'sunset')
  await click('driver-write')
  const input=page.locator('dialog input')
  await input.fill('W'.repeat(18))
  await shot('wide')
  await input.fill('  O\u0308rn Þo\u0301r 12  ')
  await key('Enter')
  assert.equal(await selected(),'Örn Þór 12')
  await click('pick-kristjan')
  await key('ArrowRight')
  await page.waitForFunction(()=>document.querySelector('[data-lettering]').dataset.lettering!=='Örn Þór 12')
  await key('ArrowLeft')
  await page.waitForFunction(()=>document.querySelector('[data-lettering]').dataset.lettering==='Örn Þór 12')
  await click('driver-confirm')
  await screen('home')
  assert.equal((await profile()).car,'motorbike')
  assert.deepEqual(await saved(),{id:'kristjan',plate:'Örn Þór 12',style:'sunset'})
  const chosen=await poster()
  assert.notEqual(chosen,original)
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('#world .rig-plate')).backgroundImage.includes('image/svg+xml'))
  await shot('home-bike')
  await click('garage')
  await screen('garage')
  assert.match(await page.locator('.garage-parts h2').innerText(),/Tune bike/i)
  await action('rim').focus()
  await shot('tune-bike')
  // The Surtur 900 rates 5 / 4 / 5 against the fleet, after each figure.
  assert.deepEqual(await page.locator('.build-stats .pips').evaluateAll(bars=>bars.map(bar=>bar.querySelectorAll('.pip.on').length)),[5,4,5])
  assert.equal(await page.locator('.build-stats b').count(),3)
  await still('en-900x560-barn-bike')
  await key('Escape')
  await screen('home')
  await page.reload()
  await screen('home')
  await page.evaluate(()=>document.fonts.ready)
  assert.equal(await poster(),chosen)
  await click('race')
  await screen('race')
  assert.equal(await page.locator('.hud-driver').getAttribute('data-design'),'sunset')
  assert.equal(await page.locator('.hud-driver span').innerText().then(s=>s.toLowerCase()),'kristján guðmunds')
  await key('Escape')
  await screen('pause')
  await click('restart')
  await screen('race')
  assert.equal(await page.locator('.hud-driver').getAttribute('data-design'),'sunset')
  await key('Escape')
  await click('home')
  await screen('home')
  await page.evaluate(()=>sessionStorage.removeItem('sandur.driver-ready'))
  await page.reload()
  await screen('home')
  await click('race')
  await screen('driver')
  assert.equal(await selected(),'Örn Þór 12')
  assert.equal(await action('driver-style').getAttribute('data-style'),'sunset')
  assert.equal(await action('pick-kristjan').getAttribute('aria-pressed'),'true')
  // Icelandic, with a resumed Cup fixing the vehicle: the longest cue.
  await page.evaluate(()=>{
    localStorage.setItem('sandur.language','is')
    sessionStorage.removeItem('sandur.driver-ready')
    localStorage.setItem('need-for-sandur.cup.v1',JSON.stringify({version:1,route:['brekka','saebol','airport'],
      field:['cx30','volvo','massey','cx3'],results:[['volvo','cx30','cx3','massey']],retries:1,level:'pro',champion:true}))
  })
  await page.reload()
  await screen('home')
  await page.evaluate(()=>document.fonts.ready)
  await click('cup')
  await screen('cup')
  await click('cup-resume')
  await screen('driver')
  assert.equal(await page.locator('.driver-feature').getAttribute('data-locked'),'true')
  assert.equal(await page.locator('.driver-bio small').textContent(),'Sama farartæki í öllu bikarmótinu')
  await badges()
  for(const [width,height] of [[900,560],[390,844]]) {
    await page.setViewportSize({width,height})
    for(const id of ['kristjan','aron','joi','mundi','betty','halli']) {
      await action('pick-'+id).focus()
      await licence(id,'is '+width+'x'+height+' '+id,'is')
      await still('is-'+width+'x'+height+'-'+id)
    }
  }
  console.log('First-drive gate, cancel, custom lettering, seven designs, locked previews, keyboard, garage, title, HUD, retry, return, licence cards and Barn pips passed')
},{confirmDriver:true})
