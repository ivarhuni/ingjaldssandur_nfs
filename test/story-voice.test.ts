import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import { isIcelandic, setLanguage } from '../src/i18n'
import { ChristmasDrive } from '../src/christmas-drive'
import { FlightPlay, flightIntro } from '../src/flight-play'
import { heliCues } from '../src/flight-heli-cues'
import { flightTitle } from '../src/flight-routes'
import { roadworksCues } from '../src/roadworks-voice'
import { lummurWords } from '../src/bakery-words'
import { rivalLines } from '../src/kappakort-lines'
import { kubbTeams } from '../src/kubb-match'
import { atlasIds } from '../src/story-atlas'
import { storyBook } from '../src/story-book'
import { cars, makeTune } from '../src/cars'
import { road624 } from '../src/road-624'
import { RoamDrive } from '../src/roam-drive'
import { StoryPlay } from '../src/story-play'
import { terrainFor } from '../src/terrain-height'
import { Soundtrack } from '../src/audio'
import { StoryVoice, storyVoiceId } from '../src/story-voice'
import { storyVoiceClips, voiceParts } from '../src/story-voices'
import { wildlifeConversation } from '../src/wildlife-hud'
import { radioItems } from '../src/radio-items'
import { rescueLines } from '../src/rescue-lines'
import { shepherdWords } from '../src/shepherd-words'

