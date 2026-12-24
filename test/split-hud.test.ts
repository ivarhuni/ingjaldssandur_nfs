import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test, { type TestContext } from 'node:test'
import { cars, makeTune } from '../src/cars'
import { isIcelandic, setLanguage } from '../src/i18n'
import { Race } from '../src/race'
import { SplitRace } from '../src/split-race'
import { racingTracks } from '../src/tracks'
import { powerIcon } from '../src/hud-item-art'
import { itemTime, type ItemKind, type ItemShot } from '../src/race-items'
import { makePocket } from '../src/item-rack'
import { readFileSync } from 'node:fs'

registerHooks({
  load:(url,context,next)=>url.endsWith('.css') ? {format:'module',source:'',shortCircuit:true} : next(url,context),
})
const { SplitHud }=await import('../src/split-hud')
const { maskPolygon, region }=await import('../src/split-layout')

// Keep the actual two-seat update loop. Only the DOM writes are stubbed.
class Panel {
  innerHTML=''
  textContent=''
  hidden=false
  dataset:Record<string,string>={}
  flags=new Set<string>()
  classList={toggle:(key:string,on:boolean)=>on ? this.flags.add(key) : this.flags.delete(key)}
  styles=new Map<string,string>()
  style={setProperty:(key:string,value:string)=>this.styles.set(key,value)}
  attrs=new Map<string,string>()
  setAttribute(k:string,v:string) { this.attrs.set(k,v) }
  removeAttribute(k:string) { this.attrs.delete(k) }
  getAttribute(k:string) { return this.attrs.get(k) }
  nodes=new Map<string,Panel>()
  querySelector(selector:string):Panel {
    const key=selector.slice(1,-1)
    if(!this.nodes.has(key)) {
      const node=new Panel()
      const label=this.innerHTML.split(key+' ')[1]?.split('>')[0].match(/aria-label="([^"]+)"/)?.[1]
      if(label)node.setAttribute('aria-label',label)
      this.nodes.set(key,node)
    }
    return this.nodes.get(key)!
  }
  querySelectorAll():Panel[] { return [] }
  children:Panel[]=[]
  append(...kids:Panel[]) { this.children.push(...kids) }
}

function instruments(t:TestContext, track=racingTracks[0], level:'rookie'|'club'='rookie') {
  const language=isIcelandic()?'is':'en'
  setLanguage('is')
  const seats:Panel[]=[]
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement(tag:string){
    const el=new Panel()
    if(tag==='section')seats.push(el)
    return el
  }}})
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,'document',previous)
    else Reflect.deleteProperty(globalThis,'document')
    setLanguage(language)
  })
  const a=new Race(track,cars[0],makeTune(cars[0]),false,level)
  const {second:b}=new SplitRace(a,makeTune(a.racers[1].car))
  const hud=new SplitHud(new Panel() as unknown as HTMLElement,[{id:'aron',name:'Aron Máni'},{id:'joi',name:'Jói Afi'}])
  const top={controller:'A',use:'V',brakeKey:'Bilslá',rearKey:'B',boostKey:'V Shift',aiming:false}
  const bottom={controller:'B',use:'Enter',brakeKey:'M',rearKey:'N',boostKey:'H Shift',aiming:false}
  const draw=(brakes:[string,string]=['Bilslá','M'])=>{
    top.brakeKey=brakes[0]
    bottom.brakeKey=brakes[1]
    hud.update(a,b,top,bottom)
  }
  const read=(i:number)=>{
    const node=seats[i].querySelector('[data-instruments]')
    return [node.dataset.stage,node.flags.has('is-burst'),
      seats[i].querySelector('[data-nitro]').flags.has('is-active'),
      seats[i].querySelector('[data-drift]').getAttribute('aria-label')]
  }
  return {a,b,seats,draw,read,top,bottom,hud}
}

