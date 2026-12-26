import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { Inputs, deviceName } from '../src/input'
import { joyKind } from '../src/joycon'
import type { Joy } from '../src/joycon'

const { joyFrame } = createRequire(import.meta.url)('../desktop/joysticks.cjs')
function pad(id: string, index = 0, count = 17, axes = [0,0]) {
  return {id, index, axes, buttons:new Array<number>(count).fill(0), mapping:'standard'}
}
type Pad = ReturnType<typeof pad> & {joy?:Joy}
function fixture() {
  const web: Pad[] = [], native: Pad[] = []
  const values = new Map<string,string>()
  const host = Object.assign(new EventTarget(), {
    localStorage:{getItem:(k:string) => values.get(k), setItem:(k:string,v:string) => values.set(k,v)},
    navigator:{getGamepads:() => web.map(p => ({...p, connected:true,
      buttons:p.buttons.map(value => ({value, pressed:value > .5}))}))},
    sandur:{getJoysticks:() => native},
  }) as unknown as Window
  const inputs = new Inputs(host)
  return {inputs, web, native, host}
}

test('Joy-Con names and USB IDs leave Switch Pro and other pads alone', () => {
  assert.equal(deviceName('Nintendo Switch Joy-Con (L)'), 'Joy-Con L')
  assert.equal(deviceName('JoyCon Right'), 'Joy-Con R')
  assert.equal(joyKind('057e-2006-Nintendo'), 'left')
  assert.equal(joyKind('Wireless Controller (STANDARD GAMEPAD Vendor: 057e Product: 2007)'), 'right')
  for (const id of ['Joy-Con L+R','Joy-Con (L) + (R)','Joy-Con Pair','Nintendo (057e-200e)'])
    assert.equal(joyKind(id), 'pair')
  assert.equal(deviceName('Nintendo Switch Pro Controller (057e-2009)'), 'Switch Pro')
  assert.equal(joyKind('Generic Bluetooth Wireless Controller'), undefined)
})

for (const joy of ['left','right'] as const) {
  test(joy + ' horizontal Chrome layout drives, navigates, shifts, pauses and recovers', () => {
    const {web, inputs:i} = fixture()
    const p = pad(joy === 'left' ? 'Joy-Con (L)' : 'Joy-Con (R)')
    web.push(p)
    p.axes = [1,0]
    p.buttons[1] = 1
    i.poll()
    assert.equal(i.singleJoyCon,true)
    assert.equal(i.live().steer,1)
    assert.equal(i.live().throttle,1)
    assert.deepEqual(i.actions(),['right','confirm'])
    assert.equal(i.bindingLabel('controller','throttle'),joy === 'left' ? 'Right' : 'X')
    assert.equal(i.bindingLabel('controller','brake'),joy === 'left' ? 'Bottom' : 'A')
    assert.equal(i.navLabel('confirm'),joy === 'left' ? 'Right' : 'X')
    assert.equal(i.navLabel('back'),joy === 'left' ? 'Bottom' : 'A')
    assert.equal(i.navLabel('up'),'Stick ↑')
    assert.equal(i.bindingLabel('controller','pause'),joy === 'left' ? '−' : '+')
    assert.equal(i.bindingLabel('controller','restart'),'')
    p.axes = [0,-1]
    p.buttons.fill(0)
    p.buttons[0] = p.buttons[2] = 1
    i.poll()
    assert.deepEqual(i.actions(false),['up','back'])
    assert.equal(i.live().boost,true)
    assert.equal(i.live().brake,1)
    p.axes = [0,0]
    p.buttons.fill(0)
    for (const index of [1,3,4,5,8,9,10,joy === 'left' ? 6 : 7]) p.buttons[index] = 1
    i.poll()
    assert.deepEqual(i.actions(),['camera','pause','confirm'])
    assert.deepEqual(i.drive(),{steer:0,throttle:1,brake:0,clutch:0,handbrake:true,boost:false,
      shiftUp:true,shiftDown:true,reset:true,item:true,itemHold:true,itemAuto:true})
    const held=i.drive()
    assert.equal(held.item,false)
    assert.equal(held.itemHold,true)
    assert.equal(i.drive().reset,false)
  })

  test(joy + ' SDL upright half rotates once and maps rail paddles with a stick click', () => {
    const {native,inputs:i} = fixture()
    const left = joy === 'left'
    const held = left ? [12,11,19,7] : [3,0,16,8]
    const axes = left ? [32767,32767,0,0,0,0] : [0,0,-32768,-32768,0,0]
    native.push(joyFrame({joy, id:'SDL Joy-Con', index:101},
      (_:unknown, n:number) => axes[n], (_:unknown,n:number) => held.includes(n)))
    i.poll()
    assert.deepEqual(i.devices[0].axes,[1,-1])
    assert.equal(i.live().steer,1)
    assert.equal(i.live().throttle,1)
    assert.equal(i.live().boost,true)
    assert.equal(i.live().handbrake,true)
    assert.deepEqual(i.actions(),['camera','up','confirm'])
  })
}