test('each line has one local Icelandic MP3 in either caption language', t => {
  const previous = isIcelandic() ? 'is' : 'en'
  t.after(() => setLanguage(previous))
  const dir = new URL('../src/story-voices/',import.meta.url)
  const clips = storyVoiceClips
  const ids = new Set<string>()
  function expectClip(id:string, speaker:string, text?:string) {
    const clip = clips[id]
    assert(!ids.has(id))
    ids.add(id)
    assert.equal(clip.speaker,speaker,id)
    if (text) assert.equal(clip.text,text,id)
    assert.equal(clip.file,id+'.mp3')
    // 24 kHz mono, MPEG-2 Layer III at 80 kb/s. Each 24 ms frame
    // occupies 240 bytes, including the initial Xing/Info frame.
    const bytes = readFileSync(new URL(clip.file,dir))
    assert.equal(bytes.length % 240,0)
    assert(Math.abs((bytes.length/240-1)*.024-clip.duration)<.075,id)
    for (let i=0;i<bytes.length;i+=240) {
      assert.equal(bytes.readUInt16BE(i),0xfff3,id)
      assert.equal(bytes[i+2] >> 2,0b100101,id)
      assert.equal(bytes[i+3] >> 6,3,id)
    }
  }
  for (const chapter of storyBook) {
    const play = new StoryPlay(chapter,false)
    for (const phase of ['intro','drive','outro'] as const) {
      play.phase = phase
      const count = phase === 'drive' ? chapter.steps.length : chapter[phase].length
      for (let n = 0; n < count; n++) {
        if (phase === 'drive') play.step = n
        else play.lineIndex = n
        // A page with no road after it keeps the line of the road before.
        if (phase === 'drive' && play.goal.action === 'hand') {
          assert.equal(storyVoiceId(play),chapter.id+'-drive-'+n)
          assert.equal(play.line.text,chapter.steps[n].line.text)
          continue
        }
        setLanguage('is')
        const id = storyVoiceId(play)!
        expectClip(id,play.line.speaker,play.line.text)
        setLanguage('en')
        assert.equal(storyVoiceId(play),id)
        assert.notEqual(clips[id].text,play.line.text)
      }
    }
    play.phase = 'done'
    assert.equal(storyVoiceId(play),undefined)
  }
  setLanguage('is')
  for (const id of atlasIds) {
    // Ljósin á Sæbóli has no map recording. Its call is in the chapter's part.
    if (id === 'plough') {
      assert.ok(!clips['pin-plough'])
      if(clips['plough-b1'])assert.equal(clips['plough-b1'].speaker,'betty')
      continue
    }
    expectClip('pin-'+id,'arelia')
    if (id === 'year') continue
    if (id === 'christmas') {
      const scene = new ChristmasDrive(false)
      while (scene.phase==='intro') {
        expectClip(`host-${id}-${scene.line.clip+1}`,scene.line.speaker,scene.line.text)
        scene.advance()
      }
    } else if (id === 'roadworks') {
      // The road crew's cue table names every clip, its speaker and its words.
      for (const cue of roadworksCues) expectClip(cue.id,cue.speaker,cue.is)
    } else if (id === 'kubb') {
      kubbTeams.forEach(({captain},i)=>expectClip('host-kubb-'+(i+1),captain))
    } else if (id === 'heli' || id === 'plane' || id === 'haywing') {
      assert.ok(clips['pin-'+id].text.startsWith(flightTitle(id)))
      flightIntro[id].forEach(({speaker,text},i)=>expectClip(`host-${id}-${i+1}`,speaker,text))
    } else if (id !== 'bakery') {
      // Baka lummur begins with a film, and its words are spoken in it.
      const hosts = {shepherd:'kristjan',fishing:'halli',birds:'betty',
        quad:'arelia',six:'gummi',sled:'kristjan'}
      expectClip('host-'+id+'-1',hosts[id],id==='birds'?wildlifeConversation(false):undefined)
    }
  }
  expectClip('host-birds-outro-1','betty',wildlifeConversation(true))
  const plane = new FlightPlay('plane',()=>0,false)
  plane.phase='outro'
  expectClip('host-plane-outro-1',plane.line.speaker,plane.line.text)
  // Þyrlubjörgun: every row of the cue table past the two intro lines, which
  // flightIntro covered above; the closing line matches the outro caption.
  for (const cue of heliCues.slice(2)) expectClip(cue.id,cue.speaker,cue.is)
  const heli = new FlightPlay('heli',()=>0,false)
  heli.phase='outro'
  assert.equal(clips['host-heli-outro-1'].text,heli.line.text)
  const christmas = new ChristmasDrive(false)
  christmas.phase='drive'
  christmas.leg=3
  expectClip('host-christmas-drive-4',christmas.line.speaker,christmas.line.text)
  christmas.phase='finale'
  expectClip('host-christmas-finale-1',christmas.line.speaker,christmas.line.text)
  for(const racer of ['gummi','gudni','mundi','siggi','halla','kristjan','halli','logi','eyrun'] as const) {
    const {name,boast,grace}=rivalLines(racer)
    for(const word of racer==='mundi'?[boast,grace]:[name,boast,grace]) {
      expectClip(word.cue,word.who,word.is)
      assert(clips[word.cue].duration<=word.hold!,word.cue)
    }
  }
  // Útvarp Sandur: all 37 items, each within the length its table allows.
  for (const item of radioItems) {
    expectClip(item.id,'sigurvins',item.is)
    assert(clips[item.id].duration<=item.limit,item.id+' is '+clips[item.id].duration+' s')
  }
  // Each unit checks its own words against the script. Check every new file
  // here too, including lines in play rather than a film.
  // What the missions show and who says it is held by spoken-lines.test.ts.
  const above=['heli','kappalisti','manifest','radio','rescue','roadworks']
  for(const name of Object.keys(voiceParts).filter(name=>!above.includes(name)))for(const [id,clip] of Object.entries(voiceParts[name]))expectClip(id,clip.speaker,clip.text)
  for(const [id,{is}] of Object.entries(lummurWords))assert.equal(clips[id].text,is,id)
  assert.equal(clips['gongur-kolla'].text,shepherdWords['gongur-kolla'].is)
  // The rescue crew. A line without a recording is still a caption.
  for(const line of rescueLines)if(clips[line.id]&&!ids.has(line.id))expectClip(line.id,line.who,line.is)
  assert.deepEqual(new Set(Object.keys(clips)),ids)
  assert.deepEqual(new Set(readdirSync(dir).filter(f=>f.endsWith('.mp3'))),new Set([...ids].map(id=>id+'.mp3')))
})

test('dialogue leaves either seat free to steer while Aron gives the start signal',t=>{
  const previous = isIcelandic() ? 'is' : 'en'
  t.after(() => setLanguage(previous))
  for (const lang of ['is','en'] as const) {
    setLanguage(lang)
    for (const chapter of storyBook) {
      for (const line of [...chapter.intro,...chapter.steps.map(step=>step.line)]) {
        assert.doesNotMatch(line.text,
          /(?:Jói|Aron(?: Máni)?), (?:þú stýrir|aktu|staflaðu|losaðu|you steer|drive|stack|empty)|(?:sýndu|bentu|vísaðu) afa|show Grandpa|point out .* to Grandpa/i)
      }
    }
    const gates = storyBook.find(c=>c.id==='snowmobile')!.steps[0].line.text
    assert.match(gates,lang==='is' ? /fimm hliðin/ : /five gates/)
    const start = storyBook.find(c=>c.id==='rally')!.intro[1].text
    assert.match(start,lang==='is' ? /Aron Máni, þú ræsir/ : /Aron Máni, you start/)
  }
})

