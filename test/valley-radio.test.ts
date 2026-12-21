import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isIcelandic, setLanguage } from '../src/i18n'
import { radioItems, radioPlaces, raceSteps } from '../src/radio-items'
import { deadAirChapters, identGap, onAir, planBreak, radioChapter, RadioLog, review, stormFilm, vaktinFilm, type RadioFacts } from '../src/radio-schedule'
import { deadAirGhost, ghostPitch, ghostSeconds, radioSoundSeconds, renderDeadAir, renderGuitar, renderStatic, renderTune, type RadioSound } from '../src/radio-sound'
import type { RadioShow } from '../src/radio-ui'
import { betweenGap, maxHold, quietGap, readLit, songGuard, ValleyRadio, type RadioDeck, type RadioGate } from '../src/valley-radio'

const memory=()=>{ const m=new Map<string,string>(); return {getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v)}} }
const upTo=(place:typeof radioPlaces[number])=>radioPlaces.slice(0,radioPlaces.indexOf(place)+1)
const facts=(lit:readonly string[],more:Partial<RadioFacts>={}):RadioFacts=>({lit,events:[],stamps:[],seen:[],...more})
const ids=(slots:ReturnType<typeof planBreak>)=>slots.map(s=>s.kind==='dead'?'dead':s.item.id)
const opening={opening:true,sinceIdent:Infinity,sinceTalk:Infinity}

test('the radio has exactly the 37 items of section 8.2, all Mummi Sigurvins, in both languages', t=>{
  const previous=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(previous))
  assert.equal(radioItems.length,37)
  assert.equal(new Set(radioItems.map(i=>i.id)).size,37)
  const count=(kind:string)=>radioItems.filter(i=>i.kind===kind).length
  assert.deepEqual([count('ident'),count('ad'),count('race'),count('ghost'),count('weather')],[3,10,8,6,10])
  for(const item of radioItems) {
    assert.match(item.id,/^radio-(ident|ad|race|ghost|weather)-\d+$/)
    setLanguage('is'); assert.equal(item.text,item.is)
    setLanguage('en'); assert.equal(item.text,item.en)
    // Recording targets at the measured pace of the existing voices.
    assert(Math.abs([...item.is].length/item.limit-13.5)<.2,item.id)
  }
  // The frequency in the neuter, and racing news that never claims a win.
  assert.match(radioItems[0].is,/Sextíu og tvö komma fjögur/)
  for(const item of radioItems.filter(i=>i.kind==='race'))assert.doesNotMatch(item.is,/vann|sigr|sigur|fyrst(ur|a sæti)/i,item.id)
  assert.equal(raceSteps.length,8)
})

test('off the air until the first lever, silent through the storm, back after the great switch', ()=>{
  assert.equal(onAir(facts([])),'off')
  assert.equal(onAir(facts(['astun'])),'off')
  assert.equal(onAir(facts(['brekka'])),'on')
  assert.equal(radioChapter(['brekka']),2)
  assert.equal(onAir(facts(upTo('hraun'))),'on')
  assert.equal(onAir(facts(upTo('hraun'),{seen:[stormFilm]})),'storm')
  assert.equal(onAir(facts(upTo('gudnabud'),{seen:[stormFilm]})),'on')
  const log=new RadioLog(memory)
  assert.deepEqual(planBreak(facts([]),log,opening),[])
  assert.deepEqual(planBreak(facts(upTo('hraun'),{seen:[stormFilm]}),log,opening),[])
})

test('the first drive after the first lever: the name, the first weather, then Brekka on the air within 30 s', ()=>{
  const log=new RadioLog(memory)
  const slots=planBreak(facts(['brekka']),log,opening)
  assert.deepEqual(ids(slots),['radio-ident-1','radio-weather-1','radio-ad-1'])
  const before=slots.slice(0,2).reduce((s,x)=>s+(x.kind==='item'?x.item.limit:0),0)
  assert(radioSoundSeconds.tune+radioSoundSeconds.guitar+before+3*.35<30)
  for(const s of slots)if(s.kind==='item')log.hear(s.item)
  // Chapter 2's own weather goes out on a later break, never two at once.
  assert.deepEqual(ids(planBreak(facts(['brekka']),log,{opening:true,sinceIdent:60,sinceTalk:60})),['radio-weather-2'])
})

