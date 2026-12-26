import assert from 'node:assert/strict'
import test, {type TestContext} from 'node:test'
import { StoryPage } from '../src/story-games'
import { FeedHand } from '../src/story-feed-hand'
import { pausedPage, StoryHud } from '../src/story-hud'
import { StoryPlay } from '../src/story-play'
import { storyBook } from '../src/story-book'
import type { FieldContext } from '../src/field'
import type { Drive } from '../src/types'

const idle:Drive={throttle:0,steer:0,brake:0,clutch:0,boost:false,handbrake:false,reset:false,shiftUp:false,shiftDown:false}
const nose=(x:number)=>({x,y:213})

function dinner(hz=60,motion=true) {
  const notes:number[]=[]
  const page=new StoryPage('feed',motion,n=>notes.push(n))
  const frame=(controls:Partial<Drive>={})=>page.update(1/hz,{...idle,...controls})
  const wait=(seconds:number)=>{
    for(let i=0;i<Math.round(seconds*hz);i++)frame()
  }
  const drag=(from:number,to:number,seconds:number)=>{
    const ticks=Math.round(seconds*hz)
    for(let i=0;i<ticks;i++){
      page.move(nose(from+(to-from)*i/ticks))
      frame()
    }
    page.move(nose(to))
  }
  return {page,frame,wait,drag,notes}
}

test('a quick sweep preserves both endpoints and every rack between ticks',()=>{
  for(const [from,to,order] of [[185,775,[0,1,2]],[775,185,[2,1,0]],[185,480,[0,1]]] as const){
    const hand=new FeedHand()
    hand.press(from)
    hand.move(to)
    hand.release()
    assert.deepEqual(hand.line,order)
    assert.deepEqual(hand.bites,[0,0,0])
    const {page,notes,wait}=dinner(10)
    page.press(nose(from))
    page.release(nose(to))
    wait(4)
    assert.equal(notes.length,order.length)
    assert.equal(page.play.score,0)
    // One bite each on the visited racks. Two more there must finish them.
    for(const i of order)for(let n=0;n<2;n++){
      page.press(nose(185+i*295))
      page.release()
    }
    wait(6)
    assert.equal(page.play.score,order.length)
  }
})

test('a moving mitten shares once on slow sweeps, even when resting at the middle rack',()=>{
  for(const hz of [10,30,60,120])for(const motion of [true,false])for(const seconds of [.4,1.5,3]){
    const {page,wait,notes,drag}=dinner(hz,motion)
    page.press(nose(185))
    drag(185,480,seconds/2)
    wait(2)
    assert.equal(notes.length,2)
    drag(480,775,seconds/2)
    page.release()
    wait(3)
    assert.equal(notes.length,3)
    assert.equal(page.play.score,0)
  }
})

test('three fast passes fill nine places in order, without extra bites on jitter or overshoot',()=>{
  const h=new FeedHand()
  h.press(185)
  h.move(775)
  h.move(744)
  h.move(775)
  h.move(185)
  h.move(775)
  h.move(-22)
  assert.deepEqual(h.line,[0,1,2,2,1,0,0,1,2])
  for(const hz of [10,30,60,120]){
    const {page,notes,drag,wait}=dinner(hz)
    page.press(nose(185))
    drag(185,775,.2)
    drag(775,185,.2)
    drag(185,775,.2)
    page.release()
    assert.ok(page.play.score<3)
    wait(9)
    assert.ok(page.won)
    assert.equal(notes.length,9)
  }
})

test('a full rack redirects a tap but never sends sweep food to an unvisited sheep',()=>{
  const hand=new FeedHand()
  hand.bites[0]=3
  hand.press(185)
  hand.move(480)
  hand.release()
  assert.deepEqual(hand.line,[1])
  hand.press(185)
  hand.release()
  assert.deepEqual(hand.line,[1,1])
  const {page,wait}=dinner()
  for(let i=0;i<3;i++){page.press(nose(185));page.release()}
  wait(3)
  assert.equal(page.play.score,1)
  page.press(nose(185))
  wait(6)
  assert.ok(page.won)
})

test('a resting finger lets a partner steer the next bite, including a fresh tap',()=>{
  for(const item of [false,true]){
    const {page,frame,wait,notes}=dinner()
    page.press(nose(185))
    wait(.2)
    frame({steer:1,item})
    wait(1.2)
    page.release()
    wait(1)
    // The second bite is on the next rack, not a repeat on the first.
    const bites=(page.play as unknown as {count:number[]}).count
    assert.equal(bites[0],1)
    assert.ok(bites[1]>=1)
    // A finger that only rests is like a pedal that stays down: a sheep is heard when it is full. A tap is heard at once.
    assert.deepEqual(notes.slice(0,2),item?[493.88,493.88]:[493.88])
  }
})

