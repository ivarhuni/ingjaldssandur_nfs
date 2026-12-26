import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setLanguage } from '../src/i18n'
import { Inputs } from '../src/input'
import { readProfile, turnCamera } from '../src/profile'
import { SplitControls } from '../src/split-controls'

const pad=(index:number,id='DualSense')=>({
  index,id,connected:true,mapping:'standard',axes:[0,0,0,0],
  buttons:Array.from({length:18},()=>({value:0,pressed:false})),
})

function fixture(...pads:ReturnType<typeof pad>[]) {
  const host=Object.assign(new EventTarget(),{
    navigator:{getGamepads:()=>pads},localStorage:{getItem:()=>null},
  }) as unknown as Window
  const input=new Inputs(host)
  input.poll()
  const key=(code:string,down=true,repeat=false)=>host.dispatchEvent(
    Object.assign(new Event(down?'keydown':'keyup',{cancelable:true}),{code,repeat}))
  const tap=(code:string)=>{key(code);key(code,false)}
  const start=()=>{
    const controls=new SplitControls(input)
    const read=()=>{
      input.poll()
      assert.deepEqual(input.actions(true),[])
      return controls.read()
    }
    return {controls,read}
  }
  return {input,pads,key,tap,start}
}

test('shared keyboard drives, slides, boosts, recovers and throws independently without menu actions',()=>{
  const {key,tap,input,start}=fixture()
  input.config.keyboard.KeyN='pause'
  input.config.keyboard.KeyM='restart'
  const {controls,read}=start()
  assert.deepEqual(controls.devices,['WASD','←↑↓→'])
  assert.match(controls.hint(0),/Rear B\+V/)
  assert.match(controls.hint(1),/Rear N\+Enter/)
  for(const k of ['KeyW','KeyA','Space','KeyZ','ArrowDown','ArrowRight','KeyM','ShiftRight'])key(k)
  key('KeyB');tap('KeyV');key('KeyB',false)
  tap('Enter');key('KeyN')
  tap('KeyR');tap('Backspace')
  const [a,b]=read()
  assert.deepEqual([a.throttle,a.brake,a.steer,a.boost,a.handbrake,a.reset,a.item,a.itemBack],
    [1,0,-1,true,true,true,true,true])
  assert.deepEqual([b.throttle,b.brake,b.steer,b.boost,b.handbrake,b.reset,b.item,!!b.itemBack],
    [0,1,1,true,true,true,true,false])
  assert.ok(read().every(d=>!d.item && !d.itemBack && !d.reset))
  tap('NumpadEnter');key('KeyN',false)
  tap('KeyV');key('KeyB');tap('KeyV')
  const [first,second]=read()
  assert.equal(first.item,true)
  assert.ok(!first.itemBack,'the first throw was forward')
  assert.equal(second.itemBack,true)
  tap('Escape')
  assert.deepEqual(input.actions(true),['pause'])
  controls.dispose()
  tap('KeyN')
  assert.deepEqual(input.actions(true),['pause'],'restore the personal keyboard remap on exit')
})

test('each seat switches its own items, and a seat without a button gets the automatic pick',()=>{
  const {start,key,tap}=fixture()
  const {controls,read}=start()
  assert.match(controls.hint(0),/Switch F/)
  assert.match(controls.hint(1),/Switch ,/)
  tap('KeyF')
  let [a,b]=read()
  assert.ok(a.itemNext && !b.itemNext && !a.itemAuto && !b.itemAuto)
  tap('Comma');key('KeyF')
  ;[a,b]=read()
  assert.ok(a.itemNext && b.itemNext)
  ;[a,b]=read()
  assert.ok(!a.itemNext && !b.itemNext,'a hold does not repeat')
  controls.dispose()
  const pro=pad(0,'Nintendo Switch Pro Controller'), solo=pad(1,'Joy-Con (L)')
  const two=fixture(pro,solo)
  const seats=two.start()
  pro.axes[2]=-.7
  const one=seats.controls.devices[0]==='Switch Pro' ? 0 : 1, other=one ? 0 : 1
  const drives=seats.read()
  assert.ok(drives[one].itemNext && !drives[one].itemAuto)
  assert.ok(drives[other].itemAuto && !drives[other].itemNext)
  assert.ok(!seats.read()[one].itemNext)
  assert.match(seats.controls.hint(one),/Switch D-pad →/)
  assert.doesNotMatch(seats.controls.hint(other),/Switch (?!Pro)/)
  seats.controls.dispose()
})