test('a new chapter opens with its weather and the advert of the place just lit, then its ghost news', ()=>{
  const log=new RadioLog(memory)
  const f=facts(upTo('astun'))
  assert.deepEqual(ids(planBreak(f,log,{opening:true,sinceIdent:10,sinceTalk:10})),['radio-weather-3','radio-ad-2'])
  // Older one-offs that were never heard are retired, not replayed late.
  assert(log.done('radio-weather-1')&&log.done('radio-weather-2')&&log.done('radio-ad-1'))
  for(const id of ['radio-weather-3','radio-ad-2'])log.hear(radioItems.find(i=>i.id===id)!)
  assert.deepEqual(ids(planBreak(f,log,{opening:false,sinceIdent:10,sinceTalk:50})),['radio-ghost-1'])
})

test('ghost news keeps to its chapter: the oval after the helicopter, the stare before Vaktin', ()=>{
  const log=new RadioLog(memory)
  const six=facts(upTo('hall'))
  assert.equal(review(six,log).due.find(i=>i.kind==='ghost')?.id,'radio-ghost-4')
  assert.equal(review({...six,stamps:['heli']},log).due.find(i=>i.kind==='ghost')?.id,'radio-ghost-5')
  const seven=facts(upTo('airstrip'))
  assert.equal(review(seven,log).due.find(i=>i.kind==='ghost')?.id,'radio-ghost-6')
  assert.equal(review({...seven,seen:[vaktinFilm]},new RadioLog(memory)).due.find(i=>i.kind==='ghost'),undefined)
  // In chapter 8 nobody hears that the wind does not practise laps.
  assert.equal(review({...facts(upTo('alfadalur')),stamps:['heli']},new RadioLog(memory)).due.find(i=>i.kind==='ghost'),undefined)
})

test('racing news reports a race driven, the newest one, for whoever came last', ()=>{
  const log=new RadioLog(memory)
  const two=facts(['brekka'],{events:['rung-8']})
  assert.equal(review(two,log).due.find(i=>i.kind==='race')?.id,'radio-race-1')
  const four=facts(upTo('bales'),{events:['rung-8','rung-7','rung-6','rung-5']})
  const {due,stale}=review(four,log)
  assert.equal(due.find(i=>i.kind==='race')?.id,'radio-race-4')
  assert(stale.some(i=>i.id==='radio-race-3'))
  // Road 624 is news on any drive after the ending.
  assert.equal(review(facts(radioPlaces,{events:['road-624']}),new RadioLog(memory)).due.find(i=>i.kind==='race')?.id,'radio-race-8')
})

test('the storm forecast plays after the lever at Hraun, nothing during the storm, the shelter advert after the switch', ()=>{
  const log=new RadioLog(memory)
  const hraun=facts(upTo('hraun'))
  assert.deepEqual(ids(planBreak(hraun,log,opening)),['radio-ident-1','radio-weather-9','radio-ad-8'])
  assert.deepEqual(planBreak({...hraun,seen:[stormFilm]},log,opening),[])
  const after=ids(planBreak(facts(upTo('gudnabud'),{seen:[stormFilm]}),log,{opening:true,sinceIdent:10,sinceTalk:10}))
  assert.deepEqual(after,['radio-weather-10','radio-ad-9'])
  // A forecast nobody heard before the storm is never read out afterwards.
  assert(log.done('radio-weather-9')&&!log.heard('radio-weather-9'))
})

