// npm run build && node scripts/check-training.mjs. Add --portable to play
// the single-file build offline. All driving is through browser inputs.
import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'
import { inHand, menuRows } from './menu-rows.mjs'

const lessons=['throttle','steer','brake','nitro','drift','pad','turbo','bale','tyre','oil','shield','magnet','gear','reset','camera']
const controls=['throttle','steer','brake','boost','handbrake','item','camera','reset','pause','restart','shiftUp','shiftDown','clutch']
const version=process.argv.includes('--portable')?'portable':'web'

for(const language of ['is','en']) await checkRenderer('aurora/practice',async({page,action,click,key,screen,shot,profile})=>{
  const is=language==='is'
  const title=is?'Æfingasvæði':'Training Ground'
  const item=is?'V':'K'
  const snap=name=>shot(version+'-'+language+'-'+name)
  const focus=()=>page.evaluate(inHand)
  const hud=page.locator('.training-hud')
  const cue=hud.locator('.training-cue')
  const binding=name=>page.locator('[data-training-binding="'+name+'"]')
  const otherSaves=()=>page.evaluate(()=>Object.fromEntries(Object.entries(localStorage).filter(([key])=>key!=='need-for-sandur.v1')))
  const fits=async locator=>{
    const clipped=await locator.evaluateAll(nodes=>nodes.filter(n=>{
      const r=n.getBoundingClientRect()
      return !r.width || !r.height || r.left<0 || r.top<0 || r.right>innerWidth || r.bottom>innerHeight
    }).map(n=>n.outerHTML.slice(0,120)))
    assert.deepEqual(clipped,[],language+' at 928 × 522')
  }
  await page.setViewportSize({width:928,height:522})
  // Use a non-default course and both record boards. Saving the sky from
  // the map before launch gives us the complete, normalized player profile.
  await page.evaluate(lang=>{
    localStorage.setItem('sandur.language',lang)
    localStorage.setItem('need-for-sandur.v1',JSON.stringify({
      courseVersion:5,track:'hraun',level:'club',motion:lang==='is',assist:lang==='en',
      light:lang==='is'?'sunset':'rain',winter:lang==='en',
      results:{hraun:{car:'volvo',place:1,wins:2,time:161.12}},
      assistedResults:{astun:{car:'cx30',place:2,wins:0,time:144.32}},
    }))
  },language)
  await page.reload()
  await screen('home')
  await page.evaluate(()=>document.fonts.ready)
  assert.equal(await page.locator('html').getAttribute('lang'),language)
  await click('map')
  await click('light')
  // Back over the number of players and More modes.
  for(const before of ['players','events','home']) {
    await key('Escape')
    await screen(before)
  }
  const saved=await profile()
  assert.equal(saved.track,'hraun')
  assert.equal(saved.light,is?'day':'aurora')
  assert.equal(saved.results.hraun.wins,2)
  assert.equal(saved.assistedResults.astun.place,2)
  if(!is) {
    await click('settings')
    await click('controls')
    await screen('controls')
    const io=id=>click('io-'+id)
    assert.equal(await menuRows(page).value('io-tab'),'Keyboard')
    await io('item')
    await io('bind')
    await key('k')
    await io('done')
    await click('back')
    await screen('settings')
    await key('Escape')
    await screen('home')
  }

  // Both button edges run inside the browser so a slow menu redraw never
  // turns one D-pad press into a repeat.
  await page.evaluate(()=>{
    const pad={id:'DualSense Wireless Controller',index:0,connected:true,mapping:'standard',
      axes:[0,0,0,0],buttons:Array.from({length:18},()=>({value:0,pressed:false,touched:false}))}
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]})
  })
  const button=(index,hold)=>page.evaluate(async ([i,v])=>{
    const b=navigator.getGamepads()[0].buttons[i]
    for(const value of v===undefined?[1,0]:[v]){
      b.value=value
      b.pressed=b.touched=value>.5
      await new Promise(requestAnimationFrame)
    }
  },[index,hold])
  const choose=async name=>{
    for(let i=0;i<12 && await focus()!==name;i++)await button(13)
    assert.equal(await focus(),name)
    await button(0)
  }
  await choose('events')
  await screen('events')
  assert.ok((await action('training').textContent()).includes(title))
  await fits(page.locator('.event-menu button'))
  await choose('training')
  await screen('driver')
  assert.equal(await focus(),'driver-confirm')
  await button(1)
  await screen('events')
  assert.equal(await focus(),'training')
  await snap('modes')
  await button(0)
  await screen('driver')
  await button(0)
  await screen('race')
  await hud.waitFor()
  await page.waitForSelector('.training-hud[data-device="controller"] [data-control="throttle"]')
  assert.equal((await cue.locator('[data-control="throttle"]').textContent()).trim(),'R2')
  assert.equal(await cue.locator('strong').textContent(),is?'Gefðu inn':'Accelerate')
  assert.equal(await hud.getAttribute('data-motion')!==null,saved.motion)
  assert.equal(await page.locator('[role="timer"]:visible,[data-lap]:visible').count(),0)
  assert.equal(await action('pause').getAttribute('aria-label'),is?'Hlé':'Pause')
  assert.deepEqual(await profile(),saved)
  const extras=await otherSaves()
  assert.ok(JSON.parse(extras['sandur.driver.v1']).plate)
  await snap('start')
  await button(7,1)
  await page.waitForFunction(()=>Number(document.querySelector('.training-speed')?.textContent)>35)
  await button(9)
  await screen('pause')
  await button(7,0)
  assert.equal(await focus(),'resume')
  assert.equal(await hud.isVisible(),false)
  await menuRows(page).still()
  assert.ok((await page.locator('#shore .sl-page:not([inert]) .sl-over').textContent()).includes(title))
  assert.equal(await hud.getAttribute('data-earned'),'1')
  const stopped=await hud.locator('.training-speed').textContent()
  await fits(page.locator('#shore .sl-page:not([inert]) .sl-name'))
  await snap('pause')
  await choose('training-controls')
  await screen('training-controls')
  assert.equal(await focus(),'back')
  assert.equal(await page.locator('h1').textContent(),is?'Stýringar':'Driving controls')
  assert.equal(await page.locator('[data-training-device]').textContent(),'DualSense')
  assert.equal(await binding('throttle').textContent(),'R2')
  assert.equal(await binding('item').textContent(),'L1')
  await button(7,.75)
  await page.waitForSelector('.is-held [data-training-binding="throttle"]')
  assert.equal(await page.locator('[data-percent="throttle"]').textContent(),'75%')
  await snap('pad')
  await button(7,0)
  await page.keyboard.down('w')
  await page.waitForFunction(()=>document.querySelector('[data-training-binding="throttle"]')?.textContent==='W / ↑')
  assert.equal(await page.locator('[data-training-device]').textContent(),is?'Lyklaborð':'Keyboard')
  assert.equal(await binding('item').textContent(),item)
  assert.equal(await binding('handbrake').textContent(),is?'Bilslá':'Space')
  assert.equal(await binding('pause').textContent(),'Esc / P')
  for(const name of controls)assert.ok(await binding(name).textContent(),name)
  await fits(page.locator('[data-training-binding],.training-controls button'))
  await snap('keyboard')
  await page.keyboard.up('w')
  assert.equal(await hud.locator('.training-speed').textContent(),stopped,'The car moved in the guide')
  if(is)await button(1)
  else await key('Escape')
  await screen('pause')
  assert.equal(await focus(),'training-controls')
  await click('resume')
  await screen('race')
  assert.equal(await hud.getAttribute('data-earned'),'1')
  const retry=async()=>{
    await key('Escape')
    await screen('pause')
    await click('restart')
    await screen('race')
    await page.waitForSelector('.training-hud[data-lesson="throttle"][data-earned="0"][data-rounds="0"]')
    assert.equal(await hud.locator('.training-speed').textContent(),'0')
    assert.equal((await cue.locator('[data-control="throttle"]').textContent()).trim(),'W')
  }
  await retry()
  await fits(cue)
  console.log(language,'Driver confirmation, R2, paused live controls, keyboard handoff, resume and retry passed')

  // React to each displayed cue on a frame boundary. Driving this loop
  // from Node can miss the item reveal or hold a turn too long on fast GPUs.
  const result=await page.evaluate(async item=>{
    const root=document.querySelector('.training-hud')
    const cue=root.querySelector('.training-cue')
    const held=new Set(), route=[], won=new Set(), items=new Set()
    let released=false, lastCue='', itemFrame=0
    const label=name=>cue.querySelector('[data-control="'+name+'"]')?.textContent.trim()
    function keys(wanted) {
      const send=(type,code)=>window.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true}))
      for(const code of held)if(!wanted.includes(code)){
        send('keyup',code)
        held.delete(code)
      }
      for(const code of wanted)if(!held.has(code)){
        send('keydown',code)
        held.add(code)
      }
    }
    try {
      for(let frame=0;frame<2400;frame++){
        if(document.body.dataset.screen!=='race')throw Error('Training ended at '+root.dataset.lesson)
        const {lesson,action,rounds,earned}=root.dataset
        if(Number(rounds)>0)return {route,won:[...won],items:[...items],earned,lesson}
        if(route.at(-1)!==lesson)route.push(lesson)
        const wanted=['KeyW']
        const headline=cue.querySelector('strong').textContent
        if(headline!==lastCue){
          const r=cue.getBoundingClientRect()
          if(!headline || !label(action))throw Error(lesson+' missing prompt for '+action)
          if(r.left<root.querySelector('.training-stars').getBoundingClientRect().right ||
             r.right>root.querySelector('.training-pause').getBoundingClientRect().left)
            throw Error(lesson+' overlaps another instrument: '+headline)
          lastCue=headline
        }
        // Corner assist may still be braking when the driver releases a
        // charged slide. Stay on the gas while the saved boost waits.
        if(lesson==='drift' && cue.dataset.gesture==='release')released=true
        if(lesson==='drift' && released && action==='handbrake' && cue.dataset.gesture==='hold')
          throw Error('The prompt asked for another slide while the boost was waiting')
        if(root.hasAttribute('data-success'))won.add(lesson)
        if(lesson==='pad' && action==='handbrake')wanted.push('Space')
        else if(!root.hasAttribute('data-success') && cue.dataset.gesture!=='release'){
          switch(action){
            case 'steer':wanted.push('Key'+label('steer'));break
            case 'brake':wanted.push('KeyS');break
            case 'boost':wanted.push('ShiftLeft');break
            case 'handbrake':if(!released)wanted.push('Space','Key'+label('steer'));break
            case 'item':
              if(label('item')!==item)throw Error(lesson+' showed '+label('item')+' instead of '+item)
              // A fresh press queues during the 0.55 s reveal. Do not let
              // the automatic fallback several seconds later hide a bad key.
              if(!items.has(lesson))itemFrame=frame
              if(frame-itemFrame>10)throw Error(lesson+' did not respond to '+item)
              items.add(lesson)
              wanted.push('Key'+item)
              break
            case 'reset':wanted.push('KeyR');break
            case 'camera':wanted.push('KeyC');break
          }
        }
        keys(wanted)
        await new Promise(requestAnimationFrame)
      }
      throw Error('Could not complete a loop, reached '+route.join(', '))
    } finally {keys([])}
  },item)
  assert.deepEqual(result.route,lessons)
  assert.deepEqual(result.items,lessons.slice(6,12))
  assert.deepEqual(result.won,lessons)
  assert.equal(result.earned,'15')
  assert.equal(result.lesson,'throttle')
  await page.waitForSelector('.training-hud[data-rounds="1"][data-lesson="steer"]')
  assert.equal(await hud.locator('.training-trail [data-earned]').count(),15)
  await snap('second-lap')
  // The only deliberate setting change in the lesson is a camera tap.
  const expected={...saved,camera:1}
  assert.deepEqual(await profile(),expected)
  await retry()
  await click('pause')
  await screen('pause')
  await click('home')
  await screen('home')
  assert.equal(await hud.count(),0)
  await page.reload()
  await screen('home')
  assert.deepEqual(await profile(),expected)
  assert.deepEqual(await otherSaves(),extras)
  await click('race')
  await screen('race')
  await page.waitForSelector('[data-speed]')
  assert.equal(await hud.count(),0)
  await key('Escape')
  await screen('pause')
  assert.match(await page.locator('#shore .sl-page:not([inert]) .sl-over').textContent(),/Hraun/)
  assert.equal(await action('training-controls').count(),0)
  await click('home')
  await screen('home')
  console.log(language,version,saved.light,'15 lessons, six items, second lap, restart, reload and Hraun race passed')
},{confirmDriver:true})
