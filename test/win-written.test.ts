// What is seen to be won is written at that moment. A child who leaves while the
// last picture still runs has finished, and is not asked to do the end again.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'
import type { FieldContext, FieldMode } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { road624 } from '../src/road-624'
import { MissionBook } from '../src/missions/save'
import type { Win } from '../src/party/flavours'
import { entry, hands, kitStage, type StageOptions } from './kit-stage'

registerHooks({
  resolve:(specifier,context,next)=>specifier.endsWith('.css')?{url:new URL(specifier,context.parentURL).href,shortCircuit:true}:next(specifier,context),
  load:(url,context,next)=>url.endsWith('.css')?{format:'module',source:'',shortCircuit:true}:next(url,context),
})
const ground=drivingSurface(road624)
const data=new Map<string,string>()
const store={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,text:string)=>{data.set(key,text)},removeItem:(key:string)=>{data.delete(key)}}
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:store})
const {Kubb}=await import('../src/kubb'), {king,kubbKey}=await import('../src/kubb-match')
const {Wildlife}=await import('../src/wildlife'), {birdsAt,birdsKey,tellAlbum,WildlifePlay}=await import('../src/wildlife-play')
const {readShed,tellShed,keepShed}=await import('../src/missions/kassabill/parts')
const {readTrip}=await import('../src/missions/jolakafbatur/trip'), {readHut}=await import('../src/missions/kastalinn/save')

type Field=FieldMode&{readonly phase?:string,readonly reached?:number,skipTo?(part:number):void}
/** Plays on with the pedal down. The seconds from the win to the end of the last picture, and what `now` tells at the win. */
function last<R>(t:Parameters<typeof kitStage>[0],make:(ctx:FieldContext)=>Field,part:number,options:StageOptions,now:(field:Field)=>R,hz=30,won?:(win:Win)=>void) {
  let at=-1,seen:R|undefined,wins=0,asked=false,done=-1
  const stage=kitStage(t,make,{...options,house:{won:()=>{wins++;at=stage.clock}}})
  if(part)(stage.field as Field).skipTo?.(part)
  if(won) {const {win}=stage.kit;stage.kit.win=w=>{won(w);win.call(stage.kit,w)}}
  const look=()=>{
    if(done<0&&stage.ends.length)done=stage.clock
    if(at<0||asked)return
    asked=true
    assert.ok(stage.kit.saved)
    seen=now(stage.field as Field)
  }
  // Slower from the last seconds on only: the way there is another test's.
  while(stage.clock<400&&!stage.kit.winning){stage.frame(hands({throttle:1}),at<0?1/30:1/hz);look()}
  const over=stage.kit.winning||stage.ends.length>0
  assert.ok(over,'it comes to its end')
  stage.field.dispose?.()
  assert.equal(wins,1,'one win')
  return {gap:(done<0?stage.clock:done)-at,seen}
}

