import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { DirectionalLight, Group, Mesh, PerspectiveCamera, Scene, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { sceneActs, sceneCues, sceneFaults, sceneLines, worldLight } from '../src/cutscene'
import { makeView } from '../src/cutscene-camera'
import { CutscenePlayer } from '../src/cutscene-player'
import { filmsA6 } from '../src/cutscenes/films-a6'
import { marks } from '../src/cutscenes/marks'
import { myrkrid } from '../src/cutscenes/myrkrid'
import { hoofSteps, switchPull, tugDistance } from '../src/cutscenes/set-a6-hall'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { hallWave, stormBlackout } from '../src/neon-save'
import { road624 } from '../src/road-624'
import { sceneProgress, SagaBeats } from '../src/saga-beats'
import { beatsA6 } from '../src/saga-beats-a6'
import { Inputs } from '../src/input'
import { StoryControls } from '../src/story-controls'
import { Trailride } from '../src/trailride'
import type { FamilyField } from '../src/saga'
import { tracks, trackLength } from '../src/snow-tracks'
import { convoy, relayTime } from '../src/storm-night'
import { chaseView, framing } from '../src/story-chase'
import { storyVoiceClips, voiceParts } from '../src/story-voices'
import { miniDocument } from './mini-dom'

const ground=drivingSurface(road624)
const byId=(id:string)=>filmsA6.find(f=>f.scene.id===id)!.scene
test('the five winter films keep their script, clocks, marks and bilingual caption lengths',()=>{
  assert.deepEqual(filmsA6.map(f=>f.scene.total),[27,4,12,42,21])
  for(const {scene} of filmsA6){
    assert.deepEqual(sceneFaults(scene,{opening:scene.id.endsWith('-open'),clip:k=>storyVoiceClips[k]?.duration}),[])
    assert.ok(marks[scene.handoff.mark as keyof typeof marks])
    for(const act of sceneActs(scene))assert.ok(act.at in marks,act.at)
    assert.equal(sceneCues(scene).filter(s=>s.cue==='reed').length,0)
  }
})

test('twenty-six new recordings, plus Una’s original first call',()=>{
  const part=voiceParts['saga-a6']
  assert.equal(Object.keys(part).length,26)
  for(const clip of Object.values(part)){
    assert.ok(existsSync(new URL('../src/story-voices/'+clip.file,import.meta.url)))
    assert.ok(clip.duration>0&&clip.duration<=8.4)
  }
  for(const line of filmsA6.flatMap(f=>sceneLines(f.scene))){
    const clip=storyVoiceClips[line.cue]
    assert.equal(clip.speaker,line.who)
    assert.equal(clip.text,line.is)
    assert.ok(clip.duration<=line.hold!,line.cue)
  }
})

for(const {scene,set} of filmsA6)test(scene.id+' keeps the camera on a seek or a held-pedal skip',()=>{
  const seen=makeView(),lens=framing('feed')
  const ctx:FieldContext={root:new Group(),hud:{} as HTMLElement,track:road624,...worldLight(scene.world!),
    car:cars.find(c=>c.id===scene.handoff.vehicle)!,tune:makeTune,ground,end(){},
    draw(eye,aim,fov){seen.eye.copy(eye);seen.aim.copy(aim);seen.fov=fov}}
  const world=new Scene(),key=new DirectionalLight(0xffcc91,1.37),hue=key.color.clone()
  const windows=new Group(),hidden=new Group()
  windows.name='Farms · pane'
  hidden.name='Farms · halo'
  hidden.visible=false
  world.add(ctx.root,key,windows,hidden)
  const player=new CutscenePlayer(ctx,scene,set,{framing:lens,seen:scene.total<4.5})
  const sample=(t:number)=>{
    player.frame(t)
    const adult=(id:'kristjan'|'arelia'|'logi'|'oskar'|'brodir'|'gauja'|'halli')=>{
      const here=player.set.look(id,t,new Vector3())
      assert.ok(here.distanceTo(seen.eye)>=4,id+' is too near at '+t+' s')
    }
    if(scene.id==='s08-open'&&t>=5&&t<9)adult('kristjan')
    if(scene.id==='s08-garage'&&t<1.2)adult('brodir')
    if(scene.id==='s08-end')adult(t<2.6?'gauja':t<7.8?'kristjan':t<10.4?'halli':'logi')
    if(scene.id==='s09-open'&&t>=13&&t<18)adult('arelia')
    if(scene.id==='s09-end'){
      if(t>=4&&t<13||t>=17)adult('logi')
      if(t>=6&&t<9.5||t>=17)adult('oskar')
    }
    assert.ok([...seen.eye,...seen.aim,seen.fov].every(Number.isFinite))
    return [...seen.eye,...seen.aim,seen.fov]
  }
  const samples=scene.shots.flatMap(s=>[s.t0,s.t0+s.dur*.5,s.t0+s.dur-.001]).concat(scene.total)
  const frames=samples.map(sample)
  for(let i=samples.length-1;i>=0;i--)assert.deepEqual(sample(samples[i]),frames[i])
  if(scene.id==='s09-open'||scene.id==='s09-end'){
    const restore=scene.id==='s09-end',at=relayTime('hall',restore)
    for(const t of [at-.01,at+.01,at-.01]){
      player.frame(t)
      assert.equal(windows.visible,restore?t>=at:t<at)
      assert.equal(hidden.visible,false)
    }
    const barn=scene.id==='s09-open'
    player.frame(barn?21.05:3.25)
    const view=new PerspectiveCamera(seen.fov,16/9)
    view.position.copy(seen.eye)
    view.lookAt(seen.aim)
    view.updateMatrixWorld()
    const family=player.set.root.getObjectByName('Cutscene · heroes')!
    const heads=['Aron Máni','Jói'].map(name=>family.getObjectByName(name)!.getObjectByName('Head')!)
    const x=heads.map(head=>head.getWorldPosition(new Vector3()).project(view).x)
    for(const u of x)assert.ok(Math.abs(u)<.9,'actor out of shot '+u)
    assert.ok(Math.abs(x[0]-x[1])>.15,'silhouettes run together '+x)
    if(barn)assert.ok(heads[0].rotation.x>.3,'Aron still looks up')
  }
  if(scene.id==='s09-open'){
    const group=player.set.root.getObjectByName('Brekka · átta svör')!.parent!
    const live=convoy.map(({id})=>{
      const spec=cars.find(c=>c.id===id)!
      return group.getObjectByName(spec.make+' '+spec.model)!
    })
    const lit=(t:number)=>{
      player.frame(t)
      return live.filter(c=>c.visible).length
    }
    assert.equal(lit(23.8),0)
    convoy.forEach(({at},i)=>assert.equal(lit(at+.1),i+1))
    assert.equal(lit(29.93),0)
    assert.ok(key.intensity<1)
    sample(39.499)
    const last=key.intensity
    sample(39.501)
    assert.ok(Math.abs(last-key.intensity)<.001,'exposure should hold across the cut')
  }
  if(scene.id.endsWith('open')){
    player.frame(scene.total)
    assert.equal(ctx.light,scene.id==='s09-open'?'aurora':'day')
    assert.equal(key.intensity,1.37)
    assert.equal(world.environmentIntensity,1)
    const {x,y,z,yaw}=player.set.pose('car',scene.total)
    const end=marks[scene.handoff.mark as keyof typeof marks]
    const rest=chaseView({x,z,h:y,bearing:yaw,speed:scene.handoff.speed},lens,ground,makeView())
    assert.ok(Math.hypot(x-end.x,z-end.z)<.05)
    assert.ok(rest.eye.distanceTo(seen.eye)<.05&&rest.aim.distanceTo(seen.aim)<.05)
  }
  player.update(.02,{aron:0,joi:0})
  for(let i=0;i<280&&!player.skipped;i++)player.update(1/60,{aron:0,joi:1})
  assert.ok(player.skipped)
  assert.equal(player.time,scene.total)
  player.dispose()
  assert.equal(key.intensity,1.37)
  assert.equal(world.environmentIntensity,1)
  assert.ok(key.color.equals(hue))
  assert.ok(windows.visible&&!hidden.visible)
})

test('the tracks start bare, take a tread around the bend and stop after thirty metres',()=>{
  const trail=tracks(()=>0,s=>({x:0,z:-s,yaw:0}))
  const ruts=trail.root.getObjectByName('Hraun · för') as Mesh
  const g=ruts.geometry
  g.computeBoundingBox()
  assert.equal(trackLength,30)
  assert.equal(g.boundingBox!.min.z,-30)
  assert.equal(g.boundingBox!.max.z,0)
  trail.draw(-.1)
  assert.equal(g.drawRange.count,0)
  trail.draw(.5)
  assert.equal(g.drawRange.count,g.index!.count/2)
  trail.draw(1)
  assert.equal(g.drawRange.count,g.index!.count)
})

test('the eight replies, four jobs and ninth light are on their marks',()=>{
  assert.deepEqual(convoy.map(c=>c.id),['lancer','massey-rally','massey','massey-rod','volvo','cx3','motorbike','corolla'])
  const film=byId('s09-open')
  const relayLens=(id:string)=>byId(id).shots.find(s=>s.cam.kind==='high'&&s.cam.on==='hall.blackout')!.cam
  for(const id of ['s09-open','s09-end'])assert.deepEqual(relayLens(id),myrkrid.shots[1].cam)
  for(const {at} of convoy)assert.ok(sceneCues(film).some(c=>c.cue==='horn'&&c.at===at))
  assert.deepEqual(sceneActs(film).filter(a=>a.tapBy==='aron').map(a=>a.t),[36.2,36.9,37.6,38.3])
  for(const restore of [false,true]){
    const order=(restore?hallWave:stormBlackout).filter(id=>id!=='gudnabud'&&id!=='bridge')
    assert.equal(order.length,8)
    order.forEach((id,i)=>assert.equal(relayTime(id,restore),(restore?13:8)+.35*i))
  }
  assert.equal(relayTime('gudnabud',true),15.9)
  assert.equal(relayTime('gudnabud',false),Infinity)
  assert.deepEqual(hoofSteps.map(t=>Math.round(tugDistance(t+.51)*3)),[1,2,3])
  const lit:string[]=[],book={light:(id:string)=>!!lit.push(id),mendHall(){}}
  sceneProgress('s09-end',12.999,book)
  assert.equal(lit.length,0)
  assert.ok(switchPull(.64)-switchPull(1.6)>.2,'the frozen handle fails on the first pull')
  assert.ok(switchPull(12.999)<.15)
  sceneProgress('s09-end',13,book)
  assert.deepEqual(lit,['gudnabud'])
  assert.equal(switchPull(13),1)
})

test('what is said by the torches leaves the glass by itself, also when the ride ends in the middle of it',t=>{
  miniDocument(t)
  const glass=document.createElement('div'), hud=document.createElement('div')
  glass.append(hud)
  // Mini elements know no way up.
  Object.defineProperty(hud,'parentElement',{value:glass})
  const ctx={root:new Group(),hud,track:road624,light:'aurora',winter:true,ground,car:cars.find(c=>c.id==='motorbike')!,tune:makeTune,
    draw(){},end(){},kit:{house:{arrive:{}}}} as unknown as FieldContext
  const ride:Trailride&FamilyField=new Trailride(ctx,false,()=>'','sled'), still={throttle:0} as never
  ride.update=()=>{}
  new SagaBeats(beatsA6.beats).fire({mission:'sled',moment:'intro',step:0,ctx,field:ride,say(){}})
  const boxes=[...glass.childNodes].slice(1) as unknown as {hidden:boolean}[]
  assert.equal(boxes.length,1)
  ride.play.target=1
  for(let i=0;i<10;i++)ride.update(.05,still)
  assert.equal(boxes[0].hidden,false,'it is there while it is heard')
  ride.play.target=2
  for(let i=0;i<200;i++)ride.update(.05,still)
  assert.equal(boxes[0].hidden,true,'and gone when it is over')
  ride.dispose()
})

test('both mystery beats get a warm answer',()=>{
  assert.equal(beatsA6.events?.['rung-3'],'duel')
  for(const {at,relief} of beatsA6.relief!)assert.ok(relief>=at&&relief-at<=4)
  const calls:string[]=[],beats=new SagaBeats(beatsA6.beats)
  for(let i=0;i<3;i++){
    beats.fire({mission:'sled',moment:'step',step:1,say:cue=>calls.push(cue)})
    beats.fire({mission:'gudnabud',moment:'ready',step:0,say:cue=>calls.push(cue)})
  }
  assert.deepEqual(calls,['s09-mid-4','s09-mid-5'])
})

test('the map has its old clip in the hut, and the story the one about the radio',()=>{
  const {'s09-map-3':map,'s09-mid-3':story}=storyVoiceClips
  assert.deepEqual([map.speaker,map.text],['sigurvins','Ég samdi þrjú lög á meðan ég beið!'])
  assert.deepEqual([story.speaker,story.text],['sigurvins','Takið útvarpið með! Ég kem á skíðum.'])
  // The very recording of before, not a new reading of it.
  const bytes=readFileSync(new URL('../src/story-voices/'+map.file,import.meta.url))
  assert.equal(createHash('sha256').update(bytes).digest('hex').slice(0,12),'a90de37c8b54')
})

test('Halli dares them before the duel in the snow',()=>{
  const heard:unknown[][]=[]
  new SagaBeats(beatsA6.beats).fire({mission:'rung-3',moment:'intro',step:0,say:(...line)=>{heard.push(line)}})
  assert.deepEqual(heard,[['s08-mid-1',undefined,undefined]])
})

test('sled and transmitter reach home from a fresh start with keyboard, shared keyboard and one pad',t=>{
  miniDocument(t)
  // From the map and as the next step of the story: each has its own words in the hut and its own host before the ride.
  for(const onTrail of [false,true])for(const controls of ['keyboard','pair','pad']){
    const pad={id:'Xbox Controller',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:18},()=>({pressed:false,value:0}))}
    const host=Object.assign(new EventTarget(),{navigator:{getGamepads:()=>controls==='pad'?[pad]:[]},localStorage:{getItem:()=>null}}) as unknown as Window
    const inputs=new Inputs(host)
    inputs.poll()
    const crew=new StoryControls(inputs,'aron',controls!=='keyboard')
    const heard:string[]=[],beats=new SagaBeats(beatsA6.beats)
    let done=0
    const hud={hidden:false,append(){}} as unknown as HTMLElement
    const ctx:FieldContext={root:new Group(),hud,track:road624,winter:true,light:'aurora',ground,tune:makeTune,
      car:cars.find(c=>c.id==='motorbike')!,onTrail,draw(){},end(){done++}}
    const ride:Trailride&FamilyField=new Trailride(ctx,false,()=>'', 'sled')
    const say=(cue:string)=>heard.push(cue)
    beats.fire({mission:'sled',moment:'intro',step:0,ctx,field:ride,say})
    const press=()=>{inputs.poll();inputs.actions(true);return crew.frame(inputs.drive(),true).drive}
    if(controls==='pair')ctx.heroPedals=()=>({aron:1,joi:0})
    ride.update(.05,press())
    assert.equal(ride.sagaBusy,true)
    if(controls==='keyboard')for(let frame=0;frame<121;frame++)ride.update(.05,press())
    else if(controls==='pair'){
      // The first seat can keep driving while the other elects to skip.
      ctx.heroPedals=()=>({aron:1,joi:1})
      for(let i=0;i<80;i++)ride.update(.05,press())
      assert.equal(ride.sagaBusy,true)
      for(let i=0;i<12;i++)ride.update(.05,press())
    } else ride.advance()
    assert.equal(ride.sagaBusy,false)
    assert.equal(ctx.hud.hidden,false)
    assert.equal(ride.phase,'intro')
    heard.push('host-sled-'+(ride.hostIndex+1))
    ride.advance()
    if(controls==='pad')pad.buttons[7].value=.97
    else host.dispatchEvent(Object.assign(new Event('keydown'),{code:controls==='pair'?'ArrowUp':'KeyW',repeat:false}))
    const drive=press()
    assert.ok(drive.throttle>.8,controls)
    for(let frame=0;frame<9000&&ride.play.phase==='drive';frame++){
      ride.update(.05,drive)
      beats.fire({mission:'sled',moment:'step',step:ride.play.target,ctx,field:ride,say})
    }
    assert.ok(ctx.root.getObjectByName('Útvarp · sendir'))
    const told=onTrail?['s09-mid-3','host-sled-2','s09-mid-4']:['s09-map-3','host-sled-1','s09-mid-4']
    assert.deepEqual(heard,controls==='pad'?told.slice(1):told)
    // The welcome home is seen first: a press right on arrival leaves it standing.
    ride.advance()
    assert.equal(done,0)
    for(let i=0;i<51;i++)ride.update(.05,drive)
    ride.advance()
    assert.equal(done,1)
    ride.dispose()
    crew.dispose()
  }
})

