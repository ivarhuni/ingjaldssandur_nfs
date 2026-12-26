import { test } from 'node:test'
import assert from 'node:assert/strict'
import { flipButtons, Inputs, keyName, readKeyboardLayout } from '../src/input'
import type { Action } from '../src/input'
import { setLanguage } from '../src/i18n'

const joystick = (id: string, index: number, axes: number[]) => ({
  id, index, axes, buttons:Array<number>(18).fill(0),
})
function fixture() {
  const bus = new EventTarget()
  const memory = new Map<string,string>()
  const native: ReturnType<typeof joystick>[] = []
  const web: (ReturnType<typeof joystick> & {mapping?:string})[] = []
  const host = Object.assign(bus, {
    sandur:{ getJoysticks:() => native },
    navigator:{getGamepads:() => web.map(d => ({
      ...d, connected:true, mapping:d.mapping ?? 'standard',
      buttons:d.buttons.map(value => ({value, pressed:value > .5})),
    }))},
    localStorage:{
      getItem:(key:string) => memory.get(key),
      setItem:(key:string, val:string) => memory.set(key,val),
    },
  }) as unknown as Window
  const key = (code: string, down = true, repeat = false) => bus.dispatchEvent(
    Object.assign(new Event(down ? 'keydown':'keyup', {cancelable:true}),{code,repeat}))
  const inputs = new Inputs(host)
  return { inputs, key, web, native, host, memory }
}

test('keyboard holds, aliases, repeat, pause, independent nav drain and one-tick edges', () => {
  const {inputs:i,key,host} = fixture()
  key('KeyW'); key('ArrowRight'); key('KeyD'); key('KeyA'); key('KeyX'); key('ShiftLeft')
  key('KeyE'); key('KeyE',true,true); key('KeyE',false)
  key('KeyR'); key('KeyR',false); key('KeyC'); key('Escape')
  i.poll()
  assert.deepEqual(i.actions(),['up','right','right','left','camera','pause'])
  assert.deepEqual(i.actions(),[])
  assert.deepEqual(i.drive(),{
    steer:0, throttle:1, brake:0, clutch:1, boost:true, handbrake:false,
    reset:true, shiftUp:true, shiftDown:false, item:false,
  })
  key('KeyA',false)
  assert.equal(i.drive().steer,1)
  assert.equal(i.drive().shiftUp,false)
  assert.equal(i.drive().reset,false)
  host.dispatchEvent(new Event('blur'))
  assert.equal(i.drive().throttle,0)
  key('KeyW',true,true)
  assert.equal(i.drive().throttle,0)
  i.dispose()
  key('KeyQ')
  assert.equal(i.drive().shiftDown,false)
})

test('M and the two shoulders of any pad turn the shelf and the map over, once for each press and never in a race',()=>{
  const {inputs:i,key}=fixture()
  i.poll();i.actions(false)
  key('KeyM');key('KeyM',true,true);key('KeyM',false);i.poll()
  assert.deepEqual(i.actions(false),['flip'])
  key('KeyM');key('KeyM',false);i.poll()
  assert.deepEqual(i.actions(true),[])
  assert.deepEqual(i.actions(false),[],'nothing is left of it for the menu')
  i.dispose()
  for(const id of ['Xbox Wireless Controller (STANDARD GAMEPAD)','DualShock 4','DualSense','Nintendo Switch Pro Controller','Unknown pad'])for(const n of [4,5]) {
    const {inputs,web:pads}=fixture(), pad=joystick(id,0,[0,0,0,0]), name=id+' '+n
    pads.push(pad);inputs.poll();inputs.actions(false)
    pad.buttons[n]=1
    for(let k=0;k<20;k++)inputs.poll()
    assert.deepEqual(inputs.actions(false),['flip'],name)
    pad.buttons[n]=0;inputs.poll();pad.buttons[n]=1;inputs.poll()
    assert.deepEqual(inputs.actions(true),[],name+' in a race')
    // Held from the race into the menu it does nothing until it is pressed anew.
    inputs.clear();for(let k=0;k<5;k++)inputs.poll()
    assert.deepEqual(inputs.actions(false),[],name+' held')
    pad.buttons[n]=0;inputs.poll();pad.buttons[n]=1;inputs.poll()
    assert.deepEqual(inputs.actions(false),['flip'],name+' again')
    inputs.dispose()
  }
})

test('on the board after a race the driving keys and the stick choose nothing, held or pressed; the arrows and the direction pad do',()=>{
  const {inputs:i,key,web}=fixture()
  const pad={...joystick('Xbox Wireless Controller (STANDARD GAMEPAD)',0,[0,0,0,0])}
  web.push(pad)
  key('KeyW');key('ArrowDown');pad.axes[1]=-1
  i.poll();i.actions(true)
  i.clear();i.flying=true
  for(let n=0;n<30;n++){key('KeyW',true,true);key('ArrowDown',true,true);i.poll();assert.deepEqual(i.actions(false),[])}
  for(const code of ['KeyW','KeyA','KeyS','KeyD','Space','ShiftLeft','KeyV']){
    key(code,false);key(code);key(code,false);i.poll()
    assert.deepEqual(i.actions(false),[],code)
  }
  pad.axes[1]=0;i.poll();pad.axes[1]=1;i.poll()
  assert.deepEqual(i.actions(false),[])
  key('ArrowDown',false);key('ArrowDown');i.poll()
  assert.deepEqual(i.actions(false),['down'])
  key('Enter');i.poll()
  assert.deepEqual(i.actions(false),['confirm'])
  i.dispose()
})

test('gas held from the finish through the result page drives on the next road, and a released or blurred key does not',()=>{
  const {inputs:i,key,host}=fixture()
  key('KeyW');key('ArrowLeft');key('KeyE');i.poll()
  i.clear() // The result page.
  assert.equal(i.drive().throttle,0)
  key('KeyW',true,true) // The key repeats while the page stands.
  assert.equal(i.drive().throttle,0)
  i.clear(true) // The next road.
  const on=i.drive()
  assert.equal(on.throttle,1)
  assert.ok(on.steer<0)
  assert.equal(on.shiftUp,false,'a held gear lever is no new shift')
  key('KeyW',false);key('ArrowLeft',false)
  assert.equal(i.drive().throttle,0)
  key('KeyW');i.clear();key('KeyW',false);i.clear(true)
  assert.equal(i.drive().throttle,0,'let go on the page')
  key('KeyW');host.dispatchEvent(new Event('blur'));i.clear(true)
  assert.equal(i.drive().throttle,0,'the window was left')
})

test('solo circuits remember a released handbrake once, without changing the live or field controls',()=>{
  const {inputs:i,key,host}=fixture()
  i.beginCircuit()
  const tap=(code='Space')=>{key(code);key(code,false);i.poll();i.actions(true)}
  tap()
  assert.equal(i.live().handbrake,false)
  assert.equal(i.circuitDrive().handbrake,true)
  assert.equal(i.circuitDrive().handbrake,false)
  tap()
  assert.equal(i.drive().handbrake,false)
  assert.equal(i.circuitDrive().handbrake,false)
  for(const cancel of [()=>i.actions(false),()=>i.clear(true),()=>host.dispatchEvent(new Event('blur'))]){
    tap()
    cancel()
    assert.equal(i.circuitDrive().handbrake,false)
  }
  i.begin('keyboard','handbrake')
  key('KeyJ');key('KeyJ',false)
  i.beginCircuit()
  tap()
  assert.equal(i.circuitDrive().handbrake,false)
  tap('KeyJ')
  assert.equal(i.circuitDrive().handbrake,true)
  tap('KeyJ')
  assert.equal(i.circuitDrive().handbrake,false,'a second tap cannot prolong the slide')
  tap('KeyJ');tap('KeyR')
  const recovery=i.circuitDrive()
  assert.ok(recovery.reset && !recovery.handbrake)
  assert.equal(i.circuitDrive().handbrake,false)
})

test('a sampled shoulder tap survives frames with no circuit tick, and only a real slide resumes',()=>{
  for(const id of ['DualShock 4','DualSense','Nintendo Switch Pro Controller']){
    const {inputs:i,web}=fixture()
    const d=joystick(id,0,[0,0,0,0])
    web.push(d)
    const poll=(down:boolean)=>{d.buttons[5]=Number(down);i.poll();i.actions(true)}
    poll(false)
    i.beginCircuit()
    poll(true);poll(false)
    assert.equal(i.live().handbrake,false,id)
    assert.equal(i.circuitDrive().handbrake,true,id)
    assert.equal(i.circuitDrive().handbrake,false,id)
    poll(true)
    i.clear();i.clear(true);i.beginCircuit(true)
    poll(true)
    assert.equal(i.circuitDrive().handbrake,false,'no tick before pause')
    poll(false);poll(true)
    assert.equal(i.circuitDrive().handbrake,true)
    assert.equal(i.circuitDrive().handbrake,true)
    i.clear();i.clear(true);i.beginCircuit(true)
    poll(true)
    assert.equal(i.circuitDrive().handbrake,true,'real slide continued')
    i.clear(true);i.beginCircuit()
    poll(true)
    assert.equal(i.circuitDrive().handbrake,false,'fresh grid needs a fresh press')
    poll(false);poll(true)
    assert.equal(i.circuitDrive().handbrake,true)
  }
})

test('using Back to resume cannot also start a slide on the shared Xbox B button',()=>{
  const {inputs:i,web}=fixture()
  const pad=joystick('Xbox Wireless Controller',0,[0,0,0,0])
  web.push(pad)
  i.poll(); i.beginCircuit()
  i.clear()
  pad.buttons[1]=1
  i.poll()
  assert.ok(i.actions(false).includes('back'))
  i.clear(true); i.beginCircuit(true)
  i.poll()
  assert.equal(i.circuitDrive().handbrake,false)
  pad.buttons[1]=0; i.poll()
  pad.buttons[1]=1; i.poll()
  assert.deepEqual(i.actions(true),[])
  assert.equal(i.circuitDrive().handbrake,true)
})

for(const interrupt of ['menu','disconnect'])test('a slide interrupted by '+interrupt+' needs a fresh shoulder press',()=>{
  const {inputs:i,web}=fixture()
  const pad=joystick('DualSense',0,[0,0,0,0])
  web.push(pad)
  i.poll();i.beginCircuit()
  pad.buttons[5]=1; i.poll()
  assert.equal(i.circuitDrive().handbrake,true)
  if(interrupt==='menu') {
    i.clear()
    pad.buttons[5]=0;i.poll()
    pad.buttons[5]=1;i.poll()
    i.actions(false)
  } else {
    // An already-held shoulder on a different pad keeps the merged signal
    // high even though the original driving device has been disconnected.
    const spare=joystick('Nintendo Switch Pro Controller',1,[0,0,0,0])
    spare.buttons[5]=1
    web.splice(0,1,spare)
    i.poll()
    assert.equal(i.wasDisconnected,true)
    i.clear()
  }
  i.clear(true);i.beginCircuit(true)
  i.poll()
  assert.equal(i.circuitDrive().handbrake,false)
  web[0].buttons[5]=0;i.poll()
  web[0].buttons[5]=1;i.poll()
  assert.equal(i.circuitDrive().handbrake,true)
})

test('a missed pedal still names the last accelerator key until it is remapped',()=>{
  const {inputs:i,key}=fixture()
  key('ArrowUp')
  i.drive()
  key('ArrowUp',false)
  assert.equal(i.driveLabel('throttle'),'↑')
  key('KeyW')
  key('KeyW',false)
  assert.equal(i.driveLabel('throttle'),'W')
  i.begin('keyboard','throttle')
  key('KeyG')
  assert.equal(i.driveLabel('throttle'),'G')
})

test('pointer and keyboard choices clear the last controller even across loading frames',()=>{
  const {inputs:i,key,web,host}=fixture()
  const pad=joystick('DualSense',1,[0,0])
  web.push(joystick('DualSense',0,[0,0]),pad)
  for (const choice of ['pointerdown','click','Enter']) {
    pad.buttons[0]=1
    i.poll()
    assert.ok(i.actions(false).includes('confirm'))
    const {slot,key:padKey,label}=i.devices[1]
    host.dispatchEvent(Object.assign(new Event('click'),{detail:0}))
    assert.deepEqual(i.confirmedPad,{slot,key:padKey},'controller activation uses element.click()')
    assert.equal(i.device,label)
    if (choice==='Enter') {
      key('Enter');key('Enter',false)
      assert.ok(i.actions(false).includes('confirm'))
    } else host.dispatchEvent(Object.assign(new Event(choice),{detail:1}))
    i.poll()
    assert.equal(i.confirmedPad,undefined)
    assert.equal(i.device,'Keyboard')
    pad.buttons[0]=0
    i.poll()
  }
  pad.buttons[0]=1
  i.poll()
  assert.ok(i.confirmedPad)
  i.dispose()
  host.dispatchEvent(new Event('pointerdown'))
  assert.ok(i.confirmedPad,'disposing also releases the pointer listeners')
})

