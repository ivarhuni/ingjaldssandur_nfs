import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { isIcelandic, setLanguage } from '../src/i18n'
import {
  ChristmasRhythm, christmasAction, christmasActivity, christmasEncoreDelay, christmasEncoreSeconds, christmasEncores, christmasJobs,
  christmasPress, christmasPressLockout, christmasRounds, christmasRuns, christmasSlots,
} from '../src/christmas-games'

const stops=[0,1,2,3]
const runEnd=(rounds:number)=>christmasRuns.slice(0,rounds).reduce((a,b)=>a+b,0)

/** Plays a stop to its encore. hold: go held all the way; otherwise single presses, on cue or early. */
function play(game:ChristmasRhythm,hz:number,how:'hold'|'early'|'cue') {
  const notes:number[]=[]
  let pressed=false
  for(let frame=0;frame<120*hz && !game.done && !game.encore;frame++) {
    if(game.hit)pressed=false
    const press=how!=='hold' && !pressed && !game.hit && (how==='early' || game.ready)
    if(press)pressed=game.job==='catch'
    const note=game.update(1/hz,press,how==='hold')
    if(note!==undefined)notes.push(note)
  }
  return notes
}

test('four stops, four different jobs, three rounds each, with short cues in both languages',t=>{
  const original=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(original))
  setLanguage('is')
  const is=stops.map(christmasActivity)
  setLanguage('en')
  const en=stops.map(christmasActivity)
  assert.equal(new Set(is.map(a=>a.draw)).size,4)
  assert.deepEqual(is.map(a=>a.job),christmasJobs)
  assert.equal(new Set(christmasJobs).size,4)
  assert.equal(christmasRuns.reduce((a,b)=>a+b,0),christmasSlots)
  for(const [i,a] of is.entries()) {
    assert.equal(a.total,christmasRounds)
    assert.equal(christmasRounds,3)
    assert.equal(a.total,en[i].total)
    assert.equal(a.draw,en[i].draw)
    for(const key of ['title','helper'] as const) {
      assert.notEqual(a[key],en[i][key])
      assert.ok(a[key].length>0 && en[i][key].length>0)
      assert.doesNotMatch(a[key]+en[i][key],/Aron|Jói|Grandpa|[<>]/)
    }
  }
  assert.throws(()=>christmasActivity(4),RangeError)
})

test('hold only completes every stop in three rounds, with the whole tune, at 30, 60 and 120 Hz',()=>{
  for(const hz of [30,60,120]) {
    const tunes=new Set<string>()
    for(const stop of stops) {
      const game=new ChristmasRhythm(stop,0xfffffff0)
      const notes=play(game,hz,'hold')
      assert.ok(game.encore>0,'the encore asks for more')
      assert.equal(game.earned,3)
      assert.equal(game.progress,1)
      assert.equal(notes.length,christmasSlots)
      assert.ok(notes.every(hz=>hz>260 && hz<525))
      assert.ok(game.time>=5 && game.time<=30,stop+' '+game.time)
      tunes.add(notes.join(','))
      // Holding never loops the encore: the stop ends when the encore waits out.
      for(let i=0;i<(christmasEncoreSeconds+1)*hz && !game.done;i++)assert.equal(game.update(1/hz,false,true),undefined)
      assert.equal(game.done,true)
      assert.equal(game.earned,3)
    }
    assert.equal(tunes.size,4)
  }
})

test('presses alone also finish every stop, early or on cue, and never take a fourth round',()=>{
  for(const hz of [30,60,120])for(const how of ['early','cue'] as const)for(const stop of stops) {
    const game=new ChristmasRhythm(stop,7)
    let most=0
    const notes:number[]=[]
    let pressed=false
    for(let frame=0;frame<120*hz && !game.encore;frame++) {
      if(game.hit)pressed=false
      const press=!pressed && !game.hit && (how==='early' || game.ready)
      if(press)pressed=game.job==='catch'
      const note=game.update(1/hz,press)
      if(note!==undefined)notes.push(note)
      most=Math.max(most,game.earned)
    }
    assert.equal(most,3,stop+' '+how)
    assert.equal(notes.length,christmasSlots)
  }
})

test('every press adds a light or a voice; a caught present or a full lantern fills a whole run',()=>{
  for(const stop of [0,2]) {
    const game=new ChristmasRhythm(stop,3)
    assert.ok(game.ready,'no waiting for a swing')
    assert.ok(game.update(1/60,true)!==undefined)
    assert.equal(game.round,0)
    assert.equal(game.earned,0)
    while(game.hit)game.update(1/60,false)
    for(let i=0;i<2;i++) {
      game.update(1/60,true)
      while(game.hit)game.update(1/60,false)
    }
    assert.equal(game.earned,1,'three presses fill the first run')
    assert.equal(game.sung,3)
  }
  const lantern=new ChristmasRhythm(3,3)
  for(let i=0;i<2;i++)assert.equal(lantern.update(1/60,true),undefined)
  assert.ok(lantern.fill>.6 && lantern.fill<1)
  assert.ok(lantern.update(1/60,true)!==undefined,'three taps fill it too')
  assert.equal(lantern.earned,1)
  let notes=1
  while(lantern.hit)if(lantern.update(1/60,false)!==undefined)notes++
  assert.equal(notes,3)
  assert.equal(lantern.sung,3)
})

