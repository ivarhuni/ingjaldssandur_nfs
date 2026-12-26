import assert from 'node:assert/strict'
import test from 'node:test'
import { drivingSurface } from '../src/field-session'
import { FlightPlay, flightKey, flightRouteVersion } from '../src/flight-play'
import { flightCue } from '../src/flight-hud'
import { flightRoute, liftAt, liftSeconds } from '../src/flight-routes'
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
/** What is said when the hook is on the wheel, and when the basket stands by the lamb. */
const hookRow:Record<number,number>={6:row('heli-winch-wheel'),20:row('heli-winch-lamb')}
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

test('the rescue is told as it is flown: each prompt with its instruction, one voice at a time, and quiet stretches between',()=>{
  const {said,prompts,outro,play}=bot
  assert.equal(play.phase,'done')
  for(const {time,target} of prompts) {
    const own=promptRow(target)
    assert.ok(own>=0,'job '+target+' has a line')
    assert.ok(said.some(s=>s.index===own && s.at>=time-.02 && s.at<=time+.3),'instruction for job '+target+' at '+time.toFixed(2))
  }
  assert.equal(prompts.length,3)
  for(let i=1;i<said.length;i++) {
    const before=said[i-1],now=said[i]
    if(heliCues[now.index].kind!=='count')
      assert.ok(now.at>=before.end-.4-1e-9,now.id+' at '+now.at.toFixed(2)+' cuts '+before.id)
    assert.notEqual(now.id,before.id,'twice in a row at '+now.at.toFixed(2))
  }
  // On every leg of rings somebody holds his tongue for a good while.
  const pauses=said.slice(1).map((now,i)=>now.at-said[i].end)
  assert.ok(pauses.filter(gap=>gap>=9).length>=3,'quiet stretches '+pauses.map(gap=>gap.toFixed(1)).join(' '))
  // Every line is heard once and only once, and the finisher is in person.
  for(const cue of heliCues)if(cue.kind!=='intro' && cue.kind!=='count')
    assert.equal(said.filter(s=>s.id===cue.id).length,1,cue.id)
  assert.equal(said.at(-1)!.id,'host-heli-outro-1')
  assert.ok(Math.abs(said.at(-1)!.at-outro-2)<.05)
})

test('an unanswered prompt is told once and done for him after 4 s, without a word of nagging',()=>{
  const {said,prompts,play}=fly(false)
  assert.equal(play.phase,'done')
  assert.equal(prompts.length,3)
  for(const {time,target} of prompts) {
    const own=heliCues[promptRow(target)].id
    assert.equal(said.filter(s=>s.id===own).length,1,own)
    assert.ok(said.some(s=>s.id===own && s.at>=time-.02 && s.at<=time+1),own+' at '+time.toFixed(2))
  }
  assert.deepEqual(said.map(s=>s.id).filter((id,i,all)=>all.indexOf(id)!==i),[],'nothing is heard twice')
})

test('nobody cheers, chats or nags: every line of a flight opens a leg, asks for a job, says what has just happened or says thank you',()=>{
  assert.deepEqual([...new Set(heliCues.map(c=>c.kind))].sort(),['beat','count','instruction','intro','outro','prompt'])
  assert.deepEqual(heliCues.filter(c=>c.kind==='beat').map(c=>c.id),
    ['heli-liftoff','heli-found-wheel','heli-winch-wheel','heli-tractor','heli-found-lamb','heli-winch-lamb','heli-reunion'])
})

test('they are told that the hook is on when it is on, and not while it is still on its way',()=>{
  for(const target of [6,20]) {
    const play=resumeAt(target),voice=new FlightVoice(heliCues,seconds)
    for(let i=0;i<60*60 && play.target===target;i++) {
      play.update(1/60,gas)
      voice.step(1/60,play,1)
      if(play.progress*liftSeconds<liftAt.hook)assert.notEqual(voice.index,hookRow[target],'at '+(play.progress*liftSeconds).toFixed(1)+' s')
      else if(play.progress*liftSeconds>liftAt.hook+.1)assert.equal(voice.index,hookRow[target])
    }
    assert.equal(play.target,target+1)
  }
})