test('no stock input restarts the race, F only switches items and recovery and pause keep their jobs',()=>{
  const {inputs:i,key,web}=fixture()
  const pad=joystick('DualSense',0,[0,0,0,0])
  web.push(pad)
  for (const profile of ['keyboard','controller','wheel'] as const) {
    assert.equal(i.bindingLabel(profile,'restart'),'')
  }
  assert.equal(Object.values(i.config.keyboard).includes('restart'),false)
  assert.equal(i.config.solo.restart,undefined)
  assert.equal(i.config.nintendo.restart,undefined)
  assert.equal(i.config.dualshock.restart,undefined)
  for (let n=0;n<pad.buttons.length;n++) {
    pad.buttons[n]=1
    i.poll()
    assert.ok(!i.actions(true).includes('restart'),'button '+n)
    pad.buttons[n]=0
    i.poll()
  }
  i.drive()
  key('KeyF')
  key('KeyF',true,true)
  key('KeyF',false)
  assert.deepEqual(i.actions(false),[],'the photo tilt key is no menu command')
  assert.ok(!i.drive().itemNext,'and a menu or the photo page drops its press')
  key('KeyR')
  assert.equal(i.drive().reset,true)
  key('Escape')
  assert.deepEqual(i.actions(true),['pause'])
})

test('existing saves shed only the legacy F and stick-click restart defaults',()=>{
  const {inputs:i,host,memory,key,web}=fixture()
  i.save()
  i.dispose()
  const saved=JSON.parse(memory.get('sandur.controls.v1')!)
  delete saved.restartMigrated
  saved.keyboard.KeyF='restart'
  saved.keyboard.KeyJ='item'
  saved.controller.restart={...saved.controller.camera,index:11}
  saved.wheel.restart={...saved.controller.camera,index:11,device:'sdl:Wheel'}
  memory.set('sandur.controls.v1',JSON.stringify(saved))
  const upgraded=new Inputs(host)
  assert.equal(upgraded.bindingLabel('keyboard','restart'),'')
  assert.equal(upgraded.bindingLabel('controller','restart'),'')
  assert.equal(upgraded.config.keyboard.KeyJ,'item')
  assert.deepEqual(upgraded.config.wheel.restart,saved.wheel.restart)
  const pad=joystick('DualSense',0,[0,0])
  web.push(pad)
  key('KeyF');key('KeyF',false)
  pad.buttons[11]=1;upgraded.poll()
  assert.deepEqual(upgraded.actions(true),[])
  upgraded.dispose()
  saved.keyboard.KeyF='camera'
  saved.keyboard.KeyM='restart'
  saved.controller.restart.index=10
  memory.set('sandur.controls.v1',JSON.stringify(saved))
  const custom=new Inputs(host)
  assert.equal(custom.config.keyboard.KeyF,'camera')
  assert.equal(custom.bindingLabel('keyboard','restart'),'M')
  assert.equal(custom.config.controller.restart?.index,10)
})

test('an intentional restart shortcut survives reload and disappears on Restore defaults',()=>{
  const {inputs:i,key,host,web}=fixture()
  const pad=joystick('DualSense',0,[0,0])
  web.push(pad)
  i.poll()
  i.begin('keyboard','restart')
  key('KeyJ'); key('KeyJ',false)
  i.begin('controller','restart')
  pad.buttons[11]=1;i.poll()
  pad.buttons[11]=0;i.poll()
  i.dispose()
  const restored=new Inputs(host)
  key('KeyJ'); key('KeyJ',false)
  assert.deepEqual(restored.actions(true),['restart'])
  pad.buttons[11]=1;restored.poll()
  assert.deepEqual(restored.actions(true),['restart'])
  restored.reset('keyboard')
  restored.reset('controller')
  assert.equal(restored.bindingLabel('keyboard','restart'),'')
  assert.equal(restored.bindingLabel('controller','restart'),'')
})

for (const [id,name] of [
  ['Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)','DualSense'],
  ['Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)','DualShock 4'],
  ['Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)','Switch Pro'],
]) {
  test(name + ' normalized triggers, left stick, face buttons, D-pad, single-edge shift and unplug', () => {
    const {inputs:i,web} = fixture()
    const pad = joystick(id,0,[.08,0,0,0])
    web.push(pad)
    i.poll()
    assert.equal(i.drive().steer,0)
    pad.axes[0] = -.55
    pad.buttons[6] = .175
    pad.buttons[7] = .825
    for (const n of [0,1,2,3,4,9,12]) pad.buttons[n] = 1
    const kart = name === 'Switch Pro' || name === 'DualShock 4'
    if (kart) pad.buttons[14] = pad.buttons[11] = 1
    i.poll()
    assert.equal(i.device,name)
    const drive = i.drive()
    assert.ok(Math.abs(drive.steer + .5) < 1e-6)
    assert.deepEqual({...drive,steer:-.5},{
      steer:-.5,throttle:kart ? 1 : .825,brake:kart ? 1 : .175,clutch:1,boost:true,handbrake:true,
      shiftUp:true,shiftDown:false,reset:true,item:true,itemHold:true,
    })
    assert.deepEqual(i.actions().sort(),kart ? ['back','confirm','left','pause','up'] : ['back','confirm','pause','up'])
    i.clear()
    assert.equal(i.drive().boost,false)
    i.poll()
    assert.deepEqual(i.actions(),[])
    assert.equal(i.drive().shiftDown,false)
    pad.buttons.fill(0)
    pad.axes[0] = .9
    i.poll()
    assert.deepEqual(i.actions(),['right'])
    web.length = 0
    i.poll()
    assert.equal(i.drive().steer,0)
    assert.equal(i.device,'Keyboard')
  })
}

test('three SDL peripherals combine calibrated asymmetric steering, reversed and short pedals, paddle edges', () => {
  const {inputs:i,host,native} = fixture()
  const wheel = joystick('Rim',100,[.1])
  const pedals = joystick('Load cells',101,[.9,-.7,0])
  const box = joystick('Shifter',102,[])
  native.push(wheel,pedals,box)
  i.poll()
  const learn = (a:Action, d:typeof wheel, axis:number, ...samples:number[]) => {
    i.begin('wheel',a)
    for (const n of samples) { d.axes[axis] = n; i.poll() }
    assert.equal(i.capture,undefined)
    assert.ok(i.config.wheel[a])
  }
  learn('steer',wheel,0,.42,.9,.1,-.48,-.7,.1)
  learn('throttle',pedals,0,.6,-.9,.9)
  learn('brake',pedals,1,-.4,.1,-.7)
  learn('clutch',pedals,2,.21,.52,.01)
  i.begin('wheel','shiftUp')
  box.buttons[4] = 1
  i.poll()
  assert.equal(i.capture,undefined)
  box.buttons[4] = 0
  i.poll()
  wheel.axes[0] = -.7
  pedals.axes = [-.9,.1,.52]
  box.buttons[4] = 1
  i.poll()
  assert.deepEqual(i.drive(),{
    steer:-1, throttle:1, brake:1, clutch:1, boost:false, handbrake:false,
    reset:false, shiftUp:true, shiftDown:false, item:false, itemAuto:true,
  })
  assert.equal(i.drive().shiftUp,false)
  i.config.wheel.steer!.inverted = true
  i.config.wheel.steer!.dead = .2
  i.config.wheel.clutch!.inverted = true
  i.save()
  i.dispose()
  const reload = new Inputs(host)
  wheel.axes[0] = .18
  reload.poll()
  assert.equal(Math.abs(reload.drive().steer),0)
  assert.equal(reload.drive().clutch,0)
  wheel.axes[0] = .9
  wheel.index = 108
  native.reverse()
  reload.poll()
  assert.equal(reload.drive().steer,-1)
  native.splice(native.indexOf(pedals),1)
  reload.poll()
  assert.equal(reload.drive().brake,0)
  assert.equal(reload.drive().throttle,0)
  assert.equal(reload.drive().clutch,0)
  assert.equal(reload.drive().steer,-1)
})

test('raw web devices are opt-in, including opposite halves of a shared axis', () => {
  const {inputs:i,web} = fixture()
  const pad = {...joystick('Wheel',0,[0,1]), mapping:''}
  web.push(pad)
  i.poll()
  for (const [a,n] of [['throttle',1],['brake',-1]] as const) {
    i.begin('wheel',a)
    pad.axes[0] = n; i.poll()
    pad.axes[0] = 0; i.poll()
  }
  pad.axes[0] = -.6
  i.poll()
  assert.equal(i.drive().throttle,0)
  assert.ok(i.drive().brake > .55)
  pad.axes[0] = 1
  i.poll()
  assert.equal(i.drive().throttle,1)
  assert.equal(i.drive().brake,0)
  i.begin('wheel','steer')
  pad.axes[0] = 0
  i.poll()
  web.pop()
  i.poll()
  assert.equal(i.capture,undefined)
  assert.equal(i.config.wheel.steer,undefined)
})

test('keyboard assignment survives reload and cancels without leaking actions', () => {
  const {inputs:i,host,key} = fixture()
  i.begin('keyboard','throttle')
  key('KeyJ')
  assert.equal(i.capture,undefined)
  i.begin('keyboard','reset')
  key('Escape')
  assert.equal(i.capture,undefined)
  assert.deepEqual(i.actions(),[])
  i.dispose()
  const next = new Inputs(host)
  key('KeyW')
  assert.equal(next.drive().throttle,0)
  key('KeyJ')
  assert.equal(next.drive().throttle,1)
  next.clear()
  next.reset('keyboard')
  key('KeyW')
  assert.equal(next.drive().throttle,1)
})

test('corrupt preferences and unavailable input providers leave the keyboard functional', () => {
  const {inputs:i,host,key,memory} = fixture()
  i.save()
  i.dispose()
  for (const name of memory.keys()) memory.set(name,'{"keyboard":true,"wheel":4,"controller":{}}')
  host.navigator.getGamepads = () => { throw Error('unavailable') }
  host.sandur!.getJoysticks = () => { throw Error('unavailable') }
  const next = new Inputs(host)
  key('KeyW')
  next.poll()
  assert.equal(next.drive().throttle,1)
})

test('assigning an initially held controller button waits for a new press and preserves menu select', () => {
  const {inputs:i,web} = fixture()
  const pad = joystick('DualSense',0,[0,0,0,0])
  web.push(pad)
  pad.buttons[0] = 1
  i.poll()
  i.begin('controller','shiftUp')
  i.poll()
  assert.ok(i.capture)
  pad.buttons[0] = 0
  i.poll()
  pad.buttons[0] = 1
  i.poll()
  assert.equal(i.capture,undefined)
  assert.deepEqual(i.actions(),[])
  pad.buttons[0] = 0
  i.poll()
  pad.buttons[0] = 1
  i.poll()
  assert.deepEqual(i.actions(),['confirm'])
  assert.equal(i.drive().shiftUp,true)
  assert.equal(i.drive().boost,false)
  assert.equal(i.drive().shiftUp,false)
})

test('identical raw devices retain their slots while the first unit is replaced', () => {
  const {inputs:i,native} = fixture()
  const left = joystick('Single pedal',100,[0])
  const right = joystick('Single pedal',101,[0])
  native.push(left,right)
  i.poll()
  i.begin('wheel','throttle')
  right.axes[0] = 1; i.poll()
  right.axes[0] = 0; i.poll()
  native[0] = joystick('Single pedal',102,[.7])
  i.poll()
  assert.equal(i.drive().throttle,0)
  right.axes[0] = 1; i.poll()
  assert.equal(i.drive().throttle,1)
})

test('a custom raw button can pause or navigate with one action per poll', () => {
  const {inputs:i,native} = fixture()
  const box = joystick('POV',100,[])
  native.push(box)
  i.poll()
  for (const action of ['pause','confirm','up'] as const) {
    i.begin('wheel', action)
    box.buttons[3] = 1; i.poll()
    box.buttons[3] = 0; i.poll()
    box.buttons[3] = 1; i.poll()
    assert.deepEqual(i.actions(),[action])
    i.poll()
    assert.deepEqual(i.actions(),[])
    box.buttons[3] = 0; i.poll()
  }
})

test('one keyboard action per context, including repeat and held keys on screen changes', () => {
  for (const [code,nav,command] of [
    ['KeyS','down','restart'], ['ArrowLeft','left','pause'], ['KeyW','up','camera'],
    ['ArrowDown','down','reset'], ['KeyA','left','shiftUp'], ['ArrowRight','right','shiftDown'],
    ['KeyD','right','item'],
  ] as const) {
    const {inputs:i,key} = fixture()
    i.begin('keyboard',command)
    key(code); key(code,false)
    assert.deepEqual(i.actions(false),[])
    key(code)
    assert.deepEqual(i.actions(false),[nav])
    const drive = i.drive()
    assert.equal(drive.reset || drive.shiftDown || drive.shiftUp || drive.item,false)
    key(code,true,true)
    assert.deepEqual(i.actions(false),[nav])
    i.clear(true)
    key(code,true,true)
    assert.deepEqual(i.actions(true),[])
    key(code,false)
    key(code)
    if (command === 'reset' || command === 'shiftUp' || command === 'shiftDown' || command === 'item') {
      assert.deepEqual(i.actions(true),[])
      assert.equal(i.drive()[command],true)
      assert.equal(i.drive()[command],false)
    } else assert.deepEqual(i.actions(true),[command])
    key(code,true,true)
    assert.deepEqual(i.actions(true),[])
    key(code,false)
    key(code)
    if (command === 'restart') assert.deepEqual(i.actions(),['restart'])
  }
})

