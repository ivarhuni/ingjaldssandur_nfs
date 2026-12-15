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
import type { StoryHero } from '../src/story-controls'
import type { Drive } from '../src/types'

// A small DOM surface for StoryHud. The scene, snowmobile, gate simulation,
// camera and all the events sent to the field host are real.
class ElementStub extends EventTarget {
  dataset:Record<string,string>={}
  style={}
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