test('each driver sees the last-lap flag at their own line',t=>{
  const {a,b,seats,draw}=instruments(t)
  a.time=b.time=90
  draw()
  const notes=seats.map(s=>s.querySelector('[data-lap-note]'))
  const up=()=>{draw();return notes.map(n=>!n.hidden)}
  assert.deepEqual(up(),[false,false])
  for(let lap=1;lap<a.track.laps-1;lap++)a.lapTimes.push(30)
  assert.deepEqual(up(),[false,false],'only the last lap')
  a.lapTimes.push(30)
  assert.deepEqual(up(),[true,false])
  assert.equal(seats[0].querySelector('[data-lap-word]').textContent,'3/3')
  a.time=b.time=91
  while(b.lapTimes.length<b.track.laps-1)b.lapTimes.push(30)
  assert.deepEqual(up(),[true,true])
  a.time=b.time=92
  assert.deepEqual(up(),[false,true])
})

test('each star passenger asks only its own driver for an available nitro hold',t=>{
  const {a,b,seats,draw,top,bottom}=instruments(t,racingTracks.find(track=>track.id==='alfadalur')!,'club')
  const keys=seats.map(s=>s.querySelector('[data-comet]'))
  const labels=seats.map(s=>s.querySelector('[data-nitro]'))
  const expect=(first:string,second:string)=>{
    draw()
    assert.deepEqual(keys.map(key=>key.hidden ? '' : key.dataset.binding),[first,second])
    assert.deepEqual(labels.map(n=>n.getAttribute('aria-label')),
      [first,second].map(k=>k?'Nitró · '+k:'Nitró'))
  }
  function take(race:Race) {
    race.starLift!.step(2179.9,2180,1/120,false,false,false)
    race.starLift!.step(2274.9,2275,1/120,false,false,false)
  }
  take(a)
  expect('','')
  a.countdown=b.countdown=0
  expect('V Shift','')
  take(b)
  expect('V Shift','H Shift')
  top.boostKey='—'
  bottom.boostKey='Vinstri'
  expect('','Vinstri')
  assert.ok(keys[1].flags.has('is-face'))
  top.boostKey='X'
  bottom.boostKey='△'
  b.items.player.warning=1
  expect('X','')
  b.items.player.warning=0
  a.padHop!.cue='hop'
  expect('','△')
  assert.ok(!keys[1].flags.has('is-face'))
  a.padHop!.cue=undefined
  b.miniTurbo=.4
  b.miniTurboTier=1
  expect('X','')
  b.miniTurbo=0
  a.items.player.rolling=.2
  expect('','△')
  a.items.player.rolling=0
  a.nitro=.11*a.spec.boost.drain
  b.items.player.hit=.2
  expect('','')
  b.items.player.hit=0
  for(let i=1;i<=12;i++)a.starLift!.step(2274+i,2275+i,1/120,true,true,false)
  expect('X','△')
  for(let i=13;i<=24;i++)a.starLift!.step(2274+i,2275+i,1/120,true,true,false)
  expect('','△')
  b.starLift!.step(2349.9,2350,1/120,false,false,false)
  expect('','')
  assert.equal(b.starLift!.delivered,1)
})

for (const first of [0,1]) test('P'+(first+1)+' at the flag follows the other driver home without changing their HUD',t=>{
  const {a,b,seats,draw}=instruments(t)
  const last=1-first
  const home=[a,b][first], chasing=[a,b][last]
  const partner=seats[first].querySelector('[data-face-'+last+']')
  home.player.finished=121
  chasing.player.distance=chasing.track.laps*chasing.track.length-400
  draw()
  assert.equal(seats[first].querySelector('[data-arrival]').hidden,false)
  assert.equal(seats[last].querySelector('[data-arrival]').hidden,true)
  assert.equal(partner.dataset.racing,'')
  assert.equal(partner.styles.get('--progress'),'0%')
  assert.match(seats[first].querySelector('[data-medal]').innerHTML,new RegExp('data-place="'+Math.min(4,home.position)+'".*<b>'+home.position+'</b>'))
  chasing.player.distance+=200
  draw()
  assert.equal(partner.styles.get('--progress'),'50%')
  assert.equal(seats[last].querySelector('[data-face-'+first+']').dataset.racing,undefined)
  chasing.player.finished=132
  draw()
  assert.equal(partner.dataset.racing,undefined)
  assert.ok(seats.every(seat=>seat.querySelector('[data-wait]').hidden))
})