const flush = () => new Promise<void>(resolve => setImmediate(resolve))
const idle = {throttle:0,steer:0,brake:0,handbrake:false,reset:false,clutch:0,boost:false,shiftUp:false,shiftDown:false}
const sample = {duration:4} as AudioBuffer
function fixture() {
  const duck: boolean[] = []
  const reads: {id:string, signal:AbortSignal, resolve:(buffer:AudioBuffer)=>void, reject:()=>void}[] = []
  const sources: {offset:number, stops:number, disconnected:boolean, onended:(()=>void)|null}[] = []
  const ctx = {
    currentTime:11,
    createBufferSource() {
      const source = {
        offset:0, stops:0, disconnected:false, onended:null, connect(){},
        start(_when:number,offset:number){this.offset=offset},
        stop(){this.stops++},
        disconnect(){this.disconnected=true},
      }
      sources.push(source)
      return source
    },
  }
  const voice = new StoryVoice(ctx as unknown as AudioContext,{} as AudioNode,v=>duck.push(v),
    (_,id,signal)=>new Promise<AudioBuffer>((resolve,reject)=>reads.push({id,signal,resolve,reject})))
  voice.enable(true)
  return {voice,ctx,sources,reads,duck,play:new StoryPlay(storyBook[0],false)}
}

test('what is only said at once is not said when its recording comes too late, and holds nobody up',async()=>{
  const {voice,ctx,sources,reads}=fixture()
  voice.play('party-count-1',undefined,false,.3)
  ctx.currentTime+=.2
  assert.ok(voice.pending)
  ctx.currentTime+=1.3
  assert.ok(!voice.pending,'the next line does not wait for it')
  reads[0].resolve(sample)
  await flush()
  assert.equal(sources.length,0)
  voice.play('party-count-2',undefined,false,.3)
  ctx.currentTime+=.1
  reads[1].resolve(sample)
  await flush()
  assert.equal(sources.length,1)
  ctx.currentTime+=1
  assert.ok(voice.pending,'it is heard to its end')
})

test('the wait for a turn and the wait for the recording are one wait: a count has its three tenths and not more',async()=>{
  for(const [read,heard] of [[.21,0],[.15,1]] as const) {
    const {voice,ctx,sources,reads}=fixture(), sound=new Soundtrack(), other={pending:true}
    Object.assign(sound,{beatVoice:voice,voice:other,scene:'race',master:1,sfx:1})
    sound.sagaCue('party-count-1',false,-.3)
    // Somebody else has the word for a tenth of a second.
    for(let i=0;i<10;i++) {ctx.currentTime+=.01;sound.sagaFrame(.01)}
    assert.equal(reads.length,0)
    other.pending=false
    sound.sagaFrame(0)
    assert.equal(reads.length,1)
    ctx.currentTime+=read
    reads[0].resolve(sample)
    await flush()
    assert.equal(sources.length,heard,(.1+read).toFixed(2)+' s after it was due')
  }
})

test('a cue starts once, resumes at its sample position and only dips the mix while speaking',async()=>{
  const {voice,ctx,sources,reads,duck,play}=fixture()
  voice.line(play)
  for(let i=0;i<120;i++)voice.line(play)
  assert.equal(reads.length,1)
  voice.enable(false)
  reads[0].resolve(sample)
  await flush()
  assert.equal(sources.length,0)
  voice.enable(true)
  assert.equal(sources[0].offset,0)
  ctx.currentTime+=1.25
  voice.enable(false)
  assert.equal(sources[0].stops,1)
  ctx.currentTime+=30
  voice.enable(true)
  assert.equal(sources[1].offset,1.25)
  sources[1].onended!()
  voice.enable(false)
  voice.enable(true)
  voice.line(play)
  assert.equal(sources.length,2)
  assert.deepEqual(duck,[true,false,true,false])
})

