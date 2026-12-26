import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { Group, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import type { Cutscene } from '../src/cutscene'
import { SceneField } from '../src/cutscene-field'
import { bioEntry, bioPage, seenReels } from '../src/cutscene-page'
import { forgetSeen, markSeen, readSeen, seenKey } from '../src/cutscene-seen'
import { settle, type SetBuilder } from '../src/cutscene-set'
import { restingCard, CutsceneUi } from '../src/cutscene-ui'
import { screenAt } from '../src/cutscene-timeline'
import { films, reelFor, type Film } from '../src/cutscenes'
import { iFyrra, yearTurns } from '../src/cutscenes/i-fyrra'
import type { FieldContext } from '../src/field'
import { driverPortrait } from '../src/driver-art'
import { drivingSurface } from '../src/field-session'
import { setLanguage } from '../src/i18n'
import { Inputs } from '../src/input'
import { road624 } from '../src/road-624'
import { Story } from '../src/story'
import { storyBook } from '../src/story-book'
import { StoryControls } from '../src/story-controls'
import { chaseView, framing } from '../src/story-chase'
import { makeView } from '../src/cutscene-camera'
import type { Drive, VehicleModel } from '../src/types'
import { makeVehicle } from '../src/vehicle'
import { storyVoiceId } from '../src/story-voice'

const pen:object=new Proxy({},{get:(_,key)=>key==='canvas'?undefined:(..._args:unknown[])=>key==='measureText'?{width:10}
  :key==='getImageData'?{data:new Uint8ClampedArray(4)}:{addColorStop(){}},set:()=>true})
// Enough of a document for the two screen layers.
class Node extends EventTarget {
  dataset:Record<string,string>={}
  values=new Map<string,string>()
  style={setProperty:(k:string,v:string)=>{this.values.set(k,v)},getPropertyValue:(k:string)=>this.values.get(k)??''}
  hidden=false
  html=''
  textContent=''
  removed=false
  private first?:Node
  get firstChild():Node {return this.first??=new Node()}
  get firstElementChild():Node {return this.firstChild}
  private readonly found=new Map<string,Node>()
  private readonly kids:Node[]=[]
  readonly children=new Proxy(this.kids,{get:(kids,key)=>typeof key==='string'&&/^\d+$/.test(key)?kids[+key]??=new Node():Reflect.get(kids,key)})
  get innerHTML() {return this.html}
  set innerHTML(v:string) {this.html=v}
  replaceChildren() {this.html=''}
  querySelector(name:string) {
    if(!this.found.has(name))this.found.set(name,new Node())
    return this.found.get(name)!
  }
  appended:Node[]=[]
  append(node:Node) {this.appended.push(node)}
  appendChild(node:Node) {this.appended.push(node)}
  setAttribute() {}
  hasAttribute() {return false}
  toggleAttribute() {}
  // Signs and plates are painted on a canvas nobody looks at here.
  getContext() {return pen}
  width=1
  height=1
  remove() {this.removed=true}
}
function page(t:TestContext) {
  const original=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'document',original)
    else Reflect.deleteProperty(globalThis,'document')
    forgetSeen()
    setLanguage('en')
  })
  const path=Object.getOwnPropertyDescriptor(globalThis,'Path2D')
  t.after(()=>{if(path)Object.defineProperty(globalThis,'Path2D',path);else Reflect.deleteProperty(globalThis,'Path2D')})
  Object.defineProperty(globalThis,'Path2D',{configurable:true,value:function() {return pen}})
  const made:Node[]=[]
  Object.defineProperty(globalThis,'document',{configurable:true,value:{documentElement:{lang:''},createElement:()=>{const n=new Node();made.push(n);return n}}})
  return made
}