test('dead air comes once in chapters 5, 6 and 8, and the guitar and the name follow it', ()=>{
  assert.deepEqual([...deadAirChapters],[5,6,8])
  for(const place of ['saebol','hall','alfadalur'] as const) {
    const log=new RadioLog(memory), f=facts(upTo(place))
    const {due}=review(f,log)
    for(const item of due)log.hear(item)
    const slots=planBreak(f,log,{opening:false,sinceIdent:10,sinceTalk:200})
    assert.equal(slots[0]?.kind,'dead',place)
    assert.equal(slots[1]?.kind==='item'&&slots[1].item.kind,'ident',place)
    log.dead(radioChapter(f.lit))
    assert.notEqual(planBreak(f,log,{opening:false,sinceIdent:10,sinceTalk:200})[0]?.kind,'dead')
  }
  for(const place of ['bales','airstrip','gudnabud'] as const) {
    const log=new RadioLog(memory), f=facts(upTo(place))
    for(const item of review(f,log).due)log.hear(item)
    assert.notEqual(planBreak(f,log,{opening:false,sinceIdent:10,sinceTalk:200})[0]?.kind,'dead',place)
  }
})

test('idents take turns, adverts of lit places rotate, and the log survives a restart', ()=>{
  const store=memory()
  const log=new RadioLog(()=>store)
  assert.equal(log.ident.id,'radio-ident-1')
  log.hear(log.ident)
  assert.equal(log.ident.id,'radio-ident-2')
  const again=new RadioLog(()=>store)
  assert.equal(again.ident.id,'radio-ident-2')
  const f=facts(upTo('astun'))
  for(const item of review(f,again).due)again.hear(item)
  const first=planBreak(f,again,{opening:false,sinceIdent:10,sinceTalk:200})
  assert.equal(first.length,1)
  const ad=first[0].kind==='item'?first[0].item:undefined
  assert.equal(ad?.kind,'ad')
  again.hear(ad!)
  const second=planBreak(f,again,{opening:false,sinceIdent:10,sinceTalk:200})
  assert.notEqual(second[0].kind==='item'&&second[0].item.id,ad!.id)
  assert.equal(readLit({getItem:()=>JSON.stringify({lit:['brekka',4,'astun'],repaired:false})}).join(),'brekka,astun')
  assert.deepEqual(readLit({getItem:()=>'{'}),[])
})

// A car radio with no sound card: it records what the station did.
class Deck implements RadioDeck {
  said:string[]=[]; sounds:RadioSound[]=[]; ducks:boolean[]=[]; hushed=0
  busy=false; songs=false
  playhead:{id:string,time:number}|undefined
  position:number|undefined
  gateFn:RadioGate|undefined
  speak(id:string) { this.said.push(id); this.position=0 }
  hush() { this.hushed++; this.position=undefined }
  sound(name:RadioSound) { this.sounds.push(name); return radioSoundSeconds[name] }
  stopSounds() {}
  duck(on:boolean) { this.ducks.push(on) }
  gate(ask:RadioGate|undefined) { this.gateFn=ask }
}
class Card { shows:(RadioShow|undefined)[]=[]; gone=false
  show(s?:RadioShow) { this.shows.push(s) } meter() {} dispose() { this.gone=true } }
function rig(lit:readonly string[],more:Partial<RadioFacts>={}) {
  const deck=new Deck(), cards:Card[]=[], clock={t:1000}
  let f=facts(lit,more)
  const radio=new ValleyRadio(()=>deck,()=>f,()=>{ const c=new Card(); cards.push(c); return c },new RadioLog(memory),()=>clock.t,()=>2)
  const hud={} as HTMLElement
  const owner={}
  const run=(seconds:number,o:object=owner,paused=false,field:'drive'|'roam'='drive')=>{
    for(let s=0;s<seconds;s+=.1) { clock.t+=.1; if(deck.playhead)deck.playhead.time+=.1; radio.frame(.1,o,field,hud,paused) }
  }
  return {deck,cards,clock,radio,run,owner,set:(next:RadioFacts)=>{f=next}}
}

