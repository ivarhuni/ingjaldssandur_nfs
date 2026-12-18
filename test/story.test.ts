import { wheelCue } from '../src/story-wheels'
import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { Group, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { road624 } from '../src/road-624'
import { Story } from '../src/story'
import { storyBook, storyCast } from '../src/story-book'
import { StoryHud } from '../src/story-hud'
import { StoryPlay } from '../src/story-play'
import { StoryPage } from '../src/story-games'
import { storyPortrait } from '../src/story-portraits'
import { StoryControls, type StoryHero } from '../src/story-controls'
import { StorySeatHud } from '../src/story-seats'
import { Inputs } from '../src/input'
import type { Drive } from '../src/types'

// A small DOM surface for StoryHud. The scene, snowmobile, gate simulation,
// camera and all the events sent to the field host are real.
class ElementStub extends EventTarget {
  dataset:Record<string,string>={}
  style={}
  hidden=true
  firstChild={textContent:''}
  firstElementChild=this.firstChild
  nodes=new Map<string,ElementStub>()
  removed=false
  querySelector(selector:string) {
    if(!this.nodes.has(selector))this.nodes.set(selector,new ElementStub())
    return this.nodes.get(selector)!
  }
  innerHTML=''
  textContent=''
  attributes=new Map<string,string>()
  setAttribute(key:string,value:string) {this.attributes.set(key,value)}
  getContext() {return null}
  hasAttribute() {return false}
  toggleAttribute() {}
  remove() {this.removed=true}
}

function storyPanel(t:TestContext) {
  const original=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'document',original)
    else Reflect.deleteProperty(globalThis,'document')
  })
  const panel=new ElementStub()
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>panel}})
  return panel
}

test('story page faces follow both players through a swap and a controller remap',t=>{
  const panel=storyPanel(t)
  let driver:StoryHero='aron',tool='L1'
  const ctx={
    hud:{appendChild() {}}, driverHero:()=>driver,
    hint:(key:string)=>key==='item'?tool:driver==='aron'?'W':'R2',
  } as unknown as FieldContext
  const hud=new StoryHud(ctx,()=>{},()=>'')
  const story=new StoryPlay(storyBook[0],false)
  story.phase='drive'
  story.step=1
  story.game=new StoryPage(story.chapter.id,false)
  const helperFace=panel.querySelector('[data-helper-face]'),driverFace=panel.querySelector('[data-driver-face]')
  const key=(selector:string)=>panel.querySelector(selector).textContent
  hud.update(story,0,false)
  assert.equal(helperFace.innerHTML+driverFace.innerHTML,'')
  const check=(helper:StoryHero,pedal:string)=>{
    hud.update(story,0,true)
    assert.equal(helperFace.innerHTML,storyPortrait(helper))
    assert.equal(driverFace.innerHTML,storyPortrait(driver))
    assert.equal(helperFace.attributes.get('aria-label'),storyCast[helper].name)
    assert.equal(driverFace.attributes.get('aria-label'),storyCast[driver].name)
    assert.deepEqual([key('[data-help]'),key('[data-pedal]')],[tool,pedal])
  }
  check('joi','W')
  tool='L2'
  check('joi','W')
  driver='joi'
  tool='V'
  check('aron','R2')
  hud.dispose()
})

