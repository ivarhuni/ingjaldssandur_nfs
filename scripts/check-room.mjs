// Run from the project root. Drive the renderer and real preload against a
// simulated twelve-seat room. No game socket, clipboard or live profile is required.
import {testBrowser} from './test-browser.mjs'
import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import {mkdirSync,readFileSync} from 'node:fs'
import {inviteClipboard} from '../desktop/lan.cjs'
import assert from 'node:assert/strict'
import {layoutAudit} from './layout-audit.mjs'
const out=(process.env.SANDUR_ROOM_CHECK_DIR || '.studio/room-check')+'/'
mkdirSync(out,{recursive:true})
const server=await createServer({root:process.cwd(),cacheDir:out+'vite',server:{host:'127.0.0.1',port:0,hmr:false,watch:null},logLevel:'error'})
await server.listen()
const chrome=await chromium.launch(testBrowser(['--mute-audio','--enable-unsafe-swiftshader']))
const page=await chrome.newPage({viewport:{width:1280,height:720}})
const errors=[]
page.setDefaultTimeout(18000)
page.on('pageerror',e=>{console.error('err',e.message);errors.push(e.message)})
page.on('console',m=>{if(m.type()==='error')console.error('console',m.text().slice(0,160))})
let content='private non-code',reads=0,writes=0
const clip={readText(){reads++;return content},writeText(v){writes++;content=v}}
const code='192.168.100.222 / 123456'
await page.exposeFunction('clip',(action,hosted)=>inviteClipboard(clip,action,hosted?code:undefined))
await page.addInitScript(({code,preload})=>{
  sessionStorage.setItem('sandur.driver-ready','1')
  sessionStorage.setItem('sandur.arrived','1')
  localStorage.setItem('sandur.language',location.search.includes('is')?'is':'en')
  let simulated=performance.now(),last=0
  const raf=requestAnimationFrame.bind(window)
  window.requestAnimationFrame=fn=>raf(t=>{
    if(last!==t){simulated=Math.max(t,simulated+100);last=t}
    fn(simulated)
  })
  const pad={id:'DualSense Wireless Controller',index:0,connected:true,mapping:'standard',
    axes:[0,0,0,0],buttons:Array.from({length:18},()=>({value:0,pressed:false,touched:false}))}
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]})
  const players=['Kristján Gíslas','Þorsteinn Jóns','Halla Signý','Aron Máni','Guðmundur Davíðs','Anna',
    'Bettý','Sólbjört Þórðar','Guðný','Elías','Driver 11','Freydís Margrét'].map((name,slot)=>({
    name,slot,car:['cx30','rover','massey','motorbike','volvo','lancer','massey-max','legacy01',
      'corolla','massey-rod','legacy03','massey-super'][slot],
    plate:['Jói Afi','Halla Signý','Kristján Guðmunds','Bettý 26','Áin','Aron Máni','Bræðurnir','Mundi',
      'Sæból','Elías','Vestfirðir','Freydís'][slot],assisted:true,handicap:slot===2?30:slot===6?50:0
  }))
  let emit,room
  const ipcRenderer={on(tag,fn){if(tag==='sandur:lan-event')emit=packet=>fn({},packet)},off(){},
    invoke(tag,action){if(tag==='sandur:lan-addresses')return Promise.resolve({addresses:['192.168.100.222'],prefix:'192.168.100.'});return window.clip(action,room?.slot===0)},
    send(tag,m){
      if(m.type==='host'||m.type==='join'){
        if(m.type==='join' && m.invite!==code)throw Error('invalid expanded address')
        const host=m.type==='host'
        room={type:'room',players:host?players.slice(0,8):players,slot:host?0:11,
          trackId:host?m.trackId:'vonarland',mode:'circuit',round:0,invite:code}
        queueMicrotask(()=>emit({...room}))
      }else if(m.type==='configure'){
        if(m.mode==='arena' && room.players.length>8)throw Error('oversized arena')
        Object.assign(room,{mode:m.mode,trackId:m.trackId})
        queueMicrotask(()=>emit({...room}))
      }else if(m.type==='driver' && m.handicap!==undefined){
        room.players=room.players.map(p=>p.slot===room.slot?{...p,handicap:m.handicap}:p)
        queueMicrotask(()=>emit({...room}))
      }else if(m.type==='leave'){room=undefined}
      else if(m.type==='ready')queueMicrotask(()=>emit({type:'go',round:1}))
    }
  }
  const bridge={exposeInMainWorld(name,obj){window[name]=obj}}
  Function('require',preload)(()=>({contextBridge:bridge,ipcRenderer}))
  window.fill=()=>{room.players=players;emit({...room})}
  window.roster=()=>room
  window.start=()=>emit({...room,type:'start',round:1})
  window.rematch=()=>emit({...room,type:'room',round:1})
  window.closedByHost=()=>emit({type:'closed',reason:'The host closed the room.'})
  window.packet=state=>emit({type:'state',round:1,state})
}, {code,preload:readFileSync('desktop/preload.cjs','utf8')})
const ctl=id=>page.locator('[data-lan="'+id+'"]').first()
const action=id=>page.locator('[data-act="'+id+'"]').first()
const button=index=>page.evaluate(async i=>{
  const b=navigator.getGamepads()[0].buttons[i]
  for(const v of [1,0]){
    b.value=v
    b.pressed=b.touched=!!v
    await new Promise(requestAnimationFrame)
  }
},index)
const lobbyFocus=id=>page.waitForFunction(expected=>document.activeElement?.dataset.lan===expected,id)
async function checkGuestLobby() {
  await lobbyFocus('wait')
  await page.keyboard.press('Enter')
  await lobbyFocus('wait')
  await page.keyboard.press('Escape')
  await lobbyFocus('stay')
  await page.keyboard.press('Escape')
  await lobbyFocus('wait')
  await page.keyboard.press('ArrowDown')
  await lobbyFocus('leave')
  await page.keyboard.press('Enter')
  await lobbyFocus('stay')
  await page.keyboard.press('Enter')
  await lobbyFocus('wait')
  assert.equal(await page.locator('.lan-grid li').count(),12)
  assert.equal(await page.locator('.lan-self b').textContent(),'Freydís Margrét')
}
const shot=tag=>page.screenshot({path:out+tag+'.jpg',quality:90})
const show=async()=>console.log(await page.evaluate(()=>({screen:document.body.dataset.screen,text:document.body.innerText.slice(-154)})))
const capture=async(tag,width,height)=>{
  await page.setViewportSize({width,height})
  await page.waitForTimeout(120)
  await shot(tag+'-'+width)
  const layout=await page.evaluate(()=>{
    const row=s=>{const e=document.querySelector(s);if(e){const b=e.getBoundingClientRect();return [b.left|0,b.top|0,b.right|0,b.bottom|0,e.scrollHeight-e.clientHeight].join('/')}}
    // The twelfth seat, an unlocked plate and the safe exit must all fit.
    const roster=document.querySelector('.lan-grid, .lan-results')
    if(roster) {
      const bounds=roster.getBoundingClientRect()
      const actions=document.querySelector('.lan-options, .overlay .menu').getBoundingClientRect()
      if(bounds.top<0 || bounds.bottom>innerHeight || actions.top<0 || actions.bottom>innerHeight)
        throw Error('Clipped room or standings')
      if(bounds.left<actions.right && actions.left<bounds.right && bounds.top<actions.bottom && actions.top<bounds.bottom)
        throw Error('Controls obscure drivers')
      const panel=roster.closest('.lan-layout,.overlay')
      if(panel.scrollHeight>panel.clientHeight+1)throw Error('Room needs scrolling')
      const hints=document.querySelector('footer .hints')?.getBoundingClientRect()
      const last=[...document.querySelectorAll('.lan-options > button')].at(-1)?.getBoundingClientRect()
      if(hints?.height && last && last.bottom>hints.top+1)throw Error('Controls cover the hints')
      const stars=document.querySelector('.lan-options .wind-body')
      if(stars && stars.scrollWidth>stars.clientWidth+1)throw Error('The stars are cut')
      if(stars && document.querySelector('.lan-shelled') && getComputedStyle(stars).zIndex!=='1')throw Error('The slab covers the stars')
    }
    return ['.lan-layout','.lan-grid','.lan-options','.overlay','.lan-results','.menu','.circuit-link','.circuit-message'].map(row).filter(Boolean)
  })
  console.log(tag,width,layout.join(', '))
}
try{
  for(const lang of ['is','en']){
    await page.goto(server.resolvedUrls.local[0]+'?'+lang)
    await action('events').click()
    await action('lan').click()
    if(await action('driver-confirm').count())await action('driver-confirm').click()
    if(lang==='en') {
      await ctl('invite').waitFor()
      assert.equal(await ctl('invite').inputValue(),'192.168.100.222 / ')
      assert.equal(await page.evaluate(()=>sessionStorage.getItem('sandur.last-lan-address')),'192.168.100.222')
      await capture('returning',760,440)
      await ctl('switch').click()
    }
    await ctl('host').click()
    await ctl('copy').waitFor()
    await page.evaluate(()=>document.fonts.ready)
    assert.equal(await page.locator('.lan-grid .lan-empty').count(),4)
    await ctl('mode').focus()
    await button(15)
    assert.equal(await page.locator('.lan-grid li').count(),8)
    assert.equal(await ctl('track').count(),0)
    await button(14)
    await page.evaluate(()=>window.fill())
    assert.equal(await ctl('mode').count(),0)
    assert.equal(await page.locator('.lan-grid li').count(),12)
    await lobbyFocus('track')
    await button(15)
    assert.match(await ctl('track').textContent(),/Ástún/)
    await button(14)
    assert.match(await ctl('track').textContent(),/Brekka/)
    // Meðbyr / Tailwind: own stars by controller, badges for everyone.
    assert.equal(await page.locator('.lan-grid .wind-badge').count(),2)
    await ctl('wind').focus()
    await button(15)
    await button(15)
    await page.waitForFunction(()=>document.querySelector('[data-lan=wind]').dataset.wind==='20')
    await lobbyFocus('wind')
    assert.match(await page.locator('.lan-self .wind-badge').getAttribute('aria-label'),lang==='is'?/Meðbyr \+20%/:/Tailwind \+20%/)
    assert.equal(await page.evaluate(()=>window.roster().players[0].handicap),20)
    // Decision 10.4 item 4: at 1280 x 720 and 1024 x 768 no label in the full
    // room is clipped and the options keep off the car's bonnet and plate. The
    // driver list fills the right half of the soft view, so its overlap is
    // logged for the world's framing, not failed.
    const size=page.viewportSize()
    for(const [width,height] of [[1280,720],[1024,768]]) {
      await page.setViewportSize({width,height})
      await page.waitForTimeout(120)
      const found=await page.evaluate(layoutAudit,'lan room')
      const where=lang+' '+width+'x'+height+' room'
      assert.ok(found.car.bonnet && found.car.plate,where+': the world publishes the car box')
      assert.deepEqual(found.clipped,[],where+': a clipped label')
      assert.deepEqual(found.over.filter(o=>o.group!=='lan-grid'),[],where+': on the bonnet or the plate')
      const open=found.over.filter(o=>o.group==='lan-grid')
      if(open.length)console.log('on the car, open:',where,open.map(o=>o.part+' '+o.share+'% '+o.label).join('; '))
    }
    await page.setViewportSize(size)
    if(lang==='is'){
      await capture('room',1280,720)
      await capture('room',760,440)
      await capture('room',720,390)
      await capture('room',640,400)
      await capture('room',390,844)
      await page.setViewportSize({width:1280,height:720})
    }
    await ctl('copy').click()
    await page.waitForFunction(()=>['Copied','Afritað'].includes(document.querySelector('[data-lan=copy]').textContent))
    assert.equal(content,code)
    if(lang==='is')await capture('copied',760,440)
    await ctl('leave').click()
    await lobbyFocus('stay')
    await ctl('confirm-leave').click()
    await ctl('switch').click()
    await ctl('invite').fill('222 / 123456')
    assert.equal(await page.locator('#lan-prefix').textContent(),'192.168.100.')
    if(lang==='is')await capture('abbreviated',640,400)
    await ctl('invite').fill('')
    content='private non-code'
    await ctl('paste').click()
    await page.waitForFunction(()=>!!document.querySelector('[role=status]').textContent)
    assert.equal(await ctl('invite').inputValue(),'')
    content=code
    await ctl('paste').click()
    await page.waitForFunction(()=>!!document.querySelector('[data-lan=invite]').value)
    assert.equal(await ctl('invite').inputValue(),code)
    if(lang==='is')await capture('pasted',760,440)
    assert.equal(await page.locator('#lan-prefix').textContent(),'')
    await ctl('invite').fill('222 / 123456')
    await ctl('join').click()
    await ctl('leave').waitFor()
    await checkGuestLobby()
    assert.equal(await page.locator('[data-driver="10"]').textContent(),lang==='is'?'Ökumaður 11':'Driver 11')
    if(lang==='is')await capture('guest-lobby',760,440)
    await page.evaluate(()=>window.start())
    await page.waitForFunction(()=>document.body.dataset.screen==='field')
    await page.evaluate(async()=>{
      const {CircuitHost}=await import('/src/network-circuit-sim.ts')
      const {racingTracks}=await import('/src/tracks.ts')
      const {cars}=await import('/src/cars.ts')
      const {players,slot,trackId}=window.roster()
      const track=racingTracks.find(t=>t.id===trackId)
      const h=new CircuitHost(track,players.map(p=>cars.find(c=>c.id===p.car)))
      const s=h.snapshot()
      s.tick=120*9
      for(const seat of s.seats){seat.speed=16;seat.distance+=65}
      // A prize of this circuit's deck: a frame with any other is turned away.
      s.powers.states[slot].held='bazooka'
      window.packet(structuredClone(s))
      const pulse=setInterval(()=>{s.tick+=12;window.packet(structuredClone(s))},50)
      window.finish=()=>{
        for(const [i,seat] of s.seats.entries()) {
          seat.speed=0
          seat.finished=i===slot?149.789:null
          seat.distance=i===slot?track.length:track.length*(.52-i*.02)
        }
        s.tick=120*160
        window.packet(structuredClone(s))
      }
      window.final=()=>{
        clearInterval(pulse)
        s.tick+=120*30
        s.done=true
        for(let i=0;i<s.seats.length;i++)if(i!==slot) {
          const seat=s.seats[i]
          seat.finished=i<9?150.363+i*4.046:null
          seat.left=i===9
          seat.distance=i<9?track.length:track.length*(.815-i*.02)
        }
        window.packet(structuredClone(s))
      }
    })
    await page.waitForFunction(()=>document.querySelector('[data-position]')?.textContent==='12')
    // Seat twelve reads 12 before any packet. The gap line needs an accepted one.
    await page.waitForFunction(()=>!/Óbreyttir|Stock builds/.test(document.querySelector('.circuit-link').textContent))
    assert.equal(await page.locator('.hud-rival').count(),11)
    if(lang==='is')await capture('driving',760,440)
    await page.keyboard.press('Escape')
    await action('field-resume').waitFor()
    assert.equal(await action('play-field').count(),0)
    await page.keyboard.press('Enter')
    await page.waitForFunction(()=>document.body.dataset.screen==='field')
    await page.evaluate(()=>window.finish())
    await page.waitForSelector('.circuit-watching')
    if(lang==='is')await capture('watching',640,400)
    await page.evaluate(()=>window.final())
    await page.locator('.lan-results').waitFor()
    await show()
    const widths=lang==='is'?[[1280,720],[760,440],[720,390],[640,400],[390,844]]:[[960,560],[640,400]]
    for(const [width,height] of widths)await capture('results-'+lang,width,height)
    assert.equal(await page.locator('.lan-results li').count(),12)
    assert.equal(await page.locator('.lan-results .wind-badge').count(),2)
    assert.match(await page.locator('.lan-results h3').textContent(),/Samkomuhúsið/)
    assert.match(await page.locator('.lan-results li:last-child').textContent(),/63%/)
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.act),'room-wait')
    const target=act=>page.waitForFunction(expected=>document.activeElement?.dataset.act===expected,act)
    // On the results a child's ordinary confirm or back action must not drop
    // the connection. Even a second back press should simply close the prompt.
    await page.keyboard.press('Enter')
    await page.keyboard.press('Escape')
    await target('room-stay')
    await page.keyboard.press('Escape')
    await target('room-wait')
    await page.keyboard.press('ArrowDown')
    await target('field-exit')
    await page.keyboard.press('Enter')
    await target('room-stay')
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.act),'room-stay')
    if(lang==='is')await capture('stay',390,844)
    await page.keyboard.press('Enter')
    await target('room-wait')
    assert.equal(await page.locator('.lan-results li').count(),12)
    assert.equal(await page.locator('.lan-results [aria-current=true] b').textContent(),'Freydís Margrét')
    if(lang==='is') {
      await page.evaluate(()=>window.rematch())
      await checkGuestLobby()
      await page.keyboard.press('Escape')
      await lobbyFocus('stay')
      await capture('lobby-stay',640,400)
      await page.evaluate(()=>window.closedByHost())
      await lobbyFocus('invite')
      assert.equal(await page.locator('.lan-menu [role=status]').textContent(),'Gestgjafinn lokaði herberginu.')
      await capture('host-closed',760,440)
      await page.setViewportSize({width:1280,height:720})
      continue
    }
    await action('field-exit').click()
    await target('room-stay')
    await page.keyboard.press('ArrowDown')
    await target('room-leave')
    await page.keyboard.press('Enter')
    await page.waitForFunction(()=>document.body.dataset.screen==='events')
    await page.setViewportSize({width:1280,height:720})
  }
  assert.deepEqual(errors,[])
  console.log('Passed', {reads,writes})
}catch(e){await show();await shot('room-failure');throw e}
finally{await chrome.close();await server.close()}