test('the encore replays the whole tune on a fresh press and waits again',()=>{
  const game=new ChristmasRhythm(0,9)
  play(game,60,'hold')
  const first=game.encore
  assert.ok(first>0)
  for(let i=0;i<christmasEncoreDelay*60+1;i++)assert.equal(game.update(1/60,false),undefined)
  let notes=0
  assert.ok(game.update(1/60,true)!==undefined)
  notes++
  assert.equal(game.replay,0)
  for(let i=0;i<60*8 && !game.encore;i++)if(game.update(1/60,false)!==undefined)notes++
  assert.equal(notes,christmasSlots)
  assert.ok(game.encore>0 && !game.done)
  assert.equal(game.earned,3)
  for(let i=0;i<60*(christmasEncoreSeconds+1) && !game.done;i++)game.update(1/60,false)
  assert.equal(game.done,true)
})

test('a child can wait through many demonstrations and catch the next pass without losing a star',()=>{
  const game=new ChristmasRhythm(1,25,1)
  for(let i=0;i<1600;i++)game.update(.1,false)
  assert.equal(game.earned,1)
  assert.ok(!game.done && !game.hit)
  while(game.phase<.76 || game.phase>.79)game.update(.02,false)
  assert.equal(game.update(.01,true),undefined)
  assert.ok(game.queued)
  const initial=game.returning
  let caught=0
  for(let i=0;i<180 && !caught;i++)if(game.update(.04,false)!==undefined) {
    assert.notEqual(game.returning,initial)
    caught++
  }
  assert.equal(caught,1)
  assert.equal(game.earned,2)
  assert.ok(!game.queued)
})

test('repeated taps during a celebration cannot leak into the next catch',()=>{
  const game=new ChristmasRhythm(1,66)
  game.update(.01,true)
  while(!game.hit)game.update(.1,false)
  while(game.hit)game.update(.05,true)
  assert.equal(game.earned,1)
  assert.equal(game.sung,3)
  for(let i=0;i<90;i++)game.update(.1,false)
  assert.equal(game.earned,1)
  assert.ok(!game.queued)
})

test('an earned round is saved on its first frame, even if the player leaves mid-animation',()=>{
  for(const stop of stops) {
    const game=new ChristmasRhythm(stop,412,1)
    assert.equal(game.sung,3)
    let sound:number|undefined
    for(let i=0;i<60*20 && game.earned<2;i++)sound=game.update(1/60,game.ready,stop===3)??sound
    assert.ok(sound && game.earned===2)
    const restored=new ChristmasRhythm(stop,game.seed,game.earned)
    assert.equal(restored.round,6)
    assert.equal(play(restored,60,'hold').length,2)
  }
})

test('replaying a saved leg restores the next slot, pace and unsung notes only',()=>{
  for(const stop of stops) {
    const full=new ChristmasRhythm(stop,55)
    const notes=play(full,60,'hold')
    for(const count of [0,1,2,3]) {
      const saved=new ChristmasRhythm(stop,55,count)
      assert.equal(saved.earned,count)
      assert.equal(saved.progress,count/3)
      assert.deepEqual(play(saved,60,'hold'),notes.slice(runEnd(count)))
    }
    for(const old of [5,8])assert.equal(new ChristmasRhythm(stop,55,old).earned,3,'an older save of eight rounds counts as done')
    const done=new ChristmasRhythm(stop,55,3)
    done.update(1/60,false)
    assert.equal(done.done,true)
    assert.notEqual(new ChristmasRhythm(stop,55).period,new ChristmasRhythm(stop,56).period)
  }
})

// The paint commands of a picture, numbers to a hundredth of a pixel.
function painted(stop:number,time:number,scene:{round:number,phase:number,hit:number},seed:number) {
  let depth=0
  const marks:unknown[]=[]
  const round=(v:unknown)=>typeof v==='number'?Math.round(v*100)/100+0:v
  const gradient={addColorStop(at:number,color:string){marks.push(round(at),color)}}
  const c=new Proxy({
    save(){depth++;marks.push('save')},
    restore(){depth--;marks.push('restore')},
    createLinearGradient:()=>gradient,
    createRadialGradient:()=>gradient,
  },{
    get:(object,property)=>Reflect.get(object,property)??((...args:unknown[])=>{marks.push(property,args.map(round))}),
    set(_,property,value){marks.push(property,round(value));return true},
  })
  christmasActivity(stop).draw(c as unknown as CanvasRenderingContext2D,time,scene.round,scene.phase,scene.hit,seed)
  assert.equal(depth,0)
  return createHash('sha256').update(JSON.stringify(marks)).digest('hex')
}

