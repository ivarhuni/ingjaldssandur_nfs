import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { Group, Mesh, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { storyCupKey } from '../src/cup'
import { CupLeg, Harbour, journal } from '../src/cup-day'
import { keptNow } from './kept-now'
import { lampsNow } from './lamps-now'
import { sceneActs, sceneCues, sceneFaults, sceneLines, worldLight } from '../src/cutscene'
import { makeView } from '../src/cutscene-camera'
import { CutscenePlayer } from '../src/cutscene-player'
import { filmsA3 } from '../src/cutscenes/films-a3'
import { marksA3 } from '../src/cutscenes/marks-a3'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { Inputs } from '../src/input'
import { road624 } from '../src/road-624'
import { SagaBeats, SagaBook, sagaDrives } from '../src/saga-beats'
import { beatsA3 } from '../src/saga-beats-a3'
import { sagaChapters } from '../src/saga-chapters'
import { chaseView, framing } from '../src/story-chase'
import { StoryControls } from '../src/story-controls'
import { storyVoiceClips, voiceParts } from '../src/story-voices'
import type { Drive } from '../src/types'

const car=cars.find(c=>c.id==='cx30')!,ground=drivingSurface(road624)
function context():FieldContext {
  return {root:new Group(),hud:{} as HTMLElement,track:road624,light:'day',winter:false,
    car,tune:makeTune,ground,draw(){},end(){}}
}
const pedal:Drive={steer:0,throttle:1,brake:0,clutch:0,boost:false,handbrake:false,reset:false,shiftUp:false,shiftDown:false}
test('five films, two silent heroes, one salute and an answer to both scares',()=>{
  assert.deepEqual(filmsA3.map(({scene})=>[scene.id,scene.total]),[
    ['s04-open',32],['s04-garage',4],['s04-end',12],['s05-open',36],['s05-end',29]])
  for(const {scene} of filmsA3){
    assert.deepEqual(sceneFaults(scene,{opening:scene.id.endsWith('-open')}),[])
    assert.ok(!sceneCues(scene).some(c=>c.cue==='reed'))
  }
  assert.equal(filmsA3.flatMap(f=>sceneActs(f.scene)).filter(a=>a.who==='joi'&&a.do==='greet').length,1)
  assert.equal(beatsA3.relief?.length,2)
  for(const {scene,at,relief} of beatsA3.relief!){
    assert.ok(relief>at&&relief<=at+4)
    assert.ok(sceneCues(filmsA3.find(f=>f.scene.id===scene)!.scene).some(c=>c.at===relief))
  }
})

test('twenty new recordings and five reprises in the shore and Cup films fit the cuts',()=>{
  const part=voiceParts['saga-a3']
  assert.equal(Object.keys(part).length,20)
  const lines=filmsA3.flatMap(({scene})=>{
    assert.deepEqual(sceneFaults(scene,{opening:scene.id.endsWith('-open'),clip:k=>storyVoiceClips[k]?.duration}),[])
    return sceneLines(scene)
  })
  assert.equal(lines.filter(l=>!(l.cue in part)).length,5)
  assert.deepEqual([...lines.filter(l=>l.cue in part).map(l=>l.cue),'s05-mid-1','s05-mid-2','s05-mid-3'].sort(),Object.keys(part).sort())
  for(const line of lines){
    const clip=storyVoiceClips[line.cue]
    assert.equal(clip.speaker,line.who,line.cue)
    assert.equal(clip.text,line.is,line.cue)
    assert.ok(clip.duration>0&&clip.duration<=line.hold!+.001,line.cue)
    assert.ok(existsSync(new URL('../src/story-voices/'+clip.file,import.meta.url)))
  }
  for(const [index,duration] of [3.1,4.3,4.3].entries()){
    const clip=part['s05-mid-'+(index+1)]
    assert.ok(clip.duration>0&&clip.duration<=duration)
    assert.equal(clip.speaker,index?'sigurvins':'gauja')
    assert.ok(existsSync(new URL('../src/story-voices/'+clip.file,import.meta.url)))
  }
})

for(const {scene,set,chapter} of filmsA3)test(scene.id+' keeps its camera on seek, adults at least four metres away and a matched chase',()=>{
  const ctx={...context(),...worldLight(scene.world!)},seen=makeView(),frame=framing(chapter!)
  ctx.draw=(eye,aim,fov)=>{seen.eye.copy(eye);seen.aim.copy(aim);seen.fov=fov}
  const player=new CutscenePlayer(ctx,scene,set,{framing:frame,seen:false})
  const samples=scene.shots.flatMap(s=>[.001,.22,.5,.8,.999].map(u=>s.t0+u*s.dur)).concat(scene.total)
  const poses=samples.map(t=>{
    player.frame(t)
    const shot=scene.shots.find(s=>s.t0<=t&&t<s.t0+s.dur)??scene.shots.at(-1)!
    assert.ok(seen.eye.y>=ctx.ground(seen.eye.x,seen.eye.z)+.1,'above ground at '+t)
    const axis=seen.aim.clone().sub(seen.eye).normalize(),right=axis.clone().cross(new Vector3(0,1,0)).normalize()
    for(const {who} of shot.acts??[]){
      if(who!=='betty'&&who!=='arelia'&&who!=='kristjan'&&who!=='logi')continue
      const delta=player.set.look(who,t,new Vector3()).sub(seen.eye),forward=delta.dot(axis)
      if(forward>0&&Math.abs(delta.dot(right))<forward*Math.tan(seen.fov*Math.PI/360)*16/9)
        assert.ok(delta.length()>=4,who+' at '+t+'s, '+delta.length()+'m')
    }
    return [seen.eye.clone(),seen.aim.clone(),seen.fov] as const
  })
  for(const [i,t] of samples.entries()){
    player.frame(t)
    const [eye,aim,fov]=poses[i]
    assert.ok(eye.distanceTo(seen.eye)<1e-6&&aim.distanceTo(seen.aim)<1e-6&&seen.fov===fov,'seek '+t)
  }
  if(scene.open!==0){
    const {x,y,z,yaw}=player.set.pose('car',scene.total)
    const mark=marksA3[scene.handoff.mark as keyof typeof marksA3]
    assert.ok(Math.hypot(x-mark.x,z-mark.z)<.05)
    const view=chaseView({x,z,h:y,bearing:yaw,speed:scene.handoff.speed},frame,ground,makeView())
    assert.ok(view.eye.distanceTo(seen.eye)<.05&&view.aim.distanceTo(seen.aim)<.05)
    assert.ok(Math.abs(player.set.speed(scene.total)-scene.handoff.speed)<.3)
  }
  player.dispose()
})

test('Aron stays for the keys and both occupants ride inside the moving Rover',()=>{
  const {scene,set,chapter}=filmsA3.find(f=>f.scene.id==='s04-open')!
  const ctx={...context(),car:cars.find(c=>c.id==='rover')!}
  const reel=new CutscenePlayer(ctx,scene,set,{framing:framing(chapter!),seen:false})
  const heroes=reel.set.root.getObjectByName('Cutscene · heroes')!
  for(const t of [20.1,21.64,22.96,26.38,28.68,29.46,30.3,31.91]){
    reel.frame(t)
    reel.set.root.updateMatrixWorld(true)
    const rover=reel.set.driver.root
    const side:number[]=[]
    for(const id of ['Aron Máni','Jói']){
      const actor=heroes.getObjectByName(id)!
      assert.ok(heroes.visible&&actor.visible,id+' at '+t)
      if(t<26)continue
      const local=rover.worldToLocal(actor.getWorldPosition(new Vector3()))
      assert.ok(Math.abs(local.x)<.44&&Math.abs(local.z)<.16,id+' slipped out at '+t)
      side.push(local.x)
    }
    if(t>=26)assert.ok(side[0]*side[1]<0,'one rider in each seat')
  }
  reel.dispose()
})

test('both drawings clear the cuffs and the letterbox while Aron holds up his book',()=>{
  const {scene,set,chapter}=filmsA3.find(f=>f.scene.id==='s05-end')!
  const camera=new PerspectiveCamera(37,16/9),ray=new Raycaster(),ctx=context()
  ctx.draw=(eye,aim,fov)=>{
    camera.position.copy(eye);camera.lookAt(aim);camera.fov=fov
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
  }
  const reel=new CutscenePlayer(ctx,scene,set,{framing:framing(chapter!),seen:false})
  const page=reel.set.root.getObjectByName('Draugur?')!
  for(const t of [21.36,21.9,22.4,22.97,23.19]){
    reel.frame(t)
    reel.set.root.updateMatrixWorld(true)
    const visible:Mesh[]=[]
    reel.set.root.traverseVisible(o=>{if(o instanceof Mesh)visible.push(o)})
    for(const x of [-.244,-.17,-.09,.09,.15,.21])for(const y of [-.143,-.09,-.035,0,.07,.134]){
      const p=page.localToWorld(new Vector3(x,y,0))
      ray.set(camera.position,p.clone().sub(camera.position).normalize())
      ray.far=camera.position.distanceTo(p)+.005
      const [hit]=ray.intersectObjects(visible,false)
      assert.ok(hit?.object===page,'occluded at '+[t,x,y]+' by '+hit?.object.name)
      p.project(camera)
      assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<.743,'off screen at '+[t,x,y,p.x,p.y])
    }
  }
  reel.dispose()
})

