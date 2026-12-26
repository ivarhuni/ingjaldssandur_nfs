// npm run check:load-focus (after npm run build; add --portable for the offline HTML)
// A race whose window loses focus or hides while it loads must open paused,
// and silent when hidden. The load yields to the browser while shader
// programs link, so the event can reach the game on the loading screen.
import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'

await checkRenderer('load-focus',async({page,action,click,screen})=>{
  await page.addInitScript(()=>{
    // The fallback and worklet share one input in front of the 20 Hz
    // guard. Studio.master controls the gain feeding that input. Switching
    // guards must not replace the master with the fixed unity gain.
    const inputs=new WeakSet()
    const connect=AudioNode.prototype.connect
    AudioNode.prototype.connect=function(target,...rest) {
      if(this instanceof GainNode && target instanceof BiquadFilterNode && target.type==='highpass'
        && target.frequency.value===20) inputs.add(this)
      if(this instanceof GainNode && inputs.has(target)) window.masterGain=this.gain
      return connect.call(this,target,...rest)
    }
    const aim=AudioParam.prototype.setTargetAtTime
    AudioParam.prototype.setTargetAtTime=function(value,...rest) {
      if(this===window.masterGain) window.masterTarget=value
      return aim.call(this,value,...rest)
    }
  })
  await page.reload()
  await screen('home')
  for(const stimulus of ['blur','hidden']) {
    await page.evaluate(stimulus=>{
      window.stimulusScreen=undefined
      const watcher=new MutationObserver(()=>{
        if(document.body.dataset.screen!=='loading') return
        watcher.disconnect()
        // A retained grid may already be racing by the end of the second
        // frame. Send focus changes during the first loading frame.
        requestAnimationFrame(()=>{
          window.stimulusScreen=document.body.dataset.screen
          if(stimulus==='hidden') {
            Object.defineProperty(document,'hidden',{configurable:true,get:()=>true})
            Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'})
            document.dispatchEvent(new Event('visibilitychange'))
          } else window.dispatchEvent(new Event('blur'))
        })
      })
      watcher.observe(document.body,{attributes:true,attributeFilter:['data-screen']})
    },stimulus)
    await click('race')
    await page.waitForFunction(()=>window.stimulusScreen!==undefined)
    await page.waitForFunction(()=>['race','pause'].includes(document.body.dataset.screen))
    // A load that dropped the event has started the countdown by now.
    const state=await page.evaluate(async()=>{
      for(let i=0;i<30;i++) await new Promise(requestAnimationFrame)
      return {arrived:window.stimulusScreen,final:document.body.dataset.screen,master:window.masterTarget,
        found:!!window.masterGain}
    })
    console.log(stimulus,'arrived on',state.arrived+', final screen',state.final+', master target',state.master)
    assert.equal(state.arrived,'loading',stimulus+' must arrive during loading')
    assert.equal(state.final,'pause',stimulus+' during loading must open the race paused')
    assert.ok(state.found,'Master bus not found')
    if(stimulus==='blur') assert.ok(state.master>0,'Visible pause must retain master volume')
    if(stimulus==='hidden') {
      assert.equal(state.master,0,'A hidden window must stay silent')
      await page.evaluate(()=>{
        delete document.hidden
        delete document.visibilityState
        document.dispatchEvent(new Event('visibilitychange'))
      })
    }
    await click('home')
    if(await action('abandon').count()) await click('abandon')
    await screen('home')
  }
  // Escape or Backspace while the race loads must not throw the chosen race
  // away: the load yields while shader programs link, so the key reaches the
  // game on the loading screen, before and after the scene build.
  for(const code of ['Escape','Backspace']) {
    await page.evaluate(code=>{
      window.stimulusScreen=undefined
      const press=()=>{
        window.dispatchEvent(new KeyboardEvent('keydown',{code,key:code,bubbles:true}))
        window.dispatchEvent(new KeyboardEvent('keyup',{code,key:code,bubbles:true}))
      }
      const watcher=new MutationObserver(()=>{
        if(document.body.dataset.screen!=='loading') return
        watcher.disconnect()
        press()
        requestAnimationFrame(()=>{
          window.stimulusScreen=document.body.dataset.screen
          press()
          // Exercise a pending build too, without pausing a fast rematch.
          requestAnimationFrame(()=>{
            if(document.body.dataset.screen==='loading') press()
          })
        })
      })
      watcher.observe(document.body,{attributes:true,attributeFilter:['data-screen']})
    },code)
    await click('race')
    await page.waitForFunction(()=>window.stimulusScreen!==undefined)
    await page.waitForFunction(()=>['race','pause','home'].includes(document.body.dataset.screen))
    const state=await page.evaluate(async()=>{
      for(let i=0;i<30;i++) await new Promise(requestAnimationFrame)
      return {arrived:window.stimulusScreen,final:document.body.dataset.screen}
    })
    console.log(code,'arrived on',state.arrived+', final screen',state.final)
    assert.equal(state.arrived,'loading',code+' must arrive during loading')
    assert.equal(state.final,'race',code+' during loading must not leave the race')
    // The mouse pointer leaves the race when it lies still, and is there again
    // on the pause page (pointer-rest.ts).
    const pointer=()=>page.evaluate(()=>getComputedStyle(document.elementFromPoint(400,300)).cursor)
    await page.mouse.move(380,300)
    await page.mouse.move(400,300)
    assert.notEqual(await pointer(),'none','a pointer that moves must be seen in the race')
    await page.waitForTimeout(2300)
    assert.equal(await pointer(),'none','a pointer that lies still must leave the race')
    await page.keyboard.press('Escape')
    await screen('pause')
    assert.notEqual(await pointer(),'none','the pointer must be seen on the pause page')
    await click('home')
    if(await action('abandon').count()) await click('abandon')
    await screen('home')
  }
  // A pad that drops off while the race loads opens the race paused, as a
  // pad lost during the race does.
  await page.evaluate(()=>{
    window.pad={id:'DualSense Wireless Controller',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:18},()=>({value:0,pressed:false,touched:false}))}
    window.padGone=false
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>window.padGone?[]:[window.pad]})
  })
  await page.evaluate(()=>{
    window.stimulusScreen=undefined
    const watcher=new MutationObserver(()=>{
      if(document.body.dataset.screen!=='loading') return
      watcher.disconnect()
      // The child holds go on the pad through the load, which seats it as
      // the driver, and then the pad drops off.
      const b=window.pad.buttons[7]
      b.pressed=b.touched=true;b.value=1
      requestAnimationFrame(()=>{
        window.stimulusScreen=document.body.dataset.screen
        window.padGone=true
      })
    })
    watcher.observe(document.body,{attributes:true,attributeFilter:['data-screen']})
  })
  await click('race')
  await page.waitForFunction(()=>window.stimulusScreen!==undefined)
  await page.waitForFunction(()=>['race','pause'].includes(document.body.dataset.screen))
  const lost=await page.evaluate(async()=>{
    for(let i=0;i<30;i++) await new Promise(requestAnimationFrame)
    return document.body.dataset.screen
  })
  assert.equal(await page.evaluate(()=>window.stimulusScreen),'loading','the pad must drop during loading')
  console.log('pad lost on loading, final screen',lost)
  assert.equal(lost,'pause','a pad lost during loading must open the race paused')
  await click('home')
  if(await action('abandon').count()) await click('abandon')
  await screen('home')
  console.log('Focus, visibility or a pad lost during loading pause the race; Escape and Backspace leave it loading')
})