test('menu arrows stay fixed after driving remaps, and native Space never bypasses the queue', () => {
  const {inputs:i,key} = fixture()
  i.begin('keyboard','left')
  key('KeyJ'); key('KeyJ',false)
  key('ArrowLeft')
  assert.deepEqual(i.actions(false),['left'])
  assert.equal(i.drive().steer,0)
  key('KeyJ')
  assert.equal(i.drive().steer,-1)
  i.remove('keyboard','handbrake')
  assert.equal(key('Space'),false)
  assert.deepEqual(i.actions(false),[])
  assert.equal(i.drive().handbrake,false)
  assert.equal(key('Enter'),false)
  assert.deepEqual(i.actions(false),['confirm'])
})

test('X clutch, Z or Shift boost, and a launch preserves only held steering and pedals', () => {
  const {inputs:i,key,host} = fixture()
  key('ControlLeft')
  assert.equal(i.drive().clutch,0)
  for (const code of ['ShiftLeft','ShiftRight','KeyZ']) {
    key(code)
    assert.equal(i.drive().boost,true)
    key(code,false)
    assert.equal(i.drive().boost,false)
  }
  assert.equal(i.bindingLabel('keyboard','boost'),'Shift / Z')
  key('KeyW'); key('ArrowLeft'); key('KeyX'); key('Space'); key('KeyE'); key('KeyZ')
  i.clear(true)
  key('KeyW',true,true)
  assert.deepEqual(i.actions(false),[])
  assert.deepEqual(i.drive(),{steer:-1,throttle:1,brake:0,clutch:1,boost:false,handbrake:false,
    shiftUp:false,shiftDown:false,reset:false,item:false})
  host.dispatchEvent(new Event('blur'))
  assert.equal(i.drive().throttle,0)
})

test('old two-Ctrl defaults migrate without overwriting explicit key remaps', () => {
  const {inputs:i,host} = fixture()
  const old = i.config.keyboard
  delete old.KeyZ
  delete old.KeyX
  old.ControlLeft = old.ControlRight = 'clutch'
  i.save()
  const upgraded = new Inputs(host)
  assert.equal(upgraded.config.keyboard.KeyX,'clutch')
  assert.equal(upgraded.config.keyboard.KeyZ,'boost')
  assert.equal(upgraded.config.keyboard.ControlLeft,undefined)
  old.KeyZ = 'camera'
  old.KeyX = 'reset'
  i.save()
  const customized = new Inputs(host)
  assert.equal(customized.config.keyboard.KeyZ,'camera')
  assert.equal(customized.config.keyboard.KeyX,'reset')
  assert.equal(customized.config.keyboard.ControlLeft,'clutch')
})

test('controller Back cancels steering, throttle and button capture without overwriting bindings', () => {
  const {inputs:i,web} = fixture()
  const pad = joystick('Xbox Controller',0,[0,0])
  web.push(pad)
  i.poll()
  const before = structuredClone(i.config)
  for (const a of ['steer','throttle','shiftUp'] as const) {
    i.begin('controller',a)
    if (a === 'steer') { pad.axes[0] = .8; i.poll() }
    pad.buttons[1] = 1
    i.poll()
    assert.equal(i.capture,undefined)
    assert.deepEqual(i.config,before)
    assert.deepEqual(i.actions(false),[])
    i.poll()
    assert.deepEqual(i.actions(false),[])
    pad.axes[0] = 0
    pad.buttons[1] = 0
    i.poll()
  }
})

for (const [id,back,pause] of [['DualShock 4','Cross','Options'],['Switch Pro','B','+'],['Joy-Con Pair','B','+']]) {
  test(id+' can restore the brake on Back without losing menu navigation',()=>{
    const {inputs:i,web,host}=fixture()
    const pad=joystick(id,0,[0,0])
    web.push(pad);i.poll()
    for (const button of [10,0]) {
      i.begin('controller','brake')
      assert.equal(i.captureCancelLabel,pause)
      pad.buttons[button]=1;i.poll()
      assert.ok(i.capture?.progress)
      pad.buttons[button]=0;i.poll()
      assert.equal(i.capture,undefined)
      assert.deepEqual(i.actions(false),[])
      assert.equal(i.assignments('controller').brake?.index,button)
    }
    i.dispose()
    const saved=new Inputs(host)
    pad.buttons[0]=1;saved.poll()
    assert.equal(saved.bindingLabel('controller','back'),back)
    assert.deepEqual(saved.actions(false),['back'])
    assert.equal(saved.drive().brake,1)
    pad.buttons[0]=0;saved.poll()
    saved.begin('controller','item')
    pad.buttons[0]=1;saved.poll()
    assert.equal(saved.assignments('controller').item?.index,0)
    assert.equal(saved.bindingLabel('controller','back'),back)
    assert.deepEqual(saved.actions(false),[])
  })

  test(id+' keeps a safe cancel button for each kind of assignment',()=>{
    const {inputs:i,web,key}=fixture()
    const pad=joystick(id,0,[0,0])
    web.push(pad);i.poll()
    const cancel=(action:Action,button:number,label:string)=>{
      const before=structuredClone(i.config)
      i.begin('controller',action)
      assert.equal(i.captureCancelLabel,label)
      pad.buttons[button]=1;i.poll()
      assert.equal(i.capture,undefined)
      assert.deepEqual(i.config,before)
      pad.buttons[button]=0;i.poll()
      assert.deepEqual(i.actions(false),[])
    }
    cancel('brake',9,pause)
    for (const action of ['steer','confirm','back','pause','camera','restart'] as const)
      cancel(action,0,back)
    i.begin('controller','pause')
    pad.buttons[10]=1;i.poll()
    pad.buttons[10]=0;i.poll()
    cancel('boost',10,i.bindingLabel('controller','pause'))
    i.remove('controller','pause')
    cancel('item',9,pause)
    i.begin('controller','brake')
    pad.buttons[0]=1;i.poll()
    key('Escape')
    assert.equal(i.capture,undefined)
    assert.deepEqual(i.actions(false),[])
  })
}

test('another controller can still cancel while Cross is held during PS4 calibration',()=>{
  const {inputs:i,web}=fixture()
  const ps=joystick('DualShock 4',0,[0,0]), xbox=joystick('Xbox Controller',1,[0,0])
  web.push(ps,xbox);i.poll()
  const before=structuredClone(i.config)
  i.begin('controller','throttle')
  ps.buttons[0]=1;i.poll()
  assert.ok(i.capture?.progress)
  xbox.buttons[1]=1;i.poll()
  assert.equal(i.capture,undefined)
  assert.deepEqual(i.config,before)
  assert.deepEqual(i.actions(false),[])
})

test('live remapped menu prompts, collision notices and reassignable Back cancellation', () => {
  const {inputs:i,web,key} = fixture()
  const pad = joystick('Xbox Controller',0,[0,0])
  web.push(pad)
  i.poll()
  assert.equal(i.navLabel('confirm'),'Enter')
  i.begin('controller','confirm')
  pad.buttons[2] = 1; i.poll()
  assert.equal(i.navLabel('confirm'),'X')
  assert.equal(i.navLabel('back'),'B')
  pad.buttons.fill(0); i.poll()
  i.begin('controller','back')
  pad.buttons[10] = 1; i.poll()
  pad.buttons.fill(0); i.poll()
  assert.equal(i.navLabel('back'),'LS')
  i.begin('controller','shiftUp')
  pad.buttons[10] = 1; i.poll()
  assert.equal(i.capture,undefined)
  assert.equal(i.config.controller.shiftUp?.index,12)
  pad.buttons.fill(0); i.poll()
  i.begin('controller','shiftUp')
  pad.buttons[3] = 1; i.poll()
  assert.match(i.hint,/Recover/)
  key('KeyA')
  assert.equal(i.navLabel('left'),'←')
})

test('disconnect is a single frame event for the used device only, including coasting', () => {
  const {inputs:i,web,key} = fixture()
  const pad = joystick('DualSense',0,[0,0])
  web.push(pad,joystick('Switch Pro',1,[0,0]))
  pad.buttons[7] = .84
  i.poll()
  assert.equal(i.navLabel('confirm'),'×')
  assert.equal(i.wasDisconnected,false)
  web.pop(); i.poll()
  assert.equal(i.wasDisconnected,false)
  pad.buttons.fill(0); i.poll()
  web.pop(); i.poll()
  assert.equal(i.wasDisconnected,true)
  i.poll()
  assert.equal(i.wasDisconnected,false)
  web.push(pad)
  pad.buttons[7] = 1; i.poll()
  pad.buttons[7] = 0; i.poll()
  key('KeyW')
  web.pop(); i.poll()
  assert.equal(i.wasDisconnected,false)
})

for (const [id,button] of [['DualShock 4',1],['Switch Pro',1],['DualSense',0]] as const) {
  test(id+' reconnect cannot resume Pause with a carried confirm, even across providers',()=>{
    const {inputs:i,web,native}=fixture()
    const pad=joystick(id,0,[.9,0])
    pad.buttons[button]=1
    web.push(pad)
    i.poll();i.actions(true);i.drive()
    web.pop();i.poll()
    assert.equal(i.wasDisconnected,true)
    i.clear()
    assert.deepEqual(i.actions(false),[])
    const reconnected={...pad,standard:true,index:101}
    native.push(reconnected)
    for(let frame=0;frame<3;frame++) {
      i.poll()
      assert.deepEqual(i.actions(false),[])
    }
    const other=joystick('Xbox Controller',1,[0,0])
    other.buttons[0]=1
    web.push(other);i.poll()
    assert.deepEqual(i.actions(false),['confirm'],'an independent pad can still select Resume')
    other.buttons[0]=pad.buttons[button]=pad.axes[0]=0
    i.poll();i.actions(false)
    pad.buttons[button]=1;i.poll()
    assert.deepEqual(i.actions(false),['confirm'])
  })
}

test('a lost throttle stays blocked as Select across Pause submenus until release',()=>{
  const {inputs:i,web,key}=fixture()
  const pad=joystick('DualShock 4',0,[0,0])
  pad.buttons[1]=1
  web.push(pad);i.poll();i.actions(true);i.drive()
  web.pop();i.poll()
  assert.equal(i.wasDisconnected,true)
  i.clear();i.actions(false)
  i.poll()
  assert.equal(i.wasDisconnected,false)
  key('Enter');key('Enter',false)
  assert.deepEqual(i.actions(false),['confirm'])
  i.clear() // The keyboard opened a submenu while the pad was missing.
  web.push(pad);i.poll()
  assert.deepEqual(i.actions(false),[])
  assert.equal(i.live().throttle,1)
  i.clear();i.poll() // Leaving that submenu still isn't a physical release.
  assert.deepEqual(i.actions(false),[])
  pad.buttons[1]=0;i.poll()
  pad.buttons[1]=1;i.poll()
  assert.deepEqual(i.actions(false),['confirm'])
})

test('a new command on a reconnected pad can navigate immediately',()=>{
  const {inputs:i,web}=fixture()
  const pad=joystick('Switch Pro',0,[0,0])
  pad.buttons[1]=1
  web.push(pad);i.poll();i.actions(true);i.drive()
  web.pop();i.poll();i.clear();i.actions(false)
  pad.buttons[1]=0;pad.buttons[13]=1
  web.push(pad);i.poll()
  assert.deepEqual(i.actions(false),['down'])
  pad.buttons[1]=1;i.poll()
  assert.deepEqual(i.actions(false),['confirm'])
})

test('hotplug during capture establishes a neutral baseline and an unplugged pedal reports once', () => {
  const {inputs:i,native} = fixture()
  i.begin('wheel','brake')
  assert.match(i.hint,/Connect/)
  const pedals = joystick('Pedals',100,[.92])
  native.push(pedals)
  i.poll()
  assert.match(i.hint,/rest/)
  pedals.axes[0] = -.85; i.poll()
  pedals.axes[0] = .92; i.poll()
  assert.equal(i.capture,undefined)
  pedals.axes[0] = -.85; i.poll()
  i.clear(true)
  assert.equal(i.drive().brake,1)
  native.pop(); i.poll()
  assert.equal(i.wasDisconnected,true)
  assert.equal(i.drive().brake,0)
  const replacement = {...pedals,index:107}
  native.push(replacement); i.poll()
  assert.equal(i.wasDisconnected,false)
  assert.equal(i.drive().brake,1)
})