test('the finished picture keeps every light while the encore asks, after a replay and for a restored stop',t=>{
  const original=globalThis.Path2D
  Object.assign(globalThis,{Path2D:class {constructor(readonly d:string){}}})
  t.after(()=>{
    if(original)globalThis.Path2D=original
    else Reflect.deleteProperty(globalThis,'Path2D')
  })
  for(const stop of stops)for(const seed of [0,7]) {
    // The last frame of the last celebration: slot 7 at the end of its hit.
    const settled=(time:number)=>painted(stop,time,{round:christmasSlots-1,phase:.5,hit:1-1e-7},seed)
    const game=new ChristmasRhythm(stop,seed)
    play(game,60,'hold')
    assert.ok(game.asking)
    for(const time of [0,game.time]) {
      assert.equal(painted(stop,time,game.scene,seed),settled(time),stop+': the prompt shows the finished picture')
      assert.notEqual(painted(stop,time,{round:christmasSlots-1,phase:game.phase,hit:0},seed),settled(time),
        stop+': seven of eight is a different picture')
    }
    for(let i=0;i<60;i++)game.update(1/60,false)
    assert.ok(game.update(1/60,true)!==undefined,'the encore')
    while(!game.encore)game.update(1/60,false)
    assert.equal(painted(stop,game.time,game.scene,seed),settled(game.time),stop+': and after the encore')
    const restored=new ChristmasRhythm(stop,seed,3)
    assert.equal(painted(stop,0,restored.scene,seed),settled(0),stop+': a restored finished stop')
  }
})

test('the encore waits until its prompt has shown, plays twice at most, and the stop always ends',()=>{
  for(const stop of stops) {
    const game=new ChristmasRhythm(stop,1)
    play(game,60,'hold')
    // A masher's press right after the last celebration does not start a replay.
    for(let t=0;t<christmasEncoreDelay-.05;t+=1/60) {
      assert.equal(game.update(1/60,true),undefined)
      assert.equal(game.replay,-1)
    }
    // Two presses a second, for as long as it takes.
    let frame=0,replays=0,last=-1
    while(!game.done && frame<60*120) {
      game.update(1/60,frame%30===0)
      if(game.replay===0 && last!==0)replays++
      last=game.replay
      frame++
    }
    assert.equal(game.done,true,stop+' ends by itself')
    assert.equal(replays,christmasEncores)
    assert.ok(frame/60<30,String(frame/60))
    assert.equal(game.earned,3)
  }
})

test('a fast presser lights a bulb or a voice for nearly every press, and a press in a celebration waits its turn',()=>{
  for(const stop of [0,2]) {
    // Two presses 0.2 s apart light two.
    const two=new ChristmasRhythm(stop,1)
    two.update(1/60,true)
    for(let i=0;i<11;i++)two.update(1/60,false)
    two.update(1/60,true)
    for(let i=0;i<60;i++)two.update(1/60,false)
    assert.equal(two.sung,2)
    // Five presses a second through a run: every press adds one.
    const game=new ChristmasRhythm(stop,1)
    for(let press=0;press<3;press++) {
      game.update(1/60,true)
      for(let i=0;i<11;i++)game.update(1/60,false)
    }
    assert.equal(game.sung,3)
    assert.equal(game.earned,1)
    // A press in the run's celebration waits and lights the next one after it.
    assert.ok(game.hit>0)
    game.update(1/60,true)
    assert.equal(game.sung,3)
    for(let i=0;i<60*3;i++)game.update(1/60,false)
    assert.equal(game.sung,4,'the waiting press')
    // However many presses come during a run's celebration, only one waits.
    for(let i=0;i<60*3 && game.sung<6;i++)game.update(1/60,true)
    assert.equal(game.earned,2)
    for(let i=0;i<60;i++)game.update(1/60,true)
    assert.equal(game.sung,6)
    for(let i=0;i<60*4;i++)game.update(1/60,false)
    assert.equal(game.sung,7,'one press waited through the celebration of the second run')
    assert.ok(christmasPressLockout<=.25)
  }
})

test('the horn conducts the choir; the item key plays every stop and the horn only honks elsewhere',()=>{
  assert.deepEqual(christmasJobs.map(christmasAction),['item','item','reset','item'])
  for(const job of christmasJobs) {
    assert.equal(christmasPress(job,true,false),true)
    assert.equal(christmasPress(job,false,false),false)
    assert.equal(christmasPress(job,false,true),job==='conduct')
  }
})