const ground=drivingSurface(road624)
const idle:Drive={throttle:0,steer:0,brake:0,clutch:0,handbrake:false,shiftUp:false,shiftDown:false,reset:false,boost:false}
type Frame={eye:Vector3,aim:Vector3,fov:number,speed:number,model?:VehicleModel}
function context(car:string,light:FieldContext['light'],winter:boolean,extra:Partial<FieldContext>={}) {
  const frames:Frame[]=[], hud=new Node()
  const ctx={root:new Group(),car:cars.find(c=>c.id===car)!,track:road624,winter,light,motion:true,tune:makeTune,ground,
    hud:hud as unknown as HTMLElement,end(){},trick(){},
    draw:(eye,aim,fov,_dt,model,speed)=>frames.push({eye:eye.clone(),aim:aim.clone(),fov,speed:speed??0,model}),...extra} as FieldContext
  return {ctx,frames,hud}
}

test('a reel runs from its first film through its cards and hands over once',t=>{
  page(t)
  const said:string[]=[]
  const {ctx,frames}=context('cx30','aurora',true,{film:()=>({
    frame(){},stop(){},voice:{play:id=>said.push(id),clear(){},position:undefined}
  })})
  let after=0
  // Keep exercising a two-film reel after A1 incorporates the cards in Myrkrið.
  const [first]=reelFor('sheep','before')!.films
  const reel=[first,{scene:yearTurns,set:first.set}]
  const field=new SceneField(ctx,reel,'sheep',()=>after++)
  assert.equal(field.phase,'scene')
  const scenes=new Set<string>()
  let n=0
  for(;!after && n<60*40;n++) {scenes.add(field.scene.id);field.advance();field.update(1/60,idle)}
  assert.deepEqual([...scenes],['i-fyrra','year-turns'],'Confirm does not cut a film short')
  assert.ok(Math.abs(n/60-(iFyrra.total+yearTurns.total))<.2)
  const before=frames.length
  field.update(1/60,idle)
  assert.equal(after,1)
  assert.equal(frames.length,before)
  // Both are remembered, so next time a short hold leaves them.
  assert.deepEqual(readSeen(undefined).sort(),['i-fyrra','year-turns'])
  assert.deepEqual(said.slice(-2),['s01-myrkrid-1','title-vorid-eftir'])
  field.dispose()
})

test('a held pedal or the pause menu leaves the whole reel, cards too',t=>{
  page(t)
  const {films:reel}=reelFor('sheep','before')!
  for(const way of ['pedal','menu'] as const) {
    const pedals={aron:0,joi:0}
    const {ctx}=context('cx30','aurora',true,{heroPedals:()=>pedals})
    let after=0
    const field=new SceneField(ctx,reel,'sheep',()=>after++)
    for(let i=0;i<60*4;i++)field.update(1/60,idle)
    if(way==='menu')field.skip()
    // The driver's own throttle is idle: it is the other seat that holds.
    else {pedals.joi=1;for(let i=0;i<60*1.7;i++)field.update(1/60,idle)}
    assert.equal(after,1,way)
    assert.equal(field.scene.id,'i-fyrra')
    field.skip()
    assert.equal(after,1)
    field.dispose()
    forgetSeen()
  }
})

// An opening in the chapter's own world, staged with nothing but its vehicle.
const seconds=8
const opening=(id:string,cues:readonly string[],speed=9):Film=>{
  const at={x:0,z:0,yaw:0}
  const scene:Cutscene={...iFyrra,id:'test-'+id,world:undefined,total:seconds,handoff:{vehicle:'cx30',mark:'hall.exit',speed,liveAt:seconds-.8},cast:['car'],
    shots:[{t0:0,dur:seconds,cam:{kind:'car',on:'car',from:[-3,1.4,-6],aim:[0,1,5],fov:40,move:'hold'},
      lines:cues.map((cue,i)=>({t:1+i*3.5,cue,who:'arelia',via:'room',is:'Jæja',en:'Well',hold:1}))}]}
  const set:SetBuilder=(ctx,_scene,own)=>{
    assert.ok(own,'a chapter lends its own vehicle')
    const speedAt=(t:number)=>speed*Math.min(1,t/6)
    const root=new Group()
    ctx.root.add(root)
    const pose=(t:number)=>{
      const s=t<6?speed*t*t/12:speed*3+speed*(t-6)
      const x=at.x+s,z=at.z
      return {x,z,yaw:Math.PI/2}
    }
    return {root,driver:own,ground:ctx.ground,rides:who=>who==='car',speed:speedAt,
      pose:(_id,t)=>{const p=pose(t);return settle(own,ctx.ground,p.x,p.z,p.yaw)},
      look:(_id,t,out)=>{const p=pose(t);return out.set(p.x,ctx.ground(p.x,p.z)+1,p.z)},
      frame(t){const p=pose(t);settle(own,ctx.ground,p.x,p.z,p.yaw)}}
  }
  return {scene,set}
}
const place=(chapter:typeof storyBook[number])=>context(chapter.car,chapter.light,chapter.winter)