test('Backspace cancels assignment without starting navigation', () => {
  const {inputs:i,key} = fixture()
  i.begin('keyboard','boost')
  key('Backspace')
  assert.equal(i.capture,undefined)
  assert.deepEqual(i.actions(false),[])
  assert.equal(i.bindingLabel('keyboard','boost'),'Shift / Z')
})

test('an item survives a short V tap but is consumed once across high-rate ticks and dropped on pause',()=>{
  const {inputs:i,key,host}=fixture()
  assert.equal(i.driveLabel('item'),'V')
  key('KeyV');key('KeyV',false)
  for(let frame=0;frame<3;frame++){
    i.poll()
    assert.deepEqual(i.actions(true),[])
    assert.equal(i.live().item,true)
  }
  assert.equal(i.drive().item,true)
  assert.equal(i.drive().item,false)
  key('KeyV')
  assert.equal(i.drive().item,true)
  key('KeyV',true,true)
  assert.equal(i.drive().item,false)
  key('KeyV',false);key('KeyV')
  i.actions(false)
  assert.equal(i.drive().item,false)
  i.clear(true)
  key('KeyV',true,true)
  assert.equal(i.drive().item,false)
  key('KeyV',false);key('KeyV')
  host.dispatchEvent(new Event('blur'))
  assert.equal(i.drive().item,false)
})

test('an item rebound to an arrow can navigate a menu without spending the next pickup',()=>{
  const {inputs:i,key}=fixture()
  i.begin('keyboard','item')
  key('ArrowUp');key('ArrowUp',false)
  assert.equal(i.driveLabel('item'),'↑')
  key('ArrowUp')
  assert.deepEqual(i.actions(false),['up'])
  i.clear(true)
  key('ArrowUp',true,true)
  assert.deepEqual(i.actions(true),[])
  assert.equal(i.drive().item,false)
  key('ArrowUp',false);key('ArrowUp')
  assert.deepEqual(i.actions(true),[])
  const drive=i.drive()
  assert.equal(drive.item,true)
  assert.equal(drive.throttle,0)
  assert.equal(i.drive().item,false)
})

test('full pads split item and drift onto shoulders, D-pad shifts only while driving',()=>{
  for(const [id,item,drift] of [['DualSense','L1','R1'],['DualShock 4','L1','R1'],
    ['Switch Pro','L','R'],['Xbox Controller','LB','RB']]){
    const {inputs:i,web}=fixture()
    const pad=joystick(id,0,[0,0])
    web.push(pad)
    const kart=id==='Switch Pro' || id==='DualShock 4'
    pad.buttons[4]=pad.buttons[5]=pad.buttons[kart?1:7]=1
    i.poll()
    assert.equal(i.driveLabel('item'),item)
    assert.equal(i.driveLabel('handbrake'),drift)
    const drive=i.drive()
    assert.equal(drive.item,true)
    assert.equal(drive.handbrake,true)
    assert.equal(drive.throttle,1)
    assert.equal(drive.shiftUp||drive.shiftDown,false)
    assert.deepEqual(i.actions(true),[])
    i.poll()
    assert.equal(i.drive().item,false)
    i.clear(true);i.poll()
    assert.equal(i.drive().item,false)
    pad.buttons.fill(0);i.poll()
    pad.buttons[13]=1;i.poll()
    assert.deepEqual(i.actions(false),['down'])
    assert.equal(i.drive().shiftDown,false)
    pad.buttons.fill(0);i.poll()
    pad.buttons[12]=1;i.poll()
    assert.deepEqual(i.actions(true),[])
    assert.equal(i.drive().shiftUp,true)
    assert.equal(i.drive().shiftUp,false)
    pad.buttons.fill(0);i.poll()
    pad.buttons[4]=1;i.poll()
    i.clear()
    assert.equal(i.handoffHeld,true)
    i.poll()
    assert.equal(i.drive().item,false)
    pad.buttons.fill(0);i.poll()
    assert.equal(i.handoffHeld,false)
    pad.buttons[kart?7:1]=1;i.poll()
    assert.deepEqual(i.actions(true),[])
    assert.equal(i.drive().handbrake,true)
  }
})

for (const id of ['Switch Pro','Joy-Con Grip','DualShock 4']) {
  const sony=id==='DualShock 4'
  test(id+' can switch throttle, drift and item buttons mid-slide without a second item press',()=>{
    const {inputs:i,web}=fixture()
    const pad=joystick(id,0,[0,1,0,0])
    web.push(pad)
    // The driver can accidentally click the stick while aiming a rear throw.
    pad.buttons[1]=pad.buttons[4]=pad.buttons[5]=pad.buttons[10]=1
    i.poll()
    assert.deepEqual(i.actions(true),[])
    assert.deepEqual(i.drive(),{steer:0,throttle:1,brake:0,clutch:0,handbrake:true,boost:false,
      shiftUp:false,shiftDown:false,reset:false,item:true,itemHold:true,itemBack:true})
    assert.deepEqual((['throttle','handbrake','item'] as const).map(a=>i.driveBinding(a,id,true).label),
      sony ? ['Circle / Square','R1 / R2','L1 / L2'] : ['A / Y','R / ZR','L / ZL'])
    pad.buttons[2]=pad.buttons[6]=pad.buttons[7]=1
    i.poll()
    assert.equal(i.drive().item,false)
    pad.buttons[1]=pad.buttons[4]=pad.buttons[5]=0
    i.poll()
    assert.deepEqual(i.drive(),{steer:0,throttle:1,brake:0,clutch:0,handbrake:true,boost:false,
      shiftUp:false,shiftDown:false,reset:false,item:false,itemHold:true})
    pad.buttons[6]=0;i.poll()
    pad.buttons[6]=1;i.poll()
    const shot=i.drive()
    assert.equal(shot.item,true)
    assert.equal(shot.itemBack,true)
    assert.equal(i.drive().item,false)
    pad.buttons.fill(0);i.poll()
    assert.equal(i.live().throttle,0)
    assert.equal(i.live().handbrake,false)
  })

  test(id+' uses the top button for boost, D-pad left to recover once in a race and right click for clutch',()=>{
    const {inputs:i,web}=fixture()
    const pad=joystick(id,0,[0,0])
    web.push(pad);i.poll()
    const idle=i.drive()
    pad.buttons[14]=1;i.poll()
    assert.deepEqual(i.actions(false),['left'])
    assert.deepEqual(i.drive(),idle)
    pad.buttons[14]=0;i.poll()
    for (const [button,expected] of [[3,{boost:true}],[14,{reset:true}],[11,{clutch:1}],[10,{}]] as const){
      pad.buttons[button]=1;i.poll()
      assert.deepEqual(i.actions(true),[])
      assert.deepEqual(i.drive(),{...idle,...expected})
      i.poll()
      assert.deepEqual(i.drive(),{...idle,...expected,reset:false})
      pad.buttons[button]=0;i.poll()
    }
  })

  test(id+' keeps driving presses out of the results menu and accepts a fresh confirm or back',()=>{
    const {inputs:i,web}=fixture()
    const pad=joystick(id,0,[0,0])
    web.push(pad)
    for(const button of [1,2,0]){
      pad.buttons[button]=1;i.poll()
      assert.deepEqual(i.actions(true),[])
      assert.equal(i.navLabel('confirm'),sony?'○':'A')
      assert.equal(i.navLabel('back'),sony?'×':'B')
      assert.equal(i.live().throttle,button===0?0:1)
      assert.equal(i.live().brake,button===0?1:0)
      i.clear();i.poll()
      assert.equal(i.handoffHeld,true)
      assert.deepEqual(i.actions(false),[])
      pad.buttons[button]=0;i.poll()
      assert.equal(i.handoffHeld,false)
      pad.buttons[button]=1;i.poll()
      assert.deepEqual(i.actions(false),button===1?['confirm']:button===0?['back']:[])
      pad.buttons[button]=0;i.poll()
    }
  })
}

test('Nintendo and PlayStation prompts and driving controls follow each pad independently',()=>{
  const {inputs:i,web}=fixture()
  const ps=joystick('DualSense',0,[0,0]), pro=joystick('Switch Pro',1,[0,0])
  web.push(ps,pro)
  ps.buttons[7]=.8;ps.buttons[0]=1
  i.poll()
  assert.equal(i.navLabel('confirm'),'×')
  assert.deepEqual(i.actions(false),['confirm'])
  assert.equal(i.live().throttle,.8)
  assert.equal(i.live().boost,true)
  ps.buttons.fill(0);i.poll()
  pro.buttons[1]=1;i.poll()
  assert.equal(i.navLabel('confirm'),'A')
  assert.deepEqual(i.actions(false),['confirm'])
  assert.equal(i.confirmedPad?.slot,i.devices[1].slot)
  ps.buttons[6]=.75;i.poll()
  assert.equal(i.padValue(i.devices[0],'brake'),.75)
  assert.equal(i.padValue(i.devices[0],'item'),0)
  assert.equal(i.padValue(i.devices[1],'throttle'),1)
  assert.equal(i.padValue(i.devices[1],'handbrake'),0)
  assert.equal(i.driveBinding('throttle','DualSense').label,'R2')
  assert.equal(i.driveBinding('throttle','Switch Pro').label,'A')
})

test('DualShock 4 prompts translate both throttle buttons and match the PS4 legends',()=>{
  const {inputs:i,web}=fixture()
  const pad=joystick('PS4 Controller',0,[0,0])
  web.push(pad)
  pad.buttons[2]=1;i.poll()
  assert.deepEqual((['throttle','brake','boost','handbrake','item','clutch','pause','camera'] as const)
    .map(action=>i.driveLabel(action)),['○','×','△','R1','L1','R3','Options','Share'])
  try {
    setLanguage('is')
    assert.equal(i.bindingLabel('controller','throttle'),'Hringur / Ferningur')
    assert.equal(i.bindingLabel('controller','brake'),'Kross')
    assert.equal(i.bindingLabel('controller','boost'),'Þríhyrningur')
  } finally {setLanguage('en')}
})

test('Icelandic names the direction pad in navigation and gear prompts',()=>{
  const {inputs:i,web}=fixture()
  const pad=joystick('Xbox Wireless Controller',0,[0,0])
  web.push(pad)
  pad.buttons[0]=1;i.poll()
  try {
    setLanguage('is')
    assert.deepEqual((['up','down','left','right'] as const).map(nav=>i.navLabel(nav)),
      ['Stefnuhnappur ↑','Stefnuhnappur ↓','Stefnuhnappur ←','Stefnuhnappur →'])
    assert.equal(i.bindingLabel('controller','shiftUp',true),'Stefnuhnappur ↑')
    assert.equal(i.bindingLabel('controller','shiftDown',true),'Stefnuhnappur ↓')
  } finally {setLanguage('en')}
  assert.equal(i.navLabel('up'),'D-pad ↑')
})

test('a key rebound on an Icelandic keyboard shows the letter printed on it',async()=>{
  const {inputs:i,host}=fixture()
  const press=(code:string,key:string)=>host.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{code,key}))
  try {
    i.begin('keyboard','boost')
    await readKeyboardLayout({keyboard:{getLayoutMap:async()=>new Map([['Semicolon','æ'],['BracketLeft','ð'],
      ['Quote','´'],['KeyW','w'],['Backquote','Dead']])}})
    press('Semicolon','æ')
    assert.equal(i.bindingLabel('keyboard','boost'),'Æ')
    assert.equal(keyName('BracketLeft'),'Ð')
    assert.equal(keyName('KeyW'),'W')
    assert.equal(keyName('Backquote'),'Backquote')
    assert.equal(keyName('ArrowUp'),'↑')
    // Without a layout map, the character the key typed names it instead.
    await readKeyboardLayout({})
    assert.equal(keyName('Semicolon'),'Æ')
    press('Minus','ö')
    assert.equal(keyName('Minus'),'Ö')
    assert.equal(keyName('Slash'),'/')
    assert.equal(keyName('Digit7'),'7')
    press('BracketRight','ß')
    assert.equal(keyName('BracketRight'),'ß')
    // A layout switched while the game was in the background is read on focus.
    Object.assign(host.navigator,{keyboard:{getLayoutMap:async()=>new Map([['Slash','-']])}})
    host.dispatchEvent(new Event('focus'))
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(keyName('Slash'),'-')
  } finally {await readKeyboardLayout({})}
})

test('editing a DualShock 4 with a DualSense and Switch Pro attached only changes the PS4 profile',()=>{
  const {inputs:i,host,web}=fixture()
  const ps4=joystick('DualShock 4',2,[0,0])
  web.push(joystick('DualSense',0,[0,0]),joystick('Switch Pro',1,[0,0]),ps4)
  i.poll()
  i.begin('controller','item')
  ps4.buttons[17]=1;i.poll()
  assert.equal(i.capture,undefined)
  ps4.buttons[17]=0;i.poll()
  i.dispose()
  const restored=new Inputs(host)
  ps4.buttons[17]=1;restored.poll()
  assert.equal(restored.drive().item,true)
  assert.equal(restored.driveBinding('item','DualShock 4').label,'Touchpad')
  assert.equal(restored.driveBinding('item','DualSense').label,'L1')
  assert.equal(restored.driveBinding('item','Switch Pro',true).label,'L / ZL')
  restored.reset('controller')
  assert.equal(restored.driveBinding('item','DualShock 4',true).label,'L1 / L2')
})