test('a drive opens the station: the dial, the guitar, the name and the news, in order', ()=>{
  const {deck,run,cards,radio}=rig(['brekka'])
  run(.5)
  assert.deepEqual(deck.said,[])
  run(40)
  assert.deepEqual(deck.sounds,['tune','guitar'])
  assert.deepEqual(deck.said,['radio-ident-1','radio-weather-1','radio-ad-1'])
  assert(cards[0].shows.some(s=>s?.mode==='talk'&&s.item?.kind==='ad'))
  assert.equal(cards[0].shows.at(-1),undefined)
  assert.equal(radio.state.on,undefined)
  assert.equal(deck.ducks.length,0)
})

test('nothing on the air before the first lever, and the storm shows only hiss', ()=>{
  const off=rig([])
  off.run(120)
  assert.deepEqual([off.deck.said,off.deck.sounds],[[],[]])
  assert(!off.cards[0].shows.some(Boolean))
  const storm=rig(upTo('hraun'),{seen:[stormFilm]})
  storm.run(60)
  assert.deepEqual(storm.deck.said,[])
  assert.deepEqual(storm.deck.sounds,['static'])
  assert(storm.cards[0].shows.some(s=>s?.mode==='storm'))
  assert.equal(storm.cards[0].shows.at(-1),undefined)
})

test('never over the first ten seconds of a song, and between songs the song waits for the radio', async ()=>{
  const {deck,run}=rig(['brekka'])
  deck.songs=true
  deck.playhead={id:'song',time:2}
  run(7)
  assert.deepEqual(deck.said,[])
  run(2)
  assert.ok(deck.playhead.time>=songGuard)
  assert.deepEqual(deck.sounds.slice(0,1),['tune'])
  run(40)
  const before=deck.said.length
  // A song in the middle: no more breaks over it.
  run(200)
  assert.equal(deck.said.length,before)
  // The song ends; the next one asks first.
  deck.playhead=undefined
  const gate=deck.gateFn!(new AbortController().signal)
  assert.ok(gate)
  let started=false
  void gate.then(()=>{started=true})
  run(1)
  await new Promise(r=>setImmediate(r))
  assert.equal(started,false)
  run(30)
  await new Promise(r=>setImmediate(r))
  assert.equal(started,true)
  // Too soon after the last words: the song goes straight on.
  assert.equal(deck.gateFn!(new AbortController().signal),undefined)
  assert.ok(betweenGap<maxHold+1)
})

test('the first break can open between songs, before the drive has its first song', async ()=>{
  const {deck,run}=rig(['brekka'])
  deck.songs=true
  run(.2)
  const gate=deck.gateFn!(new AbortController().signal)
  assert.ok(gate)
  assert.deepEqual(deck.sounds,['tune'])
  run(40)
  await gate
  assert.deepEqual(deck.said,['radio-ident-1','radio-weather-1','radio-ad-1'])
})

test('a mission line wins: the radio makes way and the item stays due', ()=>{
  const {deck,run,radio}=rig(['brekka'])
  run(3.4)
  assert.deepEqual(deck.said,['radio-ident-1'])
  deck.busy=true
  run(.2)
  assert.equal(deck.hushed,1)
  assert.equal(radio.state.on,undefined)
  run(20)
  assert.deepEqual(deck.said,['radio-ident-1'])
  assert.equal(radio.log.heard('radio-weather-1'),false)
})

test('a pause holds the clock, cuts dead air and counts it; the ident follows on resume', ()=>{
  const r=rig(upTo('saebol'))
  for(const item of review(facts(upTo('saebol')),r.radio.log).due)r.radio.log.hear(item)
  r.clock.t+=identGap
  r.run(2)
  assert.deepEqual(r.deck.sounds,['dead'])
  assert.deepEqual(r.deck.ducks,[true])
  r.run(30,r.owner,true)
  assert.deepEqual(r.deck.ducks,[true,false])
  assert.ok(r.radio.log.deadDone(5))
  r.run(3)
  assert.deepEqual(r.deck.sounds,['dead','guitar'])
})

