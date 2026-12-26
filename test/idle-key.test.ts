import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import type { FieldContext, FieldMode } from '../src/field'
import { groundUnder } from '../src/ground-map'
import { road624 } from '../src/road-624'
import { storyBook } from '../src/story-book'
import type { ShepherdPlay } from '../src/shepherd-play'
import { entry, hands, kitStage, type StageOptions } from './kit-stage'

registerHooks({
  resolve:(specifier,context,next)=>specifier.endsWith('.css')?{url:new URL(specifier,context.parentURL).href,shortCircuit:true}:next(specifier,context),
  load:(url,context,next)=>url.endsWith('.css')?{format:'module',source:'',shortCircuit:true}:next(url,context),
})
const {Story}=await import('../src/story')
type Story=InstanceType<typeof Story>
const {Shepherd}=await import('../src/shepherd')
const data=new Map<string,string>()
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>data.get(key)??null,setItem:(key:string,text:string)=>{data.set(key,text)}}})

type Begin={begin(ctx:FieldContext,resume:boolean,confirm:()=>string):FieldMode&{skipTo?(part:number):void}}
/** The missions whose one work is the pedal, and the part to begin in. */
const missions:readonly [name:string,part:number,options?:StageOptions][]=[
  ['jol',1,{winter:true,light:'aurora'}],['motokross',1],['fjallaskutl',1],['vindkarlinn',1],['thvottur-brekka',1],['thvottur-fjos',1],
  ['lopapeysan',1],['jolakafbatur',1,{winter:true,light:'aurora'}],['kastalinn',1],['kassabill',1],['grafa',0,{ctx:{ground:groundUnder(road624)}}],
]
for(const [name,part,options] of missions)test('the pedal the game holds down by itself leaves the key and the hand where they are: '+name,{timeout:240_000},async t=>{
  data.clear()
  const {begin}=await import('../src/missions/'+name+'/'+(await entry(name))) as Begin
  const stage=kitStage(t,ctx=>begin(ctx,part>0,()=>'Enter'),options)
  if(part)(stage.field as {skipTo?(part:number):void}).skipTo?.(part)
  const {kit}=stage
  // Nobody touches a key: the kit drives after twenty seconds.
  let guard=0
  while(!kit.alone&&guard++<30*90)stage.frame()
  assert.ok(kit.alone,'driven after '+stage.clock)
  let free=0,shown=0
  stage.run(12,hands(),()=>{
    if(!kit.playing||kit.host.busy)return
    free++
    if(stage.keys().some(key=>key.hand&&key.cap==='W'))shown++
  })
  t.diagnostic(name+': the key in '+shown+' of '+free+' frames')
  assert.ok(free>60,'he can see it: '+free)
  assert.ok(shown/free>.97,'the key stands there in '+shown+' of '+free)
  // His own hand takes over, and the key is gone soon after.
  stage.frame(hands({throttle:1,go:true}))
  stage.run(2.6,hands({throttle:1}))
  assert.equal(kit.alone,false)
  let after=0
  stage.run(2,hands({throttle:1}),()=>{if(stage.keys().some(key=>key.hand))after++})
  assert.equal(after,0,'a hand over his own')
  // He lets go. After six seconds the key is back, and the hand with it, not seconds later.
  let still=0,seen=0,bare=0,asked=0
  stage.run(11,hands(),()=>{
    if((still+=1/30)<6.2||!kit.playing||kit.host.busy)return
    asked++
    for(const key of stage.keys()) {seen++;if(!key.hand)bare++}
  })
  t.diagnostic(name+': back in '+seen+' frames, '+bare+' without the hand')
  // The soapbox car rolls down the hill by then, and nothing is to be pressed.
  if(name!=='kassabill')assert.ok(asked>30&&seen>30,'it is back: '+seen+' of '+asked)
  assert.equal(bare,0,'a key without the hand')
})
test('the pedal of a story drive stays too while the kit drives, on the road between two rows',{timeout:120_000},t=>{
  for(const id of ['sheep','mow'] as const) {
    const chapter=storyBook.find(c=>c.id===id)!, stage=kitStage(t,ctx=>new Story(ctx,chapter,false),{car:chapter.car,light:chapter.light,winter:chapter.winter}), {kit}=stage, mode=stage.field as Story
    for(let i=0;i<20&&mode.story.phase!=='drive';i++)mode.advance()
    let guard=0
    while(!kit.alone&&guard++<30*60)stage.frame()
    let road=0,fast=0
    stage.run(12,hands(),()=>{
      if(!kit.playing||mode.story.phase!=='drive'||mode.story.game)return
      road++;fast=Math.max(fast,mode.run.speed)
      assert.deepEqual(stage.keys(),[{cap:'W',seat:undefined,hand:true}],id+' at '+stage.clock)
    })
    assert.ok(road>60&&fast>1,id+' drove '+road+' '+fast)
    stage.frame(hands({throttle:1,go:true}));stage.frame(hands({throttle:1}))
    assert.deepEqual(stage.keys(),[],'his own hand')
    mode.dispose()
  }
})

test('the bell of the drone belongs to the second of two, and to whoever plays alone',{timeout:120_000},t=>{
  for(const pair of [false,true]) {
    data.clear()
    const mate=hands(), stage=kitStage(t,ctx=>new Shepherd(ctx,false),{car:'massey',second:pair?()=>mate:undefined,house:{idles:false}}), {play}=stage.field as unknown as {play:ShepherdPlay}
    play.advance()
    const near=()=>{const {target,drone}=play;drone.x=target.x+20;drone.z=target.z;drone.vx=drone.vz=0}
    stage.frame()
    let guard=0
    while(!stage.keys().some(key=>key.cap==='M'||key.cap==='V')&&guard++<300) {near();stage.frame()}
    assert.deepEqual(stage.keys().map(({cap,seat})=>[cap,seat]),[pair?['M','helper']:['V',undefined]])
    // And that press rings it: the key does what it says.
    const rung=play.pulse
    if(pair)mate.item=true
    stage.frame(hands({item:!pair}))
    assert.ok(play.pulse>rung,'it rings')
    ;(stage.field as {dispose():void}).dispose()
  }
})

test('the key at the end of the drive home is the one in his hand, not always the keyboard’s',{timeout:120_000},async t=>{
  data.clear()
  const {begin}=await import('../src/missions/jol/play') as unknown as Begin
  const stage=kitStage(t,ctx=>begin(ctx,true,()=>'\u2715'),{winter:true,light:'aurora'}), field=stage.field as FieldMode&{parts:number,skipTo(part:number):void}
  field.skipTo(field.parts)
  const caps=new Set<string>()
  for(let i=0;i<30*90&&!caps.has('\u2715')&&!caps.has('Enter');i++){stage.frame(hands({throttle:1}));for(const key of stage.keys())caps.add(key.cap)}
  assert.ok(caps.has('\u2715')&&!caps.has('Enter'),[...caps].join())
})
