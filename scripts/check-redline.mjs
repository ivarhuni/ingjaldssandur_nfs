// Verify that a race is sharp in every frame, that the photo mode alone opens
// its shutter, and the direct-canvas fallback, using only public controls and
// WebGL. Never reach into Stage or race physics.
import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'

const prefix=process.argv.includes('--portable')?'portable':'web'
await checkRenderer('redline',async({page,click,key,profile,screen,shot})=>{
  await page.evaluate(()=>localStorage.setItem('need-for-sandur.v1', JSON.stringify({
    track:'airport',light:'sunset',car:'massey-max',motion:true,quality:'high',
  })))
  await page.addInitScript(()=>{
    const api=WebGL2RenderingContext.prototype
    const locate=api.getUniformLocation, use=api.useProgram, draw=api.drawArrays
    const shutter=new WeakMap()
    let current
    window.trails=0
    api.getUniformLocation=function(program,name) {
      const location=locate.call(this,program,name)
      // The pass that measures how far each point moves while the shutter
      // is open. It only draws when a photograph is taken over a while.
      if(name==='shutter' && location) shutter.set(program,location)
      return location
    }
    api.useProgram=function(program) {
      current=program
      return use.call(this,program)
    }
    api.drawArrays=function(...args) {
      const open=shutter.get(current)
      const value=open && this.getUniform(current,open)
      if(value?.length && value.some(Boolean)) ++window.trails
      return draw.apply(this,args)
    }
  })
  await page.reload()
  await screen('home')
  await click('race')
  await screen('race')
  const count=()=>page.evaluate(()=>window.trails)
  const sample=async label=>{
    const from=await count()
    const result=await page.evaluate(async()=>{
      for(let i=0;i<8;i++)await new Promise(requestAnimationFrame)
      const gl=document.querySelector('#scene canvas').getContext('webgl2')
      return {speed:Number(document.querySelector('[data-speed]').textContent),
        size:[gl.drawingBufferWidth,gl.drawingBufferHeight],error:gl.getError(),trails:window.trails}
    })
    assert.ok(result.speed>70, 'Expected racing speed at '+label)
    assert.equal(result.error,0)
    const trails=result.trails-from
    console.log(label,result.speed,result.size,{trails})
    assert.equal(trails,0,'Unexpected shutter at '+label)
    await shot(prefix+'-'+label)
  }
  // The first view of the photo mode is the car itself, with the shutter open.
  const photograph=async label=>{
    const from=await count()
    await click('photo')
    await screen('photo')
    await page.waitForFunction(from=>window.trails>from,from,{timeout:10000}).catch(()=>{})
    const trails=await count()-from
    console.log(label,{trails})
    assert.ok(trails>0,'Missing shutter at '+label)
    await shot(prefix+'-'+label)
    await key('Escape')
    await screen('pause')
  }
  const drive=async()=>{
    await page.keyboard.down('w')
    await page.keyboard.down('Shift')
    await page.waitForFunction(()=>Number(document.querySelector('[data-speed]')?.textContent)>128)
  }
  const pause=async()=>{
    await key('Escape')
    await screen('pause')
    await page.keyboard.up('w')
    await page.keyboard.up('Shift')
  }
  async function set(options) {
    await click('settings')
    for(const option of options) {
      if(option==='medium'||option==='high') {
        await click('quality')
        await page.locator('.graphics-preset [data-tier="'+option+'"]').click()
        await click('back')
      } else await click(option)
    }
    await click('back')
    await click('resume')
    await screen('race')
    await drive()
  }
  await drive()
  await sample('launch')
  await key('c')
  await page.setViewportSize({width:936,height:546})
  await sample('wide')
  await key('c')
  await sample('bumper')
  await key('c')
  await pause()
  await photograph('photo')
  await set(['motion'])
  assert.equal((await profile()).motion,false)
  await sample('still')
  await pause()
  // Only High has a shutter. Older profiles can still hold Performance,
  // which draws straight to the canvas, so restore that fixture on disk.
  await page.evaluate(profile=>localStorage.setItem('need-for-sandur.v1',
    JSON.stringify({...profile,motion:true,quality:'performance'})),await profile())
  await page.reload()
  await screen('home')
  await click('race')
  await screen('race')
  await drive()
  assert.equal((await profile()).quality,'performance')
  assert.equal((await profile()).motion,true)
  await sample('performance')
  await pause()
  // Applying a new preset changes resolution immediately. The compiled
  // materials keep their shader tier until we load a fresh course.
  await set(['medium'])
  assert.equal((await profile()).quality,'medium')
  await sample('medium')
  await pause()
  await set(['high'])
  await pause()
  await click('home')
  await screen('home')
  await click('race')
  await screen('race')
  await drive()
  assert.equal((await profile()).quality,'high')
  await sample('restored')
  await pause()
  await photograph('restored-photo')
  await click('restart')
  await screen('race')
  await page.waitForFunction(()=>Number(document.querySelector('[data-speed]')?.textContent)===0)
  await drive()
  await sample('retry')
  await pause()
  await click('home')
  await screen('home')
})
