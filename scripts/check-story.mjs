// Run after npm run build. --portable uses the same inputs offline.
// --reduced-motion plays the English pages with camera effects switched off.
// No test APIs, synthetic positions, saved chapters or free rewards.
import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'

const ids=['sheep','mow','rake','bale','wrap','rubbish','feed','bonfire','snowmobile','rally']
// Count goals on each leg independently of the game code, including
// checkpoints which no longer require a stop or a button press.
const targets={
  sheep:[3,1],mow:[15,1],rake:[15,1],bale:[3,1],wrap:[3,1],rubbish:[3,1],
  feed:[1,3],bonfire:[2,1,1],snowmobile:[5,1],rally:[7,1],
}
const pickups={sheep:[0],bale:[0],wrap:[0],rubbish:[0],feed:[0,1],bonfire:[0]}
await checkRenderer('story', async ({page,action,click,key,profile,screen,shot})=>{
  const reduced=process.argv.includes('--reduced-motion')
  const version=(process.argv.includes('--portable')?'portable':'web')+(reduced?'-reduced':'')
  const snap=name=>shot(version+'-'+name)
  const focused=()=>page.evaluate(()=>document.activeElement?.dataset.act)
  const journal=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sandur.story.year.v1')))
  const carLamps=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sandur.saga.lamps.v1')??'[]'))
  const stamps=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sandur.plates.v1'))?.chapters)
  const driver=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sandur.driver.v1')))
  const seats=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sandur.story.seats.v1')))
  const frames=n=>page.evaluate(async count=>{
    for(let i=0;i<count;i++)await new Promise(requestAnimationFrame)
  },n)
  // One standard gamepad in the isolated browser. Leave a frame between the
  // two edges so both menu focus and the in-car dialogue see the button.
  const pad=(button,firstPoint=false)=>page.evaluate(async ({index,firstPoint})=>{
    const buttons=Array.from({length:18},()=>({value:0,pressed:false,touched:false}))
    const device={id:'Wireless Controller',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons}
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[device]})
    await new Promise(requestAnimationFrame)
    buttons[index]={value:1,pressed:true,touched:true}
    for(let i=0;i<120;i++) {
      await new Promise(requestAnimationFrame)
      if(!firstPoint || Number(document.querySelector('.story-page')?.dataset.score)>0)break
    }
    buttons[index]={value:0,pressed:false,touched:false}
    await new Promise(requestAnimationFrame)
  },{index:button,firstPoint})
  const phase=async name=>page.waitForSelector('.story-hud[data-phase="'+name+'"]')
  const hud=page.locator('.story-hud')
  const game=hud.locator('.story-page')
  const canvas=game.locator('canvas')
  const play=game.locator('.story-page-play')
  const instruction=play.locator('[data-instruction]')
  const words=hud.locator('[data-words]')
  const pause=async(useIcon=false)=>{
    if(useIcon)await click('field-pause')
    else await key('Escape')
    await screen('field-pause')
    assert.equal(await focused(),'field-resume')
    assert.equal(await hud.isVisible(),false)
  }
  async function dialogue(name,firstClick=false) {
    // The last intro line's natural end may already have started the drive.
    if(name==='intro')await page.waitForSelector('.story-hud[data-phase="intro"],.story-hud[data-phase="drive"]')
    else await phase(name)
    for(let i=0;await hud.getAttribute('data-phase')===name;i++) {
      assert.ok(i<20,'dialogue never reached the next phase')
      const current=await words.textContent()
      assert.ok(current)
      assert.doesNotMatch(await hud.locator('[data-name]').textContent(),/Aron Máni|Jói Afi/)
      if(firstClick && i===0)await click('story-advance')
      else await key('Enter')
      // The bonfire verse can hold the page between two lines. Its cut
      // hides the chapter HUD until the other side of the conversation.
      await page.waitForFunction(({name,current})=>document.body.dataset.screen!=='field' ||
        (!document.querySelector('#telemetry')?.hidden && (
          document.querySelector('.story-hud')?.dataset.phase!==name ||
          document.querySelector('.story-hud [data-words]')?.textContent!==current)),{name,current},{timeout:90000})
      if(await page.locator('body').getAttribute('data-screen')!=='field')break
    }
    if(name==='intro')await phase('drive')
    else await screen('field-finish')
  }
  // A saved page must reopen before the drive can continue. Resume with two
  // players and change language without seeding a profile or a checkpoint.
  async function reopenPage(checkpoint) {
    await snap('game-sheep-en')
    const prompt=await instruction.innerText()
    assert.deepEqual(await play.locator('kbd').allTextContents(),['V','W'])
    await pad(4,true)
    await pause()
    const score=Number(await game.getAttribute('data-score'))
    assert.ok(score>0 && score<Number(await game.getAttribute('data-total')),'pad should earn a point')
    assert.equal(await canvas.isVisible(),false)
    await frames(20)
    await click('field-resume')
    await canvas.waitFor()
    assert.equal(Number(await game.getAttribute('data-score')),score,'resume lost a point')
    await pause()
    await click('home')
    await screen('home')
    assert.equal(await game.count(),0)
    if(reduced) {
      await page.reload()
      await screen('home')
    } else await language()
    await click('story',2)
    await screen('story-setup')
    assert.equal(await page.locator('.seat-role').count(),2)
    await click('story-continue')
    await click('atlas-year')
    // The player count is asked on every visit and never stored.
    assert.equal((await seats()).players,undefined)
    assert.match(await action('story-0').getAttribute('aria-label'),reduced?/Continue/:/Halda áfram/)
    await click('story-0')
    await canvas.waitFor()
    assert.deepEqual((await journal()).active,checkpoint)
    if(!reduced)assert.notEqual(await instruction.innerText(),prompt)
    await pause()
    await snap('game-sheep-paused')
    await click('field-resume')
    await canvas.waitFor()
    await helpOnReplay(checkpoint)
  }
  async function playPage(id) {
    const checkpoint={id,step:id==='rally'?0:id==='bonfire'?2:1,target:0,game:true}
    assert.deepEqual((await journal()).active,checkpoint)
    assert.equal(await hud.getAttribute('data-game'),id)
    await canvas.waitFor()
    if(id==='sheep')await reopenPage(checkpoint)
    if(id==='rally') {
      await key('ArrowUp')
      await page.waitForSelector('.story-page[data-score="1"]')
      await pause(true)
      await click('story-page-replay')
      assert.equal(await focused(),'field-resume')
      await click('field-resume')
      await canvas.waitFor()
      assert.equal(await game.getAttribute('data-score'),'1')
      await pause()
      await click('story-retry')
      assert.equal(await focused(),'field-resume')
      await click('story-confirm-chapter')
      await dialogue('intro')
      await canvas.waitFor()
      assert.deepEqual((await journal()).active,checkpoint)
    }
    await frames(4)
    assert.equal(await game.getAttribute('data-score'),'0')
    const total=Number(await game.getAttribute('data-total'))
    assert.ok(total>0,id+' needs a visible goal')
    assert.equal(await game.getAttribute('data-motion')!==null,!reduced)
    assert.equal(await game.locator('[data-pips] i').count(),total)
    assert.deepEqual(await play.locator('kbd').allTextContents(),id==='sheep'?['Enter','W']:['V','↑'])
    const title=await game.locator('[data-page-title]').innerText()
    const hint=await instruction.innerText()
    const caption=await words.innerText()
    assert.ok(title && hint && caption)
    if(id==='rally')assert.match(caption,/Aron Máni, (þú ræsir|you start the race)!/)
    assert.equal(await canvas.getAttribute('aria-label'),title+' · '+hint)
    for(const part of [canvas,play]) {
      const rect=await part.boundingBox()
      const {width,height}=page.viewportSize()
      assert.ok(rect && rect.x>=0 && rect.y>=0 && rect.x+rect.width<=width && rect.y+rect.height<=height,
        id+' clips '+JSON.stringify(rect))
    }
    await snap('game-'+id)
    if(id==='bonfire') {
      // The page precedes Pause in the tab order. A short Space press on
      // its button should play one note even though Space is the handbrake.
      await key('Shift+Tab')
      await page.waitForSelector('.story-page-play:focus')
      await key('Space')
      await page.waitForSelector('.story-page[data-score="1"]')
    }
    if(id==='rubbish') {
      // Drop the first bottle over the can bag. The child gets a bounce
      // and the bottle still ends up in the right place.
      const {width,height}=await canvas.boundingBox()
      await canvas.click({position:{x:width*.22,y:height*.75}})
      await page.waitForSelector('.story-page[data-score="1"]')
    }
    if(id==='rally') {
      for(let i=1;i<total;i++) {
        await key('v')
        await page.waitForSelector('.story-page[data-score="'+i+'"]')
      }
      await snap('game-rally-lights')
    }
    const button=id==='sheep'?'Enter':id==='mow'?'pointer':id==='rake'?'ArrowUp':'v'
    if(button==='pointer') {
      await play.hover()
      await page.mouse.down()
    } else await page.keyboard.down(button)
    try {
      await page.waitForFunction(({total,caption})=>{
        const g=document.querySelector('.story-hud[data-game] .story-page[data-won]')
        return g?.querySelector('[data-words]')?.innerText===caption &&
          g.querySelectorAll('.inked').length===total && Number(g.dataset.score)===total &&
          !JSON.parse(localStorage.getItem('sandur.story.year.v1')).active.game
      },{total,caption})
      // Let the final note, shell or flag appear during the 1.4 s cheer.
      await frames(4)
      await snap('game-'+id+'-won')
      await page.waitForFunction(()=>!document.querySelector('.story-hud')?.dataset.game)
    } finally {
      if(button==='pointer')await page.mouse.up()
      else await page.keyboard.up(button)
    }
    assert.equal(await canvas.isVisible(),false)
    if(id==='bonfire') {
      assert.equal(await words.textContent(),'','cocoa greeting played before reaching the lookout')
      assert.equal(await hud.locator('.story-voice').isVisible(),false)
      assert.ok(await hud.locator('[data-task]').innerText())
    } else {
      const next=await words.innerText()
      assert.ok(next && next!==caption,id+' lost the next driving cue')
    }
    assert.equal(await hud.getAttribute('data-boost'),null,id+' carried boost through the page')
    assert.deepEqual((await journal()).active,{id,step:checkpoint.step,target:0})
    console.log('Story game',id,title,button,total+'/'+total)
    if(id==='sheep') {
      await pause()
      await click('story-swap')
      await screen('field')
      // The badge is drawn on the first frame after the pause menu closes.
      await page.waitForSelector('.story-seat-hud .seat-badge:first-child[data-seat="P2"]')
    }
  }
  // Sample inside the page. A short pickup can be over between two Playwright
  // calls, particularly with the accelerated display clock. Read the real
  // journal and the rendered HUD together without writing to either.
  const observeDrive=firstCall=>page.evaluate(async firstCall=>{
    const h=document.querySelector('.story-hud'), seen=[]
    const text=()=>h.querySelector('[data-words]').textContent
    const voice=h.querySelector('.story-voice'), assist=h.querySelector('.story-assist')
    const coop=document.querySelectorAll('.story-seat-hud .seat-badge').length===2
    const until=performance.now()+120000
    let cue=text()
    for(;;) {
      if(document.body.dataset.screen!=='field')throw Error('Left the field while driving')
      const active=JSON.parse(localStorage.getItem('sandur.story.year.v1')).active
      if(h.dataset.phase==='outro' || h.dataset.game || firstCall && active?.target===1)
        return {seen,cue,active,phase:h.dataset.phase,game:h.dataset.game,
          line:text(),remote:!!voice.querySelector('.handset'),hidden:voice.hidden,
          helper:h.hasAttribute('data-can-help') || h.hasAttribute('data-helped') || !assist.hidden}
      if(!active || performance.now()>until || h.dataset.cue==='item')
        throw Error('Stuck on '+JSON.stringify({active,cue:h.dataset.cue,text:text()}))
      cue=text()
      const {step,target}=active
      const quiet=active.id==='bonfire' && (step===2 || step===1 && h.dataset.cue!=='busy')
      if(voice.hidden!==quiet || !cue!==quiet || !h.querySelector('[data-task]').textContent)
        throw Error('Unexpected driving caption at '+JSON.stringify({active,cue,quiet}))
      if(quiet && (voice.querySelector('[data-name]').textContent || voice.querySelector('[data-face]').childNodes.length ||
        document.querySelector('#telemetry[data-transmitting]')))throw Error('Stale bonfire caller')
      const offer=coop && h.hasAttribute('data-can-help')
      if(coop && active.id==='bale' && step===0) {
        const seat=document.querySelector('.story-seat-hud')
        if(!assist.hidden || offer!==(seat.dataset.bale==='bale') || seat.dataset.bale==='tied' ||
          offer && (!seat.querySelector('[data-seat-item] svg[aria-label]') ||
                    !seat.querySelector('[data-seat-item] kbd')?.textContent))
          throw Error('Expected one hay roll and a helper key on approach at '+JSON.stringify(active))
      } else if(assist.hidden===offer || offer && (!assist.querySelector('b').textContent ||
        assist.querySelector('kbd').textContent!==document.querySelector('[data-seat-item] kbd')?.textContent))
        throw Error('Helper hint and seat disagree at '+JSON.stringify(active))
      let mark=seen.at(-1)
      if(!mark || step!==mark.step || target!==mark.target) {
        const dots=[...h.querySelectorAll('[data-track] i')]
        if(dots.findIndex(dot=>dot.classList.contains('now'))!==target)
          throw Error('Target and journal disagree at '+JSON.stringify(active))
        mark={step,target,offered:false,rolling:false,unloading:[]}
        seen.push(mark)
      }
      if(h.hasAttribute('data-helped'))throw Error('Unprompted helper bonus at '+JSON.stringify(active))
      if(h.hasAttribute('data-can-help'))mark.offered=true
      const progress=h.querySelector('.story-command i').style.transform
      if(h.dataset.cue==='busy') {
        if(progress && progress!==mark.unloading.at(-1))mark.unloading.push(progress)
      } else if(progress && progress!=='scaleX(0)' &&
        Number(h.querySelector('.story-speed strong').textContent)>0)mark.rolling=true
      await new Promise(requestAnimationFrame)
    }
  },firstCall)
  // Every drive leg uses the pedal alone. The rally opens with a starting
  // flag. All other pages must wait for fresh input after arriving at speed.
  async function drive(id,firstCall=false) {
    let played=false,throttle=id==='sheep'?'w':'ArrowUp'
    const seen=[]
    if(id!=='rally')await page.keyboard.down(throttle)
    try {
      for(;;) {
        const leg=await observeDrive(firstCall)
        seen.push(...leg.seen)
        if(firstCall) {
          assert.deepEqual(leg.active,{id:'sheep',step:0,target:1})
          assert.equal(leg.phase,'drive')
          assert.ok(!leg.game)
          break
        }
        assert.equal(leg.helper,false,id+' left a helper action on the page or reunion')
        if(id==='bonfire') {
          assert.equal(leg.hidden,false)
          assert.equal(leg.remote,false)
          assert.match(leg.line,leg.phase==='outro'?/Kakóið er tilbúið|Cocoa’s ready/:/Veldu nú lag|Pick a song/)
        }
        if(leg.phase==='outro')break
        assert.equal(leg.game,id)
        assert.ok(!played,id+' repeated the game')
        if(id==='sheep') {
          await frames(120)
          await page.waitForSelector('.story-page-play[data-release]')
          await snap('game-sheep-release')
        }
        assert.equal(await words.textContent(),leg.cue,id+' gave the next instruction too early')
        assert.equal(await game.getAttribute('data-score'),'0',id+' advanced without a fresh press')
        const heldHint=await instruction.innerText()
        await page.keyboard.up(throttle)
        if(id==='sheep') {
          await page.waitForSelector('.story-page-play:not([data-release])')
          assert.notEqual(await instruction.innerText(),heldHint)
        }
        await playPage(id)
        played=true
        throttle='ArrowUp'
        await page.keyboard.down(throttle)
      }
    } finally {await page.keyboard.up(throttle)}
    assert.equal(played,!firstCall,id+' skipped the game')
    const route=firstCall?[1]:targets[id]
    assert.deepEqual(seen.map(m=>[m.step,m.target]),
      route.flatMap((n,step)=>Array.from({length:n},(_,target)=>[step,target])),id+' missed a checkpoint')
    for(const mark of seen) {
      const label=id+' '+mark.step+'/'+mark.target
      const rolling=pickups[id]?.includes(mark.step)??false
      const unloading=mark.step===1 && ['wrap','rubbish','bonfire'].includes(id)
      if(rolling || unloading)assert.ok(mark.offered,label+' never offered help')
      if(rolling)assert.ok(mark.rolling,label+' did not work while moving')
      if(unloading)assert.ok(mark.unloading.length>1,label+' never showed automatic unloading progress')
      else assert.deepEqual(mark.unloading,[],label+' unexpectedly stopped for a tool')
    }
    if(firstCall)await snap('call')
    console.log('Pedal only',id,seen.length,'checkpoints',seen.filter(m=>m.rolling).length,'rolling pickups')
  }
  // On the reopened page, replay the trip with the second player using
  // Enter. Return to that same checkpoint before playing the game together.
  async function helpOnReplay(checkpoint) {
    await pause()
    await click('story-retry')
    await click('story-confirm-chapter')
    await dialogue('intro')
    await page.keyboard.down('w')
    try {
      await page.waitForFunction(()=>{
        const h=document.querySelector('.story-hud')
        return h?.hasAttribute('data-can-help') && !h.hasAttribute('data-helped') &&
          h.querySelector('.story-assist:not([hidden]) kbd')?.textContent==='Enter'
      })
      await key('Enter')
      await page.waitForFunction(()=>{
        const h=document.querySelector('.story-hud')
        const active=JSON.parse(localStorage.getItem('sandur.story.year.v1')).active
        return h?.hasAttribute('data-helped') && active?.id==='sheep' && active.target===1 &&
          /Teamwork|Samvinna/.test(h.querySelector('.story-spark span').textContent)
      })
      await snap('sheep-help')
      await canvas.waitFor()
    } finally {await page.keyboard.up('w')}
    assert.deepEqual((await journal()).active,checkpoint)
    console.log('Co-op helper earned the first sheep bonus on replay')
  }
  // Give P1 the twine, swap before the 16 m pickup and make sure P2 can
  // help independently. Retry the chapter so the full pedal-only test below
  // still covers all three rows with the original seat assignments.
  async function tryBaler() {
    const seat=page.locator('.story-seat-hud')
    await page.keyboard.down('ArrowUp')
    try {
      // Sample on the game's frame. At the accelerated display clock a
      // round trip through Playwright can miss the entire approach.
      await page.evaluate(async()=>{
        const panel=document.querySelector('.story-seat-hud')
        const item=()=>panel.querySelector('[data-seat-item]')
        const frame=()=>new Promise(requestAnimationFrame)
        for(let i=0;i<300 && panel.dataset.bale!=='bale';i++)await frame()
        if(panel.dataset.bale!=='bale' || item().querySelector('kbd')?.textContent!=='V')
          throw Error('P1 did not get the twine')
        for(const type of ['keydown','keyup'])
          window.dispatchEvent(new KeyboardEvent(type,{key:'v',code:'KeyV',cancelable:true}))
        await frame()
        if(panel.dataset.bale!=='tied' || item().hidden || item().querySelector('kbd') ||
          !item().querySelector('svg[aria-label]') || document.querySelector('.story-hud[data-helped]') ||
          parseInt(document.querySelector('.story-compass [data-distance]').textContent,10)<=16)
          throw Error('A prepared bale should be checked before it starts winding')
        document.querySelector('[data-act="field-pause"]').click()
      })
    } finally {await page.keyboard.up('ArrowUp')}
    await screen('field-pause')
    await click('story-swap')
    await screen('field')
    await page.waitForSelector('.story-seat-hud[data-bale="bale"]')
    assert.equal(await seat.locator('[data-seat-item] kbd').textContent(),'Enter')
    await pause()
    await click('story-swap')
    await screen('field')
    // Back on the road puts the tractor on its last mark, the start, 64 m
    // from the first row. Without it the prepared row is collected and the
    // compass points at the next one, about 30 m on.
    await pause()
    await click('story-road')
    await screen('field')
    await page.waitForFunction(()=>parseInt(document.querySelector('.story-compass [data-distance]').textContent,10)>=50)
    assert.deepEqual((await journal()).active,{id:'bale',step:0,target:0})
    // Away from any call, Kvitta (the recover key) sounds the tractor's horn.
    await page.waitForSelector('#telemetry:not([data-transmitting])',{state:'attached'})
    await key('r')
    await page.waitForSelector('#telemetry[data-horn="tractor"]',{state:'attached'})
    await pause()
    await click('story-retry')
    await pedalStart()
    console.log('The baler acknowledged the helper before pickup and cleared the press on swap')
  }
  // A fresh pedal press starts the drive at once. The welcome carries on
  // over the radio, without anyone pressing Next. The pedal is released at
  // once so the pedal-only drive below still sees every checkpoint.
  async function pedalStart() {
    await phase('intro')
    const first=await words.textContent()
    await page.keyboard.down('ArrowUp')
    try {await phase('drive')}
    finally {await page.keyboard.up('ArrowUp')}
    assert.equal(await words.textContent(),first,'the first line keeps playing on the move')
    // Kvitta answers a call carried on the move with the radio, not the horn.
    await key('r')
    await page.waitForSelector('#telemetry[data-horn="radio"]',{state:'attached'})
    assert.equal(await words.textContent(),first,'Kvitta on the move never skips a carried line')
    await page.waitForFunction(first=>document.querySelector('.story-hud [data-words]')?.textContent!==first,first)
    console.log('A fresh pedal press started the drive and the welcome carried on')
  }
  const language=async()=>{
    await Promise.all([page.waitForEvent('load'),click('language')])
    await screen('home')
  }
  await page.setViewportSize({width:928,height:522})
  if(reduced) {
    await click('settings')
    await click('motion')
    await key('Escape')
    await screen('home')
    assert.equal((await profile()).motion,false)
  }
  await language()
  assert.match(await action('story').textContent(),/Saga/)
  const racer=await driver()
  await click('story')
  await screen('story-setup')
  await click('story-aron')
  await click('story-plate')
  const lettering=(await action('story-plate').getAttribute('aria-label')).split(' · ').at(-1)
  await snap('seats')
  await click('story-continue')
  await screen('story-atlas')
  assert.equal((await seats()).first,'aron')
  assert.equal((await seats()).plate,lettering)
  assert.equal((await seats()).players,undefined)
  await snap('atlas')
  // Back on the road recovers the vehicle, so Pause offers it only where
  // a field takes the reset: the drone shepherds, but not baking, Kubb or
  // the road crew, where it would do the same as Resume.
  for(const [id,road] of [['bakery',false],['kubb',false],['roadworks',false],['shepherd',true]]) {
    await click('atlas-'+id)
    await screen('field')
    await pause()
    assert.equal(await action('story-road').count(),Number(road),id+' pause menu')
    await click('story-menu')
    await screen('story-atlas')
  }
  await click('atlas-year')
  await screen('story')
  assert.equal(await focused(),'story-0')
  assert.equal(await page.locator('.story-choice').count(),10)
  await pad(13)
  assert.equal(await focused(),'story-1')
  await pad(12)
  assert.equal(await focused(),'story-0')
  await snap('book')
  await click('garage')
  await screen('garage')
  await click('kit')
  const saved=await profile()
  assert.ok(saved?.car && saved.tunes[saved.car],'garage saved a real build')
  await click('story-menu')
  await screen('story')
  await click('story-0')
  // Chapter 1 opens with its film. A held pedal leaves it (check-films.mjs).
  await page.waitForSelector('#telemetry .cutscene:not([hidden])')
  await page.keyboard.down('ArrowUp')
  await page.waitForFunction(()=>!document.querySelector('#telemetry .cutscene:not([hidden])'))
  await page.keyboard.up('ArrowUp')
  await page.waitForSelector('.opening-lap,.story-hud[data-phase="intro"]')
  if(await page.locator('.opening-lap').count()) {
    await pause()
    await click('story-skip-lap')
    await page.waitForSelector('#telemetry .cutscene[data-scene="s01-myrkrid"]:not([hidden])')
    await pause()
    await click('film-skip')
    await phase('drive')
    assert.equal(await hud.locator('[data-face] .handset').count(),1)
    assert.deepEqual((await journal()).active,{id:'sheep',step:0,target:0})
    // A chapter retry still offers the full conversation, including button,
    // controller and pedal advance. The first drive above needs no confirm.
    await pause()
    await click('story-retry')
  }
  await phase('intro')
  assert.deepEqual(await driver(),racer,'choosing story seats edited the racing driver')
  const gpu=await page.evaluate(()=>{
    const gl=document.querySelector('#scene canvas').getContext('webgl2')
    const info=gl.getExtension('WEBGL_debug_renderer_info')
    return gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER)
  })
  console.log('Story renderer',gpu)
  if(process.env.SANDUR_BROWSER!=='chrome' && process.platform==='darwin')assert.match(gpu,/Metal/)
  assert.match(await words.textContent(),/Aron Máni/)
  await snap('intro')
  const opening=await words.textContent()
  await pad(1) // Wireless Controller is a DualShock 4. Circle confirms.
  assert.notEqual(await words.textContent(),opening,'controller confirm should turn the page')
  await dialogue('intro',true)
  await drive('sheep',true)
  await pause()
  const interrupted={id:'sheep',step:0,target:1}
  assert.deepEqual((await journal()).active,interrupted)
  await snap('pause')
  await click('field-resume')
  await screen('field')
  await key('r')
  await pause()
  assert.deepEqual((await journal()).active,interrupted)
  await click('story-menu')
  await screen('story')
  assert.equal(await hud.count(),0)
  assert.match(await action('story-0').getAttribute('aria-label'),/Halda áfram/)
  await key('Escape')
  await screen('story-atlas')
  await key('Escape')
  await screen('story-setup')
  await key('Escape')
  await screen('players')
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.act),'players-1')
  await key('Escape')
  await screen('home')
  await language()
  await click('story')
  await screen('story-setup')
  assert.equal(await action('story-aron').getAttribute('aria-pressed'),'true')
  await click('story-continue')
  await screen('story-atlas')
  await click('atlas-year')
  await screen('story')
  assert.match(await action('story-0').getAttribute('aria-label'),/Continue/)
  await click('story-0')
  await phase('drive')
  assert.deepEqual((await journal()).active,interrupted)
  await snap('resume')
  await pause()
  await click('story-retry')
  await phase('intro')
  assert.match(await words.textContent(),/finish line/)
  // Kvitta answers every parked intro line over the radio, the last one
  // too, although that press starts the drive.
  for(let i=0;await hud.getAttribute('data-phase')==='intro';i++) {
    assert.ok(i<20,'Kvitta never ended the introduction')
    await page.evaluate(()=>document.querySelector('#telemetry').removeAttribute('data-horn'))
    await key('r')
    await page.waitForSelector('#telemetry[data-horn]',{state:'attached'})
    assert.equal(await page.locator('#telemetry').getAttribute('data-horn'),'radio','Kvitta on intro line '+(i+1))
  }
  console.log('Controller focus, story seats, map, dialogue, pause, resume, reset, reload, translation and retry passed')
  for(const [i,id] of ids.entries()) {
    await dialogue('intro')
    assert.deepEqual((await journal()).active,{id,step:0,target:0,...(id==='rally'?{game:true}:{})})
    if(id==='bale')await tryBaler()
    if([1,6,7,8,9].includes(i))await snap(id)
    await drive(id)
    await phase('outro')
    assert.deepEqual((await journal()).completed,ids.slice(0,i+1))
    assert.deepEqual(await carLamps(),ids.slice(0,i+1),id+' did not light its lamp on the last pickup')
    assert.equal((await journal()).active,null)
    if([0,7,9].includes(i))await snap(id+'-outro')
    await dialogue('outro')
    const prize=await page.locator('.story-prize>span>strong').textContent()
    assert.ok(prize)
    assert.equal(await stamps(),i+1)
    // The trail leads on from the card. With the farm's gate open, that is
    // the first lever, whatever page has just been finished.
    assert.equal(await focused(),'lever-brekka')
    assert.deepEqual(await profile(),saved,'chapter changed garage or racing settings')
    assert.equal(await page.evaluate(()=>document.querySelector('#scene canvas').getContext('webgl2').getError()),0)
    console.log('Story chapter',i+1,id,prize)
    if(i===0) {
      await page.locator('.story-prize .plate-award').waitFor()
      await snap('prize')
      await click('story-retry')
      await phase('intro')
      await pause()
      await click('story-menu')
      await screen('story')
      assert.ok((await action('story-0').getAttribute('aria-label')).includes(prize))
      assert.equal(await stamps(),1)
      await click('story-1')
    } else if(i<9)await click('story-next')
  }
  await snap('final-prize')
  await key('Escape')
  await screen('story')
  assert.equal(await hud.count(),0)
  assert.match(await page.locator('.story-count').textContent(),/10 \/ 10/)
  await click('back')
  await screen('story-atlas')
  await click('back')
  await screen('story-setup')
  await click('back')
  await screen('players')
  await click('back')
  await screen('home')
  await page.reload()
  await screen('home')
  assert.deepEqual((await journal()).completed,ids)
  assert.deepEqual(await carLamps(),ids,'the lamp order changed on reload')
  assert.equal(await stamps(),10)
  assert.equal((await seats()).plate,lettering)
  assert.deepEqual(await driver(),racer)
  // Ljósin á Sæbóli on the pedal alone. Kvitta answers Bettý's call over
  // the radio, every drift falls, the lamps light one by one in road order,
  // and Bettý stays indoors until the tractor parks in her yard.
  await click('story')
  await screen('story-setup')
  await click('story-continue')
  await screen('story-atlas')
  await click('atlas-plough')
  await screen('field')
  await page.waitForSelector('.plough-run[data-phase="drive"][data-calling][data-line]')
  assert.match(await page.locator('.plough-run .story-words p').textContent(),/Sæból kallar|Sæból calling/)
  assert.match(await page.locator('.plough-run .story-speed span').textContent(),/Svara|Answer/)
  assert.ok(await page.locator('.plough-run .story-kvitta[data-radio]').count(),'Kvitta does not picture the handset while Bettý calls')
  // A child answers a while after the call appears, never inside the
  // opening squelch: at least one real second, and over a second of play.
  await page.waitForTimeout(1000)
  await frames(12)
  assert.ok(await page.locator('.plough-run[data-calling]').count(),'the call ended before the press')
  await key('r')
  await page.waitForSelector('#telemetry[data-horn="radio"]',{state:'attached'})
  await page.waitForSelector('.plough-run:not([data-calling])')
  await snap('plough-call')
  await page.keyboard.down('ArrowUp')
  let ploughed
  try {
    // A child leans on the stick for a few seconds; the run still finishes.
    await page.keyboard.down('ArrowLeft')
    try {await frames(40)} finally {await page.keyboard.up('ArrowLeft')}
    ploughed=await page.evaluate(async()=>{
      const h=document.querySelector('.plough-run'),lit=[],digits=new Set()
      const until=performance.now()+240000
      for(let frame=0;h.dataset.phase==='drive';frame++) {
        if(document.body.dataset.screen!=='field' || performance.now()>until)throw Error('The plough run stalled')
        if(h.hasAttribute('data-betty'))throw Error('Bettý came out before the tractor parked')
        if(h.hasAttribute('data-lights'))throw Error('The church lit before the tractor parked')
        const n=Number(h.dataset.lit)
        if(n!==lit.at(-1))lit.push(n)
        if(frame%5===0) {
          const walk=document.createTreeWalker(h,NodeFilter.SHOW_TEXT)
          for(let t=walk.nextNode();t;t=walk.nextNode()) {
            const parent=t.parentElement
            if(!/\p{N}/u.test(t.textContent) || parent.closest('.hud-assistive') || !parent.getClientRects().length)continue
            if(getComputedStyle(parent).visibility==='hidden')continue
            digits.add(t.textContent.trim())
          }
        }
        await new Promise(requestAnimationFrame)
      }
      return {lit,digits:[...digits],drifts:Number(h.dataset.drifts),phase:h.dataset.phase}
    })
  } finally {await page.keyboard.up('ArrowUp')}
  assert.equal(ploughed.phase,'outro')
  assert.equal(ploughed.drifts,10,'every drift falls on the pedal alone')
  assert.deepEqual(ploughed.digits,[],'the plough HUD shows a digit')
  assert.equal(ploughed.lit.at(-1),19)
  assert.ok(ploughed.lit.every((n,i)=>!i || n>ploughed.lit[i-1]),'lamps went out or skipped back '+ploughed.lit)
  // Mashing the finish key as the tractor parks hurries nothing.
  for(let i=0;i<8;i++){await key('Enter');await frames(1)}
  assert.equal(await page.locator('body').getAttribute('data-screen'),'field','a press ended the plough before the lights')
  await page.waitForSelector('.plough-run[data-phase="outro"][data-betty][data-lights]')
  assert.equal(await page.locator('body').getAttribute('data-screen'),'field','the plough ended as the lights came on')
  assert.equal((await page.evaluate(()=>JSON.parse(localStorage.getItem('sandur.story.plough.v1'))))?.ploughed,true)
  await frames(30)
  await snap('plough-lights')
  for(let i=0;await page.locator('body').getAttribute('data-screen')==='field';i++) {
    assert.ok(i<20,'the plough outro never finished')
    await key('Enter')
    await frames(12)
  }
  await screen('field-finish')
  const valley=await page.evaluate(()=>JSON.parse(localStorage.getItem('sandur.story.valley.v1')))
  assert.ok(Number.isInteger(valley.records.plough),'the plough stamp was not saved')
  assert.deepEqual(await carLamps(),[...ids,'plough'],'the stamp did not add its lamp after the ten book pages')
  await click('story-menu')
  await screen('story-atlas')
  assert.ok(await page.locator('[data-atlas-keepsake="plough"]').count()>0,'the plough keepsake is missing from the map')
  await snap('plough-stamp')
  console.log('Ljósin á Sæbóli: pedal only, Kvitta answered, lamps',ploughed.lit.join(' '),'stamp',valley.records.plough)
  console.log('Ten story chapters and games, co-op, souvenirs, plate rewards, the plough and return to menu passed',version)
},{confirmDriver:true})
