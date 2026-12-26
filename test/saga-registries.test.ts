import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import type { FieldContext } from '../src/field'
import { circuitChanges } from '../src/field-session'
import { racingTracks } from '../src/tracks'
import { sceneActs, sceneCues, sceneFaults, sceneLines } from '../src/cutscene'
import { films, pageFilms, type Reel } from '../src/cutscenes'
import { NeonBook, neonPlaces } from '../src/neon-save'
import { readyCall, SagaBeats, SagaBook, sagaDrives, sagaUnits, sceneProgress, type BeatContext } from '../src/saga-beats'
import { eventTitle, installSagaSteps, isMission, sagaEvents, sagaMissions, sagaPath } from '../src/saga-chapters'
import { crewNames } from '../src/rescue-crew'
import { storyCast } from '../src/story-book'
import { storyVoiceClips, voiceParts } from '../src/story-voices'
import { tappedActs } from '../src/story-acting'
import { Inputs } from '../src/input'
import { StoryControls } from '../src/story-controls'

const scenes=Object.values(films).map(f=>f.scene)
test('all seven units contribute once, and no story step is installed before it is playable',()=>{
  assert.equal(sagaUnits.length,7)
  for(let i=1;i<=7;i++)assert.ok(voiceParts['saga-a'+i])
  assert.deepEqual(sagaMissions.filter(id=>(sagaEvents as readonly string[]).includes(id)),sagaEvents.filter(id=>sagaDrives[id]&&id!=='show'))
  // The show in the harbour is a drive of its own and no step of the story.
  assert.ok(sagaDrives.show&&!sagaMissions.includes('show'))
  assert.equal(new Set(sagaMissions).size,sagaMissions.length)
  const expected=sagaUnits.flatMap(unit=>Object.keys(unit.events??{}))
  assert.deepEqual(Object.keys(sagaDrives),expected)
})

test('loading drives adds all fourteen events of the trail without changing the missions of the trail',t=>{
  t.after(()=>installSagaSteps(sagaDrives))
  const lamps=sagaMissions.filter(isMission)
  installSagaSteps({})
  assert.deepEqual(sagaMissions,lamps)
  installSagaSteps(Object.fromEntries(sagaEvents.map(id=>[id,id.startsWith('rung-')?'duel':{title:()=>'Drive '+id}])))
  assert.equal(sagaMissions.length,37)
  assert.deepEqual(sagaMissions.filter(isMission),lamps)
  assert.equal(sagaPath(lamps,lamps,['brekka']).next,'rung-8')
  assert.equal(sagaPath(lamps,lamps,['brekka'],['rung-8']).lever,'astun')
  assert.equal(eventTitle('cup-1'),'Drive cup-1')
})

test('an in-world opening plays only on its first live trail visit',()=>{
  const id='s04-open',film=films['i-fyrra']
  const catalogue:Reel[]=[{id,chapter:'rubbish',at:'opening',films:[film]},
    {id:'farewell',chapter:'rubbish',at:'ending',films:[film]}]
  const live={enabled:true,resume:true,checkpoint:false,next:'rubbish',seen:[]}
  const select=(overrides:Partial<Parameters<typeof pageFilms>[1]>)=>pageFilms('rubbish',{...live,...overrides},catalogue)
  assert.equal(select({}).opening,film)
  for(const options of [{seen:[id]},{resume:false},{checkpoint:true},{next:'rally'},{next:undefined}]) {
    const {opening,ending}=select(options)
    assert.equal(opening,undefined)
    assert.equal(ending,film,'the ending is independent of the introduction')
  }
  assert.deepEqual(select({enabled:false}),{})
  assert.equal(pageFilms('bale',live,catalogue).opening,undefined)
})

