// Run after npm run build. The ten levers of Hringurinn okkar in the real
// game: the map opens on the one that waits, the pedal pulls it, the sign is
// saved and the map comes back with it lit. The missions are seeded as done,
// as they are for a family that played before the signs existed.
import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'
import { inHand } from './menu-rows.mjs'

const places=['brekka','astun','bales','saebol','hall','airstrip','alfadalur','hraun','gudnabud','bridge']
const pages=['sheep','mow','rake','bale','wrap','rubbish','feed','bonfire','snowmobile','rally']
const events=['cup-1','cup-2','cup-3','chase','trap-a','trap-b','neon-cup','road-624']
const visits=['christmas','roadworks','shepherd','fishing','birds','kubb','bakery','quad','six','sled','heli','plane','haywing','plough']
await checkRenderer('neon',async({page,action,click,key,screen,shot})=>{
  const focused=()=>page.evaluate(inHand)
  const lamps=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sandur.saga.lamps.v1')??'[]'))
  const lit=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sandur.neon.v1')??'{"lit":[]}').lit)
  const state=name=>page.waitForSelector('.neon-lever[data-state="'+name+'"]')
  const frames=n=>page.evaluate(async count=>{for(let i=0;i<count;i++)await new Promise(requestAnimationFrame)},n)
  const glError=()=>page.evaluate(()=>document.querySelector('#scene canvas').getContext('webgl2').getError())
  const seed=(language,completed,stamps,signs=[],driven=[],duels={})=>page.evaluate(([language,completed,stamps,signs,driven,duels])=>{
    localStorage.removeItem('sandur.saga.lamps.v1')
    localStorage.setItem('sandur.language',language)
    localStorage.setItem('sandur.story.year.v1',JSON.stringify({completed,active:null,checkpoints:{}}))
    localStorage.setItem('sandur.story.valley.v1',JSON.stringify({last:'year',records:Object.fromEntries(stamps.map(id=>[id,1]))}))
    localStorage.setItem('sandur.neon.v1',JSON.stringify({lit:signs}))
    localStorage.setItem('sandur.story.events.v1',JSON.stringify(driven))
    localStorage.setItem('sandur.kappalisti.v1',JSON.stringify(duels))
  },[language,completed,stamps,signs,driven,duels])
  const open=async players=>{
    await page.reload()
    await screen('home')
    await click('story',players)
    await screen('story-setup')
    await click('story-continue')
    // What comes next stands on both sides of the screen: here it is followed on the map.
    await screen('shelf')
    await key('m')
    await screen('story-atlas')
  }

  // A new family: the map opens on the first job, and no lever waits.
  await seed('is',[],[])
  await open(1)
  assert.equal(await focused(),'atlas-year')
  assert.equal(await page.locator('.sa-lever').count(),0)
  assert.equal(await page.locator('[data-atlas-sign][data-lit]').count(),0)
  assert.deepEqual(await lamps(),[])
  await shot('map-first')

  // The first lever, alone: a tap throws sparks and lights nothing.
  await seed('is',['sheep'],[])
  await open(1)
  assert.equal(await focused(),'lever-brekka')
  assert.deepEqual(await lamps(),['sheep'])
  await shot('map-lever')
  await key('Enter')
  await screen('field')
  await state('hold')
  await page.keyboard.down('ArrowUp')
  await frames(3)
  await page.keyboard.up('ArrowUp')
  await page.waitForFunction(()=>document.querySelector('.nl-live')?.textContent)
  assert.deepEqual(await lit(),[])
  await shot('tap')
  // Pause keeps the scene. Start over puts the handle back up.
  await key('Escape')
  await screen('field-pause')
  assert.equal(await action('story-road').count(),0)
  await click('story-retry')
  await screen('field')
  await state('hold')
  await page.keyboard.down('ArrowUp')
  await state('lit')
  await page.keyboard.up('ArrowUp')
  assert.deepEqual(await lit(),['brekka'])
  await frames(14)
  await shot('lit')
  assert.equal(await glError(),0)
  // Back on the map the new sign glows and the trail goes on.
  await screen('story-atlas')
  assert.equal(await page.locator('.sa-fresh[data-atlas-sign="brekka"][data-lit]').count(),1)
  assert.equal(await focused(),'atlas-roadworks')
  await shot('map-after')
  await page.reload()
  await screen('home')
  assert.deepEqual(await lit(),['brekka'],'the sign was not saved')

  // Two players, every place: one pedal alone is never enough.
  await seed('en',pages,visits,[],events,Object.fromEntries([1,2,3,4,5,6,7,8].map(n=>[n,'gold'])))
  await open(2)
  const earned=await lamps()
  assert.deepEqual([...earned].sort(),[...pages,...visits].sort())
  for(const [i,place] of places.entries()) {
    assert.equal(await focused(),'lever-'+place)
    await key('Enter')
    await screen('field')
    await page.waitForSelector('.neon-lever:not([data-state="wait"])')
    assert.equal(await page.locator('.nl-hand').count(),2)
    await page.keyboard.down('KeyW')
    if(place!=='bridge') {
      await frames(14)
      assert.equal(await page.locator('.neon-lever').getAttribute('data-state'),'hold',place+' moved for one player')
    }
    await page.keyboard.down('ArrowUp')
    // The great switch is thrown by the rope team of its film, which saves the sign.
    if(place==='gudnabud')await page.waitForFunction(()=>document.querySelector('#telemetry .cutscene:not([hidden])')?.dataset.scene==='s09-end',null,{timeout:90000})
    else await state('lit')
    await page.keyboard.up('KeyW')
    await page.keyboard.up('ArrowUp')
    await frames(place==='gudnabud'?44:16)
    await shot('pair-'+place)
    assert.equal(await glError(),0)
    await screen('story-atlas')
    assert.deepEqual(await lit(),places.slice(0,i+1))
    console.log('Lever',i+1,place,'lit')
  }
  assert.equal(await page.locator('.sa-lever,[data-next]').count(),0)
  assert.equal(await page.locator('[data-atlas-sign][data-lit]').count(),10)
  assert.deepEqual(await lamps(),earned,'levers without jobs earned a lamp')
  await shot('map-all-lit')
  console.log('The first lever, its tap, pause and save, and all ten for two players passed')
})
