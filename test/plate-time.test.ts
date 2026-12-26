import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test, { type TestContext } from 'node:test'
import type { FieldContext } from '../src/field'
import { plateRest, readingSeconds } from '../src/glass'
import { storyBook } from '../src/story-book'
import { storyVoiceId } from '../src/story-voice'
import { storyVoiceClips } from '../src/story-voices'
import { miniDocument, type MiniElement } from './mini-dom'
import { visible } from './kit-stage'

registerHooks({
  resolve:(specifier,context,next)=>specifier.endsWith('.css')?{url:new URL(specifier,context.parentURL).href,shortCircuit:true}:next(specifier,context),
  load:(url,context,next)=>url.endsWith('.css')?{format:'module',source:'',shortCircuit:true}:next(url,context),
})
// One rule for whoever speaks: the plate goes half a second after the voice, and never before it.
const step=.05
const context=(body:MiniElement)=>({hud:body,hint:()=>'W',motion:false} as unknown as FieldContext)
/** Seconds the plate stands from the first frame on. */
function stands(body:MiniElement,frame:(dt:number)=>void,limit=14) {
  let seconds=0
  frame(0)
  const plate=()=>body.querySelectorAll('.glass-plate').some(visible)
  assert.ok(plate(),'nobody stands there')
  while(plate()&&seconds<limit) {seconds+=step;frame(step)}
  return seconds
}
function goes(body:MiniElement,clip:string,frame:(dt:number)=>void) {
  const said=storyVoiceClips[clip]
  assert.ok(said,clip+' has no recording')
  const seconds=stands(body,frame)
  assert.ok(Math.abs(seconds-said.duration-plateRest)<=step+1e-6,clip+': '+seconds.toFixed(2)+' s for a voice of '+said.duration)
}

test('on the rides: the welcome also when he drives off at once, and the ending',async t=>{
  const {trailPanel}=await import('../src/trailride-hud')
  for(const [kind,onTrail] of [['quad',false],['quad',true],['six',false],['sled',false],['sled',true]] as const)for(const end of [false,true]) {
    const body=miniDocument(t), play={kind,phase:end?'outro':'intro',time:0,target:0,touched:false,stopped:false,run:{speed:0},route:{stops:[0,1,2,3]}}
    const panel=trailPanel({...context(body),onTrail} as FieldContext,play as never)
    goes(body,'host-'+kind+(end?'-outro':'')+(onTrail&&(kind==='quad')===end?'-2':'-1'),dt=>{panel.update(dt);if(!end&&dt)play.phase='drive'})
    panel.dispose()
  }
})
test('at the kubb: before each match, also when they begin at once, and after it',async t=>{
  const {Scoreboard}=await import('../src/kubb')
  for(const round of [0,1,2])for(const end of [false,true]) {
    const body=miniDocument(t),hud=new Scoreboard(context(body)),match={phase:end?'outro':'intro',round,team:{captain:'gauja'},complete:end&&round===2,ready:true,home:true}
    goes(body,'host-kubb-'+(end?'outro-':'')+(round+1),dt=>{hud.update(match as never,dt);if(!end&&dt)match.phase='drive'})
    hud.dispose()
  }
})
test('at Christmas: each of the calls and both ends',async t=>{
  const {ChristmasHud}=await import('../src/christmas-hud'), {ChristmasDrive}=await import('../src/christmas-drive')
  const saved={getItem:()=>null,setItem(){}}
  for(const [phase,leg,index,clip] of [['intro',0,0,'1'],['intro',0,1,'3'],['drive',1,0,'drive-2'],['drive',2,0,'drive-3'],['drive',3,0,'drive-4'],['finale',4,0,'finale-1'],['finale',4,1,'finale-3']] as const) {
    const body=miniDocument(t),hud=new ChristmasHud(context(body)),play=new ChristmasDrive(false,undefined,saved)
    Object.assign(play,{phase,leg:Math.min(3,leg),lineIndex:index,talk:5})
    goes(body,'host-christmas-'+clip,dt=>hud.update(play,0,0,dt))
    hud.dispose()
  }
})
test('in the plough every line that has a recording',async t=>{
  const {ploughPanel}=await import('../src/plough'), {ploughLines,ploughClip}=await import('../src/plough-play')
  let heard=0
  for(const line of Object.values(ploughLines))if(storyVoiceClips[ploughClip(line)]) {
    heard++
    const body=miniDocument(t),panel=ploughPanel(context(body),{phase:'drive',drifts:[1,2],gone:0,line,run:{speed:0}} as never)
    goes(body,ploughClip(line),dt=>panel.update(dt))
    panel.dispose()
  }
  assert.ok(heard>4)
})
test('at the birds: the errand and the thanks',async t=>{
  const {WildlifeHud}=await import('../src/wildlife-hud')
  for(const end of [false,true]) {
    const body=miniDocument(t),hud=new WildlifeHud(context(body),{print(){},phase:'intro',index:0,count:0} as never)
    const play=(hud as unknown as {play:{phase:string}}).play
    play.phase=end?'outro':'intro'
    goes(body,end?'host-birds-outro-1':'host-birds-1',dt=>{hud.update(dt);if(!end&&dt)play.phase='drive'})
    hud.dispose()
  }
})
test('in the story and in the missions, and a line without a recording has its reading time',async t=>{
  const {StoryHud}=await import('../src/story-hud'), {StoryPlay}=await import('../src/story-play'), {MissionHost}=await import('../src/mission-host')
  let lines=0
  for(const chapter of storyBook) {
    const body=miniDocument(t),hud=new StoryHud(context(body)),story=new StoryPlay(chapter,false,()=>{},{getItem:()=>null,setItem(){}}),clip=storyVoiceId(story)
    if(story.line&&!story.quietLeg&&clip&&storyVoiceClips[clip]) {lines++;goes(body,clip,dt=>{story.clock+=dt;hud.update(story,0,false,dt)})}
    hud.dispose()
  }
  assert.ok(lines>6,lines+' openings')
  const body=miniDocument(t),host=new MissionHost(body as unknown as HTMLElement,context(body))
  const quiet='Þetta hefur enginn lesið enn.'
  host.words({'fishing-start':{who:'halli',secs:3,is:'a',en:'a'},nobody:{who:'halli',is:quiet,en:quiet},slow:{who:'halli',secs:4,is:quiet,en:quiet}})
  host.say('fishing-start')
  goes(body,'fishing-start',dt=>host.frame(dt))
  for(const [id,secs] of [['nobody',readingSeconds(quiet)],['slow',4]] as const) {
    host.hush();for(let i=0;i<20;i++)host.frame(step)
    host.say(id)
    assert.ok(Math.abs(stands(body,dt=>host.frame(dt))-secs-plateRest)<=step+1e-6,id)
  }
})