test('live rear aim stays local to each keyboard seat without changing an earlier throw',()=>{
  const {start,key,tap}=fixture()
  const {controls,read}=start()
  const aim=()=>[controls.aimingBack(0),controls.aimingBack(1)]
  key('KeyB')
  assert.deepEqual(aim(),[true,false])
  tap('KeyV');key('KeyB',false)
  tap('Enter');key('KeyN')
  assert.deepEqual(aim(),[false,true])
  const [a,b]=read()
  assert.ok(a.item && a.itemBack)
  assert.ok(b.item && !b.itemBack)
  assert.deepEqual(aim(),[false,true])
  key('KeyN',false)
  assert.deepEqual(aim(),[false,false])
  controls.dispose()
})

test('live aim uses every bound modifier beside a pad and follows the pad latch',()=>{
  const ps=pad(0)
  const {input,pads,start,key,tap}=fixture(ps)
  input.config.keyboard={KeyG:'item',KeyH:'itemBack',KeyJ:'itemBack'}
  const {controls,read}=start()
  assert.deepEqual(controls.devices,['Keyboard','DualSense'])
  const aim=()=>[controls.aimingBack(0),controls.aimingBack(1)]
  key('KeyH');key('KeyJ');key('KeyH',false)
  assert.deepEqual(aim(),[true,false])
  tap('KeyG');key('KeyJ',false)
  ps.axes[1]=.63
  assert.ok(read()[0].itemBack)
  assert.deepEqual(aim(),[false,false])
  // The default dead zone maps roughly .64/.48 travel to the .55/.35 thresholds.
  ps.axes[1]=.65;input.poll()
  assert.deepEqual(aim(),[false,false],'the HUD must not sample or latch a new axis value')
  read()
  assert.deepEqual(aim(),[false,true])
  ps.axes[1]=.5;ps.buttons[4].value=1
  assert.ok(read()[1].itemBack)
  assert.deepEqual(aim(),[false,true])
  key('KeyH');ps.axes[1]=.47;ps.buttons[4].value=0;read()
  assert.deepEqual(aim(),[true,false])
  key('KeyH',false);ps.axes[1]=1;input.poll();controls.resume()
  assert.deepEqual(aim(),[false,true])
  pads.pop();read()
  assert.deepEqual(aim(),[false,false])
  controls.dispose()
})

test('split handbrake taps survive a keyup between polls without becoming held keys',()=>{
  const {key,tap,input,start}=fixture()
  input.config.keyboard.KeyM='restart'
  const {controls,read}=start()
  tap('Space');tap('KeyM')
  assert.ok(read().every(d=>d.handbrakeTap && !d.handbrake))
  assert.ok(read().every(d=>!d.handbrakeTap && !d.handbrake))
  key('KeyM')
  assert.deepEqual(read().map(d=>!!d.handbrakeTap),[false,true])
  key('KeyM',true,true)
  const held=read()[1]
  assert.ok(held.handbrake && !held.handbrakeTap)
  controls.resume([false,true])
  const carried=read()[1]
  assert.ok(carried.handbrake && !carried.handbrakeTap)
  input.clear();input.clear(true);controls.resume([false,true])
  assert.ok(!read()[1].handbrake,'never synthesize a key after the menu cleared it')
  key('KeyM',false);tap('KeyM')
  assert.ok(read()[1].handbrakeTap,'a fresh tap after release must rearm even inside one poll')
  controls.dispose()
})

for(const slot of [0,3])test('a continuing slide survives pause but cannot transfer to a replacement in slot '+slot,()=>{
  const a=pad(0),b=pad(1)
  const {input,start,pads}=fixture(a,b)
  const {controls,read}=start()
  a.buttons[5].value=b.buttons[5].value=1
  assert.ok(read().every(d=>d.handbrakeTap))
  a.buttons[5].value=.4
  input.clear();input.poll();input.clear(true)
  controls.resume([true,false])
  const [slide,queued]=read()
  assert.ok(slide.handbrake && !slide.handbrakeTap,'preserve an existing slide below the press threshold')
  assert.ok(!queued.handbrake && !queued.handbrakeTap,'discard a zero-step press')
  b.buttons[5].value=0;read()
  b.buttons[5].value=1
  assert.ok(read()[1].handbrakeTap)
  pads.shift();input.poll()
  assert.ok(controls.disconnected)
  const replacement=pad(slot)
  replacement.buttons[5].value=1
  pads.push(replacement);input.poll();controls.resume([true,true])
  const [newcomer,survivor]=read()
  assert.ok(!newcomer.handbrake && !newcomer.handbrakeTap)
  assert.ok(survivor.handbrake && !survivor.handbrakeTap)
  controls.resume()
  assert.ok(read().every(d=>!d.handbrake && !d.handbrakeTap),'a fresh grid has no prior slide')
  controls.dispose()
})

