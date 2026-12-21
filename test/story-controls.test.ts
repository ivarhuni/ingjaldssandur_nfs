import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Inputs } from '../src/input'
import { StoryControls } from '../src/story-controls'
import { StoryPage } from '../src/story-games'
import { StoryPlay } from '../src/story-play'
import { storyBook } from '../src/story-book'
import { RoamDrive } from '../src/roam-drive'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'
import { cars, makeTune } from '../src/cars'

const controller=(index:number,id='DualSense Wireless Controller')=>({
  id,index,connected:true,mapping:'standard',axes:[0,0,0,0],
  buttons:Array.from({length:18},()=>({pressed:false,value:0})),
})
type Pad=ReturnType<typeof controller>
function fixture(...pads:Pad[]) {
  const host=Object.assign(new EventTarget(),{
    navigator:{getGamepads:()=>pads}, localStorage:{getItem:()=>null},
  }) as unknown as Window
  const input=new Inputs(host)
  input.poll()
  const key=(code:string,down=true,repeat=false)=>host.dispatchEvent(
    Object.assign(new Event(down?'keydown':'keyup',{cancelable:true}),{code,repeat}))
  const tap=(code:string)=>{key(code);key(code,false)}
  const frame=(controls:StoryControls,driving=true,confirmed=false,playing=false)=>{
    input.poll()
    const nav=input.actions(driving ? true : undefined)
    const merged=input.drive()
    return {nav,merged,...controls.frame(merged,driving,confirmed,playing)}
  }
  return {host,input,key,tap,frame,pads}
}

test('an arriving throttle or helper press cannot play a page, but either seat can tap or hold',()=>{
  const {input,key,tap,frame}=fixture()
  const crew=new StoryControls(input,'aron',true)
  const page=()=>frame(crew,true,false,true).drive
  key('KeyW');key('Enter')
  frame(crew)
  assert.equal(page().throttle,0)
  assert.equal(page().item,false)
  key('Enter',false)
  key('KeyV')
  assert.equal(page().item,true)
  assert.equal(page().throttle,1)
  key('KeyV',false)
  assert.equal(page().throttle,0,'the driver is still holding W')
  key('Enter');key('ArrowLeft')
  assert.equal(page().item,true)
  const held=page()
  assert.equal(held.item,false)
  assert.equal(held.throttle,1)
  assert.equal(held.steer,-1)
  tap('KeyV')
  assert.equal(page().item,true,'the second player can join a held action')
  crew.swap()
  crew.resume()
  assert.equal(page().throttle,0)
  key('Enter',false);key('ArrowUp')
  assert.equal(page().item,true)
  assert.equal(page().throttle,1)
  key('ArrowUp',false)
  assert.equal(page().throttle,0)
  tap('ArrowUp')
  assert.equal(page().item,true,'a quick pedal tap can end before the next frame')
  assert.equal(page().item,false)
  crew.dispose()
})

test('the illustrated hand points to a ready key, then demonstrates release if both are stale',()=>{
  const {input,key,frame}=fixture()
  const crew=new StoryControls(input,'aron',true)
  const game=new StoryPage('sheep',true)
  function page(){
    const {drive}=frame(crew,true,false,true)
    game.update(1/60,drive)
    return [game.pointAtPedal,game.releasePedal,drive.item,drive.throttle]
  }
  key('KeyW');key('Enter')
  frame(crew)
  for(let i=0;i<120;i++)assert.deepEqual(page(),[true,true,false,0])
  assert.equal(game.play.score,0)
  key('Enter',false)
  assert.deepEqual(page(),[false,false,false,0],'Enter is ready even while W is down')
  key('Enter')
  assert.deepEqual(page(),[false,false,true,1])
  key('ArrowUp');key('KeyV')
  crew.swap();crew.resume()
  assert.deepEqual(page(),[true,true,false,0],'the new roles can each have carried a press')
  key('ArrowUp',false);key('ArrowUp')
  assert.deepEqual(page(),[true,false,true,1],'release and press again between two frames')
  key('ArrowUp',false)
  assert.deepEqual(page(),[true,false,false,0],'the hand stays on the ready arrow until V comes up')
  key('KeyV',false)
  assert.deepEqual(page(),[false,false,false,0])
  crew.dispose()
})