test('story field camera, chimes and controller advance stay live until exactly one finish',t=>{
  const panel=storyPanel(t)
  const chapter=storyBook.find(c=>c.id==='snowmobile')!
  const car=cars.find(c=>c.id===chapter.car)!
  let draws=0,chimes=0,notes=0,ends=0,boost=false
  const ctx:FieldContext={
    root:new Group(),car,track:road624,winter:chapter.winter,light:chapter.light,motion:false,
    tune:makeTune,ground:drivingSurface(road624),
    hud:{appendChild:(node:ElementStub)=>assert.equal(node,panel)} as unknown as HTMLElement,
    draw(eye,aim,fov,_,model) {
      assert.ok(model?.root.getObjectByName('Snowmobile body'))
      assert.ok(eye.distanceTo(aim)>10)
      assert.ok(eye.y>ctx.ground(eye.x,eye.z)+2)
      assert.equal(fov,58,'reduced motion')
      draws++
    },
    motor(_dt,_speed,_throttle,_slide,_impact,accelerating) {boost ||= accelerating},
    trick(kind) {assert.equal(kind,0);chimes++},
    chime(hz) {assert.ok(hz>0);notes++},
    end(title) {assert.equal(title,chapter.title);ends++},
  }
  const mode=new Story(ctx,chapter,false,()=>'A')
  const input:Drive={throttle:1,steer:0,brake:0,clutch:0,handbrake:false,
    shiftUp:false,shiftDown:false,reset:false,boost:false}
  assert.equal(panel.dataset.phase,'intro')
  panel.querySelector('button').dispatchEvent(new Event('click'))
  assert.equal(mode.story.lineIndex,1)
  for(let i=1;i<chapter.intro.length;i++)mode.advance()
  for(let i=0;i<1200 && !mode.story.game;i++)mode.update(.05,input)
  assert.equal(panel.dataset.game,'snowmobile')
  // The snowmobile rolls out under the page and the view follows it to rest.
  const opened=[mode.run.x,mode.run.z],rolling=draws
  for(let i=0;i<20 && mode.run.speed;i++)mode.update(.05,{...input,throttle:0})
  assert.equal(mode.run.speed,0)
  assert.ok(draws>rolling)
  assert.ok(Math.hypot(mode.run.x-opened[0],mode.run.z-opened[1])<=1)
  const atPage=[mode.run.x,mode.run.z]
  const beforePage=draws
  for(let i=0;i<80;i++)mode.update(.05,{...input,throttle:0})
  assert.equal(mode.story.game?.play.score,0)
  assert.equal(draws,beforePage)
  assert.deepEqual([mode.run.x,mode.run.z],atPage)
  for(let i=0;i<1200 && mode.story.phase==='drive';i++)mode.update(.05,input)
  assert.equal(panel.dataset.game,undefined)
  assert.ok(notes>=5)
  assert.equal(panel.dataset.phase,'outro')
  assert.equal(mode.story.streak,6)
  assert.equal(chimes,6)
  assert.ok(boost,'the first gate awards a burst without a second button')
  for(let i=0;i<3;i++)mode.update(.05,input)
  assert.equal(ends,0,'holding throttle cannot dismiss the ending')
  for(const _line of chapter.outro)mode.advance()
  assert.equal(ends,1)
  const before=draws
  mode.advance()
  mode.update(.05,input)
  assert.equal(ends,1)
  assert.equal(before,draws)
  mode.dispose()
  assert.ok(panel.removed)
})

// Stock-tune times against the times before the caps were in m/s:
// test/roam-drive-clock.test.ts.
test('the garage kit changes the looks only: each kit drives a chapter in the same time',t=>{
  storyPanel(t)
  const ground=drivingSurface(road624)
  const pedal={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,
    shiftUp:false,shiftDown:false,reset:false}
  for(const id of ['sheep','rubbish'] as const) {
    const chapter=storyBook.find(c=>c.id===id)!
    const car=cars.find(c=>c.id===chapter.car)!
    const times:number[]=[]
    for(const kit of ['street','rally','turbo'] as const) {
      const mode=new Story({root:new Group(),car,track:road624,winter:chapter.winter,light:chapter.light,
        motion:false,tune:c=>({...makeTune(c),kit}),ground,hud:{appendChild(){}} as unknown as HTMLElement,
        draw(){},trick(){},end(){}},chapter,false,()=>'A')
      while(mode.story.phase==='intro')mode.advance()
      let n=0
      for(;mode.story.phase==='drive' && n<60*120;n++)mode.update(1/60,pedal)
      assert.equal(mode.story.phase,'outro',id+' / '+kit)
      times.push(n/60)
      mode.dispose()
    }
    assert.ok(Math.max(...times)-Math.min(...times)<=.1,id+': '+times.join(', '))
  }
})