test('the two shore duels and the Cup visits are interleaved in story order',()=>{
  assert.deepEqual(sagaChapters[3].missions,['rubbish','rung-6','birds','fishing','plane','rung-5'])
  assert.deepEqual(sagaChapters[4].missions,['cup-1','kubb','bakery','cup-2','cup-3'])
  assert.equal(sagaDrives['rung-6'],'duel')
  assert.equal(sagaDrives['rung-5'],'duel')
})

function controls(gamepad:boolean){
  const pad={id:'Xbox Controller',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
    buttons:Array.from({length:18},()=>({pressed:false,value:0}))}
  const host=Object.assign(new EventTarget(),{
    navigator:{getGamepads:()=>gamepad?[pad]:[]},localStorage:{getItem:()=>null},
  }) as unknown as Window
  const input=new Inputs(host)
  input.poll()
  const crew=new StoryControls(input,'aron',true)
  if(gamepad)pad.buttons[7].value=.65
  else host.dispatchEvent(Object.assign(new Event('keydown'),{code:'ArrowUp',repeat:false}))
  input.poll()
  input.actions(true)
  const drive=crew.raceDrive()
  crew.dispose()
  assert.ok(drive.throttle>.3)
  return drive
}

test('a single pedal finishes each rolling start, with standings saved once between visits',()=>{
  const keyboard=controls(false),pad=controls(true),writes:string[]=[]
  const store={getItem:()=>writes.at(-1)??null,setItem:(key:string,s:string)=>{assert.equal(key,storyCupKey);writes.push(s)}}
  const places:number[]=[]
  assert.equal(new CupLeg(1,context(),store).cup,undefined)
  for(const leg of [0,1,2] as const){
    const lap=new CupLeg(leg,context(),store),drive=leg===1?pad:keyboard
    assert.equal(lap.race.racers.length,12)
    assert.equal(lap.race.player.speed,10)
    assert.equal(lap.race.countdown,0)
    assert.ok(lap.race.racers.some(r=>r.car.id==='lancer'))
    for(let i=0;!lap.done&&i<7200;i++)lap.step(.05,drive)
    assert.ok(lap.done,'round '+(leg+1))
    places.push(lap.race.position)
    lap.step(.05,drive)
    assert.deepEqual(lap.cup!.standings.find(row=>row.player)?.finishes,places)
    assert.equal(lap.cup!.complete,leg===2)
    assert.equal(writes.length,Math.min(2,leg+1))
  }
  assert.deepEqual(new CupLeg(1,context(),store).cup?.standings.find(row=>row.player)?.finishes,places.slice(0,1))
})