test('a pedal let go for 12 s brings the line of the leg once more, and never a third time',()=>{
  // Let go in the first leg for 18 s, twice.
  const hz=60,play=new FlightPlay('heli',ground,false,undefined,memory())
  const voice=new FlightVoice(heliCues,seconds)
  let time=0,release=Infinity
  for(let i=0;i<hz*60;i++) {
    if(play.target>=2 && release===Infinity)release=time
    const since=time-release,pedal=since>=0 && since<18 || since>=18.5 && since<36.5?0:1
    play.update(1/hz,{...gas,throttle:pedal,go:i===1})
    voice.step(1/hz,play,pedal)
    time+=1/hz
  }
  const gate=voice.said.filter(([,index])=>index===row('heli-gate')).map(([at])=>at-release)
  assert.equal(gate.length,2,'told '+gate.map(at=>at.toFixed(1)).join(', '))
  assert.ok(Math.abs(gate[1]-12)<.1,'once more after '+gate[1].toFixed(2)+' s')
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
  // The lamp has no line of its own: a resume there says why he flies there.
  const jobs=flightRoute('heli',ground).flatMap((g,i)=>['ring','takeoff','search'].includes(g.action)?[]:[i])
  assert.equal(jobs.length,5)
  for(const [target,id] of [[5,'heli-beach'],[19,'heli-lamb-call']] as const) {
    const voice=new FlightVoice(heliCues,seconds),resumed=resumeAt(target)
    voice.repeat()
    resumed.update(1/60,gas)
    voice.step(1/60,resumed,1)
    assert.equal(voice.said[0]?.[1],row(id),'resume at '+target)
  }
  // Over the job it is the job's line. On the way there it is the line of the leg,
  // because the key does nothing yet, and the job's own when he is there.
  const legs:Record<number,string>={6:'heli-beach',12:'heli-carry-wheel',20:'heli-lamb-call',21:'heli-carry-lamb',24:'heli-lap'}
  const far:number[]=[]
  for(const target of jobs) {
    const resumed=resumeAt(target)
    const voice=new FlightVoice(heliCues,seconds)
    voice.repeat()
    resumed.update(1/60,gas)
    voice.step(1/60,resumed,1)
    const near=resumed.canAct || resumed.queued || resumed.progress>0
    if(!near)far.push(target)
    assert.equal(voice.said[0]?.[1],near?promptRow(target):row(legs[target]),'resume at '+target)
    for(let i=0;i<60*60 && resumed.target===target && resumed.phase==='drive';i++) {resumed.update(1/60,gas);voice.step(1/60,resumed,1)}
    assert.equal(voice.said.filter(([,index])=>index===(hookRow[target]??promptRow(target))).length,1,'the job itself at '+target)
  }
  assert.ok(far.includes(12),'the way to the pad is long: '+far.join(', '))
})

test('the pedal let go far from a job: nobody asks for a key that does nothing there, and a tap does not send the help away',()=>{
  const hz=60,play=resumeAt(12),voice=new FlightVoice(heliCues,seconds)
  let moved=0
  for(let i=0;i<hz*24 && !play.canAct;i++) {
    // A child presses V every second and a half and never the pedal.
    play.update(1/hz,{...gas,throttle:0,item:i%90===0})
    voice.step(1/hz,play,0)
    assert.ok(play.canAct || play.queued || voice.index!==promptRow(12),'asked for the button '+play.distance.toFixed(0)+' m away')
    if(play.speed>4 && !moved)moved=i/hz
  }
  assert.ok(voice.said.some(([,index])=>index===row('heli-carry-wheel')),'the leg is told once more')
  assert.ok(moved>=20 && moved<23,'it goes on by itself after '+moved.toFixed(1)+' s')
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
