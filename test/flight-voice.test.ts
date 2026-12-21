import assert from 'node:assert/strict'
import test from 'node:test'
import { drivingSurface } from '../src/field-session'
import { FlightPlay, flightKey, flightRouteVersion } from '../src/flight-play'
import { flightCue } from '../src/flight-hud'
import { flightRoute } from '../src/flight-routes'
import { heliCues, type HeliCue } from '../src/flight-heli-cues'
import { FlightVoice } from '../src/flight-voice'
import { road624 } from '../src/road-624'
import { storyCast } from '../src/story-book'
import { storyVoiceClips } from '../src/story-voices'
import type { Drive } from '../src/types'

// Þyrlubjörgun's cue director, spec heli 9 and 15.5. The director is pure, so
// it is stepped here beside a real FlightPlay, as src/flight.ts does.
const ground=drivingSurface(road624)
const gas:Drive={throttle:1,steer:0,brake:0,reset:false,handbrake:false,boost:false,
  clutch:0,shiftUp:false,shiftDown:false}
const seconds=(id:string)=>storyVoiceClips[id]?.duration
const length=(row:number)=>seconds(heliCues[row].id)??heliCues[row].max
const row=(id:string)=>heliCues.findIndex(c=>c.id===id)
const promptRow=(target:number)=>heliCues.findIndex(c=>c.when.on==='prompt' && c.when.at===target)
function memory() {
  const data=new Map<string,string>()
  return {getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value)}}
}
function resumeAt(target:number) {
  const store=memory()
  store.setItem(flightKey('heli'),JSON.stringify({active:{target,score:0,queued:false},route:flightRouteVersion.heli}))
  return new FlightPlay('heli',ground,true,undefined,store)
}

// One flight from the map: the pedal starts it and stays held; tap answers
// every prompt the frame it shows, or never. Prompts are the frames a job
// first asks for the button.
function fly(tap:boolean,throttle=(_time:number)=>1) {
  const hz=60,play=new FlightPlay('heli',ground,false,undefined,memory())
  const voice=new FlightVoice(heliCues,seconds)
  const prompts:{time:number,target:number}[]=[]
  let time=0,asking=false,outro=Infinity
  for(let i=0;i<hz*420 && play.phase!=='done';i++) {
    const item=tap && play.phase==='drive' && flightCue(play)==='press'
    const pedal=throttle(time)
    play.update(1/hz,{...gas,throttle:pedal,item,go:i===1})
    voice.step(1/hz,play,pedal)
    time+=1/hz
    if(play.phase==='outro')outro=Math.min(outro,time)
    const now=play.phase==='drive' && play.canAct
    if(now && !asking)prompts.push({time,target:play.target})
    asking=now
  }
  const said=voice.said.map(([at,index])=>({at,index,id:heliCues[index].id,end:at+length(index)}))
  return {play,said,prompts,outro}
}
const bot=fly(true)

test('every heli line is in both caption languages, from a known speaker, short enough to read',()=>{
  assert.equal(new Set(heliCues.map(c=>c.id)).size,heliCues.length)
  for(const cue of heliCues) {
    assert.ok(cue.is && cue.en,cue.id)
    assert.ok(cue.speaker in storyCast,cue.id)
    assert.ok(cue.speaker==='gummi' || cue.speaker==='arelia','Aron Máni and Jói afi never speak: '+cue.id)
    const most=cue.kind==='intro' || cue.kind==='outro'?90:70
    for(const text of [cue.is,cue.en])assert.ok(text.length<=most,cue.id+': '+text)
    assert.equal(cue.radio,cue.kind!=='intro' && cue.kind!=='outro',cue.id)
  }
})

test('the rescue is told as it is flown: each prompt with its instruction, one voice at a time, never 12 s of silence',()=>{
  const {said,prompts,outro,play}=bot
  assert.equal(play.phase,'done')
  for(const {time,target} of prompts) {
    const own=promptRow(target)
    assert.ok(own>=0,'job '+target+' has a line')
    assert.ok(said.some(s=>s.index===own && s.at>=time-.02 && s.at<=time+.3),'instruction for job '+target+' at '+time.toFixed(2))
  }
  assert.equal(prompts.length,7)
  for(let i=1;i<said.length;i++) {
    const before=said[i-1],now=said[i]
    if(heliCues[now.index].kind!=='count')
      assert.ok(now.at>=before.end-.4-1e-9,now.id+' at '+now.at.toFixed(2)+' cuts '+before.id)
    assert.notEqual(now.id,before.id,'twice in a row at '+now.at.toFixed(2))
    if(now.at<outro)assert.ok(now.at-before.end<=12,'quiet from '+before.end.toFixed(2)+' to '+now.at.toFixed(2))
  }
  const cheers=said.filter(s=>heliCues[s.index].kind==='cheer')
  const rotation=heliCues.flatMap((c,i)=>c.when.on==='gate'?[c.id]:[])
  assert.ok(cheers.length>=rotation.length)
  cheers.forEach((s,i)=>{
    assert.equal(s.id,rotation[i%rotation.length])
    if(i)assert.ok(s.at-cheers[i-1].at>=8,'cheers at '+cheers[i-1].at.toFixed(2)+' and '+s.at.toFixed(2))
  })
  // Every must-tier line is heard on the way, and the finisher is in person.
  const heard=new Set(said.map(s=>s.id))
  for(const cue of heliCues)
    if(cue.tier==='M' && !['intro','nudge'].includes(cue.kind) && !['press','auto'].includes(cue.when.on))
      assert.ok(heard.has(cue.id),cue.id+' is heard')
  assert.equal(said.at(-1)!.id,'host-heli-outro-1')
  assert.ok(Math.abs(said.at(-1)!.at-outro-2)<.05)
})