test('at the fire Sigurvin knows the song the child has just played, and plays it once',()=>{
  const cues:string[]=[],heard:string[]=[]
  const ctx:FieldContext={root:new Group(),hud:{hidden:false} as HTMLElement,track:road624,light:'aurora',winter:true,
    car:cars.find(c=>c.id==='legacy03')!,tune:makeTune,ground,draw(){},end(){},sceneCue(name){cues.push(name);return undefined}}
  let passed=0,closed=0
  const story={phase:'drive',lineIndex:0,close(){closed++;story.phase='done'}}
  const field={story,live(){},advance(){},dispose(){},update(){passed++}} as unknown as FamilyField
  new SagaBeats(beatsA6.beats).fire({mission:'bonfire',moment:'intro',step:0,ctx,field,say:cue=>heard.push(cue)})
  const idle={throttle:0,steer:0,brake:0,clutch:0,handbrake:false,boost:false,shiftUp:false,shiftDown:false,reset:false}
  field.update(.05,idle)
  story.phase='outro'
  story.lineIndex=-1
  field.update(.05,idle)
  assert.equal(passed,2,'the greeting with the cocoa is heard out')
  story.lineIndex=0
  for(let i=0;i<150&&!closed;i++)field.update(.05,idle)
  assert.deepEqual(heard,['bonfire-outro-1'])
  assert.deepEqual(cues,['strum'])
  assert.equal(closed,1)
  assert.equal(passed,2)
  assert.equal(ctx.hud.hidden,false)
})