test('the eleven established voices cover every installed line and captions have a visible speaker',()=>{
  const allowed=Object.keys(storyCast).filter(id=>id!=='aron'&&id!=='joi')
  assert.equal(allowed.length,11)
  // The crew of TF-LÓA speaks too, but only the lines of a rescue.
  for(const [id,clip] of Object.entries(storyVoiceClips))
    assert.ok(id.startsWith('rescue-')?Object.hasOwn(crewNames,clip.speaker):allowed.includes(clip.speaker),id+' '+clip.speaker)
  for(const scene of scenes) {
    const clip=(cue:string)=>storyVoiceClips[cue]?.duration
    assert.deepEqual(sceneFaults(scene,{opening:scene.id==='i-fyrra'||scene.id.endsWith('-open'),clip}),[])
    for(const {who,shown,t,cue} of sceneLines(scene)) {
      assert.ok(allowed.includes(who),cue)
      // Only the pre-saga demo has placeholder captions before A1's recordings.
      const demo=!films['s01-myrkrid']&&['i-fyrra','year-turns'].includes(scene.id)
      if(!demo||storyVoiceClips[cue])assert.equal(storyVoiceClips[cue]?.speaker,who,cue)
      if(shown)assert.ok(sceneActs(scene).some(a=>a.who===shown.who&&Math.abs(a.t-t)<=1),cue)
    }
  }
})

test('five greetings for afi, one for Aron and exactly two reed takes as the chapters arrive',()=>{
  const schedule=['i-fyrra','s02-open','s04-open','s10-pipur','s10-end']
  const times=(who:string)=>scenes.flatMap(s=>sceneActs(s).filter(a=>a.who===who&&a.do==='greet').map(()=>s.id))
  assert.deepEqual(times('joi').sort(),schedule.filter(id=>films[id]).sort())
  assert.deepEqual(times('aron'),films['s10-end']?['s10-end']:[])
  const jokes=scenes.flatMap(s=>sceneCues(s).filter(c=>c.cue==='reed').map(c=>[s.id,c.at,c.take??1,c.room??films[s.id].room]))
  const planned=[['s07-open',18.2,1,'cabin'],['s07-hver-ertu',9.2,2,'valley']]
  assert.deepEqual(jokes.sort(),planned.filter(([id])=>films[id]).sort())
  if(films['s07-open']&&films['s07-hver-ertu'])assert.equal(jokes.length,2)
})

test('ghost moments never wait over four seconds for the release',()=>{
  for(const unit of sagaUnits)for(const {scene,at,relief} of unit.relief??[]) {
    assert.ok(at>=0&&relief>=at&&relief-at<=4,scene+' '+at+' → '+relief)
    if(films[scene])assert.ok(relief<=films[scene].scene.total,scene)
  }
  if(films['s10-end']&&sagaEvents.every(id=>sagaDrives[id])) {
    // Section 5 includes moments in play as well as in the films.
    for(const unit of sagaUnits)assert.ok(unit.relief?.length,'missing ghost relief timings')
  }
})

test('a mission can hold for a tap from either seat without changing its planned end',()=>{
  for(const [start,end] of [[21.3,24.5],[24,26]]) {
    const acts=(['aron','joi'] as const).map(who=>({who,t:end,dur:1.5,do:'accuse',tapBy:who,window:[start,end] as const}))
    const [aron,joi]=tappedActs(acts,{aron:[start-.1,start+.2,start+.5],joi:[end+.1]})
    assert.equal(aron.t,start+.2)
    assert.equal(aron.t+aron.dur,end+1.5)
    assert.deepEqual(joi,acts[1])
  }
})

