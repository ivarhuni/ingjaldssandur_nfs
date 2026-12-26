import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { checkRenderer } from './check-renderer.mjs'
import { inHand, rowOf } from './menu-rows.mjs'

// The shelf: every adventure in one place, and the map on the other side of it.
//   node scripts/check-shelf.mjs                 the presses from home, the walk through every card, there and back
//   node scripts/check-shelf.mjs --open          opens every single card and comes back to it (long)
//   node scripts/check-shelf.mjs --pictures      the screen at four sizes, two languages, five saves
//   --photos=<folder>                            pictures to lay on the finished cards, else plain colours
const flag=name=>process.argv.includes('--'+name)
const folder=process.argv.find(a=>a.startsWith('--photos='))?.slice(9)
const photographs=folder?await Promise.all((await readdir(folder)).filter(f=>f.endsWith('.jpg')).sort().map(async f=>'data:image/jpeg;base64,'+(await readFile(folder+'/'+f)).toString('base64'))):[]

const book=['sheep','mow','rake','bale','wrap','rubbish','feed','bonfire','snowmobile','rally']
const places=['christmas','roadworks','shepherd','fishing','birds','kubb','bakery','quad','six','sled','heli','plane','haywing','plough']
const missions=['moka','lopapeysan','thvottur-brekka','thvottur-fjos','kastalinn','grafa','motokross','kassabill','fjallaskutl','vindkarlinn','jol','jolakafbatur']
const signs=['brekka','astun','bales','saebol','hall','airstrip','alfadalur','hraun','gudnabud','bridge']
const events=['rung-8','rung-7','rung-6','rung-5','cup-1','cup-2','show','cup-3','rung-4','chase','trap-a','trap-b','rung-3','neon-cup','road-624']

