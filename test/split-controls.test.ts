import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setLanguage } from '../src/i18n'
import { Inputs } from '../src/input'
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
  input.poll();assert.deepEqual(input.actions(false),['confirm'])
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
