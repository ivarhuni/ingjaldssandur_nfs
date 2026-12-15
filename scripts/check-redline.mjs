// Verify the optical presentation and the direct-canvas fallback using
// only public controls and WebGL. Never reach into Stage or race physics.
import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'

const prefix=process.argv.includes('--portable')?'portable':'web'
await checkRenderer('redline',async({page,click,key,profile,screen,shot})=>{
  await page.evaluate(()=>localStorage.setItem('need-for-sandur.v1', JSON.stringify({
    track:'airport',light:'sunset',car:'massey-max',motion:true,quality:'high',
  })))
  await page.addInitScript(()=>{
    const api=WebGL2RenderingContext.prototype
    const copy=api.copyTexSubImage2D
    const locate=api.getUniformLocation, use=api.useProgram, draw=api.drawArrays
    const shutter=new WeakMap()
    let current
    window.exposures=[]
    window.trails=0
    api.getUniformLocation=function(program,name) {
      const location=locate.call(this,program,name)
      if(name==='travel' && location) shutter.set(program,{
        travel:location,horizon:locate.call(this,program,'horizon'),
      })
      return location
    }
    api.useProgram=function(program) {
      current=program
      return use.call(this,program)
    }
    api.drawArrays=function(...args) {
      const optics=shutter.get(current)
      if(optics && this.getUniform(current,optics.horizon).some(Boolean) &&
          this.getUniform(current,optics.travel).some(Boolean)) ++window.trails
      return draw.apply(this,args)
    }
    api.copyTexSubImage2D=function(...args) {
      if (args[6]===this.drawingBufferWidth && args[7]===this.drawingBufferHeight)
        window.exposures.push([args[6],args[7]])
      return copy.apply(this,args)
    }
  })
  await page.reload()
  await screen('home')
  await click('race')
  await screen('race')
  const count=()=>page.evaluate(()=>({copies:window.exposures.length,trails:window.trails}))
  const sample=async(label,expected)=>{
    const from=await count()
    const result=await page.evaluate(async()=>{
      for(let i=0;i<8;i++)await new Promise(requestAnimationFrame)
      const gl=document.querySelector('#scene canvas').getContext('webgl2')
      return {speed:Number(document.querySelector('[data-speed]').textContent),
        size:[gl.drawingBufferWidth,gl.drawingBufferHeight],error:gl.getError(),
        last:window.exposures.at(-1),copies:window.exposures.length,trails:window.trails}
    })
    assert.ok(result.speed>70, 'Expected racing speed at '+label)
    assert.equal(result.error,0)
    const copies=result.copies-from.copies, trails=result.trails-from.trails
    console.log(label,result.speed,result.size,{trails,copies})
    if(expected) assert.ok(trails>=7,'Missing shutter at '+label)
    else assert.equal(trails,0,'Unexpected shutter at '+label)
    if(expected==='copy') {
      assert.ok(copies>=7,'Missing direct exposure at '+label)
      assert.deepEqual(result.last,result.size)
    } else assert.equal(copies,0,'Unexpected canvas copy at '+label)
    await shot(prefix+'-'+label)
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
        await page.locator('[data-tier="'+option+'"]').click()
        await click('back')
      } else await click(option)
    }
    await click('back')
    await click('resume')
    await screen('race')
    await drive()
  }
  await drive()
  await sample('launch','resolved')
  await key('c')
  await page.setViewportSize({width:936,height:546})
  await sample('wide','resolved')
  await key('c')
  await sample('bumper','resolved')
  await key('c')
  await pause()
  await click('photo')
  await screen('photo')
  await sample('photo',false)
  await key('Escape')
  await screen('pause')
  await set(['motion'])
  assert.equal((await profile()).motion,false)
  await sample('still',false)
  await pause()
  // Older profiles can still disable the shutter via Performance. All
  // three current presets support it, so restore that fixture on disk.
  await page.evaluate(profile=>localStorage.setItem('need-for-sandur.v1',
    JSON.stringify({...profile,motion:true,quality:'performance'})),await profile())
  await page.reload()
  await screen('home')
  await click('race')
  await screen('race')
  await drive()
  assert.equal((await profile()).quality,'performance')
  assert.equal((await profile()).motion,true)
  await sample('performance',false)
  await pause()
  // Applying a new preset changes resolution immediately. The compiled
  // materials keep their shader tier until we load a fresh course.
  await set(['medium'])
  assert.equal((await profile()).quality,'medium')
  await sample('fallback','copy')
  await pause()
  await set(['high'])
  await pause()
  await click('home')
  await screen('home')
  await click('race')
  await screen('race')
  await drive()
  assert.equal((await profile()).quality,'high')
  await sample('restored','resolved')
  await pause()
  await click('restart')
  await screen('race')
  await page.waitForFunction(()=>Number(document.querySelector('[data-speed]')?.textContent)===0)
  await drive()
  await sample('retry','resolved')
  await pause()
  await click('home')
  await screen('home')
})