await checkRenderer('shelf', async ({page,action,screen,key,shot})=>{
  const on=()=>page.evaluate(()=>({screen:document.body.dataset.screen,act:document.activeElement?.dataset.act}))
  const focused=act=>page.waitForFunction(act=>document.activeElement?.dataset.act===act,act,{timeout:8000}).catch(async()=>{throw Error('expected '+act+', found '+JSON.stringify(await on()))})
  const settle=(ms=400)=>page.waitForTimeout(ms)
  /** A save of its own, written before the game reads it. */
  const save=async({completed=[],checkpoints={},stamps=[],done=[],part={},lit=[],driven=[],photos=[],films=[],lang='is',last='year'}={})=>{
    await page.evaluate(async({completed,checkpoints,stamps,done,part,lit,driven,photos,films,lang,last,pictures})=>{
      const put=(key,value)=>localStorage.setItem(key,typeof value==='string'?value:JSON.stringify(value))
      for(const key of Object.keys(localStorage))if(key.startsWith('sandur.'))localStorage.removeItem(key)
      put('sandur.language',lang)
      if(films.length)put('sandur.cutscene.seen.v1',films)
      put('sandur.story.year.v1',{completed,active:null,checkpoints})
      put('sandur.story.valley.v1',{last,records:Object.fromEntries(stamps.map(id=>[id,1]))})
      put('sandur.missions.v1',{rows:Object.fromEntries([...done.map(id=>[id,{best:1}]),...Object.entries(part).map(([id,n])=>[id,{part:n}])])})
      put('sandur.neon.v1',{lit,repaired:false})
      put('sandur.story.events.v1',driven)
      const rows=[]
      for(const [i,id] of photos.entries()) {
        const c=document.createElement('canvas'),g=c.getContext('2d')
        c.width=224;c.height=168
        if(pictures.length) {
          const img=new Image();img.src=pictures[i%pictures.length];await img.decode()
          const share=Math.min(1,4/3*img.height/img.width), tall=Math.min(1,share*img.width/img.height*3/4)
          g.imageSmoothingQuality='high'
          g.drawImage(img,(1-share)/2*img.width,(1-tall)/2*img.height,share*img.width,tall*img.height,0,0,224,168)
        } else {g.fillStyle='hsl('+i*47+' 45% 55%)';g.fillRect(0,0,224,168);g.fillStyle='#dfe9d8';g.fillRect(0,110,224,58)}
        rows.push([id,c.toDataURL('image/jpeg',.64)])
      }
      if(rows.length)put('sandur.photos.v1',rows)
    },{completed,checkpoints,stamps,done,part,lit,driven,photos,films,lang,last,pictures:photographs})
    await page.reload()
    await screen('home')
    await page.evaluate(()=>document.fonts.ready)
    await settle(500)
  }
  let presses=0
  const press=async k=>{if(!/^Arrow/.test(k))presses++;await key(k)}
  /** One player from Home, with the keys alone. */
  const toShelf=async()=>{
    presses=0
    await page.evaluate(()=>document.querySelector('[data-act="story"]').focus())
    await press('Enter');await screen('players')
    await focused('players-1');await press('Enter');await screen('story-setup')
    await focused('story-continue');await press('Enter');await screen('shelf')
  }
  const cardsOf=()=>page.locator('.sh-card').evaluateAll(all=>all.map(c=>c.dataset.act))
  /** With the arrows, as a player goes. */
  const walkTo=async act=>{
    for(let i=0;i<48;i++) {
      const now=await page.evaluate(inHand)
      if(now===act)return
      const all=await cardsOf(), from=all.indexOf(now), to=all.indexOf(act)
      if(from<0) {await press('ArrowUp');continue}
      await press(to>from?'ArrowRight':'ArrowLeft')
    }
    throw Error('never came to '+act)
  }
  const field=async()=>{await page.waitForSelector('body[data-screen="field"],body[data-screen="race"],body[data-screen="loading"],.opening-lap',{timeout:120000})}
  // Out of whatever has begun, by its own pause menu.
  const leave=async()=>{
    for(let i=0;i<40;i++) {
      const {screen:s}=await on()
      if(s==='shelf'||s==='story-atlas')return s
      const out=page.locator(rowOf('story-menu'))
      if(await out.count()) {await out.first().click().catch(()=>{});await settle(300)}
      else {await key('Escape');await settle(500)}
    }
    throw Error('cannot get out of '+JSON.stringify(await on()))
  }

  if(flag('motion')) {
    // Frames out of the middle of the turn, each held still at its own moment.
    const at=async(ms,name)=>{
      await page.evaluate(ms=>{for(const a of document.getAnimations()) {a.pause();a.currentTime=ms}},ms)
      await shot(name+'-'+ms)
    }
    await page.setViewportSize({width:1512,height:982})
    await save({completed:book.slice(0,3),stamps:['shepherd'],lit:['brekka'],photos:['sheep','mow','shepherd']})
    await toShelf();await at(60,'arrive');await at(150,'arrive')
    await page.evaluate(()=>document.getAnimations().forEach(a=>a.play()));await settle(700)
    for(const [act,to] of [['atlas-bakery','story-atlas'],['atlas-bakery','shelf']]) {
      if(to==='story-atlas')await walkTo(act)
      await settle(500);await key('m');await screen(to)
      for(const ms of [40,90,160])await at(ms,'to-'+to)
      await page.evaluate(()=>document.getAnimations().forEach(a=>a.play()))
      await settle(700)
    }
    return
  }
  if(flag('pictures')) {
    const all=[...book,...places,...missions]
    const nearly={completed:book.slice(0,9),stamps:places.slice(0,13),done:missions.slice(0,9),lit:signs.slice(0,9),driven:events}
    const saves={
      fresh:{},
      some:{completed:book.slice(0,3),checkpoints:{bale:{id:'bale',step:1,target:0}},stamps:['shepherd','bakery','quad'],done:['jol','kastalinn'],lit:['brekka'],driven:[],photos:['sheep','mow','bakery','jol','kastalinn','quad']},
      lever:{completed:['sheep','mow'],stamps:places.filter(id=>['shepherd','bakery','christmas','quad'].includes(id)),lit:[],driven:events,photos:['sheep','shepherd']},
      nearly:{...nearly,photos:all.filter((_,i)=>i%7!==3)},
      bare:nearly,
    }
    const sizes=[[1512,982],[1920,1080],[1024,800],[390,844]]
    const only=process.argv.find(a=>a.startsWith('--only='))?.slice(7).split(',')
    for(const [name,data] of Object.entries(saves))for(const lang of ['is','en']) {
      if(only&&!only.includes(name)||flag('is')&&lang==='en')continue
      await page.setViewportSize({width:1512,height:982})
      await save({...data,lang})
      const kept=await page.evaluate(()=>[(localStorage.getItem('sandur.photos.v1')??'[]').length,JSON.parse(localStorage.getItem('sandur.photos.v1')??'[]').length,Object.keys(localStorage).reduce((n,k)=>n+k.length+localStorage.getItem(k).length,0)])
      console.log(name,'photographs '+kept[1]+', their characters '+kept[0]+', the whole save '+kept[2])
      await toShelf()
      for(const [width,height] of sizes) {
        await page.setViewportSize({width,height});await settle(900)
        await shot([name,lang,width].join('-'))
      }
      await page.setViewportSize({width:1512,height:982});await settle(300)
      {
        await key('m');await screen('story-atlas');await settle(900)
        for(const [width,height] of [...sizes,[1280,800]]) {await page.setViewportSize({width,height});await settle(600);await shot([name,'map',lang,width].join('-'))}
        await page.setViewportSize({width:1512,height:982});await key('m');await screen('shelf')
      }
      await key('Escape');await screen('story-setup');if(name==='fresh') {await settle(900);await shot('seats-'+lang)}
    }
    return
  }

  await save({lang:'is'})
  const rows=[]
  const note=(what,...more)=>{rows.push([what,presses,...more]);console.log(what+': '+presses+' presses',...more)}
  await toShelf()
  await settle(500)
  const all=await cardsOf()
  assert.equal(all.length,35+Number(all.includes('mission-moka')))
  assert.equal((await on()).act,'story-0')
  // Every one of them is on the screen, whole, without a scroll.
  const out=await page.locator('.sh-card').evaluateAll(cards=>cards.filter(c=>{const r=c.getBoundingClientRect();return r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight}).map(c=>c.dataset.act))
  assert.deepEqual(out,[])
  note('See everything there is')
  await press('Enter');await field();note('A chapter (the next one)')
  assert.equal(await leave(),'shelf');await focused('story-0')

  if(flag('open')) {
    // The bridge glows: the tenth one is open too.
    await save({lang:'is',completed:book.slice(0,9),lit:signs})
    await toShelf();await settle(500)
    for(const act of all) {
      await walkTo(act);await key('Enter');await field();await settle(300)
      assert.equal(await leave(),'shelf',act);await focused(act)
      console.log('there and back',act)
    }
  } else {
    // To the right through every one, by the keys, and by the stick and the direction pad of a controller.
    await walkTo(all[0])
    for(const act of all.slice(1)) {await key('ArrowRight');await focused(act)}
    await key('ArrowRight');await focused(all.at(-1))
    await page.evaluate(()=>{
      const pad={id:'Xbox Wireless Controller (STANDARD GAMEPAD)',index:0,connected:true,mapping:'standard',timestamp:1,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,touched:false,value:0}))}
      window.__pad=pad
      Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad,null,null,null]})
      const e=new Event('gamepadconnected');Object.assign(e,{gamepad:pad});dispatchEvent(e)
    })
    const button=async(n)=>{
      for(const down of [true,false])await page.evaluate(async([n,down])=>{
        const b=window.__pad.buttons[n];b.pressed=down;b.value=Number(down);window.__pad.timestamp++
        for(let i=0;i<3;i++)await new Promise(requestAnimationFrame)
      },[n,down])
    }
    await settle(300)
    for(const act of all.slice(0,-1).reverse()) {await button(14);await focused(act)}
    await button(13);assert.notEqual((await on()).act,'story-0')
    await button(12);await focused('story-0')
    // Both shoulders turn it over, and the way back ends on the same card.
    for(const n of [4,5]) {
      await walkTo('atlas-bakery');await button(n);await screen('story-atlas');await focused('atlas-bakery');await settle(300)
      await button(n);await screen('shelf');await focused('atlas-bakery');await settle(300)
    }
    // An adventure that has no pin: the map opens on its own, and M brings him back to it.
    await walkTo('mission-kastalinn');await key('m');await screen('story-atlas');await settle(300);await key('m');await screen('shelf');await focused('mission-kastalinn')
    await button(12);await button(12);await focused('story-flip');await button(0);await screen('story-atlas');await settle(300)
    await key('Escape');await screen('shelf')
    // The mouse: at rest over a card it is in focus, a click plays.
    await page.locator('[data-act="atlas-kubb"]').hover();await focused('atlas-kubb')
    // From where the mouse came to rest the arrows keep that column, not the one he set out from before.
    const [,farm,play]=await page.locator('.sh-row').evaluateAll(rows=>rows.map(r=>[...r.querySelectorAll('.sh-card')].map(c=>c.dataset.act)))
    await walkTo('story-9');await key('ArrowDown');await focused(farm.at(-1))
    await page.locator('[data-act="'+farm[1]+'"]').hover();await focused(farm[1])
    await key('ArrowDown');await focused(play[1])
    // The book on the map opens the page of today, wherever he turned over from.
    await walkTo('mission-kastalinn');await key('m');await screen('story-atlas');await settle(300)
    await page.locator('[data-act="atlas-year"]').click();await screen('shelf');await focused('story-0');await settle(300)
    // The barn: its own button on the way out has him back at the door he went through.
    await page.evaluate(()=>document.querySelector('[data-act="garage"]').focus());await key('Enter');await screen('garage')
    await page.locator('#ui [data-act="story-menu"]').click();await screen('shelf');await focused('garage')

    const home=async()=>{await page.evaluate(()=>delete navigator.getGamepads);await page.reload();await screen('home');await settle(500)}
    const measure=async(what,run)=>{await home();await toShelf();await settle(300);await run();note(what)}
    await measure('An adventure on the map',async()=>{await walkTo('atlas-quad');await press('Enter');await field()})
    await measure('One of the other adventures',async()=>{await walkTo('mission-kastalinn');await press('Enter');await field()})
    await measure('Drive to a place (C)',async()=>{await walkTo('atlas-heli');await press('c');await field()})
    assert.equal(await leave(),'shelf');await focused('atlas-heli')
    await measure('Look at the map (M)',async()=>{await press('m');await screen('story-atlas')})
    await save({lang:'is',films:['i-fyrra']})
    for(const [act,to] of [['ladder','ladder'],['garage','garage'],['films','films']]) {
      await measure(act,async()=>{
        await press('ArrowUp');await focused('story-flip')
        while((await on()).act!==act)await press('ArrowRight')
        await press('Enter');await screen(to)
      })
      await settle(400);await key('Escape');await screen('shelf');await focused(act)
    }
    // A photograph that cannot be shown: the drawing and the number are back, and the tick stays.
    await save({lang:'is',completed:['sheep'],photos:['sheep']})
    await toShelf();await settle(500)
    const first=()=>page.evaluate(()=>{const c=document.querySelector('[data-act="story-0"]');return [!!c.querySelector('.album-print'),getComputedStyle(c.querySelector('.sh-number')).display!=='none',!!c.querySelector('.sh-tick')]})
    assert.deepEqual(await first(),[true,false,true])
    await page.evaluate(()=>document.querySelector('[data-act="story-0"] .album-print').dispatchEvent(new Event('error')))
    assert.deepEqual(await first(),[false,true,true])
    await save({lang:'en',completed:['sheep','mow'],stamps:places,driven:events})
    await toShelf();await settle(300)
    assert.match((await on()).act,/^lever-/)
    await press('Enter');await field();note('Pull the lever that waits')
    await save({lang:'is'})
    // The card of the day stands on Home itself. From a visit through it the way back ends on the shelf.
    if(await action('mission-jol').count()) {
      presses=0
      await page.evaluate(()=>document.querySelector('[data-act="mission-jol"]').focus())
      await press('Enter');await field();note('Heim fyrir jól from Home')
      assert.equal(await leave(),'shelf');await focused('mission-jol')
      // Two were chosen and they went back out. What starts from Home without asking is for one.
      await home()
      await page.evaluate(()=>document.querySelector('[data-act="story"]').focus())
      await key('Enter');await screen('players');await page.evaluate(()=>document.querySelector('[data-act="players-2"]').focus())
      await key('Enter');await screen('story-setup');await key('Escape');await screen('players');await key('Escape');await screen('home');await settle(500)
      await page.evaluate(()=>document.querySelector('[data-act="mission-jol"]').focus())
      await key('Enter');await page.waitForSelector('body[data-screen="field"]',{timeout:120000});await settle(1500)
      while(!await action('story-menu').count()) {await key('Escape');await settle(400)}
      assert.equal(await action('story-swap').count(),0,'one player has nobody to change places with')
      assert.equal(await leave(),'shelf')
    }
    // Everything is done and nothing is offered: after a new start he stands on what he played last, whichever kind it was.
    await save({lang:'is',completed:book,stamps:places,done:missions,lit:signs,driven:events})
    for(const act of ['atlas-bakery','mission-kastalinn','story-2']) {
      await toShelf();await settle(300)
      await walkTo(act);await key('Enter');await field()
      assert.equal(await leave(),'shelf');await home()
      await toShelf();await focused(act)
      await home()
    }
  }
  const pages=await page.evaluate(()=>document.body.scrollHeight<=innerHeight)
  assert.ok(pages)
  console.log(JSON.stringify(rows))
},{uncapped:true})
