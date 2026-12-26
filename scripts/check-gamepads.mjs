// npm run build && node scripts/check-gamepads.mjs [--portable]
// Only the hardware samples are synthetic. Drive through the displayed menus,
// practice cues and race HUD without a keyboard, pointer or game-state hooks.
import assert from 'node:assert/strict'
import { checkRenderer } from './check-renderer.mjs'
import { homeShown } from './home-first.mjs'
import { inHand } from './menu-rows.mjs'

const dualsense = { down:13, confirm:0, back:1, throttle:7, brake:6, boost:0, handbrake:5, item:4, camera:8, pause:9 }
const dualshock = { down:13, confirm:1, back:0, throttle:1, brake:0, boost:3, handbrake:5, item:4,
  camera:8, pause:9, reset:14, clutch:11, square:2, l2:6, r2:7, leftClick:10 }
const nintendo = { down:13, confirm:1, back:0, throttle:1, brake:0, boost:3, handbrake:5, item:4,
  camera:8, pause:9, reset:14, clutch:11, y:2, zl:6, zr:7, leftClick:10 }
// Chromium's individual endpoints expose SL/SR at 4/5 before normalization.
const solo = { confirm:1, back:0, throttle:1, brake:0, boost:2, handbrake:5, item:4, camera:10, pause:9, reset:3 }
// Chromium reports two independent halves sideways. Use the left for the
// D-pad, stick, L, ZL and minus, the right for face buttons, R, ZR and plus.
const grip = { down:1, confirm:[1,0], back:[1,2], throttle:[1,0], brake:[1,2], boost:[1,1], handbrake:[1,8], item:8,
  camera:9, pause:[1,9], reset:0, clutch:[1,10], y:[1,3], zl:6, zr:[1,7], leftClick:10 }
const ps4 = { throttle:'○', brake:'×', boost:'△', handbrake:'R1', item:'L1', camera:'Share', pause:'Options' }
const ps5 = { throttle:'R2', brake:'L2', boost:'×', handbrake:'R1', item:'L1', camera:'Create', pause:'Options' }
const pro = { throttle:'A', brake:'B', boost:'X', handbrake:'R', item:'L', camera:'−', pause:'+' }
const rail = { item:'SL', handbrake:'SR' }
const left = 'Joy-Con (L)', right = 'Joy-Con (R)'
const cases = [
  ['is', 'DualShock 4', ['Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)'], dualshock, ps4],
  ['en', 'DualSense', ['Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'], dualsense, ps5],
  ['is', 'Switch Pro', ['Nintendo Switch Pro Controller'], nintendo, pro],
  ['is', 'Joy-Con L', [left], solo, {...rail,throttle:'Hægri',brake:'Neðri',boost:'Vinstri',reset:'Efri',camera:'Ýta á pinna',pause:'−'}],
  ['en', 'Joy-Con R', [right], solo, {...rail,throttle:'X',brake:'A',boost:'B',reset:'Y',camera:'Stick click',pause:'+'}],
  ['is', 'Joy-Con Grip', [left,right], grip, pro],
  ['en', 'Joy-Con Grip', ['Joy-Con Pair'], nintendo, pro],
]

function connect({name,ids,buttons}) {
  const pads = ids.map((id,index)=>({
    id,index,connected:true,mapping:'standard',axes:[0,0,0,0],
    buttons:Array.from({length:18},()=>({pressed:false,touched:false,value:0})),
  }))
  let web=true, native=false
  // Pull only the throttle side out of a two-endpoint grip.
  Object.defineProperty(navigator,'getGamepads',{value:()=>pads.map(p=>!web && p===pads.at(-1) ? null : p)})
  window.sandur={getJoysticks:()=>native?[{id:name,index:100,standard:true,
    axes:pads[0].axes,buttons:pads[0].buttons.map(b=>b.value)}]:[]}
  window.setPad = (actions=[],steer=0,aim=0) => {
    for(const p of pads) {
      p.axes.fill(0)
      for(const b of p.buttons) { b.value=0; b.pressed=b.touched=false }
    }
    if(ids.length===2) pads[0].axes.splice(0,2,aim,-steer)
    else pads[0].axes.splice(0,2,steer,aim)
    for(const action of actions) {
      const key=buttons[action]
      if(action==='down' && key===undefined) { pads[0].axes[1]=1; continue }
      const [pad,i]=Array.isArray(key)?key:[0,key]
      const b=pads[pad].buttons[i]
      b.value=1
      b.pressed=b.touched=true
    }
  }
  window.plug = (browser,sdl=false)=>{ web=browser; native=sdl }
}