test('the beach drive lands only the first two sacks and transfers one matching slot at a time',t=>{
  storyPanel(t)
  const chapter=storyBook.find(c=>c.id==='rubbish')!
  const car=cars.find(c=>c.id===chapter.car)!
  const ground=drivingSurface(road624)
  for(const motion of [true,false])for(const helper of [false,true])for(const early of [false,true]){
    let chimes=0
    const root=new Group(),camera=new PerspectiveCamera(60,960/540,.05,3500)
    const mode=new Story({root,car,track:road624,winter:false,light:chapter.light,motion,
      tune:makeTune,ground,hud:{appendChild(){}} as unknown as HTMLElement,
      draw(eye,aim,fov){
        camera.position.copy(eye)
        camera.lookAt(aim)
        camera.fov=fov
        camera.updateProjectionMatrix()
        camera.updateMatrixWorld()
      },trick(){chimes++},end(){}},chapter,false,()=>'A')
    const {story}=mode
    const sacks=root.getObjectsByProperty('name','Tied sack')
    const bags=root.getObjectsByProperty('name','Heim · tied bag')
    assert.equal(sacks.length,3)
    assert.equal(bags.length,3)
    assert.ok(sacks.every(s=>!s.visible))
    const input={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,
      shiftUp:false,shiftDown:false,reset:false,helper,item:false}
    while(story.phase==='intro')mode.advance()
    const ledger=[0],heights:number[][]=[[],[],[]]
    let page=false,replayed=false
    for(let n=0;n<60*60 && story.phase==='drive';n++) {
      input.item=early && story.canHelp
      const before=story.cargo
      mode.update(1/60,input)
      const count=sacks.filter(s=>s.visible).length
      if(count!==ledger.at(-1))ledger.push(count)
      for(const [i,sack] of sacks.entries()) {
        const aboard=story.step===0?i<story.target:story.cargo>0&&story.progress<=(i+.5)/3
        assert.equal(sack.visible,aboard,'trailer slot '+i)
        assert.equal(bags[i].visible,!aboard,'shore or skip slot '+i)
        if(!motion||story.step||i!==story.target-1)assert.equal(sack.position.y,0)
      }
      if(story.cargo>before) {
        const sack=sacks[before]
        assert.equal(sack.position.y,motion&&before<2?.43:0)
        if(sack.position.y){
          assert.ok(sack instanceof Mesh)
          sack.geometry.computeBoundingBox()
          const center=sack.geometry.boundingBox.getCenter(new Vector3())
          const high=sack.localToWorld(center.clone()).project(camera).y
          center.y-=sack.position.y
          const low=sack.localToWorld(center).project(camera).y
          assert.ok((high-low)*540/2>=8,'a readable drop in the small chase view')
        }
      }
      if(!story.step&&story.target>0) {
        const i=story.target-1,sack=sacks[i]
        heights[i].push(sack.position.y)
        if(heights[i].length===9) {
          mode.update(0,input)
          assert.equal(sack.position.y,heights[i][8],'zero time freezes the landing')
        }
      }
      if(story.game){
        assert.equal(count,3,'the final sack is already aboard under the page')
        page=true
      } else if(page && !replayed) {
        assert.ok(story.replayPage())
        replayed=true
      }
    }
    assert.equal(story.phase,'outro')
    assert.ok(page&&replayed)
    assert.equal(chimes,4)
    assert.deepEqual(ledger,[0,1,2,3,2,1,0])
    if(motion)for(const h of heights.slice(0,2)){
      assert.ok(h[8]>.28 && h[8]<h[0])
      assert.ok(h[17]<.015 && h[23]>.05 && h[23]<.06)
      assert.ok(h.slice(30).every(y=>y===0))
    }
    mode.dispose()
  }
})

test('the solo call keeps Hold on the pedal and follows remapped keys without a second cue',t=>{
  const panel=storyPanel(t)
  const host=Object.assign(new EventTarget(),{
    navigator:{getGamepads:()=>[]},localStorage:{getItem:()=>null}
  }) as unknown as Window
  const input=new Inputs(host)
  const crew=new StoryControls(input,'aron',false)
  const ctx={hud:{appendChild(){}},hint:(key:Parameters<StoryControls['label']>[0])=>crew.label(key)} as unknown as FieldContext
  const hud=new StoryHud(ctx,()=>{},()=>'')
  const story=new StoryPlay(storyBook[0],false)
  story.phase='drive'
  story.step=1
  const cue=panel.querySelector('[data-pen-hint]')
  story.penCue='demo'
  hud.update(story,0)
  assert.equal(cue.hidden,false)
  assert.equal(cue.dataset.pulse,'demo')
  assert.equal(cue.firstChild.textContent,'V')
  assert.equal(panel.querySelector('.story-command kbd').textContent,'W')
  assert.equal(panel.dataset.cue,'throttle')
  delete input.config.keyboard.KeyV
  input.config.keyboard.ShiftLeft='item'
  story.penCue='tap'
  hud.update(story,0)
  assert.equal(cue.firstChild.textContent,'L Shift')
  assert.match(cue.attributes.get('aria-label')!,/^L Shift · /)
  assert.equal(cue.dataset.pulse,'tap')
  story.penCue='call'
  hud.update(story,0)
  assert.equal(cue.dataset.pulse,undefined)
  hud.update(story,0,true)
  assert.equal(cue.hidden,true,'only the passenger gets the invitation')
  assert.equal(panel.querySelector('.story-command kbd').textContent,'W')
  hud.dispose()
  crew.dispose()
})

