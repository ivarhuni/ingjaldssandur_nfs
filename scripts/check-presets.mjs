// Every picture quality really reaches the screen, also on graphics drivers that
// can do less. A pass the driver will not link stops nothing: the game runs on
// behind a black picture. So look at the pixels, not only for errors.
// Run from the project root after a build; npm run check:presets builds first.
//
//   node scripts/check-presets.mjs                every setting, then the lesser drivers
//   node scripts/check-presets.mjs --stills DIR   and keep each picture
//   node scripts/check-presets.mjs --only low,bytes
//
// Headless shell only (scripts/test-browser.mjs), a disposable profile per run.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { testBrowser } from './test-browser.mjs'
import { rowOf } from './menu-rows.mjs'

const option=name=>{
  const i=process.argv.indexOf(name)
  return i>0 && process.argv[i+1] && !process.argv[i+1].startsWith('--') ? process.argv[i+1] : undefined
}
const stills=option('--stills'), only=option('--only')?.split(',')
if(stills) await mkdir(stills,{recursive:true})
const floats='EXT_color_buffer_float', halves='EXT_color_buffer_half_float'
const cases=[
  {name:'high',quality:'high'},{name:'medium',quality:'medium'},{name:'low',quality:'low'},
  {name:'auto',quality:'auto'},{name:'performance',quality:'performance'},
  // Half floats without the packed and the 32-bit ones, then no floats at all.
  {name:'halves',quality:'high',lacks:[floats]},{name:'bytes',quality:'high',lacks:[floats,halves]},
  {name:'low-bytes',quality:'low',lacks:[floats,halves]},
].filter(c=>!only || only.includes(c.name))

const server=await preview({preview:{host:'127.0.0.1',port:0}})
const url=server.resolvedUrls.local[0]
const browser=await chromium.launch(testBrowser(['--mute-audio','--disable-frame-rate-limit']))

async function open({quality,lacks=[]}) {
  const context=await browser.newContext({viewport:{width:1280,height:800}})
  const page=await context.newPage()
  page.setDefaultTimeout(40000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,600))})
  await page.addInitScript(({quality,lacks})=>{
    sessionStorage.setItem('sandur.driver-ready','1')
    // The title car has arrived, so the first press acts instead of landing it.
    sessionStorage.setItem('sandur.arrived','1')
    sessionStorage.setItem('sandur.bench','1')
    if(localStorage.getItem('sandur.language')===null) localStorage.setItem('sandur.language','is')
    if(localStorage.getItem('need-for-sandur.v1')===null)
      localStorage.setItem('need-for-sandur.v1',JSON.stringify({assist:true,quality,split:'side',light:'day'}))
    // What a driver does not offer, it does not do: a browser turns these on
    // only when a page asks for them by name.
    const {getExtension,getSupportedExtensions}=WebGL2RenderingContext.prototype
    WebGL2RenderingContext.prototype.getExtension=function(name){ return lacks.includes(name) ? null : getExtension.call(this,name) }
    WebGL2RenderingContext.prototype.getSupportedExtensions=function(){ return getSupportedExtensions.call(this).filter(name=>!lacks.includes(name)) }
    const raf=requestAnimationFrame.bind(window)
    let simulated=performance.now(), last=0
    window.requestAnimationFrame=fn=>raf(t=>{
      if(t!==last) {simulated=Math.max(t,simulated+125); last=t}
      fn(simulated)
    })
  },{quality,lacks})
  await page.goto(url)
  await page.waitForSelector('body[data-screen="home"]')
  await page.evaluate(()=>document.fonts.ready)
  // #ui only: the leaving screen's copy fades out beside it for a moment.
  const act=id=>page.locator(rowOf(id)).first().click()
  const screen=id=>page.waitForSelector('body[data-screen="'+id+'"]')
  const frames=n=>page.evaluate(async n=>{for(let i=0;i<n;i++) await new Promise(requestAnimationFrame)},n)
  const home=async()=>{
    await page.keyboard.press('Escape')
    await screen('pause')
    await act('home')
    await screen('home')
  }
  return {context,page,errors,act,screen,frames,home}
}

