import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { MissionCut, turnViews } from '../src/mission-cut'
import type { LensTheatre } from '../src/mission-lens'
import { MissionGuide } from '../src/mission-guide'
import { MissionHost } from '../src/mission-host'
import { Soundtrack } from '../src/audio'
import { missionKit } from '../src/mission-kit'
import { bigDoor, nextMission } from '../src/mission-card'
import { houseGap, overHouses, ridge } from '../src/mission-ground'
import { parcels } from '../src/farm-parcels'
import type { FieldContext } from '../src/field'
import type { MissionCard } from '../src/missions'

const flat=()=>0
const quiet=()=>({theatre:undefined,keep:()=>false,wipes:[] as const})
/** A field with nothing round it, as the tests of a mission make one. */
const bare=()=>{
  const log:string[]=[], ctx={ground:flat,draw(){log.push('draw')},end:(s:string,n?:number)=>{log.push('end '+s+' '+n)},say:(id:string)=>{log.push('say '+id)}} as unknown as FieldContext
  return {ctx,log}
}
/** Plays the director at 60 frames a second and gives the longest step the lens took in one of them. */
const watch=(cut:MissionCut,secs:number,play:(t:number)=>{eye:Vector3,aim:Vector3},press=false)=>{
  let most=0
  const last=new Vector3(NaN), end=Math.round(secs*60)
  for(let i=0;i<end;i++) {
    cut.frame(1/60,press)
    const {eye,aim}=play(i/60), view=cut.view(eye,aim,50,1/60,car)
    if(Number.isFinite(last.x))most=Math.max(most,last.distanceTo(view.eye))
    last.copy(view.eye)
    cut.shown(view)
  }
  return {most,last}
}
const car={}, at=(x:number,z:number)=>({eye:new Vector3(x,3,z+8),aim:new Vector3(x,1,z)})