test('a chapter whose opening is a film drives on from its last frame at its speed',t=>{
  page(t)
  const chapter=storyBook.find(c=>c.id==='sheep')!
  const {ctx,frames}=place(chapter)
  const mode=new Story(ctx,chapter,false,opening('sheep',['sheep-intro-1','sheep-intro-2']))
  assert.ok(mode.filming)
  mode.advance()
  mode.lineEnded()
  assert.equal(mode.story.lineIndex,0,'a conversation does not run behind the film')
  let n=0
  for(;mode.filming && n<60*20;n++)mode.update(1/60,idle)
  assert.ok(Math.abs(n/60-seconds)<.1)
  assert.equal(mode.story.phase,'drive')
  assert.equal(mode.story.carried,false,'both lines were heard')
  assert.equal(mode.run.speed,9)
  // The camera of the film's end and of the first moment of the drive.
  const [film,drive]=frames.slice(-2)
  assert.equal(film.model,drive.model,'the same vehicle')
  assert.ok(film.eye.distanceTo(drive.eye)<.05,'the lens jumped '+film.eye.distanceTo(drive.eye))
  assert.ok(film.aim.distanceTo(drive.aim)<.05)
  const chase=makeView(),{x,z,yaw}=mode.run
  chaseView({x,z,h:drive.model!.root.position.y,bearing:yaw,speed:9},framing('sheep'),ground,chase)
  assert.ok(drive.eye.distanceTo(chase.eye)<.05)
  const from=mode.run.x
  for(let i=0;i<30;i++)mode.update(1/60,{...idle,throttle:1})
  assert.ok(mode.run.x>from+2.5,'it rolls on')
  mode.dispose()
})

test('the blackout hands its final chase frame to a moving sheep drive with both greetings on the radio',t=>{
  page(t)
  const chapter=storyBook.find(c=>c.id==='sheep')!
  // A short stand-in keeps the core test playable before A1 is registered.
  const stand=opening('sheep',[],6)
  const film:Film=films['s01-myrkrid']??{scene:{...stand.scene,id:'s01-myrkrid'},
    set:(ctx,scene)=>stand.set(ctx,scene,makeVehicle(ctx.car,ctx.tune(ctx.car)))}
  for(const skip of [false,true]) {
    const night=context('cx30','aurora',false)
    const reel=new SceneField(night.ctx,[film],'sheep',()=>{})
    assert.equal(reel.handoff,undefined,'leaving early cannot launch a drive')
    if(skip)reel.skip()
    else reel.update(film.scene.total,idle)
    const last=night.frames.at(-1)!,handoff=reel.handoff!
    assert.equal(handoff.speed,6)
    reel.dispose()
    const {ctx,frames}=place(chapter)
    const mode=new Story({...ctx,sagaOpening:film.scene.id,sagaHandoff:handoff},chapter,true)
    const first=frames[0]
    assert.equal(mode.story.phase,'drive')
    assert.equal(first.speed,last.speed)
    assert.equal(first.fov,last.fov)
    assert.ok(first.eye.distanceTo(last.eye)<.05,'the two chase lenses match')
    assert.ok(first.aim.distanceTo(last.aim)<.05,'no tilt toward a dialogue panel')
    for(const cue of ['sheep-intro-1','sheep-intro-2']) {
      assert.equal(storyVoiceId(mode.story),cue)
      assert.equal(mode.story.overRadio,true)
      mode.lineEnded()
    }
    assert.equal(storyVoiceId(mode.story),'sheep-drive-1')
    const {x,z}=mode.run
    for(let i=0;i<15;i++)mode.update(1/60,{...idle,throttle:1})
    assert.ok(Math.hypot(x-mode.run.x,z-mode.run.z)>1)
    mode.dispose()
  }
})