test('an unanswered prompt is told, nudged at 5 s, told again at 9 s and done together at 12 s',()=>{
  const {said,prompts,play}=fly(false)
  assert.equal(play.phase,'done')
  assert.equal(prompts.length,7)
  const at=(id:string,from:number,to:number)=>said.some(s=>s.id===id && s.at>=from-.02 && s.at<=to)
  for(const {time,target} of prompts) {
    const own=heliCues[promptRow(target)].id
    assert.ok(at(own,time,time+1),own+' at '+time.toFixed(2))
    assert.ok(at('heli-press-1',time+5,time+5.5),'nudge for '+own)
    assert.ok(at(own,time+9,time+9.6),own+' again')
    assert.ok(at('heli-auto',time+12,time+12.6),'together for '+own)
  }
  // The first prompt is exact: the line before it has ended.
  const first=prompts[0].time
  const ladder=said.filter(s=>s.at>=first-.02 && s.at<first+12.5).map(s=>[s.id,Math.round(s.at-first)])
  assert.deepEqual(ladder,[['heli-lamp',0],['heli-press-1',5],['heli-lamp',9],['heli-auto',12]])
})

test('the winch counts his taps, and the press the director makes has its own line instead',()=>{
  const counts=bot.said.filter(s=>heliCues[s.index].kind==='count' && s.id!=='heli-countdown').map(s=>s.id)
  assert.deepEqual(counts,['heli-one','heli-two','heli-three','heli-one','heli-two','heli-three'])
  const {said}=fly(false)
  assert.deepEqual(said.filter(s=>heliCues[s.index].kind==='count').map(s=>s.id),
    ['heli-two','heli-three','heli-two','heli-three'])
})

test('a pedal let go between jobs brings a friendly reminder after 3 s, alternating, 10 s apart',()=>{
  // Let go once the first gate is passed and hold off for 40 s.
  let release=Infinity
  const hz=60,play=new FlightPlay('heli',ground,false,undefined,memory())
  const voice=new FlightVoice(heliCues,seconds)
  let time=0
  for(let i=0;i<hz*120;i++) {
    if(play.target>=2 && release===Infinity)release=time
    const pedal=time>=release && time<release+40?0:1
    play.update(1/hz,{...gas,throttle:pedal,go:i===1})
    voice.step(1/hz,play,pedal)
    time+=1/hz
  }
  const nudges=voice.said.filter(([,index])=>heliCues[index].kind==='nudge')
  assert.ok(nudges.length>=3,'reminders: '+nudges.length)
  assert.ok(nudges[0][0]>=release+3-.05,'first reminder at '+(nudges[0][0]-release).toFixed(2)+' s')
  nudges.forEach(([at,index],i)=>{
    assert.ok(at<release+40+.05)
    if(!i)return
    assert.notEqual(index,nudges[i-1][1])
    assert.ok(at-nudges[i-1][0]>=10-1e-9)
  })
})

test('the pedal from intro line 1 carries the welcome on; a resume at each job opens with its instruction',()=>{
  const play=new FlightPlay('heli',ground,false,undefined,memory())
  const voice=new FlightVoice(heliCues,seconds)
  voice.step(1/60,play,0)
  assert.equal(voice.index,row('host-heli-1'))
  play.update(1/60,{...gas,throttle:0})
  play.update(1/60,{...gas,go:true})
  assert.equal(play.phase,'drive')
  for(let i=0;i<60;i++) {play.update(1/60,gas);voice.step(1/60,play,1)}
  assert.equal(voice.index,row('host-heli-1'))
  assert.deepEqual(voice.said.map(([,index])=>heliCues[index].id),['host-heli-1'])
  const jobs=flightRoute('heli',ground).flatMap((g,i)=>g.action==='ring' || g.action==='takeoff'?[]:[i])
  assert.equal(jobs.length,7)
  for(const target of jobs) {
    const resumed=resumeAt(target)
    const voice=new FlightVoice(heliCues,seconds)
    voice.repeat()
    resumed.update(1/60,gas)
    voice.step(1/60,resumed,1)
    assert.equal(voice.said[0]?.[1],promptRow(target),'resume at '+target)
  }
})

test('Retry says the current step again, letting the voice go for one step when it is the same clip',()=>{
  const play=resumeAt(2)
  const voice=new FlightVoice(heliCues,seconds)
  voice.repeat()
  play.update(1/60,gas)
  voice.step(1/60,play,1)
  const gate=row('heli-gate')
  assert.equal(voice.index,gate)
  voice.repeat()
  const seen:number[]=[]
  for(let i=0;i<3;i++) {play.update(1/60,gas);voice.step(1/60,play,1);seen.push(voice.index)}
  assert.deepEqual(seen,[-1,gate,gate])
  assert.equal(voice.said.filter(([,index])=>index===gate).length,2)
  // Each step's caption lasts as long as its clip, also without a recording.
  const silent=new FlightVoice(heliCues,()=>undefined)
  silent.repeat()
  silent.step(1/60,play,1)
  const line=silent.line!
  assert.equal(line.cue.id,'heli-gate')
  assert.equal(line.length,(heliCues[gate] as HeliCue).max)
})