test('two standard halves become one upright grip with both sticks and Pro buttons', () => {
  const {web,inputs:i} = fixture()
  const l = pad('Joy-Con (L)',1), r = pad('Joy-Con (R)',0)
  web.push(r,l)
  l.axes = [0,-1]
  r.axes = [-.75,.5]
  l.buttons[6] = l.buttons[2] = r.buttons[7] = r.buttons[2] = r.buttons[0] = r.buttons[1] = 1
  i.poll()
  assert.equal(i.devices.length,1)
  assert.equal(i.device,'Joy-Con Grip')
  assert.equal(i.bindingLabel('controller','throttle'),'A / Y')
  assert.equal(i.bindingLabel('controller','brake'),'B')
  assert.equal(i.navLabel('confirm'),'A')
  assert.equal(i.navLabel('back'),'B')
  assert.deepEqual(i.devices[0].axes,[1,0,.5,.75])
  assert.equal(i.live().steer,1)
  assert.equal(i.live().throttle,1)
  assert.equal(i.live().brake,1)
  assert.equal(i.live().boost,true)
  assert.equal(i.live().handbrake,true)
  assert.equal(i.live().item,true)
  assert.deepEqual(i.actions(),['up','right','confirm','back'])
  assert.equal(i.canSplitJoyCons,true)
})

test('SDL grip wins over mirror, drives like Pro and keeps other devices independent', () => {
  const {native,web,inputs:i} = fixture()
  const dual = pad('DualSense Wireless Controller',2)
  web.push(pad('Joy-Con L+R',0,22,[0,0,0,0]),dual)
  web[0].buttons[0] = 1
  native.push(pad('Wheel',101),pad('Clutch and pedals',102),joyFrame(
    {joy:'pair',id:'Joy-Con Pair',index:100,rails:false},
    (_:unknown,n:number) => [-32768,0,0,0,-1,32767][n],
    (_:unknown,n:number) => [1,6].includes(n)))
  i.poll()
  assert.deepEqual(i.devices.map(d => d.label),['Wheel','Clutch and pedals','DualSense','Joy-Con Grip'])
  assert.deepEqual(i.actions(),['pause','left','confirm'])
  assert.equal(i.live().steer,-1)
  assert.equal(i.live().brake,0)
  assert.equal(i.live().throttle,1)
  assert.equal(i.live().handbrake,true)
  assert.equal(i.bindingLabel('controller','boost'),'X')
  native.splice(2)
  web.shift()
  dual.buttons[0] = 1
  i.poll()
  assert.equal(i.bindingLabel('controller','boost'),'Cross')
  assert.equal(i.wasDisconnected,true)
})

test('Chromium composite splits only when it exposes rail buttons, persists preference, ignores other half', () => {
  const {web,inputs:i,host} = fixture()
  const p = pad('Joy-Con L+R',0,22,[.25,1,0,-1])
  web.push(p)
  p.buttons[19] = 1
  p.buttons[13] = p.buttons[0] = 1
  i.poll()
  assert.deepEqual(i.actions(),['down','back'])
  i.cycleJoyCon()
  assert.equal(i.device,'Joy-Con L')
  assert.equal(i.controller?.joy,'left')
  assert.equal(i.navLabel('up'),'Stick ↑')
  assert.equal(i.live().throttle,1)
  assert.equal(i.live().handbrake,true)
  assert.equal(i.live().boost,false)
  assert.deepEqual(i.actions(),[])
  i.cycleJoyCon()
  assert.equal(i.device,'Joy-Con R')
  assert.equal(i.controller?.joy,'right')
  assert.equal(i.navLabel('up'),'Stick ↑')
  assert.equal(i.live().boost,true)
  assert.equal(i.live().throttle,0)
  assert.equal(i.live().handbrake,false)
  assert.deepEqual(i.actions(),[])
  const restored = new Inputs(host)
  restored.poll()
  assert.equal(restored.device,'Joy-Con R')
  restored.cycleJoyCon()
  assert.equal(restored.device,'Joy-Con Grip')
  assert.equal(restored.controller?.joy,'pair')
  p.buttons.length = 18
  restored.poll()
  assert.equal(restored.canSplitJoyCons,false)
  restored.cycleJoyCon()
  assert.equal(restored.config.joyMode,'auto')
})

