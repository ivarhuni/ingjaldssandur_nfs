import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Bakery } from '../src/bakery'
import type { FieldContext } from '../src/field'
import type { Drive } from '../src/types'
import { BakeryNoise, type BakerySound, type Hum } from '../src/bakery-sound'
import { breadKey, keepBread, readBread } from '../src/bakery-save'
import { bakeryLines, bakeryVoiceId } from '../src/bakery-voice'
import { breadWords } from '../src/bakery-words'
import { parts, type Part } from '../src/bakery-station'
import { grains, kinds, shapes } from '../src/bakery-shapes'
import { table } from '../src/bakery-room'

const still:Drive={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,reset:false,item:false,shiftUp:false,shiftDown:false}
const dt=1/30
/** A bakehouse with a kitchen that only counts what it is asked to sound. */
function bake(resume=false,more:Partial<FieldContext>={}) {
  const ends:[string,number|undefined][]=[],calls:string[]=[]
  const sound=new Proxy({} as BakerySound,{get:(_t,name:string)=>name==='frame'?()=>{}:()=>{calls.push(name)}})
  const ctx={root:new T.Group(),hud:undefined,track:{lat:66.05,lon:-23.7},ground:(x:number,z:number)=>.02*x+.3*Math.sin(x*.05)*Math.cos(z*.04),
    draw(){},kitchen:()=>sound,sceneCue:(name:string)=>{calls.push('cue '+name)},end:(line:string,score?:number)=>{ends.push([line,score])},...more} as unknown as FieldContext
  return {game:new Bakery(ctx,resume,()=>''),ends,calls}
}
type Hand=Partial<Drive>|((t:number)=>Partial<Drive>)
function play(game:Bakery,seconds:number,hand:Hand,until?:()=>boolean,each?:()=>void) {
  let t=0
  for(;t<seconds&&!until?.();t+=dt){game.update(dt,{...still,...(typeof hand==='function'?hand(t):hand)});each?.()}
  return t
}
function shelf() {
  const kept=new Map<string,string>()
  return {kept,getItem:(k:string)=>kept.get(k)??null,setItem:(k:string,v:string)=>{kept.set(k,v)},removeItem:(k:string)=>{kept.delete(k)}}
}
/** Seconds one part takes. */
function takes(part:Part,hand:Hand,each?:(game:Bakery)=>void) {
  const {game,ends}=bake()
  game.skipTo(part)
  const t=play(game,120,hand,()=>game.station.id!==part||ends.length>0,()=>each?.(game))
  assert.ok(game.station.id!==part||ends.length,part+' waits for ever')
  return {t,game}
}
const within=(t:number,low:number,high:number,what:string)=>assert.ok(t>=low&&t<=high,what+' took '+t.toFixed(1)+' s')

test('the bread is kept where it was left; whoever was left in a part that is gone begins at the basin',()=>{
  const store=shelf()
  store.setItem('sandur.bakery.v2','{"v":2}')
  assert.equal(readBread(store).part,'mix')
  assert.equal(store.kept.has('sandur.bakery.v2'),false)
  keepBread({v:3,part:'oven',kinds:['sheep','hat','car']},store)
  assert.deepEqual(readBread(store),{v:3,part:'oven',kinds:['sheep','hat','car']})
  for(const broken of ['{','null','{"v":3,"part":"soup"}','{"v":3,"part":"geyser","kinds":["car"]}','[]','{"v":2,"part":"oven"}']){store.setItem(breadKey,broken);assert.equal(readBread(store).part,'mix',broken)}
  store.setItem(breadKey,'{"v":3,"part":"shape","kinds":["car","boat"],"best":21,"baked":-3}')
  assert.deepEqual(readBread(store),{v:3,part:'shape',kinds:['car']})
})

test('every mould gives a bread with enough dough in it, standing on the table',()=>{
  for(const kind of kinds) {
    const g=grains(kind)
    assert.ok(g.length/3>260&&g.length/3<=900,kind+' '+g.length/3)
    let low=9
    for(let i=0;i<g.length;i+=3){low=Math.min(low,g[i+1]);assert.ok(shapes[kind](g[i],g[i+1],g[i+2])<0,kind)}
    assert.ok(low>=0&&low<.02,kind+' '+low)
  }
})

test('stirring: milk, two eggs that never roll, a whisk, and a basin that stands still',()=>{
  const watch=(game:Bakery)=>{
    const {stir,k}=game
    if(stir.part==='out')return
    assert.equal(stir.x,0)
    if(stir.part==='stir')for(let i=0;i<k.dough.n;i++)assert.ok(Math.hypot(k.dough.x[3*i]-table.x,k.dough.x[3*i+2]-table.z)<.30,'a point left the basin')
  }
  const w=takes('mix',{throttle:1},watch)
  within(w.t,24,36,'stirring with W')
  assert.equal(w.game.stir.caught,2)
  within(takes('mix',{}).t,40,56,'stirring without a key')
})

