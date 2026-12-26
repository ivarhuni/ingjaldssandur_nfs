import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { Group, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { heroPose } from '../src/cutscene-actors'
import { sceneActs, sceneCues, sceneFaults, sceneLines, worldLight } from '../src/cutscene'
import { makeView } from '../src/cutscene-camera'
import { CutscenePlayer } from '../src/cutscene-player'
import { films } from '../src/cutscenes'
import { beyondLine, roadMark } from '../src/cutscenes/marks-a7'
import { cupRoster } from '../src/cutscenes/set-a7-hall'
import { bridge, descentLength, ghostLead, ghostTrail, greetingAt } from '../src/descent'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { PipeSong, pipeDistance, pipeSong } from '../src/ghost-pipes'
import { Inputs } from '../src/input'
import { cupRounds, cupRace, farewell, RaceClock, neonCup } from '../src/neon-cup'
import { keptNow } from './kept-now'
import { lampsNow } from './lamps-now'
import type { SkyLight } from '../src/sky'
import { AuroraRun, calls, auroraDrive, auroraField, Companion, Greeting } from '../src/aurora-run'
import { road624 } from '../src/road-624'
import { beatsA7, rallyFinale } from '../src/saga-beats-a7'
import { lampOrder, sagaCar } from '../src/saga-car'
import { chaseView, framing } from '../src/story-chase'
import { StoryPlay } from '../src/story-play'
import { storyBook } from '../src/story-book'
import { StoryControls } from '../src/story-controls'
import { storyVoiceClips, voiceParts } from '../src/story-voices'
import type { Drive } from '../src/types'
import { makeVehicle } from '../src/vehicle'

const car=cars.find(c=>c.id==='cx30')!,ground=drivingSurface(road624)
const pedal:Drive={steer:0,throttle:1,brake:0,clutch:0,boost:false,handbrake:false,reset:false,shiftUp:false,shiftDown:false}
const context=():FieldContext=>({root:new Group(),hud:{} as HTMLElement,track:road624,light:'aurora',winter:false,car,tune:makeTune,ground,draw(){},end(){}})
const ids=['s10-open','s10-pipur','s10-end']
test('the finale fits its reel clocks, captions, acts, established voices and approved readings',()=>{
  assert.deepEqual(ids.map(id=>films[id].scene.total),[43.5,10,40])
  const clips=voiceParts['saga-a7']
  assert.equal(Object.keys(clips).length,18)
  for(const [cue,clip] of Object.entries(clips)){
    assert.ok(['arelia','brodir','kristjan','sigurvins'].includes(clip.speaker),cue)
    assert.ok(existsSync('src/story-voices/'+clip.file))
    assert.ok(clip.duration>0)
  }
  for(const id of ids){
    const {scene}=films[id]
    assert.deepEqual(sceneFaults(scene,{opening:id==='s10-open',clip:cue=>storyVoiceClips[cue]?.duration}),[])
    for(const line of sceneLines(scene)){
      const clip=storyVoiceClips[line.cue]
      assert.equal(clip.speaker,line.who)
      assert.equal(clip.text,line.is)
      if(clips[line.cue])assert.ok(clip.duration<=line.hold!)
      assert.ok(line.en.length)
      if(line.shown)assert.ok(sceneActs(scene).some(a=>a.who===line.shown?.who&&Math.abs(a.t-line.t)<=1))
    }
    assert.equal(sceneCues(scene).filter(c=>c.cue==='reed').length,0)
  }
  const greetings=ids.flatMap(id=>sceneActs(films[id].scene).filter(a=>a.do==='greet').map(a=>a.who))
  assert.deepEqual(greetings,['joi','joi','aron'])
  const insert=sceneActs(films['s10-pipur'].scene)
  assert.equal(heroPose('joi',insert,9,()=>undefined,undefined,{seat:'car',drives:true}).seat,'car')
  const timing=beatsA7.relief![0]
  assert.ok(timing.relief-timing.at<=4)
  assert.equal(sceneCues(films['s10-pipur'].scene).find(c=>c.cue==='hum')?.at,timing.relief)
})

for(const id of ids)test(id+' seeks to repeatable camera positions and leaves the adults beyond four metres',()=>{
  const {scene,set}=films[id],ctx={...context(),...worldLight(scene.world!)},view=makeView()
  ctx.draw=(eye,aim,fov)=>{view.eye.copy(eye);view.aim.copy(aim);view.fov=fov}
  const player=new CutscenePlayer(ctx,scene,set,{framing:framing('rally'),seen:false})
  const moments=scene.shots.flatMap(s=>[s.t0,s.t0+s.dur/2,s.t0+s.dur-.001]).concat(scene.total)
  const images=moments.map(t=>{
    player.frame(t)
    const {eye,aim,fov}=view
    assert.ok(eye.y>=ground(eye.x,eye.z)+.19,id+' below ground at '+t)
    const axis=aim.clone().sub(eye).normalize(),right=axis.clone().cross(new Vector3(0,1,0)).normalize()
    const company=player.set.root.getObjectByName('Cast')
    for(const adult of company?.children??[]){
      if(!adult.visible||!(adult instanceof Group))continue
      const delta=adult.getWorldPosition(new Vector3()).add(new Vector3(0,1.5,0)).sub(eye)
      const depth=delta.dot(axis)
      if(depth>0&&Math.abs(delta.dot(right))<.39+depth*Math.tan(fov*Math.PI/360)*16/9)
        assert.ok(delta.length()>=4,id+' '+adult.name+' at '+t+' only '+delta.length())
    }
    return [eye.clone(),aim.clone(),fov] as const
  })
  for(const [i,t] of moments.entries()){
    player.frame(t)
    const [eye,aim,fov]=images[i]
    assert.ok(view.eye.distanceTo(eye)<1e-7&&view.aim.distanceTo(aim)<1e-7&&view.fov===fov)
  }
  if(id==='s10-end'){
    player.frame(10.5)
    const speaker=player.set.root.getObjectByName('Cast')?.children.find(c=>c.name.includes('Kristján'))
    assert.ok(speaker?.visible,'Langafi is visible for his room line')
    const face=speaker.getWorldPosition(new Vector3()).add(new Vector3(0,1.55,0)).sub(view.eye)
    const axis=view.aim.clone().sub(view.eye).normalize(),right=axis.clone().cross(new Vector3(0,1,0)).normalize()
    assert.ok(Math.abs(face.dot(right))+.21<face.dot(axis)*Math.tan(view.fov*Math.PI/360)*16/9)
  }
  if(id==='s10-open'){
    const {x,y,z,yaw}=player.set.pose('car',scene.total)
    const chase=chaseView({x,z,h:y,bearing:yaw,speed:scene.handoff.speed},framing('rally'),ground,makeView())
    assert.ok(view.eye.distanceTo(chase.eye)<.05&&view.aim.distanceTo(chase.aim)<.05)
  }
  player.dispose()
})

test('out-of-order pipes hum without solving, rearming or timing out the sequence',()=>{
  const tune=new PipeSong()
  assert.equal(tune.pass(2),'pipe-short')
  assert.equal(tune.pass(0),'pipe-long')
  assert.equal(tune.pass(2),'pipe-short')
  assert.equal(tune.complete,false)
  tune.pass(1);tune.pass(2)
  assert.equal(tune.complete,true)
  assert.deepEqual(sceneCues(films['s10-pipur'].scene).filter(c=>c.cue.startsWith('pipe-')).map(c=>c.at),pipeSong.map(p=>p.at))
})

test('the approach and runout keep all four tyres on the surveyed deck beyond both timing lines',()=>{
  for(const line of [0,descentLength]){
    const floor=beyondLine(ground,line)
    for(const d of [1,9,20,40,53]){
      const station=line+(line?d:-d)
      for(const offset of [-1.55,0,1.55]){
        const {x,z}=roadMark(station,offset)
        assert.ok(Math.abs(floor(x,z)-road624.at(station).position.y-.016)<.001)
      }
    }
  }
})

test('either pedal moves the car, and the pipes stay exactly in time',()=>{
  for(const {at} of pipeSong)assert.ok(Math.abs(pipeDistance(at,1)-pipeDistance(at))<1e-7)
  assert.ok(pipeDistance(2,1)>pipeDistance(2,0)+1)
  let last=-Infinity
  for(let t=0;t<8;t+=.01){
    assert.ok(pipeDistance(t,1)>last)
    last=pipeDistance(t,1)
  }
})

test('the authored descent waits, handles recovery and lets the player reach the flag first',()=>{
  const friend=new Companion(car)
  assert.ok(friend.film.matches(road624)&&friend.film.duration)
  for(const d of [0,1,20,456,6500,6598,bridge,8377,descentLength]){
    for(let i=0;i<400;i++){
      friend.step(1/60,{distance:d,lateral:0,speed:0})
      assert.ok(friend.rate>=.85&&friend.rate<=1.15)
      assert.ok(friend.distance-d<=ghostLead+.001&&d-friend.distance<=ghostTrail+.001)
    }
  }
  assert.ok(Math.abs(friend.distance-descentLength+2.2)<.01)
})

test('the one-pedal descent has a moving ghost, a two second bend, four calls, ten lights and one answer',()=>{
  const run=new AuroraRun(context()),cues:string[]=[],said:{cue:string,at:number,until:number}[]=[]
  let clock=0
  let side=0,slow=0,join=0,approach=0,reveal=0
  for(let i=0;i<6000&&run.race.player.finished===null;i++){
    clock+=.1
    run.step(.1,{...pedal,kvitta:run.hello.open},c=>cues.push(c),l=>said.push({cue:l.cue,at:clock,until:clock+l.t+l.hold!}))
    const d=run.race.player.distance
    if(run.bend>=0&&run.bend<2)side++
    if(run.race.miniTurbo>0)slow++
    if(!join&&run.joined)join=d
    if(!approach&&run.approaching)approach=d
    if(run.reveal>=0&&run.reveal<2.3)reveal++
    if(d>90&&d<greetingAt-100&&Math.abs(d-3866)>100)assert.ok(run.friend.distance-d>=15.98)
    assert.ok(Math.abs(run.friend.lateral)<=2.56+.01)
    assert.ok(Math.abs(run.friend.distance-d)<25.01)
    if(d>greetingAt+210)assert.ok(run.friend.distance<d)
  }
  assert.ok(run.race.player.finished)
  assert.ok(side>=19&&side<=21)
  assert.ok(slow>0,'a guided slide charged the same drift turbo')
  assert.ok(join>=bridge&&join<bridge+5)
  assert.ok(approach>=bridge-120&&approach<bridge-112)
  assert.ok(reveal>=22&&reveal<=24)
  assert.deepEqual(said.map(l=>l.cue),['s10-mid-4','rally-intro-1','s10-mid-5','rally-drive-2'])
  said.forEach((l,i)=>assert.ok(l.until<(said[i+1]?.at??clock),l.cue+' is heard to its end'))
  for(const {line} of calls){
    assert.equal(storyVoiceClips[line.cue].text,line.is)
    assert.equal(storyVoiceClips[line.cue].speaker,line.who)
    assert.ok(storyVoiceClips[line.cue].duration<=line.hold!+.001,line.cue)
  }
  assert.equal(cues.filter(c=>c.startsWith('horn')).length,11)
  assert.equal(cues.at(-1),'ghost-home')
})

test('the finish lens tracks the climbing companion past the crossbar until it fades',()=>{
  const ctx=context(),view=makeView()
  ctx.draw=(eye,aim,fov)=>{view.eye.copy(eye);view.aim.copy(aim);view.fov=fov}
  const field=auroraField(ctx),run=field.drive
  for(let i=0;i<4000&&run.race.player.finished===null;i++)run.step(.1,pedal,()=>{},()=>{})
  assert.ok(run.race.player.finished)
  const road=road624.at(run.friend.distance)
  for(let i=0;i<=28;i++){
    field.update(.1,pedal)
    const t=i*.1
    const centre=road.position.clone().addScaledVector(road.right,run.friend.lateral).addScaledVector(road.forward,t*9)
    centre.y+=.86+1.9*(1+t)**2
    const turn=view.aim.clone().sub(view.eye).angleTo(centre.sub(view.eye))
    assert.ok(turn<view.fov*Math.PI/360,'out of shot after '+t+' seconds')
  }
  field.dispose()
})

test('a late greeting is optional and cannot ring the convoy',()=>{
  const hello=new Greeting(),cues:string[]=[]
  for(let i=0;i<51;i++)hello.step(.1,greetingAt+i,i>=31,c=>cues.push(c))
  assert.deepEqual(cues,[])
  assert.equal(hello.open,false)
})

test('all three fields use twelve drivers, the full item game and allow throttle alone to finish',()=>{
  assert.equal(neonCup.racing,true)
  assert.deepEqual(cupRounds.map(t=>t.id),['alfadalur','villingadalur','airport'])
  assert.equal(new Set(cupRoster).size,11)
  for(let row=0;row<cupRounds.length;row++){
    const race=cupRace(context(),row),clock=new RaceClock(race)
    assert.equal(race.racers.length,12)
    assert.equal(race.racers.filter(r=>r.car.id==='cx30').length,2)
    assert.ok(race.items.enabled)
    for(let i=0;i<6500&&race.player.finished===null;i++)clock.advance(.1,pedal)
    assert.ok(race.player.finished,race.track.id+' stalled at '+race.player.distance)
  }
})

test('in the story a round of the final has two laps, and Sigurvins says who has the cup before Logi gives his hand',()=>{
  for(const [onTrail,laps] of [[true,2],[false,3]] as const)for(let row=0;row<3;row++) {
    const race=cupRace({...context(),onTrail},row)
    assert.equal(race.track.laps,laps)
    assert.equal(race.track.id,cupRounds[row].id)
  }
  assert.ok(cupRounds.every(track=>track.laps===3))
  for(const won of [true,false]) {
    const {lines,total,reach}=farewell(won)
    assert.deepEqual(lines.map(l=>l.cue).slice(0,2),[won?'s10-mid-6':'s10-mid-7','s10-mid-3'])
    lines.slice(1).forEach((line,i)=>assert.ok(line.t>=lines[i].t+(storyVoiceClips[lines[i].cue]?.duration??2.6),line.cue))
    assert.ok(total>reach+7)
  }
})

test('a split keyboard and a gamepad helper can each fire a pocket between physics ticks',()=>{
  for(const padSeat of [false,true]){
    const pad={id:'Xbox Controller',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:18},()=>({pressed:false,value:0}))}
    const host=Object.assign(new EventTarget(),{navigator:{getGamepads:()=>padSeat?[pad]:[]},localStorage:{getItem:()=>null}}) as unknown as Window
    const key=(code:string)=>host.dispatchEvent(Object.assign(new Event('keydown'),{code,repeat:false}))
    const input=new Inputs(host)
    input.poll()
    const crew=new StoryControls(input,'aron',true)
    if(padSeat){pad.buttons[7].value=.64;pad.buttons[4].value=1}else{key('ArrowUp');key('Enter')}
    input.poll();input.actions(true)
    const press=crew.raceDrive()
    assert.ok(press.throttle>.3&&press.item)
    const race=cupRace(context(),0),clock=new RaceClock(race)
    race.items.player.held='turbo'
    clock.advance(.002,press);clock.advance(.025,pedal)
    assert.notEqual(race.items.player.held,'turbo')
    crew.dispose()
  }
})