const seen={}
// The drawn world alone, without menus and gauges: its light, as the eye
// weighs it, in 32 by 20 patches.
async function look(s,name,place,until=Date.now()+15000,before) {
  await s.frames(3)
  await s.page.addStyleTag({content:'body > :not(#scene) { opacity: 0 !important; transition: none !important }'}).then(tag=>tag.evaluate(el=>{el.id='only-the-world'}))
  const picture=await s.page.screenshot({type:'jpeg',quality:92,...stills && {path:stills+'/'+name+'-'+place+'.jpg'}})
  const {patches,colours}=await s.page.evaluate(async source=>{
    document.getElementById('only-the-world').remove()
    const image=await createImageBitmap(await (await fetch(source)).blob())
    const w=32, h=20, small=new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true})
    small.drawImage(image,0,0,w,h)
    const {data}=small.getImageData(0,0,w,h), patches=[], colours=new Set()
    for(let i=0;i<data.length;i+=4) {
      patches.push(Math.round(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2]))
      colours.add([data[i]>>4,data[i+1]>>4,data[i+2]>>4].join())
    }
    return {patches,colours:colours.size}
  },'data:image/jpeg;base64,'+picture.toString('base64'))
  const mean=patches.reduce((a,b)=>a+b)/patches.length, dark=patches.filter(v=>v<6).length/patches.length
  const line=name+' '+place+': light '+mean.toFixed(0)+', '+colours+' colours, '+Math.round(100*dark)+' % black'
  const good=mean>28 && mean<225 && colours>30 && dark<.35
  // A car that is still being read leaves the garage dark: give it its time. The garage
  // stands still, so its picture counts when two in a row show the same light.
  const still=place!=='garage' || before!==undefined && Math.abs(mean-before)<1
  if((!good || !still) && Date.now()<until) {
    await s.page.waitForTimeout(place==='garage' ? 1200 : 300)
    return look(s,name,place,until,mean)
  }
  console.log(line)
  assert.ok(good,'no picture: '+line)
  ;(seen[place] ??= {})[name]=mean
}

try {
  for(const c of cases) {
    const s=await open(c), {page,name=c.name}=s
    try {
      await s.act('garage')
      await s.screen('garage')
      await s.frames(20)
      await look(s,name,'garage',Date.now()+60000)
      await page.keyboard.press('Escape')
      await s.screen('home')
      await s.act('race')
      await page.waitForFunction(()=>['players','race'].includes(document.body.dataset.screen))
      if(await page.evaluate(()=>document.body.dataset.screen==='players')) await s.act('players-1')
      await s.screen('race')
      await page.keyboard.down('w')
      await page.waitForFunction(()=>Number(document.querySelector('[data-speed]')?.textContent)>60)
      await s.frames(12)
      await look(s,name,'race')
      // Wide chase, bumper, the driver's seat, and round to the start.
      for(const place of ['wide','bumper','seat']) {
        await page.keyboard.press('c')
        await look(s,name,place)
      }
      const info=await page.evaluate(()=>window.sandurBench.info())
      // 'auto' is what the first builds wrote for somebody who had never chosen: he gets High, like everybody new.
      assert.equal(info.shader,c.quality==='auto' ? 'high' : c.quality==='high' || c.quality==='medium' ? c.quality : 'low')
      await page.keyboard.up('w')
      await page.keyboard.press('c')
      await s.home()
      // Two lenses share one drawing.
      await s.act('race')
      await s.screen('players')
      await s.act('players-2')
      await s.screen('split')
      await s.act('split-go')
      await s.screen('race')
      await page.keyboard.down('w')
      await page.keyboard.down('ArrowUp')
      await page.waitForFunction(()=>Number(document.querySelector('.split-hud-seat [data-speed]')?.textContent)>40)
      await look(s,name,'two')
      assert.deepEqual(s.errors,[],name)
      // Without any floats three's own reflections stay dark: that is as far as such a driver goes.
      if(!c.lacks?.includes(halves)) assert.equal(await page.evaluate(()=>document.querySelector('#scene canvas').getContext('webgl2').getError()),0,name)
    } catch(e) {
      e.message+=s.errors.length ? '\n'+name+' reports: '+s.errors.join('\n').slice(0,1500) : ''
      throw e
    } finally {
      await s.context.close()
    }
  }
  // The same place in the same light: no setting may be another time of day.
  // Which rival drives in front differs from run to run, so leave room for one.
  const whole=new Set(cases.filter(c=>!c.lacks).map(c=>c.name))
  for(const [place,light] of Object.entries(seen)) {
    const all=Object.entries(light).filter(([name])=>whole.has(name)).map(([,mean])=>mean), low=Math.min(...all), high=Math.max(...all)
    assert.ok(!(high>low*1.6),place+' differs between settings: '+JSON.stringify(light))
  }
  console.log('Presets passed:',cases.map(c=>c.name).join(' '))
} finally {
  await browser.close()
  server.httpServer.close()
}
