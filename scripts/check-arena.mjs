// Exercise the same Stage, vehicle meshes and HUD as the menu launch. Only
// selected frames are rasterized. This is a layout and gameplay check.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { testBrowser } from './test-browser.mjs'
import { createServer } from 'vite'

const out=process.env.ARENA_SHOTS || '.studio/valley'
const language=process.env.GAME_LANG==='en'?'en':'is'
await mkdir(out,{recursive:true})
const vite=await createServer({cacheDir:out+'/arena-vite',server:{host:'127.0.0.1',port:0,hmr:false},
  plugins:[{name:'arena-check', configureServer(server){
    server.middlewares.use('/arena-check',(_,res)=>{
      res.setHeader('Content-Type','text/html; charset=utf-8')
      res.end(`<!doctype html><html><head><link rel="icon" href="data:,"></head>
        <body data-screen="field" style="margin:0"><div id="scene"></div><div id="telemetry"></div><main id="ui"><button class="pause-icon">Ⅱ</button></main>
        <script type="module">
          import '/node_modules/@fontsource/barlow/latin-700.css'
          import '/node_modules/@fontsource/barlow-condensed/latin-700.css'
          import '/node_modules/@fontsource/barlow-condensed/latin-800.css'
          import '/node_modules/@fontsource/barlow-condensed/latin-800-italic.css'
          import '/src/style.css'
          import '/src/events.css'
          import '/src/hud.css'
          import '/src/speedo.css'
          import { Arena, arenaTrack } from '/src/arena.ts'
          import { Stage } from '/src/stage.ts'
          import { readProfile } from '/src/profile.ts'
          import { cars, makeTune } from '/src/cars.ts'
          import { terrainFor } from '/src/terrain-height.ts'
          await Promise.all(['700','italic 800'].map(f=>document.fonts.load(f+' 18px "Barlow Condensed"')))
          window.createArena=({id,light,winter,layout='ring'})=>{
            const profile=readProfile(JSON.stringify({winter,light}))
            const stage=window.stage ??=new Stage(document.querySelector('#scene'),profile)
            stage.p.winter=winter
            const root=stage.field(arenaTrack,light,true)
            const drive={steer:0,brake:0,throttle:1,boost:true,handbrake:false,reset:false}
            let render=true
            const results=[], sounds={break:0,topple:0,tyre:0,solid:0,bad:0}, impacts=[], chimes=[]
            const mode=new Arena({root,light,winter,track:arenaTrack,
              townSound:(kind,level,pan)=>{sounds[kind]++;if(!(level>0&&level<=1&&Math.abs(pan)<=1))sounds.bad++},hud:document.querySelector('#telemetry'),
              chime:hz=>{chimes.push(hz);if(!(hz>=90&&hz<=1800))sounds.bad++},
              impact:(kind,intensity,{pan,distance})=>{
                impacts.push({kind,time:mode.game.time})
                if(!(intensity>0&&intensity<=1&&Math.abs(pan)<=1&&distance>=0))sounds.bad++
              },
              car:cars.find(d=>d.id===id),tune:makeTune,ground:terrainFor(arenaTrack).height,
              prepareVehicle:model=>stage.prepareVehicle(model),draw:(...args)=>{if(render) stage.drawField(...args)},
              end:(summary,score)=>results.push({summary,score})},layout)
            stage.prepareField(root)
            const info=stage.canvas.info
            const prepared=info.programs.length
            const known=new Set(info.programs.map(p=>p.cacheKey))
            window.arena=mode
            window.leave=()=>{
              mode.dispose()
              stage.stop()
            }
            // Every frame drawn, so a program first used mid-round shows up.
            window.driveRendered=(until,every=3)=>{
              let frame=0
              while(mode.game.time<until && !mode.game.done) {
                render=frame++%every===0
                drive.boost=(mode.game.time%5)<1
                mode.update(1/30,drive)
              }
              render=true
              const town=mode.game.town
              // The most booms that started inside any one second.
              const booms=impacts.filter(i=>i.kind==='boom').map(i=>i.time)
              const boomPeak=Math.max(0,...booms.map(t=>booms.filter(u=>u>=t&&u<t+1).length))
              const kinds={}
              for(const i of impacts) kinds[i.kind]=(kinds[i.kind]??0)+1
              return {prepared,programs:info.programs.length,frames:frame,sounds:{...sounds},impacts:kinds,boomPeak,
                added:info.programs.filter(p=>!known.has(p.cacheKey)).map(p=>p.name+' '+p.cacheKey.slice(0,160)),
                broken:town?town.units.filter((_,i)=>!town.breakables.standing(i)).length:0,
                restocked:town?town.breakables.events.since(1).filter(e=>e.kind==='restock').length:0}
            }
            window.townState=()=>{
              const town=mode.game.town
              return {units:town.units.length,
                standing:town.units.map((_,i)=>town.breakables.standing(i)?1:0).join(''),
                poses:mode.game.field.map(d=>[d.x,d.z,d.yaw].map(v=>v.toFixed(3)).join()).join(';')}
            }
            window.advanceTo=time=>{
              render=false
              while(mode.game.time+1/30<time && !mode.game.done) {
                drive.boost=(mode.game.time%5)<1
                mode.update(1/30,drive)
              }
              render=true
              stage.resize()
              mode.update(1/30,drive)
            }
            // K9: deal the player a prize where it drives, then run frames
            // with every one drawn, pressing Use item on the first if asked.
            window.dealItem=()=>{
              const me=mode.game.field[0]
              Object.assign(mode.items.deck.states[0],{held:null,rolling:0,charges:0,firing:0,windup:0})
              mode.items.deck.place([{x:me.x,z:me.z,drop:'ground',respawn:999}])
              mode.update(1/30,drive)
              const s=mode.items.deck.states[0]
              return {held:s.held,rolling:s.rolling}
            }
            window.itemStep=(seconds,use=false)=>{
              render=true
              const heard=chimes.length, struck=impacts.length
              for(let t=0;t<seconds;t+=1/30) mode.update(1/30,{...drive,item:use&&t===0})
              const s=mode.items.deck.states[0], strip=document.querySelector('.arena-item .hud-reel')
              return {held:s.held,rolling:s.rolling,charges:s.charges,events:mode.items.events.slice(-6).map(e=>e.type+':'+e.kind),
                chimes:chimes.length-heard,knocks:impacts.slice(struck).filter(i=>i.kind==='landing').length,reel:strip?getComputedStyle(strip).transform:'',bad:sounds.bad}
            }
            // A bot's homing rocket at the player, whose slot is empty: the
            // warning shows on the car and in the HUD regardless.
            window.homingAtMe=()=>{
              const items=mode.items, me=mode.game.field[0], bot=mode.game.field[1], car=items.cars[1]
              items.deck.states[0].held=null
              items.deck.states[0].charges=0
              bot.x=me.x-Math.sin(me.yaw)*12; bot.z=me.z+Math.cos(me.yaw)*12; bot.yaw=me.yaw; bot.outUntil=0
              Object.assign(items.deck.states[1],{held:'homing',rolling:0,charges:1})
              mode.update(1/30,drive)
              // Aim as a person would, at the car in the cone, then hand the seat back.
              // Only the player is a target: every other car stands aside.
              car.bot=false
              items.cars.forEach((c,i)=>{if(i>1) c.active=false})
              items.deck.use(1,false,items.emit)
              car.bot=true
              mode.update(1/30,drive)
              const s=mode.items.deck.states[0], shot=items.deck.shots.find(v=>v.kind==='homing' && v.owner===1)
              return {target:shot?.target,warning:s.warning,held:s.held,ring:mode.itemView.warned,chimes:chimes.length}
            }
            window.power=(change=false)=>{
              render=true
              mode.update(1/30,{...drive,shiftUp:!change,shiftDown:change})
              return {kind:mode.game.field[0].trick,acted:mode.game.bursts.some(b=>b.slot===0)}
            }
            window.finish=()=>{
              window.advanceTo(91)
              mode.update(.1,drive)
              mode.dispose()
              stage.stop()
              return {results,drivers:mode.game.field.length,huds:document.querySelectorAll('.arena-hud').length,
                units:mode.game.field[0].units,towers:mode.game.field[0].towers}
            }
          }
          // Menu Retry and Event menu both leave the field: dispose, then stop.
          window.townCycles=count=>{
            const info=window.stage.canvas.info, rows=[]
            for(let i=0;i<count;i++) {
              for(let round=0;round<2;round++) {
                window.createArena({id:i%2?'massey-max':'cx30',light:'day',winter:false,layout:'town'})
                window.advanceTo(1.5)
                window.leave()
              }
              rows.push({geometries:info.memory.geometries,textures:info.memory.textures,programs:info.programs.length})
            }
            return rows
          }
          // A deterministic bridge exercises both sides of the FieldMode
          // contract. Actual socket and lobby tests live in the LAN checks.
          window.networkArena=()=>{
            const stage=window.stage, players=cars.slice(0,8).map((car,slot)=>({
              slot,car:car.id,name:'Ingjaldssandur '+slot
            }))
            stage.p.winter=false
            const field=stage.field(arenaTrack,'day',true)
            const root=new field.constructor()
            root.visible=false
            field.add(root)
            let go=false, render=false, sample, snapshot, packets=0, largest=0
            const results=[],ready=()=>go
            const drive={steer:0,brake:0,throttle:1,boost:false,handbrake:false,reset:false}
            const ctx={light:'day',winter:false,track:arenaTrack,tune:makeTune,
              ground:terrainFor(arenaTrack).height,motion:false}
            const host=new Arena({...ctx,root,hud:document.createElement('div'),car:cars[0],
              lan:{host:true,slot:0,players,ready,connected:i=>i===7,input:i=>i===7?sample:undefined,
                publish:data=>{
                  const json=JSON.stringify(data)
                  packets++
                  largest=Math.max(largest,json.length)
                  snapshot=JSON.parse(json)
                }},
              draw:()=>{},end:(summary,score)=>results.push({summary,score})
            })
            const hud=document.querySelector('#telemetry')
            const guest=new Arena({...ctx,root:field,hud,car:cars[7],
              lan:{host:false,slot:7,players,ready,send:input=>sample=input,get snapshot(){return snapshot}},
              prepareVehicle:model=>stage.prepareVehicle(model),draw:(...args)=>{if(render)stage.drawField(...args)},
              end:(summary,score)=>results.push({summary,score})
            })
            stage.prepareField(field)
            const cue=()=>hud.querySelector('[data-ring=cue]').textContent
            host.update(.1,drive)
            guest.update(.1,drive)
            const waiting=cue(), frozen=host.game.tick===0 && guest.game.tick===0
            go=true
            for(let i=0;i<100;i++) {
              host.update(1/20,drive)
              guest.update(1/20,drive)
            }
            const before=guest.game.tick
            const moving=host.game.field[7].speed>0
            for(let i=0;i<20;i++) guest.update(.05,drive)
            const stalled=cue(),still=guest.game.tick===before
            host.update(.05,drive)
            guest.update(.05,drive)
            const resumed=cue(),ahead=guest.game.tick>before
            window.advanceTo=()=>{
              render=true
              stage.resize()
              guest.update(0,drive)
              render=false
            }
            window.finish=()=>{
              for(let i=0;i<1900 && !host.game.done;i++){
                host.update(.05,drive)
                guest.update(.05,drive)
              }
              const same=guest.game.done && host.game.field.every((d,i)=>d.score===guest.game.field[i].score)
              const hostScores=[host.game.field[0].score,host.game.field[7].score]
              host.dispose()
              guest.dispose()
              stage.stop()
              return {same,hostScores,results,packets,largest,botScore:host.game.field[6].score}
            }
            return {waiting,frozen,moving,stalled,still,resumed,ahead}
          }
        </script></body></html>`)
    })
  }}]})
