// Synthetic final standings exercise the next-level affordance at exact boundaries.
// The separate check-cup script drives actual laps without fixture hooks.
import {testBrowser} from './test-browser.mjs'
import { chromium } from 'playwright-core'
import {createServer} from 'vite'
import {strict as assert} from 'node:assert'
import { mkdir } from 'node:fs/promises'
const out='.studio/cup-levels'
await mkdir(out,{recursive:true})
const server=await createServer({cacheDir:out+'/challenge-cache',server:{host:'127.0.0.1',port:0,watch:null,hmr:false},plugins:[{
 name:'cup-result-fixture',enforce:'pre', transform(code,id){
   if(!id.endsWith('/src/main.ts'))return
   return code+`
window.cupFixture=(level,lead,champion=false,loss=false)=>{
  rounds=defaultCup()
  cup=new Cup(car,rounds,level,champion)
  for(let i=0;i<3;i++){
    track=cup.track
    const target=track.length*cupLaps
    // Arrays give each round's margin in metres relative to the 10% Club threshold.
    const gap=Array.isArray(lead)?target/10+lead[i]:lead
    const time=[288.403,267.832,champion?304.748:311.612][i]+(loss?1.095:0)
    const racers=[car,...cup.rivals].map((c,j)=>({
      car:c,distance:!j||(loss&&j===1)?target:target-gap-50*(j-1),
      finished:j?(loss&&j===1?time-1.095:null):time,
    }))
    const race={racers,track:cup.raceTrack,player:racers[0],assisted:false}
    if(i===2)cupResults(race,cup)
    else{cup.record(race);cup.next()}
  }
}
window.gridCheck=()=>[cup.level,p.level,race?.difficulty,cup.round,cup.champion,race?.champion]
window.checkpointChampion=()=>{
  const target=cup.track.length*3
  const racers=[car,...cup.rivals].map((c,j)=>({car:c,distance:target,finished:301+j}))
  cupResults({racers,track:cup.raceTrack,player:racers[0],assisted:false},cup)
}
window.fieldFixture=(place,series)=>{
  const grid=new Cup(car,defaultCup(),'pro',true)
  cup=series?grid:undefined
  for(let i=0;i<(series?3:1);i++){
    track=grid.track
    const target=track.length*(series?3:track.laps)
    const racers=[car,...grid.rivals].map((c,j)=>({
      car:c,distance:j<place?target:target-j,finished:j===0?300:j<place?270+j:null,
    }))
    const run={racers,position:place,track:series?grid.raceTrack:track,player:racers[0],assisted:true,difficulty:'pro'}
    if(!series||i===2)results(run)
    else {grid.record(run);grid.next()}
  }
}
`
 }
}]})
await server.listen()
const browser=await chromium.launch(testBrowser(['--mute-audio']))
try{
 for(const lang of ['is','en']){
 const page=await browser.newPage()
 const errors=[]
 page.on('pageerror',error=>errors.push(error.message))
 await page.addInitScript(lang=>{localStorage.setItem('sandur.language',lang);sessionStorage.setItem('sandur.driver-ready','1');sessionStorage.setItem('sandur.arrived','1')},lang)
 await page.goto(server.resolvedUrls.local[0])
 await page.waitForFunction(()=>!!window.cupFixture)
 const next=page.locator('[data-act=cup-harder]')
 const fit = async()=>{
   const bad=await page.evaluate(()=>[...document.querySelectorAll('.overlay h2,.standings div,.overlay button')].filter(b=>{
     const r=b.getBoundingClientRect()
     return r.y<0||r.bottom>innerHeight||r.right>innerWidth||
       (!b.matches('h2') && b.scrollHeight>b.clientHeight+1)||
       (b.matches('.standings div') && b.scrollWidth>b.clientWidth+1)||
       !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
   }).map(b=>b.dataset.act||b.textContent.trim()))
   assert.deepEqual(bad,[])
 }
 for(const [series,place,visible] of [[false,10,[1,9,10,11]],[true,12,[1,10,11,12]]]){
   await page.setViewportSize({width:720,height:390})
   await page.evaluate(([place,series])=>window.fieldFixture(place,series),[place,series])
   await page.evaluate(()=>document.fonts.ready)
   await fit()
   if(!series)assert.equal(await page.locator('.overlay h2').textContent(),lang==='is'?'10. sæti':'10th place')
   const places=async()=> (await page.locator('.standings b').allTextContents()).map(Number)
   assert.deepEqual(await places(),visible)
   assert.equal(await page.locator('.standings .me b').textContent(),String(place))
   await page.screenshot({path:out+'/field-'+place+'-'+lang+'.jpg',quality:94})
   const pager=page.locator('[data-act=standings-page]')
   await pager.focus()
   await page.keyboard.press('ArrowRight')
   await page.waitForFunction(()=>document.querySelector('.race-board').dataset.page==='1')
   const seats=[]
   let champions=0
   for(let start=1;start<=12;start+=4){
     await page.waitForFunction(first=>Number(document.querySelector('.standings b').textContent)===first,start)
     assert.deepEqual(await places(),[start,start+1,start+2,start+3])
     await fit()
     for(const seat of await page.locator('.standings div').evaluateAll(rows=>rows.map(row=>Number(row.dataset.seat)))) seats.push(seat)
     champions+=await page.locator('.cup-ace').count()
     await page.keyboard.press('ArrowRight')
   }
   await page.waitForFunction(()=>document.querySelector('.race-board').dataset.page==='0')
   assert.deepEqual(await places(),visible)
   assert.equal(new Set(seats).size,12)
   assert.equal(champions,Number(series))
   await pager.locator('[data-delta="-1"]').click()
   assert.deepEqual(await places(),[9,10,11,12])
   await page.keyboard.press('ArrowDown')
   await page.waitForFunction(()=>document.activeElement.closest('.menu'))
 }
 for(const [level,lead,offer] of [['pro',1000,true],['rookie',10,true],['club',[1,-1,-1],false],['club',[1,-1,1],true]]){
   await page.evaluate(([l,g])=>window.cupFixture(l,g),[level,lead])
   await page.evaluate(()=>document.fonts.ready)
   assert.equal(await next.count(),Number(offer),`${lang} ${level} lead ${lead}`)
   const again=await page.locator('[data-act=cup-again]').textContent()
   const label=lang==='is'?'Ný keppni':'New cup'
   const suffix=lang==='is'?' · Byrjandi':' · rookie'
   assert.equal(again.trim(),label+(level==='rookie'?'':suffix))
   if(level==='pro'){
     assert.match(await next.textContent(),lang==='is'?/Atvinnumaður\+/:/Pro\+/)
     assert.equal(await next.getAttribute('aria-describedby'),'cup-drift-tip')
     assert.equal(await page.locator('.cup-ace').count(),1)
     const name=await page.locator('.cup-ace').getAttribute('aria-label')
     assert.equal(name,lang==='is'?'Skriðmeistari':'Drift champion')
     const tip=await page.locator('#cup-drift-tip').textContent()
     assert.ok(tip.startsWith(name+' · '))
     assert.match(tip,lang==='is'?/skriði.*handbremsunni.*Slepptu.*aukaafl/:/handbrake.*drift.*Release.*boost/)
   }
   if(lang==='en')assert.equal(await page.locator('.cup-results p').textContent(),'You won the Vorblóms Bikarinn!')
   if (!offer)continue
   for(const [width,height] of [[390,844],[720,390],[900,560],[1440,900]]){
     await page.setViewportSize({width,height})
     await page.screenshot({path:out+'/cup-up-'+lang+'-'+level+'-'+width+'.jpg',quality:94})
     await fit()
   }
 }
 for(const loss of [false,true]){
   await page.setViewportSize({width:720,height:390})
   await page.evaluate(lost=>window.cupFixture('pro',48,true,lost),loss)
   await page.evaluate(()=>document.fonts.ready)
   assert.equal(await next.count(),1)
   const retries=await page.locator('.cup-results .retries').textContent()
   assert.match(retries,lang==='is'?/Atvinnumaður\+/:/Pro\+/)
   const result=await page.locator('.cup-results p').textContent()
   assert.match(await next.textContent(),lang==='is'?/Aftur/:/Rematch/)
   await page.waitForFunction(()=>document.activeElement.dataset.act==='cup-harder')
   if(!loss){
     assert.match(result,lang==='is'?/skriðmeistarann/:/drift champion/)
     assert.match(retries,lang==='is'?/Forskot 48 m/:/Lead 48 m/)
   } else {
     assert.match(result,lang==='is'?/vinnur bikarinn/:/takes the cup/)
     assert.match(retries,/0:01\.095/)
   }
   await page.keyboard.press('ArrowUp')
   await page.waitForFunction(()=>document.activeElement.dataset.act==='cup-again')
   await page.keyboard.press('ArrowDown')
   await page.waitForFunction(()=>document.activeElement.dataset.act==='cup-harder')
   assert.ok(await next.evaluate(b=>getComputedStyle(b,'::before').backgroundColor!=='rgba(0, 0, 0, 0)' &&
     getComputedStyle(b.querySelector('i')).opacity==='1'))
   assert.equal(await next.evaluate(b=>b.scrollHeight<=b.clientHeight+1),true)
   await page.screenshot({path:out+'/cup-champion-'+lang+'-'+(loss?'loss':'win')+'.jpg',quality:94})
 }
 await page.evaluate(()=>window.cupFixture('club',4100))
 await page.keyboard.press('ArrowDown')
 await page.waitForFunction(()=>document.activeElement.dataset.act==='cup-harder')
 await page.keyboard.press('Enter')
 await page.waitForSelector('body[data-screen=race]')
 assert.deepEqual(await page.evaluate(()=>window.gridCheck()),['pro','rookie','pro',1,false,false])
 await page.reload()
 await page.waitForFunction(()=>!!window.cupFixture)
 await page.evaluate(()=>window.cupFixture('pro',4100))
 await next.click()
 await page.waitForSelector('body[data-screen=race]')
 assert.deepEqual(await page.evaluate(()=>window.gridCheck()),['pro','rookie','pro',1,true,true])
 await page.evaluate(()=>window.checkpointChampion())
 await page.reload()
 await page.waitForFunction(()=>!!window.cupFixture)
 await page.locator('[data-act=cup]').first().click()
 // The Cup asks for the player count first. These saves belong to one player.
 await page.locator('[data-act=players-1]').click()
 await page.waitForSelector('[data-act=cup-resume]')
 assert.equal(await page.locator('[data-act=choose-takeoff]').getAttribute('aria-pressed'),'true')
 assert.match(await page.locator('#cup-saved').textContent(),lang==='is'?/Atvinnumaður\+/:/Pro\+/)
 await page.locator('[data-act=cup-resume]').click()
 await page.waitForSelector('body[data-screen=race]')
 assert.deepEqual(await page.evaluate(()=>window.gridCheck()),['pro','rookie','pro',2,true,true])
 await page.keyboard.press('Escape')
 await page.waitForSelector('body[data-screen=pause]')
 await page.locator('[data-act=restart]').click()
 await page.waitForSelector('body[data-screen=race]')
 assert.deepEqual(await page.evaluate(()=>window.gridCheck()),['pro','rookie','pro',2,true,true])
 await page.reload()
 await page.waitForFunction(()=>!!window.cupFixture)
 await page.evaluate(()=>window.cupFixture('pro',4100))
 await page.locator('[data-act=cup-again]').click()
 await page.waitForSelector('body[data-screen=race]')
 assert.deepEqual(await page.evaluate(()=>window.gridCheck()),['rookie','rookie','rookie',1,false,false])
 assert.equal(await page.locator('.hud-rival').count(),11)
 // The same storage key can also belong to a four-car Cup from an older build.
 await page.evaluate(()=>localStorage.setItem('need-for-sandur.cup.v1',JSON.stringify({
   version:1,route:['brekka','saebol','airport'],field:['cx30','volvo','massey','cx3'],
   results:[['volvo','cx30','cx3','massey']],retries:1,level:'pro',champion:true,
 })))
 await page.reload()
 await page.locator('[data-act=cup]').first().click()
 // The Cup asks for the player count first. These saves belong to one player.
 await page.locator('[data-act=players-1]').click()
 assert.equal(await page.locator('[data-act=choose-takeoff]').getAttribute('aria-pressed'),'true')
 assert.match(await page.locator('#cup-saved').textContent(),/2\/4 · 6 (pts|stig)/)
 await page.locator('[data-act=cup-resume]').click()
 await page.waitForSelector('body[data-screen=race]')
 assert.equal(await page.locator('.hud-rival').count(),3)
 assert.deepEqual(await page.evaluate(()=>window.gridCheck()),['pro','rookie','pro',2,true,true])
 assert.deepEqual(errors,[])
 console.log(lang,'16 fixture views, all 12 standings, difficulty offers, champion rematch, resume, retry and legacy grid')
 await page.close()
 }
}finally{await browser.close();await server.close()}