test('dead air holds the music down and the guitar comes within four seconds of the three notes', ()=>{
  const r=rig(upTo('hall'))
  for(const item of review(facts(upTo('hall')),r.radio.log).due)r.radio.log.hear(item)
  let deadAt=0,guitarAt=0,t=0
  for(;t<20;t+=.1) {
    const before=r.deck.sounds.length
    r.run(.1)
    if(r.deck.sounds.length>before)(r.deck.sounds.at(-1)==='dead'?(deadAt=t):(guitarAt=t))
  }
  assert.deepEqual(r.deck.sounds,['dead','guitar'])
  assert.deepEqual(r.deck.ducks,[true,false])
  assert.ok(guitarAt-deadAt-(deadAirGhost+ghostSeconds)<=4)
  assert.ok(r.radio.log.deadDone(6))
})

test('the 4-minute ident, and Free Roam with no songs speaks every so often', ()=>{
  const r=rig(upTo('astun'))
  r.run(40)
  assert.equal(r.deck.said[0],'radio-ident-1')
  const owner2={}
  r.run(40,owner2)
  assert.ok(!r.deck.said.slice(3).some(id=>id.startsWith('radio-ident')))
  r.clock.t+=identGap
  const owner3={}
  r.run(10,owner3)
  assert.ok(r.deck.said.slice(3).some(id=>id.startsWith('radio-ident')))
  const roam=rig(upTo('astun'))
  for(const item of review(facts(upTo('astun')),roam.radio.log).due)roam.radio.log.hear(item)
  roam.run(5,roam.owner,false,'roam')
  const n=roam.deck.said.length
  roam.run(quietGap+10,roam.owner,false,'roam')
  assert.ok(roam.deck.said.length>n)
})

test('leaving the drive stops the radio, frees a waiting song and takes the card away', async ()=>{
  const r=rig(['brekka'])
  r.deck.songs=true
  r.run(.2)
  const gate=r.deck.gateFn!(new AbortController().signal)!
  r.radio.frame(.1,undefined,undefined,undefined)
  await gate
  assert.equal(r.cards[0].gone,true)
  assert.equal(r.deck.gateFn,undefined)
  assert.equal(r.deck.hushed+r.deck.sounds.length>0,true)
})

test('the radio sounds: the guitar rings, the dial tunes, dead air is six quiet seconds with the three notes', ()=>{
  const rate=24000
  const peak=(x:Float32Array,a=0,b=x.length)=>{ let m=0; for(let i=a;i<b;i++)m=Math.max(m,Math.abs(x[i])); return m }
  const rms=(x:Float32Array,a:number,b:number)=>{ let s=0; for(let i=a;i<b;i++)s+=x[i]*x[i]; return Math.sqrt(s/(b-a)) }
  const guitar=renderGuitar(rate)
  assert.ok(peak(guitar)>.05&&peak(guitar)<.9)
  assert.ok(renderTune(rate).length/rate>=radioSoundSeconds.tune-.01)
  const dead=renderDeadAir(rate)
  assert.equal(Math.round(dead.length/rate),radioSoundSeconds.dead)
  assert.ok(peak(dead)<.35)
  // The tune sounds above the hiss, without a hard start.
  const at=(s:number)=>Math.round(s*rate)
  assert.ok(rms(dead,at(deadAirGhost+1),at(deadAirGhost+1.5))>1.3*rms(dead,at(.3),at(.8)))
  assert.ok(rms(dead,at(deadAirGhost),at(deadAirGhost+.05))<rms(dead,at(deadAirGhost+.3),at(deadAirGhost+.35)))
  // Nothing low: energy at 100 Hz is far below the voice band.
  const tone=(x:Float32Array,hz:number)=>{ let re=0,im=0; for(let i=0;i<x.length;i++){ re+=x[i]*Math.cos(2*Math.PI*hz*i/rate); im+=x[i]*Math.sin(2*Math.PI*hz*i/rate) } return Math.hypot(re,im) }
  assert.ok(tone(dead,60)<tone(dead,440)/8)
  assert.equal(ghostPitch(.2),293.66)
  assert.equal(ghostPitch(1),440)
  assert.ok(Math.abs(ghostPitch(3.6)-415.3)<1)
  assert.ok(renderStatic(rate).length>0)
})