test('the standing of the Cup goes on from race to race where the storage takes nothing',t=>{
  const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage'), kept=new Map<string,string>()
  t.after(()=>{if(before)Object.defineProperty(globalThis,'localStorage',before);else Reflect.deleteProperty(globalThis,'localStorage')})
  let refuses=true
  // An old standing lies there and can be read all the while.
  kept.set(storyCupKey,'{"version":3}')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>kept.get(k)??null,removeItem(){},
    setItem(k:string,v:string){if(refuses)throw new DOMException('full','QuotaExceededError');kept.set(k,v)}}})
  for(const leg of [0,1,2] as const) {
    const lap=new CupLeg(leg,context())
    assert.ok(lap.cup,'race '+(leg+1)+' knows the races before it')
    assert.equal(lap.cup.standings.find(row=>row.player)?.finishes.length,leg)
    // First, first, second: gold with the standing, a tick without it.
    lap.race.racers.forEach((r,i)=>{r.finished=100+(leg===2&&i<2?1-i:i);r.distance=lap.race.track.length*lap.race.track.laps})
    lap.step(.05,pedal)
    assert.equal(lap.won,leg===2)
  }
  // From the first write that is taken the storage is asked again.
  refuses=false
  journal.setItem(storyCupKey,'one')
  assert.equal(kept.get(storyCupKey),'one')
  kept.set(storyCupKey,'two')
  assert.equal(journal.getItem(storyCupKey),'two')
})