test('a remapped handbrake follows the assigned keys and pad hysteresis across resume',()=>{
  const pad2=pad(2,'DualShock 4')
  const {input,start,tap,pads}=fixture(pad2)
  input.config.keyboard={KeyK:'handbrake'}
  input.config.dualshock.handbrake={...input.config.dualshock.handbrake!,index:17,alternate:undefined}
  const {controls,read}=start()
  tap('Space');pad2.buttons[5].value=1
  assert.ok(read().every(d=>!d.handbrakeTap && !d.handbrake))
  tap('KeyK');pad2.buttons[17].value=.55
  const [keyboard,controller]=read()
  assert.ok(keyboard.handbrakeTap && !keyboard.handbrake)
  assert.ok(controller.handbrakeTap && controller.handbrake)
  pad2.buttons[17].value=.4
  const held=read()[1]
  assert.ok(!held.handbrakeTap && held.handbrake)
  tap('KeyK');controls.resume()
  assert.ok(read().every(d=>!d.handbrakeTap && !d.handbrake))
  pad2.buttons[17].value=1
  assert.ok(read().every(d=>!d.handbrakeTap && !d.handbrake),'the pad never released below .35')
  pad2.buttons[17].value=.34;read()
  pad2.buttons[17].value=.55
  assert.ok(read()[1].handbrakeTap)
  pads.pop();tap('KeyK')
  assert.ok(read().every(d=>!d.handbrakeTap && !d.handbrake))
  pads.push(pad2);input.poll();controls.resume()
  assert.ok(read().every(d=>!d.handbrakeTap && !d.handbrake))
  controls.dispose()
})

test('a pad beside the keyboard respects both remaps and keeps rear aim local to each driver',()=>{
  const ps=pad(2,'DualShock 4')
  const {input,start,tap,key}=fixture(ps)
  input.config.keyboard={KeyI:'throttle',KeyG:'item',KeyH:'itemBack',KeyK:'handbrake'}
  input.config.dualshock.item={...input.config.dualshock.item!,index:17,alternate:undefined}
  const {controls,read}=start()
  assert.deepEqual(controls.devices,['Keyboard','DualShock 4'])
  assert.equal(controls.binding(0,'item'),'G')
  assert.equal(controls.binding(1,'item'),'Touchpad')
  key('KeyI');key('KeyH');tap('KeyG');key('KeyH',false)
  ps.buttons[17].value=ps.buttons[0].value=1
  const [keyboard,controller]=read()
  assert.deepEqual([keyboard.throttle,keyboard.brake,keyboard.item,keyboard.itemBack],[1,0,true,true])
  assert.deepEqual([controller.throttle,controller.brake,controller.item,!!controller.itemBack],[0,1,true,false])
  ps.buttons[17].value=0;read()
  ps.axes[1]=1;ps.buttons[17].value=1;tap('KeyG')
  const [first,second]=read()
  assert.ok(first.item && !first.itemBack)
  assert.ok(second.item && second.itemBack)
  assert.ok(!input.drive().item,'the ordinary race input must not retain either item tap')
  controls.dispose()
})

