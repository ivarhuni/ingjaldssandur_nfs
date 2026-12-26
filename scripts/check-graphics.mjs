// Exercise the public menus, persisted profile, canvas and simulated pad.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { testBrowser } from './test-browser.mjs'
import { createServer } from 'vite'

const portable = process.argv.includes('--portable')
const out = '.studio/graphics-ui/'+(portable?'portable':'web')
await mkdir(out,{recursive:true})
const server = portable?undefined:await createServer({server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
let browser
try {
  await server?.listen()
  browser = await chromium.launch(testBrowser(['--enable-unsafe-swiftshader','--mute-audio']))
  const page = await browser.newPage({viewport:{width:1280,height:800}})
  if(portable) await page.context().setOffline(true)
  page.setDefaultTimeout(30000)
  const errors = []
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,400))})
  await page.addInitScript(()=>{
    // The title car's drive-in has been seen: a first press acts at once.
    sessionStorage.setItem('sandur.arrived','1')
    const pad = {id:'Standard controller',mapping:'standard',connected:true,index:0,axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false}))}
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]})
  })
  const tap = index=>page.evaluate(async index=>{
    const button = navigator.getGamepads()[0].buttons[index]
    button.value=1
    await new Promise(requestAnimationFrame)
    button.value=0
    await new Promise(requestAnimationFrame)
  },index)
  // #ui only: the leaving screen's copy fades out beside it for a moment.
  const action = name=>page.locator('#ui [data-act="'+name+'"]').first()
  const click = async name=>{
    await action(name).click()
    // A mode with a second local seat asks for the player count first.
    if(['cup','race','map','story'].includes(name) && await page.evaluate(()=>document.body.dataset.screen==='players'))
      await action('players-1').click()
  }
  const focus = name=>page.waitForSelector('#ui [data-act="'+name+'"]:focus')
  const screen = name=>page.waitForSelector('body[data-screen="'+name+'"]')
  const key = code=>page.keyboard.press(code)
  const settings = async()=>{await click('settings');await click('quality');await screen('graphics');await focus('preset')}
  const state = ()=>page.evaluate(()=>JSON.parse(localStorage.getItem('need-for-sandur.v1')))
  const tier = name=>page.locator('#ui .graphics-preset [data-tier="'+name+'"]').click()
  const layout = async(language,paused=false)=>{
    for(const [width,height] of [[1280,800],[900,560],[720,390],[390,844],[320,568]]) {
      await page.setViewportSize({width,height})
      await page.mouse.move(0,0)
      const problems=await page.evaluate(async()=>{
        await document.fonts.ready
        // A resize can deal the page in again: measure where the rows settle.
        await Promise.all(document.getAnimations().filter(a=>a.playState==='running'&&a.effect?.getComputedTiming().endTime!==Infinity).map(a=>a.finished.catch(()=>{})))
        await new Promise(requestAnimationFrame)
        const issues=[]
        const all=[...document.querySelectorAll('#ui .graphics-panel > *, #ui .graphics-panel span, #ui .graphics-panel strong, #ui .graphics-panel i')]
        for(const el of all) {
          const r=el.getBoundingClientRect()
          if(r.left<0 || r.right>innerWidth+.6 || r.top<0 || r.bottom>innerHeight+.6 ||
             el.scrollWidth>el.clientWidth+2 || el.scrollHeight>el.clientHeight+2)
            issues.push(el.outerHTML.slice(0,130))
          if(el.matches('button') && !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
            issues.push('occluded '+el.dataset.act)
        }
        const header=document.querySelector('#ui .inner-head').getBoundingClientRect()
        const footer=document.querySelector('#ui footer').getBoundingClientRect()
        if(header.bottom>all[0].getBoundingClientRect().top ||
            footer.height && footer.top<document.querySelector('#ui .graphics-notes').getBoundingClientRect().bottom)
          issues.push('header or footer collision')
        return issues
      })
      const id=language+'-'+width+(paused?'-pause':'')
      await page.screenshot({path:out+'/'+id+'.jpg',quality:92})
      assert.deepEqual(problems,[],id+' '+problems.join(', '))
    }
    await page.setViewportSize({width:900,height:560})
  }

  await page.goto(portable?pathToFileURL('release/need-for-sandur.html').href:server.resolvedUrls.local[0])
  await screen('home')
  await click('settings')
  await action('quality').focus()
  await key('ArrowRight')
  await screen('graphics')
  await focus('preset')
  assert.equal(await page.locator('#ui .inner-head h1').textContent(),'Myndgæði')
  assert.equal(await page.locator('#ui [data-tier].chosen').getAttribute('data-tier'),'high')
  await layout('is')
  await tap(14)
  assert.equal((await state()).quality,'medium')
  await tap(14)
  assert.equal((await state()).quality,'low')
  await tap(15)
  assert.equal((await state()).quality,'medium')
  await tap(13)
  await focus('msaa')
  await tap(0)
  assert.deepEqual((await state()).graphics,{msaa:8})
  await tap(1)
  await focus('quality')
  assert.match(await action('quality').textContent(),/Eigin stilling/)
  await tap(0)
  await focus('preset')
  await key('Escape')
  await focus('quality')
  await key('Escape')
  await screen('home')
  await Promise.all([page.waitForEvent('load'),click('language')])
  await screen('home')
  await settings()
  assert.equal(await page.locator('#ui .inner-head h1').textContent(),'Graphics')
  assert.match(await action('preset').getAttribute('aria-label'),/Custom/)
  assert.match(await action('msaa').textContent(),/8× MSAA/)
  for(const [key,label] of Object.entries({msaa:'Multisampling Anti-Aliasing Mode',model:'Model/Texture Detail',
    shader:'Shader Detail',particles:'Particle Detail',filter:'Texture Filtering Mode'}))
    assert.ok((await action(key).textContent()).includes(label))
  await layout('en')
  await tier('high')
  assert.equal((await state()).quality,'high')
  assert.equal((await state()).graphics,undefined)
  await tier('medium')
  await key('ArrowDown')
  await focus('msaa')
  await key('ArrowLeft')
  await page.waitForFunction(()=>document.querySelector('#ui [data-act="msaa"] strong').textContent.includes('2×'))
  await key('ArrowLeft')
  await page.waitForFunction(()=>document.querySelector('#ui [data-act="msaa"] strong').textContent.includes('Off'))
  await click('model')
  await action('shader').locator('[data-delta="-1"]').click()
  await click('particles')
  await click('filter')
  const overrides = {msaa:0,model:'high',shader:'low',particles:'high',filter:16}
  assert.deepEqual((await state()).graphics,overrides)
  await page.reload()
  await screen('home')
  await settings()
  assert.deepEqual((await state()).graphics,overrides)
  assert.match(await action('model').textContent(),/High/)
  assert.match(await action('shader').textContent(),/Low/)
  assert.match(await action('particles').textContent(),/High/)
  assert.match(await action('filter').textContent(),/16×/)
  await tier('low')
  assert.equal((await state()).graphics,undefined)
  await click('back')
  await click('back')
  await click('race')
  await screen('driver')
  await focus('driver-confirm')
  await tap(0)
  await screen('race')
  const frame=()=>page.evaluate(async()=>{
    await new Promise(requestAnimationFrame)
    const gl=document.querySelector('#scene canvas').getContext('webgl2')
    return {width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,error:gl.getError(),lost:gl.isContextLost()}
  })
  const before=await frame()
  await key('Escape')
  await screen('pause')
  await settings()
  await tier('medium')
  await click('shader')
  await focus('shader')
  assert.match(await page.locator('#ui .graphics-notes').textContent(),/GPU support.*next event/s)
  await layout('en',true)
  await click('back')
  await focus('quality')
  await click('back')
  await focus('settings')
  await click('resume')
  await screen('race')
  const after=await frame()
  assert.ok(after.width>before.width && after.height>before.height)
  await key('Escape')
  await screen('pause')
  await click('restart')
  await screen('race')
  const retry=await frame()
  for(const result of [before,after,retry]) {assert.equal(result.error,0);assert.equal(result.lost,false)}
  await key('Escape')
  await screen('pause')
  await click('home')
  await screen('home')
  await settings()
  assert.deepEqual((await state()).graphics,{shader:'high'})
  await tier('medium')
  assert.equal((await state()).graphics,undefined)
  await click('back')
  await click('back')
  await screen('home')
  // Real, non-bubbling WebGL events. Check automatic restoration during a
  // race and the manual exit if restoration never arrives in the garage.
  const lose = async message=>{
    const ext=await page.evaluateHandle(()=>document.querySelector('#scene canvas').getContext('webgl2').getExtension('WEBGL_lose_context'))
    await ext.evaluate(e=>e.loseContext())
    await screen('recovery')
    await focus('reload')
    assert.equal(await page.locator('#ui [role="alert"]').textContent(),message)
    assert.equal(await page.locator('#telemetry').isVisible(),false)
    return ext
  }
  const saved=await state()
  await click('race')
  await screen('race')
  const ext=await lose('Graphics interrupted')
  await Promise.all([page.waitForEvent('load'),ext.evaluate(e=>e.restoreContext())])
  await screen('home')
  assert.equal(await page.locator('#scene canvas').count(),0)
  assert.deepEqual(await state(),saved)
  await Promise.all([page.waitForEvent('load'),click('language')])
  await screen('home')
  await click('garage')
  await screen('garage')
  const fresh=await frame()
  assert.ok(!fresh.lost && !fresh.error && fresh.width>0)
  await lose('Myndin datt út')
  await Promise.all([page.waitForEvent('load'),key('Enter')])
  await screen('home')
  await click('garage')
  await screen('garage')
  await lose('Myndin datt út')
  await Promise.all([page.waitForEvent('load'),key('Escape')])
  await screen('home')
  assert.deepEqual(await state(),saved)
  assert.deepEqual(errors,[])
  console.log('Graphics passed', {portable,before,after,retry,fresh})
} finally {
  await browser?.close()
  await server?.close()
}