await checkRenderer('aurora/paddrive',async({page,screen,profile})=>{
  await page.setViewportSize({width:928,height:522})
  const focus=()=>page.evaluate(inHand)
  // Change both edges in the page, before slow redraws can cause a repeat.
  const tap=action=>page.evaluate(async action=>{
    window.setPad([action])
    await new Promise(requestAnimationFrame)
    window.setPad()
    await new Promise(requestAnimationFrame)
  },action)
  const choose=async target=>{
    for(let n=0;n<12 && await focus()!==target;n++)await tap('down')
    assert.equal(await focus(),target)
    await tap('confirm')
  }
  for(const [language,name,ids,buttons,labels] of cases) {
    console.log('Testing',language,ids.join(' + '))
    await page.evaluate(lang=>{
      localStorage.setItem('sandur.language',lang)
      localStorage.setItem('need-for-sandur.v1',JSON.stringify({track:'brekka',quality:'low',motion:false,
        assist:true,light:lang==='is'?'day':'aurora'}))
      sessionStorage.removeItem('sandur.driver-ready')
    },language)
    await page.reload()
    await screen('home')
    assert.equal(await page.locator('html').getAttribute('lang'),language)
    await page.evaluate(connect,{name,ids,buttons})
    assert.equal(await focus(),(await homeShown(page)).firstCard)
    await choose('events')
    await screen('events')
    await choose('training')
    await screen('driver')
    assert.equal(await focus(),'driver-confirm')
    await tap('confirm')
    await screen('race')
    const hud=page.locator('.training-hud')
    assert.equal(await hud.locator('[data-control=throttle]').textContent(),labels.throttle)
    assert.equal(await hud.locator('.training-pause kbd').textContent(),labels.pause)
    await page.evaluate(()=>window.setPad(['throttle']))
    await page.waitForFunction(()=>Number(document.querySelector('.training-speed')?.textContent)>35)
    await page.evaluate(()=>window.plug(false))
    await screen('pause')
    assert.equal(await focus(),'resume')
    const fallback=buttons===dualshock || buttons===dualsense || name==='Switch Pro'
    await page.evaluate(async sdl=>{
      window.plug(!sdl,sdl)
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
      window.setPad()
      await new Promise(requestAnimationFrame)
    },fallback)
    await screen('pause')
    assert.equal(await focus(),'resume',name+' must wait for a fresh press after reconnect')
    // The first press on the controller that came back takes the seat and drives on, whatever button it is. A stick that leans is no press.
    await tap('confirm')
    await screen('race')
    await tap('pause')
    await screen('pause')
    assert.equal(await focus(),'resume')
    await choose('training-controls')
    await screen('training-controls')
    assert.equal(await page.locator('[data-training-device]').textContent(),name)
    const guide=labels===ps4 ? {...labels,throttle:'Hringur / Ferningur',item:'L1 / L2',handbrake:'R1 / R2',
      reset:language==='is'?'Stefnuhnappur ←':'D-pad ←',clutch:'R3'} : labels===pro ? {...labels,throttle:'A / Y',item:'L / ZL',handbrake:'R / ZR',
      reset:language==='is'?'Stefnuhnappur ←':'D-pad ←',clutch:language==='is'?'Ýta á h. pinna':'Right click'} : labels
    for(const [action,label] of Object.entries(guide)) {
      const key=page.locator('[data-training-binding="'+action+'"]')
      if(labels===ps4 && action==='throttle') {
        assert.equal(await key.getAttribute('aria-label'),label)
        assert.equal(await key.locator('.tc-shape').count(),2)
        continue
      }
      if(labels===pro && action==='throttle')
        assert.equal(await key.locator('.tc-face [fill="currentColor"]').count(),2)
      const text=(await key.textContent()).trim()
      assert.equal(buttons===dualsense ? text.split(' / ')[0] : text,label,name+' '+action)
    }
    // Both face buttons must work as pedals without dismissing the guide.
    if(buttons!==dualsense) for(const pedal of ['throttle','brake']) {
      await page.evaluate(action=>window.setPad([action]),pedal)
      await page.waitForSelector('.is-held [data-training-binding="'+pedal+'"]')
      await screen('training-controls')
    }
    const held=buttons===dualsense?['brake','item']:['boost','item','reset','handbrake']
    await page.evaluate(actions=>window.setPad(actions,.75),held)
    for(const action of [...held,'steer'])await page.waitForSelector('.is-held [data-training-binding="'+action+'"]')
    if(labels===pro || labels===ps4) {
      const [face,leftTrigger,rightTrigger]=labels===ps4?['square','l2','r2']:['y','zl','zr']
      for(const [key,action] of [[face,'throttle'],[leftTrigger,'item'],[rightTrigger,'handbrake'],['clutch','clutch']]) {
        await page.evaluate(key=>window.setPad([key]),key)
        await page.waitForSelector('.is-held [data-training-binding="'+action+'"]')
        assert.equal(await page.locator('.is-held [data-training-binding]').count(),1,name+' '+key)
      }
      // A firm downward movement can click the stick during a rear throw.
      await page.evaluate(()=>window.setPad(['item','leftClick'],0,1))
      await page.waitForSelector('.is-held [data-training-binding=itemBack]')
      const lit=await page.locator('.is-held [data-training-binding]').evaluateAll(keys=>keys.map(k=>k.dataset.trainingBinding))
      assert.deepEqual(lit.sort(),['item','itemBack'],name+' rear throw must not recover the car')
    }
    await tap(buttons===dualsense?'back':'pause')
    await screen('pause')
    await tap('back')
    await screen('race')
    // A browser endpoint can wake up during an SDL drive. Keep the car
    // moving and the camera held across that transition. One press, one view.
    await page.evaluate(async sdl=>{
      window.setPad(['throttle','camera'])
      await new Promise(requestAnimationFrame)
      window.plug(true,sdl)
      await new Promise(requestAnimationFrame)
      window.setPad()
      await new Promise(requestAnimationFrame)
    },fallback)
    assert.equal(await page.locator('body').getAttribute('data-screen'),'race')
    assert.equal((await profile()).camera,1)
    await tap('pause')
    await screen('pause')
    await choose('restart')
    await screen('race')
    assert.equal(await hud.getAttribute('data-earned'),'0')
    const won=await page.evaluate(async labels=>{
      const root=document.querySelector('.training-hud')
      const won=new Set(), gestures=new Set()
      try {
        for(let i=0;i<800;i++){
          const {action,lesson}=root.dataset
          if(document.body.dataset.screen!=='race')throw Error('Unexpected stop during '+lesson)
          const held=['throttle']
          let steer=0
          if(root.hasAttribute('data-success')) {
            won.add(lesson)
            if(lesson==='turbo')break
          } else {
            const cue=root.querySelector('.training-cue')
            const key=cue.querySelector('[data-control="'+action+'"]')
            if(key?.dataset.device!=='controller')throw Error(lesson+' missing controller cue for '+action)
            const label=key.textContent.trim()
            if(action!=='steer' && label!==labels[action])throw Error(lesson+' showed '+label+' for '+action)
            if(lesson==='drift' && action==='handbrake')gestures.add(cue.dataset.gesture)
            if(lesson==='turbo' && action==='item')gestures.add(cue.dataset.gesture)
            if(cue.dataset.gesture!=='release') {
              if(action==='steer'||(lesson==='drift' && action==='handbrake')){
                const arrow=cue.querySelector('[data-control=steer]').textContent.trim().at(-1)
                if(arrow!==(action==='steer'?'←':'→'))throw Error('Unexpected direction '+arrow)
                steer=arrow==='←'?-1:1
              }
              if(action!=='steer' && action!=='throttle')held.push(action)
            }
          }
          window.setPad(held,steer)
          await new Promise(requestAnimationFrame)
        }
        if([...gestures].join()!=='hold,release,tap')throw Error('Expected drift and item gestures, saw '+[...gestures])
        return [...won]
      } finally { window.setPad() }
    },labels)
    assert.deepEqual(won,['throttle','steer','brake','nitro','drift','pad','turbo'])
    await tap('pause')
    await screen('pause')
    await choose('home')
    await screen('home')
    await choose('race')
    // Quick race asks for the player count first, with one player focused.
    await screen('players')
    assert.equal(await focus(),'players-1')
    await tap('confirm')
    await screen('race')
    const item=await page.evaluate(async()=>{
      const slot=document.querySelector('.hud-power-slot')
      let button,queued=false
      try {
        for(let i=0;i<480;i++) {
          const held=['throttle']
          if(!button && slot.dataset.item==='rolling' && !slot.hidden) {
            button=slot.querySelector('kbd:not([hidden])')?.dataset.binding
            held.push('item')
          } else if(button) {
            queued ||= slot.classList.contains('is-queued')
            // One press uses the item up, or one shot of a rack of three (bazooka).
            const left=slot.querySelector('.hud-power-charges:not([hidden])')?.textContent.length
            if(slot.dataset.item!=='rolling' && (!slot.dataset.item || left<3))return {button,queued,used:true}
          }
          window.setPad(held)
          await new Promise(requestAnimationFrame)
        }
        throw Error('No completed race pickup')
      } finally { window.setPad() }
    })
    assert.deepEqual(item,{button:labels.item,queued:true,used:true})
    await tap('pause')
    await screen('pause')
    await choose('home')
    await screen('home')
    const transport=fallback?'SDL and browser mirror':'browser'
    console.log(name,transport,'passed hotplug, pause, resume, retry,',won.join(', '),'and queued race item',item.button)
  }
},{confirmDriver:true,uncapped:true})