test('lines a skipped opening did not reach come over the radio on the road',t=>{
  page(t)
  const chapter=storyBook.find(c=>c.id==='sheep')!
  const pedals={aron:0,joi:0}
  const {ctx}=context(chapter.car,chapter.light,chapter.winter,{heroPedals:()=>pedals})
  const mode=new Story(ctx,chapter,false,opening('sheep',['sheep-intro-1','sheep-intro-2']))
  // Past the first line and the three seconds, not yet at the second line.
  for(let i=0;i<60*3.1 && mode.filming;i++)mode.update(1/60,idle)
  pedals.aron=1
  let n=0
  for(;mode.filming && n<600;n++)mode.update(1/60,idle)
  assert.ok(n>80 && n<100,'held for '+n/60)
  assert.equal(mode.story.phase,'drive')
  assert.equal(mode.run.speed,9)
  // 4.6 s in: the second line (4.5 s) had just begun, so both were started.
  assert.equal(mode.story.carried,false)
  mode.dispose()
  forgetSeen()
  pedals.aron=0
  const late=opening('late',['sheep-intro-1'])
  const [shot]=late.scene.shots
  Object.assign(shot,{lines:[...shot.lines!,{t:7,cue:'sheep-intro-2',who:'kristjan',via:'room',is:'Jæja',en:'Well',hold:1}]})
  const again=new Story(ctx,chapter,false,late)
  for(let i=0;i<60*3.1;i++)again.update(1/60,idle)
  pedals.aron=1
  while(again.filming)again.update(1/60,idle)
  assert.deepEqual([again.story.phase,again.story.carried,again.story.lineIndex,again.story.overRadio],['drive',true,1,true])
  again.lineEnded()
  assert.equal(again.story.carried,false)
  again.dispose()
})

test('a chapter resumed on the road opens without its film, and one that starts with a page stays parked',t=>{
  page(t)
  const chapter=storyBook.find(c=>c.id==='sheep')!
  const saved=JSON.stringify({completed:[],active:null,checkpoints:{sheep:{id:'sheep',step:0,target:1}}})
  const store=Object.getOwnPropertyDescriptor(globalThis,'window')
  Object.defineProperty(globalThis,'window',{configurable:true,value:{localStorage:{getItem:(k:string)=>k==='sandur.story.year.v1'?saved:null,setItem(){}}}})
  t.after(()=>{if(store)Object.defineProperty(globalThis,'window',store);else Reflect.deleteProperty(globalThis,'window')})
  const mode=new Story(place(chapter).ctx,chapter,true,opening('sheep',[]))
  assert.equal(mode.filming,false)
  assert.equal(mode.story.phase,'drive')
  mode.dispose()
  const ctx={...place(chapter).ctx,sagaOpening:'s01-myrkrid',sagaHandoff:{x:8,z:2,yaw:1,speed:6}}
  const resume=new Story(ctx,chapter,true)
  assert.equal(resume.story.target,1)
  assert.equal(resume.story.carried,false)
  assert.equal(resume.run.speed,0)
  resume.dispose()
  const retry=new Story(place(chapter).ctx,chapter,false)
  assert.equal(retry.story.phase,'intro')
  assert.equal(retry.run.speed,0)
  retry.dispose()
})