test('skips, retries, exits and delayed decodes cannot overlap or restart old speech',async()=>{
  const {voice,sources,reads,duck,play}=fixture()
  voice.line(play)
  play.advance()
  voice.line(play)
  assert.equal(reads[0].signal.aborted,true)
  reads[1].resolve(sample)
  reads[0].resolve(sample)
  await flush()
  assert.equal(sources.length,1)
  const stale=sources[0].onended!
  play.advance()
  voice.line(play)
  assert.equal(sources[0].disconnected,true)
  reads[2].resolve(sample)
  await flush()
  stale()
  play.target++
  voice.line(play)
  assert.equal(reads.length,3)
  const retry=new StoryPlay(play.chapter,false)
  retry.phase='drive'
  voice.line(retry)
  assert.equal(sources[1].stops,1)
  voice.line(undefined)
  await flush()
  assert.deepEqual(duck,[true,false,true,false])
  assert.equal(sources.length,2)
  assert.deepEqual(reads.map(r=>r.id),['sheep-intro-1','sheep-intro-2','sheep-drive-1'])
})

test('a failed decode leaves the mix up and the next line can play',async()=>{
  const {voice,reads,duck,play}=fixture()
  voice.line(play)
  reads[0].reject()
  await flush()
  voice.line(play)
  assert.deepEqual(duck,[])
  play.advance()
  voice.line(play)
  reads[1].resolve(sample)
  await flush()
  play.phase='done'
  voice.line(play)
  assert.deepEqual(duck,[true,false])
})

test('only a natural, still-current line ending can advance the conversation',async()=>{
  const {voice,reads,sources,play}=fixture()
  let endings=0
  const next=()=>endings++
  voice.line(play,next)
  reads[0].resolve(sample)
  await flush()
  const interrupted=sources[0].onended!
  voice.enable(false)
  interrupted()
  assert.equal(endings,0)
  voice.enable(true)
  play.advance()
  sources[1].onended!()
  assert.equal(endings,0)
  voice.line(play,next)
  reads[1].resolve(sample)
  await flush()
  sources[2].onended!()
  voice.line(play,next)
  assert.equal(endings,1)
  assert.equal(sources.length,3)
})

test('hosts follow the introduction and fall silent if it is skipped',async()=>{
  const {voice,reads,sources}=fixture()
  const ended:string[]=[]
  voice.host('year')
  voice.host('christmas',0,()=>ended.push('first'))
  reads[0].resolve(sample)
  await flush()
  sources[0].onended!()
  voice.host('christmas',2,()=>ended.push('second'))
  voice.host('christmas',2,()=>ended.push('second'))
  reads[1].resolve(sample)
  await flush()
  const skipped=sources[1].onended!
  voice.host(undefined)
  skipped()
  assert.equal(sources[1].stops,1)
  assert.deepEqual(ended,['first'])
  assert.deepEqual(reads.map(r=>r.id),['host-christmas-1','host-christmas-3'])
})

test('a welcome is heard out when the ride sets off by itself, and nothing is said after it',async()=>{
  for(const id of ['quad','six','sled','christmas'] as const) {
    const {voice,reads,sources}=fixture(),road=()=>id==='christmas'?voice.quiet(id):voice.activity(id,'drive',0,false)
    voice.host(id,0)
    reads[0].resolve(sample)
    await flush()
    for(let i=0;i<60;i++)road()
    assert.equal(sources[0].stops,0,id+' is cut off')
    sources[0].onended!()
    road()
    assert.equal(voice.pending,false)
    assert.equal(sources.length,1)
    // Leaving the ride silences it at once.
    const left=fixture()
    left.voice.host(id,0)
    left.reads[0].resolve(sample)
    await flush()
    left.voice.host(undefined)
    assert.equal(left.sources[0].stops,1)
  }
})

test('Bettý speaks once per activity cue, even after switching captions or pausing',async t=>{
  const previous = isIcelandic() ? 'is' : 'en'
  t.after(()=>setLanguage(previous))
  for (const [id,phase,index,radio] of [
    ['plane','outro',0,false], ['birds','outro',0,false],
    ['christmas','drive',3,true], ['christmas','finale',0,false],
  ] as const) {
    const {voice,ctx,sources,reads}=fixture()
    const step=()=>voice.activity(id,phase,index,radio)
    setLanguage('is')
    step()
    setLanguage('en')
    step()
    assert.deepEqual(reads.map(r=>r.id),[`host-${id}-${phase}-${index+1}`])
    reads[0].resolve(sample)
    await flush()
    assert.equal(voice.transmitting,radio)
    ctx.currentTime+=.5
    voice.enable(false)
    voice.enable(true)
    assert.equal(sources[1].offset,.5)
    sources[1].onended!()
    step()
    assert.equal(sources.length,2)
    voice.host()
    step()
    await flush()
    assert.equal(sources.length,3)
    voice.activity(id,'done',0,false)
    assert.equal(sources[2].stops,1)
  }
})