test('a keyboard and a pad can each start while the other pictured control remains held',()=>{
  const pad=controller(0,'Xbox Controller')
  const {input,key,frame}=fixture(pad)
  const crew=new StoryControls(input,'aron',true)
  const page=()=>{
    const {pointAtPedal,releasePedal,item,throttle}=frame(crew,true,false,true).drive
    return [pointAtPedal,releasePedal,item,throttle]
  }
  key('KeyW');pad.buttons[4].value=1
  frame(crew)
  pad.buttons[4].value=.45
  assert.deepEqual(page(),[true,true,false,0])
  key('KeyW',false)
  assert.deepEqual(page(),[true,false,false,0])
  key('KeyW')
  assert.deepEqual(page(),[true,false,true,1])
  key('KeyW',false);pad.buttons[4].value=0
  assert.deepEqual(page(),[false,false,false,0])
  key('KeyV');pad.buttons[7].value=.9
  crew.swap();crew.resume()
  assert.deepEqual(page(),[true,true,false,0])
  pad.buttons[7].value=0
  assert.deepEqual(page(),[true,false,false,0])
  pad.buttons[7].value=.9
  assert.deepEqual(page(),[true,false,true,1])
  crew.dispose()
})

test('a second pad or touch can clear the release request without playing a stale hold',()=>{
  const a=controller(0),b=controller(1)
  const {input,frame}=fixture(a,b)
  const crew=new StoryControls(input,'aron',true)
  const game=new StoryPage('bonfire',false)
  const page=()=>{
    const {drive}=frame(crew,true,false,true)
    game.update(1/60,drive)
    return [game.releasePedal,drive.item,drive.throttle]
  }
  a.buttons[7].value=b.buttons[4].value=1
  frame(crew)
  assert.deepEqual(page(),[true,false,0])
  game.press();game.release()
  assert.deepEqual(page(),[false,false,0])
  for(let i=0;i<60;i++)assert.deepEqual(page(),[false,false,0])
  b.buttons[4].value=0
  assert.deepEqual(page(),[false,false,0])
  b.buttons[4].value=1
  assert.deepEqual(page(),[false,true,1])
  assert.deepEqual(page(),[false,false,1])
  b.buttons[4].value=0
  assert.deepEqual(page(),[false,false,0])
  crew.dispose()
})

test('choosing a page replay cannot play it with the same press',()=>{
  for(const pad of [undefined,controller(0)]) {
    const {input,key,frame}=pad?fixture(pad):fixture()
    const crew=new StoryControls(input,'aron',true)
    const story=new StoryPlay(storyBook.find(c=>c.id==='rally')!)
    while(story.phase==='intro')story.advance()
    input.clear()
    key('KeyW')
    if(pad)pad.buttons[0].value=pad.buttons[4].value=1
    else key('Enter')
    input.poll()
    assert.ok(input.actions(false).includes('confirm'))
    assert.ok(story.replayPage())
    crew.resume()
    input.clear(true)
    const next=()=>frame(crew,true,false,true).drive
    for(let i=0;i<60;i++)story.game!.update(1/30,next())
    assert.equal(story.game!.play.score,0)
    key('KeyW',false)
    next()
    key('KeyW')
    assert.equal(next().item,true)
    crew.dispose()
  }
})

test('a solo arrival asks for a release only until the driver lets go or plays',()=>{
  const {input,key,frame}=fixture()
  const crew=new StoryControls(input,'aron',false)
  key('KeyW')
  frame(crew)
  const page=()=>frame(crew,true,false,true).drive
  assert.equal(page().throttle,0)
  assert.equal(page().releasePedal,true)
  key('KeyW',false)
  assert.equal(page().releasePedal,false)
  key('KeyW')
  assert.equal(page().item,true)
  assert.equal(page().throttle,1)
  assert.equal(page().releasePedal,false)
  crew.dispose()
})

test('lifting and pressing the keyboard pedal between frames plays once and starts a hold',()=>{
  for(const mixed of [false,true])for(const code of ['KeyW','ArrowUp','KeyG']) {
    const {input,key,frame}=mixed?fixture(controller(0)):fixture()
    if(code==='KeyG')input.config.keyboard.KeyG='throttle'
    const crew=new StoryControls(input,'aron',mixed)
    const page=()=>frame(crew,true,false,true).drive
    key(code)
    frame(crew)
    assert.equal(page().throttle,0)
    key(code,true,true)
    assert.equal(page().item,false,'key repeat is not a lift')
    key(code,false)
    key(code)
    const fresh=page()
    assert.equal(fresh.item,true)
    assert.equal(fresh.throttle,1)
    assert.equal(fresh.releasePedal,false)
    assert.equal(page().item,false)
    assert.equal(page().throttle,1)
    key(code,false)
    assert.equal(page().throttle,0)
    crew.dispose()
    input.dispose()
  }
})