test('the selecting pad drives first and held boost, reset and item need a fresh edge on resume',()=>{
  const a=pad(0),b=pad(4)
  const {start,input}=fixture(a,b)
  b.buttons[0].value=b.buttons[3].value=b.buttons[4].value=1
  input.poll();assert.deepEqual(input.actions(false),['flip','confirm'],'a shoulder turns a menu over; the race that begins hears nothing of it')
  const {controls,read}=start()
  assert.deepEqual(controls.devices,['DualSense#2','DualSense'])
  assert.ok(read().every(d=>!d.boost && !d.item && !d.reset))
  b.buttons[0].value=b.buttons[3].value=b.buttons[4].value=0;read()
  b.buttons[0].value=b.buttons[3].value=b.buttons[4].value=1
  a.buttons[4].value=1
  b.axes[0]=1;a.axes[0]=-1
  a.buttons[7].value=.57;b.buttons[7].value=.92
  const [p1,p2]=read()
  assert.deepEqual([p1.item,p1.reset,p1.steer,p1.throttle,p1.boost],[true,true,1,.92,true])
  assert.deepEqual([p2.item,p2.reset,p2.steer,p2.throttle,p2.boost],[true,false,-1,.57,false])
  b.buttons[4].value=.42;a.buttons[4].value=.25
  assert.ok(read().every(d=>!d.item && !d.reset))
  b.buttons[4].value=1;a.buttons[4].value=1
  assert.deepEqual(read().map(d=>d.item),[false,true])
  controls.resume()
  assert.ok(read().every(d=>!d.boost && !d.item && !d.reset))
  controls.dispose()
})

test('both assigned pads are watched across disconnection, replacement and explicit resume',()=>{
  const a=pad(0,'Switch Pro'),b=pad(1,'DualShock 4'),spare=pad(2)
  const {input,pads,start}=fixture(a,b)
  const {controls,read}=start()
  a.buttons[1].value=b.buttons[2].value=1
  assert.ok(read().every(d=>d.throttle===1))
  pads.push(spare);spare.buttons[7].value=1;read()
  pads.pop();read()
  assert.ok(!input.wasDisconnected && !controls.disconnected)
  pads.shift()
  assert.ok(read().every(d=>d.throttle===0))
  assert.ok(input.wasDisconnected && controls.disconnected)
  assert.deepEqual(controls.devices,['Disconnected','DualShock 4'])
  input.clear()
  pads.push(a);input.poll()
  assert.deepEqual(input.actions(false),[],'a held A must not resume on reconnect')
  pads.pop()
  input.poll();controls.resume()
  assert.deepEqual(controls.devices,['Keyboard','DualShock 4'])
  pads.push(spare);read()
  assert.deepEqual(controls.devices,['Keyboard','DualShock 4'])
  controls.resume()
  assert.deepEqual(controls.devices,['DualSense','DualShock 4'])
  controls.dispose()
})

test('guide labels track language, pad names and unbound keys',()=>{
  const p=pad(0,'Switch Pro')
  const {input,start}=fixture(p)
  p.buttons[1].value=1;input.poll();input.actions(false)
  delete input.config.nintendo.reset
  const {controls}=start()
  assert.deepEqual(controls.devices,['Switch Pro','Keyboard'])
  assert.equal(controls.binding(0,'reset'),'—')
  try {
    setLanguage('is')
    assert.deepEqual(controls.devices,['Switch Pro','Lyklaborð'])
    assert.match(controls.hint(0),/Nitró X.*Hlutur L.*Aftur LS ↓\+L/)
    assert.match(controls.hint(1),/Skrið Bilslá/)
  } finally {setLanguage('en');controls.dispose()}
})

test('the keyboard keeps its car when a pad rejoins on a new slot and confirms Resume',()=>{
  const p=pad(0)
  const {input,pads,start,key}=fixture(p)
  const {controls,read}=start()
  assert.deepEqual(controls.devices,['Keyboard','DualSense'])
  read()
  pads.pop();input.poll()
  assert.ok(controls.disconnected)
  input.clear()
  p.index=3;p.buttons[0].value=1
  pads.push(p);input.poll()
  assert.deepEqual(input.actions(false),['confirm'])
  input.clear(true);controls.resume()
  key('KeyW')
  const [first,second]=read()
  assert.deepEqual(controls.devices,['Keyboard','DualSense'])
  assert.equal(first.throttle,1)
  assert.equal(second.boost,false)
  controls.dispose()
})

test('with two on one screen C turns the view of both, and leaves the view of one alone',()=>{
  const {input,tap,start}=fixture(), {controls}=start(), p=readProfile(null)
  tap('KeyC')
  assert.deepEqual(input.actions(true),['camera'])
  p.camera=3
  assert.deepEqual([1,2,3,4].map(()=>turnCamera(p,true)),[1,2,3,0])
  assert.equal(p.camera,3)
  assert.equal(turnCamera(p,false),0)
  assert.equal(turnCamera(p,false,-1),3)
  assert.equal(p.pairCamera,0)
  controls.dispose()
})