test('the helper alone sees a live call key instead of Boost through pad remaps and swaps',t=>{
  const panel=storyPanel(t)
  const container={appendChild(){}} as unknown as HTMLElement
  for(const [id,key,remapped] of [['DualSense Wireless Controller','L1','R1'],['Nintendo Switch Pro Controller','L','R'],['','Enter','V']]) {
    const pad={id,index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:18},()=>({pressed:false,value:0}))}
    const host=Object.assign(new EventTarget(),{
      navigator:{getGamepads:()=>id?[pad]:[]},localStorage:{getItem:()=>null}
    }) as unknown as Window
    const input=new Inputs(host)
    input.poll()
    const crew=new StoryControls(input,'aron',true)
    const seats=new StorySeatHud(container,crew,false)
    const cue=panel.querySelector('[data-pen-hint]')
    const boost=panel.querySelector('[data-seat-boost]')
    const item=panel.querySelector('[data-seat-item]')
    seats.update(true,'boost','demo')
    assert.equal(cue.hidden,false)
    assert.equal(cue.firstChild.textContent,key)
    assert.equal(cue.dataset.pulse,'demo')
    assert.ok(item.hidden&&boost.hidden)
    if(id)input.assignments('controller',input.devices[0]).item!.index=5
    else crew.swap()
    seats.update(true,'boost','tap')
    assert.equal(cue.firstChild.textContent,remapped)
    assert.equal(cue.dataset.pulse,'tap')
    if(id) {
      crew.swap()
      seats.update(true,'boost','call')
      assert.equal(cue.firstChild.textContent,'V')
    }
    seats.update(true,'boost')
    assert.ok(cue.hidden&&item.hidden&&!boost.hidden)
    assert.equal(cue.dataset.pulse,undefined)
    seats.update(true,'item')
    assert.ok(cue.hidden&&!item.hidden&&boost.hidden)
    seats.dispose()
    crew.dispose()
  }
})

test('the compass pins one wheel, fits the tyre on crossing and restores the toy without a second flight',t=>{
  const panel=storyPanel(t),slot=panel.querySelector('.story-wheels')
  const story=new StoryPlay(storyBook.find(c=>c.id==='rally')!,false)
  const ctx={hud:{appendChild() {}},motion:true} as unknown as FieldContext
  const hud=new StoryHud(ctx,()=>{},()=>'')
  story.phase='drive'
  story.target=1
  story.distance=100
  hud.update(story,0)
  assert.equal(slot.hidden,true)
  story.target=2
  hud.update(story,0)
  assert.equal(slot.dataset.state,'catch')
  const roll=slot.querySelector('.wheel-roll').style as CSSStyleDeclaration
  assert.equal(roll.transform,undefined,'the first catch waits by the compass')
  story.wheelCaught=true
  hud.update(story,0)
  assert.equal(slot.dataset.state,'pinned')
  story.wheelCaught=false
  story.wheels++
  story.target++
  story.distance=450
  hud.update(story,0)
  assert.equal(slot.dataset.state,'toy')
  assert.match(slot.innerHTML,/wheel-fit/)
  hud.dispose()
  const resumed=new StoryHud(ctx,()=>{},()=>'')
  resumed.update(story,0)
  assert.doesNotMatch(slot.innerHTML,/wheel-fit/)
  story.distance=130
  resumed.update(story,0)
  assert.match(roll.transform,/rotate/)
  resumed.dispose()
  const still=new StoryHud({...ctx,motion:false},()=>{},()=>'')
  const before=roll.transform
  story.distance=40
  still.update(story,0)
  assert.equal(roll.transform,before)
  story.phase='outro'
  story.wheels=0
  still.update(story,0)
  assert.equal(slot.dataset.state,'finish')
  assert.match(slot.innerHTML,/wheel-toy/)
  still.dispose()
})

test('a solo or helper catch shows the two current bindings through a pin, role change and reset',t=>{
  const panel=storyPanel(t)
  const container={appendChild(){}} as unknown as HTMLElement
  const story=new StoryPlay(storyBook.find(c=>c.id==='rally')!,false)
  story.phase='drive'
  story.target=2
  story.distance=120
  for(const coop of [false,true]) {
    const controls={coop,hero:'aron' as const,driver:'aron' as StoryHero,helper:'joi' as StoryHero,
      label:(key:string):string=>key==='item'?'L1':'R1'}
    const seats=new StorySeatHud(container,controls,false)
    story.wheelCaught=false
    seats.update(true,wheelCue(story))
    const item=panel.querySelector('[data-seat-item]'),boost=panel.querySelector('[data-seat-boost]')
    assert.ok(!item.hidden&&!boost.hidden)
    assert.deepEqual([item.firstChild.textContent,boost.firstChild.textContent],['L1','R1'])
    story.wheelCaught=true
    if(coop){controls.driver='joi';controls.helper='aron'}
    controls.label=key=>key==='item'?'V':'Shift'
    seats.update(true,wheelCue(story))
    assert.equal(panel.dataset.wheel,'pinned')
    assert.deepEqual([item.firstChild.textContent,boost.firstChild.textContent],['V','Shift'])
    seats.update(true,'boost')
    assert.equal(panel.dataset.wheel,undefined)
    if(coop)assert.ok(item.hidden&&!boost.hidden)
    else assert.equal(panel.querySelector('.seat-bindings').innerHTML,'')
    seats.dispose()
  }
})