test('overlapping pedals stay blocked on arrival until the whole seat lets go',()=>{
  for(const mode of ['aliases','pad','other seat']) {
    const pad=controller(0,'Xbox Controller')
    const {input,key,frame}=fixture(pad)
    const crew=new StoryControls(input,'aron',mode==='other seat')
    const page=()=>frame(crew,true,false,true).drive
    key('KeyW')
    if(mode!=='aliases')pad.buttons[7].value=1
    frame(crew)
    assert.equal(page().throttle,0)
    if(mode==='aliases')key('ArrowUp')
    key('KeyW',false)
    key('KeyW')
    const attempt=page()
    assert.equal(attempt.item,mode==='other seat')
    assert.equal(attempt.throttle,mode==='other seat'?1:0)
    key('KeyW',false)
    key('ArrowUp',false)
    pad.buttons[7].value=0
    assert.equal(page().throttle,0)
    key('ArrowUp')
    assert.equal(page().item,true)
    crew.dispose()
    input.dispose()
  }
})

test('a fresh wheel item hold sustains solo mowing and a carried hold cannot start it',()=>{
  const {host,input,frame}=fixture()
  const wheel={id:'Wheel',index:7,axes:[0],buttons:[0,0,0,0]}
  host.sandur={getJoysticks:()=>[wheel]}
  input.poll()
  input.begin('wheel','item')
  wheel.buttons[3]=1;input.poll()
  wheel.buttons[3]=0;input.poll()
  const crew=new StoryControls(input,'aron',false)
  const game=new StoryPage('mow',false)
  const page=()=>{
    const {drive}=frame(crew,true,false,true)
    game.update(1/60,drive)
    return drive
  }
  wheel.buttons[3]=1;frame(crew)
  assert.equal(page().throttle,0)
  wheel.buttons[3]=0;page()
  wheel.buttons[3]=1
  assert.equal(page().item,true)
  assert.equal(page().throttle,1)
  assert.equal(page().item,false)
  for(let i=0;i<900;i++)page()
  assert.equal(game.won,true)
  wheel.buttons[3]=0
  assert.equal(page().throttle,0)
  crew.dispose()
})

test('solo remaps and either controller sustain only a fresh page gesture',()=>{
  for(const coop of [false,true]) {
    const a=controller(0),b=controller(1)
    const {input,key,frame}=fixture(a,b)
    const crew=new StoryControls(input,'aron',coop)
    const page=()=>frame(crew,true,false,true).drive
    if(!coop) {
      input.config.keyboard.KeyB='item'
      delete input.config.keyboard.KeyV
      key('KeyB')
      assert.equal(page().item,true)
      assert.equal(page().throttle,1)
      key('KeyB',false)
      assert.equal(page().throttle,0)
    }
    for(const pad of [a,b]) {
      pad.buttons[4].value=1
      assert.equal(page().item,true)
      assert.equal(page().item,false)
      pad.buttons[4].value=.45
      assert.equal(page().throttle,1)
      pad.buttons[4].value=0
      assert.equal(page().throttle,0)
      pad.buttons[7].value=1
      assert.equal(page().item,true)
      assert.equal(page().throttle,1)
      pad.buttons[7].value=0
      assert.equal(page().throttle,0)
    }
    crew.dispose()
  }
})

test('shared keyboard gives P1 the wheel, P2 the tools, and both their own direction and boost controls',()=>{
  const {input,key,tap,frame}=fixture()
  const crew=new StoryControls(input,'aron',true)
  assert.deepEqual([crew.driver,crew.helper],['aron','joi'])
  assert.deepEqual([crew.label('throttle'),crew.label('item'),crew.label('boost')],['W','Enter','R Shift'])
  key('KeyW');key('KeyD');key('ArrowLeft');key('ArrowDown');key('ShiftLeft')
  tap('KeyV')
  const {drive,helper,nav}=frame(crew)
  assert.deepEqual(nav,[])
  assert.equal(drive.helper,true)
  assert.deepEqual([drive.steer,drive.throttle,drive.brake,drive.boost,drive.item],[1,1,0,false,false])
  assert.deepEqual([helper.steer,helper.throttle,helper.brake],[-1,0,1])
  key('ShiftRight');tap('Enter')
  const task=frame(crew)
  assert.equal(task.drive.item,true)
  assert.equal(task.helper.item,true)
  assert.equal(task.drive.boost,true)
  assert.equal(frame(crew).drive.item,false)
  tap('NumpadEnter')
  assert.equal(frame(crew).drive.item,true)
  key('Escape')
  assert.deepEqual(frame(crew).nav,['pause'])
  crew.dispose()
})

