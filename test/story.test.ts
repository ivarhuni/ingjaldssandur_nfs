import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { Group, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { road624 } from '../src/road-624'
import { Story } from '../src/story'
import { storyBook, storyCast } from '../src/story-book'
import { StoryHud, storyHudMarkup } from '../src/story-hud'
import { StoryPlay } from '../src/story-play'
import { StoryPage } from '../src/story-games'
import { storyPortrait } from '../src/story-portraits'
import { StoryControls, type StoryHero } from '../src/story-controls'
import { callPicture, twinePicture } from '../src/story-call'
import { Inputs } from '../src/input'
import type { Drive } from '../src/types'
import { MiniElement, miniDocument } from './mini-dom'

interface Shown {
  hidden:boolean, removed:boolean, textContent:string, innerHTML:string
  readonly dataset:Record<string,string|undefined>, readonly attributes:Map<string,string>, readonly firstChild:{textContent:string}
  querySelector(selector:string):Shown
  querySelectorAll(selector:string):Shown[]
}
// The panel is the first element that is made, and the first again once it was
// taken down. The scene, snowmobile, gate simulation, camera and all the events
// sent to the field host are real.
function storyPanel(t:TestContext) {
  miniDocument(t)
  let free=true
  const panel=Object.assign(new MiniElement('div'),{removed:false,remove() {panel.removed=free=true}})
  Object.assign(document,{createElement:(tag:string)=>{
    if(!free||tag!=='div')return new MiniElement(tag)
    free=false
    panel.attributes.clear()
    panel.replaceChildren()
    return panel
  }})
  return panel as unknown as Shown
}

test('story page faces follow both players through a swap and a controller remap',t=>{
  const panel=storyPanel(t)
  let driver:StoryHero='aron',tool='L1'
  const ctx={
    hud:{appendChild() {}}, driverHero:()=>driver,
    hint:(key:string)=>key==='item'?tool:driver==='aron'?'W':'R2',
  } as unknown as FieldContext
  const hud=new StoryHud(ctx)
  const story=new StoryPlay(storyBook[0],false)
  story.phase='drive'
  story.step=1
  story.game=new StoryPage(story.chapter.id,false)
  const helperFace=panel.querySelector('[data-helper-face]')
  const key=(selector:string)=>panel.querySelector(selector).textContent
  hud.update(story,0,false)
  assert.equal(helperFace.innerHTML,'')
  const check=(helper:StoryHero)=>{
    hud.update(story,0,true)
    const face=new MiniElement('span')
    face.innerHTML=storyPortrait(helper)
    assert.equal(helperFace.innerHTML,face.innerHTML)
    assert.equal(helperFace.attributes.get('aria-label'),storyCast[helper].name)
    assert.equal(key('[data-help]'),tool)
  }
  check('joi')
  tool='L2'
  check('joi')
  driver='joi'
  tool='V'
  check('aron')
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
    hud:{appendChild:(node:unknown)=>assert.equal(node,panel)} as unknown as HTMLElement,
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
  const mode=new Story(ctx,chapter,false)
  const input:Drive={throttle:1,steer:0,brake:0,clutch:0,handbrake:false,
    shiftUp:false,shiftDown:false,reset:false,boost:false}
  assert.equal(panel.dataset.phase,'intro')
  mode.advance()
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
  assert.equal(boost,false,'a gate fires no nitro by itself')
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
        draw(){},trick(){},end(){}},chapter,false)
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

test('the beach drive lands all but the last sack on the open trailer and transfers one matching slot at a time',t=>{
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
      },trick(){chimes++},end(){}},chapter,false)
    const {story}=mode
    const sacks=root.getObjectsByProperty('name','Tied sack')
    const bags=root.getObjectsByProperty('name','Heim · tied bag')
    assert.equal(sacks.length,5)
    assert.equal(bags.length,5)
    assert.ok(sacks.every(s=>!s.visible))
    const input={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,
      shiftUp:false,shiftDown:false,reset:false,helper,item:false}
    while(story.phase==='intro')mode.advance()
    const ledger=[0],heights:number[][]=[[],[],[],[],[]]
    let page=false,replayed=false
    for(let n=0;n<60*150 && story.phase==='drive';n++) {
      input.item=early && story.canHelp
      const before=story.cargo
      mode.update(1/60,input)
      const count=sacks.filter(s=>s.visible).length
      if(count!==ledger.at(-1))ledger.push(count)
      for(const [i,sack] of sacks.entries()) {
        const aboard=story.step===0?i<story.target:story.cargo>0&&story.progress<=(i+.5)/5
        assert.equal(sack.visible,aboard,'trailer slot '+i)
        assert.equal(bags[i].visible,!aboard,'shore or skip slot '+i)
        if(!motion||story.step||i!==story.target-1)assert.equal(sack.position.y,0)
      }
      if(story.cargo>before) {
        const sack=sacks[before]
        assert.equal(sack.position.y,motion&&before<4?.43:0)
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
        assert.equal(count,5,'the final sack is already aboard under the page')
        page=true
      } else if(page && !replayed) {
        assert.ok(story.replayPage())
        replayed=true
      }
    }
    assert.equal(story.phase,'outro')
    assert.ok(page&&replayed)
    assert.equal(chimes,6)
    assert.deepEqual(ledger,[0,1,2,3,4,5,4,3,2,1,0])
    if(motion)for(const h of heights.slice(0,4)){
      assert.ok(h[8]>.28 && h[8]<h[0])
      assert.ok(h[17]<.015 && h[23]>.05 && h[23]<.06)
      assert.ok(h.slice(30).every(y=>y===0))
    }
    mode.dispose()
  }
})