test('a pointer edit stays on the displayed pad through adjustment, unbind and restore',()=>{
  const {inputs:i,host,web}=fixture()
  const ps4=joystick('DualShock 4',1,[0,0])
  web.push(joystick('DualSense',0,[0,0]),ps4)
  ps4.buttons[1]=1;i.poll();i.actions(false)
  ps4.buttons[1]=0;i.poll()
  const target=i.controller
  assert.equal(target?.label,'DualShock 4')
  assert.equal(i.bindingLabel('controller','throttle'),'Circle / Square')
  host.dispatchEvent(new Event('pointerdown'))
  host.dispatchEvent(Object.assign(new Event('click'),{detail:1}))
  assert.equal(i.device,'Keyboard')
  i.begin('controller','item',target)
  assert.equal(i.captureCancelLabel,'Options')
  web[0].buttons[2]=1;i.poll()
  assert.ok(i.capture)
  ps4.buttons[17]=1;i.poll()
  assert.equal(i.capture,undefined)
  assert.equal(i.config.controller.item?.index,4)
  assert.equal(i.config.dualshock.item?.index,17)
  host.dispatchEvent(new Event('pointerdown'))
  i.assignments('controller',target).steer!.dead=.24
  i.remove('controller','throttle',target)
  i.dispose()
  const saved=new Inputs(host)
  saved.poll()
  assert.equal(saved.config.controller.throttle?.index,7)
  assert.equal(saved.config.controller.steer?.dead,.1)
  assert.equal(saved.config.dualshock.throttle,undefined)
  assert.equal(saved.config.dualshock.steer?.dead,.24)
  saved.remove('controller','boost',saved.devices[0])
  saved.reset('controller',saved.devices[1])
  const restored=new Inputs(host)
  assert.equal(restored.config.dualshock.throttle?.index,1)
  assert.equal(restored.config.dualshock.steer?.dead,.1)
  assert.equal(restored.config.controller.boost,undefined)
})

test('a second identical PS4 controller uses Circle and can take the driver seat',()=>{
  const {inputs:i,web}=fixture()
  const second=joystick('DualShock 4',1,[0,0])
  web.push(joystick('DualShock 4',0,[0,0]),second)
  second.buttons[1]=1;i.poll()
  assert.equal(i.device,'DualShock 4#2')
  assert.deepEqual(i.actions(false),['confirm'])
  assert.equal(i.confirmedPad?.slot,i.devices[1].slot)
  assert.equal(i.padValue(i.devices[0],'throttle'),0)
  assert.equal(i.padValue(i.devices[1],'throttle'),1)
})

for(const id of ['Switch Pro','DualShock 4']) test(id+' moving either alias preserves the other button across reload',()=>{
  for(const [action,first,second] of [['throttle',1,2],['item',4,6],['handbrake',5,7]] as const){
    for(const button of [first,second]){
      const {inputs:i,host,web}=fixture()
      const pad=joystick(id,0,[0,0])
      web.push(pad);i.poll()
      i.begin('controller','boost')
      pad.buttons[button]=1;i.poll()
      assert.equal(i.capture,undefined)
      i.dispose()
      const restored=new Inputs(host)
      restored.poll()
      assert.equal(restored.drive().boost,true)
      assert.equal(restored.drivingHeld(action),false)
      pad.buttons[button]=0
      pad.buttons[button===first?second:first]=1
      restored.poll()
      assert.equal(restored.drive().boost,false)
      assert.equal(restored.drivingHeld(action),true)
    }
  }
})

test('reassigning either drift button preserves the other and does not fire two actions',()=>{
  for(const button of [1,5]){
    const {inputs:i,web}=fixture()
    const pad=joystick('Xbox Controller',0,[0,0])
    web.push(pad);i.poll()
    if(button===1){
      i.begin('controller','back')
      pad.buttons[10]=1;i.poll()
      pad.buttons.fill(0);i.poll()
    }
    i.begin('controller','item')
    pad.buttons[button]=1;i.poll()
    assert.equal(i.capture,undefined)
    assert.equal(i.drive().item,false)
    pad.buttons.fill(0);i.poll()
    pad.buttons[button]=1;i.poll()
    assert.equal(i.drive().item,true)
    assert.equal(i.drive().handbrake,false)
    pad.buttons.fill(0);i.poll()
    pad.buttons[button===5?1:5]=1;i.poll()
    assert.equal(i.drive().item,false)
    assert.equal(i.drive().handbrake,true)
  }
})

// Recreate the shared full-pad and sideways defaults that preceded the
// Nintendo profile, including the original horizontal SL/SR pedals.
function legacyControls(input:Inputs) {
  const old=JSON.parse(JSON.stringify(input.config))
  delete old.nintendo
  delete old.dualshock
  for(const [action,index] of Object.entries({confirm:0,back:1,boost:0,handbrake:1,item:2,brake:6,throttle:7}))
    old.solo[action].index=index
  return old
}

test('restoring kart defaults with legacy Confirm held waits for a fresh Back press',()=>{
  for(const id of ['Switch Pro','DualShock 4']){
    const {inputs:i,host,memory,web}=fixture()
    const old=legacyControls(i)
    delete old.controller.item
    memory.set('sandur.controls.v1',JSON.stringify(old))
    const pad=joystick(id,0,[0,0])
    web.push(pad)
    const restored=new Inputs(host)
    pad.buttons[0]=1;restored.poll()
    assert.deepEqual(restored.actions(false),['confirm'])
    // The shoreline reads every hand for itself, and the button that is still down means Back from here on.
    assert.deepEqual(restored.hands().at(-1)!.held,['confirm'])
    restored.reset('controller')
    for(let n=0;n<3;n++) {
      restored.poll()
      assert.deepEqual(restored.actions(false),[])
      assert.deepEqual(restored.hands().at(-1)!.held,[],id+' still holds the button that chose')
    }
    pad.buttons[0]=0;restored.poll();restored.hands()
    pad.buttons[0]=1;restored.poll()
    assert.deepEqual(restored.actions(false),['back'])
    assert.deepEqual(restored.hands().at(-1)!.held,['back'])
  }
})

test('restoring a layout that two controllers share mutes the one that chose it, whoever it was asked for',()=>{
  for(const [id,chooses] of [['Switch Pro',1],['Switch Pro',0],['DualShock 4',1]] as const) {
    const {inputs:i,host,memory,web}=fixture(), old=legacyControls(i)
    delete old.controller.item
    memory.set('sandur.controls.v1',JSON.stringify(old))
    const pads=[joystick(id,0,[0,0]),joystick(id,1,[0,0])]
    web.push(...pads)
    const restored=new Inputs(host), held=()=>{restored.poll();return restored.hands().slice(-2)[chooses].held}
    assert.deepEqual(held(),[])
    pads[chooses].buttons[0]=1
    assert.deepEqual(held(),['confirm'])
    restored.reset('controller',restored.devices[0])
    for(let n=0;n<3;n++) assert.deepEqual(held(),[],id+' '+chooses)
    pads[chooses].buttons[0]=0;held();pads[chooses].buttons[0]=1
    assert.deepEqual(held(),['back'])
  }
})

test('adding a PS4 profile to a save with Nintendo remaps keeps those settings separate',()=>{
  const {inputs:i,host,memory}=fixture()
  const old=JSON.parse(JSON.stringify(i.config))
  delete old.dualshock
  delete old.nintendo.item
  memory.set('sandur.controls.v1',JSON.stringify(old))
  const upgraded=new Inputs(host)
  assert.deepEqual(upgraded.config.dualshock,i.config.dualshock)
  assert.deepEqual(upgraded.config.nintendo,old.nintendo)
  delete old.controller.boost
  memory.set('sandur.controls.v1',JSON.stringify(old))
  const customized=new Inputs(host)
  assert.deepEqual(customized.config.dualshock,old.controller)
  assert.deepEqual(customized.config.nintendo,old.nintendo)
})

test('legacy layouts upgrade separately and retain custom bindings and deliberate removals',()=>{
  for(const edited of ['none','controller','solo']){
    const {inputs:i,host,memory,web}=fixture()
    const old=legacyControls(i)
    old.keyboard.KeyJ='item'
    old.rumble=false
    if(edited!=='none'){
      old[edited].boost.index=3
      delete old[edited].reset
    }
    memory.set('sandur.controls.v1',JSON.stringify(old))
    const upgraded=new Inputs(host)
    assert.deepEqual(upgraded.config.controller,old.controller)
    assert.deepEqual(upgraded.config.nintendo,edited==='controller'?old.controller:i.config.nintendo)
    assert.deepEqual(upgraded.config.dualshock,edited==='controller'?old.controller:i.config.dualshock)
    assert.deepEqual(upgraded.config.solo,edited==='solo'?old.solo:i.config.solo)
    web.push(joystick('Switch Pro',0,[0,0]))
    upgraded.poll()
    upgraded.remove('controller','item')
    assert.deepEqual(upgraded.config.controller,old.controller)
    upgraded.dispose()
    const restored=new Inputs(host)
    restored.poll()
    assert.equal(restored.bindingLabel('controller','item'),'')
    assert.equal(restored.config.keyboard.KeyJ,'item')
    assert.equal(restored.config.rumble,false)
    restored.reset('controller')
    assert.deepEqual(restored.config.nintendo,i.config.nintendo)
    assert.deepEqual(restored.config.dualshock,edited==='controller'?old.controller:i.config.dualshock)
    assert.deepEqual(restored.config.controller,old.controller)
    assert.deepEqual(restored.config.solo,edited==='solo'?old.solo:i.config.solo)
  }
})

test('item upgrades avoid custom controls and preserve a deliberate unbind',()=>{
  const {inputs:i,host,memory}=fixture()
  const old=legacyControls(i)
  delete old.itemBindings
  delete old.rearAimBindings
  delete old.keyboard.KeyB
  delete old.controller.itemBack
  delete old.solo.itemBack
  delete old.keyboard.KeyV
  delete old.controller.item
  old.controller.shiftUp.index=5
  old.controller.shiftDown.index=4
  old.controller.handbrake.index=1
  delete old.controller.handbrake.alternate
  old.solo.clutch=old.solo.item
  delete old.solo.item
  memory.set('sandur.controls.v1',JSON.stringify(old))
  const stock=new Inputs(host)
  assert.equal(stock.driveLabel('itemBack'),'B')
  assert.equal(stock.config.controller.itemBack?.index,1)
  assert.equal(stock.config.solo.itemBack?.index,1)
  assert.equal(stock.config.controller.item?.index,4)
  assert.equal(stock.config.controller.shiftDown?.index,13)
  assert.equal(stock.config.controller.shiftUp?.index,12)
  assert.equal(stock.config.solo.item?.index,6)
  assert.deepEqual(stock.config.nintendo,i.config.nintendo)
  assert.deepEqual(stock.config.dualshock,i.config.dualshock)
  assert.deepEqual(stock.config.solo,i.config.solo)
  assert.equal(stock.config.solo.clutch,undefined)
  stock.remove('controller','item')
  stock.remove('keyboard','item')
  const unbound=new Inputs(host)
  assert.equal(unbound.config.controller.item,undefined)
  assert.equal(unbound.driveLabel('item'),'')
  old.keyboard.KeyV='camera'
  old.controller.boost.index=4
  old.controller.shiftDown.index=0
  old.solo.clutch.index=4
  old.solo.shiftDown.index=2
  memory.set('sandur.controls.v1',JSON.stringify(old))
  const custom=new Inputs(host)
  assert.equal(custom.config.keyboard.KeyV,'camera')
  assert.equal(custom.driveLabel('item'),'B')
  assert.equal(custom.driveLabel('itemBack'),'G')
  assert.equal(custom.config.controller.boost?.index,4)
  assert.equal(custom.config.controller.shiftDown?.index,0)
  assert.equal(custom.config.controller.item?.index,10)
  assert.equal(custom.config.solo.shiftDown?.index,2)
  assert.equal(custom.config.solo.clutch?.index,4)
  assert.equal(custom.config.solo.item,undefined)
})

test('rear aim is sampled at the first item press and does not change the other driving controls',()=>{
  const {inputs:i,key,host}=fixture()
  key('KeyW');key('KeyB')
  assert.equal(i.drivingHeld('itemBack'),true)
  assert.equal(i.drive().item,false)
  key('KeyV');key('KeyV',false);key('KeyB',false)
  assert.equal(i.drivingHeld('itemBack'),false)
  key('KeyV');key('KeyV',false)
  i.poll();i.poll()
  assert.deepEqual(i.actions(true),[])
  assert.deepEqual(i.drive(),{
    steer:0, throttle:1, brake:0, clutch:0, boost:false, handbrake:false,
    shiftUp:false, shiftDown:false, reset:false, item:true, itemBack:true,
  })
  assert.ok(!i.drive().itemBack)
  key('KeyV');key('KeyB')
  const forward=i.drive()
  assert.equal(forward.item,true)
  assert.ok(!forward.itemBack)
  key('KeyV',true,true)
  assert.equal(i.drive().item,false)
  for(const clear of [()=>i.actions(false),()=>i.clear(true),()=>host.dispatchEvent(new Event('blur'))]) {
    key('KeyV',false);key('KeyB');key('KeyV')
    assert.equal(i.live().itemBack,true)
    clear()
    const cleared=i.drive()
    assert.ok(!cleared.item && !cleared.itemBack)
  }
})

