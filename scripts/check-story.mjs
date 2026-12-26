// Run after npm run build. --portable uses the same inputs offline.
// --reduced-motion plays the English pages with camera effects switched off.
// No test APIs, synthetic positions, saved chapters or free rewards.
import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'
import { watchSpeech } from './what-is-said.mjs'
import { inHand } from './menu-rows.mjs'

const ids=['sheep','mow','rake','bale','wrap','rubbish','feed','bonfire','snowmobile','rally']
// Count goals on each leg independently of the game code, including
// checkpoints which no longer require a stop or a button press.
const targets={
  sheep:[3,1],mow:[15,1],rake:[15,1],bale:[3,1],wrap:[3,1],rubbish:[5,1],
  feed:[1,3],bonfire:[2,1,1],snowmobile:[5,1],rally:[7,1],
}
const pickups={sheep:[0],bale:[0],wrap:[0],rubbish:[0],feed:[0,1],bonfire:[0]}
await checkRenderer('story', async ({page,action,click,key,profile,screen,shot})=>{
  await watchSpeech(page)
  const reduced=process.argv.includes('--reduced-motion')
  const version=(process.argv.includes('--portable')?'portable':'web')+(reduced?'-reduced':'')
  const snap=name=>shot(version+'-'+name)
  const focused=()=>page.evaluate(inHand)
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
  // The page's sentence is spoken to assistive technology only; the child
  // sees one key sign and a finger on it.
  const instruction=()=>play.getAttribute('aria-label')
  // The line on the glass or under the page now: '' when nobody stands there.
  const line=()=>page.evaluate(()=>window.said()?.line??'')
  const spoken=async()=>(await (await page.waitForFunction(()=>window.said())).jsonValue()).line
  const pause=async(useIcon=false)=>{
    if(useIcon)await click('field-pause')
    else await key('Escape')
    await screen('field-pause')
    assert.equal(await focused(),'field-resume')
    assert.equal(await hud.isVisible(),false)
  }
  // No line waits for a key: each leaves by itself when it has been heard,
  // and Enter only hurries it. Read phase, screen and line in one go.
  async function dialogue(name) {
    // The last line's natural end may already have started the drive or
    // brought the prize.
    if(name==='intro')await page.waitForSelector('.story-hud[data-phase="intro"],.story-hud[data-phase="drive"]')
    else await page.waitForSelector('.story-hud[data-phase="outro"]',{state:'attached'})
    for(let i=0;;i++) {
      assert.ok(i<20,'dialogue never reached the next phase')
      const now=await page.evaluate(()=>{
        const h=document.querySelector('.story-hud')
        return {screen:document.body.dataset.screen,phase:h?.dataset.phase,name:h?.querySelector('[data-name]').textContent,current:h&&window.said()?.line}
      })
      if(now.screen!=='field' || now.phase!==name)break
      const {current}=now
      if(!current) {
        // The jingle of a finished place rings out before anybody answers, and a plate goes before the next one comes.
        await page.waitForFunction(name=>document.body.dataset.screen!=='field' ||
          document.querySelector('.story-hud')?.dataset.phase!==name ||
          !!window.said(),name)
        continue
      }
      assert.doesNotMatch(now.name,/Aron Máni|Jói Afi/)
      await key('Enter')
      // The bonfire verse can hold the page between two lines. Its cut
      // hides the chapter HUD until the other side of the conversation.
      await page.waitForFunction(({name,current})=>document.body.dataset.screen!=='field' ||
        (!document.querySelector('#telemetry')?.hidden && (
          document.querySelector('.story-hud')?.dataset.phase!==name ||
          window.said()&&window.said().line!==current)),{name,current},{timeout:90000})
      if(await page.locator('body').getAttribute('data-screen')!=='field')break
    }
    if(name==='intro')await phase('drive')
    else await screen('field-finish')
  }
  // A saved page must reopen before the drive can continue. Resume with two
  // players and change language without seeding a profile or a checkpoint.
  async function reopenPage(checkpoint) {
    await snap('game-sheep-en')
    const prompt=await instruction()
    assert.ok(prompt)
    // One player sees the key he drove here with.
    assert.deepEqual(await play.locator('kbd').allTextContents(),['W'])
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
    await screen('shelf')
    // The player count is asked on every visit and never stored.
    assert.equal((await seats()).players,undefined)
    assert.match(await action('story-0').getAttribute('aria-label'),reduced?/Continue/:/Halda áfram/)
    await click('story-0')
    await canvas.waitFor()
    assert.deepEqual((await journal()).active,checkpoint)
    if(!reduced)assert.notEqual(await instruction(),prompt)
    await pause()
    await snap('game-sheep-paused')
    await click('field-resume')
    await canvas.waitFor()
    await helpOnReplay(checkpoint)
  }
  // What stands on an illustrated page, read in one frame.
  const readPage=()=>page.evaluate(()=>{
    const h=document.querySelector('.story-hud'), g=h.querySelector('.story-page')
    const text=name=>g.querySelector('[data-'+name+']').textContent
    const picture=g.querySelector('canvas'), button=g.querySelector('.story-page-play')
    return {
      id:h.dataset.game,total:Number(g.dataset.total),motion:g.hasAttribute('data-motion'),
      pips:g.querySelectorAll('[data-pips] i').length,keys:[...button.querySelectorAll('kbd')].map(k=>k.textContent),
      title:text('page-title'),hint:button.getAttribute('aria-label'),caption:window.said()?.line??'',label:picture.getAttribute('aria-label'),
      clipped:[picture,button].map(part=>part.getBoundingClientRect()).filter(r=>
        !r.width || !r.height || r.x<0 || r.y<0 || r.right>innerWidth || r.bottom>innerHeight).map(r=>r.toJSON()),
    }
  })
  function checkPage(id,{total,motion,pips,keys,title,hint,caption,label,clipped,...at},silent=false) {
    assert.equal(at.id,id)
    assert.ok(total>0,id+' needs a visible goal')
    assert.equal(motion,!reduced)
    assert.equal(pips,total)
    // One key sign alone: the helper's, beside a finger. The pedal plays too.
    assert.deepEqual(keys,[id==='sheep'?'Enter':'V'])
    assert.ok(title && hint && (caption || silent))
    if(id==='rally')assert.match(caption,/Aron Máni, (þú ræsir|you start the race)!/)
    assert.equal(label,title+' · '+hint)
    assert.deepEqual(clipped,[],id+' clips')
    return {total,title,caption}
  }
  // The page is over and the road goes on with the next instruction.
  async function afterPage(id,step,caption,carried=false) {
    // Kolla's page is the last thing of its chapter: the ending follows.
    if(id==='feed')assert.ok((await journal()).completed.includes(id))
    else assert.deepEqual((await journal()).active,{id,step,target:0})
    assert.equal(await canvas.isVisible(),false)
    if(id==='bonfire') {
      assert.equal(await line(),'','cocoa greeting played before reaching the lookout')
      assert.ok(await hud.locator('.glass-strip b').innerText())
    } else if(!carried) {
      // Three seconds of road come first, then the next call. Under a held pedal the road goes on and is watched there.
      await page.waitForFunction(last=>{
        const next=window.said()?.line
        return next && next!==last
      },caption)
    }
  }
  // The pedal that drove here is never let go. It plays the page to its last
  // point and drives on from it: nobody has to find another key.
  async function carryPage(id,step) {
    // Whoever spoke on the road has just finished: the page may open without a word and be won before the next one.
    const {total,title,caption}=checkPage(id,await readPage(),true)
    const watch=page.evaluate(async()=>{
      const h=document.querySelector('.story-hud'), g=h.querySelector('.story-page'), scores=[]
      const until=performance.now()+60000
      let won
      while(h.dataset.game) {
        if(document.body.dataset.screen!=='field' || performance.now()>until)throw Error('A held pedal stopped at '+scores)
        const score=Number(g.dataset.score)
        if(score!==scores.at(-1))scores.push(score)
        if(g.hasAttribute('data-won'))won={caption:window.said()?.line??'',inked:g.querySelectorAll('.inked').length,
          game:!!JSON.parse(localStorage.getItem('sandur.story.year.v1')).active.game}
        await new Promise(requestAnimationFrame)
      }
      return {scores,won}
    })
    const [{scores,won}]=await Promise.all([watch,snap('game-'+id)])
    await afterPage(id,step,won.caption,true)
    assert.equal(scores.at(-1),total,id+' ended before its last point')
    assert.ok(scores.every((n,i)=>!i || n>scores[i-1]),id+' lost a point '+scores)
    // Whoever spoke as it opened may be done by now. Nobody else has begun.
    assert.deepEqual(won,{caption:caption&&won.caption?caption:won.caption,inked:total,game:false})
    console.log('Story game',id,title,'the pedal held from the road',total+'/'+total)
  }
  async function playPage(id,carried=false) {
    const checkpoint={id,step:id==='rally'?0:id==='bonfire'||id==='feed'?2:1,target:0,game:true}
    assert.deepEqual((await journal()).active,checkpoint)
    if(carried)return carryPage(id,checkpoint.step)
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
    // A page that opens a drive has its three silent seconds too, and then its words. The others may have been
    // told on the road already: then nobody speaks on them, and whoever waits for words sees the page play itself.
    if(id==='rally')await page.waitForFunction(()=>window.said())
    const {total,title,caption}=checkPage(id,await readPage(),id!=='rally')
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
        // Her line may be over by now. Nobody else has begun.
        return g && (!caption || (window.said()?.line??caption)===caption) &&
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
    await afterPage(id,checkpoint.step,caption)
    console.log('Story game',id,title,button,total+'/'+total)
    if(id==='sheep') {
      await pause()
      await click('story-swap')
      await screen('field')
      // The badge is drawn on the first frame after the pause menu closes.
      await page.waitForSelector('.story-seat-hud .seat-badge:first-child[data-seat="P2"]')
    }
  }
  // A pedal still down plays the page after a second's look, an eighth of a second at the accelerated display clock.
  // Take the foot off in the very frame the page opens, whatever a round trip through Playwright takes.
  const letGo=key=>page.evaluate(async key=>{
    while(!document.querySelector('.story-hud')?.dataset.game)await new Promise(requestAnimationFrame)
    window.dispatchEvent(new KeyboardEvent('keyup',{key,code:key==='w'?'KeyW':key,cancelable:true}))
  },key)
  // Sample inside the page. A short pickup can be over between two Playwright
  // calls, particularly with the accelerated display clock. Read the real
  // journal and the rendered HUD together without writing to either.
  const observeDrive=(firstCall,letGo)=>page.evaluate(async ({firstCall,letGo})=>{
    const h=document.querySelector('.story-hud'), seen=[]
    const text=()=>window.said()?.line??''
    const theirs=()=>h.querySelector('.glass-key[data-seat=helper]:not([hidden])')
    const coop=document.querySelectorAll('.story-seat-hud .seat-badge').length===2
    const until=performance.now()+120000
    const strip=h.querySelector('.glass-strip')
    // The pips in the order of the route, or the share of the one bar that more than five of them are.
    const reached=()=>parseInt(strip.querySelector('.glass-pips').getAttribute('aria-label'),10)
    let last=-1
    // The number a child sees on the round speedometer.
    const dial=()=>Number([...document.querySelectorAll('#telemetry .speedo .speedo-digits b')].map(b=>b.textContent).join(''))
    let cue=text(),heard=cue
    for(;;) {
      if(document.body.dataset.screen!=='field')throw Error('Left the field while driving')
      const active=JSON.parse(localStorage.getItem('sandur.story.year.v1')).active
      if(h.dataset.game && letGo)
        window.dispatchEvent(new KeyboardEvent('keyup',{key:letGo,code:letGo==='w'?'KeyW':letGo,cancelable:true}))
      if(h.dataset.phase==='outro' || h.dataset.game || firstCall && active?.target===1)
        return {seen,cue,active,phase:h.dataset.phase,game:h.dataset.game,score:h.querySelector('.story-page').dataset.score,
          helper:h.hasAttribute('data-can-help') || h.hasAttribute('data-helped') || !!theirs()}
      if(!active || performance.now()>until || h.dataset.cue==='item')
        throw Error('Stuck on '+JSON.stringify({active,cue:h.dataset.cue,text:text()}))
      cue=text()
      const {step,target}=active
      const quiet=active.id==='bonfire' && (step===2 || step===1 && h.dataset.cue!=='busy')
      // The plate leaves half a second after its line. On a quiet stretch it never stands. A drive begins with
      // three seconds in which nobody speaks: no words yet, and no empty plate either.
      // Whoever still speaks when a quiet stretch begins is heard out.
      if(!quiet)heard=cue
      if(quiet && cue && cue!==heard || strip.hidden || !strip.querySelector('svg'))
        throw Error('Unexpected driving caption at '+JSON.stringify({active,cue,quiet}))
      const offer=coop && h.hasAttribute('data-can-help')
      // A roll can have its twine from further away than the rest, so there the key comes earlier.
      const key=theirs()
      if(offer && !key || key && (!key.querySelector('i svg') || key.querySelector('kbd').textContent!=='V') ||
        key && !offer && !['bale','sheep'].includes(active.id))
        throw Error('The helper is not shown their key at '+JSON.stringify(active))
      let mark=seen.at(-1)
      if(!mark || step!==mark.step || target!==mark.target) {
        // One more thing done on the strip for every mark on the way.
        if(mark && reached()!==last+1)throw Error('Strip and journal disagree at '+JSON.stringify({active,last,now:reached()}))
        last=reached()
        mark={step,target,offered:false,rolling:false,unloading:0}
        seen.push(mark)
      }
      if(h.hasAttribute('data-helped'))throw Error('Unprompted helper bonus at '+JSON.stringify(active))
      // No key to hold while the crew unloads by itself.
      const busy=h.dataset.cue==='busy'
      if(busy && h.querySelector('.glass-key:not([data-seat=helper]):not([hidden])'))
        throw Error('Unexpected key sign at '+JSON.stringify(active))
      // The offer of help ends the moment the tool begins its work.
      if(h.hasAttribute('data-can-help'))mark.offered=true
      else if(!busy && mark.offered && dial()>0)mark.rolling=true
      if(busy)mark.unloading++
      await new Promise(requestAnimationFrame)
    }
  },{firstCall,letGo})
  // On these pages the pedal stays down from the road through the page and
  // out on the road again. The others try every other way to play.
  const heldThrough=['wrap','feed','snowmobile']
  // Every drive leg uses the pedal alone. The rally opens with a starting
  // flag.
  async function drive(id,firstCall=false) {
    let played=false,throttle=id==='sheep'?'w':'ArrowUp'
    const seen=[]
    if(id!=='rally')await page.keyboard.down(throttle)
    try {
      for(;;) {
        const leg=await observeDrive(firstCall,heldThrough.includes(id)?undefined:throttle)
        // A pedal still down plays the page after a second's look at it.
        const carried=!!leg.game && heldThrough.includes(id)
        if(!carried)await page.keyboard.up(throttle)
        seen.push(...leg.seen)
        if(firstCall) {
          assert.deepEqual(leg.active,{id:'sheep',step:0,target:1})
          assert.equal(leg.phase,'drive')
          assert.ok(!leg.game)
          break
        }
        assert.equal(leg.helper,false,id+' left a helper action on the page or reunion')
        if(id==='bonfire') {
          // The jingle rings out first, and a page has its three silent seconds.
          const said=await (await page.waitForFunction(()=>window.said())).jsonValue()
          assert.equal(said.remote,false)
          assert.match(said.line,leg.phase==='outro'?/Kakóið er tilbúið|Cocoa’s ready/:/Veldu nú lag|Pick a song/)
        }
        if(leg.phase==='outro')break
        assert.equal(leg.game,id)
        assert.ok(!played,id+' repeated the game')
        assert.equal(leg.score,'0',id+' opened with a point already won')
        if(leg.cue)assert.ok(['',leg.cue].includes(await line()),id+' gave the next instruction too early')
        await playPage(id,carried)
        played=true
        throttle='ArrowUp'
        if(!carried)await page.keyboard.down(throttle)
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
      if(unloading)assert.ok(mark.unloading>1,label+' never unloaded by itself')
      else assert.equal(mark.unloading,0,label+' unexpectedly stopped for a tool')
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
          h.querySelector('.glass-key[data-seat=helper]:not([hidden]) kbd')?.textContent==='Enter'
      })
      await key('Enter')
      await page.waitForFunction(()=>{
        const h=document.querySelector('.story-hud')
        const active=JSON.parse(localStorage.getItem('sandur.story.year.v1')).active
        return h?.hasAttribute('data-helped') && active?.id==='sheep' && active.target===1
      })
      await snap('sheep-help')
      await letGo('w')
      await canvas.waitFor()
    } finally {await page.keyboard.up('w')}
    assert.deepEqual((await journal()).active,checkpoint)
    console.log('Co-op helper called the first sheep on replay')
  }
  // Give P1 the twine, swap before the 16 m pickup and make sure P2 can
  // help independently. Retry the chapter so the full pedal-only test below
  // still covers all three rows with the original seat assignments.
  async function tryBaler() {
    const twine=page.locator('.story-hud .glass-key[data-seat=helper]')
    await page.keyboard.down('ArrowUp')
    try {
      // Sample on the game's frame. At the accelerated display clock a
      // round trip through Playwright can miss the entire approach.
      await page.evaluate(async()=>{
        const theirs=()=>document.querySelector('.story-hud .glass-key[data-seat=helper]:not([hidden])')
        const frame=()=>new Promise(requestAnimationFrame)
        for(let i=0;i<300 && !theirs();i++)await frame()
        if(theirs()?.querySelector('kbd').textContent!=='V' || !theirs().querySelector('i svg'))
          throw Error('P1 did not get the twine')
        for(const type of ['keydown','keyup'])
          window.dispatchEvent(new KeyboardEvent(type,{key:'v',code:'KeyV',cancelable:true}))
        await frame()
        if(theirs() || document.querySelector('.story-hud[data-helped]'))
          throw Error('A prepared bale should be checked before it starts winding')
        document.querySelector('[data-act="field-pause"]').click()
      })
    } finally {await page.keyboard.up('ArrowUp')}
    await screen('field-pause')
    await click('story-swap')
    await screen('field')
    await twine.waitFor()
    assert.equal(await twine.locator('kbd').textContent(),'Enter')
    await pause()
    await click('story-swap')
    await screen('field')
    // Back on the road puts the tractor on its last mark, the start, 64 m
    // from the first row. Without it the prepared row is collected and the
    // next one is about 30 m on. From there no roll is near enough for its twine.
    await pause()
    await click('story-road')
    await screen('field')
    await twine.waitFor({state:'hidden'})
    assert.deepEqual((await journal()).active,{id:'bale',step:0,target:0})
    // Away from any call, Kvitta (the recover key) sounds the tractor's horn.
    // The call comes three seconds after the start and is answered by the radio. It sounds in real seconds while the
    // game's clock runs eightfold here, so keep pressing: whoever touches no key for half a minute is driven on.
    const heard=[]
    while(heard.at(-1)!=='tractor') {
      assert.ok(heard.length<150,'Kvitta never sounded the tractor\'s horn, only '+heard.join(' '))
      await page.evaluate(()=>document.querySelector('#telemetry').removeAttribute('data-horn'))
      await key('r')
      await frames(12)
      heard.push(await page.locator('#telemetry').getAttribute('data-horn') ?? '-')
    }
    console.log('Kvitta after the call: '+heard.join(' '))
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
    const first=await spoken()
    await page.keyboard.down('ArrowUp')
    try {await phase('drive')}
    finally {await page.keyboard.up('ArrowUp')}
    // It is heard out: nobody else begins meanwhile.
    assert.ok(['',first].includes(await line()),'the first line keeps playing on the move')
    // Kvitta answers a call carried on the move with the radio, not the horn.
    await key('r')
    await page.waitForSelector('#telemetry[data-horn="radio"]',{state:'attached'})
    assert.ok(['',first].includes(await line()),'Kvitta on the move never skips a carried line')
    await page.waitForFunction(first=>window.said()&&window.said().line!==first,first)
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
  assert.match(await action('story').textContent(),/Aron & Afi’s Adventures|Ævintýri Arons & Afa/)
  const racer=await driver()
  await click('story')
  await screen('story-setup')
  await click('story-aron')
  await click('story-plate')
  const lettering=(await action('story-plate').getAttribute('aria-label')).split(' · ').at(-1)
  await snap('seats')
  await click('story-continue')
  await screen('shelf')
  await key('m')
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
  await screen('shelf')
  assert.equal(await focused(),'story-0')
  assert.equal(await page.locator('.sh-card[data-act^="story-"]').count(),10)
  await pad(15)
  assert.equal(await focused(),'story-1')
  await pad(14)
  assert.equal(await focused(),'story-0')
  await snap('book')
  await click('garage')
  await screen('garage')
  await click('kit')
  const saved=await profile()
  assert.ok(saved?.car && saved.tunes[saved.car],'garage saved a real build')
  await click('story-menu')
  await screen('shelf')
  await click('story-0')
  // Chapter 1 opens with its film. A held pedal leaves it (check-films.mjs).
  await page.waitForSelector('#telemetry .cutscene:not([hidden])',{timeout:90000})
  await page.keyboard.down('ArrowUp')
  await page.waitForFunction(()=>!document.querySelector('#telemetry .cutscene:not([hidden])'))
  await page.keyboard.up('ArrowUp')
  await page.waitForSelector('.opening-lap,.story-hud[data-phase="intro"]')
  if(await page.locator('.opening-lap').count()) {
    await pause()
    await click('story-skip-lap')
    await page.waitForSelector('#telemetry .cutscene[data-scene="s01-myrkrid"]:not([hidden])',{timeout:90000})
    await pause()
    await click('film-skip')
    await phase('drive')
    // Nobody speaks while the lens lands and in the first three seconds of a drive: then the call comes, with its handset.
    await page.waitForFunction(()=>window.said()?.remote)
    assert.deepEqual((await journal()).active,{id:'sheep',step:0,target:0})
    // A chapter retry still offers the full conversation, including
    // controller and pedal advance. The first drive above needs no confirm.
    await pause()
    await click('story-retry')
  }
  await phase('intro')
  const greeting=await spoken()
  assert.deepEqual(await driver(),racer,'choosing story seats edited the racing driver')
  const gpu=await page.evaluate(()=>{
    const gl=document.querySelector('#scene canvas').getContext('webgl2')
    const info=gl.getExtension('WEBGL_debug_renderer_info')
    return gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER)
  })
  console.log('Story renderer',gpu)
  if(process.env.SANDUR_BROWSER!=='chrome' && process.platform==='darwin')assert.match(gpu,/Metal/)
  // Read at once: the page turns by itself while a busy Mac answers the two questions above.
  assert.match(greeting,/Aron Máni/)
  await snap('intro')
  const opening=await spoken()
  await pad(1) // Wireless Controller is a DualShock 4. Circle confirms.
  await page.waitForFunction(opening=>window.said()&&window.said().line!==opening,opening)
  await dialogue('intro')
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
  await screen('shelf')
  assert.equal(await hud.count(),0)
  assert.match(await action('story-0').getAttribute('aria-label'),/Halda áfram/)
  await key('Escape')
  await screen('story-setup')
  await key('Escape')
  await screen('players')
  assert.equal(await page.evaluate(inHand),'players-1')
  await key('Escape')
  await screen('home')
  await language()
  await click('story')
  await screen('story-setup')
  assert.equal(await action('story-aron').getAttribute('aria-pressed'),'true')
  await click('story-continue')
  await screen('shelf')
  assert.match(await action('story-0').getAttribute('aria-label'),/Continue/)
  await click('story-0')
  await phase('drive')
  assert.deepEqual((await journal()).active,interrupted)
  await snap('resume')
  await pause()
  await click('story-retry')
  await phase('intro')
  assert.match(await spoken(),/Where shall the finish be/)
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
  // The logbook shows a finished chapter with its souvenir.
  const souvenir=async(i,title)=>{
    const label=(await action('story-'+i).getAttribute('aria-label')).split(' · ')
    assert.equal(label[1],title)
    assert.match(label[2],/Spila aftur|Play again/)
    assert.equal(label.length,5,'no souvenir in the logbook: '+label)
    assert.ok(label[4])
  }
  for(const [i,id] of ids.entries()) {
    await dialogue('intro')
    assert.deepEqual((await journal()).active,{id,step:0,target:0,...(id==='rally'?{game:true}:{})})
    if(id==='bale')await tryBaler()
    if([1,6,7,8,9].includes(i))await snap(id)
    await drive(id)
    // The blanket has them within two seconds, and the last words go on over it: there may be no plate to see any more.
    await page.waitForSelector('.story-hud[data-phase="outro"]',{state:'attached'})
    assert.deepEqual((await journal()).completed,ids.slice(0,i+1))
    assert.deepEqual(await carLamps(),ids.slice(0,i+1),id+' did not light its lamp on the last pickup')
    assert.equal((await journal()).active,null)
    if([0,7,9].includes(i))await snap(id+'-outro')
    await dialogue('outro')
    // The medal hangs in the picture. On the glass: the name of the chapter,
    // one big door onwards and three small ones.
    const title=await page.locator('.win-card h2').textContent()
    assert.ok(title)
    assert.deepEqual(await page.locator('.win-card button').evaluateAll(all=>all.map(b=>b.dataset.act)),
      // Whoever was thrown into the air may be thrown again.
      // By the bonfire there is cocoa, and nobody is thrown.
      ['lever-brekka',...id==='bonfire'?[]:['party-again'],'story-retry','story-menu','home'])
    assert.equal(await stamps(),i+1)
    // The trail leads on from the card. With the farm's gate open, that is
    // the first lever, whatever page has just been finished.
    assert.equal(await focused(),'lever-brekka')
    assert.deepEqual(await profile(),saved,'chapter changed garage or racing settings')
    assert.equal(await page.evaluate(()=>document.querySelector('#scene canvas').getContext('webgl2').getError()),0)
    console.log('Story chapter',i+1,id,title)
    if(i===0) {
      await snap('prize')
      await click('story-retry')
      await phase('intro')
      await pause()
      await click('story-menu')
      await screen('shelf')
      assert.equal(await stamps(),1)
      await souvenir(i,title)
      await click('story-1')
    } else if(i<9) {
      // The card leads along the trail; the next chapter is a page on in
      // the logbook.
      await click('story-menu')
      await screen('shelf')
      // He sees the card he has just finished, in focus, and its photograph falls into place.
      assert.equal(await page.locator('.sh-landing').getAttribute('data-act'),'story-'+i)
      assert.equal(await focused(),'story-'+i)
      if(i===1)await snap('landed')
      console.log('photographs on the shelf',await page.locator('.sh-card .album-print').count())
      await souvenir(i,title)
      if(i===8) {
        // The last page waits for the bridge. The levers are check-neon.mjs's job: here the bridge is lit in the save.
        const shut=page.locator('[data-act="story-9"]')
        assert.equal(await shut.getAttribute('aria-disabled'),'true','the last page is open before the bridge glows')
        // A press is answered by a short shake and nothing else: no page opens and nobody loses his place.
        const box=await shut.boundingBox()
        await page.mouse.click(box.x+box.width/2,box.y+box.height/2)
        assert.equal(await shut.locator('.sh-face').evaluate(row=>row.getAnimations().length),1,'the shut page did not answer')
        await screen('shelf')
        assert.equal(await focused(),'story-9')
        assert.match(await page.locator('[data-preview="story-9"] h2').textContent(),/brúin|bridge/)
        // The same with the key.
        await page.waitForFunction(()=>!document.querySelector('[data-act="story-9"] .sh-face').getAnimations().length)
        await key('Enter')
        // The keys are read once for every picture, so the answer comes with the next one.
        await page.waitForFunction(()=>document.querySelector('[data-act="story-9"] .sh-face')?.getAnimations().length===1,null,{timeout:4000})
          .catch(()=>{throw Error('the key found another way in')})
        await screen('shelf')
        await snap('shut-page')
        await page.evaluate(()=>localStorage.setItem('sandur.neon.v1',JSON.stringify({lit:['bridge']})))
        await page.reload()
        await screen('home')
        await click('story',2)
        await screen('story-setup')
        await click('story-continue')
        await screen('shelf')
      }
      await click('story-'+(i+1))
      if(i===8) {
        // The reload has put Aron and Jói back in their first seats: change them as they were.
        await phase('intro')
        await pause()
        await click('story-swap')
        await screen('field')
      }
    }
  }
  await snap('final-prize')
  await key('Escape')
  await screen('shelf')
  await souvenir(9,await page.locator('[data-act="story-9"] .sh-name').textContent())
  assert.equal(await hud.count(),0)
  assert.match(await page.locator('#shelf-ring').textContent(),/10 \/ 10/)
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
  // Ljósin á Sæbóli on the pedal alone. Bettý calls over the radio and
  // Kvitta answers her, every drift falls, and the tractor parks in her yard.
  // Then the lights come on and the visit ends without a key. The lamps along
  // the road and Bettý at her door stand in the picture only, not on the
  // glass: test/plough-play.test.ts holds their order.
  await click('story')
  await screen('story-setup')
  await click('story-continue')
  await screen('shelf')
  await click('story-flip')
  await screen('story-atlas')
  await click('atlas-plough')
  await screen('field')
  await page.waitForSelector('.plough-run[data-phase="drive"]',{state:'attached'})
  const call=await (await page.waitForFunction(()=>window.said())).jsonValue()
  assert.match(call.line,/Sæból kallar|Sæból calling/)
  assert.ok(call.remote,'the call does not picture the handset')
  // The key of the horn is mounted beside it, and stands there only for the second of two.
  const caps=await page.locator('.plough-run .glass-key:visible kbd').allTextContents()
  assert.ok(caps.length===1 && caps[0],'one key sign on the road, not '+JSON.stringify(caps))
  // A child answers a while after the call begins, never inside the opening
  // squelch, and before Bettý stops waiting after nine seconds of play.
  await frames(12)
  await key('r')
  await page.waitForSelector('#telemetry[data-horn="radio"]',{state:'attached'})
  await snap('plough-call')
  await page.waitForFunction(()=>/Takk, elskurnar|Thank you, dears/.test(window.said()?.line))
  await page.keyboard.down('ArrowUp')
  let ploughed
  try {
    // A child leans on the stick for a few seconds; the run still finishes.
    await page.keyboard.down('ArrowLeft')
    try {await frames(40)} finally {await page.keyboard.up('ArrowLeft')}
    ploughed=await page.evaluate(async()=>{
      const h=document.querySelector('.plough-run'),gone=[],digits=new Set()
      const until=performance.now()+240000
      const tally=()=>h.querySelector('.glass-pips').getAttribute('aria-label').split(' / ').map(Number)
      const count=()=>{const n=tally()[0];if(n!==gone.at(-1))gone.push(n)}
      for(let frame=0;h.dataset.phase==='drive';frame++) {
        if(document.body.dataset.screen!=='field' || performance.now()>until)throw Error('The plough run stalled at '+gone)
        if(/Sjáið þið ljósin|Can you see the lights/.test(window.said()?.line))
          throw Error('The lights came on before the tractor parked')
        count()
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
      count()
      return {gone,digits:[...digits],drifts:tally()[1],phase:h.dataset.phase}
    })
  } finally {await page.keyboard.up('ArrowUp')}
  assert.equal(ploughed.phase,'outro')
  assert.equal(ploughed.drifts,10)
  assert.equal(ploughed.gone.at(-1),10,'every drift falls on the pedal alone')
  assert.ok(ploughed.gone.every((n,i)=>!i || n>ploughed.gone[i-1]),'a drift stood up again '+ploughed.gone)
  assert.deepEqual(ploughed.digits,[],'the plough HUD shows a digit')
  assert.equal((await page.evaluate(()=>JSON.parse(localStorage.getItem('sandur.story.plough.v1'))))?.ploughed,true)
  // Mashing the finish key as the tractor parks hurries nothing.
  for(let i=0;i<8;i++){await key('Enter');await frames(1)}
  assert.equal(await page.locator('body').getAttribute('data-screen'),'field','a press ended the plough before the lights')
  await page.waitForFunction(()=>/Sjáið þið ljósin|Can you see the lights/.test(window.said()?.line))
  assert.equal(await page.locator('body').getAttribute('data-screen'),'field','the plough ended as the lights came on')
  await snap('plough-lights')
  await screen('field-finish')
  const valley=await page.evaluate(()=>JSON.parse(localStorage.getItem('sandur.story.valley.v1')))
  assert.ok(Number.isInteger(valley.records.plough),'the plough stamp was not saved')
  assert.deepEqual(await carLamps(),[...ids,'plough'],'the stamp did not add its lamp after the ten book pages')
  await click('story-menu')
  await screen('story-atlas')
  assert.ok(await page.locator('[data-atlas-keepsake="plough"]').count()>0,'the plough keepsake is missing from the map')
  await snap('plough-stamp')
  console.log('Ljósin á Sæbóli: pedal only, Kvitta answered, drifts',ploughed.gone.join(' '),'stamp',valley.records.plough)
  console.log('Ten story chapters and games, co-op, souvenirs, plate rewards, the plough and return to menu passed',version)
},{confirmDriver:true})