test('a beginner sees his spare prizes where he picks among them himself, and no empty places',t=>{
  const {a,b,seats,hud,top,bottom}=instruments(t)
  assert.ok(a.difficulty==='rookie' && !a.assisted)
  const row=(i:number)=>seats[i].querySelector('[data-pockets]'), key=(i:number)=>seats[i].querySelector('[data-switch-key]')
  a.countdown=b.countdown=0
  const draw=()=>hud.update(a,b,{...top,switchKey:'F'},{...bottom,switchKey:'M'})
  const fill=(race:Race,...kinds:ItemKind[])=>race.items.player.rack.splice(0,9,...kinds.map((kind,i)=>({...makePocket(kind),event:i})))
  draw()
  assert.deepEqual([row(0).hidden,row(1).hidden],[true,true],'nothing in them')
  fill(a,'turbo','oil')
  fill(b,'turbo')
  draw()
  assert.deepEqual([row(0).hidden,key(0).hidden,row(1).hidden],[false,false,true])
  const css=readFileSync(new URL('../src/hud-race.css',import.meta.url),'utf8')
  assert.match(css,/\.split-hud-seat\.hud-calm :is\(\.split-hud-pockets i:empty,/)
})

test('with nobody at the other pad the ring runs down, and fills again when he drives on',t=>{
  const {a,b,seats,hud,top,bottom}=instruments(t)
  const partner=seats[0].querySelector('[data-face-1]')
  a.player.finished=121
  b.player.distance=300
  const ring=(waiting:number)=>{hud.update(a,b,top,bottom,undefined,waiting);return partner.styles.get('--progress')}
  assert.equal(ring(1),'0%')
  assert.deepEqual([.9,.5,.1,0].map(ring),['90%','50%','10%','0%'])
  b.player.distance+=(b.track.laps*b.track.length-300)/2
  assert.equal(ring(1),'50%')
})

test('side by side, what stands in the middle of the glass for one stands in the middle of his own half for two',()=>{
  const css=readFileSync(new URL('../src/split-hud.css',import.meta.url),'utf8'), trick=readFileSync(new URL('../src/trick-hud.css',import.meta.url),'utf8')
  const side=css.split('\n').filter(line=>line.startsWith('.split-hud:is([data-layout="side"],[data-layout="dynamic"])') && line.includes('var(--cx)')).join('\n')
  const middle=trick.split('\n').filter(line=>line.includes('left:50%')).map(line=>line.slice(0,line.indexOf('{')))
  assert.deepEqual(middle,['.trick-call','.trick-stamp'])
  for(const name of [...middle,'.trick-more','.split-hud-start'])assert.ok(side.includes(name),name)
})

test('split drift shows the local action and lights only the source of thrust',t=>{
  const {a,b,draw,read}=instruments(t)
  a.driftExit={stage:'banked',tier:2,fill:.8}
  b.miniTurboTier=1
  b.miniTurbo=.4
  draw()
  assert.deepEqual(read(0),[undefined,false,false,'Skrið'])
  a.countdown=b.countdown=0
  b.player.boost=true
  draw()
  assert.deepEqual(read(0),['banked',false,false,'Skrið · Haltu gjöfinni ×2'])
  assert.deepEqual(read(1),['boost',true,false,'Skrið · Smátúrbó ×1'])
  b.player.boost=false
  a.driftExit=undefined
  a.player.boost=true
  draw()
  assert.deepEqual(read(0),[undefined,false,true,'Skrið'])
  assert.deepEqual(read(1),['boost',false,false,'Skrið · Smátúrbó ×1'])
  a.player.finished=23
  b.items.player.pad=.3
  draw()
  assert.deepEqual(read(1),['banked',false,false,'Skrið · Haltu gjöfinni ×1'])
})

// A beginner gets no small tag at the dial for a hop, and at Flugvöllur nobody does: the great key asks there.
for(const [id,level] of [['hals','rookie'],['airport','rookie'],['airport','club']] as const) test('no small tag at the dial for a hop: '+id+', '+level,t=>{
  const {a,b,draw,read}=instruments(t,racingTracks.find(track=>track.id===id)!,level)
  a.countdown=b.countdown=0
  a.padHop!.cue=b.padHop!.cue='hop'
  draw()
  assert.deepEqual([read(0)[0],read(1)[0]],[undefined,undefined])
})

test('each seat sees its own gold flags, tap key and reward without hiding a charged slide',t=>{
  const {a,b,seats,draw,read}=instruments(t,racingTracks[0],'club')
  const pad=(i:number)=>seats[i].querySelector('[data-pad]')
  const key=(i:number)=>seats[i].querySelector('[data-handbrake]')
  a.padHop!.cue='flags'
  b.padHop!.cue='hop'
  draw()
  assert.equal(read(1)[0],undefined)
  a.countdown=b.countdown=0
  draw()
  assert.equal(read(0)[0],'flags')
  assert.equal(key(0).hidden,true)
  assert.equal(read(1)[0],'hop')
  assert.equal(key(1).textContent,'M')
  a.padHop!.cue='hop'
  draw()
  assert.equal(key(0).textContent,'Bilslá')
  draw(['R2','ZR'])
  assert.equal(key(0).textContent,'R2')
  assert.equal(key(1).textContent,'ZR')
  assert.equal(pad(1).getAttribute('aria-label'),'Hoppaðu! · ZR')
  draw(['—','ZR'])
  assert.equal(pad(0).hidden,true)
  assert.equal(pad(1).hidden,false)
  a.padHop!.cue='landed'
  a.throttle=1
  a.driftCharge=.09
  b.items.player.warning=.8
  draw()
  assert.equal(read(0)[0],'landed')
  assert.equal(key(0).hidden,true)
  assert.equal(pad(1).hidden,true)
  a.driftTier=1
  b.items.player.shield=1
  draw()
  assert.equal(read(0)[0],'release')
  assert.equal(pad(0).hidden,true)
  assert.equal(read(1)[0],'hop')
  b.padHop!.cue=undefined
  draw()
  assert.equal(read(1)[0],undefined)
  assert.equal(pad(1).hidden,true)
})

test('split item chords use the live aim and refreshed labels of only that seat',t=>{
  const {a,b,seats,draw,top,bottom}=instruments(t)
  const read=(i:number,key:string)=>seats[i].querySelector('[data-'+key+']')
  a.countdown=b.countdown=0
  a.items.player.held='bale'
  b.items.player.held='parcel'
  bottom.aiming=true
  draw()
  assert.equal(read(0,'verb').textContent,'Nota')
  assert.equal(read(1,'verb').textContent,'Aftur')
  assert.equal(read(0,'rear-key').textContent,'B')
  assert.equal(read(1,'rear-key').textContent,'N')
  assert.deepEqual([0,1].map(i=>read(i,'draw').flags.has('is-aiming')),[false,true])
  assert.match(read(1,'ready').getAttribute('aria-label')!,/Miðað aftur fyrir · N · Nota · Enter/)
  bottom.use='L1'
  bottom.rearKey='LS↓'
  bottom.aiming=false
  top.aiming=true
  draw()
  assert.equal(read(1,'key').textContent,'L1')
  assert.equal(read(1,'rear-key').textContent,'LS↓')
  assert.deepEqual([0,1].map(i=>read(i,'verb').textContent),['Aftur','Nota'])
  for(const held of ['tyre','shield','turbo',null] as const){
    a.items.player.held=held
    draw()
    assert.equal(read(0,'rear').hidden,held!=='tyre')
    assert.equal(read(0,'ready').hidden,!held)
  }
  a.items.player.held='parcel'
  a.items.player.rolling=.2
  draw()
  assert.ok(read(0,'ready').hidden && read(0,'rear').hidden)
  a.items.player.rolling=0
  top.rearKey='—'
  draw()
  assert.equal(read(0,'ready').hidden,false)
  assert.ok(read(0,'rear').hidden)
  top.rearKey='B'
  top.use='—'
  draw()
  assert.ok(read(0,'ready').hidden && read(0,'rear').hidden)
  assert.equal(read(1,'rear').hidden,false)
  b.player.finished=2
  draw()
  assert.ok(read(1,'ready').hidden)
})

test('split threats recommend a ready defence in the correct seat and hide while covered',t=>{
  const {a,b,draw,seats,top,bottom}=instruments(t)
  a.countdown=b.countdown=0
  const left=seats[0].querySelector('[data-warning]')
  const right=seats[1].querySelector('[data-warning]')
  // The one cyan answer (src/hud-answer.ts): a shield with the button on it.
  const sign=(i:number)=>seats[i].querySelector('[data-warning]').children.at(-1)!, guard=sign(1)
  b.items.player.warning=1.25
  b.items.player.held='spring'
  draw()
  assert.ok(left.hidden && !right.hidden)
  assert.equal(right.dataset.response,'block')
  assert.ok(!guard.hidden)
  assert.equal(guard.dataset.way,'block')
  assert.equal(guard.querySelector('kbd').textContent,'Enter')
  b.items.player.held='wool'
  bottom.use='L'
  a.items.player.warning=.95
  a.items.player.held='shield'
  top.use='L1'
  draw()
  assert.ok(!left.hidden && !right.hidden)
  assert.equal(sign(0).querySelector('kbd').textContent,'L1')
  assert.equal(guard.querySelector('kbd').textContent,'L')
  b.items.player.rolling=.1
  draw()
  assert.ok(guard.hidden)
  b.items.player.rolling=0
  bottom.use='—'
  draw()
  assert.ok(guard.hidden)
  a.items.player.immune=b.items.player.shield=.4
  draw()
  assert.ok(left.hidden && right.hidden)
  a.items.player.immune=b.items.player.shield=0
  b.player.finished=15
  draw()
  assert.ok(!left.hidden && right.hidden)
  a.items.player.warning=0
  draw()
  assert.ok(left.hidden)
})

test('split dodge arrows point only down a clear line and never reveal the next item',t=>{
  const {a,b,draw,seats}=instruments(t)
  a.countdown=b.countdown=0
  const panel=seats[0].querySelector('[data-warning]')
  const p=a.player
  for(const rival of a.racers.slice(1))rival.distance=p.distance+60
  p.lateral=0
  p.sideSpeed=0
  a.items.player.warning=.7
  a.items.player.held='shield'
  a.items.player.rolling=.2
  const sign=a.dodgeBend||1
  const shot={kind:'bale' as const,owner:1,target:a.items.playerIndex,distance:p.distance-5,lateral:-2*sign,speed:40,sideSpeed:0,life:2}
  a.items.shots.push(shot)
  draw()
  assert.equal(panel.dataset.response,sign>0?'right':'left')
  assert.match(panel.getAttribute('aria-label')!,/fyrir aftan/)
  shot.speed=-35
  a.racers[1].distance=p.distance
  a.racers[1].lateral=2.65*sign
  draw()
  assert.equal(panel.dataset.response,'alert')
  assert.match(panel.getAttribute('aria-label')!,/fram undan/)
  assert.ok(seats[0].querySelector('[data-ready]').hidden)
})

test('a nearly straight road allows either escape, and sustained turns agree across the lap seam',t=>{
  const {a}=instruments(t)
  const {track,player}=a
  player.speed=32
  const count=Math.ceil(track.length/4)
  const step=track.length/count
  const directions=new Set<number>()
  let softened=false
  for(let i=-2;i<=count+2;i++){
    const at=i*step
    player.distance=at-player.speed*.5
    let sum=0
    for(let j=-2;j<=2;j++)sum+=track.at(at+j*step).curvature
    const sign=Math.abs(sum)<.022?0:Math.sign(sum)
    assert.equal(a.dodgeBend,sign)
    directions.add(sign)
    if(!sign && Math.abs(track.at(at).curvature)>.0001)softened=true
  }
  assert.ok(softened)
  assert.deepEqual(directions,new Set([-1,0,1]))
})

test('the split draw panel runs the reel for its own seat and stamps the prize',t=>{
  const {a,b,seats,draw}=instruments(t)
  a.countdown=b.countdown=0
  const icon=seats[0].querySelector('[data-icon]')
  const panel=seats[0].querySelector('[data-draw]')
  const other=seats[1].querySelector('[data-draw]')
  Object.assign(a.items.player,{held:'tyre',rolling:itemTime.rolling})
  a.items.events.push({id:41,kind:'pickup',racer:a.items.playerIndex,item:'tyre',bucket:'pack',distance:a.player.distance,lateral:4,age:0})
  draw()
  assert.equal(panel.dataset.slot,'rolling')
  assert.notEqual(other.dataset.slot,'rolling')
  assert.match(icon.innerHTML,/class="hud-reel"/)
  assert.equal(icon.innerHTML.match(/<svg /g)?.length,12)
  // The strip ends on the prize, behind the window until the stamp.
  assert.ok(icon.innerHTML.endsWith(powerIcon('tyre')+'</span>'))
  const reel=icon.querySelector('.hud-reel')
  a.items.player.rolling=itemTime.rolling-1.15
  draw()
  assert.equal(reel.styles.get('--reel'),'10.000')
  a.items.player.rolling=0
  draw()
  assert.equal(panel.dataset.slot,'tyre')
  assert.equal(panel.dataset.stamp,'common')
  a.time+=1
  draw()
  assert.equal(panel.dataset.stamp,undefined)
})

// Design section 3.3, test 16: the layout reaches the HUD as data-layout,
// seat one stays the first seat, and only the columns layouts get the map.
class Tracked extends Panel {
  className=''
  kids:Tracked[]=[]
  override append(...nodes:Tracked[]) { this.kids.push(...nodes) }
  remove() { this.removed=true }
  removed=false
  writes:string[]=[]
  override style={setProperty:(key:string,value:string)=>{this.writes.push(key);return this.styles.set(key,value)}}
}
function layoutHud(t:TestContext,layout:'side'|'stack'|'dynamic') {
  const language=isIcelandic()?'is':'en'
  setLanguage('is')
  t.after(()=>setLanguage(language))
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>new Tracked(),documentElement:{}}})
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,'document',previous)
    else Reflect.deleteProperty(globalThis,'document')
  })
  const a=new Race(racingTracks[0],cars[0],makeTune(cars[0]),false,'rookie')
  const {second:b}=new SplitRace(a,makeTune(a.racers[1].car))
  const host=new Tracked()
  const hud=new SplitHud(host as unknown as HTMLElement,[{id:'aron',name:'Aron Máni'},{id:'joi',name:'Jói Afi'}],true,layout)
  const root=host.kids[0]
  const hints={controller:'A',use:'V',brakeKey:'B',rearKey:'N',boostKey:'H',aiming:false}
  return {hud,root,a,b,draw:(frame?:Parameters<typeof hud.update>[4])=>hud.update(a,b,hints,{...hints},frame)}
}
const maps=(root:Tracked)=>root.kids.filter(k=>k.className==='split-map'&&!k.removed).length