test('swapping seats hands the same vehicle to the arrow keys, without repeating an old press',()=>{
  const {input,key,tap,frame}=fixture()
  const crew=new StoryControls(input,'joi',true)
  tap('KeyV')
  crew.swap()
  assert.deepEqual([crew.hero,crew.driver,crew.helper],['joi','aron','joi'])
  assert.deepEqual([crew.label('throttle'),crew.label('item'),crew.label('boost')],['↑','V','L Shift'])
  key('ArrowUp');key('ArrowRight');key('KeyA');tap('KeyR')
  const {drive}=frame(crew)
  // Either seat answers with Kvitta; neither ever sends reset.
  assert.deepEqual([drive.throttle,drive.steer,drive.reset,drive.kvitta,drive.item],[1,1,false,true,false])
  tap('Backspace');key('ShiftLeft');tap('KeyV')
  const sw=frame(crew)
  assert.deepEqual(sw.nav,[])
  assert.deepEqual([sw.drive.reset,sw.drive.kvitta,sw.drive.boost,sw.drive.item],[false,true,true,true])
  assert.equal(frame(crew).drive.kvitta,false)
  crew.swap()
  assert.equal(crew.driver,'joi')
})

test('short action taps survive a frame, with neither capture nor repeated dialogue advances',()=>{
  const {input,key,tap,frame,host}=fixture()
  const crew=new StoryControls(input,'aron',true)
  tap('Enter')
  const first=frame(crew,false,true)
  assert.deepEqual(first.nav,['confirm'])
  assert.equal(first.drive.item,false,'the menu already advanced one line')
  assert.equal(frame(crew).drive.item,false)
  key('Enter')
  assert.equal(frame(crew).drive.item,true)
  key('Enter',true,true)
  assert.equal(frame(crew).drive.item,false)
  key('Enter',false)
  tap('Enter')
  assert.equal(frame(crew).drive.item,true)
  tap('Enter')
  input.clear()
  assert.equal(frame(crew).drive.item,false)
  tap('Enter')
  host.dispatchEvent(new Event('blur'))
  assert.equal(frame(crew).drive.item,false)
  crew.swap()
  key('ArrowUp')
  tap('KeyV')
  const game=frame(crew,false)
  assert.equal(game.drive.item,true)
  assert.equal(game.drive.throttle,0)
  assert.equal(frame(crew,false).drive.item,false)
})

test('a shared-key remap cannot accidentally pause play and is restored on exit',()=>{
  const {input,tap,frame}=fixture()
  input.config.keyboard.KeyV='pause'
  const crew=new StoryControls(input,'joi',true)
  crew.swap()
  tap('KeyV')
  const sample=frame(crew)
  assert.equal(sample.drive.item,true)
  assert.deepEqual(sample.nav,[])
  crew.dispose()
  tap('KeyV')
  assert.deepEqual(input.actions(true),['pause'])
})

test('two identical controllers keep independent axes, item edges, button thresholds and player numbers',()=>{
  const a=controller(2),b=controller(5)
  const {input,pads,frame}=fixture(b,a)
  const crew=new StoryControls(input,'joi',true)
  const [one,two]=[crew.driverDevice,crew.helperDevice]
  assert.notEqual(one,two)
  a.axes[0]=.55;a.buttons[7].value=.8
  b.axes[0]=-1;b.buttons[6].value=1;b.buttons[3].value=1
  a.buttons[4].value=1
  const mixed=frame(crew)
  assert.ok(Math.abs(mixed.drive.steer-.5)<1e-6)
  assert.deepEqual([mixed.drive.throttle,mixed.drive.brake,mixed.drive.reset,mixed.drive.item],[.8,0,false,false])
  assert.equal(mixed.helper.steer,-1)
  pads.reverse()
  b.buttons[4].value=1
  assert.equal(frame(crew).drive.item,true,'helper presses while driver holds the same bumper')
  b.buttons[4].value=.45
  assert.equal(frame(crew).drive.item,false)
  b.buttons[4].value=.6
  assert.equal(frame(crew).drive.item,false)
  b.buttons[4].value=0
  frame(crew)
  b.buttons[4].value=.9
  assert.equal(frame(crew,false).drive.item,true)
  b.buttons[0].value=1
  assert.equal(frame(crew).drive.boost,true)
  crew.swap()
  assert.deepEqual([crew.driverDevice,crew.helperDevice],[two,one])
  assert.equal(frame(crew).drive.steer,-1)
  assert.equal(frame(crew).drive.item,false)
  assert.equal(frame(crew).drive.reset,false)
  a.buttons[4].value=0
  frame(crew)
  a.buttons[4].value=1
  assert.equal(frame(crew).drive.item,true)
})