test('kneading: sixteen blows, low over the table, whatever else is pressed',()=>{
  const seen=new Set<string>()
  let high=0,wide=0,haze=0,flour=0
  const w=takes('knead',t=>({throttle:1,steer:Math.sin(t),brake:t%3>1?1:0,item:t%2>1}),({knead,k})=>{
    seen.add(knead.phase);high=Math.max(high,k.dough.centre[1]);wide=Math.max(wide,Math.abs(k.dough.centre[0]));haze=Math.max(haze,k.air.haze);flour=Math.max(flour,k.light.uniforms.flourAll.value as number)
  })
  within(w.t,18,26,'kneading with W')
  assert.equal(w.game.knead.blows,16)
  assert.ok([...seen].every(p=>['hover','reach','lift','slam','rest','still'].includes(p)),[...seen].join())
  assert.ok(high<1.22&&wide<=.5,high.toFixed(2)+' high, '+wide.toFixed(2)+' to the side')
  assert.ok(haze<=.16&&flour<=.10)
})

test('rising: quiet from the lid’s clink until it is lifted off, and the lid rides up on the dough',()=>{
  for(const [hand,low,high] of [[{throttle:1},13,17],[{},17,22]] as const) {
    const {game,calls}=bake()
    game.skipTo('rise')
    const {rise,k}=game
    let asleep=-1,gap=0,dome=0
    const t=play(game,60,hand,()=>game.station.id!=='rise',()=>{
      if(rise.phase==='sleep'){if(asleep<0)asleep=calls.length;gap=rise.gap;assert.equal(calls.length,asleep,'something sounded: '+calls.slice(asleep).join())
        for(let i=0;i<k.dough.n;i++){const a=3*i;dome=Math.max(dome,k.dough.x[a+1]);assert.ok(Math.hypot(k.dough.x[a],k.dough.x[a+2]-(table.z+.02))<.205,'dough outside the pot')}}
      // Nor does its skin come through the pot's side.
      if(rise.phase!=='in'){const p=k.skin.position.array;for(let i=0;i<k.skin.corners;i++)if(p[3*i+1]<table.top+.195)assert.ok(Math.hypot(p[3*i],p[3*i+2]-(table.z+.02))<.2,'the skin comes through the pot')}
    })
    within(t,low,high,'rising')
    assert.deepEqual(calls.slice(0,asleep).filter(c=>c==='clink'),['clink'])
    assert.ok(gap>=.04,'the lid stands '+gap.toFixed(3)+' m above its seat')
    assert.ok(dome>table.top+.20+.03,'the dough stands '+(dome-table.top).toFixed(3)+' m high')
  }
})

test('the mould he chose is the bread that is baked: every grain of it',()=>{
  const {game}=bake()
  game.skipTo('shape')
  // Two to the right of the car is the hat.
  let taps=0
  play(game,30,()=>{
    if(game.shape.phase!=='choose'||taps>=4)return {throttle:taps>=4?1:0}
    return {steer:taps++%2?0:1}
  },()=>game.shape.loaves.length>0)
  const [loaf]=game.shape.loaves,plain=grains('hat')
  assert.equal(loaf.kind,'hat')
  let moved=0
  for(let i=0;i<loaf.x.length;i+=3)moved=Math.max(moved,Math.hypot(loaf.x[i]-plain[i],loaf.x[i+2]-plain[i+2]))
  assert.ok(loaf.x.length===plain.length&&moved<1e-5,'the furthest grain moved '+moved.toFixed(4)+' m')
  within(takes('shape',{throttle:1}).t,20,40,'three breads')
})

test('what was chosen comes back after quitting at the oven',()=>{
  const store=shelf(),g=globalThis as {window?:unknown}
  g.window={localStorage:store}
  try {
    const {game}=bake()
    game.skipTo('shape')
    const want=[4,3,2]
    let up=true
    play(game,60,()=>{
      const {phase,loaves}=game.shape,now=(game.shape as unknown as {pick:number}).pick
      if(phase!=='choose')return {}
      if(now===want[loaves.length])return {throttle:1}
      up=!up
      return {steer:up?0:1}
    },()=>game.station.id==='oven')
    assert.deepEqual(readBread(store).kinds,['heart','tractor','hat'])
    game.dispose()
    const again=bake(true).game
    assert.equal(again.station.id,'oven')
    assert.deepEqual(again.shape.loaves.map(l=>l.kind),['heart','tractor','hat'])
    again.dispose()
  } finally {delete g.window}
})