let browser
try {
  await vite.listen()
  browser=await chromium.launch(testBrowser(['--enable-unsafe-swiftshader','--mute-audio']))
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message); console.error(e.message)})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,500))}})
  if(language==='en') await page.addInitScript(()=>localStorage.setItem('sandur.language','en'))
  await page.goto(vite.resolvedUrls.local[0]+'arena-check')
  await page.waitForFunction(()=>window.createArena)
  assert.equal(await page.evaluate(()=>document.documentElement.lang),language)
  const shot=async (name,time)=>{
    // A winter night has black corners of its own, so one dark point says nothing: seven rows of seven do.
    const lit=await page.evaluate(async t=>{
      await new Promise(requestAnimationFrame)
      window.advanceTo(t)
      const gl=window.stage.canvas.getContext(), w=gl.drawingBufferWidth, h=gl.drawingBufferHeight
      const rgba=new Uint8Array(4)
      // The light of the aurora is read back through a buffer that stays bound until it has come, and no other read works past it.
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null)
      let lit=0
      for(let i=1;i<8;i++) for(let j=1;j<8;j++) {
        gl.readPixels(Math.floor(w*i/8),Math.floor(h*j/8),1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgba)
        if(rgba[0]||rgba[1]||rgba[2]) lit++
      }
      return lit
    },time)
    await page.screenshot({path:out+'/arena-'+(language==='en'?'en-':'')+name+'.jpg',quality:92})
    assert.ok(lit>24,name+' blank scene: '+lit+' of 49 points are lit')
    const bad=await page.evaluate(()=>{
      const boxes=[...document.querySelectorAll('.arena-hud>div, .pause-icon')].map(e=>({className:e.className,rect:e.getBoundingClientRect()}))
      const issues=[]
      for(const [i,{className,rect:r}] of boxes.entries()) {
        if(!r.width||!r.height) continue
        if(r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight) issues.push(className)
        for(const {className:b,rect:q} of boxes.slice(i+1)) {
          if(q.width && q.height && r.left<q.right && r.right>q.left && r.bottom>q.top && r.top<q.bottom) issues.push(className+' overlaps '+b)
        }
      }
      return issues
    })
    assert.deepEqual(bad,[],name+' '+bad)
  }
  for(const settings of [{id:'cx30',light:'sunset',winter:false},{id:'massey-max',light:'aurora',winter:true}]) {
    const {id}=settings
    await page.setViewportSize({width:1366,height:768})
    await page.evaluate(opts=>window.createArena(opts),settings)
    await shot(id+'-grid',-2.5)
    assert.match(await page.locator('.arena-standing').textContent(),language==='en'?/Place .*Points/:/Sæti .*Stig/)
    await shot(id+'-drive',1.2)
    for(const [width,height] of [[1280,800],[900,560],[720,390],[640,360],[390,844],[375,667]]) {
      await page.setViewportSize({width,height})
      await shot(id+'-'+width,2.65)
    }
    await page.setViewportSize({width:1366,height:768})
    const bale=id==='massey-max'
    if(bale) assert.equal((await page.evaluate(()=>window.power(true))).kind,1)
    const play=await page.evaluate(()=>window.power())
    assert.equal(play.acted,true)
    assert.equal(play.kind,bale?2:1)
    await shot(id+'-power',bale?3.17:2.99)
    assert.equal(await page.locator('.arena-power').getAttribute('data-kind'),String(play.kind))
    await shot(id+'-last',85)
    const result=await page.evaluate(()=>window.finish())
    assert.equal(result.results.length,1)
    assert.match(result.results[0].summary,language==='en'?/ring outs?$/:/ýtt út/)
    assert.ok(result.results[0].score>0)
    assert.equal(result.drivers,6)
    assert.equal(result.huds,0)
    console.log(settings,result)
  }
  // Kassaveisla: the same HUD contract, the A7 start card and G4 goal, a
  // full round, retry restoring the same town and every program compiled
  // before the first frame of driving.
  const townShot=async (name,time,[width,height])=>{
    await page.setViewportSize({width,height})
    await shot('town-'+name+'-'+width+'x'+height,time)
  }
  for(const settings of [{id:'cx30',light:'day',winter:false,layout:'town'},{id:'massey-max',light:'aurora',winter:true,layout:'town'}]) {
    await page.setViewportSize({width:1366,height:768})
    await page.evaluate(opts=>window.createArena(opts),settings)
    const first=await page.evaluate(()=>window.townState())
    assert.ok(first.standing.split('').every(s=>s==='1'))
    // One unbroken viewport: a resize rebuilds the resolve passes.
    const round=await page.evaluate(()=>window.driveRendered(45))
    assert.ok(round.broken>0 && round.restocked>0,JSON.stringify(round))
    // Breaks, topples and wall hits are heard, never as a stacked roar.
    assert.ok(round.sounds.break>0 && round.sounds.topple>0 && round.sounds.tyre+round.sounds.solid>0 && !round.sounds.bad,
      JSON.stringify(round.sounds))
    assert.ok(round.sounds.break<=45/.06,JSON.stringify(round.sounds))
    // K10: every event on the shared impact bus; three near booms a second,
    // plus at most one far one that started while fewer than two sounded.
    assert.ok(round.impacts.boom>0 && round.impacts.crash>0 && round.impacts.landing>0,JSON.stringify(round.impacts))
    assert.ok(round.boomPeak>=1 && round.boomPeak<=4,'booms in one second: '+round.boomPeak)
    assert.deepEqual(round.added,[],'programs compiled after the warm-up')
    assert.equal(round.programs,round.prepared)
    const result=await page.evaluate(()=>window.finish())
    assert.equal(result.results.length,1)
    assert.match(result.results[0].summary,language==='en'?/crates? smashed$/:/kass(i brotinn|ar brotnir)$/)
    assert.ok(result.results[0].score>0 && result.units>0)
    assert.equal(result.drivers,6)
    assert.equal(result.huds,0)
    // Retry: the same town, every unit standing, the same start poses.
    await page.evaluate(opts=>window.createArena(opts),settings)
    assert.deepEqual(await page.evaluate(()=>window.townState()),first,'retry restores the same town')
    await townShot(settings.id+'-grid',-2.5,[1366,768])
    assert.equal(await page.locator('.arena-card').isVisible(),true)
    assert.equal(await page.locator('.arena-power').count(),0)
    assert.equal(await page.locator('.arena-goal svg.full').count(),0)
    assert.equal(await page.locator('.arena-goal span svg').count(),5)
    assert.match(await page.locator('.arena-card').innerText(),language==='en'?/Breaks\s+Bounces/i:/Brotnar\s+Skoppar/i)
    for(const size of [[640,360],[1280,800]]) await townShot(settings.id+'-card',-2.4,size)
    // The first castle burst: comic words and pops where the crates fall.
    await townShot(settings.id+'-pop',1.5,[1280,800])
    await page.evaluate(()=>window.driveRendered(2.6))
    assert.equal(await page.locator('.arena-card').isVisible(),false)
    for(const size of [[1280,800],[900,560],[720,390],[640,360],[390,844],[375,667]]) await townShot(settings.id+'-drive',2.65,size)
    // K9: the shared reel top left while the car drives on, the stamp, then
    // the prize used on the circuit Use item binding.
    await page.setViewportSize({width:1280,height:800})
    const dealt=await page.evaluate(()=>window.dealItem())
    assert.ok(dealt.held && dealt.rolling>0,JSON.stringify(dealt))
    await page.evaluate(()=>window.itemStep(.5))
    await shot('town-'+settings.id+'-item-reel',0)
    assert.equal(await page.locator('.arena-item').getAttribute('data-item'),'rolling')
    const stamped=await page.evaluate(()=>window.itemStep(1.1))
    assert.equal(stamped.rolling,0)
    await shot('town-'+settings.id+'-item-stamp',0)
    assert.equal(await page.locator('.arena-item').getAttribute('data-item'),stamped.held)
    const used=await page.evaluate(()=>window.itemStep(.4,true))
    await shot('town-'+settings.id+'-item-use',0)
    assert.ok(used.held===null || used.charges<stamped.charges,'Use item fires the prize '+JSON.stringify(used))
    // The reel turns in silence and stops with a knock.
    assert.ok(stamped.chimes===0 && stamped.knocks>0 && !stamped.bad,'a silent reel that stops with a knock '+JSON.stringify(stamped))
    console.log('item',settings.id,dealt,stamped.held,used)
    // The reel strip really moves (its stylesheet is loaded), and the slot
    // clears the pause button and the standing on phones.
    for(const size of [[390,844],[375,667]]) {
      await page.setViewportSize({width:size[0],height:size[1]})
      const again=await page.evaluate(()=>window.dealItem())
      assert.ok(again.held && again.rolling>0,JSON.stringify(again))
      const early=await page.evaluate(()=>window.itemStep(.2))
      const later=await page.evaluate(()=>window.itemStep(.25))
      assert.ok(early.reel && early.reel!=='none' && early.reel!==later.reel,'the reel strip moves: '+early.reel+' then '+later.reel)
      await shot('town-'+settings.id+'-item-reel-'+size.join('x'),0)
      await page.evaluate(()=>window.itemStep(1.1))
      await shot('town-'+settings.id+'-item-stamp-'+size.join('x'),0)
    }
    await page.setViewportSize({width:1280,height:800})
    // Ask 3: a homing rocket at an empty-handed player still warns them.
    const warned=await page.evaluate(()=>window.homingAtMe())
    assert.equal(warned.target,0,JSON.stringify(warned))
    assert.ok(warned.warning>0 && warned.held===null && warned.ring,'the warning ring shows: '+JSON.stringify(warned))
    assert.equal(await page.locator('.arena-item').isVisible(),true)
    assert.equal(await page.locator('.arena-item').getAttribute('data-item'),'warning')
    assert.equal(await page.locator('.arena-item.is-warned').count(),1)
    await shot('town-'+settings.id+'-item-warning',0)
    await page.evaluate(()=>window.driveRendered(45))
    for(const size of [[1280,800],[640,360]]) await townShot(settings.id+'-late',45.1,size)
    await page.evaluate(()=>window.leave())
    console.log(settings,{round,summary:result.results[0].summary,units:result.units,towers:result.towers})
  }
  const cycles=await page.evaluate(count=>window.townCycles(count),Number(process.env.ARENA_CYCLES||20))
  for(const row of cycles) assert.deepEqual(row,cycles[0],'GPU resources grew over enter/retry/leave: '+JSON.stringify(cycles))
  console.log('town enter/retry/leave cycles',cycles.length,cycles[0])
  await page.setViewportSize({width:1366,height:768})
  const net=await page.evaluate(()=>window.networkArena())
  assert.equal(net.waiting,language==='en'?'Waiting for drivers':'Beðið eftir ökumönnum')
  assert.equal(net.stalled,language==='en'?'Waiting for host':'Beðið eftir gestgjafa')
  assert.notEqual(net.resumed,net.stalled)
  assert.ok(net.frozen && net.still && net.moving && net.ahead)
  await shot('network-eight',0)
  const final=await page.evaluate(()=>window.finish())
  assert.ok(final.same && final.botScore>0 && final.largest<1500)
  assert.deepEqual(final.results.map(result=>result.score),final.hostScores)
  console.log('8 drivers, local test bridge',final)
  assert.deepEqual(errors,[])
} finally {
  await browser?.close()
  await vite.close()
}