test('an idle helper disconnect pauses the driver, and reassignment requires resume',()=>{
  const a=controller(0),b=controller(1)
  const {input,frame,tap}=fixture(a,b)
  const crew=new StoryControls(input,'aron',true)
  a.buttons[7].value=1
  assert.equal(frame(crew).drive.throttle,1)
  b.connected=false
  assert.equal(frame(crew).drive.throttle,0)
  assert.equal(input.wasDisconnected,false,'the regular single-driver detector cannot see this idle helper')
  assert.equal(crew.disconnected,true)
  crew.resume()
  assert.equal(crew.disconnected,false)
  assert.equal(crew.helperDevice,'Keyboard')
  assert.equal(crew.label('item'),'V')
  tap('KeyV')
  assert.equal(frame(crew).drive.item,true)
  b.connected=true
  input.poll()
  crew.resume()
  assert.equal(crew.label('item'),'L1')
  a.connected=false
  input.poll()
  assert.equal(crew.disconnected,true)
  crew.resume()
  assert.equal(crew.driverDevice,'Keyboard')
  assert.match(crew.helperDevice,/DualSense/)
  b.connected=false
  input.poll()
  assert.equal(crew.disconnected,true)
  crew.resume()
  assert.equal(crew.label('item'),'Enter')
})

test('a newly awake pad cannot take over either half of a keyboard during an introduction',()=>{
  const {input,frame,pads,key,tap}=fixture()
  const crew=new StoryControls(input,'aron',true)
  frame(crew,false)
  const pad=controller(2,'Xbox Controller')
  pad.buttons[0].value=1
  pads.push(pad)
  frame(crew,false)
  assert.equal(crew.driverDevice,'WASD')
  assert.equal(crew.helperDevice,'←↑↓→')
  key('KeyW')
  tap('Enter')
  const inputFrame=frame(crew)
  assert.equal(inputFrame.drive.throttle,1)
  assert.equal(inputFrame.drive.item,true)
  input.clear()
  crew.resume()
  assert.ok([crew.driverDevice,crew.helperDevice].includes('Xbox'))
  crew.dispose()
})

test('the pad that chooses an adventure drives even with identical pads and a higher index',()=>{
  const a=controller(1),b=controller(7)
  const {input,frame}=fixture(a,b)
  b.buttons[0].value=1
  input.poll()
  assert.equal(input.actions(false).includes('confirm'),true)
  b.buttons[0].value=0
  const crew=new StoryControls(input,'aron',true)
  b.buttons[7].value=.85
  a.buttons[4].value=1
  const f=frame(crew)
  assert.ok(f.drive.throttle>.6)
  assert.equal(f.drive.item,true)
  assert.equal(crew.driver,'aron')
  crew.dispose()
})

test('mixed play chooses the active device, preserves remaps and displays the button from the correct controller',()=>{
  const pad=controller(0,'Xbox Controller')
  const {input,key,tap,frame}=fixture(pad)
  input.config.controller.item={...input.config.controller.item!,index:10}
  input.config.keyboard.KeyM='item'
  delete input.config.keyboard.KeyV
  const crew=new StoryControls(input,'aron',true)
  assert.deepEqual([crew.driverDevice,crew.helperDevice],['Keyboard','Xbox'])
  assert.deepEqual([crew.label('throttle'),crew.label('item')],['W','LS'])
  key('ArrowUp');pad.buttons[10].value=1
  const first=frame(crew)
  assert.equal(first.drive.throttle,1)
  assert.equal(first.drive.item,true)
  crew.swap()
  assert.deepEqual([crew.label('throttle'),crew.label('item')],['RT','M'])
  // The helper's pedal also drives, so let go of it to read the pad's.
  key('ArrowUp',false)
  pad.buttons[7].value=.6
  tap('KeyM')
  const next=frame(crew)
  assert.equal(next.drive.throttle,.6)
  assert.equal(next.drive.item,true)
  crew.dispose()
  input.poll()
  const again=new StoryControls(input,'joi',true)
  assert.equal(again.driverDevice,'Xbox')
  assert.equal(again.helperDevice,'Keyboard')
})