test('the map reads only settled focus and cancels a pending stop on exit',async t=>{
  const {voice,reads,sources}=fixture()
  t.mock.timers.enable({apis:['setTimeout']})
  voice.pin('year')
  t.mock.timers.tick(180)
  voice.pin('quad')
  t.mock.timers.tick(220)
  assert.equal(reads.length,0)
  voice.pin('quad')
  t.mock.timers.tick(90)
  reads[0].resolve(sample)
  await flush()
  voice.pin('quad')
  voice.pin('sled')
  assert.equal(sources[0].stops,1)
  voice.pin(undefined)
  t.mock.timers.tick(1000)
  assert.deepEqual(reads.map(r=>r.id),['pin-quad'])
})

test('flight dialogue advances on a natural end and waits for the players before takeoff',async()=>{
  for (const id of ['heli','plane','haywing'] as const) {
    const {voice,reads,sources}=fixture()
    const flight=new FlightPlay(id,()=>0,false)
    const completions:number[]=[]
    const complete=()=>{
      completions.push(flight.lineIndex)
      if(flight.hasFollowingLine)flight.advance()
    }
    for (let i=0;i<flight.lineCount;i++) {
      voice.host(id,flight.hostIndex,complete)
      assert.equal(reads[i].id,`host-${id}-${i+1}`)
      reads[i].resolve(sample)
      await flush()
      sources[i].onended!()
      voice.host(id,flight.hostIndex,complete)
    }
    assert.deepEqual(completions,flight.lineCount>1?[0,1]:[0])
    assert.equal(reads.length,flight.lineCount)
    assert.equal(flight.phase,'intro')
    flight.advance()
    assert.equal(flight.phase,'drive')
    assert.equal(flight.hostIndex,undefined)
  }
})


test('a heli flight plays the cue table row the director points at, and its own closing line',()=>{
  const {voice,reads}=fixture()
  heliCues.forEach((cue,index)=>{
    voice.activity('heli','drive',index,cue.radio)
    assert.equal(reads.at(-1)?.id,cue.id)
  })
  voice.activity('heli','outro',0,false)
  assert.equal(reads.at(-1)?.id,'host-heli-outro-1')
  const before=reads.length
  voice.activity('heli','drive',-1,false)
  voice.activity('plane','drive',0,false)
  assert.equal(reads.length,before)
  voice.activity('haywing','outro',0,false)
  assert.equal(reads.at(-1)?.id,'host-haywing-outro-1')
  voice.activity('plane','outro',0,false)
  assert.equal(reads.at(-1)?.id,'host-plane-outro-1')
  voice.clear()
})