test('a film can tell a chapter’s ending, and the chapter finishes once',t=>{
  page(t)
  const chapter=storyBook.find(c=>c.id==='sheep')!
  let ends=0
  const {ctx}=context(chapter.car,chapter.light,chapter.winter,{end(){ends++}})
  const ending=opening('ending',[])
  const mode=new Story(ctx,chapter,false,undefined,ending)
  while(mode.story.phase==='intro')mode.advance()
  mode.story.phase='outro'
  mode.run.speed=0
  mode.update(1/60,idle)
  assert.ok(mode.filming)
  for(let i=0;i<60*20 && mode.filming;i++)mode.update(1/60,idle)
  assert.equal(ends,1)
  mode.update(1/60,idle)
  assert.equal(ends,1)
  mode.dispose()
})

test('each hero keeps a pedal of their own while nobody drives',()=>{
  const host=Object.assign(new EventTarget(),{navigator:{getGamepads:()=>[]},localStorage:{getItem:()=>null}}) as unknown as Window
  const input=new Inputs(host)
  const key=(code:string,down=true)=>host.dispatchEvent(Object.assign(new Event(down?'keydown':'keyup',{cancelable:true}),{code,repeat:false}))
  const step=(crew:StoryControls)=>{input.poll();input.actions();const merged=input.drive();return crew.frame(merged,false)}
  const pair=new StoryControls(input,'aron',true)
  key('KeyW')
  assert.equal(step(pair).drive.throttle,0,'the car stands still')
  assert.deepEqual(pair.heroPedals,{aron:1,joi:0})
  key('KeyW',false);key('ArrowUp')
  step(pair)
  assert.deepEqual(pair.heroPedals,{aron:0,joi:1})
  pair.swap()
  step(pair)
  assert.deepEqual(pair.heroPedals,{aron:0,joi:1},'a swap trades the wheel, not the hands')
  key('ArrowUp',false)
  pair.dispose()
  const solo=new StoryControls(input,'joi',false)
  key('ArrowUp')
  step(solo)
  assert.deepEqual(solo.heroPedals,{aron:0,joi:1})
  solo.dispose()
})

test('seen films are remembered, also when storage refuses, and a broken save is an empty one',t=>{
  t.after(forgetSeen)
  forgetSeen()
  const data=new Map<string,string>([[seenKey,'{"no":1}']])
  const store={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v)}}
  assert.deepEqual(readSeen(store),[])
  markSeen('i-fyrra',store)
  markSeen('i-fyrra',store)
  assert.equal(data.get(seenKey),'["i-fyrra"]')
  forgetSeen()
  assert.deepEqual(readSeen(store),['i-fyrra'])
  data.set(seenKey,'not json')
  assert.deepEqual(readSeen(store),[])
  const closed={getItem:()=>{throw new Error('closed')},setItem:()=>{throw new Error('full')}}
  markSeen('year-turns',closed)
  assert.deepEqual(readSeen(closed),['year-turns'])
})