test('the tenth page keeps its own ending, and says a word about the car only when it lights the last lamp',()=>{
  const book=(open:readonly string[])=>{
    const said:string[]=[],ended:string[]=[],ctx=context()
    ctx.end=title=>{ended.push(title)}
    for(const id of lampOrder)if(!open.includes(id))sagaCar.light(id)
    const field={story:{},advance(){},dispose(){},update(){}},own=field.update
    rallyFinale({field,ctx,mission:'rally',moment:'intro',step:0,say:cue=>said.push(cue)})
    assert.equal(field.update,own)
    ctx.end('Sæból')
    assert.deepEqual(ended,['Sæból'])
    return said
  }
  assert.deepEqual(book(['rally','sled']),[])
  assert.deepEqual(book(['rally']),['s10-mid-1'])
  assert.deepEqual(book([]),[],'played again it is nothing new')
})

test('both full fields stay live and holding brake can leave them only once',()=>{
  for(const drive of [neonCup,auroraDrive]){
    let ended=0,pictures=0
    const reds=new Set<number>()
    const ctx=context(),track=drive.track!
    Object.assign(ctx,{track,ground:drivingSurface(track),light:drive.light})
    ctx.end=()=>{ended++}
    ctx.draw=(eye,aim,_fov,_dt,model)=>{
      assert.ok(eye.distanceTo(aim)>.1&&model)
      reds.add(lampsNow(model,drive.light as SkyLight))
      pictures++
    }
    const field=drive.build(ctx)
    for(let i=0;i<56;i++)field.update(.1,i<20?pedal:{...pedal,throttle:0,brake:1})
    field.advance()
    assert.equal(ended,1)
    assert.ok(pictures>=40&&pictures<52,pictures+' frames before leaving')
    assert.ok(reds.size>1,'the brake reached the ground')
    if(drive===neonCup)assert.ok(keptNow(ctx.root)>50)
    field.dispose()
    assert.equal(keptNow(ctx.root),0,'the rivals go with their scene')
  }
})