test('a carried bonfire call is heard once to its end, over the handset, before the arrival call',async t=>{
  const clips=storyVoiceClips
  const chapter=storyBook.find(c=>c.id==='bonfire')!
  const car=cars.find(c=>c.id===chapter.car)!
  const run=new RoamDrive(terrainFor(road624),car,makeTune(car))
  const story=new StoryPlay(chapter,false)
  story.place(run)
  type Source={buffer?:AudioBuffer&{id:string},at:number,offset:number,onended:(()=>void)|null,done?:boolean}
  const sources:Source[]=[],stopped:string[]=[]
  const ctx={
    currentTime:0,
    createBufferSource() {
      const source:Source&Record<string,unknown>={at:0,offset:0,onended:null,connect(){},disconnect(){},
        start(_when:number,offset:number){source.at=ctx.currentTime;source.offset=offset},
        stop(){source.done=true;stopped.push(source.buffer!.id)}}
      sources.push(source)
      return source
    },
  }
  const voice=new StoryVoice(ctx as unknown as AudioContext,{} as AudioNode,()=>{},
    async(_,id)=>({id,duration:clips[id].duration}) as unknown as AudioBuffer)
  voice.enable(true)
  t.after(()=>voice.clear())
  const radio=new Map<string,boolean>()
  // The field loop's order: drive, then hand the line to the voice.
  for(let frame=0;frame<60*60 && !(sources.at(-1)?.buffer!.id==='bonfire-drive-2');frame++) {
    const dt=1/60,input={...idle,throttle:1,go:frame===1}
    run.update(dt,story.controls(dt,run,input))
    story.update(dt,run,input)
    voice.line(story.quietLeg?undefined:story,()=>story.lineEnded())
    await flush()
    const live=sources.at(-1)
    if(live && !radio.has(live.buffer!.id))radio.set(live.buffer!.id,voice.transmitting)
    ctx.currentTime+=dt
    if(live && !live.done && ctx.currentTime>=live.at+live.buffer!.duration-live.offset) {
      live.done=true
      live.onended?.()
    }
  }
  const heard=sources.map(s=>s.buffer!.id)
  assert.deepEqual(stopped.filter(id=>id.includes('intro')),[],'no intro line is cut off')
  assert.deepEqual(heard.filter(id=>id.includes('intro')),['bonfire-intro-1','bonfire-intro-2'],'each intro line once')
  const [first,second]=sources
  assert.ok(second.at-first.at-first.buffer!.duration>=8-1/30,'with eight seconds of road between them')
  assert.ok(sources.filter(s=>s.buffer!.id.includes('intro')).every(s=>s.offset===0 && s.done))
  assert.equal(heard.at(-1),'bonfire-drive-2','the arrival call follows')
  // The first line was already playing when the pedal departed; the next
  // one starts on the move and comes through the handset.
  assert.deepEqual([radio.get('bonfire-intro-1'),radio.get('bonfire-intro-2')],[false,true])
})

test('recent conversations reuse audio while evicted cues can be read again',async()=>{
  const {voice,reads,sources}=fixture()
  for(const id of ['heli','plane','six','sled','birds','shepherd'] as const) {
    voice.host(id)
    reads.at(-1)!.resolve(sample)
    await flush()
  }
  voice.host('heli')
  await flush()
  assert.equal(reads.length,6)
  assert.equal(sources.length,7)
  voice.host('fishing')
  reads.at(-1)!.resolve(sample)
  await flush()
  voice.host('plane')
  assert.equal(reads.length,8)
  assert.equal(reads.at(-1)?.id,'host-plane-1')
  voice.clear()
})

test('a line carried onto the road ends on a caption timer when its voice is off or missing',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const clips=storyVoiceClips
  const first=clips['sheep-intro-1'].duration*1000,second=clips['sheep-intro-2'].duration*1000
  for(const mode of ['off','missing','voiced','paused'] as const) {
    const {voice,reads,sources,play}=fixture()
    let field=mode!=='paused'
    // The field loop: the natural end advances only while the game runs,
    // and every frame hands the current line back to the voice.
    const ended=()=>{if(field)play.lineEnded()}
    const frame=()=>voice.line(play,ended)
    if(mode==='off'||mode==='paused')voice.enable(false)
    // The first line is chosen while parked; a fresh pedal press departs.
    frame()
    if(mode==='missing')reads[0].reject()
    if(mode==='voiced')reads[0].resolve(sample)
    await flush()
    frame()
    play.update(1/60,{} as RoamDrive,{...idle,go:true})
    assert.equal(play.phase,'drive')
    assert.equal(play.carried,true)
    frame()
    t.mock.timers.tick(first-5)
    frame()
    assert.equal(play.lineIndex,0,mode+' shown for its whole clip')
    t.mock.timers.tick(10)
    frame()
    if(mode==='paused') {
      assert.equal(play.lineIndex,0,'nothing moves on while paused')
      field=true
      t.mock.timers.tick(500)
      frame()
    }
    if(mode==='voiced') {
      assert.equal(play.lineIndex,0,'a playing clip ends its own line')
      sources[0].onended!()
      frame()
    }
    assert.equal(play.lineIndex,1,mode)
    assert.equal(play.carried,true)
    // The next clip never arrives here, so its caption timer ends it too.
    t.mock.timers.tick(second+500)
    frame()
    assert.equal(play.carried,false,mode+' drains the queue')
    voice.clear()
  }
  // Lines in a parked conversation still wait for the voice or a press.
  const {voice,play}=fixture()
  let ended=0
  voice.enable(false)
  voice.line(play,()=>ended++)
  t.mock.timers.tick(60000)
  assert.equal(ended,0)
})