test('when a song ends the page, the two of the closing picture stand nowhere a second time',t=>{
  storyPanel(t)
  const chapter=storyBook.find(c=>c.id==='bonfire')!
  const car=cars.find(c=>c.id===chapter.car)!
  const root=new Group()
  let ends=0
  const mode=new Story({root,car,track:road624,winter:chapter.winter,light:chapter.light,motion:true,
    tune:makeTune,ground:drivingSurface(road624),hud:{appendChild(){}} as unknown as HTMLElement,
    draw(){},trick(){},end(){ends++}},chapter,false)
  const input={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,
    shiftUp:false,shiftDown:false,reset:false}
  const pair=root.getObjectByName('Heim · parked family')!
  while(mode.story.phase==='intro')mode.advance()
  for(let n=0;n<60*200 && !(mode.story.phase==='outro'&&pair.visible);n++)mode.update(1/60,input)
  assert.equal(pair.visible,true)
  // This is how the verse at the fire closes the page.
  mode.story.close()
  mode.update(1/60,input)
  assert.equal(ends,1)
  assert.equal(pair.visible,false)
  assert.equal(mode['model'].root.visible,true,'their car is there for the dance')
  mode.dispose()
})

test('alone there is one key sign on the glass, the pedal, also while a sheep could be called',t=>{
  const panel=storyPanel(t)
  const host=Object.assign(new EventTarget(),{
    navigator:{getGamepads:()=>[]},localStorage:{getItem:()=>null}
  }) as unknown as Window
  const crew=new StoryControls(new Inputs(host),'aron',false)
  const ctx={hud:{appendChild(){}},hint:(key:Parameters<StoryControls['label']>[0])=>crew.label(key)} as unknown as FieldContext
  assert.ok(!storyHudMarkup().includes('data-pen-hint'))
  const hud=new StoryHud(ctx)
  const story=new StoryPlay(storyBook[0],false)
  story.phase='drive'
  story.step=1
  for(const cue of ['demo','tap','call'] as const) {
    story.penCue=cue
    hud.update(story,0)
    const keys=panel.querySelectorAll('.glass-key').filter(key=>!key.hidden)
    assert.deepEqual(keys.map(key=>key.querySelector('kbd').textContent),['W'])
  }
  hud.dispose()
  crew.dispose()
})

