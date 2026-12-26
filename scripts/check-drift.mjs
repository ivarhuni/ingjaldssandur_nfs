// Run both drift sprints against Stage and the real tyre meshes, with fixed
// steering inputs. Draw selected frames, no requestAnimationFrame speed test.
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { testBrowser } from './test-browser.mjs'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const out='.studio/valley'
const language=process.env.GAME_LANG==='en'?'en':'is'
await mkdir(out,{recursive:true})
const server=await createServer({
  cacheDir:out+'/drift-vite',
  server:{host:'127.0.0.1',port:0,hmr:false},
  plugins:[{
    name:'drift-test',
    configureServer(server) {
      server.middlewares.use('/drift-test',(_,response)=>{
        response.setHeader('Content-Type','text/html; charset=utf-8')
        response.end(`<!doctype html><html><head><link rel="icon" href="data:,"></head><body data-screen="field" style="margin:0"><div id="scene"></div><div id="telemetry"></div><main id="ui"><button class="pause-icon">Ⅱ</button></main>
        <script type="module">
        import '/node_modules/@fontsource/barlow/latin-700.css'
        import '/node_modules/@fontsource/barlow-condensed/latin-800-italic.css'
        import '/src/style.css'
        import '/src/events.css'
        import '/src/hud.css'
        import '/src/speedo.css'
        import { Drift, driftVenues, driftBest } from '/src/drift.ts'
        import { Stage } from '/src/stage.ts'
        import { cars, makeTune } from '/src/cars.ts'
        import { readProfile } from '/src/profile.ts'
        import { drivingSurface } from '/src/field-session.ts'
        window.spec={Drift,driftVenues,driftBest,Stage,cars,makeTune,readProfile,drivingSurface}
        </script></body></html>`)
      })
    }
  }]
})
let browser
try {
  await server.listen()
  browser=await chromium.launch(testBrowser(['--mute-audio','--enable-unsafe-swiftshader']))
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  page.on('pageerror',e=>{console.error(e);errors.push(e.message)})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,600))}})
  if(language==='en') await page.addInitScript(()=>localStorage.setItem('sandur.language','en'))
  await page.goto(server.resolvedUrls.local[0]+'drift-test')
  await page.waitForFunction(()=>window.spec)
  assert.equal(await page.evaluate(()=>document.documentElement.lang),language)
  const shot=async label=>{
    // Chromium can dispatch resize between the draw and a screenshot. Unlike
    // the game, this harness does not have an animation loop to redraw it.
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>{
      window.stage.resize()
      window.go(0)
      resolve()
    })))
    await page.evaluate(()=>document.fonts.ready)
    await page.screenshot({path:out+'/drift-'+(language==='en'?'en-':'')+label+'.jpg',quality:92})
    const bad=await page.evaluate(()=>{
      const controls=[...document.querySelectorAll('.drift-hud > div, .speedo, .pause-icon')].filter(b=>b.textContent.length>0)
      const outside=[]
      for (const a of controls) {
        const r=a.getBoundingClientRect()
        if(r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight) outside.push(a.className)
        for(const b of controls) {
          if(a===b) continue
          const q=b.getBoundingClientRect()
          if(r.x<q.right && q.x<r.right && r.y<q.bottom && q.y<r.bottom) outside.push(a.className+' / '+b.className)
        }
      }
      return outside
    })
    assert.deepEqual(bad,[],label+' '+bad)
  }
  const records=[0,0]
  for(const [index,id,light,motion=true,winter=false] of [
    [0,'cx30','day'],[1,'massey-max','sunset'],[0,'rover','aurora',false,true],
    [1,'cx30','rain'],[0,'rover','rain'],[1,'massey-max','rain'],[0,'cx3','rain',false],
  ]) {
    const label=light==='rain'?'wet-'+id:id
    await page.setViewportSize({width:1366,height:768})
    await page.evaluate(([index,id,light,motion,winter])=>{
      const { Drift,driftVenues,Stage,cars,makeTune,readProfile,drivingSurface }=window.spec
      const prefs=window.prefs ??=readProfile(null)
      prefs.motion=motion
      prefs.winter=winter
      const stage=window.stage ??=new Stage(document.querySelector('#scene'),prefs)
      const track=driftVenues[index].track
      const root=stage.field(track,light)
      const car=cars.find(c=>c.id===id)
      let draw=true
      window.result={ends:0,tyres:false}
      const ctx={root,track,car,tune:makeTune,light,hud:document.querySelector('#telemetry'),
        winter:prefs.winter,motion:prefs.motion,
        ground:drivingSurface(track),hint:action=>action==='throttle'?'W':'Space',
        prepareVehicle:model=>stage.prepareVehicle(model),draw:(...args)=>{if(draw)stage.drawField(...args)},
        motor:(dt,speed,gas,slide)=>{if(slide && speed>0 && gas>0)window.result.tyres=true},
        end:(summary,score)=>{window.result.ends++;Object.assign(window.result,{summary,score})}}
      const mode=window.mode=new Drift(ctx)
      stage.prepareField(root)
      window.go=(target)=>{
        for(let i=0;i<1000 && mode.run.distance<target && !mode.run.finished;i++) {
          const run=mode.run
          const gate=run.gates[run.next]
          draw=false
          mode.update(1/30,{throttle:1,brake:0,steer:Math.sign(gate?.side??0),handbrake:false,boost:false})
        }
        draw=true
        mode.update(0,{throttle:1,brake:0,steer:0})
      }
    },[index,id,light,motion,winter])
    await shot(label+'-start')
    assert.equal(await page.locator('[data-goal]').textContent(),language==='en'?'Target 5,000':'Markmið 5.000')
    assert.equal(await page.locator('[data-gate]').textContent(),language==='en'?'Gate 01 / 10':'Hlið 01 / 10')
    await page.evaluate(()=>window.go(69))
    await shot(label+'-slide')
    const spray=await page.evaluate(()=>{
      const {ctx,run}=window.mode
      const water=['CLOUD','CHIP'].map(kind=>ctx.root.getObjectByName('Wheel effect '+kind))
      const sample=()=>water.map(w=>w?.visible?[w.geometry.instanceCount,w.material.uniforms.seconds.value]:null)
      const before=sample()
      window.go(0)
      return {before,after:sample(),sliding:run.sliding,score:run.score}
    })
    assert.ok(spray.sliding && spray.score>0)
    assert.deepEqual(spray.before,spray.after)
    assert.ok(spray.before.every(layer=>light==='rain' && motion?layer?.[0]>0:layer===null))
    for(const [width,height] of [[900,560],[720,390],[640,360],[390,844],[375,667]]) {
      await page.setViewportSize({width,height})
      await page.evaluate(()=>window.go(0))
      await shot(label+'-'+width)
    }
    await page.setViewportSize({width:1366,height:768})
    await page.evaluate(()=>window.go(545))
    await shot(label+'-finish')
    const result=await page.evaluate(()=>{
      window.go(1000)
      const best=window.spec.driftBest(window.mode.run.venue.track)
      const hasDust=window.mode.ctx.root.getObjectByName('Drift slipstream')?.geometry.instanceCount>0
      window.mode.dispose()
      window.stage.stop()
      return {...window.result,best,hasDust,huds:document.querySelectorAll('.drift-hud').length}
    })
    assert.ok(result.score>=5000)
    assert.ok(result.summary.startsWith(language==='en'?'Target met · 10/10 gates':'Markmiði náð · 10/10 hlið'))
    records[index]=Math.max(records[index],result.score)
    assert.equal(result.best,records[index])
    assert.equal(result.ends,1)
    assert.equal(result.tyres,true)
    assert.equal(result.hasDust,motion && light!=='rain')
    assert.equal(result.huds,0)
    console.log(label,result)
  }
  await page.reload()
  await page.waitForFunction(()=>window.spec)
  assert.deepEqual(await page.evaluate(()=>window.spec.driftVenues.map(v=>window.spec.driftBest(v.track))),records)
  assert.deepEqual(errors,[])
} finally {
  await browser?.close()
  await server.close()
}