type Begin={begin(ctx:FieldContext,resume:boolean,confirm:()=>string):Field}
/** From the last thing done to the celebration: one look, and never more than two seconds. */
const short=(gap:number,most=2)=>assert.ok(gap>1&&gap<=most+1e-6,'written '+gap.toFixed(2)+' s before the celebration')
/** The last part of each, the seconds to its celebration at the most, and what its own save says at the win. */
const missions:readonly [name:string,part:number,seconds:number,options?:StageOptions,own?:()=>unknown,says?:unknown][]=[
  ['motokross',3,6],['fjallaskutl',4,2],['vindkarlinn',3,2],['thvottur-brekka',5,2],['thvottur-fjos',4,2],['lopapeysan',4,2],
  ['jolakafbatur',4,2,{winter:true,light:'aurora'},readTrip,{part:1,given:true}],
  ['kastalinn',5,2,{},()=>{const {part,done}=readHut();return {part,done}},{part:0,done:true}],
  ['kassabill',5,2,{},()=>{const {wins,runs}=readShed();return {wins,runs}},{wins:1,runs:1}],
]
for(const [name,part,seconds,options={},own,says] of missions)test('the win is written before the last picture: '+name,{timeout:240_000},async t=>{
  data.clear()
  const {begin}=await import('../src/missions/'+name+'/'+(await entry(name))) as Begin
  const {gap,seen}=last(t,ctx=>begin(ctx,true,()=>'Enter'),part,options,field=>({own:own?.(),reached:field.reached}))
  t.diagnostic(name+': '+gap.toFixed(1)+' s')
  short(gap,seconds)
  if(own)assert.deepEqual(seen?.own,says)
  if(name==='kassabill') {
    assert.equal(seen?.reached,0,'no place to go on from')
    assert.equal(readShed().wins,1,'one descent, one rosette')
  }
})
// A slow machine, a fast one: the seconds are the same, and with them the voices and the music.
for(const [name,part,,options={}] of missions.filter(([name])=>['jolakafbatur','kastalinn','kassabill'].includes(name)))test('the last picture takes as long on a slow machine: '+name,{timeout:480_000},async t=>{
  const {begin}=await import('../src/missions/'+name+'/'+(await entry(name))) as Begin
  for(const hz of [15,60]) {
    data.clear()
    let feet:number[]=[]
    const {gap}=last(t,ctx=>begin(ctx,true,()=>'Enter'),part,options,()=>0,hz,({from})=>{if(from)feet=[from.aron,from.joi].map(p=>p.y-ground(p.x,p.z))})
    t.diagnostic(name+' at '+hz+': '+gap.toFixed(2)+' s')
    short(gap)
    // They stand on the ground when the blanket comes for them.
    if(name==='kassabill') {assert.equal(feet.length,2);for(const y of feet)assert.ok(Math.abs(y)<.12,'at '+hz+' he hangs '+y.toFixed(2)+' m over the ground')}
  }
})
test('the game writes no place after a win',()=>{
  const main=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8')
  assert.match(main,/if\(mission&&kit&&!kit\.saved\) \{\n[^\n]+\n[^\n]+missionBook\.reach\(mission\.id,reached\)/)
  assert.match(main,/function saveWin\(score\?:number\) \{\n[^\n]+\n  if\(excursion\) \{excursion\.won\?\.\(\);return\}\n/)
  assert.match(main,/playDrive\(\{id,drive,won:\(\)=>eventsBook\.finish\(id\),after\(\)\{\n/)
  assert.match(main,/  tellBook\(missionBook\)\n  tellShed\(missionBook\)\n  tellAlbum\(journey\)\n  return \{[^]{0,200}halfway:halfway\(\)/)
})

test('a race of 1.7.0 left in the hay is a race that was won, once',()=>{
  data.clear()
  const book=new MissionBook(()=>store)
  book.reach('kassabill',6)
  tellShed(book,store)
  assert.ok(!book.done('kassabill')&&book.part('kassabill')===6,'no rosette, no win')
  keepShed({...readShed(store),wins:1,runs:1},store)
  tellShed(book,store)
  assert.ok(book.done('kassabill'))
  assert.equal(book.part('kassabill'),0)
  // A later round that stands at the wing goes on from the wing.
  book.reach('kassabill',5)
  tellShed(book,store)
  assert.equal(new MissionBook(()=>store).part('kassabill'),5)
  assert.equal(readShed(store).wins,1)
})

test('the last king: the Cup is written when he falls',{timeout:120_000},t=>{
  data.clear()
  store.setItem(kubbKey,JSON.stringify({round:2,score:1500,best:0}))
  const {gap}=last(t,ctx=>new Kubb(ctx,true),0,{},field=>{
    const {match}=field as InstanceType<typeof Kubb>
    assert.ok(match.shot?.lane===king&&match.shot.hit)
    assert.deepEqual(JSON.parse(store.getItem(kubbKey)!),{round:0,score:0,best:match.score})
  })
  short(gap)
})

test('the third bird: the album is written with its picture, and a full one of 1.7.0 counts',{timeout:120_000},t=>{
  data.clear()
  const {gap}=last(t,ctx=>{
    const visit=new Wildlife(ctx,false)
    // There is no scene here to take a print of.
    Object.assign(visit['hud'],{photograph(){}})
    return visit
  },0,{},field=>assert.equal((field as InstanceType<typeof Wildlife>).phase,'drive'))
  short(gap)
  const told:string[]=[], valley={finish:(id:string,score?:number)=>{told.push(id+' '+score)}}
  for(const [kept,at,tells] of [['2',2,0],['3',0,1]] as const) {
    told.length=0
    store.setItem(birdsKey,kept)
    tellAlbum(valley,store)
    assert.equal(told.length,tells)
    assert.equal(birdsAt(store),at,'where the card goes on')
  }
  assert.equal(new WildlifePlay(true,store).phase,'intro')
  assert.equal(store.getItem(birdsKey),null)
})
