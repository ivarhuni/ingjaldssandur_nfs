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
          import { Arena, arenaTrack } from '/src/arena.ts'
          import { Stage } from '/src/stage.ts'
          import { readProfile } from '/src/profile.ts'
          import { cars, makeTune } from '/src/cars.ts'
          import { terrainFor } from '/src/terrain-height.ts'
          await Promise.all(['700','italic 800'].map(f=>document.fonts.load(f+' 18px "Barlow Condensed"')))
          window.createArena=({id,light,winter})=>{
            const profile=readProfile(JSON.stringify({winter,light}))
            const stage=window.stage ??=new Stage(document.querySelector('#scene'),profile)
            stage.p.winter=winter
            const root=stage.field(arenaTrack,light,true)
            const drive={steer:0,brake:0,throttle:1,boost:true,handbrake:false,reset:false}
            let render=true
            const results=[]
            const mode=new Arena({root,light,winter,track:arenaTrack,hud:document.querySelector('#telemetry'),
              car:cars.find(d=>d.id===id),tune:makeTune,ground:terrainFor(arenaTrack).height,
              prepareVehicle:model=>stage.prepareVehicle(model),draw:(...args)=>{if(render) stage.drawField(...args)},
              end:(summary,score)=>results.push({summary,score})})
            stage.prepareField(root)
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
              return {results,drivers:mode.game.field.length,huds:document.querySelectorAll('.arena-hud').length}
            }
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
    const pixel=await page.evaluate(async t=>{
      await new Promise(requestAnimationFrame)
      window.advanceTo(t)
      const gl=window.stage.canvas.getContext()
      const rgba=new Uint8Array(4)
      gl.readPixels(Math.floor(gl.drawingBufferWidth/2),Math.floor(gl.drawingBufferHeight/2),1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgba)
      return [...rgba]
    },time)
    assert.ok(pixel.some((v,i)=>i<3 && v>0),name+' blank scene')
    await page.screenshot({path:out+'/arena-'+(language==='en'?'en-':'')+name+'.jpg',quality:92})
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
    for(const [width,height] of [[900,560],[720,390],[640,360],[390,844],[375,667]]) {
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