test('16: data-layout, seat order, one shared map for side and dynamic, none for stack',t=>{
  for(const layout of ['side','stack','dynamic'] as const) {
    const {root}=layoutHud(t,layout)
    assert.equal(root.dataset.layout,layout)
    const seats=root.kids.filter(k=>k.className==='split-hud-seat')
    assert.equal(seats.length,2)
    assert.equal(seats[0].getAttribute('aria-label'),'Leikmaður 1')
    assert.ok(root.kids.indexOf(seats[0])<root.kids.indexOf(seats[1]))
    assert.equal(maps(root),layout==='stack'?0:1)
    assert.equal(root.kids.filter(k=>k.className==='split-divider').length,layout==='stack'?0:1)
  }
})

test('16: a layout changed from the pause menu swaps the map and the divider in place',t=>{
  const {hud,root}=layoutHud(t,'stack')
  hud.setLayout('side')
  assert.equal(root.dataset.layout,'side')
  assert.equal(maps(root),1)
  hud.setLayout('dynamic')
  assert.equal(maps(root),1)
  hud.setLayout('stack')
  assert.equal(maps(root),0)
  assert.equal(root.dataset.layout,'stack')
})

test('16: the divider properties are written only when they change',t=>{
  const {root,draw}=layoutHud(t,'dynamic')
  const frame={choice:'dynamic' as const,state:'split' as const,w:1,angle:20,anchors:[{x:30,y:50},{x:70,y:50}] as [{x:number,y:number},{x:number,y:number}]}
  draw(frame)
  const count=()=>root.writes.filter(k=>k==='--split-angle').length
  assert.equal(count(),1)
  assert.equal(root.styles.get('--split-angle'),'-20deg')
  for(let i=0;i<5;i++)draw({...frame,angle:20.04})
  assert.equal(count(),1)
  draw({...frame,angle:21})
  assert.equal(count(),2)
  assert.equal(root.styles.get('--split-open'),'1')
  draw({...frame,w:.995})
  assert.equal(root.writes.filter(k=>k==='--split-open').length,1)
  draw({...frame,w:.5})
  assert.equal(root.styles.get('--split-open'),'0.5')
})