test('rear aim respects remapped item and modifier keys and deliberate removal on reload',()=>{
  const {inputs:i,key,host}=fixture()
  i.begin('keyboard','itemBack');key('KeyM');key('KeyM',false)
  i.begin('keyboard','item');key('ArrowDown');key('ArrowDown',false)
  i.dispose()
  const j=new Inputs(host)
  assert.equal(j.driveLabel('itemBack'),'M')
  assert.equal(j.driveLabel('item'),'↓')
  key('KeyM');key('ArrowDown')
  const shot=j.drive()
  assert.equal(shot.itemBack,true)
  assert.equal(shot.brake,0)
  assert.deepEqual(j.actions(true),[])
  key('ArrowDown',false);key('KeyM',false)
  j.remove('keyboard','itemBack')
  j.dispose()
  const k=new Inputs(host)
  assert.equal(k.driveLabel('itemBack'),'')
  k.reset('keyboard')
  assert.equal(k.driveLabel('itemBack'),'B')
})

test('pads and both sideways rails can aim and use together without shifting, braking or changing camera',()=>{
  for(const id of ['DualShock 4','DualSense','Nintendo Switch Pro Controller','Joy-Con Pair','Joy-Con L','Joy-Con R','split grip']) {
    const {inputs:i,web}=fixture()
    const split=id==='split grip', solo=id==='Joy-Con L'||id==='Joy-Con R'
    const pad=joystick(split?'Joy-Con L':id,0,[0,0,0,0])
    web.push(pad)
    if(split) web.push(joystick('Joy-Con R',1,[0,0]))
    const y=split?0:1, item=split?8:4
    pad.axes[y]=.5
    pad.buttons[item]=1
    i.poll()
    assert.equal(i.driveLabel('itemBack'),solo?'Stick ↓':'LS ↓',id)
    assert.equal(i.driveBinding('itemBack',i.device,true).label,solo?'Stick ↓':'Left stick ↓')
    try {
      setLanguage('is')
      assert.equal(i.driveBinding('itemBack',i.device,true).label,solo?'Pinni ↓':'Vinstri pinni ↓')
    } finally {setLanguage('en')}
    const forward=i.drive()
    assert.ok(forward.item && !forward.itemBack,id)
    pad.buttons[item]=0;i.poll()
    pad.axes[y]=.9
    pad.buttons[item]=1
    i.poll()
    assert.equal(i.drivingHeld('itemBack'),true)
    pad.axes[y]=.5;i.poll()
    assert.equal(i.drivingHeld('itemBack'),true)
    pad.axes[y]=0;i.poll()
    assert.equal(i.drivingHeld('itemBack'),false)
    assert.deepEqual(i.actions(true),[],id)
    assert.deepEqual(i.drive(),{
      steer:0, throttle:0, brake:0, clutch:0, boost:false, handbrake:false,
      shiftUp:false, shiftDown:false, reset:false, item:true,itemHold:true, itemBack:true,
      ...(solo ? {itemAuto:true} : {}),
    },id)
    assert.equal(i.drive().item,false)
    pad.axes[y]=1;i.poll()
    assert.equal(i.drive().item,false)
  }
})

test('rear aim upgrades leave occupied axes and keys alone, and an explicit pad remap survives reload',()=>{
  const {inputs:i,key,host,memory,web}=fixture()
  i.save();i.dispose()
  const old=JSON.parse(memory.get('sandur.controls.v1')!)
  delete old.rearAimBindings
  delete old.controller.itemBack
  delete old.solo.itemBack
  old.keyboard.KeyB='boost'
  old.controller.throttle={...old.controller.steer,index:1}
  memory.set('sandur.controls.v1',JSON.stringify(old))
  const pad=joystick('DualSense',0,[0,1,0,0])
  web.push(pad)
  const j=new Inputs(host)
  j.poll()
  assert.deepEqual(j.driveBinding('itemBack'),{profile:'keyboard',label:'G'})
  assert.equal(j.drive().throttle,1)
  assert.equal(j.drivingHeld('itemBack'),false)
  key('KeyB')
  assert.equal(j.drive().boost,true)
  key('KeyB',false)
  j.begin('controller','itemBack')
  pad.axes[3]=-1;j.poll()
  pad.axes[3]=0;j.poll()
  assert.equal(j.capture,undefined)
  j.dispose()
  const k=new Inputs(host)
  pad.axes[3]=-1;pad.buttons[4]=1;k.poll()
  assert.equal(k.driveLabel('itemBack'),'RS ↑')
  assert.equal(k.drive().itemBack,true)
  k.remove('controller','itemBack');k.dispose()
  assert.equal(new Inputs(host).config.controller.itemBack,undefined)
})

test('a wheel can bind item independently, reconnect and fall back to the keyboard when missing',()=>{
  const {inputs:i,host,native,key}=fixture()
  const wheel=joystick('Rim',100,[0])
  const pedals=joystick('Pedals',101,[0])
  native.push(wheel,pedals);i.poll()
  i.begin('wheel','throttle')
  pedals.axes[0]=1;i.poll()
  pedals.axes[0]=0;i.poll()
  i.begin('wheel','item')
  wheel.buttons[7]=1;i.poll()
  assert.equal(i.drive().item,false)
  wheel.buttons.fill(0);i.poll()
  i.dispose()
  const j=new Inputs(host)
  pedals.axes[0]=1
  wheel.buttons[7]=1;j.poll()
  assert.equal(j.driveLabel('item'),'Btn 8')
  assert.deepEqual(j.driveBinding('itemBack'),{profile:'keyboard',label:'B'})
  assert.equal(j.drive().item,true)
  j.poll()
  assert.equal(j.drive().item,false)
  native.shift();j.poll()
  assert.equal(j.wasDisconnected,true)
  assert.equal(j.driveLabel('item'),'V')
  wheel.index=102
  wheel.buttons.fill(0)
  native.push(wheel);j.poll()
  key('KeyB');wheel.buttons[7]=1;j.poll()
  assert.equal(j.drive().itemBack,true)
  key('KeyB',false);wheel.buttons.fill(0);j.poll()
  j.begin('wheel','itemBack')
  wheel.buttons[8]=1;j.poll()
  wheel.buttons.fill(0);j.poll()
  wheel.buttons[7]=wheel.buttons[8]=1;j.poll()
  assert.equal(j.driveLabel('itemBack'),'Btn 9')
  assert.equal(j.drive().itemBack,true)
})

test('training follows the actual driving profile through Escape, steering remaps and deliberately unassigned keys',()=>{
  const {inputs:i,key,web}=fixture()
  assert.equal(i.driveLabel('steer',-1),'A')
  assert.equal(i.driveLabel('steer',1),'D')
  assert.equal(i.driveLabel('steer'),'A / D')
  i.begin('keyboard','left');key('KeyJ');key('KeyJ',false)
  assert.equal(i.driveLabel('steer',-1),'J')
  key('KeyJ')
  assert.equal(i.drivingHeld('steer'),true)
  key('KeyJ',false)
  i.remove('keyboard','pause')
  assert.equal(i.driveLabel('pause'),'Esc')
  i.remove('keyboard','item')
  assert.equal(i.driveLabel('item'),'')
  const pad=joystick('DualSense',0,[0,0,0,0])
  web.push(pad)
  pad.buttons[7]=1;i.poll();i.drive()
  assert.equal(i.driveProfile,'controller')
  assert.equal(i.driveLabel('throttle'),'R2')
  assert.equal(i.driveLabel('steer',-1),'Left stick ←')
  i.config.controller.steer!.index=3
  i.config.controller.steer!.inverted=true
  assert.equal(i.driveLabel('steer',1),'Right stick ↑')
  assert.equal(i.driveLabel('steer',-1),'Right stick ↓')
  pad.buttons.fill(0);i.poll();key('Escape');i.poll();i.clear()
  assert.equal(i.driveProfile,'keyboard')
  assert.equal(i.lastDriveDevice,'DualSense')
  assert.equal(i.driveBinding('throttle',i.lastDriveDevice,true).label,'R2')
  web.pop();i.poll()
  assert.deepEqual(i.driveBinding('throttle',i.lastDriveDevice),{profile:'keyboard',label:'W'})
})

test('training identifies Switch and PlayStation legends including anonymized USB names and custom buttons',()=>{
  for(const [id,model,boost,camera,extra] of [
    ['Wireless Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)','Switch Pro','X','−','Capture'],
    ['Nintendo Switch Pro Controller','Switch Pro','X','−','Capture'],
    ['PS4 Controller','DualShock 4','△','Share','Touchpad'],
    ['PlayStation 5 Controller','DualSense','×','Create','Touchpad'],
    ['Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0df2)','DualSense','×','Create','Touchpad'],
  ]){
    const {inputs:i,web}=fixture()
    const pad=joystick(id,0,[0,0,0,0])
    web.push(pad)
    pad.buttons[7]=1;i.poll()
    assert.equal(i.device,model)
    assert.equal(i.driveLabel('boost'),boost)
    assert.equal(i.driveLabel('camera'),camera)
    assert.equal(i.driveLabel('reset'),model==='DualSense'?'△':'D-pad ←')
    pad.buttons.fill(0);i.poll()
    i.begin('controller','item');pad.buttons[17]=1;i.poll()
    assert.equal(i.driveLabel('item'),extra)
    pad.buttons[17]=0;i.poll();pad.buttons[17]=1;i.poll()
    assert.equal(i.drivingHeld('item'),true)
    i.actions(false)
    assert.equal(i.drive().item,false)
    assert.equal(i.drivingHeld('item'),true)
    pad.buttons.length=16;i.poll()
    assert.deepEqual(i.driveBinding('item'),{profile:'keyboard',label:'V'})
  }
})

test('adaptive training labels track sideways rail buttons and the upright grip layout',()=>{
  const {inputs:i,web}=fixture()
  const left=joystick('Joy-Con L',0,[0,0]),right=joystick('Joy-Con R',1,[0,0])
  web.push(left);left.buttons[5]=1;i.poll()
  assert.deepEqual((['throttle','brake','pause','item','boost'] as const).map(a=>i.driveLabel(a)),['Right','Bottom','−','SL','Left'])
  assert.deepEqual(i.driveBinding('clutch'),{profile:'keyboard',label:'X'})
  web.push(right);right.buttons[7]=1;i.poll()
  assert.equal(i.device,'Joy-Con Grip')
  assert.equal(i.driveLabel('throttle'),'A')
  assert.equal(i.driveLabel('brake'),'B')
  assert.equal(i.driveLabel('item'),'L')
  web.shift();right.buttons[5]=1;i.poll()
  assert.equal(i.device,'Joy-Con R')
  assert.equal(i.driveLabel('pause'),'+')
  assert.equal(i.driveLabel('item'),'SL')
  assert.equal(i.driveLabel('handbrake'),'SR')
  assert.equal(i.driveLabel('boost'),'B')
})

test('browser promotion preserves the SDL seat, suppresses duplicate commands and never erases an independent controller',()=>{
  const {inputs:i,web,native}=fixture()
  const one={...joystick('DualSense',100,[0,0,0,0]),standard:true}
  const two={...joystick('DualSense',101,[0,0,0,0]),standard:true}
  native.push(one,two)
  one.buttons[7]=1;i.poll()
  assert.equal(i.driveLabel('throttle'),'R2')
  assert.equal(i.drive().throttle,1)
  const first=i.devices[0]
  const chrome=joystick('PS5 Controller',0,[0,0,0,0])
  chrome.buttons[7]=1
  web.push(chrome,{...joystick('DualSense',1,[]),mapping:''})
  i.poll()
  assert.equal(i.devices.length,2)
  assert.equal(i.devices[0].key,first.key)
  assert.equal(i.devices[0].slot,first.slot)
  assert.equal(i.wasDisconnected,false)
  assert.equal(i.devices[1].label,'DualSense#2')
  two.buttons[4]=1;i.poll()
  assert.equal(i.drive().item,true)
  web.length=0;i.poll()
  assert.equal(i.wasDisconnected,false)
  assert.equal(i.drive().item,false)
})

test('existing raw assignments take precedence over newly available SDL standard indices',()=>{
  const {inputs:i,native}=fixture()
  const raw=joystick('Switch Pro',100,[0])
  native.push(raw);i.poll()
  i.begin('wheel','throttle');raw.axes[0]=1;i.poll();raw.axes[0]=0;i.poll()
  assert.ok(i.config.wheel.throttle)
  const mapped={...joystick('Switch Pro',100,[0,0,0,0]),standard:true,raw}
  native.splice(0,1,mapped)
  raw.axes[0]=1;i.poll()
  assert.equal(i.driveProfile,'wheel')
  assert.equal(i.driveLabel('throttle'),'Axis 1')
  assert.equal(i.drive().throttle,1)
  assert.deepEqual(i.driveBinding('item'),{profile:'keyboard',label:'V'})
})