test('cancel and pause stop pointer repeats, retaining already offered bites only',()=>{
  for(const pause of [false,true]){
    const {page,wait,notes}=dinner()
    page.press(nose(185))
    wait(.1)
    if(pause)pausedPage({querySelector:()=>null} as unknown as HTMLElement,{querySelector:()=>null} as unknown as HTMLElement,page)
    else page.release(undefined,true)
    page.release(nose(775))
    wait(8)
    assert.equal(notes.length,1)
    assert.equal(page.play.score,0)
  }
})

test('taps and a held pedal share one clock: every sheep starts hungry and chews the last bite longest',()=>{
  for(const hz of [10,30,60,120]){
    const {page,frame,notes}=dinner(hz)
    const bites=[.62,.74,.98].reduce((sum,s)=>sum+Math.ceil(s*hz-1e-6),0)
    for(let i=0;i<3*bites-1;i++)frame({throttle:1})
    assert.equal(page.won,false)
    frame({throttle:1})
    assert.ok(page.won)
    assert.equal(notes.length,3,'the pedal only stays down: one sound for each full sheep')
    const trio=dinner(hz)
    let i=0
    for(;i<hz*4&&trio.notes.length<3;i++){
      const index=[0,Math.round(.2*hz),Math.round(.4*hz)].indexOf(i)
      if(index!==-1){trio.page.press(nose(185+index*295));trio.page.release()}
      trio.frame()
    }
    assert.equal(i,hz===10?16:hz===30?46:hz===60?91:182)
  }
})

function handControls(t:TestContext,id:'feed'|'rubbish'){
  class Node extends EventTarget {
    nodes=new Map<string,Node>()
    readonly children:Node[]=[]
    get firstElementChild(){return this.querySelector('*')}
    dataset={}
    style={setProperty(){}}
    clientWidth=960
    hidden=false
    querySelector(selector:string):Node{
      if(!this.nodes.has(selector))this.nodes.set(selector,new Node())
      return this.nodes.get(selector)!
    }
    setAttribute(){}
    toggleAttribute(){}
    hasAttribute(){return false}
    getContext(){return null}
    getBoundingClientRect(){return {left:0,top:0,width:960,height:480}}
    setPointerCapture(){}
    appendChild(){}
    send(type:string,extra:object={}){
      const e=Object.assign(new Event(type,{cancelable:true}),{
        isPrimary:true,pointerId:3,button:0,buttons:1,clientX:185,clientY:213,key:' ',detail:0,
      },extra)
      return this.dispatchEvent(e)
    }
  }
  const original=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'document',original)
    else Reflect.deleteProperty(globalThis,'document')
  })
  const root=new Node(),hud=new Node()
  let made=0
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>made++?new Node():root}})
  const panel=new StoryHud({hud} as unknown as FieldContext)
  const story=new StoryPlay(storyBook.find(c=>c.id===id)!,false)
  story.phase='drive'
  story.step=1
  const point=root.querySelector('canvas'),play=root.querySelector('.story-page-play')
  return {point,play,panel,story,hud}
}

test('a released box follows the actual canvas endpoint even without a final move event',t=>{
  const {point,panel,story}=handControls(t,'rubbish')
  const notes:number[]=[]
  const page=story.game=new StoryPage('rubbish',true,hz=>notes.push(hz))
  panel.update(story,0)
  const step=()=>page.update(1/60,idle)
  point.send('pointerdown',{clientX:480})
  point.send('pointerup',{clientX:480})
  for(let i=0;i<120;i++)step()
  assert.equal(page.play.score,1)
  notes.length=0
  point.send('pointerdown',{clientX:480,clientY:103})
  step()
  point.send('pointermove',{clientX:602})
  step()
  point.send('pointerup',{clientX:752})
  point.send('lostpointercapture')
  for(let i=0;i<120;i++)step()
  assert.equal(page.play.score,2)
  assert.deepEqual(notes,[587.33])
})

test('the play button releases only its own key, even during a sweep or replay',t=>{
  const {point,play,panel,story,hud}=handControls(t,'feed')
  for(const release of ['before','during','replay']){
    const a=dinner()
    story.game=a.page
    panel.update(story,0)
    play.send('keydown')
    a.wait(1/60)
    if(release==='before')play.send('keyup')
    const current=release==='replay'?dinner():a
    story.game=current.page
    panel.update(story,0)
    point.send('pointerdown')
    play.send('blur')
    play.send('keyup')
    play.send('click')
    point.send('pointermove',{clientX:775})
    point.send('pointerup',{clientX:775})
    current.wait(5)
    assert.equal(current.notes.length,release==='replay'?3:4)
    assert.equal(current.page.play.score,0)
  }
  assert.ok(point.send('touchend'))
  hud.hidden=true
  assert.equal(point.send('touchend'),false,'lift over the pause menu cannot generate a click')
  assert.ok(hud.send('touchend'),'fresh touches outside the page stay native')
})