test('whoever leaves the Cup on the first picture with the points finds the next race on the trail',t=>{
  const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage'), kept=new Map<string,string>()
  t.after(()=>{if(before)Object.defineProperty(globalThis,'localStorage',before);else Reflect.deleteProperty(globalThis,'localStorage')})
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>kept.get(k)??null,removeItem(){},setItem(k:string,v:string){kept.set(k,v)}}})
  for(const [n,id] of (['cup-1','cup-2'] as const).entries()) {
    const ride=sagaDrives[id]
    assert.ok(ride&&ride!=='duel')
    const track=ride.track!, book=new SagaBook()
    let ends=0,wins=0
    // As the game does it: the kit writes the mark, and end only leads on.
    const kit={won(){wins++;book.finish(id)}} as unknown as FieldContext['kit']
    const field=ride.build({...context(),track,ground:drivingSurface(track),kit,end(){ends++}})
    assert.ok('lap' in field&&field.lap instanceof CupLeg)
    const {lap}=field
    field.update(.05,pedal)
    assert.equal(wins,0)
    lap.race.racers.forEach((r,i)=>{r.finished=100+i;r.distance=track.length*track.laps})
    field.update(.05,pedal)
    assert.ok(lap.done&&ends===0,'the points are seen, and the scene goes on')
    field.dispose()
    // The game is closed there and opened anew.
    assert.ok(new SagaBook().completed.includes(id),id)
    assert.ok(kept.has(storyCupKey))
    assert.equal(new CupLeg(n+1 as 1|2,context()).cup?.standings.find(row=>row.player)?.finishes.length,n+1,'and the next race knows it')
  }
})

test('a race of the Cup is not written on the trail before its standings, so nobody is shut out of the Cup',t=>{
  const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage'), kept=new Map<string,string>()
  t.after(()=>{if(before)Object.defineProperty(globalThis,'localStorage',before);else Reflect.deleteProperty(globalThis,'localStorage')})
  let refuses=true
  // There is room for the short word on the trail, and none for the standings.
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>kept.get(k)??null,removeItem(){},
    setItem(k:string,v:string){if(refuses&&k===storyCupKey)throw new DOMException('full','QuotaExceededError');kept.set(k,v)}}})
  const fresh=()=>new SagaBook().completed, book=new SagaBook()
  journal.setItem(storyCupKey,'one')
  book.finish('cup-1')
  book.finish('show')
  assert.deepEqual(book.completed,['cup-1','show'],'this sitting goes on')
  assert.deepEqual(fresh(),['show'])
  refuses=false
  journal.setItem(storyCupKey,'two')
  book.finish('cup-2')
  assert.deepEqual(fresh(),['cup-1','show','cup-2'])
  // A mark that is written stays written, and after the last race the ladder has the result.
  refuses=true
  kept.clear()
  const other=new SagaBook()
  other.finish('cup-1')
  journal.setItem(storyCupKey,'three')
  other.finish('cup-2')
  assert.deepEqual(fresh(),['cup-1'])
  other.finish('cup-3')
  assert.deepEqual(fresh(),['cup-1','cup-2','cup-3'])
  refuses=false
  journal.setItem(storyCupKey,'four')
})

test('an aimed shot and a pocket change each reach one physics tick',()=>{
  const lap=new CupLeg(0,context()),ticks:(Drive&{itemNext?:boolean})[]=[]
  lap.race.step=(_dt,input)=>{ticks.push({...input})}
  lap.step(.001,{...pedal,item:true,itemBack:true})
  lap.step(.05,pedal)
  assert.equal(ticks.filter(d=>d.item).length,1)
  assert.ok(ticks[0].itemBack)
  lap.step(.001,{...pedal,itemNext:true})
  lap.step(.05,pedal)
  assert.equal(ticks.filter(d=>d.itemNext).length,1)
})

test('in two seats the helper can give the pedal and fire backwards while Aron steers',()=>{
  const host=Object.assign(new EventTarget(),{
    navigator:{getGamepads:()=>[]},localStorage:{getItem:()=>null},
  }) as unknown as Window
  const input=new Inputs(host)
  input.poll()
  const crew=new StoryControls(input,'aron',true)
  for(const code of ['KeyA','ArrowUp','KeyN','Enter'])host.dispatchEvent(Object.assign(new Event('keydown'),{code,repeat:false}))
  input.poll()
  input.actions(true)
  const drive=crew.raceDrive()
  assert.ok(drive.steer<0&&drive.throttle>0&&drive.item&&drive.itemBack)
  assert.ok(!crew.raceDrive().item)
  crew.dispose()
})