test('the Joy-Con choice goes both ways round', () => {
  const {web,inputs:i} = fixture()
  web.push(pad('Joy-Con L+R',0,22,[.25,1,0,-1]))
  i.poll()
  const seen = ([1,-1,-1,-1,-1] as const).map(d => {i.cycleJoyCon(d);return i.config.joyMode})
  assert.deepEqual(seen,['left','auto','right','left','auto'])
})

test('a button that is held while the Joy-Con choice changes says nothing on the menu before it is let go', () => {
  for (let button = 0; button < 4; button++) {
    const {web,inputs:i} = fixture(), p = pad('Joy-Con L+R',0,22,[0,0,0,0]), held = () => {i.poll();return i.hands().at(-1)!.held}
    web.push(p)
    held();p.buttons[button] = 1;held()
    for (const d of [1,1,1,-1] as const) {i.cycleJoyCon(d);assert.deepEqual([held(),held()],[[],[]],button+' '+i.config.joyMode)}
  }
})

test('remapping a single Joy-Con cannot change Pro or paired bindings', () => {
  const {web,inputs:i,host} = fixture()
  const l = pad('Joy-Con (L)')
  web.push(l)
  i.poll()
  i.begin('controller','boost')
  l.buttons[3] = 1
  i.poll()
  assert.equal(i.capture,undefined)
  assert.equal(i.bindingLabel('controller','boost'),'Top')
  assert.equal(i.bindingLabel('controller','reset'),'')
  assert.deepEqual(i.actions(),[])
  const restored = new Inputs(host)
  restored.poll()
  assert.equal(restored.bindingLabel('controller','boost'),'Top')
  web.push(pad('Joy-Con (R)',1))
  restored.poll()
  assert.equal(restored.bindingLabel('controller','boost'),'X')
  assert.equal(restored.bindingLabel('controller','reset'),'D-pad ←')
  restored.cycleJoyCon()
  restored.reset('controller')
  assert.equal(restored.bindingLabel('controller','boost'),'Left')
})

test('a disappearing half pauses the driver once and never synthesizes a held menu command', () => {
  const {web,inputs:i} = fixture()
  const l = pad('Joy-Con (L)'), r = pad('Joy-Con (R)',1)
  web.push(l,r)
  r.buttons[0] = l.buttons[0] = 1
  i.poll()
  assert.deepEqual(i.actions(true),[])
  assert.equal(i.live().throttle,1)
  web.pop()
  i.poll()
  assert.equal(i.wasDisconnected,true)
  assert.equal(i.live().throttle,0)
  assert.deepEqual(i.actions(),[])
  i.poll()
  assert.equal(i.wasDisconnected,false)
  assert.deepEqual(i.actions(),[])
})

test('a fully disconnected sideways Joy-Con needs a fresh press to resume',()=>{
  const {web,inputs:i}=fixture()
  const r=pad('Joy-Con (R)')
  r.buttons[1]=1
  web.push(r);i.poll();i.actions(true);i.drive()
  web.pop();i.poll()
  assert.equal(i.wasDisconnected,true)
  i.clear();i.actions(false)
  web.push(r);i.poll()
  assert.deepEqual(i.actions(false),[])
  r.buttons[1]=0;i.poll()
  r.buttons[1]=1;i.poll()
  assert.deepEqual(i.actions(false),['confirm'])
})

test('native SDL mini mode preserves the outer shoulder and trigger on each side', () => {
  for (const joy of ['left','right']) {
    const {native,inputs:i} = fixture()
    native.push(joyFrame({joy, id:'Mini', index:100, horizontal:true},
      (_:unknown,n:number) => n === 0 ? 32767 : 0,
      (_:unknown,n:number) => [1,2,10,16,17,18,19].includes(n)))
    i.poll()
    assert.equal(i.singleJoyCon,true)
    assert.deepEqual(i.drive(),{steer:1, throttle:1, brake:0, boost:true, clutch:0, handbrake:true,
      shiftUp:true, shiftDown:true, reset:false,item:false,itemAuto:true})
  }
})