test('selection and pause cannot leak a held boost or tool into a new role',()=>{
  const a=controller(0),b=controller(1,'Xbox Controller')
  // The DualSense confirms the adventure. The helper is holding both actions.
  a.buttons[0].value=b.buttons[0].value=b.buttons[4].value=1
  const {input,frame}=fixture(a,b)
  assert.ok(input.actions(false).includes("confirm"))
  a.buttons[0].value=0
  const crew=new StoryControls(input,'aron',true)
  assert.equal(crew.label('boost'),'A')
  assert.equal(crew.label('item'),'LB')
  assert.equal(crew.label('throttle'),'R2')
  const held=frame(crew)
  assert.equal(held.drive.boost,false)
  assert.equal(held.drive.item,false)
  b.buttons[0].value=b.buttons[4].value=0
  frame(crew)
  b.buttons[0].value=b.buttons[4].value=1
  assert.equal(frame(crew,false,true).drive.item,false)
  assert.equal(frame(crew).drive.boost,false)
  b.buttons[0].value=0
  frame(crew)
  b.buttons[0].value=1
  assert.equal(frame(crew).drive.boost,true)
  input.clear()
  crew.resume()
  assert.equal(frame(crew).drive.boost,false)
})

test('solo and non-story input keep normal alias merging and remapped controls',()=>{
  const {input,key,tap,frame}=fixture()
  const solo=new StoryControls(input,'joi',false)
  key('KeyW');key('ArrowRight');key('ShiftRight');tap('KeyV')
  const sample=frame(solo)
  const {kvitta,go,...seat}=sample.drive
  assert.deepEqual(seat,sample.merged)
  assert.equal(kvitta,false)
  assert.equal(go,false)
  assert.equal(sample.drive.steer,1)
  assert.equal(sample.drive.boost,true)
  assert.equal(sample.drive.item,true)
  assert.equal(sample.drive.helper,undefined)
  solo.swap()
  assert.equal(solo.driver,'joi')
  solo.dispose()
  input.clear()
  delete input.config.keyboard.KeyV
  const crew=new StoryControls(input,'aron',true)
  crew.swap()
  tap('KeyV')
  assert.equal(frame(crew).drive.item,true)
  crew.dispose()
  assert.equal(key('KeyV'),true)
  assert.equal(input.drive().item,false)
})

test('a child and grandparent can each drive, boost and call a sheep in the same chapter',()=>{
  const {input,key,tap,frame}=fixture()
  const crew=new StoryControls(input,'aron',true)
  const chapter=storyBook.find(c=>c.id==='sheep')!
  const car=cars.find(c=>c.id===chapter.car)!
  const run=new RoamDrive(terrainFor(road624),car,makeTune(car))
  let notes=0
  const story=new StoryPlay(chapter,false,undefined,undefined,{chime:()=>notes++})
  story.place(run)
  for(const _ of chapter.intro)story.advance()
  const tick=()=>{
    const {drive}=frame(crew)
    run.update(1/60,story.controls(1/60,run,drive))
    story.update(1/60,run,drive)
  }
  for(const [target,pedal,nitro,button,other] of [
    [0,'KeyW','ShiftRight','Enter','KeyV'],
    [1,'ArrowUp','ShiftLeft','KeyV','Enter'],
  ] as const) {
    key(pedal);key(nitro)
    let boosted=false
    for(let i=0;i<1200 && !story.canHelp;i++) {
      tick()
      boosted ||= run.boosting
    }
    assert.ok(boosted,'helper can boost while the driver holds the throttle')
    assert.ok(story.canHelp)
    assert.equal(story.inRange,false)
    tap(other)
    tick()
    assert.equal(story.progress,0,'the driver cannot spend the helper’s action')
    tap(button)
    tick()
    assert.ok(story.progress>0 && story.helped)
    assert.equal(story.canHelp,false)
    assert.ok(run.speed>0 && !run.braking)
    for(let i=0;i<120 && story.target===target;i++)tick()
    assert.equal(notes,target+1,'one extra note for each early call')
    assert.equal(story.target,target+1)
    input.clear()
    crew.swap()
    crew.resume()
  }
})

