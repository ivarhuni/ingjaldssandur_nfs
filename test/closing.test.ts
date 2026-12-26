// The celebration comes within two seconds of the last thing the child does, and
// nobody is cut off: a sentence that has begun goes on over the leap, and an
// answer to it waits for the photograph. The missions of the shelf have the same
// rule in win-written.test.ts.
import assert from 'node:assert/strict'
import test from 'node:test'
import { closing, farewell } from '../src/closing'
import { MissionHost } from '../src/mission-host'
import { storyVoiceClips } from '../src/story-voices'
import type { FieldContext } from '../src/field'
import type { MissionKit } from '../src/mission-kit'
import { Play } from '../src/party/play'
import { countId } from '../src/party/words'
import { plateRest } from '../src/glass'
import type { MiniElement } from './mini-dom'
import { visible } from './kit-stage'
import { pace } from './pace-play'

/** What is said over the leap, and what waits for the photograph. */
const pages:readonly [string,readonly string[],readonly string[]][]=[
  // With its gate, which closes behind them in the same time.
  ['sheep',['sheep-outro-1'],['sheep-outro-2']],
  ['mow',[],['mow-outro-1','mow-outro-2']],
  ['rake',['rake-outro-1'],[]],
  ['bale',[],['bale-outro-1','bale-outro-2']],
  // Una's question about the turnips waits too: in the blanket it lay over the count.
  ['wrap',['wrap-outro-1'],['s03-mid-3']],
  ['feed',[],['feed-outro-1','feed-outro-2']],
  ['rubbish',[],['rubbish-outro-1','rubbish-outro-2']],
  ['snowmobile',[],['snowmobile-outro-1','snowmobile-outro-2']],
  // The bonfire is not here on purpose: its last picture is the song the family has chosen, and the cocoa waits until it is sung.
]
/** The first count of a blanket that nobody touches, seconds after the leap begins: the earliest there is without a press. */
const counts=()=>{const play=new Play(false,1),at:number[]=[];while(at.length<3&&play.time<60){play.step();for(const e of play.events.splice(0))if(e.kind==='count')at.push(play.time)}return at}
for(const [id,now,later] of pages)test('the page '+id+' ends in the blanket within two seconds, and nobody is cut off',{timeout:120_000},async t=>{
  let mute=0
  const {row,events,said}=await pace(t,'page:'+id,false,field=>{
    // Whoever speaks over the last picture is seen, with his words.
    const {story,ctx}=field as unknown as {story:{phase:string},ctx:{hud:MiniElement,kit:{host:{speaking?:string}}}}
    if(story.phase==='outro'&&ctx.kit.host.speaking&&!visible(ctx.hud.querySelector('.mission-kit')!))mute++
  })
  assert.equal(mute,0,'the words are hidden for '+mute+' pictures')
  assert.ok(row.tail>1&&row.tail<=2,'the celebration comes after '+row.tail.toFixed(2)+' s')
  assert.deepEqual(events.filter(e=>e.kind==='line'&&/-outro-/.test(e.what)).map(e=>e.what),now)
  assert.deepEqual(said.parting,later)
  // It is still being said while they are in the air, and is over before the neighbours count.
  if(now.length)assert.equal(said.speaking,now[0])
  for(const line of now)assert.ok(storyVoiceClips[line].duration<closing+2.4,line)
  // The channel of the voices: what is asked for waits its turn, and a count that is three tenths late is never said.
  let free=0
  for(const line of now)free+=storyVoiceClips[line].duration+plateRest
  for(const at of counts().map(s=>closing+s)) {
    assert.ok(free<=at+.3,'a count at '+at.toFixed(2)+' is not heard before '+free.toFixed(2))
    free=Math.max(free,at)+storyVoiceClips[countId('betty',0)].duration
  }
})
test('a line that is said twice in one breath is said once, and without a kit nothing is asked for',()=>{
  const said:string[]=[], host=new MissionHost(undefined,{say:(id:string)=>{said.push(id)}} as unknown as FieldContext)
  const line={speaker:'betty',text:'Halló'} as const, kit={host,words:(w:never)=>host.words(w),say:(id:string)=>host.say(id)} as unknown as MissionKit
  farewell(kit,{id:'a',line},[{id:'b',line}])
  for(let i=0;i<300;i++)host.frame(1/30)
  assert.deepEqual(said,['a'])
  assert.deepEqual(host.parting,['b'])
  assert.doesNotThrow(()=>farewell(undefined,{id:'a',line}))
})