test('what burns beside them goes on burning after the mission has stopped',()=>{
  const kit=missionKit(bare().ctx), none={throttle:0,brake:0,steer:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false,item:false}
  let burnt=0
  kit.alive=dt=>{burnt+=dt}
  kit.frame(.1,none)
  assert.equal(burnt,0,'while the mission draws, it lets the fire burn itself')
  kit.finish('')
  for(let i=0;i<5;i++)kit.frame(.1,none)
  assert.ok(Math.abs(burnt-.5)<1e-9)
})
test('a mission that gives W to the boy whoever was chosen first has him under W on the blanket too, and with pads each keeps his own',()=>{
  const {ctx}=bare(), none={throttle:0,brake:0,steer:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false,item:false}
  let seat:'driver'|'helper'|undefined='driver', driver:'aron'|'joi'='joi'
  // W is down. Jói was chosen first, so the game says that he is the one who holds it.
  Object.assign(ctx,{wasd:()=>seat,driverHero:()=>driver,heroPedals:()=>({aron:0,joi:1})})
  const kit=missionKit(ctx), got:unknown[]=[], party={on:true,lead:undefined as string|undefined,frame:(_:number,press:unknown)=>{got.push(press)},view:(v:unknown)=>v}
  Object.assign(kit,{party});Object.assign(kit.house,{pair:true})
  const press=()=>{kit.frame(.1,none);return [got.at(-1),party.lead]}
  assert.deepEqual(press(),[{aron:false,joi:true},'joi'],'another mission')
  kit.wasd='aron'
  assert.deepEqual(press(),[{aron:true,joi:false},'aron'])
  // Swapped before this mission: W belongs to the second seat, and it is Aron Máni who drives.
  seat='helper';driver='aron'
  assert.deepEqual(press(),[{aron:true,joi:false},'joi'])
  seat=undefined;driver='joi'
  assert.deepEqual(press(),[{aron:false,joi:true},'joi'],'pads')
})
test('without a picture everything a mission asks for happens at once',()=>{
  const {ctx,log}=bare(), kit=missionKit(ctx)
  assert.equal(missionKit(ctx),kit)
  kit.film([{secs:3,from:{eye:[0,5,9],aim:[0,1,0]}}],{after:()=>log.push('after')})
  kit.cut('bale',()=>{log.push('changed')})
  assert.equal(kit.playing,true)
  kit.win({summary:'Gott',score:7})
  kit.win({summary:'Aftur',score:8})
  assert.deepEqual(log,['after','changed','end Gott 7'])
  assert.equal(kit.playing,false)
})
test('a view that jumps to the other side of the yard is flown to, not cut to',()=>{
  const cut=new MissionCut(flat,quiet()), {most,last}=watch(cut,3,t=>t<1?at(0,0):at(24,-9))
  assert.ok(most<1.1,'longest step '+most)
  assert.ok(last.distanceTo(at(24,-9).eye)<.01)
})
test('while the medal hangs no jump behind it sends anything past the lens',()=>{
  const begun:string[]=[], theatre={running:false,begin:(kind:string)=>{begun.push(kind)}} as unknown as LensTheatre
  const cut=new MissionCut(flat,{theatre,keep:()=>false,wipes:['bale','door']})
  const see=(x:number)=>{const {eye,aim}=at(x,0);cut.frame(1/60,false);cut.shown(cut.view(eye,aim,50,1/60,car))}
  see(0);see(90)
  assert.deepEqual(begun,['bale'],'a real change of place is hidden')
  const win={eye:new Vector3(0,2,60),aim:new Vector3(0,1,50),fov:44}
  for(let i=0;i<600;i++) {
    const {eye,aim}=at(i%2*90,0)
    cut.frame(1/60,false)
    cut.rest(eye,aim,50)
    cut.shown(win)
  }
  assert.equal(begun.length,1)
  assert.ok(cut.rest(win.eye,win.aim,44).eye.distanceTo(win.eye)<1e-6)
})
test('a page that says how its pictures change is never flown between two of them',()=>{
  const begun:string[]=[], theatre={running:false,begin:(kind:string)=>{begun.push(kind)}} as unknown as LensTheatre
  const next=['dust','fade'] as const, cut=new MissionCut(flat,{theatre,keep:()=>false,wipes:['dust','fade'],pick:()=>next[Math.min(1,begun.length)]})
  for(const x of [0,20,-9]) {
    const {eye,aim}=at(x,0)
    cut.frame(1/60,false)
    const view=cut.view(eye,aim,50,1/60,car)
    assert.ok(view.eye.distanceTo(eye)<1e-6,'the new picture stands at once')
    cut.shown(view)
  }
  assert.deepEqual(begun,['dust','fade'])
})
test('the lens turns evenly the short way round, also when it has to look behind it',()=>{
  const view=(yaw:number)=>({eye:new Vector3(0,2,0),aim:new Vector3(Math.sin(yaw)*5,2,Math.cos(yaw)*5),fov:50}), out=view(0), before=new Vector3(), now=new Vector3()
  for(const [a,b] of [[0,3.1],[3,-3],[-2,2.5]]) {
    let most=0
    for(let i=0;i<=20;i++) {
      turnViews(view(a),view(b),i/20,out)
      now.subVectors(out.aim,out.eye)
      if(i)most=Math.max(most,now.angleTo(before))
      before.copy(now)
    }
    assert.ok(most<.17,a+' to '+b+': '+most)
    assert.ok(out.aim.distanceTo(view(b).aim)<1e-6)
  }
})
test('a flight never changes the side it turns to half way, nor jumps when play changes its mind',()=>{
  // Play turns through "right behind" while the lens is on its way there.
  const looks=(yaw:number,x=0)=>({eye:new Vector3(x,3,0),aim:new Vector3(x+Math.sin(yaw)*6,2,Math.cos(yaw)*6)})
  for(const play of [(t:number)=>looks(t<1?0:3.0+.35*(t-1)),(t:number)=>t<1?looks(0):t<1.5?looks(2,20):looks(-1,9)]) {
    const cut=new MissionCut(flat,quiet()), before=new Vector3(), now=new Vector3(), last=new Vector3()
    let turn=0, step=0
    for(let i=0;i<300;i++) {
      cut.frame(1/60,false)
      const {eye,aim}=play(i/60), view=cut.view(eye,aim,50,1/60,car)
      now.subVectors(view.aim,view.eye)
      if(i) {turn=Math.max(turn,now.angleTo(before));step=Math.max(step,last.distanceTo(view.eye))}
      before.copy(now);last.copy(view.eye)
      cut.shown(view)
    }
    assert.ok(turn<.12,'it swung '+turn+' in one picture');assert.ok(step<1.1,'it jumped '+step+' m')
    assert.ok(last.distanceTo(play(5).eye)<.02)
  }
})
test('a car at full speed is no jump',()=>{
  const cut=new MissionCut(flat,quiet())
  const {last}=watch(cut,4,t=>at(0,-70*Math.min(t,2)-20*Math.max(0,t-2)))
  assert.equal(cut.busy,false)
  assert.ok(last.distanceTo(at(0,-70*2-20*(4-1/60-2)).eye)<.01)
})
test('a film leaves from play and lands in play, and a new held press ends it early',()=>{
  const shots=[{secs:2,from:{eye:[30,6,0],aim:[0,1,0]}},{secs:2,from:{eye:[0,20,30],aim:[0,1,0]},to:{eye:[5,20,30],aim:[0,1,0]}}] as const
  for(const press of [false,true]) {
    let over=0
    const cut=new MissionCut(flat,quiet()), play=()=>at(0,0)
    watch(cut,.5,play)
    cut.film(shots,{after:()=>{over++}})
    assert.equal(cut.holding,true)
    watch(cut,.6,play)
    const {most,last}=watch(cut,press?2.6:6,play,press)
    assert.equal(over,1,press?'left':'seen')
    assert.equal(cut.holding,false)
    assert.ok(most<2.4,'longest step '+most)
    assert.ok(last.distanceTo(play().eye)<.05)
  }
})
test('where a wall stands between the film and play, whoever leaves gets a wipe and is there at once',()=>{
  const wiped:string[]=[],theatre={begin:(kind:string)=>{wiped.push(kind)},running:false} as unknown as LensTheatre
  const cut=new MissionCut(flat,{...quiet(),theatre,keep:()=>true}),play=()=>at(0,0)
  watch(cut,.5,play)
  let over=0
  cut.film([{secs:4,apart:'fade',from:{eye:[30,6,0],aim:[0,1,0]}},{secs:2,from:{eye:[0,20,30],aim:[0,1,0]}}],{after:()=>{over++}})
  watch(cut,1,play)
  assert.deepEqual([over,wiped.length],[0,0])
  const seen:number[]=[]
  for(let i=0;i<50&&!over;i++){cut.frame(1/60,true);const view=cut.view(play().eye,play().aim,50,1/60,car);seen.push(view.eye.distanceTo(play().eye));cut.shown(view)}
  assert.deepEqual(wiped,['fade']);assert.equal(over,1);assert.equal(cut.holding,false)
  assert.ok(seen.at(-1)!<1e-6&&seen.at(-2)!>8,'it flew: '+seen.slice(-3).map(d=>d.toFixed(1)))
})
test('a flight rises over a house that stands in its way, and only then',()=>{
  const [,lat,lon]=parcels.find(([kind])=>kind==='brekka')!, gap=houseGap({lat,lon})
  assert.equal(gap(0,0),0)
  assert.ok(gap(-30,0)>15)
  const lift=overHouses(gap,{x:-25,y:3,z:0},{x:25,y:3,z:0},flat)
  assert.ok(3+lift*Math.sin(Math.PI*.5)>=ridge,'lift '+lift)
  assert.equal(overHouses(gap,{x:-25,y:3,z:30},{x:25,y:3,z:30},flat),0)
})
test('one line at a time, and the long waiting ones are let go',()=>{
  const {ctx,log}=bare(), host=new MissionHost(undefined,ctx)
  host.words({a:{who:'gummi',is:'Jæja, strákar!',en:'Right then, boys!',secs:1},b:{who:'gummi',is:'Mokið!',en:'Dig!',secs:1}})
  host.say('a');host.say('a');host.say('b')
  host.frame(.1)
  assert.deepEqual(log,['say a'])
  for(let i=0;i<8;i++)host.frame(.1)
  assert.deepEqual(log,['say a'])
  for(let i=0;i<12;i++)host.frame(.1)
  assert.deepEqual(log,['say a','say b'])
})
test('whoever stands beside them speaks without a handset; a call, and a line of the saga, comes over it',()=>{
  const heard:[string,boolean?][]=[], host=new MissionHost(undefined,{say:(id:string,radio?:boolean)=>{heard.push([id,radio])}} as unknown as FieldContext)
  host.words({here:{who:'gummi',is:'Hér er ég!',en:'Here I am!',secs:.1},far:{who:'betty',is:'Heyrið þið í mér?',en:'Can you hear me?',secs:.1,radio:true}})
  for(const id of ['here','far','s01-mid-1'])host.say(id)
  for(let i=0;i<30;i++)host.frame(.1)
  assert.deepEqual(heard,[['here',false],['far',true],['s01-mid-1',undefined]])
  // And the queue hands it on: true is what a call of the saga has always been.
  const played:[string,boolean][]=[], tape={pending:false,enable(){},clear(){},play:(id:string,_end:unknown,radio:boolean)=>{played.push([id,radio])}}
  const sound=new Soundtrack()
  Object.assign(sound,{beatVoice:tape,scene:'race'})
  sound.sagaCue('here',false);sound.sagaCue('s01-mid-1');sound.sagaCue('s01-mid-2',undefined)
  for(let i=0;i<3;i++)sound.sagaFrame()
  assert.deepEqual(played,[['here',false],['s01-mid-1',true],['s01-mid-2',true]])
})
test('a count is said at once or not at all, and never holds back the line after it',()=>{
  const played:string[]=[], tape={pending:true,enable(){},clear(){},play:(id:string)=>{played.push(id)}}, sound=new Soundtrack()
  Object.assign(sound,{beatVoice:tape,scene:'race',master:1,sfx:1})
  sound.sagaCue('one',false,-.3);sound.sagaCue('a line',false)
  for(let i=0;i<30;i++)sound.sagaFrame(1/60)
  tape.pending=false
  sound.sagaFrame(1/60)
  assert.deepEqual(played,['a line'],'somebody spoke when it was due')
  sound.sagaCue('two',false,-.3);sound.sagaFrame(1/60)
  assert.deepEqual(played,['a line','two'])
})
test('help grows while nothing happens, and begins anew when something did',()=>{
  const {ctx}=bare(), guide=new MissionGuide(undefined,ctx)
  let helped=0
  guide.step('dig',{key:'item',auto:()=>{helped++}})
  const wait=(secs:number)=>{for(let i=0;i<secs*10;i++)guide.frame(.1,true)}
  assert.equal(guide.level,1)
  wait(6.5);assert.equal(guide.level,2);assert.equal(helped,0)
  wait(9);assert.equal(guide.level,3);assert.ok(helped>0)
  guide.did();assert.equal(guide.level,1)
  for(let i=0;i<300;i++)guide.frame(.1,false)
  assert.equal(guide.level,1,'a film is no waiting')
})
test('the next adventure is the nearest of its shelf that has no medal',()=>{
  const cards=[['a','sea'],['b','sea'],['c','farm'],['d','sea']].map(([id,group])=>({id,group}) as MissionCard), done=new Set(['b'])
  const book={done:(id:string)=>done.has(id)}
  assert.equal(nextMission(cards[0],book,cards)?.id,'d')
  done.add('d').add('a')
  assert.equal(nextMission(cards[0],book,cards)?.id,'c')
  done.add('c')
  assert.equal(nextMission(cards[0],book,cards)?.id,'b')
  assert.equal(nextMission(cards[0],book,[cards[0]]),undefined)
})
test('the only mission on the shelf opens the next door of the story, never the shelf of one',()=>{
  const mission={id:'alone',group:'farm',title:()=>'Ein'} as unknown as MissionCard, book={done:()=>true} as never
  assert.equal(bigDoor({mission,book,next:{act:'lever-brekka',lever:'brekka'}})?.act,'lever-brekka')
  assert.equal(bigDoor({mission,book}),undefined)
})
test('after a quiet mission nothing calls to the next adventure',()=>{
  const mission={id:'jol',group:'winter',quiet:true,title:()=>'Heim'} as unknown as MissionCard, book={done:()=>false} as never
  assert.equal(bigDoor({mission,book,next:{act:'lever-brekka',lever:'brekka'}}),undefined)
})