test('a carried shutter hold follows the active tool seat without consuming another edge',()=>{
  for(const pair of [false,true]) {
    const {input,key,frame}=fixture()
    const crew=new StoryControls(input,'aron',pair)
    const shutter=pair?'Enter':'KeyV'
    key(shutter)
    assert.equal(frame(crew).drive.item,true)
    key('KeyA')
    const next=frame(crew).drive
    assert.equal(next.item,false)
    assert.equal(next.steer,-1)
    assert.equal(crew.itemHeld,true)
    if(pair) {
      crew.swap()
      assert.equal(crew.itemHeld,false)
      crew.swap()
    }
    key(shutter,false)
    frame(crew)
    assert.equal(crew.itemHeld,false)
    key(shutter)
    assert.equal(frame(crew).drive.item,true)
    crew.dispose()
  }
})

test('R, Backspace and the pad recover button each answer with one Kvitta and never reset',()=>{
  const {input,key,frame}=fixture()
  const crew=new StoryControls(input,'aron',true)
  for(const code of ['KeyR','Backspace']) {
    key(code)
    const first=frame(crew).drive
    assert.equal(first.kvitta,true,code)
    assert.equal(first.reset,false,code)
    const held=frame(crew).drive
    assert.equal(held.kvitta,false,code+' held is one edge')
    assert.equal(held.reset,false)
    key(code,false)
  }
  // While a spoken line plays (not driving) either seat still answers.
  key('KeyR')
  assert.equal(frame(crew,false).drive.kvitta,true)
  key('KeyR',false)
  crew.dispose()
  for(const coop of [false,true]) {
    const pad=controller(0)
    const pads=fixture(pad)
    const team=new StoryControls(pads.input,'aron',coop)
    const recover=3
    pad.buttons[recover].value=1
    pad.buttons[recover].pressed=true
    const pressed=pads.frame(team)
    assert.equal(pressed.drive.kvitta,true,'pad, coop '+coop)
    assert.equal(pressed.drive.reset,false)
    assert.equal(pressed.helper.reset,false)
    assert.equal(pads.frame(team).drive.kvitta,false)
    pad.buttons[recover].value=0
    pad.buttons[recover].pressed=false
    team.dispose()
  }
  const solo=fixture()
  const alone=new StoryControls(solo.input,'aron',false)
  solo.key('KeyR')
  const tapped=solo.frame(alone).drive
  assert.equal(tapped.kvitta,true)
  assert.equal(tapped.reset,false)
  solo.key('KeyR',false)
  alone.dispose()
})

test('only a fresh pedal press from either seat starts the drive, never one held from before',()=>{
  for(const coop of [false,true]) {
    const {input,key,frame}=fixture()
    key('KeyW')
    const crew=new StoryControls(input,'aron',coop)
    for(let i=0;i<5;i++)assert.equal(frame(crew,false).drive.go,false,'held since before the intro')
    key('KeyW',false)
    assert.equal(frame(crew,false).drive.go,false)
    key('KeyW')
    assert.equal(frame(crew,false).drive.go,true)
    assert.equal(frame(crew,false).drive.go,false,'one edge')
    key('KeyW',false)
    frame(crew,false)
    if(coop) {
      key('ArrowUp')
      assert.equal(frame(crew,false).drive.go,true,'the helper seat pedal counts too')
      key('ArrowUp',false)
    }
    crew.dispose()
  }
  const pad=controller(0)
  const solo=fixture(pad)
  pad.buttons[7].value=1
  const alone=new StoryControls(solo.input,'aron',false)
  assert.equal(solo.frame(alone,false).drive.go,false)
  pad.buttons[7].value=0
  solo.frame(alone,false)
  pad.buttons[7].value=1
  assert.equal(solo.frame(alone,false).drive.go,true)
  alone.dispose()
})

test('either seat holds the pedal while the driver steers and brakes',()=>{
  // Shared keyboard: the helper on the arrows holds go, WASD steers.
  {
    const {input,key,tap,frame}=fixture()
    const crew=new StoryControls(input,'aron',true)
    key('ArrowUp');key('KeyA')
    let {drive}=frame(crew)
    assert.deepEqual([drive.throttle,drive.steer],[1,-1])
    key('KeyS')
    ;({drive}=frame(crew))
    assert.equal(drive.brake,1,'the driver can still stop')
    key('KeyS',false)
    tap('Enter');key('ShiftRight')
    ;({drive}=frame(crew))
    assert.deepEqual([drive.item,drive.boost,drive.throttle],[true,true,1])
    key('ArrowUp',false);key('ShiftRight',false)
    ;({drive}=frame(crew))
    assert.equal(drive.throttle,0)
    key('ArrowUp')
    assert.equal(frame(crew,false).drive.throttle,0,'no pedal while parked for talk')
    crew.dispose()
  }
  // Keyboard and a pad, then two pads: the pad seat helps with the pedal.
  for(const pads of [1,2]) {
    const a=controller(0),b=controller(1)
    const {input,key,frame}=pads===1?fixture(a):fixture(a,b)
    const crew=new StoryControls(input,'aron',true)
    const helperPad=pads===1?a:b
    const driverPad=pads===1?undefined:a
    // Find which seat drives: the driver's own pedal is the reference.
    helperPad.buttons[7].value=1
    if(driverPad)driverPad.axes[0]=-1
    else key('KeyA')
    let {drive}=frame(crew)
    const seats=crew.driverDevice
    if(drive.steer!==-1) {
      // The pad is driving here: swap so the pad is the helper.
      crew.swap()
      frame(crew)
      ;({drive}=frame(crew))
    }
    assert.equal(drive.steer,-1,pads+' pad(s), driver steers '+seats)
    assert.equal(drive.throttle,1,pads+' pad(s), the helper pad holds go')
    if(driverPad)driverPad.buttons[6].value=1
    else key('KeyS')
    ;({drive}=frame(crew))
    assert.equal(drive.brake,1)
    crew.dispose()
  }
})