test('one beat per play, including crossed metre marks and each chapter trigger',()=>{
  const calls:string[]=[]
  const beats=new SagaBeats([
    {mission:'sheep',moment:'intro',cue:'first'},
    {mission:'sheep',moment:'step',step:1,run:({step})=>calls.push('step '+step)},
    {mission:'sheep',moment:'outro',cue:'last'},
    {mission:'sheep',moment:'drive',step:12,cue:'twelve'},
    {mission:'brekka',moment:'ready',cue:'ready'},
    {mission:'brekka',moment:'lit',cue:'lit'},
  ])
  const fire=(moment:BeatContext['moment'],step=0)=>{
    const mission=moment==='ready'||moment==='lit'?'brekka':'sheep'
    for(let i=0;i<3;i++)beats.fire({moment,mission,step,say:id=>calls.push(id)})
  }
  fire('drive',10);fire('drive',13);fire('intro');fire('step',0);fire('step',1);fire('outro');fire('ready');fire('lit')
  assert.deepEqual(calls,['twelve','first','step 1','last','ready','lit'])
})

test('a call of its own takes the place of the cheer at that one lever',()=>{
  const calls:string[]=[],say=(cue:string)=>calls.push(cue)
  const storm={mission:'gudnabud',moment:'ready',cue:'s09-mid-5'} as const
  readyCall('gudnabud',say,[storm])
  assert.deepEqual(calls.splice(0),['s09-mid-5'])
  readyCall('gudnabud',say,[])
  assert.deepEqual(calls.splice(0),['utkall-done'])
  for(const place of neonPlaces.filter(id=>id!=='gudnabud')) {
    readyCall(place,say,[storm])
    // The round-up ends on a question, so there nobody cheers.
    assert.deepEqual(calls.splice(0),place==='airstrip'?[]:['utkall-done'],place)
  }
  readyCall('brekka',say,[storm,{mission:'brekka',moment:'ready',cue:'s01-mid-2'}])
  assert.deepEqual(calls.splice(0),['s01-mid-2'])
})

test('the great switch and the N use the scene clock, including a skip over the mark',()=>{
  let save=''
  const store=()=>({getItem:()=>save,setItem:(_key:string,v:string)=>{save=v}})
  const book=new NeonBook(store)
  neonPlaces.slice(0,8).forEach(id=>book.light(id))
  sceneProgress('s09-end',12.99,book)
  assert.equal(book.isLit('gudnabud'),false)
  sceneProgress('s09-end',13,book)
  assert.equal(book.isLit('gudnabud'),true)
  sceneProgress('s10-open',5.59,book)
  assert.equal(book.mended,false)
  sceneProgress('s10-open',5.6,book)
  assert.equal(new NeonBook(store).mended,true)
  const skip=new NeonBook(()=>{throw Error('no storage')})
  skip.light('hall')
  sceneProgress('s09-end',21,skip);sceneProgress('s10-open',43.5,skip)
  assert.ok(skip.isLit('gudnabud')&&skip.mended)
  const drives=new SagaBook(()=>{throw Error('no storage')})
  drives.finish('cup-1');drives.finish('cup-1')
  assert.deepEqual(drives.completed,['cup-1'])
})

test('the story Cup helper can accelerate and aim a single shot while the driver steers',()=>{
  const host=Object.assign(new EventTarget(),{navigator:{getGamepads:()=>[]},localStorage:{getItem:()=>null}}) as unknown as Window
  const input=new Inputs(host)
  input.poll()
  const crew=new StoryControls(input,'aron',true)
  const down=(code:string)=>host.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{code}))
  down('KeyA');down('ArrowUp');down('Enter');down('KeyN')
  input.poll()
  const drive=crew.raceDrive()
  assert.equal(drive.steer,-1)
  assert.equal(drive.throttle,1)
  assert.equal(drive.item,true)
  assert.equal(drive.itemBack,true)
  assert.equal(crew.raceDrive().item,false)
  crew.dispose()
})