test('held for a minute or never touched, the breads come out gold',()=>{
  for(const [hand,low,high] of [[{throttle:1},16,22],[{},18,34]] as const) {
    const {t,game}=takes('oven',hand,({oven})=>assert.ok(['in','bake','out'].includes(oven.phase)))
    within(t,low,high,'baking')
    for(const l of game.shape.loaves)assert.ok(l.bake>=.48&&l.bake<=.52,l.kind+' '+l.bake)
  }
})

test('the end: one bite out of her bread, nine seconds, no number',()=>{
  const {game,ends,calls}=bake()
  game.skipTo('feast')
  const t=play(game,30,{},()=>game.phase==='outro')
  within(t,8,10,'the table')
  assert.equal(calls.filter(c=>c==='chomp').length,1)
  assert.equal(calls.some(c=>c.startsWith('cue')),false)
  const {dough}=game.k
  let gone=0
  for(let i=0;i<dough.n;i++)gone+=dough.gone[i]
  assert.ok(gone>12&&gone<dough.n*.5,gone+' of '+dough.n)
  assert.deepEqual(ends.map(e=>e[1]),[undefined])
  play(game,2,{})
  game.dispose()
})

test('either seat does the same thing: one key, one bread',()=>{
  for(const seat of ['driver','helper'] as const) {
    const hands={driver:{...still},helper:{...still}}
    const {game}=bake(false,{seats:()=>hands})
    game.skipTo('shape')
    play(game,20,{},()=>game.shape.phase==='choose')
    const before=(game.shape as unknown as {pick:number}).pick
    hands[seat]={...still,steer:1};play(game,.3,{})
    hands[seat]={...still};play(game,.2,{})
    assert.equal((game.shape as unknown as {pick:number}).pick,before+1)
    hands[seat]={...still,throttle:1};play(game,1.5,{})
    assert.equal(game.shape.phase,'stamp')
    game.dispose()
  }
})

/** An audio context that only writes down what is made and what every gain is told to become. */
function silentRoom() {
  const made:string[]=[],goals:number[]=[]
  const param=(told=false)=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){},linearRampToValueAtTime(){},setTargetAtTime(v:number){if(told)goals.push(v)}})
  const node=(name:string)=>()=>{made.push(name);return {gain:param(true),frequency:param(),Q:param(),pan:param(),delayTime:param(),connect(to:unknown){return to},disconnect(){},start(){},stop(){}}}
  const ctx={currentTime:0,sampleRate:8000,createGain:node('gain'),createBiquadFilter:node('filter'),createDelay:node('delay'),createStereoPanner:node('pan'),createBufferSource:node('clip'),createOscillator:node('tone'),createBuffer:(_c:number,n:number)=>({getChannelData:()=>new Float32Array(n)})}
  return {ctx:ctx as unknown as AudioContext,made,goals}
}
test('the kitchen has no motor, no mill, no wind and no whistle; with the fire low nothing crackles, and outdoors it is silent',()=>{
  const {ctx,made,goals}=silentRoom(),noise=new BakeryNoise(ctx,{} as AudioNode),before=made.length
  assert.equal(made.filter(m=>m==='tone').length,0)
  assert.equal(made.filter(m=>m==='clip').length,4)
  for(let i=0;i<120;i++)noise.frame(1/60,{fire:0,pour:0,quern:1,squeak:1,motor:1,rumble:1,steam:1,wind:1} as Hum)
  assert.equal(made.length,before)
  assert.ok(goals.every(v=>v===0))
  for(let i=0;i<600;i++)noise.frame(1/60,{fire:.06,pour:0})
  assert.equal(made.length,before)
  const {game}=bake(),{k}=game,heard:number[]=[]
  game.skipTo('feast')
  const quiet=new Proxy({} as BakerySound,{get:(_t,name)=>name==='frame'?(_dt:number,h:Hum)=>{heard.push(h.fire,h.pour)}:()=>{}})
  Object.assign(k,{sound:()=>quiet})
  play(game,4,{})
  assert.ok(heard.length>100&&heard.every(v=>v===0))
  game.dispose()
})

test('eight lines, in both languages, and the recorded ones say what the recording says',()=>{
  const lines=Object.entries(breadWords)
  assert.equal(lines.length,8)
  for(const [id,line] of lines) {
    assert.ok(line.is.length>3&&line.en.length>3&&line.is.length<=44,id)
    if(id.startsWith('host-'))assert.equal(bakeryLines.find(l=>l.id===id)?.is,line.is,id)
  }
})

test('the router finds a recorded line by its row, and none between the lines',()=>{
  assert.equal(bakeryVoiceId(-1),undefined)
  assert.equal(bakeryVoiceId(1),'host-bakery-pour-go')
})