test('the live rescue carries a real body and a sled, then hands control back without missing a frame',()=>{
  const ctx:FieldContext={root:new Group(),hud:{} as HTMLElement,track:road624,light:'aurora',winter:true,
    car:cars.find(c=>c.id==='cx30')!,tune:makeTune,ground,draw(){},end(){}}
  const heard:string[]=[],beats=new SagaBeats(beatsA6.beats)
  const input={throttle:1,steer:0,brake:0,clutch:0,handbrake:false,boost:false,shiftUp:false,shiftDown:false,reset:false}
  const run={x:100,z:200,yaw:0}
  let frames=0
  const field={drive:{run},advance(){},dispose(){},update(){frames++;run.z--}}
  const cross=(step:number)=>beats.fire({mission:'sled',moment:'drive',step,ctx,field,say:id=>heard.push(id)})
  cross(17.99)
  assert.deepEqual(heard,[])
  cross(18.2)
  cross(20)
  assert.deepEqual(heard,['s09-mid-2'])
  const airlift=ctx.root.getObjectByName('Fálki · flutningur')!
  const family:FamilyField=field
  for(let i=0;i<94;i++){
    family.update(.05,input)
    if(i===19){
      assert.equal(airlift.visible,true)
      assert.ok(airlift.getObjectByName('Bodywork') instanceof Mesh)
      assert.ok(airlift.getObjectByName('Snowmobile cowl') instanceof Mesh)
      assert.equal(airlift.getObjectByName('Flight deck')!.visible,false)
    }
  }
  assert.equal(airlift.visible,false)
  assert.equal(frames,94)
  field.dispose()
})