test('a frozen browser copy of a Bluetooth DualSense never overrides live SDL input',()=>{
  const {inputs:i,web,native}=fixture()
  // SDL switched the pad to its enhanced report, so Chromium's values stopped.
  const sdl={...joystick('DualSense',100,[-1,0,0,0]),standard:true}
  const chrome={...joystick('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',0,[0,0,0,0]),timestamp:5}
  sdl.buttons[7]=1
  native.push(sdl);web.push(chrome)
  i.poll()
  assert.equal(i.devices.length,1)
  assert.equal(i.drive().throttle,1)
  assert.equal(i.live().steer,-1)
  // Without SDL, a browser copy that stopped while SDL drove reads as at rest,
  // whatever it last held.
  native.length=0
  chrome.buttons[7]=.5;chrome.axes[0]=1
  i.poll()
  assert.equal(i.devices.length,1)
  assert.equal(i.drive().throttle,0)
  assert.equal(i.live().steer,0)
  // A newer browser sample drives again.
  chrome.timestamp=6
  i.poll()
  assert.equal(i.drive().throttle,.5)
  assert.equal(i.live().steer,1)
})

test('a lone Switch Pro Controller drives from the browser values while keeping its SDL seat',()=>{
  const {inputs:i,web,native}=fixture()
  // SDL may still be on the simple report, whose stick range starts at half travel.
  const sdl={...joystick('Switch Pro',100,[-1,0,0,0]),standard:true}
  const chrome={...joystick('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)',0,[-.5,0,0,0]),timestamp:5}
  native.push(sdl);web.push(chrome)
  i.poll()
  assert.equal(i.devices.length,1)
  assert.equal(i.devices[0].slot,'sdl:100')
  assert.ok(i.live().steer>-1 && i.live().steer<0)
  // The Switch Pro copy is never treated as stopped.
  native.length=0
  chrome.axes[0]=.5
  i.poll()
  assert.ok(i.live().steer>0)
})

test('a lone mapped pad keeps its seat as SDL and Web wake, remap, and disconnect in either order',()=>{
  for(const first of ['native','web']) {
    const {inputs:i,web,native}=fixture()
    const sdl={...joystick('DualSense',100,[0,0,0,0]),standard:true}
    const chrome=joystick('PS5 Controller',0,[0,0,0,0])
    chrome.buttons[7]=.8;sdl.buttons[7]=.7
    if(first==='native')native.push(sdl)
    else web.push(chrome)
    i.poll()
    const {slot,key}=i.devices[0]
    if(first==='native')web.push(chrome)
    else native.push(sdl)
    i.poll()
    assert.equal(i.devices.length,1)
    // SDL's live values win. The browser pad stays attached for vibration.
    assert.equal(i.drive().throttle,.7)
    assert.ok(i.devices[0].gamepad)
    i.begin('controller','item')
    chrome.buttons[2]=sdl.buttons[2]=1;i.poll();chrome.buttons[2]=sdl.buttons[2]=0;i.poll()
    assert.equal(i.driveLabel('item'),'□')
    if(first==='native')native.pop()
    else web.pop()
    i.poll();i.poll()
    assert.equal(i.wasDisconnected,false)
    assert.equal(i.devices[0].key,key)
    assert.equal(i.devices[0].slot,slot)
    assert.equal(i.driveLabel('item'),'□')
    native.length=web.length=0;i.poll()
    assert.equal(i.wasDisconnected,true)
    assert.equal(i.driveLabel('item'),'V')
  }
})

test('standard-mapping wheel adapters still drive and cannot become rumble targets',()=>{
  const {inputs:i,web,key}=fixture()
  const wheel=joystick('PS4 Steering Wheel',0,[.75,1,0,0])
  web.push(wheel)
  i.poll()
  assert.equal(i.devices.length,1)
  assert.equal(i.devices[0].gamepad,undefined)
  wheel.buttons[7]=.9;i.poll()
  assert.equal(i.live().throttle,.9)
  assert.equal(i.live().handbrake,false)
  assert.ok(i.drive().steer>.6)
  assert.equal(i.drivingHeld('itemBack'),false)
  assert.deepEqual(i.driveBinding('itemBack'),{profile:'keyboard',label:'B'})
  key('KeyB');wheel.buttons[4]=1;i.poll()
  assert.equal(i.drive().itemBack,true)
})

test('story pulses reach only the driving pad, through SDL or the browser, and respect every off switch',()=>{
  const played:{pad:string,effect:GamepadEffectParameters}[]=[], requests:unknown[][]=[]
  const browserPad=(id:string,index:number)=>{
    const buttons=Array.from({length:16},()=>({value:0,pressed:false,touched:false}))
    const vibrationActuator={
      async playEffect(_:string,effect:GamepadEffectParameters){played.push({pad:id,effect});return 'complete'},
      async reset(){return 'complete'},
    }
    return {id,index,buttons,axes:[0,0,0,0],mapping:'standard',connected:true,vibrationActuator,timestamp:0} as unknown as Gamepad
  }
  const driver=browserPad('Switch Pro',0), spare=browserPad('Xbox Wireless Controller',1)
  const pads=[driver,spare], native:{id:string,index:number,axes:number[],buttons:number[],standard:boolean,rumble?:boolean}[]=[]
  const reduced={matches:false}
  const host=Object.assign(new EventTarget(),{
    sandur:{getJoysticks:()=>native,rumble:(...args:unknown[])=>{requests.push(args)}},
    navigator:{getGamepads:()=>pads},matchMedia:()=>reduced,
    localStorage:{getItem:()=>null,setItem:()=>{}},
  }) as unknown as Window
  const i=new Inputs(host)
  const chapter={story:{streak:0,interact:false,game:undefined},run:{impact:0}}
  const controls={...i.drive(),reset:false}
  const goal=(motion=true)=>{
    chapter.story.streak=0
    i.storyFeedback(chapter,controls,motion)
    chapter.story.streak=1
    i.storyFeedback(chapter,controls,motion)
  }
  const press=(pad:Gamepad)=>{
    (pad.buttons[7] as {value:number}).value=1;i.poll()
    ;(pad.buttons[7] as {value:number}).value=0;i.poll()
  }
  const key=(code:string)=>host.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{code,repeat:false}))

  // The keyboard drives: nothing, although a pad is plugged in.
  i.poll()
  key('KeyW');i.poll()
  assert.equal(i.device,'Keyboard')
  goal()
  assert.equal(played.length,0)
  host.dispatchEvent(Object.assign(new Event('keyup'),{code:'KeyW'}))

  press(driver)
  assert.equal(i.device,'Switch Pro')
  goal()
  assert.equal(played.length,1)
  assert.equal(played[0].pad,'Switch Pro')
  // Motion off, reduced motion and vibration off each silence it.
  goal(false)
  reduced.matches=true;goal();reduced.matches=false
  i.toggleRumble();goal();i.toggleRumble()
  assert.equal(played.length,1)
  // A Kvitta from the recover edge, then a goal; the idle pad never pulses.
  i.storyFeedback(chapter,controls,true)
  controls.reset=true;i.storyFeedback(chapter,controls,true);controls.reset=false
  assert.equal(played.length,2)
  goal()
  assert.equal(played.length,3)
  assert.deepEqual(played.map(p=>p.pad),['Switch Pro','Switch Pro','Switch Pro'])
  // A menu press makes the spare pad current without seating it as a driver.
  ;(spare.buttons[9] as {value:number}).value=1;i.poll()
  assert.equal(i.device,'Xbox')
  goal()
  assert.equal(played.length,3)
  i.dispose()

  // A native pad Chromium cannot vibrate goes through SDL.
  pads.length=0
  const sdl=new Inputs(host)
  const sense={id:'DualSense',index:100,axes:[0,0,0,0],buttons:Array(18).fill(0),standard:true,rumble:true}
  native.push(sense)
  sense.buttons[7]=1;sdl.poll()
  chapter.story.interact=true
  sdl.storyFeedback(chapter,controls,true)
  assert.equal(requests.length,0)
  chapter.story.streak=2
  sdl.storyFeedback(chapter,controls,true)
  assert.equal(requests.length,1)
  const [index,effect]=requests[0] as [number,{low:number,high:number,ms:number}]
  assert.equal(index,100)
  assert.ok(effect.ms>100 && effect.low>.2,'a handoff thunk')
  sdl.storyFeedback(chapter,controls,false)
  assert.deepEqual(requests.at(-1),[100,{low:0,high:0,ms:0}])
  sdl.dispose()
})

test('story pulses survive a second pad tapping while the driver holds the pedal',async()=>{
  const played:string[]=[]
  const make=(index:number)=>{
    const buttons=Array.from({length:16},()=>({value:0,pressed:false,touched:false}))
    return {id:'Xbox Wireless Controller',index,buttons,axes:[0,0,0,0],mapping:'standard',connected:true,timestamp:0,
      vibrationActuator:{async playEffect(){played.push('pad'+index);return 'complete'},async reset(){return 'complete'}}} as unknown as Gamepad
  }
  const pads=[make(0),make(1)]
  const host=Object.assign(new EventTarget(),{navigator:{getGamepads:()=>pads}}) as unknown as Window
  const i=new Inputs(host)
  const chapter={story:{streak:0,interact:false,game:undefined},run:{impact:0}}
  const controls={...i.drive(),reset:false}
  ;(pads[0].buttons[7] as {value:number}).value=1
  i.poll()
  i.storyFeedback(chapter,controls,true)
  for(let n=1;n<=6;n++) {
    ;(pads[1].buttons[4] as {value:number}).value=n%2
    i.poll()
    chapter.story.streak=n
    i.storyFeedback(chapter,controls,true)
    await new Promise(done=>setTimeout(done,100))
  }
  assert.equal(played.length,6)
  i.dispose()
})

test('with two seats the driver feels the vehicle and a press reaches the pad that made it',async()=>{
  const played:{pad:number,duration:number}[]=[]
  const make=(index:number)=>{
    const buttons=Array.from({length:16},()=>({value:0,pressed:false,touched:false}))
    return {id:'Xbox Wireless Controller',index,buttons,axes:[0,0,0,0],mapping:'standard',connected:true,timestamp:0,
      vibrationActuator:{async playEffect(_:string,p:GamepadEffectParameters){played.push({pad:index,duration:p.duration!});return 'complete'},
        async reset(){return 'complete'}}} as unknown as Gamepad
  }
  const pads=[make(0),make(1)]
  const host=Object.assign(new EventTarget(),{navigator:{getGamepads:()=>pads}}) as unknown as Window
  const i=new Inputs(host)
  i.poll()
  // Like the crew's seats, read the pads afresh on every frame.
  let keyboardHelper=false
  const crew={get seatPads() {
    const [first,second]=i.devices
    return {driver:second,helper:keyboardHelper?undefined:first}
  }}
  const chapter={story:{streak:0,interact:false,game:undefined as undefined|{play:{score:number}}},run:{impact:0}}
  const controls={...i.drive(),reset:false}
  const press=(index:number,button:number,value:number)=>{(pads[index].buttons[button] as {value:number}).value=value;i.poll()}
  const wait=()=>new Promise(done=>setTimeout(done,150))
  // The helper's pad is the last one used, yet the goal is the driver's.
  press(0,4,1)
  i.storyFeedback(chapter,controls,true,crew)
  chapter.story.streak=1
  i.storyFeedback(chapter,controls,true,crew)
  assert.deepEqual(played.map(p=>p.pad),[1])
  press(0,4,0)
  await wait()
  // Kvitta on the helper's pad reaches only that pad.
  press(0,3,1)
  i.storyFeedback(chapter,{...controls,reset:true},true,crew)
  press(0,3,0)
  i.storyFeedback(chapter,controls,true,crew)
  assert.deepEqual(played.at(-1),{pad:0,duration:40})
  await wait()
  // A page hit from the driver's pedal, then from the helper's tool.
  chapter.story.game={play:{score:0}}
  i.storyFeedback(chapter,controls,true,crew)
  press(1,7,1)
  chapter.story.game.play.score=1
  i.storyFeedback(chapter,controls,true,crew)
  press(1,7,0)
  assert.deepEqual(played.at(-1),{pad:1,duration:30})
  press(0,4,1)
  chapter.story.game.play.score=2
  i.storyFeedback(chapter,controls,true,crew)
  press(0,4,0)
  assert.deepEqual(played.at(-1),{pad:0,duration:30})
  assert.equal(played.length,4)
  // A keyboard helper's Kvitta reaches no pad; the driver still feels a bump.
  await wait()
  keyboardHelper=true
  i.storyFeedback(chapter,{...controls,reset:true},true,crew)
  i.storyFeedback(chapter,controls,true,crew)
  chapter.run.impact=.5
  i.storyFeedback(chapter,controls,true,crew)
  assert.deepEqual(played.slice(4).map(p=>p.pad),[1])
  // The usual switches still silence both seats.
  chapter.run.impact=0
  i.storyFeedback(chapter,controls,false,crew)
  chapter.run.impact=.5
  i.storyFeedback(chapter,controls,true,crew)
  assert.equal(played.length,5)
  i.dispose()
})