test('the Cup keeps the helper pedal and rear aim on the right pad through a seat swap',()=>{
  const pad=(index:number)=>({id:'DualSense Wireless Controller',index,connected:true,mapping:'standard',
    axes:[0,0,0,0],buttons:Array.from({length:18},()=>({pressed:false,value:0}))})
  const one=pad(0),two=pad(1),pads=[one,two]
  const host=Object.assign(new EventTarget(),{navigator:{getGamepads:()=>pads},localStorage:{getItem:()=>null}}) as unknown as Window
  const input=new Inputs(host)
  input.poll()
  const crew=new StoryControls(input,'aron',true)
  const tick=()=>{input.poll();return crew.raceDrive()}
  one.axes[0]=-1
  two.axes[0]=1
  two.axes[1]=1
  two.buttons[7].value=1
  two.buttons[4].value=1
  const first=tick()
  assert.deepEqual([first.steer,first.throttle,first.item,first.itemBack],[-1,1,true,true])
  assert.deepEqual(crew.heroPedals,{aron:0,joi:1})
  assert.equal(tick().item,false)
  crew.swap()
  pads.reverse()
  const second=tick()
  assert.deepEqual([second.steer,second.throttle,second.item],[1,1,false])
  assert.deepEqual(crew.heroPedals,{aron:0,joi:1})
  one.buttons[4].value=1
  const shot=tick()
  assert.ok(shot.item&&!shot.itemBack,'the shooter alone aims')
  pads.pop()
  const stopped=tick()
  assert.deepEqual([stopped.steer,stopped.throttle,stopped.item],[0,0,false])
  crew.dispose()
})

test('a three-round excursion replaces the course and warms each new grid once, until disposal',()=>{
  const [first,second,third]=racingTracks
  const draws:string[]=[],entry=new Group(),eye=new Vector3(),aim=new Vector3()
  const seats=()=>({aron:1,joi:0})
  const ctx:FieldContext={root:entry,hud:{} as HTMLElement,track:first,light:'day',winter:true,sagaOpening:'s05-open',
    car:cars[0],tune:makeTune,heroPedals:seats,ground:()=>-1,draw:()=>draws.push('draw'),end:()=>assert.fail('ended early')}
  const audio={weather:(rain:boolean,winter:boolean,light?:string)=>draws.push('weather '+rain+' '+winter+' '+light),
    primeField:()=>draws.push('prime'),
    prepareDrive:(track:typeof first)=>draws.push('drive '+track.id),update(){}}
  let active=true
  circuitChanges(ctx,{
    field(track,light,rivals?:boolean,winter?:boolean){
      draws.push('field '+track.id+' '+light)
      assert.deepEqual([rivals,winter],[false,track===third])
      return new Group()
    },
    prepareField(root){
      assert.equal(ctx.root,root)
      assert.equal(root.children.length,1,'only warm after the grid is mounted')
      draws.push('warm')
    },
  },audio,()=>active)
  assert.equal(ctx.sagaOpening,'s05-open')
  ctx.draw(eye,aim,42,.1)
  // A round is dry ground unless it says that it is snow.
  for(const [track,light,winter] of [[second,'rain',undefined],[third,'aurora',true]] as const) {
    const old=ctx.root
    ctx.nextCircuit!(track,light,winter)
    assert.notEqual(ctx.root,old)
    assert.equal(ctx.track,track)
    assert.equal(ctx.light,light)
    assert.equal(ctx.winter,!!winter)
    assert.equal(ctx.sagaOpening,undefined)
    assert.equal(ctx.heroPedals,seats)
    const {x,y,z}=track.at(0).position
    assert.ok(Math.abs(ctx.ground(x,z)-y)<.1)
    ctx.root.add(new Group())
    ctx.draw(eye,aim,42,.1)
    ctx.draw(eye,aim,42,.1)
  }
  active=false
  ctx.nextCircuit!(first,'day')
  ctx.draw(eye,aim,42,.1)
  assert.equal(ctx.track,third)
  assert.deepEqual(draws,['draw','field '+second.id+' rain','weather true false rain','drive '+second.id,'prime','warm','draw','draw',
    'field '+third.id+' aurora','weather false true aurora','drive '+third.id,'prime','warm','draw','draw'])
})