test('a seat-addressed label names either seat’s Kvitta key, following a swap',()=>{
  const {input}=fixture()
  const crew=new StoryControls(input,'aron',true)
  assert.deepEqual([crew.label('reset','driver'),crew.label('reset','helper')],['R','Backspace'])
  assert.equal(crew.label('reset'),crew.label('reset','driver'),'unaddressed reset stays the driver’s')
  assert.equal(crew.label('item'),crew.label('item','helper'),'unaddressed tools stay the helper’s')
  crew.swap()
  assert.deepEqual([crew.label('reset','driver'),crew.label('reset','helper')],['Backspace','R'])
  crew.dispose()
  const pads=fixture(controller(0),controller(1,'Nintendo Switch Pro Controller'))
  const two=new StoryControls(pads.input,'aron',true)
  const before=[two.label('reset','driver'),two.label('reset','helper')]
  assert.notEqual(before[0],before[1])
  two.swap()
  assert.deepEqual([two.label('reset','driver'),two.label('reset','helper')],[before[1],before[0]])
  two.dispose()
})

test('a job for two reads both pedals, the driver first, and one player has none to share',()=>{
  const {input,key,frame}=fixture()
  const alone=new StoryControls(input,'aron',false)
  assert.equal(alone.pedals,undefined)
  alone.dispose()
  const crew=new StoryControls(input,'aron',true)
  frame(crew)
  assert.deepEqual(crew.pedals,[false,false])
  key('KeyW')
  frame(crew)
  assert.deepEqual(crew.pedals,[true,false])
  // The seats on screen trade places with the jobs, and so do their keys.
  crew.swap()
  frame(crew)
  assert.equal(crew.label('throttle','helper'),'W')
  assert.deepEqual(crew.pedals,[false,true])
  key('ArrowUp')
  frame(crew)
  assert.deepEqual(crew.pedals,[true,true])
  crew.dispose()
})

test('in a race for two in one car the helper fires, aims and switches while the driver steers',()=>{
  const {input,key,tap}=fixture()
  const crew=new StoryControls(input,'aron',true)
  const tick=()=>{input.poll();input.actions(true);return crew.raceDrive()}
  key('KeyA');key('ArrowUp');key('KeyN');tap('Enter');tap('Comma')
  const drive=tick()
  assert.deepEqual([drive.steer,drive.throttle,drive.item,drive.itemBack,drive.itemNext],[-1,1,true,true,true])
  assert.ok(!drive.itemAuto)
  const next=tick()
  assert.ok(!next.item && !next.itemBack && !next.itemNext && next.throttle===1,'a press lasts one tick')
  key('KeyN',false)
  tap('KeyV')
  assert.ok(tick().item,'the driver can still fire')
  crew.swap()
  assert.equal(tick().steer,0,'the other seat steers now')
  crew.dispose()
  const pads=fixture(controller(0),controller(1,'Joy-Con (L)'))
  const pair=new StoryControls(pads.input,'aron',true)
  const read=()=>{pads.input.poll();pads.input.actions(true);return pair.raceDrive()}
  pads.pads[0].axes[2]=.8
  assert.ok(read().itemNext)
  assert.ok(!read().itemNext)
  pair.dispose()
  const alone=fixture()
  const solo=new StoryControls(alone.input,'aron',false)
  alone.tap('KeyF')
  alone.input.poll()
  assert.ok(solo.raceDrive().itemNext,'one player drives with every control')
  solo.dispose()
})