test('the harbour contains crates and steel posts and stops at two minutes',()=>{
  const show=new Harbour()
  assert.equal(show.town.plan.sites.length,7)
  assert.ok(show.town.plan.solids.every(s=>s.kind==='bollard'))
  assert.ok(show.town.plan.sites.every(s=>s.district==='harbour'))
  for(let i=0;i<2401;i++)show.step(.05,pedal)
  assert.equal(show.time,120)
  assert.ok(show.driver.units>0&&show.driver.towers>0&&show.driver.score>0)
  const total=show.driver.score
  show.step(.2,pedal)
  assert.equal(show.driver.score,total)
})

test('Bettý answers only the shore film, two seconds into driving, never on a retry or an off-trail visit',()=>{
  for(const target of [0,1])for(const sagaOpening of ['s04-open',undefined]){
    const ctx={...context(),sagaOpening}
    const story={phase:'intro',step:0,target}
    const field={story,update(_dt:number,_input:Drive){},advance(){},dispose(){}}
    const heard:string[]=[]
    new SagaBeats().fire({mission:'rubbish',field,ctx,moment:'intro',step:0,say(c){heard.push(c)}})
    for(let i=0;i<50;i++)field.update(.05,pedal)
    story.phase='drive'
    for(let i=0;i<39;i++)field.update(.05,pedal)
    assert.deepEqual(heard,[])
    for(let i=0;i<60;i++)field.update(.05,pedal)
    assert.deepEqual(heard,target||!sagaOpening?[]:['utkall-answer-betty'])
  }
})

test('the second race coasts for five seconds on the pedal with one two-note greeting and a single exit',()=>{
  const ride=sagaDrives['cup-2']
  assert.ok(ride&&ride!=='duel')
  let ends=0,draws=0
  const heard:string[]=[],reds=new Set<number>(),track=ride.track!,ctx:FieldContext={...context(),track,ground:drivingSurface(track),light:'sunset' as const,
    end(){ends++},draw(_eye,_aim,_fov,_dt,model){draws++;reds.add(lampsNow(model!,'sunset'))},sceneCue(name:string){heard.push(name);return undefined}}
  const field=ride.build(ctx)
  assert.ok('lap' in field&&field.lap instanceof CupLeg)
  new SagaBeats().fire({mission:'cup-2',field,ctx,moment:'intro',step:0,say(c){heard.push(c)}})
  for(let i=0;i<10;i++)field.update(.05,i===4||i===5?{...pedal,throttle:0,brake:1}:pedal)
  assert.equal(draws,10)
  assert.ok(reds.size>1,'the brake reached the ground')
  const lap=field.lap
  for(let i=0;i<6500&&!lap.done;i++)lap.step(.05,pedal)
  assert.ok(lap.done)
  const at=lap.race.player.distance
  for(let i=0;i<99;i++)field.update(.05,pedal)
  assert.deepEqual(heard,['s05-mid-2','horn-logi'])
  assert.equal(ends,0)
  assert.equal(lap.race.player.distance,at)
  field.update(.1,pedal)
  field.advance()
  field.update(.1,pedal)
  assert.equal(ends,1)
  assert.ok(keptNow(ctx.root)>50)
  field.dispose()
  assert.equal(keptNow(ctx.root),0,'the rivals go with their scene')
})

test('a brake tap does not skip the opening grid and a deliberate hold does',()=>{
  const ride=sagaDrives['cup-1']
  assert.ok(ride&&ride!=='duel')
  const track=ride.track!,brake={...pedal,throttle:0,brake:1}
  let ends=0
  const field=ride.build({...context(),track,ground:drivingSurface(track),end(){ends++}})
  for(let i=0;i<65;i++)field.update(.05,pedal)
  field.update(.05,brake)
  assert.equal(ends,0)
  for(let i=0;i<50;i++)field.update(.05,brake)
  assert.equal(ends,1)
  field.dispose()
})

test('nothing of the story hangs smoke in the sky of the mail flight',()=>{
  assert.ok(!beatsA3.beats?.some(beat=>beat.mission==='plane'))
})
