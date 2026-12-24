// Run after npm run build. --portable uses the same inputs offline.
// The films of the Saga in the real game: the opening ahead of chapter 1, a
// tap, a hold and a pause, both seats, and the film house in the logbook.
// No test APIs, no seeded saves.
import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'

await checkRenderer('films', async ({page,action,click,key,screen,shot})=>{
  const version=process.argv.includes('--portable')?'portable':'web'
  const snap=name=>shot(version+'-'+name)
  const film=page.locator('.cutscene')
  const focused=()=>page.evaluate(()=>document.activeElement?.dataset.act)
  const seen=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sandur.cutscene.seen.v1')??'[]'))
  const frames=n=>page.evaluate(async count=>{for(let i=0;i<count;i++)await new Promise(requestAnimationFrame)},n)
  const showing=async id=>{
    await screen('field')
    await page.waitForFunction(id=>document.querySelector('#telemetry .cutscene:not([hidden])')?.dataset.scene===id,id)
  }
  const ring=()=>page.evaluate(()=>Number(document.querySelector('.cutscene-skip').style.getPropertyValue('--ring')))
  // Hold a pedal until the film has gone.
  const hold=async code=>{
    await page.keyboard.down(code)
    await page.waitForFunction(()=>!document.querySelector('#telemetry .cutscene:not([hidden])'))
    await page.keyboard.up(code)
  }
  const intro='.story-hud[data-phase="intro"],.story-hud[data-phase="drive"]'
  // The standalone reel goes straight to the flock. The full first chapter
  // hands the player the car, then cuts to the blackout at the last gate.
  const firstChapter=async players=>{
    // A screenshot can take longer than a short title on the fast display
    // clock. Read each cut as it arrives, before a rival can steal a prize.
    const trace=await page.evaluateHandle(()=>{
      const record={cards:[],loading:false}
      const observer=new MutationObserver(changes=>{
        if(document.body.dataset.screen==='loading'||changes.some(c=>c.oldValue==='loading'))record.loading=true
        const lap=document.querySelector('.opening-lap')
        if(lap&&record.pockets===undefined)record.pockets=[...lap.children].filter(p=>p.getBoundingClientRect().width>0).length
        const title=document.querySelector('.cutscene[data-scene="s01-myrkrid"] .cutscene-title:not([hidden]) h1')
        const text=title?.ariaLabel||title?.textContent
        if(text&&record.cards.at(-1)!==text)record.cards.push(text)
        const hud=document.querySelector('.story-hud')
        if(hud&&!record.first)record.first={phase:hud.dataset.phase,speed:Number(hud.querySelector('.story-speed strong').textContent),
          words:hud.querySelector('[data-words]').textContent}
      })
      observer.observe(document.body,{attributes:true,attributeFilter:['data-screen'],attributeOldValue:true})
      observer.observe(document.querySelector('#telemetry'),{childList:true,subtree:true})
      return {record,observer}
    })
    await hold('ArrowUp')
    await page.waitForSelector('.opening-lap,'+intro,{state:'attached'})
    const lap=page.locator('.opening-lap')
    if(!await lap.count()) {
      await trace.evaluate(({observer})=>observer.disconnect())
      await trace.dispose()
      return false
    }
    assert.deepEqual(await seen(),players===1?['i-fyrra']:['i-fyrra','s01-myrkrid'])
    assert.equal(await trace.evaluate(({record})=>record.pockets),3,'all three prizes show on the first frame')
    await snap('lap-'+players)
    if(players===1) {
      await page.keyboard.down('ArrowUp')
      try {
        await page.waitForSelector('#telemetry .cutscene[data-scene="s01-myrkrid"]:not([hidden])',{timeout:180000})
        // Driving across the line with the pedal down must not skip the film.
        await frames(20)
        assert.equal(await ring(),0)
      } finally {await page.keyboard.up('ArrowUp')}
    } else {
      // The driving controls reserve Confirm for a prize. Pause has a
      // separate way on to the next scene, just as it does during a film.
      await key('Escape')
      await screen('field-pause')
      await click('story-skip-lap')
    }
    await showing('s01-myrkrid')
    assert.equal(await lap.count(),0)
    await snap('blackout-'+players)
    if(players===1) {
      await page.waitForFunction(({record})=>record.cards.length>0,trace,{timeout:90000})
      await snap('card')
    } else {
      await frames(3)
      await hold('ArrowUp')
    }
    await page.waitForSelector(intro,{timeout:90000})
    const {cards,loading,first}=await trace.evaluate(({record,observer})=>{observer.disconnect();return record})
    await trace.dispose()
    if(players===1)assert.deepEqual(cards,['The Neon Night','The spring after'])
    assert.equal(loading,false,'the road never gives way to a loading screen')
    assert.equal(first.phase,'drive')
    assert.equal(first.speed,22,'6 m/s at the cut into sheep')
    // The call comes when the lens has landed. The first record may be from before it or from its first line.
    assert.ok(!first.words || first.words.includes('Aron Máni'),first.words)
    await page.waitForFunction(()=>document.querySelector('.story-hud [data-words]')?.textContent.includes('Aron Máni'))
    assert.equal(await page.locator('.story-hud [data-face] .handset').count(),1)
    return true
  }
  const chapters=async players=>{
    await click('story',players)
    await screen('story-setup')
    await click('story-continue')
    await screen('story-atlas')
    await click('atlas-year')
    await screen('story')
  }

  await chapters(1)
  assert.equal(await page.locator('.story-bio').count(),0,'no film house before the first film')
  await click('story-0')
  await showing('i-fyrra')
  assert.deepEqual(await seen(),[])
  // The drive's own panels are not there, and Confirm and a tap change nothing.
  assert.equal(await page.locator('.story-hud').count(),0)
  await frames(12)
  await key('Enter')
  await page.keyboard.down('ArrowUp');await frames(3);await page.keyboard.up('ArrowUp')
  await frames(3)
  await showing('i-fyrra')
  await page.waitForFunction(()=>document.querySelector('.cutscene-caption span').textContent.includes('Neon Night'))
  await snap('film')
  // Pause stops the film and goes on from the same second.
  await key('Escape')
  await screen('field-pause')
  assert.equal(await film.isVisible(),false)
  assert.equal(await action('story-road').count(),0)
  assert.equal(await action('story-retry').count(),0)
  await snap('pause')
  await click('field-resume')
  await showing('i-fyrra')
  // Held: the ring fills, let go it empties, held on it leaves the film.
  await page.keyboard.down('ArrowUp')
  await page.waitForFunction(()=>Number(document.querySelector('.cutscene-skip').style.getPropertyValue('--ring'))>.2)
  await page.keyboard.up('ArrowUp')
  await page.waitForFunction(()=>Number(document.querySelector('.cutscene-skip').style.getPropertyValue('--ring'))===0)
  await showing('i-fyrra')
  const lap=await firstChapter(1)
  const entries=lap?['i-fyrra','s01-myrkrid']:['i-fyrra']
  assert.deepEqual(await seen(),entries)
  await snap('chapter')
  await key('Escape')
  await screen('field-pause')
  await click('story-retry')
  await page.waitForSelector('.story-hud[data-phase="intro"]')
  assert.equal(await film.count(),0,'starting a chapter over skips its film')

  // The film house.
  await key('Escape')
  await screen('field-pause')
  await click('story-menu')
  await screen('story')
  await snap('logbook')
  await click('films')
  await screen('films')
  assert.equal(await focused(),'film-i-fyrra')
  assert.equal(await page.locator('.bio-film').count(),entries.length)
  if(lap)assert.equal(await action('film-s01-myrkrid').count(),1)
  await page.waitForFunction(()=>!document.querySelector('.ui-ghost'))
  const picture=action('film-i-fyrra').locator('.bio-frame img')
  await picture.evaluate(image=>image.decode())
  assert.ok(await picture.evaluate(image=>image.naturalWidth)>600)
  await snap('film-house')
  await key('Enter')
  await showing('i-fyrra')
  // A replay comes back to its own picture without launching the drive.
  if(!lap) {
    await showing('year-turns')
    await snap('card')
  }
  await page.waitForSelector('body[data-screen="films"]',{timeout:90000})
  assert.equal(await focused(),'film-i-fyrra')
  assert.deepEqual((await seen()).sort(),lap?entries:['i-fyrra','year-turns'])
  if(lap) {
    await click('film-s01-myrkrid')
    await showing('s01-myrkrid')
    await frames(3)
    await hold('ArrowUp')
    await screen('films')
    assert.equal(await focused(),'film-s01-myrkrid')
    assert.deepEqual(await seen(),entries)
    await action('film-i-fyrra').focus()
  }
  await key('Enter')
  await showing('i-fyrra')
  await key('Escape')
  await screen('field-pause')
  await click('film-skip')
  await screen('films')
  await key('Escape')
  await screen('story')
  await key('Escape')
  await screen('story-atlas')
  await key('Escape')
  await screen('story-setup')
  await key('Escape')
  await screen('players')
  await key('Escape')
  await screen('home')

  // Two players in Icelandic: the second seat's own pedal is enough. The chapter
  // has a checkpoint now only if its drive began, so start from a clean book.
  await page.evaluate(()=>{localStorage.removeItem('sandur.story.year.v1');localStorage.setItem('sandur.language','is')})
  await page.reload()
  await screen('home')
  await chapters(2)
  await click('story-0')
  await showing('i-fyrra')
  await page.waitForFunction(()=>document.querySelector('.cutscene-caption span').textContent.includes('Neonnóttin'))
  await snap('two-players')
  // Pause waits in the upper bar, whole and off the picture.
  const bar=(800-1280/2.39)/2, place=await page.locator('.pause-icon').boundingBox()
  assert.ok(place && place.y>=0 && place.y+place.height<=bar,'Pause stands at '+JSON.stringify(place))
  assert.ok(await page.evaluate(({x,y})=>!!document.elementFromPoint(x,y)?.closest('.pause-icon'),{x:place.x+place.width/2,y:place.y+place.height/2}))
  assert.equal(await ring(),0)
  assert.equal(await firstChapter(2),lap)
  assert.deepEqual(await seen(),lap?entries:['i-fyrra','year-turns'])
  // ?films=0 opens the chapter at once, for a check that is about the drive.
  await page.evaluate(()=>localStorage.removeItem('sandur.story.year.v1'))
  await page.goto(page.url().split('?')[0]+'?films=0')
  await screen('home')
  await chapters(1)
  await click('story-0')
  await page.waitForSelector('.story-hud[data-phase="intro"]')
  assert.equal(await film.count(),0)
  assert.equal(await page.locator('.opening-lap').count(),0)
  if(lap)console.log('films: throttle-only opening lap, Myrkrið, two title cards, lap skip and both replays passed')
  console.log('films: first viewing, tap, pause, hold, chapter, film house, replay, two players and ?films=0 all hold')
})