test('SDL independently connected halves accept either enumeration order and ignore Chromium mirrors', () => {
  const {native,web,inputs:i} = fixture()
  const l = joyFrame({joy:'left', id:'L', index:101},
    (_:unknown,n:number) => n === 0 ? 32767 : 0,
    (_:unknown,n:number) => [12,19,4].includes(n))
  const r = joyFrame({joy:'right', id:'R', index:100},
    (_:unknown,n:number) => n === 5 ? 32767 : n === 2 ? -32768 : 0,
    (_:unknown,n:number) => [1,8].includes(n))
  native.push(r,l)
  web.push(pad('Joy-Con (L)',0),pad('Joy-Con (R)',1))
  web[1].buttons[2] = 1
  i.poll()
  assert.equal(i.devices.length,1)
  assert.equal(i.device,'Joy-Con Grip')
  assert.deepEqual(i.devices[0].axes,[1,0,-1,0])
  assert.equal(i.live().throttle,1)
  assert.equal(i.live().handbrake,true)
  assert.equal(i.live().brake,0)
  assert.deepEqual(i.actions(),['camera','down','right','confirm'])
  i.cycleJoyCon()
  assert.equal(i.device,'Joy-Con L')
  assert.equal(i.live().throttle,1)
  assert.equal(i.live().handbrake,true)
  assert.deepEqual(i.actions(),[])
})

test('raw Joy-Con is available to calibrate until the other transport supplies a mapped copy', () => {
  const {web, native, inputs:i} = fixture()
  const raw = pad('Joy-Con (L)')
  raw.mapping = ''
  web.push(raw)
  i.poll()
  assert.equal(i.devices.length,1)
  assert.equal(i.devices[0].standard,false)
  native.push({...pad('Joy-Con (L)',100,22,[0,0,0,0]),joy:'left'})
  i.poll()
  assert.equal(i.devices.length,1)
  assert.equal(i.devices[0].standard,true)
  assert.equal(i.singleJoyCon,true)
})

test('sideways items use SL independently of SR and throttle, remaps survive layout changes',()=>{
  for(const side of ['left','right'] as const){
    const {inputs:i,web}=fixture()
    const p=pad(side==='left'?'Joy-Con (L)':'Joy-Con (R)')
    web.push(p)
    p.buttons[4]=p.buttons[1]=1
    i.poll()
    assert.equal(i.driveLabel('item'),'SL')
    const drive=i.drive()
    assert.equal(drive.item,true)
    assert.equal(drive.throttle,1)
    assert.equal(drive.boost,false)
    assert.equal(drive.handbrake,false)
    assert.equal(drive.clutch,0)
    assert.equal(drive.brake,0)
    assert.equal(drive.shiftDown||drive.shiftUp,false)
    i.poll()
    assert.equal(i.drive().item,false)
    p.buttons.fill(0);i.poll()
    i.begin('controller','item')
    p.buttons[3]=1;i.poll()
    p.buttons.fill(0);i.poll()
    p.buttons[3]=1;i.poll()
    assert.equal(i.drive().item,true)
    assert.equal(i.drive().reset,false)
    web.push(pad(side==='left'?'Joy-Con (R)':'Joy-Con (L)',1))
    i.poll()
    assert.equal(i.drive().item,false)
    assert.equal(i.bindingLabel('controller','item'),'L / ZL')
    web.pop();i.poll()
    assert.equal(i.bindingLabel('controller','item'),side==='left'?'Top':'Y')
    assert.equal(i.drive().item,false)
  }
})

test('Grip L and R use item and drift together with A, without duplicate SDL and web presses',()=>{
  const {inputs:i,native,web}=fixture()
  const p=pad('Joy-Con Grip',0,22,[0,0,0,0])
  web.push(p)
  const s={...pad('Joy-Con Grip',100,22,[0,0,0,0]),joy:'pair' as Joy}
  native.push(s)
  for(const d of [p,s]) d.buttons[4]=d.buttons[5]=d.buttons[1]=1
  i.poll()
  assert.equal(i.driveLabel('item'),'L')
  assert.equal(i.driveLabel('handbrake'),'R')
  const drive=i.drive()
  assert.equal(drive.item,true)
  assert.equal(drive.throttle,1)
  assert.equal(drive.handbrake,true)
  native.pop();i.poll()
  assert.equal(i.drive().item,false)
})

test('half a Joy-Con chooses with its stick on the board after a race, where a whole pad has its arrows', () => {
  const {inputs:i, web} = fixture()
  const p = pad('Joy-Con (R)')
  web.push(p)
  i.flying = true
  p.axes = [0,1]
  i.poll()
  assert.deepEqual(i.actions(false),['down'])
  i.flying = 'camera'
  p.axes = [0,0]
  i.poll()
  p.axes = [0,1]
  i.poll()
  assert.deepEqual(i.actions(false),[])
})