// Test 22: the DOM divider and the stencil fan agree. The layout measures the
// angle with y up; CSS rotates clockwise with y down, so the CSS angle is -angle.
test('22: the divider crosses the top and bottom edges where the stencil fan does',t=>{
  const {root,draw}=layoutHud(t,'dynamic')
  for(const [W,H] of [[1920,1080],[1201,721]]) for(const angle of [-35,-20,-5,0,12,35]) {
    const r=region(W,H,angle,1,1)
    draw({choice:'dynamic',state:'split',w:1,angle,anchors:[{x:25,y:50},{x:75,y:50}]})
    const css=parseFloat(root.styles.get('--split-angle')!)*Math.PI/180
    // A vertical bar through the centre turned clockwise by css, y down: its top and bottom ends.
    const dom=[-1,1].map(end=>W/2-end*Math.tan(css)*H/2)
    // The fan for seat two: its vertices on the divider at the top (y = H) and bottom (y = 0) rows.
    const fan=maskPolygon(W,H,angle).map(([x,y])=>[(x+1)*W/2,(y+1)*H/2])
    const on=(row:number)=>fan.filter(([x,y])=>Math.abs(y-row)<1e-6 && x>0.5 && x<W-.5).map(([x])=>x)
    const [top,bottom]=[on(H),on(0)]
    assert.equal(top.length,1); assert.equal(bottom.length,1)
    assert.ok(Math.abs(dom[0]-top[0])<1 && Math.abs(dom[1]-bottom[0])<1,[W,H,angle,dom,top,bottom].join(' '))
    // Seat two's region lies right of that line.
    assert.ok(r.centroid[0]>W/2)
  }
})

test('each half shows the flames its own shot would leave with, and those coming at it',t=>{
  const {a,b,seats,draw}=instruments(t)
  a.countdown=b.countdown=0
  const flame=(name:string)=>seats.map(s=>s.querySelector('[data-'+name+']').dataset.heat)
  a.items.states[0].held='bazooka'
  a.items.states[1].held='bazooka'
  draw()
  assert.deepEqual(flame('rack'),[undefined,undefined])
  b.player.slide={on:true,tier:0,released:Infinity,releasedTier:0}
  draw()
  assert.deepEqual(flame('rack'),[undefined,'1'])
  a.items.states[1].rolling=.4
  draw()
  assert.deepEqual(flame('rack'),[undefined,undefined])
  a.player.distance=400
  ;(a.items.shots as ItemShot[]).push({kind:'homing.rocket',owner:1,target:0,distance:370,lateral:0,speed:90,sideSpeed:0,life:4,id:1,heat:1})
  a.items.states[0].warning=1
  draw()
  assert.deepEqual(flame('warning'),['1',undefined])
  a.items.shots[0].heat=undefined
  draw()
  assert.deepEqual(flame('warning'),[undefined,undefined])
})