/** The same drawing, however its tags were closed. */
const plain=(svg:string)=>svg.replace(/\/>|><\/\w+>/g,'>').replace(/\s+/g,' ')
test('the second of two sees what their key does and which it is, on the one cap, through pad remaps and swaps',t=>{
  const panel=storyPanel(t)
  for(const [id,key,remapped] of [['DualSense Wireless Controller','L1','R1'],['Nintendo Switch Pro Controller','L','R'],['','Enter','V']]) {
    const pad={id,index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:18},()=>({pressed:false,value:0}))}
    const host=Object.assign(new EventTarget(),{
      navigator:{getGamepads:()=>id?[pad]:[]},localStorage:{getItem:()=>null}
    }) as unknown as Window
    const input=new Inputs(host)
    input.poll()
    const crew=new StoryControls(input,'aron',true)
    const hud=new StoryHud({hud:{appendChild(){}},hint:(action:Parameters<StoryControls['label']>[0])=>crew.label(action)} as unknown as FieldContext)
    const story=new StoryPlay(storyBook[0],false)
    story.phase='drive'
    story.step=1
    const theirs=()=>panel.querySelectorAll('.glass-key').filter(node=>!node.hidden&&node.dataset.seat==='helper')
      .map(node=>[node.querySelector('kbd').textContent,plain(node.querySelector('i').innerHTML)===plain(callPicture),node.dataset.hand!==undefined])
    hud.update(story,0,true)
    assert.deepEqual(theirs(),[],'a key without a job')
    story.penCue='demo'
    hud.update(story,0,true)
    assert.deepEqual(theirs(),[[key,true,true]],'the hand shows it first')
    if(id)input.assignments('controller',input.devices[0]).item!.index=5
    else crew.swap()
    story.penCue='tap'
    hud.update(story,0,true)
    assert.deepEqual(theirs(),[[remapped,true,false]])
    hud.update(story,0,false)
    assert.deepEqual(theirs(),[],'alone the game does it')
    hud.dispose()
    crew.dispose()
  }
})

test('the twine has its picture over the key of the second one until it is on the roll',t=>{
  const panel=storyPanel(t)
  const hud=new StoryHud({hud:{appendChild(){}},hint:(action:string)=>action==='item'?'V':'W'} as unknown as FieldContext)
  const story=new StoryPlay(storyBook.find(c=>c.id==='bale')!,false)
  story.phase='drive'
  story.distance=20
  const over=()=>panel.querySelectorAll('.glass-key').filter(node=>!node.hidden&&node.dataset.seat==='helper').map(node=>plain(node.querySelector('i').innerHTML))
  hud.update(story,0,true)
  assert.equal(story.baleCue,'bale')
  assert.deepEqual(over(),[plain(twinePicture)])
  story.baleReady=true
  hud.update(story,0,true)
  assert.deepEqual(over(),[],'no second prompt for a row that has its twine')
  hud.dispose()
})

test('with no voice and no key every opening and ending line leaves by itself',t=>{
  storyPanel(t)
  for(const id of ['rally','rubbish'] as const) {
    const chapter=storyBook.find(c=>c.id===id)!
    const car=cars.find(c=>c.id===chapter.car)!
    let ends=0
    const mode=new Story({root:new Group(),car,track:road624,winter:chapter.winter,light:chapter.light,
      motion:false,tune:makeTune,ground:drivingSurface(road624),hud:{appendChild(){}} as unknown as HTMLElement,
      draw(){},trick(){},end(){ends++}},chapter,false)
    const input:Drive={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,
      shiftUp:false,shiftDown:false,reset:false}
    mode.sagaBusy=true
    for(let i=0;i<20*20;i++)mode.update(.05,input)
    assert.equal(mode.story.lineIndex,0,'a scene of its own holds the line')
    mode.sagaBusy=false
    let seconds=0
    for(;mode.story.phase==='intro' && seconds<60;seconds+=.05)mode.update(.05,input)
    assert.equal(mode.story.phase,'drive',id)
    for(;!ends && seconds<200;seconds+=.05)mode.update(.05,input)
    assert.equal(ends,1,id+' ends on a held pedal alone')
    mode.dispose()
  }
})
