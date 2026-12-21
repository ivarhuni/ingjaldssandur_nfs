import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import type { Drive } from '../src/types'

// Vite bundles the lobby stylesheet. Node only needs the lobby's logic.
registerHooks({
  resolve:(specifier,context,next)=>specifier.endsWith('.css') ?
    {url:new URL(specifier,context.parentURL).href,shortCircuit:true} : next(specifier,context),
  load:(url,context,next)=>url.endsWith('.css') ? {format:'module',source:'',shortCircuit:true} : next(url,context),
})
const { inputDue, mergeTaps, previousAddress, expandInvite } = await import('../src/lan')

const idle:Drive={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}

test('a guest tap keeps its aim while later packets update the pedals',()=>{
  for(const itemBack of [true,false]) {
    const tap={...idle,item:true,itemBack}
    for(const next of [idle,{...idle,item:true,itemBack:!itemBack}]) {
      const drive={...next,throttle:.7}
      mergeTaps(drive,tap)
      assert.equal(drive.throttle,.7)
      assert.equal(drive.item,true)
      assert.equal(drive.itemBack,itemBack)
    }
  }
})

// The host limits sustained traffic to 240 packets a second, pings included.
test('a brake hovering on the pedal threshold at 300 Hz stays far below the host limit',()=>{
  const pace={next:0,pedals:''}
  let sent=0
  for(let frame=0;frame<300;frame++) {
    if(inputDue(pace,{...idle,brake:frame%2?.11:.09},frame*1000/300)) sent++
  }
  assert.ok(sent<=125,sent+' packets in one second')
})

test('steering uses the fast input path with bounded traffic and a small noise floor',()=>{
  const pace={next:0,pedals:''}
  const at=(now:number,steer:number)=>inputDue(pace,{...idle,steer},now)
  assert.equal(at(0,0),true)
  assert.equal(at(5,-1),false)
  assert.equal(at(8,-1),true)
  assert.equal(at(16,-.998),false)
  assert.equal(at(20,1),true)
  assert.equal(at(28,0),true)
  let sent=0
  for(let t=40;t<1040;t++)if(at(t,Math.sin(t)))sent++
  assert.ok(sent<=125)
})

test('a returning guest can reuse the private endpoint, never an old invitation code',()=>{
  assert.equal(previousAddress('192.168.20.5:50624'),'192.168.20.5 / ')
  assert.equal(previousAddress('192.168.20.5'),'192.168.20.5 / ')
  assert.equal(previousAddress('127.0.0.1:55555'),'127.0.0.1:55555 / ')
  for(const value of [null,'','127.0.0.1:50624 / 123456','10.0.0.1:50624-555444',
    '8.8.8.8:50624','192.168.0.256:50624','10.0.0.1:99999','172.32.1.2:5000',
    '10.0.0.0','10.0.0.255','10.01.1.1','10.0.0.1 / 654321']) {
    assert.equal(previousAddress(value),'')
  }
})

test('a visible shortcut expands just one octet, leaving full addresses and manual ports intact',()=>{
  assert.equal(expandInvite('192.168.1.','7 / 123456'),'192.168.1.7 / 123456')
  assert.equal(expandInvite('192.168.1.','7:55555 / 123456'),'192.168.1.7:55555 / 123456')
  assert.equal(expandInvite('192.168.1.','10.1.2.5 / 123456'),'10.1.2.5 / 123456')
  assert.equal(expandInvite('','7 / 123456'),'7 / 123456')
})

test('held controls repeat every 32 ms and pedal changes and taps go out promptly',()=>{
  const pace={next:0,pedals:''}
  const at=(now:number,input:Partial<Drive>={})=>inputDue(pace,{...idle,...input},now)
  assert.equal(at(0),true)
  assert.equal(at(16),false)
  assert.equal(at(32),true)
  // A pedal change waits at most 8 ms after the previous packet.
  assert.equal(at(36,{throttle:1}),false)
  assert.equal(at(40,{throttle:1}),true)
  assert.equal(at(50,{throttle:1}),false)
  // Items, shifts and recovery are single-frame taps. None may be dropped.
  assert.equal(at(51,{throttle:1,shiftUp:true}),true)
  assert.equal(at(52,{throttle:1,reset:true}),true)
  assert.equal(at(53,{throttle:1,shiftDown:true}),true)
  assert.equal(at(54,{throttle:1,item:true}),true)
  assert.equal(at(85,{throttle:1}),false)
  assert.equal(at(86,{throttle:1}),true)
})

test('one switch tap survives a sub-frame release while the hitch follows the current pedal sample',()=>{
  const pace={next:0,pedals:''}
  assert.equal(inputDue(pace,idle,0),true)
  assert.equal(inputDue(pace,{...idle,itemNext:true},1),true)
  assert.equal(inputDue(pace,{...idle,itemHold:true},9),true)
  assert.equal(inputDue(pace,idle,17),true)
  const next={...idle,itemHold:false,itemNext:false}
  mergeTaps(next,{...idle,itemHold:true,itemNext:true})
  assert.ok(next.itemNext && !next.itemHold)
})