test('the story crew names the pad in each seat only in co-op',async()=>{
  const { StoryControls }=await import('../src/story-controls')
  const make=(index:number)=>({id:'Xbox Wireless Controller',index,mapping:'standard',connected:true,timestamp:0,axes:[0,0,0,0],
    buttons:Array.from({length:16},()=>({value:0,pressed:false,touched:false}))}) as unknown as Gamepad
  const pads=[make(0),make(1)]
  const host=Object.assign(new EventTarget(),{navigator:{getGamepads:()=>pads}}) as unknown as Window
  const i=new Inputs(host)
  i.poll()
  const crew=new StoryControls(i,'aron',true)
  const seats=crew.seatPads!
  assert.ok(seats.driver && seats.helper && seats.driver!==seats.helper)
  crew.swap()
  assert.deepEqual(crew.seatPads,{driver:seats.helper,helper:seats.driver})
  crew.dispose()
  const solo=new StoryControls(i,'aron',false)
  assert.equal(solo.seatPads,undefined)
  solo.dispose()
  i.dispose()
})

test('one press switches the item once: F, D-pad right or a flick of the right stick',()=>{
  const {inputs:i,key,web}=fixture()
  key('KeyF')
  assert.equal(i.live().itemNext,true)
  assert.equal(i.drive().itemNext,true)
  assert.ok(!('itemNext' in i.drive()),'one tick, then gone')
  key('KeyF',true,true)
  assert.ok(!i.drive().itemNext,'a held key does not repeat')
  key('KeyF',false)
  for(const id of ['DualSense','DualShock 4','Switch Pro','Xbox']) {
    const pad=joystick(id,0,[0,0,0,0])
    web.splice(0,1,pad)
    i.poll();i.actions(true)
    pad.buttons[15]=1;i.poll()
    assert.deepEqual(i.actions(true),[],id+': the menu keeps its own right')
    assert.equal(i.drive().itemNext,true,id)
    i.poll()
    assert.ok(!i.drive().itemNext,id)
    pad.buttons[15]=0;i.poll();i.drive()
    for(const side of [-1,1]) {
      pad.axes[2]=.5*side;i.poll()
      assert.ok(!i.drive().itemNext,id+' half way')
      pad.axes[2]=.6*side;i.poll()
      assert.equal(i.drive().itemNext,true,id+' flick')
      pad.axes[2]=.4*side;i.poll();pad.axes[2]=.9*side;i.poll()
      assert.ok(!i.drive().itemNext,id+': the stick must come back first')
      pad.axes[2]=0;i.poll();i.drive()
    }
    assert.ok(!i.drive().itemAuto)
  }
})

test('the right stick switches nothing on a wheel, a sideways Joy-Con or a stick with another job',()=>{
  for(const id of ['Thrustmaster Wheel','Joy-Con (L)']) {
    const {inputs:i,web}=fixture()
    const pad=joystick(id,0,[0,0,0,0])
    web.push(pad);i.poll()
    pad.axes[2]=1;i.poll()
    assert.ok(!i.drive().itemNext,id)
  }
  const {inputs:i,web}=fixture()
  const pad=joystick('DualSense',0,[0,0,0,0])
  web.push(pad)
  i.config.controller.brake={...i.config.controller.steer!,index:2,dead:.03}
  pad.axes[2]=1;i.poll()
  const drive=i.drive()
  assert.ok(!drive.itemNext && drive.brake===1)
})

test('a device with no switch button asks for the automatic pick',()=>{
  const {inputs:i,web,native}=fixture()
  assert.ok(!i.drive().itemAuto,'the keyboard has F')
  i.remove('keyboard','itemNext')
  assert.equal(i.drive().itemAuto,true)
  web.push(joystick('Joy-Con (R)',0,[0,0]));i.poll()
  web[0].buttons[0]=1;i.poll()
  assert.equal(i.drive().itemAuto,true,'a sideways Joy-Con has no button left')
  web.length=0
  const rim=joystick('Rim',100,[0])
  native.push(rim);i.poll()
  i.begin('wheel','itemNext')
  rim.buttons[3]=1;i.poll();rim.buttons.fill(0);i.poll()
  rim.buttons[3]=1;i.poll()
  const drive=i.drive()
  assert.ok(drive.itemNext && !drive.itemAuto)
})

test('fire alone holds a hitch, independently of aim and the single fire edge',()=>{
  const {inputs:i,key}=fixture()
  key('KeyB')
  assert.ok(!i.drive().itemHold)
  key('KeyV')
  const first=i.drive()
  assert.ok(first.item && first.itemHold && first.itemBack)
  key('KeyB',false)
  const held=i.drive()
  assert.ok(!held.item && held.itemHold)
  key('KeyV',false)
  assert.ok(!i.drive().itemHold)
})

test('older saves gain the switch button once and keep every custom control',()=>{
  const {inputs:i,host,memory}=fixture()
  i.save()
  const old=JSON.parse(memory.get('sandur.controls.v1')!)
  delete old.switchBindings
  delete old.keyboard.KeyF
  for(const table of [old.controller,old.nintendo,old.dualshock])delete table.itemNext
  const load=(saved:unknown)=>{memory.set('sandur.controls.v1',JSON.stringify(saved));return new Inputs(host)}
  const stock=load(old)
  assert.deepEqual(stock.config,i.config)
  stock.remove('keyboard','itemNext')
  stock.remove('controller','itemNext')
  const unbound=new Inputs(host)
  assert.equal(unbound.driveLabel('itemNext'),'')
  assert.equal(unbound.config.controller.itemNext,undefined,'a deliberate unbind survives')
  old.keyboard.KeyF='camera'
  old.controller.camera.index=15
  const custom=load(old)
  assert.equal(custom.config.keyboard.KeyF,'camera')
  assert.equal(custom.driveLabel('itemNext'),'G')
  assert.equal(custom.config.controller.camera?.index,15)
  assert.equal(custom.config.controller.itemNext,undefined)
  assert.equal(custom.config.nintendo.itemNext?.index,15)
  // Before the pads had a table each, all of them shared this one.
  const shared=legacyControls(i)
  delete shared.switchBindings
  delete shared.keyboard.KeyF
  delete shared.controller.itemNext
  assert.deepEqual(load(shared).config,i.config)
})

test('the keys that fly the camera do nothing else, whatever a race uses them for',()=>{
  const {inputs:i,key}=fixture()
  i.begin('keyboard','pause')
  key('KeyW');key('KeyW',false)
  assert.equal(i.config.keyboard.KeyW,'pause')
  i.begin('keyboard','camera')
  key('KeyQ');key('KeyQ',false)
  i.poll();i.actions(false)
  i.flying='camera'
  i.device='Switch Pro'
  for(const code of ['KeyW','KeyQ','Space','KeyH','KeyA']) {key(code);key(code,true,true);key(code,false)}
  i.poll()
  assert.deepEqual(i.actions(false),[])
  assert.equal(i.device,'Keyboard','whoever flies by keyboard has the keyboard in hand')
  key('ArrowUp');key('Escape');key('Enter')
  assert.deepEqual(i.actions(false),['up','pause','confirm'])
  i.flying=false
  key('KeyW')
  assert.deepEqual(i.actions(false),['up'],'a menu reads it as before')
})

test('the button that turns a menu over is shown only while it does so',()=>{
  const {inputs:i,key,web}=fixture()
  const pad=joystick('Xbox Wireless Controller',0,[0,0,0,0])
  web.push(pad);i.poll();i.actions(false)
  const press=(n:number)=>{pad.buttons[n]=1;i.poll();pad.buttons[n]=0;i.poll();return i.actions(false)}
  const table=i.config.controller, [left,right]=flipButtons.map(n=>i.placeLabel(n))
  assert.deepEqual([i.flipLabel('keyboard'),i.flipLabel('controller'),i.flipLabel('wheel')],['M',left,''])
  key('KeyM');assert.deepEqual(i.actions(false),['flip']);key('KeyM',false)
  // M is given to the camera: it drives from the shelf, and turns nothing over.
  i.config.keyboard.KeyM='camera'
  assert.equal(i.flipLabel('keyboard'),'')
  key('KeyM');assert.deepEqual(i.actions(false),['camera']);key('KeyM',false)
  i.config.keyboard.KeyM='item'
  assert.equal(i.flipLabel('keyboard'),'M','a thing for the race takes nothing from a menu')
  // One shoulder is Back: the other one is named. Then both are taken.
  table.back={...table.camera!,index:4}
  assert.equal(i.flipLabel('controller'),right)
  assert.ok(!press(4).includes('flip'));assert.ok(press(5).includes('flip'))
  table.camera={...table.camera!,index:5}
  assert.equal(i.flipLabel('controller'),'')
  assert.ok(!press(5).includes('flip'))
  i.dispose()
})

test('what was pressed to walk a menu does not steer the car when it closes, and what was held before it does',()=>{
  const {inputs:i,key}=fixture()
  const look=()=>{i.poll();i.actions(false);i.hands()}
  key('KeyW');i.poll();i.actions(true);i.drive()
  i.clear();look() // Paused with the gas down.
  key('ArrowRight');look() // The volume runs.
  i.clear();look() // Another page of the menu.
  i.clear(true) // Esc, and nobody has let go of anything.
  i.poll()
  let on=i.drive()
  assert.deepEqual([on.steer,on.throttle],[0,1])
  i.clear(true);key('ArrowRight',true,true);i.poll()
  assert.equal(i.drive().steer,0,'its own repeat is no press')
  key('ArrowRight',false);key('ArrowRight');i.poll()
  on=i.drive()
  assert.equal(on.steer,1,'let go and pressed anew it steers')
  // A key that is pressed while the road is being built was not for the menu.
  i.clear();look();key('ArrowRight',false);i.clear(true);i.poll()
  key('ArrowLeft');i.poll();i.clear(true)
  assert.equal(i.drive().steer,-1)
})

test('the gas that is pressed in the pause drives when the menu closes, and the brake that walked it does not',()=>{
  for(const [gas,brake] of [['KeyW','KeyS'],['ArrowUp','ArrowDown']]) {
    const {inputs:i,key}=fixture(), look=()=>{i.poll();i.actions(false);i.hands()}
    i.clear();look();look()
    key(gas);look();key('Escape');key('Escape',false);look();i.clear(true);i.poll()
    assert.equal(i.drive().throttle,1,gas)
    key(gas,false);i.poll()
    assert.equal(i.drive().throttle,0)
    i.clear();look();look();key(brake);look();i.clear(true);i.poll()
    assert.equal(i.drive().brake,0,brake)
  }
})

test('the stick and the buttons that walked a menu do nothing in the car until they have come home, and the gas button drives',()=>{
  const {inputs:i,web}=fixture(), look=()=>{i.poll();i.actions(false);i.hands()}
  const pad=joystick('Xbox Wireless Controller',0,[0,0,0,0]);web.push(pad)
  i.poll();i.actions(true);i.drive()
  i.clear();look()
  pad.axes[0]=1;look();i.clear(true);i.poll()
  assert.equal(i.drive().steer,0)
  assert.equal(i.padValue(i.devices[0],'steer'),0,'nor for one of two players')
  pad.axes[0]=-1;i.poll()
  assert.equal(i.drive().steer,-1,'the other way is a new wish')
  pad.axes[0]=0;i.poll();pad.axes[0]=1;i.poll()
  assert.equal(i.drive().steer,1)
  // Held when the menu opened: it is the car's and stays so.
  i.clear();look();i.clear(true);i.poll()
  assert.equal(i.drive().steer,1)
  // Controls shows what the hands do while they walk its page: only the car is spared.
  pad.axes[0]=0;i.poll();i.clear();look()
  pad.axes[0]=1;pad.buttons[7]=1;look();look()
  assert.equal(i.live().steer,1,'the stick that walks turns the wheel on the page')
  pad.buttons[7]=0;i.clear(true);i.poll()
  assert.equal(i.drive().steer,0)
  // A chooses, and is the nitro too.
  pad.axes[0]=0;i.clear();look()
  pad.buttons[0]=1;look();i.clear(true);i.poll()
  assert.equal(i.drive().boost,false)
  pad.buttons[0]=0;i.poll();pad.buttons[0]=1;i.poll()
  assert.equal(i.drive().boost,true)
  const other=joystick('Nintendo Switch Pro Controller',1,[0,0,0,0]);web.length=0;web.push(other)
  i.poll();i.clear();look();look()
  other.buttons[1]=1;look();i.clear(true);i.poll()
  assert.equal(i.drive().throttle,1,'whoever chooses Resume with the pedal wants to go')
})