test('Bíó shows what this family has seen, named in their language, and nothing before that',t=>{
  t.after(()=>setLanguage('en'))
  assert.equal(bioEntry([]),'')
  assert.deepEqual(seenReels(['year-turns','gone']),[],'a card is no film of its own')
  assert.equal((bioPage([]).match(/data-act/g)??[]).length,0)
  for(const [language,title,door] of [['is','Í fyrra','Bíó'],['en','Last winter','Cinema']] as const) {
    setLanguage(language)
    const html=bioPage(['i-fyrra','year-turns'])
    assert.equal((html.match(/data-act="film-/g)??[]).length,1)
    assert.match(html,/data-act="film-i-fyrra"/)
    assert.ok(html.includes('<b>'+title+'</b>'))
    assert.ok(bioEntry(['i-fyrra']).includes(door))
    assert.match(bioEntry(['i-fyrra']),/data-act="films"/)
  }
  // The card that stays up while a chapter is built is the film's own.
  setLanguage('is')
  assert.match(restingCard(yearTurns.shots.at(-1)!.card),/Vorið eftir/)
  assert.doesNotMatch(restingCard(),/<h1>/)
})

test('the screen layer draws what the timeline says and clears up after itself',t=>{
  page(t)
  setLanguage('is')
  const parent=new Node(), ui=new CutsceneUi(parent as unknown as HTMLElement)
  const root=parent.appended[0]
  const part=(name:string)=>root.querySelector('.cutscene-'+name)
  ui.open(iFyrra)
  ui.show(screenAt(iFyrra,5),{ring:0,meter:.5,seen:false})
  const [name,words]=[part('caption').children[0],part('caption').children[1]]
  assert.deepEqual([name.textContent,words.textContent],['Mummi Sigurvins','Útvarp Sandur. Þetta er Neonnóttin!'])
  assert.equal(part('radio').hidden,false)
  assert.equal(root.values.get('--bars'),'1')
  assert.equal(part('skip').values.get('opacity'),'0','no ring until a pedal is held, the first time')
  ui.show(screenAt(iFyrra,8),{ring:.4,meter:0,seen:false})
  assert.equal(part('caption').hidden,true)
  assert.equal(part('radio').hidden,true)
  assert.equal(part('skip').values.get('--ring'),'0.4')
  ui.show(screenAt(yearTurns,1),{ring:0,meter:0,seen:true})
  assert.match(part('title').innerHTML,/aria-label="Neonnóttin".*class="spark"/s)
  assert.doesNotMatch(part('title').innerHTML,/624|cutscene-stamp/,'a dark sign stands alone')
  assert.ok(Number(part('title').values.get('--tube'))===0)
  assert.deepEqual([part('caption').children[0].textContent,part('caption').children[1].textContent],['Adda Langamma','Engin ljós. Engin Neonnótt.'])
  ui.show(screenAt(yearTurns,1.7),{ring:0,meter:0,seen:true})
  assert.ok(Number(part('title').values.get('--tube'))>.8)
  // The words go with the fade; the black behind them never thins.
  ui.show(screenAt(yearTurns,3.45),{ring:0,meter:0,seen:true})
  assert.ok(Number(part('title').values.get('--show'))<.2)
  assert.equal(part('title').values.get('opacity'),undefined)
  const film={...iFyrra,shots:[{...iFyrra.shots[0],card:{stamp:'neon' as const,is:'Í fyrra',en:'Last winter',shield:true}},...iFyrra.shots.slice(1)]}
  ui.show(screenAt(film,2),{ring:0,meter:0,seen:true})
  assert.match(part('title').innerHTML,/cutscene-stamp.*Í fyrra.*624/s)
  const duel={...yearTurns,shots:[{...yearTurns.shots[0],card:undefined,
    rivals:[{t:.2,dur:3 as const,who:'logi' as const,name:'Logi',machine:{is:'Lancer',en:'Lancer'}}],badges:[{t:.1,who:'joi' as const,tool:'wrench' as const},{t:.2,who:'kristjanG' as const,tool:'blade' as const}],
    lines:[{t:1,cue:'x',who:'sigurvins' as const,via:'radio' as const,is:'Logi glottir: Komdu!',en:'Logi grins: Come on!',hold:2,shown:{who:'logi' as const,is:'Komdu!',en:'Come on!'}}]}]} as unknown as Cutscene
  ui.show(screenAt(duel,1.6),{ring:0,meter:0,seen:false})
  assert.match(part('rivals').innerHTML,/kappakort.*aria-label="Logi"/s)
  assert.equal((part('badges').innerHTML.match(/cutscene-badge/g)??[]).length,2)
  assert.deepEqual([part('caption').children[0].textContent,part('caption').children[1].textContent],['Logi','Komdu!'])
  // The motorcyclist wears the face of the racing roster, never langafi's.
  assert.ok(part('badges').innerHTML.includes(driverPortrait('kristjan')))
  assert.equal(part('title').hidden,true)
  ui.close()
  assert.equal(root.hidden,true)
  ui.remove()
  assert.equal(root.removed,true)
})
void films
